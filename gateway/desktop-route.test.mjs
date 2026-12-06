import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timingSafeEqual } from 'node:crypto';
import { createWorker } from './worker.mjs';
crypto.subtle.timingSafeEqual = (a,b) => timingSafeEqual(Buffer.from(a),Buffer.from(b));
const limiter={limit:async()=>({success:true})};
const environment={EDGE_RATE_LIMIT:limiter,CHAT_RATE_LIMIT:limiter,SHARED_RATE_LIMIT:limiter,GATEWAY_TOKEN:'private-token'};
const request=path=>new Request('https://gateway.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'auto',messages:[{role:'user',content:'hello'}]})});
test('desktop clients can reach free routes without receiving a private credential',async()=>{
 const worker=createWorker({upstream:async(url)=>url.endsWith('/models')?Response.json({data:[{id:'nvidia/nemotron-3.5-super-vl:free',isFree:true,pricing:{prompt:'0',completion:'0'},supported_parameters:['tools']}]}):Response.json({choices:[{index:0,message:{role:'assistant',content:'OK'},finish_reason:'stop'}]})});
 const response=await worker.fetch(request('/desktop/v1/chat/completions'),environment);
 assert.equal(response.status,200,await response.clone().text());
 assert.equal((await response.json()).choices[0].message.content,'OK');
});
test('the original and NVIDIA private routes still require their tokens',async()=>{
 const worker=createWorker({upstream:async()=>{throw Error('Must not reach upstream')}});
 assert.equal((await worker.fetch(request('/v1/chat/completions'),environment)).status,401);
 assert.equal((await worker.fetch(request('/private/v1/chat/completions'),environment)).status,401);
});
test('anonymous desktop traffic cannot bypass shared or IP rate limits',async()=>{
 const worker=createWorker({upstream:async()=>{throw Error('Must not reach upstream')}});
 const denied={...environment,CHAT_RATE_LIMIT:{limit:async()=>({success:false})}};
 assert.equal((await worker.fetch(request('/desktop/v1/chat/completions'),denied)).status,429);
});
