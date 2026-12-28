const {webkit}=require(process.env.PW_CORE||'playwright-core'),fs=require('fs'),path=require('path'),http=require('http')
const mock=fs.readFileSync("tests/smoke.py","utf8").split('mock="""')[1].split('"""')[0]
const server=http.createServer((req,res)=>{
 const file=path.resolve('dist','.'+(req.url==='/'?'/index.html':req.url))
 if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream'})
 fs.createReadStream(file).pipe(res)
})
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const b=await webkit.launch({timeout:12000})
 try{
 console.log('WebKit',b.version())
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(6500)
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.addInitScript(mock)
 await p.goto("http://127.0.0.1:"+server.address().port,{timeout:10000})
 await p.locator('.work8').waitFor()
 await p.evaluate(()=>{
 let items=['project','dataset','task','reference','meeting','note','event'].map((kind,i)=>({id:'r'+i,kind,projectId:i?'r0':undefined,rev:1,status:'todo',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),title:'随访队列与跨中心研究记录 '+i,body:'临时布局测试'}))
 localStorage.snapshot=JSON.stringify({items,workspaceId:'test',root:'test'})
 })
 await p.reload()
 const click=n=>p.getByRole('button',{name:n,exact:true}).first().click()
 async function verify(n){
  for(const width of [740,900,1024,1280,1440]){
   await p.setViewportSize({width,height:width<1000?620:760})
   await p.waitForTimeout(width===740?380:155)
   const results=await p.evaluate(()=>[...document.querySelectorAll('.shell,.head8,.work8,.entry8,.details8,.aiTop8,.docCommands8,.topbar,.toolbar,.rowTabs,.stage,.listTop,.grid7,.library,.calendar,.overview7,.agenda7,.explore7,.cols7,.ganttTools,.board,.modal,.agentInput,.inner6,.desk,.pref3,.rich6,.bar6,.results7,.t-tabs,.recordLine,.dayLine7,.calendarPane')].filter(el=>el.clientWidth>0&&el.scrollWidth-el.clientWidth>3).map(el=>[el.className,el.clientWidth,el.scrollWidth]))
   if(results.length)errors.push([n,width,results])
  }
  console.log('checked',n)
 }
 await verify("今日")
const nav=n=>p.locator(".rail").getByRole("button",{name:n,exact:true}).first().click()
await p.locator(".projectList8 button").first().click()
await verify("总览")
await click("时间线");await verify("时间线")
for(const n of ["文献","任务","日历","数据","写作"]){
 await nav(n);await verify(n)
}
await click("智能工作台");await p.locator(".desk").waitFor();await verify("助手")
console.log("issues",JSON.stringify(errors));if(errors.length)process.exitCode=1
 }finally{await b.close()}
}
const timer=setTimeout(()=>{console.log('Timed out');process.exit(1)},100000)
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>{clearTimeout(timer);server.close()})
