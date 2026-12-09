import { buildCvMarkdown } from "@/lib/cv";
import { SITE_URL } from "@/lib/site";

/**
 * Machine-readable CV for LLM agents. The human-readable, indexable page is
 * `/cv`; this route is a Markdown alternate and is kept out of the index to
 * avoid duplicate content.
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
      "X-Robots-Tag": "noindex, follow",
      Link: `<${SITE_URL}/cv>; rel="canonical"`,
    },
  });
}
