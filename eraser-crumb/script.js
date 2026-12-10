{
const $=s=>document.querySelector(s);
const cv=$('#c'),ctx=cv.getContext('2d');
const bg=document.createElement('canvas'),bctx=bg.getContext('2d');
const gr=document.createElement('canvas'),gctx=gr.getContext('2d');

const ERASERS=[
  {n:'흰색',c:[238,236,228]},{n:'검은색',c:[48,48,54]},{n:'분홍',c:[242,158,178]},
  {n:'하늘',c:[138,192,232]},{n:'연두',c:[172,212,124]}];
const GRAPH=[56,56,64],GREY_DARK=[64,64,70],GREY_LIGHT=[186,186,189];
const R=3.2,MIN=R*1.9,BOND=R*2.8,BOND2=BOND*BOND,PULL=.09;
const FR=28,GR=30,MAXP=1400,UNIT=1.8,RUB=.03,CELL=4,CS=Math.ceil(BOND);
const EA=-0.4,EW=30,EH=18,ER=14;

let W=0,H=0,DPR=1,topY=50,botY=600;
let paper=null,grid=null,GW=0,GH=0;
let tool='pencil',eIdx=0,acc=0,accG=0,ink=0,stuck=0,grabs=0,stage=0,full=false;
const P=[];
let ptr=null,settle=0;

function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
const rgb=(c,k=1,a=1)=>`rgba(${Math.min(255,c[0]*k)|0},${Math.min(255,c[1]*k)|0},${Math.min(255,c[2]*k)|0},${a})`;

/* ---------- 화면 크기 ---------- */
function resize(){
  const nw=innerWidth,nh=innerHeight,nd=Math.min(2,devicePixelRatio||1);
  W=nw;H=nh;DPR=nd;
  cv.width=W*DPR;cv.height=H*DPR;cv.style.width=W+'px';cv.style.height=H+'px';
  botY=$('.bar').getBoundingClientRect().top;
  topY=$('.top').getBoundingClientRect().bottom;
  const aw=W-28,ah=botY-topY-20;
  const w=Math.round(Math.max(180,Math.min(aw,ah/1.32,640))),h=Math.round(w*1.32);
  const nx=Math.round((W-w)/2),ny=Math.round(topY+Math.max(4,(ah-h)/2));
  if(!paper||paper.w!==w||paper.dpr!==DPR){
    const old=paper,oG=grid,oW=GW,oH=GH;let snap=null;
    if(old){snap=document.createElement('canvas');snap.width=gr.width;snap.height=gr.height;snap.getContext('2d').drawImage(gr,0,0)}
    GW=Math.ceil(w/CELL);GH=Math.ceil(h/CELL);grid=new Float32Array(GW*GH);
    gr.width=Math.round(w*DPR);gr.height=Math.round(h*DPR);gctx.setTransform(DPR,0,0,DPR,0,0);
    if(old){
      gctx.drawImage(snap,0,0,w,h);
      for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)grid[j*GW+i]=oG[Math.min(oH-1,Math.floor(j*oH/GH))*oW+Math.min(oW-1,Math.floor(i*oW/GW))];
      const k=w/old.w;
      for(const p of P){p.x=nx+(p.x-old.x)*k;p.y=ny+(p.y-old.y)*k;p.px=nx+(p.px-old.x)*k;p.py=ny+(p.py-old.y)*k}
    }
    paper={w,h,x:nx,y:ny,dpr:DPR};
  }else{
    const dx=nx-paper.x,dy=ny-paper.y;
    if(dx||dy)for(const p of P){p.x+=dx;p.y+=dy;p.px+=dx;p.py+=dy}
    paper.x=nx;paper.y=ny;
  }
  $('#hint').style.top=(paper.y+14)+'px';
  drawBg();
}

function drawBg(){
  bg.width=W*DPR;bg.height=H*DPR;const b=bctx;b.setTransform(DPR,0,0,DPR,0,0);
  const g=b.createLinearGradient(0,0,W,H);g.addColorStop(0,'#7b4f2e');g.addColorStop(1,'#56361f');
  b.fillStyle=g;b.fillRect(0,0,W,H);
  for(let i=0;i<H/2.5;i++){
    const y=i*2.5+Math.random()*2,dark=Math.random()<.6;
    b.strokeStyle=dark?`rgba(40,20,8,${.06+Math.random()*.1})`:`rgba(170,115,70,${.04+Math.random()*.07})`;
    b.lineWidth=.5+Math.random()*1.6;b.beginPath();
    const f=.004+Math.random()*.006,ph=Math.random()*6,am=2+Math.random()*4;
    for(let x=-10;x<=W+10;x+=16){const yy=y+Math.sin(x*f+ph)*am;x<0?b.moveTo(x,yy):b.lineTo(x,yy)}
    b.stroke();
  }
  const p=paper;
  b.save();b.shadowColor='rgba(0,0,0,.45)';b.shadowBlur=22;b.shadowOffsetY=8;
  b.fillStyle='#fbf9f2';b.fillRect(p.x,p.y,p.w,p.h);b.restore();
  for(let i=0;i<p.w*p.h/35;i++){
    b.fillStyle=`rgba(120,100,70,${Math.random()*.06})`;
    b.fillRect(p.x+Math.random()*p.w,p.y+Math.random()*p.h,1,1);
  }
  const v=b.createRadialGradient(W*.32,H*.18,40,W*.5,H*.5,Math.max(W,H)*1.05);
  v.addColorStop(0,'rgba(255,214,150,.10)');v.addColorStop(.55,'rgba(0,0,0,.08)');v.addColorStop(1,'rgba(0,0,0,.55)');
  b.fillStyle=v;b.fillRect(0,0,W,H);
}

/* ---------- 연필 ---------- */
function addInk(x,y,a){const i=Math.floor(x/CELL),j=Math.floor(y/CELL);if(i<0||j<0||i>=GW||j>=GH)return;const k=j*GW+i;grid[k]=Math.min(1.6,grid[k]+a)}
function pencil(x0,y0,x1,y1){
  const dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy);if(d<.2)return;
  gctx.lineCap='round';gctx.lineWidth=1.7;gctx.strokeStyle='rgba(50,50,58,.8)';
  gctx.beginPath();gctx.moveTo(x0,y0);gctx.lineTo(x1,y1);gctx.stroke();
  const n=Math.ceil(d/1.5);
  for(let i=0;i<n;i++){
    const t=i/n,x=x0+dx*t,y=y0+dy*t;
    gctx.fillStyle=`rgba(40,40,48,${.12+Math.random()*.25})`;
    gctx.fillRect(x+(Math.random()-.5)*2.6,y+(Math.random()-.5)*2.6,1,1);
    addInk(x,y,.24);
  }
  if(x1>=0&&y1>=0&&x1<=paper.w&&y1<=paper.h)ink+=d;
}

/* ---------- 지우개 ---------- */
function erase(x0,y0,x1,y1){
  const dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy);if(d<.3)return;
  const n=Math.ceil(d/3);
  gctx.globalCompositeOperation='destination-out';
  for(let s=1;s<=n;s++){
    const x=x0+dx*s/n,y=y0+dy*s/n;
    if(x>=0&&y>=0&&x<=paper.w&&y<=paper.h)acc+=Math.hypot(dx,dy)/n*RUB;
    gctx.save();gctx.translate(x,y);gctx.rotate(EA);gctx.fillStyle='rgba(0,0,0,.33)';
    rr(gctx,-EW/2,-EH/2,EW,EH,5);gctx.fill();gctx.restore();
    const i0=Math.max(0,Math.floor((x-ER)/CELL)),i1=Math.min(GW-1,Math.floor((x+ER)/CELL));
    const j0=Math.max(0,Math.floor((y-ER)/CELL)),j1=Math.min(GH-1,Math.floor((y+ER)/CELL));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const cx=(i+.5)*CELL-x,cy=(j+.5)*CELL-y;if(cx*cx+cy*cy>ER*ER)continue;
      const k=j*GW+i,g=grid[k];if(g>.002){const t=g*.33;grid[k]=g-t;acc+=t;accG+=t}
    }
  }
  gctx.globalCompositeOperation='source-over';
  const ux=dx/d,uy=dy/d;
  while(acc>=UNIT){const gs=Math.min(1,accG/UNIT);acc-=UNIT;accG=Math.max(0,accG-UNIT);spawn(x1+paper.x,y1+paper.y,ux,uy,gs)}
}

function setCs(p){
  p.cs=rgb(p.col);p.hs=rgb(p.col.map(v=>v+28),1,.22);p.dirty=false;
}
function crumbShape(){
  const u=Math.random();
  return{l:2.5+u*u*u*15+Math.random()*3,w:1.1+Math.random()*1.3,b:(Math.random()-.5)*.9};
}
function spawn(x,y,ux,uy,gs){
  if(P.length>=MAXP){full=true;return}
  const a=(Math.random()-.5)*EW,b=(Math.random()-.5)*EH,c=Math.cos(EA),s=Math.sin(EA);
  const px=x+a*c-b*s,py=y+a*s+b*c;
  const sp=.4+Math.random()*1.0,side=(Math.random()-.5)*1.6;
  const vx=-ux*sp-uy*side,vy=-uy*sp+ux*side;
  const base=ERASERS[eIdx].c,t=(.04+Math.random()*.1)+gs*(.08+Math.random()*.2),j=(Math.random()-.5)*14;
  const col=base.map((v,i)=>Math.max(0,Math.min(255,v+(GRAPH[i]-v)*t+j)));
  const tg=(eIdx===1?GREY_DARK:GREY_LIGHT).map(v=>v+j*.5);
  const p={x:px,y:py,px:px-vx,py:py-vy,a:Math.random()*Math.PI,...crumbShape(),col,tg,st:false,k:false,near:false,touch:false,dirty:true};
  setCs(p);P.push(p);
}

