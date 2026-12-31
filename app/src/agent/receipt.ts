import type { Item } from "../model";

// IPC may change key order and drops undefined fields. Array order matters for query results.
function equalValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const l = a as Record<string, unknown>,
    r = b as Record<string, unknown>;
  return (
    Object.keys(l).every((k) => equalValue(l[k], r[k])) &&
    Object.keys(r).every((k) => k in l || r[k] === undefined)
  );
}
export function sameEvidence(expected: Item, actual: Item) {
  return (
    [
      "origin",
      "methodVersion",
      "querySnapshot",
      "evidence",
      "sourceRefs",
      "aiChange8","experimentId","batchId","links10","number10","serial10","methodRefs88","meetingUrl88","exp10","design10","results10","contacts10","cadence10","weekdays10","contactTime","follow","dueOn","pmid","doi",
    ].every((k) => equalValue(expected[k], actual[k])) &&
    equalValue(
      expected.files?.map((f) => [f.hash, f.name, f.size]) ?? [],
      actual.files?.map((f) => [f.hash, f.name, f.size]) ?? [],
    )
  );
}
export function savedVersion(old: number, now: number) {
  const v = old ? "v" + old + " → v" + (old + 1) : "v1";
  return now > old + 1 ? v + " · 历史" : v;
}
