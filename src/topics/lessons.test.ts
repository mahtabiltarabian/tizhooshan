import { describe, expect, it } from "vitest";
import { TOPICS } from "./catalog";
import { LESSONS, type Lesson } from "./lessons";

const strings = (l: Lesson): string[] => [...l.simple, ...l.more, l.rule, l.trick, l.example.q, ...l.example.steps, ...l.mistakes];

describe("topic lessons", () => {
  it("has a lesson for every topic and none for unknown topics", () => {
    for (const t of TOPICS) expect(LESSONS[t.n], `topic ${t.n}`).toBeDefined();
    const ns = new Set(TOPICS.map((t) => t.n));
    for (const k of Object.keys(LESSONS)) expect(ns.has(Number(k)), `lesson ${k}`).toBe(true);
  });

  it("keeps every field filled and within its size", () => {
    for (const t of TOPICS) {
      const l = LESSONS[t.n];
      expect(l.simple.length, `topic ${t.n} simple`).toBeGreaterThanOrEqual(2);
      expect(l.simple.length, `topic ${t.n} simple`).toBeLessThanOrEqual(4);
      expect(l.more.length, `topic ${t.n} more`).toBeGreaterThanOrEqual(3);
      expect(l.more.length, `topic ${t.n} more`).toBeLessThanOrEqual(6);
      expect(l.example.steps.length, `topic ${t.n} steps`).toBeGreaterThanOrEqual(2);
      expect(l.example.steps.length, `topic ${t.n} steps`).toBeLessThanOrEqual(5);
      expect(l.mistakes.length, `topic ${t.n} mistakes`).toBeGreaterThanOrEqual(1);
      expect(l.mistakes.length, `topic ${t.n} mistakes`).toBeLessThanOrEqual(3);
      for (const s of strings(l)) expect(s.trim().length, `topic ${t.n}: empty text`).toBeGreaterThan(0);
    }
  });

  it("writes numbers with Persian digits only", () => {
    for (const t of TOPICS) {
      for (const s of strings(LESSONS[t.n])) expect(s, `topic ${t.n}`).not.toMatch(/[0-9]/);
    }
  });
});