/* ---------- 입자 물리 ---------- */
let head=new Int32Array(1),nxt=new Int32Array(MAXP),HC=1,HR=1;
const cx_=x=>{let c=Math.floor(x/CS)+1;return c<0?0:c>=HC?HC-1:c};
const cy_=y=>{let c=Math.floor(y/CS)+1;return c<0?0:c>=HR?HR-1:c};
function hash(){
  HC=Math.ceil(W/CS)+3;HR=Math.ceil(H/CS)+3;
  if(head.length<HC*HR)head=new Int32Array(HC*HR);
  head.fill(-1);
  for(let i=0;i<P.length;i++){const c=cy_(P[i].y)*HC+cx_(P[i].x);nxt[i]=head[c];head[c]=i}
}
function near(x,y,r,fn){
  const x0=cx_(x-r),x1=cx_(x+r),y0=cy_(y-r),y1=cy_(y+r);
  for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){let j=head[cy*HC+cx];while(j>=0){fn(P[j]);j=nxt[j]}}
}
function push(x,y,r,looseOnly){
  const rr2=r+R;
  near(x,y,rr2,p=>{
    if(looseOnly===1&&p.st)return;
    if(looseOnly===2&&!p.st)return;
    if(looseOnly===1){const dx=p.x-x,dy=p.y-y,d2=dx*dx+dy*dy;if(d2>=rr2*rr2)return;const d=Math.sqrt(d2)||.01,m=(rr2-d)/d;p.x+=dx*m;p.y+=dy*m;return}
    const dx=p.x-x,dy=p.y-y,d2=dx*dx+dy*dy;if(d2>=rr2*rr2)return;
    const d=Math.sqrt(d2)||.01,m=(rr2-d)/d;
    p.x+=dx*m;p.y+=dy*m;p.px+=dx*m*.5;p.py+=dy*m*.5;
    p.near=true;if(p.st)p.k=true;
  });
}
function sweep(x,y,dx,dy){
  const rr2=FR+R;
  near(x-dx,y-dy,rr2+2,p=>{
    if(p.st)return;
    const ex=p.x-(x-dx),ey=p.y-(y-dy);if(ex*ex+ey*ey>=rr2*rr2)return;
    p.x+=dx;p.y+=dy;p.px+=dx;p.py+=dy;p.carry=true;
  });
  push(x,y,FR,2);
}
function pin(){
  for(const g of ptr.grab){const p=g.p;p.x+=(ptr.x+g.ox-p.x)*g.w;p.y+=(ptr.y+g.oy-p.y)*g.w;p.k=true}
}
function stick(p){p.st=true;stuck++}
function mix(a,b){
  for(let i=0;i<3;i++){const m=(b.col[i]-a.col[i])*.012;a.col[i]+=m;b.col[i]-=m;const t=(b.tg[i]-a.tg[i])*.012;a.tg[i]+=t;b.tg[i]-=t}
  a.dirty=b.dirty=true;
}
function solve(){
  for(let i=0;i<P.length;i++){
    const a=P[i],ax=cx_(a.x),ay=cy_(a.y);
    for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
      const yy=ay+oy,xx=ax+ox;if(xx<0||yy<0||xx>=HC||yy>=HR)continue;
      let j=head[yy*HC+xx];
      while(j>=0){
        if(j>i){
          const b=P[j];let dx=b.x-a.x,dy=b.y-a.y;const d2=dx*dx+dy*dy;
          if(d2<BOND2&&d2>1e-6){
            const d=Math.sqrt(d2);let c=0;
            if(d<MIN)c=(d-MIN)*.5;
            else if(a.st&&b.st)c=(d-MIN)*PULL;
            if(d<R*2.4){a.touch=true;b.touch=true;if(a.st!==b.st){if(a.st)b.ts=true;else a.ts=true}}
            if(c){const f=c/d*.5;dx*=f;dy*=f;a.x+=dx;a.y+=dy;b.x-=dx;b.y-=dy}
          }
        }
        j=nxt[j];
      }
    }
  }
}
function step(){
  for(const p of P){
    const dm=p.st?.5:.86,vx=(p.x-p.px)*dm,vy=(p.y-p.py)*dm;
    p.px=p.x;p.py=p.y;p.x+=vx;p.y+=vy;
    if(!p.st)p.a+=(vx-vy)*.05;
    p.k=false;p.near=false;p.touch=false;p.ts=false;
  }
  hash();
  if(ptr){
    if(!ptr.path.length)ptr.path.push([ptr.x,ptr.y]);
    if(ptr.mode==='grab')pin();
    else if(ptr.mode==='push')for(const q of ptr.path)q.length>2?sweep(q[0],q[1],q[2],q[3]):push(q[0],q[1],FR,2);
    else if(ptr.mode==='erase')for(const q of ptr.path)push(q[0],q[1],ER,1);
    ptr.path.length=0;
  }
  for(let it=0;it<3;it++){
    solve();
    if(ptr&&ptr.mode==='grab')pin();
  }
  if(ptr&&ptr.mode==='push'){
    push(ptr.x,ptr.y,FR,2);
    // 손가락 주변 낱알이 손가락 쪽으로 모여듦 (꾹 누르고 있거나 쓸 때)
    const AR=80;
    near(ptr.x,ptr.y,AR,p=>{if(p.st)return;const dx=ptr.x-p.x,dy=ptr.y-p.y,d=Math.hypot(dx,dy);if(d>AR||d<FR*.5)return;const f=(1-d/AR)*1.8/d;p.x+=dx*f;p.y+=dy*f;p.carry=true});
  }
  const yMin=topY+R,yMax=botY-R;
  for(const p of P){
    if(!p.st&&p.carry&&p.ts)stick(p);
    if(settle&&p.carry){if(!p.st&&p.touch)stick(p);p.carry=false}
    if(p.x<R){p.x=R;p.px=p.x}else if(p.x>W-R){p.x=W-R;p.px=p.x}
    if(p.y<yMin){p.y=yMin;p.py=p.y}else if(p.y>yMax){p.y=yMax;p.py=p.y}
  }
  settle=0;
}

/* ---------- 그리기 ---------- */
function drawPencil(x,y){
  ctx.save();ctx.translate(x,y);ctx.rotate(-.85);
  ctx.fillStyle='rgba(20,10,4,.22)';ctx.fillRect(10,4,120,10);
  ctx.fillStyle='#3a3a42';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(5,-1.6);ctx.lineTo(5,1.6);ctx.fill();
  ctx.fillStyle='#e9cda4';ctx.beginPath();ctx.moveTo(5,-1.6);ctx.lineTo(16,-5);ctx.lineTo(16,5);ctx.lineTo(5,1.6);ctx.fill();
  ctx.fillStyle='#f2c230';ctx.fillRect(16,-5,94,10);
  ctx.fillStyle='#d9a91c';ctx.fillRect(16,1.5,94,3.5);
  ctx.fillStyle='rgba(255,255,255,.35)';ctx.fillRect(16,-4,94,1.5);
  ctx.fillStyle='#b9bcc2';ctx.fillRect(110,-5.2,9,10.4);
  ctx.fillStyle='#ef9aab';rr(ctx,119,-5,9,10,2.5);ctx.fill();
  ctx.restore();
}
function drawEraser(x,y){
  const c=ERASERS[eIdx].c,L=EW+26;
  ctx.save();ctx.translate(x,y);ctx.rotate(EA);
  ctx.fillStyle='rgba(20,10,4,.28)';rr(ctx,-EW/2+5,-EH/2+7,L,EH+1,6);ctx.fill();
  ctx.fillStyle=rgb(c,.78);rr(ctx,-EW/2,-EH/2+3,L,EH,5);ctx.fill();
  ctx.fillStyle=rgb(c);rr(ctx,-EW/2,-EH/2,L,EH,5);ctx.fill();
  ctx.fillStyle=rgb(c,1.12,.6);ctx.fillRect(-EW/2+4,-EH/2+2,EW*.5,2.5);
  ctx.fillStyle=eIdx===1?'#c9302c':'#2f62b8';rr(ctx,-EW/2+EW*.62,-EH/2-1.5,L-EW*.62+1.5,EH+5,3);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.85)';ctx.fillRect(-EW/2+EW*.62+8,-EH/2+5,L-EW*.62-16,3);
  ctx.restore();
}
function render(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.drawImage(bg,0,0,W,H);
  ctx.drawImage(gr,paper.x,paper.y,paper.w,paper.h);
  // 그림자
  ctx.fillStyle='rgba(30,18,8,.24)';ctx.beginPath();
  for(const p of P)if(p.st){ctx.moveTo(p.x+1.2+R*1.75,p.y+2.2);ctx.arc(p.x+1.2,p.y+2.2,R*1.75,0,6.2832)}
  ctx.fill();
  // 낱알: 가늘게 말린 지우개 가루 (그림자 → 몸통 → 윗면 빛)
  ctx.lineCap='round';
  const crumbPath=(p,ox,oy)=>{
    const c=Math.cos(p.a)*p.l/2,s=Math.sin(p.a)*p.l/2,bx=-s*p.b,by=c*p.b;
    ctx.moveTo(p.x-c+ox,p.y-s+oy);ctx.quadraticCurveTo(p.x+bx+ox,p.y+by+oy,p.x+c+ox,p.y+s+oy);
  };
  ctx.strokeStyle='rgba(30,18,8,.2)';
  for(const p of P)if(!p.st){ctx.lineWidth=p.w+.6;ctx.beginPath();crumbPath(p,.6,1.1);ctx.stroke()}
  for(const p of P)if(!p.st){
    if(p.dirty)setCs(p);
    ctx.lineWidth=p.w;ctx.strokeStyle=p.cs;ctx.beginPath();crumbPath(p,0,0);ctx.stroke();
  }
  for(const p of P)if(!p.st&&p.w>1.4){
    ctx.lineWidth=p.w*.35;ctx.strokeStyle=p.hs;ctx.beginPath();crumbPath(p,-p.w*.18,-p.w*.22);ctx.stroke();
  }
  // 덩어리
  for(const p of P)if(p.st){if(p.dirty)setCs(p);ctx.fillStyle=p.cs;ctx.beginPath();ctx.arc(p.x,p.y,R*1.65,0,6.2832);ctx.fill()}
  for(const p of P)if(p.st){ctx.fillStyle=p.hs;ctx.beginPath();ctx.arc(p.x-R*.4,p.y-R*.5,R*.75,0,6.2832);ctx.fill()}
  // 도구
  if(ptr){
    if(ptr.mode==='draw')drawPencil(ptr.x,ptr.y);
    else if(ptr.mode==='erase')drawEraser(ptr.x,ptr.y);
    else{ctx.fillStyle='rgba(255,240,220,.10)';ctx.strokeStyle='rgba(255,240,220,.45)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(ptr.x,ptr.y,FR,0,6.2832);ctx.fill();ctx.stroke()}
  }
}

/* ---------- 소리 ---------- */
let AC=null,ng=null,fl=null;
function audio(){
  if(AC){if(AC.state==='suspended')AC.resume().catch(()=>{});return}
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    const len=AC.sampleRate*2,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
    const s=AC.createBufferSource();s.buffer=buf;s.loop=true;
    fl=AC.createBiquadFilter();ng=AC.createGain();ng.gain.value=0;
    s.connect(fl);fl.connect(ng);ng.connect(AC.destination);s.start();
  }catch(e){AC=null}
}
function snd(mode,v){
  if(!AC)return;const t=AC.currentTime;
  if(mode==='erase'){fl.type='bandpass';fl.Q.value=.7;fl.frequency.setTargetAtTime(650+v*900,t,.02);ng.gain.setTargetAtTime(.28*v,t,.03)}
  else if(mode==='draw'){fl.type='highpass';fl.Q.value=.5;fl.frequency.setTargetAtTime(3400,t,.02);ng.gain.setTargetAtTime(.08*v,t,.03)}
  else ng.gain.setTargetAtTime(0,t,.05);
}

