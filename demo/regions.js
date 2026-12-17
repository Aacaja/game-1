// World coordinates, independent of voxel edits, camera, elevation or UI mode.
const Regions=(()=>{
  const town={name:'晨曦棱镜镇',hint:'安全区 · 石桥尽头以东、北面阶前空地可交战'};
  const east={name:'翡翠溪谷',hint:'溪谷战区 · 退回石桥即可脱战'};
  const north={name:'星棱古圣殿',hint:'神殿战区 · 向南退回镇内即可脱战'};
  const plain={name:'创造平原',hint:'48 × 48 × 16　·　M 打开造物工坊'};
  const at=({x,z})=>creative?plain:z< -3?north:x>=2?east:town;
  const arena=()=>creative||valley.roaming||at(player)===town?null:at(player);
  const editing=()=>isBuildMode||isBlueprintMode||isOrtho;
  const fighting=()=>!!arena()&&!editing();
  const visible=e=>!creative&&!valley.roaming&&e.hp>0;
  const habitat=e=>e.kind==='boss'?north:east;
  const target=e=>visible(e)&&arena()===habitat(e)&&at(e)===habitat(e);
  const home=()=>at(player)===town;

  function refresh(){
    const place=at(player),safe=!arena();
    byId('zoneLabel').textContent=place.name;
    byId('viewportWrap').dataset.peace=String(safe);
    byId('areaState').textContent=creative?'创造':home()?'安全区':safe?'漫游':'战区';
    byId('combatBar').classList.toggle('hidden',safe||editing());
    byId('peaceBar').hidden=!safe||editing();
    byId('peaceStatus').textContent=creative?'创造手札　Esc':home()?'出行 · '+(valley.roaming?'漫游':'迎战')+'　↗':'漫游手札　Esc';
    byId('departure').hidden=creative;
    byId('tripMode').disabled=!home();
    byId('tripMode').textContent=valley.roaming?'切换为迎战':'切换为漫游';
    byId('tripInfo').textContent=(valley.roaming?'漫游 · 野外无魔物，可开箱、采花和建造。':'迎战 · 过东桥或北上阶前空地可交战。')+
      (home()?'镇内始终安全。':'回晨曦镇可切换。');
    renderQuests();
  }
  function visit(){
    const place=at(player);
    if(player.lastRegion===place.name)return;
    player.lastRegion=place.name;
    refresh();
    const hint=place===plain?place.hint:valley.roaming?'漫游 · 可安心探索，回镇可切换出行方式':place.hint;
    if(place!==north||!arena())showAreaBanner('— '+place.name+' —',hint);
  }
  function toggle(){
    if(!home())return;
    valley.roaming=!valley.roaming;
    Combat.reset();
    refresh();
    saveJourney();
  }
  return {at,arena,editing,fighting,visible,habitat,target,home,refresh,visit,toggle};
})();
