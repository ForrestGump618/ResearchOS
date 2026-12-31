"""Online bibliography QA. Only fixed public citation queries are sent."""

from desktop88 import (
    entry,
    commit88,
    rows,
    expect,
    run88,
    pickProject,
    click,
    nav,
    stamp,
)


def verify(p):
    project = entry("project", "公开题录核验")
    pid = project["id"]
    manual = entry(
        "reference",
        "保留我的自定义题名",
        projectId=pid,
        pmid="33782057",
        body="只保留原来的笔记。",
        tags=["复核"],
    )
    other = entry(
        "reference",
        "check 2009",
        projectId=pid,
        doi="10.1371/journal.pmed.1000097",
        body="读到这里。",
    )
    commit88(p, [project, manual, other])

    def find(id):
        return next(t for t in rows(p) if t["id"] == id)

    def match(q):
        p.get_by_label("文献题录", exact=True).fill(q)
        click(p, "PubMed 匹配")
        expect(p.get_by_role("button", name="PubMed 匹配")).to_be_enabled(
            timeout=110000
        )
        print("MATCH", p.locator(".citationList88").inner_text()[:460], flush=True)

    pickProject(p, project["title"])
    nav(p, "文献")
    click(p, "添加文献")
    match("PMID: 33782057\nhttps://doi.org/10.1136/bmj.n71\n10.1145/1327452.1327492")
    expect(p.locator(".citationList88 input")).to_have_count(2)
    expect(p.locator(".citationList88")).to_contain_text("Crossref")
    expect(p.locator(".citationList88")).to_contain_text("补全已有题录")
    p.get_by_label("新文献标签").fill("方法学，核对，方法学")
    stamp(p, "citations")
    click(p, "收录所选")
    expect(p.locator(".import88")).to_have_count(0)
    assert next(t for t in rows(p) if t.get("doi") == "10.1145/1327452.1327492")[
        "tags"
    ] == ["方法学", "核对"]
    existing = find(manual["id"])
    assert (
        existing["title"] == manual["title"]
        and existing["tags"] == manual["tags"]
        and existing["body"] == manual["body"]
    )
    assert (
        existing["doi"].lower() == "10.1136/bmj.n71"
        and existing["year"] == "2021"
        and existing["journal"]
        and existing["authors"]
        and existing["abstract"]
    )
    print(
        "PASS batch identifiers, same DOI/PMID, original fields preserved",
        existing.get("metadata89"),
        len(existing.get("abstract", "")),
    )
    assert len(rows(p)) == 4
    cross = next(t for t in rows(p) if t.get("metadata89") == "Crossref")
    assert (
        cross["doi"].lower() == "10.1145/1327452.1327492"
        and "mapreduce" in cross["title"].lower()
    )
    print("PASS exact DOI fallback", cross["year"], bool(cross.get("authors")))
    click(p, "添加文献")
    match(
        "The PRISMA 2020 statement: an updated guideline for reporting systematic reviews"
    )
    expect(p.locator(".citationList88")).to_contain_text("33782057")
    p.keyboard.press("Escape")
    print("PASS title candidates")
    p.locator(".content8").get_by_text("check 2009", exact=True).first.click()
    click(p, "更多操作")
    click(p, "补全题录")
    for _ in range(240):
        p.wait_for_timeout(325)
        latest = find(other["id"])
        if latest.get("pmid"):
            break
    print(
        "PMID", latest.get("pmid"), latest.get("year"), len(latest.get("abstract", ""))
    )
    assert latest.get("pmid") == "19621072"
    assert (
        latest["year"] == "2009"
        and latest["body"] == other["body"]
        and latest["title"] == other["title"]
    )
    print("PASS edit metadata without changing notes", flush=True)
    pickProject(p, project["title"])
    assert find(other["id"])["doi"] == other["doi"] and len(rows(p)) == 4
    print("PASS reload and no duplicate")


if __name__ == "__main__":
    run88(verify)