/* ---------- 입력 ---------- */
cv.addEventListener('pointerdown',e=>{
  if(ptr)return;audio();
  try{cv.setPointerCapture(e.pointerId)}catch(_){}
  const x=e.clientX,y=e.clientY;
  ptr={id:e.pointerId,x,y,fx:x,fy:y,mode:tool==='hand'?'push':tool==='eraser'?'erase':'draw',grab:[],path:[[x,y]]};
  if(tool==='hand'){
    let best=null,bd=FR*FR;
    near(x,y,FR,p=>{if(!p.st)return;const d=(p.x-x)**2+(p.y-y)**2;if(d<bd){bd=d;best=p}});
    if(best){
      ptr.mode='grab';
      near(x,y,GR,p=>{if(!p.st)return;const d=Math.hypot(p.x-x,p.y-y);if(d<GR)ptr.grab.push({p,ox:p.x-x,oy:p.y-y,w:Math.max(.15,1-(d/GR)**2)*.9})});
      grabs++;
    }
  }
  e.preventDefault();
});
function move(x,y){
  const lx=ptr.x,ly=ptr.y;ptr.x=x;ptr.y=y;
  if(ptr.mode==='draw')pencil(lx-paper.x,ly-paper.y,x-paper.x,y-paper.y);
  else if(ptr.mode==='erase')erase(lx-paper.x,ly-paper.y,x-paper.x,y-paper.y);
  if(ptr.mode==='push'||ptr.mode==='erase'){
    const d=Math.hypot(x-lx,y-ly),n=Math.ceil(d/(FR*.3)),sx=(x-lx)/n,sy=(y-ly)/n;
    for(let i=1;i<=n;i++)ptr.path.push([lx+sx*i,ly+sy*i,sx,sy]);
  }
}
cv.addEventListener('pointermove',e=>{
  if(!ptr||e.pointerId!==ptr.id)return;
  const evs=e.getCoalescedEvents?e.getCoalescedEvents():[];
  for(const ev of(evs.length?evs:[e]))move(ev.clientX,ev.clientY);
});
function up(e){if(ptr&&e.pointerId===ptr.id){if(ptr.mode==='push')settle=1;ptr=null;snd('',0)}}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);

/* ---------- 도구함 ---------- */
$('#chips').innerHTML=ERASERS.map((e,i)=>`<button class="chip" data-i="${i}" aria-pressed="${i===0}"><i style="background:${rgb(e.c)}"></i>${e.n}</button>`).join('');
function setTool(t){tool=t;document.querySelectorAll('.tool').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t))}
document.querySelectorAll('.tool').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.t)));
document.querySelectorAll('.chip').forEach(b=>b.addEventListener('click',()=>{
  eIdx=+b.dataset.i;document.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',c===b));setTool('eraser');
}));
$('#newp').addEventListener('click',()=>{grid.fill(0);gctx.clearRect(0,0,paper.w,paper.h);acc=0;accG=0});
let clrT=0;
$('#clr').addEventListener('click',()=>{
  const b=$('#clr');
  if(clrT){clearTimeout(clrT);clrT=0;P.length=0;stuck=0;full=false;b.textContent='털기';return}
  b.textContent='한 번 더 누르면 털어요';
  clrT=setTimeout(()=>{clrT=0;b.textContent='털기'},2500);
});

/* ---------- 안내 ---------- */
const HINTS=['연필로 그리거나, 지우개로 바로 문질러 보세요','이제 지우개로 박박 지워 보세요','손으로 쓸거나 꾹 누르고 있으면 지우개 똥이 모여요','모았으면 오른쪽 아래 "집어서 조물조물"을 눌러요'];
let shown='';
function ui(){
  liftUI();
  $('#cnt').textContent=`지우개 똥 ${P.length}알`+(P.length>=MAXP?' (가득)':'');
  if(stage===0&&ink>300)stage=1;
  if(stage<2&&P.length>=20)stage=2;
  if(stage===1&&P.length>=20)stage=2;
  if(stage===2&&stuck>=15)stage=3;
  if(stage===3&&L3)stage=4;
  let t=stage<4?HINTS[stage]:'';
  if(full&&P.length>=MAXP)t='책상이 지우개 똥으로 가득 찼어요';
  if(t!==shown){shown=t;const h=$('#hint');if(t){h.textContent=t;h.classList.remove('off')}else h.classList.add('off')}
}

let fr=0;
let lastT=0;
function loop(t){
  const dt=Math.min(.033,Math.max(.001,((t||0)-lastT)/1000||.016));lastT=t||0;
  if(mode3){update3(dt);render3();requestAnimationFrame(loop);if(++fr%8===0)ui3();return}
  step();render();
  if(ptr){const v=Math.min(1,Math.hypot(ptr.x-ptr.fx,ptr.y-ptr.fy)/14);ptr.fx=ptr.x;ptr.fy=ptr.y;snd(ptr.mode,v)}
  if(++fr%8===0)ui();
  requestAnimationFrame(loop);
}
/* =========================================================
   3D 조물조물 (raw WebGL, 단위 = cm)
   ========================================================= */
const gl3=$('#gl');
let gl=null,G=null,L3=null,mode3=false,W3=0,H3=0,D3=1,hint3n=0;
const ST3={fit:0,tool:'grab',relax:0,tx:0,tz:0,press:0,pv:0,hist:[],rmode:'circle',undo:[],az:.55,el:.62,offY:0,vy:0,ptr:null,roll:[0,0,0],cam:null};
const RPER=1.2/Math.cbrt(300),VPER=4/3*Math.PI*RPER**3;

/* ---- 벡터 ---- */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]};

/* ---- 아이코스피어 (공유 위상) ---- */
const ICO=(()=>{
  const t=(1+Math.sqrt(5))/2;
  let v=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(nrm);
  let f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for(let s=0;s<4;s++){
    const cache=new Map(),f2=[];
    const mid=(a,b)=>{const k=a<b?a+'_'+b:b+'_'+a;if(cache.has(k))return cache.get(k);const m=nrm([(v[a][0]+v[b][0])/2,(v[a][1]+v[b][1])/2,(v[a][2]+v[b][2])/2]);v.push(m);cache.set(k,v.length-1);return v.length-1};
    for(const[a,b,c]of f){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);f2.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca])}
    f=f2;
  }
  const n=v.length,idx=new Uint16Array(f.length*3),nb=Array.from({length:n},()=>new Set());
  f.forEach(([a,b,c],i)=>{idx[i*3]=a;idx[i*3+1]=b;idx[i*3+2]=c;nb[a].add(b).add(c);nb[b].add(a).add(c);nb[c].add(a).add(b)});
  const ns=new Int32Array(n+1),nl=[];
  for(let i=0;i<n;i++){ns[i]=nl.length;nl.push(...nb[i])}ns[n]=nl.length;
  return{n,u:Float32Array.from(v.flat()),idx,ns,nl:Int32Array.from(nl)};
})();

