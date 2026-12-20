/* Surface response for the height field in terrain.js.
   The DOM, the curve and its hit targets stay in screen coordinates. */
(() => {
  'use strict';

  function surfaceRenderer(canvas) {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(!gl)return null;
    const program=gl.createProgram();
    function shader(kind,source){
      const s=gl.createShader(kind);
      gl.shaderSource(s,source);gl.compileShader(s);
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,`#version 300 es
      precision highp float;
      layout(location=0) in vec3 surface;
      uniform vec2 size, pointer;
      uniform vec4 dynamics;
      uniform float portrait;
      out vec2 uv;
      out float glint;
      void main(){
        uv=surface.xy;
        float z=surface.z;
        float elevation=(mix(.460,.442,portrait)+.824*z-uv.y)/mix(.91,.69,portrait);
        float nearField=smoothstep(.025,.78,z);
        float horizon=smoothstep(.08,.40,uv.y);
        vec2 border=min(uv,1.0-uv);
        float edge=smoothstep(0.,.076,border.x)*smoothstep(0.,.10,border.y);
        float scale=clamp(min(size.x/1250.,size.y/830.),.57,1.55);
        float pressure=dynamics.x,impulse=dynamics.y;
        vec2 pan=(.5-pointer)*2.;
        float parallax=.14+.86*nearField;
        vec2 camera=pan*vec2(12.,7.)*parallax;
        camera.y+=pan.x*(uv.x-.5)*elevation*6.;
        vec2 local=(uv-pointer)*size/(235.*scale);
        float r2=dot(local,local);
        float crest=exp(-r2*1.25);
        // Raise the local elevation, then let a shallow wave fall away with
        // distance from the hand. Z changes its phase across successive ridges.
        float wave=sin(7.0*sqrt(r2+.02)+z*6.-dynamics.z*5.)*exp(-.92*r2);
        float ridge=.70+.30*smoothstep(.01,.22,elevation);
        float lift=(crest*10.6+wave*impulse*3.2)*ridge;
        float motion=edge*horizon*pressure;
        vec2 displacement=vec2(camera.x+local.x*crest*2.,camera.y-lift)*motion*scale;
        glint=(crest*.19+wave*impulse*.082)*motion;
        vec2 xy=uv+displacement/size;
        gl_Position=vec4(xy*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      }`);
    shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      uniform sampler2D relief;
      in vec2 uv;
      in float glint;
      out vec4 pixel;
      void main(){
        vec3 c=texture(relief,uv).rgb;
        pixel=vec4(c*(1.+glint*vec3(.64,.95,1.12)),1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null}
    gl.useProgram(program);
    const uniform=key=>gl.getUniformLocation(program,key);
    const size=uniform('size'),pointer=uniform('pointer'),dynamics=uniform('dynamics'),portrait=uniform('portrait');
    const verts=gl.createBuffer(),faces=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,verts);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    let total=0;
    function upload({W,H,depth,cols,rows,rgba}){
      canvas.width=W;canvas.height=H;gl.viewport(0,0,W,H);
      const vertices=new Float32Array(depth.length*3),indices=new Uint16Array(cols*rows*6);
      total=0;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const a=j*(cols+1)+i,b=a+cols+1;
        vertices[3*a]=i/cols;vertices[3*a+1]=j/rows;vertices[3*a+2]=depth[a];
        if(i===cols||j===rows)continue;
        indices[total++]=a;indices[total++]=a+1;indices[total++]=b;
        indices[total++]=b;indices[total++]=a+1;indices[total++]=b+1;
      }
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      gl.uniform1f(portrait,H>W?1:0);
    }
    function paint(w,h,x,y,pressure,speed,phase){
      gl.uniform2f(size,w,h);gl.uniform2f(pointer,x,y);
      gl.uniform4f(dynamics,pressure,speed,phase,0);
      gl.drawElements(gl.TRIANGLES,total,gl.UNSIGNED_SHORT,0);
    }
    return {upload,paint};
  }

  // Distance in screen pixels along the exact path, including the portrait S bend.
  // The same distances drive the moving light, pointer projection and snap targets.
  function measure(samples,w,h,segments=4) {
    const n=samples.length-1,step=segments/n;
    const x=new Float32Array(n+1),y=new Float32Array(n+1),s=new Float32Array(n+1);
    let top=h,bottom=0;
    for(let j=0;j<=n;j++){
      x[j]=samples[j][0]*w;y[j]=samples[j][1]*h;
      if(j)s[j]=s[j-1]+Math.hypot(x[j]-x[j-1],y[j]-y[j-1]);
      top=Math.min(top,y[j]);bottom=Math.max(bottom,y[j]);
    }
    function distance(t){
      const f=Math.max(0,Math.min(n,t/step)),i=Math.min(n-1,Math.floor(f));
      return s[i]+(s[i+1]-s[i])*(f-i);
    }
    function index(d){
      let lo=0,hi=n;
      while(hi-lo>1){
        const j=(lo+hi)>>1;
        if(s[j]<d)lo=j;else hi=j;
      }
      return lo;
    }
    function point(d){
      const j=index(d),f=Math.max(0,Math.min(1,(d-s[j])/(s[j+1]-s[j])));
      return [x[j]+(x[j+1]-x[j])*f,y[j]+(y[j+1]-y[j])*f];
    }
    function closest(px,py){
      let best=Infinity,k=0;
      for(let j=0;j<=n;j++){
        const dx=x[j]-px,dy=y[j]-py,v=dx*dx+dy*dy;
        if(v<best){best=v;k=j}
      }
      let at=s[k];
      for(let j=Math.max(0,k-1);j<=Math.min(n-1,k);j++){
        const dx=x[j+1]-x[j],dy=y[j+1]-y[j];
        const f=Math.max(0,Math.min(1,((px-x[j])*dx+(py-y[j])*dy)/(dx*dx+dy*dy)));
        const a=x[j]+dx*f-px,b=y[j]+dy*f-py;
        if(a*a+b*b<best){best=a*a+b*b;at=s[j]+(s[j+1]-s[j])*f}
      }
      return {at,d:Math.sqrt(best)};
    }
    function parameter(d){
      const i=index(d);
      return step*(i+(d-s[i])/(s[i+1]-s[i]));
    }
    return {length:s[n],distance,point,parameter,closest,top,bottom};
  }

  function current(canvas,local=false){
    const ctx=canvas.getContext('2d');
    // Small, pre-lit stamp. Only the strip occupied by the track is redrawn.
    const light=document.createElement('canvas');
    light.width=light.height=96;
    const c=light.getContext('2d');
    const halo=c.createRadialGradient(48,48,0,48,48,48);
    for(const [p,color] of [[0,'#fff6bf'],[.052,'#ffe4a7d6'],[.15,'#ffa43c76'],[.38,'#ff6a1827'],[.72,'#f3521009'],[1,'#ee430600']])halo.addColorStop(p,color);
    c.fillStyle=halo;c.fillRect(0,0,96,96);
    let route,w,h,top,bottom,scale,phase=.172,energy=1;
    function resize(curve,width,height){
      route=curve;w=width;h=height;
      scale=Math.max(.65,Math.min(1.5,w/1170,h/790));
      const ratio=Math.min(2,window.devicePixelRatio||1,2304/w);
      if(local){
        const span=Math.ceil(560*scale);
        canvas.width=canvas.height=Math.ceil(span*ratio);
        canvas.style.width=canvas.style.height=span+'px';
        ctx.setTransform(canvas.width/span,0,0,canvas.height/span,0,0);
        ctx.globalCompositeOperation='lighter';
        return;
      }
      top=Math.max(0,Math.floor(route.top-55*scale));
      bottom=Math.min(h,Math.ceil(route.bottom+55*scale));
      canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil((bottom-top)*ratio);
      canvas.style.top=top+'px';canvas.style.height=(bottom-top)+'px';
      ctx.setTransform(ratio,0,0,ratio,0,-top*ratio);ctx.globalCompositeOperation='lighter';
    }
    function draw(distance,weight){
      const span=Math.ceil(560*scale);
      const [x,y]=route.point(distance);
      const left=x-span/2,top=y-span/2;
      canvas.style.transform='translate3d('+left+'px,'+top+'px,0)';
      ctx.clearRect(0,0,span,span);
      ctx.save();ctx.translate(-left,-top);
      run(0,weight,distance);ctx.restore();
    }
    function run(head,weight,atDistance){
      const tail=Math.min(245*scale,route.length*.245);
      const lead=tail*.23,d=atDistance??(head*(route.length+tail+lead)-lead);
      if(d+lead<0||d-tail>route.length)return;
      const size=60*scale,stride=2.6*scale;
      for(let k=-lead;k<tail;k+=stride){
        const at=d-k;
        if(at<0||at>route.length)continue;
        const progress=k<0?-k/lead:k/tail;
        const taper=(1-progress)**2;
        const [x,y]=route.point(at);
        ctx.globalAlpha=weight*taper*.295;
        ctx.drawImage(light,x-size*.5,y-size*.5,size,size);
      }
      // Short white-hot core traces the tangent instead of cutting a chord over a bend.
      const edge=local?1:Math.min(1,Math.max(0,Math.min(d,route.length-d)/32));
      if(!edge)return;
      ctx.beginPath();
      for(let j=-12;j<=5;j++){
        const [x,y]=route.point(d+j*scale);
        if(j===-12)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.lineCap='round';ctx.lineWidth=2.3*scale;
      ctx.globalAlpha=weight*.78*edge;ctx.strokeStyle='#fff0bc';ctx.stroke();
    }
    function tick(dt,hover,drag){
      if(!route)return;
      energy+=((drag?0:hover?.39:1)-energy)*(1-Math.exp(-dt*9));
      phase=(phase+dt/(w>h?10.5:9.4))%1;
      ctx.clearRect(0,top,w+1,bottom-top+1);
      if(energy<.015)return;
      run(phase,energy);
      run((phase+.5)%1,.54*energy);
    }
    return {resize,tick,draw};
  }

  // Analytic critically damped spring, independent of the refresh rate.
  function axis(value,rate) {
    let x=value,v=0,to=value;
    return {
      get value(){return x},
      get speed(){return v},
      set goal(a){to=a},
      snap(a){x=to=a;v=0},
      step(dt){
        if(x===to&&v===0)return false;
        const d=x-to,a=v+rate*d,decay=Math.exp(-rate*dt);
        x=to+(d+a*dt)*decay;v=(v-rate*a*dt)*decay;
        if(Math.abs(x-to)+Math.abs(v)/rate<.00022){x=to;v=0}
        return true;
      }
    };
  }

  // World units along the valley. Both banks, the ribbon and the camera
  // share this centreline. The camera looks ahead, not straight down.
  function valley(canvas){
    const c=canvas.getContext('2d');
    const {sin,cos,abs,min,max,floor,atan,exp}=Math;
    const mix=(a,b,f)=>a+(b-a)*f;
    function ramp(a,b,x){
      const t=max(0,min(1,(x-a)/(b-a)));
      return t*t*(3-2*t);
    }
    const course=z=>.49*sin(1.39*z-.7)+.15*sin(2.07*z+.65);
    const grade=z=>.043*sin(1.53*z)+.025*cos(z*2.4);
    const step=.046,spacing=.018,side=328;
    const rows=[],sections=348;
    let cols,w,h,dpr,cut,ray,focal,entrance,exit;
    function relief(mesh,limit){
      // Cross sections stay fixed in world space as the eye passes them.
      for(let i=mesh.length;i<limit;i++){
        const z=i*step,row=new Float32Array(2*side+1);
        for(let j=-side;j<=side;j++){
          const x=j*spacing,r=abs(x),s=Math.sign(x);
          const width=1.98+.28*sin(2.34*z+s)+.39*cos(z*1.29+s*2);
          const u=r+.09*sin(4.6*z+3.3*x)+.034*cos(7.5*x-7*z);
          const wall=ramp(.4,width,u);
          const peak=1.09+.45*sin(z*2.09+1.9*s+.52*r)+.36*cos(3.4*x+.81*z)+.12*sin(6*z+3*x);
          const ridge=.072*sin(7.1*x+2*z+.8*sin(5*z))+.045*cos(13.2*x-4*z)
            +.024*sin(28*x+8.6*z+1.5*sin(x*3))+.011*cos(59*x-14*z)+.006*sin(117*x+30*z);
          row[j+side]=grade(z)-.067+wall*(peak+.12*r)+ridge*(.17+.93*ramp(0,1.1,r));
        }
        mesh.push({z,x:course(z),row});
      }
    }
    function fit(width,height,entryPath,exitPath,sample){
      w=width;h=height;
      dpr=Math.min(1.5,window.devicePixelRatio||1,2048/w,1344/h);
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      cols=Math.min(552,Math.ceil(canvas.width/2.8));
      cut=new Float32Array(cols+1);
      ray=new Float32Array(cols+1);
      focal=max(w*.535,h*.92);
      entrance=Array.from({length:241},(_,i)=>sample(entryPath,3*i/240));
      exit=Array.from({length:241},(_,i)=>sample(exitPath,4*i/240));
    }
    function glow(x,y,r,color){
      const gradient=c.createRadialGradient(x,y,0,x,y,r);
      for(const [stop,tint] of color)gradient.addColorStop(stop,tint);
      c.fillStyle=gradient;c.fillRect(x-r,y-r,2*r,2*r);
    }
    function paint(p,first,origin){
      if(rows.length<sections)relief(rows,sections);
      c.clearRect(0,0,w,h);
      const enter=ramp(.046,.34,p),land=ramp(.65,.888,p);
      const interior=enter*(1-land);
      const forward=.72*p+.28*p*p*(3-2*p);
      const z=.09+5.92*forward;
      const eyeX=course(z+.22)*.89,eyeY=.60+grade(z)+.124*(1-interior);
      const yaw=atan((course(z+2.4)-eyeX)/2.4)*.87;
      const cy=cos(yaw),sy=sin(yaw);
      const turn=(course(z+2.4)-2*course(z+1.2)+course(z))*.021;
      const horizon=(.413+.022*sin(4.7*p))*h;
      const roll=turn*interior*.75;
      const vanishing=w*.5-sy/cy*focal;
      const mist=(vanishing+w*.5)*.5;
      const opacity=ramp(.035,.31,p)*(1-ramp(.668,.931,p));
      c.globalCompositeOperation='source-over';
      c.globalAlpha=opacity;
      c.fillStyle='#04070b';c.fillRect(0,0,w,h);
      glow(mist,horizon,h*.73,[[0,'#315364'],[.14,'#19303e'],[.44,'#09151f'],[1,'#04070b00']]);
      // A ray per column intersects each elevation profile. Accumulating the
      // front skyline clips hidden slopes without sorting or painting solid faces.
      cut.fill(h+10);
      for(let j=0;j<=cols;j++)ray[j]=(j/cols-.5)*w/focal;
      const from=max(0,floor((z+.14)/step)),to=min(rows.length,from+190);
      c.lineWidth=max(.72,.91/dpr);c.lineJoin='round';c.lineCap='round';
      c.strokeStyle='#88d1ed';c.fillStyle='#b3e8fa';
      const scale=w/cols;
      for(let i=from;i<to;i++){
        const section=rows[i],dz=section.z-z,heights=section.row;
        const light=ramp(.2,.92,dz)*(1-ramp(2.3,9.2,dz));
        const alpha=opacity*light*(.328+.12*sin(i*.74)+.08*cos(i*.36));
        if(alpha<.002)continue;
        const dx=eyeX-section.x;
        c.globalAlpha=alpha;
        c.beginPath();
        let visible=false;
        for(let j=0;j<=cols;j++){
          const u=ray[j],factor=(cy-u*sy)/dz;
          const ix=side+(dx+(sy+u*cy)/factor)/spacing;
          if(ix<0||ix>=side*2){visible=false;continue}
          const k=floor(ix);
          const y=horizon+focal*((eyeY-mix(heights[k],heights[k+1],ix-k))*factor+u*roll);
          if(y>=cut[j]-.04){visible=false;continue}
          cut[j]=y;
          if(y< -2){visible=false;continue}
          const x=j*scale;
          if(visible)c.lineTo(x,y);else c.moveTo(x,y);
          visible=true;
          if((k+2*i)%7===0)c.fillRect(x-.69,y-.69,1.38,1.38);
        }
        c.stroke();
      }
      c.globalAlpha=opacity;
      const shade=c.createLinearGradient(0,.64*h,0,h);
      shade.addColorStop(0,'#04070b00');shade.addColorStop(1,'#04070be6');
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='lighter';
      glow(mist,horizon,h*.27,[[0,'#42709126'],[1,'#34658200']]);
      const points=[];
      // Near and far depths are interpolated in reciprocal space. The last
      // few metres flatten into the exact control points of the gallery.
      for(let i=0;i<=240;i++){
        const t=i/240,dz=1/mix(1/.75,1/8.9,t);
        const dx=course(z+dz)-eyeX,depth=dz*cy+dx*sy;
        const u=(dx*cy-dz*sy)/depth;
        const x=w*.5+focal*u;
        const y=horizon+focal*((eyeY-grade(z+dz))/depth+u*roll);
        const a=entrance[i],b=exit[i];
        const sweep=4*interior*(1-interior);
        points.push([mix(mix(a[0]*w,x,enter),b[0]*w,land)-w*.28*sweep*(1-t)**10,
          mix(mix(a[1]*h,y,enter),b[1]*h,land)+h*.49*sweep*(1-t)**7]);
      }
      const energy=ramp(0,.046,p)*(1-ramp(.914,1,p));
      const hot=mix(mix(origin,.646+.025*sin(3.5*p),enter),first/4,land*land);
      ribbon(points,hot,energy,interior,p);
      c.globalAlpha=1;c.globalCompositeOperation='source-over';
    }
    function ribbon(points,hot,energy,interior,p){
      const unit=max(.7,min(w/1440,h/900,1.6));
      const at=points[Math.round(hot*240)];
      c.globalAlpha=energy;
      glow(at[0],at[1],184*unit,[[0,'#ff802734'],[.28,'#ff651810'],[1,'#ff571800']]);
      const vanish=ramp(.04,.138,p)*(1-ramp(.74,.882,p));
      const tip=ramp(.06,.108,p)*(1-ramp(.848,.886,p));
      const normals=points.map((_,i)=>{
        const a=points[max(0,i-1)],b=points[min(240,i+1)],t=i/240;
        const dx=b[0]-a[0],dy=b[1]-a[1];
        const strength=(1-vanish*ramp(.55,.74+.24*ramp(.15,.32,p),t))*(1-tip*ramp(.91,1,t));
        const r=unit*mix(1,1.93-1.77*t,interior)*strength/max(.01,Math.hypot(dx,dy));
        const delta=(t-hot)/(t<hot?.078:.031);
        return [-dy*r,dx*r,exp(-delta*delta)];
      });
      // Offset both sides of the same projected centreline. Wider, softer
      // layers carry the warm spill, all tapering to the same vanishing point.
      function band(radius,color,alpha,head=false){
        c.beginPath();
        for(const sign of [1,-1])for(let j=0;j<=240;j++){
          const i=sign===1?j:240-j;
          const [x,y]=points[i],[nx,ny,glint]=normals[i];
          const r=sign*radius*(head?glint:1);
          c.lineTo(x+nx*r,y+ny*r);
        }
        c.closePath();
        c.globalAlpha=alpha*energy;c.fillStyle=color;c.fill();
      }
      for(let i=10;i>0;i--){
        const r=i/10;
        band(61*r,'#ff5b10',.022*exp(-3.5*r*r));
        band(13*r,'#ff5f0e',.105*exp(-4*r*r));
      }
      band(2.4,'#ff5910',.29);
      band(1.26,'#ff821c',.62);
      band(.59,'#ffdc84',.93);
      band(15,'#ff791e',.12,true);
      band(8,'#ff9a3c',.26,true);
      band(4,'#ffcc74',.36,true);
      band(1.75,'#fff6c3',.86,true);
    }
    // Warm the cross sections in small batches between frames.
    function prepare(){
      relief(rows,min(rows.length+46,sections));
      if(rows.length<sections)queue();
    }
    const queue=()=>window.requestIdleCallback?window.requestIdleCallback(prepare,{timeout:100}):setTimeout(prepare,32);
    queue();
    return {fit,paint};
  }

  function mount(root,base,state,viewport=root,journey){
    const mesh=viewport.querySelector('.relief');
    const pointerArea=journey?root.closest('main'):root;
    const stream=root.querySelector('.stream'),light=current(stream);
    const x=axis(.5,23),y=axis(.5,23),lift=axis(0,14);
    let renderer=null,uploaded=null,source=null,lost=false,attempted=false;
    let w=1,h=1,active=false,inView=true,frameId=0,previous=0,time=0;
    let impulse=0,dirty=false,nearby=false,lastPaint=0;
    function prepare(){
      if(!source||!active||lost||uploaded===source)return;
      if(!attempted){
        attempted=true;
        try{renderer=surfaceRenderer(mesh)}catch{renderer=null}
        root.dataset.render=renderer?'depth':'canvas';
      }
      if(renderer){renderer.upload(source);uploaded=source}
      dirty=true;
    }
    function flat(){
      mesh.hidden=true;base.style.removeProperty('transform');
    }
    function draw(){
      const power=lift.value;
      if(!source||!power){flat();return}
      if(renderer&&!lost&&uploaded===source){
        renderer.paint(w,h,x.value,y.value,power,impulse,time);
        mesh.hidden=false;
      }else{
        // A small perspective change on the original procedural canvas for
        // browsers that block WebGL. The added margin protects all four edges.
        const dx=(.5-x.value)*power,dy=(.5-y.value)*power;
        const zoom=1+(.014+.016*impulse)*power;
        base.style.transform='perspective('+Math.max(w,h)*1.5+'px) scale('+zoom+') translate3d('+(dx*w*.008)+'px,'+((dy-.32)*h*.008)+'px,0) rotateX('+(-dy*1.5)+'deg) rotateY('+(dx*1.8)+'deg)';
      }
    }
    function tick(now){
      if(!active)return;
      const dt=Math.max(.001,Math.min(.05,(now-previous)/1000));
      previous=now;time+=dt;
      const mx=x.step(dt),my=y.step(dt),pressure=lift.step(dt);
      const speed=Math.min(1,Math.hypot(x.speed*w,y.speed*h)/850);
      const before=impulse;
      impulse+=(speed-impulse)*(1-Math.exp(-(speed>impulse?14:4.8)*dt));
      if(impulse<.004)impulse=0;
      if(mx||my||pressure||dirty||impulse||before){
        draw();dirty=false;
      }
      // Keep ambient light economical on high refresh displays.
      if(now-lastPaint>=14||lastPaint===0){
        const elapsed=Math.min(.055,(now-lastPaint)/1000);
        journey?.tick(elapsed);
        if(!journey||journey.showRail){
          light.tick(elapsed,root.classList.contains('picked')||root.classList.contains('near'),root.classList.contains('dragging'));
        }
        lastPaint=now;
      }
      frameId=requestAnimationFrame(tick);
    }
    function update(){
      const play=inView&&!document.hidden&&!root.inert&&!state.paused&&!document.querySelector('dialog[open]');
      if(play===active)return;
      active=play;stream.hidden=!play;
      if(play){
        prepare();previous=lastPaint=performance.now();
        frameId=requestAnimationFrame(tick);
      }else{
        if(journey)journey.beacon.hidden=true;
        cancelAnimationFrame(frameId);frameId=0;
        x.snap(.5);y.snap(.5);lift.snap(0);nearby=false;impulse=0;
        flat();
      }
    }
    function move(e){
      if(!active||!e.isPrimary||(e.pointerType==='touch'&&!e.buttons))return;
      const r=viewport.getBoundingClientRect();
      if(!r.width||!r.height)return;
      const u=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
      const v=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
      if(!nearby&&lift.value<.03){x.snap(u);y.snap(v)}
      nearby=true;x.goal=u;y.goal=v;lift.goal=e.pointerType==='touch'?.75:1;
    }
    function release(){nearby=false;lift.goal=0}
    pointerArea.addEventListener('pointermove',move,{passive:true});
    pointerArea.addEventListener('pointerleave',release,{passive:true});
    pointerArea.addEventListener('pointercancel',release,{passive:true});
    pointerArea.addEventListener('pointerup',e=>{if(e.pointerType==='touch')release()},{passive:true});
    window.addEventListener('blur',release);
    mesh.addEventListener('webglcontextlost',e=>{
      e.preventDefault();lost=true;uploaded=renderer=null;flat();dirty=true;
      root.dataset.render='canvas';
    });
    mesh.addEventListener('webglcontextrestored',()=>{lost=attempted=false;prepare()});
    new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['inert','aria-hidden']});
    const dialog=document.querySelector('dialog');
    if(dialog)new MutationObserver(update).observe(dialog,{attributes:true,attributeFilter:['open']});
    document.addEventListener('visibilitychange',update);
    document.addEventListener('motionchange',update);
    if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting&&entry.intersectionRatio>0;update();
    },{threshold:[0,.001]}).observe(viewport);
    update();
    return {
      upload(data){source=data;prepare()},
      clear(){source=uploaded=null;flat()},
      resize(route,width,height){w=width;h=height;light.resize(route,w,h);dirty=true}
    };
  }
  window.FieldMotion={measure,mount,valley,tracer:canvas=>current(canvas,true)};
})();
