/**
 * Server-only слой данных для SSR.
 *
 * Источник правды — Payload (Local API, тот же процесс Next.js). Пока идёт
 * миграция, `CONTENT_SOURCE=trpc` возвращает старое поведение через NestJS.
 * При ошибке возвращается пустой список / null — страница показывает фолбэк
 * «данные недоступны», а не подменяет реальные данные локальными моками.
 */
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import superjson from 'superjson';
import type { AppRouter } from '@my-website/api';
import type { Article as ArticleContract, Case as CaseContract } from '@my-website/schemas';
import { getPayload } from 'payload';
import config from '@payload-config';

import type { ArticleCardProps } from '@/components/article-card';
import type { CaseCardProps } from '@/components/case-card';
import type { Article, Case as CaseStudy } from '@/payload-types';

const FETCH_TIMEOUT_MS = 5000;
const MAX_DOCS = 200;

type ContentSource = 'payload' | 'trpc';

function getContentSource(): ContentSource {
  return process.env.CONTENT_SOURCE === 'trpc' ? 'trpc' : 'payload';
}

/** Базовый URL бэкенда для серверного рендера (читается в рантайме). */
export function getServerApiBaseUrl(): string {
  const raw = (
    process.env.API_URL ??
    process.env.BACKEND_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    ''
  ).trim();
  const base = raw || 'http://localhost:4000';
  return base.replace(/\/$/, '');
}

function fetchNoStore(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  return fetch(input, { ...init, cache: 'no-store', signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
}

function createServerTrpcClient() {
  const baseUrl = getServerApiBaseUrl();
  return {
    baseUrl,
    client: createTRPCClient<AppRouter>({
      links: [
        httpBatchLink({
          url: `${baseUrl}/trpc`,
          transformer: superjson,
          fetch: fetchNoStore,
        }),
      ],
    }),
  };
}

function logSsrError(fn: string, error: unknown, source: string) {
  console.error(`[ssr] ${fn} failed (source: ${source}).`, error);
}

function toDateOnly(value: null | string | undefined): string | undefined {
  if (!value) return undefined;
  return value.slice(0, 10);
}

function mediaUrl(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const url = (value as { url?: unknown }).url;
  return typeof url === 'string' && url ? url : undefined;
}

export function mapArticleToCard(a: Article): ArticleCardProps {
  return {
    slug: a.slug,
    title: a.title,
    description: a.description,
    subtitle: a.subtitle,
    date: toDateOnly(a.date),
    updatedAt: a.updatedAt,
    readTime: a.readTime,
    category: a.category,
    content: a.content,
    coverImage: mediaUrl(a.coverImage) ?? a.coverImageSrc ?? undefined,
    readHref: `/articles/${a.slug}`,
  };
}

export function mapCaseToCard(c: CaseStudy): CaseCardProps {
  return {
    slug: c.slug,
    title: c.title,
    role: c.role,
    description: c.description,
    fullTitle: c.fullTitle,
    subtitle: c.subtitle,
    logo: c.logo,
    actions: (c.actions ?? []).map((a) => ({
      id: a.key,
      label: a.label,
      href: a.href,
      emphasis: a.emphasis ?? undefined,
    })),
    meta: c.meta
      ? {
          role: c.meta.role,
          duration: c.meta.duration,
          status: c.meta.status,
          stack: c.meta.stack,
        }
      : undefined,
    problem: c.problem,
    solution: c.solution,
    results: c.results,
    previewImageSrc: mediaUrl(c.previewImage) ?? c.previewImageSrc ?? undefined,
    previewCaption: c.previewCaption ?? undefined,
  };
}

function mapContractArticleToCard(a: ArticleContract): ArticleCardProps {
  return {
    slug: a.slug,
    title: a.title,
    description: a.description,
    subtitle: a.subtitle,
    date: a.date,
    readTime: a.readTime,
    category: a.category,
    content: a.content,
    coverImage: a.coverImage ?? undefined,
    readHref: `/articles/${a.slug}`,
  };
}

function mapContractCaseToCard(c: CaseContract): CaseCardProps {
  return {
    slug: c.slug,
    title: c.title,
    role: c.role,
    description: c.description,
    fullTitle: c.fullTitle,
    subtitle: c.subtitle,
    logo: c.logo,
    actions: c.actions.map((a) => ({
      id: a.id,
      label: a.label,
      href: a.href,
      emphasis: a.emphasis ?? undefined,
    })),
    meta: c.meta,
    problem: c.problem,
    solution: c.solution,
    results: c.results,
    previewImageSrc: c.previewImageSrc ?? undefined,
    previewCaption: c.previewCaption ?? undefined,
  };
}

async function getArticlesFromPayload(): Promise<ArticleCardProps[]> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'articles',
    depth: 1,
    limit: MAX_DOCS,
    sort: 'date',
    overrideAccess: false,
  });

  return docs.map(mapArticleToCard);
}

