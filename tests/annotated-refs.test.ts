/** Orric round 2 (#20, #21, #22): $ref with annotation siblings, and summary counts after de-duplication. */
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { resolveAnnotatedRefs } from "../src/core/compare";
import type { JsonObject } from "../src/core/validate";

const resp = (prop: unknown, schemas: Record<string, unknown> = {}): JsonObject =>
  ({
    openapi: "3.1.0",
    info: { title: "t", version: "1" },
    components: { schemas },
    paths: {
      "/images": {
        post: {
          responses: {
            "200": {
              description: "ok",
              content: {
                "application/json": { schema: { type: "object", properties: { output_format: prop } } },
              },
            },
          },
        },
      },
    },
  }) as unknown as JsonObject;
const req = (nc: unknown, schemas: Record<string, unknown>): JsonObject =>
  ({
    openapi: "3.1.0",
    info: { title: "t", version: "1" },
    components: { schemas },
    paths: {
      "/spend_limit": {
        post: {
          requestBody: {
            content: {
              "application/json": { schema: { type: "object", properties: { notification_channel: nc } } },
            },
          },
          responses: { "200": { description: "ok" } },
        },
      },
    },
  }) as unknown as JsonObject;
const Fmt = { type: "string", enum: ["png", "webp", "jpeg", "gif", "svg"] };
const Email = {
  type: "object",
  properties: {
    type: { type: "string", enum: ["email"] },
    recipients: { type: "array", items: { type: "string" } },
  },
  required: ["type", "recipients"],
};

describe("$ref with annotation siblings (Orric #21)", () => {
  it("compares the referenced schema: inline enum → {$ref, description} reports the added values", async () => {
    const r = await analyze({
      before: resp({ type: "string", description: "fmt", enum: ["png", "webp", "jpeg"] }),
      after: resp({ $ref: "#/components/schemas/Fmt", description: "fmt" }, { Fmt }),
    });
    expect(r.changes.map((c) => c.rule)).toEqual(["response.enum_value_added", "response.enum_value_added"]);
  });
  it("same result as without the sibling", async () => {
    const before = resp({ type: "string", enum: ["png", "webp", "jpeg"] });
    const withSibling = await analyze({
      before,
      after: resp({ $ref: "#/components/schemas/Fmt", description: "d" }, { Fmt }),
    });
    const bare = await analyze({ before, after: resp({ $ref: "#/components/schemas/Fmt" }, { Fmt }) });
    const contract = (x: typeof bare) =>
      x.changes.filter((c) => c.compatibility !== "non_contract").map((c) => c.rule);
    expect(contract(withSibling)).toEqual(contract(bare));
  });
  it("a changed description next to $ref is still reported as documentation", async () => {
    const r = await analyze({
      before: resp({ $ref: "#/components/schemas/Fmt", description: "old" }, { Fmt }),
      after: resp({ $ref: "#/components/schemas/Fmt", description: "new" }, { Fmt }),
    });
    expect(r.verdict).toBe("safe");
    expect(r.changes.every((c) => c.compatibility === "non_contract")).toBe(true);
  });
  it("leaves constraining siblings and non-leaf targets alone", () => {
    const doc = {
      components: {
        schemas: {
          Leaf: { type: "string" },
          Node: { type: "object", properties: { a: { $ref: "#/components/schemas/Leaf" } } },
        },
      },
      a: { $ref: "#/components/schemas/Leaf", nullable: true },
      b: { $ref: "#/components/schemas/Node", description: "x" },
      c: { $ref: "#/components/schemas/Leaf", description: "y" },
    } as unknown as JsonObject;
    const out = resolveAnnotatedRefs(structuredClone(doc)) as any;
    expect(out.a).toEqual({ $ref: "#/components/schemas/Leaf", nullable: true });
    expect(out.b).toEqual({ $ref: "#/components/schemas/Node" });
    expect(out.c).toEqual({ type: "string", description: "y" });
  });
});

describe("options of a real union keep their $ref (Orric #6 guard)", () => {
  it("does not inline {$ref, description} inside a oneOf with 2+ non-null options; does inside anyOf [X, null]", () => {
    const doc = {
      components: { schemas: { A: { type: "string" }, B: { type: "integer" } } },
      u: {
        oneOf: [{ $ref: "#/components/schemas/A", description: "a" }, { $ref: "#/components/schemas/B" }],
      },
      n: { anyOf: [{ $ref: "#/components/schemas/A", description: "a" }, { type: "null" }] },
    } as unknown as JsonObject;
    const out = resolveAnnotatedRefs(structuredClone(doc)) as any;
    expect(out.u.oneOf[0]).toEqual({ $ref: "#/components/schemas/A", description: "a" });
    expect(out.n.anyOf[0]).toEqual({ type: "string", description: "a" });
  });
});

describe("same decision on both sides", () => {
  it("a target that gains a nested $ref is compared like for like (no false 'properties removed')", async () => {
    const usageBefore = { type: "object", properties: { total: { type: "integer" } } };
    const usageAfter = { type: "object", properties: { total: { $ref: "#/components/schemas/Count" } } };
    const r = await analyze({
      before: resp({ $ref: "#/components/schemas/Usage", description: "u" }, { Usage: usageBefore }),
      after: resp(
        { $ref: "#/components/schemas/Usage", description: "u" },
        { Usage: usageAfter, Count: { type: "integer" } },
      ),
    });
    expect(r.changes.map((c) => c.rule)).not.toContain("response.property_removed");
  });
});

describe("one-member oneOf + discriminator → $ref with description (Orric #22, regression in 0.4.0)", () => {
  it("reports no property as removed", async () => {
    const r = await analyze({
      before: req(
        {
          anyOf: [
            {
              oneOf: [{ $ref: "#/components/schemas/Email" }],
              description: "d",
              discriminator: { propertyName: "type" },
            },
            { type: "null" },
          ],
        },
        { Email },
      ),
      after: req(
        { anyOf: [{ $ref: "#/components/schemas/Email", description: "d" }, { type: "null" }] },
        { Email },
      ),
    });
    expect(r.changes.map((c) => c.rule)).not.toContain("request.property_removed");
    expect(r.changes.map((c) => c.rule)).not.toContain("request.constraint_narrowed");
  });
});

describe("summary counts (Orric #20)", () => {
  it("categories add up to total_changes and to the listed changes", async () => {
    const before = req({ type: "string" }, {});
    const after = req({ type: "string", enum: ["a", "b", "c"] }, {});
    const r = await analyze({ before, after });
    const s = r.summary;
    expect(s.breaking + s.potentially_breaking + s.unknown + s.compatible + s.non_contract).toBe(
      s.total_changes,
    );
    expect(s.total_changes).toBe(r.changes.length);
    expect(s.potentially_breaking).toBe(1);
  });
});