/* ---- 덩어리 만들기 / 더하기 ---- */
const bumpN=(x,y,z)=>Math.sin(x*2.3+y*1.1)*Math.sin(y*2.7+z*1.7)*Math.sin(z*2.1+x*1.3);
function createLump(cr){
  const n=ICO.n,N=cr.length,r0=RPER*Math.cbrt(N);
  const L={n,N,k:0,r:r0,V0:0,P:new Float32Array(n*3),O:new Float32Array(n*3),V:new Float32Array(n*3),
    C:new Float32Array(n*3),TG:new Float32Array(n*3),R:new Float32Array(n*3),Nm:new Float32Array(n*3)};
  for(let i=0;i<n;i++){
    const ux=ICO.u[i*3],uy=ICO.u[i*3+1],uz=ICO.u[i*3+2];
    const b=1+.07*bumpN(ux*2,uy*2,uz*2)+.04*bumpN(ux*7+1,uy*7,uz*7-2)+(Math.random()-.5)*.035;
    L.P[i*3]=ux*r0*b;L.P[i*3+1]=uy*r0*b+r0;L.P[i*3+2]=uz*r0*b;
    const c=cr[Math.random()*N|0];
    for(let j=0;j<3;j++){L.C[i*3+j]=c.col[j]/255;L.TG[i*3+j]=c.tg[j]/255}
  }
  diffuseAll(L,.5);diffuseAll(L,.3);
  L.V0=volume(L.P);
  return L;
}
function growLump(cr){
  const L=L3,N2=cr.length,u=nrm([Math.random()-.5,.6+Math.random()*.4,Math.random()-.5]);
  const c0=centroid(L.P);
  for(let i=0;i<L.n;i++){
    const d=nrm(sub([L.P[i*3],L.P[i*3+1],L.P[i*3+2]],c0));
    if(dot(d,u)<.45)continue;
    const c=cr[Math.random()*N2|0],j=(Math.random()-.5)*.12*L.r;
    for(let q=0;q<3;q++){L.C[i*3+q]=c.col[q]/255;L.TG[i*3+q]=c.tg[q]/255;L.P[i*3+q]+=d[q]*j}
  }
  L.k*=L.N/(L.N+N2);L.N+=N2;L.V0+=VPER*N2;
}
function volume(P){
  let v=0;const I=ICO.idx;
  for(let f=0;f<I.length;f+=3){
    const a=I[f]*3,b=I[f+1]*3,c=I[f+2]*3;
    v+=P[a]*(P[b+1]*P[c+2]-P[b+2]*P[c+1])-P[a+1]*(P[b]*P[c+2]-P[b+2]*P[c])+P[a+2]*(P[b]*P[c+1]-P[b+1]*P[c]);
  }
  return v/6;
}
function centroid(P){let x=0,y=0,z=0;const n=P.length/3;for(let i=0;i<P.length;i+=3){x+=P[i];y+=P[i+1];z+=P[i+2]}return[x/n,y/n,z/n]}
function diffuseAll(L,f){
  const C2=L.C.slice();
  for(let i=0;i<L.n;i++){
    let a=0,b=0,c=0;const s=ICO.ns[i],e=ICO.ns[i+1];
    for(let q=s;q<e;q++){const j=ICO.nl[q]*3;a+=C2[j];b+=C2[j+1];c+=C2[j+2]}
    const m=e-s;L.C[i*3]+=(a/m-C2[i*3])*f;L.C[i*3+1]+=(b/m-C2[i*3+1])*f;L.C[i*3+2]+=(c/m-C2[i*3+2])*f;
  }
}

/* ---- 브러시 공통 ---- */
const AF=new Int32Array(ICO.n),AW=new Float32Array(ICO.n);let AN=0;
function gather(p,rb){
  AN=0;const R=L3.R,rb2=rb*rb;
  for(let i=0;i<L3.n;i++){
    const dx=R[i*3]-p[0],dy=R[i*3+1]-p[1],dz=R[i*3+2]-p[2],d2=dx*dx+dy*dy+dz*dz;
    if(d2<rb2){const w=1-d2/rb2;AF[AN]=i;AW[AN]=w*w;AN++}
  }
}
function knead(smooth,grey,mix){
  const P=L3.P,C=L3.C,T=L3.TG,ns=ICO.ns,nl=ICO.nl;
  for(let a=0;a<AN;a++){
    const i=AF[a],w=AW[a],s=ns[i],e=ns[i+1],m=e-s;
    let px=0,py=0,pz=0,cr=0,cg=0,cb=0,tr=0,tg=0,tb=0;
    for(let q=s;q<e;q++){const j=nl[q]*3;px+=P[j];py+=P[j+1];pz+=P[j+2];cr+=C[j];cg+=C[j+1];cb+=C[j+2];tr+=T[j];tg+=T[j+1];tb+=T[j+2]}
    const k=i*3,fs=smooth*w,fm=mix*w,fg=grey*w;
    P[k]+=(px/m-P[k])*fs;P[k+1]+=(py/m-P[k+1])*fs;P[k+2]+=(pz/m-P[k+2])*fs;
    C[k]+=(cr/m-C[k])*fm;C[k+1]+=(cg/m-C[k+1])*fm;C[k+2]+=(cb/m-C[k+2])*fm;
    T[k]+=(tr/m-T[k])*fm;T[k+1]+=(tg/m-T[k+1])*fm;T[k+2]+=(tb/m-T[k+2])*fm;
    C[k]+=(T[k]-C[k])*fg;C[k+1]+=(T[k+1]-C[k+1])*fg;C[k+2]+=(T[k+2]-C[k+2])*fg;
  }
}
const soft=()=>1-.7*L3.k;
function addK(a){L3.k=Math.min(1,L3.k+a/Math.max(.7,L3.r))}

/* ---- 카메라 / 광선 ---- */
function camera(){
  const r=L3?(ST3.fit||L3.r):1,d=4.2+r*5.2,ty=Math.min(r,L3?L3.r*1.6:r)*.45;
  const ce=Math.cos(ST3.el),tg=[ST3.tx,ty,ST3.tz],eye=[tg[0]+Math.sin(ST3.az)*ce*d,ty+Math.sin(ST3.el)*d,tg[2]+Math.cos(ST3.az)*ce*d];
  const z=nrm(sub(eye,tg)),x=nrm(crs([0,1,0],z)),y=crs(z,x);
  const asp=W3/H3,t=Math.max(.5,Math.min(.72,.42/asp)),n=.1,fa=200;
  const Pm=[1/(t*asp),0,0,0,0,1/t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0];
  const Vm=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
  const M=new Float32Array(16);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=Pm[k*4+j]*Vm[i*4+k];M[i*4+j]=s}
  ST3.cam={eye,x,y,z,t,asp,M};
}
function ray(sx,sy){
  const c=ST3.cam,nx=sx/W3*2-1,ny=1-sy/H3*2;
  return{o:c.eye,d:nrm([-c.z[0]+c.x[0]*nx*c.t*c.asp+c.y[0]*ny*c.t,-c.z[1]+c.x[1]*nx*c.t*c.asp+c.y[1]*ny*c.t,-c.z[2]+c.x[2]*nx*c.t*c.asp+c.y[2]*ny*c.t])};
}
function hit(o,d){
  const R=L3.R,I=ICO.idx;let best=1e9;
  for(let f=0;f<I.length;f+=3){
    const a=I[f]*3,b=I[f+1]*3,c=I[f+2]*3;
    const e1=[R[b]-R[a],R[b+1]-R[a+1],R[b+2]-R[a+2]],e2=[R[c]-R[a],R[c+1]-R[a+1],R[c+2]-R[a+2]];
    const p=crs(d,e2),det=dot(e1,p);if(Math.abs(det)<1e-9)continue;
    const inv=1/det,tv=[o[0]-R[a],o[1]-R[a+1],o[2]-R[a+2]],u=dot(tv,p)*inv;if(u<0||u>1)continue;
    const q=crs(tv,e1),v=dot(d,q)*inv;if(v<0||u+v>1)continue;
    const t=dot(e2,q)*inv;if(t>.01&&t<best)best=t;
  }
  return best<1e9?[o[0]+d[0]*best,o[1]+d[1]*best,o[2]+d[2]*best]:null;
}

/* ---- 입력 ---- */
const PT=new Map();
const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(_){}};
function snapshot(){
  ST3.undo.push({P:L3.P.slice(),C:L3.C.slice(),TG:L3.TG.slice(),k:L3.k,V0:L3.V0,N:L3.N});
  if(ST3.undo.length>25)ST3.undo.shift();
  $('#undo').disabled=false;
}
function undo(){
  const u=ST3.undo.pop();if(!u||!L3)return;
  if(u.N!==L3.N){ST3.undo.length=0;$('#undo').disabled=true;return}
  L3.P.set(u.P);L3.C.set(u.C);L3.TG.set(u.TG);L3.k=u.k;L3.V0=u.V0;L3.O.fill(0);L3.V.fill(0);ST3.press=0;ST3.pv=0;
  $('#undo').disabled=!ST3.undo.length;tone(300,200,.06,.08);
}
gl3.addEventListener('pointerdown',e=>{
  if(!L3||!gl||!ST3.cam)return;audio();
  try{gl3.setPointerCapture(e.pointerId)}catch(_){}
  const x=e.clientX,y=e.clientY;PT.set(e.pointerId,{x,y});
  const cur=ST3.ptr;
  if(PT.size===2&&cur&&cur.mode!=='orbit'){
    const ids=[...PT.keys()],a=PT.get(ids[0]),b=PT.get(ids[1]);
    ST3.ptr={mode:'pinch',ids,d0:Math.hypot(a.x-b.x,a.y-b.y)||1,mv:0};sndPress(.8);vib(10);return;
  }
  if(cur)return;
  const r=ray(x,y),h=hit(r.o,r.d);
  const pt={id:e.pointerId,x,y,mv:0,t0:performance.now(),hold:0,mode:h?ST3.tool:'orbit'};
  if(h){
    snapshot();
    if(pt.mode==='grab'||pt.mode==='pull'){pt.G=h.slice();pt.prev=h.slice();pt.p0=h.slice();pt.pn=ST3.cam.z.slice()}
    if(pt.mode==='roll')ST3.hist.length=0;
    hint3n++;sndPress(.6);vib(6);
  }
  ST3.ptr=pt;e.preventDefault();
});
gl3.addEventListener('pointermove',e=>{
  const q=PT.get(e.pointerId),pt=ST3.ptr;if(!q||!pt)return;
  const x=e.clientX,y=e.clientY,dx=x-q.x,dy=y-q.y;q.x=x;q.y=y;
  if(pt.mode==='pinch'){
    const a=PT.get(pt.ids[0]),b=PT.get(pt.ids[1]);if(!a||!b)return;
    const d=Math.hypot(a.x-b.x,a.y-b.y)||1,s=Math.max(.93,Math.min(1.07,d/pt.d0));pt.d0=d;
    const c=ST3.cam,sx=b.x-a.x,sy=-(b.y-a.y);
    squeeze(nrm([c.x[0]*sx+c.y[0]*sy,c.x[1]*sx+c.y[1]*sy,c.x[2]*sx+c.y[2]*sy]),1+(s-1)*(.4+.6*soft()));
    pt.mv+=Math.abs(s-1)*6;return;
  }
  if(e.pointerId!==pt.id)return;
  pt.x=x;pt.y=y;const ml=Math.hypot(dx,dy);pt.mv+=ml/120;
  if(pt.mode==='orbit'){ST3.az-=dx*.008;ST3.el=Math.max(.22,Math.min(1.3,ST3.el+dy*.006))}
  else if(pt.mode==='grab'||pt.mode==='pull'){
    const r=ray(x,y),n=pt.pn,den=dot(r.d,n);if(Math.abs(den)<1e-5)return;
    const t=dot(sub(pt.p0,r.o),n)/den,F=[r.o[0]+r.d[0]*t,r.o[1]+r.d[1]*t,r.o[2]+r.d[2]*t];
    let dl=sub(F,pt.prev);pt.prev=F;
    const lim=L3.r*.25,len=Math.hypot(dl[0],dl[1],dl[2]);if(len>lim)dl=dl.map(v=>v*lim/len);
    if(pt.mode==='grab'&&ST3.press>.1){if(len>L3.r*.004)plow(pt,dl,Math.min(len,lim))}
    else grabMove(pt,dl,Math.min(len,lim),pt.mode==='pull');
  }
  else if(pt.mode==='roll')rollMove(dx,dy,ml);
});
function up3(e){
  PT.delete(e.pointerId);const pt=ST3.ptr;if(!pt)return;
  if(pt.mode==='pinch'||e.pointerId===pt.id){
    if(pt.mode!=='orbit'){const v=Math.min(1.3,.3+pt.mv*.4+ST3.press*1.1);pop(v);vib(ST3.press>.3?18:6)}
    ST3.ptr=null;snd('',0);
  }
}
gl3.addEventListener('pointerup',up3);gl3.addEventListener('pointercancel',up3);
const TOOLHINT={grab:['꾸욱 누르면 쑥 파이고, 누른 채로 밀면 그 방향으로 밀려요','빈 곳을 끌면 화면이 돌아가요'],
  pull:['끌면 그 부분만 쭉 빠져요','귀, 코, 팔다리를 만들어 봐요'],
  roll:['위아래로 굴리면 옆으로 길쭉, 좌우로 굴리면 세로로 길쭉','빙글빙글 돌리면 동그래져요']};
