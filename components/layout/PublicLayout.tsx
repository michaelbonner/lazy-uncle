import { PublicFooter, PublicHeader } from "./PublicChrome";
import Head from "next/head";
import { useRouter } from "next/router";

const PublicLayout = ({
  children,
  description = "An easy way to keep track of birthdays",
  title = "Lazy Uncle",
}: {
  children: React.ReactNode;
  description?: string;
  title?: string;
}) => {
  const router = useRouter();
  // Drop query/hash and trailing slash (skipTrailingSlashRedirect is on) so
  // ?source=pwa or /features/ don't create duplicate URLs
  const pageUrl = `https://www.lazyuncle.net${router.asPath.split(/[?#]/)[0].replace(/(.)\/+$/, "$1")}`;

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink antialiased">
      <Head>
        {/* General */}
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="icon" href="https://www.lazyuncle.net/favicon.png" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light only" />
        {/* Only private share links and error pages use this layout */}
        <meta name="robots" content="noindex" />
        <link rel="canonical" href={pageUrl} />

        {/* Open Graph */}
        <meta property="og:url" content={pageUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta
          property="og:image"
          content="https://www.lazyuncle.net/og-image.png"
        />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:image"
          content="https://www.lazyuncle.net/og-image.png"
        />

        {/* PWA */}
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#24483e" />
        <meta name="msapplication-TileColor" content="#24483e" />

        {/* Icons */}
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" type="image/png" href="/favicon.png" />

        {/* Apple specific */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-touch-fullscreen" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Lazy Uncle" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="https://www.lazyuncle.net/apple-touch-icon.png"
        />
        <link
          rel="mask-icon"
          href="https://www.lazyuncle.net/safari-pinned-tab.svg"
          color="#24483e"
        />
      </Head>

      <PublicHeader />

      <main className="isolate flex-1 px-5 py-8 sm:px-8 lg:px-12">
        {children}
      </main>

      <PublicFooter />
    </div>
  );
};

export default PublicLayout;
