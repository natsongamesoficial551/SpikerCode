const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createController}=require('../runtime/warp.cjs');
const {removeLegacyProxy}=require('../runtime/network.cjs');
function fixture({same=false,off=false,statusError=false}={}){
 const calls=[];let connected=true,reads=0,tick=0;
 const controller=createController({
  command:async args=>{
   calls.push(args.join(' '));
   if(args[0]==='disconnect')connected=false;
   if(args[0]==='connect')connected=true;
   if(args[0]==='status'){
    if(statusError&&!connected)throw Error('daemon indisponível');
    return 'Status update: '+(connected?'Connected':'Disconnected');
   }
   return 'Success';
  },
  request:async()=>({ok:true,text:async()=>`ip=${++reads===1||same?'203.0.113.1':'203.0.113.2'}\nwarp=${off?'off':'on'}\n`}),
  sleep:async ms=>{tick+=ms;},now:()=>tick
 });
 return {controller,calls};
}
test('reconecta e verifica o túnel; cliques simultâneos compartilham a operação',async()=>{
 const {controller,calls}=fixture();
 const first=controller.rotate();assert.equal(controller.rotate(),first);
 const result=await first;
 assert.equal(result.Connected,true);assert.equal(result.Changed,true);
 assert.equal(result.Address,'203.0.113.2');
 assert.equal(calls.filter(c=>c==='disconnect').length,1);
 assert.equal(calls.filter(c=>c==='connect').length,1);
 assert.ok(!calls.some(c=>/registration|mode/.test(c)));
});
test('informa reconexão com o mesmo IP sem afirmar troca',async()=>{
 const {controller}=fixture({same:true});const result=await controller.rotate();
 assert.equal(result.Changed,false);assert.match(result.Message,/IP permaneceu igual/);
});
test('tenta restaurar a conexão mesmo se consultar a desconexão falhar',async()=>{
 const {controller,calls}=fixture({statusError:true});
 const result=await controller.rotate();assert.equal(result.Connected,true);
 assert.ok(calls.includes('connect'));assert.match(result.Message,/daemon indisponível/);
});
test('não declara sucesso quando o diagnóstico indica warp=off',async()=>{
 const {controller}=fixture({off:true});await assert.rejects(controller.rotate(),/Não foi possível verificar/);
});
test('migração remove apenas o endpoint legado e preserva proxies pessoais',()=>{
 const env={HTTP_PROXY:'http://127.0.0.1:17890',HTTPS_PROXY:'https://empresa.invalid:8080',ALL_PROXY:'http://127.0.0.1:17890/'};
 assert.deepEqual(removeLegacyProxy(env),{HTTPS_PROXY:'https://empresa.invalid:8080'});
});
test('Internet normal desconecta WARP e WarpRotate volta a conectar',async()=>{
 const {controller,calls}=fixture();
 const state=await controller.useSystem();assert.equal(state.Mode,'system');assert.equal(state.Connected,false);
 assert.deepEqual(calls,['disconnect','status']);
 assert.equal((await controller.status()).Mode,'system');
 assert.equal((await controller.rotate()).Connected,true);
});
