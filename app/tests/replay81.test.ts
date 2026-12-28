import { expect, it, vi } from "vitest";
import { makeItem, refOf } from "../src/model";
import { replayQuery } from "../src/data/replay81";
import { modeAllowed, guidance } from "../src/agent/graph";
import { overview } from "../src/results";
import { call } from "../src/bridge";
vi.mock("../src/bridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/bridge")>()),
  call: vi.fn(),
}));
const source = {
  ...makeItem("dataset", "scores", "p"),
  rev: 1,
  files: [{ hash: "h", name: "x.csv", size: 9 }],
};
const output = { inputRows: 2, columns: ["n"], rows: [[2]] };
const query = {
  ...makeItem("note", "scores", "p"),
  origin: refOf(source),
  querySnapshot: { hash: "h", sql: "SELECT COUNT(*) AS n FROM cohort", output },
};
const read = vi.fn(async () =>
  new TextEncoder().encode("score,arm\n1,A\n2,B\n"),
);
it("checks scope and the linked file before replay", async () => {
  for (const row of [
    { ...source, deleted: true },
    { ...source, projectId: "other" },
    { ...source, files: [] },
  ])
    await expect(replayQuery(query, [row], read)).rejects.toThrow();
  expect(read).not.toHaveBeenCalled();
  expect(modeAllowed("询问", "cohort_replay")).toBe(true);
});
it("compares columns, rows and input size without altering the stored analysis", async () => {
  vi.mocked(call)
    .mockResolvedValueOnce({ ...output, rows: [[1]] })
    .mockResolvedValueOnce(output);
  expect((await replayQuery(query, [source], read)).matches).toBe(false);
  expect((await replayQuery(query, [source], read)).matches).toBe(true);
  expect(output.rows).toEqual([[2]]);
  expect(call).toHaveBeenCalledWith(
    "analyze_table",
    expect.objectContaining({ sql: query.querySnapshot.sql }),
  );
});
it("does not flag unused sections as problems", () => {
  expect(overview([]).gaps).toEqual([]);
  expect(guidance()).not.toContain("证据缺口");
});
