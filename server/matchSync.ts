import type { VotingMatchOutcome, VotingMatchStatus } from '../src/types';

export interface SyncedFixture {
  externalId: string;
  leagueSlug: string;
  leagueName: string;
  homeTeam: string;
  homeLogo?: string;
  awayTeam: string;
  awayLogo?: string;
  kickoffAt: number;
  status: VotingMatchStatus;
  scoreHome?: number;
  scoreAway?: number;
  result?: VotingMatchOutcome;
}

const TRACKED_LEAGUES: ReadonlyArray<{ slug: string; nameAr: string }> = [
  { slug: 'eng.1', nameAr: 'الدوري الإنجليزي الممتاز' },
  { slug: 'esp.1', nameAr: 'الدوري الإسباني' },
  { slug: 'ita.1', nameAr: 'الدوري الإيطالي' },
  { slug: 'ger.1', nameAr: 'الدوري الألماني' },
  { slug: 'fra.1', nameAr: 'الدوري الفرنسي' },
  { slug: 'uefa.champions', nameAr: 'دوري أبطال أوروبا' },
  { slug: 'ksa.1', nameAr: 'دوري روشن السعودي' },
];

function formatDateCompact(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

interface EspnCompetitor {
  homeAway?: string;
  score?: string;
  team?: {
    displayName?: string;
    shortDisplayName?: string;
    name?: string;
    logo?: string;
    logos?: Array<{ href?: string }>;
  };
}

interface EspnEvent {
  id?: string;
  date?: string;
  status?: {
    type?: {
      name?: string;
      state?: string;
      completed?: boolean;
    };
  };
  competitions?: Array<{
    competitors?: EspnCompetitor[];
  }>;
}

function mapEspnStatus(ev: EspnEvent): { status: VotingMatchStatus; completed: boolean } {
  const t = ev.status?.type;
  const name = String(t?.name || '').toUpperCase();
  const state = String(t?.state || '').toLowerCase();
  if (name.includes('CANCEL') || name.includes('POSTPONED')) {
    return { status: 'cancelled', completed: false };
  }
  if (t?.completed || state === 'post' || name.includes('FINAL') || name.includes('FULL_TIME')) {
    return { status: 'finished', completed: true };
  }
  if (state === 'in') {
    return { status: 'live', completed: false };
  }
  return { status: 'upcoming', completed: false };
}

async function fetchLeagueFixturesForDay(
  slug: string,
  nameAr: string,
  dayCompact: string
): Promise<SyncedFixture[]> {
  const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(slug)}/scoreboard?dates=${dayCompact}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'SawtnaApp/1.0' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { events?: EspnEvent[] };
    const events = Array.isArray(data.events) ? data.events : [];
    const out: SyncedFixture[] = [];

    for (const ev of events) {
      const comp = ev.competitions?.[0];
      const competitors = comp?.competitors ?? [];
      const home = competitors.find((c) => c.homeAway === 'home') ?? competitors[0];
      const away = competitors.find((c) => c.homeAway === 'away') ?? competitors[1];
      if (!ev.id || !home?.team || !away?.team) continue;

      const kickoffAt = ev.date ? Date.parse(ev.date) : NaN;
      if (!Number.isFinite(kickoffAt)) continue;

      const { status, completed } = mapEspnStatus(ev);
      const rawHomeScore = home.score !== undefined ? Number(home.score) : NaN;
      const rawAwayScore = away.score !== undefined ? Number(away.score) : NaN;
      const hasScores = Number.isFinite(rawHomeScore) && Number.isFinite(rawAwayScore);

      let result: VotingMatchOutcome | undefined;
      if (completed && hasScores) {
        if (rawHomeScore > rawAwayScore) result = 'home';
        else if (rawAwayScore > rawHomeScore) result = 'away';
        else result = 'draw';
      }

      const homeName =
        home.team.shortDisplayName || home.team.displayName || home.team.name || 'فريق 1';
      const awayName =
        away.team.shortDisplayName || away.team.displayName || away.team.name || 'فريق 2';

      out.push({
        externalId: `espn_${slug}_${ev.id}`,
        leagueSlug: slug,
        leagueName: nameAr,
        homeTeam: homeName,
        homeLogo: home.team.logo || home.team.logos?.[0]?.href,
        awayTeam: awayName,
        awayLogo: away.team.logo || away.team.logos?.[0]?.href,
        kickoffAt,
        status,
        ...(hasScores ? { scoreHome: rawHomeScore, scoreAway: rawAwayScore } : {}),
        ...(result ? { result } : {}),
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchUpcomingRealMatches(
  daysAhead = 7,
  daysBack = 1
): Promise<{ fixtures: SyncedFixture[]; fetchedAt: number; sourceOk: boolean }> {
  const nowMs = Date.now();
  const days: string[] = [];
  for (let offset = -daysBack; offset <= daysAhead; offset++) {
    days.push(formatDateCompact(new Date(nowMs + offset * 24 * 60 * 60 * 1000)));
  }

  const tasks: Array<() => Promise<SyncedFixture[]>> = [];
  for (const league of TRACKED_LEAGUES) {
    for (const day of days) {
      tasks.push(() => fetchLeagueFixturesForDay(league.slug, league.nameAr, day));
    }
  }

  const merged = new Map<string, SyncedFixture>();
  const BATCH_SIZE = 12;
  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const batch = tasks.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map((fn) => fn()));
    for (const list of results) {
      for (const f of list) {
        merged.set(f.externalId, f);
      }
    }
  }

  const fixtures = Array.from(merged.values()).sort((a, b) => a.kickoffAt - b.kickoffAt);
  return {
    fixtures,
    fetchedAt: Date.now(),
    sourceOk: fixtures.length > 0,
  };
}
