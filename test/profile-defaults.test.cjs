const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {initialize,resolvePaths}=require('../runtime/paths.cjs');
test('os manifestos das skills distribuídas têm o nome reconhecido pelo motor',()=>{
 const root=path.join(__dirname,'../runtime/profile-defaults/skills');
 const files=fs.readdirSync(root,{recursive:true});
 assert.ok(files.some(file=>path.basename(file)==='SKILL.md'));
 assert.deepEqual(files.filter(file=>/^SKILL\.md\.(?:md|txt)$/i.test(path.basename(file))),[]);
});
function fixture(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'spiker-profile-seed-'));
 const install=path.join(root,'install'),runtime=path.join(install,'runtime');
 fs.mkdirSync(path.join(runtime,'defaults'),{recursive:true});
 fs.writeFileSync(path.join(runtime,'defaults','AGENTS.md'),'original stock instructions');
 fs.cpSync(path.join(__dirname,'../runtime/plugins'),path.join(runtime,'plugins'),{recursive:true});
 for(const [relative,text]of Object.entries({'AGENTS.md':'bundled instructions','agents/helper.md':'bundled helper','skills/example/SKILL.md':'bundled skill'})){
  const file=path.join(runtime,'profile-defaults',relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);
 }
 return {root,install,runtime,paths:user=>resolvePaths({install,home:path.join(root,user),profile:path.join(root,user,'profile'),config:path.join(root,user,'.config','opencode')})};
}
test('cada usuário novo recebe AGENTS.md, agentes e skills do pacote',()=>{
 const f=fixture();
 for(const user of ['alice','bob']){
  const p=initialize(f.paths(user));
  assert.equal(fs.readFileSync(path.join(p.config,'AGENTS.md'),'utf8'),'bundled instructions');
  assert.equal(fs.readFileSync(path.join(p.config,'agents','helper.md'),'utf8'),'bundled helper');
  assert.equal(fs.readFileSync(path.join(p.config,'skills','example','SKILL.md'),'utf8'),'bundled skill');
 }
});
test('atualização conserva personalizações e inclui somente os arquivos ausentes',()=>{
 const f=fixture(),p=initialize(f.paths('alice'));
 fs.writeFileSync(path.join(p.config,'AGENTS.md'),'personal instructions');
 fs.writeFileSync(path.join(p.config,'skills','example','SKILL.md'),'personal skill');
 fs.writeFileSync(path.join(f.runtime,'profile-defaults','agents','new-helper.md'),'new bundled helper');
 initialize(p);initialize(p);
 assert.equal(fs.readFileSync(path.join(p.config,'AGENTS.md'),'utf8'),'personal instructions');
 assert.equal(fs.readFileSync(path.join(p.config,'skills','example','SKILL.md'),'utf8'),'personal skill');
 assert.equal(fs.readFileSync(path.join(p.config,'agents','new-helper.md'),'utf8'),'new bundled helper');
});
test('o AGENTS.md antigo padrão recebe o pacote e o provisionador funciona sem abrir o aplicativo',()=>{
 const f=fixture(),p=f.paths('alice');fs.mkdirSync(p.config,{recursive:true});
 fs.writeFileSync(path.join(p.config,'AGENTS.md'),'original stock instructions');
 initialize(p);assert.equal(fs.readFileSync(path.join(p.config,'AGENTS.md'),'utf8'),'bundled instructions');
 for(const name of ['paths.cjs','initialize-profile.cjs'])fs.copyFileSync(path.join(__dirname,'../runtime',name),path.join(f.runtime,name));
 const other=f.paths('bob');
 const result=spawnSync(process.execPath,[path.join(f.runtime,'initialize-profile.cjs')],{env:{...process.env,SPIKERCODE_PROFILE_ROOT:other.profile,SPIKERCODE_CONFIG_ROOT:other.config},windowsHide:true,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 assert.equal(fs.readFileSync(path.join(other.config,'AGENTS.md'),'utf8'),'bundled instructions');
 assert.ok(fs.existsSync(path.join(other.config,'skills','example','SKILL.md')));
});
