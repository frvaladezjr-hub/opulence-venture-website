/* Objection Trainer for Agent Resources. The objection library itself is not in this
   file: it is encrypted in agent-vault and passed in only after the passcode unlocks the page. */
let cssLoaded=false;
export function mountTrainer({mount,data}){
  if(!cssLoaded){const l=document.createElement('link');l.rel='stylesheet';l.href=new URL('./agent-objection-trainer.css?v=20261213d',import.meta.url).href;document.head.appendChild(l);cssLoaded=true;}
  mount.innerHTML=`<div class="ot">
  <nav class="ot-tabs" role="tablist" aria-label="Objection Trainer">
    <button type="button" class="tab is-on" data-view="find" role="tab"><span class="full">Find a </span>Response</button>
    <button type="button" class="tab" data-view="browse" role="tab">Browse</button>
    <button type="button" class="tab" data-view="practice" role="tab">Practice</button>
  </nav>
  <div class="ot-body">
  <section id="ot-view-find" class="view is-on">
    <form id="ot-find-form" class="ask">
      <label for="ot-q">What did the client say?</label>
      <div class="ask-row">
        <input id="ot-q" type="text" autocomplete="off" placeholder="e.g. My accountant never brought this up">
        <button class="mic" id="ot-mic" type="button" aria-label="Speak the objection" title="Speak the objection" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2z"/></svg></button>
        <button class="btn" type="submit">Find Response</button>
      </div>
      <p class="hint">Type it or tap the microphone and say it in your own words. The trainer finds the closest objection in the library and shows the approved response word for word.</p>
    </form>
    <div id="ot-find-out"></div>
  </section>
  <section id="ot-view-browse" class="view">
    <div class="browse-bar">
      <input id="ot-filter" type="search" placeholder="Filter objections" aria-label="Filter objections">
      <div id="ot-types" class="chips types"></div>
      <div id="ot-chips" class="chips"></div>
    </div>
    <div id="ot-list"></div>
  </section>
  <section id="ot-view-practice" class="view">
    <div class="practice">
      <div class="p-head"><span class="eyebrow dark">Client says</span><span id="ot-p-count" class="muted"></span></div>
      <blockquote id="ot-p-obj" class="bubble"></blockquote>
      <div class="guess">
        <span class="guess-q">First: is this a question or an objection?</span>
        <div class="guess-btns"><button type="button" class="btn ghost sm" data-guess="q">Client Question</button><button type="button" class="btn ghost sm" data-guess="o">Objection</button></div>
        <p id="ot-p-guess-out" class="guess-out"></p>
      </div>
      <div class="ans-head">
        <label for="ot-p-ans">Your response</label>
        <button class="mic" id="ot-p-mic" type="button" aria-label="Speak your response" title="Speak your response" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2z"/></svg></button>
      </div>
      <textarea id="ot-p-ans" rows="5" placeholder="Answer the way you would on the call, then reveal the library response to compare."></textarea>
      <p id="ot-p-mic-status" class="mic-status" role="status" hidden></p>
      <div class="p-actions">
        <button type="button" id="ot-p-reveal" class="btn">Reveal Library Response</button>
        <button type="button" id="ot-p-next" class="btn ghost">Next Objection</button>
      </div>
      <div id="ot-p-out"></div>
    </div>
  </section>
  </div>
  <div class="ot-foot" id="ot-status"></div>
</div>`;
  const root=mount.querySelector('.ot');
  const $=s=>root.querySelector(s);
  const MATCH_MIN = 0.30;   // below this, report "no match" rather than guess
  let LIB=[];let IDF={};
/* ---------- Text normalising ---------- */
const STOP=new Set('a an the i im ive me my mine we our you your yours it its is are was were be been being am to of in on at for with and or but so that this these those they them their he she his her do does did done have has had just really very about from by as if then than there here what which who whom when where why how all any some can could would should will shall may might must not no yes up out into over more most also too ever like get got thing things say said says tell told one ok okay well heard hear been need needs want wants talk ask first why didnt didn don dont doesnt isnt aren client clients he she guy someone already work job'.split(' '));
const SYN=[
  [/\b(manages? (my|his|her|our|their) money|handles? (my|his|her|our|their) money|money (guy|manager|person)|takes? care of (my|his|her|our) (money|investments))\b/g,' advisor '],
  [/\b(financial )?(advisors?|advisers?|planners?|brokers?|wealth managers?|fa)\b/g,' advisor '],
  [/\b(cpas?|accountants?|tax (guy|person|pro|preparer|lady|man)|bookkeeper|tax preparers?|preparers?)\b/g,' cpa '],
  [/\b(expensive|costly|pricey|price|prices|cost|costs|fees?|charges?|high cost|overpriced|rip ?off|afford)\b/g,' expensive '],
  [/\b(returns?|growth|gains?|perform(ance|s)?|earn|make more|do better|outperform)\b/g,' return '],
  [/\b(401 ?\(?k\)?s?|403 ?b|457|retirement plan at work|employer plan|match(es|ing)?)\b/g,' plan401k '],
  [/\b(stocks?|stock market|markets?|index funds?|s ?& ?p|sp500|mutual funds?|etfs?)\b/g,' market '],
  [/\b(lose money|losing money|lose|losing|loss|losses|crash(es|ed)?|go(es)? under|safe|protected|guarantee(d|s)?)\b/g,' guarantee '],
  [/\b(think (about|it over|on)|sleep on|get back to you|need (some )?time|not ready to decide)\b/g,' think '],
  [/\b(iuls?|indexed universal life|index universal life|universal life)\b/g,' iul '],
  [/\b(annuit(y|ies))\b/g,' annuity '],
  [/\b(taxes|taxed|taxing|tax bracket|brackets?|irs)\b/g,' tax '],
  [/\b(retire|retired|retiring|retirement)\b/g,' retire '],
  [/\b(life insurance|whole life|insurance|policy|policies)\b/g,' insurance '],
  [/\b(investments?|investing|invest)\b/g,' invest '],
  [/\b(lower|less|lesser|drop|down|reduced?|smaller)\b/g,' lower '],
  [/\b(bad|terrible|awful|scam|waste|not good|aren t good|isn t good|no good|not very good|bad deal)\b/g,' bad '],
  [/\b(mention(ed)?|brought (this|it) up|bring (this|it) up|talked about|said anything|told me)\b/g,' mention '],
  [/\b(business partners?|co ?owners?|other owners?|partners?)\b/g,' bizpartner '],
  [/\b(spouse|wife|husband)\b/g,' spouse '],
];
function stem(w){
  if(w.length>5&&w.endsWith('ing'))return w.slice(0,-3);
  if(w.length>4&&w.endsWith('ed'))return w.slice(0,-2);
  if(w.length>3&&w.endsWith('s')&&!w.endsWith('ss'))return w.slice(0,-1);
  return w;
}
function toks(s){
  let t=' '+String(s).toLowerCase().replace(/[’']/g,' ').replace(/[^a-z0-9& ]+/g,' ')+' ';
  SYN.forEach(([re,rep])=>{t=t.replace(re,rep);});
  return [...new Set(t.split(/\s+/).filter(w=>w&&!STOP.has(w)).map(stem))];
}

/* ---------- Index & match ---------- */
function buildIndex(){
  const df={};let n=0;
  LIB.forEach(o=>{
    o.phrases=[o.objection,...(o.aliases||'').split(/;|\n/).map(s=>s.trim()).filter(Boolean)];
    o.ptoks=o.phrases.map(toks);
    o.alltoks=[...new Set(o.ptoks.flat())];
    o.alltoks.forEach(w=>{df[w]=(df[w]||0)+1;});n++;
  });
  IDF={};Object.keys(df).forEach(w=>{IDF[w]=Math.log(1+(n+1)/df[w]);});
}
const idf=w=>IDF[w]||Math.log(1+(LIB.length+1)/0.5);
function score(q,o){
  if(!q.length)return 0;
  const qw=q.reduce((s,w)=>s+idf(w),0);
  let best=0;
  o.ptoks.forEach(p=>{
    if(!p.length)return;
    const shared=q.filter(w=>p.includes(w));
    const sw=shared.reduce((s,w)=>s+idf(w),0);
    const pw=p.reduce((s,w)=>s+idf(w),0);
    const sc=0.65*(sw/qw)+0.35*(sw/pw);
    if(sc>best)best=sc;
  });
  // small credit for words that appear anywhere in this objection's wordings
  const any=q.filter(w=>o.alltoks.includes(w)).reduce((s,w)=>s+idf(w),0)/qw;
  return Math.min(1,0.85*best+0.15*any);
}
const raw=s=>String(s).toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').trim().split(/\s+/).filter(Boolean);
function tie(text,o){
  // tiebreak on full wording, including common words, so "talk to my advisor" beats "advisor says"
  const q=raw(text);let best=0;
  o.phrases.forEach(p=>{const w=raw(p);if(w.join(' ')===q.join(' '))best=2;const sh=q.filter(x=>w.includes(x)).length;best=Math.max(best,sh/(q.length+w.length-sh||1));});
  return best;
}
function match(text){
  const q=toks(text);
  return LIB.map(o=>({o,s:score(q,o),t:tie(text,o)})).sort((a,b)=>(Math.abs(b.s-a.s)>0.02?b.s-a.s:b.t-a.t));
}

/* ---------- Rendering ---------- */
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const isQ=o=>/question/i.test(o.type||'');
const TYPE={q:{label:'Client Question',cue:'Genuine question: educate. Answer clearly and simply, then check that it makes sense.'},
  o:{label:'Objection',cue:'Pushback or stall: acknowledge it, reframe it, then ask for the next step.'}};
function badge(o){if(!o.type)return '';const t=isQ(o)?TYPE.q:TYPE.o;return `<span class="type ${isQ(o)?'type-q':'type-o'}">${t.label}</span>`;}
function cue(o){if(!o.type)return '';const t=isQ(o)?TYPE.q:TYPE.o;return `<div class="cue ${isQ(o)?'type-q':'type-o'}">${t.cue}</div>`;}
function respHTML(o,withCopy=true){
  let h='';
  [['Response 1',o.r1],['Response 2',o.r2]].forEach(([t,v],i)=>{
    if(!v)return;
    h+=`<div class="resp"><h4><span>${i===0?'Option 1':'Option 2'}</span>${withCopy?`<button class="btn ghost sm" data-copy="${i}">Copy</button>`:''}</h4><p>${esc(v)}</p></div>`;
  });
  if(o.followup)h+=`<div class="extra"><b>Follow-up question:</b> ${esc(o.followup)}</div>`;
  if(o.tip)h+=`<div class="extra"><b>Coaching tip:</b> ${esc(o.tip)}</div>`;
  return h;
}
function wireCopy(root,o){
  root.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{
    const v=b.dataset.copy==='0'?o.r1:o.r2;
    (navigator.clipboard?navigator.clipboard.writeText(v):Promise.reject()).then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1500);}).catch(()=>{b.textContent='Select text to copy';});
  });
}
function showMatch(o,s,others){
  const out=$('#ot-find-out');
  const label=s>=0.6?'Strong match':s>=0.4?'Likely match':'Closest match';
  out.innerHTML=`<article class="card">
    <div class="card-top"><span class="tags"><span class="chip">${esc(o.category||'General')}</span>${badge(o)}</span><span class="conf">${label}</span></div>
    <div class="obj">“${esc(o.objection)}”</div>
    ${cue(o)}
    ${respHTML(o)}
    ${others.length?`<div class="also">Not quite it? Try:${others.map((x,i)=>`<button class="link" data-alt="${i}">“${esc(x.o.objection)}”</button>`).join('')}</div>`:''}
  </article>`;
  wireCopy(out,o);
  out.querySelectorAll('[data-alt]').forEach(b=>b.onclick=()=>{const x=others[+b.dataset.alt];showMatch(x.o,x.s,[]);});
}
function find(text){
  const out=$('#ot-find-out');
  if(!text.trim()){out.innerHTML='';return;}
  const r=match(text);
  if(!r.length||r[0].s<MATCH_MIN){
    out.innerHTML=`<article class="card empty">
      <div class="obj">That objection isn't in the library yet.</div>
      <p>Write it down and send it to your trainer so an approved response can be added. Don't improvise a new script on the call — bring in your trainer if you need help.</p>
      ${r.length&&r[0].s>0.12?`<div class="also">Closest objections in the library:${r.slice(0,2).map((x,i)=>`<button class="link" data-alt="${i}">“${esc(x.o.objection)}”</button>`).join('')}</div>`:''}
    </article>`;
    out.querySelectorAll('[data-alt]').forEach(b=>b.onclick=()=>{const x=r[+b.dataset.alt];showMatch(x.o,x.s,[]);});
    return;
  }
  const others=r.slice(1,3).filter(x=>x.s>=MATCH_MIN*0.8&&x.s>=r[0].s*0.6);
  showMatch(r[0].o,r[0].s,others);
}

