const smallMap=Object.fromEntries(Array.from('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ').map((x,i)=>[x,'abcdefghijklmnoprstuvwyz'[i]]));
const visualMap={...smallMap,'ѕ':'s','е':'e','т':'t','а':'a','о':'o','р':'p','с':'c','х':'x','і':'i','у':'y','к':'k','м':'m','н':'h','в':'b','ε':'e','τ':'t','ο':'o','α':'a','ι':'i','κ':'k','ρ':'p','χ':'x'};
const fold=s=>Array.from(s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')).map(x=>visualMap[x]??x).join('');
const norm=s=>fold(s).replace(/[013457]/g,c=>({0:'o',1:'i',3:'e',4:'a',5:'s',7:'t'}[c])).replace(/[^\p{L}\p{N}]/gu,'');
function variants(nick){let plain=fold(nick).replace(/[^\p{L}\p{N}]/gu,''),base=norm(nick),upper=base.toUpperCase(),letters=Array.from(upper),small=Array.from(base).map(x=>Object.keys(smallMap).find(k=>smallMap[k]===x)||x).join(''),wide=Array.from(upper).map(x=>/[A-Z0-9]/.test(x)?String.fromCharCode(x.charCodeAt(0)+65248):x).join('');return [...new Set([nick,plain,upper,letters.join(' '),letters.join('　'),letters.join(' '),letters.join(' '),small,wide,upper.replace(/E/g,'3').replace(/O/g,'0'),base,base.length>5?base.slice(0,-1):base])].filter(q=>q.length>=2).slice(0,12)}

function score(a,b){a=norm(a);b=norm(b);if(!a||!b)return 0;let d=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(n[j-1]+1,d[j]+1,d[j-1]+(a[i-1]!==b[j-1]));d=n}return Math.round(100*Math.max(1-d[b.length]/Math.max(a.length,b.length),b.includes(a)?0.75+0.24*a.length/b.length:0))}
const cooldowns=new Map();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
class SteamRateLimit extends Error{constructor(seconds,source='Steam',cached=false,until=Date.now()+seconds*1000){super(source+(cached?' está em pausa preventiva.':' retornou HTTP 429.')+' Nova tentativa permitida após '+seconds+' segundos.');this.seconds=seconds;this.source=source;this.cached=cached;this.until=until}}
class SearchBusy extends Error{constructor(){super('Outra pesquisa está em andamento. Tente novamente em instantes.')}}
async function upstream(url,opts={}){let host=new URL(url).hostname,until=cooldowns.get(host)||0;if(until>Date.now())throw new SteamRateLimit(Math.ceil((until-Date.now())/1000),host,true,until);let r=await fetch(url,{...opts,signal:AbortSignal.timeout(10000)});if(r.status===429){let h=r.headers.get('Retry-After'),seconds=h&&/^\d+$/.test(h)?Number(h):h?Math.ceil((Date.parse(h)-Date.now())/1000):60;seconds=Number.isFinite(seconds)?Math.max(1,seconds):60;until=Date.now()+seconds*1000;cooldowns.set(host,until);await r.body?.cancel();throw new SteamRateLimit(seconds,host,false,until)}if(!r.ok)throw Error(host+' retornou HTTP '+r.status);return r}
async function req(url,opts={}){return (await upstream(url,opts)).json()}

async function search(nick,appid,mode,key){let api=(path,params)=>req('https://api.steampowered.com/'+path+'/?'+new URLSearchParams({key,...params}));let urls=new Set(),warnings=[],ids=[],sid='';let directId=nick.match(/^7656119\d{10}$/)?.[0]||nick.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d{17})\/?$/i)?.[1];let vanity=nick.match(/^https:\/\/steamcommunity\.com\/id\/([\w%-]+)\/?$/i)?.[1];if(vanity){directId=(await api('ISteamUser/ResolveVanityURL/v1',{vanityurl:decodeURIComponent(vanity)})).response.steamid;if(!directId)throw Error('Perfil não encontrado.')}if(directId){ids.push(directId)}else{try{let r=await upstream('https://steamcommunity.com/search/users/',{headers:{'User-Agent':'Mozilla/5.0'}});sid=(r.headers.get('set-cookie')||'').match(/sessionid=([^; ,]+)/)?.[1]||'';await r.text()}catch(e){if(e instanceof SteamRateLimit)throw e};let all=variants(nick),spaced=Array.from(norm(nick).toUpperCase()).join(' '),queries=[...new Set([nick,spaced,...all])].slice(0,4);let pages=queries.map(q=>[q,1]);for(let offset=0;offset<pages.length;offset+=1){if(offset)await pause(350);await Promise.all(pages.slice(offset,offset+1).map(async ([q,page])=>{try{let d=await req('https://steamcommunity.com/search/SearchCommunityAjax?'+new URLSearchParams({text:q,filter:'users',sessionid:sid,steamid_user:'false',page:String(page)}),{headers:{...(sid?{Cookie:'sessionid='+sid}:{}),'X-Requested-With':'XMLHttpRequest',Referer:'https://steamcommunity.com/search/users/','User-Agent':'Mozilla/5.0'}});if(typeof d.html!=='string')throw Error('Busca Steam indisponível');for(let m of d.html.matchAll(/(?:https?:)?\/\/steamcommunity\.com\/(profiles\/\d{17}|id\/[^"'<>/?#\s]+)/gi))urls.add(m[1]);for(let m of d.html.matchAll(/(?:data-steamid|data-miniprofile)=["'](\d{5,17})["']/gi)){let n=BigInt(m[1]);ids.push(String(n<4294967296n?n+76561197960265728n:n))}}catch(e){if(e instanceof SteamRateLimit)throw e;warnings.push(e.message)}}))}try{let direct=(await api('ISteamUser/ResolveVanityURL/v1',{vanityurl:nick})).response.steamid;if(direct)ids.push(direct)}catch(e){if(e instanceof SteamRateLimit)throw e};for(let offset=0;offset<Math.min(urls.size,12);offset+=1){await pause(200);await Promise.all([...urls].slice(offset,offset+1).map(async u=>{try{let id=u.startsWith('profiles/')?u.split('/')[1]:(await api('ISteamUser/ResolveVanityURL/v1',{vanityurl:decodeURIComponent(u.slice(3))})).response.steamid;if(/^\d{17}$/.test(id))ids.push(id)}catch(e){if(e instanceof SteamRateLimit)throw e;warnings.push('Alguns perfis não puderam ser resolvidos')}}))}}ids=[...new Set(ids)].slice(0,100);if(!ids.length&&warnings.length)throw Error(warnings[0]);if(!ids.length)return {players:[],checked:0,unknown:0,warnings};let players=(await api('ISteamUser/GetPlayerSummaries/v2',{steamids:ids.join(',')})).response.players,unknown=0,rows=[];for(let p of players.sort((a,b)=>score(nick,b.personaname)-score(nick,a.personaname))){let similarity=directId?100:score(nick,p.personaname),playing=String(p.gameid)===appid;if(similarity<50||mode==='playing'&&!playing)continue;let game;if(mode!=='playing'&&players.indexOf(p)<5&&!playing&&!warnings.some(w=>w.includes('HTTP 429')||w.includes('pausa preventiva'))){try{let r=(await api('IPlayerService/GetOwnedGames/v1',{steamid:p.steamid,include_played_free_games:'1','appids_filter[0]':appid})).response;game=r.games?.find(g=>String(g.appid)===appid);if(!game&&!playing&&typeof r.game_count!=='number')unknown++}catch(e){if(e instanceof SteamRateLimit){warnings.push(e.message);unknown++}else unknown++}}if(playing||game||mode!=='playing'&&similarity>=70)rows.push({owned:!!game,nick:p.personaname,avatar:p.avatarfull,id:p.steamid,similarity,playing,hours:game?game.playtime_forever/60:null})}return {players:rows.sort((a,b)=>Number(b.playing)-Number(a.playing)||Number(b.owned)-Number(a.owned)||b.similarity-a.similarity||(b.hours??0)-(a.hours??0)),checked:players.length,unknown,warnings:[...new Set(warnings),'Busca econômica: até quatro variações; nomes semelhantes podem aparecer sem confirmação do jogo.']}}

