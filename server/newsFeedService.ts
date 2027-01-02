import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export const SAWTNA_NEWS_UID = 'sys_sawtna_news';
export const SAWTNA_NEWS_NAME = 'أخبار صوتنا';
export const SAWTNA_NEWS_AVATAR = '/assets/sawtna-news-avatar.svg';
export const SAWTNA_NEWS_VERIFY_BADGE = 'badge_verified_gold';
export const NEWS_SYNC_INTERVAL_MS = 30 * 60 * 1000;

export type NewsScope = 'iraq' | 'world' | 'sports';

export interface NewsRssSource {
  id: string;
  name: string;
  url: string;
  defaultScope: NewsScope;
  isAggregator?: boolean;
}

export interface NewsFeedItem {
  externalKey: string;
  scope: NewsScope;
  sourceName: string;
  sourceUrl: string;
  title: string;
  summary: string;
  imageUrl: string;
  publishedAt: number;
  rewritten?: boolean;
}

export const ORIGINAL_SPORTS_COVERS = {
  iraqFootball: '/assets/news/iraq_football.jpg',
  europeChampions: '/assets/news/europe_champions.jpg',
  transfersTactics: '/assets/news/transfers_tactics.jpg',
  worldCupArena: '/assets/news/world_cup_arena.jpg',
  otherSports: '/assets/news/other_sports.jpg',
  footballStadium: '/assets/news/football_stadium.jpg',
} as const;

export function isOriginalSportsCoverUrl(url: string | undefined): boolean {
  const clean = String(url || '').trim();
  return clean.startsWith('/assets/news/') && !clean.includes('..');
}

export function selectOriginalSportsCover(title: string, summary = ''): string {
  const text = `${title} ${summary}`;
  if (/(?:المنتخب العراقي|المنتخب الأولمبي|المنتخب الاولمبي|دوري نجوم العراق|كأس العراق|كاس العراق|الزوراء|القوة الجوية|نادي الشرطة|نادي الطلبة|نادي أربيل|نادي النجف|نادي الميناء|العراق|بغداد|البصرة|كربلاء|النجف|أربيل)/i.test(text)) {
    return ORIGINAL_SPORTS_COVERS.iraqFootball;
  }
  if (/(?:تنس|كرة السلة|كرة الطائرة|الأولمبياد|اولمبياد|فورمولا|ملاكمة|مصارعة|ألعاب القوى|سباحة)/i.test(text)) {
    return ORIGINAL_SPORTS_COVERS.otherSports;
  }
  if (/(?:انتقالات|صفقة|تعاقد|إقالة|مدرب|تجديد|عقد|رحيل|انضمام|ميركاتو|تشكيلة)/i.test(text)) {
    return ORIGINAL_SPORTS_COVERS.transfersTactics;
  }
  if (/(?:كأس العالم|المونديال|فيفا|تصفيات|كأس آسيا|كأس أمم|المنتخب)/i.test(text)) {
    return ORIGINAL_SPORTS_COVERS.worldCupArena;
  }
  if (/(?:دوري أبطال|دوري ابطال|يويفا|الدوري الإنجليزي|الدوري الإسباني|الدوري الإيطالي|الدوري الايطالي|الدوري الألماني|الدوري الفرنسي|ريال مدريد|برشلونة|ليفربول|مانشستر|أرسنال|ارسنال|تشيلسي|يوفنتوس|ميلان|الإنتر|انتر|باريس سان جيرمان|بايرن ميونخ)/i.test(text)) {
    return ORIGINAL_SPORTS_COVERS.europeChampions;
  }
  return ORIGINAL_SPORTS_COVERS.footballStadium;
}

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'بعد', 'قبل', 'بين', 'حتى',
  'هذا', 'هذه', 'ذلك', 'تلك', 'الذي', 'التي', 'الذين', 'أن', 'إن', 'او', 'أو',
  'و', 'في', 'كل', 'بعض', 'كان', 'كانت', 'يكون', 'تكون', 'قد', 'لقد', 'لا', 'لم', 'لن', 'ما',
]);

function normalizeArabicTokens(input: string): string[] {
  return String(input || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !ARABIC_STOPWORDS.has(t));
}

