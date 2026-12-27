import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

const $=id=>document.getElementById(id), V=(a)=>new THREE.Vector3(...a), D=Math.PI/180;
const LINES={hi:"Hi! I'm good. I think. I just checked, and I still have a head!",
 name:"I'm Kiran! It means a ray of light. Which is lucky, because I have some.",
 joke:"Why did the robot cross the road? … Um. I forgot. But I got to the other side!",
 rough:"Oh. I'm sorry. I can't fix it. But I can tilt my head, and listen.",
 night:"Good night! I'll stay right here, and not touch anything. Easy. No hands.",
 dance:"Ooh! I know this one. Probably."};
// which mood clip plays while each line is spoken, and the one that follows it
const ACT={hi:['happy'],name:['proud'],joke:['curious','confused'],rough:['sad','curious'],night:['sleepy'],dance:['surprised']};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- scene ---------- */
const renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const scene=new THREE.Scene();
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
const camera=new THREE.PerspectiveCamera(26,1,10,5000);camera.up.set(0,0,1);
const sun=new THREE.DirectionalLight(0xfff1dd,1.5);sun.position.set(-260,-330,520);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-280,right:280,top:380,bottom:-200,near:100,far:1100});
sun.shadow.mapSize.set(1536,1536);sun.shadow.radius=6;sun.shadow.bias=-.0004;sun.shadow.normalBias=.6;scene.add(sun);
const back=new THREE.DirectionalLight(0x9db8ff,1.1);back.position.set(300,260,240);scene.add(back);
const desk=new THREE.Mesh(new THREE.PlaneGeometry(4000,4000),new THREE.ShadowMaterial({opacity:.32}));
desk.position.z=-2.2;desk.receiveShadow=true;scene.add(desk);
const spill=new THREE.PointLight(0xffa838,0,260,1.6);spill.position.set(0,0,148);scene.add(spill);

const view={yaw:18*D,pitch:11*D};
function place(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;
  const t=Math.tan(camera.fov*D/2);
  const dist=Math.max((w<=480?600:560)/(2*t),330/(2*t*camera.aspect));
  const aim=V([0,0,w<=480?104:132]);
  camera.position.set(Math.sin(view.yaw)*Math.cos(view.pitch)*dist,-Math.cos(view.yaw)*Math.cos(view.pitch)*dist,Math.sin(view.pitch)*dist).add(aim);
  camera.lookAt(aim);camera.updateProjectionMatrix();
}
addEventListener('resize',place);place();
let drag=null;
$('c').addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];$('c').setPointerCapture(e.pointerId)});
$('c').addEventListener('pointerup',()=>drag=null);$('c').addEventListener('pointercancel',()=>drag=null);
$('c').addEventListener('pointermove',e=>{if(!drag)return;
  view.yaw=Math.max(-110*D,Math.min(110*D,view.yaw-(e.clientX-drag[0])*.006));
  view.pitch=Math.max(2*D,Math.min(38*D,view.pitch+(e.clientY-drag[1])*.004));
  drag=[e.clientX,e.clientY];place()});