// Browse opens to the category list only; objections appear once a category is chosen
// (or when the filter box has text). Choosing the active category again hides its list.
let activeCat='',activeType='All';
function renderBrowse(){
  const cats=[...new Set(LIB.map(o=>o.category||'General'))];
  $('#ot-chips').innerHTML=cats.map(c=>`<button class="${c===activeCat?'is-on':''}" data-cat="${esc(c)}" aria-pressed="${c===activeCat}">${esc(c)}</button>`).join('');
  $('#ot-chips').querySelectorAll('button').forEach(b=>b.onclick=()=>{activeCat=activeCat===b.dataset.cat?'':b.dataset.cat;renderBrowse();});
  $('#ot-types').innerHTML=['All','Questions','Objections'].map(c=>`<button class="${c===activeType?'is-on':''}" data-type="${c}">${c}</button>`).join('');
  $('#ot-types').querySelectorAll('button').forEach(b=>b.onclick=()=>{activeType=b.dataset.type;renderBrowse();});
  const f=$('#ot-filter').value.toLowerCase();
  if(!activeCat&&!f){$('#ot-list').innerHTML='<p class="muted">Choose a category above to see its questions and objections.</p>';return;}
  const items=LIB.filter(o=>(!activeCat||(o.category||'General')===activeCat)&&(activeType==='All'||(activeType==='Questions')===isQ(o))&&(!f||(o.objection+' '+o.aliases+' '+o.r1+' '+o.r2).toLowerCase().includes(f)));
  $('#ot-list').innerHTML=items.length?items.map((o,i)=>`<details class="item"><summary><span>“${esc(o.objection)}”</span>${badge(o)}</summary><div class="body"><span class="chip">${esc(o.category||'General')}</span>${cue(o)}${respHTML(o,false)}</div></details>`).join(''):'<p class="muted">No objections match that filter.</p>';
}

