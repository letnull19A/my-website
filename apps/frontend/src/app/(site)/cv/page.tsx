import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { email } from "@/config/social";
import { cv } from "@/lib/cv";
import { SITE_URL } from "@/lib/site";
import { CvSection } from "@/sections/cv";

export const metadata: Metadata = {
  title: "CV — Full Stack Developer",
  description:
    "CV of Aleksei Volkov (Letnull19A): full-stack developer with 5+ years of experience in React, TypeScript, Node.js, NestJS, and PostgreSQL. Based in Tbilisi, working remotely.",
  keywords: [
    "Aleksei Volkov",
    "Letnull19A",
    "CV",
    "resume",
    "full stack developer",
    "React developer",
    "Node.js developer",
    "NestJS",
    "TypeScript",
    "PostgreSQL",
    "remote developer",
    "Tbilisi",
  ],
  alternates: {
    canonical: "/cv",
    types: {
      "text/markdown": "/cv.md",
      "text/plain": "/llms.txt",
    },
  },
  openGraph: {
    type: "profile",
    title: "CV — Aleksei Volkov (Letnull19A)",
    description:
      "Full-stack developer with 5+ years of experience: React, TypeScript, Node.js, NestJS, PostgreSQL. Remote from Tbilisi, Georgia.",
    url: "/cv",
  },
};

const navData = {
  brand: { title: "Letnull19A Portfolio", href: "/" },
  items: [
    { id: "cases", label: "Cases", href: "/#cases" },
    { id: "about", label: "About", href: "/#about" },
    { id: "process", label: "Process", href: "/#process" },
    { id: "ask", label: "Ask", href: "/#ask" },
    { id: "articles", label: "Articles", href: "/#articles" },
  ],
  action: { label: "Contact me", href: "/#contact" },
};

const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: cv.name,
  alternateName: cv.handle,
  jobTitle: cv.title,
  description: cv.summary,
  url: `${SITE_URL}/cv`,
  email: `mailto:${email}`,
  address: {
    "@type": "PostalAddress",
    addressLocality: "Tbilisi",
    addressCountry: "GE",
  },
  sameAs: [
    "https://github.com/letnull19a",
    "https://www.linkedin.com/in/aleksei-volkov-572ba9401/",
    "https://t.me/alexei_wolkoff",
  ],
  alumniOf: cv.education.map((entry) => ({
    "@type": "CollegeOrUniversity",
    name: entry.institution,
  })),
  knowsLanguage: cv.languages.map((item) => ({
    "@type": "Language",
    name: item.language,
  })),
  hasOccupation: {
    "@type": "Occupation",
    name: cv.title,
    occupationLocation: {
      "@type": "Country",
      name: "Georgia",
    },
  },
};

export default function CvPage() {
  return (
    <div className="min-h-screen bg-background font-mono text-foreground">
      <Header {...navData} />
      <main id="main-content">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
        <CvSection />
      </main>
      <Footer />
    </div>
  );
}
