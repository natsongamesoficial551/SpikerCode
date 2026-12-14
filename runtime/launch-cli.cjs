const {spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs');
const network=require('./network.cjs');
(async()=>{
 const {paths,env}=await network.prepare();
 const cfg=JSON.parse(fs.readFileSync(paths.service,'utf8'));
 const port=cfg.port||3086;
 const auth='Basic '+Buffer.from('opencode:'+cfg.password).toString('base64');
 try{const response=await fetch(`http://127.0.0.1:${port}/api/info`,{headers:{Authorization:auth},signal:AbortSignal.timeout(2000)});if(!response.ok)throw Error();}
 catch{const result=spawnSync(paths.cli,['service','start'],{env,windowsHide:true,stdio:['ignore','ignore','pipe']});if(result.status!==0)throw Error('Não foi possível iniciar o serviço do SpikerCode.');}
 env.OPENCODE_PASSWORD=cfg.password;
 env.SPIKERCODE_SERVER_URL=`http://127.0.0.1:${port}`;
 const child=spawn(paths.cli,process.argv.slice(2),{env,stdio:'inherit',windowsHide:false});
 child.on('error',error=>{console.error(error.message);process.exitCode=1;});child.on('exit',code=>process.exit(code??1));
})().catch(error=>{console.error('SpikerCode: '+error.message);process.exitCode=1;});
