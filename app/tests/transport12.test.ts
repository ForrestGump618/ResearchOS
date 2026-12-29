import {it,expect,vi,afterEach} from "vitest";
import {transmit} from "../src/agent/protocol";
import * as bridge from "../src/bridge";
vi.mock("@tauri-apps/api/core", () => ({Channel:class {},invoke:vi.fn()}));
const input={endpoint:"http://127.0.0.1",protocol:"Chat",model:"mock",key:"",text:"hello"};
const text=(s:string,finished:boolean)=>'data: '+JSON.stringify({choices:[{delta:{content:s},finish_reason:finished?"stop":null}]})+"\n";
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});
it("通道延迟超过旧等待值时按回执数量排空，不重发",async()=>{
  vi.useFakeTimers();
  const api=vi.spyOn(bridge,"call").mockImplementation(async(_,data:any)=>{
    setTimeout(()=>data.output.onmessage(text("答案",true)),800);
    return 1;
  });
  const run=transmit(input,{},[],()=>{},[]);
  await vi.advanceTimersByTimeAsync(900);
  expect((await run.promise).text).toBe("答案");
  expect(api).toHaveBeenCalledTimes(1);
});
it("同一生成最多恢复一次，第二次断流停止",async()=>{
  const api=vi.spyOn(bridge,"call").mockImplementation(async(_,data:any)=>{
    data.output.onmessage(text("不完整",false));
    return 1;
  });
  await expect(transmit(input,{},[],()=>{},[]).promise).rejects.toThrow(/中断/);
  expect(api).toHaveBeenCalledTimes(2);
});
it("认证失败不触发重试",async()=>{
  const api=vi.spyOn(bridge,"call").mockRejectedValue("HTTP 401");
  await expect(transmit(input,{},[],()=>{},[]).promise).rejects.toBe("HTTP 401");
  expect(api).toHaveBeenCalledTimes(1);
});
it("停止后忽略迟来的响应和重试请求",async()=>{
  let complete!:(n:number)=>void;
  const invoke=vi.spyOn(bridge,"call").mockImplementation((op)=>op==="cancel_agent"?Promise.resolve():new Promise<number>(r=>{complete=r}));
  const retry=vi.fn();
  const run=transmit(input,{},[],()=>{},[],retry);
  run.cancel();
  complete(1);
  await expect(run.promise).rejects.toThrow(/停止/);
  expect(retry).not.toHaveBeenCalled();
  expect(invoke.mock.calls.map(c=>c[0])).toEqual(["stream_agent","cancel_agent"]);
});
