import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Edit3,
  Film,
  Gem,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserMinus,
  X,
} from 'lucide-react';
import type { GiftItem, UserProfile } from '../types';
import {
  executeAdminActionApi,
  fetchAdminDashboardApi,
  fetchAdminSecurityStatusApi,
  optimizeAdminGiftVideosApi,
  setupAdminPinApi,
  uploadAdminMediaApi,
  verifyAdminPinApi,
  type AdminDashboardPayload,
} from '../services/apiClient';
import { resolveGiftSectionByValue } from '../utils/giftCatalogUtils';
import { Avatar } from './Avatar';
import { GiftSvg, GiftTierLabel } from './GiftArtwork';
import { AdminStoreManager } from './AdminStoreManager';
import { AdminAgentsTab, AdminCurrencyAuditPanel } from './AdminAgentsAndAuditPanel';
import { AdminActivityLogTab } from './AdminActivityLogTab';
import { AdminReportDetailsModal } from './AdminReportDetailsModal';
import { AdminMatchVotingTab } from './AdminMatchVotingTab';
import { AdminRoomLeagueTab } from './AdminRoomLeagueTab';
import { AdminGameLeaguesTab } from './AdminGameLeaguesTab';
import { AdminAchievementsTab } from './AdminAchievementsTab';
import { OwnerEmblem } from './OwnerEmblem';
import { formatUserCoins, PRIMARY_OWNER_EMAIL } from '../utils/ownerPrivileges';
import { auth } from '../firebase';
import {
  deleteFirestoreGift,
  deleteFirestoreRoom,
  deleteGiftMediaFromFirestore,
  uploadGiftMediaToFirestore,
  upsertFirestoreGift,
  upsertFirestoreRoom,
} from '../services/firestoreService';
import {
  deleteMediaBlobBackup,
  markLocalGiftDeleted,
  removeLocalPersistedRoom,
  saveLocalPersistedCatalog,
  saveLocalPersistedRoom,
  saveMediaBlobBackup,
} from '../services/localPersistenceBackup';
import { isLocalGiftUploadUrl } from '../utils/persistenceSync';

interface AdminDashboardViewProps {
  currentUser: UserProfile;
  adminToken: string;
  onAdminTokenChange: (token: string) => void;
  onRefreshBootstrap: () => Promise<void>;
  onCatalogSynced?: (catalog: GiftItem[]) => void;
  onStoreSynced?: (
    cosmetics: import('../types').CosmeticItem[],
    themes: import('../types').RoomThemeItem[],
    vipPackages?: import('../types').VipPackage[]
  ) => void;
  onRoomLeagueSynced?: (league: import('../types').RoomLeagueSnapshot) => void;
  onPreviewGift?: (gift: GiftItem) => void;
  latestActivity?: import('../types').MemberActivityEntry | null;
}

