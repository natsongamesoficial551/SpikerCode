import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as asar from '@electron/asar';
import {applyDesktop} from './apply-desktop.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const version=JSON.parse(fs.readFileSync(path.join(root,'app','package.json'),'utf8')).version;
function option(name){const index=process.argv.indexOf(name);return index<0?undefined:process.argv[index+1];}
const sourceAsar=option('--desktop-asar');
const engine=option('--engine-root');
const cli=option('--cli');
if(!sourceAsar||!engine||!cli)throw Error('Informe --desktop-asar, --engine-root e --cli. Consulte README.md para obter o upstream fixado.');
const build=path.join(root,'build');
const payload=path.join(build,'payload');
if(fs.existsSync(payload))throw Error('O staging já existe. Use outro checkout ou arquive build/payload antes de reconstruir.');
for(const directory of ['upstream','desktop-source','payload/electron/resources','payload/runtime','payload/shortcuts'])fs.mkdirSync(path.join(build,directory),{recursive:true});
const archive=path.join(build,'upstream','app.asar');fs.copyFileSync(sourceAsar,archive);
fs.cpSync(path.join(engine,'resources','app.asar.unpacked'),archive+'.unpacked',{recursive:true});
asar.extractAll(archive,path.join(build,'desktop-source'));
const changed=applyDesktop(path.join(build,'desktop-source'));
const engineTarget=path.join(payload,'electron');
for(const name of fs.readdirSync(engine)){
 if(name==='locales')fs.cpSync(path.join(engine,name),path.join(engineTarget,name),{recursive:true});
 else if(/\.(dll|pak|dat|bin|json)$/.test(name)||/^LICENSE/.test(name))fs.copyFileSync(path.join(engine,name),path.join(engineTarget,name));
}
const executable=fs.existsSync(path.join(engine,'SpikerCode.exe'))?'SpikerCode.exe':'OpenCode.exe';
fs.copyFileSync(path.join(engine,executable),path.join(engineTarget,'SpikerCode.exe'));
await asar.createPackageWithOptions(path.join(build,'desktop-source'),path.join(engineTarget,'resources','app.asar'),{unpackDir:'{node_modules/@lydell/node-pty-win32-x64,node_modules/@yuuang/ffi-rs-win32-x64-msvc}'});
fs.copyFileSync(cli,path.join(engineTarget,'resources','opencode-cli.exe'));
fs.writeFileSync(path.join(engineTarget,'resources','opencode-cli.version'),'2.5.2');
const runtime=path.join(payload,'runtime');
for(const name of fs.readdirSync(path.join(root,'runtime'))){if(name==='node_modules')continue;fs.cpSync(path.join(root,'runtime',name),path.join(runtime,name),{recursive:true});}
fs.copyFileSync(process.execPath,path.join(runtime,'node.exe'));
const nodeLicense=path.join(path.dirname(process.execPath),'LICENSE');if(fs.existsSync(nodeLicense))fs.copyFileSync(nodeLicense,path.join(runtime,'NODE-LICENSE.txt'));
const npmCli=process.env.npm_execpath||path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
const install=spawnSync(process.execPath,[npmCli,'ci','--omit=dev','--ignore-scripts','--prefix',runtime],{stdio:'inherit'});if(install.status!==0)throw Error('Falha ao instalar dependências de runtime.');
fs.cpSync(path.join(root,'shortcuts'),path.join(payload,'shortcuts'),{recursive:true});
for(const name of ['README.md','LICENSE'])fs.copyFileSync(path.join(root,name),path.join(payload,name));
const manifest={version,upstream:{version:'2.5.1',commit:'d98c6c183c72d0f9aa66108721b2a27c04936df2'},changedRendererFiles:changed,files:[]};
for(const relative of fs.readdirSync(payload,{recursive:true}).filter(name=>fs.statSync(path.join(payload,name)).isFile())){
 const body=fs.readFileSync(path.join(payload,relative));manifest.files.push({path:relative.replaceAll('\\','/'),size:body.length,sha256:createHash('sha256').update(body).digest('hex')});
}
fs.writeFileSync(path.join(build,'payload-manifest.json'),JSON.stringify(manifest,null,2));
console.log('PAYLOAD='+payload);
