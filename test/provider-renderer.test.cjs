const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const wait=()=>new Promise(resolve=>setTimeout(resolve,40));
test('Configurações → Provedores oferece cadastro, detecção e gravação sem mostrar a chave',async()=>{
 const dom=new JSDOM('<div id="root"><div class="settings-providers"></div></div>',{url:'https://test.invalid',runScripts:'outside-only',pretendToBeVisual:true});
 try{
  const {window}=dom,{document}=window;let saved;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  window.spiker={detectModels:async value=>{assert.equal(value.baseURL,'https://test.invalid/v1');return {models:['alpha','beta']};},saveProvider:async value=>{saved=value;return {id:'custom-test',reloadPending:false};}};
  window.eval(fs.readFileSync(path.join(__dirname,'../app/renderer/spiker-providers.js'),'utf8'));
  assert.equal(document.querySelectorAll('.spiker-add-provider').length,1);
  document.querySelector('.spiker-add-provider').click();
  const field=name=>document.querySelector(`[name="${name}"]`);
  field('providerName').value='Meu provedor';field('baseURL').value='https://test.invalid/v1';field('apiKey').value='test-only-key';
  assert.equal(field('apiKey').type,'password');
  document.querySelector('.spiker-detect-models').click();await wait();
  assert.equal(field('models').value,'alpha\nbeta');assert.match(document.querySelector('[role=status]').textContent,/2 modelo/);
  document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await wait();
  assert.deepEqual(Array.from(saved.models),['alpha','beta']);assert.equal(saved.name,'Meu provedor');
  assert.equal(field('apiKey').value,'');assert.match(document.querySelector('[role=status]').textContent,/Provedor salvo/);
  document.querySelector('.cancel').click();assert.equal(document.querySelector('dialog'),null);
  await wait();assert.equal(document.querySelectorAll('.spiker-add-provider').length,1);
 }finally{dom.window.close();}
});
