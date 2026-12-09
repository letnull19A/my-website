import { email, socialLinks } from "@/config/social";
import { SITE_URL } from "@/lib/site";

/**
 * A public, LLM-oriented CV served as Markdown at `/cv.md`.
 *
 * The data mirrors the current PDF CV (Full Stack Developer, EN) and the
 * public portfolio. Keep it factual and curated: this document must stay
 * readable even when the CMS is unavailable.
 */
export interface CvLink {
  label: string;
  href: string;
}

export interface CvSkillGroup {
  area: string;
  skills: readonly string[];
}

export interface CvExperience {
  company: string;
  title: string;
  period: string;
  location: string;
  summary: string;
  highlights: readonly string[];
  stack: readonly string[];
}

export interface CvProject {
  name: string;
  summary: string;
  stack: readonly string[];
  href?: string;
}

export interface CvEducation {
  institution: string;
  program: string;
  period?: string;
  status: string;
  location: string;
}

export interface CvLanguage {
  language: string;
  level: string;
}

export interface CvProfile {
  name: string;
  handle: string;
  title: string;
  location: string;
  timezone: string;
  workMode: string;
  workAuthorization: string;
  engagement: string;
  relocation: string;
  availability: string;
  summary: string;
  focus: readonly string[];
  links: readonly CvLink[];
  skills: readonly CvSkillGroup[];
  experience: readonly CvExperience[];
  projects: readonly CvProject[];
  education: readonly CvEducation[];
  languages: readonly CvLanguage[];
  bestFit: readonly string[];
  updated: string;
}

function socialHref(id: string): string {
  return socialLinks.find((link) => link.id === id)?.href ?? "";
}