/** Measure normalized lexical overlap (0..1) so we reject near-verbatim copies of source titles */
export function computeArabicTokenOverlap(originalText: string, rewrittenText: string): number {
  const orig = new Set(normalizeArabicTokens(originalText));
  const next = new Set(normalizeArabicTokens(rewrittenText));
  if (orig.size === 0 || next.size === 0) return 1;
  let shared = 0;
  for (const tok of next) {
    if (orig.has(tok)) shared += 1;
  }
  return shared / Math.min(orig.size, next.size);
}

let geminiNewsClient: GoogleGenAI | null = null;
function getGeminiNewsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiNewsClient) {
    geminiNewsClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiNewsClient;
}

/**
 * Rewrite sports news items via Gemini Interactions API (gemini-helium) in original Arabic wording
 * so headlines & summaries never copy verbatim text from the source publisher.
 */
async function rewriteSportsNewsItems(items: NewsFeedItem[]): Promise<{
  items: NewsFeedItem[];
  errors: string[];
}> {
  if (!items.length) return { items: [], errors: [] };
  const ai = getGeminiNewsClient();
  if (!ai) {
    return {
      items: [],
      errors: ['GEMINI_API_KEY غير مضبوط لإعادة صياغة الأخبار الرياضية بشكل مختلف عن المصدر.'],
    };
  }

  const payload = items.map((item, idx) => ({
    index: idx,
    headline: item.title,
    details: item.summary,
  }));

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'أنت محرر رياضي محترف لمنصة «صوتنا». مهمتك إعادة صياغة كل خبر رياضي بأسلوب عربي صحفي جديد كلياً ومختلف في التراكيب والألفاظ عن نص المصدر لمنع أي تطابق أو انتهاك لحقوق النشر، مع الحفاظ التام على صحة الحقائق والنتائج وأسماء الفرق واللاعبين. اكتب عنواناً جديداً مشوقاً ومباشراً لا يتجاوز 85 حرفاً، وملخصاً جديداً موجزاً من جملة أو جملتين لا يتجاوز 210 أحرف. تجنب نسخ الجمل أو تكرار نفس ترتيب الكلمات، ولا تذكر اسم المصدر داخل النص.',
      input: `أعد صياغة الأخبار الرياضية التالية بصياغة عربية جديدة ومختلفة تماماً عن الأصل، وأرجع مصفوفة JSON فقط:\n${JSON.stringify(payload)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              index: { type: 'integer' },
              title: { type: 'string' },
              summary: { type: 'string' },
            },
            required: ['index', 'title', 'summary'],
          },
        },
      },
    });

    const rawJson = interaction.output_text?.trim() || '[]';
    const parsed = JSON.parse(rawJson) as Array<{
      index: number;
      title: string;
      summary: string;
    }>;

    const rewrittenMap = new Map<number, { title: string; summary: string }>();
    for (const entry of Array.isArray(parsed) ? parsed : []) {
      if (
        Number.isInteger(entry?.index) &&
        typeof entry?.title === 'string' &&
        typeof entry?.summary === 'string'
      ) {
        rewrittenMap.set(entry.index, {
          title: entry.title.trim().slice(0, 120),
          summary: entry.summary.trim().slice(0, 260),
        });
      }
    }

    const accepted: NewsFeedItem[] = [];
    const errors: string[] = [];

    items.forEach((orig, idx) => {
      const rw = rewrittenMap.get(idx);
      if (!rw || rw.title.length < 8 || rw.summary.length < 15) {
        errors.push(`تخطي خبر لعدم توفر صياغة بديلة صالحة: ${orig.sourceName}`);
        return;
      }
      // Reject if headline is too close to the publisher's exact wording
      const titleOverlap = computeArabicTokenOverlap(orig.title, rw.title);
      if (titleOverlap > 0.72 || rw.title === orig.title.trim()) {
        errors.push(`تخطي خبر بسبب تشابه العنوان مع المصدر (${Math.round(titleOverlap * 100)}%)`);
        return;
      }
      accepted.push({
        ...orig,
        title: rw.title,
        summary: rw.summary,
        imageUrl: selectOriginalSportsCover(rw.title, `${orig.title} ${rw.summary}`),
        rewritten: true,
      });
    });

    return { items: accepted, errors };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      items: [],
      errors: [`تعذر إعادة صياغة الأخبار الرياضية عبر Gemini: ${msg}`],
    };
  }
}

export const NEWS_RSS_SOURCES: NewsRssSource[] = [
  {
    id: 'alssaa_iraq',
    name: 'شبكة الساعة',
    url: 'https://alssaa.com/feed',
    defaultScope: 'iraq',
  },
  {
    id: 'bbc_arabic',
    name: 'بي بي سي عربي',
    url: 'https://feeds.bbci.co.uk/arabic/rss.xml',
    defaultScope: 'world',
  },
  {
    id: 'france24_arabic',
    name: 'فرانس 24',
    url: 'https://www.france24.com/ar/rss',
    defaultScope: 'world',
  },
  {
    id: 'cnn_arabic',
    name: 'CNN بالعربية',
    url: 'https://arabic.cnn.com/api/v1/rss/rss.xml',
    defaultScope: 'world',
  },
  {
    id: 'france24_sport',
    name: 'فرانس 24 رياضة',
    url: 'https://www.france24.com/ar/%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9/rss',
    defaultScope: 'sports',
  },
  {
    id: 'independent_arabic',
    name: 'إندبندنت عربية',
    url: 'https://www.independentarabia.com/rss.xml',
    defaultScope: 'world',
  },
];

const IRAQ_TITLE_REGEX =
  /(?:^|[\s:،؛.!?«»"'()[\]\-–—\/])(?:العراق|العراقي|العراقية|العراقيين|عراق|عراقي|بغداد|البصرة|أربيل|اربيل|الموصل|نينوى|كربلاء|النجف|كوردستان|كردستان|السليمانية|دهوك|كركوك|الأنبار|الانبار|ديالى|بابل|ذي قار|ميسان|القادسية|واسط|المثنى|صلاح الدين|السوداني|البرلمان العراقي|مجلس النواب العراقي|الحشد الشعبي|البيشمركة|الدينار العراقي)(?:$|[\s:،؛.!?«»"'()[\]\-–—\/])/i;

const SPORTS_TITLE_REGEX =
  /(?:^|[\s:،؛.!?«»"'()[\]\-–—\/])(?:كرة القدم|الدوري الإنجليزي|الدوري الإسباني|الدوري الايطالي|الدوري الإيطالي|الدوري الألماني|الدوري الفرنسي|الدوري السعودي|الدوري الممتاز|دوري نجوم العراق|دوري أبطال|دوري ابطال|المنتخب العراقي|المنتخب الأولمبي|المنتخب الاولمبي|كأس العراق|كاس العراق|كأس العالم|كأس الملك|كأس السوبر|المونديال|مباراة|مباريات|هدف|أهداف|مدرب|انتقالات|الزوراء|القوة الجوية|نادي الشرطة|نادي الطلبة|نادي أربيل|نادي النجف|نادي الميناء|ريال مدريد|برشلونة|ليفربول|مانشستر سيتي|مانشستر يونايتد|أرسنال|ارسنال|تشيلسي|يوفنتوس|ميلان|الإنتر|انتر|باريس سان جيرمان|بايرن ميونخ|فيفا|يويفا|مبابي|رونالدو|ميسي|صلاح|كأس آسيا|التنس|كرة السلة|كرة الطائرة|الأولمبياد|فورمولا|ملاكمة)(?:$|[\s:،؛.!?«»"'()[\]\-–—\/])/i;

function isIraqFocusedText(title: string): boolean {
  return IRAQ_TITLE_REGEX.test(title);
}

function isSportsFocusedText(title: string): boolean {
  return SPORTS_TITLE_REGEX.test(title);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&hellip;/gi, '…')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—');
}

function stripHtmlAndNormalize(raw: string, maxLen: number): string {
  if (!raw) return '';
  const decoded = decodeHtmlEntities(raw);
  const withoutTags = decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutTags.length <= maxLen) return withoutTags;
  return `${withoutTags.slice(0, maxLen - 1).trim()}…`;
}

function sanitizeHttpsUrl(raw: string): string {
  const candidate = decodeHtmlEntities(String(raw || '')).trim();
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizeHttpsImageUrl(raw: string): string {
  const candidate = sanitizeHttpsUrl(raw);
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function extractTagContent(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractAttrFromTag(block: string, tagName: string, attrName: string): string {
  const escapedTag = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedAttr = attrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagRegex = new RegExp(`<${escapedTag}\\s+([^>]*?)(?:\\/?>)`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(block)) !== null) {
    const attrs = m[1];
    const attrRegex = new RegExp(`${escapedAttr}\\s*=\\s*["']([^"']+)["']`, 'i');
    const am = attrs.match(attrRegex);
    if (am && am[1]) {
      return am[1].trim();
    }
  }
  return '';
}

function extractImageFromItem(block: string, rawDescription: string): string {
  const candidates: string[] = [];

  const mediaContentRegex = /<(?:media:content|media:thumbnail)\s+([^>]*?)\/?>/gi;
  let mc: RegExpExecArray | null;
  while ((mc = mediaContentRegex.exec(block)) !== null) {
    const attrs = mc[1];
    const urlMatch = attrs.match(/url\s*=\s*["']([^"']+)["']/i);
    if (urlMatch?.[1]) candidates.push(urlMatch[1]);
  }

  const encRegex = /<enclosure\s+([^>]*?)\/?>/gi;
  let ec: RegExpExecArray | null;
  while ((ec = encRegex.exec(block)) !== null) {
    const attrs = ec[1];
    const typeMatch = attrs.match(/type\s*=\s*["']([^"']+)["']/i);
    const urlMatch = attrs.match(/url\s*=\s*["']([^"']+)["']/i);
    if (urlMatch?.[1] && (!typeMatch || /image\//i.test(typeMatch[1]))) {
      candidates.push(urlMatch[1]);
    }
  }

  const decodedDesc = decodeHtmlEntities(rawDescription);
  const imgMatch = decodedDesc.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
  if (imgMatch?.[1]) candidates.push(imgMatch[1]);

  for (const raw of candidates) {
    let safe = sanitizeHttpsImageUrl(raw);
    if (!safe) continue;
    // Upgrade tiny BBC 240px thumbnails to crisp 640px
    if (safe.includes('ichef.bbci.co.uk/ace/ws/240/')) {
      safe = safe.replace('/ace/ws/240/', '/ace/ws/640/');
    }
    if (
      !safe.includes('spacer') &&
      !safe.includes('pixel') &&
      !safe.includes('/95/53/') &&
      !safe.endsWith('.svg')
    ) {
      return safe;
    }
  }
  return '';
}

function extractLinkFromItem(block: string): string {
  const rawLink = extractTagContent(block, 'link');
  const fromContent = sanitizeHttpsUrl(rawLink);
  if (fromContent) return fromContent;

  const atomHref = extractAttrFromTag(block, 'link', 'href');
  const fromAtom = sanitizeHttpsUrl(atomHref);
  if (fromAtom) return fromAtom;

  const guid = extractTagContent(block, 'guid');
  const fromGuid = sanitizeHttpsUrl(guid);
  if (fromGuid) return fromGuid;

  return '';
}

function buildExternalKey(sourceUrl: string, title: string): string {
  const normalizedUrl = sourceUrl
    .trim()
    .toLowerCase()
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  const basis = normalizedUrl || title.trim().toLowerCase().replace(/\s+/g, ' ');
  return `rss_${createHash('sha256').update(basis).digest('hex').slice(0, 20)}`;
}

export function parseRssXml(xmlText: string, source: NewsRssSource): NewsFeedItem[] {
  const items: NewsFeedItem[] = [];
  const blockRegex = /<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)>/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(xmlText)) !== null) {
    const block = match[1];
    let title = stripHtmlAndNormalize(extractTagContent(block, 'title'), 180);
    if (!title || title.length < 6) continue;

    // For RSS aggregators like Google News, pull the original publisher name from <source>
    const itemSourceName = stripHtmlAndNormalize(extractTagContent(block, 'source'), 60);
    const resolvedSourceName = itemSourceName || source.name;
    if (source.isAggregator && itemSourceName) {
      const suffix = ` - ${itemSourceName}`;
      if (title.endsWith(suffix)) {
        title = title.slice(0, -suffix.length).trim();
      }
    }

    const rawDesc =
      extractTagContent(block, 'content:encoded') ||
      extractTagContent(block, 'description') ||
      extractTagContent(block, 'summary') ||
      extractTagContent(block, 'content') ||
      '';
    let summary = source.isAggregator ? '' : stripHtmlAndNormalize(rawDesc, 300);
    if (summary && (summary === title || summary.startsWith(title.slice(0, 30)))) {
      if (summary.length <= title.length + 12) summary = '';
    }

    const sourceUrl = extractLinkFromItem(block);
    // Never reuse or hotlink the external publisher's copyrighted article photo
    const imageUrl = selectOriginalSportsCover(title, summary);

    const dateStr =
      decodeHtmlEntities(
        extractTagContent(block, 'pubDate') ||
          extractTagContent(block, 'published') ||
          extractTagContent(block, 'updated') ||
          extractTagContent(block, 'dc:date')
      ).trim();
    const parsedTime = dateStr ? Date.parse(dateStr) : NaN;
    const publishedAt =
      Number.isFinite(parsedTime) && parsedTime > 0 && parsedTime <= Date.now() + 3600_000
        ? parsedTime
        : Date.now();

    const scope: NewsScope =
      source.defaultScope === 'sports' || isSportsFocusedText(title)
        ? 'sports'
        : source.defaultScope === 'iraq' || isIraqFocusedText(title)
          ? 'iraq'
          : 'world';

    // Strictly publish sports news only — skip all non-sports items
    if (scope !== 'sports') {
      continue;
    }

    items.push({
      externalKey: buildExternalKey(sourceUrl, title),
      scope,
      sourceName: resolvedSourceName,
      sourceUrl,
      title,
      summary,
      imageUrl,
      publishedAt,
    });
  }

  return items;
}

async function fetchSourceFeed(source: NewsRssSource): Promise<{
  items: NewsFeedItem[];
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(source.url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SawtnaNewsBot/1.0 (+https://sawtna.app)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      return { items: [], error: `${source.name}: HTTP ${res.status}` };
    }
    const text = await res.text();
    if (!text || (!text.includes('<item') && !text.includes('<entry'))) {
      return { items: [], error: `${source.name}: invalid RSS payload` };
    }
    return { items: parseRssXml(text, source) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { items: [], error: `${source.name}: ${message}` };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLatestNewsBatch(options?: {
  maxIraq?: number;
  maxWorld?: number;
  maxSports?: number;
  existingKeys?: Set<string>;
}): Promise<{
  items: NewsFeedItem[];
  errors: string[];
}> {
  // Sports-only news policy: always ignore iraq/world caps and publish sports only
  const maxSports = Math.max(0, options?.maxSports ?? 3);
  const existingKeys = options?.existingKeys ?? new Set<string>();

  const results = await Promise.allSettled(NEWS_RSS_SOURCES.map((s) => fetchSourceFeed(s)));
  const allItems: NewsFeedItem[] = [];
  const errors: string[] = [];
  const seenInBatch = new Set<string>();
  const seenTitles = new Set<string>();

  for (const r of results) {
    if (r.status === 'fulfilled') {
      if (r.value.error) errors.push(r.value.error);
      for (const item of r.value.items) {
        if (item.scope !== 'sports') continue;
        const titleKey = item.title.trim().toLowerCase().replace(/\s+/g, ' ');
        if (
          existingKeys.has(item.externalKey) ||
          seenInBatch.has(item.externalKey) ||
          seenTitles.has(titleKey)
        ) {
          continue;
        }
        seenInBatch.add(item.externalKey);
        seenTitles.add(titleKey);
        allItems.push(item);
      }
    } else {
      errors.push(String(r.reason));
    }
  }

  // Order newest first for selection, take up to maxSports candidates, then rewrite via Gemini so zero text matches the source
  allItems.sort((a, b) => b.publishedAt - a.publishedAt);
  const candidates = allItems.filter((i) => i.scope === 'sports').slice(0, maxSports);

  const rewrittenResult = await rewriteSportsNewsItems(candidates);
  const allErrors = [...errors, ...rewrittenResult.errors];

  // Order oldest-first inside the returned batch so newest lands on top after insertion
  const combined = rewrittenResult.items.sort((a, b) => a.publishedAt - b.publishedAt);

  return { items: combined, errors: allErrors };
}
