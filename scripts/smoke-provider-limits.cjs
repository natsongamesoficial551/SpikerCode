const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {initialize,resolvePaths,environment}=require('../runtime/paths.cjs');
const {saveProvider}=require('../runtime/providers.cjs');
const {createGuard}=require('../runtime/provider-limits.cjs');
const root=path.resolve(__dirname,'..'),fixture=fs.mkdtempSync(path.join(os.tmpdir(),'spiker-limits-smoke-'));
const p=initialize(resolvePaths({install:root,profile:path.join(fixture,'profile'),config:path.join(fixture,'config'),home:fixture}));
let limitedCalls=0,quotaCalls=0,otherCalls=0,child,port;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mock=http.createServer(async(req,res)=>{
 for await(const chunk of req){}
 if(req.url==='/limited/v1/chat/completions'){
  limitedCalls++;res.writeHead(429,{'Content-Type':'application/json','Retry-After':'120'});return res.end(JSON.stringify({error:{type:'rate_limit_error',message:'Mock provider rate limit'}}));
 }
 if(req.url==='/quota/v1/chat/completions'){
  quotaCalls++;res.writeHead(402,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:{type:'FreeUsageLimitError',message:'Mock free usage limit reached'}}));
 }
 if(req.url!=='/other/v1/chat/completions'){res.writeHead(404);return res.end();}
 otherCalls++;res.writeHead(200,{'Content-Type':'text/event-stream'});
 const frame=(delta,finish_reason)=>({id:'limit-smoke',object:'chat.completion.chunk',created:1,model:'test-model',choices:[{index:0,delta,finish_reason}]});
 res.write('data: '+JSON.stringify(frame({role:'assistant',content:'LIMIT_RECOVERY_OK'},null))+'\n\n');
 res.write('data: '+JSON.stringify(frame({},'stop'))+'\n\n');res.end('data: [DONE]\n\n');
});
const headers={Authorization:'Basic '+Buffer.from('opencode:limits-smoke-only').toString('base64'),'Content-Type':'application/json'};
async function api(route,method='GET',body){const res=await fetch('http://127.0.0.1:'+port+route,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error(route+' HTTP '+res.status);return res.status===204?null:res.json();}
async function start(){
 child=spawn(path.join(root,'build','payload','electron','resources','opencode-cli.exe'),['serve','--hostname','127.0.0.1','--port',String(port)],{env:{...environment(p),OPENCODE_PASSWORD:'limits-smoke-only'},cwd:fixture,windowsHide:true,stdio:'ignore'});
 for(let i=0;i<80;i++){try{await api('/api/info');return;}catch{}if(child.exitCode!==null)throw Error('CLI encerrou durante o teste.');await sleep(200);}
 throw Error('O serviço não iniciou.');
}
async function stop(){if(child&&child.exitCode===null){const exit=once(child,'exit');child.kill();await exit;}}
async function waitFailure(id){for(let i=0;i<100;i++){const result=await api('/api/session/'+id);if(result.data.outcome==='failed')return;await sleep(100);}throw Error('A sessão não encerrou após o limite.');}
(async()=>{
 await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));
 const probe=http.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const base='http://127.0.0.1:'+mock.address().port;
 const limited=saveProvider(p.config,{name:'Mock limited',baseURL:base+'/limited/v1',apiKey:'test-only',models:['test-model']});
 const other=saveProvider(p.config,{name:'Mock configured other',baseURL:base+'/other/v1',apiKey:'test-only',models:['test-model']});
 const quota=saveProvider(p.config,{name:'Mock quota',baseURL:base+'/quota/v1',apiKey:'test-only',models:['test-model']});
 await start();
 const created=await api('/api/session','POST',{title:'Rate limit smoke',location:{directory:fixture},model:{providerID:limited.id,id:'test-model'},permissions:[{action:'*',resource:'*',effect:'deny'}]});
 const id=created.data.id;
 await api('/api/session/'+id+'/prompt','POST',{text:'Limit test, no tools.'});await waitFailure(id);await sleep(400);
 assert.equal(limitedCalls,1,'O provedor recebeu repetição automática.');
 const guard=createGuard({file:path.join(p.bridgeState,'provider-limits.json')});
 const state=guard.status().find(entry=>entry.providerID===limited.id);assert.ok(state?.known&&state.until>Date.now()+110000,'Retry-After não foi preservado.');
 await stop();await start();
 await api('/api/session/'+id+'/prompt','POST',{text:'Manual retry during cooldown.'});await sleep(700);await waitFailure(id);
 assert.equal(limitedCalls,1,'Uma tentativa durante a espera alcançou o provedor.');
 await api('/api/session/'+id+'/model','POST',{model:{providerID:other.id,id:'test-model'}});await sleep(200);
 assert.equal(otherCalls,0,'A troca de modelo reenviou a conversa sem solicitação.');
 await api('/api/session/'+id+'/prompt','POST',{text:'Explicit retry on the other configured provider.'});
 let replied=false;for(let i=0;i<100;i++){const messages=await api('/api/session/'+id+'/message');if(JSON.stringify(messages).includes('LIMIT_RECOVERY_OK')){replied=true;break;}await sleep(150);}
 assert.ok(replied,'O outro provedor não respondeu ao envio explícito.');assert.equal(limitedCalls,1);
 const exhausted=await api('/api/session','POST',{title:'Quota smoke',location:{directory:fixture},model:{providerID:quota.id,id:'test-model'},permissions:[{action:'*',resource:'*',effect:'deny'}]});
 await api('/api/session/'+exhausted.data.id+'/prompt','POST',{text:'Quota test, no tools.'});await waitFailure(exhausted.data.id);await sleep(300);
 assert.equal(quotaCalls,1);const quotaState=guard.status().find(entry=>entry.providerID===quota.id);assert.ok(quotaState&&quotaState.kind==='quota'&&quotaState.retryAt===null);
 console.log(JSON.stringify({passed:true,limitedUpstreamRequests:limitedCalls,retryAfterRespected:true,cooldownSurvivedRestart:true,manualRetryBlocked:true,modelSwitchDidNotResend:true,otherProviderReply:true,quotaRequests:quotaCalls,unknownQuotaResetNotInvented:true}));
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{await stop();mock.closeAllConnections();mock.close();});
