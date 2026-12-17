// A cast commits to a pattern and a bearing. The floor, pose and projectiles
// all read that same snapshot, even when a hit crosses the phase threshold.
const Solaris=(()=>{
  const patterns=[
    {name:'日冕震击',hint:'退出红圈',duration:.86,radius:4.2,count:0,step:0},
    {name:'折光齐射',hint:'侧移避开扇面',duration:.82,count:5,step:.22},
    {name:'八方星芒',hint:'站到光线之间',duration:.76,count:8,step:Math.PI/4}
  ];
  const breakTime=3.6,impactTime=.38;
  const pattern=e=>patterns[e.atkType];
  const progress=e=>e.telegraph>0?Math.max(0,1-e.telegraph/pattern(e).duration):0;
  const impact=e=>(e.impact||0)/impactTime;
  const bearing=e=>Math.atan2(player.x-e.x,player.z-e.z);
  const first=e=>e.aim-(e.atkType===1?(pattern(e).count-1)*pattern(e).step/2:0);
  const inBlast=e=>Math.hypot(player.x-e.x,player.z-e.z)<patterns[0].radius&&Math.abs(player.y-e.y)<1.8;
  function restore(e){
    // Earlier saves stored one ranged type and no bearing. Give a fresh warning.
    if(!Number.isFinite(e.aim)){
      e.aim=bearing(e);
      if(e.atkType===1&&e.phase2)e.atkType=2;
      if(e.telegraph>0)e.telegraph=pattern(e).duration;
    }
    e.yaw??=e.aim;
    e.impact??=0;
  }
  function cancel(e){
    e.telegraph=e.impact=0;
    e.timer=Math.max(.85,e.timer);
  }
  function cast(e){
    const p=pattern(e);
    e.telegraph=0;e.impact=impactTime;e.timer=e.phase2?1.45:2;
    if(!p.count){
      cam.shake=.28;SFX.boss();
      spawnParticles(e.x,e.y+.35,e.z,[1,.49,.17],28,7.5);
      if(inBlast(e))hurtPlayer(28,e);
    }else{
      SFX.magic();
      for(let k=0;k<p.count;k++){
        const a=first(e)+k*p.step;
        projectiles.push({fromPlayer:false,x:e.x,y:e.y+.72,z:e.z,vx:Math.sin(a)*8.8,vz:Math.cos(a)*8.8,
          dmg:16,col:maskToRgb([1,2,4][k%3]),life:2.2,size:.46});
      }
    }
  }
  function update(e,dt,dist){
    if(dist<6.3)e.aggro=true;
    if(dist>11&&e.aggro){e.aggro=false;cancel(e)}
    bossMusicActive=e.aggro;
    if(!e.aggro)return;
    if(e.brokenTimer>0)return;
    if(e.telegraph<=0&&e.impact<=0&&!e.phase2&&e.hp<e.maxHp*.5){
      e.phase2=true;SFX.boss();cam.shake=.24;
      spawnParticles(e.x,e.y+1.6,e.z,[1,.27,.14],18,5);
    }
    const target=e.telegraph>0||e.impact>0?e.aim:bearing(e);
    const delta=target-e.yaw;
    e.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-12*dt));
    if(e.telegraph>0){
      e.telegraph-=dt;
      if(e.telegraph<=0)cast(e);
      return;
    }
    e.timer-=dt;
    e.impact=Math.max(0,e.impact-dt);
    if(e.impact>0)return;
    if(e.timer<=0){
      e.aim=target;
      e.atkType=dist<3.8?0:e.phase2?2:1;
      e.telegraph=pattern(e).duration;
      if(e.atkType===0)playTone(92,245,e.telegraph,'triangle',.1);
      else playTone(370,880,e.telegraph,'sine',.085);
    }else if(dist>3.2&&dist<11){
      const step=(e.phase2?2.4:1.7)*(e.slow>0?.6:1)*dt;
      e.x=Math.max(-6.5,Math.min(5.5,e.x+Math.sin(target)*step));
      e.z=Math.max(-10.2,Math.min(-6.2,e.z+Math.cos(target)*step));
    }
  }
  function hud(e){
    const bar=byId('bossBarWrap');
    const active=e?.aggro&&e.hp>0&&!isBuildMode&&!isBlueprintMode&&!isOrtho;
    bar.classList.toggle('hidden',!active);
    if(!active)return;
    const broken=e.brokenTimer>0,casting=e.telegraph>0;
    const p=pattern(e);
    byId('bossHpFill').style.width=e.hp/e.maxHp*100+'%';
    byId('bossPhaseTag').textContent=e.phase2?'Ⅱ · 超载':'Ⅰ';
    byId('bossShieldBadge').textContent=broken?'核心暴露':'护盾 '+e.shield;
    const mode=broken?'break':casting?'cast':'shield';
    const pct=broken?e.brokenTimer/breakTime:casting?progress(e):e.shield/e.maxShield;
    bar.dataset.state=mode;
    byId('bossGauge').style.width=pct*100+'%';
    byId('bossCue').textContent=broken?'破盾 · 伤害 ×2　'+(Math.ceil(e.brokenTimer*10)/10).toFixed(1)+' 秒':
      casting?p.name+' · '+p.hint:'弱点命中可削盾';
  }

  // Project onto walkable faces so the warning follows the temple stairs.
  function project(gl,u,e){
    if(!e||!(e.telegraph>0||e.impact>0)){
      gl.uniform4f(u.cast,0,0,0,0);return;
    }
    const p=pattern(e);
    gl.uniform4f(u.cast,e.x,e.y,e.z,e.telegraph>0?1:-impact(e));
    gl.uniform4f(u.pattern,first(e),p.step,p.count,p.radius||0);
    gl.uniform1f(u.charge,progress(e));
  }
  const shader=`
    uniform vec4 uCast, uPattern;
    uniform float uCharge;
    vec3 warning(vec3 col,vec3 pos){
      vec2 d=pos.xz-uCast.xz;
      float r=length(d), radius=uPattern.w;
      float fade=uCast.w>0.?1.:-uCast.w;
      if(radius>0.){
        if(r<.001||r>radius+.08 || abs(pos.y-uCast.y)>=1.8)return col;
        float line=1.-smoothstep(.025,.075,abs(r-radius));
        float sweep=1.-smoothstep(.015,.12,abs(r-radius*(uCast.w>0.?uCharge:1.-fade)));
        float ticks=step(.81,cos(24.*atan(d.y,d.x)))*smoothstep(radius-.36,radius-.24,r);
        float ink=max(line,max(sweep*.8,ticks*.72));
        vec3 red=mix(vec3(.77,.085,.08),vec3(1.,.73,.33),ink);
        return mix(col,red,fade*min(.98,.19+.18*uCharge+ink));
      }
      if(r<.5||r>12.||abs(pos.y-uCast.y) > 1.8)return col;
      float a=mod(atan(d.x,d.y)-uPattern.x+3.141593,6.283185)-3.141593;
      float lane=round(a/uPattern.y);
      if(uPattern.z<8. && (lane<0.||lane>=uPattern.z))return col;
      float offset=abs(sin(a-lane*uPattern.y))*r;
      float edge=1.-smoothstep(.025,.075,offset);
      float glow=1.-smoothstep(.04,.42,offset);
      float pulse=smoothstep(.62,1.,fract(.72*r-3.*uCharge));
      vec3 gold=mix(vec3(1.,.24,.1),vec3(1.,.88,.49),pulse*.75+.25*uCharge);
      return mix(col,gold,fade*min(.98,.76*edge+glow*(.17+.27*uCharge)));
    }
  `;
  return {restore,update,cancel,hud,project,shader,breakTime,progress,impact,inBlast};
})();
