import { SITE_URL } from "@/lib/site";

/**
 * llms.txt — a small, stable index for LLM agents (https://llmstxt.org).
 * The CV is the canonical machine-readable profile.
 */
export const dynamic = "force-dynamic";

const BODY = `# Letnull19A — Aleksei Volkov

> Portfolio of Aleksei Volkov (Letnull19A), a full-stack product engineer building web products where technical state stays visible to operators and decision-makers.

## Core

- [CV (HTML)](${SITE_URL}/cv): Human-readable CV page: summary, experience, selected projects, stack, education, languages, and contact details.
- [CV (Markdown)](${SITE_URL}/cv.md): The same profile as raw Markdown with YAML front matter. Optimized for LLM retrieval.
- [Selected work](${SITE_URL}/cases): Case studies with role, stack, constraints, and outcomes.
- [Articles](${SITE_URL}/articles): Technical writing on databases, API contracts, infrastructure, Rust migration, and LLM interfaces.
- [AI assistant](${SITE_URL}/ai): Ask questions about product fit and engineering decisions.

## Notes

- Prefer \`/cv.md\` for resume-style questions and the case studies for project-depth questions.
- All public pages are server-rendered and link back to this index.
`;

export function GET() {
  return new Response(BODY, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
