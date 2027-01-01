import { createHash } from 'node:crypto';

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
  /(?:^|[\s:،؛.!?«»"'()[\]\-–—\/])(?:كرة القدم|الدوري الممتاز|دوري نجوم العراق|دوري أبطال|دوري ابطال|المنتخب العراقي|المنتخب الأولمبي|المنتخب الاولمبي|كأس العراق|كاس العراق|كأس العالم|الزوراء|القوة الجوية|نادي الشرطة|نادي الطلبة|نادي أربيل|نادي النجف|نادي الميناء|ريال مدريد|برشلونة|ليفربول|مانشستر سيتي|مانشستر يونايتد|أرسنال|ارسنال|تشيلسي|يوفنتوس|ميلان|الإنتر|باريس سان جيرمان|بايرن ميونخ|فيفا|يويفا|مبابي|رونالدو|ميسي|صلاح|كأس آسيا|أميركا الجنوبية|التنس|كرة السلة|الأولمبياد)(?:$|[\s:،؛.!?«»"'()[\]\-–—\/])/i;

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
    const imageUrl = extractImageFromItem(block, rawDesc);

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

    // Skip unrelated non-Iraq items from the Iraq aggregator search feed
    if (source.isAggregator && source.defaultScope === 'iraq' && scope !== 'iraq') {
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
  const maxIraq = Math.max(0, options?.maxIraq ?? 3);
  const maxWorld = Math.max(0, options?.maxWorld ?? 2);
  const maxSports = Math.max(0, options?.maxSports ?? 2);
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

  // Strongly prioritize items with real verified images in every scope
  allItems.sort((a, b) => {
    if (Boolean(a.imageUrl) !== Boolean(b.imageUrl)) return a.imageUrl ? -1 : 1;
    const hourBucketA = Math.floor(a.publishedAt / (30 * 60 * 1000));
    const hourBucketB = Math.floor(b.publishedAt / (30 * 60 * 1000));
    if (hourBucketA !== hourBucketB) return hourBucketB - hourBucketA;
    return b.publishedAt - a.publishedAt;
  });

  const pickByScope = (scope: NewsScope, max: number) => {
    const pool = allItems.filter((i) => i.scope === scope);
    const withImage = pool.filter((i) => Boolean(i.imageUrl));
    return (withImage.length > 0 ? withImage : pool).slice(0, max);
  };

  const iraqItems = pickByScope('iraq', maxIraq);
  const worldItems = pickByScope('world', maxWorld);
  const sportsItems = pickByScope('sports', maxSports);

  // Order oldest-first inside the returned batch so newest lands on top after insertion
  const combined = [...iraqItems, ...worldItems, ...sportsItems].sort(
    (a, b) => a.publishedAt - b.publishedAt
  );

  return { items: combined, errors };
}
