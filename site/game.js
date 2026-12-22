'use strict';
(()=>{
if(typeof rivieraTextures==='undefined')return;
const files=rivieraTextures,routes={"en":"/riviera-rush/","fr":"/riviera-rush/fr/"},titles=["Riviera Rush · Coastal car race","Riviera Rush · Course automobile sur la côte"],alts=["Three cars ahead of the red supercar on the starting grid at sunset.","Trois adversaires devant la voiture rouge sur la grille de départ au coucher du soleil."];
// Rounded corners keep the map, steering forces, signs and racing line in sync.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mod=(x,m)=>(x%m+m)%m;
const L=1440, LAPS=3, FINISH=LAPS*L, MAX=212/3.6;
const turns=[], path=[];
function makeCircuit(){
  const points=[[0,0,0],[292,0,92],[385,-164,66],[254,-320,90],[114,-205,65],[-24,-331,71],[-234,-233,79],[-134,-128,55],[-192,0,64],[0,0,0]];
  let s=0,x=0,y=0,a=0;
  for(let i=1;i<points.length;i++){
    const [u,v,r]=points[i],next=points[i+1];
    const straight=Math.hypot(u-x,v-y)-r;
    path.push({x,y,a,s,len:straight,k:0});
    x+=straight*Math.cos(a);y+=straight*Math.sin(a);s+=straight;
    if(!next)break;
    const b=Math.atan2(next[1]-v,next[0]-u);
    const angle=mod(b-a+Math.PI,2*Math.PI)-Math.PI;
    const radius=r/Math.tan(angle/2),len=radius*angle;
    path.push({x,y,a,s,len,k:1/radius});
    const goal=[180,155,170,175,185,145,170,150][i-1];
    const force=(150/[160,135,148,155,164,125,150,128][i-1])**2;
    turns.push({start:s,end:s+len,dir:Math.sign(angle),goal,force});
    x=u+r*Math.cos(b);y=v+r*Math.sin(b);s+=len;a=b;
  }
  const scale=L/s;
  for(const p of path){p.s*=scale;p.len*=scale;p.k/=scale;p.x*=scale;p.y*=scale}
  for(const t of turns){t.start*=scale;t.end*=scale}
}
makeCircuit();
function pointAt(d){
  const s=mod(d,L);
  let i=path.length-1;
  while(i && path[i].s>s)i--;
  const {x,y,a,k,s:start}=path[i],z=s-start;
  return k ? [x+(Math.sin(a+k*z)-Math.sin(a))/k,y-(Math.cos(a+k*z)-Math.cos(a))/k] : [x+Math.cos(a)*z,y+Math.sin(a)*z];
}
function bend(d){
  const s=mod(d,L);
  for(const t of turns)if(s>t.start&&s<t.end)
    return t.dir*clamp(Math.min(s-t.start,t.end-s)/21,0,1)*t.force;
  return 0;
}
function corner(d){
  const s=mod(d,L);
  let t=turns.find(t=>t.end>s);
  return t?{...t,ahead:t.start-s}:{...turns[0],ahead:turns[0].start+L-s};
}
function newRace(){
  return {mode:'ready',x:0,v:0,vx:0,d:0,time:0,lap:1,off:false,dirty:false,crash:0,skid:0,
    flash:0,effect:'',toast:0,toastKey:'',toastVal:0,points:0,rank:4,turn:0,
    countdown:0,braking:false,splits:[],rivals:[
      {paint:'blue',d:12,x:-.57,line:-.55,v:0,top:44.7,seed:1},
      {paint:'lime',d:20,x:.57,line:.55,v:0,top:47.6,seed:2},
      {paint:'white',d:29,x:-.12,line:0,v:0,top:50.3,seed:3}
    ]};
}
function toast(r,key,duration,val=0){r.toast=duration;r.toastKey=key;r.toastVal=val}
function impact(r,kind,side){
  r.crash=1.05;r.flash=.39;r.effect=kind;r.dirty=true;
  r.v*=kind==='rail'?.48:.56;
  r.vx=side*1.18;r.x+=side*.08;
  toast(r,kind,1.18);
}
function drive(r,keys,dt){
  r.crash=Math.max(0,r.crash-dt);r.flash=Math.max(0,r.flash-dt);r.toast=Math.max(0,r.toast-dt);
  const steer=Number(keys.right)-Number(keys.left);
  const prevD=r.d,prevRank=r.rank;
  const curve=bend(r.d);
  const v=r.v/MAX;
  r.braking=keys.brake;
  r.v=clamp(r.v+dt*(keys.brake?-31:keys.gas?18-12*v:-5.5),0,MAX);
  if(r.off)r.v=Math.max(0,r.v-dt*(r.v>18?45:9));
  // More speed adds outward drift, steering lag and less available lateral grip.
  const grip=1.62-.54*v*v+(keys.brake?.24:0);
  const target=steer*grip*Math.min(1,r.v*.13) - curve*(1.31+v**4)*v*v*(keys.brake?.7:1);
  r.vx+=(target-r.vx)*Math.min(1,dt*(r.off?7:keys.brake?14:14-7.5*v*v));
  r.x+=r.vx*dt;
  r.turn+=(steer*Math.min(1,r.v*.16)-r.turn)*Math.min(1,dt*13);
  r.skid=Math.abs(curve)*v*v>.88&&!keys.brake&&Math.abs(steer)>.1?1:Math.max(0,r.skid-dt*4);
  if(Math.abs(r.x)>1.32){
    const side=-Math.sign(r.x);r.x=-side*1.32;
    if(!r.crash)impact(r,'rail',side);
    else r.vx=side*.5;
  }
  const wasOff=r.off;
  r.off=Math.abs(r.x)>1;
  if(r.off)r.dirty=true;
  if(wasOff&&!r.off&&!r.crash)toast(r,'back',.85);
  r.d+=r.v*dt;
  r.time+=dt;
  for(const rival of r.rivals){
    if(rival.finishedAt!=null)continue;
    const k=bend(rival.d+24);
    // Rivals push harder when chasing. They still brake for turns and share the player's speed limit.
    const chase=clamp((r.d-rival.d-8)/62,0,1)*rival.seed*2.35;
    const pace=rival.top+chase+Math.min(2,Math.floor(rival.d/L))*.58-(Math.abs(k)*8.9)+Math.sin(rival.d*.017+rival.seed)*1.15;
    rival.v=clamp(rival.v+clamp(pace-rival.v,-18*dt,(14-rival.v*.145)*dt),0,MAX);
    let line=rival.line+.090*Math.sin(rival.d*.023+rival.seed)+.083*k;
    const oldGap=rival.d-prevD;
    if(oldGap<1 && oldGap>-24 && Math.abs(line-r.x)<.47){
      const side=Math.abs(r.x)>.46?-Math.sign(r.x):Math.sign(rival.x-r.x)||1;
      line=clamp(r.x+side*.49,-.8,.8);
    }
    rival.x+=(line-rival.x)*dt*3.2;
    rival.d+=rival.v*dt;
    if(rival.d>=FINISH){
      rival.finishedAt=r.time-(rival.d-FINISH)/rival.v;
      rival.d=FINISH;
      continue;
    }
    const gap=rival.d-r.d;
    if(!r.crash&&oldGap>=0&&gap<3.25&&gap>0&&Math.abs(r.x-rival.x)<.355&&r.v>rival.v-1){
      impact(r,'hit',r.x>rival.x?1:-1);
    }
  }
  r.rank=1+r.rivals.filter(o=>o.finishedAt!=null||o.d>r.d).length;
  if(prevRank>r.rank&&!r.crash&&!r.off)toast(r,r.rank===1?'lead':'pass',1.05,r.rank);
  if(r.d>=r.lap*L){
    const now=r.time-(r.d-r.lap*L)/Math.max(.001,r.v);
    const prev=r.splits.at(-1)?.end||0;
    const lap={time:now-prev,end:now,clean:!r.dirty,score:r.dirty?1000:1500};
    r.splits.push(lap);r.points+=lap.score;
    if(r.lap===LAPS){
      r.d=FINISH;r.time=now;r.mode='finish';r.toast=0;
      r.rank=1+r.rivals.filter(o=>o.finishedAt!=null&&o.finishedAt<=now).length;
      if(r.rank===1)r.points+=1000;
    }else{
      r.lap++;r.dirty=r.off;toast(r,lap.clean?'clean':'lap',2.1,lap.score);
    }
  }
}

// One repeat is a ten metre square. Cache the result, including the rubber
// and repairs, so the road needs no noise synthesis while driving.
function makePaving() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', {alpha:false});
  const pixels = ctx.createImageData(size,size);
  const rgb = pixels.data, angle = 2*Math.PI/size;
  let seed = 473195;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }

  // The interpolation lattice wraps vertically even on the coarsest layers.
  // Power-of-two spacing also lets us add elongated paving and rubber streaks.
  function noise(field,sx,sy,strength) {
    const cols = size/sx, count = cols*(size/sy);
    const grid = new Float32Array(count);
    for(let i=0; i<count; i++) grid[i] = (random()*2-1)*strength;
    for(let y=0,i=0; y<size; y++) {
      const row = (y/sy|0)*cols, next = (row+cols)&(count-1);
      const v = (y&(sy-1))/sy, t = v*v*(3-2*v);
      let left = grid[row] * (1-t) + grid[next]*t;
      for(let col=0; col<cols; col++) {
        const n = (col+1)&(cols-1);
        const right = grid[row+n]*(1-t) + grid[next+n]*t;
        for(let x=0; x<sx; x++) {
          const s = x/sx;
          field[i++] += left + (right-left)*s*s*(3-2*s);
        }
        left = right;
      }
    }
  }
  const tone = new Float32Array(size*size);
  const mix = new Float32Array(size*size);
  noise(mix,128,128,1);
  noise(mix,32,32,.52);
  noise(mix,8,8,.27);
  noise(mix,2,2,.14);
  noise(tone,128,256,5);
  noise(tone,16,128,3.8);
  noise(tone,4,64,2.4);
  noise(tone,1,32,1.9);
  noise(tone,32,32,4.1);
  noise(tone,8,8,4);
  noise(tone,2,2,9.5);

  // Broad, overlapping tire paths with a few more recent tread passes.
  const wear = new Float32Array(size);
  for(let x=0; x<size; x++) {
    const edge = Math.max(0,1-Math.min(x,size-1-x)/88);
    let value = 3 + edge*edge*9;
    for(const center of [144,298,426,590,711,880]) {
      const u = (x-center)/47;
      value -= 6.4*Math.exp(-u*u);
    }
    wear[x] = value + (random()-.5)*1.8;
  }
  const tracks = [];
  for(const center of [209,510,534,796]) {
    const offset = random()*angle*size;
    const depth = 2 + random()*6;
    for(const side of [-1,1]) {
      const bands = [];
      for(let j=-27; j<=27; j++) {
        const rib = .55 + random()*.45 - (j%6===0 ? .28 : 0);
        bands.push(depth*rib*Math.exp(-j*j/160));
      }
      tracks.push({x:center+side*81,offset,bands});
    }
  }
  for(let y=0; y<size; y++) {
    for(const {x,offset,bands} of tracks) {
      const a = angle*y+offset;
      const at = x+11*Math.sin(a)+1.5*Math.sin(2*a+.6)-27;
      const strength = .73+.34*Math.cos(a+1.8)+.16*Math.sin(3*a);
      const index = y*size + Math.floor(at), f = at - Math.floor(at);
      for(let j=0; j<bands.length; j++) {
        tone[index+j] -= bands[j]*strength*(1-f);
        tone[index+j+1] -= bands[j]*strength*f;
      }
    }
  }

  // Stone flecks pick up light on the upper face and occlude the binder
  // just behind them. Vary density and tint with the aggregate mix.
  for(let i=0; i<tone.length; i++) {
    const m = mix[i];
    const patch = m < -.64 ? -4 : m > .61 ? 3 : 0;
    const fleck = random();
    const chip = fleck > .89 ? (fleck-.89)*345 : fleck < .09 ? (fleck-.09)*210 : 0;
    const grain = (random()+random()-1)*28 + chip;
    if(chip>5) {
      tone[(i+size)&(tone.length-1)] -= chip*.39;
      if((i&(size-1))!==size-1) tone[i+1] += chip*.25;
    }
    const value = 83 + wear[i&(size-1)] + tone[i] + patch + m*4 + grain*(1+m*.09);
    const warmth = m*1.5 + (random()-.5)*5 + chip*.08;
    rgb[i*4] = value + warmth;
    rgb[i*4+1] = value;
    rgb[i*4+2] = value + 7 - warmth;
    rgb[i*4+3] = 255;
  }
  ctx.putImageData(pixels,0,0);

  // Short fissures with hairline offshoots and crumbly, sunlit edges.
  ctx.lineJoin = ctx.lineCap = 'round';
  function split(x,y,u,v,width) {
    const path = new Path2D();
    path.moveTo(x,y);
    function fracture(a,b,c,d) {
      if(Math.abs(c-a)+Math.abs(d-b)<3) {path.lineTo(c,d); return;}
      const r = (random()-.5)*.37;
      const mx = (a+c)*.5 + (d-b)*r, my = (b+d)*.5 - (c-a)*r;
      fracture(a,b,mx,my);
      fracture(mx,my,c,d);
    }
    fracture(x,y,u,v);
    ctx.lineWidth = width*3;
    ctx.strokeStyle = 'rgba(27,25,32,.11)';
    ctx.stroke(path);
    ctx.translate(0,1);
    ctx.lineWidth = width*.7;
    ctx.strokeStyle = 'rgba(231,222,206,.19)';
    ctx.stroke(path);
    ctx.translate(0,-1);
    ctx.lineWidth = width;
    ctx.strokeStyle = 'rgba(12,10,15,.55)';
    ctx.stroke(path);
  }
  split(0,453,114,416,1.5);
  split(114,416,208,454,.96);
  split(114,416,151,374,.6);
  split(208,454,261,443,.5);
  split(1024,717,968,779,1.1);
  split(968,779,903,765,1);
  split(968,779,949,804,.51);
  split(873,173,783,141,.92);
  split(783,141,742,156,.56);
  split(527,599,488,683,.66);
  split(488,683,498,739,.49);
  return canvas;
}