/* ---------- the robot ---------- */
const data=await (await fetch('model.json')).json();
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
const geos={};
for(const [k,s] of Object.entries(data.shapes)){
  const g=new THREE.BufferGeometry();
  const p=Float32Array.from(new Int16Array(bytes(s.p)),v=>v/100);
  g.setAttribute('position',new THREE.BufferAttribute(p,3));
  g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(bytes(s.n)),3,true));
  g.setIndex(new THREE.BufferAttribute(new (s.w===2?Uint16Array:Uint32Array)(bytes(s.i)),1));
  if(s.d){ // the insides of the speaker holes sit in shadow
    const col=new Float32Array(p.length).fill(1);
    for(const [first,count] of s.d)for(let i=first*3;i<(first+count)*3;i++){const v=g.index.getX(i)*3;col[v]=col[v+1]=col[v+2]=.035}
    g.setAttribute('color',new THREE.BufferAttribute(col,3));g.userData.holes=true;
  }
  geos[k]=g;
}
const mats={};
function mat(name,c){
  if(name==='rim_light')return mats.rim=new THREE.MeshStandardMaterial({color:0xf6e7cf,roughness:.5,emissive:0xffa62e,emissiveIntensity:.1});
  if(name==='eye_glass')return mats.glass||(mats.glass=new THREE.MeshPhysicalMaterial({color:0x0b0e13,roughness:.08,clearcoat:1,envMapIntensity:1.3}));
  return mats[c]||(mats[c]=new THREE.MeshStandardMaterial({color:c,roughness:c==='#f3f1ec'?.46:c==='#c9ced4'?.38:.6,metalness:c==='#c9ced4'?.15:0}));
}
const FIXED=/^(base_shell|base_lid|gear_fixed|yaw_cap|xt60_inlet|usb_inlet|rubber_feet)/;
const HEAD=/^(pivot_|platform|head_shell|eye_glass|lens_|catch_light|camera|ball_high_|antenna)/;
const turning=new THREE.Group(), head=new THREE.Group();head.matrixAutoUpdate=false;scene.add(turning);turning.add(head);
const movers={};
for(const b of data.bodies){
  let material=mat(b.n,b.c);if(geos[b.s].userData.holes){material=material.clone();material.vertexColors=true}
  const m=new THREE.Mesh(geos[b.s],material);
  m.castShadow=m.receiveShadow=true;m.matrixAutoUpdate=false;
  const base=new THREE.Matrix4().set(...b.m);m.matrix.copy(base);
  movers[b.n]={m,base};
  (FIXED.test(b.n)?scene:HEAD.test(b.n)?head:turning).add(m);
}
/* head: R(pitch, roll, yaw), turned about a point 192 mm up */
const C=V([0,0,192]);
function headMatrix(p,r,y,lift){
  const cp=Math.cos(p*D),sp=Math.sin(p*D),cr=Math.cos(r*D),sr=Math.sin(r*D),cy=Math.cos(y*D),sy=Math.sin(y*D);
  return new THREE.Matrix4().set(cy*cr-sy*sp*sr,-sy*cp,cy*sr+sy*sp*cr,0, sy*cr+cy*sp*sr,cy*cp,sy*sr-cy*sp*cr,0, -cp*sr,sp,cp*cr,C.z+lift, 0,0,0,1);
}
const B=data.built, builtInv=headMatrix(B.pitch,B.roll,B.yaw,0).invert();
/* six arms and rods, solved the same way the robot's software does it */
function solve(M){
  return data.legs.map(l=>{
    const s=V(l.s),t=V(l.t),nx=V(l.nx),ball=V(l.up).applyMatrix4(M),d=ball.clone().sub(s);
    const dt=d.dot(t),dn=d.dot(nx),dz=d.z,AL=data.AL,RL=data.RL;
    const q=(dt*dt+dn*dn+dz*dz-(RL*RL-AL*AL))/(2*AL*Math.hypot(dz,dt));
    const a=Math.asin(Math.max(-1,Math.min(1,q)))-Math.atan2(dt,dz);
    const low=s.clone().addScaledVector(t,AL*Math.cos(a));low.z+=AL*Math.sin(a);
    return {a,q,s,t,low,ball};
  });
}
const rest=solve(headMatrix(B.pitch,B.roll,B.yaw,0));
const about=(point,quat,to=point)=>new THREE.Matrix4().makeTranslation(to.x,to.y,to.z)
  .multiply(new THREE.Matrix4().makeRotationFromQuaternion(quat)).multiply(new THREE.Matrix4().makeTranslation(-point.x,-point.y,-point.z));
const Z=V([0,0,1]);
const move=(name,D4)=>{const o=movers[name];if(o)o.m.matrix.multiplyMatrices(D4,o.base)};

