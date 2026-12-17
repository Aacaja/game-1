// The three records have different lifetimes. Chest state belongs to the world;
// harvest counts and the guardian belong to the current expedition.
const Expedition={
  harvest(color){
    valley.harvest[color]++;
    manaShards+=8;
    this.settle();
  },
  defeat(){
    if(quests.boss.done)return;
    quests.boss.done=true;
    valley.wins++;
    this.settle();
  },
  settle(){
    if(!creative&&!valley.cleared&&!valley.target()&&quests.boss.done){
      valley.cleared=true;
      inventory.unshift(generateItem('weapon',4));
      manaShards+=80;
      showAreaBanner('三色归一 · 谷地复明','获得遗迹武器与 80 魔晶　·　可在手札中开启下一轮远征');
      SFX.chest();
    }
    renderQuests();
  },
  next(){
    if(creative||!valley.cleared)return;
    valley.rank++;
    valley.cleared=false;
    valley.harvest=[0,0,0];
    quests.boss.done=false;
    spawnWorldEnemies();
    Combat.respawn();
    renderQuests();
    saveJourney();
    showAreaBanner('远征 '+(valley.rank+1),'谷地与装备已保留 · 守望者再临');
  },
  records(){
    const found=worldChests.filter(c=>c.opened).length;
    return [
      '生活　'+(valley.target()?'三色花　'+(3-valley.target())+' / 3':'✓ 三色花已齐'),
      '探索　'+(found===worldChests.length?'✓ 秘藏已寻齐':'溪谷秘藏　'+found+' / '+worldChests.length),
      '战斗　'+(quests.boss.done?'✓ 守望者已沉眠':valley.roaming?'漫游中 · 讨伐可稍后':'北上挑战守望者')
    ];
  }
};

function renderQuests(){
  const list=document.getElementById('questList');
  const lines=creative?['M　器件、蓝图、模组','B　建造　·　Tab　俯视布线','J　切换拨杆　·　Z　撤销']:Expedition.records();
  if(!creative){
    const hints=['空地按 T 播种，邻格放魔晶供光','东桥外的高台和林间各有一处宝箱','从广场向北，登上神殿'];
    document.getElementById('chapterPaths').innerHTML=lines.map((line,i)=>
      '<li><b>'+line+'</b><span>'+hints[i]+'</span></li>').join('');
    document.getElementById('chapterReward').textContent=valley.cleared?
      '谷地复明 · 已获得遗迹武器和 80 魔晶，可开启下一轮远征。':
      '远征奖励　收齐三色花并击败守望者，额外获得遗迹武器和 80 魔晶。顺序不限。';
  }
  if(!creative&&valley.cleared)lines.push('谷地复明 · Esc 开启下一轮');
  list.innerHTML=lines.map(t=>'<li>'+t+'</li>').join('');
}
