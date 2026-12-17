// Only crossing a region boundary ends an encounter. Switching tools pauses it.
const Combat=(()=>{
  let current=null;
  function retire(e){
    if(e.hp<=0)return;
    Object.assign(e,enemyHome[e.kind],{vx:0,vz:0,run:0,hitFlash:0,slow:0,telegraph:0,
      recoil:0,impact:0,aggro:false,brokenTimer:0,shield:e.maxShield});
  }
  function clearActions(){
    mouseDownLeft=false;
    player.bufAtk=player.attackAnim=player.comboReset=player.comboStep=0;
    player.plunge=false;
  }
  function reset(restoring=false){
    current=Regions.arena();
    clearActions();
    projectiles=[];runeZones=[];slashes=[];afterimages=[];valley.arcs=[];
    slowMo=hitstop=player.perfectCritTimer=cam.shake=0;
    for(const e of enemies){
      if(!restoring||!Regions.target(e))retire(e);
    }
    bossMusicActive=enemies.some(e=>e.kind==='boss'&&e.aggro&&Regions.target(e));
  }
  function sync(){
    if(current===Regions.arena())return;
    // Entering a district must not reset its valid in-progress state.
    reset(true);
  }
  function respawn(){
    Object.assign(player,{x:-3.6,y:2,z:5.55,hp:player.maxHp,grapple:null,grounded:true,
      vx:0,vy:0,vz:0,dashTimer:0,kick:0,jumpBuffer:0,bufDash:0,gliding:false,hitFlash:0});
    reset();
    Object.assign(cam,{x:player.x,y:player.y,z:player.z});
    Exploration.probe();
    Regions.refresh();
  }
  function step(dt){
    if(!Regions.fighting())return;
    for(const e of enemies){
      if(!Regions.target(e))continue;
      e.hitFlash=Math.max(0,e.hitFlash-dt);
      e.slow=Math.max(0,e.slow-dt);
      if(e.kind==='boss')Solaris.update(e,dt,Math.hypot(player.x-e.x,player.z-e.z));
      else{
        const decay=Math.pow(.06,dt);
        e.vx*=decay;e.vz*=decay;
        const x=e.x+e.vx*dt,z=e.z+e.vz*dt;
        if(Regions.at({x,z:e.z})===current&&!isBlockedHoriz(x,e.y,e.z))e.x=x;
        if(Regions.at({x:e.x,z})===current&&!isBlockedHoriz(e.x,e.y,z))e.z=z;
        e.y=getSupportHeight(e.x,e.z,e.y+.5,false);
      }
      if(e.brokenTimer>0){
        e.brokenTimer=Math.max(0,e.brokenTimer-dt);
        if(!e.brokenTimer)e.shield=e.maxShield;
      }else if(e.kind!=='boss')Beasts.update(e,dt);
      if(!current)return; // A lethal hit returned the player to town.
    }
    for(let i=projectiles.length-1;i>=0;i--){
      const p=projectiles[i];
      p.life-=dt;
      if(p.fromPlayer&&p.homing){
        const target=enemies.find(e=>Regions.target(e)&&Math.hypot(e.x-p.x,e.z-p.z)<11);
        if(target){
          const dx=target.x-p.x,dz=target.z-p.z,d=Math.hypot(dx,dz)||1;
          p.vx+=dx/d*28*dt;p.vz+=dz/d*28*dt;
        }
      }
      p.x+=p.vx*dt;p.z+=p.vz*dt;
      if(p.life<=0||Regions.at(p)!==current){projectiles.splice(i,1);continue}
      if(p.fromPlayer){
        const target=enemies.find(e=>Regions.target(e)&&Math.hypot(e.x-p.x,e.z-p.z)<e.r+.5);
        if(target){damageEnemy(target,p.scale,0,0);projectiles.splice(i,1)}
      }else if(Math.hypot(player.x-p.x,player.z-p.z)<.65&&Math.abs(player.y-p.y+.5)<1.3){
        projectiles.splice(i,1);
        hurtPlayer(p.dmg,null);
        if(!current)return;
      }
    }
    for(let i=runeZones.length-1;i>=0;i--){
      const zone=runeZones[i];
      zone.timer-=dt;
      if(zone.timer>0)continue;
      runeZones.splice(i,1);
      if(Regions.at(zone)!==current)continue;
      cam.shake=.3;SFX.boss();
      spawnParticles(zone.x,zone.y+.5,zone.z,zone.col,26,6.8);
      for(const e of enemies)if(Math.hypot(e.x-zone.x,e.z-zone.z)<zone.radius+e.r)damageEnemy(e,2.2,0,0,true,2);
    }
  }
  return {sync,reset,respawn,step,clearActions};
})();