type AdminTab = 'stats' | 'users' | 'agents' | 'audit' | 'activity' | 'rooms' | 'room_league' | 'game_leagues' | 'gifts' | 'store' | 'achievements' | 'reports' | 'games' | 'match_voting';
type UserFilter = 'all' | 'vip' | 'banned' | 'admins';
type RoomFilter = 'all' | 'live' | 'ended' | 'featured';
type GiftFilter = 'all' | 'classic' | 'featured' | 'royal';
type ReportFilter = 'open' | 'resolved' | 'dismissed' | 'all';

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminDashboardView({
  currentUser,
  adminToken,
  onAdminTokenChange,
  onRefreshBootstrap,
  onCatalogSynced,
  onStoreSynced,
  onRoomLeagueSynced,
  onPreviewGift,
  latestActivity,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<AdminTab>('stats');
  const [dash, setDash] = useState<AdminDashboardPayload | null>(null);
  const [securityStatus, setSecurityStatus] = useState<{
    loading: boolean;
    hasConfiguredPin: boolean;
    source: 'env' | 'claimed' | 'unset';
  }>({ loading: true, hasConfiguredPin: true, source: 'unset' });

  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [pinSubmitting, setPinSubmitting] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters & Search
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [expandedUserUid, setExpandedUserUid] = useState<string | null>(null);
  const [balanceModal, setBalanceModal] = useState<{
    user: UserProfile;
    currency: 'coins' | 'gems';
    direction: 'add' | 'deduct';
  } | null>(null);
  const [balanceAmountInput, setBalanceAmountInput] = useState('');
  const [balanceReasonInput, setBalanceReasonInput] = useState('');
  const [auditModalUid, setAuditModalUid] = useState<string | null>(null);
  const [activityFilterUid, setActivityFilterUid] = useState<string>('');

  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<RoomFilter>('all');
  const [roomLevelDrafts, setRoomLevelDrafts] = useState<Record<string, string>>({});
  const [roomOwnerDrafts, setRoomOwnerDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');

  const [giftFilter, setGiftFilter] = useState<GiftFilter>('all');
  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const editingGiftIdRef = useRef<string | null>(null);
  editingGiftIdRef.current = editingGiftId;
  const [editGiftName, setEditGiftName] = useState('');
  const [editGiftPrice, setEditGiftPrice] = useState('');
  const [editGiftSubtitle, setEditGiftSubtitle] = useState('');
  const [editGiftImageUrl, setEditGiftImageUrl] = useState('');
  const [editGiftVideoUrl, setEditGiftVideoUrl] = useState('');
  const [editGiftTier, setEditGiftTier] = useState<GiftItem['tier']>('classic');
  const [editGiftCurrency, setEditGiftCurrency] = useState<'coins' | 'gems'>('coins');
  const [editGiftEnabled, setEditGiftEnabled] = useState(true);
  const [newGiftName, setNewGiftName] = useState('');
  const [newGiftPrice, setNewGiftPrice] = useState('350');
  const [newGiftSubtitle, setNewGiftSubtitle] = useState('');
  const [newGiftImageUrl, setNewGiftImageUrl] = useState('');
  const [newGiftVideoUrl, setNewGiftVideoUrl] = useState('');
  const [newGiftTier, setNewGiftTier] = useState<GiftItem['tier']>(() =>
    resolveGiftSectionByValue(350)
  );
  const [newGiftCurrency, setNewGiftCurrency] = useState<'coins' | 'gems'>('coins');
  const [newGiftEnabled, setNewGiftEnabled] = useState(true);
  const [uploadingMediaTarget, setUploadingMediaTarget] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [optimizingVideos, setOptimizingVideos] = useState(false);

  const [reportFilter, setReportFilter] = useState<ReportFilter>('open');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [inspectReportId, setInspectReportId] = useState<string | null>(null);

  const [banModalUser, setBanModalUser] = useState<UserProfile | null>(null);
  const [banType, setBanType] = useState<'temporary' | 'permanent'>('temporary');
  const [banDurationHours, setBanDurationHours] = useState<number>(24);
  const [banReason, setBanReason] = useState<string>('');

  const checkSecurityAndLoad = async (tokenOverride?: string) => {
    setError('');
    try {
      const status = await fetchAdminSecurityStatusApi(
        currentUser.uid,
        tokenOverride ?? adminToken
      );
      setSecurityStatus({
        loading: false,
        hasConfiguredPin: status.hasConfiguredPin,
        source: status.source,
      });
      const activeTok = tokenOverride ?? adminToken;
      if (status.unlocked && activeTok) {
        const res = await fetchAdminDashboardApi(currentUser.uid, activeTok);
        setDash(res);
      } else {
        setDash(null);
      }
    } catch (err) {
      setSecurityStatus((s) => ({ ...s, loading: false }));
      setError(err instanceof Error ? err.message : 'تعذر التحقق من صلاحية الإدارة.');
    }
  };

  useEffect(() => {
    void checkSecurityAndLoad();
  }, [currentUser.uid, adminToken]);

  const handleSetupPin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = pinInput.trim();
    if (clean.length < 4) {
      setError('رمز الأمان يجب أن لا يقل عن 4 أحرف أو أرقام.');
      return;
    }
    if (clean !== pinConfirmInput.trim()) {
      setError('رمز الأمان وتأكيده غير متطابقين.');
      return;
    }
    setPinSubmitting(true);
    try {
      const res = await setupAdminPinApi(currentUser.uid, clean);
      setPinInput('');
      setPinConfirmInput('');
      onAdminTokenChange(res.token);
      await checkSecurityAndLoad(res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تعيين رمز الأمان.');
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleVerifyPin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pinInput.trim()) return;
    setPinSubmitting(true);
    try {
      const res = await verifyAdminPinApi(currentUser.uid, pinInput.trim());
      setPinInput('');
      onAdminTokenChange(res.token);
      await checkSecurityAndLoad(res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'رمز أمان الإدارة غير صحيح.');
    } finally {
      setPinSubmitting(false);
    }
  };

  const runAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setError('');
    const action = String(payload.action || '');
    const targetId = typeof payload.targetId === 'string' ? payload.targetId : '';
    const prevGift = targetId
      ? dash?.giftCatalog.find((g) => g.id === targetId)
      : undefined;

    try {
      const res = await executeAdminActionApi(currentUser.uid, adminToken, payload);
      if (res.dashboard) {
        setDash(res.dashboard);

        if (action === 'delete_gift' && targetId) {
          markLocalGiftDeleted(targetId);
          saveLocalPersistedCatalog(res.dashboard.giftCatalog, [targetId]);
          onCatalogSynced?.(res.dashboard.giftCatalog.filter((g) => g.enabled !== false));
          for (const mediaUrl of [prevGift?.imageUrl, prevGift?.videoUrl]) {
            if (isLocalGiftUploadUrl(mediaUrl)) {
              void deleteMediaBlobBackup(mediaUrl);
              if (auth.currentUser?.emailVerified) {
                void deleteGiftMediaFromFirestore(mediaUrl).catch((err) =>
                  console.error('Firestore media cleanup failed:', err)
                );
              }
            }
          }
          if (auth.currentUser?.emailVerified) {
            void deleteFirestoreGift(targetId).catch((err) =>
              console.error('Firestore gift delete failed:', err)
            );
          }
        } else if (
          action === 'add_gift' ||
          action === 'update_gift' ||
          action === 'toggle_gift'
        ) {
          saveLocalPersistedCatalog(res.dashboard.giftCatalog);
          onCatalogSynced?.(res.dashboard.giftCatalog.filter((g) => g.enabled !== false));
          if (auth.currentUser?.emailVerified) {
            const targetGift =
              action === 'add_gift'
                ? res.dashboard.giftCatalog[res.dashboard.giftCatalog.length - 1]
                : res.dashboard.giftCatalog.find((g) => g.id === targetId);
            if (targetGift) {
              void upsertFirestoreGift(targetGift).catch((err) =>
                console.error('Firestore gift upsert failed:', err)
              );
            }
          }
        } else if (action === 'delete_room' && targetId) {
          removeLocalPersistedRoom(targetId);
          if (auth.currentUser?.emailVerified) {
            void deleteFirestoreRoom(targetId).catch((err) =>
              console.error('Firestore room delete failed:', err)
            );
          }
        } else if (
          targetId &&
          (action === 'feature_room' ||
            action === 'close_room' ||
            action === 'open_room' ||
            action === 'set_room_level' ||
            action === 'transfer_room_owner' ||
            action === 'resolve_report')
        ) {
          const updatedRoom = res.dashboard.rooms.find((r) => r.id === targetId);
          if (updatedRoom) {
            saveLocalPersistedRoom(updatedRoom);
            if (auth.currentUser?.emailVerified) {
              void upsertFirestoreRoom(updatedRoom).catch((err) =>
                console.error('Firestore room sync failed:', err)
              );
            }
          }
        }
      }
      setNotice(successMsg);
      await onRefreshBootstrap();
      window.setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء.';
      if (msg.includes('انتهت صلاحية') || msg.includes('رمز أمان')) {
        onAdminTokenChange('');
        setDash(null);
      }
      setError(msg);
    }
  };

  const handleAddCategory = (e: FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    void runAction({ action: 'add_category', categoryName: newCatName.trim() }, 'تمت إضافة التصنيف');
    setNewCatName('');
  };

  const handleUploadGiftMedia = async (
    file: File | undefined,
    targetKey: string,
    onUrl: (url: string) => void
  ) => {
    if (!file) return;
    setError('');
    const isVideo =
      targetKey.includes('video') ||
      targetKey.includes('vid') ||
      file.type.startsWith('video/') ||
      /\.(mp4|m4v|mov|webm)$/i.test(file.name);
    const maxBytes = isVideo ? 25 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      const maxMb = isVideo ? 25 : 5;
      setError(`حجم الملف يتجاوز الحد المسموح (${maxMb} ميجابايت). يرجى اختيار ملف أصغر.`);
      return;
    }

    setUploadingMediaTarget(targetKey);
    setUploadProgress(0);
    try {
      const res = await uploadAdminMediaApi(currentUser.uid, adminToken, file, (pct) => {
        setUploadProgress(pct);
      });
      // Immediately attach the uploaded media URL so the gift never waits on secondary backups
      onUrl(res.url);
      if (res.persistedToDb === false) {
        setNotice('تم رفع الملف مؤقتاً — تأكد من اتصال MONGODB_URI لحفظه دائماً بعد إعادة التشغيل');
      } else {
        setNotice('تم رفع وحفظ الملف بنجاح في قاعدة البيانات');
      }
      window.setTimeout(() => setNotice(''), 3500);

      // Optional non-blocking local/Firestore backup for smaller files only (avoids mobile RAM/IDB stalls)
      const shouldBackupInBackground = file.size <= 10 * 1024 * 1024;
      if (shouldBackupInBackground) {
        void (async () => {
          try {
            const finalMimeType = res.url.toLowerCase().endsWith('.mp4')
              ? 'video/mp4'
              : file.type || 'application/octet-stream';
            const backupBytes = await file.arrayBuffer();
            await saveMediaBlobBackup(res.url, finalMimeType, backupBytes);
            if (auth.currentUser?.emailVerified) {
              await uploadGiftMediaToFirestore(res.url, finalMimeType, backupBytes);
            }
          } catch (err) {
            console.warn('Background media backup skipped:', err);
          }
        })();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر رفع الملف.';
      if (msg.includes('انتهت صلاحية') || msg.includes('رمز أمان')) {
        onAdminTokenChange('');
        setDash(null);
      }
      setError(msg);
    } finally {
      setUploadingMediaTarget(null);
      setUploadProgress(null);
    }
  };

  const handleAddGift = (e: FormEvent) => {
    e.preventDefault();
    const priceNum = Math.floor(Number(newGiftPrice));
    if (!newGiftName.trim() || !Number.isFinite(priceNum) || priceNum < 1) {
      setError('يرجى إدخال اسم وسعر صحيح للهدية.');
      return;
    }
    void runAction(
      {
        action: 'add_gift',
        gift: {
          name: newGiftName.trim(),
          subtitle: newGiftSubtitle.trim() || undefined,
          price: priceNum,
          currency: newGiftCurrency,
          tier: newGiftTier,
          enabled: newGiftEnabled,
          imageUrl: newGiftImageUrl.trim() || undefined,
          videoUrl: newGiftVideoUrl.trim() || undefined,
        },
      },
      'تمت إضافة الهدية بنجاح'
    );
    setNewGiftName('');
    setNewGiftSubtitle('');
    setNewGiftImageUrl('');
    setNewGiftVideoUrl('');
    setNewGiftCurrency('coins');
    setNewGiftEnabled(true);
  };

  const filteredUsers = useMemo(() => {
    if (!dash) return [];
    const q = userSearch.trim().toLowerCase();
    return dash.users.filter((u) => {
      if (userFilter === 'vip' && (!u.vipTier || u.vipTier === 'none')) return false;
      if (userFilter === 'banned' && !u.isBanned) return false;
      if (userFilter === 'admins' && !u.isAdmin) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [dash, userSearch, userFilter]);

  const filteredRooms = useMemo(() => {
    if (!dash) return [];
    const q = roomSearch.trim().toLowerCase();
    return dash.rooms.filter((r) => {
      if (roomFilter === 'live' && r.status !== 'live') return false;
      if (roomFilter === 'ended' && r.status !== 'ended') return false;
      if (roomFilter === 'featured' && !r.isFeatured) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q) ||
        String(r.roomNumber || '').includes(q)
      );
    });
  }, [dash, roomSearch, roomFilter]);

  const filteredGifts = useMemo(() => {
    if (!dash) return [];
    return dash.giftCatalog.filter((g) => {
      if (giftFilter === 'all') return true;
      return resolveGiftSectionByValue(g.price) === giftFilter;
    });
  }, [dash, giftFilter]);

  const filteredReports = useMemo(() => {
    if (!dash) return [];
    return dash.reports.filter((rep) =>
      reportFilter === 'all' ? true : rep.status === reportFilter
    );
  }, [dash, reportFilter]);

  // Security Gate Screen (Setup on first run, or Unlock with Admin PIN)
  if (!securityStatus.loading && (!adminToken || !dash)) {
    const isSetup = !securityStatus.hasConfiguredPin;
    return (
      <div className="space-y-4" data-testid="admin-dashboard-view">
        <section
          data-testid="admin-security-gate"
          className="studio-panel rounded-3xl p-5 space-y-4 border border-amber-400/25"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-[#090612]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-base font-extrabold text-white">
                {isSetup ? 'تعيين رمز أمان الإدارة' : 'تأكيد رمز أمان الإدارة'}
              </h1>
              <p className="text-[11px] text-slate-300">
                {isSetup
                  ? 'أنشئ رمزاً سرياً لحماية عمليات الأرصدة والحظر وإدارة الغرف.'
                  : 'أدخل رمز الأمان الإداري لفتح جلسة التحكم المؤمنة (صالحة 30 دقيقة).'}
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <form onSubmit={isSetup ? handleSetupPin : handleVerifyPin} className="space-y-2.5">
            <div>
              <label htmlFor="admin-pin-input" className="mb-1 block text-[11px] text-slate-300">
                {isSetup ? 'رمز الأمان الجديد (4 أحرف/أرقام على الأقل)' : 'رمز الأمان'}
              </label>
              <input
                id="admin-pin-input"
                type="password"
                data-testid="admin-pin-input"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••••"
                autoComplete="off"
                className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0817] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            {isSetup && (
              <div>
                <label htmlFor="admin-pin-confirm" className="mb-1 block text-[11px] text-slate-300">
                  تأكيد رمز الأمان
                </label>
                <input
                  id="admin-pin-confirm"
                  type="password"
                  data-testid="admin-pin-confirm-input"
                  value={pinConfirmInput}
                  onChange={(e) => setPinConfirmInput(e.target.value)}
                  placeholder="••••••"
                  autoComplete="off"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0817] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={pinSubmitting}
              data-testid="admin-pin-submit-btn"
              className="luxe-gold-btn inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold disabled:opacity-60"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>
                {pinSubmitting
                  ? 'جاري التحقق...'
                  : isSetup
                    ? 'حفظ الرمز والمتابعة'
                    : 'فتح الإشراف'}
              </span>
            </button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-3.5" data-testid="admin-dashboard-view">
      {/* Admin Header */}
      <section className="studio-panel rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-[#070512]">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-extrabold text-white">
                الإشراف والتحكم
              </h1>
              <p className="text-[11px] text-slate-300">تحكم شامل وآمن بالمنصة</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void checkSecurityAndLoad()}
              aria-label="تحديث البيانات"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#161230] text-amber-300 hover:bg-white/10"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                onAdminTokenChange('');
                setDash(null);
              }}
              aria-label="قفل الإشراف"
              data-testid="admin-lock-btn"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-white/10 bg-[#161230] px-2.5 text-[11px] font-bold text-slate-200 hover:text-amber-300"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>قفل</span>
            </button>
          </div>
        </div>

        <div data-testid="admin-primary-owner-label" className="mt-2.5">
          <OwnerEmblem
            variant="seal"
            email={dash?.primaryOwnerEmail || PRIMARY_OWNER_EMAIL}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
          {[
            { id: 'stats', label: 'الإحصائيات' },
            { id: 'users', label: 'المستخدمون' },
            { id: 'activity', label: 'سجل الأنشطة' },
            { id: 'agents', label: 'الوكلاء' },
            { id: 'audit', label: 'مصادر الأموال' },
            { id: 'rooms', label: 'الغرف' },
            { id: 'room_league', label: 'دوري الغرف' },
            { id: 'game_leagues', label: 'دوري الألعاب' },
            { id: 'gifts', label: 'الهدايا' },
            { id: 'store', label: 'المتجر' },
            { id: 'achievements', label: 'مكافآت الإنجازات' },
            { id: 'reports', label: 'البلاغات' },
            { id: 'games', label: 'الألعاب والسجل' },
            { id: 'match_voting', label: 'مباريات التصويت' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`admin-tab-${t.id}`}
              onClick={() => setTab(t.id as AdminTab)}
              className={`min-h-[34px] rounded-xl px-2 text-[11px] font-bold truncate transition-colors ${
                tab === t.id
                  ? 'luxe-gold-btn'
                  : 'border border-white/10 bg-[#141028] text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!dash ? (
        <div className="studio-panel rounded-3xl p-8 text-center text-xs text-slate-400">
          جاري تحميل بيانات لوحة التحكم...
        </div>
      ) : tab === 'stats' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { label: 'إجمالي المستخدمين', val: dash.stats.totalUsers },
              { label: 'الغرف النشطة الآن', val: `${dash.stats.liveRooms} / ${dash.stats.totalRooms}` },
              { label: 'الذهب المتداول', val: dash.stats.totalCoinsInCirculation },
              { label: 'عائد الإدارة (33%)', val: dash.stats.totalAdminRevenue },
              { label: 'بلاغات مفتوحة', val: dash.stats.openReports },
              { label: 'حسابات محظورة', val: dash.stats.bannedUsers },
            ].map((stat) => (
              <div key={stat.label} className="studio-card rounded-2xl p-3.5 text-center">
                <p className="text-[11px] text-slate-400">{stat.label}</p>
                <p className="mt-1 font-mono-num text-base font-black text-amber-300">
                  {typeof stat.val === 'number' ? stat.val.toLocaleString('en-US') : stat.val}
                </p>
              </div>
            ))}
          </div>

          <section className="studio-panel rounded-2xl p-3.5 space-y-2">
            <h2 className="text-xs font-bold text-slate-200">أحدث الإجراءات الأمنية</h2>
            <div className="divide-y divide-white/[0.07]">
              {dash.auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-bold text-amber-300">{log.actorName}: </span>
                    <span className="text-white">{log.action} · </span>
                    <span className="text-slate-300">{log.target}</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                    {formatShortTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : tab === 'users' ? (
        <div className="space-y-2.5">
          {/* Search & Filter */}
          <div className="studio-panel rounded-2xl p-3 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="بحث بالاسم أو المعرّف أو @..."
                className="min-h-[36px] w-full rounded-xl border border-white/10 bg-[#0A0817] pr-8 pl-3 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'vip', label: 'VIP' },
                { id: 'banned', label: 'محظورون' },
                { id: 'admins', label: 'إدارة' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id as UserFilter)}
                  className={`h-7 rounded-lg text-[10px] font-bold ${
                    userFilter === f.id
                      ? 'bg-amber-400 text-[#0B0816]'
                      : 'bg-white/[0.05] text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.map((u) => {
            const expanded = expandedUserUid === u.uid;
            return (
              <div key={u.uid} className="studio-card rounded-2xl p-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setExpandedUserUid(expanded ? null : u.uid)}
                  className="flex w-full items-center justify-between gap-2 text-right"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={u.avatarUrl}
                      name={u.displayName}
                      size="sm"
                      isPrimaryOwner={Boolean(u.isPrimaryOwner)}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-white">{u.displayName}</p>
                        {u.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                        {!u.isPrimaryOwner && u.isAdmin && (
                          <span className="text-[10px] font-semibold text-violet-300">· مشرف</span>
                        )}
                        {u.isBanned && (
                          <span className="text-[10px] font-bold text-rose-400">
                            (محظور{u.banExpiresAt ? ' مؤقتاً' : ' نهائياً'})
                          </span>
                        )}
                      </div>
                      <p className="font-mono-num text-[10px] text-slate-300 truncate">
                        {u.hasUnlimitedCoins || u.isPrimaryOwner
                          ? formatUserCoins(u, { withLabel: true })
                          : `${u.coins.toLocaleString('en-US')} ذهب`}{' '}
                        · Lv.{u.level}
                        {u.email ? ` · ${u.email}` : ''}
                      </p>
                      {u.isBanned && (u.banReason || u.banExpiresAt) && (
                        <p className="mt-0.5 text-[10px] text-rose-300/90">
                          {u.banReason ? `السبب: ${u.banReason}` : ''}
                          {u.banExpiresAt
                            ? ` · ينتهي: ${new Date(u.banExpiresAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}`
                            : ' · حظر دائم'}
                        </p>
                      )}
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {expanded && (
                  <div className="space-y-2.5 border-t border-white/10 pt-2.5">
                    {/* Gold & Gems Adjustment Actions (opens amount modal) */}
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid={`admin-add-coins-${u.uid}`}
                          onClick={() => {
                            setBalanceAmountInput('');
                            setBalanceReasonInput('');
                            setBalanceModal({ user: u, currency: 'coins', direction: 'add' });
                          }}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-emerald-500/20 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                        >
                          <Coins className="h-3 w-3" /> إضافة ذهب (+)
                        </button>
                        <button
                          type="button"
                          data-testid={`admin-deduct-coins-${u.uid}`}
                          onClick={() => {
                            setBalanceAmountInput('');
                            setBalanceReasonInput('');
                            setBalanceModal({ user: u, currency: 'coins', direction: 'deduct' });
                          }}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-rose-500/20 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
                        >
                          <Coins className="h-3 w-3" /> خصم ذهب (-)
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          data-testid={`admin-add-gems-${u.uid}`}
                          onClick={() => {
                            setBalanceAmountInput('');
                            setBalanceReasonInput('');
                            setBalanceModal({ user: u, currency: 'gems', direction: 'add' });
                          }}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-teal-500/20 text-[11px] font-bold text-teal-200 hover:bg-teal-500/30"
                        >
                          <Gem className="h-3 w-3" /> جواهر (+)
                        </button>
                        <button
                          type="button"
                          data-testid={`admin-deduct-gems-${u.uid}`}
                          onClick={() => {
                            setBalanceAmountInput('');
                            setBalanceReasonInput('');
                            setBalanceModal({ user: u, currency: 'gems', direction: 'deduct' });
                          }}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-rose-500/20 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
                        >
                          <Gem className="h-3 w-3" /> جواهر (-)
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuditModalUid(u.uid)}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-teal-400/35 bg-[#120426] text-[11px] font-bold text-teal-200 hover:bg-teal-500/15"
                        >
                          مصادر الرصيد
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActivityFilterUid(u.uid);
                          setTab('activity');
                        }}
                        className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 text-[11px] font-bold text-amber-200 hover:bg-amber-500/20"
                      >
                        عرض جميع أنشطة هذا العضو
                      </button>
                      <p className="text-[10px] text-teal-300/80 font-mono-num">
                        الجواهر الحالية: {Math.max(0, Math.floor(Number(u.gems) || 0)).toLocaleString('en-US')}
                        {u.isAgent ? ' · وكيل معتمد' : ''}
                      </p>
                    </div>

                    {/* VIP Level Selector */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 shrink-0">باقة VIP:</span>
                      {(['none', 'silver', 'gold', 'royal'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() =>
                            void runAction(
                              { action: 'set_vip', targetId: u.uid, vipTier: tier },
                              `تم ضبط VIP لـ ${u.displayName}`
                            )
                          }
                          className={`flex-1 h-7 rounded-lg text-[10px] font-bold ${
                            (u.vipTier || 'none') === tier
                              ? 'bg-violet-500 text-white'
                              : 'bg-white/[0.06] text-slate-300'
                          }`}
                        >
                          {tier === 'none'
                            ? 'عادي'
                            : tier === 'silver'
                              ? 'فضي'
                              : tier === 'gold'
                                ? 'ذهبي'
                                : 'ملكي'}
                        </button>
                      ))}
                    </div>

                    {/* Moderation & Role Controls */}
                    <div className="flex flex-wrap gap-1.5">
                      {u.currentRoomId && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              { action: 'kick_from_room', targetId: u.uid },
                              `تم إخراج ${u.displayName} من الغرفة`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[10px] font-bold text-amber-200"
                        >
                          <UserMinus className="h-3 w-3" /> إخراج من الغرفة
                        </button>
                      )}
                      {u.uid !== currentUser.uid && !u.isPrimaryOwner && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(
                                { action: 'set_admin', targetId: u.uid, isAdmin: !u.isAdmin },
                                u.isAdmin ? 'تم سحب صلاحية الإشراف' : 'تم منح صلاحية مشرف'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 px-2.5 py-1.5 text-[10px] font-bold text-violet-200"
                          >
                            <Crown className="h-3 w-3" />{' '}
                            {u.isAdmin ? 'سحب الإشراف' : 'ترقية كمشرف'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (u.isBanned) {
                                void runAction(
                                  { action: 'unban_user', targetId: u.uid },
                                  'تم فك الحظر'
                                );
                              } else {
                                setBanModalUser(u);
                                setBanType('temporary');
                                setBanDurationHours(24);
                                setBanReason('');
                              }
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${
                              u.isBanned
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-rose-500/20 text-rose-200'
                            }`}
                          >
                            <Ban className="h-3 w-3" /> {u.isBanned ? 'فك حظر' : 'حظر الحساب'}
                          </button>
                          {dash?.isActorPrimaryOwner && u.email && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  { action: 'transfer_primary_owner', targetId: u.uid },
                                  `تم نقل الملكية الرئيسية إلى ${u.email}`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-[10px] font-bold text-amber-200"
                            >
                              <Shield className="h-3 w-3" /> نقل الملكية الرئيسية
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : tab === 'rooms' ? (
        <div className="space-y-3">
          <form onSubmit={handleAddCategory} className="studio-panel flex gap-2 rounded-2xl p-3 overflow-hidden">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="إضافة تصنيف غرف جديد..."
              className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0A0817] px-3 text-xs text-white"
            />
            <button type="submit" className="luxe-gold-btn min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-extrabold">
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="studio-panel rounded-2xl p-3 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder="بحث برقم الغرفة أو الاسم أو المضيف..."
                className="min-h-[36px] w-full rounded-xl border border-white/10 bg-[#0A0817] pr-8 pl-3 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'live', label: 'مباشرة' },
                { id: 'ended', label: 'مغلقة' },
                { id: 'featured', label: 'مميزة' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoomFilter(f.id as RoomFilter)}
                  className={`h-7 rounded-lg text-[10px] font-bold ${
                    roomFilter === f.id
                      ? 'bg-amber-400 text-[#0B0816]'
                      : 'bg-white/[0.05] text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredRooms.map((r) => {
            const occupied = r.seats.filter((s) => Boolean(s.occupiedByUid)).length;
            const draftLvl = roomLevelDrafts[r.id] ?? String(r.roomLevel ?? 1);
            return (
              <div key={r.id} className="studio-card rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">
                      {r.title}{' '}
                      <span className="font-mono-num text-[10px] text-amber-300">
                        #{r.roomNumber ?? 10001}
                      </span>
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {r.category} · المالك: {r.hostName} · {r.privacy === 'private' ? 'خاصة' : 'عامة'} ·{' '}
                      {r.status === 'live' ? 'مباشر' : 'مغلقة'}
                    </p>
                    <p className="font-mono-num text-[10px] text-slate-300 mt-0.5">
                      Lv.{r.roomLevel ?? 1} · مايكات {occupied}/{r.maxSeats} · مستمعون {r.listenerCount}/{r.maxListeners ?? 30} · دعم {r.giftCoinsTotal.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>

                {/* Level Adjuster + Controls */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0A0817] px-2 py-1">
                    <span className="text-[10px] text-slate-400">المستوى:</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={draftLvl}
                      onChange={(e) =>
                        setRoomLevelDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                      className="w-10 bg-transparent text-center font-mono-num text-[11px] font-bold text-amber-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          { action: 'set_room_level', targetId: r.id, roomLevel: Number(draftLvl) },
                          `تم ضبط مستوى ${r.title}`
                        )
                      }
                      className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                    >
                      حفظ
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void runAction({ action: 'feature_room', targetId: r.id }, 'تم تحديث التمييز')
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200"
                  >
                    <Sparkles className="h-3 w-3" /> {r.isFeatured ? 'إلغاء التمييز' : 'تمييز'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        { action: r.status === 'live' ? 'close_room' : 'open_room', targetId: r.id },
                        r.status === 'live' ? 'تم إغلاق الغرفة' : 'تم فتح الغرفة'
                      )
                    }
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-200"
                  >
                    {r.status === 'live' ? 'إغلاق' : 'فتح'}
                  </button>

                  {confirmDeleteRoomId === r.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteRoomId(null);
                        void runAction({ action: 'delete_room', targetId: r.id }, 'تم حذف الغرفة نهائياً');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white"
                    >
                      تأكيد الحذف
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRoomId(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200"
                    >
                      <Trash2 className="h-3 w-3" /> حذف
                    </button>
                  )}
                </div>

                {/* Room Ownership Transfer Row */}
                <div className="flex items-center gap-1.5 border-t border-white/[0.06] pt-2 overflow-hidden">
                  <span className="text-[10px] text-slate-400 shrink-0">نقل الملكية:</span>
                  <select
                    value={roomOwnerDrafts[r.id] ?? r.hostId}
                    onChange={(e) =>
                      setRoomOwnerDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    className="min-h-[30px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0A0817] px-2 text-[10.5px] text-white"
                  >
                    {dash.users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} {u.email ? `(${u.email})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const nextOwner = roomOwnerDrafts[r.id] ?? r.hostId;
                      if (!nextOwner || nextOwner === r.hostId) return;
                      void runAction(
                        { action: 'transfer_room_owner', targetId: r.id, newOwnerUid: nextOwner },
                        `تم نقل ملكية ${r.title}`
                      );
                    }}
                    className="rounded-lg bg-violet-500/25 px-2.5 py-1 text-[10px] font-bold text-violet-200 hover:bg-violet-500/35 shrink-0"
                  >
                    نقل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : tab === 'gifts' ? (
        <div className="space-y-3">
          <form
            onSubmit={handleAddGift}
            data-testid="admin-add-gift-form"
            className="studio-panel space-y-2.5 overflow-hidden rounded-2xl p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-xs font-bold text-white">إضافة هدية جديدة (صورة + سعر + فيديو عرض)</p>
              <span className="text-[10px] text-amber-300">
                التصنيف المحدد: {GiftTierLabel(newGiftTier)}
              </span>
            </div>
            <p className="rounded-lg border border-violet-300/15 bg-violet-500/10 px-2.5 py-1.5 text-[10px] leading-relaxed text-violet-100/90">
              تُحفظ البيانات الوصفية وروابط الوسائط فقط في قاعدة البيانات، بينما تُقدَّم ملفات الصور والفيديو من التخزين/CDN. متاح للمشرفين المصرّح لهم فقط.
            </p>

            <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
              <input
                type="text"
                data-testid="admin-new-gift-name"
                value={newGiftName}
                onChange={(e) => setNewGiftName(e.target.value)}
                placeholder="اسم الهدية"
                className="min-h-[36px] w-full min-w-0 rounded-xl border border-white/10 bg-[#0A0817] px-2.5 text-xs text-white"
              />
              <input
                type="number"
                data-testid="admin-new-gift-price"
                min={1}
                value={newGiftPrice}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewGiftPrice(val);
                  const num = Number(val);
                  if (Number.isFinite(num) && num >= 1) {
                    setNewGiftTier(resolveGiftSectionByValue(num));
                  }
                }}
                placeholder="السعر"
                className="min-h-[36px] w-full min-w-0 rounded-xl border border-white/10 bg-[#0A0817] px-2.5 font-mono-num text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
              <select
                data-testid="admin-new-gift-tier"
                value={newGiftTier}
                onChange={(e) => setNewGiftTier(e.target.value as GiftItem['tier'])}
                aria-label="فئة الهدية"
                className="min-h-[34px] w-full min-w-0 rounded-xl border border-white/10 bg-[#0A0817] px-2.5 text-[11px] font-semibold text-white"
              >
                <option value="classic">فئة: عادية</option>
                <option value="featured">فئة: مميزة</option>
                <option value="royal">فئة: ملكية</option>
              </select>
              <select
                data-testid="admin-new-gift-currency"
                value={newGiftCurrency}
                onChange={(e) => setNewGiftCurrency(e.target.value as 'coins' | 'gems')}
                aria-label="عملة الهدية"
                className="min-h-[34px] rounded-xl border border-white/10 bg-[#0A0817] px-2 text-[11px] font-bold text-amber-200"
              >
                <option value="coins">ذهب</option>
                <option value="gems">جواهر</option>
              </select>
              <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0A0817] px-3 text-[11px] font-semibold text-slate-200">
                <input
                  type="checkbox"
                  data-testid="admin-new-gift-enabled"
                  checked={newGiftEnabled}
                  onChange={(e) => setNewGiftEnabled(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                <span>مفعّلة</span>
              </label>
            </div>

            <input
              type="text"
              data-testid="admin-new-gift-subtitle"
              value={newGiftSubtitle}
              onChange={(e) => setNewGiftSubtitle(e.target.value)}
              placeholder="وصف مختصر للهدية (اختياري)"
              className="min-h-[34px] w-full min-w-0 rounded-xl border border-white/10 bg-[#0A0817] px-2.5 text-[11px] text-white"
            />

            {/* Image Upload & URL */}
            <div className="space-y-1.5 rounded-xl border border-white/8 bg-[#0C091A] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200 min-w-0 truncate">
                  <ImageIcon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span className="truncate">صورة الهدية (PNG / JPG / WebP)</span>
                </span>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30">
                  <Upload className="h-3 w-3" />
                  <span>{uploadingMediaTarget === 'new_image' ? 'جاري الرفع...' : 'رفع صورة'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    data-testid="admin-new-gift-image-file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadGiftMedia(file, 'new_image', setNewGiftImageUrl);
                    }}
                  />
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  data-testid="admin-new-gift-image-url"
                  value={newGiftImageUrl}
                  onChange={(e) => setNewGiftImageUrl(e.target.value)}
                  placeholder="/uploads/gifts/... أو رابط صورة مباشر"
                  className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#080614] px-2 text-[11px] text-slate-200"
                />
                {newGiftImageUrl && (
                  <GiftSvg
                    giftId="custom_preview"
                    imageUrl={newGiftImageUrl}
                    alt={newGiftName || 'معاينة'}
                    fillMode="cover"
                    className="h-12 w-12 shrink-0 rounded-xl overflow-hidden bg-black/40"
                  />
                )}
              </div>
            </div>

            {/* Video Upload & URL */}
            <div className="space-y-1.5 rounded-xl border border-white/8 bg-[#0C091A] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200 min-w-0 truncate">
                  <Film className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                  <span className="truncate">فيديو العرض الاحتفالي (MP4 / WebM)</span>
                </span>
                <label
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-500/20 px-2.5 py-1 text-[10px] font-bold text-violet-200 ${
                    uploadingMediaTarget === 'new_video'
                      ? 'cursor-wait opacity-80'
                      : 'cursor-pointer hover:bg-violet-500/30'
                  }`}
                >
                  <Upload className="h-3 w-3" />
                  <span>
                    {uploadingMediaTarget === 'new_video'
                      ? uploadProgress !== null && uploadProgress >= 100
                        ? 'جاري المعالجة...'
                        : uploadProgress !== null && uploadProgress > 0
                          ? `جاري الرفع ${uploadProgress}%`
                          : 'جاري الرفع...'
                      : 'رفع فيديو'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    data-testid="admin-new-gift-video-file"
                    disabled={uploadingMediaTarget === 'new_video'}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadGiftMedia(file, 'new_video', setNewGiftVideoUrl);
                    }}
                  />
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  data-testid="admin-new-gift-video-url"
                  value={newGiftVideoUrl}
                  onChange={(e) => setNewGiftVideoUrl(e.target.value)}
                  placeholder="/uploads/gifts/... أو رابط فيديو MP4"
                  className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#080614] px-2 text-[11px] text-slate-200"
                />
                {newGiftVideoUrl && (
                  <button
                    type="button"
                    onClick={() => setNewGiftVideoUrl('')}
                    className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                  >
                    مسح
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-testid="admin-add-gift-submit"
                className="luxe-gold-btn min-h-[38px] flex-1 rounded-xl px-4 text-xs font-extrabold"
              >
                إضافة الهدية إلى الكتالوج
              </button>
              {onPreviewGift && (newGiftVideoUrl.trim() || newGiftImageUrl.trim() || newGiftName.trim()) && (
                <button
                  type="button"
                  data-testid="admin-new-gift-preview-btn"
                  onClick={() => {
                    const priceNum = Math.max(1, Math.floor(Number(newGiftPrice) || 100));
                    onPreviewGift({
                      id: `gift_draft_${Date.now()}`,
                      name: newGiftName.trim() || 'معاينة هدية جديدة',
                      subtitle: newGiftSubtitle.trim() || 'هدية مضافة من الإدارة',
                      price: priceNum,
                      tier: newGiftTier,
                      accentHex: '#F59E0B',
                      displayMode: 'cinematic_vip',
                      imageUrl: newGiftImageUrl.trim() || undefined,
                      videoUrl: newGiftVideoUrl.trim() || undefined,
                      enabled: newGiftEnabled,
                    });
                  }}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/20 px-3.5 text-xs font-bold text-violet-100 hover:bg-violet-500/30"
                >
                  <Play className="h-3.5 w-3.5 text-amber-300" />
                  <span>معاينة العرض</span>
                </button>
              )}
            </div>
          </form>

          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-white/10 bg-[#0E0B1D] p-1">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'classic', label: 'عادية' },
              { id: 'featured', label: 'مميزة' },
              { id: 'royal', label: 'ملكية' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setGiftFilter(f.id as GiftFilter)}
                className={`h-7 rounded-lg text-[10px] font-bold ${
                  giftFilter === f.id
                    ? 'bg-amber-400 text-[#0B0816]'
                    : 'text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={optimizingVideos}
            data-testid="admin-optimize-gift-videos-btn"
            onClick={() => {
              void (async () => {
                setOptimizingVideos(true);
                setError('');
                setNotice('');
                try {
                  const res = await optimizeAdminGiftVideosApi(currentUser.uid, adminToken);
                  const savedKb = Math.max(0, Math.round((res.bytesBefore - res.bytesAfter) / 1024));
                  setNotice(
                    res.total === 0
                      ? 'لا توجد فيديوهات هدايا مرفوعة محلياً للتحسين.'
                      : res.optimized > 0
                        ? `تم تحسين ${res.optimized} من أصل ${res.total} فيديو مع توفير ${savedKb.toLocaleString('en-US')} كيلوبايت.`
                        : `الفيديوهات (${res.total}) محسّنة بالفعل بأفضل جودة وحجم.`
                  );
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'تعذر تحسين الفيديوهات.');
                } finally {
                  setOptimizingVideos(false);
                }
              })();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/35 bg-gradient-to-l from-amber-500/20 via-violet-600/20 to-amber-500/20 px-3 py-2 text-[11px] font-bold text-amber-200 transition-colors hover:border-amber-300/60 disabled:opacity-55"
          >
            <Sparkles className={`h-3.5 w-3.5 ${optimizingVideos ? 'animate-spin' : ''}`} />
            <span>
              {optimizingVideos
                ? 'جارٍ تحسين جودة فيديوهات الهدايا...'
                : 'تحسين جودة فيديوهات الهدايا (بنفس الحجم أو أقل)'}
            </span>
          </button>

          {filteredGifts.map((g: GiftItem) => {
            const isEditingGift = editingGiftId === g.id;
            const isCustomGift = g.id.startsWith('gift_custom_');
            return (
              <div key={g.id} className="studio-card rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GiftSvg
                      giftId={g.id}
                      imageUrl={g.imageUrl}
                      alt={g.name}
                      fillMode="cover"
                      className={g.imageUrl ? 'h-12 w-12 shrink-0 rounded-xl overflow-hidden' : 'h-12 w-12 shrink-0 rounded-xl bg-white/[0.04]'}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-white">{g.name}</p>
                        {g.videoUrl && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold text-violet-200 shrink-0">
                            <Film className="h-2.5 w-2.5" /> فيديو
                          </span>
                        )}
                      </div>
                      <p className={`font-mono-num text-[10px] ${g.currency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}>
                        {g.price.toLocaleString('en-US')} {g.currency === 'gems' ? 'جوهرة' : 'ذهب'} · {GiftTierLabel(g.tier)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onPreviewGift && (
                      <button
                        type="button"
                        data-testid={`admin-preview-gift-${g.id}`}
                        onClick={() => onPreviewGift(g)}
                        title="معاينة العرض الفعلي للهدية"
                        className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 px-2 py-1 text-[10px] font-bold text-violet-200 hover:bg-violet-500/30"
                      >
                        <Play className="h-3 w-3 text-amber-300" />
                        <span>معاينة</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`admin-edit-gift-${g.id}`}
                      onClick={() => {
                        if (isEditingGift) {
                          setEditingGiftId(null);
                        } else {
                          setEditingGiftId(g.id);
                          setEditGiftName(g.name);
                          setEditGiftPrice(String(g.price));
                          setEditGiftSubtitle(g.subtitle || '');
                          setEditGiftImageUrl(g.imageUrl || '');
                          setEditGiftVideoUrl(g.videoUrl || '');
                          setEditGiftTier(g.tier);
                          setEditGiftCurrency(g.currency === 'gems' ? 'gems' : 'coins');
                          setEditGiftEnabled(g.enabled !== false);
                        }
                      }}
                      className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          { action: 'toggle_gift', targetId: g.id },
                          'تم تحديث حالة الهدية'
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                        g.enabled === false
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-rose-500/20 text-rose-200'
                      }`}
                    >
                      {g.enabled === false ? 'تفعيل' : 'تعطيل'}
                    </button>
                    {isCustomGift && (
                      <button
                        type="button"
                        aria-label="حذف الهدية"
                        onClick={() =>
                          void runAction(
                            { action: 'delete_gift', targetId: g.id },
                            'تم حذف الهدية المخصصة'
                          )
                        }
                        className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditingGift && (
                  <div className="space-y-2 border-t border-white/10 pt-2.5 overflow-hidden">
                    <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-1.5">
                      <input
                        type="text"
                        value={editGiftName}
                        onChange={(e) => setEditGiftName(e.target.value)}
                        placeholder="الاسم"
                        className="min-h-[32px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0A0817] px-2 text-xs text-white"
                      />
                      <input
                        type="number"
                        min={1}
                        value={editGiftPrice}
                        onChange={(e) => setEditGiftPrice(e.target.value)}
                        placeholder="السعر"
                        className="min-h-[32px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0A0817] px-2 font-mono-num text-xs text-white"
                      />
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5">
                      <select
                        value={editGiftTier}
                        onChange={(e) => setEditGiftTier(e.target.value as GiftItem['tier'])}
                        aria-label="فئة الهدية"
                        className="min-h-[32px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0A0817] px-2 text-[11px] text-white"
                      >
                        <option value="classic">فئة: عادية</option>
                        <option value="featured">فئة: مميزة</option>
                        <option value="royal">فئة: ملكية</option>
                      </select>
                      <select
                        value={editGiftCurrency}
                        onChange={(e) => setEditGiftCurrency(e.target.value as 'coins' | 'gems')}
                        aria-label="عملة الهدية"
                        className="min-h-[32px] rounded-lg border border-white/10 bg-[#0A0817] px-2 text-[11px] font-bold text-amber-200"
                      >
                        <option value="coins">ذهب</option>
                        <option value="gems">جواهر</option>
                      </select>
                      <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-[#0A0817] px-2.5 text-[11px] text-slate-200">
                        <input
                          type="checkbox"
                          checked={editGiftEnabled}
                          onChange={(e) => setEditGiftEnabled(e.target.checked)}
                          className="h-3.5 w-3.5 accent-amber-400"
                        />
                        <span>مفعّلة</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={editGiftSubtitle}
                      onChange={(e) => setEditGiftSubtitle(e.target.value)}
                      placeholder="وصف الهدية"
                      className="min-h-[32px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0A0817] px-2 text-[11px] text-white"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={editGiftImageUrl}
                        onChange={(e) => setEditGiftImageUrl(e.target.value)}
                        placeholder="رابط الصورة"
                        className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0A0817] px-2 text-[11px] text-slate-200"
                      />
                      <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1.5 text-[10px] font-bold text-amber-200">
                        <Upload className="h-3 w-3" />
                        <span>{uploadingMediaTarget === `edit_img_${g.id}` ? '...' : 'صورة'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            const targetGiftId = g.id;
                            void handleUploadGiftMedia(file, `edit_img_${targetGiftId}`, (url) => {
                              if (editingGiftIdRef.current === targetGiftId) {
                                setEditGiftImageUrl(url);
                              }
                            });
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={editGiftVideoUrl}
                        onChange={(e) => setEditGiftVideoUrl(e.target.value)}
                        placeholder="رابط الفيديو الاحتفالي"
                        className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0A0817] px-2 text-[11px] text-slate-200"
                      />
                      <label
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-500/20 px-2 py-1.5 text-[10px] font-bold text-violet-200 ${
                          uploadingMediaTarget === `edit_vid_${g.id}`
                            ? 'cursor-wait opacity-80'
                            : 'cursor-pointer'
                        }`}
                      >
                        <Upload className="h-3 w-3" />
                        <span>
                          {uploadingMediaTarget === `edit_vid_${g.id}`
                            ? uploadProgress !== null && uploadProgress > 0 && uploadProgress < 100
                              ? `${uploadProgress}%`
                              : '...'
                            : 'فيديو'}
                        </span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          disabled={uploadingMediaTarget === `edit_vid_${g.id}`}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            const targetGiftId = g.id;
                            void handleUploadGiftMedia(file, `edit_vid_${targetGiftId}`, (url) => {
                              if (editingGiftIdRef.current === targetGiftId) {
                                setEditGiftVideoUrl(url);
                              }
                            });
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGiftId(null);
                          void runAction(
                            {
                              action: 'update_gift',
                              targetId: g.id,
                              gift: {
                                name: editGiftName,
                                subtitle: editGiftSubtitle,
                                price: Number(editGiftPrice),
                                currency: editGiftCurrency,
                                tier: editGiftTier,
                                enabled: editGiftEnabled,
                                imageUrl: editGiftImageUrl.trim(),
                                videoUrl: editGiftVideoUrl.trim(),
                              },
                            },
                            'تم تحديث بيانات ووسائط الهدية وحفظها في قاعدة البيانات'
                          );
                        }}
                        className="luxe-gold-btn min-h-[34px] flex-1 rounded-lg px-3 text-[11px] font-extrabold"
                      >
                        حفظ التعديلات
                      </button>
                      {onPreviewGift && (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewGift({
                              ...g,
                              name: editGiftName.trim() || g.name,
                              subtitle: editGiftSubtitle.trim() || g.subtitle,
                              price: Math.max(1, Math.floor(Number(editGiftPrice) || g.price)),
                              tier: editGiftTier,
                              enabled: editGiftEnabled,
                              imageUrl: editGiftImageUrl.trim() || undefined,
                              videoUrl: editGiftVideoUrl.trim() || undefined,
                            })
                          }
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/20 px-3 text-[11px] font-bold text-violet-100 hover:bg-violet-500/30"
                        >
                          <Play className="h-3 w-3 text-amber-300" />
                          <span>معاينة</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : tab === 'store' ? (
        <AdminStoreManager
          actorUid={currentUser.uid}
          adminToken={adminToken}
          storeCosmetics={dash?.storeCosmetics ?? []}
          storeThemes={dash?.storeThemes ?? []}
          storeVipPackages={dash?.storeVipPackages ?? []}
          onUpdated={(cosmetics, themes, message) => {
            setDash((prev) =>
              prev ? { ...prev, storeCosmetics: cosmetics, storeThemes: themes } : prev
            );
            setNotice(message);
            onStoreSynced?.(cosmetics, themes, dash?.storeVipPackages);
          }}
          onVipUpdated={(vipPackages, message) => {
            setDash((prev) =>
              prev ? { ...prev, storeVipPackages: vipPackages } : prev
            );
            setNotice(message);
            onStoreSynced?.(dash?.storeCosmetics ?? [], dash?.storeThemes ?? [], vipPackages);
          }}
        />
      ) : tab === 'room_league' ? (
        <AdminRoomLeagueTab
          actorUid={currentUser.uid}
          adminToken={adminToken}
          initialLeague={dash?.roomLeague ?? null}
          onLeagueUpdated={(league, message) => {
            setDash((prev) => (prev ? { ...prev, roomLeague: league } : prev));
            setNotice(message);
            onRoomLeagueSynced?.(league);
          }}
        />
      ) : tab === 'game_leagues' ? (
        <AdminGameLeaguesTab
          actorUid={currentUser.uid}
          adminToken={adminToken}
          onNotice={(message) => setNotice(message)}
        />
      ) : tab === 'achievements' ? (
        <AdminAchievementsTab
          actorUid={currentUser.uid}
          adminToken={adminToken}
          onNotice={(message) => setNotice(message)}
        />
      ) : tab === 'reports' ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-white/10 bg-[#0E0B1D] p-1">
            {[
              { id: 'open', label: 'مفتوح' },
              { id: 'resolved', label: 'مُعالج' },
              { id: 'dismissed', label: 'مُتجاهل' },
              { id: 'all', label: 'الكل' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setReportFilter(f.id as ReportFilter)}
                className={`h-7 rounded-lg text-[10px] font-bold ${
                  reportFilter === f.id
                    ? 'bg-amber-400 text-[#0B0816]'
                    : 'text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredReports.map((rep) => (
            <div key={rep.id} className="studio-card rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                  {rep.targetLabel || rep.targetId}
                </span>
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-amber-300">
                  {rep.status === 'open'
                    ? 'مفتوح'
                    : rep.status === 'resolved'
                      ? 'تمت المعالجة'
                      : 'مُتجاهل'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{rep.reason}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] text-slate-400">المُبلّغ: {rep.reporterName}</p>
                <button
                  type="button"
                  data-testid={`inspect-report-${rep.id}`}
                  onClick={() => setInspectReportId(rep.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300/45 bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Search className="h-3 w-3" /> عرض التفاصيل والأدلة
                </button>
              </div>
              {rep.status === 'open' && (
                <div className="space-y-2 border-t border-white/10 pt-2">
                  <input
                    type="text"
                    value={reportNotes[rep.id] ?? ''}
                    onChange={(e) =>
                      setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                    }
                    placeholder="ملاحظة القرار الإداري (اختياري)..."
                    className="min-h-[32px] w-full rounded-lg border border-white/10 bg-[#0A0817] px-2.5 text-[11px] text-white"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          {
                            action: 'resolve_report',
                            targetId: rep.id,
                            reason: reportNotes[rep.id] ?? '',
                            enforceAction: 'none',
                          },
                          'تمت معالجة البلاغ'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200"
                    >
                      <Check className="h-3 w-3" /> معالجة
                    </button>
                    {rep.roomId && (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            {
                              action: 'resolve_report',
                              targetId: rep.id,
                              reason: reportNotes[rep.id] ?? '',
                              enforceAction: 'close_room',
                            },
                            'تمت معالجة البلاغ وإغلاق الغرفة'
                          )
                        }
                        className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200"
                      >
                        معالجة + إغلاق الغرفة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          {
                            action: 'dismiss_report',
                            targetId: rep.id,
                            reason: reportNotes[rep.id] ?? '',
                          },
                          'تم تجاهل البلاغ'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-300"
                    >
                      <X className="h-3 w-3" /> تجاهل
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : tab === 'games' ? (
        <div className="space-y-3">
          {dash.games.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-bold text-amber-300">طاولات الألعاب</h2>
              {dash.games.map((g) => (
                <div key={g.id} className="studio-card flex items-center justify-between rounded-2xl p-3">
                  <div>
                    <p className="text-xs font-bold text-white">
                      {g.gameType} · {g.roomId || 'أونلاين'}
                    </p>
                    <p className="text-[10px] text-slate-400">{g.status}</p>
                  </div>
                  {g.status !== 'finished' && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction({ action: 'reset_game', targetId: g.id }, 'تم إنهاء اللعبة')
                      }
                      className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200"
                    >
                      إنهاء
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <h2 className="text-xs font-bold text-slate-300">سجل التدقيق الأمني الكامل</h2>
            <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/10 bg-[#141028] px-3">
              {dash.auditLogs.slice(0, 30).map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-2 py-2.5 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-bold text-amber-300">{log.actorName}: </span>
                    <span className="text-white">{log.action} — </span>
                    <span className="text-slate-300">{log.target}</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                    {formatShortTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : tab === 'match_voting' ? (
        <AdminMatchVotingTab currentUid={currentUser.uid} adminToken={adminToken} />
      ) : null}

      {tab === 'activity' && dash && (
        <AdminActivityLogTab
          currentUser={currentUser}
          adminToken={adminToken}
          users={dash.users}
          initialLogs={dash.activityLogs ?? []}
          latestActivity={latestActivity}
          filterUserUid={activityFilterUid}
          onClearUserFilter={() => setActivityFilterUid('')}
        />
      )}

      {tab === 'agents' && dash && (
        <AdminAgentsTab
          currentUser={currentUser}
          adminToken={adminToken}
          users={dash.users}
          onRefreshBootstrap={onRefreshBootstrap}
        />
      )}

      {tab === 'audit' && dash && (
        <AdminCurrencyAuditPanel
          currentUser={currentUser}
          adminToken={adminToken}
          users={dash.users}
        />
      )}

      {auditModalUid && dash && (
        <AdminCurrencyAuditPanel
          currentUser={currentUser}
          adminToken={adminToken}
          users={dash.users}
          initialTargetUid={auditModalUid}
          onCloseModal={() => setAuditModalUid(null)}
        />
      )}

      {inspectReportId && (
        <AdminReportDetailsModal
          currentUserUid={currentUser.uid}
          adminToken={adminToken}
          reportId={inspectReportId}
          onClose={() => setInspectReportId(null)}
          onExecuteAction={runAction}
        />
      )}

      {banModalUser && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setBanModalUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] space-y-3 rounded-3xl border border-rose-500/40 bg-[#1a0a28] p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-rose-200">
                <Ban className="h-4 w-4" />
                حظر {banModalUser.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setBanModalUser(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setBanType('temporary')}
                className={`h-9 rounded-xl text-xs font-bold border ${
                  banType === 'temporary'
                    ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-[#0d051a] text-slate-300'
                }`}
              >
                حظر مؤقت
              </button>
              <button
                type="button"
                onClick={() => setBanType('permanent')}
                className={`h-9 rounded-xl text-xs font-bold border ${
                  banType === 'permanent'
                    ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
                    : 'border-white/10 bg-[#0d051a] text-slate-300'
                }`}
              >
                حظر نهائي
              </button>
            </div>

            {banType === 'temporary' && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-300">مدة الحظر</label>
                <select
                  value={banDurationHours}
                  onChange={(e) => setBanDurationHours(Number(e.target.value))}
                  className="min-h-[38px] w-full rounded-xl border border-white/15 bg-[#0d051a] px-3 text-xs text-white"
                >
                  <option value={1}>ساعة واحدة</option>
                  <option value={6}>6 ساعات</option>
                  <option value={24}>يوم واحد (24 ساعة)</option>
                  <option value={72}>3 أيام</option>
                  <option value={168}>أسبوع</option>
                  <option value={720}>شهر</option>
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                سبب الحظر (يظهر للعضو المحظور)
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                rows={3}
                placeholder="اكتب سبب الحظر بوضوح..."
                className="w-full rounded-xl border border-white/15 bg-[#0d051a] p-2.5 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const cleanReason = banReason.trim() || 'مخالفة شروط الاستخدام';
                  const target = banModalUser;
                  setBanModalUser(null);
                  void runAction(
                    {
                      action: 'ban_user',
                      targetId: target.uid,
                      banType,
                      banDurationHours: banType === 'temporary' ? banDurationHours : undefined,
                      reason: cleanReason,
                    },
                    banType === 'temporary'
                      ? `تم حظر ${target.displayName} مؤقتاً`
                      : `تم حظر ${target.displayName} نهائياً`
                  );
                }}
                className="min-h-[40px] flex-1 rounded-xl bg-rose-600 text-xs font-black text-white hover:bg-rose-500"
              >
                تأكيد الحظر
              </button>
              <button
                type="button"
                onClick={() => setBanModalUser(null)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-slate-200"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {balanceModal && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="admin-balance-modal"
          dir="rtl"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setBalanceModal(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Math.abs(Math.floor(Number(balanceAmountInput)));
              if (!Number.isFinite(amt) || amt <= 0) return;
              const { user: target, currency, direction } = balanceModal;
              const signedAmt = direction === 'add' ? amt : -amt;
              const action = currency === 'gems' ? 'adjust_gems' : 'adjust_coins';
              const unitLabel = currency === 'gems' ? 'جوهرة' : 'ذهب';
              const msg =
                direction === 'add'
                  ? `تمت إضافة ${amt.toLocaleString('en-US')} ${unitLabel} لـ ${target.displayName}`
                  : `تم خصم ${amt.toLocaleString('en-US')} ${unitLabel} من ${target.displayName}`;
              const reason = balanceReasonInput.trim();
              setBalanceModal(null);
              void runAction(
                { action, targetId: target.uid, amount: signedAmt, reason },
                msg
              );
            }}
            className="w-full max-w-[360px] space-y-3 rounded-2xl border border-amber-400/35 bg-[#180a2e] p-4 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-black text-amber-200">
                {balanceModal.currency === 'gems' ? (
                  <Gem className="h-4 w-4 text-teal-300" />
                ) : (
                  <Coins className="h-4 w-4 text-amber-300" />
                )}
                <span>
                  {balanceModal.direction === 'add' ? 'إضافة' : 'خصم'}{' '}
                  {balanceModal.currency === 'gems' ? 'جواهر' : 'ذهب'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setBalanceModal(null)}
                aria-label="إغلاق"
                className="rounded-full bg-white/10 p-1 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              العضو: <strong className="text-white">{balanceModal.user.displayName}</strong>
              {' · '}
              الرصيد الحالي:{' '}
              <strong
                className={`font-mono-num ${
                  balanceModal.currency === 'gems' ? 'text-teal-300' : 'text-amber-300'
                }`}
              >
                {balanceModal.currency === 'gems'
                  ? Math.max(0, Math.floor(Number(balanceModal.user.gems) || 0)).toLocaleString('en-US')
                  : Math.max(0, Math.floor(Number(balanceModal.user.coins) || 0)).toLocaleString('en-US')}
              </strong>
            </p>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                أدخل المبلغ
              </label>
              <input
                type="number"
                min={1}
                step={1}
                autoFocus
                required
                data-testid="admin-balance-amount-input"
                value={balanceAmountInput}
                onChange={(e) => setBalanceAmountInput(e.target.value)}
                placeholder="مثال: 500"
                className="min-h-[40px] w-full rounded-xl border border-amber-300/35 bg-[#0d051a] px-3 font-mono-num text-sm text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                السبب (اختياري)
              </label>
              <input
                type="text"
                value={balanceReasonInput}
                onChange={(e) => setBalanceReasonInput(e.target.value)}
                placeholder="سبب التعديل للتدقيق..."
                className="min-h-[38px] w-full rounded-xl border border-white/15 bg-[#0d051a] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                data-testid="admin-balance-confirm-btn"
                disabled={!Math.abs(Math.floor(Number(balanceAmountInput)))}
                className={`min-h-[40px] flex-1 rounded-xl text-xs font-black text-white transition-opacity disabled:opacity-45 ${
                  balanceModal.direction === 'add'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                موافق
              </button>
              <button
                type="button"
                data-testid="admin-balance-cancel-btn"
                onClick={() => setBalanceModal(null)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-white/5 px-5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
