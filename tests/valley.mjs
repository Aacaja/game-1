// Lightpanda exercises actual DOM and game simulation. No GPU in this test.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const read=file=>readFileSync(new URL('../demo/'+file,import.meta.url),'utf8');
const harness=`
window.onerror=(msg,url,line,col,error)=>{document.title=msg+' '+line+' '+error?.stack};
window.requestAnimationFrame=()=>0;
window.setInterval=()=>0;
const noop=()=>{};
const memory=new Map();
Object.defineProperty(window,'localStorage',{value:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}});
HTMLCanvasElement.prototype.getContext=function(){
 const gradient={addColorStop:noop};
 return new Proxy({canvas:this,getShaderParameter:()=>true,getProgramParameter:()=>true,
 createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
 getImageData:()=>({data:new Uint8ClampedArray(this.width*this.height*4)})},
 {get(o,k){return k in o?o[k]:noop}});
};
`;
const exercise=`
try{
 const check=(b,t)=>{if(!b)throw Error(t)};
 audioOn=false;
 byId('startBtn').click();check(demoStarted,'start');
 tick(performance.now()+17);
 const poseCheck=()=>{
   actors.advance(.01);actors.pose();
   check(actors.meshes.some(m=>m.n>0)&&actors.meshes.every(m=>m.n*20<=m.instances.length&&m.instances.subarray(0,m.n*20).every(Number.isFinite)),'invalid joint transforms');
 };
 poseCheck();
 toggleJournal();check(isModalOpen(),'pause');
 if(!creative){
   byId('guideBtn').click();
   check(!byId('fieldGuide').hidden&&byId('fieldGuide').querySelectorAll('canvas').length===4&&byId('fieldGuide').textContent.includes('魔导铳'),'bestiary');
   byId('guideBtn').click();check(!byId('travelNotes').hidden,'travel notes');
 }else check(byId('guideBtn').hidden,'creative journal');
 byId('btnMode').click();check(isBuildMode&&!isModalOpen(),'build');
 render(1);byId('btnMode').click();
 byId('btnBlueprint').click();render(2);byId('bpExitBtn').click();
 Studio.show('mods');check(isModalOpen(),'studio');byId('readCode').click();
 check(Works.registry.some(d=>d.id==='atelier.breathe'),'load via editor');
 Studio.close();
 let rejected=0;
 for(const bad of [['noSuchOp',1],['if',2],['gt','window',1],999]){
   try{Works.register({id:'test.invalid',color:1,name:'bad',expr:bad})}catch{rejected++}
 }
 check(rejected===4,'reject invalid programs');
 const module={id:'test.wall',name:'自制墙灯',effect:'lamp',color:3,expr:['or','back','switch']};
 Works.register(module);
 const pos={x:1,y:2,z:1};
 const wall={w:2,h:1,d:1,blocks:['switch','test.wall'].map((id,x)=>({x,y:0,z:0,t:BLK.MACHINE,m:Works.meta(id),f:0}))};
 const plan=Studio.unpack(JSON.parse(JSON.stringify(Studio.bundle(wall))));
 Studio.paste(plan,pos,1);
 const src=vIdx(1,2,1),dest=vIdx(1,2,2);
 check((vMeta[dest]&3)===2,'rotate');
 Works.toggle(src);Works.step(.2);check(Works.value(src)===1&&!Works.value(dest),'synchronous');
 Works.step(.2);check(Works.value(dest)===1,'relay');
 check(saveJourney(),'save devices');Works.toggle(src);Works.step(.2);restoreJourney();
 check(Works.switches.has(src)&&Works.value(dest)===1,'restore device state');
 let blocked=false;
 try{Studio.paste(plan,pos,0)}catch{blocked=true}
 check(blocked&&!getV(2,2,1),'atomic paste');
 Studio.undo();check(!getV(1,2,1)&&!getV(1,2,2),'undo paste');
 if(creative){
   check(VW===48&&VH===16&&!enemies.length,'creative world');
   const oldPlayer={...player},oldHit=rayPick.hit;
   Object.assign(player,{x:3.5-HALF_X,z:3.5-HALF_Z,y:2,grounded:true,airJumpsLeft:1,stamina:100});
   triggerPrimaryAttack();check(!player.attackAnim,'creative is peaceful');poseCheck();
   Traversal.jump();check(!player.grounded&&player.vy>0,'jump');
   Traversal.jump();check(player.airJumpsLeft===0,'air jump');
   player.vy=-8;keys.Space=true;Traversal.update(.01,0,0,0);keys.Space=false;
   check(player.gliding&&player.vy===-3.6&&player.stamina<100,'glide');poseCheck();
   rayPick.hit={x:7,y:1,z:3};Traversal.hook();check(player.grapple,'hook');
   Traversal.jump();check(!player.grapple&&player.vy>0,'detach');
   setV(3,4,3,BLK.STONE);player.vy=14;Traversal.vertical(.05);
   check(player.y<2.5&&player.y>2.49&&player.vy===0,'solid ceiling');
   setV(3,4,3,BLK.PLATFORM);player.vy=14;Traversal.vertical(.05);
   check(player.y>3,'pass through platform');setV(3,4,3,BLK.AIR);
   const startX=3.5-HALF_X;
   const resetHook=()=>{
     Object.assign(player,{x:startX,y:2,z:3.5-HALF_Z,hookCd:0,stamina:100,vy:0});
     Traversal.hook();check(player.grapple,'grapple start');
   };
   for(const dt of [1/90,1/144]){
     resetHook();
     for(let i=0;i<100&&player.grapple;i++){Traversal.update(dt,0,0,0);Traversal.vertical(dt)}
     check(!player.grapple&&Math.abs(player.x-startX-4)<.001&&Math.abs(player.y-2)<.001,'grapple arrival '+dt);
   }
   resetHook();setV(3,4,3,BLK.STONE);
   for(let i=0;i<8&&player.grapple;i++){Traversal.update(.01,0,0,0);Traversal.vertical(.01)}
   check(!player.grapple&&player.vy===0&&player.y<2.5,'grapple ceiling cancel');
   setV(3,4,3,BLK.AIR);setV(4,3,3,BLK.STONE);
   Object.assign(player,{x:startX+.2,grounded:false,coyote:0,airJumpsLeft:0});
   Traversal.jump();check(player.vx<0&&player.vy>0&&player.wallCd>0,'kick away from wall');
   setV(4,3,3,BLK.AIR);
   triggerDash(1,0);check(player.dashTimer>0,'air dash');poseCheck();
   // Dispatch the keyboard bindings, including release events, across real tick substeps.
   const keyboard=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code}));
   const tap=code=>{keyboard(code,true);keyboard(code,false)};
   const reset=()=>{
     Object.assign(player,oldPlayer,{x:startX,z:3.5-HALF_Z,y:2,grounded:true,stamina:100,airJumpsLeft:1});
     cam.yaw=cam.targetYaw=0;
   };
   const runFrames=(hz,n)=>{for(let i=0;i<n;i++)tick(lastT+1000/hz)};
   const runs=[];
   for(const hz of [30,120]){
     reset();
     rayPick.hit={x:8,y:1,z:3};tap('KeyX');runFrames(hz,hz/10);
     check(player.grapple&&player.y>2,'key hook '+hz);
     tap('Space');keyboard('KeyD',true);tap('ShiftLeft');runFrames(hz,hz/10);
     check(!player.grapple&&player.dashTimer>0&&player.x>startX+2&&player.stamina===64,'detach dash '+[hz,player.dashTimer,player.x-startX,player.stamina,player.grapple,keys.KeyD]);
     runFrames(hz,hz/5);keyboard('KeyD',false);
     runs.push(player.x-startX);
   }
   check(Math.abs(runs[0]-runs[1])<.14,'dash travel '+runs);
   reset();
   for(let x=3;x<=6;x++)setV(x,4,3,BLK.STONE);
   tap('Space');runFrames(60,6);
   check(player.y<2.5&&player.vy<=0,'corridor jump');
   runFrames(60,22);rayPick.hit={x:7,y:1,z:3};tap('KeyX');runFrames(60,6);
   check(!player.grapple&&player.y<2.5,'corridor hook');
   reset();
   for(let x=4;x<=6;x++)setV(x,2,3,BLK.STONE,1);
   keyboard('KeyD',true);runFrames(60,15);keyboard('KeyD',false);
   check(player.x>startX+1&&player.y===2.5,'walk on slab under ceiling');
   tap('Space');runFrames(60,3);
   check(player.y===2.5&&player.grounded,'flush ceiling blocks ascent');
   for(let x=4;x<=6;x++)setV(x,2,3,BLK.AIR);
   for(let x=3;x<=6;x++)setV(x,4,3,BLK.AIR);
   reset();setV(3,4,3,BLK.ROOF);player.y=6;player.grounded=false;
   runFrames(60,30);check(player.grounded&&Math.abs(player.y-5.1)<.001,'stand on roof');
   setV(3,4,3,BLK.AIR);
   reset();setV(3,3,3,BLK.PLATFORM);
   tap('Space');runFrames(60,42);
   check(player.grounded&&player.y===3.25,'land on platform');
   tap('KeyC');runFrames(60,25);
   check(player.grounded&&player.y===2,'drop through platform');setV(3,3,3,BLK.AIR);
   reset();Object.assign(player,{y:2.35,vy:-5,grounded:false,coyote:0,airJumpsLeft:0});
   tap('Space');runFrames(60,6);
   check(!player.grounded&&player.vy>0&&!player.jumpBuffer,'buffered jump on landing');
   reset();setV(4,3,3,BLK.STONE);
   Object.assign(player,{x:startX+.2,y:2.2,grounded:false,coyote:0});
   tap('Space');runFrames(60,4);
   check(player.x<startX&&player.vy>0&&player.stamina===88,'wall rebound');
   setV(4,3,3,BLK.AIR);
   Object.assign(player,oldPlayer);rayPick.hit=oldHit;
   const [bridge,vault,farm,door,music]=Studio.examples();
   check(Works.cells.length>=20,'editable landmark');
   for(const {bp} of Studio.examples())Studio.unpack(Studio.bundle(bp));
   Studio.paste(farm.bp,{x:5,y:2,z:5},0);
   Studio.paste(door.bp,{x:10,y:2,z:5},0);
   Studio.paste(music.bp,{x:14,y:2,z:5},0);
   player.x=10.5-HALF_X;player.z=5.5-HALF_Z;
   let lit=false;
   for(let n=0;n<400;n++){
     Works.step(.05);valley.step(.05);
     if(Works.value(vIdx(16,3,6)))lit=true;
   }
   check(lit,'wave');
   check(Works.open(11,2,5)&&Works.open(11,3,5),'sensor gate');
   check(valley.harvest[1]>0,'automatic harvest');
   player.x=0;player.z=0;
   for(let n=0;n<5;n++)Works.step(.2);
   check(!Works.open(11,2,5)&&!Works.open(11,3,5),'gate closed');
   setV(22,2,21,BLK.MACHINE,Works.meta('switch'));
   setV(23,2,21,BLK.MACHINE,Works.meta('beam'));
   recomputeWorld();Works.toggle(vIdx(22,2,21));Works.step(.2);Works.step(.2);
   check(lightG[vIdx(24,2,21)]>50,'emitter');
   Studio.paste(bridge.bp,{x:10,y:3,z:12},0);
   Works.toggle(vIdx(10,3,12));Works.step(.2);Works.step(.2);
   check(bridges.has(vIdx(14,3,12))&&bridges.has(vIdx(17,3,13)),'reflected path');
   check(getSupportHeight(14.5-HALF_X,12.5-HALF_Z,3.5,true)===3.5,'bridge support');
   Works.toggle(vIdx(10,3,12));Works.step(.2);Works.step(.2);
   check(!bridges.has(vIdx(14,3,12)),'power loss');
   Studio.paste(vault.bp,{x:20,y:2,z:36},0);
   Works.toggle(vIdx(20,2,36));for(let n=0;n<4;n++)Works.step(.2);
   check(!Works.open(24,2,36),'single key');
   Works.toggle(vIdx(28,2,36));for(let n=0;n<4;n++)Works.step(.2);
   check(Works.open(24,2,36),'dual key');
   setV(30,2,24,BLK.MACHINE,Works.meta('solar'));recomputeWorld();Works.step(.2);
   check(Works.value(vIdx(30,2,24)),'sun');
   setV(30,4,24,BLK.STONE);recomputeWorld();Works.step(.2);
   check(!Works.value(vIdx(30,2,24)),'occlusion');
   render(4);check(saveJourney(),'creative save');
 }else{
 check(getSupportHeight(-8,4.5,6,true)===6&&getSupportHeight(-9,4.5,6,true)<5.2,'cottage ridge and slope');
 check(getSupportHeight(-8,4.5,2,true)===2,'floor beneath cottage');
 // Force casts via the regular simulation. No damage rolls affect these assertions.
 const savedPlayer={...player},roster=enemies,oldCam={...cam};
 for(const base of roster.slice(0,3)){
   const e={...base,x:8.5,y:2,z:4.5,timer:0};
   enemies=[e];
   Object.assign(player,{x:e.x,y:e.y,z:e.z+(e.kind==='stalker'?4:1.5),hp:player.maxHp,iFrames:0});
   projectiles=[];update(.01);check(e.telegraph>0,'monster windup '+e.kind);
   if(e.kind==='stalker')player.x+=2;
   for(let i=0;i<80&&e.telegraph>0;i++)update(.01);
   check(e.recoil>0,'monster recoil '+e.kind);poseCheck();
   if(e.kind==='stalker')check(projectiles.length===1&&Math.abs(projectiles[0].vx)<1e-5,'locked stalker shot');
   else check(player.hp<player.maxHp,'melee hit '+e.kind);
   e.brokenTimer=3.6;e.shield=0;poseCheck();
 }
 let guardian={...roster[3]};
 enemies=[guardian];player.hp=player.maxHp;
 const startCast=(range,hp=guardian.maxHp)=>{
   Object.assign(guardian,{hp,aggro:false,phase2:false,telegraph:0,timer:0,impact:0,brokenTimer:0,shield:guardian.maxShield});
   Object.assign(player,{x:guardian.x,y:3,z:guardian.z+range,vy:0,iFrames:0,grounded:true});
   projectiles=[];hitstop=slowMo=0;update(.01);
   check(guardian.telegraph>0&&guardian.aggro&&guardian.aim===0,'begin cast '+range);
   render(2);poseCheck();
   check(byId('bossBarWrap').dataset.state==='cast','cast cue');
 };
 const advanceCast=()=>{
   for(let i=0;i<100&&guardian.telegraph>0;i++)update(.01);
   check(guardian.telegraph===0&&guardian.impact>0,'cast resolves');
 };
 startCast(2.6);
 guardian.telegraph=.2;player.skillCd=3;triggerDash(1,0);
 check(player.stamina===player.maxStamina&&!player.skillCd,'perfect dodge inside slam');
 Object.assign(player,savedPlayer);
 startCast(5);
 guardian.telegraph=.2;player.skillCd=3;triggerDash(1,0);
 check(player.stamina<player.maxStamina&&player.skillCd===3,'ranged windup alone is not a hit');
 Object.assign(player,savedPlayer);
 startCast(2.6);
 player.z=guardian.z+4.21;advanceCast();check(player.hp===player.maxHp,'outside slam');
 startCast(2.6);
 player.z=guardian.z+4.19;advanceCast();check(player.hp<player.maxHp,'inside slam');
 startCast(5);
 guardian.hp=guardian.maxHp*.4;
 player.x+=3;
 check(saveJourney(),'save locked cast');
 restoreJourney();guardian=enemies[0];
 advanceCast();
 check(!guardian.phase2&&projectiles.length===5&&Math.abs(projectiles[2].vx)<1e-6&&projectiles[2].vz>8,'fan stays committed through movement, save and phase change');
 for(let n=0;n<45;n++)update(.01);
 check(guardian.phase2,'overload after recovery');
 startCast(5,200);advanceCast();
 check(projectiles.length===8&&projectiles.every((p,k)=>Math.abs(p.vx-8.8*Math.sin(k*Math.PI/4))<1e-6&&Math.abs(p.vz-8.8*Math.cos(k*Math.PI/4))<1e-6),'radial volley');
 startCast(5,200);
 delete guardian.aim;delete guardian.yaw;delete guardian.impact;guardian.atkType=1;guardian.telegraph=.02;
 check(saveJourney(),'legacy cast');restoreJourney();guardian=enemies[0];
 check(guardian.atkType===2&&guardian.telegraph>.7&&Number.isFinite(guardian.yaw),'v1 cast migration');
 player.z=8;update(.01);check(!guardian.aggro&&guardian.telegraph===0,'leash cancels cast');
 startCast(5);
 damageEnemy(guardian,.1,0,0,false,guardian.shield);
 poseCheck();render(3);
 check(guardian.telegraph===0&&guardian.brokenTimer===3.6&&!guardian.shield&&byId('bossBarWrap').dataset.state==='break','interrupt and expose core');
 for(let i=0;i<410;i++)update(.01);
 check(!projectiles.length&&!guardian.brokenTimer&&guardian.shield===guardian.maxShield&&!guardian.telegraph,'shield recovery grace');
 guardian.maxShield=guardian.shield=14;poseCheck();
 enemies=roster;Object.assign(player,savedPlayer);Object.assign(cam,oldCam);bossMusicActive=false;
 toggleJournal();byId('guideBtn').click();check(byId('fieldGuide').textContent.includes('已击败')===false,'journal reflects living foes');toggleJournal();
 equipFromBag(0);check(heroStats.effects.has('double_jump'),'equipment');
 renderForgeModal();doForgeCraft('weapon',20);
 check(manaShards===40,'forge');
 for(let x=18;x<=23;x++)setFiber(x,1,21,true);
 setV(18,2,21,BLK.CRYSTAL,2<<2);recomputeWorld();
 check(valley.channel(vIdx(23,2,21))===1,'buried fiber');
 setFiber(20,1,21,false);recomputeWorld();
 check(valley.channel(vIdx(23,2,21))===-1,'disconnect');
 setFiber(20,1,21,true);recomputeWorld();
 check(valley.channel(vIdx(23,2,21))===1,'reconnect');
 setV(23,2,21,BLK.BEACON,2);recomputeWorld();
 player.x=10.5;player.z=9.5;player.hp=50;valley.cooldown=0;valley.pulse(.1);
 check(player.hp===57,'beacon healing');
 setV(18,2,21,BLK.AIR);recomputeWorld();

 player.x=7.5;player.z=7.5;player.y=2;player.grounded=true;
 for(const c of [1,2,4]){
   valley.farm();setV(19,2,19,BLK.CRYSTAL,(c<<2)|1);recomputeWorld();
   for(let n=0;n<245;n++)valley.step(.05);
   render(3);valley.farm();
 }
 check(!valley.target(),'garden '+valley.harvest);
 player.x=-.5;player.z=-6;player.y=3;
 damageEnemy(enemies[3],100,0,0,true,10);
 check(valley.cleared&&quests.boss.done,'boss');
 toggleJournal();byId('guideBtn').click();check(byId('fieldGuide').textContent.includes('已击败'),'journal after victory');toggleJournal();
 check(saveJourney(),'save');valley.rank=19;manaShards=0;setV(19,2,19,0);
 restoreJourney();check(valley.rank===0&&manaShards>0&&getV(19,2,19)===BLK.CRYSTAL,'restore');
 Expedition.next();check(valley.rank===1&&!valley.cleared&&enemies[3].hp>1050,'next');
 // Isolation between home, roaming and encounters in one real v1 save.
 const go=(x,y,z)=>{
   Object.assign(player,{x,y,z,vx:0,vy:0,vz:0,grounded:true,iFrames:0,grapple:null,dashTimer:0});
   hitstop=slowMo=0;update(.01);
 };
 const key=code=>{
   for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code,key:code}));
 };
 const town=Regions.at({x:1.99,z:-3});
 check(town!==Regions.at({x:2,z:-3})&&town!==Regions.at({x:1,z:-3.001}),'area edges');
 go(1.8,2.5,3.5);
 check(Regions.home()&&!byId('peaceBar').hidden&&byId('combatBar').classList.contains('hidden'),'bridge safety');
 const hp=player.hp,enemyHealth=enemies[0].hp;
 for(let i=0;i<220;i++)update(.01);
 triggerPrimaryAttack();key('KeyF');damageEnemy(enemies[0],100,0,0);hurtPlayer(80,null);
 check(player.hp===hp&&enemies[0].hp===enemyHealth&&!player.attackAnim&&!player.skillCd&&enemies[0].x===4.5,'no attacks or pursuit in town');
 const backup=JSON.parse(localStorage.getItem(saveKey));
 delete backup.valley.roaming;
 Object.assign(backup.enemies[0],{x:-1,z:3,telegraph:.2,hp:74});
 localStorage.setItem(saveKey,JSON.stringify(backup));restoreJourney();
 check(!valley.roaming&&enemies[0].x===4.5&&enemies[0].hp===74&&!enemies[0].telegraph,'old v1 enemy evicted');
 go(-3.6,2,5.55);
 key('Escape');byId('tripMode').click();key('Escape');
 check(valley.roaming&&JSON.parse(localStorage.getItem(saveKey)).valley.roaming,'departure saved');
 const beforeChest=manaShards;
 for(const c of worldChests){
   go(c.x,c.y,c.z);key('KeyE');key('KeyE');
   check(c.opened,'peaceful treasure');
 }
 check(manaShards===beforeChest+60&&Expedition.records()[1].includes('✓'),'treasure once per world');
 go(-.5,3,-6);
 key('Escape');check(byId('tripMode').disabled,'away switch disabled');Regions.toggle();key('Escape');
 check(saveJourney(),'roam save');valley.roaming=false;restoreJourney();
 for(let n=0;n<240;n++)update(.01);
 check(valley.roaming&&!bossMusicActive&&!enemies.some(Regions.visible)&&!projectiles.length&&player.hp===hp,'roam persists in temple');
 go(-3.6,2,5.55);key('Escape');byId('tripMode').click();key('Escape');
 go(3,2,3.5);
 check(Regions.fighting()&&byId('peaceBar').hidden&&!byId('combatBar').classList.contains('hidden'),'east combat bar');
 enemies[0].hp=enemies[0].maxHp;
 triggerPrimaryAttack();check(player.attackAnim>0,'armed attack');poseCheck();
 const foe=enemies[0],remaining=foe.hp;
 hitstop=slowMo=0;
 const bolt={x:2.02,y:3,z:5,vx:-9,vz:0,dmg:10,life:1};
 const rune={x:4,y:2,z:3.5,radius:3,timer:.22,maxTimer:.22,col:[1,0,0]};
 projectiles.push(bolt);runeZones.push(rune);
 for(const code of ['KeyB','Tab','KeyV']){
   key(code);update(.03);key(code);
   check(rune.timer===.22&&bolt.life===1&&foe.hp===remaining,'tools suspend damage '+code);
 }
 update(.01);check(!projectiles.includes(bolt)&&rune.timer<.22,'projectile dissipates at border');
 afterimages.push({x:4,y:2,z:3.5,life:.1,explode:true});
 go(1.8,2.5,3.5);
 check(!afterimages.length&&!projectiles.length&&!runeZones.length&&foe.hp===remaining&&foe.shield===foe.maxShield,'retreat '+[afterimages.length,projectiles.length,runeZones.length,foe.hp,remaining,foe.shield,foe.maxShield,player.x,player.z]);
 const originalBeacons=beaconEval;
 const tower={x:16,y:2,z:15,status:2,filter:1};
 beaconEval=new Map([[1,tower]]);
 valley.cooldown=0;valley.pulse(.1);
 check(foe.hp===remaining,'town cannot fire field tower');
 go(3,2,3.5);
 tower.x=14;valley.cooldown=0;valley.pulse(.1);
 check(foe.hp===remaining,'safe tower cannot attack across bridge');
 tower.x=16;valley.cooldown=0;valley.pulse(.1);
 check(foe.hp<remaining,'field tower fires in active area');
 beaconEval=originalBeacons;
 const guardianHP=enemies[3].hp;
 damageEnemy(enemies[3],100,0,0);check(enemies[3].hp===guardianHP,'cannot hit another district');
 hurtPlayer(10000,foe);check(Regions.home()&&player.hp===player.maxHp&&!bossMusicActive,'respawn');
 // Defeat before harvesting, then claim exactly once. Chests survive the reset.
 go(-.5,3,-6);damageEnemy(enemies[3],100,0,0,true,14);
 check(quests.boss.done&&!valley.cleared,'defeat alone');
 go(-3.6,2,5.55);const balance=manaShards,bagSize=inventory.length;
 for(const color of [2,1,0])Expedition.harvest(color);
 Expedition.settle();Expedition.defeat();
 check(valley.cleared&&manaShards===balance+104&&inventory.length===bagSize+1,'either order, one reward');
 Expedition.next();check(worldChests.every(c=>c.opened)&&valley.target()===3,'permanent discoveries');
 }
 document.title=creative?'PASS creative':'PASS valley';
}catch(error){document.title=String(error)}
`;
const html=(process.argv[3]?readFileSync(process.argv[3],'utf8'):read('index.html')).replace(/<link[^>]*>/g,'').replace(/<script src="(.*?)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
.replace('<head>','<head><script>'+harness+'</script>').replace('</body>','<script>'+exercise+'</script></body>');
for(const mode of ['valley','creative']){
const result=spawnSync(process.argv[2]||'lightpanda',['fetch','--dump','html','--dump-selector','title','data:text/html;base64,'+Buffer.from(html.replace("location.hash==='#creative'",String(mode==='creative'))).toString('base64')],{encoding:'utf8',timeout:15000,env:{...process.env,LIGHTPANDA_DISABLE_TELEMETRY:'true'}});
console.log(result.error||result.stderr,result.stdout);
if(!result.stdout?.includes('PASS '+mode))process.exitCode=1;
}
