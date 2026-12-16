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

test('Venice e as rotas pagas conhecidas usam o dialeto nativo, sem reconhecer domínios parecidos',()=>{
 for(const baseURL of ['https://api.venice.ai/api/v1','https://spikergateway-notebook.borgesnatan09.workers.dev/v1/','https://spikergateway-venice.borgesnatan09.workers.dev/v1']){
  const config=fixture();const result=providers.saveProvider(config,{name:'IA paga',baseURL,apiKey:'test-only-key',models:['deepseek-test']});
  const entry=jsonc.parse(fs.readFileSync(path.join(config,'opencode.jsonc'),'utf8')).providers[result.id];
  assert.equal(entry.package,'@opencode/ai/providers/venice');assert.equal(entry.settings.baseURL,baseURL.replace(/\/$/,''));
  assert.equal(fs.readFileSync(path.join(config,'spikercode-secrets',result.id+'.key'),'utf8'),'test-only-key');
 }
 for(const url of ['https://api.venice.ai.evil.invalid/api/v1','https://spikergateway-notebook.borgesnatan09.workers.dev/desktop/v1','http://api.venice.ai/api/v1','https://api.venice.ai:8443/api/v1','https://user:password@api.venice.ai/api/v1','https://other.invalid/v1'])assert.equal(providers.providerPackage(url),'@opencode/ai/providers/openai-compatible');
});

test('adaptação preserva IDs, comentários, chaves, modelos e configurações; guarda backup exato e é idempotente',()=>{
 const config=fixture(),file=path.join(config,'opencode.jsonc');
 const initial='// comentário pessoal\n'+JSON.stringify({providers:{cliente:{name:'Pessoal',package:'@opencode/ai/providers/openai-compatible',settings:{baseURL:'https://spikergateway-notebook.borgesnatan09.workers.dev/v1',apiKey:'{file:C:/private/customer.key}'},models:{deepseek:{name:'Modelo pessoal',limit:{context:64000,output:8192}}}},other:{package:'@opencode/ai/providers/openai-compatible',settings:{baseURL:'https://other.invalid/v1'}}},provider:{legado:{npm:'@ai-sdk/openai-compatible',options:{baseURL:'https://api.venice.ai/api/v1',apiKey:'local-test-secret'},models:{glm:{name:'GLM'}}}},model:'cliente/deepseek',permissions:[{action:'*',effect:'ask'}]},null,2)+'\n';
 fs.writeFileSync(file,initial);
 assert.deepEqual(providers.adaptVeniceProviders(config),{changed:['opencode.jsonc']});
 const actual=fs.readFileSync(file,'utf8'),data=jsonc.parse(actual),expected=jsonc.parse(initial);
 expected.providers.cliente.package='@opencode/ai/providers/venice';expected.provider.legado.npm='@opencode/ai/providers/venice';
 assert.deepEqual(data,expected);assert.match(actual,/comentário pessoal/);
 const backups=fs.readdirSync(path.join(config,'migration-backups','venice-provider'));assert.equal(backups.length,1);assert.equal(fs.readFileSync(path.join(config,'migration-backups','venice-provider',backups[0]),'utf8'),initial);
 assert.deepEqual(providers.adaptVeniceProviders(config),{changed:[]});assert.equal(fs.readFileSync(file,'utf8'),actual);
});

test('não substitui adaptadores explícitos nem reescreve JSON inválido',()=>{
 const config=fixture(),file=path.join(config,'opencode.jsonc');
 const text=JSON.stringify({providers:{explicit:{package:'file:///private/adapter.js',settings:{baseURL:'https://api.venice.ai/api/v1'}}}});fs.writeFileSync(file,text);
 assert.deepEqual(providers.adaptVeniceProviders(config),{changed:[]});assert.equal(fs.readFileSync(file,'utf8'),text);
 fs.writeFileSync(file,'{broken');assert.deepEqual(providers.adaptVeniceProviders(config),{changed:[]});assert.equal(fs.readFileSync(file,'utf8'),'{broken');
});