// Optional D1 binding DB. Only profiles returned by ordinary public searches are stored.
// No background harvesting. Live status is never inferred from old records.
async function dbInit(db){await db.batch([
db.prepare("CREATE TABLE IF NOT EXISTS finder_profiles (id TEXT NOT NULL, appid TEXT NOT NULL, nick TEXT NOT NULL, normalized TEXT NOT NULL, payload TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(id,appid))"),
db.prepare("CREATE INDEX IF NOT EXISTS finder_lookup ON finder_profiles(appid,normalized,seen)"),
db.prepare("CREATE TABLE IF NOT EXISTS finder_queries (q TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL)"),
db.prepare("CREATE TABLE IF NOT EXISTS finder_control (id TEXT PRIMARY KEY, until INTEGER NOT NULL, token TEXT NOT NULL)")
])}
async function dbSearch(db,nick,appid,mode){let now=Date.now(),n=norm(nick);if(!n)return [];let rows=(await db.prepare("SELECT payload,seen FROM finder_profiles WHERE appid=? AND seen>? AND (normalized=? OR instr(normalized,?)>0 OR instr(?,normalized)>0 OR substr(normalized,1,2)=substr(?,1,2)) ORDER BY (normalized=?) DESC,seen DESC LIMIT 200").bind(appid,now-812000000,n,n,n,n,n).all()).results;return rows.map(r=>{let p=JSON.parse(r.payload),fresh=now-r.seen<90000;return {...p,similarity:score(nick,p.nick),playing:fresh&&p.playing,owned:!!p.owned,hours:p.owned?p.hours:null,cached:true,seen:r.seen}}).filter(p=>p.similarity>=70&&(mode!=='playing'||p.playing)).sort((a,b)=>Number(b.playing)-Number(a.playing)||Number(b.owned)-Number(a.owned)||b.similarity-a.similarity).slice(0,40)}
async function hybrid(db,nick,appid,mode,key){await dbInit(db);let now=Date.now(),q=JSON.stringify([nick,appid,mode]),saved=await db.prepare("SELECT payload FROM finder_queries WHERE q=? AND expires>?").bind(q,now).first();if(saved){let data=JSON.parse(saved.payload);return {...data,warnings:[...data.warnings,'Resultado recente do banco D1.']}}let local=await dbSearch(db,nick,appid,mode),fallback=message=>({players:local,checked:local.length,unknown:local.filter(p=>!p.owned&&!p.playing).length,warnings:[message,'Dados armazenados: atividade ao vivo só é exibida por 90 segundos.']});let blocks=(await db.prepare("SELECT id,until FROM finder_control WHERE id LIKE 'cooldown:%' AND until>?").bind(now).all()).results;for(let row of blocks){let host=row.id.slice(9);cooldowns.set(host,Math.max(cooldowns.get(host)||0,row.until))}if(local.some(p=>p.similarity>=95&&(mode==='playing'?p.playing:p.owned||p.playing)))return fallback('Correspondência encontrada no banco D1, sem nova chamada à Steam.');let token=crypto.randomUUID(),lease=await db.prepare("INSERT INTO finder_control(id,until,token) VALUES('search',?,?) ON CONFLICT(id) DO UPDATE SET until=excluded.until,token=excluded.token WHERE finder_control.until<=?").bind(now+180000,token,now).run();if(!lease.meta.changes){if(local.length)return fallback('Outra consulta Steam está em andamento.');throw new SearchBusy()}try{let data=await search(nick,appid,mode,key),seen=Date.now();let items=data.players.filter(p=>/^\d{17}$/.test(p.id));let stmts=items.map(p=>db.prepare("INSERT INTO finder_profiles(id,appid,nick,normalized,payload,seen) VALUES(?,?,?,?,?,?) ON CONFLICT(id,appid) DO UPDATE SET nick=excluded.nick,normalized=excluded.normalized,payload=excluded.payload,seen=excluded.seen").bind(p.id,appid,p.nick,norm(p.nick),JSON.stringify(p),seen));if(stmts.length)await db.batch(stmts);let merged=new Map(local.map(p=>[p.id,p]));for(let p of data.players)merged.set(p.id,p);data.players=[...merged.values()].sort((a,b)=>Number(b.playing)-Number(a.playing)||Number(b.owned)-Number(a.owned)||b.similarity-a.similarity);if(data.warnings.some(w=>w.includes('HTTP 429')||w.includes('pausa preventiva'))){for(let [host,until] of cooldowns){if(until>Date.now())await db.prepare("INSERT INTO finder_control(id,until,token) VALUES(?,?,'') ON CONFLICT(id) DO UPDATE SET until=max(until,excluded.until)").bind('cooldown:'+host,until).run()}}else{await db.prepare("INSERT INTO finder_queries(q,payload,expires) VALUES(?,?,?) ON CONFLICT(q) DO UPDATE SET payload=excluded.payload,expires=excluded.expires").bind(q,JSON.stringify(data),seen+90000).run()}await db.batch([db.prepare("DELETE FROM finder_profiles WHERE seen<?").bind(seen-812000000),db.prepare("DELETE FROM finder_queries WHERE expires<=?").bind(seen)]);return data}catch(e){if(e instanceof SteamRateLimit&&!e.cached){await db.prepare("INSERT INTO finder_control(id,until,token) VALUES(?,?,'') ON CONFLICT(id) DO UPDATE SET until=max(until,excluded.until)").bind('cooldown:'+e.source,e.until).run()}if(local.length)return fallback('Consulta externa indisponível; exibindo dados armazenados.');throw e}finally{await db.prepare("DELETE FROM finder_control WHERE id='search' AND token=?").bind(token).run()}}
// Public achievements via the existing private Worker secret. No key reaches the browser.
async function achievementRoute(u,env,json){
  const appid=u.searchParams.get('appid')||'',steamid=u.searchParams.get('steamid')||'',progress=u.pathname==='/api/achievement-progress';
  if(!/^\d{1,10}$/.test(appid)||progress&&!/^\d{17}$/.test(steamid))return json({error:'Informe um jogo e, para sincronizar, um SteamID64 válido.'},400);
  if(!env.STEAM_API_KEY)return json({error:'Configure o segredo STEAM_API_KEY no Cloudflare.'},503);
  const params=new URLSearchParams({appid});if(progress)params.set('steamid',steamid);
  const cacheKey=new Request(u.origin+'/__cache/hub-v3'+u.pathname+'?'+params);
  const hit=await caches.default.match(cacheKey);if(hit)return json(await hit.json());
  if(env.DB){try{const rows=(await env.DB.prepare("SELECT id,until FROM finder_control WHERE id='cooldown:api.steampowered.com' AND until>?").bind(Date.now()).all()).results;for(const row of rows)cooldowns.set('api.steampowered.com',Math.max(cooldowns.get('api.steampowered.com')||0,row.until))}catch{}}
  const root='https://api.steampowered.com/ISteamUserStats/';
  let data;
  try{
    if(progress){
      const result=await req(root+'GetPlayerAchievements/v1/?'+new URLSearchParams({key:env.STEAM_API_KEY,appid,steamid,l:'brazilian'}));
      if(!result.playerstats?.success)return json({error:'Não foi possível sincronizar. Confira o SteamID64 e deixe os detalhes dos jogos públicos.'},422);
      data=(result.playerstats.achievements||[]).filter(a=>a.achieved===1).map(a=>a.apiname);
    }else{
      const result=await req(root+'GetSchemaForGame/v2/?'+new URLSearchParams({key:env.STEAM_API_KEY,appid,l:'brazilian'}));
      const schema=result.game?.availableGameStats?.achievements||[];
      const rates=new Map();
      if(schema.length){try{const global=await req(root+'GetGlobalAchievementPercentagesForApp/v2/?'+new URLSearchParams({gameid:appid}));for(const a of global.achievementpercentages?.achievements||[])rates.set(a.name,a.percent)}catch(e){if(e instanceof SteamRateLimit)throw e;}}
      const rows=schema.map(a=>({id:a.name,title:a.displayName||a.name,description:typeof a.description==='string'?a.description.trim():'',percent:rates.get(a.name)??null,icon:a.icon||'',hidden:!!a.hidden}));
      // The display-oriented Steam endpoint often supplies hidden achievement descriptions omitted by GetSchemaForGame.
      let supplementalAvailable=true;
      for(const language of ['brazilian','english']){
        if(language==='english'&&!rows.some(a=>!a.description))break;
        if(!supplementalAvailable)break;
        try{
          const extra=await req('https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?'+new URLSearchParams({key:env.STEAM_API_KEY,appid,language}));
          const payload=extra.response||extra;
          const list=payload.achievements||[];
          const groups=new Map((payload.groups||[]).filter(g=>Number.isInteger(Number(g.groupid))&&/^\d{1,10}$/.test(String(g.dlcappid))&&Number(g.dlcappid)>0&&String(g.dlcappid)!==appid&&g.archived!==true&&g.developeronly!==true).map(g=>[String(g.groupid),g]));
          const byAchievement=new Map(list.filter(a=>typeof a.internal_name==='string').map(a=>[a.internal_name.toUpperCase(),a]));
          // Match official achievement IDs to Steam's explicit DLC sets, never guess from names.
          for(const row of rows){
            if(row.dlc)continue;
            const detail=byAchievement.get(String(row.id).toUpperCase());
            const group=detail&&groups.get(String(detail.groupid));
            if(group&&group.localized_name){const id=String(group.dlcappid);row.dlc={id,name:String(group.localized_name),image:'https://cdn.cloudflare.steamstatic.com/steam/apps/'+id+'/header.jpg'}}
          }
          const descriptions=new Map(list.filter(a=>typeof a.internal_name==='string'&&typeof a.localized_desc==='string'&&a.localized_desc.trim()).map(a=>[a.internal_name.toUpperCase(),a.localized_desc.trim()]));
          for(const row of rows){if(!row.description&&descriptions.has(String(row.id).toUpperCase())){row.description=descriptions.get(String(row.id).toUpperCase());row.descriptionLanguage=language}}
        }catch(e){
          supplementalAvailable=false;
          if(env.DB&&e instanceof SteamRateLimit&&!e.cached){try{await env.DB.prepare("INSERT INTO finder_control(id,until,token) VALUES(?,?,'') ON CONFLICT(id) DO UPDATE SET until=max( COALESCE(finder_control.until,0),excluded.until)").bind('cooldown:'+e.source,e.until).run()}catch{}}
          console.warn('Steam achievement supplementary descriptions unavailable');
        }
      }
      // If the additional endpoint is unavailable or a localization is missing, try the official English schema unless rate-limited.
      if(rows.some(a=>!a.description)&&!(cooldowns.get('api.steampowered.com')>Date.now())){
        try{
          const en=await req(root+'GetSchemaForGame/v2/?'+new URLSearchParams({key:env.STEAM_API_KEY,appid,l:'english'}));
          const byId=new Map((en.game?.availableGameStats?.achievements||[]).filter(a=>typeof a.description==='string'&&a.description.trim()).map(a=>[String(a.name).toUpperCase(),a.description.trim()]));
          for(const row of rows){if(!row.description&&byId.has(String(row.id).toUpperCase())){row.description=byId.get(String(row.id).toUpperCase());row.descriptionLanguage='english'}}
        }catch(e){console.warn('Steam English achievement descriptions unavailable')}
      }
      data={source:'Steam Web API',descriptionVersion:3,rows};
    }
  }catch(e){
    if(env.DB&&e instanceof SteamRateLimit&&!e.cached){try{await env.DB.prepare("INSERT INTO finder_control(id,until,token) VALUES(?,?,'') ON CONFLICT(id) DO UPDATE SET until=max(until,excluded.until)").bind('cooldown:'+e.source,e.until).run()}catch{}}
    throw e;
  }
  try{await caches.default.put(cacheKey,Response.json(data,{headers:{'Cache-Control':'public, max-age='+(progress?60:data.rows.some(a=>!a.description)?300:1800)}}))}catch{}
  return json(data);
}

