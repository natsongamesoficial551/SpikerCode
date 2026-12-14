const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const providers=require('../runtime/providers.cjs');
const jsonc=require('../runtime/node_modules/jsonc-parser');
const fixture=()=>fs.mkdtempSync(path.join(os.tmpdir(),'spiker-providers-'));
test('detector consulta /models com a chave, deduplica IDs e não retorna credenciais',async()=>{
 const server=http.createServer((req,res)=>{
  assert.equal(req.url,'/v1/models');assert.equal(req.headers.authorization,'Bearer test-only-key');
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:[{id:'alpha'},{id:'beta'},{id:'alpha'}]}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const result=await providers.detectModels({baseURL:'http://127.0.0.1:'+server.address().port+'/v1/',apiKey:'test-only-key'});
  assert.deepEqual(result.models,['alpha','beta']);assert.ok(!JSON.stringify(result).includes('test-only-key'));
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('detector informa falhas HTTP sem expor o corpo da resposta',async()=>{
 await assert.rejects(providers.detectModels({baseURL:'https://test.invalid/v1',apiKey:'secret'},async()=>({ok:false,status:401})),/HTTP 401/);
 await assert.rejects(providers.detectModels({baseURL:'https://user:password@test.invalid'}),/sem credenciais/);
});
test('salva provedor moderno, preserva comentários e existentes, separa a API key',()=>{
 const config=fixture(),file=path.join(config,'opencode.jsonc');
 fs.writeFileSync(file,'// comentário preservado\n{"providers":{"existente":{"name":"Pessoal"}},"permissions":[],}\n');
 const result=providers.saveProvider(config,{name:'Meu provedor',baseURL:'https://test.invalid/v1',apiKey:'test-only-key',models:['alpha','beta']});
 const text=fs.readFileSync(file,'utf8'),data=jsonc.parse(text),entry=data.providers[result.id];
 assert.match(text,/comentário preservado/);assert.equal(data.providers.existente.name,'Pessoal');
 assert.equal(entry.package,'@opencode/ai/providers/openai-compatible');assert.deepEqual(Object.keys(entry.models),['alpha','beta']);
 assert.ok(!text.includes('test-only-key'));assert.equal(fs.readFileSync(path.join(config,'spikercode-secrets',result.id+'.key'),'utf8'),'test-only-key');
 assert.ok(!JSON.stringify(result).includes('test-only-key'));
 assert.throws(()=>providers.saveProvider(config,{name:'Meu provedor',baseURL:'https://test.invalid/v1',models:['gamma']}),/Já existe/);
 assert.equal(fs.readFileSync(file,'utf8'),text);
});
test('configuração inválida e IDs inválidos não alteram os arquivos existentes',()=>{
 const config=fixture(),file=path.join(config,'opencode.jsonc');fs.writeFileSync(file,'{broken');
 assert.throws(()=>providers.saveProvider(config,{name:'X',baseURL:'https://test.invalid',models:['alpha']}),/JSON inválido/);
 assert.equal(fs.readFileSync(file,'utf8'),'{broken');
 assert.throws(()=>providers.modelIDs(['__proto__']),/ID de modelo/);
 assert.throws(()=>providers.modelIDs([]),/pelo menos um/);
 assert.ok(!fs.existsSync(path.join(config,'spikercode-secrets')));
});
