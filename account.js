// Rare Air accounts: optional sign-in (Google or email + password), username,
// stats synced across devices, and the daily leaderboard.
// Needs SUPABASE_URL and SUPABASE_ANON_KEY (set in index.html) and supabase-js.
(function(){
  const X=window.RAX,{$,esc,store,today,hist,rng,shuffle,CATS,PLAYS,MISS,build,ac,ask,view,simInfo}=X;
  const ACCT={sb:null,user:null,profile:null,board:[],syncTimer:null};
  window.RAacct=ACCT;
  const SYNC_KEYS=k=>k==='db-hist'||k==='db-best'||k==='db-stats'||k==='db-unl'||k.startsWith('db-hist-');

  // ---------- UI ----------
  const css=`
  @media(max-width:400px){.tagl{display:none}#acctBtn{max-width:110px}}
  #acctBtn{max-width:160px;overflow:hidden;text-overflow:ellipsis}
  #acctBtn .av{width:22px;height:22px;flex:none;display:block;filter:drop-shadow(0 0 6px rgba(255,90,60,.55))}
  #acctBtn[data-in] {border-color:rgba(255,90,60,.45)}
  .af{display:grid;gap:10px;margin:4px 0 14px}
  .af input{width:100%;padding:13px 14px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid var(--line2);font-size:16px;color:var(--ink)}
  .af input:focus{outline:none;border-color:var(--hot)}
  .gbtn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:50px;border-radius:14px;background:#fff;color:#1f1f1f;font-weight:700}
  .gbtn svg{width:20px;height:20px}
  .aor{display:flex;align-items:center;gap:10px;color:var(--mute);font-size:13px;margin:14px 0 4px}
  .aor:before,.aor:after{content:"";flex:1;height:1px;background:var(--line2)}
  .amsg{font-size:14px;min-height:20px;color:var(--mute)}
  .amsg.err{color:#ff8a73}.amsg.ok{color:var(--lime)}
  .alinks{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--mute)}
  .alinks button{color:var(--ink);font-weight:600;text-decoration:underline;text-underline-offset:3px}
  .arow{display:flex;gap:10px;flex-wrap:wrap}
  .arow .btn{flex:1}
  .lb{margin-top:14px;padding:20px}
  .lb h3{font-size:28px;text-transform:uppercase;margin:0}
  .lbh{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:12px}
  .lbl{list-style:none;margin:0;padding:0;display:grid;gap:6px}
  .lbl li{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid var(--line)}
  .lbl li.me{border-color:var(--lime);background:rgba(198,255,61,.08)}
  .lbl li.gap{background:none;border:0;padding:0 12px;color:var(--mute);display:block;text-align:center}
  .lbl .rk{font-family:"Big Shoulders Display",sans-serif;font-weight:900;font-size:22px;color:var(--mute)}
  .lbl li:nth-child(1) .rk{color:#ffd34d}.lbl li:nth-child(2) .rk{color:#d5dde8}.lbl li:nth-child(3) .rk{color:#e09a5c}
  .lbl .nm{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lbl .sc{font-family:"Big Shoulders Display",sans-serif;font-weight:900;font-size:22px;color:var(--lime)}
  .lbe{color:var(--mute);font-size:15px;margin:0}
  .lbe button{color:var(--ink);font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:10px 4px;margin:-10px 0}
  `;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  const G_ICON='<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  function mount(){
    // Header button
    const hr=document.querySelector('header .hr');
    const b=document.createElement('button');b.className='pill';b.id='acctBtn';b.textContent='Sign in';
    hr.insertBefore(b,hr.firstChild);
    b.addEventListener('click',()=>ACCT.user?openModal('acct'):openModal('signin'));

    // Modal
    const m=document.createElement('div');m.className='modal';m.id='acctM';m.hidden=true;
    m.innerHTML=`<div class="mbox" role="dialog" aria-modal="true" aria-labelledby="acctT">
      <h2 id="acctT">Sign in</h2>
      <div id="acctBody"></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener('click',e=>{if(e.target.id==='acctM')closeModal()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!m.hidden)closeModal()});

    // Leaderboard panel on the home screen, under today's game
    const jumbo=document.getElementById('jumbo');
    const lb=document.createElement('section');lb.className='panel lb';lb.id='lbPanel';
    lb.innerHTML=`<div class="lbh"><h3>Today’s leaderboard</h3><span class="eyebrow" id="lbCount"></span></div><div id="lbBody"><p class="lbe">Loading…</p></div>`;
    jumbo.after(lb);
    lb.addEventListener('click',e=>{const t=e.target.closest('[data-acct]');if(t)openModal(t.dataset.acct)});
  }

  function openModal(kind,msg){
    const m=document.getElementById('acctM'),T=document.getElementById('acctT'),B=document.getElementById('acctBody');
    m.hidden=false;
    if(kind==='signin'||kind==='signup'){
      const up=kind==='signup';
      T.textContent=up?'Create account':'Sign in';
      B.innerHTML=`<p class="eyebrow" style="margin:-4px 0 14px">Save your streak and stats on every device, and get on the daily leaderboard.</p>
        ${ACCT.google?`<button class="gbtn" id="aG">${G_ICON}Continue with Google</button><div class="aor">or use email</div>`:''}
        <form class="af" id="aF" novalidate>
          <input type="email" id="aE" placeholder="Email" autocomplete="email" required>
          <input type="password" id="aP" placeholder="Password${up?' (8+ characters)':''}" autocomplete="${up?'new-password':'current-password'}" required minlength="${up?8:1}">
          <div class="amsg" id="aMsg" role="status"></div>
          <button class="btn main" type="submit" style="background:var(--hot)">${up?'Create account':'Sign in'}</button>
        </form>
        <div class="alinks">
          <button type="button" data-k="${up?'signin':'signup'}">${up?'Have an account? Sign in':'New here? Create account'}</button>
          ${up?'':'<button type="button" data-k="forgot">Forgot password?</button>'}
        </div>`;
      const g=B.querySelector('#aG');if(g)g.onclick=google;
      B.querySelectorAll('[data-k]').forEach(x=>x.onclick=()=>openModal(x.dataset.k));
      B.querySelector('#aF').onsubmit=e=>{e.preventDefault();up?signUp():signIn()};
      setTimeout(()=>B.querySelector('#aE').focus(),30);
    }else if(kind==='forgot'){
      T.textContent='Reset password';
      B.innerHTML=`<form class="af" id="aF" novalidate>
          <p class="eyebrow" style="margin:0">We’ll email you a link to set a new password.</p>
          <input type="email" id="aE" placeholder="Email" autocomplete="email" required>
          <div class="amsg" id="aMsg" role="status"></div>
          <button class="btn main" type="submit" style="background:var(--hot)">Send reset link</button>
        </form>
        <div class="alinks"><button type="button" data-k="signin">Back to sign in</button></div>`;
      B.querySelector('[data-k]').onclick=()=>openModal('signin');
      B.querySelector('#aF').onsubmit=e=>{e.preventDefault();forgot()};
    }else if(kind==='newpass'){
      T.textContent='New password';
      B.innerHTML=`<form class="af" id="aF" novalidate>
          <input type="password" id="aP" placeholder="New password (8+ characters)" autocomplete="new-password" required minlength="8">
          <div class="amsg" id="aMsg" role="status"></div>
          <button class="btn main" type="submit" style="background:var(--hot)">Save password</button>
        </form>`;
      B.querySelector('#aF').onsubmit=e=>{e.preventDefault();newPass()};
    }else if(kind==='username'){
      T.textContent='Pick a username';
      B.innerHTML=`<form class="af" id="aF" novalidate>
          <p class="eyebrow" style="margin:0">This is how you’ll show up on the leaderboard. 3–20 letters, numbers or underscores.</p>
          <input id="aU" placeholder="Username" maxlength="20" autocomplete="nickname" value="${esc(ACCT.profile?ACCT.profile.username:'')}" required>
          <div class="amsg" id="aMsg" role="status"></div>
          <div class="arow"><button class="btn main" type="submit" style="background:var(--hot)">Save</button>${ACCT.profile?'<button class="btn sec" type="button" id="aX">Cancel</button>':'<button class="btn sec" type="button" id="aX">Later</button>'}</div>
        </form>`;
      B.querySelector('#aX').onclick=closeModal;
      B.querySelector('#aF').onsubmit=e=>{e.preventDefault();saveUsername()};
      setTimeout(()=>B.querySelector('#aU').focus(),30);
    }else if(kind==='acct'){
      T.textContent=ACCT.profile?ACCT.profile.username:'Your account';
      B.innerHTML=`<p class="eyebrow" style="margin:-4px 0 16px">Signed in as ${esc(ACCT.user.email||'')}. Your stats and streak sync to this account.</p>
        <div style="display:grid;gap:10px">
          <button class="btn sec" id="aUn">${ACCT.profile?'Change username':'Pick a username'}</button>
          <button class="btn sec" id="aOut">Sign out</button>
          <button class="btn sec" id="aX">Close</button>
        </div>`;
      B.querySelector('#aUn').onclick=()=>openModal('username');
      B.querySelector('#aOut').onclick=signOut;
      B.querySelector('#aX').onclick=closeModal;
    }else if(kind==='info'){
      T.textContent=msg.title;
      B.innerHTML=`<p style="margin:0 0 18px;color:#c4d0de">${esc(msg.text)}</p><button class="btn main" id="aX" style="background:var(--hot)">OK</button>`;
      B.querySelector('#aX').onclick=closeModal;
    }
  }
  function closeModal(){document.getElementById('acctM').hidden=true}
  function say(t,kind){const el=document.getElementById('aMsg');if(el){el.textContent=t;el.className='amsg'+(kind?' '+kind:'')}}
  function busy(on){const b=document.querySelector('#aF button[type=submit]');if(b){b.disabled=on;b.style.opacity=on?.6:1}}
  const val=id=>(document.getElementById(id)||{}).value||'';
  const friendly=e=>{
    const m=(e&&e.message)||String(e);
    if(/invalid login/i.test(m))return 'That email and password don’t match.';
    if(/email not confirmed/i.test(m))return 'Confirm your email first: check your inbox for the link.';
    if(/already registered|already exists/i.test(m))return 'That email already has an account. Try signing in.';
    if(/rate limit|too many/i.test(m))return 'Too many tries. Wait a minute and try again.';
    if(/password/i.test(m)&&/least|short|weak/i.test(m))return 'Pick a longer password (8+ characters).';
    return m;
  };

  // ---------- Auth actions ----------
  const redirect=()=>location.origin+location.pathname;
  async function google(){
    const {error}=await ACCT.sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect()}});
    if(error)say(friendly(error),'err');
  }
  async function signIn(){
    const email=val('aE').trim(),password=val('aP');
    if(!email||!password)return say('Enter your email and password.','err');
    busy(true);say('Signing in…');
    const {error}=await ACCT.sb.auth.signInWithPassword({email,password});
    busy(false);
    if(error)return say(friendly(error),'err');
    closeModal();
  }
  async function signUp(){
    const email=val('aE').trim(),password=val('aP');
    if(!/^\S+@\S+\.\S+$/.test(email))return say('Enter a valid email.','err');
    if(password.length<8)return say('Use at least 8 characters for your password.','err');
    busy(true);say('Creating your account…');
    const {data,error}=await ACCT.sb.auth.signUp({email,password,options:{emailRedirectTo:redirect()}});
    busy(false);
    if(error)return say(friendly(error),'err');
    if(data&&data.session)return closeModal();
    openModal('info',{title:'Check your email',text:`We sent a confirmation link to ${email}. Click it to finish creating your account, then come back here.`});
  }
  async function forgot(){
    const email=val('aE').trim();
    if(!/^\S+@\S+\.\S+$/.test(email))return say('Enter a valid email.','err');
    busy(true);
    const {error}=await ACCT.sb.auth.resetPasswordForEmail(email,{redirectTo:redirect()});
    busy(false);
    if(error)return say(friendly(error),'err');
    say('If that email has an account, a reset link is on its way.','ok');
  }
  async function newPass(){
    const password=val('aP');
    if(password.length<8)return say('Use at least 8 characters.','err');
    busy(true);
    const {error}=await ACCT.sb.auth.updateUser({password});
    busy(false);
    if(error)return say(friendly(error),'err');
    openModal('info',{title:'Password updated',text:'You’re signed in with your new password.'});
  }
  async function signOut(){
    await ACCT.sb.auth.signOut();
    closeModal();
  }
  async function saveUsername(){
    const u=val('aU').trim();
    if(!/^[A-Za-z0-9_]{3,20}$/.test(u))return say('Use 3–20 letters, numbers or underscores.','err');
    busy(true);
    const row={id:ACCT.user.id,username:u};
    const {error}=await ACCT.sb.from('profiles').upsert(row);
    busy(false);
    if(error)return say(/duplicate|unique/i.test(error.message)?'That username is taken. Try another.':friendly(error),'err');
    ACCT.profile=row;headerUI();closeModal();
    await submitToday();loadBoard();fire();
  }

  // ---------- Stats sync ----------
  function localSnapshot(){
    const out={};
    try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&SYNC_KEYS(k))out[k]=store.get(k,null)}}catch(e){}
    return out;
  }
  function merge(a,b){
    const out={...a};
    for(const k in b){
      const x=a[k],y=b[k];
      if(x==null){out[k]=y;continue}
      if(y==null)continue;
      if(k==='db-stats'){
        const big=(y.games||0)>(x.games||0)?y:x;
        out[k]={...big,best:Math.max(x.best||0,y.best||0)};
      }else if(typeof x==='object'&&typeof y==='object'){
        const m={...x};for(const d in y)m[d]=Math.max(Number(m[d])||0,Number(y[d])||0);out[k]=m;
      }
    }
    return out;
  }
  async function pullAndMerge(){
    const {data,error}=await ACCT.sb.from('player_stats').select('data').eq('user_id',ACCT.user.id).maybeSingle();
    if(error)return;
    const merged=merge(localSnapshot(),(data&&data.data)||{});
    for(const k in merged)store.set(k,merged[k]);
    await push(merged);
    // Refresh home/hub numbers unless a game is in progress
    if(document.getElementById('play').hidden&&document.getElementById('res').hidden)X.run.route();
  }
  async function push(snap){
    if(!ACCT.user)return;
    await ACCT.sb.from('player_stats').upsert({user_id:ACCT.user.id,data:snap||localSnapshot(),updated_at:new Date().toISOString()});
  }
  function pushSoon(){clearTimeout(ACCT.syncTimer);ACCT.syncTimer=setTimeout(()=>push(),1500)}
  ACCT.pushSoon=pushSoon;

  // ---------- Leaderboard ----------
  async function submitToday(){
    if(!ACCT.user||!ACCT.profile)return null;
    const s=hist()[today()];
    if(s===undefined)return null;
    const {error}=await ACCT.sb.from('daily_scores').insert({user_id:ACCT.user.id,day:today(),score:Math.max(0,Math.min(500,Math.round(s)))});
    if(error&&!/duplicate|unique/i.test(error.message))return null;
    return true;
  }
  async function loadBoard(){
    const body=document.getElementById('lbBody');if(!body)return;
    const {data,error}=await ACCT.sb.rpc('leaderboard',{p_day:today(),p_limit:10});
    if(error){body.innerHTML='<p class="lbe">The leaderboard couldn’t load. Try again in a bit.</p>';return}
    ACCT.board=data||[];
    const me=ACCT.board.find(r=>r.is_me);
    let html='';
    if(!ACCT.board.length)html='<p class="lbe">No scores yet today. Be the first on the board.</p>';
    else{
      const top=ACCT.board.filter(r=>r.rank<=10),extra=me&&me.rank>10?me:null;
      html='<ol class="lbl">'+top.map(row).join('')+(extra?'<li class="gap">⋯</li>'+row(extra):'')+'</ol>';
    }
    if(!ACCT.user)html+='<p class="lbe" style="margin-top:12px"><button data-acct="signin">Sign in</button> to put your daily score on the board.</p>';
    else if(!ACCT.profile)html+='<p class="lbe" style="margin-top:12px"><button data-acct="username">Pick a username</button> to show up on the board.</p>';
    else if(!me)html+='<p class="lbe" style="margin-top:12px">Finish today’s game to get on the board.</p>';
    body.innerHTML=html;
    document.getElementById('lbCount').textContent='';
  }
  const row=r=>`<li class="${r.is_me?'me':''}"><span class="rk">${r.rank}</span><span class="nm">${esc(r.username)}${r.is_me?' (you)':''}</span><span class="sc">${r.score}</span></li>`;

  const TARGET='<svg class="av" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.5" fill="none" stroke="#fff" stroke-width="2.6"/><circle cx="16" cy="16" r="8" fill="none" stroke="#fff" stroke-width="1.6" opacity=".55"/><path d="M16 1v8M16 23v8M1 16h8M23 16h8" stroke="#fff" stroke-width="1.8" opacity=".6"/><circle cx="16" cy="16" r="4.5" fill="#ff5a3c"/></svg>';
  // Use the username as the default name in "Play a friend"
  function prefillDuel(n){
    if(!ACCT.profile)return;
    const nm=store.get('db-duel-names',{});
    if(!nm.me||!nm.a){store.set('db-duel-names',{...nm,me:nm.me||n,a:nm.a||n})}
    ['dMe','dN1'].forEach(id=>{const el=document.getElementById(id);if(el&&!el.value)el.value=n});
  }
  const fire=()=>document.dispatchEvent(new CustomEvent('ra-acct-change'));
  // ---------- Session ----------
  function headerUI(){
    const b=document.getElementById('acctBtn');if(!b)return;
    if(ACCT.user){
      const n=ACCT.profile?ACCT.profile.username:(ACCT.user.email||'Account').split('@')[0];
      b.innerHTML=TARGET+`<span>${esc(n)}</span>`;
      b.title='Your account';b.dataset.in='1';
      prefillDuel(n);
    }else{b.textContent='Sign in';b.title='Sign in or create an account';delete b.dataset.in}
  }
  async function onUser(user,event){
    const was=ACCT.user&&ACCT.user.id;
    ACCT.user=user||null;
    if(!user){ACCT.profile=null;headerUI();loadBoard();fire();return}
    if(was===user.id&&event!=='SIGNED_IN')return headerUI();
    const {data}=await ACCT.sb.from('profiles').select('id,username').eq('id',user.id).maybeSingle();
    ACCT.profile=data||null;
    headerUI();
    await pullAndMerge();
    await submitToday();
    loadBoard();fire();
    if(!ACCT.profile&&document.getElementById('acctM').hidden)openModal('username');
  }

  // Hook into the game: sync after each finished game, post daily scores, refresh the board on home
  function hookGame(){
    X.hook.results(_results=>function(){
      const r=_results.apply(this,arguments);
      if(ACCT.user){
        pushSoon();
        if(X.G&&X.G.k==='daily'&&!X.G.practice)submitToday().then(ok=>{
          loadBoard().then(()=>{
            const me=ACCT.board.find(x=>x.is_me);
            if(me){const el=document.getElementById('rmeta');if(el&&!el.querySelector('.lbchip'))el.insertAdjacentHTML('afterbegin',`<span class="mc lbchip">#<b>${me.rank}</b> on today’s board</span>`)}
          });
        });
      }else if(X.G&&X.G.k==='daily'&&!X.G.practice){
        const el=document.getElementById('rmeta');
        if(el)el.insertAdjacentHTML('beforeend','<button class="mc" data-acct-open="signin" style="cursor:pointer">Sign in to post this score</button>');
      }
      return r;
    });
    document.addEventListener('click',e=>{const t=e.target.closest('[data-acct-open]');if(t)openModal(t.dataset.acctOpen)});
    X.hook.renderHome(_home=>function(){const r=_home.apply(this,arguments);if(ACCT.sb)loadBoard();return r});
  }

  async function init(){
    if(!window.RAsb)return;
    ACCT.sb=window.RAsb;
    // Show "Continue with Google" only once Google sign-in is switched on in Supabase
    try{const cfg=window.RA_CFG;fetch(cfg.url+'/auth/v1/settings',{headers:{apikey:cfg.key}}).then(r=>r.json()).then(j=>{ACCT.google=!!(j&&j.external&&j.external.google)}).catch(()=>{})}catch(e){}
    mount();hookGame();
    ACCT.sb.auth.onAuthStateChange((event,session)=>{
      if(event==='PASSWORD_RECOVERY'){setTimeout(()=>openModal('newpass'),0)}
      setTimeout(()=>onUser(session?session.user:null,event),0);
    });
    const {data}=await ACCT.sb.auth.getSession();
    await onUser(data.session?data.session.user:null,'INITIAL');
    ACCT.ready=true;document.dispatchEvent(new CustomEvent('ra-acct-ready'));
    // Tidy the address bar after Google / email links
    if(/[?&](code|error)=|#access_token|type=recovery/.test(location.href)){
      history.replaceState(null,'',location.pathname+(location.hash&&!/access_token|type=/.test(location.hash)?location.hash:''));
    }
  }
  init();
})();