/* eye lights: one curved inlay each side, lit in three parts */
const eyes={};
for(const side of ['right','left']){
  const pts=[];['low','mid','high'].forEach((q,i)=>data.eyes[side+'_'+q].forEach((p,j)=>{if(!(i&&j===0))pts.push(V(p))}));
  const curve=new THREE.CatmullRomCurve3(pts),N=90,R=10;
  const g=new THREE.TubeGeometry(curve,N,2.1,R,false),pos=g.attributes.position;
  for(let i=0;i<=N;i++){const c=curve.getPointAt(i/N),k=Math.max(.12,Math.pow(Math.sin(Math.PI*(.04+.92*i/N)),.55));
    for(let j=0;j<=R;j++){const n=i*(R+1)+j,v=V([pos.getX(n),pos.getY(n),pos.getZ(n)]).sub(c).multiplyScalar(k).add(c);pos.setXYZ(n,v.x,v.y,v.z)}}
  g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(pos.count*3),3));
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  const holder=new THREE.Group();holder.matrixAutoUpdate=false;holder.matrix.copy(movers.head_shell.base);holder.add(mesh);head.add(holder);
  eyes[side]={g,N,R};
}
const dim=new THREE.Color(0x6d5534), lit=new THREE.Color(0xffc56a), tmp=new THREE.Color();
function paintEyes(level){
  for(const side of ['right','left']){
    const {g,N,R}=eyes[side],col=g.attributes.color,L=level[side];
    for(let i=0;i<=N;i++){
      const u=i/N*2.999,x=Math.max(0,Math.min(2,u-.5)),a=Math.floor(x),f=x-a;
      tmp.copy(dim).lerp(lit,L[a]*(1-f)+L[Math.min(2,a+1)]*f);
      for(let j=0;j<=R;j++)col.setXYZ(i*(R+1)+j,tmp.r,tmp.g,tmp.b);
    }
    col.needsUpdate=true;
  }
}

/* ---------- movement ---------- */
const KEYS=['pitch','roll','yaw','lift','body','ant_r','ant_l'];
const NEUTRAL={pitch:3,roll:-4,yaw:0,lift:0,body:0,ant_r:14,ant_l:26};
const mj=u=>{u=Math.max(0,Math.min(1,u));return u*u*u*(10-15*u+6*u*u)};
function full(clip){let v={...NEUTRAL};return clip.keys.map(k=>{v={...v,...k};return v})}
const clips=Object.fromEntries(Object.entries(data.clips).map(([n,c])=>[n,{...c,f:full(c)}]));
function sample(c,t){
  const f=c.f,end=f[f.length-1].t;
  if(c.loop&&end>0)t%=end;
  let i=0;while(i<f.length-1&&f[i+1].t<=t)i++;
  const a=f[i],b=f[i+1];if(!b)return {...a};
  const u=mj((t-a.t)/(b.t-a.t));return Object.fromEntries(KEYS.map(k=>[k,a[k]+(b[k]-a[k])*u]));
}
let cur={name:'neutral',t0:0,from:{...NEUTRAL},blend:1}, pose={...NEUTRAL};
const now=()=>performance.now()/1000;
function mood(name,blend){
  const slow=cur.name==='sleepy'||cur.name==='sad'||name==='sleepy';
  cur={name,t0:now(),from:{...pose},blend:blend??(slow?1:.65)};
}

