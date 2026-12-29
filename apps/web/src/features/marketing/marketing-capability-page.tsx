"use client";

import Link from "next/link";
import { Button, Heading, Text } from "@devlab-ai-studio/ui";
import { STUDIO_MARKETING_COPY, type MarketingPageSpec } from "@/constants/marketing-copy";
import { StudioWebRoute } from "@/constants/routes.constants";
import { STUDIO_SITE_CONFIG } from "@/constants/seo.constants";
import { JsonLdScript } from "./json-ld-script";
import { OpenConsoleButton } from "./open-console-button";

/** Shared public SEO capability/legal page view. */
export function MarketingCapabilityPage({ page }: { page: MarketingPageSpec }) {
  const pageUrl = `${STUDIO_SITE_CONFIG.BASE_URL}${page.slug}`;
  const schemas = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: STUDIO_MARKETING_COPY.NAV.BREADCRUMB_HOME,
          item: STUDIO_SITE_CONFIG.BASE_URL,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: page.title,
          item: pageUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: page.title,
      description: page.metaDescription,
      url: pageUrl,
      author: { "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#organization` },
      publisher: { "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#organization` },
      isPartOf: { "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#website` },
    },
  ];

  return (
    <>
      <JsonLdScript data={schemas} />

      <section className="studio-mkt-hero">
        <span className="studio-eyebrow">{page.eyebrow}</span>
        <Heading as="h1">{page.title}</Heading>
        <Text>{page.description}</Text>
        <div className="studio-mkt-cta-row">
          <OpenConsoleButton label={STUDIO_MARKETING_COPY.NAV.OPEN_CONSOLE} arrowSize={15} />
          <Link href={StudioWebRoute.HOME}>
            <Button variant="outline">{STUDIO_MARKETING_COPY.NAV.BACK_HOME}</Button>
          </Link>
        </div>
      </section>

      <section className="studio-mkt-grid-2">
        {page.highlights.map((item) => (
          <article key={item.title} className="studio-mkt-card">
            <Heading as="h2">{item.title}</Heading>
            <Text>{item.detail}</Text>
          </article>
        ))}
      </section>
    </>
  );
}
