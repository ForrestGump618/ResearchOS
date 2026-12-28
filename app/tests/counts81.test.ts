import { expect, it } from "vitest";
import { countConflict, outputOnly } from "../src/agent/counts";
const saved = {
  columns: ["n_a", "mean_a", "n_b", "mean_b", "diff"],
  inputRows: 8,
  rows: [[2, 6, 3, 13, 7]],
};
it("flags row counts presented as people, preserves the directional difference", () => {
  expect(countConflict("p3 无有效值被排除，剩 7 人", saved)).toBe(true);
  expect(countConflict("共 8 行，最终纳入 **7** 例", saved)).toBe(true);
  expect(countConflict("7 行，5 人，B 比 A 高 7 分", saved)).toBe(false);
  expect(outputOnly(saved)).toContain("| 2 | 6 | 3 | 13 | 7 |");
});
it("does not assume groups are disjoint or interpret an average as a count", () => {
  const group = {
    columns: ["arm", "n"],
    inputRows: 8,
    rows: [
      ["A", 2],
      ["B", 3],
    ],
  };
  expect(countConflict("共4人", group)).toBe(false);
  expect(countConflict("共7人", group)).toBe(true);
  expect(
    countConflict("共7人", { columns: ["mean"], inputRows: 9, rows: [[5]] }),
  ).toBe(false);
  expect(
    countConflict("共6人", { ...saved, columns: ["n_total"], rows: [[5]] }),
  ).toBe(true);
  expect(countConflict("`剩 7 人`", saved)).toBe(false);
});

import { checkAggregates } from "../src/agent/counts";
it("catches a sum mislabeled as mean before it can be saved", () => {
  const q =
    "SELECT COUNT(*) AS n_a, AVG(a) AS mean_a, SUM(CASE WHEN arm='B' THEN CAST(person_mean AS REAL) END) AS mean_b FROM cohort";
  expect(() => checkAggregates(q, saved)).toThrow("均值");
  expect(() => checkAggregates(q.replace("SUM(", "AVG("), saved)).not.toThrow();
  expect(() =>
    checkAggregates(
      "SELECT SUM(score) / COUNT(score) AS mean_b FROM cohort",
      saved,
    ),
  ).not.toThrow();
});
