const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const {resolvePaths,environment}=require('../runtime/paths.cjs');
const root=path.resolve(__dirname,'..');
const build=path.join(root,'build');
const fixture=fs.readdirSync(build).filter(name=>name.startsWith('migration-smoke-')).map(name=>path.join(build,name)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs)[0];
const payload=path.join(build,'payload');
const p=resolvePaths({install:payload,profile:path.join(fixture,'profile'),config:path.join(fixture,'.config','opencode'),home:fixture});
const cfg=JSON.parse(fs.readFileSync(p.service,'utf8'));
const headers={Authorization:'Basic '+Buffer.from('opencode:'+cfg.password).toString('base64')};
const env={...environment(p),SPIKERCODE_SMOKE_TEST:'1'};
let child;
(async()=>{
 child=spawn(path.join(payload,'electron','SpikerCode.exe'),[],{env,cwd:payload,windowsHide:true,stdio:'ignore'});
 let info;
 for(let i=0;i<150;i++){
  if(child.exitCode!==null)throw Error('Desktop encerrou antes de iniciar o serviço: '+child.exitCode);
  try{const response=await fetch(`http://127.0.0.1:${cfg.port}/api/info`,{headers,signal:AbortSignal.timeout(1000)});if(response.ok){info=await response.json();break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert.equal(info?.version,'2.5.2');
 const sessions=await fetch(`http://127.0.0.1:${cfg.port}/api/session`,{headers}).then(r=>r.json());
 assert.ok(JSON.stringify(sessions).includes('CONVERSA_PRESERVADA'));
 console.log(JSON.stringify({passed:true,desktopStarted:true,serviceVersion:info.version,legacyConversationVisibleViaAPI:true}));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{child?.kill();spawnSync(p.cli,['service','stop'],{env,windowsHide:true,stdio:'ignore'});});
