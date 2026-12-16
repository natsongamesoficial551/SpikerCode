const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const jsonc=require('jsonc-parser');
const COMPATIBLE='@opencode/ai/providers/openai-compatible';
const VENICE='@opencode/ai/providers/venice';
function providerPackage(baseURL){
 try{
  const url=new URL(baseURL);
  if(url.protocol!=='https:'||url.username||url.password||url.port)return COMPATIBLE;
  const pathname=url.pathname.replace(/\/+$/,'');
  if(url.hostname==='api.venice.ai'&&pathname==='/api/v1')return VENICE;
  if(['spikergateway-venice.borgesnatan09.workers.dev','spikergateway-notebook.borgesnatan09.workers.dev'].includes(url.hostname)&&pathname==='/v1')return VENICE;
 }catch{}
 return COMPATIBLE;
}
function connection(value){
 if(!value||typeof value.baseURL!=='string'||value.baseURL.length>2048)throw Error('Informe uma Base URL válida.');
 let url;try{url=new URL(value.baseURL.trim());}catch{throw Error('Informe uma Base URL válida.');}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.hash)throw Error('Use uma URL HTTP ou HTTPS sem credenciais embutidas.');
 url.pathname=url.pathname.replace(/\/+$/,'');
 const apiKey=typeof value.apiKey==='string'?value.apiKey.trim():'';
 if(apiKey.length>32768||/[\r\n]/.test(apiKey))throw Error('API key inválida.');
 return {baseURL:url.href.replace(/\/$/,''),apiKey};
}
function modelIDs(values){
 if(!Array.isArray(values)||values.length>5000)throw Error('Lista de modelos inválida (máximo de 5 mil).');
 const models=[...new Set(values.map(value=>{
  if(typeof value!=='string'||!value.trim()||value.length>512||/[#\x00-\x1f]/.test(value)||['__proto__','constructor','prototype'].includes(value.trim()))throw Error('ID de modelo inválido.');
  return value.trim();
 }))];
 if(!models.length)throw Error('Detecte os modelos ou informe pelo menos um ID.');
 return models;
}
async function detectModels(value,request=fetch){
 const {baseURL,apiKey}=connection(value);
 const endpoint=new URL(baseURL);endpoint.pathname=endpoint.pathname.replace(/\/$/,'')+'/models';
 let response;
 try{response=await request(endpoint,{headers:{Accept:'application/json',...(apiKey?{Authorization:'Bearer '+apiKey}:{})},redirect:'error',signal:AbortSignal.timeout(15000)});}
 catch{throw Error('Não foi possível consultar /models. Confira a Base URL e a conexão.');}
 if(!response.ok)throw Error('A detecção retornou HTTP '+response.status+'. Confira a Base URL e a API key.');
 const chunks=[];let size=0;
 for await(const chunk of response.body){size+=chunk.length;if(size>2*1024*1024)throw Error('A lista de modelos excedeu 2 MB.');chunks.push(chunk);}
 let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('O endpoint /models não retornou JSON válido.');}
 if(!Array.isArray(body.data))throw Error('O endpoint precisa retornar uma lista OpenAI compatível em data[].');
 const models=modelIDs(body.data.map(item=>item?.id));
 return {models,baseURL};
}
function readDocument(file){
 const text=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'{}\n';
 const errors=[];const data=jsonc.parse(text,errors,{allowTrailingComma:true,disallowComments:false});
 if(errors.length||!data||Array.isArray(data)||typeof data!=='object')throw Error('A configuração contém JSON inválido. Corrija '+path.basename(file)+' antes de adicionar provedores.');
 return {text,data};
}
function saveProvider(config,value){
 const {baseURL,apiKey}=connection(value);
 const name=typeof value.name==='string'?value.name.trim():'';
 if(!name||name.length>100)throw Error('Informe um nome de até 100 caracteres.');
 const models=modelIDs(value.models);
 const slug=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'provedor';
 const id='custom-'+slug+'-'+crypto.createHash('sha256').update(name).digest('hex').slice(0,8);
 fs.mkdirSync(config,{recursive:true});
 const files=['opencode.json','opencode.jsonc'].map(name=>path.join(config,name));
 for(const file of files){
  const {data}=readDocument(file);
  if(Object.hasOwn(data.providers||{},id)||Object.hasOwn(data.provider||{},id))throw Error('Já existe um provedor com esse nome. Escolha outro nome.');
 }
 const target=files.filter(file=>fs.existsSync(file)).at(-1)||files[1];
 const {text,data}=readDocument(target);
 if(data.providers!==undefined&&(!data.providers||typeof data.providers!=='object'||Array.isArray(data.providers)))throw Error('O campo providers da configuração é inválido.');
 const secretDirectory=path.join(config,'spikercode-secrets');
 const secretFile=path.join(secretDirectory,id+'.key');
 const provider={name,package:providerPackage(baseURL),settings:{baseURL,...(apiKey?{apiKey:'{file:'+secretFile.replaceAll('\\','/')+'}'}:{})},models:Object.fromEntries(models.map(id=>[id,{name:id}]))};
 const updated=jsonc.applyEdits(text,jsonc.modify(text,['providers',id],provider,{formattingOptions:{insertSpaces:true,tabSize:2,eol:'\n'}}));
 const temporary=target+'.spiker-provider-tmp';
 let secretCreated=false;
 try{
  if(apiKey){fs.mkdirSync(secretDirectory,{recursive:true});fs.writeFileSync(secretFile,apiKey,{encoding:'utf8',mode:0o600,flag:'wx'});secretCreated=true;}
  fs.writeFileSync(temporary,updated,{encoding:'utf8',mode:0o600});fs.renameSync(temporary,target);
 }catch(error){
  if(fs.existsSync(temporary))fs.unlinkSync(temporary);
  if(secretCreated)fs.unlinkSync(secretFile);
  throw error;
 }
 return {id,name,models:models.length};
}
function adaptVeniceProviders(config){
 const changed=[];
 for(const name of ['opencode.json','opencode.jsonc']){
  const file=path.join(config,name);
  if(!fs.existsSync(file))continue;
  let document;try{document=readDocument(file);}catch{continue;}
  const {text,data}=document;
  let updated=text;
  for(const [section,adapter,settings]of [['providers','package','settings'],['provider','npm','options']]){
   const entries=data[section];
   if(!entries||typeof entries!=='object'||Array.isArray(entries))continue;
   for(const [id,entry]of Object.entries(entries)){
    if(!entry||typeof entry!=='object'||Array.isArray(entry))continue;
    if(![COMPATIBLE,'@ai-sdk/openai-compatible'].includes(entry[adapter]))continue;
    if(providerPackage(entry[settings]?.baseURL||entry.api)!==VENICE)continue;
    updated=jsonc.applyEdits(updated,jsonc.modify(updated,[section,id,adapter],VENICE,{formattingOptions:{insertSpaces:true,tabSize:2,eol:'\n'}}));
   }
  }
  if(updated===text)continue;
  const backupDirectory=path.join(config,'migration-backups','venice-provider');
  fs.mkdirSync(backupDirectory,{recursive:true});
  const digest=crypto.createHash('sha256').update(text).digest('hex');
  const backup=path.join(backupDirectory,digest+'-'+name);
  if(!fs.existsSync(backup))fs.writeFileSync(backup,text,{encoding:'utf8',mode:0o600,flag:'wx'});
  const temporary=file+'.'+crypto.randomBytes(8).toString('hex')+'.spiker-provider-tmp';
  try{
   fs.writeFileSync(temporary,updated,{encoding:'utf8',mode:0o600,flag:'wx'});
   if(fs.readFileSync(file,'utf8')!==text)throw Error('A configuração mudou durante a adaptação Venice. Tente abrir novamente.');
   fs.renameSync(temporary,file);changed.push(name);
  }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
 }
 return {changed};
}
module.exports={connection,modelIDs,detectModels,saveProvider,providerPackage,adaptVeniceProviders};
