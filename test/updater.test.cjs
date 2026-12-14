const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {registerHooks}=require('node:module');
registerHooks({resolve(specifier,context,next){return specifier==='electron'?{url:'data:text/javascript,export const app={};export const BrowserWindow={};export const dialog={};export const ipcMain={};export const shell={};',shortCircuit:true}:next(specifier,context);}});
test('manifestos exigem assinatura Ed25519 e rejeitam alterações e downgrade',async()=>{
 const updates=await import('../app/main/spiker-updates.js');
 const keys=crypto.generateKeyPairSync('ed25519');
 const manifest={version:'2.5.2',sha256:'a'.repeat(64),size:500000};
 manifest.signature=crypto.sign(null,Buffer.from(JSON.stringify([manifest.version,manifest.sha256,manifest.size])),keys.privateKey).toString('base64');
 assert.equal(updates.verifiedManifest(manifest,keys.publicKey).version,'2.5.2');
 assert.equal(updates.verifiedManifest({...manifest,size:500001},keys.publicKey),undefined);
 assert.equal(updates.verifiedManifest({...manifest,signature:undefined},keys.publicKey),undefined);
 assert.equal(updates.newerVersion('2.5.2','2.3.1'),true);
 assert.equal(updates.newerVersion('2.3.1','2.5.2'),false);
 assert.equal(updates.installerName('2.5.2'),'SpikerCode-2.5.2-Setup.exe');
});
test('instalador conserva AppId e não inclui exclusão de dados nem perfis pessoais',()=>{
 const setup=fs.readFileSync(path.join(__dirname,'../installer/SpikerCode-Setup.iss'),'utf8');
 assert.ok(setup.includes('8F3A9C21-5D4E-4B7A-9C12-6E4F8A1B3D50'));
 assert.ok(!setup.includes('[InstallDelete]'));assert.ok(!setup.includes('[UninstallDelete]'));
 assert.ok(!/DestDir:.*(?:userappdata|userprofile|\.config)/i.test(setup));
 assert.ok(setup.includes('WaitForUpdateProcess'));assert.ok(setup.includes('{param:SPUPDATE|0}'));
});
