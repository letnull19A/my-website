import type { Metadata } from 'next';
import { Footer } from '@/components/footer';
import { Header } from '@/components/header';
import { DataUnavailable } from '@/components/data-unavailable';
import { AskSection } from '@/sections/ask';
import { ContactSection } from '@/sections/contact';
import { ArticleDetailSection } from '@/sections/article-detail';
import { getArticleBySlugServer, getArticlesServer } from '@/lib/server-api';
import { SITE_URL, SITE_TITLE, SITE_OG_IMAGE, SITE_AUTHOR } from '@/lib/site';

interface Props {
  params: Promise<{ slug: string }>;
}

// SSR: детальная статья рендерится на сервере в рантайме,
// данные всегда свежие из бэкенда с фолбэком на локальные моки.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const currentArticle = await getArticleBySlugServer(slug);
  if (!currentArticle) return {};

  const title = `${currentArticle.title} — Article`;
  const description = currentArticle.description;
  const url = `${SITE_URL}/articles/${currentArticle.slug}`;
  const ogImage =
    typeof currentArticle.coverImage === 'string' && currentArticle.coverImage
      ? currentArticle.coverImage
      : SITE_OG_IMAGE;

  return {
    title,
    description,
    authors: [{ name: SITE_AUTHOR, url: SITE_URL }],
    keywords: [
      ...(currentArticle.category ? [currentArticle.category] : []),
      SITE_AUTHOR,
      'Letnull19A',
    ],
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: 'article',
      siteName: SITE_TITLE,
      title,
      description,
      url,
      publishedTime: currentArticle.date,
      modifiedTime: currentArticle.updatedAt ?? currentArticle.date,
      authors: [SITE_AUTHOR],
      images: [{ url: ogImage }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}

const navData = {
  brand: { title: 'Letnull19A Portfolio', href: '/' },
  items: [
    { id: 'article', label: 'Article', href: '#article' },
    { id: 'ask', label: 'Ask', href: '#ask' },
  ],
  action: { label: 'Contact me', href: '#contact' },
};

export default async function ArticleDetailPage({ params }: Props) {
  const { slug } = await params;
  const currentArticle = await getArticleBySlugServer(slug);

  if (!currentArticle) {
    return (
      <div className="min-h-screen bg-background text-foreground font-mono">
        <Header {...navData} />
        <main id="main-content" className="flex flex-col items-center justify-center min-h-[60vh] px-4">
          <DataUnavailable
            message="This article could not be loaded. Please try again later."
            backHref="/articles"
            backLabel="BACK TO ARTICLES"
          />
        </main>
        <Footer />
      </div>
    );
  }

  // Фильтруем остальные статьи для блока "MORE ARTICLES"
  const allArticles = await getArticlesServer();
  const otherArticles = allArticles.filter((a) => a.slug !== slug);

  const articleUrl = `${SITE_URL}/articles/${currentArticle.slug}`;
  const coverImage =
    typeof currentArticle.coverImage === 'string' && currentArticle.coverImage
      ? currentArticle.coverImage
      : SITE_OG_IMAGE;
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: currentArticle.title,
    description: currentArticle.description,
    image: new URL(coverImage, SITE_URL).toString(),
    datePublished: currentArticle.date,
    dateModified: currentArticle.updatedAt ?? currentArticle.date,
    author: {
      '@type': 'Person',
      name: SITE_AUTHOR,
      url: SITE_URL,
    },
    publisher: {
      '@type': 'Person',
      name: SITE_AUTHOR,
      url: SITE_URL,
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
    url: articleUrl,
    articleSection: currentArticle.category,
    inLanguage: 'en',
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <Header {...navData} />
      <main id="main-content" className="divide-y divide-border">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
        />
        <ArticleDetailSection
          title={currentArticle.title}
          subtitle={currentArticle.subtitle || currentArticle.description}
          date={currentArticle.date}
          readTime={currentArticle.readTime}
          category={currentArticle.category}
          content={currentArticle.content || ''}
          coverImage={currentArticle.coverImage}
          slug={currentArticle.slug}
          otherArticles={otherArticles}
        />
      </main>
      <AskSection />
      <ContactSection />
      <Footer />
    </div>
  );
}