const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const {once}=require('node:events');
const {initialize,resolvePaths,environment}=require('../runtime/paths.cjs');
const root=path.resolve(__dirname,'..');
const option=name=>process.argv[process.argv.indexOf(name)+1];
const oldCli=option('--old-cli');
const payload=path.join(root,'build','payload');
const fixture=fs.mkdtempSync(path.join(root,'build','migration-smoke-'));
const profile=path.join(fixture,'profile');
const legacyConfig=path.join(profile,'xdg','config','opencode');
const canonical=path.join(fixture,'.config','opencode');
const project=path.join(fixture,'projeto-do-usuario');
const password=crypto.randomBytes(24).toString('hex');
const headers={Authorization:'Basic '+Buffer.from('opencode:'+password).toString('base64'),'Content-Type':'application/json'};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const s=http.createServer();await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));const p=s.address().port;await new Promise(resolve=>s.close(resolve));return p;}
async function api(port,route,method='GET',body){const response=await fetch(`http://127.0.0.1:${port}${route}`,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error(route+' HTTP '+response.status);return response.json();}
async function ready(port){for(let i=0;i<100;i++){try{return await api(port,'/api/info');}catch{await pause(150);}}throw Error('Serviço não respondeu.');}
async function stop(child){if(!child||child.exitCode!==null)return;const exited=once(child,'exit');child.kill();await exited;}
const mock=http.createServer(async(req,res)=>{let raw='';for await(const chunk of req)raw+=chunk;
 if(req.method==='POST'){res.writeHead(200,{'Content-Type':'text/event-stream'});const frame=(content,finish)=>({id:'migration-test',object:'chat.completion.chunk',created:1,model:'mock',choices:[{index:0,delta:content?{role:'assistant',content}:{},finish_reason:finish}]});res.write('data: '+JSON.stringify(frame('RESPOSTA_PRESERVADA',null))+'\n\n');res.write('data: '+JSON.stringify(frame('', 'stop'))+'\n\n');res.end('data: [DONE]\n\n');}
 else{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:[{id:'mock'}]}));}
});
(async()=>{
 let old;
 fs.mkdirSync(legacyConfig,{recursive:true});fs.mkdirSync(project,{recursive:true});fs.mkdirSync(canonical,{recursive:true});
 const edited=path.join(project,'meu-codigo.js');const source='// arquivo editado pela pessoa\nconst valor=42;\n';fs.writeFileSync(edited,source);
 fs.writeFileSync(path.join(legacyConfig,'AGENTS.md'),'INSTRUCAO_LEGADA_PRESERVADA');
 await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));const mockPort=mock.address().port;
 const config={default_agent:'build',permission:'deny',provider:{migrationmock:{npm:'@ai-sdk/openai-compatible',name:'Mock local',options:{baseURL:`http://127.0.0.1:${mockPort}/v1`,apiKey:'teste-local'},models:{mock:{name:'Mock',limit:{context:16384,output:128}}}}}};
 fs.writeFileSync(path.join(legacyConfig,'opencode.jsonc'),JSON.stringify(config));
 const oldPort=await freePort();const newPort=await freePort();
 const data=path.join(profile,'xdg','data');const database=path.join(data,'opencode','opencode-local.db');fs.mkdirSync(path.dirname(database),{recursive:true});
 const baseEnv={...process.env,XDG_DATA_HOME:data,XDG_STATE_HOME:path.join(profile,'xdg','state'),XDG_CACHE_HOME:path.join(profile,'xdg','cache'),XDG_CONFIG_HOME:path.join(profile,'xdg','config'),OPENCODE_CONFIG_DIR:legacyConfig,OPENCODE_DB:database,OPENCODE_PASSWORD:password,OPENCODE_DISABLE_AUTOUPDATE:'true',HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost,::1',no_proxy:'127.0.0.1,localhost,::1'};
 try{
  old=spawn(oldCli,['serve','--hostname','127.0.0.1','--port',String(oldPort)],{env:baseEnv,cwd:project,windowsHide:true,stdio:'ignore'});
  await ready(oldPort);
  const created=await api(oldPort,'/api/session','POST',{title:'CONVERSA_PRESERVADA',agent:'build',location:{directory:project},model:{providerID:'migrationmock',id:'mock'},permissions:[{action:'*',resource:'*',effect:'deny'}]});const id=created.data.id;
  await api(oldPort,`/api/session/${id}/prompt`,'POST',{text:'MENSAGEM_PRESERVADA. Responda brevemente sem ferramentas.'});
  let messages;
  for(let i=0;i<100;i++){await pause(150);messages=await api(oldPort,`/api/session/${id}/message`);if(messages.data.some(message=>message.type==='assistant'&&message.time?.completed))break;}
  assert.ok(JSON.stringify(messages).includes('RESPOSTA_PRESERVADA'));
  await stop(old);old=undefined;
  const p=initialize(resolvePaths({profile,config:canonical,home:fixture,install:payload}));
  fs.writeFileSync(p.service,JSON.stringify({port:newPort,password}));
  const env={...environment(p),SPIKERCODE_PROFILE_ROOT:profile,SPIKERCODE_CONFIG_ROOT:canonical};
  const launched=spawnSync(process.execPath,[path.join(payload,'runtime','launch-cli.cjs'),'--version'],{env,cwd:project,windowsHide:true,encoding:'utf8',timeout:45000});
  assert.equal(launched.status,0,launched.stderr);assert.match(launched.stdout,/SpikerCode v2\.5\.2/);
  const info=await ready(newPort);assert.equal(info.version,'2.5.2');
  const session=await api(newPort,`/api/session/${id}`);assert.equal(session.data.title,'CONVERSA_PRESERVADA');
  const restored=await api(newPort,`/api/session/${id}/message`);const text=JSON.stringify(restored);
  assert.ok(text.includes('MENSAGEM_PRESERVADA'));assert.ok(text.includes('RESPOSTA_PRESERVADA'));
  assert.equal(fs.readFileSync(edited,'utf8'),source);assert.equal(p.database,database);
  assert.equal(fs.readFileSync(path.join(canonical,'AGENTS.md'),'utf8'),'INSTRUCAO_LEGADA_PRESERVADA');
  spawnSync(p.cli,['service','stop'],{env,windowsHide:true,stdio:'ignore'});
  console.log(JSON.stringify({passed:true,oldVersion:'2.5.1',newVersion:info.version,conversationAndMessagesPreserved:true,editedProjectPreserved:true,sameDatabasePath:true,legacyInstructionsPreserved:true,fixture}));
 }finally{await stop(old);mock.closeAllConnections();mock.close();}
})().catch(error=>{console.error(error);process.exitCode=1;mock.closeAllConnections();mock.close();});