function setHint3(t){const h=TOOLHINT[t];$('#hint3').innerHTML=h[0]+'<small>'+h[1]+'</small>';hint3n=0}
document.querySelectorAll('.t3').forEach(b=>b.addEventListener('click',()=>{
  ST3.tool=b.dataset.t;document.querySelectorAll('.t3').forEach(c=>c.setAttribute('aria-pressed',c===b));setHint3(ST3.tool);
}));
$('#undo').addEventListener('click',undo);
/* 끄는 곳만: 조물조물 = 넓게 밀기, 꼬집기 = 좁게 쭉 빼기 */
function grabMove(pt,dl,len,narrow){
  const P=L3.P,G=pt.G,rb=narrow?Math.max(.25,L3.r*.34):Math.max(.4,L3.r*.6),sg2=2*(rb*.45)**2,rb2=rb*rb,f=narrow?1:.85;
  const steps=Math.max(1,Math.ceil(len/(L3.r*.04))),sx=dl[0]/steps,sy=dl[1]/steps,sz=dl[2]/steps;
  for(let st=0;st<steps;st++){
    AN=0;
    for(let i=0;i<L3.n;i++){
      const k=i*3,dx=P[k]-G[0],dy=P[k+1]-G[1],dz=P[k+2]-G[2],d2=dx*dx+dy*dy+dz*dz;
      if(d2<rb2){const w=Math.exp(-d2/sg2)*f;P[k]+=sx*w;P[k+1]+=sy*w;P[k+2]+=sz*w;AF[AN]=i;AW[AN]=w;AN++}
    }
    G[0]+=sx*f;G[1]+=sy*f;G[2]+=sz*f;
    knead(narrow?.2:.16,.008/steps,.1/steps);
  }
  addK(len*.006);ST3.relax=.6;
}
/* 꾸욱 누른 채로 밀기: 손가락 앞 반죽이 미는 방향으로 밀려 쌓이고, 지나간 자리는 고랑 */
function plow(pt,dl,len){
  const r=ray(pt.x,pt.y),h=hit(r.o,r.d);if(!h)return;
  const P=L3.P,sf=.45+.55*soft(),rb=Math.max(.25,L3.r*.36),sg2=2*(rb*.5)**2,rb2=rb*rb*2.4;
  const steps=Math.max(1,Math.ceil(len/(L3.r*.03))),sx=dl[0]/steps,sy=dl[1]/steps,sz=dl[2]/steps,ln=Math.hypot(dl[0],dl[1],dl[2])||1,ux=dl[0]/ln,uy=dl[1]/ln,uz=dl[2]/ln;
  let cx=h[0],cy=h[1],cz=h[2];
  for(let st=0;st<steps;st++){
    AN=0;
    for(let i=0;i<L3.n;i++){
      const k=i*3,dx=P[k]-cx,dy=P[k+1]-cy,dz=P[k+2]-cz,d2=dx*dx+dy*dy+dz*dz;if(d2>rb2)continue;
      const ahead=dx*ux+dy*uy+dz*uz,w=Math.exp(-d2/sg2)*(ahead>-rb*.2?1:.35)*sf;
      P[k]+=sx*w*1.15;P[k+1]+=sy*w*1.15;P[k+2]+=sz*w*1.15;
      if(ahead<0){const g=w*.5*len/steps;P[k]+=r.d[0]*g;P[k+1]+=r.d[1]*g;P[k+2]+=r.d[2]*g}
      AF[AN]=i;AW[AN]=w;AN++;
    }
    cx+=sx;cy+=sy;cz+=sz;
    knead(.12,.006/steps,.12/steps);
  }
  addK(len*.008);ST3.relax=.4;asmr(Math.min(1,.4+len/(L3.r*.05)));
}
function squeeze(a,s){
  const P=L3.P,c=centroid(P);
  for(let i=0;i<P.length;i+=3){const p=(P[i]-c[0])*a[0]+(P[i+1]-c[1])*a[1]+(P[i+2]-c[2])*a[2],m=p*(s-1);P[i]+=a[0]*m;P[i+1]+=a[1]*m;P[i+2]+=a[2]*m}
  AN=L3.n;for(let i=0;i<AN;i++){AF[i]=i;AW[i]=.35}
  knead(.04,.005,.06);addK(Math.abs(s-1)*.08);ST3.relax=.6;
}
/* 동글동글: 한 방향으로 왔다갔다 = 그 방향과 직각으로 길쭉, 빙글빙글 = 동그랗게 */
function rollMove(dx,dy,ml){
  if(ml<.5)return;
  const now=performance.now(),H=ST3.hist;if(H.length&&now-H[H.length-1][3]>600)H.length=0;H.push([dx,dy,ml,now]);let tot=0;for(const h of H)tot+=h[2];while(H.length>2&&tot-H[0][2]>160){tot-=H[0][2];H.shift()}
  let ax=0,ay=0,sl=0;for(const[hx,hy,hl]of H){const a=Math.atan2(hy,hx)*2;ax+=Math.cos(a)*hl;ay+=Math.sin(a)*hl;sl+=hl}
  const coh=sl>0?Math.hypot(ax,ay)/sl:0;
  const c=ST3.cam,fw=nrm([-c.z[0],0,-c.z[2]]);
  const m=nrm([c.x[0]*dx-fw[0]*dy,0,c.x[2]*dx-fw[2]*dy]);
  const sp=Math.min(1,ml/25);
  ST3.roll=[ST3.roll[0]*.6+m[2]*sp*14,0,ST3.roll[2]*.6-m[0]*sp*14];
  if(sl>24&&coh>.55){
    const ph=Math.atan2(ay,ax)/2,sx=Math.cos(ph),sy=Math.sin(ph);
    const D=nrm([c.x[0]*sx-fw[0]*sy,0,c.x[2]*sx-fw[2]*sy]);
    elongate(D,Math.min(.03,ml*.0011*(.35+.65*soft())));ST3.rmode='line';
  }else if(sl>24)ST3.rmode='circle';
}
function elongate(D,e){
  const P=L3.P,c=centroid(P),Lx=D[2],Lz=-D[0],n=L3.n;
  let lmax=0;for(let i=0;i<P.length;i+=3){const pl=Math.abs((P[i]-c[0])*Lx+(P[i+2]-c[2])*Lz);if(pl>lmax)lmax=pl}
  if(lmax>L3.r*6)e*=.1;
  const sD=Math.sqrt(1-e),sL=1/(1-e);
  let ra=0,cnt=0;
  for(let i=0;i<P.length;i+=3){
    const rx=P[i]-c[0],ry=P[i+1]-c[1],rz=P[i+2]-c[2],pd=rx*D[0]+rz*D[2],pl=rx*Lx+rz*Lz;
    P[i]=c[0]+D[0]*pd*sD+Lx*pl*sL;P[i+2]=c[2]+D[2]*pd*sD+Lz*pl*sL;P[i+1]=c[1]+ry*sD;
    if(Math.abs(pl*sL)<lmax*sL*.55){ra+=Math.hypot(pd*sD,ry*sD);cnt++}
  }
  ra/=Math.max(1,cnt);const f=Math.min(.12,e*2.5),lm=lmax*sL;
  for(let i=0;i<P.length;i+=3){
    const rx=P[i]-c[0],ry=P[i+1]-c[1],rz=P[i+2]-c[2],pd=rx*D[0]+rz*D[2],pl=rx*Lx+rz*Lz;
    const t=Math.abs(pl)/(lm||1),cap=t<.6?1:Math.max(0,Math.sqrt(Math.max(0,1-((t-.6)/.4)**2)));
    const want=ra*(t<.6?1:Math.max(.25,cap)),rr0=Math.hypot(pd,ry)||1,k=1+(want/rr0-1)*f;
    P[i]=c[0]+D[0]*pd*k+Lx*pl;P[i+2]=c[2]+D[2]*pd*k+Lz*pl;P[i+1]=c[1]+ry*k;
  }
  AN=n;for(let i=0;i<n;i++){AF[i]=i;AW[i]=1}
  knead(Math.min(.15,e*4),Math.min(.02,e*.6),Math.min(.3,e*8));addK(e*.15);ST3.relax=.6;
}

