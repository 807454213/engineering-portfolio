(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const ui=window.PortfolioUI;
  const {esc,pad,date,projectLink,out,arrow,back}=ui;
  const data=window.portfolio,works=data.works;
  const home=$('#exhibition'),article=$('#article'),phonePicks=$('#picks');
  const worksSection=$('#works'),intro=$('#welcome');
  const pages={index:$('#directory'),notes:$('#notes'),about:$('#about'),work:article,note:$('#note')};
  const names={home:'个人作品集',about:'关于我',index:'作品',notes:'随记'};
  const saved={index:0,about:0,notes:0};
  const mast=$('.mast'),brand=$('.brand');
  const tabs=[...mast.querySelectorAll('.chapters a')];
  const activeLine=document.createElement('i');
  activeLine.setAttribute('aria-hidden','true');
  $('#welcome-title').textContent=data.author;
  // Optional notes use {id,title,date,paragraphs:[]}. The archive always
  // includes every work. To hand-pick the rail, use work IDs or "note:ID".
  const notes=data.notes||[];
  const entries=new Map(works.map(w=>[w.id,w]));
  notes.forEach(n=>entries.set('note:'+n.id,n));
  const selected=data.selection?.map(key=>entries.get(key)).filter(Boolean);
  const picks=selected?.length?[...new Set(selected)]:works.slice(0,3);
  const entryLink=w=>notes.includes(w)?'#/note/'+encodeURIComponent(w.id):projectLink(w);
  const entryKey=w=>notes.includes(w)?'n'+notes.indexOf(w):'w'+works.indexOf(w);
  const reading=k=>k==='work'||k==='note';
  const tabFor=k=>({work:'index',note:'notes'})[k]||k;
  let current='home',origin='home',last=null,transition;
  // Compact and wide screens share the anchor and the same selection.
  const compact=matchMedia('(max-width: 760px), (max-width: 980px) and (max-height: 499px), (max-width: 980px) and (orientation: landscape) and (pointer: coarse)');
  const portrait=matchMedia('(orientation: portrait)');
  let scene=null,terrain=null;
  function drawTrace(parent,part,curve,height){
    const layers=[[47,.035,'#ff6319'],[26,.058,'#ff6011'],[13,.1,'#ff570c'],[6,.21,'#ff5b11'],[2.8,.75,'#ff731c'],[1.15,1,'#ffe1a0']];
    const strokes=layers.map(([width,alpha,color])=>`<path d="${curve}" stroke="${color}" stroke-opacity="${alpha}" stroke-width="${width}"/>`).join('');
    parent.insertAdjacentHTML('afterbegin',`<svg class="touch-trace ${part}" aria-hidden="true" focusable="false"
      viewBox="0 0 390 ${height}" fill="none" preserveAspectRatio="none">${strokes}
      <path class="dash" d="${curve}" pathLength="100" stroke="#ff812f" stroke-width="6" stroke-opacity=".48"/>
      <path class="dash" d="${curve}" pathLength="100" stroke="#fff9d8" stroke-width="1.8"/>
    </svg>`);
  }
  function mountPhone(){
    if(!terrain){
      terrain=document.createElement('canvas');terrain.className='touch-land';
      $('.vista').append(terrain);
      drawTrace(intro,'approach-line','M-12 60 C64 78 78 228 180 227 S298 145 358 210 C421 277 299 329 242 422',422);
      drawTrace(worksSection,'arrival-line','M242 0 C209 57 389 79 352 146 S123 175 -22 243',270);
      const calm=!!navigator.connection?.saveData||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=2;
      document.body.classList.toggle('quiet-lines',calm);
      if('IntersectionObserver' in window&&!calm){
        const observer=new IntersectionObserver(entries=>{
          for(const e of entries)e.target.classList.toggle('flowing',e.isIntersecting);
        });
        for(const trace of document.querySelectorAll('.touch-trace'))observer.observe(trace);
      }
    }
    const vertical=portrait.matches;
    if(terrain.dataset.format!==(vertical?'portrait':'wide'))Landscape.still(terrain,vertical);
  }
  function layoutMode(){
    const phone=compact.matches;
    document.body.classList.toggle('handset',phone);
    home.inert=phone||current!=='home';
    home.setAttribute('aria-hidden',String(home.inert));
    if(phone){
      scene?.travel(0,true);
      mountPhone();
    }else{
      if(!scene)scene=Landscape.mount(home,picks,{intro,entryLink});
      else scene.layout();
    }
    syncMenu();
  }
  function markPage(key){
    const link=tabs.find(tab=>tab.dataset.page===key)||brand;
    if(link.hasAttribute('aria-current'))return;
    mast.querySelector('[aria-current]')?.removeAttribute('aria-current');
    link.setAttribute('aria-current','page');
    if(link===brand)activeLine.remove();
    else link.append(activeLine);
  }
  function syncMenu(){
    phonePicks.hidden=!compact.matches||current!=='home';
    if(current!=='home')markPage(tabFor(current));
    if(current==='home'){
      worksSection.setAttribute('role','region');
      worksSection.setAttribute('aria-label','选集');
    }else{
      worksSection.removeAttribute('role');
      worksSection.removeAttribute('aria-label');
    }
  }
  // Keep a settled directory at the top after rotation. Partial scrolls and
  // ordinary address-bar height changes do not initiate a page jump.
  let lastCover=0;
  function fitPhone(){
    if(!compact.matches||current!=='home'){lastCover=0;return}
    const height=worksSection.offsetTop;
    if(lastCover&&height>lastCover+1&&scrollY>=lastCover-1&&scrollY<height-1){
      window.scrollTo({top:height,behavior:'instant'});
    }
    lastCover=height;
  }
  const href=k=>k==='home'?'#works':'#/'+k;
  const onTrack=()=>current==='home'&&worksSection.getBoundingClientRect().top<=1;
  let alignedAt=-Infinity;
  function syncScroll(instant=false){
    if(compact.matches&&current!=='home')return;
    const top=worksSection.getBoundingClientRect().top;
    if(current==='home')markPage(top<=intro.offsetHeight*.5?'home':'welcome');
    if(compact.matches||!scene)return;
    const aligned=current==='home'&&top<=1;
    scene.travel(current==='home'&&!aligned?1-top/Math.max(1,intro.offsetHeight):1,instant===true);
    if(aligned&&!home.classList.contains('aligned'))alignedAt=performance.now();
    home.classList.toggle('aligned',aligned);
  }
  window.addEventListener('scroll',syncScroll,{passive:true});
  window.addEventListener('resize',syncScroll,{passive:true});
  // A keyboard user can tab directly to a link in the other section.
  // Focus always wins over an unfinished camera movement.
  const inValley=()=>home.closest('main').classList.contains('in-valley');
  document.addEventListener('focusin',e=>{
    if(compact.matches||current!=='home'||!e.target.matches('a:focus-visible,button:focus-visible'))return;
    const destination=intro.contains(e.target)?intro:worksSection.contains(e.target)?worksSection:null;
    if(!destination||!inValley()&&Math.abs(destination.getBoundingClientRect().top)<=1)return;
    destination.scrollIntoView({behavior:'instant'});
    syncScroll(true);
  });
  const row=(w,cls,html)=>`<a href="${entryLink(w)}" data-entry="${entryKey(w)}" class="${cls}">${html}${out}</a>`;
  const homeLink=`${back} 返回首页`;
  $('.to-picks').innerHTML=back+'返回选集';
  $('#picks .browse').insertAdjacentHTML('beforeend',arrow);
  const direction=w=>w.direction||w.stage||w.descriptor||w.category||w.date||'';
  $('#rows').innerHTML=picks.map((w,i)=>row(w,'row',`
    <span class="num">${pad(i+1)}</span>
    <div><strong>${esc(w.title)}</strong><span class="row-note">${esc(direction(w))}</span></div>
  `)).join('')||'<p>暂无选集</p>';

  function archiveRow(w,i){
    return row(w,'entry',`<span class="date">${esc(date(w,i))}</span>
      <strong>${esc(w.title)}</strong>
      <span class="row-note">${esc(w.direction||w.stage||w.descriptor||'')}</span>`);
  }
  $('#archive').innerHTML=works.map(archiveRow).join('')||'<p>暂无作品</p>';

  // A ruled line gradually rises into the contours of the same valley.
  // Only the tiny glint moves. The rest is static SVG.
  function paper(){
    let inkline;
    const lines=Array.from({length:48},(_,i)=>{
      const t=i/47,y=127+391*t,crest=Math.sin(t*Math.PI),height=116*(1-t)+133*crest;
      const path=`M-20 ${y} H175 C460 ${y} 467 ${y+height*.14} 658 ${y-height*.12}
        S880 ${y-height*1.18} 1056 ${y-height*.84}
        S1220 ${y+height*.13} 1480 ${y-height*.52}`;
      if(i===19){inkline=path;return ''}
      return `<path d="${path}" opacity="${(.035+.54*crest).toFixed(3)}"/>`;
    });
    return `<svg class="paper" aria-hidden="true" viewBox="0 0 1440 560" preserveAspectRatio="none" fill="none">
      <defs>
        <linearGradient id="ink"><stop stop-color="#5c879d"/><stop offset=".52" stop-color="#77a9c9"/><stop offset=".76" stop-color="#d5e7e7"/><stop offset="1" stop-color="#567d94"/></linearGradient>
        <linearGradient id="nib"><stop stop-color="#fd7224" stop-opacity=".04"/><stop offset=".45" stop-color="#ff8e49"/><stop offset=".73" stop-color="#ffe3b6"/><stop offset=".98" stop-color="#ff8035" stop-opacity=".45"/></linearGradient>
        <path id="inkline" pathLength="100" d="${inkline}"/>
      </defs>
      <g stroke="url(#ink)" stroke-width=".9">${lines.join('')}</g>
      <use href="#inkline" stroke="#ff7a2b" stroke-width="7" opacity=".16" class="penumbra"/>
      <use href="#inkline" stroke="url(#nib)" stroke-width="1.6"/>
      <use href="#inkline" stroke="#fff4d7" stroke-width="2.2" class="glint"/>
    </svg>`;
  }
  pages.notes.classList.toggle('blank',!notes.length);
  pages.notes.innerHTML=`<div class="menu-head"><h1 tabindex="-1">随记</h1></div>`+
    (notes.length?notes.map(archiveRow).join(''):`
      <p>暂时还没有随记。</p>
      <a class="return browse" href="#/index">浏览作品 ${arrow}</a>${paper()}`);
  const paragraphs=ps=>ps.map(p=>'<p>'+esc(p)+'</p>').join('');
  pages.about.innerHTML=`<div class="bio"><h1 tabindex="-1">${esc(data.author)}</h1>
    <div>${paragraphs(data.introduction)}</div></div>
    <h2 class="trace-title">相关作品</h2>
    <div class="timeline">${data.works.map((w,i)=>row(w,'milestone',`<span class="date">${esc(date(w,i))}</span>
      <div><strong>${esc(w.stage||w.direction||w.title)}</strong><p>${esc(w.growth||w.summary||w.subtitle||w.intro)}</p></div>
      <span class="related">${esc(w.title)}</span>`)).join('')}
    </div><a class="return" href="#welcome">${homeLink}</a>`;

  function rememberTrack(){
    if(location.hash!=='#works')history.replaceState(history.state,'','#works');
  }
  const modified=e=>e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.defaultPrevented;
  worksSection.addEventListener('click',e=>{
    if(current==='home'&&!modified(e)&&e.target.closest('a[href^="#/"]'))rememberTrack();
  });
  function details(w){
    const label={home:'返回选集',index:'返回作品',about:'返回关于我',notes:'返回随记'}[origin];
    const exit=`<a class="return" data-back href="${href(origin)}">${back}${label}</a>`;
    if(current==='note'){
      pages.note.innerHTML=exit+`<h1 tabindex="-1" class="note-title">${esc(w.title)}</h1>
        <p class="date">${esc(w.date)}</p><div class="writing">${paragraphs(w.paragraphs||[])}</div>`+exit;
      return;
    }
    article.innerHTML=exit+ui.report(w)+'<div class="story-foot">'+exit+'</div>';
  }
  function backToOrigin(){
    const key=reading(current)?origin:'home';
    if(history.state?.from===key)history.back();
    else location.hash=href(key);
  }
  document.addEventListener('click',e=>{
    if(modified(e))return;
    const a=e.target.closest('a');
    if(!a)return;
    // Natural scrolling does not change the hash. Restore the visible
    // section when Back follows a link from the shared navigation.
    if(current==='home'&&mast.contains(a)&&a.hash.startsWith('#/')){
      const anchor=brand.hasAttribute('aria-current')?'#welcome':'#works';
      if(location.hash!==anchor)history.replaceState(history.state,'',anchor);
    }
    if(a.hasAttribute('data-back')){e.preventDefault();backToOrigin()}
    else if(current!=='home'&&['#works','#welcome'].includes(a.hash)){
      // Capture the reading position before a native anchor can scroll it.
      e.preventDefault();history.pushState({portfolio:true,from:current},'',a.href);route();
    }else if(current==='home'&&a.dataset.page==='home')scene?.reset();
  });
  function entryNode(key,w){
    if(key==='home'&&!compact.matches)return home.querySelector('[data-i="'+picks.indexOf(w)+'"]');
    return (key==='home'?phonePicks:pages[key]).querySelector('[data-entry="'+entryKey(w)+'"]');
  }
  // Pass the selected name from the rail (or a row) into the reader and
  // retrace the same path on return. Only a visible title may travel.
  function carry(key,w){
    let title;
    if(reading(key))title=pages[key].querySelector('.project-title,.note-title');
    else if(key==='home'&&!compact.matches&&scene.index===picks.indexOf(w)&&scene.index>=0){
      title=home.querySelector('.selection strong');
    }else title=entryNode(key,w)?.querySelector('.related,.caption span,strong');
    const r=title?.getBoundingClientRect();
    if(!r?.width||r.top<0||r.bottom>innerHeight)return null;
    title.classList.add('carry');
    return title;
  }
  function route(first=false){
    const [seg,slug]=location.hash.slice(2).split('/');
    const pool=seg==='note'?notes:works;
    const idx=pool.findIndex(w=>encodeURIComponent(w.id)===slug);
    const next=reading(seg)&&idx>=0?seg:['index','notes','about'].includes(seg)?seg:'home';
    const from=current,prev=last,atWorks=location.hash==='#works';
    if(!first&&next===from&&!reading(next)){
      if(next==='home'&&!atWorks){
        if(!compact.matches)scene.reset();
        if(location.hash!=='#welcome'){
          window.scrollTo({top:0,behavior:'instant'});intro.focus({preventScroll:true});
        }
      }
      return;
    }
    if(from in saved)saved[from]=scrollY;
    transition?.skipTransition();
    if(!history.state?.portfolio)history.replaceState({portfolio:true,from:first?null:from},'');
    const source=history.state.from;
    const returning=reading(from)&&next===origin;
    if(reading(next))origin=['index','about','notes','home'].includes(source)?source:tabFor(next);
    const item=reading(next)?pool[idx]:prev;
    const animate=!first&&!ui.paused&&!!document.startViewTransition;
    const pair=animate&&((reading(next)&&!reading(from))||returning);
    document.querySelectorAll('.carry').forEach(n=>n.classList.remove('carry'));
    const outgoing=pair&&carry(from,item);
    let incoming;
    const update=()=>{
      if(reading(from)){
        pages[from].replaceChildren();
      }
      current=next;document.body.dataset.state=next;
      home.inert=next!=='home'||compact.matches;home.setAttribute('aria-hidden',String(home.inert));
      for(const [k,p] of Object.entries(pages))p.hidden=k!==next;
      if(reading(next)){
        last=item;
        details(item);
      }else if(next==='home'&&!compact.matches){
        if(atWorks&&returning&&picks.includes(prev))scene.lock(picks.indexOf(prev));
        else scene.reset();
      }
      syncMenu();
      document.title=data.author+' · '+(reading(next)?item.title:names[next]);
      const y=next==='home'?(atWorks?worksSection.offsetTop:0):returning?saved[next]||0:0;
      window.scrollTo({top:y,behavior:'instant'});
      syncScroll(true);
      if(!first){
        const link=returning&&(!reading(next))?entryNode(next,prev):null;
        const focus=link||(next==='home'?(atWorks?worksSection:intro):pages[next].querySelector('h1'));
        focus?.focus({preventScroll:true});
        if(link){
          const r=link.getBoundingClientRect();
          if(r.top<0||r.bottom>innerHeight)link.scrollIntoView({behavior:'instant',block:'nearest'});
        }
      }
      if(outgoing){
        outgoing.classList.remove('carry');
        incoming=carry(next,item);
      }
    };
    if(!animate){update();return}
    const rank=k=>tabs.findIndex(t=>t.dataset.page===tabFor(k));
    document.documentElement.classList.toggle('retreat',returning||(!reading(next)&&rank(from)>rank(next)));
    const vt=document.startViewTransition(update);transition=vt;
    vt.ready.catch(()=>{});
    vt.finished.finally(()=>{
      if(vt!==transition)return;
      incoming?.classList.remove('carry');
      document.documentElement.classList.remove('retreat');
      transition=null;
    });
  }
  brand.addEventListener('click',()=>{if(current==='home'&&!compact.matches)scene.reset()});
  function setMotion(paused){
    ui.setPaused(paused);
    for(const b of document.querySelectorAll('[data-motion]'))b.textContent=paused?'开启动效':'暂停动效';
    if(paused)transition?.skipTransition();
  }
  for(const b of document.querySelectorAll('[data-motion]'))b.addEventListener('click',()=>{
    if(ui.paused)document.body.classList.remove('quiet-lines');
    setMotion(!ui.paused);
  });
  ui.reduced.addEventListener('change',()=>setMotion(ui.reduced.matches));
  setMotion(ui.paused);
  let wheelAt=0,lock=0,sum=0,pageGesture=false;
  window.addEventListener('wheel',e=>{
    if(compact.matches||current!=='home'||picks.length<2||e.ctrlKey||e.metaKey||scene.dragging)return;
    // A page scroll (especially trackpad momentum) never counts as a pick.
    const now=performance.now(),gap=now-wheelAt;wheelAt=now;
    const horizontal=Math.abs(e.deltaX)>Math.abs(e.deltaY);
    if(inValley()||!home.classList.contains('aligned')||!onTrack()||now-alignedAt<180||
        (!horizontal&&(e.deltaY<=0||scrollY+innerHeight<document.documentElement.scrollHeight-2))){
      sum=0;pageGesture=true;return;
    }
    if(pageGesture&&gap<170)return;
    pageGesture=false;
    if(gap>155)sum=0;
    if(now<lock&&gap<145)return;
    sum+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode?32:1);
    if(Math.abs(sum)>=36){scene.next(Math.sign(sum));lock=now+415;sum=0}
  },{passive:true});
  document.addEventListener('visibilitychange',()=>document.body.classList.toggle('page-away',document.hidden));
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(current!=='home'){if(e.key==='Escape'&&!e.repeat)backToOrigin();return}
    if(compact.matches||!picks.length||!onTrack()||intro.contains(e.target))return;
    if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(e.key)){
      if(inValley())syncScroll(true);
      e.preventDefault();
      if(e.key==='Home'||e.key==='End')scene.lock(e.key==='Home'?0:picks.length-1);
      else scene.next(['ArrowRight','ArrowDown'].includes(e.key)?1:-1);
      if(document.activeElement!==document.body)scene.focus();
    }else if(e.key==='Escape'){
      scene.reset();document.activeElement.blur();
    }else if(e.key==='Enter'&&e.target===document.body&&scene.index>=0){
      rememberTrack();location.hash=entryLink(picks[scene.index]);
    }
    else if(e.code==='Space'&&e.target===document.body&&!e.repeat){e.preventDefault();setMotion(!ui.paused)}
  });
  layoutMode();
  compact.addEventListener('change',()=>{
    const keepWorks=current==='home'&&(location.hash==='#works'||onTrack());
    layoutMode();
    if(keepWorks)worksSection.scrollIntoView({behavior:'instant'});
    syncScroll(true);
  });
  portrait.addEventListener('change',()=>{if(compact.matches)mountPhone()});
  new ResizeObserver(fitPhone).observe(intro);
  window.addEventListener('resize',fitPhone,{passive:true});
  history.scrollRestoration='manual';
  window.addEventListener('hashchange',()=>route());
  route(true);
})();
