/**
 * @file apps/web/src/app/llms.txt/route.ts
 * @description Curated machine-readable documentation manifest for AI search engines and knowledg-ai crawling.
 * @module @devlab-ai-studio/web/app/llms
 */

import { NextResponse } from "next/server";
import { STUDIO_MARKETING_COPY } from "@/constants/marketing-copy";
import { STUDIO_SITE_CONFIG } from "@/constants/seo.constants";

function fullUrl(path: string): string {
  return path === "/" ? STUDIO_SITE_CONFIG.BASE_URL : `${STUDIO_SITE_CONFIG.BASE_URL}${path}`;
}

export async function GET(): Promise<NextResponse> {
  const pages = Object.values(STUDIO_MARKETING_COPY.PAGES);
  const lines = [
    `# ${STUDIO_SITE_CONFIG.NAME}`,
    "",
    `> ${STUDIO_SITE_CONFIG.DESCRIPTION}`,
    "",
    "## Public Documentation",
    `- [Overview](${fullUrl("/")}): ${STUDIO_SITE_CONFIG.OG_DESCRIPTION}`,
    ...pages.map((page) => `- [${page.title}](${fullUrl(page.slug)}): ${page.metaDescription}`),
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
