import path from 'node:path';
import {createRequire} from 'node:module';
import {app,shell} from 'electron';
const require=createRequire(import.meta.url);
const root=process.env.SPIKERCODE_INSTALL_ROOT||path.resolve(process.resourcesPath,'../..');
const network=require(path.join(root,'runtime','network.cjs'));
const prepared=await network.prepare({install:root});
for(const [key,value]of Object.entries(prepared.env))process.env[key]=value;
for(const key of ['HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy','ALL_PROXY','all_proxy'])if(/^http:\/\/127\.0\.0\.1:17890\/?$/.test(process.env[key]||''))delete process.env[key];
for(const key of ['OPENCODE_CONFIG','OPENCODE_CONFIG_CONTENT','OPENCODE_DESKTOP_TEST_ROOT','OPENCODE_SERVER_URL'])delete process.env[key];
globalThis.spikerPaths=prepared.paths;
if(process.env.SPIKERCODE_SMOKE_TEST==='1'){
  app.setAsDefaultProtocolClient=()=>false;
  app.setLoginItemSettings=()=>{};
  app.setJumpList=()=>{};
  shell.writeShortcutLink=()=>true;
  app.on('browser-window-created',(_event,window)=>{window.show=()=>{};window.showInactive=()=>{};window.hide();});
}
