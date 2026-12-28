import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Crown, Gem, Gift, Loader2, Save, Trophy } from 'lucide-react';
import type { RoomLeagueSnapshot } from '../types';
import {
  distributeAdminRoomLeagueApi,
  fetchRoomLeagueApi,
  updateAdminRoomLeagueConfigApi,
} from '../services/apiClient';
import { formatLeagueCountdownAr } from '../utils/roomLeagueTime';

interface AdminRoomLeagueTabProps {
  actorUid: string;
  adminToken: string;
  initialLeague?: RoomLeagueSnapshot | null;
  onLeagueUpdated?: (league: RoomLeagueSnapshot, message: string) => void;
}

const RANK_LABELS: Record<1 | 2 | 3, string> = {
  1: 'المركز الأول',
  2: 'المركز الثاني',
  3: 'المركز الثالث',
};

const RANK_STYLES: Record<1 | 2 | 3, string> = {
  1: 'border-amber-300/60 bg-amber-500/15 text-amber-200',
  2: 'border-slate-300/45 bg-slate-400/10 text-slate-200',
  3: 'border-orange-400/45 bg-orange-500/10 text-orange-200',
};

export function AdminRoomLeagueTab({
  actorUid,
  adminToken,
  initialLeague,
  onLeagueUpdated,
}: AdminRoomLeagueTabProps) {
  const [league, setLeague] = useState<RoomLeagueSnapshot | null>(initialLeague ?? null);
  const [title, setTitle] = useState(initialLeague?.config.title ?? 'دوري الغرف الملكي');
  const [prize1, setPrize1] = useState(String(initialLeague?.config.prizesGems[0] ?? 5000));
  const [prize2, setPrize2] = useState(String(initialLeague?.config.prizesGems[1] ?? 3000));
  const [prize3, setPrize3] = useState(String(initialLeague?.config.prizesGems[2] ?? 1500));
  const [loading, setLoading] = useState(!initialLeague);
  const [saving, setSaving] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [confirmDistribute, setConfirmDistribute] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const syncForm = (snap: RoomLeagueSnapshot) => {
    setLeague(snap);
    setTitle(snap.config.title);
    setPrize1(String(snap.config.prizesGems[0]));
    setPrize2(String(snap.config.prizesGems[1]));
    setPrize3(String(snap.config.prizesGems[2]));
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRoomLeagueApi(actorUid)
      .then((res) => {
        if (!cancelled && res.roomLeague) syncForm(res.roomLeague);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات دوري الغرف.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [actorUid]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const p1 = Math.max(0, Math.floor(Number(prize1) || 0));
    const p2 = Math.max(0, Math.floor(Number(prize2) || 0));
    const p3 = Math.max(0, Math.floor(Number(prize3) || 0));
    setSaving(true);
    try {
      const res = await updateAdminRoomLeagueConfigApi(actorUid, adminToken, {
        title: title.trim() || 'دوري الغرف الملكي',
        prizesGems: [p1, p2, p3],
      });
      syncForm(res.roomLeague);
      setSuccess('تم حفظ إعدادات وجوائز دوري الغرف بنجاح.');
      onLeagueUpdated?.(res.roomLeague, 'تم تحديث جوائز دوري الغرف بنجاح.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  const handleDistribute = async () => {
    setError('');
    setSuccess('');
    setDistributing(true);
    try {
      const res = await distributeAdminRoomLeagueApi(actorUid, adminToken);
      syncForm(res.roomLeague);
      setConfirmDistribute(false);
      setSuccess('تم توزيع جوائز الجواهر على أفضل 3 غرف وبدء جولة جديدة!');
      onLeagueUpdated?.(res.roomLeague, 'تم توزيع جوائز دوري الغرف وبدء جولة جديدة.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توزيع الجوائز.');
    } finally {
      setDistributing(false);
    }
  };

  const hasEligible = Boolean(league?.standings.some((s) => s.points > 0 && s.prizeGems > 0));

  return (
    <div className="space-y-4" data-testid="admin-room-league-tab">
      <section className="studio-panel rounded-2xl border border-amber-300/25 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-extrabold text-white">دوري الغرف — جوائز أفضل 3 غرف</h2>
              <p className="text-[11px] text-slate-300">
                الجولة الحالية رقم{' '}
                <span className="font-mono-num font-bold text-amber-200">
                  {league?.config.roundNumber ?? 1}
                </span>{' '}
                · ينتهي تلقائياً كل جمعة الساعة 12:00 صباحاً ويبدأ دوري جديد فوراً
                {formatLeagueCountdownAr(league?.config.roundEndsAt)
                  ? ` · متبقي ${formatLeagueCountdownAr(league?.config.roundEndsAt)}`
                  : ''}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-[11px] font-bold text-rose-200">
            {error}
          </div>
        )}
        {success && (
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-[11px] font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-300">عنوان الدوري</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0D081B] px-3 text-xs text-white focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[
              { label: 'جائزة المركز 1 (جواهر)', val: prize1, set: setPrize1, color: 'text-amber-300' },
              { label: 'جائزة المركز 2 (جواهر)', val: prize2, set: setPrize2, color: 'text-slate-200' },
              { label: 'جائزة المركز 3 (جواهر)', val: prize3, set: setPrize3, color: 'text-orange-300' },
            ].map((field, idx) => (
              <div key={field.label}>
                <label className={`mb-1 flex items-center gap-1 text-[10.5px] font-bold ${field.color}`}>
                  <Gem className="h-3 w-3 text-teal-300" aria-hidden="true" />
                  <span>{field.label}</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  data-testid={`admin-league-prize-${idx + 1}`}
                  value={field.val}
                  onChange={(e) => field.set(e.target.value)}
                  className="font-mono-num min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0D081B] px-3 text-xs text-white focus:border-teal-400/60 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            data-testid="admin-league-save-btn"
            className="luxe-gold-btn inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold disabled:opacity-55"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>حفظ جوائز الدوري</span>
          </button>
        </form>
      </section>

      {/* Current Top 3 Standings */}
      <section className="studio-panel rounded-2xl border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-white">
            <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>الترتيب الحالي (أفضل 3 غرف)</span>
          </h3>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-amber-300" />}
        </div>

        <div className="space-y-2">
          {(league?.standings ?? []).slice(0, 3).length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-[#0D081B] p-3 text-center text-[11px] text-slate-400">
              لا توجد غرف حالياً.
            </p>
          ) : (
            (league?.standings ?? []).slice(0, 3).map((entry) => {
              const prizeRank = (entry.rank === 1 || entry.rank === 2 || entry.rank === 3 ? entry.rank : 3) as 1 | 2 | 3;
              return (
              <div
                key={entry.roomId}
                className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${RANK_STYLES[prizeRank]}`}
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/35 font-mono-num text-xs font-black">
                    #{entry.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">{entry.roomTitle}</p>
                    <p className="truncate text-[10px] text-slate-200/85">
                      {RANK_LABELS[prizeRank]} · المالك: {entry.hostName}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-left">
                  <p className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-teal-200">
                    <Gem className="h-3 w-3 text-teal-300" aria-hidden="true" />
                    {entry.prizeGems.toLocaleString('en-US')}
                  </p>
                  <p className="flex items-center justify-end gap-1 font-mono-num text-[10px] text-amber-200/90">
                    <Gift className="h-3 w-3" aria-hidden="true" />
                    {entry.points.toLocaleString('en-US')} نقطة
                  </p>
                </div>
              </div>
              );
            })
          )}
        </div>

        {!confirmDistribute ? (
          <button
            type="button"
            disabled={!hasEligible || distributing}
            data-testid="admin-league-distribute-btn"
            onClick={() => setConfirmDistribute(true)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-teal-400/45 bg-teal-500/20 text-xs font-extrabold text-teal-100 hover:bg-teal-500/30 disabled:opacity-45"
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>توزيع الجوائز وبدء جولة جديدة</span>
          </button>
        ) : (
          <div className="space-y-2 rounded-2xl border border-amber-400/45 bg-amber-500/12 p-3">
            <p className="text-[11px] font-bold text-amber-100">
              هل أنت متأكد من توزيع الجواهر على الغرف الفائزة ذات النقاط وتصفير الجولة لبدء جولة جديدة؟
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={distributing}
                onClick={() => void handleDistribute()}
                className="luxe-gold-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl text-xs font-extrabold"
              >
                {distributing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>تأكيد التوزيع</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDistribute(false)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-slate-200"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Distribution History */}
      {(league?.history ?? []).length > 0 && (
        <section className="studio-panel rounded-2xl border border-white/10 p-4 space-y-2.5">
          <h3 className="text-xs font-extrabold text-white">سجل الجولات السابقة</h3>
          <div className="space-y-2">
            {(league?.history ?? []).map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-white/10 bg-[#0D081B] p-2.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 text-amber-200 font-bold">
                  <span>
                    {entry.title} — الجولة {entry.roundNumber}
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-400">
                    {new Date(entry.distributedAt).toLocaleDateString('ar-EG')}
                  </span>
                </div>
                <div className="mt-1.5 space-y-1">
                  {entry.winners.map((w) => (
                    <div key={`${entry.id}-${w.rank}`} className="flex items-center justify-between text-slate-200">
                      <span className="truncate">
                        #{w.rank} {w.roomTitle} ({w.hostName})
                      </span>
                      <span className="font-mono-num font-bold text-teal-300 shrink-0">
                        +{w.prizeGems.toLocaleString('en-US')} جوهرة
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
