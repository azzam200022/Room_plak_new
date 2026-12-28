import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Coins, Gem, Loader2, RotateCcw, Save, Trophy } from 'lucide-react';
import type { AchievementConfigItem, CurrencyType } from '../types';
import {
  fetchAdminAchievementsApi,
  resetAdminAchievementApi,
  updateAdminAchievementApi,
} from '../services/apiClient';

interface AdminAchievementsTabProps {
  actorUid: string;
  adminToken: string;
  onNotice?: (message: string) => void;
}

interface DraftValues {
  rewardCurrency: CurrencyType;
  baseRewardCoins: string;
  stageBonusCoins: string;
  maxRewardCoins: string;
  baseRewardXp: string;
  stageBonusXp: string;
  maxRewardXp: string;
}

function toDraft(item: AchievementConfigItem): DraftValues {
  return {
    rewardCurrency: item.rewardCurrency === 'gems' ? 'gems' : 'coins',
    baseRewardCoins: String(item.baseRewardCoins),
    stageBonusCoins: String(item.stageBonusCoins),
    maxRewardCoins: String(item.maxRewardCoins),
    baseRewardXp: String(item.baseRewardXp),
    stageBonusXp: String(item.stageBonusXp),
    maxRewardXp: String(item.maxRewardXp),
  };
}

