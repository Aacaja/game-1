// Portable schematics use names. World-local numeric slots never cross a save boundary.
const Studio=(()=>{
  const $=id=>document.getElementById(id);
  const history=[];
  let selected=0,tab='parts',lastProbe='',library=[];
  const sample={id:'atelier.breathe',name:'萤火灯',color:6,effect:'lamp',expr:['gt',4,['mod','tick',15]]};
  function status(message){$('studioStatus').textContent=message}
  function requireValid(condition,message){if(!condition)throw Error(message)}
  function bundle(bp){
    const defs=new Map();
    const blocks=bp.blocks.map(b=>{
      if(b.t!==BLK.MACHINE)return {...b};
      const def=Works.get(b.m);
      defs.set(def.id,def);
      return {...b,m:b.m&3,part:def.id};
    });
    return {format:'prism-1',w:bp.w,d:bp.d,h:bp.h,parts:[...defs.values()],blocks};
  }
  function unpack(raw){
    const {format,w,d,h,blocks,parts}=raw;
    const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
    requireValid(format==='prism-1'&&int(w,1,VW)&&int(d,1,VD)&&int(h,1,VH-1)&&
      Array.isArray(blocks)&&int(blocks.length,1,Math.min(8192,w*d*h))&&Array.isArray(parts)&&parts.length<=256,'蓝图格式或尺寸有误');
    const defs=parts.map(Works.definition),known=new Map(Works.registry.map(def=>[def.id,def]));
    for(const def of defs){
      requireValid(!known.has(def.id)||JSON.stringify(known.get(def.id))===JSON.stringify(def),'器件冲突，请改名 '+def.id);
      known.set(def.id,def);
    }
    requireValid(known.size<=256,'器件库空间不足');
    const unique=new Set();
    for(const b of blocks){
      const k=b.x+','+b.y+','+b.z;
      requireValid(!unique.has(k)&&int(b.x,0,w-1)&&int(b.z,0,d-1)&&int(b.y,0,h-1)&&
        int(b.t,0,BLK.MACHINE)&&b.t!==BLK.FORGE&&int(b.f,0,1)&&int(b.m,0,31)&&
        (b.t!==BLK.MACHINE||known.has(b.part)&&b.m<4)&&
        (b.t!==BLK.BEACON||b.m<=7)&&(b.t!==BLK.MIRROR||b.m<2),'蓝图含非法或重复方块');
      unique.add(k);
    }
    defs.forEach(def=>Works.register(def));
    return {w,d,h,blocks:blocks.map(({x,y,z,t,m,f,part})=>({x,y,z,t,m:t===BLK.MACHINE?Works.meta(part,m):m,f}))};
  }
  function remember(cells){
    history.push(cells.map(({x,y,z})=>{
      const i=vIdx(x,y,z);
      return {x,y,z,t:vType[i],m:vMeta[i],f:vFiber[i],on:Works.switches.has(i)};
    }));
    if(history.length>32)history.shift();
  }
  function undo(){
    const cells=history.pop();
    if(!cells)return spawnBreakPopup('没有可撤销的建造');
    for(const {x,y,z,t,m,f,on} of cells){
      setV(x,y,z,t,m);setFiber(x,y,z,f);
      if(on)Works.toggle(vIdx(x,y,z));
    }
    recomputeWorld();spawnBreakPopup('已撤销建造');
  }
  function paste(bp,anchor,turn){
    const edits=bp.blocks.map(b=>{
      const [dx,dz]=rotateOffset(b.x,b.z,bp.w,bp.d,turn);
      const x=anchor.x+dx,y=anchor.y+b.y,z=anchor.z+dz;
      const blocked=!inBounds(x,y,z)||y===0||b.t===BLK.FORGE||getV(x,y,z)===BLK.FORGE||
        (b.t&&(getV(x,y,z)||valley.gardens.some(g=>g.id===vIdx(x,y,z))||
        (Math.abs(x-HALF_X+.5-player.x)<.75&&Math.abs(z-HALF_Z+.5-player.z)<.75&&y+1>player.y&&y<player.y+1.5)));
      requireValid(!blocked,'位置被占用或越界，请移到空地');
      let m=b.m;
      if(b.t===BLK.MACHINE||b.t===BLK.CRYSTAL)m=(m&~3)|((m+turn)&3);
      if(b.t===BLK.MIRROR)m^=turn&1;
      return {...b,x,y,z,m};
    });
    remember(edits);
    for(const b of edits){
      if(b.t)setV(b.x,b.y,b.z,b.t,b.m);
      if(b.f)setFiber(b.x,b.y,b.z,true);
    }
    recomputeWorld();SFX.forge();spawnBreakPopup('已建成 · Z 撤销');
  }
  function examples(){
    const part=(x,z,id,dir=1,y=0)=>({x,y,z,t:BLK.MACHINE,m:Works.meta(id,dir),f:0});
    const field=[part(0,1,'clock'),part(1,1,'farm'),
      {x:2,y:0,z:2,t:BLK.CRYSTAL,m:8,f:0}];
    const gate=[part(0,0,'near'),part(1,0,'gate'),part(0,0,'up',1,1),part(1,0,'gate',1,1)];
    const wave=[part(0,0,'clock')];
    for(let i=1;i<=8;i++){
      wave.push(part(i,0,'line'),part(i,0,'up',2,1),part(i,1,'lamp',2,1));
    }
    wave.push(part(9,0,'chime'));
    const bridge=[part(0,0,'switch'),part(1,0,'sapphire'),{x:7,y:0,z:0,t:BLK.MIRROR,m:1,f:0},
      {x:7,y:0,z:4,t:BLK.BEACON,m:4,f:0}];
    const vault=[part(0,0,'switch'),part(1,0,'ruby'),part(4,0,'duet'),part(7,0,'sapphire',3),part(8,0,'switch',3)];
    const arch=[];
    const brick=(x,y,z,t,m=0)=>arch.push({x,y,z,t,m,f:0});
    for(const x of [1,9]){
      const east=x===1,dir=east?1:3;
      arch.push(part(x,1,'clock',dir));
      for(let y=1;y<=4;y++)arch.push(part(x,1,'up',2,y));
      for(let y=0;y<=4;y++)arch.push(part(x,2,'lamp',2,y));
      for(let y=0;y<5;y++){
        brick(east?0:10,y,1,BLK.OBSIDIAN,y===0||y===4?0:2);
        brick(x,y,0,BLK.STONE,2);
      }
      brick(east?0:10,5,1,BLK.TORCH);
      brick(x,5,1,BLK.OBSIDIAN);
      brick(x,6,1,BLK.CRYSTAL,16|dir);
      brick(east?2:8,3,1,BLK.PLATFORM);
      brick(east?2:8,4,1,BLK.OBSIDIAN);
      brick(east?3:7,4,1,BLK.PLATFORM);
      for(let z=3;z<6;z++){
        brick(x,0,z,BLK.STONE,z===5?2:1);
        if(z===5)brick(x,1,z,BLK.TORCH);
      }
    }
    for(let x=2;x<=8;x++)brick(x,5,1,BLK.OBSIDIAN,1);
    brick(5,6,1,BLK.BEACON,4);brick(5,4,1,BLK.TORCH);
    return [['折光桥 · J 启动',8,5,1,bridge],['双钥光闸',9,1,1,vault],['自动花圃',3,3,1,field],['感应双层门',2,1,2,gate],['星河琴廊',10,2,2,wave],['星穹门廊',11,6,7,arch]]
      .map(([name,w,d,h,blocks])=>({name,bp:{w,d,h,blocks}}));
  }
  function close(){
    $('studio').classList.add('hidden');$('editor').blur();
  }
  function load(bp){
    savedBp=bp;ghostRot=0;bpTab=2;bpCopySubMode='paste';
    isOrtho=isBlueprintMode=true;isBuildMode=false;
    bpSliceY=Math.min(VH-bp.h,Math.max(1,Math.floor(player.y)));
    close();syncModesUI();spawnBreakPopup('移到空地，左键建造 · R 旋转 · Tab 返回');
  }
  function button(parent,text,fn){
    const b=document.createElement('button');b.textContent=text;
    b.onclick=()=>{try{fn()}catch(e){status(e.message)}};
    parent.appendChild(b);return b;
  }
  function edit(raw){
    $('editor').value=JSON.stringify(raw,null,2);
    $('editor').focus();$('editor').select();status('⌘C 复制分享 · ⌘V 粘贴后点载入');
  }
  function show(next=tab){
    tab=next;mouseDownLeft=false;
    for(const key in keys)keys[key]=false;
    $('journal').classList.add('hidden');$('studio').classList.remove('hidden');
    const panel=$('studioItems');panel.innerHTML='';
    for(const b of document.querySelectorAll('[data-page]'))b.classList.toggle('chosen',b.dataset.page===tab);
    $('codePane').hidden=tab==='parts';
    panel.className=tab;
    if(tab==='parts'){
      status('点击选用 · 左键放置 · R 转向 · J 切换拨杆 · Z 撤销');
      Works.registry.forEach((def,i)=>{
        const b=button(panel,def.name,()=>{
          selected=i;selectedBlock=BLK.MACHINE;isBuildMode=true;isBlueprintMode=isOrtho=false;
          close();syncModesUI();spawnBreakPopup(def.name+' · 金点为输出方向');
        });
        b.style.setProperty('--chip',['','#f78458','#7ce1af','#ffd177','#70bcff','#c79aff','#76eeeb','#fff'][def.color]);
        b.title=def.id+'   '+JSON.stringify(def.expr);
      });
    }else if(tab==='plans'){
      status('选择图纸可直接放置 · Tab → 3 框选自己的作品，再来这里收藏');
      button(panel,'＋ 收藏当前蓝图',()=>{
        const name=$('planName').value.trim()||'工图 '+(library.length+1);
        requireValid(library.length<32,'图纸架已满');
        const plan=bundle(savedBp);unpack(plan);
        library.push({name,plan});show();status(saveJourney()?'已收藏 '+name:'仅本次有效，存储空间不足');
      });
      button(panel,'导出当前蓝图',()=>edit(bundle(savedBp)));
      for(const {name,bp,plan} of [...examples(),...library]){
        const row=document.createElement('div');panel.appendChild(row);
        button(row,name,()=>load(bp||unpack(plan)));
        button(row,'分享',()=>edit(plan||bundle(bp)));
      }
    }else{
      status('改写右侧 JSON，载入后即可放置。同 ID 的自制器件会同步更新。');
      button(panel,'新建 · 萤火灯',()=>edit(sample));
      button(panel,'新建 · 三拍计数',()=>edit({...sample,id:'atelier.count',name:'三拍计数',expr:['mod',['add','self','back'],3]}));
      button(panel,'新建 · 暮光农场',()=>edit({...sample,id:'atelier.dusk',name:'暮光农场',effect:'grow',expr:['not','day']}));
      for(const def of Works.registry.slice(Works.builtins))button(panel,def.name,()=>edit(def));
      if(!$('editor').value)$('editor').value=JSON.stringify(sample,null,2);
    }
    $('planName').hidden=tab!=='plans';
  }
  function bind(){
    $('studioBtn').onclick=()=>{if(!isModalOpen())show()};
    $('studioClose').onclick=close;
    $('studioJournal').onclick=()=>show();
    for(const b of document.querySelectorAll('[data-page]'))b.onclick=()=>show(b.dataset.page);
    $('copyCode').onclick=()=>{
      $('editor').focus();$('editor').select();
      status(document.execCommand?.('copy')?'已复制':'已选中，请按 ⌘C');
    };
    $('readCode').onclick=()=>{
      try{
        const source=$('editor').value;
        requireValid(source.length<600000,'代码超过长度限制');
        const data=JSON.parse(source);
        if(data.format==='prism-1'){load(unpack(data));return}
        const i=Works.register(data,true);
        recomputeWorld();show('parts');saveJourney();status('已载入 '+Works.registry[i].name+' · 在器件列表末尾选用');
      }catch(e){status(e.message)}
    };
  }
  function flip(){
    const p=isBlueprintMode?rayPick.sliceCell:rayPick.hit;
    if(!p||getV(p.x,p.y,p.z)!==BLK.MACHINE)return spawnBreakPopup('请将鼠标指向器件');
    const on=Works.toggle(vIdx(p.x,p.y,p.z));SFX.block(false);spawnBreakPopup(on?'开关输入 · 1':'开关输入 · 0');
  }
  function probe(){
    const el=$('circuitInfo');
    el.hidden=!(isBuildMode||isBlueprintMode);
    if(el.hidden)return;
    const p=isBlueprintMode?rayPick.sliceCell:rayPick.hit;
    const m=p&&getV(p.x,p.y,p.z)===BLK.MACHINE?getM(p.x,p.y,p.z):null;
    const label=m!==null?Works.get(m).name+' '+DIR_LIST[m&3].name+'  输出 '+Works.value(vIdx(p.x,p.y,p.z)):
      selectedBlock===BLK.MACHINE?Works.registry[selected].name+' '+DIR_LIST[selectedDir].name:'M 选器件';
    const info=label+'　·　J 开关　Z 撤销　·　'+Works.cells.length+' 台';
    if(info!==lastProbe){el.textContent=info;lastProbe=info}
  }
  return {bind,show,close,flip,probe,paste,remember,undo,examples,bundle,unpack,
    get selected(){return selected},get library(){return library},restore:list=>{library=list||[]}};
})();
