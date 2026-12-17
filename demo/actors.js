// Articulated actors. Local forward is +Z, +Y up. A pose is built once and
// reused for sun depth and colour. All copies of a mesh use one instanced draw.
function createActors(gl,program){
  const vs=`#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in mat4 model;
  layout(location=6) in vec4 paint;
  uniform mat4 vp,lightVP;
  uniform int heroCount;
  flat out int other;
  out vec3 N,P;
  out vec4 C,lightSpace;
  void main(){
    other=gl_InstanceID>=heroCount?1:0;
    vec4 w=model*vec4(position,1.);
    N=normalize(transpose(inverse(mat3(model)))*normal);
    P=w.xyz; C=paint; lightSpace=lightVP*w; gl_Position=vp*w;
  }`;
  const depth=program(vs,'#version 300 es\nprecision highp float; void main(){}');
  const color=program(vs,`#version 300 es
  precision highp float;
  flat in int other;
  uniform vec3 hero;
  in vec3 N,P;
  in vec4 C,lightSpace;
  uniform highp sampler2D shadowMap;
  uniform vec3 eye,lights[12],colors[12];
  uniform float radii[12],day;
  uniform int count;
  out vec4 result;
  void main(){
    // Dither only the part of a foreground actor covering the traveller.
    // Use the same screen-space threshold for all layers of armour.
    if(other!=0){
      vec3 ray=normalize(P-eye);
      float front=dot(hero-P,ray);
      if(front>0.){
        float gap=length(hero-P-front*ray);
        float mask=(1.-smoothstep(.48,1.13,gap))*smoothstep(.0,.48,front);
        float pattern=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
        if(pattern<mask*.82)discard;
      }
    }
    vec3 n=normalize(N),v=normalize(eye-P),sun=normalize(vec3(-.75,.61,-.43));
    vec3 q=lightSpace.xyz*.5+.5;
    float lit=step(q.z-.0025,texture(shadowMap,q.xy).r);
    float key=step(.25,dot(n,sun))*lit;
    float edge=step(.71,1.-max(0.,dot(v,n)));
    vec3 light=mix(vec3(.36,.47,.70),vec3(.81,.79,.91),day)*(.84+.16*step(.24,n.y));
    light+=vec3(1.,.79,.52)*key*(.17+.38*day);
    for(int i=0;i<12;i++){
      if(i>=count)break;
      vec3 delta=lights[i]-P;
      float f=max(0.,1.-length(delta)/max(.01,radii[i]));
      light+=colors[i]*f*f*(.17+.8*max(0.,dot(n,normalize(delta))));
    }
    if(other==0)light+=vec3(.17,.12,.10)*(1.-day);
    vec3 c=C.rgb*(light+C.a)+vec3(1.,.8,.49)*edge*(.08+.46*key);
    c+=vec3(.26,.51,.68)*edge*.21;
    // Roll off bright metal and skin near overlapping lamps before RGBA8 clamps.
    float peak=max(c.r,max(c.g,c.b));
    if(peak>.72)c*=(.72+.28*(1.-exp(-3.57*(peak-.72))))/peak;
    result=vec4(c,1.);
  }`);
  const location=(p,name)=>gl.getUniformLocation(p,name);
  const loc=Object.fromEntries('vp lightVP shadowMap eye lights colors radii count day hero heroCount'.split(' ').map(k=>[k,location(color,k)]));
  const depthVP=location(depth,'vp');
  function shape(sides,rings){
    const vertices=[];
    const ring=(j,i)=>{
      const [y,r]=rings[j],a=(i+.5)*Math.PI*2/sides;
      return [Math.sin(a)*r,y,Math.cos(a)*r];
    };
    function tri(a,b,c){
      const x=b.map((n,i)=>n-a[i]),y=c.map((n,i)=>n-a[i]);
      const normal=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
      if(Math.hypot(...normal)<1e-7)return;
      for(const p of [a,b,c])vertices.push(...p,...normal);
    }
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<sides;i++){
      const a=ring(j,i),b=ring(j,i+1),c=ring(j+1,i+1),d=ring(j+1,i);
      tri(a,b,c);tri(a,c,d);
    }
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)}
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(let i=0;i<5;i++){
      gl.enableVertexAttribArray(2+i);gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,80,i*16);
      gl.vertexAttribDivisor(i+2,1);
    }
    gl.bindVertexArray(null);
    return {vao,buffer,count:vertices.length/6,instances:new Float32Array(20*1024),n:0};
  }
  const orb=shape(12,Array.from({length:9},(_,i)=>[-.5*Math.cos(i*Math.PI/8),.5*Math.sin(i*Math.PI/8)]));
  const cuff=shape(10,[[-.5,0],[-.5,.42],[-.38,.5],[.38,.5],[.5,.42],[.5,0]]);
  const flare=shape(12,[[-.5,0],[-.5,.5],[.42,.31],[.5,0]]);
  const point=shape(7,[[-.5,0],[-.19,.5],[.5,0]]);
  const blade=shape(4,[[-.5,0],[-.5,.69],[.31,.52],[.5,0]]);
  const face=shape(10,[[-.5,0],[-.44,.29],[-.17,.465],[.16,.5],[.45,.38],[.5,0]]);
  const drape=shape(10,[[-.5,0],[-.5,.5],[-.16,.448],[.31,.389],[.5,.286],[.5,0]]);
  const meshes=[orb,cuff,flare,point,blade,face,drape];
  const {sin,cos,PI}=Math;
  function joint(parent,x,y,z,rx=0,ry=0,rz=0){
    const m=mat4TRSY(x,y,z,1,1,1,ry);
    const c=cos(rx),s=sin(rx),a=cos(rz),b=sin(rz);
    // Local Y-X-Z composition, with translation in the parent frame.
    for(let row=0;row<3;row++){
      const u=m[row],v=m[4+row],w=m[8+row];
      m[8+row]=w*c-v*s;m[4+row]=(v*c+w*s)*a-u*b;m[row]=u*a+(v*c+w*s)*b;
    }
    return mat4Mul(parent,m);
  }
  const palette=new Map();
  let flash=0;
  function piece(mesh,m,x,y,z,w,h,d,hex,glow=0,rx=0,ry=0,rz=0){
    const node=joint(m,x,y,z,rx,ry,rz);
    const out=mesh.instances,at=mesh.n++*20;
    for(let i=0;i<3;i++){node[i]*=w;node[4+i]*=h;node[8+i]*=d}
    out.set(node,at);
    if(!palette.has(hex)){
      const n=parseInt(hex.replace('#',''),16);
      palette.set(hex,[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]);
    }
    const rgb=palette.get(hex);
    for(let k=0;k<3;k++)out[at+16+k]=rgb[k]*(1-flash)+flash;
    out[at+19]=glow;
  }
  const leather='49312a',dark='24222a',brass='c4843b',gold='ffcb60',ivory='f7e2b7',steel='7c8c98',skin='d89a70';
  const motion={yaw:.55,stride:0,run:0,lean:0,glide:0,clock:0};
  function advance(dt){
    const speed=Math.hypot(player.vx,player.vz);
    const attack=player.attackAnim>0||player.plunge;
    const target=attack?player.strikeYaw:speed>.45?Math.atan2(player.vx,player.vz):motion.yaw;
    const delta=target-motion.yaw;
    motion.yaw+=Math.atan2(sin(delta),cos(delta))*(1-Math.exp(-(attack?46:23)*dt));
    motion.run+=(Math.min(1,speed/6)-motion.run)*(1-Math.exp(-16*dt));
    motion.glide+=((player.gliding&&!attack?1:0)-motion.glide)*(1-Math.exp(-17*dt));
    motion.lean+=((player.dashTimer>0?.88:player.grapple?.66:motion.run*.24+motion.glide*.43)-motion.lean)*(1-Math.exp(-25*dt));
    motion.stride+=Math.min(speed,9)*dt*2.97;
    motion.clock+=dt;
  }
  // Four-head pixel proportions. Distinguish roles with silhouette and colour.
  function build(person,role,t){
    const hero=role==='hero',guard=role==='lia',smith=role==='albert',trader=role==='barto';
    const set=hero?equipped.chest?.set:'';
    const coat=hero?({warden:'344758',arcanist:'493453',gale:'175465'}[set]||'293b4b'):guard?'273952':smith?'56382e':'563342';
    const wrap=hero?'e43b20':guard?'335679':smith?'80603f':'90522f';
    const hair=hero?'8e402b':guard?'bb3e29':smith?'aea498':'30262a';
    const cloth=hero?'c6b68f':guard?'a3a395':smith?'9f917c':'b99968';
    const dx=player.x-person.x,dz=player.z-person.z;
    const yaw=hero?motion.yaw:Math.hypot(dx,dz)<4?Math.atan2(dx,dz):guard?-.5:.35;
    const size=hero?.791:smith?.797:trader?.728:.766;
    const root=mat4TRSY(person.x,person.y,person.z,size*1.13,size,size*1.09,yaw);
    const run=hero?motion.run:0,air=hero&&!player.grounded,phase=motion.stride;
    const swing=sin(phase)*run,lean=hero?motion.lean:0;
    const kind=hero?activeWeaponItem()?.weaponKind:'';
    const attack=hero&&player.attackAnim>0;
    const progress=attack?Math.max(0,1-player.attackAnim/(player.strikeTime||.18)):0;
    const sweep=attack?sin(PI*progress):0,melee=kind==='katana'||kind==='greatsword';
    const spin=attack&&melee?(player.comboStep%2?1:-1)*sin((progress-.5)*PI)*sweep:0;
    const breath=sin(t*2.4+person.x)*.007;
    const hips=joint(root,0,.638+Math.abs(swing)*.038-.065*lean-.065*sweep,0,0,.09*swing);
    const torso=joint(hips,0,0,0,lean+.145*sweep,spin*.97-.22*swing-.085,.035*swing);
    flash=hero&&player.hitFlash>0?.64:0;
    for(const side of [-1,1]){
      const step=side*swing;
      const lift=air?(side>0?1.07:-.32):step*.74+.075;
      const hip=joint(hips,side*.081,0,0,-lift,side*.115,side*.073);
      const knee=joint(hip,0,-.287,0,air?.97:.135+Math.max(0,cos(phase)*side)*run*.86);
      const foot=joint(knee,0,-.275,0,air?.24:-.062);
      piece(flare,hip,0,-.134,0,.178,.332,.188,dark,0,PI);
      piece(cuff,knee,0,-.065,0,.123,.206,.139,dark);
      piece(flare,knee,0,-.147,0,.155,.254,.155,leather,0,PI);
      piece(cuff,knee,0,-.074,0,.15,.055,.165,guard?steel:'744c36');
      piece(cuff,knee,0,-.22,0,.156,.029,.136,'865736');
      piece(blade,knee,0,-.027,.067,.099,.185,.054,guard?steel:'59402f',0,PI);
      piece(cuff,foot,0,-.01,.04,.133,.096,.225,leather);
      piece(cuff,foot,0,-.061,.055,.137,.034,.244,'201d22');
      piece(orb,foot,0,-.016,.123,.128,.079,.118,guard?steel:'664430');
    }
    const breadth=smith?.414:.334;
    // Fitted doublet, split coat, diagonal baldric and a hanging lamp.
    piece(flare,torso,0,.006,-.009,breadth+.046,.34,.303,coat);
    piece(cuff,torso,0,-.143,-.01,breadth+.039,.018,.298,brass);
    piece(flare,torso,0,.32,0,breadth+.047,.421+breath,.271,coat,0,PI);
    piece(cuff,torso,0,.123,0,breadth-.045,.205,.235,coat);
    piece(flare,torso,0,.345,.036,breadth,.29,.242,smith?leather:guard?steel:coat,0,PI);
    if(smith)piece(flare,torso,0,.085,.118,.372,.662,.143,'633a27');
    piece(cuff,torso,0,.085,.009,breadth+.013,.072,.294,leather);
    piece(cuff,torso,0,.085,.153,.083,.063,.025,brass);
    piece(cuff,torso,0,.085,.169,.047,.032,.011,dark);
    piece(cuff,torso,.007,.291,.14,.06,.477,.028,leather,0,.07,0,-.641);
    piece(cuff,torso,.061,.352,.159,.067,.035,.018,brass,0,0,0,-.641);
    piece(cuff,torso,.139,.043,.097,.102,.14,.095,'69412c');
    piece(cuff,torso,.139,.081,.106,.113,.046,.097,'93613c');
    if(hero){
      piece(cuff,torso,-.141,.032,.105,.031,.134,.027,brass);
      piece(point,torso,-.141,-.052,.119,.079,.156,.071,'6ad4c7',.53,0,t*.8);
      piece(cuff,torso,-.141,-.014,.119,.068,.024,.075,gold);
    }
    const shoulder=smith?.224:.185;
    for(const s of [-1,1]){
      piece(orb,torso,s*shoulder,.455,.003,.162,.164,.21,coat);
      if(guard||hero&&s===-1){
        const pad=joint(torso,s*shoulder,.46,0,0,0,-s*.29);
        piece(flare,pad,0,0,0,.212,.138,.257,guard?steel:'515461');
        piece(cuff,pad,0,-.051,0,.22,.021,.26,brass);
        piece(point,pad,0,.011,.114,.054,.114,.032,gold,.12);
      }
    }
    if(trader){
      piece(cuff,torso,0,.264,-.194,.424,.584,.262,leather);
      piece(cuff,torso,0,.398,-.219,.428,.072,.276,brass);
      piece(cuff,torso,0,.554,-.215,.176,.57,.185,'4b7168',0,0,0,PI/2);
      for(const s of [-1,1])piece(cuff,torso,s*.135,.55,-.216,.19,.034,.193,leather,0,0,0,PI/2);
    }
    if(hero||guard){
      // Two fluted, wind-driven fabric panels, asymmetrical over the sword hip.
      for(const s of [-1,1]){
        const length=(s<0?.864:.741)-(guard?.123:0);
        const cape=joint(torso,s*.083,.476,-.091,.196+.45*run+.085*sin(t*3.1+s)-.33*lean,
          s*.18+.084*sin(t*2),s*.082);
        piece(drape,cape,0,-length/2,0,.293,length,.135,hero?(s===1?'182841':'1b3b54'):coat);
        piece(drape,cape,0,-length*.952,-.037,.29,.028,.096,'a77943');
      }
      let tail=joint(torso,-.127,.494,-.122,1.08+run*.37,.92);
      for(let j=0;j<6;j++){
        tail=joint(tail,0,j?-.107:0,0,.043+.127*sin(t*6-j*.63),.09*cos(t*5-j));
        piece(cuff,tail,0,-.055,0,.124,.129,.048,j===4?gold:wrap,.145,0,.74);
      }
    }
    piece(cuff,torso,0,.546,0,.172,.183,.17,skin);
    piece(flare,torso,0,.489+breath,.005,.472,.162,.417,hero?wrap:cloth,.105,-.08,0,.14);
    piece(cuff,torso,0,.524+breath,.053,.357,.078,.331,wrap,.11,-.1,0,-.19);
    piece(point,torso,-.137,.463,.163,.073,.114,.051,gold,.23);
    // Small palette, angular fringe, a single dark eye stroke and a bright
    // iris. No sculpted lips or nose. The cut of the hair carries the facing.
    const head=joint(torso,0,.711+breath,.034,-.19-lean*.55,-spin*.35+.074*sin(t*1.55),-.022*swing);
    const glint=hero?'e58a45':smith?'e8ded1':guard?'f4814c':'8f5240';
    const shade=hero?'431f33':smith?'666079':guard?'652537':'311f32';
    piece(orb,head,0,.021,-.046,.421,.424,.402,shade);
    piece(face,head,0,-.032,.052,.329,.345,.306,'ffbd83',.105);
    for(const s of [-1,1]){
      piece(orb,head,s*.157,-.043,.038,.067,.084,.063,'eb955e');
      const blink=sin(t*1.92+person.z)>.993;
      piece(cuff,head,s*.072,-.054,.193,.048,blink?.015:.077,.034,'23162d',0,0,s*.38);
      if(!blink)piece(cuff,head,s*.072,-.069,.21,.022,.028,.017,hero?'31989c':'724036',.15);
      piece(cuff,head,s*.079,-.013,.19,.079,.019,.023,shade,0,0,s*.29,s*.22);
      piece(blade,head,s*.154,-.007,.125,.067,.251,.084,hair,0,PI+.1,0,s*.14);
      piece(point,head,s*.169,-.106,.049,.029,.083,.039,gold,.41,PI);
    }
    // Separate locks sit on a dark underpainting. Their ends sweep backward.
    piece(orb,head,0,.095,-.002,.424,.293,.401,hair);
    for(let j=-2;j<=2;j++){
      const x=.078*j,z=.166-.022*Math.abs(j),len=.153+.034*cos(j*2);
      piece(blade,head,x,.095,z,.127,len+.061,.093,shade,0,PI+.2,0,-.55);
      piece(blade,head,x,.119,z+.012,.121,len+.036,.089,hair,0,PI+.2,0,-.57);
      piece(blade,head,x+.016,.143,z+.047,.036,len*.66,.033,glint,.09,PI+.26,0,-.84);
    }
    if(hero){
      for(let j=-2;j<=2;j++){
        const x=j*.074;
        piece(blade,head,x,.146-.016*Math.abs(j),-.097,.127,.337,.167,hair,0,-1.04,-x*2,.56);
        piece(blade,head,x+.013,.182-.016*Math.abs(j),-.094,.047,.252,.119,glint,.035,-1.08,-x*2,.57);
        piece(point,head,x,.008,-.179,.119,.279,.131,shade,0,PI+.63,-x*3,-x);
      }
      piece(blade,head,-.033,.221,.029,.108,.249,.14,hair,0,-.67,0,.98);
      piece(cuff,head,0,.045,-.007,.431,.045,.403,'264458',0,.026,0,.035);
      piece(blade,head,-.251,.153,.015,.077,.276,.082,ivory,.11,-.48,0,.62);
      piece(point,head,-.198,.07,.11,.069,.113,.077,'55e5dc',.49);
      // Off-centre crest and long, tapering bangs.
      piece(blade,head,.026,.209,-.025,.104,.263,.151,shade,0,-.46,0,-1.06);
      piece(blade,head,.024,.216,-.016,.098,.235,.141,hair,0,-.46,0,-1.06);
      piece(blade,head,-.061,.083,.204,.096,.248,.048,shade,0,PI+.12,0,-.47);
      piece(blade,head,-.07,.103,.219,.082,.196,.041,hair,0,PI+.14,0,-.5);
      piece(blade,head,.086,.092,.181,.069,.183,.058,hair,0,PI+.19,0,.43);
      piece(blade,head,-.229,.091,.012,.057,.214,.069,wrap,.08,-.77,0,.78);
    }else if(smith){
      piece(point,head,0,-.177,.112,.317,.286,.203,glint,0,PI-.26);
      for(const s of [-1,1])piece(orb,head,s*.059,-.108,.16,.139,.052,.084,'eee2ce');
      piece(cuff,head,0,.105,0,.443,.05,.436,leather);
      for(const s of [-1,1]){
        piece(cuff,head,s*.086,.121,.192,.146,.072,.146,brass,0,PI/2);
        piece(cuff,head,s*.086,.121,.227,.097,.023,.097,'334a60',0,PI/2);
      }
    }else if(guard){
      piece(orb,head,0,.136,-.182,.181,.174,.192,hair);
      piece(point,head,0,-.074,-.244,.201,.494,.195,hair,0,PI+.34);
      piece(cuff,head,0,.126,0,.438,.037,.425,brass);
    }else{
      piece(cuff,head,0,.119,0,.597,.038,.527,dark,0,.075,0,.14);
      piece(flare,head,0,.205,-.012,.428,.17,.43,coat);
      piece(cuff,head,0,.159,0,.431,.036,.423,brass);
    }
    // Wrist sockets carry weapons through the entire strike, including torso twist.
    for(const side of [-1,1]){
      const armed=side===1&&((hero&&Regions.fighting())||guard||smith);
      const reach=armed?(attack?1.08*sweep:.15):0;
      const arm=joint(torso,side*shoulder,.432,0,.16+swing*side*.59-reach-(air?.31:0),armed?spin:0,side*(.14+lean*.27+.23*sweep+(hero?motion.glide*1.14:0)));
      const elbow=joint(arm,0,-.226,0,-.39-run*.49+reach*.15);
      const hand=joint(elbow,0,-.209,0);
      piece(flare,arm,0,-.127,0,.134,.294,.157,smith?cloth:coat,0,PI);
      piece(cuff,arm,0,-.217,0,.125,.052,.133,leather);
      piece(cuff,elbow,0,-.086,0,.102,.221,.119,leather);
      piece(flare,elbow,0,-.123,0,.123,.169,.128,guard?steel:'653f31',0,PI);
      piece(cuff,elbow,0,-.178,0,.109,.028,.124,brass);
      piece(orb,hand,0,0,0,.099,.129,.103,smith?skin:dark);
      if(!armed)continue;
      const grip=joint(hand,0,0,0,kind==='gun'?.23:guard?.34:.74+run*.08+(attack?1.5*sweep:0),spin*.78,-.18);
      const gem=hero?(CORE_INFO[activeWeaponItem()?.lightCore]?.col||'98eeff'):'7bcfff';
      if(guard||kind==='staff'){
        piece(cuff,grip,0,.27,0,.048,1.36,.048,leather);
        piece(point,grip,0,.996,0,.158,.346,.148,guard?steel:gem,.49);
        for(const r of [-1,1])piece(point,grip,r*.063,.901,0,.062,.233,.055,gold,.2,0,0,-r*.32);
      }else if(smith){
        piece(cuff,grip,0,.09,0,.064,.56,.064,leather);
        piece(cuff,grip,0,.316,0,.216,.214,.404,'555362');
        piece(cuff,grip,0,.316,0,.229,.216,.096,brass);
      }else if(kind==='gun'){
        piece(cuff,grip,0,.098,.155,.11,.517,.134,dark,0,PI/2);
        piece(cuff,grip,0,.106,.332,.145,.091,.155,brass,0,PI/2);
        piece(cuff,grip,0,.106,.422,.072,.04,.072,gem,.61,PI/2);
      }else{
        const length=kind==='katana'?.797:1.05,width=kind==='katana'?.062:.159;
        piece(cuff,grip,0,0,0,.053,.39,.053,leather);
        piece(cuff,grip,0,.135,0,.255,.048,.103,gold,.23);
        piece(blade,grip,0,.14+length/2,0,width,length,.049,'b3c5ce',.13);
        piece(blade,grip,width*.24,.14+length/2,.014,width*.25,length,.024,gem,.49);
        piece(orb,grip,0,-.182,0,.074,.094,.074,gold);
      }
    }
  }
  // Solaris floats on a spindle. The fan of sun blades is also the shield:
  // each live blade has one turquoise inset, including extra expedition pips.
  function guardian(e,t){
    const charge=Solaris.progress(e),recoil=Solaris.impact(e);
    const broken=e.brokenTimer>0,elapsed=Solaris.breakTime-e.brokenTimer;
    const fall=broken?Math.min(1,elapsed/.32,e.brokenTimer/.45):0;
    const drop=fall*fall*(3-2*fall);
    const lift=Math.sin(Math.min(1,charge*1.6)*PI/2);
    const slam=e.atkType===0;
    const raise=slam?lift*(1-Math.max(0,(charge-.86)/.14)**2):0;
    const spread=slam?0:lift+.65*recoil;
    const sway=sin(t*2.4)*.065*(1-drop);
    const root=mat4TRSY(e.x,e.y,e.z,1,1,1,e.yaw);
    const body=joint(root,0,1.64+sway+.22*raise-.52*drop-(slam?.46:.07)*recoil,0,
      .36*drop-.16*raise+.29*recoil);
    const onyx='242139',enamel='533053',rim='a15a37',inlay='edac56';
    const fire=e.phase2?'ff4330':'ff972f',light=e.slow>0?'78b3ff':'5adfea';
    const pulse=.43+.13*sin(t*5)+.51*charge;
    flash=.42*Math.max(0,e.hitFlash/.15);
    // An inverted stepped bell and a suspended, faceted power source.
    piece(point,body,0,-.73,0,.59,1.18,.59,fire,.25,PI,t);
    piece(flare,body,0,-.47,0,.91,.58,.77,onyx);
    piece(cuff,body,0,-.66,0,.9,.075,.78,rim);
    piece(cuff,body,0,-.32,0,.86,.13,.74,inlay);
    piece(flare,body,0,.09,0,1.39,.8,.91,enamel,.02,PI);
    piece(cuff,body,0,.49,0,1.14,.12,.85,inlay);
    piece(cuff,body,0,.09,.39,.71,.16,.71,onyx,0,PI/2);
    piece(cuff,body,0,.09,.48,.57,.055,.57,rim,.1,PI/2);
    piece(point,body,0,.08,.55,.36,.66,.31,broken?'fff1a7':fire,broken?.65:pulse,0,t*1.7);
    piece(point,body,0,.09,.691,.108,.443,.068,ivory,.34+pulse*.42);
    // Crown, recessed visor and swept cheek guards.
    const head=joint(body,0,.81,.075,-.18+.33*drop);
    piece(cuff,head,0,0,0,.67,.61,.61,onyx);
    piece(flare,head,0,.195,0,.81,.32,.72,enamel);
    piece(cuff,head,0,.099,0,.82,.065,.74,inlay);
    piece(point,head,0,.32,.25,.23,.57,.16,gold,.19);
    piece(point,head,0,-.074,.294,.124,.34,.095,rim,0,PI);
    for(const s of [-1,1]){
      piece(cuff,head,s*.135,.006,.292,.205,.063,.06,broken?onyx:fire,broken?0:1.1,0,s*.25,s*.19);
      piece(blade,head,s*.312,-.046,.155,.139,.52,.23,rim,0,PI,0,-s*.24);
      piece(point,head,s*.357,.282,0,.17,.69,.18,inlay,.09,-.26,0,-s*.45);
      const plate=joint(body,s*(.255+.27*drop),.135,.38,0,s*.47,-s*(.55+drop*.36));
      piece(blade,plate,0,.02,0,.3,.91,.15,onyx,.04);
      piece(blade,plate,0,.04,.072,.094,.94,.08,inlay,.15);
      piece(point,body,s*.424,-.58,0,.355,.92,.56,enamel,0,PI,0,s*.23);
      // The gauntlets rise in an arc before impact; ranged attacks open both arms.
      const arm=joint(body,s*.786,.31,0,-.19-raise*2.18+.15*drop,0,s*(.27+.96*spread+.18*raise));
      piece(orb,arm,0,0,0,.54,.51,.53,onyx);
      piece(flare,arm,0,.079,0,.79,.52,.71,enamel);
      piece(cuff,arm,0,-.135,0,.79,.07,.72,inlay);
      piece(cuff,arm,0,.158,0,.556,.047,.534,rim);
      piece(point,arm,0,.022,.316,.115,.235,.072,inlay,.16);
      piece(point,arm,0,.34,0,.38,.61,.44,rim,.08);
      piece(cuff,arm,0,-.302,0,.311,.413,.32,onyx);
      const hand=joint(arm,0,-.46,0,-.52-.47*raise+.4*drop+.28*recoil);
      piece(flare,hand,0,-.202,0,.552,.47,.53,onyx);
      for(const y of [-.04,-.406])piece(cuff,hand,0,y,0,y===-.04?.453:.575,.088,.552,inlay);
      piece(point,hand,0,-.225,.267,.148,.335,.096,fire,pulse);
      for(let j=-1;j<=1;j++)piece(blade,hand,j*.139,-.575,.06,.137,.338,.245,rim,.05,PI+.23);
    }
    flash=0;
    for(let i=0;i<e.maxShield;i++){
      const a=(i/(e.maxShield-1)-.5)*(3.82+.37*spread);
      const pivot=joint(body,0,.27,-.46,-.13,0,a);
      const live=i<e.shield;
      const length=1.05+.17*cos(i*PI)+.19*lift+.11*sin(2.7*t+i);
      const wing=joint(pivot,0,.78,0,-.23-.97*drop);
      piece(blade,wing,0,length*.45,0,.284,length,.132,live?enamel:onyx);
      piece(blade,wing,0,length*.48,.066,.076,length,.06,live?inlay:rim,live?.16:0);
      if(live)piece(point,wing,0,length+.045,0,.173,.355,.174,e.phase2?fire:light,pulse,0,t);
      if(broken&&elapsed<.56){
        const k=elapsed/.56,r=1.06+1.31*k,size=.18*(1-k);
        piece(point,root,-sin(a)*r,1.84+cos(a)*1.14+.7*k-2.55*k*k,sin(i*3)*k,
          size,size*2,size,light,.52,k*7,0,a);
      }
    }
  }
  const beastPose=createBeastPoses({joint,piece,orb,cuff,point,blade,flare});
  function pose(){
    for(const mesh of meshes)mesh.n=0;
    build(player,'hero',motion.clock);
    for(const mesh of meshes)mesh.heroCount=mesh.n;
    for(const person of worldNpcs)build(person,person.id,motion.clock);
    for(const e of enemies){
      if(!Regions.visible(e))continue;
      if(e.kind==='boss')guardian(e,motion.clock);
      else{
        flash=.61*e.hitFlash/.15;
        beastPose(e,motion.clock);
        flash=0;
      }
    }
    for(const mesh of meshes){
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.instances.subarray(0,20*mesh.n),gl.DYNAMIC_DRAW);
    }
  }
  function draw(shaded=false){
    for(const mesh of meshes)if(mesh.n){
      if(shaded)gl.uniform1i(loc.heroCount,mesh.heroCount);
      gl.bindVertexArray(mesh.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.count,mesh.n);
    }
    gl.bindVertexArray(null);
  }
  function cast(light){
    gl.useProgram(depth);gl.uniformMatrix4fv(depthVP,false,light);draw();
  }
  function shade(cam,light,lp,lc,lr,count,day){
    gl.useProgram(color);
    gl.uniform3f(loc.hero,player.x,player.y+.66,player.z);
    gl.uniformMatrix4fv(loc.vp,false,cam.viewProj);gl.uniformMatrix4fv(loc.lightVP,false,light);
    gl.uniform3fv(loc.eye,cam.eye);gl.uniform3fv(loc.lights,lp);gl.uniform3fv(loc.colors,lc);
    gl.uniform1fv(loc.radii,lr);gl.uniform1i(loc.count,count);gl.uniform1f(loc.day,day);gl.uniform1i(loc.shadowMap,1);
    draw(true);
  }
  return {advance,pose,cast,shade,motion,meshes};
}