const RT=new Float32Array(ICO.n*3);
function relax(lam){
  const P=L3.P,ns=ICO.ns,nl=ICO.nl,n=L3.n;
  for(let i=0;i<n;i++){
    const s0=ns[i],e0=ns[i+1],m=e0-s0;let x=0,y=0,z=0;
    for(let q=s0;q<e0;q++){const j=nl[q]*3;x+=P[j];y+=P[j+1];z+=P[j+2]}
    const k=i*3;RT[k]=(x/m-P[k])*lam;RT[k+1]=(y/m-P[k+1])*lam;RT[k+2]=(z/m-P[k+2])*lam;
  }
  for(let i=0;i<n*3;i++)P[i]+=RT[i];
}
/* ---- 매 프레임 ---- */
function rotateLump(ax,ang){
  const P=L3.P,c=centroid(P),k=nrm(ax),cs=Math.cos(ang),sn=Math.sin(ang);
  for(let i=0;i<P.length;i+=3){
    const v=[P[i]-c[0],P[i+1]-c[1],P[i+2]-c[2]],kv=crs(k,v),kd=dot(k,v)*(1-cs);
    P[i]=c[0]+v[0]*cs+kv[0]*sn+k[0]*kd;P[i+1]=c[1]+v[1]*cs+kv[1]*sn+k[1]*kd;P[i+2]=c[2]+v[2]*cs+kv[2]*sn+k[2]*kd;
  }
}
function update3(dt){
  if(!L3)return;
  const P=L3.P,O=L3.O,V=L3.V,n=L3.n,sf=soft(),pt=ST3.ptr;
  // 떨어뜨리기
  if(ST3.offY>0||ST3.vy){
    ST3.vy-=260*dt;ST3.offY+=ST3.vy*dt;
    if(ST3.offY<=0){const sp=-ST3.vy;ST3.offY=0;ST3.vy=sp>25?sp*.16:0;if(sp>12){squash(sp*.002*L3.r);thud(Math.min(1,sp/60))}}
  }
  // 꾸욱 누르기: 그 자리가 파이고 덩어리가 퍼짐
  let holding=false;
  if(pt&&pt.mode==='grab'){
    const mv=pt.mv;pt.mv*=.8;
    if(performance.now()-pt.t0>70&&(mv<.1||ST3.press>.1)){
      const r=ray(pt.x,pt.y),h=hit(r.o,r.d);
      if(h){
        holding=true;
        ST3.press=Math.min(1,ST3.press+dt*1.1);ST3.pv=0;
        // 손가락 자리만 쑥 파이고, 밀려난 반죽은 둘레에 볼록하게
        const rb=Math.max(.22,L3.r*.3),rb2=rb*rb,sg2=2*(rb*.5)**2,ring=rb*2.3,ring2=ring*ring;
        const depth=(.9+1.3*ST3.press)*L3.r*dt*(.35+.65*sf),el=0,cc=L3.c||centroid(P),Nm=L3.Nm;
        const minD=L3.r*.22;AN=0;
        for(let i=0;i<n;i++){
          const k=i*3,dx=P[k]-h[0],dy=P[k+1]-h[1],dz=P[k+2]-h[2],d2=dx*dx+dy*dy+dz*dz;
          if(d2<rb2*2.2){
            const w=Math.exp(-d2/sg2);
            const cx=P[k]-cc[0],cy=P[k+1]-cc[1],cz=P[k+2]-cc[2];
            if(cx*cx+cy*cy+cz*cz>minD*minD){P[k]+=r.d[0]*w*depth;P[k+1]+=r.d[1]*w*depth;P[k+2]+=r.d[2]*w*depth}
            O[k]+=(r.d[0]*w*el-O[k])*.3;O[k+1]+=(r.d[1]*w*el-O[k+1])*.3;O[k+2]+=(r.d[2]*w*el-O[k+2])*.3;
            V[k]*=.5;V[k+1]*=.5;V[k+2]*=.5;AF[AN]=i;AW[AN]=w;AN++;
          }else if(d2<ring2){
            const d=Math.sqrt(d2),t=(d-rb*1.2)/(ring-rb*1.2),b=t>0&&t<1?Math.sin(t*Math.PI):0;
            if(b>0){const nx=Nm[k],ny=Nm[k+1],nz=Nm[k+2],nl=Math.hypot(nx,ny,nz)||1,amt=depth*.42*b;
              P[k]+=nx/nl*amt;P[k+1]+=Math.max(0,ny/nl)*amt+(ny<0?0:0);P[k+2]+=nz/nl*amt;AF[AN]=i;AW[AN]=b*.4;AN++}
          }
        }
        knead(.05,.004,.05);addK(dt*.006);asmr(.2+ST3.press*.35);ST3.relax=.25;
      }else snd('',0);
    }else asmr(Math.min(1,mv*3));
  }else if(pt&&pt.mode==='pull'){asmr(Math.min(1,pt.mv*3));pt.mv*=.8}
  else if(pt&&pt.mode==='pinch'){asmr(Math.min(1,pt.mv*2));pt.mv*=.8}
  else if(!pt||pt.mode==='orbit')snd('',0);
  if(!holding){ST3.press*=Math.exp(-12*dt);ST3.pv=0;if(ST3.press<.001)ST3.press=0}
  // 굴리기 (관성)
  const rl=Math.hypot(ST3.roll[0],ST3.roll[2]);
  if(rl>.02){
    const ang=rl*dt/Math.max(.5,L3.r);rotateLump(ST3.roll,ang);
    AN=n;for(let i=0;i<n;i++){AF[i]=i;AW[i]=1}
    const c=centroid(P);let ra=0;for(let i=0;i<n;i++)ra+=Math.hypot(P[i*3]-c[0],P[i*3+1]-c[1],P[i*3+2]-c[2]);ra/=n;
    const sp=ST3.rmode==='circle'?Math.min(.12,ang*.35*sf):0;
    for(let i=0;i<n;i++){const k=i*3,d=nrm([P[k]-c[0],P[k+1]-c[1],P[k+2]-c[2]]);for(let q=0;q<3;q++)P[k+q]+=(c[q]+d[q]*ra-P[k+q])*sp}
    knead(Math.min(.2,ang*.4),Math.min(.012,ang*.012),Math.min(.3,ang*.5));addK(ang*.004);ST3.relax=.3;
    if(pt&&pt.mode==='roll')asmr(Math.min(1,rl/20));
    const dm=Math.exp(-(pt&&pt.mode==='roll'?5:10)*dt);ST3.roll[0]*=dm;ST3.roll[2]*=dm;
  }else ST3.roll=[0,0,0];
  // 출렁임
  const ks=110+520*L3.k,cd=2.2*Math.sqrt(ks);
  for(let i=0;i<n*3;i++){V[i]+=(-ks*O[i]-cd*V[i])*dt;O[i]+=V[i]*dt}
  // 부피 유지
  const c=centroid(P),vol=volume(P);
  if(vol>0){const s=1+(Math.cbrt(L3.V0/vol)-1)*(pt&&pt.mode!=='orbit'?(holding?.01:.03):0);for(let i=0;i<n*3;i+=3){P[i]=c[0]+(P[i]-c[0])*s;P[i+1]=c[1]+(P[i+1]-c[1])*s;P[i+2]=c[2]+(P[i+2]-c[2])*s}}
  // 바닥에 놓기 + 무게로 바닥 납작
  let my=1e9;for(let i=1;i<n*3;i+=3)if(P[i]<my)my=P[i];
  const off=Math.hypot(c[0],c[2]),pull=off>7?(off-7)/off*Math.min(1,dt*4):0,fh=L3.r*(.07+.1*sf),cx=c[0]*pull,cz=c[2]*pull;L3.c=c;
  for(let i=0;i<n*3;i+=3){P[i]-=cx;P[i+2]-=cz;P[i+1]-=my}
  L3.r=Math.cbrt(3*L3.V0/(4*Math.PI));
  // 표면 정리 (만지는 동안 + 직후): 접힘·찢어짐 방지
  if(ST3.relax>0&&((pt&&pt.mode!=='orbit')||rl>.02)){ST3.relax-=dt;relax(.5);relax(-.53)}else if(!pt)ST3.relax=0;
  // 화면 맞춤: 손을 떼고 있을 때만 천천히
  if(!pt||pt.mode==='orbit'){
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,y1=0;
    for(let i=0;i<n*3;i+=3){const x=P[i],z=P[i+2];if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;if(P[i+1]>y1)y1=P[i+1]}
    const fitT=Math.max(L3.r,Math.hypot(x1-x0,z1-z0)*.5*.85,y1*.5),a=Math.min(1,dt*2.5);
    if(!ST3.fit)ST3.fit=fitT;
    ST3.fit+=(fitT-ST3.fit)*a;ST3.tx+=((x0+x1)/2-ST3.tx)*a;ST3.tz+=((z0+z1)/2-ST3.tz)*a;
  }
  // 그릴 위치 + 법선
  const R=L3.R,Nm=L3.Nm,I=ICO.idx;
  for(let i=0;i<n*3;i++)R[i]=P[i]+O[i];
  for(let i=1;i<n*3;i+=3){R[i]=Math.max(0,R[i]-fh)+ST3.offY}
  Nm.fill(0);
  for(let f=0;f<I.length;f+=3){
    const a=I[f]*3,b=I[f+1]*3,cc=I[f+2]*3;
    const nx=(R[b+1]-R[a+1])*(R[cc+2]-R[a+2])-(R[b+2]-R[a+2])*(R[cc+1]-R[a+1]);
    const ny=(R[b+2]-R[a+2])*(R[cc]-R[a])-(R[b]-R[a])*(R[cc+2]-R[a+2]);
    const nz=(R[b]-R[a])*(R[cc+1]-R[a+1])-(R[b+1]-R[a+1])*(R[cc]-R[a]);
    for(const v of[a,b,cc]){Nm[v]+=nx;Nm[v+1]+=ny;Nm[v+2]+=nz}
  }
}
function squash(imp){
  const P=L3.P,V=L3.V,c=centroid(P),h=L3.r*2;
  for(let i=0;i<P.length;i+=3){const ry=P[i+1]/h;V[i+1]-=imp*60*ry;V[i]+=imp*30*(P[i]-c[0])/L3.r;V[i+2]+=imp*30*(P[i+2]-c[2])/L3.r}
}

