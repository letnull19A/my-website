import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { getPayload } from 'payload';
import config from '@payload-config';

interface SeedArticle {
  category: string;
  content: string;
  coverImage: null | string;
  date: string;
  description: string;
  linkedinHref: null | string;
  readTime: string;
  slug: string;
  subtitle: string;
  telegramHref: null | string;
  title: string;
}

interface SeedCase {
  actions: Array<{
    emphasis?: 'primary' | 'secondary';
    href: string;
    id: string;
    label: string;
  }>;
  description: string;
  fullTitle: string;
  logo: string;
  meta: {
    duration: string;
    role: string;
    stack: string;
    status: string;
  };
  previewCaption: null | string;
  previewImageSrc: null | string;
  problem: string;
  results: string;
  role: string;
  slug: string;
  solution: string;
  subtitle: string;
  title: string;
}

interface SeedData {
  articles: SeedArticle[];
  cases: SeedCase[];
}

function readSeedData(): SeedData {
  const candidates = [
    path.resolve(process.cwd(), '../backend/data/db.json'),
    path.resolve(process.cwd(), 'apps/backend/data/db.json'),
  ];
  const file = candidates.find((candidate) => existsSync(candidate));

  if (!file) {
    throw new Error(`Seed data not found. Looked in: ${candidates.join(', ')}`);
  }

  return JSON.parse(readFileSync(file, 'utf8')) as SeedData;
}

async function seedAdmin(payload: Awaited<ReturnType<typeof getPayload>>): Promise<void> {
  const { totalDocs } = await payload.count({ collection: 'users', overrideAccess: true });
  if (totalDocs > 0) {
    console.log(`[seed] users already exist (${totalDocs}), skipping admin creation`);
    return;
  }

  const email = (process.env.SEED_ADMIN_EMAIL ?? '').trim();
  const password = (process.env.SEED_ADMIN_PASSWORD ?? '').trim();

  if (!email || !password) {
    console.log(
      '[seed] set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create the first admin, or use the first-user flow in /admin',
    );
    return;
  }

  await payload.create({
    collection: 'users',
    data: {
      email,
      password,
      name: 'Admin',
      roles: ['admin'],
    },
    overrideAccess: true,
  });
  console.log(`[seed] created admin ${email}`);
}

async function seedArticles(
  payload: Awaited<ReturnType<typeof getPayload>>,
  articles: SeedArticle[],
): Promise<void> {
  for (const article of articles) {
    const existing = await payload.find({
      collection: 'articles',
      where: { slug: { equals: article.slug } },
      limit: 1,
      overrideAccess: true,
      draft: true,
    });

    const data = {
      slug: article.slug,
      title: article.title,
      description: article.description,
      subtitle: article.subtitle,
      date: new Date(`${article.date}T00:00:00.000Z`).toISOString(),
      readTime: article.readTime,
      category: article.category,
      content: article.content,
      coverImageSrc: article.coverImage,
      linkedinHref: article.linkedinHref,
      telegramHref: article.telegramHref,
      _status: 'published' as const,
    };

    if (existing.docs[0]) {
      await payload.update({
        collection: 'articles',
        id: existing.docs[0].id,
        data,
        draft: false,
        overrideAccess: true,
      });
      console.log(`[seed] updated article ${article.slug}`);
    } else {
      await payload.create({
        collection: 'articles',
        data,
        draft: false,
        overrideAccess: true,
      });
      console.log(`[seed] created article ${article.slug}`);
    }
  }
}

async function seedCases(
  payload: Awaited<ReturnType<typeof getPayload>>,
  cases: SeedCase[],
): Promise<void> {
  for (const caseStudy of cases) {
    const existing = await payload.find({
      collection: 'cases',
      where: { slug: { equals: caseStudy.slug } },
      limit: 1,
      overrideAccess: true,
      draft: true,
    });

    const data = {
      slug: caseStudy.slug,
      title: caseStudy.title,
      role: caseStudy.role,
      description: caseStudy.description,
      fullTitle: caseStudy.fullTitle,
      subtitle: caseStudy.subtitle,
      actions: caseStudy.actions.map((action) => ({
        key: action.id,
        label: action.label,
        href: action.href,
        emphasis: action.emphasis,
      })),
      meta: caseStudy.meta,
      problem: caseStudy.problem,
      solution: caseStudy.solution,
      results: caseStudy.results,
      logo: caseStudy.logo,
      previewImageSrc: caseStudy.previewImageSrc,
      previewCaption: caseStudy.previewCaption,
      _status: 'published' as const,
    };

    if (existing.docs[0]) {
      await payload.update({
        collection: 'cases',
        id: existing.docs[0].id,
        data,
        draft: false,
        overrideAccess: true,
      });
      console.log(`[seed] updated case ${caseStudy.slug}`);
    } else {
      await payload.create({
        collection: 'cases',
        data,
        draft: false,
        overrideAccess: true,
      });
      console.log(`[seed] created case ${caseStudy.slug}`);
    }
  }
}

async function main(): Promise<void> {
  const payload = await getPayload({ config });

  try {
    const data = readSeedData();
    await seedAdmin(payload);
    await seedArticles(payload, data.articles);
    await seedCases(payload, data.cases);
  } finally {
    await payload.destroy();
  }
}

await main();
