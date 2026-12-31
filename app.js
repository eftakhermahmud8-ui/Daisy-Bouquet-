
"use strict";
/* Daisy bouquet in letters: playback, wind, particles and controls.
   The artwork itself is prepared ahead of time (see tools/build_art.py). */
const $=id=>document.getElementById(id);
const view=$('view'), ctx=view.getContext('2d');
const W=1080, H=1920, BLOOM_SECONDS=3;
const clamp=(x,a,b)=>x<a?a:x>b?b:x, ss=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const layer=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
const floats=n=>{const s=atob(PARTICLES[n]),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return new Float32Array(b.buffer)};
const DR=floats('drift'), MO=floats('motes'), SP=floats('sparks');

const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const still=new URLSearchParams(location.search).has('still');
let wind=!calm&&!still, playing=!calm&&!still, windAmt=0, t=0, intro=still?1:0;
let held=false, ready=false, dirty=true, last=0, frames=0;

/* ───────── pictures ───────── */
const pic=src=>{const i=new Image();i.src=src;return i};
const lettersImg=pic('assets/letters.webp'), glowImg=pic('assets/glow.webp'), sheet=pic('assets/petals.webp');
const [finalCv,fctx]=layer(W,H), [scaled,sctx]=layer(540,960);
function compose(){                              // finished picture = glow, then letters on top
  const glow=$('glow').value/100;
  fctx.globalCompositeOperation='source-over';fctx.globalAlpha=1;fctx.fillStyle='#000';fctx.fillRect(0,0,W,H);
  fctx.globalAlpha=Math.min(1,glow);fctx.drawImage(glowImg,0,0,W,H);
  if(glow>1){fctx.globalCompositeOperation='lighter';fctx.globalAlpha=glow-1;fctx.drawImage(glowImg,0,0,W,H)}
  fctx.globalCompositeOperation='lighten';fctx.globalAlpha=1;fctx.drawImage(lettersImg,0,0,W,H);
  rescale();
}
function rescale(){
  scaled.width=view.width;scaled.height=view.height;
  sctx.imageSmoothingQuality='high';sctx.drawImage(finalCv,0,0,scaled.width,scaled.height);
  dirty=true;
}

/* ───────── the bloom: 72 pictures of the letter-art daisies opening, 24 a second ─────────
   Plain images, not a video, so no phone or viewer can block it from playing. */
let buds=[];
function startBloom(){intro=0;last=0;dirty=true}
function bloom(){
  const s=view.width/W, pic=buds[Math.min(buds.length-1,Math.floor(intro*buds.length))], below=Math.round(1062*s);
  ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=Math.min(1,$('day').value/100);
  ctx.drawImage(scaled,0,below,view.width,view.height-below,0,below,view.width,view.height-below);   // stems and ribbon
  ctx.drawImage(pic,111*s,108*s,873*s,954*s);                                                          // opening flowers
  ctx.globalAlpha=1;
}

/* ───────── petals in the air, motes, sparkles, wind ───────── */
const X=x=>(x-374)*1.8+540, Y=y=>(y-838)*1.8+960;
const [moteCv,moteCtx]=layer(32,32), [starCv,starCtx]=layer(96,96);
{ const m=moteCtx.createRadialGradient(16,16,0,16,16,16);
  m.addColorStop(0,'rgba(255,196,96,1)');m.addColorStop(.4,'rgba(255,196,96,.35)');m.addColorStop(1,'rgba(255,196,96,0)');
  moteCtx.fillStyle=m;moteCtx.fillRect(0,0,32,32);
  starCtx.font='bold 9px Consolas,"Courier New",monospace';starCtx.textAlign='center';starCtx.textBaseline='middle';
  starCtx.fillStyle='rgb(255,240,212)';starCtx.fillText('*',48,48);
  for(let k=1;k<=6;k++){starCtx.globalAlpha=1-k/7;const c=k>4?'·':'+';
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])starCtx.fillText(c,48+dx*k*6,48+dy*k*6)} }
function petals(s,front,light){
  const tall=1440/1.35+200, top=838-tall/2;
  ctx.globalCompositeOperation='lighten';
  for(let n=0;n<22;n++){
    const [x0,y0,isFront]=DR.subarray(n*13,n*13+3);
    if(!!isFront!==front)continue;
    const speed=(front?26:15)+(n%4)*3;
    const x=X(x0+14*(Math.sin(t*.6+n)-Math.sin(n))), y=Y(top+((y0-top+t*speed)%tall));
    if(y<-80||y>H+80||x<-80||x>W+80)continue;
    const a=n+t*(n%2?.5:-.5), squash=.45+.55*Math.abs(Math.cos(t*(.5+(n%3)*.2)+n)), k=front?1:.85, i=n%8;
    ctx.setTransform(s,0,0,s,x*s,y*s);ctx.rotate(a);ctx.scale(k*squash,k);
    ctx.globalAlpha=Math.min(1,light)*(front?1:.55);
    ctx.drawImage(sheet,(i%4)*160,(i/4|0)*160,160,160,-80,-80,160,160);
  }
  ctx.globalAlpha=1;
}
function specks(s,light){
  ctx.setTransform(s,0,0,s,0,0);ctx.globalCompositeOperation='lighter';
  for(let n=0;n<120;n++){
    const [px,py,l0,sz]=MO.subarray(n*4,n*4+4);
    const l=l0*(1+.35*Math.sin(t*1.9+n))*light; if(l<=.06)continue;
    const x=X(px+9*(Math.sin(t*.5+n*2.1)-Math.sin(n*2.1))), y=Y(py+12*(Math.sin(t*.37+n)-Math.sin(n))), r=Math.max(1,sz*1.8)*2.2;
    ctx.globalAlpha=Math.min(1,l*2.2);ctx.drawImage(moteCv,x-r,y-r,r*2,r*2);
  }
  for(let n=0;n<64;n++){
    const [px,py,l0,reach]=SP.subarray(n*4,n*4+4);
    const rate=.9+(n%7)*.22, ph=n*2.4;
    const l=clamp(l0*(.5+.5*Math.cos(t*rate))+.8*(Math.max(0,Math.sin(t*rate*.5+ph))**12-Math.max(0,Math.sin(ph))**12),0,1)*light;
    if(l<=.05)continue;
    const r=reach*1.8*(.45+.55*l)*1.4;
    ctx.globalAlpha=Math.min(1,l*1.8);ctx.drawImage(starCv,X(px)-r,Y(py)-r,r*2,r*2);
  }
  ctx.globalAlpha=1;
}
function bouquet(picture,alpha){
  const s=view.width/W, step=Math.max(4,Math.round(14*s)), knot=Y(968)*s, head=Y(500)*s;
  ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='lighten';ctx.globalAlpha=alpha;
  if(windAmt===0)ctx.drawImage(picture,0,0);
  else for(let y=0;y<view.height;y+=step){
    const up=clamp((knot-y)/(knot-head),0,1.2), h=Math.min(step,view.height-y);
    const dx=Math.round(windAmt*s*up**1.5*(13*Math.sin(t*1.25+y/s*.004)+4*Math.sin(t*2.6+y/s*.009)));
    ctx.drawImage(picture,0,y,view.width,h,dx,y,view.width,h);
  }
  ctx.globalAlpha=1;
}

