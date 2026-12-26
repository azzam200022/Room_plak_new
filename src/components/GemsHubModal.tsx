import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  Check,
  Copy,
  Gem,
  History,
  KeyRound,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  LookupUserPreview,
  PublicAgentInfo,
  UserProfile,
  WalletTransaction,
} from '../types';
import {
  fetchPublicAgentsApi,
  lookupGemUserApi,
  redeemGemCodeApi,
  transferGemsApi,
} from '../services/apiClient';
import { Avatar } from './Avatar';

type HubTab = 'agents' | 'redeem' | 'transfer' | 'history';

interface GemsHubModalProps {
  open: boolean;
  initialTab?: HubTab;
  currentUser: UserProfile;
  transactions: WalletTransaction[];
  agentsRefreshTick?: number;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onTransactionAdded?: (tx: WalletTransaction) => void;
  onOpenAgentPortal?: () => void;
  showToast: (msg: string) => void;
}

function sanitizeWhatsappNumber(phone: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  return digits;
}

function buildWhatsappUrl(agent: PublicAgentInfo, currentUser: UserProfile): string {
  const num = sanitizeWhatsappNumber(agent.phone);
  const myId = currentUser.userCode || currentUser.uid;
  const msg = `مرحباً ${agent.name}، أرغب بشحن جواهر في تطبيق صوتنا.\nاسمي: ${currentUser.displayName}\nرمز الأيدي الخاص بي: ${myId}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

function formatDateAr(ts: number): string {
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

export function GemsHubModal({
  open,
  initialTab = 'agents',
  currentUser,
  transactions,
  agentsRefreshTick = 0,
  onClose,
  onUserUpdated,
  onTransactionAdded,
  onOpenAgentPortal,
  showToast,
}: GemsHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [agents, setAgents] = useState<PublicAgentInfo[]>([]);
  const [governorates, setGovernorates] = useState<string[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGov, setSelectedGov] = useState<string>('الكل');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Redeem state
  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemError, setRedeemError] = useState('');
  const [redeemSuccess, setRedeemSuccess] = useState('');

  // Transfer state
  const [targetQuery, setTargetQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookedUpUser, setLookedUpUser] = useState<LookupUserPreview | null>(null);
  const [lookupSearched, setLookupSearched] = useState(false);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState('');

  const myGems = Math.max(0, Math.floor(Number(currentUser.gems) || 0));

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setRedeemError('');
      setRedeemSuccess('');
      setTransferError('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingAgents(true);
    fetchPublicAgentsApi(currentUser.uid)
      .then((res) => {
        if (!active) return;
        setAgents(res.agents);
        setGovernorates(res.governorates);
      })
      .catch(() => {
        if (!active) return;
        setAgents([]);
      })
      .finally(() => {
        if (active) setLoadingAgents(false);
      });
    return () => {
      active = false;
    };
  }, [open, currentUser.uid, agentsRefreshTick]);

  const filteredAgents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return agents.filter((a) => {
      if (selectedGov !== 'الكل' && a.governorate !== selectedGov) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.agentCode.toLowerCase().includes(q) ||
        a.governorate.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q)
      );
    });
  }, [agents, searchQuery, selectedGov]);

  const gemTransactions = useMemo(
    () => transactions.filter((t) => t.currency === 'gems'),
    [transactions]
  );

  const numericTransferAmount = Math.max(0, Math.floor(Number(transferAmount) || 0));
  const isTargetAgent = Boolean(lookedUpUser?.isAgent);
  const calculatedFee =
    numericTransferAmount > 0 && lookedUpUser && !isTargetAgent
      ? Math.max(1, Math.ceil(numericTransferAmount * 0.1))
      : 0;
  const calculatedNet = Math.max(0, numericTransferAmount - calculatedFee);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      showToast(`تم نسخ ${text}`);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showToast('تعذر النسخ تلقائياً');
    }
  };

  const handleRedeem = async (e: FormEvent) => {
    e.preventDefault();
    setRedeemError('');
    setRedeemSuccess('');
    const clean = codeInput.trim();
    if (!clean) {
      setRedeemError('يرجى إدخال كود الشحن.');
      return;
    }
    setRedeeming(true);
    try {
      const res = await redeemGemCodeApi(currentUser.uid, clean);
      onUserUpdated(res.user);
      if (res.tx && onTransactionAdded) onTransactionAdded(res.tx);
      setCodeInput('');
      setRedeemSuccess(
        `تم شحن ${res.gemsAdded.toLocaleString('en-US')} جوهرة بنجاح من الوكيل ${res.agentName}.`
      );
      showToast(`+${res.gemsAdded.toLocaleString('en-US')} جوهرة`);
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : 'تعذر تفعيل الكود.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleLookupRecipient = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? targetQuery).trim();
    setTransferError('');
    setLookupSearched(false);
    if (!q) {
      setLookedUpUser(null);
      return;
    }
    setLookupLoading(true);
    try {
      const res = await lookupGemUserApi(currentUser.uid, q);
      setLookedUpUser(res.user);
      setLookupSearched(true);
    } catch {
      setLookedUpUser(null);
      setLookupSearched(true);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTransferError('');
    if (!lookedUpUser) {
      setTransferError('يرجى البحث عن المستلم أولاً.');
      return;
    }
    if (numericTransferAmount <= 0) {
      setTransferError('يرجى إدخال عدد جواهر صحيح.');
      return;
    }
    if (!isTargetAgent && numericTransferAmount < 2) {
      setTransferError('الحد الأدنى للإرسال بين المستخدمين هو جوهرتان.');
      return;
    }
    if (numericTransferAmount > myGems) {
      setTransferError('رصيد الجواهر غير كافٍ.');
      return;
    }
    setTransferring(true);
    try {
      const res = await transferGemsApi(
        currentUser.uid,
        lookedUpUser.uid,
        numericTransferAmount,
        transferNote.trim() || undefined
      );
      onUserUpdated(res.sender);
      if (res.tx && onTransactionAdded) onTransactionAdded(res.tx);
      setTransferAmount('');
      setTransferNote('');
      showToast(
        res.isToAgent
          ? `تم تحويل ${res.netAmount.toLocaleString('en-US')} جوهرة للوكيل بدون عمولة`
          : `تم إرسال ${res.netAmount.toLocaleString('en-US')} جوهرة (عمولة ${res.feeAmount})`
      );
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'تعذر تنفيذ التحويل.');
    } finally {
      setTransferring(false);
    }
  };

  const handleQuickTransferToAgent = (agent: PublicAgentInfo) => {
    setTargetQuery(agent.agentCode);
    setTab('transfer');
    void handleLookupRecipient(agent.agentCode);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-[#120426] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="الوكلاء ومركز شحن الجواهر"
      dir="rtl"
    >
      {/* Full-Screen Sticky Header */}
      <header className="shrink-0 border-b border-white/10 bg-[#1e083c] px-4 pt-3 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="رجوع"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition-colors hover:bg-white/10"
            >
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-300 via-cyan-400 to-sky-600 text-[#062a33] shadow">
              <Gem className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold text-white sm:text-lg leading-tight">
                الوكلاء وشحن الجواهر
              </h1>
              <p className="text-xs text-teal-200/85 font-mono-num tabular-nums">
                رصيدك: {myGems.toLocaleString('en-US')} جوهرة
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {currentUser.isAgent && onOpenAgentPortal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAgentPortal();
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-teal-400/45 bg-teal-500/15 px-3 text-xs font-bold text-teal-200 transition-colors hover:bg-teal-500/25 whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>بوابة الوكيل</span>
              </button>
            )}
          </div>
        </div>

        {/* Full-Width Segmented Tabs */}
        <div className="mx-auto mt-3 max-w-5xl">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#110324] p-1">
            {(
              [
                { id: 'agents', label: 'الوكلاء', icon: Users },
                { id: 'redeem', label: 'شحن بكود', icon: KeyRound },
                { id: 'transfer', label: 'تحويل', icon: ArrowLeftRight },
                { id: 'history', label: 'السجل', icon: History },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-b from-teal-300 to-cyan-500 text-[#04242b] shadow-sm'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Full-Screen Scrollable Body */}
      <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
        <div className={`mx-auto w-full ${tab === 'agents' ? 'max-w-5xl' : 'max-w-2xl'}`}>
          {tab === 'agents' && (
            <div className="space-y-4">
              {/* Top Info & My ID Copy Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-teal-400/25 bg-[#1d083b] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-white/80 sm:text-sm">
                  تواصل مع أي وكيل معتمد عبر واتساب لشراء كود جواهر أو شحن حسابك مباشرة.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(String(currentUser.userCode || currentUser.uid), 'my-user-id')
                  }
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-400/40 bg-teal-500/15 px-3.5 text-xs font-bold text-teal-200 transition-colors hover:bg-teal-500/25"
                >
                  <span>رمز حسابك:</span>
                  <span className="font-mono-num tabular-nums text-white">
                    {currentUser.userCode || currentUser.uid}
                  </span>
                  {copiedId === 'my-user-id' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {/* Search & Gov Filter */}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث باسم الوكيل أو الأيدي الخاص به أو رقم الهاتف..."
                    className="h-11 w-full rounded-xl border border-white/15 bg-[#1a0734] pr-10 pl-3 text-sm text-white placeholder:text-white/40 focus:border-teal-400/60 focus:outline-none"
                  />
                </div>
                <select
                  value={selectedGov}
                  onChange={(e) => setSelectedGov(e.target.value)}
                  aria-label="تصفية حسب المحافظة"
                  className="h-11 w-full rounded-xl border border-white/15 bg-[#1a0734] px-3 text-xs font-semibold text-white focus:border-teal-400/60 focus:outline-none sm:w-48"
                >
                  <option value="الكل">كل المحافظات ({agents.length})</option>
                  {governorates.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Governorate Filter Chips */}
              {governorates.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {['الكل', ...governorates].map((gov) => {
                    const active = selectedGov === gov;
                    return (
                      <button
                        key={gov}
                        type="button"
                        onClick={() => setSelectedGov(gov)}
                        className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                          active
                            ? 'bg-teal-400 text-[#04242b]'
                            : 'border border-white/10 bg-[#1c0839] text-white/75 hover:bg-white/10'
                        }`}
                      >
                        {gov === 'الكل' ? 'كل المحافظات' : gov}
                      </button>
                    );
                  })}
                </div>
              )}

              {loadingAgents ? (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((k) => (
                    <div
                      key={k}
                      className="h-40 animate-pulse rounded-2xl border border-white/5 bg-white/5"
                    />
                  ))}
                </div>
              ) : filteredAgents.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#1d083b] px-4 py-14 text-center">
                  <Users className="mx-auto h-11 w-11 text-teal-300/60" />
                  <p className="mt-3 text-base font-bold text-white">
                    {agents.length === 0
                      ? 'لا يوجد وكلاء معتمدون متاحون حالياً'
                      : 'لا توجد نتائج مطابقة للبحث'}
                  </p>
                  <p className="mt-1.5 text-xs text-white/60 sm:text-sm">
                    {agents.length === 0
                      ? 'سيقوم مدير التطبيق بإضافة الوكلاء المعتمدين قريباً، ويمكنك الشحن بكود إن كان لديك واحد.'
                      : 'جرّب البحث باسم آخر أو اختر كل المحافظات.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('redeem')}
                    className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 px-5 text-xs font-extrabold text-[#04242b]"
                  >
                    <KeyRound className="h-4 w-4" />
                    لدي كود شحن
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                  {filteredAgents.map((agent) => (
                    <div
                      key={agent.id}
                      className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-[#1f0940] p-4 transition-colors hover:border-teal-400/45"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="relative shrink-0">
                          <Avatar
                            src={agent.avatarUrl}
                            name={agent.name}
                            size="lg"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="truncate text-sm font-extrabold text-white">
                              {agent.name}
                            </h3>
                            <BadgeCheck className="h-4 w-4 shrink-0 text-teal-300" aria-label="وكيل معتمد" />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/70">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-teal-300/80" />
                              {agent.governorate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(agent.agentCode, agent.id)}
                              className="inline-flex items-center gap-1 font-mono-num tabular-nums text-teal-300 hover:text-teal-200"
                            >
                              <span>ID: {agent.agentCode}</span>
                              {copiedId === agent.id ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-white/75 font-mono-num tabular-nums" dir="ltr">
                            <Phone className="h-3 w-3 text-teal-300/75" />
                            <span>{agent.phone}</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <a
                          href={buildWhatsappUrl(agent, currentUser)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-400"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          مراسلة واتساب
                        </a>
                        <button
                          type="button"
                          onClick={() => handleQuickTransferToAgent(agent)}
                          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-teal-400/35 bg-teal-500/10 px-3 text-xs font-bold text-teal-200 transition-colors hover:bg-teal-500/20"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          تحويل (0% عمولة)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'redeem' && (
            <form onSubmit={handleRedeem} className="space-y-4">
              <div className="rounded-2xl border border-teal-400/25 bg-[#220c45] p-4">
                <h3 className="text-sm font-extrabold text-white">تفعيل كود شحن الجواهر</h3>
                <p className="mt-1 text-xs text-white/65 leading-relaxed">
                  أدخل كود الشراء الذي استلمته من أحد الوكلاء المعتمدين ليتم إضافة الجواهر لحسابك فوراً.
                </p>

                <div className="mt-3.5">
                  <label htmlFor="gem-code-input" className="mb-1.5 block text-xs font-bold text-white/80">
                    كود الشراء
                  </label>
                  <input
                    id="gem-code-input"
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="SWTN-XXXX-XXXX"
                    dir="ltr"
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="h-12 w-full rounded-xl border border-white/15 bg-[#120426] px-4 text-center font-mono-num text-base font-bold tracking-widest text-teal-200 placeholder:text-white/30 focus:border-teal-400 focus:outline-none"
                  />
                </div>

                {redeemError && (
                  <p className="mt-2.5 text-xs font-semibold text-rose-300">{redeemError}</p>
                )}
                {redeemSuccess && (
                  <p className="mt-2.5 text-xs font-semibold text-emerald-300">{redeemSuccess}</p>
                )}

                <button
                  type="submit"
                  disabled={redeeming || !codeInput.trim()}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 text-sm font-extrabold text-[#04242b] transition-opacity disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  {redeeming ? 'جارٍ التحقق من الكود...' : 'تفعيل وإضافة الجواهر'}
                </button>
              </div>
            </form>
          )}

          {tab === 'transfer' && (
            <form onSubmit={handleTransferSubmit} className="space-y-3.5">
              <div className="rounded-2xl border border-white/10 bg-[#220c45] p-3.5 text-xs text-white/75 leading-relaxed">
                عند الإرسال إلى <strong className="text-white">مستخدم عادي</strong> تُطبق عمولة
                <span className="mx-1 font-mono-num font-bold text-amber-300">10%</span>، بينما
                التحويل إلى <strong className="text-teal-300">وكيل معتمد مجاني 0%</strong>.
              </div>

              <div>
                <label htmlFor="gem-transfer-target" className="mb-1.5 block text-xs font-bold text-white/80">
                  أيدي المستخدم أو رمز الوكيل
                </label>
                <div className="flex gap-2">
                  <input
                    id="gem-transfer-target"
                    type="text"
                    value={targetQuery}
                    onChange={(e) => {
                      setTargetQuery(e.target.value);
                      setLookedUpUser(null);
                      setLookupSearched(false);
                    }}
                    placeholder="مثال: 42 أو AG-101 أو @name"
                    className="h-11 flex-1 rounded-xl border border-white/15 bg-[#120426] px-3 text-sm text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookupRecipient()}
                    disabled={lookupLoading || !targetQuery.trim()}
                    className="h-11 shrink-0 rounded-xl border border-teal-400/40 bg-teal-500/15 px-4 text-xs font-bold text-teal-200 hover:bg-teal-500/25 disabled:opacity-50"
                  >
                    {lookupLoading ? 'بحث...' : 'بحث'}
                  </button>
                </div>

                {lookedUpUser && (
                  <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-teal-400/30 bg-[#140529] p-2.5">
                    <Avatar src={lookedUpUser.avatarUrl} name={lookedUpUser.displayName} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-white">
                          {lookedUpUser.isAgent ? lookedUpUser.agentName || lookedUpUser.displayName : lookedUpUser.displayName}
                        </span>
                        {lookedUpUser.isAgent && (
                          <BadgeCheck className="h-4 w-4 shrink-0 text-teal-300" />
                        )}
                      </div>
                      <p className="text-[11px] text-white/65">
                        {lookedUpUser.isAgent
                          ? `وكيل معتمد · ${lookedUpUser.agentGovernorate || ''} · 0% عمولة`
                          : `مستخدم · ID: ${lookedUpUser.userCode || lookedUpUser.handle} · عمولة 10%`}
                      </p>
                    </div>
                  </div>
                )}

                {lookupSearched && !lookedUpUser && (
                  <p className="mt-2 text-xs font-semibold text-rose-300">
                    لم يتم العثور على حساب بهذا المعرّف.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="gem-transfer-amount" className="mb-1.5 block text-xs font-bold text-white/80">
                  عدد الجواهر
                </label>
                <input
                  id="gem-transfer-amount"
                  type="number"
                  min={1}
                  max={myGems > 0 ? myGems : 10000000}
                  step={1}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="أدخل الكمية"
                  className="h-11 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-sm font-bold text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="gem-transfer-note" className="mb-1.5 block text-xs font-bold text-white/80">
                  ملاحظة اختيارية
                </label>
                <input
                  id="gem-transfer-note"
                  type="text"
                  maxLength={120}
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="سبب التحويل أو مرجع..."
                  className="h-11 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none"
                />
              </div>

              {lookedUpUser && numericTransferAmount > 0 && (
                <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#140529] px-3.5 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <span className="text-white/65">المبلغ المخصوم من رصيدك</span>
                    <span className="font-mono-num font-bold text-white">
                      {numericTransferAmount.toLocaleString('en-US')} جوهرة
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-white/65">
                      العمولة ({isTargetAgent ? 'وكيل معتمد 0%' : 'تحويل لمستخدم 10%'})
                    </span>
                    <span className={`font-mono-num font-bold ${isTargetAgent ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {calculatedFee.toLocaleString('en-US')} جوهرة
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-white/80 font-bold">الصافي الذي يصل للمستلم</span>
                    <span className="font-mono-num font-extrabold text-teal-300">
                      {calculatedNet.toLocaleString('en-US')} جوهرة
                    </span>
                  </div>
                </div>
              )}

              {transferError && (
                <p className="text-xs font-semibold text-rose-300">{transferError}</p>
              )}

              <button
                type="submit"
                disabled={transferring || !lookedUpUser || numericTransferAmount <= 0}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 text-sm font-extrabold text-[#04242b] transition-opacity disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {transferring ? 'جارٍ تنفيذ التحويل...' : 'تأكيد تحويل الجواهر'}
              </button>
            </form>
          )}

          {tab === 'history' && (
            <div className="space-y-2">
              {gemTransactions.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#220c45]/60 px-4 py-10 text-center">
                  <History className="mx-auto h-8 w-8 text-white/40" />
                  <p className="mt-2 text-sm font-bold text-white">لا توجد حركات جواهر بعد</p>
                  <p className="mt-1 text-xs text-white/55">
                    ستظهر هنا جميع عمليات الشحن والتحويل والمشتريات بالجواهر.
                  </p>
                </div>
              ) : (
                gemTransactions.map((tx) => {
                  const positive = tx.amount >= 0;
                  return (
                    <div
                      key={tx.id}
                      className="flex items-start justify-between gap-3 border-b border-white/10 py-3 last:border-b-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white leading-snug">{tx.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-white/55">
                          <span>{formatDateAr(tx.createdAt)}</span>
                          {tx.rechargeCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num text-teal-300/90">{tx.rechargeCode}</span>
                            </>
                          )}
                          {typeof tx.feeAmount === 'number' && tx.feeAmount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num text-amber-300/90">
                                عمولة {tx.feeAmount.toLocaleString('en-US')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-left font-mono-num tabular-nums">
                        <p
                          className={`text-sm font-extrabold ${
                            positive ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {positive ? `+${tx.amount.toLocaleString('en-US')}` : tx.amount.toLocaleString('en-US')}
                        </p>
                        {typeof tx.balanceAfter === 'number' && (
                          <p className="text-[10px] text-white/45">
                            الرصيد: {tx.balanceAfter.toLocaleString('en-US')}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
