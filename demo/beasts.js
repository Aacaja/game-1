// The v1 save keys (including "slime" for the owl) stay stable.
const Beasts=(()=>{
  const moves={
    slime:{range:2,windup:.5,speed:2.3,reach:1.8},
    golem:{range:2.9,windup:.72,speed:1.4,reach:1.8},
    stalker:{range:0,windup:.63,speed:2.3,reach:4.5}
  };
  const progress=e=>e.telegraph>0?1-e.telegraph/moves[e.kind].windup:0;
  function threatens(e){
    return Math.hypot(player.x-e.x,player.z-e.z)<moves[e.kind].range&&Math.abs(player.y-e.y)<1.4;
  }
  function update(e,dt){
    const m=moves[e.kind],dx=player.x-e.x,dz=player.z-e.z,dist=Math.hypot(dx,dz);
    const angle=Math.atan2(dx,dz);
    e.yaw??=angle;e.stride??=0;e.run??=0;e.aim??=angle;
    const target=e.telegraph>0?e.aim:angle;
    e.yaw+=Math.atan2(Math.sin(target-e.yaw),Math.cos(target-e.yaw))*(1-Math.exp(-14*dt));
    e.recoil=Math.max(0,(e.recoil||0)-dt);
    let speed=0;
    if(e.telegraph>0){
      e.telegraph=Math.max(0,e.telegraph-dt);
      if(!e.telegraph){
        e.recoil=.24;
        e.timer=m.range?1.9:1.8;
        if(m.range){
          spawnParticles(e.x,e.y+.3,e.z,[1,.4,.2],14,4.8);
          if(threatens(e))hurtPlayer(e.kind==='golem'?20:12,e);
        }else{
          projectiles.push({fromPlayer:false,x:e.x,y:e.y+.7,z:e.z,vx:Math.sin(e.aim)*8.6,vz:Math.cos(e.aim)*8.6,
            dmg:13,col:[.9,.3,.95],life:1.6,size:.4});
        }
      }
    }else{
      e.timer-=dt;
      if(e.timer<=0&&dist<(m.range?m.range:8)){
        e.aim=angle;e.telegraph=m.windup;
      }else if(dist>m.reach&&dist<8.5&&!e.recoil){
        const step=m.speed*(e.slow>0?.6:1)*dt;
        const x=e.x+dx/dist*step,z=e.z+dz/dist*step;
        if(Regions.at({x,z})===Regions.habitat(e)&&!isBlockedHoriz(x,e.y,z)){
          e.x=x;e.z=z;speed=step/dt;
          e.stride+=step*(e.kind==='golem'?4:5.8);
        }
      }
    }
    e.run+=(speed/m.speed-e.run)*(1-Math.exp(-15*dt));
  }
  function warn(e,quad){
    const m=moves[e.kind],p=progress(e);
    if(m.range){
      // The ring texture's stroke is centred 104 pixels from the centre of the 256px sprite.
      const diameter=m.range*32/13;
      quad(TEX.ring,[e.x,e.y+.07,e.z],[diameter,diameter],[1,0,0],[0,0,1],[1,.21,.15,.44+.48*p]);
    }else{
      const x=Math.sin(e.aim??e.yaw??0),z=Math.cos(e.aim??e.yaw??0);
      const along=[x,0,z],across=[z,0,-x],mid=[e.x+x*4.4,e.y+.1,e.z+z*4.4];
      quad(TEX.glow,mid,[14,.32],along,across,[1,.24,.66,.75]);
      quad(TEX.glow,mid,[13,.087],along,across,[1,.8,.67,.9]);
      quad(TEX.glow,[e.x+x*p*8.8,e.y+.115,e.z+z*p*8.8],[.85,.43],along,across,[1,.68,.91,1]);
    }
  }
  return {update,warn,progress,threatens};
})();

