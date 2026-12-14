const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {initialize,resolvePaths,environment}=require('../runtime/paths.cjs');
const {detectModels,saveProvider}=require('../runtime/providers.cjs');
const root=path.resolve(__dirname,'..');
const cli=process.argv[2]||path.join(root,'build','payload','electron','resources','opencode-cli.exe');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'spiker-custom-smoke-'));
const mock=http.createServer(async(req,res)=>{
 if(req.headers.authorization!=='Bearer smoke-only-key'){res.writeHead(401);return res.end();}
 if(req.url==='/v1/models')return res.end(JSON.stringify({data:[{id:'smoke-model'}]}));
 if(req.url!=='/v1/chat/completions'){res.writeHead(404);return res.end();}
 for await(const chunk of req){}
 res.writeHead(200,{'Content-Type':'text/event-stream'});
 const frame=(delta,finish_reason)=>({id:'custom-smoke',object:'chat.completion.chunk',created:1,model:'smoke-model',choices:[{index:0,delta,finish_reason}]});
 res.write('data: '+JSON.stringify(frame({role:'assistant',content:'CUSTOM_PROVIDER_OK'},null))+'\n\n');
 res.write('data: '+JSON.stringify(frame({},'stop'))+'\n\n');res.end('data: [DONE]\n\n');
});
let child;
(async()=>{
 await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));
 const probe=http.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const paths=initialize(resolvePaths({install:root,profile:path.join(fixture,'profile'),config:path.join(fixture,'config'),home:fixture}));
 fs.writeFileSync(path.join(paths.config,'opencode.jsonc'),'// PRESERVED_COMMENT\n{"provider":{"legacy-test":{"npm":"@ai-sdk/openai-compatible","options":{"baseURL":"http://127.0.0.1:9/v1","apiKey":"dummy"},"models":{"legacy-model":{"name":"Legacy"}}}}}\n');
 const input={name:'Smoke custom provider',baseURL:'http://127.0.0.1:'+mock.address().port+'/v1',apiKey:'smoke-only-key'};
 const detected=await detectModels(input);const saved=saveProvider(paths.config,{...input,models:detected.models});
 const env={...environment(paths),OPENCODE_PASSWORD:'smoke-local-password',OPENCODE_DISABLE_AUTOUPDATE:'true'};
 child=spawn(cli,['serve','--hostname','127.0.0.1','--port',String(port)],{env,cwd:fixture,windowsHide:true,stdio:'ignore'});
 const headers={Authorization:'Basic '+Buffer.from('opencode:smoke-local-password').toString('base64'),'Content-Type':'application/json'};
 async function api(route,method='GET',body){const res=await fetch('http://127.0.0.1:'+port+route,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error(route+' HTTP '+res.status);return res.json();}
 let catalog;
 for(let i=0;i<80;i++){
  try{catalog=await api('/api/provider');if(catalog.data.some(item=>item.id===saved.id))break;}catch{}
  if(child.exitCode!==null)throw Error('CLI encerrou: '+child.exitCode);
  await sleep(300);
 }
 assert.ok(catalog?.data.some(item=>item.id===saved.id),'Provedor customizado ausente');
 assert.ok(catalog.data.some(item=>item.id==='legacy-test'),'Provedor legado ausente');
 const models=await api('/api/model');assert.ok(models.data.some(item=>item.providerID===saved.id&&item.id==='smoke-model'),'Modelo ausente');
 const session=await api('/api/session','POST',{title:'Isolated custom provider smoke',location:{directory:fixture},model:{providerID:saved.id,id:'smoke-model'},permissions:[{action:'*',resource:'*',effect:'deny'}]});
 await api('/api/session/'+session.data.id+'/prompt','POST',{text:'Responda OK sem ferramentas.'});
 let messages;
 for(let i=0;i<80;i++){messages=await api('/api/session/'+session.data.id+'/message');if(JSON.stringify(messages).includes('CUSTOM_PROVIDER_OK'))break;await sleep(300);}
 assert.ok(JSON.stringify(messages).includes('CUSTOM_PROVIDER_OK'),'O provedor não respondeu à mensagem de teste');
 assert.match(fs.readFileSync(path.join(paths.config,'opencode.jsonc'),'utf8'),/PRESERVED_COMMENT/);
 console.log(JSON.stringify({passed:true,detectedModel:true,customProviderInCatalog:true,legacyProviderPreserved:true,modelSelectable:true,chatReplyReceived:true,isolatedProfile:true}));
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{
 if(child&&child.exitCode===null){const exit=once(child,'exit');child.kill();await exit;}
 mock.closeAllConnections();mock.close();
});
