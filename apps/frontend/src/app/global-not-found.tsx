import type { Metadata } from 'next';
import { PT_Mono } from 'next/font/google';
import Link from 'next/link';

import { buttonVariants } from '@/components/button';
import { Header } from '@/components/header';
import { cn } from '@/lib/utils';

import '@/styles/main.scss';
import './globals.css';

const ptMono = PT_Mono({
  variable: '--font-sans',
  subsets: ['latin'],
  weight: '400',
});

const navData = {
  brand: { title: 'Letnull19A Portfolio', href: '/' },
  items: [
    { id: 'main', label: 'Main page', href: '/' },
    { id: 'cases', label: 'Cases', href: '/#cases' },
    { id: 'articles', label: 'Articles', href: '/articles' },
  ],
  action: { label: 'Contact me', href: '/#contact' },
};

export const metadata: Metadata = {
  title: "Page not found",
  description: 'The requested page does not exist.',
};

/**
 * Global 404 for unmatched URLs. With two root layouts ((site) and (payload))
 * Next cannot compose a 404 from a single layout, so this file renders a full
 * HTML document itself (experimental.globalNotFound).
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={`${ptMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col overflow-x-hidden bg-background text-foreground font-mono select-none">
        <Header {...navData} />
        <main
          id="main-content"
          className="flex-1 flex flex-col items-center justify-center gap-6 px-4 py-16 text-center border-b border-border bg-[linear-gradient(to_right,rgba(154,208,0,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(154,208,0,0.05)_1px,transparent_1px)] bg-[size:24px_24px]"
        >
          <p className="text-xs tracking-[0.3em] text-lime-light/70 uppercase">Error 404</p>
          <h1 className="max-w-2xl text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-lime-light uppercase">
            This page doesn&apos;t exist
          </h1>
          <p className="max-w-md text-sm sm:text-base text-lime-light/80 leading-relaxed">
            If your project doesn&apos;t exist as well, contact me to make it real.
          </p>
          <Link
            href="/"
            className={cn(buttonVariants({ variant: 'lime-light', size: 'lg' }), 'h-14 px-10 text-lg')}
          >
            BACK TO MAIN PAGE
          </Link>
        </main>
      </body>
    </html>
  );
}
