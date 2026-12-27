import {buildKiran,makeStudio,clips as CLIPS,NEUTRAL} from './kiran.js';

const $=id=>document.getElementById(id), D=Math.PI/180;
(async()=>{
const LINES={
  hi:"Oh! Hi there! *giggles* I'm so happy you came. How are you?",
  name:"Hmm? My name? I'm Kiran! It means a ray of light.",
  joke:"Umm… okay, okay. Why did the robot go on holiday? To recharge! *laughs*",
  rough:"Ohh… *sighs* haan, some days are really heavy. I'm right here. Tell me.",
  night:"Mmm… *yawns* Good night. Sleep tight, okay?",
  dance:"Ooh, yay! This one's my favourite! Watch, watch! *giggles*"};
// when each feeling starts and ends inside a reply (seconds), made together with the recordings
const CUES={"hi": [[0, 0.42, "surprised"], [0.54, 1.2, "happy"], [1.28, 1.68, "giggle"], [1.86, 3.16, "happy"], [3.41, 4.21, "curious"]], "name": [[0, 0.55, "hmm"], [0.75, 1.46, "curious"], [1.81, 2.59, "proud"], [2.87, 4.68, "proud"]], "joke": [[0, 0.83, "hmm"], [1.05, 2.02, "curious"], [2.37, 4.21, "curious"], [5.01, 5.94, "happy"], [6.06, 7.19, "laugh"]], "rough": [[0, 0.8, "sad"], [1.0, 1.85, "sigh"], [2.2, 3.06, "sad"], [3.21, 5.13, "sad"], [5.73, 6.76, "curious"], [7.16, 7.99, "curious"]], "night": [[0, 0.75, "sleepy"], [1.0, 2.6, "yawn"], [2.95, 4.05, "sleepy"], [4.5, 6.09, "sleepy"]], "dance": [[0, 0.47, "surprised"], [0.55, 1.02, "happy"], [1.17, 2.37, "happy"], [2.52, 3.4, "surprised"], [3.45, 3.84, "giggle"]]};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- the same studio and robot as the main page ---------- */
const studio=makeStudio($('c')), robot=buildKiran();
studio.scene.add(robot.root);
const view={yaw:18,pitch:9};
let drag=null;
$('c').addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];$('c').setPointerCapture(e.pointerId)});
$('c').addEventListener('pointerup',()=>drag=null);$('c').addEventListener('pointercancel',()=>drag=null);
$('c').addEventListener('pointermove',e=>{if(!drag)return;
  view.yaw=Math.max(-150,Math.min(150,view.yaw+(drag[0]-e.clientX)*.35));
  view.pitch=Math.max(1,Math.min(35,view.pitch+(e.clientY-drag[1])*.2));
  drag=[e.clientX,e.clientY]});
/* fit Kiran into whatever space the heading and buttons leave */
function room(){
  const W=innerWidth,H=innerHeight,head=document.querySelector('header').getBoundingClientRect(),foot=document.querySelector('footer').getBoundingClientRect();
  if(W>H*1.25&&H<560){const r=foot.left-8;return {cx:r/2,cy:(head.bottom+H)/2,rw:r,rh:H-head.bottom}}
  const t=head.bottom+4,b=foot.top-4;return {cx:W/2,cy:(t+b)/2,rw:W*.94,rh:b-t};
}

