import { useState, useRef, useEffect } from "react";
import { addTags } from "./relations";
import { Upload, Check, Search, Tag } from "lucide-react";
import { Modal, Head } from "./ui";
import { makeItem, type Item, type Attachment } from "./model";
import { storeFile, call } from "./bridge";
import { openDocument, pageText } from "./pdfTools";
import { completeCitations } from "./completeCitations";
import {
  combineCitations,
  citationPatch,
  type Matched as Candidate,
} from "./citation89";
import { restricted } from "./evidence/record";
import { parseCitations, findExisting, doiOf } from "./citations88";
import type { Actions } from "./types";

async function pdfEntry(file: File): Promise<Candidate> {
  const loading = await openDocument(
    { name: file.name, size: file.size, hash: "" } as Attachment,
    async () => new Uint8Array(await file.arrayBuffer()),
  );
  try {
    const doc = await loading.promise;
    const text = await pageText(doc, 1);
    const meta = (await doc.getMetadata()).info as {
      Title?: string;
      Author?: string;
    };
    const doi = doiOf(text);
    return {
      title: meta.Title?.trim() || file.name.replace(/\.pdf$/i, ""),
      authors: meta.Author,
      doi,
      pdf88: file,
    };
  } finally {
    await loading.destroy();
  }
}
export function ImportPapers({
  a,
  pid,
  close,
  initial,
}: {
  a: Actions;
  pid?: string;
  close: () => void;
  initial: File[];
}) {
  const ref = useRef<HTMLInputElement>(null);
  const project = a.projects.find((p) => p.id === pid);
  const [q, type] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [files, drop] = useState(initial),
    [list, update] = useState<Candidate[]>([]),
    [selection, select] = useState<number[]>([]);
  const run = useRef<AbortController | undefined>(undefined);
  const [progress, progressText] = useState("");
  useEffect(() => () => run.current?.abort(), []);
  const ocr = async (image: File) => {
    if (busy) return;
    wait(true);
    warn("");
    try {
      if (image.size > 9 * 1024 * 1024) throw Error("请裁剪截图后再试");
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(Error("截图读取失败"));
        reader.readAsDataURL(image);
      });
      const content = await call<string>("read_citation_image", { data });
      const line = content
        .normalize("NFKC")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b10\s*\.\s*(\d{4,9})\s*\/\s*/gi, "10.$1/");
      type((prev) =>
        [prev, /\s[|]\s/.test(line) ? line : doiOf(line) || line]
          .filter(Boolean)
          .join("\n"),
      );
      update([]);
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  };
  const collect = (adds: File[]) => {
    if (!busy) {
      if (adds.length === 1 && adds[0].type.startsWith("image/")) {
        void ocr(adds[0]);
        return;
      }
      drop((prev) => [...prev, ...adds]);
      warn("");
      update([]);
    }
  };
  const parse = async (network: boolean) => {
    if (busy) return;
    const request = new AbortController();
    run.current = request;
    progressText("");
    update([]);
    wait(true);
    warn("");
    try {
      const rows: Candidate[] = parseCitations(q);
      for (const file of files) {
        if (/\.pdf$/i.test(file.name)) rows.push(await pdfEntry(file));
        else if (
          /\.(ris|bib|bibtex|txt)$/i.test(file.name) &&
          file.size <= 2 * 1024 ** 2
        )
          rows.push(...parseCitations(await file.text()));
        else throw Error("请使用 PDF、RIS、BibTeX 或文本文件");
      }
      if (!rows.length) throw Error("未找到题录，请核对格式");
      if (rows.length > 50) throw Error("每批最多 50 篇，请分批导入");
      const unique = combineCitations(rows);
      if (network) progressText("0 / " + unique.length);
      const data = network
        ? await completeCitations(unique, project, request.signal, (n) =>
            progressText(n + " / " + unique.length),
          )
        : unique;
      if (request.signal.aborted) return;
      update(data);
      select(data.flatMap((v, i) => (v.manual89 || !eligible(v) ? [] : [i])));
    } catch (e) {
      if (!request.signal.aborted)
        warn(e instanceof Error ? e.message : String(e));
    } finally {
      if (run.current === request) {
        run.current = undefined;
        progressText("");
        wait(false);
      }
    }
  };
  const [newTags, editTags] = useState("");
  const existing = (c: Candidate) => findExisting(a.items, c, pid);
  function issue(old: Item | undefined, c: Candidate) {
    if (!old) return "";
    const local = old.projectId === pid || !pid || old.shared10?.includes(pid);
    if (
      old.locked8 ||
      old.archived ||
      restricted(old, a.items) ||
      project?.restricted ||
      a.projects.find((p) => p.id === old.projectId)?.archived
    )
      return local ? "已收录" : "请在原项目查看";
    if (!local) return "关联已有文献";
    if (Object.keys(citationPatch(old, c)).length) return "补全已有题录";
    if (
      c.pdf88 &&
      !old.sourceLocal &&
      !old.files?.some((f) => /\.pdf$/i.test(f.name))
    )
      return "附加 PDF";
    return "已收录";
  }
  function eligible(c: Candidate) {
    return !["请在原项目查看", "已收录"].includes(issue(existing(c), c));
  }
  async function apply() {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const changes: Item[] = [];
      for (const i of selection) {
        const c = list[i];
        if (!eligible(c)) continue;
        const { pdf88, via89, notice89, manual89, ...entry } = c;
        const old = existing(entry);
        if (!entry.title.trim()) throw Error("请补充标题");
        if (old) {
          if (changes.some((t) => t.id === old.id))
            throw Error("同一篇文献有多个候选，请保留一项");
          const next: Item = { ...old, ...citationPatch(old, c) };
          if (issue(old, c) === "关联已有文献")
            next.shared10 = [...new Set([...(old.shared10 || []), pid])];
          if (
            pdf88 &&
            !old.sourceLocal &&
            !old.files?.some((f) => /\.pdf$/i.test(f.name))
          )
            next.files = [...(old.files || []), await storeFile(pdf88)];
          changes.push(next);
          continue;
        }
        const item: Item = {
          ...makeItem("reference", entry.title, pid),
          ...entry,
          title: entry.title.trim().slice(0, 220),
          body: "",
          read11: "未读",
          ...(newTags.trim() ? { tags: addTags([], newTags) } : {}),
          ...(via89
            ? { metadata89: via89, checkedAt: new Date().toISOString() }
            : {}),
        };
        if (pdf88) item.files = [await storeFile(pdf88)];
        changes.push(item);
      }
      if (changes.length)
        await a.save(changes, "已保存 " + changes.length + " 篇文献");
      close();
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  }
  const toggle = (i: number) =>
    select((prev) =>
      prev.includes(i)
        ? prev.filter((k) => k !== i)
        : [
            ...prev.filter(
              (k) => !list[i].pdf88 || list[k].pdf88 !== list[i].pdf88,
            ),
            i,
          ],
    );
  const cancel = () => {
    if (run.current) run.current.abort();
    if (!busy || run.current) close();
  };
  return (
    <Modal label="添加文献" cls="column import88" onClose={cancel}>
      <Head title="添加文献" onClose={cancel} />
      <div
        className="citationPanel88"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          collect(Array.from(e.dataTransfer.files));
        }}
      >
        <textarea
          rows={3}
          onPaste={(e) => {
            const image = Array.from(e.clipboardData.files).find((t) =>
              t.type.startsWith("image/"),
            );
            if (image) {
              e.preventDefault();
              void ocr(image);
            }
          }}
          aria-label="文献题录"
          autoFocus
          disabled={busy}
          placeholder={
            "DOI、PMID、标题或链接，拖入 PDF、RIS、BibTeX" +
            (navigator.platform.startsWith("Win") ? " 或粘贴截图" : "")
          }
          value={q}
          onChange={(e) => {
            type(e.target.value);
            update([]);
            warn("");
          }}
        />
        <input
          hidden
          ref={ref}
          type="file"
          multiple
          aria-label="导入题录文件"
          accept={
            ".pdf,.ris,.bib,.bibtex,.txt" +
            (navigator.platform.startsWith("Win") ? ",.png,.jpg,.jpeg" : "")
          }
          onChange={(e) => {
            collect(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        {files.map((f, i) => (
          <button
            className="action10"
            key={i}
            disabled={busy}
            title="移除"
            onClick={() => {
              drop(files.filter((_, k) => i !== k));
              update([]);
            }}
          >
            {f.name} ×
          </button>
        ))}
        <div className="row10">
          <button
            className="action10"
            disabled={busy}
            onClick={() => ref.current?.click()}
          >
            <Upload />
            文件
          </button>
          <button
            className="action10"
            disabled={busy}
            onClick={() => {
              close();
              a.create("reference", {
                projectId: pid,
                title: q.split("\n")[0].slice(0, 220),
              });
            }}
          >
            手动录入
          </button>
          <span className="spacer" />
          {!project?.restricted &&
            localStorage.getItem("research.localOnly") !== "1" && (
              <button
                className="action10"
                disabled={busy || (!q.trim() && !files.length)}
                onClick={() => void parse(true)}
              >
                <Search />
                PubMed 匹配
              </button>
            )}
          <button
            className={"btn " + (!list.length ? "primary" : "")}
            disabled={busy || (!q.trim() && !files.length)}
            onClick={() => void parse(false)}
          >
            {busy ? progress || "处理中…" : "预览"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {list.length > 0 && (
          <>
            <div className="citationList88">
              {list.map((c, i) => {
                const old = existing(c),
                  badge = issue(old, c);
                return (
                  <div key={i}>
                    <input
                      type="checkbox"
                      aria-label={"选择 " + c.title}
                      checked={selection.includes(i) && eligible(c)}
                      disabled={busy || !eligible(c)}
                      onChange={() => toggle(i)}
                    />
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (old && badge === "已收录") {
                          close();
                          a.open(old);
                        } else if (eligible(c)) toggle(i);
                      }}
                    >
                      <strong>{c.title}</strong>
                      <span>
                        {[
                          c.journal,
                          c.year,
                          c.doi,
                          c.pmid && "PMID " + c.pmid,
                          c.via89,
                          c.notice89,
                          badge,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="row10">
              <span>
                {selection.length} / {list.length} 篇
              </span>
              {selection.some((i) => !existing(list[i])) && (
                <label className="importTags110">
                  <Tag />
                  <input
                    aria-label="新文献标签"
                    placeholder="为新文献添加标签"
                    value={newTags}
                    disabled={busy}
                    onChange={(e) => editTags(e.target.value)}
                  />
                </label>
              )}
              <span className="spacer" />
              <button
                className="btn primary"
                disabled={busy || !selection.some((i) => eligible(list[i]))}
                onClick={() => void apply()}
              >
                <Check />
                {selection.some(
                  (i) => existing(list[i]) && eligible(list[i]),
                ) &&
                selection.every((i) => !!existing(list[i])) &&
                selection.some(
                  (i) => issue(existing(list[i]), list[i]) === "补全已有题录",
                )
                  ? "补全所选"
                  : "收录所选"}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