export const cv: CvProfile = {
  name: "Aleksei Volkov",
  handle: "Letnull19A",
  title: "Full Stack Developer (Middle)",
  location: "Tbilisi, Georgia",
  timezone: "UTC+4",
  workMode: "Remote, async-friendly",
  workAuthorization: "USA • EU • Russia",
  engagement: "Full-time • Part-time • Contract / project work",
  relocation: "Not open to relocation",
  availability:
    "Open to remote full-time, part-time, and contract product engineering work.",
  summary:
    "Middle Full Stack Developer with 5+ years of commercial experience since 2020. Builds and ships end-to-end web products: React and TypeScript frontends with Feature-Sliced Design and robust state management, alongside Node.js and NestJS backends with PostgreSQL, REST APIs, Keycloak authentication, and Docker-based delivery. Experienced in outsourcing and distributed teams; comfortable owning a feature from database schema to UI interaction.",
  focus: [
    "End-to-end product delivery: React/TypeScript interfaces backed by Node.js/NestJS services and PostgreSQL.",
    "Frontend architecture: Feature-Sliced Design, Redux Toolkit, Zustand, and reusable UI kits.",
    "Production systems: REST APIs, Keycloak authentication, Docker images, and CI/CD.",
    "Developer experience: Vite/Webpack migrations, Vitest, Storybook, and AI-assisted workflows.",
  ],
  links: [
    { label: "Website", href: SITE_URL },
    { label: "Email", href: `mailto:${email}` },
    { label: "GitHub", href: socialHref("github") },
    { label: "LinkedIn", href: socialHref("linkedin") },
    { label: "Telegram", href: socialHref("telegram") },
    { label: "WhatsApp", href: socialHref("whatsapp") },
  ],
  skills: [
    {
      area: "Frontend",
      skills: [
        "React",
        "TypeScript",
        "JavaScript",
        "HTML5",
        "CSS3",
        "Feature-Sliced Design (FSD)",
        "native Web Components",
      ],
    },
    {
      area: "State & UI",
      skills: [
        "Redux",
        "Redux Toolkit",
        "Zustand",
        "PrimeReact",
        "shadcn/ui",
        "TanStack Virtual",
      ],
    },
    {
      area: "Backend",
      skills: [
        "Node.js",
        "NestJS",
        "Express.js",
        "TypeScript",
        "PHP (Yii2)",
        "C# ASP.NET",
      ],
    },
    {
      area: "APIs & auth",
      skills: ["REST API", "Keycloak", "tRPC"],
    },
    {
      area: "Data",
      skills: ["PostgreSQL", "MySQL", "Redis"],
    },
    {
      area: "Build & infrastructure",
      skills: [
        "Vite",
        "Webpack",
        "Rspack",
        "Nx (monorepo)",
        "Docker (per-service images, internal registry)",
        "Linux",
        "GitLab CI/CD",
        "GitHub Actions",
        "Gitea",
      ],
    },
    {
      area: "Testing & DX",
      skills: ["Vitest", "Storybook", "ESLint", "Prettier", "TanStack Virtual"],
    },
    {
      area: "AI development tooling",
      skills: [
        "Claude Code (custom skills & agent workflows)",
        "graphify",
        "context7",
        "Playwright MCP",
      ],
    },
    {
      area: "Messaging & tools",
      skills: ["RabbitMQ (basic)", "Git", "GitLab", "Gitea", "Postman"],
    },
  ],
  experience: [
    {
      company: "Chistaya Energiya",
      title: "Frontend Developer",
      period: "2025 – 2026",
      location: "Remote",
      summary:
        "Frontend ownership of the BimAR application: a heavy React/TypeScript client for construction product data and 3D configuration.",
      highlights: [
        "Developed and maintained the BimAR frontend in React and TypeScript, including interface changes and search in a heavy legacy client using a bisection-based approach that reduced search time several-fold in A/B tests.",
        "Structured the codebase with Feature-Sliced Design (FSD) and refactored component styles into a consistent system aligned with current React practices.",
        "Managed application state with Redux and Redux Toolkit; used PrimeReact as the primary UI component library.",
        "Migrated the build system from Webpack to Vite with a microfrontend architecture, cutting cold-start time from 1–5 minutes to about 5 seconds with all models loaded.",
        "Wrote unit tests with Vitest, introduced Storybook for isolated component development, implemented virtual list rendering with TanStack Virtual, and standardized linting/formatting with ESLint and Prettier.",
        "Designed AI-assisted development workflows with Claude Code: custom skill files for thematic commits, build-summary scripts that reduced token consumption during debugging, and codebase analysis via graphify, context7, and Playwright MCP.",
      ],
      stack: [
        "React",
        "TypeScript",
        "FSD",
        "Redux",
        "Redux Toolkit",
        "PrimeReact",
        "Vite",
        "Webpack",
        "Vitest",
        "Storybook",
        "TanStack Virtual",
        "Claude Code",
      ],
    },
    {
      company: "Gratio & Batonis",
      title: "Full Stack Developer",
      period: "2022 – 2024",
      location: "Outsource, remote",
      summary:
        "Full-stack feature work across an internal specification system, a mature production site, and interactive promotional applications.",
      highlights: [
        "Maintained and extended Specifikator, an internal full-stack system using React, Express.js, PostgreSQL, and Keycloak, implementing features across both frontend and backend layers.",
        "Supported the jv.ru production environment with PHP/Yii2, MySQL, and Docker; delivered feature development in a mature production codebase.",
        "Built a framework-agnostic UI kit from scratch for work.ai using native Web Components and Webpack.",
        "Developed interactive React promotional applications for SpiritFit, including a character-search scenario built on a scratch-off mechanic.",
        "Contributed to a React promotional game for Aeroflot in a distributed team: implemented character movement animations and introduced an object pool to reduce unnecessary garbage collection.",
        "Configured ESLint and Prettier to establish consistent engineering standards across projects.",
      ],
      stack: [
        "React",
        "Express.js",
        "PostgreSQL",
        "Keycloak",
        "PHP/Yii2",
        "MySQL",
        "Docker",
        "native Web Components",
        "ESLint",
        "Prettier",
      ],
    },
    {
      company: "Self-employed",
      title: "Freelance Full Stack Developer",
      period: "2020 – 2022",
      location: "Remote",
      summary:
        "Junior → Junior+ career stage: client web applications delivered end to end, from design handoff to database-backed features.",
      highlights: [
        "Delivered approximately 10 web applications and websites for private clients, translating Figma and PSD designs into HTML, CSS, and JavaScript with Gulp, UIkit, and Bootstrap.",
        "Built backend logic, API integration, and database-backed features using Node.js/Express and relational databases across client projects.",
      ],
      stack: [
        "React",
        "Node.js/Express",
        "PostgreSQL",
        "Gulp",
        "UIkit",
        "Bootstrap",
      ],
    },
  ],
  projects: [
    {
      name: "BimAR",
      summary:
        "React/TypeScript application with FSD architecture, Redux + RTK, PrimeReact, bisection-based search, a Vite + microfrontend migration, Vitest, Storybook, TanStack Virtual, and AI workflows built on Claude Code.",
      stack: [
        "React",
        "TypeScript",
        "FSD",
        "Redux Toolkit",
        "PrimeReact",
        "Vite",
        "Vitest",
        "Storybook",
      ],
      href: `${SITE_URL}/cases/bimar-system`,
    },
    {
      name: "speka.click",
      summary:
        "Personal SaaS for software specification management. Frontend: FSD, an internal shadcn/ui-based UI kit, Zustand, Vitest, Storybook, and TanStack Virtual. Backend: multiple NestJS services in an Nx monorepo, each bundled with Rspack; resolved CJS/ESM incompatibilities and shipped per-service Docker images to an internal registry.",
      stack: [
        "React",
        "FSD",
        "shadcn/ui",
        "Zustand",
        "NestJS",
        "Nx",
        "Rspack",
        "Docker",
      ],
      href: "https://speka.click",
    },
    {
      name: "Specifikator",
      summary:
        "Internal full-stack specification system: React frontend, Express.js backend, PostgreSQL, and Keycloak authentication.",
      stack: ["React", "Express.js", "PostgreSQL", "Keycloak"],
    },
    {
      name: "work.ai",
      summary:
        "Framework-agnostic reusable UI kit built from scratch with native Web Components and Webpack.",
      stack: ["Native Web Components", "Webpack"],
    },
    {
      name: "SpiritFit & Aeroflot",
      summary:
        "Interactive React promotional applications with custom animations, game mechanics, and object-pool optimization.",
      stack: ["React", "JavaScript", "Animations"],
    },
  ],
  education: [
    {
      institution: "NRNU MEPhI",
      program: "Bachelor's Degree in Computer Science",
      period: "2025 – 2030",
      status: "In progress",
      location: "Moscow, Russia",
    },
    {
      institution: "NRNU MEPhI",
      program: "Secondary Vocational Education, Software Engineering (09.02.07)",
      status: "Completed",
      location: "Moscow, Russia",
    },
  ],
  languages: [
    { language: "Russian", level: "C1 / Fluent" },
    { language: "English", level: "B1 / Intermediate" },
  ],
  bestFit: [
    "Middle full-stack roles: React/TypeScript frontend plus Node.js/NestJS backend.",
    "Frontend-heavy product teams working with React, TypeScript, and Feature-Sliced Design.",
    "Backend Node.js/NestJS services with PostgreSQL, REST APIs, and Keycloak.",
    "Remote contract or project work with distributed teams.",
  ],
  updated: "2026-12-10",
};

