// Light gardens grow on the existing voxel grid. No second lighting simulation.
const valley = {
  time:0, roaming:false, rank:0, harvest:[0,0,0], gardens:[], wins:0, cleared:false,
  day(){return .5+.5*Math.cos(this.time*Math.PI/120)},
  color(i){return [1,2,4][i]},
  target(){return [1,2,4].filter((_,i)=>!this.harvest[i]).length},
  plot(){
    const x=Math.floor(player.x+HALF_X),z=Math.floor(player.z+HALF_Z),y=Math.round(player.y);
    return {x,y,z,id:vIdx(x,y,z)};
  },
  channel(id){
    const levels=[lightR[id],lightG[id],lightB[id]];
    const peak=Math.max(...levels);
    return peak<20?-1:levels.indexOf(peak);
  },
  farm(){
    const cell=this.plot(), i=this.gardens.findIndex(g=>g.id===cell.id);
    const g=this.gardens[i];
    if(g){
      if(g.age<12){
        if(this.channel(g.id)<0) return spawnBreakPopup('在花旁放魔晶，或用光缆接入光源');
        return spawnBreakPopup('还需 '+Math.ceil(12-g.age)+' 秒');
      }
      this.gardens.splice(i,1);
      const c=g.crop;
      Expedition.harvest(c);
      if(c===1)potions++;
      if(c===2)player.skillCd=0;
      if(c===0){player.buffTimer=24;player.buffColor=1;player.buffName='赤焰花'}
      spawnParticles(player.x,player.y+.4,player.z,maskToRgb(this.color(c)),22);
      SFX.loot();
      spawnBreakPopup(['赤焰花 · 火附魔 24 秒','青露花 · 药水 +1','蓝星花 · 技能就绪'][c]+'   ◆ +8');
    }else{
      if(!player.grounded||!inBounds(cell.x,cell.y,cell.z)||getV(cell.x,cell.y,cell.z)||
        ![BLK.DIRT,BLK.GRASS,BLK.COBBLE,BLK.WOOD,BLK.STONE,BLK.OBSIDIAN].includes(getV(cell.x,cell.y-1,cell.z)))
        return spawnBreakPopup('在空旷的地面播种');
      this.gardens.push({...cell,age:0,crop:-1});
      SFX.block(false);
      spawnBreakPopup(this.channel(cell.id)<0?'种下光芽 · B 建造，在旁边放魔晶':'光芽开始生长');
    }
    renderQuests(); saveJourney();
  },
  arcs:[], cooldown:0,
  pulse(dt){
    this.arcs=this.arcs.filter(a=>(a.life-=dt)>0);
    if(Regions.editing())return;
    this.cooldown-=dt;
    if(this.cooldown>0)return;
    this.cooldown=2.4;
    const fired=new Set();
    for(const b of beaconEval.values()){
      const c=b.filter,x=b.x-HALF_X+.5,y=b.y+.68,z=b.z-HALF_Z+.5;
      if(b.status!==2||![1,2,4].includes(c)||fired.has(c)||Math.hypot(x-player.x,z-player.z,y-player.y)>6)continue;
      if(c!==2&&(!Regions.fighting()||Regions.at({x,z})!==Regions.arena()))continue;
      const target=c===2?player:enemies.find(e=>Regions.target(e)&&Math.hypot(e.x-x,e.z-z,e.y-y)<4.5);
      if(!target)continue;
      if(c===2){
        if(player.hp===player.maxHp)continue;
        const heal=Math.min(7,player.maxHp-player.hp);
        player.hp+=heal;spawnDmgNum(player.x,player.y+1,player.z,'+'+heal,'#70ffc2');
      }else if(c===1)damageEnemy(target,.4,0,0,false,1);
      else target.slow=2;
      fired.add(c);
      this.arcs.push({x,y,z,tx:target.x,ty:target.y+.82,tz:target.z,rgb:maskToRgb(c),life:.22});
      spawnParticles(target.x,target.y+.8,target.z,maskToRgb(c),7,2);
    }
  },
  step(dt){
    this.pulse(dt);
    this.time+=dt;
    this.gardens=this.gardens.filter(g=>!vType[g.id]&&getV(g.x,g.y-1,g.z));
    for(const g of this.gardens){
      if(g.age>=12)continue;
      const c=this.channel(g.id);
      if(c<0)continue;
      if(g.crop!==c){g.age=0;g.crop=c}
      g.age+=dt;
      if(g.age>=12){
        spawnParticles(g.x-HALF_X+.5,g.y+.5,g.z-HALF_Z+.5,maskToRgb(this.color(c)),9);
        spawnDmgNum(g.x-HALF_X+.5,g.y+1,g.z-HALF_Z+.5,'可采收','#ffdc81');
      }
    }
    const id=this.plot().id,here=this.gardens.find(g=>g.id===id);
    const status=here?(here.age>=12?'T 采收':this.channel(id)<0?'缺光 · 邻格放魔晶':('红绿蓝'[here.crop]+'花 '+Math.floor(here.age/12*100)+'%')):'T 播种';
    document.getElementById('gardenHint').textContent=status;
    const hour=(Math.floor(this.time/10)+12)%24;
    document.getElementById('clock').textContent=hour+' 时 · '+['红','绿','蓝'].map((n,i)=>n+this.harvest[i]).join(' ');
  },
  draw(t,quad){
    for(const g of this.gardens){
      const c=g.crop<0?[.46,.56,.57]:maskToRgb(this.color(g.crop)),s=.25+.68*Math.min(1,g.age/12);
      const pos=[g.x-HALF_X+.5,g.y+s*.47,g.z-HALF_Z+.5];
      quad(TEX.bloom,pos,[s,s],cam.right,[.06*Math.sin(t*2+g.x),1,0],[...c,1]);
      if(g.age>=12)quad(TEX.glow,[pos[0],pos[1]+.42,pos[2]],[.8,.8],cam.right,cam.up,[...c,.34+.13*Math.sin(t*4)]);
    }
  }
};