let order=[],pi=0,done=0;
function shuffle(){order=LIB.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}pi=0;}
function renderPractice(){
  if(!LIB.length)return;
  if(pi>=order.length)shuffle();
  const o=LIB[order[pi]];
  $('#ot-p-obj').textContent=`“${o.objection}”`;
  $('#ot-p-ans').value='';$('#ot-p-out').innerHTML='';$('#ot-p-guess-out').textContent='';
  root.querySelectorAll('[data-guess]').forEach(b=>b.classList.remove('is-on'));
  $('#ot-p-count').textContent=`${done} practiced · ${LIB.length} in library`;
}
root.querySelectorAll('[data-guess]').forEach(b=>b.onclick=()=>{
  const o=LIB[order[pi]];if(!o.type){$('#ot-p-guess-out').textContent='This one isn\'t labeled yet.';return;}
  root.querySelectorAll('[data-guess]').forEach(x=>x.classList.toggle('is-on',x===b));
  const right=(b.dataset.guess==='q')===isQ(o);
  $('#ot-p-guess-out').innerHTML=right?`<b>Correct.</b> It's ${isQ(o)?'a genuine question':'an objection'}. ${(isQ(o)?TYPE.q:TYPE.o).cue}`:`<b>Not quite.</b> This is ${isQ(o)?'a genuine question':'an objection'}. ${(isQ(o)?TYPE.q:TYPE.o).cue}`;
  $('#ot-p-guess-out').className='guess-out '+(right?'ok':'no');
});
$('#ot-p-reveal').onclick=()=>{const o=LIB[order[pi]];$('#ot-p-out').innerHTML=`<article class="card"><span class="tags"><span class="chip">${esc(o.category||'General')}</span>${badge(o)}</span>${cue(o)}${respHTML(o)}</article>`;wireCopy($('#ot-p-out'),o);};
$('#ot-p-next').onclick=()=>{done++;pi++;renderPractice();};