// Steam OpenID 2.0: validate the provider's assertion before issuing a signed session.
const OPENID_ENDPOINT='https://steamcommunity.com/openid/login';
const SESSION_COOKIE='__Host-steamhub-session', STATE_COOKIE='__Host-steamhub-state';
const AUTH_NS='http://specs.openid.net/auth/2.0';
const AUTH_TTL=7*24*60*60;
const textEncoder=new TextEncoder();
function authSecret(env){return env.STEAM_SESSION_SECRET||env.STEAM_API_KEY||''}
function b64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_')}
function unb64url(value){if(!/^[\w-]+$/.test(value))throw Error('Invalid token');return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0))}
async function authKey(env,purpose){return crypto.subtle.importKey('raw',textEncoder.encode('steam-hub/v1/'+purpose+':'+authSecret(env)),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function signToken(env,purpose,value){let payload=b64url(textEncoder.encode(JSON.stringify(value))),signature=await crypto.subtle.sign('HMAC',await authKey(env,purpose),textEncoder.encode(payload));return payload+'.'+b64url(new Uint8Array(signature))}
async function readToken(env,purpose,token){try{if(!authSecret(env)||!token||token.length>3800)return null;let parts=token.split('.');if(parts.length!==2)return null;let [payload,signature]=parts;if(!await crypto.subtle.verify('HMAC',await authKey(env,purpose),unb64url(signature),textEncoder.encode(payload)))return null;let value=JSON.parse(new TextDecoder().decode(unb64url(payload)));return Number.isFinite(value.exp)&&value.exp>Date.now()?value:null}catch{return null}}
function getCookie(request,name){return (request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||''}
function authCookie(name,value,age){return name+'='+value+'; Path=/; Max-Age='+age+'; HttpOnly; Secure; SameSite=Lax'}
function authRedirect(url,cookies=[]){const headers=new Headers({'Location':url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(null,{status:303,headers})}
function allowedNext(value){return ['/','/finder','/finder.html','/achievements','/achievements.html'].includes(value)?value:'/'}
async function sessionFrom(request,env){let p=await readToken(env,'session',getCookie(request,SESSION_COOKIE));return p&&/^\d{17}$/.test(p.steamid)&&typeof p.name==='string'?p:null}
async function steamAuth(request,u,env,json){
  const path=u.pathname;
  if(path==='/api/session'){if(request.method!=='GET')return json({error:'Método inválido.'},405);let session=await sessionFrom(request,env);return json(session?{authenticated:true,steamid:session.steamid,name:session.name,avatar:session.avatar}:{authenticated:false})}
  if(path==='/auth/steam/logout'){
    if(request.method!=='POST'||request.headers.get('Origin')!==u.origin)return json({error:'Solicitação inválida.'},403);
    return new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','Set-Cookie':authCookie(SESSION_COOKIE,'',0)}})
  }
  if(request.method!=='GET')return json({error:'Método inválido.'},405);
  if(!authSecret(env))return json({error:'Configure STEAM_API_KEY ou STEAM_SESSION_SECRET no Cloudflare.'},503);
  if(u.protocol!=='https:')return json({error:'O login Steam exige HTTPS.'},400);
  if(path==='/auth/steam/login'){
    let state=b64url(crypto.getRandomValues(new Uint8Array(24))),next=allowedNext(u.searchParams.get('next')),returnTo=u.origin+'/auth/steam/callback?state='+state;
    let token=await signToken(env,'state',{state,next,exp:Date.now()+10*60*1000});
    const params=new URLSearchParams({'openid.ns':AUTH_NS,'openid.mode':'checkid_setup','openid.return_to':returnTo,'openid.realm':u.origin+'/','openid.identity':AUTH_NS+'/identifier_select','openid.claimed_id':AUTH_NS+'/identifier_select'});
    return authRedirect(OPENID_ENDPOINT+'?'+params,[authCookie(STATE_COOKIE,token,600)])
  }
  if(path!=='/auth/steam/callback')return json({error:'Rota inválida.'},404);
  const txn=await readToken(env,'state',getCookie(request,STATE_COOKIE));
  const reject=msg=>authRedirect(allowedNext(txn?.next)+'?login='+encodeURIComponent(msg),[authCookie(STATE_COOKIE,'',0)]);
  const q=u.searchParams;
  if(!txn||q.get('state')!==txn.state)return reject('expired');
  if(q.get('openid.mode')==='cancel')return reject('cancelled');
  const required=['ns','mode','op_endpoint','claimed_id','identity','return_to','response_nonce','assoc_handle','signed','sig'];
  if(required.some(k=>q.getAll('openid.'+k).length!==1))return reject('invalid');
  if(q.get('openid.ns')!==AUTH_NS||q.get('openid.mode')!=='id_res'||q.get('openid.op_endpoint')!==OPENID_ENDPOINT)return reject('invalid');
  const identity=q.get('openid.claimed_id'),match=identity.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);
  if(!match||identity!==q.get('openid.identity')||q.get('openid.return_to')!==u.origin+'/auth/steam/callback?state='+txn.state)return reject('invalid');
  const signed=new Set(q.get('openid.signed').split(','));
  if(['op_endpoint','claimed_id','identity','return_to','response_nonce','assoc_handle'].some(k=>!signed.has(k)))return reject('invalid');
  const nonce=q.get('openid.response_nonce'),stamp=Date.parse(nonce.slice(0,20));
  if(!Number.isFinite(stamp)||Math.abs(Date.now()-stamp)>10*60*1000)return reject('expired');
  const params=new URLSearchParams();for(const [key,value] of q){if(key.startsWith('openid.'))params.append(key,value)}params.set('openid.mode','check_authentication');
  // Workers with compatibility dates before 2026-12-22 may reject redirect:"error".
  // Manual mode is supported without a flag and never forwards the signed assertion.
  let check;
  try{
    check=await fetch(OPENID_ENDPOINT,{method:'POST',body:params,headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'text/plain'},redirect:'manual',signal:AbortSignal.timeout(25000)});
    if(check.status===429){console.warn('Steam OpenID: upstream rate limit');return reject('rate_limited')}
    if(check.status>=300&&check.status<400){console.warn('Steam OpenID: unexpected redirect',check.status);return reject('redirect')}
    if(!check.ok){console.warn('Steam OpenID: upstream HTTP',check.status);return reject('http_'+check.status)}
    const lines=(await check.text()).split(/\r?\n/).map(line=>line.trim());
    if(!lines.includes('is_valid:true')){console.warn('Steam OpenID: invalid or unexpected assertion response');return reject(lines.includes('is_valid:false')?'invalid':'unexpected')}
  }catch(e){console.warn('Steam OpenID: verification request failed',e?.name||'Error');return reject(e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'unavailable')}
  let steamid=match[1], name='Steam '+steamid.slice(-8),avatar='';
  if(env.STEAM_API_KEY){try{const result=await req('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?'+new URLSearchParams({key:env.STEAM_API_KEY,steamids:steamid}));const p=result.response?.players?.find(p=>p.steamid===steamid);if(p){name=String(p.personaname||name).slice(0,120);let url=new URL(p.avatarfull);if(url.protocol==='https:'&&url.href.length<512)avatar=url.href}}catch{}}
  const session=await signToken(env,'session',{steamid,name,avatar,exp:Date.now()+AUTH_TTL*1000});
  return authRedirect(allowedNext(txn.next),[authCookie(STATE_COOKIE,'',0),authCookie(SESSION_COOKIE,session,AUTH_TTL)]);
}

// Persistent guide library. Account-scoped, write-once by default; explicit updates replace a guide.
async function guideLibrary(request,u,env,json){
  const session=await sessionFrom(request,env);
  if(!session)return json({storage:'local',reason:'login',guides:[]});
  if(!env.GUIDE_STORE&&!env.DB)return json({storage:'local',reason:'database',guides:[]});
  if(!['GET','POST'].includes(request.method))return json({error:'Método inválido.'},405);
  if(request.method==='POST'&&request.headers.get('Origin')!==u.origin)return json({error:'Origem inválida.'},403);
  let appid=u.searchParams.get('appid')||'',entries=[];
  if(request.method==='POST'){
    if(Number(request.headers.get('Content-Length')||0)>120000)return json({error:'Dados muito grandes.'},413);
    try{const body=await request.text();if(body.length>120000)return json({error:'Dados muito grandes.'},413);const data=JSON.parse(body);appid=String(data.appid||'');entries=data.entries;if(!Array.isArray(entries)||!entries.length||entries.length>20)return json({error:'Lote inválido.'},400)}catch{return json({error:'Dados inválidos.'},400)}
  }
  if(!/^\d{1,10}$/.test(appid))return json({error:'Jogo inválido.'},400);
  const normalized=[];
  for(const entry of entries){
    const id=entry?.id,g=entry?.guide;
    if(typeof id!=='string'||!id.trim()||id.length>200||!g||typeof g.summary!=='string'||!g.summary.trim())return json({error:'Guia inválido.'},400);
    const guide={summary:g.summary.trim().slice(0,1100),score:Number.isInteger(g.score)&&g.score>=1&&g.score<=5?g.score:null,warning:typeof g.warning==='string'?g.warning.slice(0,500):'',confidence:['alta','media','baixa'].includes(g.confidence)?g.confidence:'baixa',tutorial:Array.isArray(g.tutorial)?g.tutorial.filter(x=>typeof x==='string'&&x.trim()).slice(0,6).map(x=>x.trim().slice(0,350)):[]};
    normalized.push({id,guide,overwrite:entry.overwrite===true});
  }
  try{
    if(env.GUIDE_STORE){
      const store=env.GUIDE_STORE.get(env.GUIDE_STORE.idFromName(session.steamid+':'+appid));
      const result=await store.fetch('https://internal/guides',request.method==='POST'?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(normalized)}:{method:'GET'});
      if(!result.ok)throw Error('Guide store unavailable');
      return json(await result.json());
    }
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS hub_guides (steamid TEXT NOT NULL, appid TEXT NOT NULL, achievement_id TEXT NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (steamid,appid,achievement_id))").run();
    if(normalized.length){
      const writes=normalized.map(entry=>env.DB.prepare("INSERT INTO hub_guides(steamid,appid,achievement_id,payload,updated) VALUES(?,?,?,?,?) ON CONFLICT(steamid,appid,achievement_id) "+(entry.overwrite?"DO UPDATE SET payload=excluded.payload,updated=excluded.updated":"DO NOTHING")).bind(session.steamid,appid,entry.id,JSON.stringify(entry.guide),Date.now()));
      await env.DB.batch(writes);
    }
    let rows=(await env.DB.prepare("SELECT achievement_id,payload,updated FROM hub_guides WHERE steamid=? AND appid=? LIMIT 5000").bind(session.steamid,appid).all()).results||[];
    if(normalized.length){const ids=new Set(normalized.map(entry=>entry.id));rows=rows.filter(r=>ids.has(r.achievement_id))}
    return json({storage:'account',guides:rows.map(r=>({id:r.achievement_id,guide:JSON.parse(r.payload),updatedAt:r.updated}))});
  }catch(e){console.warn('Steam Hub guide storage unavailable',e?.name||'Error');return json({storage:'local',reason:'unavailable',guides:[]})}
}

// SQLite-backed Durable Object. One isolated store per verified Steam account and game.
export class GuideStore {
  constructor(ctx){this.storage=ctx.storage;this.sql=ctx.storage.sql;this.sql.exec("CREATE TABLE IF NOT EXISTS guides (achievement_id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated INTEGER NOT NULL)")}
  async fetch(request){
    if(new URL(request.url).pathname==='/gemini-credential'){
      if(request.method==='GET')return Response.json((await this.storage.get('gemini-credential'))||null);
      if(request.method==='PUT'){await this.storage.put('gemini-credential',await request.json());return Response.json({ok:true})}
      if(request.method==='DELETE'){await this.storage.delete('gemini-credential');return Response.json({ok:true})}
      return new Response(null,{status:405});
    }
    if(request.method==='POST'){
      const entries=await request.json(),now=Date.now();
      const guides=[];
      for(const entry of entries){
        this.sql.exec("INSERT INTO guides(achievement_id,payload,updated) VALUES(?,?,?) ON CONFLICT(achievement_id) "+(entry.overwrite?"DO UPDATE SET payload=excluded.payload, updated=excluded.updated":"DO NOTHING"),entry.id,JSON.stringify(entry.guide),now);
        const row=this.sql.exec("SELECT achievement_id,payload,updated FROM guides WHERE achievement_id=?",entry.id).toArray()[0];
        if(row)guides.push({id:row.achievement_id,guide:JSON.parse(row.payload),updatedAt:row.updated});
      }
      return Response.json({storage:'account',guides});
    }
    if(request.method!=='GET')return new Response(null,{status:405});
    const rows=this.sql.exec("SELECT achievement_id,payload,updated FROM guides").toArray();
    return Response.json({storage:'account',guides:rows.map(r=>({id:r.achievement_id,guide:JSON.parse(r.payload),updatedAt:r.updated}))});
  }
}

// Gemini credentials belong to the authenticated account, encrypted at rest in its own Durable Object.
const GEMINI_ROOT='https://generativelanguage.googleapis.com/v1beta/';
async function geminiEncryptionKey(env){const material=await crypto.subtle.sign('HMAC',await authKey(env,'gemini-credential-v1'),textEncoder.encode('AES-GCM encryption key'));return crypto.subtle.importKey('raw',material,{name:'AES-GCM'},false,['encrypt','decrypt'])}
async function sealGemini(env,steamid,key){const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:textEncoder.encode(steamid)},await geminiEncryptionKey(env),textEncoder.encode(key));return {iv:b64url(iv),cipher:b64url(new Uint8Array(cipher))}}
async function openGemini(env,steamid,record){const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64url(record.iv),additionalData:textEncoder.encode(steamid)},await geminiEncryptionKey(env),unb64url(record.cipher));return new TextDecoder().decode(plain)}
function geminiModelNames(models){return Array.from(new Set((Array.isArray(models)?models:[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')&&/^models\/gemini-[a-z0-9.-]+$/.test(m.name||'')&&!/(?:image|audio|tts|live|embedding|research|robotics|transcribe|omni)/i.test(m.name)).map(m=>m.name.slice(7)))).slice(0,60)}
function geminiFailure(status){const messages={400:'O Gemini recusou a solicitação. Confira a chave e o modelo selecionado.',401:'A chave do Google Gemini não foi aceita.',403:'A chave ou o projeto não tem acesso ao Gemini. Confira as permissões no Google AI Studio.',404:'Modelo indisponível. Atualize a lista de modelos nas configurações.',429:'O limite de uso do Gemini foi atingido. Confira a cota no Google AI Studio; nenhuma troca automática de modelo será feita.',500:'O Google Gemini está temporariamente indisponível.',503:'O Google Gemini está temporariamente indisponível.'};return messages[status]||'O Google Gemini não respondeu corretamente.'}
async function geminiRequest(path,key,body){
 const response=await fetch(GEMINI_ROOT+path,{method:body?'POST':'GET',headers:{'x-goog-api-key':key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(100000)});
 // Do not expose upstream payloads/errors, URLs with secrets, or request headers.
 if(!response.ok){await response.body?.cancel();const error=Error(geminiFailure(response.status));error.status=[400,401,403,404,429,503].includes(response.status)?response.status:502;throw error}return response.json()
}
async function listGeminiModels(key){let names=[],pageToken='';for(let i=0;i<3;i++){const params=new URLSearchParams({pageSize:'100'});if(pageToken)params.set('pageToken',pageToken);const data=await geminiRequest('models?'+params,key);names.push(...geminiModelNames(data.models));pageToken=typeof data.nextPageToken==='string'?data.nextPageToken:'';if(!pageToken)break}return [...new Set(names)].slice(0,60)}
function unpackGemini(data){const c=data?.candidates?.[0];if(!c||!Array.isArray(c.content?.parts))throw Error('O Gemini não retornou uma resposta utilizável.');const response=c.content.parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');if(!response.trim())throw Error('O Gemini não retornou texto. Tente outro modelo disponível.');return {response,done_reason:c.finishReason==='MAX_TOKENS'?'length':'stop'}}
async function geminiRoute(request,u,env,json){
 const session=await sessionFrom(request,env);if(!session)return json({error:'Entre com sua conta Steam para salvar e usar a chave do Gemini.'},401);
 if(!env.GUIDE_STORE||!authSecret(env))return json({error:'Armazenamento seguro de chaves indisponível.'},503);
 if(u.protocol!=='https:')return json({error:'A configuração do Gemini exige HTTPS.'},400);
 if(request.method!=='GET'&&request.headers.get('Origin')!==u.origin)return json({error:'Origem inválida.'},403);
 const action=u.pathname.split('/').at(-1),method=request.method,store=env.GUIDE_STORE.get(env.GUIDE_STORE.idFromName(session.steamid+':gemini-v1')),internal='https://internal/gemini-credential';
 const load=async()=>{const result=await store.fetch(internal,{method:'GET'});if(!result.ok)throw Error('Armazenamento indisponível.');return result.json()};
 const put=async value=>{const result=await store.fetch(internal,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});if(!result.ok)throw Error('Não foi possível salvar a configuração.')};
 const safeConfig=value=>({configured:!!value?.cipher,models:Array.isArray(value?.models)?value.models:[]});
 try{
   if(action==='config'&&method==='GET')return json(safeConfig(await load()));
   if(action==='config'&&method==='DELETE'){const result=await store.fetch(internal,{method:'DELETE'});if(!result.ok)throw Error('Não foi possível remover a chave.');return json({configured:false,models:[]})}
   if(method!=='POST'||!['config','models','generate'].includes(action))return json({error:'Método inválido.'},405);
   if(Number(request.headers.get('Content-Length')||0)>100000)return json({error:'Solicitação muito grande.'},413);
   const raw=await request.text();if(raw.length>100000)return json({error:'Solicitação muito grande.'},413);
   let body;try{body=JSON.parse(raw)}catch{return json({error:'Solicitação inválida.'},400)}
   if(action==='config'){
     // Google now issues authorization keys (e.g. AQ.…) as well as legacy standard keys.
     // Only validate safe header syntax here; Google is the authority on credential validity.
     let key=typeof body.key==='string'?body.key.trim().replace(/^\uFEFF/,''):'';
     key=key.replace(/^(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*/i,'').trim();
     if((key.startsWith('"')&&key.endsWith('"'))||(key.startsWith("'")&&key.endsWith("'")))key=key.slice(1,-1).trim();
     if(!/^[\x21-\x7e]{15,4096}$/.test(key))return json({error:'Cole a chave completa do Google AI Studio, sem espaços ou quebras de linha.'},400);
     const models=await listGeminiModels(key);if(!models.length)return json({error:'Nenhum modelo Gemini de texto disponível para esta chave.'},422);
     const value={...await sealGemini(env,session.steamid,key),models};await put(value);return json(safeConfig(value))
   }
   const record=await load();if(!record?.cipher)return json({error:'Cadastre a chave do Google Gemini nas configurações.'},409);
   let key;try{key=await openGemini(env,session.steamid,record)}catch{return json({error:'A configuração de segurança mudou. Cadastre novamente a chave do Gemini.'},409)}
   if(action==='models'){const models=await listGeminiModels(key);await put({...record,models});return json({configured:true,models})}
   const model=typeof body.model==='string'?body.model:'',prompt=typeof body.prompt==='string'?body.prompt:'';
   if(!record.models?.includes(model)||!/^gemini-[a-z0-9.-]+$/.test(model)||!prompt.trim()||prompt.length>65000)return json({error:'Modelo ou texto inválido. Atualize os modelos nas configurações.'},400);
   const maxOutputTokens=Math.min(8192,Math.max(1024,Math.round(Number(body.maxTokens)||1024)*3));
   const generationConfig={temperature:Math.max(0,Math.min(1,Number(body.temperature)||0)),maxOutputTokens,responseMimeType:'application/json'};
   const data=await geminiRequest('models/'+model+':generateContent',key,{contents:[{role:'user',parts:[{text:prompt}]}],generationConfig});
   return json({...unpackGemini(data),provider:'gemini',model})
 }catch(e){return json({error:e?.status?geminiFailure(e.status):e?.name==='TimeoutError'||e?.name==='AbortError'?'O Google Gemini demorou demais para responder.':'Não foi possível concluir a operação com o Gemini. Confira a chave e o modelo.'},e?.status||502)}
}

// Personal dashboard: only the authenticated Steam account is queried. A bounded, private-to-account cache prevents repeated Steam calls.
const DASHBOARD_GAME_LIMIT=4,DASHBOARD_ACHIEVEMENT_LIMIT=12,DASHBOARD_FRESH_MS=300000;
function dashboardGame(raw){const id=String(raw?.appid||'');if(!/^\d{1,10}$/.test(id)||!raw?.name)return null;return {appid:id,name:String(raw.name).slice(0,160),minutes:Math.max(0,Number(raw.playtime_forever)||0),recentMinutes:Math.max(0,Number(raw.playtime_2weeks)||0),completed:null,total:null}}
function dashboardUnlocked(list,game){
 return (Array.isArray(list)?list:[]).filter(a=>a.achieved===1&&typeof a.apiname==='string'&&Number.isFinite(Number(a.unlocktime))&&Number(a.unlocktime)>0).map(a=>({appid:game.appid,game:game.name,id:a.apiname.slice(0,150),title:typeof a.name==='string'?a.name.slice(0,160):'',description:typeof a.description==='string'?a.description.slice(0,300):'',unlockedAt:Number(a.unlocktime),icon:''}))
}
async function dashboardRoute(request,u,env,json){
 if(request.method!=='GET')return json({error:'Método inválido.'},405);
 const session=await sessionFrom(request,env);if(!session)return json({error:'Entre com sua conta Steam.'},401);
 if(!env.STEAM_API_KEY)return json({error:'Chave Steam indisponível.'},503);
 const steamid=session.steamid,key=new Request(u.origin+'/__cache/hub-dashboard-v1/'+steamid);let saved=null;
 try{const hit=await caches.default.match(key);if(hit)saved=await hit.json()}catch{}
 if(saved&&Date.now()-saved.updatedAt<DASHBOARD_FRESH_MS)return json(saved);
 if(env.DB){try{const rows=(await env.DB.prepare("SELECT id,until FROM finder_control WHERE id='cooldown:api.steampowered.com' AND until>?").bind(Date.now()).all()).results;for(const row of rows)cooldowns.set('api.steampowered.com',Math.max(cooldowns.get('api.steampowered.com')||0,row.until))}catch{}}
 const api=async(path,params)=>{try{return await req('https://api.steampowered.com/'+path+'/?'+new URLSearchParams({key:env.STEAM_API_KEY,...params}))}catch(e){if(env.DB&&e instanceof SteamRateLimit&&!e.cached){try{await env.DB.prepare("INSERT INTO finder_control(id,until,token) VALUES(?,?,'') ON CONFLICT(id) DO UPDATE SET until=max(until,excluded.until)").bind('cooldown:'+e.source,e.until).run()}catch{}}throw e}};
 const saveDashboard=async data=>{try{await caches.default.put(key,Response.json(data,{headers:{'Cache-Control':'public, max-age=1800'}}))}catch{}return json(data)};
 let raw;try{raw=await api('IPlayerService/GetRecentlyPlayedGames/v1',{steamid,count:String(DASHBOARD_GAME_LIMIT)})}catch(e){if(saved)return json({...saved,stale:true,message:'Exibindo a atividade da última sincronização.'});throw e}
 const recent=raw.response||{},games=(Array.isArray(recent.games)?recent.games:[]).slice(0,DASHBOARD_GAME_LIMIT).map(dashboardGame).filter(Boolean);
 if(!games.length)return saveDashboard({games:[],achievements:[],updatedAt:Date.now(),checkedGames:0,partial:false,message:'Nenhum jogo recente disponível. Confira a privacidade dos detalhes dos jogos na Steam.'});
 let unlocked=[],checkedGames=0,partial=false;
 // Keep Steam requests sequential and stop immediately if Steam applies a rate limit.
 for(const game of games){
   try{const result=await api('ISteamUserStats/GetPlayerAchievements/v1',{appid:game.appid,steamid,l:'brazilian'}),stats=result.playerstats;
     if(!stats?.success||!Array.isArray(stats.achievements)){partial=true;continue}
     game.total=stats.achievements.length;game.completed=stats.achievements.filter(a=>a.achieved===1).length;checkedGames++;
     unlocked.push(...dashboardUnlocked(stats.achievements,game));
   }catch(e){partial=true;if(e instanceof SteamRateLimit)break}
 }
 if(!checkedGames&&saved)return json({...saved,stale:true,message:'A Steam não respondeu; exibindo a última sincronização.'});
 unlocked.sort((a,b)=>b.unlockedAt-a.unlockedAt||a.title.localeCompare(b.title));unlocked=unlocked.slice(0,DASHBOARD_ACHIEVEMENT_LIMIT);
 // Reuse the normal game-schema cache when it exists, otherwise request only the schema
 // for games that actually appear in the recent feed. No global rarity lookup is needed.
 for(const appid of new Set(unlocked.map(a=>a.appid))){
   let schema=[];try{const schemaKey=new Request(u.origin+'/__cache/hub-v3/api/achievements?'+new URLSearchParams({appid})),hit=await caches.default.match(schemaKey);if(hit){const data=await hit.json();schema=(data.rows||[]).map(a=>({name:a.id,displayName:a.title,description:a.description,icon:a.icon}))}else{const data=await api('ISteamUserStats/GetSchemaForGame/v2',{appid,l:'brazilian'});schema=data.game?.availableGameStats?.achievements||[]}}catch(e){if(e instanceof SteamRateLimit)break}
   const byId=new Map(schema.map(a=>[String(a.name).toLowerCase(),a]));
   for(const a of unlocked.filter(x=>x.appid===appid)){const meta=byId.get(a.id.toLowerCase());if(meta){a.title=String(meta.displayName||a.title||a.id).slice(0,160);a.description=String(meta.description||a.description||'').slice(0,300);a.icon=/^https:\/\//.test(meta.icon||'')?meta.icon:''}}
 }
 for(const a of unlocked)if(!a.title)a.title=a.id;
 return saveDashboard({games,achievements:unlocked,updatedAt:Date.now(),checkedGames,partial,message:partial?'Alguns jogos não disponibilizaram conquistas à Steam.':unlocked.length?'':'Nenhuma conquista com data de desbloqueio disponível nos jogos recentes.'});
}
export default {async fetch(request,env){let u=new URL(request.url),json=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'no-store'}});try{if(u.pathname.startsWith('/api/ai/gemini/'))return await geminiRoute(request,u,env,json);if(u.pathname==='/api/dashboard')return await dashboardRoute(request,u,env,json);if(u.pathname==='/api/guides')return await guideLibrary(request,u,env,json);if(u.pathname==='/api/session'||u.pathname.startsWith('/auth/steam/'))return await steamAuth(request,u,env,json);if(u.pathname==='/api/achievements'||u.pathname==='/api/achievement-progress')return await achievementRoute(u,env,json);if(u.pathname==='/health')return json({version:'3.4',database:!!env.DB,steamKeyConfigured:!!env.STEAM_API_KEY});if(u.pathname==='/games'){let q=(u.searchParams.get('q')||'').trim().slice(0,180);if(q.length<2)return json([]);let k=new Request(u.origin+'/__cache/hub-games?'+new URLSearchParams({q})),hit=await caches.default.match(k);if(hit)return json(await hit.json());let direct=q.match(/^\d{1,10}$/)?.[0]||q.match(/steampowered\.com\/app\/(\d{1,10})/i)?.[1],out;if(direct){let d=await req('https://store.steampowered.com/api/appdetails?'+new URLSearchParams({appids:direct,l:'brazilian'}));let g=d[direct]?.data;out=g?[{id:Number(direct),name:g.name}]:[]}else{let d=await req('https://store.steampowered.com/api/storesearch/?'+new URLSearchParams({term:q,l:'brazilian',cc:'BR'}));out=(d.items||[]).filter(x=>x.type==='app').map(x=>({id:x.id,name:x.name}))}try{await caches.default.put(k,Response.json(out,{headers:{'Cache-Control':'public, max-age=900'}}))}catch{}return json(out)}if(u.pathname==='/search'){let nick=(u.searchParams.get('nick')||'').trim(),appid=u.searchParams.get('appid')||'',mode=u.searchParams.get('mode');if(nick.length<2||nick.length>180||!/^\d{1,10}$/.test(appid))return json({error:'Informe nick e jogo válidos.'},400);if(!env.STEAM_API_KEY)return json({error:'Configure o segredo STEAM_API_KEY no Cloudflare.'},503);let cacheKey=new Request(u.origin+'/__cache/search?'+new URLSearchParams({nick,appid,mode:mode||'either'}));let cached=env.DB?null:await caches.default.match(cacheKey);if(cached)return json(await cached.json());let data=env.DB?await hybrid(env.DB,nick,appid,mode,env.STEAM_API_KEY):await search(nick,appid,mode,env.STEAM_API_KEY);if(!env.DB)data.warnings.push('Banco D1 ainda não conectado.');if(!env.DB&&!data.warnings.some(w=>w.includes('HTTP 429')||w.includes('pausa preventiva'))){await caches.default.put(cacheKey,Response.json(data,{headers:{'Cache-Control':'public, max-age=90'}}))}return json(data)}return env.ASSETS.fetch(request)}catch(e){if(e instanceof SearchBusy)return json({error:e.message,code:'SEARCH_BUSY'},409);if(e instanceof SteamRateLimit)return Response.json({error:e.message,retryAfter:e.seconds,source:e.source,code:e.cached?'LOCAL_COOLDOWN':'STEAM_HTTP_429'},{status:429,headers:{'Retry-After':String(e.seconds),'Cache-Control':'no-store'}});return json({error:e.message},502)}}};

