from native2 import *
calls=[]
class Local(http.server.BaseHTTPRequestHandler):
 def do_POST(self):
  data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
  proto=self.path[1:].split('?')[0]
  if proto=='Gemini':
   assert self.path=='/Gemini' and len(data['tools'][0]['functionDeclarations'])==77
   turns=data['contents']
  else:
   assert data['stream'] and len(data['tools'])==77
   turns=data['input' if proto=='Responses' else 'messages']
  print('request',proto,len(turns))
  first=len(turns)==1
  if not first:
   if proto=='Gemini':
    assert turns[-2]['parts'][0]['thoughtSignature']=='signature' and turns[-1]['parts'][0]['functionResponse']['name']=='workspace_overview'
   elif proto=='Responses':assert turns[-1]['call_id']==turns[-2]['call_id']=='seq1' and turns[-1]['type']=='function_call_output'
   elif proto=='Anthropic':assert turns[-1]['content'][0]['tool_use_id']==turns[-2]['content'][0]['id']=='seq1'
   else:
    assert turns[-1]['role']=='tool'
    assert turns[-2]['tool_calls'][0]['function']['name']=='workspace_overview'
    if proto=='Chat':assert turns[-1]['tool_call_id']=='seq1'
  calls.append((proto,len(turns)))
  action='workspace_overview' if first else 'record_create'
  args={} if first else {'kind':'task','title':'跟进文献 '+proto}
  self.send_response(200);self.send_header('Content-Type','text/event-stream' if proto=='Chat' else 'application/x-ndjson');self.end_headers()
  if proto=='Chat':
   def frame(delta,reason=None):return 'data: '+json.dumps({'choices':[{'delta':delta,'finish_reason':reason}]},ensure_ascii=False)+'\n\n'
   raw=json.dumps(args,ensure_ascii=False)
   text=frame({'content':'整理'})+frame({'tool_calls':[{'index':0,'id':'seq1','function':{'name':action,'arguments':raw[:1]}}]})+frame({'tool_calls':[{'index':0,'function':{'arguments':raw[1:]}}]},'tool_calls')+'data: [DONE]\n\n'
  elif proto in ['Responses','Gemini','Anthropic']:
   raw=json.dumps(args,ensure_ascii=False)
   if proto=='Responses':parts=[dict(type='response.output_item.added',output_index=0,item=dict(type='function_call',call_id='seq1',name=action,arguments='')),dict(type='response.function_call_arguments.delta',output_index=0,delta=raw[:1]),dict(type='response.function_call_arguments.delta',output_index=0,delta=raw[1:]),dict(type='response.completed')]
   elif proto=='Anthropic':parts=[dict(type='content_block_start',index=0,content_block=dict(type='tool_use',id='seq1',name=action,input={})),dict(type='content_block_delta',index=0,delta=dict(type='input_json_delta',partial_json=raw)),dict(type='message_stop')]
   else:parts=[dict(candidates=[dict(content=dict(parts=[dict(text='结果'),dict(functionCall=dict(name=action,args=args),thoughtSignature='signature')]),finishReason='STOP')])]
   text=''.join('data: '+json.dumps(obj,ensure_ascii=False)+'\n\n' for obj in parts)
  else:text=json.dumps({'message' :{'tool_calls':[{'function':{'name':action,'arguments':args}}]},'done':False},ensure_ascii=False)+'\n{"done":true}\n'
  b=text.encode()
  for i in range(0,len(b),13):self.wfile.write(b[i:i+13]);self.wfile.flush()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 with session(pw) as p:
  click(p,'新建项目');title(p,'阅读讨论');finish(p,'创建项目')
  p.locator('.projectList button').first.click()
  for i,proto in enumerate(['Chat','Ollama','Responses','Anthropic','Gemini']):
   profile(p,'http://127.0.0.1:'+str(server.server_port)+'/'+proto,proto)
   click(p,'智能工作台');p.get_by_label('任务描述').fill('概述一下并提出建议');click(p,'发送');click(p,'确认发送')
   click(p,'收起工作台');p.wait_for_timeout(200);click(p,'继续工作台')
   click(p,'预览回传')
   assert len(calls)==i*2+1
   shot(p,'follow-'+proto)
   click(p,'确认发送')
   p.locator('.diff3').wait_for()
   assert len(live(p))==i+1
   click(p,'确认执行 · 1')
   p.locator('.desk summary').first.wait_for()
   assert any(x['title']=='跟进文献 '+proto and x.get('projectId') for x in live(p))
   p.keyboard.press('Escape')
   print('PASS paired stream, approved continuation, project write and readback',proto)
server.shutdown()

