import fs from 'node:fs';
import path from 'node:path';

import type { Payload } from 'payload';
import sharp from 'sharp';

import type { Article, Media } from '@/payload-types';

const COVER_WIDTH = 1200;
const COVER_HEIGHT = 630;
const TITLE_BOX_WIDTH = 1010;
// DejaVu Sans Mono advance width is ~0.602em; keep a small safety margin.
const MONO_CHAR_RATIO = 0.62;

// Single quotes keep the value valid inside an XML double-quoted attribute.
const FONT_STACK = "'DejaVu Sans Mono', 'DejaVu Sans', monospace";
const ACCENT = '#c9ff3d';
const BACKGROUND = '#080b07';
const TEXT_PRIMARY = '#e8f5d8';
const TEXT_MUTED = '#7d8a6d';

const S3_ENABLED = Boolean(process.env.S3_BUCKET);
const MEDIA_DIR = process.env.MEDIA_DIR || 'media';

function isLocalMediaUrl(media: Media): boolean {
  return (media.url ?? '').includes('/api/media/');
}

/**
 * Local uploads live on the container filesystem and disappear on redeploy.
 */
function localCoverMissing(media: Media): boolean {
  if (!media.filename) return true;
  return !fs.existsSync(path.join(MEDIA_DIR, media.filename));
}

/**
 * A cover needs regeneration when:
 * - S3 is enabled and the cover still points at a local upload (migrate it), or
 * - S3 is disabled and the local file no longer exists (heal after redeploy).
 */
function coverNeedsRegeneration(media: Media): boolean {
  if (!isLocalMediaUrl(media)) return false;
  if (S3_ENABLED) return true;
  return localCoverMissing(media);
}

export interface ArticleCoverInput {
  title: string;
  slug: string;
  category: string;
  date: string;
  readTime: string;
}

export interface ArticleCoverFile {
  data: Buffer;
  mimetype: 'image/png';
  name: string;
  size: number;
}

type ArticleCoverSource = Pick<
  Article,
  'id' | 'title' | 'slug' | 'category' | 'date' | 'readTime' | 'coverImage' | 'coverImageSrc'
>;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function compact(value: string, max: number): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function wrapWords(value: string, maxChars: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }

    if (current) lines.push(current);
    current = word;
  }

  if (current) lines.push(current);
  return lines;
}

interface TitleLayout {
  fontSize: number;
  lines: string[];
}

