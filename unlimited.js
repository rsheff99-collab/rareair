// Rare Air Unlimited: 70 fixed games per sport (football, baseball, basketball, soccer).
// Each sport: the daily game is free, plus 1 free Unlimited game. A sport pass ($2) unlocks that sport's 70,
// All-access ($5, one time) unlocks all of them. Purchases are tied to the player's account.
(function(){
  const X=window.RAX,{$,esc,store,CATS,build,ac,ask,view}=X;
  const GAMES=window.RA_GAMES||{};
  const SPORTS=['fb','bb','bk','soc'];
  const FREE=1,TOTAL=70;
  // Stripe Payment Links (filled in once Stripe is set up). Empty = purchases not open yet.
  const PAY=window.RA_PAY||{all:'',fb:'',bb:'',bk:'',soc:''};
  const PRICE={all:'$5',fb:'$2',bb:'$2',bk:'$2',soc:'$2'};
  const U={ent:new Set(store.get('ra-ent',[]))};
  window.RAunl=U;
  const A=()=>window.RAacct||{};
  const cat=id=>CATS.find(c=>c.id===id);
  const nameOf=id=>(cat(id)||{}).name||id;
  const has=sp=>U.ent.has('all')||U.ent.has(sp);
  const free=(sp,n)=>n<=FREE||has(sp);
  const bests=()=>store.get('db-unl',{});

  const css=`
  .unl{margin-top:14px;padding:20px}
  .unl h3{font-size:28px;text-transform:uppercase;margin:0}
  .unlh{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:12px}
  .ugrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px}
  @media(max-width:480px){.ugrid{grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:6px}.ug{min-height:56px}}
  .ug{position:relative;display:grid;place-items:center;gap:2px;min-height:64px;padding:8px 4px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid var(--line);font-weight:700;transition:transform .12s,border-color .2s,background .2s}
  .ug:hover{border-color:var(--line2);transform:translateY(-1px)}
  .ug.free b{margin-top:6px}
  .ug b{font-family:"Big Shoulders Display",sans-serif;font-weight:900;font-size:22px;line-height:1}
  .ug small{font-size:11px;color:var(--mute);font-weight:600}
  .ug.done{background:color-mix(in srgb,var(--sc) 14%,transparent);border-color:color-mix(in srgb,var(--sc) 45%,transparent)}
  .ug.done small{color:var(--ink)}
  .ug.lock{opacity:.55}
  .ug.lock::after{content:"";position:absolute;top:6px;right:6px;width:10px;height:12px;background:no-repeat center/contain url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 12'%3E%3Crect y='5' width='10' height='7' rx='1.5' fill='%238a9bb0'/%3E%3Cpath d='M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5' fill='none' stroke='%238a9bb0' stroke-width='1.4'/%3E%3C/svg%3E")}
  .ug.free::before{content:"FREE";position:absolute;top:3px;left:0;right:0;text-align:center;font-size:7px;letter-spacing:.5px;color:var(--lime);font-weight:800}
  .ucta{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
  .ucta .btn{flex:1;min-width:200px}
  .usp{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
  .usp a{display:grid;grid-template-columns:40px minmax(0,1fr);gap:10px;align-items:center;padding:12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid var(--line)}
  .usp a:hover{border-color:var(--line2)}
  .usp svg{width:40px;height:40px}
  .usp .bar{height:6px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:6px}
  .usp .bar i{display:block;height:100%;border-radius:4px}
  .usp small{color:var(--mute);font-size:12px}
  .paybox{display:grid;gap:10px;margin:6px 0 14px}
  .payopt{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;text-align:left;padding:16px;border-radius:16px;border:1px solid var(--line2);background:rgba(255,255,255,.04)}
  .payopt.best{border-color:var(--lime);background:rgba(198,255,61,.07)}
  .payopt b{font-size:17px}
  .payopt .pr{grid-row:span 2;font-family:"Big Shoulders Display",sans-serif;font-weight:900;font-size:34px;color:var(--lime)}
  .payopt small{color:var(--mute)}
  .payopt .tag{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.6px;color:#08101a;background:var(--lime);border-radius:6px;padding:2px 6px;margin-left:6px;vertical-align:2px}
  .ufine{font-size:12px;color:var(--mute);margin:8px 0 0}
  `;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  // ---------- Starting a game ----------
  function startUnl(sp,n){
    if(!free(sp,n))return paywall(sp);
    const s=cat(sp),qs=(GAMES[sp]||[])[n-1]||[];
    const list=qs.map(q=>s.P.find(p=>p.q===q)).filter(Boolean).map(P=>({s,P}));
    if(!list.length)return;
    ac();list.forEach(x=>build(x.P));
    X.G={kind:'unl:'+sp+':'+n,k:'unl',arg:'unl-'+sp+'-'+n,label:s.name+' · Game '+n,list,i:0,score:0,log:[],practice:false,unl:{sp,n}};
    $('mode').textContent=s.name+' · Unlimited game '+n;$('score').textContent=0;
    view('play');ask();
  }
  function nextFor(sp,after){
    for(let n=after+1;n<=TOTAL;n++)if(bests()[sp+'-'+n]===undefined)return n;
    for(let n=1;n<=TOTAL;n++)if(bests()[sp+'-'+n]===undefined)return n;
    return after<TOTAL?after+1:1;
  }

  // What the "keep playing" button says for a sport
  function unlBtn(sp){
    const n=nextFor(sp,0);
    if(has(sp))return {n,t:`Unlimited · game ${n}`};
    if(free(sp,n))return {n,t:'Play a free Unlimited game'};
    return {n,t:`Unlock Unlimited · ${PRICE[sp]}`};
  }
  function swapPractice(sp){
    const b=document.querySelector(`#hubHead [data-go="prac:${sp}"]`);
    if(!b)return;
    const u=unlBtn(sp);
    b.removeAttribute('data-go');b.dataset.unlgo=sp;b.textContent=u.t;
  }

  // ---------- Hub grid ----------
  function hubPanel(sp){
    let p=document.getElementById('unlPanel');
    if(!SPORTS.includes(sp)){if(p)p.hidden=true;return}
    swapPractice(sp);
    if(!p){p=document.createElement('section');p.className='panel unl';p.id='unlPanel';$('hubHead').after(p);
      p.addEventListener('click',e=>{const g=e.target.closest('[data-unl]');if(g){const [s,n]=g.dataset.unl.split(':');startUnl(s,+n)}const b=e.target.closest('[data-buy]');if(b)paywall(b.dataset.buy)})}
    p.hidden=false;
    const b=bests(),played=Object.keys(b).filter(k=>k.startsWith(sp+'-')).length,unlocked=has(sp);
    const nm=nameOf(sp);
    let tiles='';
    for(let n=1;n<=TOTAL;n++){
      const sc=b[sp+'-'+n],locked=!free(sp,n);
      tiles+=`<button class="ug${sc!==undefined?' done':''}${locked?' lock':''}${n<=FREE&&!unlocked?' free':''}" data-unl="${sp}:${n}" aria-label="${esc(nm)} game ${n}${sc!==undefined?', best '+sc:''}${locked?', locked':''}"><b>${n}</b><small>${sc!==undefined?sc:locked?'':'Play'}</small></button>`;
    }
    p.innerHTML=`<div class="unlh"><h3>${esc(nm)} Unlimited</h3><span class="eyebrow">${played}/${TOTAL} played${unlocked?' · Unlocked':' · Game 1 free'}</span></div>
      <p class="eyebrow" style="margin:-4px 0 14px">${TOTAL} hand-picked games, 5 questions each. Same games for everyone, so compare scores with friends.</p>
      <div class="ugrid">${tiles}</div>
      ${unlocked?'':`<div class="ucta"><button class="btn main" data-buy="${sp}" style="background:var(--sc)">Unlock all ${TOTAL} ${esc(nm.toLowerCase())} games · ${PRICE[sp]}</button><button class="btn sec" data-buy="all">Everything · ${PRICE.all}</button></div>`}`;
  }

  // ---------- Home panel ----------
  function homePanel(){
    let p=document.getElementById('unlHome');
    if(!p){p=document.createElement('section');p.className='panel unl';p.id='unlHome';
      const after=document.getElementById('lbPanel')||$('jumbo');after.after(p);
      p.addEventListener('click',e=>{const b=e.target.closest('[data-buy]');if(b)paywall(b.dataset.buy)})}
    const b=bests();
    const rows=SPORTS.map(sp=>{const c=cat(sp);if(!c)return '';const n=Object.keys(b).filter(k=>k.startsWith(sp+'-')).length;
      return `<a href="#${c.slug}"><svg viewBox="0 0 46 46" style="color:${c.c}">${c.ic}</svg><span><b>${esc(c.name)}</b><br><small>${n}/${TOTAL} games${has(sp)?' · Unlocked':' · 1 free'}</small><span class="bar"><i style="width:${Math.max(2,n/TOTAL*100)}%;background:${c.c}"></i></span></span></a>`}).join('');
    const all=U.ent.has('all');
    p.innerHTML=`<div class="unlh"><h3>Unlimited</h3><span class="eyebrow">${all?'All-access unlocked':'280 games across 4 sports'}</span></div>
      <div class="usp">${rows}</div>
      ${all?'':`<div class="ucta"><button class="btn main" data-buy="all" style="background:var(--hot)">Unlock everything · ${PRICE.all} one time</button></div>`}`;
  }

  // ---------- Paywall ----------
  function modal(title,html){
    let m=document.getElementById('payM');
    if(!m){m=document.createElement('div');m.className='modal';m.id='payM';m.hidden=true;
      m.innerHTML='<div class="mbox" role="dialog" aria-modal="true" aria-labelledby="payT"><h2 id="payT"></h2><div id="payB"></div></div>';document.body.appendChild(m);
      m.addEventListener('click',e=>{if(e.target.id==='payM')m.hidden=true});
      document.addEventListener('keydown',e=>{if(e.key==='Escape')m.hidden=true})}
    $('payT').textContent=title;$('payB').innerHTML=html;m.hidden=false;
  }
  function paywall(sp){
    const a=A(),one=SPORTS.includes(sp)?sp:null;
    const opts=`<div class="paybox">
      <button class="payopt best" data-pay="all"><span><b>All-access</b><span class="tag">BEST VALUE</span></span><span class="pr">${PRICE.all}</span><small>All ${TOTAL*4} games in football, baseball, basketball and soccer. One payment, yours forever.</small></button>
      ${one?`<button class="payopt" data-pay="${one}"><span><b>${esc(nameOf(one))} only</b></span><span class="pr">${PRICE[one]}</span><small>All ${TOTAL} ${esc(nameOf(one).toLowerCase())} games. One payment.</small></button>`:''}
    </div>`;
    if(!a.sb){modal('Unlimited','<p style="color:#c4d0de">Unlimited is opening soon.</p>');return}
    if(!a.user){
      try{sessionStorage.setItem('ra-buy',sp||'all')}catch(e){}
      modal('Go Unlimited',`${opts}<p style="color:#c4d0de;margin:0 0 14px">Sign in first so your unlock follows you to every device.</p><button class="btn main" id="paySign" style="background:var(--hot);width:100%">Sign in to continue</button>`);
      $('paySign').onclick=()=>{$('payM').hidden=true;document.getElementById('acctBtn').click()};
      return;
    }
    modal('Go Unlimited',opts+`<p class="ufine">Secure checkout by Stripe. You’ll come straight back here when you’re done. Already bought it? Sign in with the same account and it unlocks automatically.</p>`);
    document.querySelectorAll('#payB [data-pay]').forEach(b=>b.onclick=()=>checkout(b.dataset.pay));
  }
  function checkout(product){
    const a=A(),link=PAY[product];
    if(!link){modal('Almost ready','<p style="color:#c4d0de;margin-top:0">Payments open very soon. Check back shortly!</p><button class="btn sec" id="payX" style="width:100%">OK</button>');$('payX').onclick=()=>$('payM').hidden=true;return}
    try{sessionStorage.setItem('ra-paying',product)}catch(e){}
    const u=new URL(link);u.searchParams.set('client_reference_id',a.user.id+'__'+product);if(a.user.email)u.searchParams.set('prefilled_email',a.user.email);
    location.href=u.toString();
  }

  // ---------- Entitlements ----------
  async function loadEnt(){
    const a=A();
    if(!a.sb||!a.user){U.ent=new Set();store.set('ra-ent',[]);refresh();return}
    const {data,error}=await a.sb.from('entitlements').select('product').eq('user_id',a.user.id);
    if(error)return;
    U.ent=new Set((data||[]).map(r=>r.product));store.set('ra-ent',[...U.ent]);refresh();
  }
  async function afterPayment(){
    // Back from Stripe: wait for the unlock to arrive (the payment confirmation takes a few seconds)
    let want=null;try{want=sessionStorage.getItem('ra-paying')}catch(e){}
    if(!/[?&]paid=1/.test(location.search)&&!want)return;
    history.replaceState(null,'',location.pathname+location.hash);
    modal('Finishing up…','<p style="color:#c4d0de;margin:0">Confirming your payment. This takes a few seconds.</p>');
    for(let i=0;i<20;i++){
      await loadEnt();
      if(want?has(want==='all'?'all':want)&&(want!=='all'||U.ent.has('all')):U.ent.size)break;
      await new Promise(r=>setTimeout(r,2000));
    }
    try{sessionStorage.removeItem('ra-paying')}catch(e){}
    const ok=want?(want==='all'?U.ent.has('all'):has(want)):U.ent.size>0;
    modal(ok?'Unlocked!':'Payment received',ok?`<p style="color:#c4d0de;margin-top:0">${want==='all'||U.ent.has('all')?'All 280 games are yours.':'All 70 '+esc(nameOf(want).toLowerCase())+' games are yours.'} Have fun.</p><button class="btn main" id="payX" style="background:var(--hot);width:100%">Let’s play</button>`:`<p style="color:#c4d0de;margin-top:0">Your unlock is still processing. Refresh in a minute; if it doesn’t appear, email us from the address on your receipt.</p><button class="btn sec" id="payX" style="width:100%">OK</button>`);
    $('payX').onclick=()=>$('payM').hidden=true;
  }
  function refresh(){
    if(!$('start').hidden)homePanel();
    if(!$('hub').hidden){const s=CATS.find(c=>'#'+c.slug===location.hash);if(s)hubPanel(s.id)}
  }

  // ---------- Hooks ----------
  X.hook.renderHub(_h=>function(id){const r=_h.apply(this,arguments);hubPanel(id);return r});
  X.hook.renderHome(_h=>function(){const r=_h.apply(this,arguments);homePanel();return r});
  X.hook.results(_r=>function(){
    const g=X.G,isU=g&&g.k==='unl';
    const r=_r.apply(this,arguments);
    if(g&&g.k==='sd'&&SPORTS.includes(g.arg)){
      const u=unlBtn(g.arg);$('again').textContent=u.t;g.unlGo=u.n;
    }
    if(isU){
      const b=bests(),key=g.unl.sp+'-'+g.unl.n,prev=b[key];
      if(prev===undefined||g.score>prev){b[key]=g.score;store.set('db-unl',b)}
      const nx=nextFor(g.unl.sp,g.unl.n);
      $('rmeta').insertAdjacentHTML('afterbegin',`<span class="mc">${esc(nameOf(g.unl.sp))} game <b>${g.unl.n}</b> of ${TOTAL}</span>${prev!==undefined?`<span class="mc">Previous best <b>${prev}</b></span>`:''}`);
      $('again').textContent=free(g.unl.sp,nx)?`Next: game ${nx}`:`Unlock Unlimited · ${PRICE[g.unl.sp]}`;
      g.unl.next=nx;
      if(A().pushSoon)A().pushSoon();
    }
    return r;
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('#again')&&X.G&&X.G.k==='unl'){e.stopImmediatePropagation();e.preventDefault();startUnl(X.G.unl.sp,X.G.unl.next||1);return}
    if(e.target.closest('#again')&&X.G&&X.G.k==='sd'&&SPORTS.includes(X.G.arg)){e.stopImmediatePropagation();e.preventDefault();startUnl(X.G.arg,X.G.unlGo||nextFor(X.G.arg,0));return}
    const ug=e.target.closest('[data-unlgo]');
    if(ug){e.stopImmediatePropagation();e.preventDefault();const sp=ug.dataset.unlgo;startUnl(sp,nextFor(sp,0))}
  },true);
  document.addEventListener('ra-acct-change',()=>{
    loadEnt();
    let want=null;try{want=sessionStorage.getItem('ra-buy')}catch(e){}
    if(want&&A().user){try{sessionStorage.removeItem('ra-buy')}catch(e){}setTimeout(()=>paywall(want),400)}
  });
  if(A().ready)loadEnt();
  document.addEventListener('ra-acct-ready',()=>{loadEnt();afterPayment()},{once:true});
  refresh();
})();