const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const TAU=Math.PI*2;
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function roadSurface(){
  const asphalt=makePaving();
  const out=surface(1536,1024),c=out.getContext('2d');
  c.fillStyle=c.createPattern(asphalt,'repeat');c.fillRect(0,0,1536,1024);
  c.fillStyle='#b28d5bac';c.fillRect(0,0,256,1024);c.fillRect(1280,0,256,1024);
  for(let x of [264,1258,594,930]){
    c.fillStyle='#fffbe6e0';c.fillRect(x,0,x===264||x===1258?14:9,x===264||x===1258?1024:410);
  }
  for(let side of [-1,1]){
    c.save();c.translate(768,0);c.scale(side,1);
    for(let y=0;y<1024;y+=256){
      c.fillStyle=y%512?'#f8f5e3eb':'#c3271af0';c.fillRect(512,y,56,256);
      c.fillStyle='#110e272e';c.fillRect(546,y,6,256);c.fillRect(512,y,56,3);
      c.fillStyle='#fff9db85';c.fillRect(513,y,5,256);
    }
    const shadow=c.createLinearGradient(442,0,772,0);
    shadow.addColorStop(0,'#10152200');shadow.addColorStop(.69,'#080b1b33');shadow.addColorStop(1,'#060615b6');
    c.fillStyle=shadow;c.fillRect(442,0,330,1024);
    c.restore();
  }
  // Mottled paint and gravel integrated into the road material.
  const image=c.getImageData(0,0,out.width,out.height),data=image.data;
  let rnd=2937;
  for(let j=0;j<data.length;j+=4){
    rnd=Math.imul(1664525,rnd)+1013904223|0;
    const x=j/4%1536,noise=(rnd/2147483648)*(x<200||x>1336?39:data[j]>146?22:3);
    data[j]+=noise;data[j+1]+=noise;data[j+2]+=noise;
  }
  c.putImageData(image,0,0);
  return [out,...[512,256,128,64,32].map(n=>{const s=surface(n*1.5,n);s.getContext('2d').drawImage(out,0,0,n*1.5,n);return s})];
}
// A continuous cylindrical view of the coast and the inland side of the circuit.
function panorama(images){
  const tile=images.riviera.width,h=images.riviera.height;
  const stride=Math.round(tile*.85),overlap=tile-stride,out=surface(stride*2+tile,h);
  const ctx=out.getContext('2d'),layer=surface(tile,h),c=layer.getContext('2d');
  ctx.drawImage(images.riviera,0,0);
  for(const [i,image] of [[1,images.valley],[2,images.riviera]]){
    c.globalCompositeOperation='source-over';c.clearRect(0,0,tile,h);c.drawImage(image,0,0,tile,h);
    // Blend only open sky. The ridges occlude the more distant sea at their base.
    const edge=surface(overlap,h),mask=edge.getContext('2d');
    for(let x=0;x<overlap;x++){
      const t=x/overlap,cliff=i===1?128:42;
      const rock=cliff+(h+40-cliff)*clamp((.91-t)/(i===1?.6:.76),0,1)**1.25+
        16*Math.sin(.082*x)+12*Math.cos(.039*x)+5*Math.sin(.26*x)+5*Math.cos(x);
      const grad=mask.createLinearGradient(0,0,0,cliff*.65);
      grad.addColorStop(0,'rgba(0,0,0,'+clamp(t*1.22,0,1)+')');
      grad.addColorStop(1,'rgba(0,0,0,'+clamp((t-.82)*6,0,1)+')');
      mask.fillStyle=grad;mask.fillRect(x,0,1,h);
      mask.fillStyle='#000';mask.fillRect(x,rock,1,h-rock);
    }
    c.save();c.beginPath();c.rect(0,0,overlap,h);c.clip();
    c.globalCompositeOperation='destination-in';c.drawImage(edge,0,0);c.restore();
    ctx.drawImage(layer,stride*i,0);
    // Place the brows of the two closest headlands in front of the shoreline.
    const seam=stride*i;
    ctx.drawImage(images.flora,573,0,681,749,seam+87,cliffTop(i),383,412);
    ctx.drawImage(images.flora,573,0,681,749,seam-8,230,356,388);
    ctx.drawImage(images.flora,0,785,625,468,seam-45,379,533,397);
  }
  function cliffTop(i){return i===1?118:70}
  return {out,tile,stride};
}
async function renderer(){
  const images={};
  await Promise.all(Object.entries(files).map(async ([key,src])=>{const img=new Image();img.src=src;await img.decode();images[key]=img}));
  const art={
    palm:['flora',40,0,531,777],pine:['flora',573,0,681,749],rock:['flora',0,785,625,468],bush:['flora',631,768,623,485],
    blue:['rivals',140,0,628,423],white:['rivals',998,0,650,429],lime:['rivals',129,445,659,431],gold:['rivals',993,444,677,430],
    red:['gt',120,10,781,452],left:['gt',69,521,880,457],right:['gt',74,1029,878,463]
  };
  const textures=roadSurface(),canvas=$('scene'),c=canvas.getContext('2d',{alpha:false});
  const {out:bg,tile,stride}=panorama(images);
  const objects=[];
  for(let i=0;i<72;i++){
    const s=20*i;
    if(i%3!==2)objects.push([s+7,-1.85,'rock',.94+(i%4)*.16]);
    objects.push([s+15,-1.7,'bush',.64+(i%3)*.15]);
    if(i%4===2||i%4===3)objects.push([s+8,1.83,'rock',1.13]);
    if(i%3===0||i%3===1)objects.push([s+8,-1.96,i%3===0?'palm':'pine',i%3===0?1.13:1.62]);
    if(i%4===0||i%7===0)objects.push([s+9,2.18,'palm',1.14]);
    if(i%5===2)objects.push([s+17,1.7,'bush',.9]);
    if(i%7===4)objects.push([s+11,2.3,'pine',1.45]);
  }
  for(const t of turns){
    for(let d=t.start;d<t.end;d+=24)objects.push([d,-1.56*t.dir,'arrow',t.dir]);
  }
  for(let side of [-1,1])for(let z of [14,24,34])objects.push([z,side*1.61,'flag',1]);
  let W,H,half,fy,hz,base,zoom;
  const shifts=new Float32Array(401),slope=new Float32Array(401);
  function drawSprite(img,x,y,w,flip=false,height=0){
    const [key,sx,sy,sw,sh]=art[img],h=height||w*sh/sw;
    if(x+w/2<0||x-w/2>W||y-h>H)return;
    if(flip){c.save();c.translate(x,0);c.scale(-1,1);x=0}
    c.drawImage(images[key],sx,sy,sw,sh,x-w/2,y-h,w,h);
    if(flip)c.restore();
  }
  function glow(x,y,w,h,inner,outer='rgba(255,60,0,0)'){
    c.save();c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,inner);g.addColorStop(1,outer);
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  function polygon(coords,color){
    c.fillStyle=color;c.beginPath();c.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
    c.closePath();c.fill();
  }
  function quad(a,b,left,right,color){
    polygon([a.x+left*a.w,a.y,a.x+right*a.w,a.y,b.x+right*b.w,b.y,b.x+left*b.w,b.y],color);
  }
  function sign(x,y,w,dir,type){
    c.save();c.translate(x,y);c.scale(w*dir,w);
    if(type==='arrow'){
      c.fillStyle='#433f38';c.fillRect(-.013,-.43,.026,.45);c.fillStyle='#dad4bf';c.fillRect(-.014,-.43,.009,.45);
      c.fillStyle='#241f1e';c.fillRect(-.225,-.53,.45,.282);
      c.fillStyle='#ffbf33';c.fillRect(-.217,-.522,.434,.262);
      for(const u of [-.19,-.008])polygon([u,-.51,u+.097,-.51,u+.19,-.39,u+.097,-.271,u,-.271,u+.096,-.39],'#0b111e');
    }else{
      const pole=c.createLinearGradient(-.01,0,.01,0);
      ['#261f1b','#ffdfae','#988576','#403733'].forEach((col,i)=>pole.addColorStop(i/3,col));
      c.fillStyle=pole;c.fillRect(-.009,-.899,.018,.92);
      for(let col=0;col<30;col++){
        const x=.005*col,t=col/30,fold=.38*Math.sin(t*9)+.14*Math.cos(t*5);
        const top=-.887+(.032*fold-.016)*t+.043*t**5;
        c.fillStyle='#112339';c.fillRect(x,top,.006,.666);
        c.fillStyle='#ffb23c';c.fillRect(x,top,.006,.078);c.fillRect(x,top+.084,.006,.009);
        for(let j=0;j<6;j++){
          c.fillStyle=(j+Math.floor(col/6))%2?'#101726':'#fff4d8';
          c.fillRect(x,top+.422+j*.03,.006,.031);
        }
        c.fillStyle=fold>0?'rgba(255,224,166,'+fold*.36+')':'rgba(5,6,14,'+(-fold*.98)+')';
        c.fillRect(x,top,.005,.666);
      }
      c.translate(.073,-.627);c.rotate(-Math.PI*.5);c.scale(dir*.001,.001);
      c.font='italic 900 51px "AJ Outfit"';c.fillStyle='#fff9ea';c.textAlign='center';
      c.fillText('RIVIERA',0,0);c.fillStyle='#ffc068';c.font='italic 900 35px "AJ Outfit"';c.fillText('R U S H',0,40);
    }
    c.restore();
  }
  function vehicle(x,y,w,kind,brake,dir,player,r){
    glow(x-.065*w,y,w*.69,w*.09,'#03050bff','#03050b00');
    glow(x,y-w*.024,w*.59,w*.085,'#020104ff','#03050b00');
    for(const side of [-1,1])glow(x+side*.37*w,y-w*.011,w*.195,w*.049,'#03040bff','#02030a00');
    const name=kind==='red'&&dir?dir<0?'left':'right':kind;
    const a=dir&&kind==='red'?1.09:1;
    const h=w*(player?.555:.581);
    if(brake)glow(x,y,w*.65,w*.16,'#ee301840');
    drawSprite(name,x-dir*.047*w,y,w*a,false,h);
    if(brake){
      c.globalCompositeOperation='lighter';
      for(const dx of [-.31,.31]){
        const cx=x+dx*w,cy=y-h*.56;
        glow(cx,cy,w*.19,w*.093,'#ff30199c');glow(cx,cy,w*.12,w*.022,'#ffb488b0');
      }
      c.globalCompositeOperation='source-over';
    }
    if(player&&!reduced.matches&&(r.off||r.skid||r.flash>0)&&r.v>2){
      const spark=r.flash>0;
      for(let i=0;i<38;i++){
        const u=mod(r.time*(spark?2.7:1.9)+Math.sin(i*477),1);
        const dx=(i%2?1:-1)*(.365+u*.32*Math.sin(i*.874));
        const px=x+w*dx,py=y+w*u*(.28+.21*Math.cos(i*58));
        c.globalAlpha=(1-u)*.73;
        if(spark){c.fillStyle=i%3?'#ffab31':'#fff4a6';c.fillRect(px,py,w*.006,w*.04)}
        else glow(px,py,w*(.02+.12*u),w*(.04+.1*u),r.off?'#efc58de8':'#cdcacfaa','#d9c2a900');
      }
      c.globalAlpha=1;
    }
  }
  function scene(r,paint){
    const scale=Math.min(devicePixelRatio,1.55,1920/canvas.clientWidth,1120/canvas.clientHeight);
    const w=Math.round(canvas.clientWidth*scale),h=Math.round(canvas.clientHeight*scale);
    if(W!==w||H!==h){canvas.width=W=w;canvas.height=H=h}
    const portrait=W/H<.94,low=canvas.clientHeight<=500;
    hz=Math.round(H*(portrait?.44:.425));base=Math.round(H*(portrait?.705:low?.742:.792));
    fy=base-hz;half=Math.min(W*(portrait?.60:.475),fy*2.49);zoom=9.6;
    const cam=clamp(.76+.10*(1-W/H),.63,.88);
    // Projection is shared by the road surface, the cars, the rails and every track prop.
    let accel=0;
    shifts[0]=0;
    for(let i=1;i<=400;i++){
      accel+=bend(r.d+i)*.00295;
      shifts[i]=shifts[i-1]+accel;
    }
    for(let i=0;i<=400;i++)slope[i]=1.26*Math.tanh(shifts[i]*zoom/(zoom+i)/1.26);
    const shift=z=>{
      if(z<=0)return 0;
      if(z>=400)return slope[400];
      const i=z|0;return slope[i]+(slope[i+1]-slope[i])*(z-i);
    };
    const pos=z=>{
      const p=zoom/(zoom+z);
      return {x:W*.5+half*(shift(z)-r.x*cam*p),y:hz+fy*p,w:half*p};
    };
    const v=r.v/MAX,shake=reduced.matches?0:r.flash*H*.015*Math.sin(r.time*89)+(r.off?Math.sin(r.time*73)*H*.003*v:0);
    const s=mod(r.d,L);
    const section=path.find(seg=>s<seg.s+seg.len)||path.at(-1);
    const angle=mod(section.a+section.k*(s-section.s),TAU);
    const pan=reduced.matches?0:angle/Math.PI*stride/tile;
    const bw=Math.max(W*1.28,H*1.93),bh=Math.max(H*.646,bw/3);
    const center=(portrait?.685:.49)+pan+(reduced.matches?0:.018*r.x);
    const bx=W*.5-bw*center;
    const by=H*.369-.59*bh;
    c.save();c.translate(0,shake);
    const start=-bx/bw*tile,span=W/bw*tile;
    c.drawImage(bg,start,0,span,bg.height,0,by,W,bh);
    const bottom=by+bh;
    if(bottom<H*1.02){
      c.save();c.translate(0,2*bottom);c.scale(1,-1);
      c.drawImage(bg,start,0,span,bg.height,0,by,W,bh+1);c.restore();
      const fade=c.createLinearGradient(0,bottom,0,H);
      fade.addColorStop(0,'#0a182200');fade.addColorStop(.4,'#0a1822bc');fade.addColorStop(1,'#0a1822');
      c.fillStyle=fade;c.fillRect(0,bottom,W,H);
    }
    const minZ=zoom*(fy/(H+Math.abs(shake)-hz)-1),far=155;
    const horizon=pos(far);
    const fog=c.createLinearGradient(0,horizon.y,0,base);
    fog.addColorStop(0,'#fed39783');fog.addColorStop(.24,'#fcd7a432');fog.addColorStop(.67,'#ffe7ce00');fog.addColorStop(1,'#04091713');
    for(let y=Math.floor(horizon.y);y<H+Math.abs(shake);y++){
      const p=(y+.5-hz)/fy,z=zoom*(1/p-1),x=W*.5+half*(shift(z)-r.x*cam*p),a=half*p;
      const thickness=zoom/(fy*p*p);
      const tex=textures[clamp(Math.floor(Math.log2(thickness*100)),0,5)],sy=mod(-(z+r.d),10)*tex.height*.1;
      c.drawImage(tex,0,Math.min(sy,tex.height-1),tex.width,1,x-1.5*a,y,3*a,1);
    }
    // Start line and white grid bays follow the very same distance used by the lap timer.
    const dist=mod(-r.d+8,L)-8;
    if(dist<far){
      for(let j=0;j<4;j++){
        const d=dist+j*.48;
        if(d<minZ)continue;
        const p=pos(d),q=pos(d+.49);
        for(let k=0;k<22;k++)quad(p,q,(k-11)/11,(k-9.97)/11,(j+k)%2?'#18191ede':'#fff9e7e8');
      }
      for(let i=0;i<3;i++){
        const z=dist+[12,20,29][i],u=[-.57,.57,0][i];
        if(z<minZ)continue;
        const p=pos(z-.6),q=pos(z+.8);
        for(const side of [-1,1])quad(p,q,u+side*.267-.012,u+side*.267+.012,'#fff9e8be');
        quad(p,pos(z-.47),u-.28,u+.28,'#fff9e8be');
      }
    }
    // Shadow bands, sun glare and atmospheric perspective.
    const edge=pos(minZ);
    c.save();c.beginPath();
    for(let side of [-1,1])for(let i=0;i<=72;i++){
      const p=pos(zoom*(1/(.03+(side<0?i:72-i)/72*(edge.w/half-.03))-1));
      c.lineTo(p.x+side*p.w*1.48,p.y);
    }
    c.closePath();c.clip();
    c.fillStyle=fog;c.fillRect(0,hz,W,H);
    const sx=bx+(.78+(pan>1.08?stride*2/tile:0))*bw;
    c.globalCompositeOperation='screen';
    glow(sx,hz,half*.85,fy*1.52,'#ffb25b55','#ffbf6100');c.restore();
    for(let i=0;i<12;i++){
      const z=mod(10+i*42-r.d+7,504)-7;
      if(z<minZ||z>110)continue;
      const a=pos(z),b=pos(z+2.3);
      polygon([a.x-1.4*a.w,a.y,a.x+.29*a.w,a.y+.12*a.w,b.x+.45*b.w,b.y+.096*b.w,b.x-1.38*b.w,b.y],'#09111c26');
    }
    const list=[];
    for(const o of objects){
      const z=mod(o[0]-r.d+7,L)-7;
      if(z>minZ&&z<far)list.push([z,...o.slice(1)]);
    }
    list.sort((a,b)=>b[0]-a[0]);
    for(const [z,side,type,n] of list){
      const p=pos(z),x=p.x+side*p.w;
      c.globalAlpha=clamp((far-z)/56,.02,1);
      if(type==='arrow'||type==='flag')sign(x,p.y,p.w,type==='flag'?Math.sign(side):n,type);
      else drawSprite(type,x,p.y+p.w*.08,p.w*n,side>0);
    }
    c.globalAlpha=1;
    for(let side of [-1,1]){
      // Extruded corrugated steel guardrails and their support posts.
      for(let z=mod(-r.d-minZ,4)+minZ;z<far;z+=4){
        const p=pos(z),x=p.x+side*p.w*1.43;
        c.fillStyle='#29292b';c.fillRect(x-p.w*.017,p.y-.146*p.w,.038*p.w,.151*p.w);
        c.fillStyle='#ac9b83';c.fillRect(x-.007*p.w,p.y-.125*p.w,.011*p.w,.131*p.w);
      }
      const colors=['#3e3d3b','#5f5c59','#b2ada6','#4b4945','#8f8577','#ffdda6'];
      const bands=[.063,.076,.095,.107,.116,.142,.151];
      for(let j=0;j<6;j++){
        c.beginPath();
        for(let s=0;s<2;s++)for(let i=0;i<=80;i++){
          const scale=zoom/(zoom+far)+(s?i:80-i)/80*(edge.w/half-zoom/(zoom+far));
          const p=pos(zoom/scale-zoom);
          c.lineTo(p.x+side*1.414*p.w,p.y-(bands[j+s]-(s?0:.002))*p.w);
        }
        c.closePath();c.fillStyle=colors[j];c.fill();
      }
      for(let z=mod(-r.d-minZ,8)+minZ;z<120;z+=8){
        const p=pos(z),x=p.x+side*1.41*p.w;c.fillStyle='#ea490e';c.fillRect(x-.023*p.w,p.y-.143*p.w,.046*p.w,.037*p.w);
        c.fillStyle='#ffdda7';c.fillRect(x-.023*p.w,p.y-.143*p.w,.046*p.w,.006*p.w);
        for(const dx of [-.032,.032]){
          c.fillStyle='#4a423f';c.beginPath();c.arc(x+dx*p.w,p.y-.123*p.w,.0044*p.w,0,TAU);c.fill();
        }
      }
    }
    for(const ai of [...r.rivals].sort((a,b)=>b.d-a.d)){
      const z=ai.d-r.d;if(ai.finishedAt!=null||z<minZ||z>far)continue;
      const p=pos(z),x=p.x+p.w*ai.x;
      if(z<3&&Math.abs(ai.x-r.x)<.32)c.globalAlpha=clamp(z/3,.12,1);
      vehicle(x,p.y,p.w*.445,ai.paint,Math.abs(bend(ai.d+24))>.85&&ai.v>ai.top-9,0,false,r);
      c.globalAlpha=1;
    }
    const player=pos(0);
    vehicle(player.x+r.x*half,player.y,half*.448,paint,r.braking,Math.abs(r.turn)>.39?Math.sign(r.turn):0,true,r);
    c.restore();
    if(r.flash>0||r.off){
      const edge=c.createRadialGradient(W/2,H/2,H*.22,W/2,H/2,Math.hypot(W,H)/2);
      edge.addColorStop(0,'#ff4b0000');edge.addColorStop(1,r.flash>0?'rgba(255,52,8,'+(r.flash*1.58)+')':'#ffa72b63');
      c.fillStyle=edge;c.fillRect(0,0,W,H);
    }
  }
  scene.prize=target=>target.getContext('2d').drawImage(images.rivals,...art.gold.slice(1),0,0,target.width,target.height);
  return scene;
}