// Hand-built silhouettes, with local forward along +Z just like the traveller.
function createBeastPoses({joint,piece,orb,cuff,point,blade,flare}){
  const {sin,cos,PI}=Math;
  const ink='17172c',gold='ffc468',teal='5ef0e6',silver='a2bdcc';
  function owl(root,t,wind,hit,down,gem){
    const pine='154352',jade='308a78',lime='adcd69';
    const flap=sin(t*12);
    const body=joint(root,0,.69+.065*flap+.2*wind-.21*hit-.32*down,.19*hit,.18*wind+.44*hit+.32*down);
    piece(orb,body,0,-.058,0,.656,.68,.55,pine);
    piece(orb,body,0,-.079,.127,.495,.552,.411,lime);
    piece(point,body,0,-.13,.325,.12,.24,.09,gem,.46);
    const face=joint(body,0,.19,.066,-.26-.31*wind);
    piece(orb,face,0,0,0,.757,.529,.581,jade);
    for(const s of [-1,1]){
      piece(point,face,s*.266,.214,-.038,.204,.425,.182,pine,0,-.25,0,-s*.4);
      piece(orb,face,s*.154,.01,.213,.361,.376,.168,lime);
      piece(orb,face,s*.145,.017,.246,.303,.319,.167,ink);
      piece(orb,face,s*.144,.012,.312,.137,down?.025:.173,.064,gem,.49);
      piece(blade,face,s*.171,.156,.242,.084,.44,.079,gold,.12,0,0,-s*1.1);
      piece(point,body,s*.132,-.315,.105,.118,.187,.148,gold,0,PI-.45);
      const wing=joint(body,s*.262,.024,-.053,-.31,0,s*(1.43+.65*flap*(1-down)+.66*wind-.88*hit-.99*down));
      piece(orb,wing,0,-.136,0,.243,.452,.29,jade);
      for(let k=0;k<3;k++){
        piece(blade,wing,0,-.296+.036*k,.121-.119*k,.112,.55,.162,k===0?lime:k===1?jade:pine,.05,PI+.22*k);
      }
    }
    piece(point,face,0,-.07,.286,.114,.2,.182,gold,.13,PI-.55);
  }
  function stalker(root,t,wind,hit,down,gem,step,run){
    const plum='453166',lilac='9783be';
    const body=joint(root,0,.53+.04*run*cos(2*step)-.136*wind-.22*down,.16*hit,.1*wind-.11*hit);
    piece(orb,body,0,0,-.053,.481,.447,.93,plum);
    piece(orb,body,0,.058,.218,.58,.546,.483,ink);
    const head=joint(body,0,.232-.05*down,.39,-.24+.34*down);
    piece(orb,head,0,0,0,.472,.408,.528,plum);
    piece(orb,head,0,-.084,.223,.324,.19,.312,lilac);
    piece(orb,head,0,-.053,.369,.138,.094,.074,ink);
    for(const s of [-1,1]){
      piece(point,head,s*.145,.212,-.052,.182,.414,.185,ink,0,-.27,0,-s*.25);
      piece(point,head,s*.146,.223,.001,.088,.241,.09,lilac,.11,-.27,0,-s*.25);
      piece(cuff,head,s*.124,.016,.199,.161,.048,.054,gem,.81,0,s*.46,s*.26);
      for(let k=0;k<3;k++)piece(point,body,s*(.218-.04*k),.16-.071*k,.173+.106*k,
        .187,.49,.214,k===1?lilac:plum,.05,-1.1,0,-s*.34);
      for(const pair of [-1,1]){
        const wave=s*pair*run;
        const hip=joint(body,s*.164,-.028,pair*.279,wave*sin(step)*.57-.13*pair);
        const knee=joint(hip,0,-.226,0,pair*.29+wave*.49*cos(step)+.77*down);
        piece(cuff,hip,0,-.082,0,.156,.296,.198,plum);
        piece(cuff,knee,0,-.106,0,.101,.255,.114,ink);
        piece(cuff,knee,0,-.131,0,.114,.049,.116,lilac);
        piece(orb,knee,0,-.225,.036,.139,.134,.224,ink);
      }
    }
    piece(point,body,0,.063,.482,.13,.259,.113,gem,.4+wind);
    let tail=joint(body,0,.038,-.405,1.87-.52*down);
    for(let k=0;k<5;k++){
      tail=joint(tail,0,k?-.149:0,0,.153*sin(t*4-k*.6),0,.19*cos(t*4-k*.57));
      const size=.083+.119*sin(k*.71);
      piece(orb,tail,0,-.08,0,size,.284,size,k===4?lilac:plum);
    }
  }
  function golem(root,t,wind,hit,down,gem,step,run){
    const rock='405069',moss='809167';
    const body=joint(root,0,.923+.054*run*cos(step*2)+.11*wind-.159*hit-.19*down,0,.17*hit+.25*down,-.21*run*sin(step));
    piece(flare,body,0,0,0,.96,.69,.693,rock,0,PI);
    piece(cuff,body,0,-.239,0,.696,.084,.581,moss);
    piece(point,body,0,.013,.36,.265,.481,.219,gem,.63);
    const head=joint(body,0,.463,.125,-.18+.34*down);
    piece(cuff,head,0,0,0,.47,.415,.422,ink);
    piece(cuff,head,0,.107,0,.549,.183,.504,silver);
    piece(cuff,head,0,.206,0,.512,.082,.483,moss);
    for(const s of [-1,1]){
      piece(orb,head,s*.094,-.024,.194,.089,.073,.045,gem,.9);
      piece(blade,body,s*.216,.112,.329,.2,.466,.126,silver,0,0,0,-s*.77);
      const arm=joint(body,s*.525,.155,0,.52*s*run*sin(step)-2.28*wind-.42*hit,0,s*.22);
      piece(cuff,arm,0,-.16,0,.294,.492,.293,ink);
      piece(orb,arm,0,0,0,.458,.515,.532,rock);
      piece(cuff,arm,0,.139,0,.504,.201,.555,moss);
      piece(point,arm,0,.287,-.019,.222,.486,.255,gem,.17,-.28,0,-s*.53);
      const fist=joint(arm,0,-.327,0,-.34-.56*wind);
      piece(cuff,fist,0,-.154,0,.402,.459,.489,rock);
      piece(cuff,fist,0,-.063,0,.419,.078,.502,silver);
      piece(cuff,fist,0,-.228,0,.41,.034,.502,gem,.45);
      const leg=joint(root,s*.225,.518,0,-s*.46*run*sin(step));
      piece(cuff,leg,0,-.152,0,.319,.442,.328,rock);
      piece(cuff,leg,0,-.238,0,.36,.102,.372,silver);
      piece(cuff,leg,0,-.396,.065,.391,.263,.483,ink);
    }
  }
  const poses={slime:owl,stalker,golem};
  return function pose(e,t){
    const root=mat4TRSY(e.x,e.y,e.z,1,1,1,e.yaw??Math.atan2(player.x-e.x,player.z-e.z));
    const down=Math.min(1,e.brokenTimer/.3);
    const p=Beasts.progress(e);
    const wind=Math.sin(p*PI*.5)*(1-Math.max(0,(p-.8)/.2)**2);
    const gem=down?gold:e.slow>0?'7cbaff':e.telegraph>0?'ff6537':teal;
    poses[e.kind](root,t+e.id,wind,(e.recoil||0)/.24,down,gem,e.stride||0,(e.run||0)*(1-down));
  };
}
