// Rare Air on rareairtrivia.com: connects the game's shared-data features
// (live rarity and online "Play a friend") to Supabase. The game was written
// for a small document-store interface; this file provides that interface.
(function(){
  const CFG=window.RA_CFG={
    url:'https://pfowyriwzlfswcoscwoo.supabase.co',
    key:'sb_publishable_6I6-4PKL2mIIUGm-cLnWXg_M9a2Svi2' // publishable key: safe in the browser; the database only allows the functions below
  };
  // Stripe Payment Links for Unlimited (filled in once Stripe is set up)
  // Stripe Payment Links (TEST mode — swap for live links once the Stripe account is activated)
  window.RA_PAY={
    all:'https://buy.stripe.com/test_3cI7sMgij4An15D4Yg4ko00',
    fb:'https://buy.stripe.com/test_5kQbJ2fef4AndSp76o4ko01',
    bb:'https://buy.stripe.com/test_28E7sM5DFeaX29H62k4ko02',
    bk:'https://buy.stripe.com/test_14A5kEgij3wjdSp62k4ko03',
    soc:'https://buy.stripe.com/test_6oUcN6fef5Er7u12Q84ko04'};
  if(!window.supabase||!CFG.url)return;
  const sb=window.RAsb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});

  // A private random key per device. Only its hash is stored on the server.
  function deviceKey(){
    let k=null;try{k=localStorage.getItem('ra-key')}catch(e){}
    if(!k||!/^[0-9a-f-]{36}$/.test(k)){
      k=crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
      try{localStorage.setItem('ra-key',k)}catch(e){}
    }
    return k;
  }
  const KEY=deviceKey();

  const snap=rows=>({size:rows.length,docs:rows.map(r=>({id:r.id,data:()=>r.data}))});
  async function fetchDocs(coll,room,limit){
    const {data,error}=await sb.rpc('get_docs',{p_coll:coll,p_key:KEY,p_room:room||null,p_limit:limit||1000});
    if(error)throw error;
    return data||[];
  }

  // Live listener: polls, and refreshes instantly when the other player pokes the room
  function listen(coll,room,limit,cb,err){
    let last='',stopped=false,timer=null,ch=null;
    const every=coll==='duel'?2500:60000;
    async function tick(){
      if(stopped)return;
      try{
        const rows=await fetchDocs(coll,room,limit);
        const sig=JSON.stringify(rows);
        if(sig!==last){last=sig;cb(snap(rows))}
      }catch(e){if(err)err(e)}
    }
    function loop(){if(stopped)return;timer=setTimeout(async()=>{if(!document.hidden||coll==='duel')await tick();loop()},every)}
    tick().then(loop);
    const key=coll+':'+(room||'');(refreshers[key]=refreshers[key]||new Set()).add(tick);
    if(room){
      ch=sb.channel('room-'+room,{config:{broadcast:{self:false}}}).on('broadcast',{event:'poke'},()=>tick()).subscribe();
      pokers[room]=ch;
    }
    return ()=>{stopped=true;clearTimeout(timer);refreshers[key]&&refreshers[key].delete(tick);if(ch){sb.removeChannel(ch);delete pokers[room]}};
  }
  const pokers={},refreshers={};

  const db={
    doc(path){
      const [coll]=path.split('/');
      return {async set(body){
        const {error}=await sb.rpc('put_doc',{p_coll:coll,p_key:KEY,p_data:body});
        if(error){const e=new Error(error.message);e.code=/check|violat|bad/i.test(error.message)?'invalid_argument':'unavailable';throw e}
        const room=body&&body.room&&String(body.room).toUpperCase();
        // show your own write right away, like a live database would
        setTimeout(()=>{(refreshers[coll+':'+(room||'')]||[]).forEach(f=>f());if(coll==='plays')(refreshers['plays:']||[]).forEach(f=>f())},0);
        if(coll==='duel'&&room){
          const ch=pokers[room];
          if(ch)ch.send({type:'broadcast',event:'poke',payload:{}}).catch(()=>{});
        }
      }};
    },
    collection(coll){
      const q={room:null,limit:1000};
      const api={
        where(field,op,val){if(field==='room'&&op==='==')q.room=String(val).toUpperCase();return api},
        limit(n){q.limit=n;return api},
        onSnapshot(cb,err){return listen(coll,q.room,q.limit,cb,err)}
      };
      return api;
    }
  };

  window.claude=window.claude||{};
  window.claude.use=async name=>{
    if(name==='db')return db;
    if(name==='user')return {id:async()=>KEY};
    return null;
  };
})();