async function getCasesFromPayload(): Promise<CaseCardProps[]> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'cases',
    depth: 1,
    limit: MAX_DOCS,
    sort: 'id',
    overrideAccess: false,
  });

  return docs.map(mapCaseToCard);
}

async function getArticleBySlugFromPayload(slug: string): Promise<ArticleCardProps | null> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'articles',
    depth: 1,
    limit: 1,
    where: { slug: { equals: slug } },
    overrideAccess: false,
  });

  return docs[0] ? mapArticleToCard(docs[0]) : null;
}

async function getCaseBySlugFromPayload(slug: string): Promise<CaseCardProps | null> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'cases',
    depth: 1,
    limit: 1,
    where: { slug: { equals: slug } },
    overrideAccess: false,
  });

  return docs[0] ? mapCaseToCard(docs[0]) : null;
}

async function getArticlesFromTrpc(): Promise<ArticleCardProps[]> {
  const { baseUrl, client } = createServerTrpcClient();
  try {
    const data = await client.articles.list.query();
    return data.map(mapContractArticleToCard);
  } catch (error) {
    logSsrError('articles.list', error, baseUrl);
    return [];
  }
}

async function getCasesFromTrpc(): Promise<CaseCardProps[]> {
  const { baseUrl, client } = createServerTrpcClient();
  try {
    const data = await client.cases.list.query();
    return data.map(mapContractCaseToCard);
  } catch (error) {
    logSsrError('cases.list', error, baseUrl);
    return [];
  }
}

async function getArticleBySlugFromTrpc(slug: string): Promise<ArticleCardProps | null> {
  const { baseUrl, client } = createServerTrpcClient();
  try {
    const data = await client.articles.bySlug.query({ slug });
    return data ? mapContractArticleToCard(data) : null;
  } catch (error) {
    logSsrError(`articles.bySlug(${slug})`, error, baseUrl);
    return null;
  }
}

async function getCaseBySlugFromTrpc(slug: string): Promise<CaseCardProps | null> {
  const { baseUrl, client } = createServerTrpcClient();
  try {
    const data = await client.cases.bySlug.query({ slug });
    return data ? mapContractCaseToCard(data) : null;
  } catch (error) {
    logSsrError(`cases.bySlug(${slug})`, error, baseUrl);
    return null;
  }
}

export async function getArticlesServer(): Promise<ArticleCardProps[]> {
  if (getContentSource() === 'trpc') return getArticlesFromTrpc();

  try {
    return await getArticlesFromPayload();
  } catch (error) {
    logSsrError('payload articles', error, 'payload');
    return [];
  }
}

export async function getCasesServer(): Promise<CaseCardProps[]> {
  if (getContentSource() === 'trpc') return getCasesFromTrpc();

  try {
    return await getCasesFromPayload();
  } catch (error) {
    logSsrError('payload cases', error, 'payload');
    return [];
  }
}

export async function getArticleBySlugServer(slug: string): Promise<ArticleCardProps | null> {
  if (getContentSource() === 'trpc') return getArticleBySlugFromTrpc(slug);

  try {
    return await getArticleBySlugFromPayload(slug);
  } catch (error) {
    logSsrError(`payload articles.bySlug(${slug})`, error, 'payload');
    return null;
  }
}

export async function getCaseBySlugServer(slug: string): Promise<CaseCardProps | null> {
  if (getContentSource() === 'trpc') return getCaseBySlugFromTrpc(slug);

  try {
    return await getCaseBySlugFromPayload(slug);
  } catch (error) {
    logSsrError(`payload cases.bySlug(${slug})`, error, 'payload');
    return null;
  }
}
