import { buildCvMarkdown } from "@/lib/cv";

/**
 * Machine-readable CV for LLM agents and search crawlers. The human-readable
 * HTML version lives at `/cv`; both URLs are public and indexable.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(buildCvMarkdown(), {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": 'inline; filename="cv.md"',
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
