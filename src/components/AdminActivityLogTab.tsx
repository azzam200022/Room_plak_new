import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Coins,
  Film,
  Gamepad2,
  Gift,
  MessageCircle,
  Radio,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  MemberActivityCategory,
  MemberActivityEntry,
  UserProfile,
} from '../types';
import { fetchAdminActivityLogsApi } from '../services/apiClient';
import { Avatar } from './Avatar';

interface AdminActivityLogTabProps {
  currentUser: UserProfile;
  adminToken: string;
  users: UserProfile[];
  initialLogs: MemberActivityEntry[];
  latestActivity?: MemberActivityEntry | null;
  filterUserUid?: string;
  onClearUserFilter?: () => void;
}

const CATEGORY_META: Record<
  MemberActivityCategory,
  { label: string; colorClass: string; icon: typeof Activity }
> = {
  room: { label: 'الغرف', colorClass: 'text-sky-300 bg-sky-500/15 border-sky-400/30', icon: Radio },
  chat: { label: 'المحادثات', colorClass: 'text-indigo-200 bg-indigo-500/15 border-indigo-400/30', icon: MessageCircle },
  gift: { label: 'الهدايا', colorClass: 'text-pink-200 bg-pink-500/15 border-pink-400/30', icon: Gift },
  economy: { label: 'المالية والجواهر', colorClass: 'text-teal-200 bg-teal-500/15 border-teal-400/30', icon: Coins },
  feed: { label: 'المنشورات والريلز', colorClass: 'text-amber-200 bg-amber-500/15 border-amber-400/30', icon: Film },
  social: { label: 'الأصدقاء', colorClass: 'text-emerald-200 bg-emerald-500/15 border-emerald-400/30', icon: Users },
  game: { label: 'الألعاب', colorClass: 'text-purple-200 bg-purple-500/15 border-purple-400/30', icon: Gamepad2 },
  auth: { label: 'الحسابات', colorClass: 'text-cyan-200 bg-cyan-500/15 border-cyan-400/30', icon: UserCheck },
  report: { label: 'البلاغات', colorClass: 'text-rose-200 bg-rose-500/15 border-rose-400/30', icon: ShieldAlert },
  admin: { label: 'الإدارة', colorClass: 'text-amber-300 bg-amber-500/20 border-amber-400/40', icon: Shield },
};

const CATEGORY_ORDER: Array<'all' | MemberActivityCategory> = [
  'all',
  'room',
  'chat',
  'economy',
  'gift',
  'feed',
  'social',
  'game',
  'auth',
  'report',
  'admin',
];

function formatFullTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('ar-IQ', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AdminActivityLogTab({
  currentUser,
  adminToken,
  users,
  initialLogs,
  latestActivity,
  filterUserUid,
  onClearUserFilter,
}: AdminActivityLogTabProps) {
  const [logs, setLogs] = useState<MemberActivityEntry[]>(initialLogs);
  const [category, setCategory] = useState<'all' | MemberActivityCategory>('all');
  const [selectedUid, setSelectedUid] = useState<string>(filterUserUid || '');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (filterUserUid !== undefined) {
      setSelectedUid(filterUserUid);
    }
  }, [filterUserUid]);

  const loadLogs = useCallback(
    async (opts?: { cat?: 'all' | MemberActivityCategory; uid?: string; q?: string }) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchAdminActivityLogsApi(currentUser.uid, adminToken, {
          category: opts?.cat ?? category,
          targetUid: (opts?.uid ?? selectedUid) || undefined,
          q: (opts?.q ?? search).trim() || undefined,
          limit: 400,
        });
        setLogs(res.logs);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تحميل سجل أنشطة الأعضاء.');
      } finally {
        setLoading(false);
      }
    },
    [currentUser.uid, adminToken, category, selectedUid, search]
  );

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  // Append real-time WebSocket activity entries immediately
  useEffect(() => {
    if (!latestActivity) return;
    setLogs((prev) => {
      if (prev.some((item) => item.id === latestActivity.id)) return prev;
      return [latestActivity, ...prev].slice(0, 500);
    });
  }, [latestActivity]);

  const visibleLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (selectedUid && entry.actorUid !== selectedUid && entry.targetUid !== selectedUid) {
        return false;
      }
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        (entry.actorCode || '').toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        (entry.targetName || '').toLowerCase().includes(q) ||
        (entry.roomTitle || '').toLowerCase().includes(q)
      );
    });
  }, [logs, category, selectedUid, search]);

  const summary = useMemo(() => {
    let roomChat = 0;
    let economyGift = 0;
    let feedSocial = 0;
    for (const item of logs) {
      if (item.category === 'room' || item.category === 'chat') roomChat += 1;
      else if (item.category === 'economy' || item.category === 'gift') economyGift += 1;
      else if (item.category === 'feed' || item.category === 'social') feedSocial += 1;
    }
    return {
      total: logs.length,
      roomChat,
      economyGift,
      feedSocial,
    };
  }, [logs]);

  return (
    <div className="space-y-3" data-testid="admin-activity-log-tab">
      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#181231] p-3">
          <p className="text-[11px] text-slate-400">إجمالي الحركات</p>
          <p className="mt-1 font-mono-num text-base font-extrabold text-amber-300 tabular-nums">
            {summary.total.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#181231] p-3">
          <p className="text-[11px] text-slate-400">غرف ومحادثات</p>
          <p className="mt-1 font-mono-num text-base font-extrabold text-sky-300 tabular-nums">
            {summary.roomChat.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#181231] p-3">
          <p className="text-[11px] text-slate-400">مالية وهدايا</p>
          <p className="mt-1 font-mono-num text-base font-extrabold text-teal-300 tabular-nums">
            {summary.economyGift.toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#181231] p-3">
          <p className="text-[11px] text-slate-400">منشورات وتفاعل</p>
          <p className="mt-1 font-mono-num text-base font-extrabold text-emerald-300 tabular-nums">
            {summary.feedSocial.toLocaleString('en-US')}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="studio-panel rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم عضو، آيدي، غرفة، رسالة، هدية، كود..."
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0A0817] pr-9 pl-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={selectedUid}
              onChange={(e) => setSelectedUid(e.target.value)}
              aria-label="تصفية حسب العضو"
              className="h-10 flex-1 rounded-xl border border-white/10 bg-[#0A0817] px-2.5 text-xs text-white sm:w-48"
            >
              <option value="">كل الأعضاء</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName} (#{u.userCode || u.handle})
                </option>
              ))}
            </select>
            {selectedUid && (
              <button
                type="button"
                onClick={() => {
                  setSelectedUid('');
                  onClearUserFilter?.();
                }}
                aria-label="إلغاء تصفية العضو"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadLogs()}
              aria-label="تحديث السجل"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#161230] text-amber-300 hover:bg-white/10"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORY_ORDER.map((cat) => {
            const active = category === cat;
            const label = cat === 'all' ? 'الكل' : CATEGORY_META[cat].label;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  active
                    ? 'luxe-gold-btn'
                    : 'border border-white/10 bg-[#141028] text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Timeline List */}
      <div className="rounded-2xl border border-white/10 bg-[#141028] divide-y divide-white/[0.06]">
        {visibleLogs.length === 0 ? (
          <div className="py-12 text-center px-4">
            <Activity className="mx-auto h-9 w-9 text-slate-500" />
            <p className="mt-2 text-sm font-bold text-white">لا توجد أنشطة مطابقة حالياً</p>
            <p className="mt-1 text-xs text-slate-400">
              ستظهر هنا تلقائياً كل حركة يقوم بها الأعضاء داخل الغرف والمحادثات والمتجر والألعاب والمنشورات.
            </p>
          </div>
        ) : (
          visibleLogs.map((entry) => {
            const meta = CATEGORY_META[entry.category] ?? CATEGORY_META.admin;
            const Icon = meta.icon;
            return (
              <div
                key={entry.id}
                className="flex items-start gap-2.5 px-3 py-3 transition-colors hover:bg-white/[0.03]"
              >
                <div className="shrink-0 pt-0.5">
                  <Avatar src={entry.actorAvatar || ''} name={entry.actorName} size="sm" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-xs font-extrabold text-white truncate">
                        {entry.actorName}
                      </span>
                      {entry.actorCode && (
                        <span className="font-mono-num text-[10px] text-slate-400">
                          #{entry.actorCode}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${meta.colorClass}`}
                      >
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        {meta.label}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400 shrink-0 tabular-nums">
                      {formatFullTime(entry.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-amber-200">{entry.action}</p>
                  {entry.details && (
                    <p className="text-[11px] leading-relaxed text-slate-200 break-words">
                      {entry.details}
                    </p>
                  )}

                  {(entry.targetName || entry.roomTitle) && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] text-slate-400">
                      {entry.targetName && (
                        <span>
                          الهدف: <strong className="text-slate-200">{entry.targetName}</strong>
                        </span>
                      )}
                      {entry.roomTitle && (
                        <span>
                          الغرفة: <strong className="text-sky-200">{entry.roomTitle}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
