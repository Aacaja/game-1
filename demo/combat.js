const enemyHome={
  slime:{x: 4.5, y: 2.0, z: 3.5,timer:1.4},
  stalker:{x: 6.5, y: 2.0, z: 0.5,timer:1.1},
  golem:{x: 5.0, y: 2.0, z: -2.2,timer:1.6},
  boss:{x: -0.5, y: 3.0, z: -8.2,timer:1.8},
};
function spawnWorldEnemies() {
  if(creative){enemies=[];return}
  enemies = [
    // East Emerald Brook monsters with Octopath Shield Points & Weaknesses!
    { id:1, ...enemyHome.slime, vx:0, vz:0, hp: 130, maxHp: 130, shield: 3, maxShield: 3, weak:['⚔','🔥'], brokenTimer:0, kind:'slime', name:'翡翠夜枭', r:0.55, telegraph:0, hitFlash:0, slow:0, facingRight:false },
    { id:2, ...enemyHome.stalker, vx:0, vz:0, hp: 180, maxHp: 180, shield: 4, maxShield: 4, weak:['🔫','❄'], brokenTimer:0, kind:'stalker', name:'暗影巡游者', r:0.55, telegraph:0, hitFlash:0, slow:0, facingRight:false },
    { id:3, ...enemyHome.golem, vx:0, vz:0, hp: 270, maxHp: 270, shield: 5, maxShield: 5, weak:['⚔','✦','🔥'], brokenTimer:0, kind:'golem', name:'溪谷石傀儡', r:0.75, telegraph:0, hitFlash:0, slow:0, facingRight:false },
    // North Temple BOSS: Solaris!
    { id:99, ...enemyHome.boss, vx:0, vz:0, hp: 1050, maxHp: 1050, shield: 8, maxShield: 8, weak:['⚔','🔫','🔥'], brokenTimer:0, kind:'boss', name:'星棱守望者 · 索拉里斯', r:1.15, telegraph:0, atkType:0, phase2:false, hitFlash:0, slow:0, facingRight:true, aggro:false },
  ];
  for(const e of enemies){
    if(e.kind==="boss")Solaris.restore(e);
    e.hp=e.maxHp=Math.round(e.hp*(1+.4*valley.rank));
    e.shield=e.maxShield+=Math.min(6,valley.rank);
  }
}

function getAimDir() { const dx=aimWorld.x-player.x, dz=aimWorld.z-player.z, d=Math.hypot(dx,dz)||1; return {dx:dx/d,dz:dz/d}; }