/* ---------- sound ---------- */
let ac,out,analyser,wave,muted=false;const raw={},buf={};
await Promise.all([...Object.keys(LINES),'beat'].map(async n=>{raw[n]=await (await fetch(`voice/${n}.mp3`)).arrayBuffer()}));
function wake(){
  if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();out=ac.createGain();out.connect(ac.destination);
    analyser=ac.createAnalyser();analyser.fftSize=512;analyser.connect(out);wave=new Uint8Array(analyser.fftSize);out.gain.value=muted?0:1}
  ac.resume().catch(()=>{});
}
async function load(n){return buf[n]||(buf[n]=await new Promise((ok,no)=>ac.decodeAudioData(raw[n].slice(0),ok,no)))}
let playing=[];
function start(b,voice){const s=ac.createBufferSource();s.buffer=b;const g=ac.createGain();g.gain.value=voice?1:.45;s.connect(g);g.connect(voice?analyser:out);s.start();playing.push(s);return s}
function chirp(freqs){freqs.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.11;o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.09,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.1);o.connect(g);g.connect(out);o.start(t);o.stop(t+.12)})}
let loud=0;
function loudness(){
  let v=0;if(analyser){analyser.getByteTimeDomainData(wave);let s=0;for(const x of wave)s+=(x-128)**2;v=Math.min(1,Math.sqrt(s/wave.length)/34)}
  loud+=(v-loud)*(v>loud?.45:.14);return loud;
}

/* ---------- acting out a reply ---------- */
let run=0,phase='idle',danceAt=0;
const wait=(s,id)=>new Promise((ok,no)=>setTimeout(()=>id===run?ok():no(),s*1000));
function stop(){run++;playing.forEach(s=>{try{s.stop()}catch{}});playing=[];danceAt=0;$('caption').textContent='';document.querySelectorAll('nav button').forEach(b=>b.classList.remove('on'))}
async function play(id,button){
  stop();wake();const me=run;button.classList.add('on');
  try{
    const voice=await load(id), beat=id==='dance'?await load('beat'):null;if(me!==run)return;
    phase='listen';$('state').textContent='Kiran is listening';chirp([660,990]);mood('listen',.6);await wait(1.1,me);
    phase='think';$('state').textContent='Kiran is thinking';chirp([520]);mood('think',.7);await wait(1.1,me);
    phase='speak';$('state').textContent='Kiran is talking';mood(ACT[id][0]);if(captions)$('caption').textContent=LINES[id];
    $('caption').dataset.text=LINES[id];start(voice,true);
    if(ACT[id][1]){await wait(voice.duration*.55,me);mood(ACT[id][1]);await wait(voice.duration*.45+.15,me)}
    else await wait(voice.duration+.15,me);
    if(beat){
      phase='dance';$('state').textContent='Dancing';$('caption').textContent='';mood('dance',.5);danceAt=now();start(beat,false);
      await wait(beat.duration-.4,me);danceAt=0;
    }
    phase='after';$('state').textContent='';await wait(1.6,me);
    phase='idle';mood('neutral',1);$('caption').textContent='';button.classList.remove('on');$('state').textContent='Tap something to say to Kiran';
  }catch(e){if(e){$('state').textContent="The sound didn't start. Tap the button again.";button.classList.remove('on');phase='idle';mood('neutral',1)}}
}
let captions=false;
$('cc').onclick=()=>{captions=!captions;$('cc').setAttribute('aria-pressed',captions);$('caption').textContent=captions&&phase==='speak'?$('caption').dataset.text:''};
$('mute').onclick=()=>{muted=!muted;$('mute').setAttribute('aria-pressed',muted);if(out)out.gain.value=muted?0:1};
document.querySelectorAll('nav button').forEach(b=>{b.disabled=false;b.onclick=()=>play(b.dataset.id,b)});
$('state').textContent='Tap something to say to Kiran';