function layoutTitle(title: string): TitleLayout {
  const normalized = title.toUpperCase();

  for (const fontSize of [64, 58, 52, 46, 40]) {
    const maxChars = Math.max(12, Math.floor(TITLE_BOX_WIDTH / (fontSize * MONO_CHAR_RATIO)));
    const lines = wrapWords(normalized, maxChars);
    if (lines.length <= 4) {
      return { fontSize, lines };
    }
  }

  const fontSize = 40;
  const maxChars = Math.floor(TITLE_BOX_WIDTH / (fontSize * MONO_CHAR_RATIO));
  const lines = wrapWords(normalized, maxChars).slice(0, 4);
  const last = lines[3] ?? '';
  lines[3] = `${last.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
  return { fontSize, lines };
}

/** Deterministic barcode-like motif derived from the slug. */
function barcode(slug: string): string {
  let seed = 7;
  for (const char of slug) seed = (seed * 31 + char.charCodeAt(0)) % 100003;

  const bars: string[] = [];
  let x = 0;
  for (let index = 0; index < 22; index += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const width = 2 + (seed % 5);
    const height = 12 + ((seed >> 4) % 26);
    if (index % 2 === 0) {
      bars.push(
        `<rect x="${x}" y="${96 - height}" width="${width}" height="${height}" fill="${ACCENT}" fill-opacity="0.55"/>`,
      );
    }
    x += width + 3;
  }

  return `<g transform="translate(${COVER_WIDTH - 120 - x} ${COVER_HEIGHT - 40})">${bars.join('')}</g>`;
}

function buildCoverSvg(input: ArticleCoverInput): string {
  const title = layoutTitle(input.title);
  const category = compact(input.category.toUpperCase(), 48);
  const slug = compact(input.slug, 62);
  const date = compact(input.date.slice(0, 10), 10);
  const readTime = compact(input.readTime.toUpperCase(), 20);

  const titleStartY = 240;
  const lineHeight = Math.round(title.fontSize * 1.18);
  const titleLines = title.lines
    .map(
      (line, index) =>
        `<text x="72" y="${titleStartY + index * lineHeight}" font-family="${FONT_STACK}" font-size="${title.fontSize}" font-weight="700" letter-spacing="-1" fill="${TEXT_PRIMARY}">${escapeXml(line)}</text>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${COVER_WIDTH}" height="${COVER_HEIGHT}" viewBox="0 0 ${COVER_WIDTH} ${COVER_HEIGHT}">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0d1409"/>
      <stop offset="55%" stop-color="${BACKGROUND}"/>
      <stop offset="100%" stop-color="#101a0b"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#ffffff" stroke-opacity="0.045" stroke-width="1"/>
    </pattern>
    <radialGradient id="glow" cx="82%" cy="16%" r="55%">
      <stop offset="0%" stop-color="${ACCENT}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${ACCENT}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="url(#fade)"/>
  <rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="url(#grid)"/>
  <rect width="${COVER_WIDTH}" height="${COVER_HEIGHT}" fill="url(#glow)"/>

  <rect x="20" y="20" width="${COVER_WIDTH - 40}" height="${COVER_HEIGHT - 40}" fill="none" stroke="${ACCENT}" stroke-opacity="0.35" stroke-width="2"/>
  <path d="M 20 76 L 20 20 L 76 20" fill="none" stroke="${ACCENT}" stroke-width="5"/>
  <path d="M ${COVER_WIDTH - 76} ${COVER_HEIGHT - 20} L ${COVER_WIDTH - 20} ${COVER_HEIGHT - 20} L ${COVER_WIDTH - 20} ${COVER_HEIGHT - 76}" fill="none" stroke="${ACCENT}" stroke-width="5"/>

  <text x="72" y="92" font-family="${FONT_STACK}" font-size="20" font-weight="700" letter-spacing="4" fill="${ACCENT}">LETNULL19A // ARTICLE</text>
  <text x="${COVER_WIDTH - 72}" y="92" text-anchor="end" font-family="${FONT_STACK}" font-size="18" letter-spacing="2" fill="${TEXT_MUTED}">${escapeXml(date)} // ${escapeXml(readTime)}</text>

  <rect x="72" y="146" width="${Math.max(80, category.length * 13 + 28)}" height="34" fill="${ACCENT}"/>
  <text x="86" y="169" font-family="${FONT_STACK}" font-size="17" font-weight="700" letter-spacing="2" fill="${BACKGROUND}">${escapeXml(category)}</text>

  <line x1="72" y1="212" x2="${COVER_WIDTH - 72}" y2="212" stroke="${ACCENT}" stroke-opacity="0.28" stroke-width="1"/>

  ${titleLines}

  <line x1="72" y1="${COVER_HEIGHT - 118}" x2="${COVER_WIDTH - 72}" y2="${COVER_HEIGHT - 118}" stroke="#ffffff" stroke-opacity="0.08" stroke-width="1"/>
  <text x="72" y="${COVER_HEIGHT - 80}" font-family="${FONT_STACK}" font-size="17" letter-spacing="2" fill="${TEXT_MUTED}">/${escapeXml(slug)}</text>
  <text x="72" y="${COVER_HEIGHT - 52}" font-family="${FONT_STACK}" font-size="15" letter-spacing="3" fill="${TEXT_MUTED}">ENGINEERING NOTES // ALEKSEI VOLKOV</text>
  ${barcode(input.slug)}
</svg>`;
}

export async function renderArticleCover(input: ArticleCoverInput): Promise<ArticleCoverFile> {
  const svg = buildCoverSvg(input);
  const data = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  const name = `cover-${input.slug.replace(/[^a-z0-9-]/gi, '-').slice(0, 80)}.png`;

  return {
    data,
    mimetype: 'image/png',
    name,
    size: data.length,
  };
}

async function createCoverMedia(
  payload: Payload,
  input: ArticleCoverInput,
): Promise<number | null> {
  const cover = await renderArticleCover(input);
  const media = await payload.create({
    collection: 'media',
    data: {
      alt: `${input.title} — article cover`,
      caption: `${input.category.toUpperCase()} // ${input.date.slice(0, 10)}`,
    },
    file: {
      data: cover.data,
      mimetype: cover.mimetype,
      name: cover.name,
      size: cover.size,
    },
    overrideAccess: true,
  });

  return media.id;
}

