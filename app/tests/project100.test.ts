import { it, expect } from "vitest";
import {
  assignments,
  fixReferences,
  role,
  validate,
  modelPlan,
  suggested,
  rowsFor,
  record,
  type Source,
} from "../src/studio/project";
import { makeItem } from "../src/model";
const p = makeItem("project", "QA");
const paths = [
  "README.md",
  "raw/a.csv",
  "archive/a.csv",
  "analysis/returned.py.txt",
  "manuscript/draft.md",
  "results/patient.csv",
  "results/other.csv",
];
const files: Source[] = paths.map((relative, i) => ({
  name: relative.split("/").pop()!,
  path: "root/" + relative,
  relative,
  hash: i === 2 ? "h1" : "h" + i,
  grant: "t",
  mtime: "1",
  size: 7,
}));
const o = { id: "t", root: "demo", files, missing: [], skipped: 0 };
const roles = assignments(files, []);
const docs = new Map([
  ["manuscript/draft.md", "见 results/patient.csv。 [数据](../raw/a.csv)"],
]);
const first = rowsFor(p, o, roles, [], docs);
it("keeps locations, classifies without duplicating the statistical unit", () => {
  expect(first).toHaveLength(7);
  expect(new Set(first.map((x) => x.sourceLocal.hash))).toHaveLength(6);
  expect(first.map((x) => x.kind)).toEqual([
    "note",
    "dataset",
    "sourcefile",
    "method",
    "paper",
    "sourcefile",
    "sourcefile",
  ]);
  expect(first[4].body).toContain("patient");
  expect(rowsFor(p, o, roles, first, docs)).toEqual([]);
});
it("persists user corrections, versions new contents and marks missing", () => {
  const next = {
    ...o,
    files: o.files
      .filter((f) => f.relative !== "results/other.csv")
      .map((f) => (f.name === "README.md" ? { ...f, hash: "changed" } : f)),
  };
  const diff = rowsFor(
    p,
    next,
    { ...roles, "analysis/returned.py.txt": "doc" },
    first,
    docs,
  );
  expect(diff.filter((x) => x.missing10)).toHaveLength(2);
  expect(diff.find((x) => x.id === first[3].id)?.kind).toBe("note");
  expect(diff.find((x) => x.previousSource)?.previousSource.hash).toBe("h0");
});
it("preserves identity across renames; distinct files keep distinct IDs", () => {
  const moved = {
    ...o,
    files: files.map((f, i) =>
      i === 1 ? { ...f, relative: "input.csv", path: "root/input.csv" } : f,
    ),
  };
  const diff = rowsFor(p, moved, roles, first, docs);
  expect(diff).toHaveLength(1);
  expect(diff[0].id).toBe(first[1].id);
});
it("repairs relative Markdown and unambiguous plain project references", () => {
  const edits = fixReferences(
    files,
    [
      ...suggested(files, roles),
      { from: "results/patient.csv", to: "export/selected.csv", hash: "h5" },
    ],
    docs,
  );
  expect(edits.find((c) => c.from === paths[4])?.text).toBe(
    "见 export/selected.csv。 [数据](../data/a.csv)",
  );
});
it("blocks collisions, stale inputs and directory escapes", () => {
  for (const to of [
    "../new",
    "C:/other",
    "x/.config",
    "a\\b",
    "raw/a.csv",
    "RAW/A.CSV",
  ]) {
    expect(() =>
      validate(files, [{ from: "", to, hash: "", text: "new" }]),
    ).toThrow();
  }
  expect(() =>
    validate(files, [{ from: paths[1], to: "else", hash: "bad" }]),
  ).toThrow();
});
it("limits model edits to selected inputs and excludes raw overwrites", () => {
  const proposal = (from: string) =>
    JSON.stringify({
      answer: "parsed",
      changes: [{ from, to: "output.md", text: "draft" }],
      roles: { [paths[4]]: "draft" },
    });
  expect(() => modelPlan(proposal(paths[0]), [files[4]])).toThrow();
  expect(() => modelPlan(proposal(paths[1]), files)).toThrow();
  expect(modelPlan(proposal(paths[4]), files).changes[0].hash).toBe("h4");
  expect(role("figures/1.png")).toBe("result");
});
it("records three origins, retains unknowns and deduplicates job ids within a project", () => {
  const own = record(
    p,
    "内置智能体",
    "local",
    [files[1]],
    [],
    { script: "print(1)", status: "failed" },
    first,
  );
  expect(own.trace.status).toBe("failed");
  expect(own.trace.inputs[0].id).toBe(first[1].id);
  const upload = record(p, "用户上传", "manual", [], [files[5]], {}, first);
  expect(upload.trace.evidence).toContain("待补");
  const external = record(
    p,
    "外部智能体",
    "runner",
    [files[1]],
    [files[5]],
    { job: "job1" },
    first,
  );
  expect(external.trace.replay).toContain("未独立");
  expect(() =>
    record(p, "外部智能体", "runner", [files[1]], [files[5]], { job: "job1" }, [
      external,
    ]),
  ).toThrow();
});