function damageEnemy(en, scaleMult, kx, kz, heavy=false, forceBreakHit=0) {
  if(!Regions.fighting()||!Regions.target(en))return;
  const w = activeWeaponItem();
  const kind = w ? w.weaponKind : 'katana';
  const core = w ? w.lightCore : 0;

  // Determine Octopath Weakness Match!
  const atkTags = [kind==='katana'||kind==='greatsword'?'⚔':(kind==='gun'?'🔫':'✦')];
  if (core && CORE_INFO[core].weak) atkTags.push(CORE_INFO[core].weak);
  if (player.buffTimer > 0 && player.buffColor === 1) atkTags.push('🔥');
  if (player.buffTimer > 0 && player.buffColor === 4) atkTags.push('❄');
  const hitWeak = atkTags.some(t => en.weak.includes(t));

  // Shave Shield Points if enemy is not already Broken!
  let justBroke = false;
  if (en.brokenTimer <= 0 && en.shield > 0) {
    const shave = forceBreakHit || (hitWeak ? (kind==='greatsword' ? 2 : 1) : 0);
    if (shave > 0) {
      en.shield = Math.max(0, en.shield - shave);
      if (en.shield === 0) {
        justBroke = true;
        en.brokenTimer = Solaris.breakTime;
        if(en.kind==='boss')Solaris.cancel(en);
        else{en.timer=Math.max(.65,en.timer);en.recoil=0}
        en.telegraph = 0; // Interrupts Boss / Enemy attack immediately!
        hitstop = 0.12; slowMo = 0.25; cam.shake = 0.42;
        SFX.breakShatter();
        quests.breakEnemy.done = true; renderQuests();
        spawnParticles(en.x, en.y+1.0, en.z, [0.4,0.92,1.0], 30, 7.2);
        if(en.kind!=='boss')spawnBreakPopup('⚡ BREAK · 护盾破碎！', '#fde047');
      } else {
        SFX.shieldCrack();
      }
    }
  }

  const brokenMult = (en.brokenTimer > 0) ? 2.0 : (hitWeak ? 1.25 : 0.85);
  const beaconMult = player.buffTimer > 0 ? (heroStats.effects.has('beacon_amp') ? 1.65 : 1.45) : 1.0;
  const coreMult = core === 1 ? 1.2 : 1.0;
  const critChance = heroStats.crit + (player.perfectCritTimer > 0 ? 50 : 0) + (en.brokenTimer > 0 ? 35 : 0);
  const isCrit = Math.random()*100 < critChance;
  const dmg = Math.max(5, Math.round(heroStats.atk * scaleMult * brokenMult * beaconMult * coreMult * (isCrit ? heroStats.critDmg/100 : 1.0)));

  en.hp = Math.max(0, en.hp - dmg);
  en.hitFlash = 0.15;
  if (en.kind !== 'boss') { en.vx += kx; en.vz += kz; }
  if (en.kind === 'boss') { en.aggro = true; bossMusicActive = true; }
  if (core === 4) en.slow = 2.2;

  let heal = 0;
  if (heroStats.lifesteal > 0) heal += Math.round(dmg * heroStats.lifesteal / 100);
  if (isCrit && heroStats.effects.has('crit_heal')) heal += 6;
  if (core === 2) heal += 3;
  if (heal > 0) { player.hp = Math.min(player.maxHp, player.hp + heal); if (heal>=4) spawnDmgNum(player.x, player.y+1.5, player.z, `+${heal}`, '#4ade80'); }

  if (!justBroke) { hitstop = Math.max(hitstop, heavy?0.058:(isCrit?0.04:0.025)); cam.shake = Math.max(cam.shake, heavy?0.22:0.09); SFX.hit(isCrit); }
  const col = (en.brokenTimer>0 || isCrit) ? '#fde047' : (hitWeak ? '#38bdf8' : '#ffffff');
  spawnDmgNum(en.x+(Math.random()-0.5)*0.4, en.y+(en.kind==='boss'?2.8:1.6), en.z, hitWeak ? `${dmg} 弱点!` : `${dmg}`, col, isCrit || heavy || en.brokenTimer>0);
  spawnParticles(en.x, en.y+0.8, en.z, hitWeak?[0.38,0.9,1]:[1,0.9,0.6], heavy?16:8, 4.8);
  addFlashLight(en.x, en.y+1.0, en.z, hitWeak?[0.35,0.9,1]:[1,0.75,0.3], 4.5, 0.12);

  if (en.hp <= 0) {
    dropLootAt(en.x, en.y, en.z, en.kind==='boss');
    spawnParticles(en.x, en.y+1.0, en.z, [1,0.85,0.3], en.kind==='boss'?48:24, 6.8);
    if (en.kind === 'boss') {
      bossMusicActive = false; SFX.chest(); Expedition.defeat();
      spawnBreakPopup('👑 星棱巨像讨伐完成！遗迹圣物降临！', '#fbbf24');
    }
  }
}

function hurtPlayer(rawDmg, attacker) {
  if(!Regions.fighting()||player.iFrames>0||(attacker&&!Regions.target(attacker)))return;
  let dmg = Math.max(4, Math.round(rawDmg*(1+.12*valley.rank) - heroStats.armor * 0.45));
  if (heroStats.sets.warden >= 3) { dmg = Math.round(dmg * 0.75); if (attacker && attacker.hp>0) damageEnemy(attacker, 0.9, 0, 0, false, 1); }
  player.hp = Math.max(0, player.hp - dmg); player.hitFlash = 0.2; player.iFrames = 0.55; cam.shake = Math.max(cam.shake, 0.2);
  spawnDmgNum(player.x, player.y+1.5, player.z, `-${dmg}`, '#fb7185', true);
  if (player.hp <= 0) {
    Combat.respawn();
    spawnBreakPopup('✦ 已返回晨曦镇', '#38bdf8');
  }
}