/* ---------- Tabs ---------- */
root.querySelectorAll('.ot-tabs .tab').forEach(t=>t.onclick=()=>{
  root.querySelectorAll('.ot-tabs .tab').forEach(x=>x.classList.toggle('is-on',x===t));
  root.querySelectorAll('.ot .view').forEach(v=>v.classList.toggle('is-on',v.id==='ot-view-'+t.dataset.view));
});
$('#ot-find-form').onsubmit=e=>{e.preventDefault();find($('#ot-q').value);};
$('#ot-filter').oninput=renderBrowse;

/* Voice input */
(function(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const mic=$('#ot-mic'); if(!SR||!mic) return;
  mic.hidden=false;
  const q=$('#ot-q'), ph=q.placeholder;
  const st=document.createElement('p'); st.className='mic-status'; st.setAttribute('role','status'); st.hidden=true;
  $('#ot-find-form').appendChild(st);
  const say=(m,warn)=>{st.textContent=m; st.hidden=!m; st.classList.toggle('warn',!!warn);};
  const MSG={'not-allowed':'Microphone access is blocked. Allow the microphone for this site in your browser settings, then tap the mic again.',
    'service-not-allowed':'Voice input is turned off in this browser. You can still type the objection.',
    'audio-capture':'No microphone was found. Check that one is connected, or type the objection.',
    'network':'Voice input needs an internet connection. Check your connection, or type the objection.',
    'no-speech':"Didn't catch that. Tap the mic and try again."};
  let rec=null, err=null;
  const reset=()=>{mic.classList.remove('is-on');mic.setAttribute('aria-label','Speak the objection');q.placeholder=ph;rec=null;};
  mic.onclick=()=>{
    if(rec){rec.stop();return;}
    err=null; rec=new SR(); rec.lang='en-US'; rec.interimResults=true; rec.maxAlternatives=1;
    rec.onresult=e=>{let t='';for(const r of e.results)t+=r[0].transcript;q.value=t;};
    rec.onerror=e=>{err=e.error; if(e.error!=='aborted') say(MSG[e.error]||'Voice input stopped. Tap the mic to try again, or type the objection.',true);};
    rec.onend=()=>{reset(); const v=q.value.trim(); if(!err){ say(''); if(v) find(v); }};
    mic.classList.add('is-on'); mic.setAttribute('aria-label','Stop listening');
    q.value=''; q.placeholder='Listening...'; say('Listening. Say what the client said, then pause.');
    try{rec.start();}catch(x){reset(); say('Voice input could not start. Tap the mic to try again.',true);}
  };
})();

