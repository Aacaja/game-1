// Discovery, proximity and loot collection remain available on peaceful outings.
let activeInteractTarget=null;
const Exploration={
  probe(){
    // Proximity Interaction Detection (NPCs, Chests, Forge!)
    activeInteractTarget = null;
    for (const npc of worldNpcs) {
      if (Math.hypot(player.x-npc.x, player.z-npc.z)<2.1 && Math.abs(player.y-npc.y)<1.5) {
        activeInteractTarget = { type:'npc', ref:npc, hint:`💬 按 [E] 与 ${npc.name} 对话` }; break;
      }
    }
    if (!activeInteractTarget) {
      for (const ch of worldChests) {
        if (!ch.opened && Math.hypot(player.x-ch.x, player.z-ch.z)<1.9 && Math.abs(player.y-ch.y)<1.4) {
          activeInteractTarget = { type:'chest', ref:ch, hint:`🎁 按 [E] 开启 ${ch.label}` }; break;
        }
      }
    }
    if (!activeInteractTarget) {
      const fx=forgePos.x-HALF_X+0.5, fz=forgePos.z-HALF_Z+0.5;
      if (Math.hypot(player.x-fx, player.z-fz)<2.1) activeInteractTarget = { type:'forge', hint:'🔨 按 [E] 或 [G] 打开光铸锻造台' };
    }
    const action=byId('peaceAction');
    action.disabled=!activeInteractTarget;
    const label=({npc:'交谈',chest:'开箱',forge:'炉台'})[activeInteractTarget?.type]||'交互';
    if(action.textContent!==label+'　E')action.textContent=label+'　E';
    const ib = document.getElementById('interactBanner');
    if (activeInteractTarget) { ib.classList.remove('hidden'); ib.textContent = activeInteractTarget.hint; }
    else ib.classList.add('hidden');
  },
  collect(dt){
    // Collect Loot Orbs
    for (let i=lootOrbs.length-1;i>=0;i--) {
      const lo=lootOrbs[i]; lo.vy-=18*dt; lo.y+=lo.vy*dt;
      const ly=getSupportHeight(lo.x,lo.z,lo.y+0.2,false)+0.35; if (lo.y<ly) { lo.y=ly; lo.vy=0; }
      if (Math.hypot(player.x-lo.x, player.z-lo.z)<1.35) {
        SFX.loot();
        if (lo.kind==='shards') { manaShards+=lo.amount; spawnDmgNum(player.x,player.y+1.5,player.z,`+${lo.amount} 魔晶`,'#38bdf8'); }
        else { inventory.unshift(lo.item); spawnBreakPopup(`✨ 拾取 [${RARITIES[lo.item.rarity].name}] ${lo.item.name}`, RARITIES[lo.item.rarity].color); }
        lootOrbs.splice(i,1);
      }
    }
  }
};

function triggerWorldInteract() {
  if (!activeInteractTarget) return;
  if (activeInteractTarget.type === 'npc') openDialogue(activeInteractTarget.ref);
  else if (activeInteractTarget.type === 'forge') toggleModal('forgeModal');
  else if (activeInteractTarget.type === 'chest') {
    const ch = activeInteractTarget.ref;
    if (ch.opened) return;
    ch.opened = true; SFX.chest();
    quests.chestOrForge.done = true; renderQuests();
    const item = generateItem(ch.rewardR >= 4 ? 'weapon' : 'armor', ch.rewardR);
    inventory.unshift(item); manaShards += 30;
    spawnParticles(ch.x, ch.y+0.6, ch.z, [1,0.85,0.25], 28, 6.2);
    spawnBreakPopup(`✦ 开启宝箱：获得 [${RARITIES[item.rarity].name}] ${item.name}!`, RARITIES[item.rarity].color);
  }
}
