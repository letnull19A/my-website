import type { ReactNode } from "react";
import { email } from "@/config/social";
import { cv } from "@/lib/cv";

export interface CvSectionProps {
  className?: string;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-2xl font-bold uppercase tracking-tight text-lime-light sm:text-3xl">
      {children}
    </h2>
  );
}

function TagList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item}
          className="border border-border px-2 py-1 text-xs uppercase tracking-wide text-muted-foreground"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

export const CvSection = ({ className = "" }: CvSectionProps) => {
  return (
    <div
      className={`mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-10 font-mono sm:px-6 md:px-8 ${className}`}
    >
      <header className="border border-border bg-background/95 p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-lime">
          Public CV / Profile
        </p>
        <h1 className="mt-3 text-4xl font-bold uppercase leading-none tracking-tight text-lime-light sm:text-5xl">
          {cv.name}
        </h1>
        <p className="mt-3 text-xl text-foreground">
          {cv.title} · {cv.location}
        </p>
        <p className="mt-1 text-base text-muted-foreground">
          {cv.workMode} · {cv.engagement}
        </p>
        <p className="mt-5 max-w-3xl text-base leading-7 text-foreground/90">
          {cv.summary}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="/cv.md"
            download="Aleksei-Volkov-CV.md"
            className="inline-flex h-12 items-center justify-center border border-lime-light bg-lime-light px-5 text-sm font-bold uppercase tracking-wider text-background transition-transform hover:brightness-105 active:scale-[0.99]"
          >
            Download Markdown
          </a>
          <a
            href={`mailto:${email}`}
            className="inline-flex h-12 items-center justify-center border border-border px-5 text-sm font-bold uppercase tracking-wider text-lime-light transition-colors hover:bg-lime/10"
          >
            Email
          </a>
          {cv.links
            .filter((link) => ["GitHub", "LinkedIn", "Telegram"].includes(link.label))
            .map((link) => (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center border border-border px-5 text-sm font-bold uppercase tracking-wider text-lime-light transition-colors hover:bg-lime/10"
              >
                {link.label}
              </a>
            ))}
        </div>
      </header>

      <section aria-labelledby="cv-glance">
        <SectionTitle>
          <span id="cv-glance">At a glance</span>
        </SectionTitle>
        <dl className="mt-5 grid grid-cols-1 border border-border sm:grid-cols-2">
          {[
            ["Role", cv.title],
            ["Experience", "5+ years since 2020"],
            ["Location", `${cv.location} (${cv.timezone})`],
            ["Work mode", cv.workMode],
            ["Work authorization", cv.workAuthorization],
            ["Engagement", cv.engagement],
            ["Relocation", cv.relocation],
            ["Availability", cv.availability],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex flex-col gap-1 border-b border-border p-4 sm:border-r"
            >
              <dt className="text-xs font-bold uppercase tracking-wider text-lime">
                {label}
              </dt>
              <dd className="text-base leading-6 text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="cv-focus">
        <SectionTitle>
          <span id="cv-focus">Engineering focus</span>
        </SectionTitle>
        <ul className="mt-5 flex flex-col gap-3">
          {cv.focus.map((item) => (
            <li
              key={item}
              className="border-l-2 border-lime pl-4 text-base leading-7 text-foreground/90"
            >
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="cv-experience">
        <SectionTitle>
          <span id="cv-experience">Experience</span>
        </SectionTitle>
        <div className="mt-5 flex flex-col gap-6">
          {cv.experience.map((entry) => (
            <article
              key={`${entry.company}-${entry.period}`}
              className="border border-border p-5 sm:p-6"
            >
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
                <h3 className="text-xl font-bold uppercase tracking-wide text-lime-light">
                  {entry.title} — {entry.company}
                </h3>
                <p className="text-sm uppercase tracking-wider text-lime">
                  {entry.period} · {entry.location}
                </p>
              </div>
              <p className="mt-3 text-base leading-7 text-foreground/90">
                {entry.summary}
              </p>
              <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-sm leading-6 text-foreground/90">
                {entry.highlights.map((highlight) => (
                  <li key={highlight}>{highlight}</li>
                ))}
              </ul>
              <TagList items={entry.stack} />
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="cv-projects">
        <SectionTitle>
          <span id="cv-projects">Selected projects</span>
        </SectionTitle>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {cv.projects.map((project) => (
            <article key={project.name} className="border border-border p-5">
              <h3 className="text-lg font-bold uppercase tracking-wide text-lime-light">
                {project.name}
              </h3>
              <p className="mt-3 text-sm leading-6 text-foreground/90">
                {project.summary}
              </p>
              <TagList items={project.stack} />
              {project.href && (
                <a
                  href={project.href}
                  className="mt-4 inline-flex text-sm font-bold uppercase tracking-wider text-lime underline underline-offset-4 hover:text-lime-light"
                >
                  View project
                </a>
              )}
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="cv-skills">
        <SectionTitle>
          <span id="cv-skills">Technical skills</span>
        </SectionTitle>
        <ul className="mt-5 flex flex-col divide-y divide-border border border-border">
          {cv.skills.map((group) => (
            <li key={group.area} className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-[220px_1fr]">
              <span className="text-sm font-bold uppercase tracking-wider text-lime">
                {group.area}
              </span>
              <span className="text-sm leading-6 text-foreground/90">
                {group.skills.join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="cv-education">
          <SectionTitle>
            <span id="cv-education">Education</span>
          </SectionTitle>
          <div className="mt-5 flex flex-col gap-4">
            {cv.education.map((entry) => (
              <article key={entry.program} className="border border-border p-5">
                <h3 className="text-base font-bold uppercase tracking-wide text-lime-light">
                  {entry.program}
                </h3>
                <p className="mt-2 text-sm text-foreground/90">{entry.institution}</p>
                <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
                  {entry.status}
                  {entry.period ? ` · ${entry.period}` : ""} · {entry.location}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="cv-languages">
          <SectionTitle>
            <span id="cv-languages">Languages</span>
          </SectionTitle>
          <ul className="mt-5 flex flex-col divide-y divide-border border border-border">
            {cv.languages.map((item) => (
              <li
                key={item.language}
                className="flex items-center justify-between gap-4 p-4 text-base"
              >
                <span className="text-foreground">{item.language}</span>
                <span className="text-sm uppercase tracking-wider text-lime">
                  {item.level}
                </span>
              </li>
            ))}
          </ul>

          <h2 className="mt-8 text-2xl font-bold uppercase tracking-tight text-lime-light sm:text-3xl">
            Best fit
          </h2>
          <ul className="mt-5 flex list-disc flex-col gap-2 pl-5 text-sm leading-6 text-foreground/90">
            {cv.bestFit.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="cv-contact" className="border border-border p-5 sm:p-6">
        <SectionTitle>
          <span id="cv-contact">Contact</span>
        </SectionTitle>
        <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cv.links.map((link) => (
            <li key={link.label} className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wider text-lime">
                {link.label}
              </span>
              <a
                href={link.href}
                target={link.href.startsWith("http") ? "_blank" : undefined}
                rel={link.href.startsWith("http") ? "noopener noreferrer" : undefined}
                className="break-all text-sm text-foreground underline underline-offset-4 hover:text-lime-light"
              >
                {link.href.replace(/^mailto:/, "")}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs uppercase tracking-wider text-muted-foreground">
          Machine-readable version:{" "}
          <a href="/cv.md" className="text-lime underline underline-offset-4">
            /cv.md
          </a>{" "}
          · LLM index:{" "}
          <a href="/llms.txt" className="text-lime underline underline-offset-4">
            /llms.txt
          </a>
        </p>
      </section>
    </div>
  );
};
