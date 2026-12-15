const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const VERSION='2.5.2';
function resolvePaths(options={}){
  const home=options.home||os.homedir();
  const appData=options.appData||process.env.APPDATA||path.join(home,'AppData','Roaming');
  const profile=options.profile||process.env.SPIKERCODE_PROFILE_ROOT||path.join(appData,'ai.spikercode.desktop');
  const install=options.install||path.resolve(__dirname,'..');
  const config=options.config||process.env.SPIKERCODE_CONFIG_ROOT||path.join(home,'.config','opencode');
  const xdg=path.join(profile,'xdg');
  const data=path.join(xdg,'data');
  const localDb=path.join(data,'opencode','opencode-local.db');
  const regularDb=path.join(data,'opencode','opencode.db');
  return {home,profile,install,config,xdg,data,cache:path.join(xdg,'cache'),state:path.join(xdg,'state'),proxies:path.join(config,'Proxys'),bridgeState:path.join(profile,'state'),service:path.join(config,'service-spikercode.json'),legacyConfig:path.join(xdg,'config','opencode'),database:fs.existsSync(localDb)?localDb:regularDb,cli:path.join(install,'electron','resources','opencode-cli.exe'),node:path.join(install,'runtime','node.exe')};
}
function copyMissing(source,target){
  if(!fs.existsSync(source))return;
  if(!fs.existsSync(target)){fs.cpSync(source,target,{recursive:true,errorOnExist:true,force:false});return;}
  if(fs.statSync(source).isDirectory()&&fs.statSync(target).isDirectory())for(const entry of fs.readdirSync(source))copyMissing(path.join(source,entry),path.join(target,entry));
}
function initialize(paths){
  for(const dir of [paths.profile,paths.config,paths.data,paths.state,paths.cache,paths.bridgeState])fs.mkdirSync(dir,{recursive:true});
  // Copy only missing user configuration. Existing canonical files always win.
  for(const name of ['config.json','opencode.json','opencode.jsonc','cli.json','tui.json','AGENTS.md','agents','skills','themes'])copyMissing(path.join(paths.legacyConfig,name),path.join(paths.config,name));
  const defaults=path.join(paths.install,'runtime','defaults');
  const bundled=path.join(paths.install,'runtime','profile-defaults');
  const agentsFile=path.join(paths.config,'AGENTS.md');
  const oldDefault=path.join(defaults,'AGENTS.md');
  const bundledAgents=path.join(bundled,'AGENTS.md');
  // Upgrade the old stock instructions; retain every user's customized instructions.
  if(fs.existsSync(bundledAgents)&&fs.existsSync(agentsFile)&&fs.existsSync(oldDefault)&&fs.readFileSync(agentsFile).equals(fs.readFileSync(oldDefault)))fs.copyFileSync(bundledAgents,agentsFile);
  for(const name of ['AGENTS.md','agents','skills'])copyMissing(path.join(bundled,name),path.join(paths.config,name));
  copyMissing(path.join(defaults,'AGENTS.md'),path.join(paths.config,'AGENTS.md'));
  copyMissing(path.join(defaults,'spikercode.json'),path.join(paths.config,'themes','spikercode.json'));
  const cliSettings=path.join(paths.config,'cli.json');
  if(!fs.existsSync(cliSettings))fs.writeFileSync(cliSettings,JSON.stringify({theme:{name:'spikercode',mode:'dark'}},null,2));
  for(const [name,token,module] of [['spikercode-agents-control.js','__FILTER_MODULE_URL__','agents-filter.cjs'],['spikercode-provider-limits.js','__LIMITS_MODULE_URL__','provider-limits.cjs']]){
    const plugin=path.join(paths.config,'plugins',name);
    const template=fs.readFileSync(path.join(paths.install,'runtime','plugins',name),'utf8');
    const url=require('node:url').pathToFileURL(path.join(paths.install,'runtime',module)).href;
    const content=template.replace(token,url);
    fs.mkdirSync(path.dirname(plugin),{recursive:true});
    if(!fs.existsSync(plugin)||fs.readFileSync(plugin,'utf8')!==content){
      if(fs.existsSync(plugin)){
        const backup=path.join(paths.config,'migration-backups','plugins',crypto.createHash('sha256').update(fs.readFileSync(plugin)).digest('hex').slice(0,12)+'-'+name);
        fs.mkdirSync(path.dirname(backup),{recursive:true});if(!fs.existsSync(backup))fs.copyFileSync(plugin,backup);
      }
      fs.writeFileSync(plugin,content);
    }
  }
  if(!fs.existsSync(paths.service))fs.writeFileSync(paths.service,JSON.stringify({port:3086,password:crypto.randomBytes(32).toString('base64url')},null,2));
  return paths;
}
function environment(paths){
  const env={...process.env,XDG_DATA_HOME:paths.data,XDG_CACHE_HOME:paths.cache,XDG_STATE_HOME:paths.state,XDG_CONFIG_HOME:path.dirname(paths.config),OPENCODE_CONFIG_DIR:paths.config,OPENCODE_DB:paths.database,OPENCODE_DISABLE_AUTOUPDATE:'true',OPENCODE_DISABLE_EMBEDDED_WEB_UI:'true',OPENCODE_TUI_CHANNEL:'latest',SPIKERCODE_LIMITS_FILE:path.join(paths.bridgeState,'provider-limits.json'),SPIKERCODE_INSTALL_ROOT:paths.install,SPIKERCODE_PROFILE_ROOT:paths.profile,SPIKERCODE_CONFIG_ROOT:paths.config};
  for(const name of ['OPENCODE_CONFIG','OPENCODE_CONFIG_CONTENT','OPENCODE_DESKTOP_TEST_ROOT','OPENCODE_SERVER_URL'])delete env[name];
  return env;
}
module.exports={VERSION,resolvePaths,initialize,environment,copyMissing};
