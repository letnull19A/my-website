import { buildCvMarkdown } from "@/lib/cv";

/**
 * Public, LLM-oriented CV. Served as Markdown so agents can fetch the raw
 * document without HTML extraction.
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
