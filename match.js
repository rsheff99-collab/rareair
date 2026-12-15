// Rare Air head-to-head: challenge a friend with a link. Both players get the same
// five questions; scores update live as each round is played. Works at the same
// time or hours apart. Needs account.js (sign-in + username).
(function(){
  const X=window.RAX,{$,esc,store,today,hist,rng,shuffle,CATS,PLAYS,MISS,build,ac,ask,view,simInfo}=X;
  const VS={m:null,ch:null,rounds:{},opp:null,me:null};
  window.RAvs=VS;
  const A=()=>window.RAacct||{};
  const sb=()=>A().sb;
  const CODE_CH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode=()=>{const a=new Uint32Array(6);crypto.getRandomValues(a);return [...a].map(n=>CODE_CH[n%CODE_CH.length]).join('')};
  const link=code=>location.origin+location.pathname+'#vs-'+code;

  const css=`
  .vsbar{display:flex;align-items:center;gap:8px;margin:8px 0 0;font-size:14px;font-weight:600;color:var(--mute)}
  .vsbar b{color:var(--ink)}
  .vsbar .vp{display:inline-flex;gap:3px}
  .vsbar .vp i{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.15)}
  .vsbar .vp i.on{background:var(--lime);box-shadow:0 0 8px var(--lime)}
  .vsl{display:flex;gap:8px;align-items:center;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid var(--line2);margin:10px 0 14px}
  .vsl input{flex:1;min-width:0;background:none;border:0;color:var(--ink);font-size:15px;font-weight:600}
  .vsc{font-family:"Big Shoulders Display",sans-serif;font-weight:900;font-size:44px;letter-spacing:6px;text-align:center;color:var(--lime);margin:2px 0 4px}
  #vsRes{width:100%;max-width:460px;margin:18px auto 0;text-align:left}
  .vsboard{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;margin:6px 0 16px;text-align:center}
  .vsboard .vwho{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .vsboard .vpts{font-family:"Big Shoulders Display",sans-serif;font-weight:900;font-size:46px;line-height:1}
  .vsboard .vsub{font-size:12px;color:var(--mute)}
  .vsboard .vs{font-family:"Big Shoulders Display",sans-serif;font-weight:900;color:var(--hot);font-size:22px}
  .vsrows{display:grid;gap:6px;margin:0 0 16px}
  .vsrows div{display:grid;grid-template-columns:1fr 70px 1fr;gap:8px;align-items:center;font-size:14px;padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.04)}
  .vsrows div span:nth-child(2){text-align:center;color:var(--mute);font-size:12px}
  .vsrows div span:last-child{text-align:right}
  .vsrows .w{color:var(--lime);font-weight:700}
  .vsm{list-style:none;margin:0;padding:0;display:grid;gap:6px}
  .vsm button{width:100%;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:11px 14px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid var(--line);text-align:left;min-height:48px}
  .vsm button:hover{border-color:var(--line2)}
  .vsm small{color:var(--mute)}
  .vsm b.win{color:var(--lime)}.vsm b.loss{color:#ff8a73}.vsm b.tie,.vsm b.wait{color:var(--mute)}
  `;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  function mount(){
    const jact=$('jact');
    const b=document.createElement('button');b.className='btn sec';b.id='vsGo';b.textContent='Challenge a friend';
    jact.appendChild(b);
    b.onclick=()=>create();
    const m=document.createElement('div');m.className='modal';m.id='vsM';m.hidden=true;
    m.innerHTML=`<div class="mbox" role="dialog" aria-modal="true" aria-labelledby="vsT"><h2 id="vsT">Head to head</h2><div id="vsBody"></div></div>`;
    document.body.appendChild(m);
    m.addEventListener('click',e=>{if(e.target.id==='vsM')close()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!m.hidden)close()});
    // Recent matches panel, under the leaderboard
    const lb=$('lbPanel');
    const p=document.createElement('section');p.className='panel lb';p.id='vsPanel';p.hidden=true;
    p.innerHTML=`<div class="lbh"><h3>Your matches</h3></div><ul class="vsm" id="vsList"></ul>`;
    (lb||$('jumbo')).after(p);
    p.addEventListener('click',e=>{const t=e.target.closest('[data-code]');if(t)openCode(t.dataset.code)});
    // Play-screen opponent bar
    const bug=document.querySelector('#play .bug');
    const bar=document.createElement('div');bar.className='vsbar';bar.id='vsBar';bar.hidden=true;
    bug.after(bar);
  }
  function show(title,html){$('vsT').textContent=title;$('vsBody').innerHTML=html;$('vsM').hidden=false}
  function close(){$('vsM').hidden=true;if(/^#vs-/.test(location.hash))history.replaceState(null,'',location.pathname)}

  function needAccount(){
    const a=A();
    if(!a.sb){show('Head to head','<p style="color:#c4d0de">Online play is being set up. Check back soon.</p><button class="btn sec" id="vsX">Close</button>');$('vsX').onclick=close;return true}
    if(!a.user){if(VS.want)try{sessionStorage.setItem('ra-pending-vs',VS.want)}catch(e){}
      show('Head to head','<p style="color:#c4d0de;margin-top:0">Sign in to challenge friends. Matches need an account so you both know who you’re playing.</p><div class="arow" style="display:flex;gap:10px"><button class="btn main" id="vsIn" style="background:var(--hot)">Sign in</button><button class="btn sec" id="vsX">Not now</button></div>');
      $('vsIn').onclick=()=>{close();$('acctBtn').click()};$('vsX').onclick=close;return true}
    if(!a.profile){if(VS.want)try{sessionStorage.setItem('ra-pending-vs',VS.want)}catch(e){}
      show('Head to head','<p style="color:#c4d0de;margin-top:0">Pick a username first so your friend knows who’s challenging them.</p><button class="btn main" id="vsU" style="background:var(--hot)">Pick a username</button>');
      $('vsU').onclick=()=>{close();$('acctBtn').click();setTimeout(()=>{const b=document.getElementById('aUn');if(b)b.click()},50)};return true}
    return false;
  }

  // ---------- Create / join ----------
  async function create(){
    if(needAccount())return;
    show('Head to head','<p class="eyebrow">Setting up your match…</p>');
    let row=null,err=null;
    for(let i=0;i<4&&!row;i++){
      const code=newCode(),seed=code+'-'+Date.now();
      const r=await sb().from('matches').insert({code,seed,host:A().user.id}).select().single();
      row=r.data;err=r.error;
    }
    if(!row){show('Head to head',`<p class="amsg err">Couldn’t create a match: ${esc(err?err.message:'unknown error')}</p><button class="btn sec" id="vsX">Close</button>`);$('vsX').onclick=close;return}
    await openCode(row.code);
  }
  async function openCode(code){
    code=String(code||'').toUpperCase();
    VS.want=code;
    if(needAccount())return;
    try{sessionStorage.removeItem('ra-pending-vs')}catch(e){}
    show('Head to head','<p class="eyebrow">Loading match…</p>');
    let {data,error}=await sb().rpc('match_info',{p_code:code});
    let m=data&&data[0];
    if(!m){show('Match not found','<p style="color:#c4d0de">That link doesn’t match a game. Ask your friend to send it again.</p><button class="btn sec" id="vsX">Close</button>');$('vsX').onclick=close;return}
    const me=A().user.id;
    if(m.host!==me&&!m.guest){
      const j=await sb().rpc('join_match',{p_code:code});
      if(j.error){show('Match full',`<p style="color:#c4d0de">${esc(j.error.message)}</p><button class="btn sec" id="vsX">Close</button>`);$('vsX').onclick=close;return}
      ({data}=await sb().rpc('match_info',{p_code:code}));m=data&&data[0];
    }else if(m.host!==me&&m.guest!==me){
      show('Match full','<p style="color:#c4d0de">Two players are already in this match. Start your own with “Challenge a friend.”</p><button class="btn sec" id="vsX">Close</button>');$('vsX').onclick=close;return;
    }
    await load(m);
    lobby();
  }
  async function load(m){
    VS.m=m;
    const me=A().user.id,iAmHost=m.host===me;
    VS.me={id:me,name:A().profile?A().profile.username:'You'};
    VS.opp={id:iAmHost?m.guest:m.host,name:(iAmHost?m.guest_name:m.host_name)||(iAmHost&&!m.guest?null:'Opponent')};
    const {data}=await sb().from('match_rounds').select('user_id,round,pts,tier,answer').eq('match_id',m.id);
    VS.rounds={};(data||[]).forEach(addRound);
    subscribe();
  }
  function addRound(r){(VS.rounds[r.user_id]=VS.rounds[r.user_id]||{})[r.round]=r}
  const tot=id=>Object.values(VS.rounds[id]||{}).reduce((s,r)=>s+r.pts,0);
  const cnt=id=>Object.keys(VS.rounds[id]||{}).length;

  function subscribe(){
    if(VS.ch)sb().removeChannel(VS.ch);
    const id=VS.m.id;
    VS.ch=sb().channel('vs-'+id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'match_rounds',filter:'match_id=eq.'+id},p=>{addRound(p.new);refresh()})
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'matches',filter:'id=eq.'+id},async()=>{
        const {data}=await sb().rpc('match_info',{p_code:VS.m.code});
        if(data&&data[0]){VS.m=data[0];const iAmHost=VS.m.host===VS.me.id;VS.opp={id:iAmHost?VS.m.guest:VS.m.host,name:iAmHost?VS.m.guest_name:VS.m.host_name};refresh()}
      })
      .subscribe();
  }
  function refresh(){
    if(!$('vsM').hidden&&$('vsT').dataset.k==='lobby')lobby();
    if(X.G&&X.G.k==='vs'){playBar();if(!$('res').hidden)resultsVS()}
  }

  // ---------- Lobby ----------
  function lobby(){
    const m=VS.m,mine=cnt(VS.me.id),theirs=VS.opp.id?cnt(VS.opp.id):0,done=mine>=5;
    let html='';
    if(!VS.opp.id){
      html+=`<p style="color:#c4d0de;margin-top:0">Send this link to a friend. You both get the same five questions. Play now or wait for them; scores update live either way.</p>
        <div class="vsc">${m.code}</div>
        <div class="vsl"><input id="vsLink" readonly value="${esc(link(m.code))}"><button class="pill" id="vsCopy">Copy</button>${navigator.share?'<button class="pill" id="vsShare">Share</button>':''}</div>
        <p class="eyebrow" id="vsWait" style="margin:0 0 14px">Waiting for your friend to join…</p>`;
    }else{
      html+=board();
    }
    html+=`<div style="display:flex;gap:10px;flex-wrap:wrap">${done?'':`<button class="btn main" id="vsPlay" style="background:var(--hot);flex:1">${mine?'Keep playing':'Play my five'}</button>`}${done&&VS.opp.id?'<button class="btn main" id="vsRe" style="background:var(--hot);flex:1">Rematch</button>':''}<button class="btn sec" id="vsX" style="flex:1">Close</button></div>`;
    show(VS.opp.id?'You vs '+(VS.opp.name||'Opponent'):'Challenge a friend',html);
    $('vsT').dataset.k='lobby';
    const c=document.getElementById('vsCopy');if(c)c.onclick=()=>{const i=$('vsLink');i.select();(navigator.clipboard?navigator.clipboard.writeText(i.value):Promise.reject()).catch(()=>document.execCommand('copy'));c.textContent='Copied!'};
    const s=document.getElementById('vsShare');if(s)s.onclick=()=>navigator.share({title:'Rare Air challenge',text:`${VS.me.name} challenged you to Rare Air sports trivia. Same five questions, rarest answers win.`,url:link(m.code)}).catch(()=>{});
    const p=document.getElementById('vsPlay');if(p)p.onclick=()=>{close();startVS()};
    const r=document.getElementById('vsRe');if(r)r.onclick=rematch;
    $('vsX').onclick=()=>{close();$('vsT').dataset.k=''};
  }
  function board(){
    const me=VS.me,op=VS.opp,a=tot(me.id),b=op.id?tot(op.id):0,ca=cnt(me.id),cb=op.id?cnt(op.id):0;
    const sub=c=>c>=5?'Final':c?`After round ${c}`:'Not started';
    let rows='';
    for(let i=0;i<5;i++){
      const x=(VS.rounds[me.id]||{})[i],y=op.id?(VS.rounds[op.id]||{})[i]:null;
      if(!x&&!y)continue;
      // Hide the opponent's answer until you've played that round
      const showY=y&&(x||ca>=5);
      rows+=`<div><span class="${x&&y&&x.pts>y.pts?'w':''}">${x?`${esc(x.answer||'No answer')} · ${x.pts}`:'…'}</span><span>Round ${i+1}</span><span class="${x&&y&&y.pts>x.pts?'w':''}">${y?(showY?`${y.pts} · ${esc(y.answer||'No answer')}`:'Played ✓'):'…'}</span></div>`;
    }
    let verdict='';
    if(ca>=5&&cb>=5)verdict=a>b?'You win!':a<b?`${esc(op.name||'They')} wins`:'It’s a tie';
    return `<div class="vsboard"><div><div class="vwho">${esc(me.name)} (you)</div><div class="vpts" style="color:var(--lime)">${a}</div><div class="vsub">${sub(ca)}</div></div><div class="vs">VS</div><div><div class="vwho">${esc(op.name||'Opponent')}</div><div class="vpts">${b}</div><div class="vsub">${sub(cb)}</div></div></div>
      ${verdict?`<p class="lead" style="text-align:center;font-weight:800;font-size:20px;margin:0 0 12px">${verdict}</p>`:''}
      ${rows?`<div class="vsrows">${rows}</div>`:''}`;
  }

  // ---------- Playing ----------
  function vsList(seed){
    const r=rng('vs-'+seed),pool=shuffle(CATS,r).slice(0,5);
    return pool.map(s=>({s,P:s.P[Math.floor(r()*s.P.length)]}));
  }
  function startVS(){
    const m=VS.m;ac();
    const list=vsList(m.seed);list.forEach(x=>build(x.P));
    const done=cnt(VS.me.id);
    X.G={kind:'vs:'+m.code,k:'vs',arg:m.code,label:'vs '+(VS.opp.name||'friend'),list,i:Math.min(done,4),score:tot(VS.me.id),log:[],practice:true};
    // Carry finished rounds into the log so the final box score is complete
    for(let i=0;i<done;i++){const r=VS.rounds[VS.me.id][i],x=list[i];X.G.log.push({s:x.s,sp:x.P.sp,q:x.P.q,a:r.answer?{name:r.answer}:null,t:r.tier,pts:r.pts,play:r.answer?PLAYS[x.P.sp][r.tier]:MISS[x.P.sp]})}
    $('mode').textContent='Head to head';$('score').textContent=X.G.score;
    playBar();view('play');
    if(done>=5)return X.run.results();
    ask();
  }
  function playBar(){
    const bar=$('vsBar');
    if(!X.G||X.G.k!=='vs'){bar.hidden=true;return}
    const op=VS.opp,c=op.id?cnt(op.id):0;
    bar.hidden=false;
    bar.innerHTML=op.id?`vs <b>${esc(op.name||'Opponent')}</b> · <b>${tot(op.id)}</b> pts <span class="vp">${[0,1,2,3,4].map(i=>`<i class="${i<c?'on':''}"></i>`).join('')}</span>${c>=5?' · finished':c?'':' · hasn’t started'}`:'Waiting for your friend to join · <button class="pill" id="vsBarLink" style="min-height:28px;padding:3px 10px">Copy link</button>';
    const l=document.getElementById('vsBarLink');if(l)l.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(link(VS.m.code));l.textContent='Copied!'};
  }
  async function sendRound(i,entry){
    const row={match_id:VS.m.id,user_id:VS.me.id,round:i,pts:entry.pts,tier:entry.t,answer:entry.a?String(entry.a.name).slice(0,80):null};
    addRound(row);playBar();
    const {error}=await sb().from('match_rounds').insert(row);
    if(error&&!/duplicate|unique/i.test(error.message))console.warn('round not saved',error.message);
  }
  function resultsVS(){
    $('rt').textContent='Head to head';
    $('rof').textContent='of 500 points';
    const op=VS.opp,ca=cnt(VS.me.id),cb=op.id?cnt(op.id):0;
    $('rl').innerHTML=!op.id?'Your friend hasn’t joined yet. Their score shows up here as soon as they play.':cb<5?`Waiting on ${esc(op.name||'your opponent')}: ${cb}/5 rounds played. This updates live.`:'';
    $('rmeta').innerHTML='';
    let box=document.getElementById('vsRes');
    if(!box){box=document.createElement('div');box.id='vsRes';$('rmeta').after(box)}
    box.hidden=false;
    box.innerHTML=board()+(op.id?'':`<div class="vsl"><input readonly value="${esc(link(VS.m.code))}"><button class="pill" id="vsCopy2">Copy link</button></div>`);
    const c=document.getElementById('vsCopy2');if(c)c.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(link(VS.m.code));c.textContent='Copied!'};
    $('again').textContent='Rematch';
  }
  async function rematch(){
    const old=VS.opp;
    close();
    if(needAccount())return;
    const code=newCode();
    const r=await sb().from('matches').insert({code,seed:code+'-'+Date.now(),host:A().user.id}).select().single();
    if(r.error)return show('Rematch',`<p class="amsg err">${esc(r.error.message)}</p>`);
    await openCode(code);
    if(old&&old.name)$('vsWait').textContent=`Send the new link to ${old.name}. Waiting for them to join…`;
  }

  // ---------- Matches list ----------
  async function loadMine(){
    const p=$('vsPanel');if(!p)return;
    if(!A().user){p.hidden=true;return}
    const {data}=await sb().rpc('my_matches',{p_limit:6});
    if(!data||!data.length){p.hidden=true;return}
    p.hidden=false;
    $('vsList').innerHTML=data.map(m=>{
      const fin=m.my_rounds>=5&&m.opp_rounds>=5;
      const tag=!m.opp_name?'<b class="wait">Waiting</b>':fin?(m.my_pts>m.opp_pts?'<b class="win">Won</b>':m.my_pts<m.opp_pts?'<b class="loss">Lost</b>':'<b class="tie">Tie</b>'):'<b class="wait">In progress</b>';
      return `<li><button data-code="${esc(m.code)}"><span>vs <b>${esc(m.opp_name||'open seat')}</b><br><small>${m.my_pts}–${m.opp_pts} · ${new Date(m.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</small></span>${tag}</button></li>`;
    }).join('');
  }

  // ---------- Hooks into the game ----------
  function hook(){
    // Fixed rarity tiers in matches so both players are scored the same way
    X.hook.liveTier(_lt=>function(P,a){if(X.G&&X.G.k==='vs')return {t:a.t,live:false,sim:simInfo(P,a)};return _lt(P,a)});
    X.hook.finishPrompt(_fp=>function(a,how){
      const before=X.G&&X.G.k==='vs'&&!X.G.done?X.G.i:-1;
      const r=_fp.apply(this,arguments);
      if(before>=0&&X.G.log.length)sendRound(before,X.G.log[X.G.log.length-1]);
      return r;
    });
    X.hook.results(_res=>function(){const r=_res.apply(this,arguments);const box=document.getElementById('vsRes');if(box)box.hidden=true;if(X.G&&X.G.k==='vs')resultsVS();return r});
    X.hook.route(_route=>function(){
      $('vsBar').hidden=true;
      const h=location.hash;
      if(/^#vs-[A-Za-z0-9]{6}$/.test(h)){
        _route.call(this);
        const go=()=>openCode(h.slice(4));
        if(A().sb&&A().ready)go();else document.addEventListener('ra-acct-ready',go,{once:true});
        return;
      }
      return _route.apply(this,arguments);
    });
    X.hook.renderHome(_home=>function(){const r=_home.apply(this,arguments);if(A().sb)loadMine();return r});
    // "Rematch" on the results screen (runs before the page's own "play another" handler)
    document.addEventListener('click',e=>{
      if(e.target.closest('#again')&&X.G&&X.G.k==='vs'){e.stopImmediatePropagation();e.preventDefault();rematch()}
    },true);
    window.addEventListener('hashchange',()=>{if(/^#vs-/.test(location.hash))X.run.route()});
  }

  mount();hook();
  document.addEventListener('ra-acct-change',()=>{
    loadMine();
    let p=null;try{p=sessionStorage.getItem('ra-pending-vs')}catch(e){}
    if(p&&A().user&&A().profile)openCode(p);
  });
  if(/^#vs-/.test(location.hash))X.run.route();
})();