/* ---- 소리 (ASMR) ---- */
let CRK=null;
function asmr(v){
  if(!AC||!L3)return;const t=AC.currentTime;
  fl.type='bandpass';fl.Q.value=1.3;fl.frequency.setTargetAtTime(230+v*520,t,.05);
  ng.gain.setTargetAtTime(v>.03?Math.min(.3,.05+.25*v):0,t,.06);
  const rate=v*(1.25-L3.k);if(Math.random()<rate*.55)crackle(.04+.12*v*(1-.6*L3.k));
}
function crackle(g){
  if(!AC)return;
  try{
    if(!CRK){const n=Math.floor(AC.sampleRate*.03);CRK=AC.createBuffer(1,n,AC.sampleRate);const d=CRK.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(n*.1))}
    const s=AC.createBufferSource(),f=AC.createBiquadFilter(),gg=AC.createGain();
    s.buffer=CRK;s.playbackRate.value=.5+Math.random()*1.3;f.type='bandpass';f.frequency.value=900+Math.random()*3200;f.Q.value=1.8;gg.gain.value=g;
    s.connect(f);f.connect(gg);gg.connect(AC.destination);s.start();
  }catch(_){}
}
function tone(f0,f1,dur,g){
  if(!AC)return;
  try{const t=AC.currentTime,o=AC.createOscillator(),gg=AC.createGain();
    o.type='sine';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    gg.gain.setValueAtTime(.0001,t);gg.gain.exponentialRampToValueAtTime(g,t+.012);gg.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(gg);gg.connect(AC.destination);o.start(t);o.stop(t+dur+.02)}catch(_){}
}
const sndPress=v=>{tone(150,85,.09,.12*v);crackle(.05*v)};
const pop=v=>{tone(520+Math.random()*80,170,.075,.18*v);setTimeout(()=>tone(260,140,.06,.07*v),45);crackle(.07*v)};
const thud=v=>{tone(110,45,.22,.45*v);crackle(.08*v)};
const sndSquish=asmr;

/* ---- WebGL ---- */
function initGL(){
  gl=gl3.getContext('webgl',{antialias:true});
  if(!gl){$('#v3').insertAdjacentHTML('beforeend','<div class="nogl">이 기기에서는 3D 화면을 열 수 없어요.</div>');return false}
  const vs=`attribute vec3 aP,aN,aC;uniform mat4 uM;varying vec3 vN,vC,vW;void main(){vN=aN;vC=aC;vW=aP;gl_Position=uM*vec4(aP,1.);}`;
  const fs=`precision highp float;varying vec3 vN,vC,vW;uniform vec3 uL,uE;uniform float uMode,uSpec;uniform vec4 uSh;
  void main(){
    if(uMode>1.5&&uMode<2.5){vec2 q=(vW.xz-uSh.xy)/uSh.zw;float a=1.-smoothstep(.15,1.,length(q));gl_FragColor=vec4(.16,.1,.05,a*.5);return;}
    if(uMode>.5&&uMode<1.5){vec2 lp=vW.xz-vec2(-5.,-7.);float pool=exp(-dot(lp,lp)/240.);
      float g=fract(sin(dot(floor(vW.xz*28.),vec2(12.9898,78.233)))*43758.5453);
      vec3 c=vec3(.97,.95,.91)*(.36+.68*pool)+(g-.5)*.025;c*=mix(1.,.3,smoothstep(12.,45.,length(vW.xz)));gl_FragColor=vec4(c,1.);return;}
    vec3 q=floor(vW*18.);float hs=fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);
    vec3 n=normalize(vN),l=normalize(uL),v=normalize(uE-vW),h=normalize(l+v);
    float wrap=max((dot(n,l)+.3)/1.3,0.),sp=pow(max(dot(n,h),0.),9.)*uSpec;
    float ao=uMode>2.5?1.:mix(.45,1.,smoothstep(0.,.55,vW.y));
    float rim=pow(1.-max(dot(n,v),0.),3.)*.12;
    vec3 col=vC*(.38*ao+.85*wrap*vec3(1.,.95,.86)*mix(.75,1.,ao))+sp*vec3(1.,.96,.9)*ao+rim*vC;
    if(uMode<.5)col*=1.-step(.99,hs)*.2;gl_FragColor=vec4(col,1.);}`;
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){gl=null;return false}
  gl.useProgram(pr);
  const loc=n=>gl.getUniformLocation(pr,n);
  G={pr,aP:gl.getAttribLocation(pr,'aP'),aN:gl.getAttribLocation(pr,'aN'),aC:gl.getAttribLocation(pr,'aC'),
    uM:loc('uM'),uL:loc('uL'),uE:loc('uE'),uMode:loc('uMode'),uSpec:loc('uSpec'),uSh:loc('uSh')};
  const buf=(d,t=gl.ARRAY_BUFFER,u=gl.STATIC_DRAW)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,u);return b};
  G.lp=buf(new Float32Array(ICO.n*3),gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);
  G.ln=buf(new Float32Array(ICO.n*3),gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);
  G.lc=buf(new Float32Array(ICO.n*3),gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);
  G.li=buf(ICO.idx,gl.ELEMENT_ARRAY_BUFFER);
  const S=200,gq=new Float32Array([-S,0,-S,S,0,-S,S,0,S,-S,0,S]),gn=new Float32Array([0,1,0,0,1,0,0,1,0,0,1,0]);
  G.gp=buf(gq);G.gn=buf(gn);G.gc=buf(new Float32Array(12));
  const sq=new Float32Array(gq);for(let i=1;i<12;i+=3)sq[i]=.004;G.sp=buf(sq);
  G.gi=buf(new Uint16Array([0,2,1,0,3,2]),gl.ELEMENT_ARRAY_BUFFER);
  const pm=pencilMesh();G.pp=buf(pm.p);G.pn=buf(pm.n);G.pc=buf(pm.c);G.pcount=pm.p.length/3;
  return true;
}
function pencilMesh(){
  const p=[],nn=[],c=[];
  const segs=[[0,.9,0,.13,[.22,.22,.25]],[.9,2.7,.13,.38,[.88,.74,.56]],[2.7,15.6,.38,.38,[.96,.74,.16]],[15.6,16.4,.4,.4,[.75,.76,.78]],[16.4,17.1,.36,.36,[.93,.6,.66]]];
  const ring=(x,r,a)=>[x,r*Math.sin(a),r*Math.cos(a)];
  const tri=(a,b,d,col)=>{const nm=nrm(crs(sub(b,a),sub(d,a)));for(const v of[a,b,d]){p.push(...v);nn.push(...nm);c.push(...col)}};
  for(const[x0,x1,r0,r1,col]of segs)for(let k=0;k<6;k++){
    const a0=k*Math.PI/3+Math.PI/6,a1=a0+Math.PI/3;
    const A=ring(x0,r0,a0),B=ring(x0,r0,a1),Cc=ring(x1,r1,a1),D=ring(x1,r1,a0);
    const shade=k%2?.92:1,cl=col.map(v=>v*shade);
    if(r0>0)tri(A,Cc,B,cl);tri(A,D,Cc,cl);
  }
  for(let k=0;k<6;k++){const a0=k*Math.PI/3+Math.PI/6,a1=a0+Math.PI/3;tri([17.1,0,0],ring(17.1,.36,a0),ring(17.1,.36,a1),[.86,.52,.58])}
  const rot=-.35,cr=Math.cos(rot),sr=Math.sin(rot),out=new Float32Array(p.length),on=new Float32Array(nn.length);
  for(let i=0;i<p.length;i+=3){
    const x=p[i]-8.5,y=p[i+1]+.33,z=p[i+2];
    out[i]=x*cr-z*sr-2.5;out[i+1]=y;out[i+2]=x*sr+z*cr-7;
    const nx=nn[i],nz=nn[i+2];on[i]=nx*cr-nz*sr;on[i+1]=nn[i+1];on[i+2]=nx*sr+nz*cr;
  }
  return{p:out,n:on,c:new Float32Array(c)};
}
function bindDraw(pb,nb,cb){
  gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.enableVertexAttribArray(G.aP);gl.vertexAttribPointer(G.aP,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,nb);gl.enableVertexAttribArray(G.aN);gl.vertexAttribPointer(G.aN,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,cb);gl.enableVertexAttribArray(G.aC);gl.vertexAttribPointer(G.aC,3,gl.FLOAT,false,0,0);
}
const LIGHT=[-.5,1,-.4];
function render3(){
  if(!gl||!L3)return;
  camera();const c=ST3.cam;
  gl.viewport(0,0,gl3.width,gl3.height);gl.clearColor(.16,.1,.06,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  gl.uniformMatrix4fv(G.uM,false,c.M);gl.uniform3fv(G.uL,LIGHT);gl.uniform3fv(G.uE,c.eye);
  // 종이
  gl.uniform1f(G.uMode,1);bindDraw(G.gp,G.gn,G.gc);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,G.gi);gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0);
  // 그림자
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.uniform1f(G.uMode,2);bindDraw(G.sp,G.gn,G.gc);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,G.gi);
  const R=L3.R;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,y1=0;
  for(let i=0;i<R.length;i+=3){if(R[i]<x0)x0=R[i];if(R[i]>x1)x1=R[i];if(R[i+2]<z0)z0=R[i+2];if(R[i+2]>z1)z1=R[i+2];if(R[i+1]>y1)y1=R[i+1]}
  const hy=y1*.3,lift=1+ST3.offY*.25/L3.r;
  gl.uniform4f(G.uSh,(x0+x1)/2+hy*.45,(z0+z1)/2+hy*.35,(x1-x0)*.62*lift+hy*.3,(z1-z0)*.62*lift+hy*.25);
  gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0);
  gl.uniform4f(G.uSh,-2.5+.25,-7+.25,8.6,.75);gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0);
  gl.depthMask(true);gl.disable(gl.BLEND);
  // 연필
  gl.uniform1f(G.uMode,3);gl.uniform1f(G.uSpec,.35);bindDraw(G.pp,G.pn,G.pc);gl.drawArrays(gl.TRIANGLES,0,G.pcount);
  // 덩어리
  gl.uniform1f(G.uMode,0);gl.uniform1f(G.uSpec,.06+.12*L3.k);
  gl.bindBuffer(gl.ARRAY_BUFFER,G.lp);gl.bufferSubData(gl.ARRAY_BUFFER,0,L3.R);
  gl.bindBuffer(gl.ARRAY_BUFFER,G.ln);gl.bufferSubData(gl.ARRAY_BUFFER,0,L3.Nm);
  gl.bindBuffer(gl.ARRAY_BUFFER,G.lc);gl.bufferSubData(gl.ARRAY_BUFFER,0,L3.C);
  bindDraw(G.lp,G.ln,G.lc);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,G.li);gl.drawElements(gl.TRIANGLES,ICO.idx.length,gl.UNSIGNED_SHORT,0);
}

