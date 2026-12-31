import { makeItem, type Item, type Attachment } from "../model";
export type Source = Attachment & {
  relative: string;
  grant: string;
  path: string;
  mtime: string;
};
export type Inventory = {
  id: string;
  root: string;
  files: Source[];
  skipped: number;
  missing: string[];
};
export type Change = { from: string; to: string; hash: string; text?: string };
export const names = {
  data: "原始数据",
  code: "方法与代码",
  result: "分析结果",
  draft: "文稿",
  doc: "说明",
  other: "其他",
  archive: "历史副本",
};
export type Role = keyof typeof names;
export type Roles = Record<string, Role>;
const destination: Record<Role, string> = {
  data: "data",
  code: "scripts",
  result: "results",
  draft: "writing",
  doc: "docs",
  other: "assets",
  archive: "archive",
};
export const textFile = (f: Pick<Source,"name"|"size">) =>
  f.size <= 2097152 &&
  /\.(txt|md|mdx|csv|tsv|js|sh|r|rs|html|xml|json|ya?ml|toml|css|tsx?|py|ipynb|sql|tex|log)$/i.test(
    f.name,
  );
export function role(path: string): Role {
  if (/(^|\/)(archive|backup|旧版|备份)\//i.test(path)) return "archive";
  if (/\.(py|r|ipynb|sh|sql|js|tsx?|rs|rmd)(\.txt)?$/i.test(path))
    return "code";
  if (
    /(^|\/)(results?|outputs?|figures?|结果|图表)\/|(?:_result|_means|统计|分析结果)\./i.test(
      path,
    )
  )
    return "result";
  if (
    /\.(csv|tsv|xlsx?|parquet|h5ad|dcm|sav|rds|feather|h5|jsonl)$/i.test(path)
  )
    return "data";
  if (/draft|manuscript|文稿|草稿|论文|\.(docx|tex)$/i.test(path))
    return "draft";
  if (/\.(md|txt|pdf|rst)$/i.test(path)) return "doc";
  return "other";
}
export function assignments(files: Source[], old: Item[]): Roles {
  const lookup = new Map(
    old.map((x) => [x.sourceLocal?.relative, x.studioRole]),
  );
  return Object.fromEntries(
    files.map((f) => [f.relative, lookup.get(f.relative) || role(f.relative)]),
  );
}
export function suggested(files: Source[], roles: Roles) {
  return files
    .filter((f) => !/^readme\./i.test(f.name))
    .map((f) => ({
      from: f.relative,
      to: destination[roles[f.relative] || role(f.relative)] + "/" + f.name,
      hash: f.hash,
    }))
    .filter((c) => c.from !== c.to);
}
export function validate(files: Source[], edits: Change[]) {
  const index = new Map(files.map((f) => [f.relative, f.hash]));
  const seen = new Set<string>(),
    targets = new Set<string>();
  const existing = new Set(files.map((f) => f.relative.toLowerCase()));
  for (const e of edits) {
    if (e.from && (index.get(e.from) !== e.hash || seen.has(e.from)))
      throw Error("来源失效或重复 " + e.from);
    if (e.from) seen.add(e.from);
    if (!e.from && !e.text) throw Error("请填写新文件内容");
    if (
      !e.to ||
      e.to
        .split("/")
        .some((s) => !s || s.startsWith(".") || /[\\:*?"<>|]|[ .]$/.test(s))
    )
      throw Error("请使用项目相对路径 " + e.to);
    const key = e.to.toLowerCase();
    if (targets.has(key) || (e.from !== e.to && existing.has(key)))
      throw Error("目标冲突 " + e.to);
    targets.add(key);
  }
  return edits;
}
function resolve(from: string, path: string) {
  const parts = from.split("/").slice(0, -1);
  for (const s of path.split("/")) {
    if (s === "..") {
      if (!parts.length) return "";
      parts.pop();
    } else if (s !== "." && s) parts.push(s);
  }
  return parts.join("/");
}
function relative(to: string, target: string) {
  const base = to.split("/").slice(0, -1),
    tail = target.split("/");
  while (base.length && base[0] === tail[0]) {
    base.shift();
    tail.shift();
  }
  return "../".repeat(base.length) + tail.join("/");
}
// Rewrite known project paths and Markdown destinations only. Unknown URLs stay intact.
export function fixReferences(
  files: Source[],
  changes: Change[],
  texts: Map<string, string>,
) {
  const edits = changes.map((c) => ({ ...c })),
    byPath = new Map(edits.map((c) => [c.from, c]));
  const index = new Map(files.map((f) => [f.relative, f]));
  for (const [path, raw] of texts) {
    const f = index.get(path);
    if (!f) continue;
    const edit = byPath.get(path),
      to = edit?.to || path;
    const body = edit?.text ?? raw;
    let next = body.replace(
      /(\]\(<?)([^)<>#\n]+)(?=[#>)]|$)/g,
      (_match, start: string, target: string) => {
        const found = resolve(path, target);
        if (!index.has(found)) return _match;
        return start + relative(to, byPath.get(found)?.to || found);
      },
    );
    next = next.replace(
      /(^|[\s"'。，、：；（])([^\s"'。，、：；（）()<>]+)/gm,
      (m, split: string, value: string) =>
        byPath.has(value) ? split + byPath.get(value)!.to : m,
    );
    if (next !== body) {
      if (edit) edit.text = next;
      else edits.push({ from: path, to: path, hash: f.hash, text: next });
    }
  }
  return validate(files, edits);
}
export function rowsFor(
  project: Item,
  inventory: Inventory,
  roles: Roles,
  all: Item[],
  texts: Map<string, string>,
  moves: Change[] = [],
) {
  const prev = all.filter(
    (t) =>
      !t.deleted &&
      t.projectId === project.id &&
      t.studioRole &&
      t.sourceLocal &&
      !t.missing10,
  );
  const byPath = new Map(prev.map((t) => [t.sourceLocal.relative, t]));
  const paths = new Set(inventory.files.map((f) => f.relative));
  const byHash = new Map<string, Item[]>();
  for (const row of prev)
    if (!paths.has(row.sourceLocal.relative)) {
      const list = byHash.get(row.sourceLocal.hash) || [];
      list.push(row);
      byHash.set(row.sourceLocal.hash, list);
    }
  const seen = new Set<string>(),
    items: Item[] = [];
  const target = new Map(moves.map((c) => [c.to, c.from]));
  for (const f of inventory.files) {
    const prior = byPath.get(target.get(f.relative) || f.relative);
    const candidates = byHash.get(f.hash);
    const same =
      prior?.sourceLocal.hash === f.hash
        ? prior
        : candidates?.length === 1
          ? candidates[0]
          : undefined;
    const old = same && !seen.has(same.id) ? same : undefined;
    if (old) seen.add(old.id);
    const r = roles[f.relative] || old?.studioRole || role(f.relative);
    const kind =
      r === "data" && /\.(csv|tsv)$/i.test(f.name)
        ? "dataset"
        : r === "draft"
          ? "paper"
          : r === "code"
            ? "method"
            : r === "doc"
              ? "note"
              : "sourcefile";
    if (
      old &&
      old.studioRole === r &&
      old.sourceLocal.path === f.path &&
      old.sourceLocal.grant === f.grant
    )
      continue;
    const x: Item = {
      ...(old || makeItem(kind, f.name, project.id)),
      kind,
      sourceLocal: f,
      studioRole: r,
      sourceLabel: f.relative,
      tags: [
        ...new Set([
          ...(old?.tags || []).filter(
            (t: string) => t !== names[old?.studioRole as Role],
          ),
          names[r],
        ]),
      ],
    };
    if (old && old.title === old.sourceLocal?.name) x.title = f.name;
    if (!old && prior)
      x.previousSource = {
        id: prior.id,
        rev: prior.rev,
        hash: prior.sourceLocal.hash,
      };
    if (!old && texts.has(f.relative)) x.body = texts.get(f.relative)!;
    if (kind === "paper") {
      x.writingType ||= "论文";
      x.writingStage ||= "起草";
    }
    items.push(x);
  }
  for (const x of prev)
    if (!seen.has(x.id)) items.push({ ...x, missing10: true });
  return items;
}
export function modelPlan(raw: string, files: Source[]) {
  const answer = JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?\s*/, "")
      .replace(/\s*```$/, ""),
  );
  const index = new Map(files.map((f) => [f.relative, f]));
  if (typeof answer.answer !== "string") throw Error("模型未返回可审核的说明");
  const changes: Change[] = (answer.changes || []).map((c: any) => {
    const f = index.get(c.from);
    if (c.from && !f) throw Error("模型引用了未选择的文件");
    if (
      typeof c.to !== "string" ||
      (c.text != null && typeof c.text !== "string")
    )
      throw Error("变更格式错误");
    if (f && c.text != null && (!textFile(f) || role(f.relative) === "data"))
      throw Error("原始数据请另存新版本");
    return {
      from: f?.relative || "",
      to: c.to,
      hash: f?.hash || "",
      text: c.text ?? undefined,
    };
  });
  const roles: Roles = {};
  for (const [path, r] of Object.entries(answer.roles || {})) {
    if (index.has(path) && typeof r === "string" && Object.hasOwn(names, r))
      roles[path] = r as Role;
  }
  return {
    answer: answer.answer as string,
    changes: validate(files, changes),
    roles,
    script: typeof answer.script === "string" ? answer.script : "",
  };
}
export type Origin = "内置智能体" | "用户上传" | "外部智能体";
export function record(
  project: Item,
  origin: Origin,
  title: string,
  inputs: Source[],
  outputs: Attachment[],
  details: Record<string, any>,
  items: Item[],
) {
  if (!title.trim()) throw Error("请填写本次工作的名称");
  if (origin !== "内置智能体" && !outputs.length) throw Error("请添加交付文件");
  const duplicate = items.find(
    (x) =>
      x.projectId === project.id &&
      x.trace?.origin === origin &&
      details.job &&
      x.trace.job === details.job,
  );
  if (duplicate) throw Error("该运行编号已登记于 " + duplicate.title);
  const versions = inputs.map((f) => {
    const x = items.find(
      (t) =>
        t.projectId === project.id &&
        t.sourceLocal?.relative === f.relative &&
        t.sourceLocal?.hash === f.hash &&
        !t.missing10,
    );
    return { path: f.relative || f.name, hash: f.hash, id: x?.id, rev: x?.rev };
  });
  return {
    ...makeItem("external", title.trim(), project.id),
    files: outputs,
    locked8: true,
    body: details.notes || details.stdout || "",
    trace: {
      ...details,
      origin,
      inputs: versions,
      outputs,
      registered: new Date().toISOString(),
      review: "待科研审核",
      replay: "未独立复算",
      evidence:
        versions.length && details.script
          ? "已保存输入指纹与代码"
          : versions.length
            ? "已登记输入，过程待补"
            : "输入关系待补",
      status: details.status || "已登记",
    },
    links10: versions.flatMap((f) => (f.id ? [f.id] : [])),
  };
}

export function statusLabel(status: string) {
  return (
    (
      {
        completed: "运行完成",
        failed: "运行失败",
        cancelled: "已停止",
        timeout: "已超时",
      } as Record<string, string>
    )[status] || status
  );
}
