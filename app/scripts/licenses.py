"""Aggregate actual lockfile versions and distribute unchanged, deduplicated notices.
Run with Python >=3.11 after npm ci and the Windows / macOS cargo fetch steps.
Offline by default. --fetch-upstream may fill missing licenses from known GitHub
repositories at the precise commit recorded in each published crate.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tomllib
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
CARGO = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo"))
TARGETS = {"Windows x64": "x86_64-pc-windows-msvc", "Mac arm64": "aarch64-apple-darwin", "Mac x64": "x86_64-apple-darwin"}
REGISTRY = sorted((CARGO/"registry/src").glob("index.crates.io-*"))
DOC = re.compile(r"(?i)^([_.-]?licen[cs]es?|notice|copyright|copying|unlicense|third[-_ ]party[-_ ]notices?)([._ -].*)?$")
MAX_NOTICE = 4_000_000
ALLOWED = {"madsmtm/objc2": "LICENSE.md", "wravery/webview2-rs": "LICENSE", "servo/stylo":"LICENSE",
           "OpenByteDev/dlopen2":"LICENSE", "dropbox/rust-alloc-no-stdlib":"LICENSE",
           "davidjerleke/embla-carousel":"LICENSE", "theKashey/react-remove-scroll-bar":"LICENSE"}
def execute(program,*args):
    tool=shutil.which(program) or str(CARGO/"bin"/(program+(".exe" if os.name=="nt" else "")))
    return subprocess.check_output([tool,*args],cwd=APP/"src-tauri",encoding="utf-8",errors="replace")

def sources():
    with (APP/"src-tauri/Cargo.lock").open("rb") as f:
        rust=tomllib.load(f)["package"]
    targets=defaultdict(list)
    for platform,triple in TARGETS.items():
        for level,edges in [("","normal"),(" 构建","normal,build")]:
            lines=execute("cargo","tree","--locked","--offline","--target",triple,
                          "--prefix","none","--format","{p}","-e",edges).splitlines()
            for row in set(lines):
                key=tuple(row.split(" ")[:2])
                if not any(t.startswith(platform) for t in targets[key]):
                    targets[key].append(platform+level)
    for dep in rust:
        name,v=dep["name"],dep["version"]
        platforms=targets.get((name,"v"+v))
        if not platforms or "source" not in dep:continue
        paths=[r/(name+"-"+v) for r in REGISTRY]
        root=next((x for x in paths if (x/"Cargo.toml").is_file()),None)
        if root is None:raise FileNotFoundError("cargo fetch required for "+name+" "+v)
        with (root/"Cargo.toml").open("rb") as f:
            meta=tomllib.load(f)["package"]
        commit=""
        if (root/".cargo_vcs_info.json").exists():
            commit=json.loads((root/".cargo_vcs_info.json").read_text(encoding="utf-8")).get("git",{}).get("sha1","")
        yield dict(type="Rust",name=name,version=v,platforms=" / ".join(platforms),license=meta.get("license","见原文"),
                   authors=", ".join(meta.get("authors",[])),repo=meta.get("repository","").removesuffix(".git").rstrip("/"),
                   source=f"https://crates.io/crates/{name}/{v}",root=root,commit=commit,license_file=meta.get("license-file"))
    packages=json.loads((APP/"package-lock.json").read_text(encoding="utf-8"))["packages"]
    done=set()
    for rel,v in sorted(packages.items()):
        if not rel or v.get("dev"):continue
        root=APP/rel
        if not (root/"package.json").exists() and v.get("optional"): continue
        meta=json.loads((root/"package.json").read_text(encoding="utf-8"))
        name,version=meta["name"],meta["version"]
        if version!=v["version"]:raise ValueError(f"{name} differs from package-lock.json")
        if (name,version) in done:continue
        done.add((name,version))
        author=meta.get("author","")
        if isinstance(author,dict):author=author.get("name","")
        repo=meta.get("repository","")
        if isinstance(repo,dict):repo=repo.get("url","")
        repo=repo.removeprefix("git+").removesuffix(".git").rstrip("/")
        yield dict(type="npm",name=name,version=version,platforms="前端",license=meta.get("license",v.get("license","见原文")),
                   authors=str(author),repo=repo,source=f"https://www.npmjs.com/package/{name}/v/{version}",
                   root=root,commit=meta.get("gitHead",""),license_file=None)

def local_notices(dep):
    root=dep["root"]
    files=[x for x in sorted(root.iterdir()) if DOC.match(x.name)]
    extra=dep["license_file"]
    if extra:
        extra=(root/extra).resolve()
        if extra.is_relative_to(root) and extra not in files:files.append(extra)
    for file in files:
        for f in sorted(file.rglob("*")) if file.is_dir() else [file]:
            if not f.is_file() or f.stat().st_size>MAX_NOTICE or not f.resolve().is_relative_to(root):continue
            try:body=f.read_text(encoding="utf-8-sig")
            except UnicodeError:continue
            if len(body.strip())<30 or "\0" in body:continue
            yield str(f.relative_to(root)).replace("\\","/"),body

def upstream(dep,cache,online):
    slug=dep["repo"].removeprefix("https://github.com/")
    commit=dep["commit"]
    if slug not in ALLOWED:return
    if not re.fullmatch("[a-f0-9]{40}",commit):
        if slug not in ("davidjerleke/embla-carousel","theKashey/react-remove-scroll-bar"):return
        if not re.fullmatch(r"\d+\.\d+\.\d+",dep["version"]):return
        commit="v"+dep["version"]
    url=f"https://raw.githubusercontent.com/{slug}/{commit}/{ALLOWED[slug]}"
    return retrieve(url,cache,online)

def retrieve(url,cache,online):
    f=cache/(hashlib.sha256(url.encode()).hexdigest()+".txt")
    if not f.exists() and online:
        try:
            with urllib.request.urlopen(url,timeout=12) as response:
                if response.url!=url:raise ValueError("unexpected redirect")
                text=response.read(MAX_NOTICE+1).decode()
            if not 150<len(text)<MAX_NOTICE or "license" not in text.lower():raise ValueError("not a license")
            cache.mkdir(parents=True,exist_ok=True)
            f.write_text(text,encoding="utf-8")
        except Exception as e:print("No upstream license",url,e)
    if f.exists():return url,f.read_text(encoding="utf-8")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,default=APP.parent/"licenses")
    parser.add_argument("--fetch-upstream",action="store_true")
    args=parser.parse_args()
    output=args.out.resolve()
    output.mkdir(parents=True,exist_ok=True)
    docs=defaultdict(list)
    modules=sorted(sources(),key=lambda d:(d["type"],d["name"].casefold(),d["version"]))
    siblings={}
    for m in modules:
        m["docs"]=list(local_notices(m))
        if m["docs"] and m["repo"]:
            siblings.setdefault((m["repo"],m["license"]),m)
    cache=output.parent/"qa/license-cache"
    if args.fetch_upstream:
        unique={(m["repo"],m["commit"] or m["version"]):m for m in modules if not m["docs"] and (m["repo"],m["license"]) not in siblings}
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(lambda m:upstream(m,cache,True),unique.values()))
    standard={key:retrieve(f"https://raw.githubusercontent.com/spdx/license-list-data/v3.26.0/text/{key}.txt",cache,args.fetch_upstream) for key in ['MIT','MPL-2.0']}
    for m in modules:
        if not m["docs"] and (remote:=upstream(m,cache,False)):
            m["docs"]=[remote]
            siblings.setdefault((m["repo"],m["license"]),m)
    for m in modules:
        if not m["docs"]:
            peer=siblings.get((m["repo"],m["license"]))
            remote=upstream(m,cache,False) if not peer else None
            if remote:
                m["docs"]=[remote]
            elif peer:
                m["docs"]=[(f"同一仓库 {peer['name']} {peer['version']} · {name}",x) for name,x in peer["docs"]]
        if m["repo"].endswith("/madsmtm/objc2") or not m["docs"]:
            key="MIT" if "MIT" in m["license"] else m["license"]
            if standard.get(key):
                loc,body=standard[key]
                m["docs"].append(("SPDX 标准文本补充 · "+loc,body))
        m["refs"]=[]
        for loc,body in m["docs"]:
            body=body.strip()
            docs[body].append(f"{m['name']} {m['version']} · {loc}")
            m["refs"].append(body)
    sections={s:f"L{i:03d}" for i,s in enumerate(docs,1)}
    count=len(modules)
    missing=[m for m in modules if not m["refs"]]
    lines=["Research OS 0.11.3  |  第三方组件与许可  |  Third-party notices","",
           f"清单含 {count} 个组件版本及 {len(docs)} 份去重文本。",
           "前端按 package-lock.json 与已安装的非开发依赖核对。Rust 按 Cargo.lock 和三个目标的正常及构建依赖树核对。",
           "构建用组件与未进入最终二进制的依赖也可能列入。许可表达式取自组件元数据。原文编号可在下文搜索。",
           "同仓库同许可的补充文本标注了出处。各组件的上游包地址可用于获取对应版本的原码与声明。",
           "Rust 标准库的原始通知见 Rust-COPYRIGHT-library.html。SQLite 随 libsqlite3-sys 提供。",""]
    if missing:
        lines.extend(["以下组件的本地发行包未附完整独立许可文本，保留了许可声明和上游位置。"]+
                     [f"  {m['name']} {m['version']} · {m['license']} · {m['repo']}" for m in missing]+[""])
    for m in modules:
        refs=", ".join(dict.fromkeys(sections[b] for b in m["refs"])) or "见上游声明"
        lines.extend([f"[{m['type']}] {m['name']} {m['version']}   |   {m['license']}   |   {refs}", "  "+m["platforms"]])
        if m["authors"]:lines.append("  "+m["authors"])
        lines.append("  "+m["source"])
        if m["repo"]:lines.append("  "+m["repo"])
        lines.append("")
    lines.extend(["="*78, "完整许可与版权声明  |  License and copyright texts", ""])
    for body,entries in docs.items():
        lines.extend(["-"*78,sections[body],""]+entries+["",body,""])
    lines.append(Path("src/agent/DSH-LICENSE.md").read_text(encoding="utf8"))
    (output/"THIRD-PARTY-NOTICES.txt").write_text("\n".join(lines),encoding="utf-8-sig",newline="\n")
    rustdoc=Path(execute("rustc","--print","sysroot").strip())/"share/doc/rust"
    shutil.copyfile(rustdoc/"COPYRIGHT-library.html",output/"Rust-COPYRIGHT-library.html")
    print(f"Packages={count} Rust={sum(m['type']=='Rust' for m in modules)} unique_notices={len(docs)} missing={len(missing)}")
    for m in missing:print(m['name'],m['version'],m['license'],m['repo'],m['commit'])
if __name__=="__main__":main()