function renderExperience(entry: CvExperience): string[] {
  return [
    `### ${entry.title} — ${entry.company}`,
    "",
    `- Period: ${entry.period}`,
    `- Location: ${entry.location}`,
    `- Summary: ${entry.summary}`,
    `- Stack: ${entry.stack.join(", ")}`,
    "",
    ...entry.highlights.map((highlight) => `- ${highlight}`),
  ];
}

function renderProject(project: CvProject): string[] {
  const lines = [
    `### ${project.name}`,
    "",
    `- Summary: ${project.summary}`,
    `- Stack: ${project.stack.join(", ")}`,
  ];

  if (project.href) {
    lines.push(`- Link: ${project.href}`);
  }

  return lines;
}

/**
 * Renders the CV as plain Markdown with YAML front matter so both humans and
 * LLM retrieval pipelines can parse it without HTML stripping.
 */
export function buildCvMarkdown(): string {
  const frontMatter = [
    "---",
    `name: ${cv.name}`,
    `alias: ${cv.handle}`,
    `role: ${cv.title}`,
    `location: ${cv.location}`,
    `timezone: ${cv.timezone}`,
    `work_mode: ${cv.workMode}`,
    `work_authorization: ${cv.workAuthorization}`,
    `engagement: ${cv.engagement}`,
    `relocation: ${cv.relocation}`,
    `availability: ${cv.availability}`,
    `email: ${email}`,
    `website: ${SITE_URL}`,
    `github: ${socialHref("github")}`,
    `linkedin: ${socialHref("linkedin")}`,
    `telegram: ${socialHref("telegram")}`,
    `updated: ${cv.updated}`,
    "---",
  ];

  const sections: string[] = [
    ...frontMatter,
    "",
    `# ${cv.name} (${cv.handle})`,
    "",
    `**${cv.title}** · ${cv.location} (${cv.timezone}) · ${cv.workMode}`,
    "",
    `> ${cv.summary}`,
    "",
    "## At a glance",
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Name | ${cv.name} |`,
    `| Alias | ${cv.handle} |`,
    `| Role | ${cv.title} |`,
    `| Experience | 5+ years since 2020 |`,
    `| Location | ${cv.location} (${cv.timezone}) |`,
    `| Work mode | ${cv.workMode} |`,
    `| Work authorization | ${cv.workAuthorization} |`,
    `| Engagement | ${cv.engagement} |`,
    `| Relocation | ${cv.relocation} |`,
    `| Availability | ${cv.availability} |`,
    `| Email | ${email} |`,
    `| Website | ${SITE_URL} |`,
    `| HTML version | ${SITE_URL}/cv |`,
    `| CV updated | ${cv.updated} |`,
    "",
    "## Engineering focus",
    "",
    ...cv.focus.map((item) => `- ${item}`),
    "",
    "## Experience",
    "",
    ...cv.experience.flatMap((entry, index) => [
      ...renderExperience(entry),
      ...(index < cv.experience.length - 1 ? [""] : []),
    ]),
    "",
    "## Selected projects",
    "",
    ...cv.projects.flatMap((project, index) => [
      ...renderProject(project),
      ...(index < cv.projects.length - 1 ? [""] : []),
    ]),
    "",
    "## Technical skills",
    "",
    ...cv.skills.map(
      (group) => `- **${group.area}:** ${group.skills.join(", ")}`,
    ),
    "",
    "## Education",
    "",
    ...cv.education.flatMap((entry) => [
      `### ${entry.program}`,
      "",
      `- Institution: ${entry.institution}`,
      `- Status: ${entry.status}`,
      `- Location: ${entry.location}`,
      ...(entry.period ? [`- Period: ${entry.period}`] : []),
      "",
    ]),
    "## Languages",
    "",
    ...cv.languages.map((item) => `- ${item.language}: ${item.level}`),
    "",
    "## Best fit",
    "",
    ...cv.bestFit.map((item) => `- ${item}`),
    "",
    "## Writing",
    "",
    `Technical articles on databases, API contracts, infrastructure, Rust migration, and LLM interfaces: ${SITE_URL}/articles`,
    "",
    "## Contact",
    "",
    ...cv.links.map((link) => `- ${link.label}: ${link.href}`),
    "",
    "## Machine-readable note",
    "",
    "This document is the canonical machine-readable CV for `/llms.txt` and other LLM retrievers. The human-readable, indexable version is at `/cv`. Case studies at the links above contain the longer project narratives; this file is the compact profile.",
    "",
  ];

  return sections.join("\n");
}
