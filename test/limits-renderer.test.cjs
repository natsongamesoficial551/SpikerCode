const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const wait=()=>new Promise(resolve=>setTimeout(resolve,40));
test('aviso apresenta prazo e troca explicitamente o modelo sem reenviar a conversa',async()=>{
 const dom=new JSDOM('<div id="root"><form data-component="composer"><div class="spiker-tools"></div><div contenteditable="true">Meu pedido preservado</div></form></div>',{url:'https://test.invalid',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  const {window}=dom,{document}=window;let switched;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  window.spiker={limits:async()=>[{providerID:'limited',sessionID:'ses_test',active:true,known:true,until:Date.now()+60000,retryAt:Date.now()+60000,observedAt:Date.now()}],limitOptions:async()=>({sessions:[{id:'ses_test',title:'Minha conversa'}],models:[{id:'model-b',providerID:'configured-other',name:'Modelo B'}]}),switchLimitModel:async value=>{switched=value;return {message:'Modelo atualizado sem reenvio.'};}};
  window.eval(fs.readFileSync(path.join(__dirname,'../app/renderer/spiker-limits.js'),'utf8'));await wait();
  assert.match(document.querySelector('.spiker-limit-note').textContent,/Aguarde até/);
  document.querySelector('.spiker-limit-note button').click();await wait();
  const form=document.querySelector('.spiker-limit-dialog form');assert.equal(form.elements.namedItem('session').value,'ses_test');
  form.elements.namedItem('model').value='0';form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await wait();
  assert.equal(switched.providerID,'configured-other');assert.equal(switched.modelID,'model-b');
  assert.equal(document.querySelector('[contenteditable]').textContent,'Meu pedido preservado');
  assert.match(document.querySelector('.spiker-limit-dialog [role=status]').textContent,/sem reenvio/);
 }finally{dom.window.close();}
});
