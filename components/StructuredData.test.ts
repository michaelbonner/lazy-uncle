import { structuredData } from "./StructuredData";
import { describe, expect, it } from "vitest";

describe("structuredData", () => {
  it("every @id reference points at a node in the graph", () => {
    const ids = new Set(structuredData["@graph"].map((n) => n["@id"]));
    const refs = JSON.stringify(structuredData).match(/"@id":"[^"]+"/g) ?? [];
    for (const ref of refs) expect(ids).toContain(JSON.parse(`{${ref}}`)["@id"]);
  });

  it("advertises the app as free", () => {
    const app = structuredData["@graph"].find((n) => n["@type"] === "WebApplication");
    expect(app).toMatchObject({ offers: { price: "0", priceCurrency: "USD" } });
  });
});
