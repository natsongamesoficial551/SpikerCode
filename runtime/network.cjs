const fs=require('node:fs');
const {execFile}=require('node:child_process');
const {initialize,resolvePaths,environment}=require('./paths.cjs');
const warp=require('./warp.cjs');
const proxyKeys=['HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy','ALL_PROXY','all_proxy'];
function removeLegacyProxy(env){
 for(const name of proxyKeys)if(/^http:\/\/127\.0\.0\.1:17890\/?$/.test(env[name]||''))delete env[name];
 return env;
}
async function prepare(options={}){
 const paths=initialize(resolvePaths(options));
 require('./providers.cjs').adaptVeniceProviders(paths.config);
 const env=removeLegacyProxy(environment(paths));
 const service=JSON.parse(fs.readFileSync(paths.service,'utf8'));
 const before=JSON.stringify(service.env||{});
 service.env=removeLegacyProxy({...service.env});
 if(before!==JSON.stringify(service.env)){
  fs.writeFileSync(paths.service+'.tmp',JSON.stringify(service,null,2));fs.renameSync(paths.service+'.tmp',paths.service);
  await new Promise((resolve,reject)=>execFile(paths.cli,['service','restart'],{env,windowsHide:true,timeout:30000},error=>error?reject(new Error('Não foi possível remover o proxy antigo do serviço do SpikerCode.')):resolve()));
 }
 return {paths,env};
}
module.exports={prepare,removeLegacyProxy,status:warp.status,rotate:warp.rotate,useSystem:warp.useSystem};
