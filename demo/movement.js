// Buffered jumps, directional wall kicks, air steering and a short grappling line.
const Traversal={
  jump(){
    const p=player;
    p.jumpBuffer=0;
    if(p.grapple){p.grapple=null;p.vy=10;p.grounded=false;p.coyote=0;SFX.jump(true);return}
    if(p.grounded||p.coyote>0){p.vy=10.2;p.grounded=false;p.coyote=0;SFX.jump(false);return}
    for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(p.wallCd>0||p.stamina<12||!isBlockedHoriz(p.x+x*.18,p.y,p.z+z*.18))continue;
      p.vx=-x*8;p.vz=-z*8;p.vy=10.8;p.stamina-=12;p.wallCd=.27;p.kick=.16;
      SFX.jump(true);spawnParticles(p.x,p.y+.45,p.z,[.5,.88,1],10,3);return;
    }
    if(p.airJumpsLeft>0){
      p.vy=9.8;p.airJumpsLeft--;SFX.jump(true);
      spawnParticles(p.x,p.y+.1,p.z,[1,.88,.35],12,3.8);return;
    }
    p.jumpBuffer=.14;
  },
  hook(){
    const p=player,c=rayPick.hit;
    if(p.grapple||p.hookCd>0||p.stamina<18||!c)return;
    const x=c.x-HALF_X+.5,z=c.z-HALF_Z+.5;
    const surface=cellTopHeight(c.x,c.y,c.z,c.y+1,true,x);
    const y=surface<0?c.y+1:surface;
    const length=Math.hypot(x-p.x,z-p.z,y-p.y);
    if(length<1.1||length>10)return spawnBreakPopup('钩索范围 1–10 格');
    p.grapple={x,y,z,time:0,duration:.18+length/22,startY:p.y};
    p.hookCd=.72;p.stamina-=18;p.plunge=false;p.dashTimer=0;p.coyote=0;p.grounded=false;
    playTone(390,1210,.18,'sine',.075);
  },
  vertical(dt){
    const p=player;
    p.vy-=26.5*dt;
    const next=p.y+p.vy*dt;
    // Cross each voxel boundary swept by the head, including fast grapple ascents.
    if(p.vy>0){
      for(let y=Math.floor(p.y+1.4999)+1;y<VH&&y<=next+1.5;y++){
        for(const dx of [-.25,.25])for(const dz of [-.25,.25]){
          const x=Math.floor(p.x+HALF_X+dx),z=Math.floor(p.z+HALF_Z+dz);
          const t=getV(x,y,z);
          if(t===BLK.AIR||t===BLK.PLATFORM||t===BLK.TORCH||Works.open(x,y,z))continue;
          p.y=y-1.5001;p.vy=0;p.grapple=null;return;
        }
      }
    }
    p.y=next;
  },
  update(dt,mx,mz,speed){
    player.gliding=false;
    const p=player;
    for(const k of ['jumpBuffer','wallCd','kick','hookCd'])p[k]=Math.max(0,p[k]-dt);
    const g=p.grapple;
    if(g){
      g.time=Math.min(g.duration,g.time+dt);
      const f=g.time/g.duration;
      const dy=g.startY+(g.y-g.startY)*f+1.65*Math.sin(f*Math.PI)-p.y;
      const remain=Math.max(dt,g.duration-g.time+dt);
      p.vx=(g.x-p.x)/remain;p.vz=(g.z-p.z)/remain;p.vy=dy/dt+26.5*dt;
      if(f>=1){p.grapple=null;spawnParticles(p.x,p.y,p.z,[.27,.86,1],9,3)}
    }else if(p.dashTimer>0){
      p.dashTimer-=dt;p.vx=p.dashDirX*17;p.vz=p.dashDirZ*17;
      if(!p.grounded)p.vy=0;
      if(Math.random()<.65)afterimages.push({x:p.x,y:p.y,z:p.z,life:.26,col:p.buffTimer>0?maskToRgb(p.buffColor):[.35,.88,1],explode:Regions.fighting()&&heroStats.effects.has('dash_nova')});
    }else if(p.kick<=0){
      const accel=1-Math.exp(-(p.grounded?29:12)*dt);
      p.vx+=(mx*speed-p.vx)*accel;p.vz+=(mz*speed-p.vz)*accel;
      if(!p.grounded&&!p.plunge&&keys.Space&&p.vy<-3.6&&p.stamina>0){
        p.gliding=true;p.vy=-3.6;p.stamina=Math.max(0,p.stamina-12*dt);
      }
    }
    // Keep horizontal collision steps shorter than a quarter voxel during bursts.
    const n=Math.max(1,Math.ceil(Math.hypot(p.vx,p.vz)*dt/.22));
    for(let i=0;i<n;i++){
      const nx=p.x+p.vx*dt/n,nz=p.z+p.vz*dt/n;
      if(!isBlockedHoriz(nx,p.y,p.z))p.x=nx;else p.vx=0;
      if(!isBlockedHoriz(p.x,p.y,nz))p.z=nz;else p.vz=0;
    }
  },
  draw(quad){
    const g=player.grapple;
    if(!g)return;
    const a=[player.x,player.y+.83,player.z],b=[g.x,g.y,g.z];
    const d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d)||1;
    quad(TEX.glow,a.map((v,i)=>(v+b[i])/2),[len*1.65,.075],d.map(v=>v/len),cam.right,[.39,.97,1,1]);
    quad(TEX.glow,a.map((v,i)=>(v+b[i])/2),[len*1.65,.075],d.map(v=>v/len),cam.up,[.4,.88,1,1]);
    quad(TEX.glow,b,[.65,.65],cam.right,cam.up,[.5,.92,1,1]);
  }
};
