import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  Coins,
  Copy,
  Edit3,
  Gem,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Upload,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AdminAgentsOverview,
  AgentLedgerKind,
  UserCurrencyAuditResponse,
  UserProfile,
} from '../types';
import {
  adminAdjustAgentBalanceApi,
  adminCancelGemCodeApi,
  adminCreateGemCodesApi,
  adminUpsertAgentApi,
  fetchAdminAgentsApi,
  fetchAdminUserCurrencyAuditApi,
  uploadAdminMediaApi,
} from '../services/apiClient';
import { Avatar } from './Avatar';

function fmtDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString('ar-IQ', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function agentLedgerLabel(kind: AgentLedgerKind): string {
  switch (kind) {
    case 'admin_topup':
      return 'تزويد رصيد من المدير';
    case 'admin_deduct':
      return 'خصم رصيد من المدير';
    case 'code_issued':
      return 'إصدار أكواد شحن';
    case 'code_cancelled_refund':
      return 'استرجاع كود ملغى';
    case 'code_sold':
      return 'بيع / تفعيل كود';
    case 'direct_charge':
      return 'شحن مباشر لمستخدم';
    case 'user_transfer_in':
      return 'تحويل وارد من مستخدم';
  }
}

const IRAQ_GOV_SUGGESTIONS = [
  'بغداد',
  'البصرة',
  'أربيل',
  'الموصل',
  'النجف',
  'كربلاء',
  'بابل',
  'الأنبار',
  'كركوك',
  'ذي قار',
  'السليمانية',
  'دهوك',
  'ميسان',
  'واسط',
  'الديوانية',
  'ديالى',
  'صلاح الدين',
  'المثنى',
];

interface AdminAgentsTabProps {
  currentUser: UserProfile;
  adminToken: string;
  users: UserProfile[];
  onRefreshBootstrap: () => Promise<void>;
}

export function AdminAgentsTab({
  currentUser,
  adminToken,
  users,
  onRefreshBootstrap,
}: AdminAgentsTabProps) {
  const [subTab, setSubTab] = useState<'agents' | 'codes' | 'ledger'>('agents');
  const [overview, setOverview] = useState<AdminAgentsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Upsert Agent Modal
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [formUserIdentifier, setFormUserIdentifier] = useState('');
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formGovernorate, setFormGovernorate] = useState('بغداد');
  const [formAvatarUrl, setFormAvatarUrl] = useState('');
  const [formAgentCode, setFormAgentCode] = useState('');
  const [formInitialBalance, setFormInitialBalance] = useState('0');
  const [formIsActive, setFormIsActive] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Balance Adjust Modal
  const [balanceTargetId, setBalanceTargetId] = useState<string | null>(null);
  const [balanceMode, setBalanceMode] = useState<'topup' | 'deduct'>('topup');
  const [balanceDelta, setBalanceDelta] = useState('1000');
  const [balanceNote, setBalanceNote] = useState('');
  const [adjustingBalance, setAdjustingBalance] = useState(false);

  // Code Generator state
  const [codeAgentId, setCodeAgentId] = useState('');
  const [codeGemsAmount, setCodeGemsAmount] = useState('100');
  const [codeCount, setCodeCount] = useState('5');
  const [codeExpiresDays, setCodeExpiresDays] = useState('0');
  const [codeDeductFromAgent, setCodeDeductFromAgent] = useState(true);
  const [codeNote, setCodeNote] = useState('');
  const [creatingCodes, setCreatingCodes] = useState(false);
  const [codeStatusFilter, setCodeStatusFilter] = useState<'all' | 'available' | 'redeemed' | 'cancelled'>('all');
  const [codeAgentFilter, setCodeAgentFilter] = useState('all');
  const [ledgerAgentFilter, setLedgerAgentFilter] = useState('all');
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminAgentsApi(currentUser.uid, adminToken);
      setOverview({
        agents: res.agents,
        codes: res.codes,
        ledger: res.ledger,
        totals: res.totals,
      });
      if (!codeAgentId && res.agents.length > 0) {
        setCodeAgentId(res.agents[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الوكلاء.');
    } finally {
      setLoading(false);
    }
  }, [currentUser.uid, adminToken, codeAgentId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const openCreateAgent = () => {
    setEditingAgentId(null);
    setFormUserIdentifier('');
    setFormName('');
    setFormPhone('');
    setFormGovernorate('بغداد');
    setFormAvatarUrl('');
    setFormAgentCode('');
    setFormInitialBalance('0');
    setFormIsActive(true);
    setAgentModalOpen(true);
  };

  const openEditAgent = (agent: AdminAgentsOverview['agents'][number]) => {
    setEditingAgentId(agent.id);
    setFormUserIdentifier(agent.userCode || agent.uid);
    setFormName(agent.name);
    setFormPhone(agent.phone);
    setFormGovernorate(agent.governorate);
    setFormAvatarUrl(agent.avatarUrl);
    setFormAgentCode(agent.agentCode);
    setFormInitialBalance('0');
    setFormIsActive(agent.isActive);
    setAgentModalOpen(true);
  };

  const handleUploadAgentPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    setError('');
    try {
      const res = await uploadAdminMediaApi(currentUser.uid, adminToken, file);
      setFormAvatarUrl(res.url);
      setNotice('تم رفع صورة الوكيل بنجاح.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveAgent = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSavingAgent(true);
    try {
      const res = await adminUpsertAgentApi(currentUser.uid, adminToken, {
        agentId: editingAgentId || undefined,
        userIdentifier: editingAgentId ? undefined : formUserIdentifier.trim(),
        name: formName.trim(),
        phone: formPhone.trim(),
        governorate: formGovernorate.trim(),
        avatarUrl: formAvatarUrl.trim() || undefined,
        agentCode: formAgentCode.trim() || undefined,
        isActive: formIsActive,
        initialBalance: editingAgentId ? undefined : Math.max(0, Math.floor(Number(formInitialBalance) || 0)),
      });
      setOverview(res.overview);
      if (!codeAgentId && res.agent?.id) setCodeAgentId(res.agent.id);
      setAgentModalOpen(false);
      setNotice(editingAgentId ? 'تم تحديث بيانات الوكيل.' : 'تم تعيين الوكيل بنجاح.');
      await onRefreshBootstrap();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات الوكيل.');
    } finally {
      setSavingAgent(false);
    }
  };

  const handleAdjustBalance = async (e: FormEvent) => {
    e.preventDefault();
    if (!balanceTargetId) return;
    const rawAmount = Math.floor(Math.abs(Number(balanceDelta)));
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      setError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    const delta = balanceMode === 'deduct' ? -rawAmount : rawAmount;
    setAdjustingBalance(true);
    setError('');
    setNotice('');
    try {
      const res = await adminAdjustAgentBalanceApi(
        currentUser.uid,
        adminToken,
        balanceTargetId,
        delta,
        balanceNote.trim() || undefined
      );
      setOverview(res.overview);
      setBalanceTargetId(null);
      setBalanceNote('');
      setNotice(
        balanceMode === 'deduct'
          ? `تم خصم ${rawAmount.toLocaleString('en-US')} جوهرة من رصيد الوكيل ${res.agent.name}.`
          : `تم تزويد الوكيل ${res.agent.name} بـ ${rawAmount.toLocaleString('en-US')} جوهرة.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تعديل رصيد الوكيل.');
    } finally {
      setAdjustingBalance(false);
    }
  };

  const handleGenerateCodes = async (e: FormEvent) => {
    e.preventDefault();
    if (!codeAgentId) {
      setError('اختر الوكيل أولاً.');
      return;
    }
    setCreatingCodes(true);
    setError('');
    setNotice('');
    try {
      const res = await adminCreateGemCodesApi(currentUser.uid, adminToken, {
        agentId: codeAgentId,
        gemsAmount: Math.floor(Number(codeGemsAmount) || 0),
        count: Math.floor(Number(codeCount) || 0),
        expiresInDays: Math.floor(Number(codeExpiresDays) || 0) || undefined,
        deductFromAgent: codeDeductFromAgent,
        note: codeNote.trim() || undefined,
      });
      setOverview(res.overview);
      setCodeNote('');
      setNotice(`تم إنشاء ${res.codes.length} كود وإرسالها مباشرة للوحة الوكيل ${res.agent.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الأكواد.');
    } finally {
      setCreatingCodes(false);
    }
  };

  const handleCancelCode = async (codeId: string) => {
    setError('');
    setNotice('');
    try {
      const res = await adminCancelGemCodeApi(currentUser.uid, adminToken, codeId);
      setOverview(res.overview);
      setCancelConfirmId(null);
      setNotice('تم إلغاء الكود بنجاح واسترجاع الرصيد للوكيل (إن كان مخصوماً).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إلغاء الكود.');
    }
  };

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const filteredCodes = useMemo(() => {
    if (!overview) return [];
    return overview.codes.filter((c) => {
      if (codeStatusFilter !== 'all' && c.status !== codeStatusFilter) return false;
      if (codeAgentFilter !== 'all' && c.agentId !== codeAgentFilter) return false;
      return true;
    });
  }, [overview, codeStatusFilter, codeAgentFilter]);

  const filteredLedger = useMemo(() => {
    if (!overview) return [];
    if (ledgerAgentFilter === 'all') return overview.ledger;
    return overview.ledger.filter((l) => l.agentId === ledgerAgentFilter);
  }, [overview, ledgerAgentFilter]);

  const balanceTargetAgent = overview?.agents.find((a) => a.id === balanceTargetId) ?? null;

  return (
    <div className="space-y-4">
      {/* Top KPI summary */}
      {overview && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-teal-400/25 bg-[#1b0a36] p-3">
            <p className="text-[11px] text-white/60">الوكلاء النشطون</p>
            <p className="mt-1 font-mono-num text-lg font-extrabold text-white tabular-nums">
              {overview.totals.activeAgents} / {overview.totals.totalAgents}
            </p>
          </div>
          <div className="rounded-xl border border-teal-400/25 bg-[#1b0a36] p-3">
            <p className="text-[11px] text-white/60">إجمالي أرصدة الوكلاء</p>
            <p className="mt-1 font-mono-num text-lg font-extrabold text-teal-300 tabular-nums">
              {overview.totals.totalAgentBalance.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#1b0a36] p-3">
            <p className="text-[11px] text-white/60">أكواد متاحة / مباعة</p>
            <p className="mt-1 font-mono-num text-sm font-extrabold text-emerald-300 tabular-nums">
              {overview.totals.totalCodesAvailableValue.toLocaleString('en-US')} / {overview.totals.totalCodesSoldValue.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#1b0a36] p-3">
            <p className="text-[11px] text-white/60">شحن مباشر / مستلم</p>
            <p className="mt-1 font-mono-num text-sm font-extrabold text-amber-200 tabular-nums">
              {overview.totals.totalDirectChargedValue.toLocaleString('en-US')} / {overview.totals.totalReceivedFromUsersValue.toLocaleString('en-US')}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200">
          {notice}
        </div>
      )}

      {/* Sub-navigation + actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-[#120426] p-1">
          {(
            [
              { id: 'agents', label: 'الوكلاء' },
              { id: 'codes', label: 'أكواد الشحن' },
              { id: 'ledger', label: 'سجل المبيعات والتحويلات' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSubTab(s.id)}
              className={`h-9 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                subTab === s.id
                  ? 'bg-gradient-to-b from-teal-300 to-cyan-500 text-[#04242b]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 hover:bg-white/10"
            aria-label="تحديث"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openCreateAgent}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 px-3 text-xs font-extrabold text-[#04242b]"
          >
            <UserPlus className="h-4 w-4" />
            تعيين وكيل
          </button>
        </div>
      </div>

      {/* Sub-tab: Agents */}
      {subTab === 'agents' && (
        <div className="space-y-2.5">
          {!overview || overview.agents.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#1b0a36] py-10 text-center">
              <UserPlus className="mx-auto h-9 w-9 text-teal-300/60" />
              <p className="mt-2 text-sm font-bold text-white">لم يتم تعيين أي وكلاء بعد</p>
              <p className="mt-1 text-xs text-white/55">
                اضغط على «تعيين وكيل» لترقية مستخدم ليظهر في قائمة الشحن للمستخدمين.
              </p>
            </div>
          ) : (
            overview.agents.map((agent) => (
              <div
                key={agent.id}
                className="rounded-2xl border border-white/10 bg-[#1b0a36] p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar src={agent.avatarUrl} name={agent.name} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white">
                        {agent.name}
                        <span className="mr-2 font-mono-num text-[11px] font-bold text-teal-300">
                          #{agent.agentCode}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/65">
                        {agent.governorate} · <span dir="ltr" className="font-mono-num">{agent.phone}</span> ·{' '}
                        <span className={agent.isActive ? 'text-emerald-300' : 'text-rose-300'}>
                          {agent.isActive ? 'نشط' : 'متوقف'}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] text-white/55 font-mono-num">
                        مبيعات أكواد: {agent.totalCodesSold.toLocaleString('en-US')} · شحن مباشر:{' '}
                        {agent.totalDirectCharged.toLocaleString('en-US')} · وارد من مستخدمين:{' '}
                        {agent.totalReceivedFromUsers.toLocaleString('en-US')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-left">
                      <p className="text-[10px] text-white/55">رصيد الوكيل</p>
                      <p className="font-mono-num text-base font-extrabold text-teal-300 tabular-nums">
                        {agent.gemsBalance.toLocaleString('en-US')}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid={`agent-topup-btn-${agent.id}`}
                    onClick={() => {
                      setBalanceTargetId(agent.id);
                      setBalanceMode('topup');
                      setBalanceDelta('1000');
                      setBalanceNote('');
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    تزويد رصيد
                  </button>
                  <button
                    type="button"
                    data-testid={`agent-deduct-btn-${agent.id}`}
                    onClick={() => {
                      setBalanceTargetId(agent.id);
                      setBalanceMode('deduct');
                      setBalanceDelta('100');
                      setBalanceNote('');
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                  >
                    <Gem className="h-3.5 w-3.5" />
                    خصم رصيد
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeAgentId(agent.id);
                      setSubTab('codes');
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-500/10 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    إصدار أكواد ({agent.availableCodesCount} متاح)
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditAgent(agent)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-bold text-white/80 hover:bg-white/10"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    تعديل
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Sub-tab: Codes generator & list */}
      {subTab === 'codes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleGenerateCodes}
            className="rounded-2xl border border-teal-400/25 bg-[#1b0a36] p-4 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-white">إنشاء أكواد شحن جديدة لوكيل</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-white/65">الوكيل المستلم للأكواد</label>
                <select
                  value={codeAgentId}
                  onChange={(e) => setCodeAgentId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs font-semibold text-white"
                >
                  <option value="">اختر وكيلاً...</option>
                  {overview?.agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.agentCode}) — رصيد: {a.gemsBalance.toLocaleString('en-US')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/65">جواهر لكل كود</label>
                <input
                  type="number"
                  min={1}
                  value={codeGemsAmount}
                  onChange={(e) => setCodeGemsAmount(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-xs font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/65">العدد (1–50)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={codeCount}
                  onChange={(e) => setCodeCount(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-xs font-bold text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-white/65">صلاحية بالأيام (0 = مفتوح)</label>
                <input
                  type="number"
                  min={0}
                  value={codeExpiresDays}
                  onChange={(e) => setCodeExpiresDays(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-white/65">ملاحظة اختيارية</label>
                <input
                  type="text"
                  maxLength={120}
                  value={codeNote}
                  onChange={(e) => setCodeNote(e.target.value)}
                  placeholder="دفعة شهر ديسمبر..."
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/80">
                <input
                  type="checkbox"
                  checked={codeDeductFromAgent}
                  onChange={(e) => setCodeDeductFromAgent(e.target.checked)}
                  className="h-4 w-4 accent-teal-400"
                />
                <span>
                  خصم الإجمالي (
                  <span className="font-mono-num font-bold text-teal-300">
                    {(Math.max(0, Math.floor(Number(codeGemsAmount) || 0)) * Math.max(0, Math.floor(Number(codeCount) || 0))).toLocaleString('en-US')}
                  </span>{' '}
                  جوهرة) من رصيد الوكيل
                </span>
              </label>
              <button
                type="submit"
                disabled={creatingCodes || !codeAgentId}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 px-4 text-xs font-extrabold text-[#04242b] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {creatingCodes ? 'جارٍ الإنشاء...' : 'توليد وإرسال للوكيل'}
              </button>
            </div>
          </form>

          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={codeAgentFilter}
              onChange={(e) => setCodeAgentFilter(e.target.value)}
              className="h-9 rounded-lg border border-white/15 bg-[#120426] px-2.5 text-xs text-white"
            >
              <option value="all">كل الوكلاء</option>
              {overview?.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.agentCode})
                </option>
              ))}
            </select>
            <select
              value={codeStatusFilter}
              onChange={(e) => setCodeStatusFilter(e.target.value as typeof codeStatusFilter)}
              className="h-9 rounded-lg border border-white/15 bg-[#120426] px-2.5 text-xs text-white"
            >
              <option value="all">كل الحالات</option>
              <option value="available">متاح</option>
              <option value="redeemed">مُستخدم</option>
              <option value="cancelled">مُلغى</option>
            </select>
          </div>

          <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#1b0a36]">
            {filteredCodes.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/55">لا توجد أكواد مطابقة.</p>
            ) : (
              filteredCodes.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-mono-num text-xs font-extrabold tracking-wider text-white">
                        {c.code}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-teal-300">
                        {c.gemsAmount.toLocaleString('en-US')} جوهرة
                      </span>
                      <span className="text-[11px] text-white/60">· {c.agentName}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/55">
                      {c.status === 'available'
                        ? 'متاح للبيع'
                        : c.status === 'redeemed'
                          ? `مُستخدم بواسطة ${c.redeemedByName || ''} (#${c.redeemedByCode || ''})`
                          : 'مُلغى'}{' '}
                      · {fmtDate(c.redeemedAt || c.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopy(c.code, c.id)}
                      className="flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-white/80 hover:bg-white/10"
                    >
                      {copiedKey === c.id ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                      نسخ
                    </button>
                    {c.status === 'available' && (
                      <button
                        type="button"
                        onClick={() => setCancelConfirmId(c.id)}
                        className="flex h-8 items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        إلغاء
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sub-tab: Full sales & transfers ledger */}
      {subTab === 'ledger' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <select
              value={ledgerAgentFilter}
              onChange={(e) => setLedgerAgentFilter(e.target.value)}
              className="h-9 rounded-lg border border-white/15 bg-[#120426] px-2.5 text-xs text-white"
            >
              <option value="all">كل الوكلاء</option>
              {overview?.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.agentCode})
                </option>
              ))}
            </select>
          </div>
          <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#1b0a36]">
            {filteredLedger.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/55">لا توجد حركات مسجلة بعد.</p>
            ) : (
              filteredLedger.map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white">
                      {agentLedgerLabel(entry.kind)} ·{' '}
                      <span className="text-teal-300">{entry.agentName}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/60">
                      {entry.counterpartyName ? `${entry.counterpartyName} · ` : ''}
                      {entry.rechargeCode ? `${entry.rechargeCode} · ` : ''}
                      {fmtDate(entry.createdAt)}
                    </p>
                    {entry.note && <p className="mt-0.5 text-[11px] text-white/50">{entry.note}</p>}
                  </div>
                  <div className="shrink-0 text-left font-mono-num tabular-nums">
                    <p
                      className={`text-sm font-extrabold ${
                        entry.amount > 0
                          ? 'text-emerald-300'
                          : entry.amount < 0
                            ? 'text-rose-300'
                            : 'text-teal-300'
                      }`}
                    >
                      {entry.amount > 0
                        ? `+${entry.amount.toLocaleString('en-US')}`
                        : entry.amount < 0
                          ? entry.amount.toLocaleString('en-US')
                          : 'بيع'}
                    </p>
                    <p className="text-[10px] text-white/45">
                      الرصيد: {entry.balanceAfter.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Appoint / Edit Agent */}
      {agentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setAgentModalOpen(false)}
        >
          <form
            onSubmit={handleSaveAgent}
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-teal-400/35 bg-[#1b0a36] p-5 text-white shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {editingAgentId ? 'تعديل بيانات الوكيل' : 'تعيين وكيل جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setAgentModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-white/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!editingAgentId && (
              <div>
                <label className="mb-1 block text-xs font-bold text-white/80">
                  اختر المستخدم أو أدخل رمز الأيدي الخاص به
                </label>
                <input
                  type="text"
                  value={formUserIdentifier}
                  onChange={(e) => setFormUserIdentifier(e.target.value)}
                  list="sawtna-users-list"
                  placeholder="مثال: 15 أو @handle أو البريد"
                  required
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white"
                />
                <datalist id="sawtna-users-list">
                  {users.map((u) => (
                    <option key={u.uid} value={u.userCode || u.uid}>
                      {u.displayName} (@{u.handle})
                    </option>
                  ))}
                </datalist>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">اسم الوكيل الظاهر</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
                placeholder="مثال: وكالة النخبة - بغداد"
                className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-white/80">رقم الهاتف / واتساب</label>
                <input
                  type="text"
                  dir="ltr"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  required
                  placeholder="9647XXXXXXXXX"
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-white/80">المحافظة</label>
                <input
                  type="text"
                  list="gov-list"
                  value={formGovernorate}
                  onChange={(e) => setFormGovernorate(e.target.value)}
                  required
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white"
                />
                <datalist id="gov-list">
                  {IRAQ_GOV_SUGGESTIONS.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-white/80">رمز أيدي الوكيل (اختياري)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={formAgentCode}
                  onChange={(e) => setFormAgentCode(e.target.value.toUpperCase())}
                  placeholder="AG-101"
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-xs text-white"
                />
              </div>
              {!editingAgentId && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-white/80">رصيد جواهر افتتاحي</label>
                  <input
                    type="number"
                    min={0}
                    value={formInitialBalance}
                    onChange={(e) => setFormInitialBalance(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-xs text-white"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">صورة الوكيل</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={formAvatarUrl}
                  onChange={(e) => setFormAvatarUrl(e.target.value)}
                  placeholder="رابط الصورة أو ارفع ملفاً..."
                  className="h-10 flex-1 rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadAgentPhoto(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-teal-400/35 bg-teal-500/15 px-3 text-xs font-bold text-teal-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingPhoto ? 'رفع...' : 'رفع'}
                </button>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/80">
              <input
                type="checkbox"
                checked={formIsActive}
                onChange={(e) => setFormIsActive(e.target.checked)}
                className="h-4 w-4 accent-teal-400"
              />
              <span>وكيل نشط (يظهر للمستخدمين ويمكنه الشحن المباشر)</span>
            </label>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAgentModalOpen(false)}
                className="h-11 flex-1 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white/80"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingAgent}
                className="h-11 flex-1 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 text-xs font-extrabold text-[#04242b] disabled:opacity-50"
              >
                {savingAgent ? 'جارٍ الحفظ...' : 'حفظ الوكيل'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Adjust Agent Balance (Dedicated Top-up / Deduct) */}
      {balanceTargetAgent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setBalanceTargetId(null)}
        >
          <form
            onSubmit={handleAdjustBalance}
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className={`w-full max-w-sm rounded-2xl border bg-[#1b0a36] p-5 text-white shadow-2xl space-y-3 ${
              balanceMode === 'deduct' ? 'border-rose-400/40' : 'border-emerald-400/40'
            }`}
          >
            <h3 className="text-base font-extrabold flex items-center gap-2">
              {balanceMode === 'deduct' ? (
                <Gem className="h-4 w-4 text-rose-300" />
              ) : (
                <Plus className="h-4 w-4 text-emerald-300" />
              )}
              <span>
                {balanceMode === 'deduct'
                  ? `خصم رصيد من ${balanceTargetAgent.name}`
                  : `تزويد رصيد ${balanceTargetAgent.name}`}
              </span>
            </h3>
            <p className="text-xs text-white/65 font-mono-num">
              الرصيد الحالي: {balanceTargetAgent.gemsBalance.toLocaleString('en-US')} جوهرة
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">
                {balanceMode === 'deduct' ? 'مبلغ الخصم (جواهر)' : 'مبلغ التزويد (جواهر)'}
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={balanceDelta}
                onChange={(e) => setBalanceDelta(e.target.value)}
                required
                className="h-11 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-sm font-bold text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">السبب / الملاحظة</label>
              <input
                type="text"
                maxLength={140}
                value={balanceNote}
                onChange={(e) => setBalanceNote(e.target.value)}
                placeholder={balanceMode === 'deduct' ? 'مثال: تسوية أو استرجاع رصيد...' : 'مثال: دفعة تحويل بنكي...'}
                className="h-11 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBalanceTargetId(null)}
                className="h-11 flex-1 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white/80"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={adjustingBalance}
                className={`h-11 flex-1 rounded-xl text-xs font-extrabold disabled:opacity-50 ${
                  balanceMode === 'deduct'
                    ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white'
                    : 'bg-gradient-to-b from-emerald-300 to-emerald-500 text-[#032418]'
                }`}
              >
                {adjustingBalance
                  ? 'جارٍ التنفيذ...'
                  : balanceMode === 'deduct'
                    ? 'تأكيد الخصم'
                    : 'تأكيد التزويد'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Cancel Code Modal */}
      {cancelConfirmId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setCancelConfirmId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-sm rounded-2xl border border-rose-400/35 bg-[#1b0a36] p-5 text-white shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-white">تأكيد إلغاء الكود</h3>
            <p className="mt-2 text-xs text-white/70 leading-relaxed">
              هل تريد إلغاء هذا الكود؟ إذا كان مخصوماً من رصيد الوكيل سيتم استرجاع قيمته تلقائياً إلى رصيده.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setCancelConfirmId(null)}
                className="h-10 flex-1 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white/80"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={() => void handleCancelCode(cancelConfirmId)}
                className="h-10 flex-1 rounded-xl bg-rose-500 text-xs font-extrabold text-white"
              >
                نعم، إلغاء الكود
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AdminCurrencyAuditPanelProps {
  currentUser: UserProfile;
  adminToken: string;
  users: UserProfile[];
  initialTargetUid?: string;
  onCloseModal?: () => void;
}

export function AdminCurrencyAuditPanel({
  currentUser,
  adminToken,
  users,
  initialTargetUid,
  onCloseModal,
}: AdminCurrencyAuditPanelProps) {
  const [search, setSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string>(initialTargetUid || users[0]?.uid || '');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | 'coins' | 'gems'>('all');
  const [audit, setAudit] = useState<UserCurrencyAuditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialTargetUid) setSelectedUid(initialTargetUid);
  }, [initialTargetUid]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        (u.userCode || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const loadAudit = useCallback(async (uidToLoad: string) => {
    if (!uidToLoad) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminUserCurrencyAuditApi(currentUser.uid, adminToken, uidToLoad);
      setAudit(res.audit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل تدقيق مصادر الرصيد.');
      setAudit(null);
    } finally {
      setLoading(false);
    }
  }, [currentUser.uid, adminToken]);

  useEffect(() => {
    if (selectedUid) {
      void loadAudit(selectedUid);
    }
  }, [selectedUid, loadAudit]);

  const visibleTxs = useMemo(() => {
    if (!audit) return [];
    if (currencyFilter === 'all') return audit.transactions;
    return audit.transactions.filter((t) => (t.currency || 'coins') === currencyFilter);
  }, [audit, currencyFilter]);

  const body = (
    <div className="space-y-4">
      {!initialTargetUid && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن مستخدم بالاسم أو الأيدي أو البريد..."
              className="h-10 w-full rounded-xl border border-white/15 bg-[#120426] pr-9 pl-3 text-xs text-white"
            />
          </div>
          <select
            value={selectedUid}
            onChange={(e) => setSelectedUid(e.target.value)}
            className="h-10 w-full sm:w-64 rounded-xl border border-white/15 bg-[#120426] px-3 text-xs font-semibold text-white"
          >
            {filteredUsers.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.displayName} (ID: {u.userCode || u.handle})
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </p>
      )}

      {loading && !audit ? (
        <div className="h-40 animate-pulse rounded-2xl bg-white/5" />
      ) : audit ? (
        <>
          {/* User Header */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#1b0a36] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar src={audit.user.avatarUrl} name={audit.user.displayName} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-white">{audit.user.displayName}</p>
                <p className="text-[11px] text-white/60 font-mono-num">
                  ID: {audit.user.userCode || audit.user.uid} · @{audit.user.handle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadAudit(selectedUid)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/75"
              aria-label="تحديث"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Side-by-side Sources Summary */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Coins summary */}
            <div className="rounded-2xl border border-amber-300/25 bg-[#1b0a36] p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-300">
                  <Coins className="h-4 w-4" />
                  مصادر الذهب
                </span>
                <span className="font-mono-num text-sm font-black text-white tabular-nums">
                  {audit.coinsSummary.balance.toLocaleString('en-US')}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-white/60 font-mono-num">
                الوارد: +{audit.coinsSummary.totalIn.toLocaleString('en-US')} · المصروف: -
                {audit.coinsSummary.totalOut.toLocaleString('en-US')}
              </p>
              <div className="mt-2.5 divide-y divide-white/10">
                {audit.coinsSummary.bySource.length === 0 ? (
                  <p className="py-3 text-xs text-white/50">لا توجد حركات ذهب مسجلة.</p>
                ) : (
                  audit.coinsSummary.bySource.map((s) => (
                    <div key={s.kind} className="flex items-center justify-between py-2 text-xs">
                      <span className="text-white/85">
                        {s.label} <span className="text-white/45">({s.count})</span>
                      </span>
                      <span className="font-mono-num tabular-nums">
                        {s.totalIn > 0 && (
                          <span className="text-emerald-300 mr-2">+{s.totalIn.toLocaleString('en-US')}</span>
                        )}
                        {s.totalOut > 0 && (
                          <span className="text-rose-300">-{s.totalOut.toLocaleString('en-US')}</span>
                        )}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Gems summary */}
            <div className="rounded-2xl border border-teal-400/25 bg-[#1b0a36] p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-teal-300">
                  <Gem className="h-4 w-4" />
                  مصادر الجواهر
                </span>
                <span className="font-mono-num text-sm font-black text-white tabular-nums">
                  {audit.gemsSummary.balance.toLocaleString('en-US')}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-white/60 font-mono-num">
                الوارد: +{audit.gemsSummary.totalIn.toLocaleString('en-US')} · المصروف: -
                {audit.gemsSummary.totalOut.toLocaleString('en-US')}
              </p>
              <div className="mt-2.5 divide-y divide-white/10">
                {audit.gemsSummary.bySource.length === 0 ? (
                  <p className="py-3 text-xs text-white/50">لا توجد حركات جواهر مسجلة.</p>
                ) : (
                  audit.gemsSummary.bySource.map((s) => (
                    <div key={s.kind} className="flex items-center justify-between py-2 text-xs">
                      <span className="text-white/85">
                        {s.label} <span className="text-white/45">({s.count})</span>
                      </span>
                      <span className="font-mono-num tabular-nums">
                        {s.totalIn > 0 && (
                          <span className="text-emerald-300 mr-2">+{s.totalIn.toLocaleString('en-US')}</span>
                        )}
                        {s.totalOut > 0 && (
                          <span className="text-rose-300">-{s.totalOut.toLocaleString('en-US')}</span>
                        )}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Detailed Ledger */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white/85">
                <History className="h-4 w-4 text-teal-300" />
                السجل التفصيلي ({visibleTxs.length})
              </h4>
              <div className="flex items-center gap-1 rounded-lg bg-[#120426] p-1">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'coins', label: 'الذهب' },
                    { id: 'gems', label: 'الجواهر' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCurrencyFilter(f.id)}
                    className={`h-7 rounded px-2.5 text-[11px] font-bold ${
                      currencyFilter === f.id
                        ? 'bg-teal-400/25 text-teal-200'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#1b0a36] max-h-96 overflow-y-auto">
              {visibleTxs.length === 0 ? (
                <p className="py-8 text-center text-xs text-white/50">لا توجد حركات مطابقة.</p>
              ) : (
                visibleTxs.map((tx) => {
                  const isGems = tx.currency === 'gems';
                  const pos = tx.amount >= 0;
                  return (
                    <div key={tx.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white leading-snug">
                          <span className={isGems ? 'text-teal-300' : 'text-amber-300'}>
                            [{isGems ? 'جواهر' : 'ذهب'}]
                          </span>{' '}
                          {tx.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-white/55">
                          {fmtDate(tx.createdAt)}
                          {tx.agentName ? ` · وكيل: ${tx.agentName} (${tx.agentCode || ''})` : ''}
                          {!tx.agentName && tx.counterpartyName ? ` · طرف: ${tx.counterpartyName}` : ''}
                          {tx.rechargeCode ? ` · كود: ${tx.rechargeCode}` : ''}
                          {typeof tx.feeAmount === 'number' && tx.feeAmount > 0
                            ? ` · عمولة: ${tx.feeAmount}`
                            : ''}
                        </p>
                        {tx.note && <p className="mt-0.5 text-[11px] text-white/45">{tx.note}</p>}
                      </div>
                      <div className="shrink-0 text-left font-mono-num tabular-nums">
                        <p
                          className={`text-xs font-extrabold ${
                            pos ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {pos ? `+${tx.amount.toLocaleString('en-US')}` : tx.amount.toLocaleString('en-US')}
                        </p>
                        {typeof tx.balanceAfter === 'number' && (
                          <p className="text-[10px] text-white/45">
                            بعد: {tx.balanceAfter.toLocaleString('en-US')}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );

  if (onCloseModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
        onClick={onCloseModal}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          dir="rtl"
          className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-teal-400/35 bg-[#15052b] text-white shadow-2xl sm:rounded-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 bg-[#200a40] px-4 py-3">
            <h3 className="inline-flex items-center gap-2 text-sm font-extrabold">
              <Wallet className="h-4 w-4 text-teal-300" />
              تدقيق مصادر الذهب والجواهر
            </h3>
            <button
              type="button"
              onClick={onCloseModal}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white/75"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">{body}</div>
        </div>
      </div>
    );
  }

  return body;
}
