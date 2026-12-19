import assert from 'node:assert/strict';
import worker from './worker.js';
let cache=new Map();globalThis.caches={default:{match:async r=>cache.get(r.url)?.clone(),put:async(r,res)=>cache.set(r.url,res.clone())}};
let calls=[];
globalThis.fetch=async u=>{
 const url=new URL(u);calls.push(url.pathname+':'+(url.searchParams.get('l')||url.searchParams.get('language')||''));
 if(url.pathname.includes('GetSchemaForGame'))return Response.json({game:{availableGameStats:{achievements:[{name:'public',displayName:'Começo',description:'Complete o tutorial'},{name:'secret',displayName:'Segredo',hidden:1},{name:'english',displayName:'Inglês',hidden:1}]}}});
 if(url.pathname.includes('GetGlobalAchievementPercentagesForApp'))return Response.json({achievementpercentages:{achievements:[{name:'secret',percent:1.2}]}});
 if(url.pathname.includes('GetGameAchievements'))return Response.json({response:{achievements:url.searchParams.get('language')==='brazilian'?[{internal_name:'SECRET',localized_desc:'Encontre a passagem secreta'}]:[{internal_name:'ENGLISH',localized_desc:'Complete the secret quest'}]}});
 throw Error('Unexpected')
};
const env={STEAM_API_KEY:'test',ASSETS:{fetch:()=>new Response('asset')}};
const get=()=>worker.fetch(new Request('https://test.workers.dev/api/achievements?appid=123'),env);
const r=await get(),d=await r.json();assert.equal(r.status,200);assert.equal(d.descriptionVersion,2);assert.equal(d.rows[0].description,'Complete o tutorial');assert.equal(d.rows[1].description,'Encontre a passagem secreta');assert.equal(d.rows[1].id,'secret');assert.equal(d.rows[2].description,'Complete the secret quest');assert.equal(d.rows[2].descriptionLanguage,'english');assert.equal(calls.length,4);await get();assert.equal(calls.length,4);
console.log('Descrições PT-BR, inglês, IDs e cache OK');