/* ---------- movement ---------- */
const KEYS=['pitch','roll','yaw','lift','body','ant_r','ant_l'];
const REST={...NEUTRAL,ant_r:14,ant_l:26};
const mj=u=>{u=Math.max(0,Math.min(1,u));return u*u*u*(10-15*u+6*u*u)};
function full(clip){let v={...REST};return clip.keys.map(k=>{v={...v,...k};return v})}
const clips=Object.fromEntries(Object.entries(CLIPS).map(([n,c])=>[n,{...c,f:full(c)}]));
function sample(c,t){
  const f=c.f,end=f[f.length-1].t;
  if(c.loop&&end>0)t%=end;
  let i=0;while(i<f.length-1&&f[i+1].t<=t)i++;
  const a=f[i],b=f[i+1];if(!b)return {...a};
  const u=mj((t-a.t)/(b.t-a.t));return Object.fromEntries(KEYS.map(k=>[k,a[k]+(b[k]-a[k])*u]));
}
let cur={name:'neutral',t0:0,from:{...REST},blend:1}, pose={...REST};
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
let run=0,phase='idle',danceAt=0,act=null;
const wait=(s,id)=>new Promise((ok,no)=>setTimeout(()=>id===run?ok():no(),s*1000));
function stop(){run++;playing.forEach(s=>{try{s.stop()}catch{}});playing=[];danceAt=0;act=null;$('caption').textContent='';document.querySelectorAll('nav button').forEach(b=>b.classList.remove('on'))}
async function play(id,button){
  stop();wake();const me=run;button.classList.add('on');
  try{
    const voice=await load(id), beat=id==='dance'?await load('beat'):null;if(me!==run)return;
    phase='listen';$('state').textContent='Kiran is listening';chirp([660,990]);mood('listen',.6);await wait(1.1,me);
    phase='think';$('state').textContent='Kiran is thinking';chirp([520]);mood('think',.7);await wait(1.1,me);
    phase='speak';$('state').textContent='Kiran is talking';if(captions)$('caption').textContent=LINES[id];
    $('caption').dataset.text=LINES[id];start(voice,true);
    act={list:CUES[id],t0:ac.currentTime,at:-1,fx:null};
    await wait(voice.duration+.15,me);act=null;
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

/* ---------- laughs, sighs, yawns: small movements on top of the mood ---------- */
const FEELINGS=['happy','curious','proud','sad','sleepy','surprised'];
function feel(p){
  if(!act)return 1;
  const t=ac.currentTime-act.t0;let glow=1;
  act.list.forEach(([from,to,kind],i)=>{
    if(i>act.at&&t>=from){act.at=i;if(FEELINGS.includes(kind)&&cur.name!==kind)mood(kind);if(kind==='hmm'&&cur.name!=='think')mood('think',.5)}
    if(t<from||t>to+.25||reduce)return;
    const u=Math.min(1,(t-from)/(to-from)),fade=Math.min(1,(t-from)*8,Math.max(0,to+.25-t)*4),arc=Math.sin(Math.PI*u);
    if(kind==='giggle'||kind==='laugh'){const big=kind==='laugh'?1:.6,shake=Math.sin((t-from)*38);
      p.lift+=3.2*big*shake*fade;p.pitch-=4*big*fade;p.roll+=2.5*big*Math.sin((t-from)*13)*fade;
      p.ant_r+=14*big*shake*fade;p.ant_l-=14*big*shake*fade;glow=1+.6*shake*fade}
    else if(kind==='hmm'){p.roll+=9*arc;p.ant_r+=16*arc}
    else if(kind==='sigh'){p.lift+=(u<.3?3*u/.3:3-9*(u-.3)/.7)*fade;p.pitch+=6*u*fade;glow=1-.4*u*fade}
    else if(kind==='yawn'){p.pitch-=11*arc;p.lift+=6*arc;p.roll+=4*arc;p.ant_r+=28*arc;p.ant_l+=28*arc;glow=1-.55*arc}
  });
  return glow;
}

/* ---------- each frame ---------- */
let glance={yaw:0,pitch:0,ant:0},goal={yaw:0,pitch:0,ant:0},nextGlance=now()+3;
const level={right:[0,0,0],left:[0,0,0]};let rim=.3,last=now();
function frame(){
  const t=now(),dt=Math.min(.05,t-last);last=t;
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
  const glow=feel(p);
  robot.pose({...p,antr:p.ant_r,antl:p.ant_l});

  // lights
  const li=c.lights||{segments:['rim'],brightness:.15};
  let want={right:[0,0,0],left:[0,0,0]},wr=li.segments.includes('rim')?li.brightness:.25;
  for(const s of li.segments){const [side,q]=s.split('_');if(q)want[side][['low','mid','high'].indexOf(q)]=li.brightness}
  if(phase==='idle'){const blink=(t%4.6)<.14?0:1;want={right:[.5*blink,blink,.5*blink],left:[.5*blink,blink,.5*blink]};wr=.6}
  if(phase==='speak'){const g=.35+.65*v;for(const s in want)want[s]=want[s].map((x,i)=>Math.max(x*g,i===1?g:v*.8));wr=.25+.75*v}
  if(danceAt){const beat=Math.floor((t-danceAt)/.6),hit=1-((t-danceAt)/.6%1)*.7;
    for(const s in want)want[s]=want[s].map((_,i)=>i===(s==='right'?beat%3:2-beat%3)?1:.15);wr=hit}
  for(const s in level)level[s]=level[s].map((x,i)=>x+(want[s][i]-x)*Math.min(1,dt*14));
  rim+=(wr-rim)*Math.min(1,dt*14);
  const lit={};for(const s in level)lit[s]=level[s].map(x=>Math.max(0,Math.min(1,x*glow)));
  robot.lights(lit,Math.min(1,rim*glow));
  studio.size();
  studio.frame({az:view.yaw,el:view.pitch,y:2.75,h:6.2,w:4.4,...room()});
  studio.render(dt);
}
studio.renderer.setAnimationLoop(frame);
window.kiranReady=true;
})();