const creative=location.hash==='#creative';
const saveKey=creative?'prismatica.creative.v1':'prismatica.valley.v1';
let saveAllowed=true;
function saveJourney(){
  if(!demoStarted||!saveAllowed)return false;
  try{
    const save={
      works:Works.save(),library:Studio.library,tiles:[...vType],meta:[...vMeta],fiber:[...vFiber],savedBp,
      equipped,inventory,nextItemId,activeWeaponSlot,manaShards,potions,quests,
      gifts:worldNpcs.map(n=>!!n.gifted),chests:worldChests.map(c=>c.opened),
      enemies,lootOrbs,valley:{roaming:valley.roaming,time:valley.time,rank:valley.rank,harvest:valley.harvest,gardens:valley.gardens,wins:valley.wins,cleared:valley.cleared},position:[player.x,player.y,player.z,player.hp]
    };
    localStorage.setItem(saveKey,JSON.stringify(save));
    document.getElementById('saveState').textContent='已保存';
    return true;
  }catch{
    document.getElementById('saveState').textContent='无法写入存档';
    return false;
  }
}
function restoreJourney(){
  try{
    const data=JSON.parse(localStorage.getItem(saveKey));
    if(!data)return;
    if(![data.tiles,data.meta,data.fiber].every(a=>a?.length===TOTAL)||!data.valley||!data.position)throw Error('save format');
    Works.restore(data.works);Studio.restore(data.library);
    vType.set(data.tiles);vMeta.set(data.meta);vFiber.set(data.fiber);
    Object.assign(equipped,data.equipped);inventory.splice(0,inventory.length,...data.inventory);
    Object.assign(quests,data.quests);
    for(const k of ['time','rank','harvest','gardens','wins','cleared'])valley[k]=data.valley[k];
    ({nextItemId,activeWeaponSlot,manaShards,potions,savedBp,enemies,lootOrbs}=data);
    worldNpcs.forEach((n,i)=>n.gifted=data.gifts[i]);
    worldChests.forEach((c,i)=>c.opened=data.chests[i]);
    [player.x,player.y,player.z,player.hp]=data.position;
    for(const e of enemies)if(e.kind==='boss')Solaris.restore(e);
    valley.roaming=!creative&&data.valley.roaming===true;
    Combat.reset(true);
    cam.x=player.x;cam.y=player.y;cam.z=player.z;
    recomputeHeroStats();recomputeWorld();renderQuests();
    document.getElementById('startBtn').textContent=creative?'继续创造':'继续旅程　◇　远征 '+(valley.rank+1);
  }catch(e){
    console.warn('Save unavailable',e);saveAllowed=false;
    document.getElementById('saveState').textContent='存档不可用';
    document.getElementById('startBtn').textContent='临时游玩 · 无法存档';
  }
}
window.addEventListener('pagehide',saveJourney);
window.addEventListener('blur',()=>{
  for(const k in keys)keys[k]=false;
  mouseDownLeft=false;
  if(demoStarted&&!isModalOpen())toggleJournal();
  saveJourney();
});
function toggleJournal(){
  const journal=document.getElementById('journal');
  if(journal.classList.contains('hidden')&&isModalOpen())return;
  journal.classList.toggle('hidden');
  if(!journal.classList.contains('hidden')){
    byId('controls').open=false;
    journal.querySelector('article').scrollTop=0;
    Regions.refresh();showGuide(false);
  }
  mouseDownLeft=false;
  document.getElementById('nextRun').disabled=!valley.cleared;
  document.getElementById('chapter').textContent=creative?'创造平原': '远征 '+(valley.rank+1)+'　·　'+(valley.cleared?'谷地复明':'余晖之谷');
}

// Keep the original pixel bestiary in the journal. Read shield and weaknesses
// from this expedition, so the entries also work with a restored game.
function showGuide(open){
  const guide=byId('fieldGuide');
  guide.hidden=!open;
  byId('travelNotes').hidden=open;
  byId('guideBtn').textContent=open?'返回手札':'魔物图鉴';
  byId('guideBtn').setAttribute('aria-expanded',String(open));
  if(!open)return;
  guide.replaceChildren();
  const tags={'⚔':'刀剑','🔫':'魔导铳','✦':'奥术杖','🔥':'火','❄':'冰'};
  const notes={
    slime:'双翼上扬后俯冲。退出红圈，等它落下时反击。',
    stalker:'伏低后沿紫线射击。向侧面闪避，换铳还击。',
    golem:'双拳抬高时退开。它挥拳落地后，近身削盾。',
    boss:'举拳时退出红圈，张臂时避开扇面。半血后，远离核心，从八道光线之间穿过。'
  };
  for(const e of enemies){
    const entry=document.createElement('div'),icon=document.createElement('canvas');
    icon.width=icon.height=64;
    Atelier.beast(icon.getContext('2d'),e.kind);
    const title=document.createElement('b'),stats=document.createElement('small');
    title.textContent=e.name;
    const state=e.hp<=0?'已击败':e.brokenTimer>0?'已破盾':'盾 '+e.shield+'/'+e.maxShield;
    stats.textContent=state+'　·　'+e.weak.map(k=>tags[k]||k).join(' / ');
    entry.append(icon,title,stats,notes[e.kind]);
    guide.appendChild(entry);
  }
}
