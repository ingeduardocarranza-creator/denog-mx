// Motor de animaciones de la portada: Chapo saluda (escena 1),
// pantalla rota (escena 4) y paso por secciones con scroll apilado.
// No toca datos ni sesión: eso lo hace Portada.jsx.
export function iniciarPortada() {
  const B = '/assets/portada/'
  const L = []
  function LS(t, f, o) { window.addEventListener(t, f, o); L.push([t, f, o]) }
  function $(id) { return document.getElementById(id) }
  if (!$('s1') || !$('login')) return { goTo() {}, relayout() {}, destroy() {} }

  var DOGS={senalar:B+'senala-una.webp'};
  var EANIM=B+'estampar.webp';
  // Una por una y en el orden en que se ven, para que la primera no compita por la red.
  var cola=[DOGS.senalar,EANIM];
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

  /* ===================== ESCENA 1: Chapo llega, saluda y ahí se queda ===================== */
  // Camina por la orilla de arriba de la tarjeta, se para, saluda una sola vez y
  // queda quieto en ese lugar. No se repite al regresar a la sección.
  var Saludo=(function(){
    var caja=$('chapo'),im=$('chapoimg'),FIN=B+'saluda-fin.webp',LLEGA=950,DURA=7600;
    var empezo=false,listo=false,url='',t1=0;
    function fija(){
      if(listo)return;listo=true;clearTimeout(t1);
      im.onload=function(){if(url)URL.revokeObjectURL(url)};
      im.src=FIN;caja.classList.add('va','ya');
    }
    return {
      empieza:function(espera){
        if(empezo)return;empezo=true;
        new Image().src=FIN;
        if(reduce){fija();return}
        // Como archivo aparte (blob) la animación siempre arranca desde el principio.
        fetch(B+'saluda-una.webp').then(function(r){if(!r.ok)throw 0;return r.blob()}).then(function(b){
          t1=setTimeout(function(){
            if(dead||listo)return;
            url=URL.createObjectURL(b);
            im.onload=function(){if(listo)return;caja.style.transitionDuration=LLEGA+'ms';caja.classList.add('va');clearTimeout(t1);t1=setTimeout(fija,DURA)};
            im.onerror=fija;im.src=url;
          },espera);
        }).catch(fija);
      },
      fija:function(){if(empezo)fija()},
      para:function(){clearTimeout(t1);if(url)URL.revokeObjectURL(url)}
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
    if(prev==='s1')Saludo.fija();
    if(prev==='s4')Smash.reset();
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
  Saludo.empieza(700);
  render();

  return {
    goTo: goTo,
    relayout: function () {},
    destroy: function () {
      dead = true; current = ''
      if (vv) vv.removeEventListener('resize', revisa)
      tacomoda.forEach(clearTimeout)
      document.documentElement.classList.remove('escribiendo')
      L.forEach(function (r) { window.removeEventListener(r[0], r[1], r[2]) })
      clearTimeout(sdeb)
      try { Saludo.para() } catch (e) {}
      try { Smash.reset() } catch (e) {}
    },
  }
}
