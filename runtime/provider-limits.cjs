const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const MAX_DATE=8640000000000000;
function retryAfter(value,now=Date.now()){
 if(typeof value!=='string'||!value.trim())return undefined;
 const text=value.trim();
 if(/^\d+(?:\.\d+)?$/.test(text)){
  const ms=Number(text)*1000;
  return Number.isFinite(ms)?Math.min(ms,MAX_DATE-now):undefined;
 }
 if(/^[+-]?\d+(?:\.\d+)?$/.test(text))return undefined;
 const date=Date.parse(text);return Number.isFinite(date)?Math.max(0,date-now):undefined;
}
function isLimit(error){return !!error&&(error.status===429||error.status===402||/^provider\.(?:rate-limit|free-limit|quota|budget|[\w-]+-limit)$/.test(error.type||''));}
function defaultFile(){return process.env.SPIKERCODE_LIMITS_FILE||path.join(process.env.SPIKERCODE_PROFILE_ROOT||path.join(process.env.APPDATA||path.join(os.homedir(),'AppData','Roaming'),'ai.spikercode.desktop'),'state','provider-limits.json');}
function createGuard({file=defaultFile(),now=Date.now}={}){
 function read(){
  try{
   const data=JSON.parse(fs.readFileSync(file,'utf8'));
   if(data.version!==1||!Array.isArray(data.providers)||data.providers.length>5000||data.providers.some(item=>!item||typeof item.providerID!=='string'||!Number.isFinite(item.until)||!Number.isFinite(item.observedAt)))throw Error();
   return data.providers;
  }catch(error){if(error.code==='ENOENT')return [];throw Error('Não foi possível ler o estado de espera dos provedores.');}
 }
 function write(records){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temporary=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(temporary,JSON.stringify({version:1,providers:records},null,2),{mode:0o600});fs.renameSync(temporary,file);
 }
 function current(providerID){return read().find(item=>item.providerID===providerID);}
 function message(item){
  if(item.known)return 'Provedor em espera até '+new Date(item.until).toLocaleString('pt-BR')+'. Aguarde ou escolha outro provedor configurado.';
  return 'O provedor atingiu um limite sem informar o prazo de liberação. Tentativas automáticas foram interrompidas.';
 }
 function record(input,{kind='rate-limit',delay,authoritative=false}={}){
  const providerID=input.model?.providerID;
  if(typeof providerID!=='string'||!providerID||providerID.length>512)return;
  const records=read().filter(item=>item.until>now()-86400000);
  const previous=records.find(item=>item.providerID===providerID);
  const known=Number.isFinite(delay)&&delay>=0;
  // Only a new server response or previously unavailable retry metadata may extend the deadline.
  if(previous&&previous.until>now()){
   if(known&&(authoritative||!previous.known)){
    const updated={...previous,known:true,until:Math.min(MAX_DATE,Math.max(previous.until,now()+delay))};
    write(records.map(item=>item.providerID===providerID?updated:item));return updated;
   }
   return previous;
  }
  const entry={providerID,modelID:input.model.id,sessionID:input.sessionID,kind,known,until:Math.min(MAX_DATE,now()+Math.max(1000,known?delay:60000)),observedAt:now()};
  const next=records.filter(item=>item.providerID!==providerID);
  if(next.length>=5000)throw Error('Há provedores demais no registro de espera.');
  next.push(entry);write(next);return entry;
 }
 function before(input){
  resolve(input);
 }
 function resolve(input){
  const entry=current(input.model?.providerID);
  if(entry&&entry.until>now())throw Error(message(entry));
 }
 function after(input){
  if(input.response.status===429||input.response.status===402){
   record(input,{kind:input.response.status===429?'rate-limit':'quota',delay:retryAfter(input.response.headers.get('retry-after'),now()),authoritative:true});
  }else if(input.response.ok){
   const records=read();
   if(records.some(item=>item.providerID===input.model?.providerID&&item.until<=now()))write(records.filter(item=>item.providerID!==input.model.providerID||item.until>now()));
  }
 }
 function retry(input){
  if(!isLimit(input.error))return;
  record(input,{kind:input.error.type==='provider.rate-limit'?'rate-limit':'quota',delay:input.error.retryAfterMs});
  input.decision={retry:false};
 }
 function status(){return read().filter(item=>item.until>now()-86400000).map(item=>({...item,active:item.until>now(),retryAt:item.known?item.until:null}));}
 return {before,resolve,after,retry,status,current};
}
module.exports={createGuard,retryAfter,isLimit,defaultFile};