/* ---------- each frame ---------- */
let glance={yaw:0,pitch:0,ant:0},goal={yaw:0,pitch:0,ant:0},nextGlance=now()+3;
const level={right:[0,0,0],left:[0,0,0]};let rim=.1,last=now();
function frame(){
  const t=now(),dt=Math.min(.1,t-last);last=t;
  const c=clips[cur.name],age=t-cur.t0,target=sample(c,age),u=mj(age/cur.blend);
  for(const k of KEYS)pose[k]=cur.from[k]+(target[k]-cur.from[k])*u;
  const v=loudness(), p={...pose};
  if(!reduce){
    if(t>nextGlance){nextGlance=t+4+Math.random()*4;goal=phase==='idle'?{yaw:(Math.random()-.5)*14,pitch:(Math.random()-.5)*5,ant:Math.random()*8}:{yaw:0,pitch:0,ant:0}}
    if(phase!=='idle')goal={yaw:0,pitch:0,ant:0};
    for(const k in glance)glance[k]+=(goal[k]-glance[k])*Math.min(1,dt*2.2);
    if(phase!=='dance'){
      p.lift+=1.1*Math.sin(t*1.57);p.yaw+=glance.yaw;p.pitch+=glance.pitch-1.8*v;
      p.ant_r+=2*Math.sin(t*1.57)+glance.ant+7*v;p.ant_l+=2*Math.sin(t*1.57+.6)+7*v;
    }
  }
  // stay inside what the arms can reach
  let M,legs;
  for(let i=0;i<8;i++){M=headMatrix(p.pitch,p.roll,p.yaw,p.lift);legs=solve(M);
    if(legs.every(l=>Math.abs(l.q)<=1&&Math.abs(l.a)<=53*D))break;
    for(const k of ['pitch','roll','yaw','lift'])p[k]=NEUTRAL[k]+(p[k]-NEUTRAL[k])*.92}
  turning.rotation.z=p.body*D;
  const H=M.clone().multiply(builtInv);head.matrix.copy(H);head.matrixWorldNeedsUpdate=true;
  legs.forEach((l,i)=>{
    const r=rest[i],n=i+1,axis=l.t.clone().cross(Z).normalize();
    const A=about(r.s,new THREE.Quaternion().setFromAxisAngle(axis,l.a-r.a));
    move('arm_'+n,A);move('horn_'+n,A);
    const q=new THREE.Quaternion().setFromUnitVectors(r.ball.clone().sub(r.low).normalize(),l.ball.clone().sub(l.low).normalize());
    const R4=about(r.low,q,l.low);move('rod_'+n,R4);move('ball_low_'+n,R4);
  });
  for(const [name,joint,val] of [['right','antenna_right_swing',p.ant_r],['left','antenna_left_swing',p.ant_l]]){
    const [o,a]=data.ax[joint],S=about(V(o),new THREE.Quaternion().setFromAxisAngle(V(a).normalize(),(val-B['ant_'+name[0]])*D));
    move('antenna_'+name,S);move('antenna_'+name+'_blade',S);
  }
  const gear=about(V(data.ax.gear_turn[0]),new THREE.Quaternion().setFromAxisAngle(Z,.5*p.body*D));
  move('gear_turning',gear);move('turn_horn',gear);

  // lights
  const li=c.lights||{segments:['rim'],brightness:.15};
  let want={right:[0,0,0],left:[0,0,0]},wr=li.segments.includes('rim')?li.brightness:.08;
  for(const s of li.segments){const [side,q]=s.split('_');if(q)want[side][['low','mid','high'].indexOf(q)]=li.brightness}
  if(phase==='idle'){const blink=(t%4.6)<.14?0:.55;want={right:[0,blink,0],left:[0,blink,0]}}
  if(phase==='speak'){const g=.35+.65*v;for(const s in want)want[s]=want[s].map((x,i)=>Math.max(x*g,i===1?g:v*.6));wr=.15+.85*v}
  if(danceAt){const beat=Math.floor((t-danceAt)/.6),hit=1-((t-danceAt)/.6%1)*.7;
    for(const s in want)want[s]=want[s].map((_,i)=>i===(s==='right'?beat%3:2-beat%3)?1:.15);wr=hit}
  for(const s in level)level[s]=level[s].map((x,i)=>x+(want[s][i]-x)*Math.min(1,dt*14));
  rim+=(wr-rim)*Math.min(1,dt*14);
  paintEyes(level);mats.rim.emissiveIntensity=.08+1.25*rim;spill.intensity=1400*rim;
  renderer.render(scene,camera);
}
renderer.setAnimationLoop(frame);
window.kiranReady=true;
