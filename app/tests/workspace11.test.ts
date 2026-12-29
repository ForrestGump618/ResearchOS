import { taskParent11 } from "../src/agent/workspace11";
import { it, expect } from "vitest";
import { makeItem, dateKey, shift, type Item } from "../src/model";
import { sequence10, bindings, attached10 } from "../src/workspace10";
import {
  parentChoices,
  mergeSections,
  foldersOf,
  meetingRows,
  when11,
  invite11,
  unlink11,
} from "../src/workspace11";
import {
  attachRecord11,
  inspectExperiment,
  publicationMatch,
  changeContact,
  editExperiment,
} from "../src/agent/workspace11";
import { prepare } from "../src/agent/engine";
import { sameEvidence } from "../src/agent/receipt";
const p = { ...makeItem("project", "P"), rev: 1 };
const x = {
  ...makeItem("experiment", "核对", p.id),
  ...sequence10([], p.id),
  rev: 1,
};
const b: Item = {
  ...makeItem("experiment", "第一轮", p.id),
  ...sequence10([x], p.id, x.id),
  experimentId: x.id,
  rev: 1,
};
const t: Item = { ...makeItem("task", "接收"), ...bindings(b), rev: 1 };
const data = { ...makeItem("dataset", "登记", p.id), rev: 1 };
const day = dateKey(shift(new Date(), 4));
it("任务在原批次直接改期，保留任务 ID", async () => {
  const run = await prepare(
    [
      {
        name: "task_slot",
        arguments: { id: t.id, rev: 1, date: day, time: "09:00" },
      },
    ],
    [p, x, b, t],
    p,
  );
  expect(run.changes.map((t) => t.id)).toEqual([t.id]);
  expect(run.changes[0]).toMatchObject({ date: day, batchId: b.id });
});
it("双向表达都写入数据记录，解绑清除反向引用", () => {
  for (const row of [attachRecord11(data, b), attachRecord11(b, data)]) {
    expect(row).toMatchObject({
      id: data.id,
      batchId: b.id,
      experimentId: x.id,
      links10: [b.id],
    });
    expect(inspectExperiment(b, [row, t]).total).toBe(2);
    expect(attached10([unlink11(row, b)], b)).toHaveLength(0);
  }
  expect(() => attachRecord11(b, { ...data, projectId: "z" })).toThrow();
  expect(() => attachRecord11({ ...data, locked8: true }, b)).toThrow();
});
it("批次追加结果可复核，拒绝冻结记录与重复写入", async () => {
  const run = await prepare(
    [
      {
        name: "lab_entry",
        arguments: { id: b.id, rev: 1, section: "结果", body: "2 人，均值 9" },
      },
    ],
    [p, x, b, t],
    p,
  );
  const next = run.changes[0];
  expect(next.results10).toBe("2 人，均值 9");
  expect(editExperiment(next, "结果", "2 人，均值 9")).toEqual(next);
  expect(() => editExperiment({ ...b, locked8: true }, "设计", "a")).toThrow();
  await expect(
    prepare(
      [
        {
          name: "lab_entry",
          arguments: { id: b.id, rev: 5, section: "记录", body: "错误写入" },
        },
      ],
      [p, x, b],
      p,
    ),
  ).rejects.toThrow();
});
it("回复和交付分别记录，完成后停止跟进", () => {
  const v = {
    body: "周五给你",
    date: day,
    expected: day,
    weekdays: "是",
    every: "3",
    time: "10:00",
    decision: "等待",
  };
  const w = changeContact(t, v);
  expect(w).toMatchObject({
    weekdays10: true,
    contactTime: "10:00",
    cadence10: 3,
    dueOn: day,
    follow: day,
  });
  expect(sameEvidence(w, { ...w, weekdays10: false })).toBe(false);
  expect(() => changeContact(t, { ...v, weekdays: "yes" })).toThrow();
  const done = changeContact(w, { body: "已收到", decision: "已收到" });
  expect(done.status).toBe("done");
  expect(done.follow).toBeUndefined();
  expect(done.contacts10).toHaveLength(2);
});
it("同条题录含两种标识，同名冲突不得串联", () => {
  const hit = { title: "Some Paper.", pmid: "34", doi: "10.1101/a" },
    u = { hit };
  const pubs = new Map([
    ["34", u],
    [hit.doi, u],
  ]);
  expect(publicationMatch(pubs, { title: "some paper" })).toBe(u);
  expect(publicationMatch(pubs, { doi: hit.doi, pmid: "34" })).toBe(u);
  expect(() => publicationMatch(pubs, { doi: hit.doi, pmid: "57" })).toThrow();
  pubs.set("57", { hit: { ...hit, pmid: "57", doi: "10.1101/b" } });
  expect(() => publicationMatch(pubs, { title: "some paper" })).toThrow();
});
it("合并同名树时保留已有目录 ID，跨层移动不成环", () => {
  const base = [
    { key: "a", title: "统计" },
    { key: "b", title: "归档", parent: "a" },
  ];
  const template = [
    { key: "d", title: "本月", parent: "c" },
    { key: "c", title: "统计" },
  ];
  const merged = mergeSections(base, template);
  expect(merged).toHaveLength(3);
  expect(merged[2].parent).toBe("a");
  expect(mergeSections(merged, template)).toEqual(merged);
  expect(parentChoices(merged, "a")).toHaveLength(0);
  expect(foldersOf([{ ...x, folder11: " 记录//组会/ " }])).toEqual([
    "记录",
    "记录/组会",
  ]);
});
it("邀请只保留可信链接和会议号，丢弃无关文本", () => {
  expect(
    invite11(
      "入会 123-456-789 https://meeting.tencent.com/dm/example 密码 9999",
    ),
  ).toEqual({
    code: "123456789",
    url: "https://meeting.tencent.com/dm/example",
  });
  expect(() =>
    invite11("https://meeting.tencent.com.example.org/dm/example"),
  ).toThrow();
  expect(() =>
    invite11("https://other@meeting.tencent.com/dm/example"),
  ).toThrow();
});
it("一次预约仅关联一个日历任务，改期及取消保留会议笔记和普通待办", () => {
  const m = {
    ...makeItem("meeting", "组会", p.id),
    date: day,
    time: "11:00",
    endTime: "12:00",
    body: "内部记录",
  };
  const info = {
    meeting_id: "1234567890123456789",
    meeting_code: "123456789",
    join_url: "https://meeting.tencent.com/dm/mock",
  };
  expect(when11(m).start).toContain(day);
  const [created, slot] = meetingRows(m, [t], info, "create", true);
  expect(slot.discussionId).toBe(m.id);
  const [updated, same] = meetingRows(
    { ...created, time: "10:30" },
    [slot, t],
    info,
    "update",
    true,
  );
  expect(same).toMatchObject({ id: slot.id, time: "10:30" });
  const rows = meetingRows(updated, [same, t], {}, "cancel", true);
  expect(rows).toHaveLength(2);
  expect(rows[0].body).toBe("内部记录");
  expect(rows[1]).toMatchObject({ archived: true, id: slot.id });
  expect(() =>
    meetingRows(created, [slot], { ...info, meeting_id: "888" }, "get", true),
  ).toThrow();
});