/* Voice input for practice answers: keeps listening until the agent taps the mic again,
   and adds what they say to anything already typed. */
let stopPracticeMic=()=>{};
(function(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const mic=$('#ot-p-mic'); if(!SR||!mic) return;
  mic.hidden=false;
  const box=$('#ot-p-ans'), st=$('#ot-p-mic-status'), ph=box.placeholder;
  const say=(m,warn)=>{st.textContent=m; st.hidden=!m; st.classList.toggle('warn',!!warn);};
  const MSG={'not-allowed':'Microphone access is blocked. Allow the microphone for this site in your browser settings, then tap the mic again.',
    'service-not-allowed':'Voice input is turned off in this browser. You can still type your response.',
    'audio-capture':'No microphone was found. Check that one is connected, or type your response.',
    'network':'Voice input needs an internet connection. Check your connection, or type your response.',
    'no-speech':"Didn't catch that. Tap the mic and try again."};
  let rec=null, err=null, base='', wanted=false;
  const reset=()=>{mic.classList.remove('is-on');mic.setAttribute('aria-label','Speak your response');mic.title='Speak your response';box.placeholder=ph;rec=null;};
  const start=()=>{
    err=null; rec=new SR(); rec.lang='en-US'; rec.interimResults=true; rec.continuous=true; rec.maxAlternatives=1;
    base=box.value.trim(); if(base)base+=' ';
    rec.onresult=e=>{let t='';for(const r of e.results)t+=r[0].transcript;box.value=base+t.trim();};
    rec.onerror=e=>{err=e.error; if(e.error!=='aborted'&&!(e.error==='no-speech'&&box.value.trim())) say(MSG[e.error]||'Voice input stopped. Tap the mic to try again, or type your response.',true);};
    // Some browsers end a session after a long pause; keep listening until the agent taps stop.
    rec.onend=()=>{ if(wanted&&!err){try{start();return;}catch(_){}} wanted=false; reset(); if(!err)say(''); };
    rec.start();
  };
  stopPracticeMic=()=>{wanted=false; if(rec)rec.abort(); reset(); say('');};
  mic.onclick=()=>{
    if(rec){wanted=false;rec.stop();return;}
    wanted=true;
    try{start();}catch(x){wanted=false;reset();say('Voice input could not start. Tap the mic to try again.',true);return;}
    mic.classList.add('is-on'); mic.setAttribute('aria-label','Stop listening'); mic.title='Stop listening';
    if(!box.value.trim())box.placeholder='Listening...';
    say('Listening. Give your response as you would on the call, then tap the mic to stop.');
  };
})();
$('#ot-p-next').addEventListener('click',()=>stopPracticeMic(),true);
$('#ot-p-reveal').addEventListener('click',()=>stopPracticeMic(),true);

  LIB=(Array.isArray(data)?data:[]).filter(o=>o&&o.objection&&o.r1&&!/^no$/i.test(o.active||'yes'));
  buildIndex();shuffle();renderBrowse();renderPractice();
  $('#ot-status').textContent=LIB.length+' objections in the library';
  return function cleanup(){stopPracticeMic();mount.replaceChildren();LIB=[];};
}