function triggerPrimaryAttack() {
  if(!Regions.fighting())return;
  const w = activeWeaponItem(), kind = w ? w.weaponKind : 'katana', core = w ? w.lightCore : 0;
  const spdM = heroStats.atkSpd / 100, { dx, dz } = getAimDir();
  player.strikeYaw=Math.atan2(dx,dz);
  player.strikeTime=kind==='greatsword'?.22:kind==='gun'?.1:kind==='staff'?.14:.15;
  player.facingRight = (dx*cam.right[0]+dz*cam.right[2]) >= 0;
  if (!player.grounded && player.vy < 1.2 && (kind==='katana'||kind==='greatsword')) { player.vy=-15.5; player.plunge=true; player.attackCd=0.35; SFX.slash(true); return; }
  const vfxCol = core ? maskToRgb(core) : (player.buffTimer>0 ? maskToRgb(player.buffColor) : [0.98,0.84,0.45]);

  if (kind==='katana') {
    player.comboStep=(player.comboStep%3)+1; player.comboReset=0.85; const fin=player.comboStep===3;
    player.attackCd=(fin?0.31:0.18)/spdM; player.attackAnim=0.15; player.vx+=dx*(fin?8.2:4.2); player.vz+=dz*(fin?8.2:4.2); SFX.slash(fin);
    slashes.push({x:player.x+dx*1.0,y:player.y+0.55,z:player.z+dz*1.0,angle:Math.atan2(dz,dx),size:fin?2.7:2.0,col:vfxCol,life:0.15,maxLife:0.15});
    enemies.forEach(en=>{ if (en.hp>0 && Math.hypot(en.x-player.x,en.z-player.z)<(fin?2.7:2.2)+en.r && Math.abs(en.y-player.y)<1.8) damageEnemy(en, fin?1.45:0.9, dx*4.5, dz*4.5, fin); });
  } else if (kind==='greatsword') {
    player.comboStep=(player.comboStep%2)+1; player.comboReset=1.0; const fin=player.comboStep===2;
    player.attackCd=(fin?0.48:0.35)/spdM; player.attackAnim=0.22; player.vx+=dx*5; player.vz+=dz*5; SFX.slash(true);
    slashes.push({x:player.x+dx*1.2,y:player.y+0.6,z:player.z+dz*1.2,angle:Math.atan2(dz,dx),size:fin?3.6:3.0,col:core?vfxCol:[1,0.75,0.25],life:0.2,maxLife:0.2});
    enemies.forEach(en=>{ if (en.hp>0 && Math.hypot(en.x-player.x,en.z-player.z)<3.1+en.r && Math.abs(en.y-player.y)<1.9) damageEnemy(en, fin?1.75:1.25, dx*7.5, dz*7.5, true); });
  } else if (kind==='gun') {
    player.attackCd=0.18/spdM; player.attackAnim=0.1; SFX.gun();
    projectiles.push({fromPlayer:true,x:player.x+dx*0.5,y:player.y+0.65,z:player.z+dz*0.5,vx:dx*19.5,vz:dz*19.5,scale:0.84,col:vfxCol,homing:false,life:1.0,size:0.32});
  } else {
    player.attackCd=0.28/spdM; player.attackAnim=0.14; SFX.magic(); const ba=Math.atan2(dz,dx);
    for (const off of [-0.22,0.22]) { const a=ba+off; projectiles.push({fromPlayer:true,x:player.x+Math.cos(a)*0.5,y:player.y+0.72,z:player.z+Math.sin(a)*0.5,vx:Math.cos(a)*12,vz:Math.sin(a)*12,scale:0.74,col:core?vfxCol:[0.85,0.42,1],homing:true,life:1.4,size:0.4}); }
  }
}

