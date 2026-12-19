(() => {
  const nav=document.querySelector('.hubnav');
  if(!nav)return;
  const account=document.createElement('div');account.className='hub-account';nav.append(account);
  const next=()=>encodeURIComponent(location.pathname);
  const link=(text,href,cls)=>{const a=document.createElement('a');a.className=cls;a.textContent=text;a.href=href;return a};
  function guest(){account.replaceChildren(link('Entrar com Steam','/auth/steam/login?next='+next(),'steam-login'))}
  function user(profile){
    const wrap=document.createElement('div');wrap.className='hub-user';
    const button=document.createElement('button');button.className='hub-user-button';button.type='button';button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Conta Steam: '+profile.name);
    if(/^https:\/\//.test(profile.avatar||'')){const img=document.createElement('img');img.src=profile.avatar;img.alt='';button.append(img)}else{const icon=document.createElement('span');icon.className='hub-avatar-placeholder';icon.textContent=(profile.name||'S').slice(0,1).toUpperCase();button.append(icon)}
    const name=document.createElement('span');name.className='hub-name';name.textContent=profile.name;button.append(name);
    const menu=document.createElement('div');menu.className='hub-user-menu';menu.hidden=true;
    const profileLink=link('Meu perfil Steam','https://steamcommunity.com/profiles/'+profile.steamid,'');profileLink.target='_blank';profileLink.rel='noopener noreferrer';
    const logout=document.createElement('button');logout.type='button';logout.textContent='Sair da conta';
    logout.onclick=async()=>{logout.disabled=true;try{const r=await fetch('/auth/steam/logout',{method:'POST'});if(!r.ok)throw Error();location.reload()}catch{logout.textContent='Falha ao sair. Tente novamente';logout.disabled=false}};
    button.onclick=()=>{menu.hidden=!menu.hidden;button.setAttribute('aria-expanded',String(!menu.hidden))};
    document.addEventListener('click',e=>{if(!wrap.contains(e.target)){menu.hidden=true;button.setAttribute('aria-expanded','false')}});document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.hidden=true;button.setAttribute('aria-expanded','false')}});
    menu.append(profileLink,logout);wrap.append(button,menu);account.replaceChildren(wrap);
  }
  account.textContent='Conectando…';
  fetch('/api/session',{cache:'no-store',credentials:'same-origin'}).then(async r=>{if(!r.ok)throw Error();return r.json()}).then(profile=>{if(profile.authenticated)user(profile);else guest();window.steamHubSession=profile;window.dispatchEvent(new CustomEvent('steamhub:session',{detail:profile}))}).catch(()=>{guest();window.steamHubSession={authenticated:false};window.dispatchEvent(new CustomEvent('steamhub:session',{detail:window.steamHubSession}))});
  const status=new URLSearchParams(location.search).get('login');
  if(status){const messages={expired:'O login expirou. Tente novamente.',cancelled:'Login Steam cancelado.',invalid:'Não foi possível validar o login Steam. Tente novamente.',unavailable:'Não foi possível conectar à Steam para confirmar o login. Tente novamente.',rate_limited:'A Steam limitou temporariamente os logins (HTTP 429). Aguarde alguns minutos.',redirect:'A Steam redirecionou a confirmação do login inesperadamente. Tente novamente.',unexpected:'A Steam retornou uma resposta inesperada. Tente novamente.',timeout:'A confirmação com a Steam excedeu o tempo limite. Tente novamente.'};const p=document.createElement('div');p.className='hub-auth-notice';p.setAttribute('role','status');p.textContent=messages[status]||(/^http_\d{3}$/.test(status)?'A Steam retornou HTTP '+status.slice(5)+'. Tente novamente mais tarde.':'Não foi possível entrar.');nav.after(p);const url=new URL(location.href);url.searchParams.delete('login');history.replaceState(null,'',url)}
})();
