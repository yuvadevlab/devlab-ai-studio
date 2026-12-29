/**
 * @file apps/web/src/features/marketing/json-ld-script.tsx
 * @description Renders Schema.org JSON-LD structured data scripts for SEO and crawler ingestion.
 * @module @devlab-ai-studio/web/features/marketing
 */

export interface JsonLdScriptProps {
  data: Record<string, unknown> | readonly Record<string, unknown>[];
}

export function JsonLdScript({ data }: JsonLdScriptProps) {
  const schemas = Array.isArray(data) ? data : [data];

  return (
    <>
      {schemas.map((schema, index) => (
        <script
          key={String(schema["@id"] ?? schema["@type"] ?? index)}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
    </>
  );
}
