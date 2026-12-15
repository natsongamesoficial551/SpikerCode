const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createGuard,retryAfter}=require('../runtime/provider-limits.cjs');
function fixture(){let time=Date.UTC(2026,11,15,12);const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'spiker-limits-')),'state.json');return {file,now:()=>time,advance:ms=>{time+=ms;},guard:createGuard({file,now:()=>time})};}
const input=(providerID='example')=>({sessionID:'ses_test',model:{providerID,id:'test-model'},kind:'primary'});
test('Retry-After aceita segundos e data HTTP sem encurtar prazos longos',()=>{
 const now=Date.UTC(2026,11,15,12);
 assert.equal(retryAfter('3600',now),3600000);
 assert.equal(retryAfter('Tue, 15 Dec 2026 13:00:00 GMT',now),3600000);
 assert.equal(retryAfter('-1',now),undefined);assert.equal(retryAfter('invalid',now),undefined);
});
test('429 interrompe repetição, persiste a espera e bloqueia todas as sessões do mesmo provedor',()=>{
 const f=fixture();f.guard.after({...input(),response:new Response('',{status:429,headers:{'Retry-After':'3600'}})});
 const retry={...input(),error:{type:'provider.rate-limit',status:429,retryAfterMs:3600000},decision:{retry:true,delay:2000}};
 f.guard.retry(retry);assert.deepEqual(retry.decision,{retry:false});
 const restored=createGuard({file:f.file,now:f.now});assert.equal(restored.status()[0].retryAt,f.now()+3600000);
 assert.throws(()=>restored.resolve({...input(),sessionID:'ses_another'}),/Provedor em espera/);
 assert.doesNotThrow(()=>restored.resolve(input('other-provider')));
});
test('resposta local e cliques repetidos não estendem a espera nem alteram IDs e cache',()=>{
 const f=fixture();f.guard.after({...input(),response:new Response('',{status:429,headers:{'Retry-After':'60'}})});
 const until=f.guard.status()[0].until;f.advance(10000);
 const request=new Request('https://test.invalid/chat/completions',{method:'POST',headers:{'x-opencode-session-id':'ses_original'},body:JSON.stringify({prompt_cache_key:'original'})});
 const blocked={...input(),request};assert.throws(()=>f.guard.before(blocked),/Provedor em espera/);
 assert.equal(blocked.response,undefined);assert.equal(request.headers.get('x-opencode-session-id'),'ses_original');
 f.guard.retry({...input(),error:{type:'provider.rate-limit',retryAfterMs:60000},decision:{retry:true,delay:1}});
 assert.equal(f.guard.status()[0].until,until);assert.equal(blocked.request,request);
});
test('cota sem prazo não inventa reset e falha de rede mantém a política existente',()=>{
 const f=fixture();const event={...input(),error:{type:'provider.free-limit',status:402},decision:{retry:true,delay:1000}};
 f.guard.retry(event);assert.equal(event.decision.retry,false);assert.equal(f.guard.status()[0].retryAt,null);
 const network={...input(),error:{type:'provider.transport'},decision:{retry:true,delay:2500}};
 f.guard.retry(network);assert.deepEqual(network.decision,{retry:true,delay:2500});
});
test('sucesso anterior em voo não apaga o bloqueio; depois do prazo o usuário pode tentar',()=>{
 const f=fixture();f.guard.after({...input(),response:new Response('',{status:429,headers:{'Retry-After':'2'}})});
 f.guard.after({...input(),response:new Response('ok')});assert.equal(f.guard.status()[0].active,true);
 f.advance(2000);assert.doesNotThrow(()=>f.guard.resolve(input()));
 f.guard.after({...input(),response:new Response('ok')});assert.equal(f.guard.status().length,0);
});
test('registro inválido não permite ignorar silenciosamente o período de espera',()=>{
 const f=fixture();fs.writeFileSync(f.file,'invalid');assert.throws(()=>f.guard.resolve(input()),/estado de espera/);
});
test('metadados do erro e uma resposta nova podem aumentar a espera sem reduzi-la',()=>{
 const f=fixture();f.guard.after({...input(),response:new Response('',{status:429})});
 f.guard.retry({...input(),error:{type:'provider.rate-limit',retryAfterMs:3600000},decision:{retry:true,delay:1}});
 assert.equal(f.guard.status()[0].retryAt,f.now()+3600000);
 f.advance(1000);f.guard.after({...input(),response:new Response('',{status:429,headers:{'Retry-After':'7200'}})});
 assert.equal(f.guard.status()[0].retryAt,f.now()+7200000);
});
