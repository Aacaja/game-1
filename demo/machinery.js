// Deterministic 5 Hz circuit simulator. Programs are bounded expression trees, never JS.
const Works = (() => {
  const ops = new Map(Object.entries({
    not:a=>+!a, and:(a,b)=>+(a&&b>0), or:(a,b)=>+(a+b>0), xor:(a,b)=>+(!a!==!b),
    add:(a,b)=>a+b, sub:(a,b)=>a-b, mod:(a,b)=>b?a%b:0, max:(a,b)=>Math.max(a,b),
    gt:(a,b)=>+(a>b), eq:(a,b)=>+(a===b), if:(a,b,c)=>a?b:c
  }));
  const sensors = new Set('back left right above below self tick switch day sun red green blue near enemy ripe'.split(' '));
  const effects = new Set(['lamp','door','emit','grow','chime','lift','relay']);
  function compile(expr,budget={n:0},depth=0){
    if(++budget.n>64||depth>10)throw Error('表达式过长');
    if(Number.isInteger(expr)&&expr>=0&&expr<=255)return ()=>expr;
    if(sensors.has(expr))return env=>env[expr];
    if(!Array.isArray(expr)||!ops.has(expr[0]))throw Error('未知表达式');
    const op=ops.get(expr[0]);
    if(expr.length!==op.length+1)throw Error(expr[0]+' 参数数量不正确');
    const args=expr.slice(1).map(arg=>compile(arg,budget,depth+1));
    return env=>Math.min(255,Math.max(0,op(...args.map(f=>f(env)))));
  }
  const registry=[],programs=[], ids=new Map();
  function definition(raw){
    const {id,name,color,expr,effect='relay'}=raw;
    if(typeof id!=='string'||!/^[a-z][a-z0-9_.-]{0,39}$/.test(id)||
      typeof name!=='string'||!name.trim()||name.length>18||/[<>]/.test(name)||
      ![1,2,3,4,5,6,7].includes(color)||!effects.has(effect))throw Error('请检查 id、名称、颜色与效果');
    compile(expr);
    return {id,name,color,expr,effect};
  }
  function register(raw,update=false){
    const d=definition(raw), i=ids.get(d.id)??registry.length;
    if(i>=256)throw Error('器件种类已满');
    if(i<registry.length){
      if(JSON.stringify(d)===JSON.stringify(registry[i]))return i;
      if(i<builtins||!update)throw Error('器件 ID 冲突，请改名 '+d.id);
    }
    ids.set(d.id,i);registry[i]=d;programs[i]=compile(d.expr);return i;
  }
  let builtins=0;
  const input=['max','back',['max','left','right']];
  for(const [id,name,color,expr,effect] of [
    ['switch','拨杆',3,'switch'],['clock','节拍器',5,['gt',5,['mod','tick',10]]],
    ['line','直通',6,'back'],['corner','转接',6,input],['and','与门',2,['and','back','left']],
    ['or','或门',3,['or','back','left']],['xor','异或门',5,['xor','back','left']],
    ['not','非门',1,['not','back']],['counter','计数',4,['mod',['add','self','back'],16]],
    ['memory','锁存',5,['if','right',0,['max','back','self']]],
    ['up','读下层',6,'below'],['down','读上层',6,'above'],
    ['night','夜感',4,['not','day']],['near','近感',3,'near'],['enemy','警戒',1,'enemy'],
    ['red','红光探头',1,['gt','red',19]],['ripe','花期探头',2,'ripe'],
    ['lamp','琥珀灯',3,input,'lamp'],['gate','升降门',6,input,'door'],
    ['beam','绿光发射',2,'back','emit'],['farm','栽培机',2,'back','grow'],
    ['solar','日照板',3,'sun'],['moon','夜光桥',4,['not','day'],'emit'],
    ['sapphire','光桥投射',4,'back','emit'],['ruby','红光发射',1,'back','emit'],
    ['duet','双色锁',5,['and',['gt','red',19],['gt','blue',19]],'door'],
    ['chime','风铃',5,'back','chime'],['spring','弹射台',4,'back','lift']
  ])register({id,name,color,expr,effect});
  builtins=registry.length;
  let cells=[],signals=new Map(),switches=new Set(),tick=0,elapsed=0;
  const get=m=>registry[m>>2];
  const meta=(id,dir=1)=>{
    if(!ids.has(id))throw Error('缺少器件 '+id);
    return ids.get(id)*4+dir;
  };
  const value=i=>signals.get(i)||0;
  function forget(i){signals.delete(i);switches.delete(i)}
  function index(list){cells=list.filter(b=>vType[b.i]===BLK.MACHINE)}
  function toggle(i){
    if(vType[i]!==BLK.MACHINE)return;
    if(switches.has(i))switches.delete(i);else switches.add(i);
    return switches.has(i);
  }
  function step(dt){
    elapsed+=dt;if(elapsed<.2)return;
    elapsed-=.2; tick=(tick+1)%1000000;
    if(!cells.length)return;
    const outputs=new Map(),actions=[];
    let lightChanged=false;
    for(const {x,y,z,i} of cells){
      const m=vMeta[i],def=get(m),dir=m&3;
      const read=(side)=>{
        const d=DIR_LIST[(dir+side)%4],nx=x+d.dx,nz=z+d.dz;
        if(getV(nx,y,nz)!==BLK.MACHINE)return 0;
        const n=getM(nx,y,nz);
        // Fan-out relays and sensors broadcast. Other modules have one output.
        if((n&3)!==(dir+side+2)%4&&!['corner','switch','clock','near','night','enemy','ripe'].includes(get(n).id))return 0;
        return value(vIdx(nx,y,nz));
      };
      const wx=x-HALF_X+.5,wz=z-HALF_Z+.5;
      const env={back:read(2),left:read(3),right:read(1),above:value(i+VW*VD),below:value(i-VW*VD),
        self:value(i),tick,switch:+switches.has(i),day:+(valley.day()>.45),
        red:lightR[i],green:lightG[i],blue:lightB[i],
        get sun(){
          if(valley.day()<.45)return 0;
          for(let h=y+1;h<VH;h++){
            const t=getV(x,h,z);
            if(t&&t!==BLK.GLASS&&t!==BLK.TORCH)return 0;
          }
          return 1;
        },
        near:+(Math.hypot(wx-player.x,wz-player.z,y-player.y)<2.4),
        get enemy(){return +enemies.some(e=>Regions.visible(e)&&Math.hypot(wx-e.x,wz-e.z,y-e.y)<5)},
        get ripe(){return +valley.gardens.some(g=>g.age>=12&&g.y===y&&Math.abs(x-g.x)+Math.abs(z-g.z)===1)}
      };
      const out=programs[m>>2](env);
      if(out)outputs.set(i,out);
      if(def.effect==='emit'&&!!env.self!==!!out)lightChanged=true;
      if(out)actions.push({x,y,z,i,wx,wz,def,dir,rise:!env.self});
    }
    signals=outputs;
    if(lightChanged)recomputeWorld();
    let notes=0;
    for(const a of actions){
      const {x,y,z,wx,wz,def,dir,rise}=a;
      if(def.effect==='chime'&&rise&&notes++<6){
        const hz=220*2**([0,0,2,4,7,9,12,14][def.color]/12);
        playTone(hz,hz,.48,'sine',.045);
      }
      if(def.effect==='lift'&&!isOrtho&&Math.abs(player.x-wx)<.66&&Math.abs(player.z-wz)<.66&&
        Math.abs(player.y-y-1)<.12&&player.grounded){
        player.vy=16;player.grounded=false;SFX.jump(true);
      }
      if(def.effect!=='grow'||tick%5)continue;
      const tx=x+DIR_LIST[dir].dx,tz=z+DIR_LIST[dir].dz,id=vIdx(tx,y,tz);
      if(!inBounds(tx,y,tz)||getV(tx,y,tz)||!getV(tx,y-1,tz))continue;
      const plant=valley.gardens.find(g=>g.id===id);
      if(!plant)valley.gardens.push({x:tx,y,z:tz,id,age:0,crop:-1});
      else if(plant.age>=12){
        Expedition.harvest(plant.crop);
        spawnDmgNum(tx-HALF_X+.5,y+1,tz-HALF_Z+.5,'◆ +8','#aaffcb');
        plant.age=0;plant.crop=-1;
      }
    }
  }
  function open(x,y,z){
    return getV(x,y,z)===BLK.MACHINE&&get(getM(x,y,z)).effect==='door'&&!!value(vIdx(x,y,z));
  }
  function draw(drawGeo,x,y,z,i,m,alpha){
    const d=get(m),dir=DIR_LIST[m&3],rgb=maskToRgb(d.color),on=value(i)>0;
    const hue=[...rgb,alpha],metal=[.77,.86,.94,alpha],gold=[1,.76,.39,alpha];
    const part=(off,h,w,ht,tex,col,em=0)=>drawGeo(GEO.cube,x+dir.dx*off,y+h,z+dir.dz*off,w,ht,w,tex,col,em);
    part(0,.10,.92,.20,TEX.iron,metal);
    part(0,.22,.83,.045,TEX.crystal,gold,.2);
    if(d.effect==='door'){
      if(!on)part(0,.62,.91,.76,TEX.wood,metal);
    }else{
      part(0,.42,.66,.36,TEX.obsidian,metal);
      if(d.effect==='lamp'||d.effect==='emit'){
        drawGeo(GEO.spire,x,y+.76,z,.56,.76,.56,TEX.crystal,hue,on?1.5:.03,.0,.78);
      }else part(0,.66,.39,.14,TEX.crystal,hue,on?1.45:.04);
    }
    part(.38,.65,.17,.09,TEX.crystal,gold,.85);
  }
  function save(){return {mods:registry.slice(builtins),tick,values:[...signals],switches:[...switches]}}
  function restore(data){
    if(!data)return;
    for(const def of data.mods)register(def,true);
    signals=new Map(data.values);switches=new Set(data.switches);tick=data.tick;elapsed=0;
  }
  return {registry,definition,register,builtins,get,meta,value,forget,index,toggle,step,open,draw,save,restore,
    get cells(){return cells},get tick(){return tick},get switches(){return switches}};
})();
