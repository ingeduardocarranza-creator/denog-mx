// Motor de animaciones de la portada: rasgadura de la tarjeta (escena 1),
// pantalla rota (escena 4) y paso por secciones con scroll apilado.
// No toca datos ni sesión: eso lo hace Portada.jsx.
export function iniciarPortada() {
  const B = '/assets/portada/'
  const L = []
  function LS(t, f, o) { window.addEventListener(t, f, o); L.push([t, f, o]) }
  function $(id) { return document.getElementById(id) }
  if (!$('s1') || !$('login')) return { goTo() {}, relayout() {}, destroy() {} }

  var DOGS={senalar:B+'senalar.webp'};
  var JANIM=B+'jalar.webp',EANIM=B+'estampar.webp';
  // Una por una y en el orden en que se ven, para que la primera no compita por la red.
  var cola=[JANIM,DOGS.senalar,EANIM];
  (function sigue(){
    var u=cola.shift();if(!u||dead)return;
    var i=new Image();i.onerror=sigue;
    i.onload=function(){document.querySelectorAll('[data-dog]').forEach(function(im){if(DOGS[im.dataset.dog]===u&&!im.getAttribute('src'))im.src=u});sigue()};
    i.src=u;
  })();
  var reduce=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var NS='http://www.w3.org/2000/svg';
  function clamp(x,a,b){return Math.max(a,Math.min(b,x))}
  function ss(x){x=clamp(x,0,1);return x*x*(3-2*x)}
  function lerp(a,b,t){return a+(b-a)*t}
  function mk(tag,attrs,parent){var e=document.createElementNS(NS,tag);for(var k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e}
  function f1(n){return n.toFixed(1)}

  /* ===================== ESCENA 1: la esquina que arranca el perrito ===================== */
  var Tear=(function(){
    var wrap=$('cardwrap'),card=$('login'),svg=$('tear'),btn=$('dogpull'),pd1=$('pd1');
    var MAINEND=5.25,FIST=[[0.5135, 0.3817], [0.5171, 0.3829], [0.5402, 0.4152], [0.5726, 0.4388], [0.6375, 0.4511], [0.7124, 0.4689], [0.7859, 0.4867], [0.8393, 0.4734], [0.8811, 0.4689], [0.8897, 0.4759], [0.8876, 0.4772], [0.8832, 0.477], [0.8796, 0.4769], [0.8782, 0.4764], [0.8775, 0.4761], [0.8775, 0.4759], [0.8775, 0.476], [0.8775, 0.4758], [0.8775, 0.4759], [0.8775, 0.476], [0.8768, 0.4763], [0.8746, 0.4762], [0.8681, 0.476], [0.8551, 0.475], [0.8386, 0.4735], [0.8162, 0.4702], [0.7917, 0.4671], [0.7723, 0.4588], [0.7571, 0.4514], [0.7449, 0.4443], [0.7391, 0.4388], [0.7362, 0.4332], [0.7319, 0.4332], [0.7297, 0.4332], [0.7283, 0.4333], [0.7268, 0.4334], [0.7261, 0.4337], [0.7261, 0.4337], [0.7261, 0.4337], [0.7261, 0.4335], [0.7268, 0.4333], [0.7276, 0.433], [0.7283, 0.4328], [0.729, 0.4326], [0.7297, 0.4324], [0.7297, 0.4324], [0.7283, 0.4333], [0.7261, 0.4346], [0.724, 0.4362], [0.7204, 0.4371], [0.716, 0.438], [0.7124, 0.4378], [0.7088, 0.4373], [0.7074, 0.4369], [0.7074, 0.4377], [0.7067, 0.438], [0.7067, 0.4382], [0.7081, 0.438], [0.7074, 0.438], [0.7059, 0.4378], [0.7052, 0.4386], [0.7059, 0.4383], [0.7067, 0.4382], [0.7067, 0.438], [0.7059, 0.4382], [0.7067, 0.4373], [0.7059, 0.4377], [0.7059, 0.4376], [0.7059, 0.4376], [0.7067, 0.4373], [0.7059, 0.4381], [0.7059, 0.4382], [0.7059, 0.4386], [0.7067, 0.4383], [0.7074, 0.4376], [0.7088, 0.4366], [0.7095, 0.4365], [0.7103, 0.4375], [0.747, 0.4392], [0.7845, 0.441], [0.822, 0.4425], [0.8595, 0.4439], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444], [0.8955, 0.4444]],FX=.735,FY=.435,TR=4.0;
    var G=null,raf=0,timer=0,fin=0,running=false,torn=false,lastEnd=0,t0=0,parts=[],lastSpawn=0,gen=0;
    var E={};
    function R(){return Math.random()}

    function build(torn_){
      svg.innerHTML='';var s2=$('tear2');s2.innerHTML='';
      var W=card.offsetWidth,H=card.offsetHeight;
      if(!W)return;
      var L1=Math.min(124,W*.31),L2=Math.min(52,L1*.42);
      var A=[W-L1,0],B=[W,L2],C=[W,0];
      var n=26,J=[],dx=B[0]-A[0],dy=B[1]-A[1],len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
      for(var k=0;k<=n+1;k++){
        var t=k/(n+1),o=0,tg=0;
        if(k>0&&k<n+1){o=(R()-.5)*4.6+(R()<.16?(R()-.5)*9:0);tg=(R()-.5)*3}
        J.push([A[0]+dx*t+nx*o+dx/len*tg,A[1]+dy*t+ny*o+dy/len*tg]);
      }
      var outer=[[W,L2*.72],[W,L2*.4],[W,L2*.14],C,[W-L1*.16,0],[W-L1*.4,0],[W-L1*.65,0],[W-L1*.88,0]];
      function sq(P){var s=((P[0]-A[0])*dx+(P[1]-A[1])*dy)/(len*len),q=Math.abs((P[0]-A[0])*dy-(P[1]-A[1])*dx)/len;return [s,q]}
      var qmax=sq(C)[1];
      var oi=outer.map(function(P){return sq(P)[1]/qmax});
      // recorte de la tarjeta: borde rasgado permanente (la solapa lo tapa mientras está en reposo)
      var pts=['0px 0px'];
      J.forEach(function(p){pts.push(f1(p[0])+'px '+f1(p[1])+'px')});
      pts.push(W+'px '+H+'px','0px '+H+'px');
      var cp='polygon('+pts.join(',')+')';
      card.style.clipPath=cp;card.style.webkitClipPath=cp;
      svg.setAttribute('width',W);svg.setAttribute('height',H);svg.setAttribute('viewBox','0 0 '+W+' '+H);
      var defs=mk('defs',{},svg);
      var g1=mk('linearGradient',{id:'fg1',gradientUnits:'userSpaceOnUse'},defs);
      E.s1a=mk('stop',{offset:'0','stop-color':'#fff','stop-opacity':.84},g1);E.s1b=mk('stop',{offset:'1','stop-color':'#fff','stop-opacity':.84},g1);E.g1=g1;
      var g2=mk('linearGradient',{id:'fg2',gradientUnits:'userSpaceOnUse'},defs);
      E.s2a=mk('stop',{offset:'0','stop-color':'#8a5e3f','stop-opacity':0},g2);mk('stop',{offset:'.7','stop-color':'#8a5e3f','stop-opacity':0},g2);E.g2=g2;
      E.rim=mk('path',{fill:'none',stroke:'#fff','stroke-width':2.2,'stroke-linecap':'round','stroke-linejoin':'round',opacity:0},svg);
      E.cfib=mk('path',{fill:'none',stroke:'#fff','stroke-width':1.1,'stroke-linecap':'round',opacity:.9},svg);
      E.flap=mk('g',{},svg);
      E.fp=mk('path',{fill:'url(#fg1)',stroke:'rgba(120,85,60,.16)','stroke-width':.8,'stroke-linejoin':'round'},E.flap);
      E.fs=mk('path',{fill:'url(#fg2)'},E.flap);
      E.ff=mk('path',{fill:'none',stroke:'#fff','stroke-width':1.1,'stroke-linecap':'round'},E.flap);
      E.parts=mk('g',{},svg);
      s2.setAttribute('width',W);s2.setAttribute('height',H);s2.setAttribute('viewBox','0 0 '+W+' '+H);
      var cp2=mk('clipPath',{id:'tipclip'},mk('defs',{},s2));E.tc=mk('circle',{r:16,cx:0,cy:0},cp2);
      E.tg=mk('g',{'clip-path':'url(#tipclip)'},s2);E.tp=mk('path',{fill:'#fff','stroke':'rgba(120,85,60,.16)','stroke-width':.8},E.tg);
      // fibras (precalculadas)
      var cf=[],ff=[];
      for(k=1;k<=n;k++){if(R()<.62){var a=Math.atan2(-nx,ny)*0+Math.atan2(-ny,-nx)+(R()-.5)*1.1;cf.push({k:k,a:a,l:2.5+R()*6})}
        if(R()<.5){var a2=Math.atan2(ny,nx)+(R()-.5)*1.1;ff.push({k:k,a:a2,l:2+R()*5})}}
      G={W:W,H:H,A:A,B:B,C:C,J:J,outer:outer,oi:oi,n:n,cf:cf,ff:ff,dx:dx,dy:dy,len:len,nx:nx,ny:ny};
      pose(0,0,0,0,0);
      E.flap.style.opacity=torn_?0:1;
    }

    function fist(t){
      var br=btn.getBoundingClientRect(),cr=card.getBoundingClientRect(),k=FIST[clamp(Math.floor(Math.min(t,TR)*20),0,FIST.length-1)];
      return [br.left+k[0]*br.width-cr.left+3,br.top+k[1]*br.height-cr.top-4];
    }
    function smooth(pts){ // curva suave por los puntos (cuadráticas por puntos medios)
      var d='';
      for(var i=0;i<pts.length-1;i++){
        var m=[(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2];
        d+=(i===0?' L'+f1(pts[0][0])+' '+f1(pts[0][1]):'')+' Q'+f1(pts[i][0])+' '+f1(pts[i][1])+' '+f1(m[0])+' '+f1(m[1]);
      }
      var l=pts[pts.length-1];return d+' L'+f1(l[0])+' '+f1(l[1]);
    }
    // t: tiempo, u: tirón, p: avance del desgarro, g: desprendido, fl: tiempo desde el desprendimiento
    function pose(t,u,p,g,fl){
      if(!G)return;
      var F=fist(t),C=G.C,dX=F[0]-C[0],dY=F[1]-C[1],J=G.J,m=J.length;
      var ue=u;
      var sh=clamp((t-2.5)/1.3,0,1)*1.8,ox=Math.sin(t*37)*sh,oy=Math.cos(t*43)*sh;
      function P(b,w){return [b[0]+dX*w+ox*w,b[1]+dY*w+oy*w]}
      var tp=[],i;
      for(i=0;i<m;i++){var s=i/(m-1),w=clamp((p-s)*5,0,1)*.16*ue;w=w*(1-g)+g;tp.push(P(J[i],w))}
      var op=[];
      for(i=0;i<G.outer.length;i++){var w2=(.18+.82*Math.pow(G.oi[i],1.15))*ue;w2=w2*(1-g)+g;op.push(P(G.outer[i],w2))}
      // solapa
      var d='M'+f1(tp[0][0])+' '+f1(tp[0][1]);
      for(i=1;i<m;i++)d+=' L'+f1(tp[i][0])+' '+f1(tp[i][1]);
      var chain=[tp[m-1]].concat(op).concat([tp[0]]);
      d+=smooth(chain)+' Z';
      E.fp.setAttribute('d',d);E.fs.setAttribute('d',d);E.tp.setAttribute('d',d);E.tc.setAttribute('cx',f1(F[0]+11));E.tc.setAttribute('cy',f1(F[1]-2));E.tg.style.opacity=(g>=1||ue<.5)?0:1;
      var mid=tp[Math.floor(m/2)],tip=op[3];
      E.g1.setAttribute('x1',f1(mid[0]));E.g1.setAttribute('y1',f1(mid[1]));E.g1.setAttribute('x2',f1(tip[0]));E.g1.setAttribute('y2',f1(tip[1]));
      E.g2.setAttribute('x1',f1(mid[0]));E.g2.setAttribute('y1',f1(mid[1]));E.g2.setAttribute('x2',f1(tip[0]));E.g2.setAttribute('y2',f1(tip[1]));
      E.s1b.setAttribute('stop-opacity',(.84+.14*ue).toFixed(3));
      E.s2a.setAttribute('stop-opacity',(.24*ue*(1-g)).toFixed(3));
      // fibras de la solapa
      var fd='';
      G.ff.forEach(function(f){var q=tp[f.k];fd+='M'+f1(q[0])+' '+f1(q[1])+'l'+f1(Math.cos(f.a)*f.l)+' '+f1(Math.sin(f.a)*f.l)});
      E.ff.setAttribute('d',fd);E.ff.style.opacity=ue>.05||g?1:0;
      // vuelo tras desprenderse
      if(g>=1){
        var tt=fl,x=190*tt,y=-300*tt+620*tt*tt,rot=-190*tt;
        E.flap.setAttribute('transform','translate('+f1(x)+' '+f1(y)+') rotate('+f1(rot)+' '+f1(F[0])+' '+f1(F[1])+')');
        E.flap.style.opacity=clamp(1-(tt-.45)/.55,0,1);
      }else{E.flap.removeAttribute('transform');E.flap.style.opacity=1}
      // borde de la tarjeta (descubierto conforme avanza el desgarro)
      var kmax=Math.floor(p*(m-1)),rd='';
      if(kmax>0){rd='M'+f1(J[0][0])+' '+f1(J[0][1]);for(i=1;i<=kmax;i++)rd+=' L'+f1(J[i][0])+' '+f1(J[i][1])}
      E.rim.setAttribute('d',rd);E.rim.style.opacity=kmax>0?.95:0;
      var cd='';
      G.cf.forEach(function(f){if(f.k<=kmax-1){var q=J[f.k];cd+='M'+f1(q[0])+' '+f1(q[1])+'l'+f1(Math.cos(f.a)*f.l)+' '+f1(Math.sin(f.a)*f.l)}});
      E.cfib.setAttribute('d',cd);
    }
    function spawn(k,n){
      if(!G)return;
      for(var i=0;i<n;i++){var q=G.J[clamp(k+Math.floor(R()*3)-1,0,G.J.length-1)];
        parts.push({x:q[0],y:q[1],vx:-30+R()*110,vy:-30-R()*130,s:1.3+R()*2.4,r:R()*6,vr:(R()-.5)*8,b:performance.now()})}
    }
    function drawParts(now){
      var h='';
      parts=parts.filter(function(p){return now-p.b<1000});
      parts.forEach(function(p){
        var a=(now-p.b)/1000,x=p.x+p.vx*a,y=p.y+p.vy*a+420*a*a,o=clamp(1-a/1,0,1),r=p.r+p.vr*a,c=Math.cos(r)*p.s,s=Math.sin(r)*p.s;
        h+='<polygon points="'+f1(x-c)+','+f1(y-s)+' '+f1(x+s)+','+f1(y-c)+' '+f1(x+c)+','+f1(y+s)+'" fill="#fff" stroke="rgba(120,90,70,.35)" stroke-width=".5" opacity="'+o.toFixed(2)+'"/>';
      });
      E.parts.innerHTML=h;
    }
    function prof(t){
      var u,p;
      u=ss((t-.7)/.4);
      if(t<.9)p=0;else if(t<1.9)p=.38*ss((t-.9)/1);else if(t<2.15)p=.38;else if(t<3.2)p=.38+.36*ss((t-2.15)/1.05);else if(t<TR)p=.74+.26*ss((t-3.2)/.8);else p=1;
      return [u,p];
    }
    function tick(now){
      var t=(now-t0)/1000,pr=prof(t),g=clamp((t-TR)/.08,0,1),fl=Math.max(0,t-TR);
      if(pr[1]-lastSpawn>.045&&t<TR){lastSpawn=pr[1];spawn(Math.floor(pr[1]*G.J.length),1)}
      if(!tick.rip&&t>=TR){tick.rip=1;spawn(Math.floor(G.J.length*.5),16)}
      pose(t,pr[0],pr[1],g,fl);drawParts(now);
      if(t>=MAINEND){
        if(!tick.walk){tick.walk=1;tick.D=btn.getBoundingClientRect().right+60}
        var tau=(t-MAINEND)/2.6,x=tick.D*Math.pow(clamp(tau,0,1),1.7);
        btn.style.transform='translateX('+(-x).toFixed(1)+'px)';
        if(tau>=1){finish();return}
      }
      raf=requestAnimationFrame(tick);
    }
    function finish(){
      cancelAnimationFrame(raf);running=false;torn=true;lastEnd=performance.now();
      btn.classList.remove('act');btn.style.transform='';E.flap.style.opacity=0;E.parts.innerHTML='';
      // el borde rasgado queda a la vista
      pose(9,0,1,1,9);E.flap.style.opacity=0;
    }
    function run(){
      running=true;E.flap.style.transition='none';tick.rip=0;tick.walk=0;btn.style.transform='';lastSpawn=0;parts=[];var my=++gen;
      var started=false;
      function go(){if(started||my!==gen)return;started=true;btn.classList.add('act');t0=performance.now();raf=requestAnimationFrame(tick)}
      pd1.onload=function(){pd1.onload=null;go()};
      pd1.src='';requestAnimationFrame(function(){pd1.src=JANIM});
      fin=setTimeout(go,2500);
    }
    function go(){
      if(reduce||!G)return;
      var wasTorn=torn;
      build(wasTorn);                       // nueva rasgadura cada vez
      if(wasTorn){E.flap.style.transition='opacity .5s ease';requestAnimationFrame(function(){E.flap.style.opacity=1});torn=false;timer=setTimeout(run,650)}
      else run();
    }
    return {
      init:function(){build(false);LS('resize',function(){clearTimeout(Tear._rz);Tear._rz=setTimeout(function(){if(!running)build(torn)},200)});
        var tryGo=function(){if(!running&&performance.now()-lastEnd>900){clearTimeout(timer);timer=setTimeout(go,0)}};
        var cardHover=function(){if(!running&&performance.now()-lastEnd>12000){clearTimeout(timer);timer=setTimeout(go,0)}};card.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')cardHover()});
      },
      start:function(d){this.reset();timer=setTimeout(go,d||0)},
      reset:function(){torn=false;clearTimeout(timer);clearTimeout(fin);cancelAnimationFrame(raf);gen++;running=false;btn.classList.remove('act');btn.style.transform='';if(G){build(false)}}
    };
  })();

  /* ===================== ESCENA 4: el perrito se estampa en la pantalla ===================== */
  var Smash=(function(){
    var sbox=$('sbox'),shk=$('shk'),fx=$('fx'),sm1=$('sm1'),hit=$('dogbtn');
    var CX=318,CY=216,smashing=false,timers=[],lastEnd=0,raf=0,gen=0,crc=null;
    function T(fn,ms){timers.push(setTimeout(fn,ms))}
    function clr(){timers.forEach(clearTimeout);timers=[];cancelAnimationFrame(raf)}
    function taper(pts,w0,w1){
      var Lp=[],Rp=[],n=pts.length,i;
      for(i=0;i<n;i++){
        var a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],tx=b[0]-a[0],ty=b[1]-a[1],l=Math.hypot(tx,ty)||1,nx=-ty/l,ny=tx/l,w=lerp(w0,w1,i/(n-1))/2;
        Lp.push([pts[i][0]+nx*w,pts[i][1]+ny*w]);Rp.push([pts[i][0]-nx*w,pts[i][1]-ny*w]);
      }
      return Lp.concat(Rp.reverse()).map(function(p){return f1(p[0])+','+f1(p[1])}).join(' ');
    }
    function gen_(){
      fx.innerHTML='';
      var seed=Math.floor(Math.random()*1e9)+7;function r(){seed=(seed*16807)%2147483647;return (seed-1)/2147483646}
      var defs=mk('defs',{},fx);
      var rg=mk('radialGradient',{id:'hz'},defs);mk('stop',{offset:'0','stop-color':'#fff','stop-opacity':.85},rg);mk('stop',{offset:'.45','stop-color':'#fff','stop-opacity':.3},rg);mk('stop',{offset:'1','stop-color':'#fff','stop-opacity':0},rg);
      var mask=mk('mask',{id:'crm',maskUnits:'userSpaceOnUse',x:-700,y:-700,width:2000,height:1800},defs);
      crc=mk('circle',{cx:CX,cy:CY,r:0,fill:'#fff'},mask);
      var gF=mk('g',{},fx),gC=mk('g',{mask:'url(#crm)'},fx);
      var halo=mk('g',{fill:'rgba(255,255,255,.88)'},gC),core=mk('g',{fill:'rgba(30,24,40,.78)'},gC);
      function crack(pts,w0,w1){
        mk('polygon',{points:taper(pts.map(function(p){return [p[0]-.9,p[1]-.9]}),w0*2.2+1.2,w1*2+.6)},halo);
        mk('polygon',{points:taper(pts,w0,w1)},core);
      }
      var N=11,rays=[],i,j;
      for(i=0;i<N;i++){
        var ang=i/N*Math.PI*2+(r()-.5)*.5,len=140+r()*210,pts=[[CX,CY]],d=0,a=ang;
        while(d<len){d+=20+r()*34;a+=(r()-.5)*.2;var lat=(r()-.5)*7;pts.push([CX+Math.cos(a)*d-Math.sin(a)*lat,CY+Math.sin(a)*d+Math.cos(a)*lat])}
        rays.push({a:ang,pts:pts});
        crack(pts,3.4+r()*1.2,.3);
        for(j=3;j<pts.length-2;j+=2){
          if(r()<.5){var b=pts[j],ba=ang+(r()<.5?-1:1)*(.45+r()*.6),bl=45+r()*120,bp=[b],bd=0,q=ba;
            while(bd<bl){bd+=16+r()*22;q+=(r()-.5)*.28;bp.push([b[0]+Math.cos(q)*bd,b[1]+Math.sin(q)*bd+((r()-.5)*4)])}
            crack(bp,1.7+r()*.8,.25)}}
      }
      // anillos (telaraña): arcos rotos entre grietas vecinas
      [3,6,10].forEach(function(idx,q){
        for(i=0;i<N;i++){if(r()<.28)continue;var A=rays[i],B=rays[(i+1)%N],pa=A.pts[Math.min(idx,A.pts.length-1)],pb=B.pts[Math.min(idx,B.pts.length-1)];
          var mid=[(pa[0]+pb[0])/2+(r()-.5)*10,(pa[1]+pb[1])/2+(r()-.5)*10];
          crack([pa,[lerp(pa[0],mid[0],.6),lerp(pa[1],mid[1],.6)+(r()-.5)*3],mid,[lerp(mid[0],pb[0],.5),lerp(mid[1],pb[1],.5)+(r()-.5)*3],pb],1.3-.15*q,.5)}
      });
      gF.setAttribute('mask','url(#crm)');
      // bruma y punto de impacto
      mk('circle',{cx:CX,cy:CY,r:78,fill:'url(#hz)',class:'haze'},fx);
      var star=[];for(i=0;i<16;i++){var aa=i/16*Math.PI*2+(r()-.5)*.2,rr=i%2?7+r()*7:20+r()*26;star.push(f1(CX+Math.cos(aa)*rr)+','+f1(CY+Math.sin(aa)*rr))}
      mk('polygon',{points:star.join(' '),fill:'#fff',stroke:'rgba(30,24,40,.45)','stroke-width':1,class:'core'},fx);
      // esquirlas que caen
      for(i=0;i<9;i++){
        var rr2=rays[Math.floor(r()*N)],pt=rr2.pts[2+Math.floor(r()*Math.min(4,rr2.pts.length-3))],s=9+r()*17,ang2=r()*6.28;
        var poly2=[0,1,2].map(function(k){var q=ang2+k*2.1+(r()-.5)*.9,l=s*(.55+r()*.7);return f1(pt[0]+Math.cos(q)*l)+','+f1(pt[1]+Math.sin(q)*l)});
        var sp=mk('polygon',{points:poly2.join(' '),class:'shard'},fx);
        sp.style.setProperty('--dl',(.04+r()*.32).toFixed(2)+'s');sp.style.setProperty('--du',(.9+r()*.7).toFixed(2)+'s');
        sp.style.setProperty('--dx',((r()-.5)*90).toFixed(0)+'px');sp.style.setProperty('--dy',(260+r()*230).toFixed(0)+'px');sp.style.setProperty('--rot',((r()-.5)*420).toFixed(0)+'deg');
      }
    }
    function impact(){
      sbox.classList.add('play');shk.classList.remove('hitting');void shk.offsetWidth;shk.classList.add('hitting');
      var s=performance.now(),D=520;
      (function step(now){var k=clamp((now-s)/D,0,1),e=1-Math.pow(1-k,3);crc.setAttribute('r',(e*620).toFixed(1));if(k<1)raf=requestAnimationFrame(step)})(s);
    }
    function endClean(){
      sbox.classList.remove('act','fade','play');fx.classList.remove('fade');fx.innerHTML='';smashing=false;lastEnd=performance.now();
    }
    function play(){
      if(smashing||reduce)return;
      smashing=true;clr();var my=++gen;gen_();sbox.classList.remove('play','fade');fx.classList.remove('fade');
      var started=false;
      function go(){
        if(started||my!==gen)return;started=true;sbox.classList.add('act');
        T(impact,2350);T(function(){fx.classList.add('fade')},5500);T(function(){sbox.classList.add('fade')},6850);T(endClean,7400);
      }
      sm1.onload=function(){sm1.onload=null;go()};
      sm1.src='';requestAnimationFrame(function(){sm1.src=EANIM});
      T(go,2500);
    }
    function reset(){clr();gen++;smashing=false;sm1.onload=null;shk.classList.remove('hitting');endClean()}
    hit.addEventListener('click',function(){if(!smashing&&performance.now()-lastEnd>900)play()});
    hit.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse'&&!smashing&&performance.now()-lastEnd>1200)play()});
    return {play:play,reset:reset};
  })();

  /* ===================== escenas, transición y navegación ===================== */
  var scenes=[].slice.call(document.querySelectorAll('.scene'));
  var dots=[].slice.call(document.querySelectorAll('.dots button'));
  var current='s1',mode='a',near=0;
  function restart(root){
    root.querySelectorAll('[data-dog]').forEach(function(im){var s=DOGS[im.dataset.dog];im.src='';requestAnimationFrame(function(){im.src=s})});
  }
  function setIn(i){
    scenes.forEach(function(s,k){s.classList.toggle('in',k===i)});
    dots.forEach(function(d,k){d.setAttribute('aria-current',k===i)});
  }
  function settle(i){
    var el=scenes[i],prev=current;if(el.id===prev)return;scenes.forEach(function(s,k){if(k!==i)s.scrollTop=0});current=el.id;
    restart(el);
    if(prev==='s1')Tear.reset();
    if(prev==='s4')Smash.reset();
    if(el.id==='s1')Tear.start(500);
    if(el.id==='s4')setTimeout(function(){if(current==='s4')Smash.play()},450);
  }
  var cl=function(x){return Math.max(0,Math.min(1,x))},ez=function(t){return t*t*(3-2*t)};
  function render(){
    var h=window.innerHeight,p=fijo?0:Math.max(0,Math.min(3,scrollY/h));
    scenes.forEach(function(s,i){
      var t=ez(cl(p-(i-1))),o=ez(cl(p-i)),st=s.style;
      st.opacity=1;st.transform='none';st.filter='none';st.zIndex=i+1;st.boxShadow='none';st.visibility=(Math.abs(p-i)<1.001)?'visible':'hidden';
      if(mode==='a'){
        if(i>0){st.transform='translate3d(0,'+((1-t)*100).toFixed(2)+'%,0)';st.boxShadow='0 -30px 70px rgba(60,30,10,'+(.28*(1-t)).toFixed(3)+')'}
        if(i<3){st.transform+=' scale('+(1-o*.08).toFixed(4)+')';st.filter='brightness('+(1-o*.3).toFixed(3)+')'}
      }else if(mode==='c'){
        st.transform='translate3d('+((i-p)*100).toFixed(2)+'%,0,0)';
      }else{
        if(i>0){st.opacity=t;st.transform='scale('+(.55+t*.45).toFixed(4)+')'}
        if(i<3){st.transform=(i>0?st.transform+' ':'')+'scale('+(1+o*.9).toFixed(4)+')';st.opacity=(i>0?t:1)*(1-o);st.filter='blur('+(o*6).toFixed(2)+'px)'}
      }
      s.style.pointerEvents=(Math.round(p)===i)?'auto':'none';
    });
    var n=Math.round(p);if(n!==near){near=n;setIn(n)}
    for(var i=0;i<4;i++){if(Math.abs(p-i)<.02){settle(i);break}}
  }
  var ticking=false;
  LS('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(function(){ticking=false;render()})}},{passive:true});
  LS('resize',render);
  function typing(){var a=document.activeElement;return !!a&&/INPUT|TEXTAREA/.test(a.tagName)}
  // Con el teclado del celular abierto, el navegador desliza la página para enseñar
  // el campo, y aquí deslizar es cambiar de sección: el Mercadito subía y tapaba el
  // formulario. Mientras se escribe, la escena 1 queda fija y se acomoda el
  // formulario en el espacio libre arriba del teclado.
  var fijo=false,tfoco=0,tacomoda=[],s1=$('s1'),vv=window.visualViewport;
  var tactil=window.matchMedia('(pointer:coarse)').matches;
  var alto=window.innerHeight,ancho=window.innerWidth;
  function visible(){return vv?vv.height*(vv.scale||1):window.innerHeight}
  function enFormulario(){return typing()&&$('login').contains(document.activeElement)}
  function teclado(){return alto-visible()>120}
  function fija(){
    if(fijo)return;
    fijo=true;idx=0;clearTimeout(sdeb);
    document.documentElement.classList.add('escribiendo');
    window.scrollTo(0,0);render();
  }
  function suelta(){
    if(!fijo)return;
    fijo=false;tacomoda.forEach(clearTimeout);
    document.documentElement.classList.remove('escribiendo');
    s1.style.paddingBottom='';
    window.scrollTo(0,0);render();
  }
  function acomoda(){
    if(!fijo||!enFormulario())return;
    var a=document.activeElement,arriba=vv?vv.offsetTop:0,libre=vv?vv.height:window.innerHeight;
    s1.style.paddingBottom=Math.max(56,s1.clientHeight-libre+40)+'px';
    var ini=$('login').querySelector('label'),fin=$('login').querySelector('button[type=submit]');
    var c=a.getBoundingClientRect(),y0=ini?ini.getBoundingClientRect().top:c.top,y1=fin?fin.getBoundingClientRect().bottom:c.bottom;
    if(y1-y0>libre-16){y0=c.top;y1=c.bottom}
    s1.scrollTop+=(y0+y1)/2-(arriba+libre/2);
  }
  function revisa(){
    if(window.innerWidth!==ancho){ancho=window.innerWidth;alto=window.innerHeight}
    else if(!typing())alto=Math.max(window.innerHeight,visible());
    if(!tactil)return;
    if(enFormulario()&&teclado()){fija();acomoda()}
    // En Android el teclado se puede cerrar sin salir del campo.
    else if(fijo&&performance.now()-tfoco>900)suelta();
  }
  LS('focusin',function(){
    if(!tactil||!enFormulario())return;
    tfoco=performance.now();fija();
    tacomoda.forEach(clearTimeout);
    tacomoda=[setTimeout(acomoda,350),setTimeout(acomoda,700),setTimeout(revisa,1000)];
  });
  LS('focusout',function(){
    // Se espera por si solo pasó de usuario a contraseña, o tocó Entrar.
    setTimeout(function(){
      if(dead||typing())return;
      suelta();
      if(!anim)goTo(cur());
    },250);
  });
  LS('resize',revisa);
  if(vv)vv.addEventListener('resize',revisa);
  var dead=false,idx=0,anim=false,lastWheel=0,acc=0,sdeb;
  function goTo(i,dur,ease){
    if(fijo)return;
    i=Math.max(0,Math.min(3,i));
    var from=window.scrollY,to=i*window.innerHeight;idx=i;
    if(reduce||Math.abs(to-from)<2){window.scrollTo(0,to);return}
    var D=dur||1000;
    var ef=ease||function(k){return k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2};
    anim=true;var t0=performance.now();
    (function tick(now){
      var k=Math.min(1,(now-t0)/D),e=ef(k);
      if(dead)return;if(fijo){anim=false;return}window.scrollTo(0,from+(to-from)*e);
      if(k<1)requestAnimationFrame(tick);else{anim=false;window.scrollTo(0,to)}
    })(t0);
  }
  function cur(){return Math.round(window.scrollY/window.innerHeight)}
  function sceneEl(){return scenes[Math.max(0,Math.min(3,cur()))]}
  function canScroll(el,dir){
    if(el.scrollHeight<=el.clientHeight+2)return false;
    return dir>0?el.scrollTop+el.clientHeight<el.scrollHeight-2:el.scrollTop>2;
  }
  var lastInner=0;
  function step(d){if(anim)return;goTo(cur()+d)}
  LS('wheel',function(e){
    if(e.ctrlKey)return;
    var el=sceneEl(),dir=e.deltaY>0?1:-1;
    if(!anim&&canScroll(el,dir)){lastInner=performance.now();return}
    e.preventDefault();
    if(anim||performance.now()-lastInner<450)return;
    var now=performance.now();if(now-lastWheel>220)acc=0;lastWheel=now;acc+=e.deltaY;
    if(Math.abs(acc)>30){var d=acc>0?1:-1;acc=0;lastWheel=now+700;step(d)}
  },{passive:false});
  var ty=null,atTop=false,atBot=false;
  var easeOut=function(k){return 1-Math.pow(1-k,3)};
  LS('touchstart',function(e){
    if(e.touches.length>1){ty=null;return}
    ty=e.touches[0].clientY;
    var el=scenes[Math.max(0,Math.min(3,idx))];
    atTop=!canScroll(el,-1);
    atBot=!canScroll(el,1);
  },{passive:true});
  LS('touchmove',function(e){
    if(ty===null||e.touches.length>1)return;
    var el=scenes[Math.max(0,Math.min(3,idx))];
    if(el.scrollHeight>el.clientHeight+2)return;
    if(e.cancelable)e.preventDefault();
  },{passive:false});
  LS('touchend',function(e){
    if(ty===null||!e.changedTouches.length)return;
    var dy=ty-e.changedTouches[0].clientY; ty=null;
    if(Math.abs(dy)<30||anim||fijo)return;
    if(dy>0&&atBot)goTo(idx+1,320,easeOut);
    else if(dy<0&&atTop)goTo(idx-1,320,easeOut);
  },{passive:true});
  LS('keydown',function(e){
    var k=e.key,tg=(e.target.tagName||'');if(/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(tg)&&k===' ')return;if(/INPUT|TEXTAREA|SELECT/.test(tg)||e.ctrlKey||e.metaKey||e.altKey)return;
    var dk=(k==='ArrowDown'||k==='PageDown'||(k===' '&&!e.shiftKey))?1:(k==='ArrowUp'||k==='PageUp'||(k===' '&&e.shiftKey))?-1:0;
    if(dk){e.preventDefault();var se=sceneEl();if(!anim&&canScroll(se,dk)){se.scrollBy({top:dk*(/Arrow/.test(k)?70:se.clientHeight*.85),behavior:'smooth'});return}step(dk)}
    else if(k==='Home'){e.preventDefault();goTo(0)}else if(k==='End'){e.preventDefault();goTo(3)}
  });
  LS('scroll',function(){clearTimeout(sdeb);if(anim||typing())return;sdeb=setTimeout(function(){if(!anim)goTo(cur())},140)},{passive:true});
  LS('resize',function(){if(fijo||typing())return;window.scrollTo(0,cur()*window.innerHeight)});
  document.querySelectorAll('[data-go]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();goTo(['s1','s2','s3','s4'].indexOf(b.dataset.go))})});
  if($('modes'))$('modes').addEventListener('click',function(e){var m=e.target.dataset&&e.target.dataset.m;if(!m)return;mode=m;[].forEach.call(this.querySelectorAll('button'),function(x){x.classList.toggle('on',x.dataset.m===m)});render()});
  window.scrollTo(0,0);
  restart($('s1'));
  Tear.init();
  Tear.start(900);
  render();

  return {
    goTo: goTo,
    relayout: function () { if (current === 's1') { Tear.reset(); Tear.start(250) } },
    destroy: function () {
      dead = true; current = ''
      if (vv) vv.removeEventListener('resize', revisa)
      tacomoda.forEach(clearTimeout)
      document.documentElement.classList.remove('escribiendo')
      L.forEach(function (r) { window.removeEventListener(r[0], r[1], r[2]) })
      clearTimeout(sdeb)
      try { Tear.reset() } catch (e) {}
      try { Smash.reset() } catch (e) {}
    },
  }
}
