import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function applyDesktop(app){
 const out=path.join(app,'out');
 let changed=0;
 for(const file of fs.readdirSync(path.join(out,'renderer'),{recursive:true}).filter(file=>/\.(html|js)$/.test(file))){
  const target=path.join(out,'renderer',file);let text=fs.readFileSync(target,'utf8');
  if(file==='index.html')text=text.replace(/\s*<(script|style)\b[^>]*id="(?:tokencode-[^"]*|spikercode-brand)"[^>]*>[\s\S]*?<\/\1>/g,'');
  // Bundled modules are renamed together; public service IDs and URLs stay unchanged.
  text=text.replace(/\bOpenCode\b/g,'SpikerCode').replaceAll('SpikerCode Go','OpenCode Go');
  fs.writeFileSync(target,text);changed++;
 }
 const mainFile=path.join(out,'main','index.js');let main=fs.readFileSync(mainFile,'utf8');
 main=main.replaceAll('prod:`OpenCode`','prod:`SpikerCode`').replaceAll('title:`OpenCode`','title:`SpikerCode`');
 main=main.replaceAll('prod:`ai.opencode.desktop`','prod:`ai.spikercode.desktop`');
 // Existing SpikerCode userData holds drafts and Electron preferences. Preserve it.
 main=main.replace('E.join(g.getPath(`appData`),L)','(process.env.SPIKERCODE_PROFILE_ROOT??E.join(g.getPath(`appData`),L))');
  main=main.replace('show:!o,autoHideMenuBar:!0','show:process.env.SPIKERCODE_SMOKE_TEST===`1`?!1:!o,autoHideMenuBar:!0');
 main="import './spiker-env.js';import './spiker-custom.js';import {registerSpikerUpdates} from './spiker-updates.js';registerSpikerUpdates();"+main;
 fs.writeFileSync(mainFile,main);
 const services=fs.readdirSync(path.join(out,'main')).filter(name=>/^service-.*\.js$/.test(name));
 let servicePatched=false;
 for(const file of services){const p=path.join(out,'main',file);let text=fs.readFileSync(p,'utf8');if(text.includes('`service.json`')){text=text.replaceAll('`service.json`','`service-spikercode.json`');fs.writeFileSync(p,text);servicePatched=true;}}
 if(!servicePatched)throw Error('Adaptador de serviço da versão upstream não reconhecido.');
 // Updates are owned by the signed SpikerCode channel, never the OpenCode feed.
 for(const file of fs.readdirSync(path.join(out,'main')).filter(name=>/^platform-.*\.js$/.test(name))){
  const target=path.join(out,'main',file);let text=fs.readFileSync(target,'utf8');if(!text.includes('autoUpdater'))continue;
  const marker='(function*(t,l){';if(!text.includes(marker))throw Error('Adaptador de atualização upstream não reconhecido.');
  text=text.replace(marker,marker+'return{checkForUpdate:c,stageUpdate:()=>c,installAndRestart:c,setInstallOnQuit:()=>c,isPendingQuitInstall:()=>false};');fs.writeFileSync(target,text);
 }
 fs.cpSync(path.join(repo,'app','main'),path.join(out,'main'),{recursive:true});
 fs.cpSync(path.join(repo,'app','renderer'),path.join(out,'renderer'),{recursive:true});
 const preload=path.join(out,'preload','index.cjs');fs.appendFileSync(preload,'\n'+fs.readFileSync(path.join(repo,'app','preload','spiker-bridge.cjs'),'utf8'));
 const html=path.join(out,'renderer','index.html');let text=fs.readFileSync(html,'utf8');
 text=text.replace('<head>','<head>\n<script>if(!localStorage.getItem("spikercode-theme-initialized")){localStorage.setItem("opencode-color-scheme","dark");localStorage.setItem("spikercode-theme-initialized","1");}</script>\n<link rel="stylesheet" href="./spiker-custom.css">\n<script src="./spiker-custom.js" defer></script>\n<script src="./spiker-providers.js" defer></script>\n<script src="./spiker-limits.js" defer></script>');fs.writeFileSync(html,text);
 const pkg=JSON.parse(fs.readFileSync(path.join(app,'package.json'),'utf8'));Object.assign(pkg,{name:'spikercode-desktop',productName:'SpikerCode',version:JSON.parse(fs.readFileSync(path.join(repo,'app','package.json'),'utf8')).version});fs.writeFileSync(path.join(app,'package.json'),JSON.stringify(pkg,null,2));
 return changed;
}