/* ---- 화면 전환 ---- */
function resize3(){
  W3=innerWidth;H3=innerHeight;D3=Math.min(2,devicePixelRatio||1);
  gl3.width=Math.round(W3*D3);gl3.height=Math.round(H3*D3)
}
const FEEL=[[.12,'푸석푸석'],[.4,'말랑말랑'],[.75,'쫀득쫀득'],[2,'단단']];
function ui3(){
  if(!L3)return;
  $('#feel').textContent=FEEL.find(f=>L3.k<f[0])[1];
  $('#meter').style.width=Math.round(L3.k*100)+'%';
  $('#cnt3').textContent=`지우개 똥 ${L3.N}알`;
  $('#hint3').classList.toggle('off',hint3n>=4);
}
function stickyCount(){let s=0;for(const p of P)if(p.st)s++;return s}
function liftUI(){
  const b=$('#lift'),s=stickyCount();
  b.style.bottom=(H-botY+12)+'px';
  if(L3){b.hidden=false;b.textContent=s>=10?`합쳐서 조물조물 (+${s}알)`:`내 지우개 똥 (${L3.N}알)`}
  else if(s>=15){b.hidden=false;b.textContent=`집어서 조물조물 (${s}알)`}
  else b.hidden=true;
}
function enter3(){
  const take=[];for(let i=P.length-1;i>=0;i--)if(P[i].st){take.push(P[i]);P.splice(i,1)}
  stuck=0;
  if(!gl&&!initGL()&&!gl){}
  resize3();
  if(take.length){
    if(!L3){L3=createLump(take);ST3.offY=L3.r*2.6;ST3.vy=0;ST3.fit=L3.r}
    else{growLump(take);ST3.offY=L3.r*.6;ST3.vy=0}
  }
  open3();
}
function open3(){
  if(!gl)initGL();resize3();
  mode3=true;ptr=null;snd('',0);
  const v=$('#v3');v.hidden=false;requestAnimationFrame(()=>v.classList.add('on'));dirty=true;
}
function leave3(){
  mode3=false;dirty=true;ST3.ptr=null;snd('',0);const v=$('#v3');v.classList.remove('on');setTimeout(()=>{if(!mode3)v.hidden=true},350);
}
$('#lift').addEventListener('click',()=>{audio();enter3()});
$('#back').addEventListener('click',leave3);
addEventListener('resize',()=>{if(mode3)resize3()});

addEventListener("resize",resize);
/* ---------- 자동 저장 ---------- */
const SKEY='eraser-crumb-save-v1';let dirty=false,inkDirty=true,inkURL='',saveT=0;
const enc=f=>{const u=new Uint8Array(f.buffer,f.byteOffset,f.byteLength);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
const dec=str=>{const b=atob(str),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Float32Array(u.buffer)};
function save(){
  try{
    if(inkDirty){inkURL=gr.toDataURL('image/png');inkDirty=false}
    const d={v:1,pw:paper.w,GW,GH,img:inkURL,grid:enc(grid),ink,stage,eIdx,mode3,
      P:P.map(p=>[+(p.x-paper.x).toFixed(1),+(p.y-paper.y).toFixed(1),+p.a.toFixed(2),+p.l.toFixed(2),p.col.map(v=>v|0),p.tg.map(v=>v|0),p.st?1:0,+(p.w||1.8).toFixed(2),+(p.b||0).toFixed(2)]),
      L:L3?{N:L3.N,k:L3.k,V0:L3.V0,P:enc(L3.P),C:enc(L3.C),T:enc(L3.TG)}:null,cam:[ST3.az,ST3.el]};
    localStorage.setItem(SKEY,JSON.stringify(d));dirty=false;
  }catch(e){}
}
function restore(){
  let d;try{d=JSON.parse(localStorage.getItem(SKEY)||'null')}catch(e){return}
  if(!d||d.v!==1)return;
  try{
    const k=paper.w/d.pw;
    if(d.grid){const og=dec(d.grid);for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)grid[j*GW+i]=og[Math.min(d.GH-1,Math.floor(j*d.GH/GH))*d.GW+Math.min(d.GW-1,Math.floor(i*d.GW/GW))]||0}
    if(d.img){const im=new Image();im.onload=()=>{gctx.drawImage(im,0,0,paper.w,paper.h);inkURL=d.img;inkDirty=false};im.src=d.img}
    ink=d.ink||0;stage=d.stage||0;
    if(typeof d.eIdx==='number'){eIdx=d.eIdx;document.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',+c.dataset.i===eIdx))}
    for(const[x,y,a,l0,col,tg,st,w0,b0]of d.P||[]){const px=paper.x+x*k,py=paper.y+y*k,sh=crumbShape();const p={x:px,y:py,px,py,a,l:w0?l0:sh.l,w:w0||sh.w,b:b0??sh.b,col,tg,st:!!st,k:false,near:false,touch:false,dirty:true};setCs(p);P.push(p);if(st)stuck++}
    if(d.L){
      const n=ICO.n,L={n,N:d.L.N,k:d.L.k,V0:d.L.V0,r:1,P:dec(d.L.P),O:new Float32Array(n*3),V:new Float32Array(n*3),C:dec(d.L.C),TG:dec(d.L.T),R:new Float32Array(n*3),Nm:new Float32Array(n*3)};
      if(L.P.length===n*3){L.r=Math.cbrt(3*L.V0/(4*Math.PI));L3=L;ST3.fit=0;if(d.cam){ST3.az=d.cam[0];ST3.el=d.cam[1]}if(d.mode3)open3()}
    }
  }catch(e){}
}
function markDirty(){dirty=true}
for(const el of[cv,gl3])el.addEventListener('pointerup',markDirty);
cv.addEventListener('pointermove',()=>{if(ptr&&ptr.mode!=='push'&&ptr.mode!=='grab')inkDirty=true});
['newp','clr'].forEach(id=>$('#'+id).addEventListener('click',()=>{inkDirty=true;dirty=true}));
document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
addEventListener('pagehide',save);
setInterval(()=>{if(dirty)save()},4000);

/* ---------- 전체 화면 ---------- */
const docEl=document.documentElement;
const canFS=!!(docEl.requestFullscreen||docEl.webkitRequestFullscreen)&&(document.fullscreenEnabled||document.webkitFullscreenEnabled);
const isFS=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
function fsHelp(){
  const ua=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1),inapp=/KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER|DaumApps/i.test(ua);
  let h;
  if(inapp)h='<p>지금은 앱 안의 브라우저라 전체 화면이 안 돼요.</p><ol><li>오른쪽 위(또는 아래) <b style="display:inline;font:inherit">⋯</b> 메뉴</li><li>"다른 브라우저로 열기"(Safari·Chrome)</li><li>'+(ios?'공유 버튼 → "홈 화면에 추가"':'메뉴 → "홈 화면에 추가"')+'</li></ol><p>홈 화면 아이콘으로 열면 주소창 없이 꽉 찬 화면이 되고, 옆으로 밀어도 안 나가져요.</p>';
  else if(ios)h='<p>아이폰은 이렇게 하면 전체 화면이 돼요.</p><ol><li>아래쪽 공유 버튼</li><li>"홈 화면에 추가"</li><li>홈 화면의 "지우개 똥" 아이콘으로 열기</li></ol><p>주소창 없이 꽉 찬 화면이 되고, 옆으로 밀어도 안 나가져요.</p>';
  else h='<p>이 브라우저에서는 전체 화면을 켤 수 없어요. 메뉴의 "홈 화면에 추가"로 앱처럼 열어 보세요.</p>';
  $('#fsmsg').innerHTML=h;$('#fsh').hidden=false;
}
async function toggleFS(){
  try{
    if(isFS()){await (document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
    if(!canFS)throw 0;
    const r=(docEl.requestFullscreen||docEl.webkitRequestFullscreen).call(docEl,{navigationUI:'hide'});if(r&&r.then)await r;
  }catch(e){fsHelp()}
}
document.querySelectorAll('.fsb').forEach(b=>b.addEventListener('click',toggleFS));
$('#fsok').addEventListener('click',()=>{$('#fsh').hidden=true});
['fullscreenchange','webkitfullscreenchange'].forEach(ev=>document.addEventListener(ev,()=>setTimeout(()=>{resize();if(mode3)resize3()},120)));

resize();restore();ui();
requestAnimationFrame(loop);
}
