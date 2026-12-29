"use client";

import Link from "next/link";
import { Button, Heading, Text } from "@devlab-ai-studio/ui";
import { STUDIO_MARKETING_COPY } from "@/constants/marketing-copy";
import { STUDIO_SITE_CONFIG } from "@/constants/seo.constants";
import { JsonLdScript } from "./json-ld-script";
import { OpenConsoleButton } from "./open-console-button";

/** Public SEO landing page with structured JSON-LD schema and core platform pillars. */
export function MarketingHome() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#organization`,
        name: STUDIO_SITE_CONFIG.AUTHOR,
        url: STUDIO_SITE_CONFIG.BASE_URL,
        sameAs: [STUDIO_SITE_CONFIG.AUTHOR_URL],
      },
      {
        "@type": "WebSite",
        "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#website`,
        name: STUDIO_SITE_CONFIG.NAME,
        url: STUDIO_SITE_CONFIG.BASE_URL,
        description: STUDIO_SITE_CONFIG.DESCRIPTION,
        publisher: { "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#software`,
        name: STUDIO_SITE_CONFIG.NAME,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Web",
        description: STUDIO_SITE_CONFIG.DESCRIPTION,
        url: STUDIO_SITE_CONFIG.BASE_URL,
        author: { "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#organization` },
        publisher: { "@id": `${STUDIO_SITE_CONFIG.BASE_URL}/#organization` },
      },
      {
        "@type": "FAQPage",
        mainEntity: STUDIO_MARKETING_COPY.FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };

  return (
    <>
      <JsonLdScript data={jsonLd} />

      <section className="studio-mkt-hero">
        <span className="studio-eyebrow">{STUDIO_MARKETING_COPY.HERO.EYEBROW}</span>
        <Heading as="h1">{STUDIO_MARKETING_COPY.HERO.TITLE}</Heading>
        <Text>{STUDIO_MARKETING_COPY.HERO.SUBTITLE}</Text>
        <div className="studio-mkt-cta-row">
          <OpenConsoleButton label={STUDIO_MARKETING_COPY.HERO.PRIMARY_CTA} arrowSize={15} />
          <Link href="/features">
            <Button variant="outline">{STUDIO_MARKETING_COPY.HERO.SECONDARY_CTA}</Button>
          </Link>
        </div>
      </section>

      <section className="studio-mkt-grid" aria-label={STUDIO_MARKETING_COPY.NAV.FEATURES}>
        {STUDIO_MARKETING_COPY.PILLARS.map((pillar) => (
          <Link key={pillar.href} href={pillar.href} className="studio-mkt-card">
            <span className="studio-eyebrow">{pillar.eyebrow}</span>
            <Heading as="h2">{pillar.title}</Heading>
            <Text>{pillar.description}</Text>
          </Link>
        ))}
      </section>

      <section className="studio-mkt-faq">
        <Heading as="h2">{STUDIO_MARKETING_COPY.NAV.FAQ_HEADING}</Heading>
        <div className="studio-mkt-grid">
          {STUDIO_MARKETING_COPY.FAQS.map((faq) => (
            <article key={faq.question} className="studio-mkt-card">
              <Heading as="h3">{faq.question}</Heading>
              <Text>{faq.answer}</Text>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
