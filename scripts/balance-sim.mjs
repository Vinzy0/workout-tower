// Reference balance simulation for Tower card game (PRD 2.13). Run: node -e "import('./balance-sim-reference.mjs').then(m=>console.log(m.run(3,6,[],1,{a1:12,h1:32,aura:1,th:4})))"
// Chosen constants: enemy HP 60+32g, ATK 12+12g, DEF 2g; aura 1.0; tank HP lean 4.
const RAR=[1,1.15,1.3,1.5,1.8];const MUS=['chest','back','shoulders','biceps','triceps','quads','hams','core'];
const ROLE={biceps:'fighter',triceps:'fighter',chest:'mage',shoulders:'mage',core:'tank',back:'tank',quads:'healer',hams:'healer'};
const STYLES={fighter:['swordsman','archer'],mage:['fire','storm'],tank:['shield','hammer'],healer:['cleric','bell']};
const LEGEND={fighter:'kael',mage:'nyx',tank:'borra',healer:'liora'};
function rnd(seed){let s=seed;return()=>{s=(s*1664525+1013904223)>>>0;return s/2**32}}
export const P0={h0:60,h1:32,a0:12,a1:12,d1:2,twist:true,eraPerWorld:0.25,aura:1,th:4}
let P={...P0}
let LEAN={tank:{a:.3,d:.8,h:4},fighter:{a:1,d:.25,h:2},mage:{a:.6,d:.2,h:1.6},healer:{a:.25,d:.3,h:2}}
function unit(role,lvl,card){const p=(4+2*lvl)*RAR[card.r]*(1+P.eraPerWorld*(card.era-1))*(1+0.1*(card.s-1));const L=LEAN[role];
 return{role,style:card.st,p,atk:L.a*p,def:L.d*p,max:L.h*p,hp:L.h*p,heal:role=='healer'?0.5*p:0,guard:false}}
const dmg=(a,d)=>Math.max(1,Math.round(a-d/2));
function enemy(g,world){let e={hp:P.h0+P.h1*g,atk:P.a0+P.a1*g,def:P.d1*g,world};if(world==2){e.atk*=1.3;e.hp*=.85}return e}
export function battle(team,e,crit=false){e={...e,max:e.hp};team=team.map(u=>({...u}));let stun=false;
 for(let t=1;t<=30;t++){
  if(e.world==4){const f=team.find(u=>u.hp>0);if(f)f.hp-=0.05*f.max}
  if(e.world==5)e.hp=Math.min(e.max,e.hp+0.05*e.max)
  for(const u of team){if(u.hp<=0)continue;const nd=(a)=>{let d=dmg(a,e.def);if(e.world==3)d=Math.max(1,Math.round(d/2));return d};const sd=a=>dmg(a,e.def);
   if(u.role=='healer'){const alive=team.filter(x=>x.hp>0);
     if(u.style=='liora'){for(const x of alive)x.hp=Math.min(x.max,x.hp+0.6*u.heal)}
     else if(u.style=='bell'&&t%3==0){for(const x of alive)x.hp=Math.min(x.max,x.hp+0.5*u.heal)}
     else{const lo=alive.sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];let h=u.heal;if(u.style=='cleric'&&lo.hp<lo.max/2)h*=1.5;lo.hp=Math.min(lo.max,lo.hp+h)}
     continue}
   let d=0;
   if(u.style=='swordsman'){d=nd(u.atk)*(t%3==0?2:1)}
   else if(u.style=='archer'){d=t%2==0?Math.round(u.atk):nd(u.atk)}
   else if(u.style=='kael'){d=t%2==0?2*Math.round(u.atk):nd(u.atk)}
   else if(u.style=='fire'){d=t%3==0?sd(1.5*u.p):nd(u.atk)}
   else if(u.style=='nyx'){d=t%2==0?sd(1.5*u.p):nd(u.atk)}
   else if(u.style=='storm'){d=t%3==0?3*sd(0.6*u.p):nd(u.atk)}
   else {d=nd(u.atk);if(u.style=='hammer'&&t%3==0)stun=true;if(u.style=='shield'&&t%3==0)u.guard=true}
   if(crit&&t==1){d*=2;crit=false}
   e.hp-=d}
  if(e.hp<=0)return true
  if(stun){stun=false}else{
   const alive=team.filter(x=>x.hp>0);const targets=e.world==6?alive.slice(0,2):[alive[0]];
   const breath=e.world==7&&t%3==0;
   for(const f of (breath?alive:targets)){let d=dmg(breath?0.5*e.atk:e.atk,f.def);if(f.guard){d=0;f.guard=false}if(f.style=='borra')d=Math.round(d*.7);f.hp-=d}}
  if(!team.some(u=>u.hp>0))return false}
 return false}
export function run(perWeek,weeks,skip=[],seed=1,opts={}){P={...P0,...opts};LEAN.tank.h=P.th??4;const r=rnd(seed);
 const L={fighter:0,mage:0,tank:0,healer:0};const owned={};
 const best={fighter:{st:'swordsman',r:0,era:1,s:1},mage:{st:'fire',r:0,era:1,s:1},tank:{st:'shield',r:0,era:1,s:1},healer:{st:'cleric',r:0,era:1,s:1}};
 let world=1,stage=1,bag=[],beat=[],drops=0;
 for(let w=0;w<weeks;w++){const season=Math.floor(w/6)+1;
  for(let d=0;d<perWeek;d++){drops++;const nEx=w>=4?4:3;
  const floor=d<2?1:d==2?2:d==3?3:4;let rar=floor;if(r()<0.15&&rar<4)rar++;
  const ms=[];while(ms.length<nEx){if(!bag.length)bag=[...MUS,MUS[Math.floor(r()*8)]].sort(()=>r()-.5);const m=bag.pop();if(!ms.includes(m))ms.push(m)}
  const done=ms.filter(m=>!skip.includes(m));for(const m of done)L[ROLE[m]]++;
  if(done.length){const role=ROLE[done[Math.floor(r()*done.length)]];const st=rar==4?LEGEND[role]:STYLES[role][Math.floor(r()*2)];const key=st+rar;
   owned[key]=owned[key]||{st,r:rar,era:world,s:0};const c=owned[key];c.s=Math.min(5,c.s+1);c.era=Math.max(c.era,world);
   const score=x=>RAR[x.r]*(1+P.eraPerWorld*(x.era-1))*(1+0.1*(x.s-1));if(score(c)>=score(best[role]))best[role]=c}
  const team=['tank','fighter','mage','healer'].map(k=>unit(k,L[k],best[k]));const hp_=team[3].p*(P.aura??0.75);for(const u of team){u.max+=hp_;u.hp+=hp_}
  if(stage<=10){const g=(world-1)*10+stage;if(battle(team,enemy(g,P.twist?world:1))){if(stage==10)beat.push(drops);stage++}}
  if(stage>10&&world<season){world++;stage=1}}
  if(stage>10&&world<season+1&&w%6==5){world++;stage=1}}
 return {beat,world,stage}}

