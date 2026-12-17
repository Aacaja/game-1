// Integer raster art. All palettes run from shadow to rim light.
const Atelier = (() => {
  const colors = s => s.split(' ').map(c=>'#'+c);
  function random(seed) {
    return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  function pen(ctx) {
    function dot(x,y,c,w=1,h=1) {
      ctx.fillStyle=c; ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    }
    function line(x,y,u,v,c,w=1) {
      const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)));
      for(let i=0;i<=n;i++) dot(x+(u-x)*i/n,y+(v-y)*i/n,c,w,w);
    }
    function oval(x,y,a,b,c) {
      for(let i=-b;i<=b;i++) {
        const r=Math.round(a*Math.sqrt(1-i*i/(b*b)));
        dot(x-r,y+i,c,2*r+1);
      }
    }
    function poly(c,...points) {
      const ys=points.filter((_,i)=>i%2);
      for(let y=Math.min(...ys);y<Math.max(...ys);y++){
        let xs=[];
        for(let i=0;i<points.length;i+=2){
          const j=(i+2)%points.length, a=points[i+1], b=points[j+1];
          if((a>y)!=(b>y)) xs.push(points[i]+(points[j]-points[i])*(y-a)/(b-a));
        }
        xs.sort((a,b)=>a-b);
        for(let i=0;i<xs.length;i+=2) dot(xs[i],y,c,Math.max(1,xs[i+1]-xs[i]));
      }
    }
    return {dot,line,oval,poly};
  }
  const ink='#211c30', gold='#ffcf71', bronze='#a76235', pearl='#fff1c6';
  // Independent scarf, stride, coat tails, grip and blade poses on a 56x56 sheet.
  function actor(ctx,role,frame=0,set='',weapon='',gem='#8af6ff'){
    const {dot,line,oval,poly}=pen(ctx);
    const smith=role==='albert', trader=role==='barto', guard=role==='lia', hero=role==='hero';
    const coat=colors(({gale:'162338 18404a 24716c 55b89d',warden:'252134 484259 8599a3 d7dabe',arcanist:'251834 4e3066 995396 e498bc',lia:'231f38 31395e 546a96 a4c8de',albert:'2c202b 643333 984f31 db8a42',barto:'241c38 553056 914052 e6944c'})[hero?set:role]||'181a32 273254 3c6385 7ccbd3');
    const hair=colors(smith?'564051 8d7780 ccb3a0 ffe9c6':guard?'462339 983043 e85a36 ffa750':trader?'23182a 3c2334 643c3f ae6550':hero?'431f33 8e402b c06030 fca956':'412a40 95604d e4a967 ffe1a0');
    const step=[0,3,5,2,0,-3,-5,-2,6,5,6][frame], swing=frame>=9;
    const drift=[0,1,2,1,0,-1,-2,-1,-3,-2,-1][frame];
    const bob=frame===8?-2:Math.abs(step)>3?1:0;
    const skin='#ffc591',shade='#cb7254';
    for(const side of [-1,1]){
      let x=26+side*4+step*side, y=49-(frame===8?(side===1?3:6):Math.max(0,-side*step));
      line(26+side*3,36,x-2,y-3,ink,6); line(27+side*3,36,x-1,y-4,'#57404a',3);
      dot(x-2,y-3,ink,8,5); dot(x-1,y-2,bronze,5,2); dot(x-2,y-5,gold,5);
      dot(x+3,y-2,'#e6a456',2);
    }
    ctx.save();ctx.translate(0,bob);
    poly(ink,19,23,33,26,37,43,27,39,11,45,5,42,12,39);
    poly(coat[1],20,24,29,27,25,38,11,43,7,42,15,38);
    poly(coat[2],20,26,22,32,16,38,10,41);
    line(12,41,21,37,bronze);
    if(guard){line(15,10,10,47,ink,3);line(16,10,11,47,gold);poly('#d2ecfb',14,10,18,0,19,10,16,14)}
    if(trader){dot(10,21,ink,13,18);dot(11,22,'#844a36',10,15);dot(11,25,gold,10,2);dot(13,21,bronze,2,16)}
    poly(ink,19,22,34,22,38,32,34,35,38,42,28,40,24,43,16,42,19,34,15,30);
    poly(coat[2],20,24,32,24,35,31,32,34,36,40,29,37,26,40,19,40,22,31);
    poly(coat[1],19,25,29,29,25,39,19,40,22,33);
    line(32,26,29,37,gold);line(22,26,32,34,'#63343a',2);
    dot(20,33,ink,15,3);dot(28,33,gold,4,3);dot(29,34,bronze,2);
    dot(19,34,bronze,5,4);dot(20,34,gold,3);
    oval(20,27,5,4,ink);oval(20,26,4,3,coat[3]);oval(19,27,4,2,coat[1]);
    line(17,29,21,30,gold);dot(17,31,ink,5,5);dot(18,32,shade,3,3);
    const red=hero?'#ea4932':guard?'#e5ad51':'#64c0a9';
    if(hero||guard){
      poly('#702638',23,21,17,27,9,24+drift,0,27+drift,4,22+drift,0,19+drift,12,20+drift);
      poly(red,22,22,17,25,8,22+drift,3,24+drift,6,22+drift,2,20+drift,13,21+drift);
      line(5,21+drift,10,21+drift,'#ff9750');
    }
    oval(27,15,10,10,ink);oval(28,15,9,9,hair[1]);
    dot(25,13,shade,12,9);dot(26,16,skin,11,5);dot(28,21,skin,7,2);
    for(let x of [28,35]){dot(x,16,ink,2,4);dot(x,16,pearl);dot(x,19,'#287787');dot(x-1,15,hair[0],3)}
    dot(26,20,'#ed8e68',2);dot(31,21,'#983f42',2);
    oval(23,18,2,2,shade);dot(23,19,gold,1,3);
    if(smith){oval(30,23,7,4,hair[2]);poly(hair[3],25,22,30,24,37,21,32,30);dot(30,22,hair[0],4)}
    else {line(21,23,29,25,ink,3);line(22,22,29,24,red,3);line(23,22,32,23,'#ffae64')}
    poly(ink,15,17,18,11,15,11,23,5,31,4,29,2,38,8,41,15,34,13,32,16,31,12,24,18,24,15,19,23,19,18);
    poly(hair[2],17,14,22,10,19,10,26,6,32,6,36,8,39,13,33,10,33,14,30,10,26,15,26,12,20,19,21,14);
    line(21,11,28,7,hair[3],2);line(32,7,36,10,hair[3]);line(20,16,23,13,hair[1]);
    if(hero){
      poly(ink,19,12,10,3,10,0,17,2,20,8);
      poly(pearl,18,10,11,3,11,1,16,3,20,8);
      line(13,4,20,11,gold);
      oval(20,11,2,2,bronze);dot(20,10,'#6feae1',2,2);
    }
    if(trader){
      poly(ink,12,12,17,10,20,5,27,2,35,4,39,9,42,10,34,11,25,10,17,14);
      poly(coat[2],16,11,21,6,28,3,35,5,37,8,28,7);
      line(18,11,29,7,gold);line(29,7,38,9,bronze);
      poly(pearl,20,9,10,3,11,0,17,3);line(15,2,20,8,gold);
      oval(20,9,2,2,bronze);dot(20,8,gem,2,2);
    }
    const ax=swing?41:35, ay=frame===9?24:34;
    line(32,28,ax-2,ay-1,ink,5);line(33,28,ax-1,ay-1,coat[2],3);
    if(hero||smith){
      const end=weapon==='gun'?[50,ay-3]:smith?[42,21]:weapon==='staff'?[43,12]:swing?[54,ay+(frame===9?-16:7)]:[52,15];
      const [u,v]=end, wide=weapon==='greatsword'||weapon==='gun'?5:2;
      line(ax-3,ay+2,u-1,v,ink,wide+2);line(ax,ay,u,v,weapon==='staff'?bronze:'#7791a9',wide);
      line(ax,ay,u,v,pearl);line(ax+3,ay,u,v+1,gem);
      if(smith){dot(41,18,ink,14,8);dot(42,19,'#827687',12,4)}
      if(weapon==='staff'){oval(u,v,5,6,gold);oval(u,v,4,5,ink);oval(u,v,2,3,gem);dot(u,v-2,pearl)}
      line(ax,ay-4,ax+6,ay+2,gold,2);
    }
    dot(ax-1,ay,ink,5,5);dot(ax,ay,skin,3,3);
    ctx.restore();
  }
  function tree(ctx,seed,autumn){
    const {dot,line,oval}=pen(ctx),rand=random(seed);
    const p=colors(autumn?'342339 642e38 9f3d2b ca5b27 ee872f ffb942 ffee90':'122331 163438 185047 30704b 659747 a6ba52 e4d774');
    for(let i=0;i<16;i++){
      const x=45+rand()*25,y=124-rand()*10;
      line(x,y,57,76,ink,4); line(x+2,y,59,76,'#734139',2);
      line(56,76+rand()*17,25+rand()*67,40+rand()*31,'#402738',3);
    }
    line(59,112,61,77,'#bb7041',2);
    for(let i=0;i<72;i++){
      const a=rand()*6.28,r=Math.sqrt(rand()),x=56+Math.cos(a)*r*41,y=47+Math.sin(a)*r*31-i*.12;
      const size=6+rand()*9,k=Math.min(3,Math.max(0,Math.floor((86-y+x*.15)/26)));
      oval(x,y,size,Math.floor(size*.65),p[k]);
      for(let j=0;j<140;j++){
        const q=rand()*6.28,d=rand()*size,dx=Math.cos(q)*d,dy=Math.sin(q)*d*.78;
        const shade=Math.min(6,Math.max(0,Math.floor(k+rand()*2.1+(dx*.45-dy)*.20)));
        dot(x+dx,y+dy,p[shade],1+rand()*3,1+rand());
      }
    }
    for(let i=0;i<180;i++)dot(39+rand()*40,115+rand()*12,p[i%5],2,2);
  }
  function paving(ctx){
    const rand=random(319),{dot}=pen(ctx);
    const p=colors('443841 665354 8a7366 a48e7a b49c83 cfba9b e0caac');
    dot(0,0,p[0],96,96);
    for(let y=0;y<96;y+=8){
      for(let x=-(y%16?8:0);x<96;x+=16){
        const k=2+Math.floor(rand()*3);
        for(let u of [x,x+96]){
          dot(u,y,p[1],15,8);dot(u+1,y,p[k],14,6);dot(u,y+1,p[k],15,4);
          dot(u+2,y,p[k+1],11);dot(u+14,y+1,p[k+1],1,4);
          for(let j=0;j<12;j++)dot(u+1+rand()*11,y+1+rand()*4,p[k+(rand()>.6?1:-1)],2);
          if(rand()<.2)dot(u,y+6,'#53603b',5,2);
        }
      }
    }
  }
  // adversaries
  function banner(ctx){
    const {line,dot,poly,oval}=pen(ctx);
    poly('#442337',5,1,42,1,41,65,24,79,6,65);
    poly('#873049',7,4,40,4,39,64,24,76,8,64);
    for(const i of [9,15,29,35]){
      line(i,5,i,63,i===9||i===35?gold:'#a64042',2);
      line(i,63,24,73,bronze);
    }
    dot(1,2,bronze,45,4);dot(2,2,gold,42);
    oval(24,34,11,11,bronze);oval(24,34,9,9,'#542340');
    poly(gold,24,14,27,31,39,34,27,37,24,54,21,37,9,34,21,31);
    poly(pearl,24,24,27,34,24,44,21,34);
    for(let i=0;i<5;i++)line(12+i*6,69+Math.min(i,4-i)*4,12+i*6,77+Math.min(i,4-i)*4,gold);
  }
  function supplies(ctx){
    const {line,dot,oval}=pen(ctx);
    function barrel(x,y){
      oval(x,y,12,17,ink);
      for(let i=-10;i<=10;i++)dot(x+i,y-14,i%4===0?'#4a2926':i<2?'#834231':'#b86936',1,29);
      oval(x,y-14,10,4,bronze);oval(x,y-14,8,3,'#472328');
      for(let j of [-9,7]){dot(x-11,y+j,ink,23,4);dot(x-10,y+j,'#757071',21,2);dot(x+4,y+j,'#eed6a8',4)}
    }
    barrel(16,29);barrel(44,32);
    for(let i=0;i<7;i++){oval(38+i*2,14-i%3*2,3,3,i%2?'#ba3630':'#f27929');dot(38+i*2,13-i%3*2,pearl)}
    dot(6,34,ink,32,19);dot(8,35,bronze,28,16);
    for(let y=36;y<52;y+=5)dot(8,y,'#673528',28,2);
    line(8,35,33,49,'#d79049',3);line(9,49,33,35,'#dfa65a',3);
    for(let i=0;i<20;i++){
      const x=31+i%7*4,y=51-Math.floor(i/7)*4;
      oval(x,y,3,3,['#556633','#8c983e','#de922b'][i%3]);dot(x,y-2,pearl);
    }
  }
  function dial(ctx){
    const {dot}=pen(ctx);
    for(let y=0;y<160;y++)for(let x=0;x<160;x++){
      const dx=x-80,dy=y-80,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
      if(r>79)continue;
      let c=r>77||r<10||Math.abs(r-57)<2||Math.abs(r-71)<1?gold:r>71?'#482d32':'#284148';
      if(r<54&&r*(1+5*Math.abs(Math.sin(a*4)))<55)c=Math.sin(a*8)>0?gold:bronze;
      if(r>60&&r<68&&Math.cos(a*24)>.75)c=bronze;
      dot(x,y,c);
    }
  }
  function beast(ctx,kind){
    const {dot,line,oval,poly}=pen(ctx);
    const boss=kind==='boss',wolf=kind==='stalker',owl=kind==='slime';
    const p=colors(boss?'231a32 392545 643758 a9554a ffb73c fff7bd':wolf?'111629 26213f 4c3969 80669e b995e6 ffcee8':owl?'122638 194253 287f85 59c488 b7e476 fef5ad':'182435 293948 485761 748486 bdbaa5 eee3bf');
    const gem=boss?'#ff9140':'#61efff';
    function facet(x,y,w,h){
      poly(ink,x-w-1,y,x,y-h-2,x+w+1,y,x,y+h+2);
      poly(p[2],x-w,y,x,y-h,x+w,y,x,y+h);
      poly(p[3],x,y-h,x+w,y,x,y+h);poly(p[4],x-w,y,x,y-h,x,y);
      line(x,y-h,x+w,y,p[5]);
    }
    if(wolf){
      for(let i=0;i<4;i++)line(21+i*8,42,15+i*10,55,p[1],5);
      poly(ink,0,14,22,29,45,26,51,11,55,26,64,32,54,39,43,36,37,47,18,48,7,38);
      for(let i=0;i<6;i++)poly(p[i%3+1],6+i*7,17+i,26+i*6,29,24+i*6,43,10+i*7,37);
      line(40,24,53,31,p[5],2);dot(51,30,gem,5,2);line(23,42,36,33,gem);
      return;
    }
    for(let side of [-1,1]){
      if(boss)for(let i=0;i<5;i++){
        const x=32+side*(15+i*3);
        poly(p[1],32+side*10,34,x,1+i*5,x,22+i*5,32+side*12,45);
        line(x,3+i*5,32+side*12,36+i,p[4]);dot(x,5+i*5,p[5],2,3);
      }
      if(!owl)facet(32+side*8,51,6,10);
      facet(32+side*20,34,owl?7:9,owl?8:13);
      if(!owl)facet(32+side*22,45,6,7);
    }
    facet(32,36,16,18);
    if(owl){oval(32,32,17,15,p[1]);oval(32,32,15,13,p[3]);}
    for(let side of [-1,1]){
      const x=32+side*10;
      poly(p[1],x,26,x+side*7,7,x-side*8,19);
      line(x+side*6,9,x-side*3,21,p[4],2);
      facet(32+side*7,25,8,10);
      oval(32+side*6,26,5,5,p[0]);oval(32+side*6,26,3,3,gem);dot(31+side*6,24,pearl,2,2);
      line(32,24,32+side*13,18,p[5],2);
    }
    facet(32,31,4,6);facet(32,42,6,7);oval(32,42,2,4,gem);
    if(boss){facet(32,10,5,8);dot(31,7,pearl,2,6)}
  }
  return {banner,supplies,dial,beast,actor,tree,paving,pen,random};
})();
