import {afterEach,beforeEach,describe,expect,it,vi} from "vitest"
import {renderToStaticMarkup} from "react-dom/server"
import {makeItem,type Item} from "../src/model"
import {emptyPlan} from "../src/data/engine"
import type {Actions} from "../src/types"
import {analysisFromFile,fileEntries,fileGroups,fileReferences,matchesUsage,tableIssue,tableQuestion} from "../src/fileUsage"
import {Files10,reconcile,sync} from "../src/Files10"

const mock=vi.hoisted(()=>({call:vi.fn(),readFile:vi.fn(),storeFile:vi.fn()}))
vi.mock("../src/bridge",async original=>({...await original<object>(),...mock}))
const file={name:"D02_exclusions.csv",hash:"aa".repeat(32),size:10}
const linked={...file,path:"root/table.csv",grant:"g",relative:"table.csv"}
const bytes=new TextEncoder().encode("x,y\n10,20\n")
const project={...makeItem("project","项目"),id:"p",rev:1}
const make=(kind:string,title:string,props:Partial<Item>={}):Item=>({
  ...makeItem(kind,title,project.id),rev:1,files:[file],...props,
})
const dataset=make("dataset","原表",{lab:{source:file,expected:"S1",plan:{...emptyPlan,excluded:{2:"仪器异常"}}}})
const analysis=make("analysis","分组分析",{origin:{id:dataset.id}})
const uses=[dataset,analysis,make("run","描述统计 1",{analysisId:analysis.id}),make("run","本机复算 2",{analysisId:analysis.id})]
const local=make("sourcefile","链接",{files:[],sourceLocal:linked})
const origin={id:"g",root:"root",files:[linked],skipped:0,missing:[]}
const watch={id:"g",root:"root",pid:"p"}
const storage=new Map<string,string>()
const render=(items:Item[])=>renderToStaticMarkup(<Files10 a={{items:[project,...items],ws:"test",scope10:project.id,projects:[{...project,studio:{id:"project-grant",root:"project-directory"}}],agent:vi.fn()} as unknown as Actions}/>)

beforeEach(()=>{
  vi.resetAllMocks()
  storage.clear()
  storage.set("ros.link10.test",JSON.stringify([watch]))
  vi.stubGlobal("localStorage",{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)})
  vi.stubGlobal("window",new EventTarget())
  mock.readFile.mockResolvedValue(bytes)
  mock.storeFile.mockResolvedValue(file)
})
afterEach(()=>vi.unstubAllGlobals())

describe("项目数据 · 1.0",()=>{
  it("W02/W03 目录入口与快速刷新、完整验算并列",()=>{
    const html=render([local])
    for(const label of ["更多数据操作","关联目录","快速刷新","完整验算","整理目录","project-directory"])expect(html).toContain(label)
  })
  it("W03 完整验算调用 verify 而自动刷新复用 refresh",async()=>{
    mock.call.mockResolvedValue(origin)
    const a={items:[project,local],projects:[project],ws:"test",save:vi.fn()} as unknown as Actions
    await sync(a,watch)
    await sync(a,watch,"verify")
    expect(mock.call.mock.calls).toEqual([
      ["index_links",{mode:"refresh",token:"g"}],["index_links",{mode:"verify",token:"g"}],
    ])
    expect(JSON.parse(storage.get("ros.link10.test")!)[0].verification).toContain("完整验算")
    expect(a.save).not.toHaveBeenCalled()
  })
  it("W03 普通目录不得改写项目目录登记",()=>{
    const owned={...local,studioRole:"data"}
    const changes=reconcile([owned],origin,"other")
    expect(changes).toHaveLength(1)
    expect(changes[0].id).not.toBe(owned.id)
    expect(changes[0].studioRole).toBeUndefined()
    expect(reconcile([owned],{...origin,files:[],missing:[linked.path]},"p")).toEqual([])
  })
  it("W04 同一哈希只展示一次，保留每次用途和版本，异哈希同名不合并",()=>{
    const grouped=fileGroups(fileEntries([...uses,make("dataset","同名",{files:[{...file,hash:"b"}]})]))
    expect(grouped.map(g=>g.length)).toEqual([4,1])
    expect(grouped[0].map(v=>v.t.id)).toEqual(uses.map(v=>v.id))
    const html=render(uses)
    expect(html.match(/class="file10"/g)).toHaveLength(1)
    expect(html).toContain("4 个用途")
  })
  it("W04 以来源、任务、提交人、运行号、说明或相对路径反查",()=>{
    const task=make("task","登记台账")
    const result=make("external","结果",{links10:[task.id],sourceLabel:"results/foo.tsv",
      trace:{origin:"外部智能体",job:"RUN-12",notes:"交接说明",actor:"提交甲"}})
    const refs=fileReferences([task,result])
    const [entry]=fileEntries([result])
    for(const term of ["登记台账","外部智能体","run-12","交接说明","提交甲","results/foo.tsv"]){
      expect(matchesUsage(entry,term,refs.get(result.id))).toBe(true)
    }
    expect(matchesUsage(entry,"未知交付",refs.get(result.id))).toBe(false)
    expect(fileGroups(fileEntries([{...local,files:[file]}]))[0]).toHaveLength(2)
  })
  it("U10 附件沿用指纹、纳排依据和实验上下文，分析不自动生成运行",async()=>{
    const input={...dataset,experimentId:"e1",batchId:"b2"}
    const next=await analysisFromFile(input,file,[project,input])
    expect(next).toMatchObject({
      kind:"analysis",origin:{id:dataset.id,rev:1},experimentId:"e1",batchId:"b2",
      files:[file],lab:{source:file,expected:"S1",plan:{excluded:{2:"仪器异常"}}},
    })
    expect(next).not.toHaveProperty("run")
    expect(mock.storeFile).not.toHaveBeenCalled()
    const html=render([dataset])
    expect(html).toContain("用这份数据提问")
    expect(html).toContain("未分析")
    expect(tableQuestion(file,dataset)).not.toContain(file.hash)
    expect(tableQuestion(file,{...dataset,files:[file,{...file,hash:"other"}]})).toContain(file.hash)
    expect(render([{...dataset,restricted:true}])).not.toContain("用这份数据提问")
  })
  it("U10 已授权链接读表核对后存副本，原件异常、失联、无权限或哈希不符时停止",async()=>{
    mock.call.mockResolvedValue(btoa("x,y\n10,20\n"))
    const next=await analysisFromFile(local,linked,[project,local])
    expect(mock.call).toHaveBeenCalledWith("view_link",{token:"g",path:linked.path,hash:file.hash,mode:"table"})
    expect(next.files).toEqual([file])
    expect(mock.storeFile).toHaveBeenCalledTimes(1)
    expect(tableQuestion(linked)).toContain(file.hash)
    expect(tableQuestion(linked)).not.toContain(linked.path)
    expect(tableIssue(local,{...linked,grant:undefined})).toContain("重新关联")
    await expect(analysisFromFile({...local,missing10:true},linked,[project])).rejects.toThrow("重新关联")
    mock.storeFile.mockResolvedValue({...file,hash:"changed"})
    await expect(analysisFromFile(local,linked,[project])).rejects.toThrow("完整验算")
    mock.call.mockRejectedValue(Error("原表已变化"))
    await expect(analysisFromFile(local,linked,[project])).rejects.toThrow("原表已变化")
  })
})
