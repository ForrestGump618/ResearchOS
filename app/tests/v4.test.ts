import {describe,it,expect} from 'vitest'
import {prepare,localPlan,moveStep,valid} from '../src/agent/engine'
import {makeItem,Item} from '../src/model'
import {Call} from '../src/agent/actions'
import {Trigger,evaluate,stamp,due,next} from '../src/agent/scheduler'
import {review,readSheet,emptyPlan,Plan,exportSummary} from '../src/data/engine'
import {Stream,continuation} from '../src/agent/protocol'
import {twoTail} from '../src/data/contrast'
const row=(kind:string,title:string):Item=>({...makeItem(kind,title),rev:1})
const note=row("note","初稿")
const call=(name:string,args:any={}):Call=>({name,arguments:args})
const ref=(id:string,rev=0)=>({id,rev})
const bytes=(s:string)=>new TextEncoder().encode(s)
const csv='id,group,value\n001,A,1\n002,A,2\n003,A,5\n004,A,6\n001,B,2\n002,B,3\n003,B,9\n004,B,12\n005,A,7\n006,A,NA'
const plan:Plan={...emptyPlan,id:0,value:2,group:1,unit:"分",design:"paired",test:true}
const calc=(s:string,p:Partial<Plan>={})=>review(readSheet(bytes(s),'x.csv'),{...plan,...p}).summary
describe('v0.7 · 任务链',()=>{
 it('先创建项目再在项目中新建任务，完成同一条，再创建会议',async()=>{
 const ops=localPlan('新建项目 综合研讨；新建任务 汇总资料；完成它；新建会议 结果沟通',[])
 const b=await prepare(ops,[])
 const [p,t,m]=b.changes
 expect(b.changes).toHaveLength(3)
 expect(t).toMatchObject({status:'done',projectId:p.id});expect(m.projectId).toBe(p.id)
 expect(t.projectRev).toBeUndefined();expect(b.steps[2].deps).toContain(p.id)
 })
 it('拒绝前向引用、循环和多对象步骤引用',async()=>{
 await expect(prepare([call('record_read',ref('$2'))],[])).rejects.toThrow()
 await expect(prepare([call('task_list'),call('record_read',ref('$1'))],[row('task','one'),row('task','two')])).rejects.toThrow()
 })
 it('重新排序重写编号，拒绝破坏引用',()=>{
 const a=[call('workspace_overview'),call('project_create',{title:'p'}),call('record_create',{kind:'task',title:'t',project:'$2',projectRev:0})]
 expect(moveStep(a,0,-1)[1].arguments.project).toBe('$1')
 expect(()=>moveStep(a,1,2)).toThrow();expect(()=>moveStep(a,1,-1)).toThrow()
 })
 it('绑定项目不能跨范围创建',async()=>{
 const p=row('project','one'),q=row('project','two')
 await expect(prepare([call('record_create',{kind:'task',title:'t',project:q.id,projectRev:1})],[p,q],p)).rejects.toThrow()
 })
 it('可定位唯一选句并检查来源过期',async()=>{
 const db=[{...note,body:'第一段\n第二段'}]
 const b=await prepare([call('record_replace',{...ref(note.id,1),quote:'第一段',body:'修订'})],db)
 expect(b.changes[0].body).toBe('修订\n第二段')
 expect(()=>valid(b,[{...note,rev:2}])).toThrow()
 })
 it('从 CSV 映射、质控、冻结、写笔记、反查贡献行',async()=>{
 const x={...note,files:[{name:'x.csv',hash:'0'.repeat(64),size:120}]}
 const b=await prepare([call('analysis_configure',{...ref(x.id,1),valueColumn:'value',unitColumn:'id',groupColumn:'group',design:'paired',unit:'分',test:'比较'}),call('analysis_review',ref('$1')),call('analysis_run',ref('$1')),call('analysis_report',ref('$3')),call('analysis_rows',{...ref('$3'),identifier:'001'})],[x],undefined,undefined,undefined,async()=>bytes(csv))
 const [lab,run,report]=b.changes
 expect(lab.lab.plan.test).toBe(true);expect(run.analysisId).toBe(lab.id)
 expect(run.origin.rev).toBe(1);expect(report.origin).toMatchObject({rev:1,id:run.id})
 expect(report.body).toContain('95% CI');expect(b.steps[4].result.points[0].lines).toEqual([2])
 })
 it('选句引用保留 PDF 页码摘要',async()=>{
 const r={...row('reference','文章'),files:[{name:'article.pdf',size:4,hash:'abc'}],annotations:[{hash:'abc',page:8,quote:'讨论'}]}
 const b=await prepare([call('reference_quote',{...ref(note.id,1),source:r.id,sourceRev:1,quote:'讨论'})],[note,r])
 expect(b.changes[0].evidence[0]).toMatchObject({page:8,hash:'abc',rev:1})
 })
})
describe('与 SciPy 交叉核对的数值',()=>{
 it('仅纳入完整配对并保留单侧分母',()=>{
 const r=calc(csv),c=r.comparison!
 if(!('result'in c))throw Error(c.blocked)
 expect(c.result.p).toBeCloseTo(.09172111331157187,10)
 expect(c.result.delta).toBe(3);expect(c.result.df).toBe(3)
 expect(c.result.omitted).toBe(1);expect(c.result.lines).toHaveLength(8);expect(r.used).toBe(9)
 expect(exportSummary(r,plan,'unit')).toContain('双侧 p')
 })
 it('Welch 检验允许不等样本量与方差',()=>{
 const s=csv.replace(/\n00(\d),B/g,'\n10$1,B'),c=calc(s,{design:'independent'}).comparison!
 if(!('result'in c))throw Error(c.blocked)
 expect(c.result.p).toBeCloseTo(.43242664631393635,10);expect(c.result.df).toBeCloseTo(4.38267381979238,9)
 expect(c.result.t).toBeCloseTo(.8637831311169816,9)
 })
 it('拒绝组间 ID 交叠、未知设计、完整配对不足和零标准误',()=>{
 for(const c of [calc(csv,{design:'independent'}),calc(csv,{design:'unknown'}),calc('i,g,v\n1,A,1\n1,B,2'),calc('i,g,v\n1,A,1\n1,B,1\n2,A,1\n2,B,1')])expect(c.comparison).toHaveProperty('blocked')
 })
 it('批次完全混杂暂停比较',()=>{
 const r=calc(csv.split('\n').map(line=>line+','+line.split(',')[1]+'batch').join('\n'),{batch:3})
 expect(r.comparison).toMatchObject({blocked:expect.stringContaining('混杂')})
 })
 it('同一单位组内重复先取均值，原行仍可追溯',()=>{
 const r=calc(csv+'\n001,A,3\n001,A,-1').comparison!
 if(!('result'in r))throw Error(r.blocked)
 expect(r.result.nA).toBe(4);expect(r.result.delta).toBe(3);expect(r.result.lines).toHaveLength(10)
 })
 it('分布尾概率边界',()=>{expect(twoTail(1,1)).toBeCloseTo(.5,10);expect(twoTail(0,1)).toBe(1);expect(twoTail(-2,19999)).toBeCloseTo(.045514,5)})
})
describe('定时与事件检查',()=>{
 const d=new Date(2026,1,4,10,0),j:Trigger={id:'j',left:4,scope:'',at:'09:30',when:'每天',auto:true,enabled:true,last:'',query:'列出待办'}
 it('每日触发后合并，查看后次日继续',async()=>{
 const r=await evaluate(j,[],new AbortController().signal,d)
 expect(r.outcome?.state).toBe('完成');expect(r.left).toBe(3);expect(due(r,[],d)).toBe(false)
 r.outcome!.seen=true;expect(next(r,[],d)).toContain('明天')
 expect(due(r,[],new Date(2026,1,5,11))).toBe(true)
 })
 it('自动化只生成待批准变更',async()=>{
 const db:Item[]=[]
 const out=await evaluate({...j,query:'新建记录 每日汇总'},db,new AbortController().signal,d)
 expect(out.outcome?.state).toBe('待批准');expect(db).toHaveLength(0)
 expect(out.outcome?.calls?.length).toBe(1)
 })
 it('规则作用域、停用、限次和送测收件',()=>{
 const delivery={...row('delivery','资料'),projectId:'p',plan:{receipts:[{full:true}]}}
 const a={...j,when:'送测到件',scope:'p'}
 expect(stamp(a,[delivery])).toContain(delivery.id);expect(stamp({...a,scope:'q'},[delivery])).toBe('')
 expect(due({...a,left:0},[delivery])).toBe(false);expect(due({...a,enabled:false},[delivery])).toBe(false)
 })
})
describe('协议中断',()=>{
 it('Anthropic 达长度上限不执行',()=>{
 const s=new Stream();s.push('data: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}\ndata: {"type":"message_stop"}\n')
 expect(()=>s.finish()).toThrow()
 })
 it('Gemini 续传保持函数签名',()=>{
 const s=new Stream();s.push(JSON.stringify({candidates:[{content:{parts:[{thoughtSignature:'abc',functionCall:{name:'workspace_overview',args:{}}}]},finishReason:'STOP'}]}))
 expect(continuation(s.finish(),'Gemini',['{}'])[0]).toMatchObject({parts:[{thoughtSignature:'abc'}]})
 })
})
