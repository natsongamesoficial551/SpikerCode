import './spiker-env.js';
import { ipcMain } from 'electron';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url);
const root=globalThis.spikerPaths.install;
const network=require(path.join(root,'runtime','network.cjs'));
const providers=require(path.join(root,'runtime','providers.cjs'));
const createSettings=require(path.join(root,'runtime','agents-settings.cjs'));
const paths=globalThis.spikerPaths;
const profile=paths.config;
const settings = createSettings(profile);
const read = settings.read;
function check(event) {
  const url = event.senderFrame?.url || '';
  if (!url.startsWith('oc://renderer/')) throw new Error('Origem não autorizada.');
}
async function api(route, method='GET', body) {
  const cfg = JSON.parse(fs.readFileSync(paths.service, 'utf8'));
  const auth = Buffer.from('opencode:'+cfg.password).toString('base64');
  const response = await fetch('http://127.0.0.1:'+(cfg.port||3086)+route, {
    method, signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Basic '+auth, 'Content-Type':'application/json'},
    ...(body === undefined ? {} : {body:JSON.stringify(body)})
  });
  if (!response.ok) throw new Error('O serviço retornou HTTP '+response.status+'.');
  return response.status === 204 ? null : response.json();
}
ipcMain.handle('spiker:get', event => {check(event); return read();});
ipcMain.handle('spiker:save', async (event, value) => {
  check(event);
  const next = settings.save(value);
  try { await api('/api/location/reload','POST'); }
  catch { return {...next, reloadPending:true}; }
  return next;
});
ipcMain.handle('spiker:warp', async event => {
  check(event);
  return network.status();
});
ipcMain.handle('spiker:rotate', async event => {
  check(event);
  return network.rotate();
});
ipcMain.handle('spiker:system',async event=>{check(event);return network.useSystem();});
ipcMain.handle('spiker:detect-models',async(event,value)=>{check(event);return providers.detectModels(value);});
ipcMain.handle('spiker:save-provider',async(event,value)=>{
  check(event);
  const saved=providers.saveProvider(paths.config,value);
  try{await api('/api/location/reload','POST');return {...saved,reloadPending:false};}
  catch{return {...saved,reloadPending:true};}
});
ipcMain.handle('spiker:improve', async (event,text) => {
  check(event);
  if(typeof text!=='string'||!text.trim()||text.length>20000) throw new Error('Digite um prompt de até 20 mil caracteres.');
  let id;
  try {
    const created=await api('/api/session','POST',{title:'SpikerCode · Melhorar prompt',permissions:[{action:'*',resource:'*',effect:'deny'}]});
    id=created.data.id;
    await api(`/api/session/${id}/prompt`,'POST',{text:'Reescreva o pedido abaixo como um prompt claro, específico e organizado. Preserve a intenção, o idioma e todos os requisitos. Não invente detalhes. Não execute o pedido nem use ferramentas. Retorne somente o prompt reescrito, sem introdução e sem cercas de código.\n\nPEDIDO ORIGINAL:\n'+text});
    const deadline=Date.now()+60000;
    while(Date.now()<deadline){
      await new Promise(r=>setTimeout(r,700));
      const result=await api(`/api/session/${id}/message?type=assistant&order=desc&limit=10`);
      const message=result.data.find(m=>m.type==='assistant');
      if(message?.error) throw new Error('O modelo não conseguiu melhorar o prompt. Confira o provedor conectado.');
      if(message?.time?.completed){
        const answer=message.content.filter(c=>c.type==='text').map(c=>c.text).join('\n').trim();
        if(!answer) throw new Error('O modelo retornou uma resposta vazia.');
        return {text:answer,mode:'ai'};
      }
    }
    throw new Error('Tempo limite ao melhorar.');
  } catch {
    return {mode:'local',text:'Objetivo\n'+text.trim()+'\n\nCritérios para a resposta\n- Preserve todos os requisitos e restrições do pedido.\n- Explicite suposições quando faltar contexto, sem inventar detalhes.\n- Apresente uma solução objetiva e verificável.\n- Informe como validar o resultado e diferencie verificações executadas de sugestões.'};
  } finally {
    if(id) await api(`/api/session/${id}`,'DELETE').catch(()=>{});
  }
});
