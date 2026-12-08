import { describe, expect, it } from "vitest";
import { CATALOG } from "@/practice/catalog";
import { CHAPTERS, TOPICS } from "./catalog";

describe("topic catalog", () => {
  it("has the reviewer's 175 topics plus 3 speed tests, numbered once each", () => {
    const ns = TOPICS.map((t) => t.n).sort((a, b) => a - b);
    expect(ns).toEqual(Array.from({ length: 178 }, (_, i) => i + 1));
  });

  it("links every built topic to a real tool and question type", () => {
    for (const t of TOPICS) {
      if (t.fit === "none") {
        expect(t.tool, `topic ${t.n}`).toBeUndefined();
        continue;
      }
      const tool = CATALOG.find((c) => c.id === t.tool);
      expect(tool, `topic ${t.n}: tool ${t.tool}`).toBeDefined();
      expect(tool!.types.map((x) => x.key), `topic ${t.n}: type ${t.type}`).toContain(t.type);
    }
  });

  it("puts every topic in a known chapter", () => {
    const ids = new Set(CHAPTERS.map((c) => c.id));
    for (const t of TOPICS) expect(ids.has(t.chapter)).toBe(true);
  });
});
