// Refresh an existing staging directory when only SpikerCode's overlays changed.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as asar from '@electron/asar';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const build=path.join(root,'build'),payload=path.join(build,'payload'),desktop=path.join(build,'desktop-source');
const version=JSON.parse(fs.readFileSync(path.join(root,'app','package.json'),'utf8')).version;
if(!fs.existsSync(path.join(desktop,'out','main','spiker-env.js')))throw Error('Primeiro execute build-release.mjs para criar o staging.');
for(const part of ['main','renderer'])fs.cpSync(path.join(root,'app',part),path.join(desktop,'out',part),{recursive:true});
const preload=path.join(desktop,'out','preload','index.cjs');
const text=fs.readFileSync(preload,'utf8');
const marker="require('electron').contextBridge.exposeInMainWorld('spiker',{";
const index=text.lastIndexOf(marker);if(index<0)throw Error('Preload SpikerCode não reconhecido.');
fs.writeFileSync(preload,text.slice(0,index)+fs.readFileSync(path.join(root,'app','preload','spiker-bridge.cjs'),'utf8'));
const html=path.join(desktop,'out','renderer','index.html');let page=fs.readFileSync(html,'utf8');
for(const name of ['spiker-providers.js','spiker-limits.js'])if(!page.includes('src="./'+name+'"'))page=page.replace('</head>','<script src="./'+name+'" defer></script>\n</head>');
fs.writeFileSync(html,page);
const pkg=JSON.parse(fs.readFileSync(path.join(desktop,'package.json'),'utf8'));pkg.version=version;
fs.writeFileSync(path.join(desktop,'package.json'),JSON.stringify(pkg,null,2));
const archive=path.join(payload,'electron','resources','app.asar');
await asar.createPackageWithOptions(desktop,archive,{unpackDir:'{node_modules/@lydell/node-pty-win32-x64,node_modules/@yuuang/ffi-rs-win32-x64-msvc}'});
const runtime=path.join(payload,'runtime');
fs.cpSync(path.join(root,'runtime'),runtime,{recursive:true,filter:source=>path.basename(source)!=='node_modules'});
const npmCli=process.env.npm_execpath||path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
const result=spawnSync(process.execPath,[npmCli,'ci','--omit=dev','--ignore-scripts','--prefix',runtime],{stdio:'inherit'});
if(result.status!==0)throw Error('Falha ao atualizar dependências do runtime.');
for(const file of ['README.md','LICENSE'])fs.copyFileSync(path.join(root,file),path.join(payload,file));
const manifest=JSON.parse(fs.readFileSync(path.join(build,'payload-manifest.json'),'utf8'));manifest.version=version;manifest.files=[];
for(const relative of fs.readdirSync(payload,{recursive:true}).filter(name=>fs.statSync(path.join(payload,name)).isFile())){
 const bytes=fs.readFileSync(path.join(payload,relative));manifest.files.push({path:relative.replaceAll('\\','/'),size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
fs.writeFileSync(path.join(build,'payload-manifest.json'),JSON.stringify(manifest,null,2));
console.log('PAYLOAD='+payload+' VERSION='+version);
