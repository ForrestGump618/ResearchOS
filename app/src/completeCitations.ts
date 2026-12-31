import { call } from "./bridge";
import { searchPapers } from "./Explore";
import { scope } from "./assistant/rules";
import type { Item } from "./model";
import { resolveCitations, type Matched } from "./citation89";
import type { Citation } from "./citations88";

export function completeCitations(
  records: Matched[],
  project: Item | undefined,
  signal: AbortSignal,
  progress?: (n: number) => void,
) {
  const publicOnly = () => {
    signal.throwIfAborted();
    if (
      project?.restricted ||
      localStorage.getItem("research.localOnly") === "1"
    )
      throw Error("此范围仅使用本地资料");
  };
  publicOnly();
  return resolveCitations(
    records,
    {
      pubmed: async (q) => {
        publicOnly();
        return (await searchPapers("PubMed", q, 0, "relevance", project)).rows;
      },
      europe: async (query) => {
        publicOnly();
        const { rows } = await call<{ rows: Citation[] }>("find_papers", {
          scope: scope(project),
          query,
        });
        publicOnly();
        return rows;
      },
      crossref: async (doi) => {
        publicOnly();
        const { rows } = await call<{ rows: Citation[] }>("radar_search", {
          scope: scope(project),
          query: doi,
          provider: "Crossref DOI",
          version: "",
        });
        return rows[0];
      },
    },
    signal,
    progress,
  ).then((rows) => {
    publicOnly();
    return rows;
  });
}
