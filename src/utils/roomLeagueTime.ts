export function formatLeagueCountdownAr(roundEndsAt: number | undefined, nowMs: number = Date.now()): string | null {
  if (!roundEndsAt || !Number.isFinite(roundEndsAt)) return null;
  const diffMs = roundEndsAt - nowMs;
  if (diffMs <= 0) return 'جارٍ التجديد...';
  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days} ي · ${hours} س`;
  if (hours > 0) return `${hours} س · ${minutes} د`;
  return `${Math.max(1, minutes)} د`;
}
