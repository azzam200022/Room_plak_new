import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Crown, Gem, Loader2, Save, Trophy } from 'lucide-react';
import type { GameLeagueSnapshot, RoomGameType } from '../types';
import {
  distributeAdminGameLeagueApi,
  fetchGameLeaguesApi,
  updateAdminGameLeagueConfigApi,
} from '../services/apiClient';
import { formatLeagueCountdownAr } from '../utils/roomLeagueTime';

interface AdminGameLeaguesTabProps {
  actorUid: string;
  adminToken: string;
  onNotice?: (message: string) => void;
}

const GAME_OPTIONS: ReadonlyArray<{ type: RoomGameType; label: string }> = [
  { type: 'tuk_tuk_shove', label: 'دفرة التكتك' },
  { type: 'uno', label: 'أونو' },
  { type: 'domino', label: 'الدومينو' },
  { type: 'snakes_ladders', label: 'الحية والدرج' },
  { type: 'chess', label: 'الشطرنج' },
];

export function AdminGameLeaguesTab({
  actorUid,
  adminToken,
  onNotice,
}: AdminGameLeaguesTabProps) {
  const [selectedGame, setSelectedGame] = useState<RoomGameType>('tuk_tuk_shove');
  const [leagues, setLeagues] = useState<Partial<Record<RoomGameType, GameLeagueSnapshot>>>({});
  const [title, setTitle] = useState('');
  const [prize1, setPrize1] = useState('3000');
  const [prize2, setPrize2] = useState('1500');
  const [prize3, setPrize3] = useState('750');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [confirmDistribute, setConfirmDistribute] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const syncForm = (snap: GameLeagueSnapshot) => {
    setTitle(snap.config.title);
    setPrize1(String(snap.config.prizesGems[0]));
    setPrize2(String(snap.config.prizesGems[1]));
    setPrize3(String(snap.config.prizesGems[2]));
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchGameLeaguesApi(actorUid)
      .then((res) => {
        if (cancelled) return;
        setLeagues(res.gameLeagues);
        const current = res.gameLeagues[selectedGame];
        if (current) syncForm(current);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'تعذر تحميل دوريات الألعاب.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorUid]);

  const handleSelectGame = (gt: RoomGameType) => {
    setSelectedGame(gt);
    setConfirmDistribute(false);
    setError('');
    setSuccess('');
    const snap = leagues[gt];
    if (snap) syncForm(snap);
  };

  const activeLeague = leagues[selectedGame] ?? null;
  const hasEligible = Boolean(activeLeague?.standings.some((s) => s.points > 0 && s.prizeGems > 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const p1 = Math.max(0, Math.floor(Number(prize1) || 0));
    const p2 = Math.max(0, Math.floor(Number(prize2) || 0));
    const p3 = Math.max(0, Math.floor(Number(prize3) || 0));
    setSaving(true);
    try {
      const res = await updateAdminGameLeagueConfigApi(actorUid, adminToken, selectedGame, {
        title: title.trim(),
        prizesGems: [p1, p2, p3],
      });
      setLeagues((prev) => ({ ...prev, [selectedGame]: res.gameLeague }));
      syncForm(res.gameLeague);
      const msg = `تم حفظ إعدادات ${res.gameLeague.config.title} بنجاح.`;
      setSuccess(msg);
      onNotice?.(msg);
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
      const res = await distributeAdminGameLeagueApi(actorUid, adminToken, selectedGame);
      setLeagues((prev) => ({ ...prev, [selectedGame]: res.gameLeague }));
      syncForm(res.gameLeague);
      setConfirmDistribute(false);
      const msg = `تم توزيع جوائز ${res.gameLeague.config.title} وبدء جولة جديدة!`;
      setSuccess(msg);
      onNotice?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توزيع الجوائز.');
    } finally {
      setDistributing(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="admin-game-leagues-tab">
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
        {GAME_OPTIONS.map((g) => (
          <button
            key={g.type}
            type="button"
            data-testid={`admin-game-league-select-${g.type}`}
            onClick={() => handleSelectGame(g.type)}
            className={`shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
              selectedGame === g.type
                ? 'luxe-gold-btn'
                : 'border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      <section className="studio-panel space-y-3 rounded-2xl border border-amber-300/25 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-extrabold text-white">
                {activeLeague?.config.title ?? 'دوري اللعبة'}
              </h2>
              <p className="text-[11px] text-slate-300">
                الجولة رقم{' '}
                <span className="font-mono-num font-bold text-amber-200">
                  {activeLeague?.config.roundNumber ?? 1}
                </span>{' '}
                · يتجدد تلقائياً كل جمعة 12:00 صباحاً
                {formatLeagueCountdownAr(activeLeague?.config.roundEndsAt)
                  ? ` · متبقي ${formatLeagueCountdownAr(activeLeague?.config.roundEndsAt)}`
                  : ''}
              </p>
            </div>
          </div>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-amber-300" />}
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
            <label className="mb-1 block text-[11px] font-bold text-slate-300">اسم الدوري</label>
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
            ].map((field) => (
              <div key={field.label}>
                <label className={`mb-1 flex items-center gap-1 text-[10.5px] font-bold ${field.color}`}>
                  <Gem className="h-3 w-3 text-teal-300" aria-hidden="true" />
                  <span>{field.label}</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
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
            className="luxe-gold-btn inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold disabled:opacity-55"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>حفظ إعدادات الدوري</span>
          </button>
        </form>
      </section>

      <section className="studio-panel space-y-3 rounded-2xl border border-white/10 p-4">
        <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-white">
          <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <span>أفضل 3 لاعبين حالياً</span>
        </h3>
        {(activeLeague?.standings ?? []).slice(0, 3).length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-[#0D081B] p-3 text-center text-[11px] text-slate-400">
            لا توجد مباريات مسجلة في الجولة الحالية بعد.
          </p>
        ) : (
          <div className="space-y-2">
            {(activeLeague?.standings ?? []).slice(0, 3).map((entry) => (
              <div
                key={entry.uid}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#0D081B] p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-extrabold text-white">
                    #{entry.rank} {entry.displayName}
                  </p>
                  <p className="text-[10.5px] text-slate-300">
                    {entry.points.toLocaleString('en-US')} نقطة · {entry.wins} فوز
                  </p>
                </div>
                <span className="font-mono-num inline-flex items-center gap-1 text-[11px] font-bold text-teal-200">
                  <Gem className="h-3 w-3 text-teal-300" aria-hidden="true" />
                  {entry.prizeGems.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>
        )}

        {!confirmDistribute ? (
          <button
            type="button"
            disabled={!hasEligible || distributing}
            onClick={() => setConfirmDistribute(true)}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-teal-400/45 bg-teal-500/20 text-xs font-extrabold text-teal-100 hover:bg-teal-500/30 disabled:opacity-45"
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>توزيع الجوائز وبدء جولة جديدة</span>
          </button>
        ) : (
          <div className="space-y-2 rounded-2xl border border-amber-400/45 bg-amber-500/12 p-3">
            <p className="text-[11px] font-bold text-amber-100">
              تأكيد توزيع الجواهر لأفضل 3 لاعبين وتصفير نقاط {activeLeague?.config.title}؟
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={distributing}
                onClick={() => void handleDistribute()}
                className="luxe-gold-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl text-xs font-extrabold"
              >
                {distributing && <Loader2 className="h-4 w-4 animate-spin" />}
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
    </div>
  );
}
