import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  Gem,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type { VotingMatchOutcome, VotingMatchWithMyVote } from '../types';
import {
  deleteAdminVotingMatchApi,
  fetchMatchVotingApi,
  settleAdminVotingMatchApi,
  syncAdminMatchVotingApi,
  upsertAdminVotingMatchApi,
} from '../services/apiClient';

interface AdminMatchVotingTabProps {
  currentUid: string;
  adminToken: string;
}

function toLocalInputValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const AdminMatchVotingTab: React.FC<AdminMatchVotingTabProps> = ({
  currentUid,
  adminToken,
}) => {
  const [matches, setMatches] = useState<VotingMatchWithMyVote[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add/Edit form state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [leagueName, setLeagueName] = useState('الدوري الإنجليزي الممتاز');
  const [homeTeam, setHomeTeam] = useState('');
  const [awayTeam, setAwayTeam] = useState('');
  const [kickoffLocal, setKickoffLocal] = useState(() =>
    toLocalInputValue(Date.now() + 24 * 60 * 60 * 1000)
  );
  const [scoreHome, setScoreHome] = useState('');
  const [scoreAway, setScoreAway] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await fetchMatchVotingApi(currentUid);
      setMatches(snap.matches ?? []);
      setLastSyncAt(snap.lastMatchSyncAt ?? 0);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر تحميل المباريات.');
    } finally {
      setLoading(false);
    }
  }, [currentUid]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const res = await syncAdminMatchVotingApi(currentUid, adminToken);
      setMatches(res.matches ?? []);
      setLastSyncAt(res.lastMatchSyncAt ?? 0);
      setStatusMsg(
        res.sourceOk
          ? `تمت المزامنة: +${res.added} جديدة · ${res.updated} محدّثة · ${res.settledCount} تمت تسويتها.`
          : 'لم تُجلب مباريات جديدة حالياً من المصدر الخارجي. يمكنك الإضافة يدوياً.'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'فشلت المزامنة التلقائية.');
    } finally {
      setSyncing(false);
    }
  };

  const resetForm = () => {
    setEditingId(undefined);
    setHomeTeam('');
    setAwayTeam('');
    setScoreHome('');
    setScoreAway('');
    setKickoffLocal(toLocalInputValue(Date.now() + 24 * 60 * 60 * 1000));
  };

  const handleEdit = (m: VotingMatchWithMyVote) => {
    setEditingId(m.id);
    setLeagueName(m.leagueName);
    setHomeTeam(m.homeTeam);
    setAwayTeam(m.awayTeam);
    setKickoffLocal(toLocalInputValue(m.kickoffAt));
    setScoreHome(typeof m.scoreHome === 'number' ? String(m.scoreHome) : '');
    setScoreAway(typeof m.scoreAway === 'number' ? String(m.scoreAway) : '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const kickoffAt = Date.parse(kickoffLocal);
    if (!leagueName.trim() || !homeTeam.trim() || !awayTeam.trim() || !Number.isFinite(kickoffAt)) {
      setStatusMsg('يرجى إدخال البطولة والفريقين وموعد المباراة بشكل صحيح.');
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await upsertAdminVotingMatchApi(currentUid, adminToken, {
        id: editingId,
        leagueName: leagueName.trim(),
        homeTeam: homeTeam.trim(),
        awayTeam: awayTeam.trim(),
        kickoffAt,
        ...(scoreHome !== '' ? { scoreHome: Number(scoreHome) } : {}),
        ...(scoreAway !== '' ? { scoreAway: Number(scoreAway) } : {}),
      });
      setMatches(res.matches ?? []);
      setStatusMsg(editingId ? 'تم تعديل المباراة وحفظ التعديل اليدوي.' : 'تمت إضافة المباراة بنجاح.');
      resetForm();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر حفظ المباراة.');
    } finally {
      setSaving(false);
    }
  };

  const handleSettle = async (m: VotingMatchWithMyVote, decision: VotingMatchOutcome | 'cancelled') => {
    setBusyId(m.id);
    setStatusMsg(null);
    try {
      const res = await settleAdminVotingMatchApi(currentUid, adminToken, m.id, decision);
      setMatches(res.matches ?? []);
      setStatusMsg(
        decision === 'cancelled'
          ? `تم إلغاء مباراة ${m.homeTeam} × ${m.awayTeam} واسترجاع الجواهر لأصحابها.`
          : `تمت تسوية مباراة ${m.homeTeam} × ${m.awayTeam} وتوزيع صندوق الجواهر على الفائزين.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر تسوية المباراة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (m: VotingMatchWithMyVote) => {
    setBusyId(m.id);
    setStatusMsg(null);
    try {
      const res = await deleteAdminVotingMatchApi(currentUid, adminToken, m.id);
      setMatches(res.matches ?? []);
      setStatusMsg(`تم حذف مباراة ${m.homeTeam} × ${m.awayTeam}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر حذف المباراة.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* Header + Sync button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-300/25 bg-[#160b2e] p-4">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-black text-amber-200">
            <Trophy className="h-4 w-4 text-teal-300" />
            <span>مباريات التصويت</span>
          </h3>
          <p className="mt-1 text-[11px] text-purple-200/75">
            {lastSyncAt > 0
              ? `آخر مزامنة تلقائية: ${new Date(lastSyncAt).toLocaleString('ar-EG')}`
              : 'لم تتم المزامنة التلقائية بعد.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-teal-500/25 px-4 text-xs font-black text-teal-100 ring-1 ring-teal-300/40 hover:bg-teal-500/35 disabled:opacity-50"
        >
          {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span>جلب المباريات الفعلية الآن</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-amber-300/30 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-100">
          {statusMsg}
        </div>
      )}

      {/* Manual Create / Edit Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-3 rounded-2xl border border-white/10 bg-[#140929] p-4"
      >
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-black text-amber-200">
            <CalendarPlus className="h-4 w-4 text-amber-300" />
            <span>{editingId ? 'تعديل مباراة حالية' : 'إضافة مباراة يدوياً'}</span>
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-[11px] font-bold text-slate-300 hover:text-white"
            >
              إلغاء التعديل
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            value={leagueName}
            onChange={(e) => setLeagueName(e.target.value)}
            placeholder="اسم البطولة / الدوري"
            className="min-h-[42px] rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white outline-none focus:border-teal-300"
          />
          <input
            type="datetime-local"
            value={kickoffLocal}
            onChange={(e) => setKickoffLocal(e.target.value)}
            className="min-h-[42px] rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white outline-none focus:border-teal-300"
          />
          <input
            type="text"
            value={homeTeam}
            onChange={(e) => setHomeTeam(e.target.value)}
            placeholder="اسم الفريق الأول (المستضيف)"
            className="min-h-[42px] rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white outline-none focus:border-teal-300"
          />
          <input
            type="text"
            value={awayTeam}
            onChange={(e) => setAwayTeam(e.target.value)}
            placeholder="اسم الفريق الثاني (الضيف)"
            className="min-h-[42px] rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white outline-none focus:border-teal-300"
          />
          <input
            type="number"
            min={0}
            value={scoreHome}
            onChange={(e) => setScoreHome(e.target.value)}
            placeholder="أهداف الفريق الأول (اختياري)"
            className="min-h-[40px] rounded-xl border border-white/15 bg-black/30 px-3 font-mono-num text-xs text-white outline-none focus:border-teal-300"
          />
          <input
            type="number"
            min={0}
            value={scoreAway}
            onChange={(e) => setScoreAway(e.target.value)}
            placeholder="أهداف الفريق الثاني (اختياري)"
            className="min-h-[40px] rounded-xl border border-white/15 bg-black/30 px-3 font-mono-num text-xs text-white outline-none focus:border-teal-300"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-amber-400 px-5 text-xs font-black text-[#1a0934] hover:bg-amber-300 disabled:opacity-50"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{editingId ? 'حفظ التعديلات' : 'إضافة المباراة'}</span>
        </button>
      </form>

      {/* Matches List */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="flex items-center justify-center py-10 text-purple-200/80">
            <Loader2 className="h-6 w-6 animate-spin text-teal-300" />
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-slate-300">
            لا توجد مباريات حالياً. اضغط «جلب المباريات الفعلية الآن» أو أضف مباراة يدوياً.
          </div>
        ) : (
          matches.map((m) => {
            const busy = busyId === m.id;
            const settled = Boolean(m.settledAt) || m.status === 'finished' || m.status === 'cancelled';
            return (
              <div
                key={m.id}
                className="rounded-2xl border border-white/12 bg-[#160b2e] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-teal-300">
                      {m.leagueName} · {m.source === 'manual' ? 'يدوي' : 'تلقائي'}
                      {m.manualOverride ? ' · معدّل يدوياً' : ''}
                    </p>
                    <p className="mt-1 text-sm font-black text-white">
                      {m.homeTeam} × {m.awayTeam}
                    </p>
                    <p className="mt-0.5 font-mono-num text-[11px] text-slate-300 tabular-nums">
                      {new Date(m.kickoffAt).toLocaleString('ar-EG')} ·{' '}
                      <Gem className="inline h-3 w-3 text-teal-300" /> {m.totalPoolGems.toLocaleString('en-US')} جوهرة ·{' '}
                      <Users className="inline h-3 w-3 text-amber-300" /> {m.votersCount} مصوّت
                    </p>
                    <p className="mt-1 font-mono-num text-[10.5px] text-purple-200/80 tabular-nums">
                      الأول: {m.poolHomeGems.toLocaleString('en-US')} · تعادل: {m.poolDrawGems.toLocaleString('en-US')} · الثاني: {m.poolAwayGems.toLocaleString('en-US')}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleEdit(m)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-amber-200 hover:bg-white/20"
                      aria-label="تعديل"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(m)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 disabled:opacity-40"
                      aria-label="حذف"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {!settled ? (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSettle(m, 'home')}
                      className="min-h-[34px] rounded-lg bg-emerald-500/20 px-3 text-[11px] font-black text-emerald-100 hover:bg-emerald-500/30"
                    >
                      فوز {m.homeTeam}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSettle(m, 'draw')}
                      className="min-h-[34px] rounded-lg bg-sky-500/20 px-3 text-[11px] font-black text-sky-100 hover:bg-sky-500/30"
                    >
                      تعادل
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSettle(m, 'away')}
                      className="min-h-[34px] rounded-lg bg-indigo-500/20 px-3 text-[11px] font-black text-indigo-100 hover:bg-indigo-500/30"
                    >
                      فوز {m.awayTeam}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSettle(m, 'cancelled')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-500/20 px-3 text-[11px] font-black text-rose-100 hover:bg-rose-500/30"
                    >
                      <Ban className="h-3 w-3" />
                      إلغاء واسترجاع
                    </button>
                  </div>
                ) : (
                  <p className="mt-2.5 border-t border-white/10 pt-2 text-[11px] font-bold text-emerald-300">
                    {m.status === 'cancelled'
                      ? 'ملغاة — تم استرجاع الجواهر للمصوتين.'
                      : `مكتملة ومسوّاة · النتيجة: ${
                          m.result === 'home'
                            ? `فوز ${m.homeTeam}`
                            : m.result === 'away'
                              ? `فوز ${m.awayTeam}`
                              : 'تعادل'
                        }`}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
