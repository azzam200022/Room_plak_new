import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Gem,
  History,
  KeyRound,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AgentLedgerKind, AgentPortalPayload, LookupUserPreview, UserProfile } from '../types';
import {
  agentDirectChargeApi,
  fetchAgentPortalApi,
  lookupGemUserApi,
} from '../services/apiClient';
import { Avatar } from './Avatar';

type PortalTab = 'codes' | 'direct' | 'ledger';
type CodeFilter = 'all' | 'available' | 'redeemed' | 'cancelled';

interface AgentPortalModalProps {
  open: boolean;
  currentUser: UserProfile;
  refreshTick?: number;
  onClose: () => void;
  showToast: (msg: string) => void;
}

function formatDate(ts: number): string {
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

function ledgerKindLabel(kind: AgentLedgerKind): string {
  switch (kind) {
    case 'admin_topup':
      return 'إضافة رصيد من المدير';
    case 'admin_deduct':
      return 'خصم رصيد من المدير';
    case 'code_issued':
      return 'إصدار أكواد شحن';
    case 'code_cancelled_refund':
      return 'استرجاع كود ملغى';
    case 'code_sold':
      return 'تفعيل كود من مستخدم';
    case 'direct_charge':
      return 'شحن مباشر لمستخدم';
    case 'user_transfer_in':
      return 'تحويل وارد من مستخدم';
  }
}

export function AgentPortalModal({
  open,
  currentUser,
  refreshTick = 0,
  onClose,
  showToast,
}: AgentPortalModalProps) {
  const [tab, setTab] = useState<PortalTab>('codes');
  const [codeFilter, setCodeFilter] = useState<CodeFilter>('all');
  const [portal, setPortal] = useState<AgentPortalPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Direct charge state
  const [targetQuery, setTargetQuery] = useState('');
  const [targetUser, setTargetUser] = useState<LookupUserPreview | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupDone, setLookupDone] = useState(false);
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeNote, setChargeNote] = useState('');
  const [charging, setCharging] = useState(false);
  const [chargeError, setChargeError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAgentPortalApi(currentUser.uid);
      setPortal({
        agent: res.agent,
        codes: res.codes,
        ledger: res.ledger,
        summary: res.summary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بوابة الوكيل.');
    } finally {
      setLoading(false);
    }
  }, [currentUser.uid]);

  useEffect(() => {
    if (open) {
      void loadPortal();
    }
  }, [open, loadPortal, refreshTick]);

  const filteredCodes = useMemo(() => {
    if (!portal) return [];
    if (codeFilter === 'all') return portal.codes;
    return portal.codes.filter((c) => c.status === codeFilter);
  }, [portal, codeFilter]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      showToast(`تم نسخ الكود ${code}`);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1800);
    } catch {
      showToast('تعذر النسخ تلقائياً');
    }
  };

  const handleLookup = async () => {
    const q = targetQuery.trim();
    setChargeError('');
    setLookupDone(false);
    if (!q) return;
    setLookupLoading(true);
    try {
      const res = await lookupGemUserApi(currentUser.uid, q);
      setTargetUser(res.user);
      setLookupDone(true);
    } catch {
      setTargetUser(null);
      setLookupDone(true);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleOpenConfirm = (e: FormEvent) => {
    e.preventDefault();
    setChargeError('');
    const amt = Math.floor(Number(chargeAmount));
    if (!targetUser) {
      setChargeError('ابحث عن حساب المستخدم أولاً.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setChargeError('أدخل كمية جواهر صحيحة.');
      return;
    }
    if (portal && amt > portal.agent.gemsBalance) {
      setChargeError('رصيد الوكالة غير كافٍ لهذه العملية.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleExecuteDirectCharge = async () => {
    if (!targetUser) return;
    const amt = Math.floor(Number(chargeAmount));
    setCharging(true);
    setChargeError('');
    try {
      await agentDirectChargeApi(
        currentUser.uid,
        targetUser.uid,
        amt,
        chargeNote.trim() || undefined
      );
      setConfirmOpen(false);
      setChargeAmount('');
      setChargeNote('');
      showToast(`تم شحن ${amt.toLocaleString('en-US')} جوهرة لحساب ${targetUser.displayName}`);
      await loadPortal();
    } catch (err) {
      setConfirmOpen(false);
      setChargeError(err instanceof Error ? err.message : 'تعذر تنفيذ الشحن المباشر.');
    } finally {
      setCharging(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="بوابة الوكيل المعتمد"
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-teal-400/35 bg-[#16062d] text-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="shrink-0 border-b border-white/10 bg-[#200a40] px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300 border border-teal-400/40">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-extrabold text-white">
                  بوابة الوكيل{portal ? ` · ${portal.agent.name}` : ''}
                </h2>
                {portal && (
                  <p className="text-[11px] text-white/65 font-mono-num">
                    ID: {portal.agent.agentCode} · {portal.agent.governorate}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void loadPortal()}
                aria-label="تحديث البيانات"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 hover:bg-white/10"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {portal && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-teal-400/25 bg-[#120426] p-2.5">
                <p className="text-[10px] text-white/60">رصيد الوكالة المتاح</p>
                <p className="mt-0.5 flex items-center gap-1 font-mono-num text-sm font-extrabold text-teal-300 tabular-nums">
                  <Gem className="h-3.5 w-3.5" />
                  {portal.agent.gemsBalance.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#120426] p-2.5">
                <p className="text-[10px] text-white/60">أكواد متاحة للبيع</p>
                <p className="mt-0.5 font-mono-num text-sm font-extrabold text-white tabular-nums">
                  {portal.summary.availableCodesCount} ({portal.summary.availableCodesValue.toLocaleString('en-US')})
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#120426] p-2.5">
                <p className="text-[10px] text-white/60">إجمالي الأكواد المباعة</p>
                <p className="mt-0.5 font-mono-num text-sm font-extrabold text-emerald-300 tabular-nums">
                  {portal.summary.redeemedCodesValue.toLocaleString('en-US')}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#120426] p-2.5">
                <p className="text-[10px] text-white/60">الشحن المباشر / الوارد</p>
                <p className="mt-0.5 font-mono-num text-xs font-extrabold text-amber-200 tabular-nums">
                  {portal.summary.totalDirectCharged.toLocaleString('en-US')} / {portal.summary.totalReceivedFromUsers.toLocaleString('en-US')}
                </p>
              </div>
            </div>
          )}

          {/* Sub-tabs */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#120426] p-1">
            {(
              [
                { id: 'codes', label: 'الأكواد المسندة', icon: KeyRound },
                { id: 'direct', label: 'شحن مباشر', icon: Send },
                { id: 'ledger', label: 'سجل الحركات', icon: History },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-b from-teal-300 to-cyan-500 text-[#04242b]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {error ? (
            <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-center text-xs font-semibold text-rose-200">
              {error}
            </div>
          ) : loading && !portal ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 animate-pulse rounded-xl bg-white/5" />
              ))}
            </div>
          ) : portal && tab === 'codes' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'available', label: 'متاح للبيع' },
                    { id: 'redeemed', label: 'مُباع' },
                    { id: 'cancelled', label: 'مُلغى' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCodeFilter(f.id)}
                    className={`h-9 rounded-lg px-3 text-xs font-bold transition-colors ${
                      codeFilter === f.id
                        ? 'bg-teal-400/20 text-teal-200 border border-teal-400/40'
                        : 'bg-white/5 text-white/65 border border-white/10 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredCodes.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#200a40]/60 py-10 text-center">
                  <KeyRound className="mx-auto h-8 w-8 text-white/35" />
                  <p className="mt-2 text-sm font-bold text-white">لا توجد أكواد في هذه القائمة</p>
                  <p className="mt-1 text-xs text-white/55">
                    الأكواد التي ينشئها المدير لحسابك ستظهر هنا تلقائياً لبيعها.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#200a40]">
                  {filteredCodes.map((c) => {
                    const statusText =
                      c.status === 'available'
                        ? 'متاح للبيع'
                        : c.status === 'redeemed'
                          ? `مُباع · ${c.redeemedByName || ''}`
                          : 'مُلغى';
                    const statusColor =
                      c.status === 'available'
                        ? 'text-teal-300'
                        : c.status === 'redeemed'
                          ? 'text-emerald-300'
                          : 'text-rose-300';
                    return (
                      <div key={c.id} className="flex items-center justify-between gap-3 px-3.5 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span dir="ltr" className="font-mono-num text-sm font-extrabold tracking-wider text-white">
                              {c.code}
                            </span>
                            <span className="font-mono-num text-xs font-bold text-teal-300">
                              {c.gemsAmount.toLocaleString('en-US')} جوهرة
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-white/55">
                            <span className={statusColor}>{statusText}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{formatDate(c.redeemedAt || c.createdAt)}</span>
                          </p>
                        </div>
                        {c.status === 'available' && (
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(c.code)}
                            className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-teal-400/35 bg-teal-500/15 px-3 text-xs font-bold text-teal-200 hover:bg-teal-500/25"
                          >
                            {copiedCode === c.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            نسخ
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : portal && tab === 'direct' ? (
            <form onSubmit={handleOpenConfirm} className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-white/80">
                  أيدي المستخدم المطلوب شحن حسابه
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={targetQuery}
                    onChange={(e) => {
                      setTargetQuery(e.target.value);
                      setTargetUser(null);
                      setLookupDone(false);
                    }}
                    placeholder="أدخل رمز الأيدي أو المعرّف أو البريد..."
                    className="h-11 flex-1 rounded-xl border border-white/15 bg-[#120426] px-3 text-sm text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookup()}
                    disabled={lookupLoading || !targetQuery.trim()}
                    className="h-11 rounded-xl border border-teal-400/40 bg-teal-500/15 px-4 text-xs font-bold text-teal-200 disabled:opacity-50"
                  >
                    {lookupLoading ? 'بحث...' : 'تحقق'}
                  </button>
                </div>

                {targetUser && (
                  <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-teal-400/30 bg-[#120426] p-2.5">
                    <Avatar src={targetUser.avatarUrl} name={targetUser.displayName} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-white">
                        {targetUser.displayName}
                      </p>
                      <p className="text-[11px] text-white/60 font-mono-num">
                        ID: {targetUser.userCode || targetUser.handle}
                      </p>
                    </div>
                  </div>
                )}
                {lookupDone && !targetUser && (
                  <p className="mt-2 text-xs font-semibold text-rose-300">
                    لم يتم العثور على مستخدم بهذا المعرّف.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-white/80">
                  عدد الجواهر (المتاح: {portal.agent.gemsBalance.toLocaleString('en-US')})
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, portal.agent.gemsBalance)}
                  step={1}
                  value={chargeAmount}
                  onChange={(e) => setChargeAmount(e.target.value)}
                  placeholder="مثال: 500"
                  className="h-11 w-full rounded-xl border border-white/15 bg-[#120426] px-3 font-mono-num text-sm font-bold text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-white/80">
                  ملاحظة اختيارية
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={chargeNote}
                  onChange={(e) => setChargeNote(e.target.value)}
                  placeholder="رقم الوصل أو ملاحظة..."
                  className="h-11 w-full rounded-xl border border-white/15 bg-[#120426] px-3 text-xs text-white placeholder:text-white/35 focus:border-teal-400 focus:outline-none"
                />
              </div>

              {chargeError && (
                <p className="text-xs font-semibold text-rose-300">{chargeError}</p>
              )}

              <button
                type="submit"
                disabled={!targetUser || !chargeAmount}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 text-sm font-extrabold text-[#04242b] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                متابعة الشحن المباشر
              </button>
            </form>
          ) : portal && tab === 'ledger' ? (
            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#200a40]">
              {portal.ledger.length === 0 ? (
                <div className="py-10 text-center text-xs text-white/55">
                  لا توجد حركات مسجلة في سجل الوكالة بعد.
                </div>
              ) : (
                portal.ledger.map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-3 px-3.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white">{ledgerKindLabel(entry.kind)}</p>
                      <p className="mt-0.5 text-[11px] text-white/60">
                        {entry.counterpartyName ? `${entry.counterpartyName} · ` : ''}
                        {entry.rechargeCode ? `${entry.rechargeCode} · ` : ''}
                        {formatDate(entry.createdAt)}
                      </p>
                      {entry.note && (
                        <p className="mt-0.5 text-[11px] text-white/50">{entry.note}</p>
                      )}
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
                            : 'مبيع'}
                      </p>
                      <p className="text-[10px] text-white/45">
                        الرصيد: {entry.balanceAfter.toLocaleString('en-US')}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </div>

        {/* In-app direct charge confirmation overlay */}
        {confirmOpen && targetUser && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-teal-400/35 bg-[#1d0a3b] p-5 text-white shadow-2xl">
              <h3 className="text-base font-extrabold text-white">تأكيد الشحن المباشر</h3>
              <p className="mt-2 text-xs leading-relaxed text-white/75">
                سيتم خصم{' '}
                <strong className="font-mono-num text-teal-300">
                  {Math.floor(Number(chargeAmount)).toLocaleString('en-US')} جوهرة
                </strong>{' '}
                من رصيد الوكالة وإضافتها فوراً إلى حساب{' '}
                <strong className="text-white">{targetUser.displayName}</strong> (ID:{' '}
                {targetUser.userCode || targetUser.handle}).
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  disabled={charging}
                  className="h-11 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white/80"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => void handleExecuteDirectCharge()}
                  disabled={charging}
                  className="h-11 rounded-xl bg-gradient-to-b from-teal-300 to-cyan-500 text-xs font-extrabold text-[#04242b] disabled:opacity-50"
                >
                  {charging ? 'جارٍ الشحن...' : 'تأكيد وإرسال'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
