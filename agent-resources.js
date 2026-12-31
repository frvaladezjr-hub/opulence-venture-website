(function () {
  'use strict';
  var form = document.getElementById('agent-login');
  if (!form) return;
  var byId = function(id) { return document.getElementById(id); };
  var forwarded = '__PORT_8010__';
  // Production uses the site's Vercel function. Private previews use the signed proxy.
  var endpoint = forwarded.startsWith('__')
    ? '/api/agent-resources'
    : new URL(forwarded + '/api/agent-resources', document.baseURI).href;
  var token = '';
  // Production keeps the sign-in in a private HttpOnly cookie shared by every
  // Agent Resources page. Private previews run on another origin, so they keep
  // the token for this browser tab only.
  var cookieMode = forwarded.startsWith('__');
  var signedIn = false;
  var SAVED = 'opulence-agent-session';
  var itemView = byId('agent-item');
  function authHeaders(){return token?{Authorization:'Bearer '+token}:{};}
  // The preview frame blocks browser storage, so the preview keeps its test session in
  // this tab's window name, which survives same-tab page changes. Never used live.
  var SAVED_PREFIX = SAVED+':';
  function saveSession(t,expiresAt){if(cookieMode||!t)return;try{window.name=SAVED_PREFIX+JSON.stringify({token:t,expiresAt:expiresAt});}catch(_){}}
  function savedToken(){if(cookieMode)return '';try{if(window.name.indexOf(SAVED_PREFIX)!==0)return '';var s=JSON.parse(window.name.slice(SAVED_PREFIX.length));return s&&s.expiresAt>Date.now()&&/^[A-Za-z0-9_-]{43}$/.test(s.token)?s.token:'';}catch(_){return '';}}
  function forgetSession(){try{if(window.name.indexOf(SAVED_PREFIX)===0)window.name='';}catch(_){}}
  var views={'financial-concepts':'video','pdf-materials':'material','calculators':'calculator','presentations':'presentation','closers-corner':'training'};
  function slugFor(k){return Object.keys(views).find(function(key){return views[key]===k;})||'';}
  function pageHref(item){return 'agent-resource.html?id='+encodeURIComponent(item.embed.id);}
  function isTrainer(item){return item.type==='training'&&item.embed&&item.embed.format==='json';}
  var resources = [];
  var presentations = [];
  var kind = 'all';
  var expiryTimer;
  var busy = false;
  var epoch = 0;
  var mediaCleanup=[];
  var thumbs={};
  function clearThumbs(){Object.keys(thumbs).forEach(function(id){var t=thumbs[id];if(t&&t.url)URL.revokeObjectURL(t.url);if(t&&t.controller)t.controller.abort();});thumbs={};}
  function loadThumb(id,img,box){
    var entry=thumbs[id];
    function apply(e){if(e.url){img.src=e.url;box.classList.add('has-image');}}
    if(entry){if(entry.url)apply(entry);else if(entry.waiters)entry.waiters.push(function(){apply(thumbs[id]||{});});return;}
    var controller=new AbortController();
    entry=thumbs[id]={controller:controller,waiters:[function(){apply(thumbs[id]||{});}]};
    fetch(endpoint+'?thumb='+encodeURIComponent(id),{headers:authHeaders(),credentials:'same-origin',cache:'no-store',signal:controller.signal})
      .then(function(r){if(!r.ok)throw new Error('none');return r.blob();})
      .then(function(blob){if(thumbs[id]!==entry||!/^image\//.test(blob.type))return;entry.url=URL.createObjectURL(blob);})
      .catch(function(){})
      .finally(function(){if(thumbs[id]!==entry)return;var w=entry.waiters||[];entry.waiters=null;w.forEach(function(f){f();});});
  }
  var fiaForm=null;
  if(byId('fia-open'))import(new URL('./fia-form.mjs',document.baseURI).href).then(function(module){
    fiaForm=module.mountFiaForm({
      endpoint:endpoint.replace('/api/agent-resources','/api/fia-illustration'),
      getToken:function(){return token||(signedIn?'cookie':'');},
      onExpired:function(){lock('Your session has ended. Please sign in again.');}
    });
  }).catch(function(){
    var button=byId('fia-open');
    if(button)button.addEventListener('click',function(){
      var panel=byId('fia-panel');
      panel.hidden=false;panel.textContent='The illustration form could not be loaded. Please refresh the page.';
      button.setAttribute('aria-expanded','true');
    });
  });

  function clearMedia() {
    mediaCleanup.forEach(function(cleanup){cleanup();});
    mediaCleanup=[];
  }

  function lock(message, forget) {
    epoch++;
    token = '';
    signedIn = false;
    resources = [];
    presentations = [];
    clearTimeout(expiryTimer);
    clearMedia();
    clearThumbs();
    if(forget)forgetSession();
    if(fiaForm)fiaForm.reset();
    if(itemView){byId('agent-item-mount').replaceChildren();itemView.hidden=true;}
    else{
      ['video','material','training','presentation'].forEach(function(t){byId('agent-'+t+'-grid').replaceChildren();byId('agent-'+t+'-section').hidden=true;});
      closeAllCalcs();byId('agent-calculator-section').hidden=true;
      byId('agent-resource-count').textContent = '';
      byId('agent-library').hidden = true;
      byId('agent-search').value = '';
    }
    byId('agent-gate').hidden = false;
    byId('agent-code').value = '';
    byId('agent-code').type = 'password';
    byId('agent-show-code').textContent = 'Show';
    byId('agent-show-code').setAttribute('aria-label','Show passcode');
    byId('agent-show-code').setAttribute('aria-pressed','false');
    byId('agent-login-error').hidden = true;
    byId('agent-session-status').textContent = message || '';
    byId('agent-code').focus({preventScroll:true});
  }
  async function request(method, body, authorization) {
    var controller = new AbortController();
    var timeout = setTimeout(function(){controller.abort();},15000);
    try {
      var headers = {};
      if (body) headers['Content-Type'] = 'application/json';
      if (authorization===true) Object.assign(headers, authHeaders());
      else if (authorization) headers.Authorization = 'Bearer ' + authorization;
      var response = await fetch(endpoint, {
        method:method,headers:headers,body:body ? JSON.stringify(body) : undefined,
        credentials:'same-origin',cache:'no-store',signal:controller.signal
      });
      var data;
      try { data = await response.json(); } catch (_) { throw new Error('Access is temporarily unavailable. Please try again later.'); }
      if (!response.ok) {
        if (response.status === 429) throw new Error('Too many access attempts. Please wait 15 minutes before trying again.');
        if (response.status === 401) throw new Error(method === 'POST' ? 'That passcode was not recognized. Please try again.' : 'Your session has ended. Please enter the current passcode.');
        if (response.status === 503 || response.status === 422) throw new Error('Agent access is not available yet. Please contact your agency leader.');
        throw new Error('Unable to open the library. Please try again.');
      }
      return data;
    } catch(error) {
      if (error.name === 'AbortError') throw new Error('The request timed out. Please try again.');
      throw error;
    } finally { clearTimeout(timeout); }
  }
  function element(tag, text, className) {
    var el=document.createElement(tag);
    if(text) el.textContent=text;
    if(className) el.className=className;
    return el;
  }
  // Calculators are public site tools, so their markup ships with the page and opens in place.
  function closeCalc(card){
    var mount=card.querySelector('[data-calc-mount]');
    mount.hidden=true;card.classList.remove('is-open');
    card.querySelector('[data-calc-close]').hidden=true;card.querySelector('[data-calc-open]').hidden=false;
    var frame=mount.querySelector('iframe');if(frame)frame.remove();
  }
  function closeAllCalcs(){document.querySelectorAll('[data-calc-card].is-open').forEach(closeCalc);}
  function openCalc(card){
    card.classList.add('is-open');
    var mount=card.querySelector('[data-calc-mount]');mount.hidden=false;
    card.querySelector('[data-calc-open]').hidden=true;card.querySelector('[data-calc-close]').hidden=false;
    var roth=mount.querySelector('[data-agent-roth-mount]');
    if(roth&&!roth.querySelector('iframe')){
      var frame=element('iframe',null,'agent-calc-frame');
      frame.title='Multi-Year Roth Conversion Calculator';frame.src='calculators/roth-conversion/index.html?embed=1';
      frame.style.height='1400px';roth.append(frame);
    }
    card.scrollIntoView({block:'start',behavior:'smooth'});
  }
  document.querySelectorAll('[data-calc-card]').forEach(function(card){
    card.querySelector('[data-calc-open]').addEventListener('click',function(){openCalc(card);});
    card.querySelector('[data-calc-open-thumb]').addEventListener('click',function(){if(!card.classList.contains('is-open'))openCalc(card);});
    card.querySelector('[data-calc-close]').addEventListener('click',function(){closeCalc(card);card.scrollIntoView({block:'nearest'});card.querySelector('[data-calc-open]').focus({preventScroll:true});});
  });
  window.addEventListener('message',function(event){
    var frame=document.querySelector('.agent-calc-frame');
    if(!frame||event.source!==frame.contentWindow||!event.data)return;
    if(event.data.type==='opulence-roth-ready')frame.contentWindow.postMessage({type:'opulence-roth-theme',theme:document.documentElement.dataset.theme==='dark'?'dark':'light',background:getComputedStyle(frame.closest('.agent-resource-card')).backgroundColor},'*');
    if(event.data.type!=='opulence-roth-height')return;
    var h=Number(event.data.height);if(Number.isFinite(h)&&h>=100&&h<=60000)frame.style.height=Math.ceil(h)+'px';
  });
  // The Objection Trainer's library is encrypted in the vault like videos and PDFs.
  // It loads only with a valid session and is mounted in place, never stored.
  function trainingCard(item){
    var card=element('article',null,'agent-resource-card agent-resource-embedded agent-training-card');
    var thumb=element('button',null,'agent-thumb agent-thumb--calc has-image');thumb.type='button';
    thumb.setAttribute('aria-label','Open '+item.title);
    var img=element('img');img.alt='';img.decoding='async';img.loading='lazy';img.width=640;img.height=360;
    img.src='assets/images/agent-training/objection-trainer.webp';thumb.append(img);
    card.append(thumb,element('span','Tool · '+item.category,'agent-access-tag'),element('h3',item.title),element('p',item.description));
    if(!itemView)card.append(pageLink(item));
    var load=element('button','Open trainer','btn btn-outline agent-load');load.type='button';
    var close=element('button','Close','btn btn-outline agent-media-close');close.type='button';
    var mount=element('div',null,'agent-training-mount');
    var status=element('p','','agent-media-status');status.setAttribute('role','status');
    var controller=null,cleanup=null,active=true;
    function teardown(){if(controller)controller.abort();if(cleanup){cleanup();cleanup=null;}mount.replaceChildren();}
    mediaCleanup.push(function(){active=false;teardown();});
    thumb.addEventListener('click',function(){if(!card.classList.contains('is-open')&&!load.disabled)load.click();});
    close.addEventListener('click',function(){
      teardown();close.replaceWith(load);status.textContent='';card.classList.remove('is-open');
      load.disabled=false;load.focus({preventScroll:true});card.scrollIntoView({block:'nearest'});
    });
    load.addEventListener('click',async function(){
      load.disabled=true;status.textContent='Loading the objection library…';
      card.classList.add('is-open');
      controller=new AbortController();
      var timeout=setTimeout(function(){controller.abort();},60000);
      try{
        var opts={headers:authHeaders(),credentials:'same-origin',cache:'no-store',signal:controller.signal};
        var url=endpoint+'?media='+encodeURIComponent(item.embed.id);
        var head=await fetch(url,opts);
        if(!head.ok)throw new Error(head.status===401?'Your session has ended. Sign in again to open the trainer.':'The trainer is temporarily unavailable. Please try again.');
        var manifest=await head.json();
        if(manifest.transfer!=='chunks-v1'||manifest.mime!=='application/json'||!Number.isInteger(manifest.parts)||manifest.parts<1||manifest.parts>10)throw new Error('The trainer could not be loaded.');
        var pieces=[];
        for(var part=0;part<manifest.parts;part++){
          var piece=await fetch(url+'&part='+part,opts);
          if(!piece.ok)throw new Error(piece.status===401?'Your session has ended. Please sign in again.':'The trainer could not be loaded. Please try again.');
          pieces.push(await piece.arrayBuffer());
        }
        var blob=new Blob(pieces);
        if(blob.size!==manifest.size)throw new Error('The download was incomplete. Please try again.');
        var data=JSON.parse(await blob.text());
        if(!active)return;
        var mod=await import(new URL('./agent-objection-trainer.mjs?v=20261213d',document.baseURI).href);
        if(!active)return;
        cleanup=mod.mountTrainer({mount:mount,data:data.objections});
        load.replaceWith(close);status.textContent='';
        card.scrollIntoView({block:'start',behavior:'smooth'});
      }catch(error){
        if(active){status.textContent=error.name==='AbortError'?'Loading timed out. Please try again.':error.message;load.disabled=false;card.classList.remove('is-open');}
      }finally{clearTimeout(timeout);}
    });
    card.append(load,mount,status);
    return card;
  }
  function pageLink(item){
    var link=element('a','Open full page','agent-page-link');
    link.href=pageHref(item);
    link.setAttribute('aria-label','Open '+item.title+' on its own page');
    return link;
  }
  // PDFs open in their own browser tab so the reader can use the whole window.
  function pdfTab(item,className){
    var link=element('a',null,className);
    link.href=pageHref(item);link.target='_blank';
    if(cookieMode)link.rel='noopener';
    // Preview only: hand the test session to the new tab through its window name.
    else link.addEventListener('click',function(){link.target=SAVED_PREFIX+JSON.stringify({token:token,expiresAt:Date.now()+3600000});});
    link.setAttribute('aria-label','View '+item.title+' (opens in a new tab)');
    return link;
  }
  function pdfCard(item){
    var card=element('article',null,'agent-resource-card agent-resource-embedded');
    var thumb=pdfTab(item,'agent-thumb agent-thumb--pdf');
    var img=element('img');img.alt='';img.decoding='async';
    thumb.append(img,element('span','PDF','agent-thumb-badge'));
    if(item.cover){img.src=item.cover;img.width=640;img.height=360;thumb.classList.add('has-image');}
    else loadThumb(item.embed.id,img,thumb);
    var view=pdfTab(item,'btn btn-outline');view.textContent='View PDF';
    card.append(thumb,element('span',(item.type==='training'?'PDF':'Material')+' · '+item.category,'agent-access-tag'),element('h3',item.title),element('p',item.description),view);
    return card;
  }
  // Decks open in Google Drive; Drive sharing decides who can see each one.
  function presentationCard(item){
    try { if (new URL(item.url).protocol!=='https:') return null; } catch(_) { return null; }
    function driveLink(className){
      var a=element('a',null,className);
      a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
      a.setAttribute('aria-label','Open '+item.title+' in Google Drive (opens in a new tab)');
      return a;
    }
    var card=element('article',null,'agent-resource-card agent-resource-embedded agent-presentation-card');
    var thumb=driveLink('agent-thumb agent-thumb--pdf has-image');
    var img=element('img');img.alt='';img.decoding='async';img.width=640;img.height=360;img.src=item.cover;
    thumb.append(img,element('span','Slides','agent-thumb-badge'));
    var open=driveLink('btn btn-outline');open.textContent='Open';
    card.append(thumb,element('span','Presentation · '+item.category,'agent-access-tag'),element('h3',item.title),element('p',item.description),open);
    return card;
  }
  function resourceCard(item){
    if(!itemView&&item.embed&&item.embed.format==='pdf')return pdfCard(item);
    var card=element('article',null,'agent-resource-card');
    if(item.embed && ['video','guide','pdf'].includes(item.embed.format)) {
      var thumb=element('button',null,'agent-thumb agent-thumb--'+(item.embed.format==='pdf'?'pdf':'video'));
      thumb.type='button';
      thumb.setAttribute('aria-label',(item.embed.format==='pdf'?'View ':'Play ')+item.title);
      var img=element('img');img.alt='';img.decoding='async';
      thumb.append(img,element('span',item.embed.format==='pdf'?'PDF':'','agent-thumb-badge'));
      thumb.addEventListener('click',function(){var b=card.querySelector('.agent-load');if(b&&!b.disabled)b.click();});
      card.append(thumb);
      if(item.cover){img.src=item.cover;img.width=640;img.height=360;thumb.classList.add('has-image');}
      else loadThumb(item.embed.id,img,thumb);
    }
    card.append(element('span',(item.type==='video'||(item.embed&&item.embed.format==='video')?'Video':item.type==='training'?'PDF':'Material')+' · '+item.category,'agent-access-tag'));
    card.append(element('h3',item.title));
    card.append(element('p',item.description));
    if(item.embed&&!itemView)card.append(pageLink(item));
    if(item.embed && ['video','guide','pdf'].includes(item.embed.format)) {
      card.classList.add('agent-resource-embedded');
      var mount=element('div',null,'agent-media-mount');
      var load=element('button',item.embed.format==='pdf'?'View PDF':item.embed.format==='guide'?'Play guide':'Play video','btn btn-outline agent-load');
      load.type='button';
      var status=element('p','','agent-media-status');
      status.setAttribute('role','status');
      var controller=null,objectUrl='',active=true,pdfCleanup=null;
      var close=element('button','Close','btn btn-outline agent-media-close');
      close.type='button';
      function teardown(){
        if(controller)controller.abort();
        if(pdfCleanup){pdfCleanup();pdfCleanup=null;}
        var video=mount.querySelector('video');
        if(video){video.pause();video.removeAttribute('src');video.load();}
        mount.replaceChildren();
        if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl='';}
      }
      mediaCleanup.push(function(){active=false;teardown();});
      function openCard(){
        card.classList.add('is-open');
        card.scrollIntoView({block:'nearest',behavior:'smooth'});
      }
      close.addEventListener('click',function(){
        teardown();close.remove();status.textContent='';
        card.classList.remove('is-open');
        load.disabled=false;card.insertBefore(load,mount);load.focus({preventScroll:true});
        card.scrollIntoView({block:'nearest'});
      });
      load.addEventListener('click',async function(){
        load.disabled=true;status.textContent=item.embed.format==='pdf'?'Preparing PDF…':'Loading player…';
        openCard();
        controller=new AbortController();
        var timeout=setTimeout(function(){controller.abort();},60000);
        try {
          var response=await fetch(endpoint+'?media='+encodeURIComponent(item.embed.id),{
            headers:authHeaders(),credentials:'same-origin',
            cache:'no-store',signal:controller.signal
          });
          if(!response.ok)throw new Error(response.status===401?'Your session has ended. Sign in again to load this resource.':'This player is temporarily unavailable. Please try again.');
          var blob;
          if((response.headers.get('Content-Type')||'').includes('application/json')){
            var manifest=await response.json();
            if(manifest.transfer!=='chunks-v1'||!Number.isInteger(manifest.parts)||manifest.parts<1||manifest.parts>100||!Number.isInteger(manifest.size)||manifest.size<1||manifest.size>200*1024*1024)throw new Error('Invalid media response.');
            var pieces=[];
            for(var part=0;part<manifest.parts;part++){
              if(!active)return;
              status.textContent='Loading '+Math.round(part/manifest.parts*100)+'%…';
              var piece=await fetch(endpoint+'?media='+encodeURIComponent(item.embed.id)+'&part='+part,{
                headers:authHeaders(),credentials:'same-origin',cache:'no-store',signal:controller.signal
              });
              if(!piece.ok)throw new Error(piece.status===401?'Your session has ended. Please sign in again.':'This resource could not be loaded. Please try again.');
              pieces.push(await piece.blob());
            }
            blob=new Blob(pieces,{type:manifest.mime});
            if(blob.size!==manifest.size)throw new Error('The download was incomplete. Please try again.');
          } else blob=await response.blob();
          if(!active)return;
          var expected=item.embed.format==='pdf'?'application/pdf':item.embed.format==='video'?'video/mp4':'text/html';
          if(!blob.type.startsWith(expected))throw new Error('The media could not be loaded.');
          objectUrl=URL.createObjectURL(blob);
          if(item.embed.format==='pdf'){
            var download=element('a','Download PDF','btn btn-outline');
            download.href=objectUrl;download.download=item.title.replace(/[^\w -]/g,'')+'.pdf';
            mount.append(download);
            try {
              var viewerModule=await import(new URL('./agent-pdf-viewer.mjs?v=20261228',document.baseURI).href);
              if(!active)return;
              pdfCleanup=await viewerModule.mountPdf({mount:mount,blob:blob,title:item.title,status:status,isActive:function(){return active;},download:download,onClose:closeReader});
              if(!active){pdfCleanup();return;}
              load.replaceWith(close);
            } catch(pdfError) {
              document.documentElement.classList.remove('agent-pdf-open');mount.replaceChildren(download);
              if(active){load.replaceWith(close);status.textContent='The reader is unavailable. You can still download the original PDF.';}
            }
            return;
          }
          var player;
          if(item.embed.format==='video'){
            player=element('video');player.controls=true;player.playsInline=true;player.preload='metadata';
            player.setAttribute('aria-label',item.title);
            player.addEventListener('error',function(){status.textContent='Your browser could not play this video. Please try another browser.';});
          } else {
            player=element('iframe');player.title=item.title+' narrated animation';
            player.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
            player.setAttribute('allow','fullscreen');player.allowFullscreen=true;
          }
          player.src=objectUrl;mount.append(player);load.replaceWith(close);
          status.textContent='Use the player controls to start playback.';
        } catch(error) {
          if(active){status.textContent=error.name==='AbortError'?'Loading timed out. Please try again.':error.message;load.disabled=false;card.classList.remove('is-open');}
        } finally {clearTimeout(timeout);}
      });
      card.append(load,mount,status);return card;
    }
    var link=element('a',item.type==='video'?'Watch video':'Open material','btn btn-outline');
    // The server permits HTTPS links only; repeat the check at the rendering boundary.
    try { if (new URL(item.url).protocol!=='https:') return null; } catch(_) { return null; }
    link.href=item.url; link.target='_blank'; link.rel='noopener noreferrer'; link.referrerPolicy='no-referrer';
    link.setAttribute('aria-label',(item.type==='video'?'Watch ':'Open ')+item.title+' (opens in a new tab)');
    card.append(link); return card;
  }
  function renderResources() {
    clearMedia();
    var query=byId('agent-search').value.trim().toLowerCase();
    var home=kind==='all';
    var browsing=home&&!query;
    byId('agent-category-tiles').hidden=!home;
    byId('agent-category-bar').hidden=home;
    byId('agent-resource-count').hidden=!(home&&query);
    var shown=resources.filter(function(item) {
      return !browsing && (kind==='all'||item.type===kind) && (item.title+' '+item.description+' '+item.category).toLowerCase().includes(query);
    });
    var grids={video:byId('agent-video-grid'),material:byId('agent-material-grid'),training:byId('agent-training-grid'),presentation:byId('agent-presentation-grid')};
    grids.video.replaceChildren();grids.material.replaceChildren();grids.training.replaceChildren();grids.presentation.replaceChildren();
    shown.forEach(function(item) {
      var card=isTrainer(item)?trainingCard(item):resourceCard(item);
      if(card)grids[item.type==='video'?'video':item.type==='training'?'training':'material'].append(card);
    });
    var decks=presentations.filter(function(item){
      return !browsing && (kind==='all'||kind==='presentation') && (item.title+' '+item.description+' '+item.category).toLowerCase().includes(query);
    });
    decks.forEach(function(item){var card=presentationCard(item);if(card)grids.presentation.append(card);});
    ['video','material','training','presentation'].forEach(function(t){
      var n=grids[t].children.length;
      byId('agent-'+t+'-section').hidden=n===0;
      byId('agent-'+t+'-count').textContent=n+(n===1?' item':' items');
    });
    var calcCards=Array.prototype.slice.call(document.querySelectorAll('[data-calc-card]'));
    var calcShown=0;
    calcCards.forEach(function(card){
      var match=!browsing&&(kind==='all'||kind==='calculator')&&card.dataset.calcSearch.toLowerCase().includes(query);
      if(!match&&card.classList.contains('is-open'))closeCalc(card);
      card.hidden=!match;if(match)calcShown++;
    });
    byId('agent-calculator-section').hidden=calcShown===0;
    byId('agent-calculator-count').textContent=calcShown+(calcShown===1?' item':' items');
    byId('agent-resource-count').textContent=(shown.length+calcShown+decks.length)+' of '+(resources.length+calcCards.length+presentations.length)+' resources';
    byId('agent-empty').hidden=browsing||shown.length+calcShown+decks.length>0;
    var totals={video:0,material:0,training:0};resources.forEach(function(r){if(totals[r.type]!==undefined)totals[r.type]++;});
    var labels={video:['video','videos'],material:['PDF','PDFs'],calculator:['calculator','calculators'],training:['resource','resources'],presentation:['presentation','presentations']};
    totals.calculator=calcCards.length;totals.presentation=presentations.length;
    Object.keys(labels).forEach(function(t){var n=totals[t];var el=byId('agent-category-count-'+t);if(el)el.textContent=n+' '+labels[t][n===1?0:1];});
    byId('agent-empty-title').textContent=resources.length ? 'No matching resources.' : 'Your library is ready to grow.';
    byId('agent-empty-description').textContent=resources.length
      ? 'Try a different search term or go back to all categories.'
      : 'Approved materials and training videos will appear here as they are added. Check back with your agency leader for the first resources.';
  }
  byId('agent-show-code').addEventListener('click',function(){
    var show=byId('agent-code').type==='password';
    byId('agent-code').type=show?'text':'password';
    this.textContent=show?'Hide':'Show';
    this.setAttribute('aria-label',show?'Hide passcode':'Show passcode');
    this.setAttribute('aria-pressed',String(show));
  });
  form.addEventListener('submit',async function(event){
    event.preventDefault();
    if(busy) return;
    var code=byId('agent-code').value;
    var error=byId('agent-login-error');
    error.hidden=true;
    byId('agent-session-status').textContent='';
    if(!/^\d{4}$/.test(code)){
      error.textContent='Please enter exactly four digits.'; error.hidden=false;
      byId('agent-code').setAttribute('aria-invalid','true'); byId('agent-code').focus(); return;
    }
    byId('agent-code').removeAttribute('aria-invalid');
    busy=true; byId('agent-unlock').disabled=true; byId('agent-unlock').textContent='Checking access…';
    var turn=epoch;
    var issued=false;
    try {
      var session=await request('POST',{code:code});
      byId('agent-code').value='';
      if(!Number.isFinite(session.expiresAt)||(!cookieMode&&!session.token)) throw new Error('Unable to confirm access.');
      issued=true; token=session.token||''; saveSession(token,session.expiresAt);
      var library=await request('GET',null,true);
      if(turn!==epoch) { request('DELETE',null,true).catch(function(){}); return; }
      unlock(library,true);
    } catch(failure) {
      if(issued&&turn===epoch) { request('DELETE',null,true).catch(function(){}); token=''; forgetSession(); }
      if(turn===epoch) {
        error.textContent=failure.message || 'Unable to connect. Please try again.';error.hidden=false;
        error.tabIndex=-1;error.focus();
      }
    } finally {
      byId('agent-code').value='';
      busy=false;byId('agent-unlock').disabled=false;byId('agent-unlock').textContent='Unlock Agent Resources';
    }
  });
  // Shows the library or the single resource page once the server accepts the session.
  function unlock(library,fresh){
    if(!Array.isArray(library.resources)) throw new Error('Unable to load resources.');
    signedIn=true; resources=library.resources; presentations=Array.isArray(library.presentations)?library.presentations:[];
    byId('agent-gate').hidden=true; byId('agent-session-status').textContent='';
    if(itemView){
      itemView.hidden=false; renderItem();
    } else {
      kind=views[location.hash.slice(1)]||'all';
      if(location.hash&&kind==='all')history.replaceState(null,'',location.pathname+location.search);
      document.querySelectorAll('[data-resource-filter]').forEach(function(button){button.setAttribute('aria-pressed',String(button.dataset.resourceFilter===kind));});
      renderResources();
      byId('agent-library').hidden=false;
      if(fresh){byId('agent-library-title').focus({preventScroll:true});byId('agent-library').scrollIntoView({block:'start',behavior:'instant'});}
    }
    clearTimeout(expiryTimer);
    if(Number.isFinite(library.expiresAt))expiryTimer=setTimeout(function(){lock('Your session has expired. Please enter the passcode again.',true);},Math.max(0,library.expiresAt-Date.now()));
  }
  // Opening any Agent Resources page reuses an active sign-in without the passcode.
  async function restore(){
    token=savedToken();
    if(!cookieMode&&!token)return;
    var turn=epoch;
    byId('agent-session-status').textContent='Checking your sign-in…';
    try {
      var library=await request('GET',null,true);
      if(turn!==epoch)return;
      unlock(library,false);
    } catch(_) {
      if(turn!==epoch)return;
      token=''; forgetSession(); byId('agent-session-status').textContent='';
    }
  }
  // Closes the PDF's tab; if the browser keeps it open, returns to the library instead.
  function closeReader(){
    window.close();
    setTimeout(function(){location.href=byId('agent-item-back').href;},200);
  }
  function renderItem(){
    var id=new URLSearchParams(location.search).get('id')||'';
    var item=resources.find(function(r){return r.embed&&r.embed.id===id;});
    var mount=byId('agent-item-mount');
    clearMedia(); mount.replaceChildren();
    var back=byId('agent-item-back');
    if(!item){
      back.href='agent-resources.html';
      var missing=element('div',null,'agent-empty');
      missing.append(element('h3','This resource is not in the library.'),element('p','It may have been renamed or removed. Go back to the library to browse what is available.'));
      mount.append(missing);
      document.title='Agent Resources | Opulence Venture Group';
      return;
    }
    var slug=slugFor(item.type==='video'?'video':item.type==='training'?'training':'material');
    back.href='agent-resources.html'+(slug?'#'+slug:'');
    document.title=item.title+' | Agent Resources | Opulence Venture Group';
    var card=isTrainer(item)?trainingCard(item):resourceCard(item);
    if(!card)return;
    card.classList.add('agent-item-card');
    mount.append(card);
    var load=card.querySelector('.agent-load');
    if(load)load.click();
    else{var link=card.querySelector('a.btn');if(link)link.focus({preventScroll:true});}
  }
  byId('agent-signout').addEventListener('click',async function(){
    var current=token||true;lock('You have signed out.',true);
    try {await request('DELETE',null,current);} catch(_) {byId('agent-session-status').textContent='This page is locked. The server could not confirm sign-out; the previous session will expire automatically.';}
  });
  if(itemView){
    window.addEventListener('pagehide',function(){lock();});
    window.addEventListener('pageshow',function(event){if(event.persisted)restore();});
    restore();
    return;
  }
  byId('agent-search').addEventListener('input',renderResources);
  // Each category opens as its own view inside the library, with its own address.
  function showView(next,push){
    if(next===kind)return;
    kind=next;byId('agent-search').value='';
    if(push){var slug=slugFor(next);history.pushState({agentView:next},'',slug?'#'+slug:location.pathname+location.search);}
    renderResources();
    byId('agent-library').scrollIntoView({block:'start',behavior:'instant'});
  }
  document.querySelectorAll('.agent-category-tile').forEach(function(tile){
    tile.addEventListener('click',function(){showView(tile.dataset.resourceFilter,true);});
  });
  byId('agent-category-back').addEventListener('click',function(){
    if(history.state&&history.state.agentView)history.back();else showView('all',true);
  });
  window.addEventListener('popstate',function(){
    if(!signedIn)return;
    var next=views[location.hash.slice(1)]||'all';
    if(next!==kind){kind=next;byId('agent-search').value='';renderResources();byId('agent-library').scrollIntoView({block:'start',behavior:'instant'});}
  });
  // Do not keep library contents in a back/forward snapshot; check the sign-in again instead.
  window.addEventListener('pagehide',function(){lock();});
  window.addEventListener('pageshow',function(event){if(event.persisted)restore();});
  restore();
})();