/* ───────── frame loop and controls ───────── */
function draw(){
  const s=view.width/W, day=$('day').value/100;
  ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,view.width,view.height);
  if(intro<1){bloom();if(!still)petals(s,false,day)}
  else{if(!still)petals(s,false,day);bouquet(scaled,Math.min(1,day))}
  if(day>1&&intro>=1){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(day-1)*.6;ctx.drawImage(scaled,0,0);ctx.globalAlpha=1}
  if(!still){specks(s,day);petals(s,true,day)}
  frames++;view.dataset.ready='1';
}
function tick(now){
  requestAnimationFrame(tick);
  if(!ready)return;
  const easing=(intro<1&&!held)||windAmt!==(wind?1:0);
  if(!playing&&!dirty&&!easing){last=0;return}
  if(intro>=1&&!dirty&&now-last<31)return;           // 30 fps is plenty once the flowers are open
  const dt=Math.min(.1,last?(now-last)/1000:0);last=now;
  if(playing)t+=dt;
  if(intro<1&&!held)intro=Math.min(1,intro+Math.min(dt,.05)/BLOOM_SECONDS);    // a slow frame never skips ahead
  windAmt+=((wind&&intro>=1?1:0)-windAmt)*Math.min(1,dt*3);
  if(Math.abs(windAmt-(wind?1:0))<=.02)windAmt=wind?1:0;
  dirty=false;draw();
}
function fit(){                                   // screen canvas only as big as it is shown
  const zoomed=document.body.classList.contains('zoom');
  const css=zoomed?W:Math.min(innerWidth,innerHeight*9/16);
  const w=clamp(Math.round(css*(zoomed?1:Math.min(devicePixelRatio||1,1.5))),270,W);
  if(view.width!==w){view.width=w;view.height=Math.round(w*16/9);if(ready)rescale()}
}
buds=Array.from({length:72},(_,n)=>pic(`assets/bloom/${String(n).padStart(2,'0')}.webp`));
Promise.all([lettersImg,glowImg,sheet,...buds].map(i=>i.decode())).then(()=>{fit();compose();ready=true},
  ()=>{intro=1;fit();compose();ready=true});
addEventListener('resize',fit);
requestAnimationFrame(tick);

function press(){$('wind').setAttribute('aria-pressed',wind);$('play').setAttribute('aria-pressed',playing);dirty=true}
function toggle(which){
  if(which==='wind'){wind=!wind;if(wind){playing=true;held=false}}else{playing=!playing;held=!playing}
  press();
}
function replay(){if(!ready)return;windAmt=0;last=0;held=false;playing=true;press();startBloom()}
function zoom(){
  const on=document.body.classList.toggle('zoom'), s=$('stage');
  fit();
  if(on){s.scrollLeft=(s.scrollWidth-s.clientWidth)/2;s.scrollTop=(s.scrollHeight-s.clientHeight)*.3}
}
function save(){
  if(!ready)return;
  const w=view.width, was=intro;view.width=W;view.height=H;intro=1;rescale();draw();      // export at 1080×1920
  try{view.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='daisy_bouquet.png';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)});}
  catch(e){alert('Saving only works when the page is served from a web address, like GitHub Pages.')}
  view.width=w;view.height=Math.round(w*16/9);intro=was;rescale();draw();
}
$('wind').onclick=()=>toggle('wind');$('play').onclick=()=>toggle('play');
$('replay').onclick=replay;$('zoom').onclick=view.onclick=zoom;$('save').onclick=save;
$('glow').oninput=()=>{if(ready)compose()};
$('day').oninput=()=>{dirty=true};
press();
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.key.toLowerCase();
  if(k===' '){if(e.target.tagName==='BUTTON')return;e.preventDefault();toggle('play')}
  else if(k==='w')toggle('wind');else if(k==='r')replay();else if(k==='s')save();else if(k==='z')zoom();
  else if(k==='h')document.body.classList.toggle('clean');
});
