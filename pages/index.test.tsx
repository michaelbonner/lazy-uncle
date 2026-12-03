import { HomePage } from "./index";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Render <Head> children inline so the server markup shows what lands in <head>.
vi.mock("next/head", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("next/router", () => ({
  useRouter: () => ({ asPath: "/", pathname: "/", push: vi.fn() }),
}));
vi.mock("../lib/auth", () => ({ auth: {} }));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }) },
}));

describe("HomePage", () => {
  it("includes JSON-LD in the server-rendered HTML", () => {
    const html = renderToStaticMarkup(<HomePage />);
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).toContain('"@type":"WebApplication"');
  });
});