function triggerWeaponSkill() {
  if(!Regions.fighting()||player.skillCd>0)return;
  const area=Regions.arena();
  const w = activeWeaponItem(), kind = w ? w.weaponKind : 'katana', cdrM = 1 - heroStats.cdr/100, { dx, dz } = getAimDir();
  if(kind==='staff'&&Regions.at(aimWorld)!==area)return;
  player.strikeYaw=Math.atan2(dx,dz);player.attackAnim=player.strikeTime=.32;
  if (heroStats.sets.arcanist >= 3) {
    const ba=Math.atan2(dz,dx); for (const off of [-0.4,0.4]) { const a=ba+off; projectiles.push({fromPlayer:true,x:player.x,y:player.y+0.9,z:player.z,vx:Math.cos(a)*13,vz:Math.sin(a)*13,scale:0.85,col:[0.82,0.4,1],homing:true,life:1.5,size:0.38}); }
  }
  if (kind==='katana') {
    player.skillCd=1.6*cdrM; player.iFrames=0.24; SFX.slash(true); const sx=player.x, sz=player.z;
    for (let s=0;s<6;s++) { const nx=player.x+dx*0.72, nz=player.z+dz*0.72; if (Regions.at({x:nx,z:nz})===area&&!isBlockedHoriz(nx,player.y,nz)) { afterimages.push({x:player.x,y:player.y,z:player.z,life:0.32,col:[0.4,0.9,1],facingRight:player.facingRight,explode:heroStats.effects.has('dash_nova')}); player.x=nx; player.z=nz; } }
    slashes.push({x:(sx+player.x)/2,y:player.y+0.6,z:(sz+player.z)/2,angle:Math.atan2(dz,dx),size:3.6,col:[1,0.88,0.32],life:0.22,maxLife:0.22});
    enemies.forEach(en=>{ if (en.hp>0 && Math.hypot(en.x-player.x,en.z-player.z)<2.8) damageEnemy(en, 2.0, dx*6, dz*6, true, 2); });
  } else if (kind==='greatsword') {
    player.skillCd=2.0*cdrM; cam.shake=0.35; SFX.boss();
    spawnParticles(player.x+dx*1.4,player.y+0.4,player.z+dz*1.4,[1,0.65,0.2],28,7.2);
    slashes.push({x:player.x+dx*1.4,y:player.y+0.3,z:player.z+dz*1.4,angle:0,size:4.6,col:[1,0.65,0.2],life:0.24,maxLife:0.24});
    enemies.forEach(en=>{ if (en.hp>0 && Math.hypot(en.x-(player.x+dx*1.4),en.z-(player.z+dz*1.4))<3.6) damageEnemy(en, 2.35, dx*9, dz*9, true, 3); });
  } else if (kind==='gun') {
    player.skillCd=1.5*cdrM; player.vx=-dx*11; player.vz=-dz*11; player.vy=3.2; SFX.gun(); const ba=Math.atan2(dz,dx);
    for (let i=-2;i<=2;i++) { const a=ba+i*0.14; projectiles.push({fromPlayer:true,x:player.x,y:player.y+0.65,z:player.z,vx:Math.cos(a)*18,vz:Math.sin(a)*18,scale:0.85,col:[0.35,0.92,1],homing:false,life:0.85,size:0.36}); }
  } else {
    player.skillCd=2.0*cdrM; SFX.magic();
    runeZones.push({x:aimWorld.x,y:getSupportHeight(aimWorld.x,aimWorld.z,player.y+4,true)+0.06,z:aimWorld.z,radius:2.8,timer:0.35,maxTimer:0.35,col:[0.85,0.42,1]});
  }
}

function triggerDash(mx, mz) {
  const cost = heroStats.sets.gale>=2 ? 18 : 24;
  if (player.stamina < cost || player.dashTimer > 0) return;
  player.grapple=null;player.plunge=false;
  player.stamina -= cost; const l = Math.hypot(mx, mz);
  if (l>0.1) { player.dashDirX=mx/l; player.dashDirZ=mz/l; } else { const a=getAimDir(); player.dashDirX=a.dx; player.dashDirZ=a.dz; }
  player.dashTimer=0.16; player.iFrames=0.24; player.attackCd=Math.min(player.attackCd,0.04); SFX.jump(true);

  if(!Regions.fighting())return;
  // Reward a dash only if the traveller was actually in the path of a hit.
  const melee=enemies.some(en=>Regions.target(en)&&en.telegraph>0&&en.telegraph<player.iFrames&&
    (en.kind==='boss'?en.atkType===0&&Solaris.inBlast(en):Beasts.threatens(en)));
  const incoming=projectiles.some(p=>{
    if(p.fromPlayer||Math.abs(player.y-p.y+.5)>=1.3)return false;
    const dx=player.x-p.x,dz=player.z-p.z;
    const t=(dx*p.vx+dz*p.vz)/(p.vx*p.vx+p.vz*p.vz||1);
    const lead=Math.min(p.life,player.iFrames,Math.max(0,t));
    return Math.hypot(dx-p.vx*lead,dz-p.vz*lead)<.65;
  });
  if (melee||incoming) {
    slowMo=0.25; player.stamina=player.maxStamina; player.skillCd=0;
    if (heroStats.sets.gale>=3) player.perfectCritTimer=4.0;
    SFX.dodge(); spawnParticles(player.x,player.y+0.7,player.z,[1,0.9,0.3],22,6);
    spawnBreakPopup('✦ 极限闪避 · 反击就绪!', '#fde047');
  }
}