const storage={
  read(key){try{return localStorage.getItem('riviera-rush-'+key)}catch{return null}},
  save(key,value){try{localStorage.setItem('riviera-rush-'+key,value);return true}catch{return false}}
};
let lang=document.documentElement.lang.startsWith('fr')?'fr':'en';
const words={
  guide:['Race guide','Guide'],place:['Position','Position'],lap:['Lap','Tour'],time:['Race time','Temps'],best:['Best','Record'],
  start:['Start race','Départ'],enter:['Enter','Entrée'],gas:['Accelerate','Accélérer'],brake:['Brake','Freiner'],
  steer:['Steer','Diriger'],restart:['Restart','Rejouer'],pause:['Pause','Pause'],resume:['Resume','Reprendre'],
  goal:['Finish first in 3 laps to unlock the gold car.','Gagnez en 3 tours pour débloquer la voiture dorée.'],
  defend:['Beat all 3 rivals over 3 laps.','Devancez les 3 adversaires en 3 tours.'],
  tools:['Tools','Outils'],profile:['Profile','Profil'],privacy:['Privacy','Confidentialité'],top:['Back to top ↑','Haut de page ↑'],
  retry:['Race again','Rejouer'],go:['GO!','GO!'],
  on:['Turn sound on','Activer le son'],mute:['Mute sound','Couper le son'],full:['Full screen','Plein écran'],exit:['Exit full screen','Quitter le plein écran'],
  acceler:['Hold ↑ to accelerate','Maintenez ↑ pour accélérer'],turnLeft:['Left turn','Virage à gauche'],turnRight:['Right turn','Virage à droite'],
  hard:['↓ Brake now','↓ Freinez'],line:['Hold your line','Gardez le cap'],fast:['Full throttle','Plein gaz'],
  next:['ahead','plus loin'],now:['Steer','Tournez'],slow:['Braking','Freinage'],coast:['Coasting','Roue libre'],
  last:['Final lap','Dernier tour'],lap2:['Lap 2','Tour 2'],clean:['Clean lap','Tour sans faute'],points:['pts','pts'],
  lead:['In the lead!','En tête!'],pass:['Overtake','Dépassement'],hit:['Contact! Speed lost','Contact! Vitesse réduite'],
  dodge:['Pass','Dépassez'],or:['or brake ↓','ou freinez ↓'],rival:['Car ahead','Voiture devant'],
  behind:['Behind leader','Retard'],ahead:['Lead','Avance'],
  rail:['Barrier hit! Speed lost','Impact! Vitesse réduite'],back:['Back on track','Retour en piste'],
  off:['Off track · Steer','Hors piste · Tournez'],warn:['Wide turn · Brake','Dérive · Freinez'],finish:['Finish line','Arrivée'],
  laps:['laps','tours'],remaining:['left','à faire'],paused:['Race paused','En pause'],close:['Back','Retour'],
  winner:['Victory!','Victoire!'],done:['Race complete','Course terminée'],unlocked:['Gold car unlocked','Voiture dorée débloquée'],
  saved:['New best time','Nouveau record'],newgame:['Restart race','Recommencer'],race:['Race','Course'],
  paintRed:['Car · Racing red','Voiture · Rouge'],paintGold:['Car · Gold','Voiture · Or'],
  win:['Win bonus','Prime de victoire'],left:['Steer left','Tourner à gauche'],right:['Steer right','Tourner à droite'],
  tip:['Brake before a bend, then steer into it.','Freinez avant le virage, puis tournez.'],
  tap:['Press Enter or tap Start race.','Appuyez sur Entrée ou sur Départ.'],
  instructions:['Hold ↑ to accelerate. Use ← and → to steer. Hold ↓ to brake, even with ↑ held.','Maintenez ↑ pour accélérer. Utilisez ← et → pour tourner. Maintenez ↓ pour freiner, même si vous appuyez sur ↑.'],
  choice:['The bend arrow shows a suggested speed. Brake early for grip or take the inside line and carry more speed.','La flèche indique la vitesse conseillée. Freinez tôt pour garder votre adhérence ou prenez l’intérieur pour aller plus vite.'],
  edge:['Stay between the white edges. Gravel slows you down. Steer back toward the road after contact.','Restez entre les lignes blanches. Le gravier vous ralentit. Après un choc, revenez vers la piste.'],
  score:['Earn 1,000 points per lap, 500 more without contact or leaving the track, and 1,000 for winning.','Gagnez 1 000 points par tour, 500 de plus sans contact ni sortie de piste et 1 000 pour la victoire.'],
  hotkeys:['P pauses the race. R starts over.','P met la course en pause. R relance la course.'],
  session:['Records last for this session only.','Les records sont conservés pour cette session seulement.'],
  desc:['Race three rivals on a sunset coastal circuit in Riviera Rush.','Affrontez trois adversaires au coucher du soleil sur le littoral dans Riviera Rush.']
};
const t=key=>words[key][lang==='fr'?1:0];
function fmt(time){
  if(!time)return '00:00'+(lang==='fr'?',':'.')+'00';
  const cs=Math.round(time*100),p=n=>(''+n).padStart(2,'0');
  return p(Math.floor(cs/6000))+':'+p(Math.floor(cs/100)%60)+(lang==='fr'?',':'.')+p(cs%100);
}
const number=v=>String(v).replace(/(\d)(\d\d\d)$/,'$1'+(lang==='fr'?' ':',')+'$2');
function setText(id,text){const e=$(id);if(e.textContent!==String(text))e.textContent=String(text)}
function label(e,str){e.title=str;e.setAttribute('aria-label',str)}
function translate(){
  document.documentElement.lang=lang+'-CA';
  const french=lang==='fr',index=french?1:0,root=routes[lang],canonical='https://arnaudjoakim.com'+root;
  const schema=$('game-schema');
  schema.textContent=JSON.stringify({...JSON.parse(schema.textContent),url:canonical,inLanguage:lang+'-CA',description:t('desc'),genre:french?'Course automobile':'Racing'});
  document.title=titles[index]+' | Arnaud Joakim';
  document.querySelector('link[rel=canonical]').href=canonical;
  for(const [name,value] of Object.entries({title:titles[index],url:canonical,description:t('desc'),locale:lang+'_CA',image:'https://arnaudjoakim.com/riviera-rush/share.png','image:alt':alts[index]})){
    document.querySelector('meta[property="og:'+name+'"]').content=value;
  }
  if($('retryLoad')){$('retryLoad').textContent=french?'Recharger':'Reload';$('failed').textContent=french?'Le circuit ne s’est pas chargé.':'The circuit could not load.';}
  document.querySelector('meta[name=description]').content=t('desc');
  document.querySelectorAll('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
  document.querySelectorAll('[data-key]').forEach(el=>label(el,t(el.dataset.key)));
  label($('language'),lang==='fr'?'English':'Français');
  setText('language',lang==='fr'?'EN':'FR');
  $('language').lang=lang==='fr'?'en':'fr';
  label($('guide'),t('guide'));label($('full'),t(document.fullscreenElement?'exit':'full'));
  label($('sound'),t(audioEnabled?'mute':'on'));
  setText('best',best?fmt(best):'--:--'+(lang==='fr'?',':'.')+'--');
  setText('goal',t(unlocked?'defend':'goal'));setText('paint',t(paint==='red'?'paintRed':'paintGold'));
  $('scene').setAttribute('aria-label','Riviera Rush. '+t('goal')+' '+t('instructions'));

}
function makeDash(){
  const gauge=$('gauge').getContext('2d'),map=$('map').getContext('2d');
  const mapCoords=[];
  for(let i=0;i<=L;i+=4)mapCoords.push(pointAt(i));
  const min=axis=>Math.min(...mapCoords.map(a=>a[axis])),max=axis=>Math.max(...mapCoords.map(a=>a[axis]));
  const x0=min(0),y0=min(1),scale=Math.min(398/(max(0)-x0),216/(max(1)-y0));
  const mapTo=([x,y])=>[240+(x-x0-(max(0)-x0)/2)*scale,145+(y-y0-(max(1)-y0)/2)*scale];
  const coords=mapCoords.map(mapTo);
  function drawMap(r){
    map.clearRect(0,0,480,292);
    map.lineCap='round';map.lineJoin='round';
    const at=mod(r.d,L);
    map.beginPath();
    coords.forEach(([x,y])=>map.lineTo(x,y));
    map.lineWidth=27;map.strokeStyle='#061226b3';map.stroke();
    map.lineWidth=12;map.strokeStyle='#fffaf2';map.stroke();
    map.beginPath();
    for(let j=0;j*4<=at;j++)map.lineTo(...coords[j]);
    map.strokeStyle='#ffb552';map.stroke();
    const [fx,fy]=coords[0];
    for(let x=0;x<5;x++)for(let y=0;y<4;y++){
      map.fillStyle=(x+y)%2?'#071425':'#fff';map.fillRect(fx+x*8,fy-46+y*8,8,8);
    }
    map.fillStyle='#fff';map.fillRect(fx-3,fy-46,4,50);
    for(const o of [...r.rivals,r]){
      const [x,y]=mapTo(pointAt(o.d));
      map.beginPath();map.arc(x,y,o===r?17:11,0,TAU);
      map.strokeStyle='#09132c';map.lineWidth=6;map.stroke();
      map.fillStyle=o===r?'#ff5b35':{blue:'#6bbaff',white:'#fff',lime:'#d7f047'}[o.paint];map.fill();
      if(o===r){map.strokeStyle='#fff';map.lineWidth=4;map.stroke()}
    }
  }
  let speed=-1,lastBrake=null;
  function dial(kph,braking){
    if(speed===kph&&lastBrake===braking)return;
    speed=kph;lastBrake=braking;
    const c=gauge;c.clearRect(0,0,500,420);
    c.save();c.translate(250,243);
    const from=.8*Math.PI,arc=1.4*Math.PI;
    const fade=c.createRadialGradient(0,0,0,0,0,220);
    fade.addColorStop(0,'#0713249e');fade.addColorStop(.72,'#07132473');fade.addColorStop(1,'#07132400');
    c.fillStyle=fade;c.fillRect(-245,-240,490,420);
    const ratio=kph/212;
    for(let i=0;i<=48;i++){
      const angle=from+i/48*arc;
      c.save();c.rotate(angle);c.fillStyle=i<=ratio*48?(braking?'#ff6354':'#ffc068'):i>40?'#ff6849':'#fffa';
      c.fillRect(i%4===0?180:192,-5,i%4===0?39:27,10);c.restore();
    }
    for(let j=0;j<2;j++){
      c.beginPath();c.arc(0,0,159,from,from+arc*(j?ratio:1));c.lineWidth=j?9:4;
      c.strokeStyle=j?(braking?'#ff5a42':'#ffc068'):'#ffffff77';c.stroke();
    }
    c.rotate(from+arc*ratio);c.fillStyle=braking?'#ff4d39':'#ffc068';
    c.beginPath();c.moveTo(235,0);c.lineTo(144,13);c.lineTo(144,-13);c.fill();c.restore();
  }
  let oldNav='',oldLights='';
  return function update(r){
    const ready=r.mode==='ready',run=r.mode==='racing',kph=Math.round(r.v*3.6);
    $('race').dataset.state=r.mode;
    $('hero').hidden=$('actions').hidden=!ready;
    $('paint').hidden=!unlocked;
    setText('clock',fmt(r.time));setText('lap',r.lap);setText('rank',r.rank);setText('velocity',kph);
    $('gap').hidden=!run;
    const distance=Math.abs(Math.round(r.d-Math.max(...r.rivals.map(o=>o.d))));
    if(run)setText('gap',t(r.rank===1?'ahead':'behind')+' · '+distance+' m');
    const m=Math.ceil(FINISH-r.d);
    setText('remaining',(m>=1000?(m/1000).toFixed(2).replace('.',lang==='fr'?',':'.')+' km':m+' m')+' '+t('remaining'));
    drawMap(r);dial(kph,r.braking);
    const counting=r.mode==='countdown';
    $('lights').hidden=!counting;
    if(counting){
      const value=Math.ceil(r.countdown);
      const html=value+'<small>'+t('acceler')+'</small>';
      if(html!==oldLights){$('lights').innerHTML=oldLights=html}
    }
    $('nav').hidden=!run;
    let text='',danger=false;
    if(run){
      const n=corner(r.d),final=m<116,near=n.ahead<=Math.max(62,r.v*2.4);
      const brake=near&&!final&&kph>n.goal+7&&n.ahead<Math.max(18,(r.v*r.v-(n.goal/3.6)**2)/52+r.v*.58);
      const arrow='<svg viewBox="0 0 24 24" style="transform:scaleX('+(-n.dir)+')"><path d="M19 22V13Q19 7 13 7H4m6-6L4 7l6 6"/></svg>';
      const nav=final?'🏁 '+t('finish')+' <b>'+m+' m</b>':near?arrow+t(n.dir<0?'turnLeft':'turnRight')+' <b>'+n.goal+' km/h</b>':'';
      if(nav!==oldNav){$('turn').innerHTML=oldNav=nav}
      $('turn').hidden=!nav;
      let hint=!kph?t('acceler'):brake&&!r.braking?t('hard'):r.braking?t('slow'):!keys.gas?t('coast'):
        near&&!final?(n.ahead>3?Math.ceil(n.ahead/5)*5+' m '+t('next'):t('now')+' '+(n.dir<0?'←':'→')):t('fast');
      const closing=r.rivals.find(o=>o.finishedAt==null&&o.d>r.d&&o.d-r.d<Math.max(8,(r.v-o.v)*2.1+5)&&Math.abs(o.x-r.x)<.365&&r.v>o.v+.6);
      if(r.off){hint=t('off')+' '+(r.x>0?'←':'→')}
      else if(closing&&!r.braking){
        const side=Math.abs(closing.x)<.22?n.dir:-Math.sign(closing.x);
        const blocked=r.rivals.some(o=>o!==closing&&Math.abs(o.d-r.d)<4&&Math.sign(o.x-r.x)===side);
        hint=blocked?t('line'):t('dodge')+' '+(side<0?'←':'→')+' '+t('or');
      }
      setText('hint',hint);$('hint').classList.toggle('danger',!!(r.off||(brake||closing)&&!r.braking));
      if(r.toast>0){
        const key=r.toastKey;
        danger=key==='rail'||key==='hit';
        text=key==='lap'||key==='clean'?t(r.lap===3?'last':'lap2')+' · '+(key==='clean'?t('clean')+' ':'')+'+'+number(r.toastVal)+' '+t('points'):t(key);
      }else if(r.off){text=''}
      else if(closing&&!r.braking){text=t('rival')}
      else if(r.skid&&Math.abs(r.x)>.45){text=t('warn');danger=true}
      else if(r.time<1.05)text=t('go');
    }
    if(r.off&&!danger)text='';
    $('message').hidden=!text;$('message').classList.toggle('danger',danger);setText('message',text);
    for(const el of document.querySelectorAll('[data-key]'))el.classList.toggle('held',!!keys[el.dataset.key]);
  }
}

let r=newRace(),paint='red',best=Number(storage.read('best'))||0,unlocked=storage.read('gold')==='yes';
let audioEnabled=false,ctx,engine,amp,filter,showGuide=false,record=false,sessionOnly=false;
const keys={left:false,right:false,gas:false,brake:false};
const keymap={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',ArrowDown:'brake',KeyA:'left',KeyD:'right',KeyW:'gas',KeyS:'brake',Space:'brake'};
let draw,dash,previous=0,acc=0,refresh=true,finishAt=0,focusBefore=null;
const game=$('race'),panel=$('panel');
function silence(){if(amp)amp.gain.setTargetAtTime(0,ctx.currentTime,.025)}
function tone(hz,duration=.15,gain=.085){
  if(!audioEnabled||!ctx)return;
  const osc=ctx.createOscillator(),out=ctx.createGain(),start=ctx.currentTime;
  osc.type='sine';osc.frequency.value=hz;osc.connect(out);out.connect(ctx.destination);
  out.gain.setValueAtTime(gain,start);out.gain.exponentialRampToValueAtTime(.001,start+duration);
  osc.start();osc.stop(start+duration);
}
function audio(){
  if(!audioEnabled&&!ctx){
    try{
      ctx=new AudioContext();amp=ctx.createGain();amp.gain.value=0;amp.connect(ctx.destination);
      filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=280;filter.connect(amp);
      engine=[.5,1,1.012,1.5].map(x=>{const o=ctx.createOscillator();o.type='sawtooth';o.connect(filter);o.start();return [o,x]});
    }catch{$('sound').hidden=true;return}
  }
  audioEnabled=!audioEnabled;
  if(audioEnabled){ctx.resume();tone(530)}else silence();
  $('waves').setAttribute('d',audioEnabled?'M16 8q4 4 0 8m3-11q7 7 0 14':'m16 10 5 5m0-5-5 5');
  translate();refresh=true;
}
function soundStep(){
  if(!audioEnabled||!engine)return;
  if(r.mode!=='racing'||showGuide){silence();return}
  const hz=46+1.5*r.v+(r.v%12)*3;
  filter.frequency.setTargetAtTime(r.off?850:keys.gas?370:200,ctx.currentTime,.07);
  for(const [osc,x] of engine)osc.frequency.setTargetAtTime(hz*x,ctx.currentTime,.05);
  amp.gain.setTargetAtTime(r.off?.03:keys.gas?.018:.009,ctx.currentTime,.07);
}
function release(){for(const key in keys)keys[key]=false;refresh=true}
function restart(){
  if(!draw)return;
  window.ajUsage?.(r.mode==='ready'?'game_start':'restart');
  if(document.activeElement?.tagName==='BUTTON')document.activeElement.blur();
  window.scrollTo(0,0);
  showGuide=false;r=newRace();r.mode='countdown';r.countdown=3;record=false;
  release();previous=performance.now();acc=0;silence();tone(370);refresh=true;
  $('live').textContent=t('acceler');dialog();
}
function pause(auto=false){
  if(showGuide)return;
  if(r.mode==='countdown'||r.mode==='racing'){
    if(!auto)window.ajUsage?.('pause');
    r.before=r.mode;r.mode='paused';release();silence();dialog();
  }else if(!auto&&r.mode==='paused'){
    window.ajUsage?.('resume');
    r.mode=r.before;previous=performance.now();refresh=true;dialog();
  }
}
function guide(){
  if(r.mode==='finish')return;
  window.ajUsage?.(showGuide?'guide_close':'guide_open');
  showGuide=!showGuide;release();silence();dialog();previous=performance.now();
}
function dialog(){
  const done=r.mode==='finish',paused=r.mode==='paused',visible=done||paused||showGuide;
  if(visible&&panel.hidden)focusBefore=document.activeElement;
  $('celebration').hidden=!done||reduced.matches;
  panel.hidden=$('cover').hidden=!visible;
  for(const el of game.children)if(!['panel','cover','celebration','live'].includes(el.id))el.inert=visible;
  document.querySelector('footer').inert=visible;
  if(!visible){if(focusBefore?.id==='guide')focusBefore.focus({preventScroll:true});focusBefore=null;return}
  let html='',action;
  const heading=(tag,title)=>'<h3>'+tag+'</h3><h2 id="headline">'+title+'</h2>';
  const btn=(str,key)=>'<button class="primary" id="mainAction">'+str+'<kbd>'+key+'</kbd></button>';
  if(showGuide){
    html=heading('Riviera Rush',t('guide'))+'<b>'+t('goal')+'</b><ul>'+['instructions','choice','edge','score','hotkeys'].map(k=>'<li>'+t(k)+'</li>').join('')+'</ul>'+btn(t(r.mode==='ready'?'close':'resume'),'Esc');action=guide;
  }else if(paused){
    html=heading('Riviera Rush',t('paused'))+'<p>'+t('lap')+' '+r.lap+'/3 · '+fmt(r.time)+'</p><p>'+t('tip')+'</p>'+btn(t('resume'),'P')+'<button class="extra" id="reset">'+t('newgame')+' (R)</button>';action=()=>pause();
  }else{
    const win=r.rank===1;
    html=heading(t('place')+' '+r.rank+' / 4',t(win?'winner':'done'))+
      '<b>'+fmt(r.time)+' · '+number(r.points)+' '+t('points')+'</b>'+
      (record?'<p>'+t('saved')+'</p>':'')+
      '<table>'+r.splits.map((s,i)=>'<tr><td>'+t('lap')+' '+(i+1)+'</td><td>'+fmt(s.time)+'</td><td>'+(s.clean?'◆ ':'')+number(s.score)+'</td></tr>').join('')+
      (win?'<tr><td colspan="2">'+t('win')+'</td><td>1'+(lang==='fr'?' ':',')+'000</td></tr>':'')+'</table>'+
      (win?'<canvas id="prize" width="677" height="430"></canvas><b>'+t('unlocked')+'</b>':'<p>'+t(unlocked?'defend':'goal')+' '+t('tip')+'</p>')+
      (sessionOnly?'<p>'+t('session')+'</p>':'')+'<div>'+btn(t('retry'),'R')+'</div>'+
      (unlocked?'<button class="extra" id="switchCar">'+t(paint==='red'?'paintRed':'paintGold')+' ↔</button>':'');
    action=restart;
  }
  panel.innerHTML=html;panel.scrollTop=0;
  if($('prize'))draw.prize($('prize'));
  $('mainAction').onclick=action;
  if($('reset'))$('reset').onclick=restart;
  if($('switchCar'))$('switchCar').onclick=()=>{changeCar();dialog()};
  $('mainAction').focus({preventScroll:true});
}
function changeCar(){window.ajUsage?.('car_change');paint=paint==='red'?'gold':'red';translate();refresh=true}
function finish(){
  window.ajUsage?.('race_complete');
  if(r.rank===1)window.ajUsage?.('race_win');
  release();silence();finishAt=performance.now();record=!best||r.time<best;
  if(record){best=r.time;sessionOnly=!storage.save('best',best)}
  if(r.rank===1){
    if(!unlocked){unlocked=true;paint='gold'}
    sessionOnly=!storage.save('gold','yes')||sessionOnly;
  }
  translate();dialog();tone(523,.42);tone(659,.62);tone(784,.89);
}
function confetti(time){
  const canvas=$('celebration'),w=canvas.clientWidth,h=canvas.clientHeight;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const c=canvas.getContext('2d');c.clearRect(0,0,w,h);
  for(let i=0;i<190;i++){
    let f=mod(i*12.47,1),t=time-mod(i*.137,.9);
    if(t<0)continue;
    const x=(i%2===0?0:w)+(i%2===0?1:-1)*w*(.11+.54*f)*t;
    const y=h*(.95-(1.5+mod(13.301*i,.94))*t+1.02*t*t);
    c.save();c.translate(x,y);c.rotate(i+t*8);c.fillStyle=['#ffbe55','#fffaf2','#f45e36','#8cd8ff'][i%4];c.fillRect(-4,-7,Math.cos(i+7*t)*7,14);c.restore();
  }
}
function fixed(dt){
  if(r.mode==='countdown'){
    const before=Math.ceil(r.countdown);
    r.countdown=Math.max(0,r.countdown-dt);
    if(r.countdown<.00001){r.mode='racing';tone(740,.4)}
    else if(Math.ceil(r.countdown)!==before)tone(370);
  }else if(r.mode==='racing'){
    const lap=r.lap,crash=r.crash;
    drive(r,keys,dt);
    if(r.crash&&!crash)tone(80,.45,.22);
    if(r.lap!==lap){tone(660,.34);$('live').textContent=t('lap')+' '+r.lap+'/3'}
    if(r.mode==='finish')finish();
  }
}
function tick(now){
  const elapsed=previous?clamp((now-previous)*.001,0,.14):0;
  previous=now;
  const active=!showGuide&&(r.mode==='racing'||r.mode==='countdown');
  if(active){
    acc+=elapsed;
    while(acc>=1/120){fixed(1/120);acc-=1/120}
    soundStep();
  }
  if(refresh||active){
    draw(r,paint);dash(r);refresh=false;
  }
  if(r.mode==='finish'&&!reduced.matches&&now-finishAt<4500)confetti((now-finishAt)*.001);
  requestAnimationFrame(tick);
}
function keyboard(e){
  const down=e.type==='keydown',code=e.code,control=keymap[code];
  if(!draw||e.altKey||e.ctrlKey||e.metaKey)return;
  if(!down){if(control)keys[control]=false;refresh=true;return}
  if(code==='Tab'&&!panel.hidden){
    const buttons=panel.querySelectorAll('button');
    if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons[buttons.length-1].focus()}
    else if(!e.shiftKey&&document.activeElement===buttons[buttons.length-1]){e.preventDefault();buttons[0].focus()}
    return;
  }
  if(code==='Escape'&&showGuide){guide();return}
  if(code==='KeyR'&&!showGuide){if(!e.repeat)restart();return}
  if(code==='KeyP'||code==='Escape'){if(!e.repeat)pause();return}
  if(!panel.hidden)return;
  if(e.target.closest?.('button,a')&&(code==='Enter'||code==='Space'))return;
  if(code==='Enter'&&r.mode==='ready'){e.preventDefault();if(!e.repeat)restart();return}
  if(!control)return;
  e.preventDefault();
  if(r.mode==='ready'&&control==='gas')restart();
  keys[control]=true;refresh=true;
}
window.addEventListener('keydown',keyboard);window.addEventListener('keyup',keyboard);
window.addEventListener('blur',()=>{release();pause(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();pause(true)}});
window.addEventListener('resize',()=>refresh=true);
window.addEventListener('scroll',()=>{if(scrollY>game.clientHeight*.3)pause(true)});
document.addEventListener('fullscreenchange',()=>{
  window.ajUsage?.('fullscreen_change');
  $('expand').setAttribute('d',document.fullscreenElement?'M9 4v5H3m18 0h-6V4m0 16v-5h6M3 15h6v5':'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5');
  translate();refresh=true;
});
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await game.requestFullscreen()}catch{$('full').hidden=true}};
$('language').onclick=()=>{
  lang=lang==='fr'?'en':'fr';
  try{localStorage.setItem('aj.language.v1',lang)}catch{}
  try{const url=new URL(location.href);url.pathname=routes[lang];url.searchParams.delete('lang');history.replaceState(history.state,'',url)}catch{}
  translate();refresh=true;
};
$('sound').onclick=audio;$('start').onclick=restart;$('guide').onclick=guide;$('restart').onclick=restart;$('pause').onclick=()=>pause();
$('paint').onclick=changeCar;
for(const el of document.querySelectorAll('[data-key]')){
  const k=el.dataset.key;
  el.onpointerdown=e=>{
    e.preventDefault();if(!draw)return;
    if(r.mode==='ready'&&k==='gas')restart();
    el.setPointerCapture(e.pointerId);keys[k]=true;refresh=true;
  };
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>{keys[k]=false;refresh=true};
}
translate();
Promise.all([renderer(),document.fonts.ready]).then(([scene])=>{
  draw=scene;dash=makeDash();$('start').disabled=false;
  requestAnimationFrame(tick);
}).catch(()=>{
  $('loadError').hidden=false;
  window.ajUsage?.('race_load_failure');
  $('retryLoad').onclick=()=>{window.ajUsage?.('retry_load');location.reload()};
});
// Read-only timing data for replay analysis, local testing and input accessibility.
Object.defineProperty(window,'raceTelemetry',{get:()=>({...r,splits:r.splits.map(s=>({...s})),rivals:r.rivals.map(o=>({...o})),curve:bend(r.d),look:bend(r.d+8),next:corner(r.d),paint,unlocked})});

})();
