import { describe, it, expect, vi } from "vitest";
import { doiOf, duplicate, citationLine } from "../src/citations88";
import {
  resolveCitations,
  combineCitations,
  sameIdentifier,
  citationPatch,
} from "../src/citation89";
import { type Item } from "../src/model";

const hit = {
  title: "Primary report",
  pmid: "34222456",
  doi: "10.1234/note(1)",
  year: "2021",
  journal: "Tests",
};
const signal = new AbortController().signal;
describe("identifier matching", () => {
  it("keeps balanced brackets, strips url query, respects conflicts", () => {
    expect(doiOf("Link (https://doi.org/10.1234/NOTE(1))?key=abc")).toBe(
      hit.doi,
    );
    expect(citationLine("34222456").pmid).toBe(hit.pmid);
    expect(duplicate(hit, { ...hit, pmid: "98" })).toBe(false);
    expect(sameIdentifier(hit, { ...hit, doi: "10.1234/other" })).toBe(false);
  });
  it("matches an identifier batch without guessing a second paper", async () => {
    const pubmed = vi.fn(async (q: string) => [hit]);
    const crossref = vi.fn(async () => undefined);
    const out = await resolveCitations(
      [
        citationLine(hit.doi),
        citationLine(hit.pmid),
        { title: "Another", pmid: "123" },
      ],
      { pubmed, crossref },
      signal,
    );
    expect(pubmed).toHaveBeenCalledOnce();
    expect(pubmed.mock.calls[0][0]).toContain(" OR ");
    expect(out).toHaveLength(2);
    expect(out[0].via89).toBe("PubMed");
    expect(out[1].manual89).toBe(true);
    expect(crossref).not.toHaveBeenCalled();
  });
  it("only fills absent metadata, preserves title, body and tags", () => {
    const old = {
      title: "个人命名",
      doi: hit.doi,
      year: "2022",
      body: "notes",
      tags: ["Tag"],
    } as unknown as Item;
    const result = {
      ...old,
      ...citationPatch(old, { ...hit, via89: "PubMed" }),
    };
    expect(result).toMatchObject({
      ...old,
      journal: hit.journal,
      pmid: hit.pmid,
    });
    expect(
      citationPatch(old, { ...hit, doi: "10.1234/other", via89: "Crossref" }),
    ).toEqual({});
    expect(combineCitations([{ ...hit, year: undefined }, hit])[0].year).toBe(
      "2021",
    );
  });
  it("only accepts an identical DOI from the fallback", async () => {
    const rows = [citationLine(hit.doi)];
    const pubmed = async () => {
      throw new Error("offline");
    };
    const ok = await resolveCitations(
      rows,
      { pubmed, crossref: async () => hit },
      signal,
    );
    expect(ok[0].via89).toBe("Crossref");
    const wrong = await resolveCitations(
      rows,
      { pubmed, crossref: async () => ({ ...hit, doi: "10.1234/wrong" }) },
      signal,
    );
    expect(wrong[0].via89).toBeUndefined();
    expect(wrong[0].manual89).toBe(true);
  });
  it("retains manual choices when a title has ambiguous results", async () => {
    const out = await resolveCitations(
      [{ title: "Primary report" }],
      {
        pubmed: async () => [
          hit,
          { ...hit, doi: "10.1234/other", pmid: "39111111" },
        ],
        crossref: async () => undefined,
      },
      signal,
    );
    expect(out).toHaveLength(2);
    expect(out.every((x) => x.manual89)).toBe(true);
  });
  it("does not query a local filename or a URL without ID", async () => {
    const pubmed = vi.fn(async () => [hit]);
    const out = await resolveCitations(
      [
        { title: "private", pdf88: { name: "private.pdf" } as File },
        { title: "a", url: "http://localhost/a" },
      ],
      { pubmed, crossref: async () => undefined },
      signal,
    );
    expect(pubmed).not.toHaveBeenCalled();
    expect(out.every((x) => x.manual89)).toBe(true);
  });
  it("cancels a result in flight before accepting any changes", async () => {
    const c = new AbortController();
    const source = {
      pubmed: async () => {
        c.abort();
        return [hit];
      },
      crossref: async () => undefined,
    };
    await expect(
      resolveCitations([citationLine(hit.doi)], source, c.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

import { retryMetadata } from "../src/citation89";
it("retries only transient failures and stops on cancellation", async () => {
  vi.useFakeTimers();
  try {
    const temporary = vi
      .fn()
      .mockRejectedValueOnce(Error("HTTP 503"))
      .mockResolvedValue([hit]);
    const p = retryMetadata(temporary, signal);
    await vi.advanceTimersByTimeAsync(1300);
    expect(await p).toEqual([hit]);
    expect(temporary).toHaveBeenCalledTimes(2);
    const policy = vi.fn().mockRejectedValue(Error("HTTP 403"));
    await expect(retryMetadata(policy, signal)).rejects.toThrow("403");
    expect(policy).toHaveBeenCalledOnce();
    const c = new AbortController();
    const interrupted = vi.fn().mockRejectedValue(Error("HTTP 429"));
    const x = retryMetadata(interrupted, c.signal);
    await vi.advanceTimersByTimeAsync(100);
    c.abort();
    await expect(x).rejects.toMatchObject({ name: "AbortError" });
    expect(interrupted).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it("falls back only on validated public identifiers and enriches an exact PMID", async () => {
  const europe = vi.fn().mockResolvedValue([hit]);
  const crossref = vi.fn();
  const pubmed = vi
    .fn()
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ ...hit, abstract: "Source abstract" }]);
  const [result] = await resolveCitations(
    [{ title: hit.doi, doi: hit.doi }],
    { pubmed, europe, crossref },
    signal,
  );
  expect(europe).toHaveBeenCalledWith('DOI:"' + hit.doi + '"');
  expect(result).toMatchObject({ pmid: hit.pmid, abstract: "Source abstract" });
  expect(crossref).not.toHaveBeenCalled();
});
it("leaves conflicting candidates for manual correction", async () => {
  const [result] = await resolveCitations(
    [{ ...hit, pmid: "1010" }],
    { pubmed: async () => [], europe: async () => [hit], crossref: vi.fn() },
    signal,
  );
  expect(result.manual89).toBe(true);
  expect(result.via89).toBeUndefined();
});