export function AdminAchievementsTab({
  actorUid,
  adminToken,
  onNotice,
}: AdminAchievementsTabProps) {
  const [items, setItems] = useState<AchievementConfigItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftValues>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const syncItems = (next: AchievementConfigItem[]) => {
    setItems(next);
    const map: Record<string, DraftValues> = {};
    for (const it of next) {
      map[it.id] = toDraft(it);
    }
    setDrafts(map);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchAdminAchievementsApi(actorUid, adminToken)
      .then((res) => {
        if (!active) return;
        syncItems(res.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر تحميل إعدادات مكافآت الإنجازات.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [actorUid, adminToken]);

  const patchDraft = (id: string, patch: Partial<DraftValues>) => {
    setDrafts((prev) => {
      const current = prev[id];
      if (!current) return prev;
      return { ...prev, [id]: { ...current, ...patch } };
    });
  };

  const computePreview = (item: AchievementConfigItem, draft: DraftValues) => {
    const base = Math.max(0, Math.floor(Number(draft.baseRewardCoins) || 0));
    const step = Math.max(0, Math.floor(Number(draft.stageBonusCoins) || 0));
    const cap = Math.max(base, Math.floor(Number(draft.maxRewardCoins) || 0));
    const maxStage =
      typeof item.maxTarget === 'number' && item.progressionMode === 'add' && item.stepValue > 0
        ? Math.max(1, Math.floor((item.maxTarget - item.baseTarget) / item.stepValue) + 1)
        : 20;
    const stageMaxReward = Math.min(cap, base + step * (maxStage - 1));
    return { s1: base, sMax: stageMaxReward, maxStage };
  };

  const handleSave = async (item: AchievementConfigItem) => {
    const draft = drafts[item.id];
    if (!draft || savingId) return;
    setError('');
    setSuccess('');

    const baseRewardCoins = Math.floor(Number(draft.baseRewardCoins));
    const stageBonusCoins = Math.floor(Number(draft.stageBonusCoins));
    const maxRewardCoins = Math.floor(Number(draft.maxRewardCoins));
    const baseRewardXp = Math.floor(Number(draft.baseRewardXp));
    const stageBonusXp = Math.floor(Number(draft.stageBonusXp));
    const maxRewardXp = Math.floor(Number(draft.maxRewardXp));

    if (
      !Number.isFinite(baseRewardCoins) || baseRewardCoins < 0 ||
      !Number.isFinite(stageBonusCoins) || stageBonusCoins < 0 ||
      !Number.isFinite(maxRewardCoins) || maxRewardCoins < 0 ||
      !Number.isFinite(baseRewardXp) || baseRewardXp < 0 ||
      !Number.isFinite(stageBonusXp) || stageBonusXp < 0 ||
      !Number.isFinite(maxRewardXp) || maxRewardXp < 0
    ) {
      setError('يرجى إدخال أرقام صحيحة موجبة أو صفر.');
      return;
    }

    setSavingId(item.id);
    try {
      const res = await updateAdminAchievementApi(actorUid, adminToken, {
        id: item.id,
        baseRewardCoins,
        stageBonusCoins,
        maxRewardCoins: Math.max(baseRewardCoins, maxRewardCoins),
        baseRewardXp,
        stageBonusXp,
        maxRewardXp: Math.max(baseRewardXp, maxRewardXp),
        rewardCurrency: draft.rewardCurrency,
      });
      syncItems(res.items);
      const msg = `تم حفظ مكافأة إنجاز «${item.title}» بنجاح.`;
      setSuccess(msg);
      onNotice?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التعديل.');
    } finally {
      setSavingId(null);
    }
  };

  const handleReset = async (item: AchievementConfigItem) => {
    if (resettingId) return;
    setError('');
    setSuccess('');
    setResettingId(item.id);
    try {
      const res = await resetAdminAchievementApi(actorUid, adminToken, item.id);
      syncItems(res.items);
      const msg = `تمت إعادة ضبط «${item.title}» للقيم الافتراضية.`;
      setSuccess(msg);
      onNotice?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إعادة الضبط.');
    } finally {
      setResettingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-[#120e24] py-12 text-amber-200">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-3.5" dir="rtl" data-testid="admin-achievements-tab">
      <section className="rounded-2xl border border-amber-300/25 bg-[#120e24] p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-black text-amber-200">
              <Trophy className="h-4 w-4 text-amber-300" />
              مكافآت الإنجازات والألقاب
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              حدّد قيمة الجائزة الأساسية والزيادة الثابتة لكل مرحلة والسقف الأعلى (الزيادة خطية وآمنة ولا تتضاعف أبداً).
            </p>
          </div>
          <Award className="h-5 w-5 shrink-0 text-amber-300/80" />
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200">
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="space-y-3">
        {items.map((item) => {
          const draft = drafts[item.id] ?? toDraft(item);
          const preview = computePreview(item, draft);
          const currLabel = draft.rewardCurrency === 'gems' ? 'جوهرة' : 'ذهب';
          const isSaving = savingId === item.id;
          const isResetting = resettingId === item.id;

          return (
            <div
              key={item.id}
              data-testid={`admin-ach-card-${item.id}`}
              className="rounded-2xl border border-white/10 bg-[#120e24] p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs font-black text-white">{item.title}</h4>
                    {item.isCustomized && (
                      <span className="rounded-full border border-amber-300/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        مخصّص
                      </span>
                    )}
                    {typeof item.maxTarget === 'number' && (
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                        حد أقصى: {item.maxTarget}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-slate-400 tabular-nums">
                    المرحلة 1: {preview.s1.toLocaleString('en-US')} {currLabel} · {item.previewMaxStageLabel}:{' '}
                    <span className="font-bold text-amber-200">
                      {preview.sMax.toLocaleString('en-US')} {currLabel}
                    </span>
                  </p>
                </div>

                {/* Currency selector */}
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
                  <button
                    type="button"
                    onClick={() => patchDraft(item.id, { rewardCurrency: 'coins' })}
                    className={`flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[10.5px] font-bold transition-colors ${
                      draft.rewardCurrency === 'coins'
                        ? 'bg-amber-400 text-[#231202]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5" />
                    ذهب
                  </button>
                  <button
                    type="button"
                    onClick={() => patchDraft(item.id, { rewardCurrency: 'gems' })}
                    className={`flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[10.5px] font-bold transition-colors ${
                      draft.rewardCurrency === 'gems'
                        ? 'bg-teal-400 text-[#042325]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Gem className="h-3.5 w-3.5" />
                    جواهر
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-slate-300">الجائزة الأساسية ({currLabel})</span>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={draft.baseRewardCoins}
                    onChange={(e) => patchDraft(item.id, { baseRewardCoins: e.target.value })}
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/35 px-3 font-mono-num text-xs font-bold text-white outline-none tabular-nums focus:border-amber-300"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-slate-300">زيادة كل مرحلة ({currLabel})</span>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={draft.stageBonusCoins}
                    onChange={(e) => patchDraft(item.id, { stageBonusCoins: e.target.value })}
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/35 px-3 font-mono-num text-xs font-bold text-white outline-none tabular-nums focus:border-amber-300"
                  />
                </label>

                <label className="block space-y-1 col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-slate-300">السقف الأعلى ({currLabel})</span>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={draft.maxRewardCoins}
                    onChange={(e) => patchDraft(item.id, { maxRewardCoins: e.target.value })}
                    className="min-h-[40px] w-full rounded-xl border border-amber-300/35 bg-black/35 px-3 font-mono-num text-xs font-bold text-amber-200 outline-none tabular-nums focus:border-amber-300"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-slate-300">خبرة أساسية (XP)</span>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={draft.baseRewardXp}
                    onChange={(e) => patchDraft(item.id, { baseRewardXp: e.target.value })}
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/35 px-3 font-mono-num text-xs font-bold text-fuchsia-200 outline-none tabular-nums focus:border-fuchsia-300"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-bold text-slate-300">زيادة خبرة / مرحلة</span>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={draft.stageBonusXp}
                    onChange={(e) => patchDraft(item.id, { stageBonusXp: e.target.value })}
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/35 px-3 font-mono-num text-xs font-bold text-fuchsia-200 outline-none tabular-nums focus:border-fuchsia-300"
                  />
                </label>

                <label className="block space-y-1 col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-slate-300">سقف الخبرة (XP)</span>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={draft.maxRewardXp}
                    onChange={(e) => patchDraft(item.id, { maxRewardXp: e.target.value })}
                    className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/35 px-3 font-mono-num text-xs font-bold text-fuchsia-200 outline-none tabular-nums focus:border-fuchsia-300"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {item.isCustomized && (
                  <button
                    type="button"
                    disabled={isResetting || isSaving}
                    onClick={() => void handleReset(item)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-[11px] font-bold text-slate-200 hover:bg-white/10 disabled:opacity-50"
                  >
                    {isResetting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    إعادة الافتراضي
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSaving || isResetting}
                  data-testid={`admin-ach-save-${item.id}`}
                  onClick={() => void handleSave(item)}
                  className="luxe-gold-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-[11px] font-black disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  حفظ التعديل
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
