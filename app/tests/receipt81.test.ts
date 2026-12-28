import { expect, it } from "vitest";
import { sameEvidence, savedVersion } from "../src/agent/receipt";
import { makeItem } from "../src/model";
it("checks actual persisted evidence independently of JSON field order", () => {
  const r = {
    ...makeItem("note", "分组"),
    origin: { id: "x", rev: 1 },
    querySnapshot: {
      sql: "select ...",
      hash: "source",
      output: {
        rows: [
          ["A", 2, 6],
          ["B", 3, 13],
        ],
      },
    },
    files: [{ name: "demo.csv", hash: "source", size: 110 }],
  };
  expect(sameEvidence(r, { ...r, origin: { rev: 1, id: "x" } })).toBe(true);
  for (const patch of [
    { origin: { id: "x", rev: 0 } },
    { files: [] },
    {
      querySnapshot: {
        ...r.querySnapshot,
        output: {
          rows: [
            ["B", 3, 13],
            ["A", 2, 6],
          ],
        },
      },
    },
    { querySnapshot: { ...r.querySnapshot, hash: "other" } },
    { querySnapshot: { ...r.querySnapshot, sql: "select 7" } },
  ])
    expect(sameEvidence(r, { ...r, ...patch })).toBe(false);
});
it("keeps the written version when the document changes", () => {
  expect(savedVersion(1, 2)).toBe("v1 → v2");
  expect(savedVersion(0, 3)).toBe("v1 · 历史");
});
