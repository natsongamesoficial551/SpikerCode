const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {initialize,resolvePaths,environment}=require('../runtime/paths.cjs');
const {adaptVeniceProviders}=require('../runtime/providers.cjs');
const jsonc=require('../runtime/node_modules/jsonc-parser');
const root=path.resolve(__dirname,'..'),fixture=fs.mkdtempSync(path.join(os.tmpdir(),'spiker-venice-smoke-'));
const legacy=process.argv.includes('--legacy');
const p=initialize(resolvePaths({install:root,profile:path.join(fixture,'profile'),config:path.join(fixture,'config'),home:fixture}));
const sentinel=path.join(fixture,'sentinel.txt');fs.writeFileSync(sentinel,'VENICE_FIXTURE_CONTENT');
let child,port,primaryCalls=0,sawReplay=false,mockError;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const mock=http.createServer(async(req,res)=>{
 try{
  assert.equal(req.headers.authorization,'Bearer smoke-only-key');assert.equal(req.url,'/v1/chat/completions');
  const chunks=[];for await(const c of req)chunks.push(c);const body=JSON.parse(Buffer.concat(chunks));
  assert.equal(body.max_tokens,undefined);assert.equal(body.venice_parameters.include_venice_system_prompt,false);
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const frame=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({id:'venice-smoke',object:'chat.completion.chunk',model:body.model,choices:[{index:0,delta,finish_reason}]})+'\n\n');
  const tools=body.tools||[];
  if(!tools.length){frame({role:'assistant',content:'Fixture title'});frame({},'stop');res.end('data: [DONE]\n\n');return;}
  primaryCalls++;
  if(primaryCalls===1){
   const read=tools.find(t=>/^read$/i.test(t.function?.name));assert.ok(read,'Read tool missing');
   const props=read.function.parameters.properties;const field=['filePath','path','file_path'].find(key=>Object.hasOwn(props,key));assert.ok(field,'Read path field missing');
   frame({role:'assistant',reasoning_content:'__ENCRYPTED_REASONING__fixture-private-reasoning'});
   frame({tool_calls:[{index:0,id:'call_venice_fixture',type:'function',function:{name:read.function.name,arguments:JSON.stringify({[field]:sentinel})}}]});frame({},'tool_calls');
  }else{
   assert.equal(primaryCalls,2,'Unexpected model retry');
   const assistant=body.messages.find(m=>m.role==='assistant'&&m.tool_calls?.some(c=>c.id==='call_venice_fixture'));
   assert.ok(assistant,'Tool call history missing');assert.equal(assistant.reasoning_content,'__ENCRYPTED_REASONING__fixture-private-reasoning');
   const tool=body.messages.find(m=>m.role==='tool'&&m.tool_call_id==='call_venice_fixture');
   assert.ok(tool&&JSON.stringify(tool.content).includes('VENICE_FIXTURE_CONTENT'),'Tool result missing');sawReplay=true;
   frame({role:'assistant',content:'VENICE_TOOL_ROUNDTRIP_OK'});frame({},'stop');
  }
  res.end('data: [DONE]\n\n');
 }catch(error){mockError=error;if(!res.headersSent)res.writeHead(500);res.end();}
});
(async()=>{
 await new Promise(r=>mock.listen(0,'127.0.0.1',r));const probe=http.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));port=probe.address().port;await new Promise(r=>probe.close(r));
 const config=path.join(p.config,'opencode.jsonc');
 const section=legacy?'provider':'providers',adapter=legacy?'npm':'package',settings=legacy?'options':'settings';
 fs.writeFileSync(config,'// EXISTING_CUSTOMER_CONFIG\n'+JSON.stringify({[section]:{customer:{name:'Customer',[adapter]:legacy?'@ai-sdk/openai-compatible':'@opencode/ai/providers/openai-compatible',[settings]:{baseURL:'https://spikergateway-notebook.borgesnatan09.workers.dev/v1',apiKey:'smoke-only-key'},models:{'venice-fixture':{name:'Fixture'}}}},model:'customer/venice-fixture'}));
 assert.deepEqual(adaptVeniceProviders(p.config),{changed:['opencode.jsonc']});
 let text=fs.readFileSync(config,'utf8');assert.match(text,/EXISTING_CUSTOMER_CONFIG/);
 const entry=jsonc.parse(text)[section].customer;assert.equal(entry[adapter],'@opencode/ai/providers/venice');
 text=jsonc.applyEdits(text,jsonc.modify(text,[section,'customer',settings,'baseURL'],'http://127.0.0.1:'+mock.address().port+'/v1',{}));fs.writeFileSync(config,text);
 child=spawn(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(root,'build/payload/electron/resources/opencode-cli.exe'),['serve','--hostname','127.0.0.1','--port',String(port)],{env:{...environment(p),OPENCODE_PASSWORD:'venice-local-only'},cwd:fixture,windowsHide:true,stdio:'ignore'});
 const headers={Authorization:'Basic '+Buffer.from('opencode:venice-local-only').toString('base64'),'Content-Type':'application/json'};
 async function api(route,body){const res=await fetch('http://127.0.0.1:'+port+route,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error(route+' HTTP '+res.status);return res.json();}
 let ready=false;for(let i=0;i<100;i++){try{await api('/api/provider');ready=true;break;}catch{}if(child.exitCode!==null)throw Error('CLI exited '+child.exitCode);await sleep(200);}assert.ok(ready,'CLI startup timeout');
 const session=await api('/api/session',{title:'Isolated Venice tool test',location:{directory:fixture},model:{providerID:'customer',id:'venice-fixture'},permissions:[{action:'*',resource:'*',effect:'allow'}]});
 await api('/api/session/'+session.data.id+'/prompt',{text:'Read sentinel.txt and report the result.'});
 let transcript;
 for(let i=0;i<180;i++){if(mockError)throw mockError;transcript=JSON.stringify(await api('/api/session/'+session.data.id+'/message'));if(transcript.includes('VENICE_TOOL_ROUNDTRIP_OK'))break;await sleep(200);}
 if(mockError)throw mockError;
 assert.ok(transcript.includes('VENICE_TOOL_ROUNDTRIP_OK'),'Final reply missing');assert.ok(sawReplay);assert.equal(primaryCalls,2);
 console.log(JSON.stringify({passed:true,legacy,nativeVeniceLoaded:true,existingProviderIDPreserved:true,toolsExecutedInFixture:true,toolHistoryAndReasoningReplayed:true,primaryCalls,fixture}));
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{
 if(child&&child.exitCode===null){const exit=once(child,'exit');child.kill();await exit;}mock.closeAllConnections();mock.close();
});
