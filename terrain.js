/* 地形光轨 · 原始地形公式的浏览器版本。两屏共用山形数据和深度网格。 */
(() => {
  'use strict';

  // The worker generates terrain from the equations below.
  function relief(mobile, deliver, still=false) {
    const {min,max,exp,floor,ceil,round,sin,imul,abs}=Math;
    const clamp=t=>max(0,min(1,t));
    const smooth=t=>t*t*(3-2*t);
    const step=(a,b,x)=>smooth(clamp((x-a)/(b-a)));
    const mix=(a,b,t)=>a+(b-a)*t;
    function g(x,r){const t=x/r;return abs(t)>3.65?0:exp(-t*t)}
    function rand(i,j){
      let q=(imul(i,0x9e3779b1)+imul(j,0x31e1da8c))|0;
      q=imul(q^(q>>>16),0x7feb352d);
      q=imul(q^(q>>>15),0x846ca68b);
      return ((q^(q>>>16))>>>0)/4294967296;
    }
    function noise(x,y) {
      const i=floor(x),j=floor(y),a=smooth(x-i),b=smooth(y-j);
      return mix(mix(rand(i,j),rand(i+1,j),a),mix(rand(i,j+1),rand(i+1,j+1),a),b);
    }
    function fractal(x,z) {
      let sum=0,amp=.6;
      for(let i=0;i<5;i++){
        sum+=amp*(noise(x,z)-.5);
        const a=x*1.71+z*1.23;
        z=z*1.71-x*1.23;x=a+19;amp*=.49;
      }
      return sum;
    }
    function height(x,z) {
      const X=mobile?(x-.5)*.75+.5:x;
      const f=fractal(4.3*X-1,z*4.5);
      const u=X+.10*f,v=z+.12*f;
      const h=.25*g(u-.015,.161)*g(v-.16,.102)
        +.17*g(u-.178,.137)*g(v-.11,.083)
        +.31*g(u-.87,.175)*g(v-.123,.130)
        +.16*g(u-.754,.132)*g(v-.122,.061)
        +.155*g(u-.351,.15)*g(v-.054,.075)
        +.082*g(u-.562,.134)*g(v-.052,.064)
        +.247*g(u-.073,.211)*g(v-.449,.104)
        +.077*g(u-.295,.13)*g(v-.401,.10)
        +.184*g(u-.963,.25)*g(v-.438,.103)
        +.15*g(u-.70,.18)*g(v-.474,.093)
        +.13*g(u-.30,.232)*g(v-.67,.099)
        +.19*g(u-.83,.24)*g(v-.736,.12);
      return h*(1+.39*fractal(16*u,v*11)+.1*f)+.030*f+.018*fractal(14*u-1.4,18*v);
    }

    // The original plate measures 1440 x 900 or 390 x 844. Oversample fine ridges.
    function render(W,H,fast){
      const rgba=new Uint8ClampedArray(W*H*4);
      // Capture the depth of the frontmost visible sample, including occlusion.
      const visibleZ=fast||still?null:new Uint8Array(W*H);
      const horizon=mobile?.442:.46,scale=mobile?.69:.91;
      const aspect=mobile?390/844:1.6;
      const NX=fast?200:still?512:(mobile?580:1024),NZ=fast?128:still?320:432;
      const terrain=new Float32Array((NX+2)*(NZ+1));
      for(let i=0;i<=NX+1;i++){
        for(let k=0;k<=NZ;k++)terrain[i*(NZ+1)+k]=height(i/NX,k/NZ);
      }
      // Front-to-back visibility by column. Store continuous depth for the survey lines.
      for(let i=0;i<W;i++){
        const x=(i+.5)/W,ix=floor(x*NX),t=x*NX-ix;
        const axis=g(x-.56,.52),center=g(x-.45,.22);
        let prev=H,py=2,ph=0;
        for(let k=NZ;k>=0;k--){
          const z=k/NZ,idx=ix*(NZ+1)+k;
          const h0=terrain[idx],h1=terrain[idx+NZ+1],h=mix(h0,h1,t);
          const y=horizon+.824*z-h*scale;
          const n=max(0,ceil(y*H-.5));
          if(n<prev){
            const ax=(h1-h0)*NX,az=(ph-h)*NZ;
            const light=.65*clamp(.62-ax*.32+.39*az)+.35*clamp(.51+.25*ax+.82*az);
            const ridge=g(az-.61,.46),near=step(-.02,.25,z)*step(.78,.3,z);
            const tone=.33+.87*light+.69*ridge;
            const dens=min(.48,(fast?.099:.060)/max(.1,1-az*.85));
            const warm=g(h-.28,.09)*g(z-.12,.16);
            const l=clamp(.75*warm+.4*light+.20*ridge);
            const pr=76+123*l,pg=151+85*l,pb=179+66*l;
            const fog=g(z-.06,.19)*.62+.18*g(z-.18,.25);
            const nuance=.88+.32*noise(x*10,z*12),base=(tone*.65+.15)*nuance;
            const sr=2.5+6*base+7*fog+4*ridge*near,sg=5.5+14*base+12*fog+13*ridge*near,sb=10+19*base+16*fog+14*ridge*near;
            const reflect=tone*(.43+.57*near)*nuance;
            const gl=g(y-.449,.238)*axis,gl2=g(y-.438,.103)*center;
            for(let j=n;j<prev;j++){
              const Y=(j+.5)/H,Z=z+clamp((Y-y)/(py-y+1e-7))/NZ;
              if(visibleZ)visibleZ[j*W+i]=round(255*Z);
              const v=Z*85+1.6*x+.12*sin(x*30)+.4*noise(x*12,Z*8);
              const u=(x*aspect+.105*sin(Z*8+x*2))*224/(.66+Z*.9)+.3*noise(x*9,Z*7);
              const dx=abs(v-round(v)),dc=abs(u-round(u));
              const lc=g(dc,.069),d=g(dx,.095)*g(dc,.157);
              const intensity=.61*g(dx,dens)*min(1,.104/dens)+.073*lc+1.08*d*(.45+.94*noise(u*1.6,v*2));
              const lit=intensity*reflect*(.7+.3*rand(i,j));
              const spark=rand(round(u),round(v))>.959?g(dx,.11)*g(dc,.24)*tone:0;
              const fade=step(.68,.985,Y)*.94;
              const grain=(rand(i+17,j-2)+rand(j,i+7)-1)*2.5;
              const a=(j*W+i)*4;
              rgba[a]=mix(mix(sr+pr*lit+75*spark,3.7+11*gl+7*gl2,.65*fog),3.3,fade)+grain;
              rgba[a+1]=mix(mix(sg+pg*lit+120*spark,6.5+25*gl+16*gl2,.65*fog),6,fade)+grain;
              rgba[a+2]=mix(mix(sb+pb*lit+141*spark,11+32*gl+20*gl2,.65*fog),10,fade)+grain;
              rgba[a+3]=255;
            }
            prev=n;
          }
          py=y;ph=h;
        }
        for(let j=0;j<prev;j++){
          const y=(j+.5)/H,b=noise(x*4,y*5)-.5;
          const gl=g(y-.449,.238)*axis*(1+.2*b),gl2=g(y-.438,.103)*center;
          const s=rand(i+272,j+37)<.00013?rand(i+8,j+3)*g(y-.3,.18):0;
          const a=(j*W+i)*4,grain=(rand(i,j)-.5)*2.7;
          rgba[a]=3.7+11*gl+7*gl2+128*s+grain;
          rgba[a+1]=6.5+25*gl+16*gl2+164*s+grain;
          rgba[a+2]=11+32*gl+20*gl2+159*s+grain;
          rgba[a+3]=255;
        }
      }
      if(!fast)for(let i=0;i<(mobile?320:700);i++){
        const x=rand(i,37),z=rand(i,55)*.62,y=horizon+.824*z-height(x,z)*scale;
        if(y<=.3||y>=.845)continue;
        const r=(.00049+rand(i,57)*.00072)*H;
        for(let v=-4;v<=4;v++)for(let u=-4;u<=4;u++){
          const q=rand(63,i)*.64*exp(-(u*u+v*v)/(r*r)),a=(floor(y*H+v)*W+floor(x*W+u))*4;
          rgba[a]+=109*q;rgba[a+1]+=187*q;rgba[a+2]+=225*q;
        }
      }
      if(fast||still){deliver({W,H,rgba,fast});return}
      // Average the depth over a vertex footprint. A sky / ridge boundary then
      // remains continuous when the camera turns, even in a very narrow valley.
      const cols=mobile?84:192,rows=mobile?168:120;
      const depth=new Float32Array((cols+1)*(rows+1));
      for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
        const u=round(W*x/cols),v=round(H*y/rows);
        let sum=0;
        for(let dy=-6;dy<=6;dy+=3)for(let dx=-6;dx<=6;dx+=3)
          sum+=visibleZ[max(0,min(H-1,v+dy))*W+max(0,min(W-1,u+dx))];
        depth[y*(cols+1)+x]=sum/(25*255);
      }
      deliver({W,H,rgba,fast,depth,cols,rows});
    }
    if(still){
      // Phone layouts have no depth mesh, pointer picking or moving camera.
      // Render a single still for each orientation and reuse it on every page.
      if(mobile)render(680,1440,false);else render(1120,576,false);
      return;
    }
    if(mobile){render(320,692,true);render(780,1688,false)}
    else{render(704,440,true);render(2304,1440,false)}
  }

  const cached=new Map();
  function background(canvas,mobile,onSurface,still=false) {
    const key=still?(mobile?'phone':'short'):mobile;
    canvas.dataset.format=mobile?'portrait':'wide';
    const show=data=>{
      const {W,H,rgba,fast}=data;
      if(canvas.dataset.format!==(mobile?'portrait':'wide'))return;
      canvas.width=W;canvas.height=H;
      canvas.getContext('2d',{alpha:false}).putImageData(new ImageData(rgba,W,H),0,0);
      canvas.dataset.quality=fast?'preview':'full';
      if(!fast)onSurface(data);
    };
    let entry=cached.get(key);
    if(entry){if(entry.result)show(entry.result);else entry.subs.push(show);return}
    entry={subs:[show]};cached.set(key,entry);
    let worker,url;
    const finish=data=>{
      entry.subs.forEach(f=>f(data));
      if(!data.fast){
        entry.result=data;entry.subs.length=0;
        worker?.terminate();if(url)URL.revokeObjectURL(url);
      }
    };
    const local=()=>setTimeout(()=>relief(mobile,finish,still),0);
    try{
      url=URL.createObjectURL(new Blob(['('+relief.toString()+')('+mobile+', data=>postMessage(data,data.depth?[data.rgba.buffer,data.depth.buffer]:[data.rgba.buffer]),'+still+')'],{type:'text/javascript'}));
      worker=new Worker(url);
      worker.onmessage=e=>finish(e.data);
      worker.onerror=e=>{e.preventDefault();worker.terminate();local()};
    }catch{local()}
  }
  // Four cubic segments from the original drawings. The portrait track folds
  // back to the left, so hit tests use distance to the curve, not just the x axis.
  const desktop=[
    [-.04,.851],[.017,.758],[.164,.807],[.222,.677],
    [.302,.507],[.348,.700],[.493,.578],
    [.578,.50],[.690,.781],[.773,.639],
    [.851,.502],[.99,.63],[1.07,.434]
  ];
  const portrait=[
    [-.12,.529],[.02,.560],[.18,.445],[.290,.538],
    [.41,.64],[.57,.531],[.712,.631],
    [.773,.69],[.42,.675],[.415,.777],
    [.42,.871],[.881,.764],[1.07,.851]
  ];
  function sample(path,t){
    const span=Math.max(0,Math.min((path.length-4)/3,Math.floor(t))),k=span*3;
    const u=Math.max(0,Math.min(1,t-span)),v=1-u;
    const axis=j=>v*v*v*path[k][j]+3*v*v*u*path[k+1][j]+3*v*u*u*path[k+2][j]+u*u*u*path[k+3][j];
    return [axis(0),axis(1)];
  }

  function ribbon(canvas,path,points,mobile=path===portrait,screens=1) {
    const W=canvas.width=mobile?780:2304,H=mobile?1688:1440;
    canvas.height=Math.round(H*screens);
    const c=canvas.getContext('2d');
    c.globalCompositeOperation='lighter';
    c.beginPath();c.moveTo(path[0][0]*W,path[0][1]*H);
    for(let i=1;i<path.length;i+=3)c.bezierCurveTo(path[i][0]*W,path[i][1]*H,
      path[i+1][0]*W,path[i+1][1]*H,path[i+2][0]*W,path[i+2][1]*H);
    const scale=mobile?1.06:1;
    function stroke(thickness,rgb,alpha){
      c.lineWidth=thickness*scale;
      const grad=c.createLinearGradient(0,0,W,0);
      const strength=mobile?[.73,.91,1,.86,.7]:[.52,.86,1,.86,.52];
      strength.forEach((v,j)=>grad.addColorStop(j/4,'rgba('+rgb+','+v*alpha+')'));
      c.strokeStyle=grad;c.stroke();
    }
    // Reduce the outer haze in the directory only. Keep the thin core and the valley intact.
    if(screens===1)c.globalAlpha=.72;
    for(let i=20;i>0;i--){
      const d=i/20;
      stroke(180*d,'255,93,14',.046*d*Math.exp(-3.3*d*d));
      stroke(34*d,'255,79,5',.088*d*Math.exp(-3.5*d*d));
    }
    c.globalAlpha=1;
    stroke(8,'255,66,10',.13);
    stroke(4.8,'255,85,16',.28);
    stroke(3.1,'255,95,22',.63);
    stroke(1.52,'255,226,131',.97);
    for(const t of points) {
      const [x,y]=sample(path,t),r=mobile?92:108;
      const grad=c.createRadialGradient(x*W,y*H,0,x*W,y*H,r);
      grad.addColorStop(0,'rgba(255,117,20,.64)');
      grad.addColorStop(.10,'rgba(255,117,20,.28)');
      grad.addColorStop(.32,'rgba(255,106,20,.106)');
      grad.addColorStop(.65,'rgba(255,106,20,.04)');
      grad.addColorStop(1,'rgba(255,106,20,0)');
      c.fillStyle=grad;c.fillRect(x*W-r,y*H-r,r*2,r*2);
    }
  }
  // Coordinates in screen heights. The landing and the directory share one curve.
  const descent=[
    [-.04,.485],[.089,.507],[.10,.778],[.337,.770],
    [.509,.765],[.706,.614],[.82,.714],
    [.93,.811],[.806,.956],[.735,1.079],
    [.655,1.218],[.866,1.302],[.463,1.386],
    [.241,1.432],[.04,1.473],[.055,1.667],
    [.062,1.754]
  ];
  const narrowDescent=[
    [-.08,.584],[.126,.558],[.226,.754],[.473,.769],
    [.657,.780],[.789,.671],[.925,.760],
    [1.072,.856],[.674,.967],[.558,1.032],
    [.439,1.099],[1.127,1.103],[.835,1.305],
    [.667,1.421],[.067,1.29],[.049,1.444],
    [.043,1.499]
  ];
  const split=.55;
  function approach(path,gap,short){
    const entry=path===portrait?narrowDescent:descent;
    const lead=entry.map(([x,y])=>[x,y<1?y*gap:gap+y-1]);
    // With a short landscape viewport the button reaches further into
    // the valley. Lower its section of the route without moving the text.
    if(short){
      const drop=path===portrait?.048:.09;
      for(let j=2;j<=5;j++)lead[j][1]+=drop*gap;
      lead[6][1]+=drop*.65*gap;lead[7][1]+=drop*.3*gap;
    }
    // Split the directory's first cubic. Sharing the final arc into the pin
    // keeps the two strokes coincident as the original track comes into view.
    const [a,b,c,d]=path.slice(0,4).map(([x,y])=>[x,y+gap]);
    const mix=(p,q,t=split)=>p.map((v,i)=>v+(q[i]-v)*t);
    const ab=mix(a,b),bc=mix(b,c),cd=mix(c,d);
    const bcd=mix(bc,cd),join=mix(mix(ab,bc),bcd);
    return lead.concat([mix(join,bcd,-.48),join,bcd,cd,d]);
  }
  function passage(root,intro,camera,state){
    const cover=document.querySelector('.passage');
    const trail=cover.querySelector('.route'),beacon=cover.querySelector('.traveller');
    const light=window.FieldMotion.tracer(beacon);
    let route,path,line,shallow,progress=0,previous=-1,ratio=0,lastDraw=-1;
    let idle=0,arrival=0,atPin=0,start=0,bend=0;
    const clamp=v=>Math.max(0,Math.min(1,v));
    const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
    const fadeStart=.86;
    // Scrolling stays native. Only the viewpoint follows with a short ease,
    // so a single wheel notch still passes through the intermediate poses.
    const stage=intro.closest('main'),canvas=camera.parentElement.querySelector('.valley');
    let flight=null,wide=false,pose=0,coverHeight=0,firstStop=1;
    const flying=()=>wide&&!state.paused&&document.body.dataset.state==='home';
    const ramp=(a,b,x)=>smooth((x-a)/(b-a));
    function positionLayers(){
      const lift=coverHeight*progress;
      stage.style.setProperty('--cover-y',lift-coverHeight*.094*ramp(0,.29,pose)+'px');
      stage.style.setProperty('--works-y',lift-coverHeight+'px');
      trail.style.translate=beacon.style.translate='0 '+lift+'px';
    }
    function resetLayers(){
      stage.classList.remove('in-valley','cover-gone','at-pins','at-title');
      trail.style.translate=beacon.style.translate='';
      canvas.hidden=true;
    }
    function drawFlight(){
      positionLayers();
      stage.classList.add('in-valley');
      stage.classList.toggle('cover-gone',pose>.24);
      stage.classList.toggle('at-title',pose>=.79);
      stage.style.setProperty('--cover-alpha',1-ramp(.006,.247,pose));
      stage.style.setProperty('--works-alpha',ramp(.694,.95,pose));
      stage.style.setProperty('--works-scale',.87+.13*ramp(.694,.888,pose));
      // Reveal controls only once their centres lie on the projected curve.
      stage.style.setProperty('--pins-alpha',ramp(.888,.963,pose));
      stage.classList.toggle('at-pins',pose>=.90);
      const push=ramp(0,.39,pose);
      camera.style.transform=pose<.48?
        'translate3d('+(1.8-8*push)+'%,'+(8-18*push)+'%,0) scale('+(1.095+.48*push)+')':'none';
      camera.parentElement.style.setProperty('--shade',1-ramp(.038,.36,pose));
      const takeoff=ramp(0,.046,pose),rail=ramp(.914,1,pose);
      trail.style.opacity=.7*(1-takeoff);
      root.classList.add('approach');
      root.style.setProperty('--rail',rail);
      const v=Math.sin(idle*.64)*route.distance(1)*.24;
      const d=start+v;
      // Match the exact point of the idle light when the user starts moving.
      beacon.hidden=takeoff===1;
      if(!beacon.hidden)light.draw(d,(1-takeoff)*.87);
      canvas.hidden=false;
      flight.paint(pose,firstStop,route.parameter(d)/3);
    }
    function stepFlight(dt){
      const gap=progress-pose;
      if(gap===0)return;
      const delta=Math.min(.88*dt,Math.abs(gap)*(1-Math.exp(-dt*22)));
      pose=Math.abs(gap)<.002?progress:pose+Math.sign(gap)*delta;
      if(pose===0||pose===1){
        resetLayers();lastDraw=-1;
        arrival=pose;
        paint();
      }else drawFlight();
    }

    function destination(t=1){
      firstStop=t;
      // New groups can start before the first bend, or at the middle pin.
      atPin=route.distance(6+(t<1?(t-split)/(1-split):t));
    }
    function fit(next,w,h,first){
      const gap=(intro.offsetHeight||h)/h,portraitView=next===portrait;
      const short=h<535;
      if(next!==path||ratio!==gap||shallow!==short){
        path=next;ratio=gap;shallow=short;
        line=approach(path,gap,short).concat(path.slice(4).map(([x,y])=>[x,y+gap]));
        ribbon(trail,line,[],portraitView,1+gap);
      }
      const spans=(line.length-1)/3;
      const samples=Array.from({length:spans*125+1},(_,k)=>sample(line,k/125));
      route=window.FieldMotion.measure(samples,w,h,spans);
      start=route.distance(1.14);
      bend=route.distance(3.02);
      coverHeight=gap*h;
      wide=!portraitView&&w>=880&&h>=500;
      destination(first);lastDraw=-1;
      light.resize(route,w,h);
      if(wide){
        flight??=window.FieldMotion.valley(canvas);
        flight.fit(w,h,line,path,sample);
      }
      syncPose();
    }
    function syncPose(){
      pose=progress;arrival=0;
      if(flying()&&pose>0&&pose<1)drawFlight();
      else{resetLayers();paint()}
    }
    function paint(){
      if(!route)return;
      const p=progress;
      const bank=Math.sin(Math.PI*p);
      const wide=path===desktop;
      const zoom=1+(wide?.095:.07)*(1-p)+(wide?.195:.12)*bank;
      const dx=(wide?1.8:1.1)*(1-p)-(wide?6.8:4.4)*bank;
      const dy=8*(1-p)-7*bank;
      camera.style.transform=state.paused||p===1?'none':
        'translate3d('+dx+'%,'+dy+'%,0) scale('+zoom+')';
      camera.parentElement.style.setProperty('--shade',String(1-smooth((p-.39)/.61)));
      const rail=smooth((p-fadeStart)/(1-fadeStart));
      trail.style.opacity=String((1-rail)*(.70+.30*smooth(p/.30)));
      root.classList.toggle('approach',rail<1);
      root.style.setProperty('--rail',String(rail));
      if(state.paused){beacon.hidden=true;lastDraw=-1}
    }
    function travel(value,instant=false){
      const target=clamp(value);
      if(!instant&&previous===target)return;
      const snap=instant||previous<0||!flying();
      const arrived=target===1&&previous>=0&&previous<1;
      previous=progress=target;
      if(snap){
        syncPose();
        if(arrived&&!wide&&!instant)arrival=1;
        return;
      }
      if(pose===progress){syncPose();return}
      arrival=0;
      if(!stage.classList.contains('in-valley')){
        stage.style.setProperty('--cover-alpha',1-pose);
        stage.style.setProperty('--works-alpha',pose);
        stage.style.setProperty('--pins-alpha',pose);
        stage.style.setProperty('--works-scale',1);
        stage.classList.add('in-valley');
      }
      positionLayers();
    }
    function tick(dt){
      if(!route)return;
      if(flying()){
        stepFlight(dt);
        if(pose!==progress||pose>0&&pose<1)return;
      }
      const p=progress;
      if(p===1&&arrival<=0){beacon.hidden=true;return}
      if(p>=.15&&p<1&&lastDraw===p&&!beacon.hidden)return;
      lastDraw=p;
      // The scroll position chooses the distance along the curve. Keep the
      // glowing head near the valley, with a small drift while at the cover.
      idle+=dt*(1-smooth(p/.15));
      const origin=start+Math.sin(idle*.64)*route.distance(1)*.24;
      const enter=origin+(bend-origin)*p/.43;
      const descend=bend+(atPin-bend)*(p-.43)/.57;
      const distance=enter+(descend-enter)*smooth((p-.34)/.18);
      const strength=p===1?arrival:.87+.13*smooth(p/.2);
      if(p===1)arrival=Math.max(0,arrival-dt*1.75);
      beacon.hidden=false;
      light.draw(distance,strength);
    }
    document.addEventListener('motionchange',syncPose);
    return {fit,travel,tick,beacon,destination,
      get showRail(){return flying()?pose>.914:progress>fadeStart}};
  }
  const doubleArrow='<svg viewBox="0 0 32 12" width="32" height="12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 1 1 6l5 5M1 6h30M26 1l5 5-5 5"/></svg>';
  function mount(root,works,options={}) {
    const {esc,pad,arrow,back,out}=window.PortfolioUI;
    const projectLink=options.entryLink || window.PortfolioUI.projectLink;
    const {editor=false,intro}=options;
    const vista=intro&&document.querySelector('.camera');
    const $=s=>root.querySelector(s);
    root.classList.add('world');
    root.innerHTML=`
      ${vista?'':'<canvas class="land" aria-hidden="true"></canvas><canvas class="relief" aria-hidden="true" hidden></canvas>'}
      <canvas class="trail" aria-hidden="true"></canvas>
      <canvas class="lit" aria-hidden="true"></canvas>
      <canvas class="stream" aria-hidden="true" hidden></canvas>
      <canvas class="spark" width="128" height="128" aria-hidden="true"></canvas>
      <div class="summit">
        <a class="signature" href="#/index" aria-label="选集，打开作品列表">
          <h1>${editor?'作品目录':'选集'}</h1>
        </a>
        <a class="selection" href="#/" aria-hidden="true" tabindex="-1">
          <small></small><strong></strong><span></span>
        </a>
      </div>
      <nav class="waypoints" aria-label="沿地形光轨浏览作品" aria-describedby="instruction"></nav>
      <footer class="guide">
        <span id="instruction">${works.length===1?out:doubleArrow}<span class="wide-hint">点选光轨上的作品</span><span class="tall-hint">点选光轨上的作品</span></span>
        ${editor?'':'<a class="browse" href="#/index">作品列表'+arrow+'</a>'}
        <div class="pagination" hidden><button class="prior" aria-label="上一组">${back}</button><span></span><button class="more" aria-label="下一组">${arrow}</button></div>
        <div class="chosen" hidden><button class="reset">${back} ${editor?'返回首页':'返回选集'}</button><a class="enter" href="#/">查看项目 ${arrow}</a><button class="next">下一件 ${arrow}</button></div>
      </footer>
      <div class="sr" aria-live="polite"></div>`;
    const land=(vista||root).querySelector('.land'),trail=$('.trail'),light=$('.lit'),spark=$('.spark');
    // Only the area of the beam needs a mask. Retain a local alpha texture
    // rather than creating a CSS mask over the full drawing on each drag.
    const haloMask=document.createElement('canvas'),lamp=light.getContext('2d');
    function prepareLight(){
      const w=light.width=haloMask.width=2*Math.floor((mobile() ? .18 : .118)*trail.width);
      const h=light.height=haloMask.height=2*Math.floor(.114*trail.height);
      light.style.width=(w/trail.width*100)+'%';light.style.height=(h/trail.height*100)+'%';
      const shade=haloMask.getContext('2d');
      shade.setTransform(w/2,0,0,h/2,w/2,h/2);
      const falloff=shade.createRadialGradient(0,0,0,0,0,1);
      falloff.addColorStop(0,'#fff');falloff.addColorStop(.24,'#fffd');falloff.addColorStop(1,'#fff0');
      shade.fillStyle=falloff;shade.fillRect(-1,-1,2,2);
    }
    const tracer=spark.getContext('2d'),aura=tracer.createRadialGradient(64,64,0,64,64,64);
    aura.addColorStop(0,'#fff9dd');aura.addColorStop(.085,'#fff2c6');
    aura.addColorStop(.12,'#ffac51ce');aura.addColorStop(.45,'#ff662738');
    aura.addColorStop(1,'#ff662700');tracer.fillStyle=aura;tracer.fillRect(0,0,128,128);
    const list=$('.waypoints'),selection=$('.selection'),signature=$('.signature');
    const pages=$('.pagination'),chosen=$('.chosen'),hint=$('#instruction');
    const state=window.PortfolioUI;
    const journey=intro&&passage(root,intro,vista,state);
    const motion=window.FieldMotion.mount(root,land,state,vista||root,journey);
    let arc,stops=[],hoverTimer=0,hoverIndex=-1,hoverX=0,hoverY=0,headingAnimation=null;
    function clearHover(){
      clearTimeout(hoverTimer);hoverTimer=0;hoverIndex=-1;
      clearTimeout(focusTimer);focusTimer=0;
    }
    let path,points=[],samples=[],links=[],width=0,height=0,start=0,limit=3;
    let selected=-1,pinned=-1,page=0,drag=null,blockedUntil=0,focusTimer=0;
    let target=0,pos=0,v=0,raf=0,last=0,awake=false;
    const count=works.length;
    const mobile=()=>path===portrait;
    const wrap=i=>(i%count+count)%count;
    function position(){
      const [x,y]=arc.point(pos);
      const left=Math.round(x/width*trail.width-light.width/2);
      const top=Math.round(y/height*trail.height-light.height/2);
      lamp.globalCompositeOperation='copy';
      lamp.drawImage(trail,-left,-top);
      lamp.globalCompositeOperation='destination-in';
      lamp.drawImage(haloMask,0,0);
      light.style.transform='translate3d('+(left*width/trail.width)+'px,'+(top*height/trail.height)+'px,0)';
      spark.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
    }
    function frame(time){
      const dt=Math.max(0,Math.min(.05,(time-last)/1000));last=time;
      const rate=23;
      const distance=pos-target,acc=v+rate*distance,decay=Math.exp(-rate*dt);
      pos=target+(distance+acc*dt)*decay;v=(v-acc*rate*dt)*decay;
      if(state.paused||root.inert||document.hidden||Math.abs(target-pos)+Math.abs(v)/rate<.16){
        pos=target;v=raf=0;
      }else raf=requestAnimationFrame(frame);
      position();
    }
    function aim(at,instant=false){
      if(!arc||at==null)return;
      target=at;
      if(instant||state.paused||!awake){
        cancelAnimationFrame(raf);v=raf=0;pos=target;position();
      }else if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}
      awake=true;
    }
    // Hover and Tab light exactly the target segment. The spring is reserved
    // for moving a selection along the track with the wheel or by dragging.
    function show(i,force=false,direct=false){
      clearHover();
      if(i>=0&&(i<start||i>=start+points.length)){
        page=Math.floor(i/limit);build();force=true;
      }
      const w=works[i];
      if(w&&(!drag||!drag.moved))aim(stops[i-start],force||direct);
      const previous=selected;
      selected=i;
      if(!w&&!drag){awake=false;root.classList.remove('near')}
      if(!force&&i===previous&&root.classList.contains('fixed')===(pinned>=0))return;
      root.classList.toggle('picked',!!w);
      root.classList.toggle('fixed',pinned>=0);
      signature.setAttribute('aria-hidden',String(!!w));
      signature.tabIndex=w||editor?-1:0;
      selection.setAttribute('aria-hidden',String(!w));
      selection.tabIndex=w?0:-1;
      for(const a of links){
        const hot=Number(a.dataset.i)===i;
        a.classList.toggle('active',hot);
        if(hot)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');
      }
      const fixed=pinned>=0&&!!w;
      hint.hidden=fixed||count>limit||!count;
      pages.hidden=fixed||count<=limit;
      chosen.hidden=!fixed;
      $('.next').hidden=count<2;
      if(!force&&i===previous)return;
      headingAnimation?.cancel();
      if(w){
        selection.href=$('.enter').href=editor?'#read':projectLink(w);
        $('small').textContent=count===1?'AR_Xcar':pad(i+1)+'   /   '+pad(count);
        $('.selection strong').textContent=w.title;
        $('.selection span').textContent=w.descriptor||w.category||w.direction||w.stage||w.date||'';
        const letters=Array.from(w.title).length;
        selection.style.setProperty('--letters',Math.max(letters,4));
        if(previous>=0&&i!==previous&&!state.paused){
          // Keep the horizontal centering transform independent of the reveal.
          headingAnimation=selection.animate([{opacity:.52,transform:'translateY(calc(-50% + 4px))'},
            {opacity:1,transform:'translateY(-50%)'}],{duration:185,easing:'cubic-bezier(.22,.8,.2,1)'});
        }
      }
      $('.sr').textContent=w?pad(i+1)+' '+w.title:'';
      options.onSelect?.(i);
    }
    function build(){
      start=page*limit;
      const n=Math.min(limit,count-start);
      points=n===3?[1,2,3]:n===2?[1,3]:n===1?[2]:n>3?
        Array.from({length:n},(_,i)=>.66+2.68*i/(n-1)):[];
      stops=points.map(arc.distance);
      list.innerHTML=points.map((t,j)=>{
        const i=start+j,w=works[i],[x,y]=sample(path,t);
        const style='left:'+x*100+'%;top:'+y*100+'%';
        const name=w.shortTitle||w.title;
        return `<a class="waypoint slot-${Math.round(t)}" data-i="${i}" href="${editor?'#read':projectLink(w)}" style="${style}" aria-label="${esc(w.title)}" draggable="false"><span class="stem"></span><span class="caption"><b>${pad(i+1)}</b><span>${esc(name)}</span>${out}</span><span class="pin"><svg aria-hidden="true" viewBox="0 0 56 56" class="rings" fill="none" stroke="currentColor"><circle cx="28" cy="28" r="19"/><circle cx="28" cy="28" r="27"/></svg></span></a>`;
      }).join('');
      links=[...list.children];root.classList.toggle('crowded',n>3);
      $('.pagination span').textContent=pad(page+1)+'   /   '+pad(Math.max(1,Math.ceil(count/limit)));
      ribbon(trail,path,points);
      journey?.destination(points[0]);
      prepareLight();
    }
    function layout(){
      const box=root.getBoundingClientRect();
      if(!box.width||!box.height)return;
      // The incoming directory scales around its centre. Measure layout
      // pixels here so resizing during flight cannot scale the hit map.
      width=intro?root.clientWidth:box.width;height=intro?root.clientHeight:box.height;
      const next=height>width*1.04||width<530?portrait:desktop;
      const capacity=next===portrait?3:width>=1160?5:width>=760?4:3;
      const change=path!==next;
      if(change){
        path=next;
        motion.clear();
        background(land,mobile(),motion.upload);
        samples=Array.from({length:501},(_,k)=>sample(path,k/125));
        root.classList.toggle('portrait',mobile());
      }
      arc=window.FieldMotion.measure(samples,width,height);
      motion.resize(arc,width,height);
      journey?.fit(path,width,height,points[0]);
      if(change||limit!==capacity){
        if(focusTimer)selected=restingIndex();
        limit=capacity;page=Math.floor(Math.max(0,selected)/limit);
        build();show(selected,true);
      }else{
        stops=points.map(arc.distance);
        if(selected>=0)aim(stops[selected-start],true);
      }
      position();
    }
    function lock(i){
      if(!count)return;
      pinned=i<0?-1:wrap(i);
      show(pinned);
    }
    function next(dir){
      if(!count)return;
      const i=selected<0?(dir>0?start:start+points.length-1):wrap(selected+dir);
      lock(i);
    }
    function turn(dir){
      const total=Math.ceil(count/limit);
      if(total<2)return;
      page=(page+dir+total)%total;
      pinned=selected=-1;build();show(-1,true);
    }
    function project(e){
      const rect=root.getBoundingClientRect();
      const {at,d}=arc.closest(e.clientX-rect.left,e.clientY-rect.top);
      let near=0;
      for(let j=1;j<stops.length;j++)if(Math.abs(stops[j]-at)<Math.abs(stops[near]-at))near=j;
      // Hold the current project through small reversals around a midpoint.
      const was=drag?.moved&&drag.hit!=null?drag.hit-start:-1;
      if(was>=0&&Math.abs(stops[was]-at)-Math.abs(stops[near]-at)<Math.min(34,width*.045))near=was;
      return {at,d,i:start+near};
    }
    function restingIndex(){
      const a=document.activeElement;
      return list.contains(a)&&a.matches('.waypoint:focus-visible') ? +a.dataset.i : pinned;
    }
    function reset(){pinned=-1;show(-1)}
    function end(e){
      if(!drag||(e.pointerId!=null&&drag.id!==e.pointerId))return;
      const {moved,hit,initial}=drag;
      drag=null;root.classList.remove('dragging','near');
      if(moved){
        blockedUntil=performance.now()+150;
        lock(e.type==='pointercancel'||e.type==='blur'?initial:hit);
      }else if(hit!=null&&e.type==='pointerup')lock(hit);
    }
    root.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||!count||e.target.closest('.guide,.summit'))return;
      const p=project(e);
      clearHover();
      blockedUntil=0;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,initial:pinned,moved:false,
        hit:!e.target.closest('.waypoint')&&p.d<30?p.i:null};
    });
    root.addEventListener('pointermove',e=>{
      if(!count)return;
      if(drag&&e.pointerId===drag.id){
        if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
        if(!drag.moved){
          root.setPointerCapture(e.pointerId);drag.moved=true;
          root.classList.add('dragging');
        }
        const p=project(e);
        drag.hit=p.i;aim(p.at,true);
        if(p.i!==selected)show(p.i);
        return;
      }
      if(e.pointerType!=='mouse'||e.buttons)return;
      const a=e.target.closest('.waypoint');
      if(a){
        root.classList.remove('near');
        clearTimeout(focusTimer);focusTimer=0;
        const i=+a.dataset.i;
        // Let a moving pointer pass through the entire label without changing
        // the title. Ignore hand tremor while timing a deliberate hover.
        if(i===hoverIndex&&(i===selected||Math.hypot(e.clientX-hoverX,e.clientY-hoverY)<5))return;
        clearTimeout(hoverTimer);
        hoverIndex=i;hoverX=e.clientX;hoverY=e.clientY;
        if(i!==selected)hoverTimer=setTimeout(()=>{if(!drag&&!root.inert)show(i,false,true)},65);
        return;
      }
      clearTimeout(hoverTimer);hoverTimer=0;hoverIndex=-1;
      if(selected!==restingIndex()&&!focusTimer){
        focusTimer=setTimeout(()=>{focusTimer=0;if(!drag)show(restingIndex(),false,true)},95);
      }else if(selected<0){
        const p=project(e),near=p.d<(root.classList.contains('near')?48:36);
        root.classList.toggle('near',near);
        awake=false;
      }
    });
    root.addEventListener('pointerleave',()=>{
      clearHover();if(drag)return;
      root.classList.remove('near');
      show(restingIndex(),false,true);
    });
    for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,end);
    root.addEventListener('click',e=>{
      if(e.detail&&performance.now()<blockedUntil){e.preventDefault();return}
      const a=e.target.closest('a');
      if(!a)return;
      if(editor){
        e.preventDefault();
        const i=a.dataset.i!=null?+a.dataset.i:selected;
        if(i>=0){lock(i);options.onOpen?.(i)}
      }else if(a.matches('.waypoint'))show(+a.dataset.i);
    });
    list.addEventListener('focusin',e=>{
      if(!e.target.matches('.waypoint:focus-visible')||drag)return;
      root.classList.remove('near');
      show(+e.target.dataset.i,false,true);
    });
    list.addEventListener('focusout',e=>{
      if(!list.contains(e.relatedTarget)&&!drag&&!root.inert&&!e.target.matches(':hover'))show(pinned);
    });
    $('.prior').onclick=()=>turn(-1);
    $('.more').onclick=()=>turn(1);
    $('.next').onclick=()=>next(1);
    $('.reset').onclick=reset;
    document.addEventListener('motionchange',()=>{
      if(!state.paused)return;
      headingAnimation?.cancel();
      if(arc)aim(target,true);
    });
    const observer=new ResizeObserver(layout);
    observer.observe(root);
    if(intro)observer.observe(intro);
    layout();
    function update(i,work){
      works[i]=work;
      if(i<start||i>=start+points.length)lock(i);
      else{
        const a=links[i-start];
        a.setAttribute('aria-label',work.title);
        a.querySelector('.caption span').textContent=work.shortTitle||work.title;
        pinned=i;show(i,true);
      }
    }
    return {lock,reset,next,update,layout,travel:journey?.travel,
      get index(){return selected},
      get pinned(){return pinned},
      get dragging(){return !!drag?.moved},
      focus(){links[selected-start]?.focus({preventScroll:true})}
    };
  }
  window.Landscape={mount,still:(canvas,portrait)=>background(canvas,portrait,()=>{},true)};
})();