/**
 * Best-effort cover for an existing article.
 *
 * Skips articles that already point at a media upload or a legacy static
 * path. The article update carries `skipRag` so a cover backfill does not
 * trigger a second RAG ingest.
 */
export async function ensureArticleCover(
  payload: Payload,
  article: ArticleCoverSource,
  options: { force?: boolean } = {},
): Promise<{ mediaId: number; status: 'created' } | { status: 'skipped' }> {
  if (!options.force) {
    // Re-read the article: a scheduled backfill may race with the writer job,
    // which sets coverImage in the same create call.
    const current = (await payload
      .findByID({
        collection: 'articles',
        id: article.id,
        depth: 0,
        overrideAccess: true,
        select: { coverImage: true, coverImageSrc: true },
      })
      .catch(() => null)) as Pick<Article, 'coverImage' | 'coverImageSrc'> | null;

    if (!current || current.coverImage || current.coverImageSrc) {
      return { status: 'skipped' };
    }
  }

  const mediaId = await createCoverMedia(payload, {
    title: article.title,
    slug: article.slug,
    category: article.category,
    date: article.date,
    readTime: article.readTime,
  });

  if (mediaId === null) {
    return { status: 'skipped' };
  }

  await payload.update({
    collection: 'articles',
    id: article.id,
    data: { coverImage: mediaId },
    context: { skipRag: true },
    overrideAccess: true,
  });

  return { mediaId, status: 'created' };
}

/**
 * Cover for an article that is about to be created.
 *
 * Returns the media id so the caller can set `coverImage` in the same create
 * call (no second article version and no duplicate RAG hook). Failures are
 * reported to the caller, which should keep the article without a cover.
 */
export async function createArticleCover(
  payload: Payload,
  input: ArticleCoverInput,
): Promise<number> {
  const mediaId = await createCoverMedia(payload, input);
  if (mediaId === null) {
    throw new Error('Cover media was not created');
  }

  return mediaId;
}

export interface ArticleCoverBackfillItem {
  id: number;
  slug: string;
  status: 'created' | 'failed' | 'skipped';
  mediaId?: number;
  error?: string;
}

export interface ArticleCoverBackfillResult {
  processed: number;
  created: number;
  skipped: number;
  failed: number;
  items: ArticleCoverBackfillItem[];
}

export interface ArticleCoverBackfillOptions {
  force?: boolean;
  limit?: number;
}

/**
 * Fill covers for articles that have neither a Media upload nor a legacy
 * static path. Used by both `appctl articles:covers` and the scheduled
 * `article-covers` job.
 */
export async function backfillArticleCovers(
  payload: Payload,
  options: ArticleCoverBackfillOptions = {},
): Promise<ArticleCoverBackfillResult> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);

  const { docs } = await payload.find({
    collection: 'articles',
    sort: '-date',
    limit: 200,
    depth: 1,
    overrideAccess: true,
  });

  const candidates = options.force
    ? docs
    : docs.filter((article) => {
        if (article.coverImage && typeof article.coverImage === 'object') {
          return coverNeedsRegeneration(article.coverImage);
        }

        if (article.coverImage) return false;
        return !article.coverImageSrc;
      });

  const targets = candidates.slice(0, limit);

  const result: ArticleCoverBackfillResult = {
    processed: targets.length,
    created: 0,
    skipped: 0,
    failed: 0,
    items: [],
  };

  for (const article of targets) {
    try {
      const existing =
        article.coverImage && typeof article.coverImage === 'object' ? article.coverImage : null;
      const cover = await ensureArticleCover(payload, article, {
        force: options.force || Boolean(existing),
      });

      if (cover.status === 'created') {
        result.created += 1;
        result.items.push({
          id: article.id,
          slug: article.slug,
          status: 'created',
          mediaId: cover.mediaId,
        });

        if (existing) {
          // The old cover was replaced (force or a missing local file); drop it
          // so the media collection does not accumulate dead uploads.
          await payload
            .delete({ collection: 'media', id: existing.id, overrideAccess: true })
            .catch(() => undefined);
        }
      } else {
        result.skipped += 1;
        result.items.push({ id: article.id, slug: article.slug, status: 'skipped' });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.failed += 1;
      result.items.push({
        id: article.id,
        slug: article.slug,
        status: 'failed',
        error: message.slice(0, 300),
      });
    }
  }

  return result;
}
