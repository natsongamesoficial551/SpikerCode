const fs=require('node:fs');
const path=require('node:path');
const {execFile}=require('node:child_process');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function executable(){
 const file=path.join(process.env.ProgramW6432||process.env.ProgramFiles||'C:\\Program Files','Cloudflare','Cloudflare WARP','warp-cli.exe');
 if(!fs.existsSync(file))throw Error('Cloudflare WARP não está instalado. Execute novamente o instalador do SpikerCode.');
 return file;
}
function run(args){
 return new Promise((resolve,reject)=>execFile(executable(),['--no-ansi',...args],{windowsHide:true,timeout:15000,maxBuffer:256000},(error,stdout,stderr)=>{
  if(error)return reject(Error((stderr||stdout||error.message).trim()));
  resolve(stdout.trim());
 }));
}
function createController({command=run,sleep=delay,request=fetch,now=Date.now}={}){
 let pending;
 async function status(){
  try{
   const message=await command(['status']);
   const connected=/Status update:\s*Connected\b/i.test(message);
   return {Mode:'warp',Connected:connected,Busy:!!pending,Address:'',Message:message};
  }catch(error){return {Mode:'warp',Connected:false,Busy:!!pending,Address:'',Message:error.message};}
 }
 async function trace(){
  const response=await request('https://www.cloudflare.com/cdn-cgi/trace',{signal:AbortSignal.timeout(8000),cache:'no-store'});
  if(!response.ok)throw Error('Falha ao verificar o túnel WARP: HTTP '+response.status);
  const fields=Object.fromEntries((await response.text()).trim().split(/\r?\n/).map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];}));
  if(!['on','plus'].includes(fields.warp)||!fields.ip)throw Error('A conexão ainda não está passando pelo WARP.');
  return fields.ip;
 }
 async function reconnect(){
  // Preserve registration, account and license while reconnecting the existing tunnel.
  const previous=await trace().catch(()=>'');
  await command(['disconnect']);
  let failure;
  try{
   const deadline=now()+10000;
   while(/Status update:\s*Connected\b/i.test(await command(['status']))){
    if(now()>=deadline)throw Error('O WARP não confirmou a desconexão.');
    await sleep(300);
   }
  }catch(error){failure=error;}
  // Restore the connection even if checking the disconnected state failed.
  await command(['connect']);
  const deadline=now()+45000;
  let lastError;
  while(now()<deadline){
   try{
    const current=await status();
    if(current.Connected){
     const address=await trace();
     return {...current,Busy:false,Address:address,PreviousAddress:previous,Changed:!!previous&&address!==previous,Message:failure?'WARP reconectado. '+failure.message:previous===address?'WARP reconectado; o IP permaneceu igual.':'WARP reconectado e túnel verificado.'};
    }
    lastError=Error(current.Message);
   }catch(error){lastError=error;}
   await sleep(1000);
  }
  throw Error('Não foi possível verificar a reconexão WARP. '+(lastError?.message||''));
 }
 function rotate(){
  if(!pending)pending=reconnect().finally(()=>{pending=undefined;});
  return pending;
 }
 return {status,rotate};
}
module.exports={...createController(),createController};
