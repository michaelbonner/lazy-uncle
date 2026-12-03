import Head from "next/head";

const SITE_URL = "https://www.lazyuncle.net";

// schema.org JSON-LD for the home page. Keep facts in sync with the
// marketing copy (pages/features.tsx, pages/contact.tsx) and lib/auth.ts.
export const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: "Lazy Uncle",
      description: "An easy way to keep track of birthdays",
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#creator` },
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Lazy Uncle",
      url: `${SITE_URL}/`,
      description:
        "Free birthday reminder app. Track birthdays for family and friends, collect them through private sharing links, get email reminders, and subscribe from any calendar app.",
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      image: `${SITE_URL}/og-image.png`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      creator: { "@id": `${SITE_URL}/#creator` },
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "Person",
      "@id": `${SITE_URL}/#creator`,
      name: "Michael Bonner",
      url: "https://michaelbonner.dev/",
      sameAs: [
        "https://github.com/michaelbonner",
        "https://www.instagram.com/michael__bonner",
        "https://www.linkedin.com/in/michaelbonner/",
      ],
    },
  ],
};

const StructuredData = () => (
  <Head>
    <script
      type="application/ld+json"
      // JSON.stringify output has no user input; escape "<" so it can't close the tag.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
      }}
    />
  </Head>
);

export default StructuredData;