it("用户指定这批时定位唯一批次，歧义不猜测", () => {
  const task = { ...t, rev: 0, batchId: undefined };
  expect(taskParent11(task, [b], "给这批加一个任务")).toBe(b);
  expect(taskParent11(task, [b], "给实验加一个任务")).toBeUndefined();
  expect(taskParent11(task, [b], "不要给这批加任务")).toBeUndefined();
  expect(() =>
    taskParent11(task, [b, { ...b, id: "second" }], "给这批新建任务"),
  ).toThrow();
});

import { resultScope11, pendingResult11 } from "../src/agent/workspace11";
it("核算可以直接指定批次，保留数据来源和项目边界", () => {
  expect(resultScope11(data,b.id,[x,b])).toEqual({experimentId:x.id,batchId:b.id,links10:[b.id]});
  expect(resultScope11({...data, batchId:b.id,experimentId:x.id},undefined,[x,b]).batchId).toBe(b.id);
  for(const invalid of [[x],[b],[x,{...b,archived:true}],[x,{...b,projectId:"elsewhere"}]])
    expect(()=>resultScope11(data,b.id,invalid)).toThrow();
});
it("重复核算只复用完全一致的待保存结果", () => {
  const args = {id:data.id,rev:data.rev,sql:"SELECT COUNT(*) FROM cohort",body:"复核",title:"均值",batchId:b.id};
  const row = {...makeItem("note",args.title,p.id),rev:0,body:"复核\n来源 表",batchId:b.id,
    origin:{id:data.id, rev:data.rev},querySnapshot:{sql:args.sql,hash:"abc"}} as Item;
  expect(pendingResult11([row],args)).toBe(row);
  for(const change of [{rev:80},{id:"other"},{sql:"other"},{batchId:"b"},{hash:"none"},{body:"different"}])
    expect(pendingResult11([row],{...args,...change})).toBeUndefined();
  expect(pendingResult11([{...row,rev:1}],args)).toBeUndefined();
});
