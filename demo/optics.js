// Quarter-resolution scattering and bloom. The main depth texture bounds each camera ray.
function createOptics(gl,canvas,program){
  const vertex=`#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`;
  const header=`#version 300 es
    precision highp float;
    precision highp sampler2D;
    in vec2 uv;
    out vec4 result;
    uniform sampler2D scene,depthMap,sunMap,mist;
    uniform mat4 inverseVP,lightVP;
    uniform vec3 eye;
    uniform float day,clockTime;
    uniform vec2 stepUV;
    float luma(vec3 c){return dot(c,vec3(.24,.68,.08));}
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00583))));}
  `;
  const scatter=program(vertex,header+`
    void main(){
      vec3 bloom=vec3(0.);
      for(int i=0;i<4;i++){
        vec2 offset=vec2(float(i%2),float(i/2))-.5;
        vec3 c=texture(scene,uv+offset*stepUV*2.).rgb;
        bloom+=c*smoothstep(.56,.93,luma(c))*.25;
      }
      float d=texture(depthMap,uv).r;
      vec4 endPoint=inverseVP*vec4(uv*2.-1.,d*2.-1.,1.);
      vec3 ray=endPoint.xyz/endPoint.w-eye;
      float travel=min(length(ray),30.);
      ray=normalize(ray);
      float sun=0.;
      float jitter=hash(gl_FragCoord.xy);
      for(int j=0;j<14;j++){
        vec3 p=eye+ray*(travel*(float(j)+jitter)/14.);
        vec3 q=(lightVP*vec4(p,1.)).xyz*.5+.5;
        float visible=step(q.z-.001,texture(sunMap,q.xy).r);
        vec2 a=q.xy*64.+vec2(clockTime*.12,.0);
        float b=sin(a.x*.74+sin(a.y*.64))+cos(a.y*1.8+a.x*.46)+.44*sin(a.x*3.2+a.y);
        sun+=visible*smoothstep(.38,1.8,b)*exp(-abs(p.y-3.5)*.27);
      }
      result=vec4(bloom,clamp(sun*travel*.009,0.,1.));
    }`);
  const blur=program(vertex,header+`
    void main(){
      result=texture(mist,uv)*.227027;
      for(int j=-1;j<=1;j+=2){
        vec2 d=stepUV*float(j);
        result+=texture(mist,uv+1.3846*d)*.316216+texture(mist,uv+3.2308*d)*.070270;
      }
    }`);
  const grade=program(vertex,header+`
    void main(){
      vec3 c=texture(scene,uv).rgb;
      float z=texture(depthMap,uv).r;
      float dist=.5/(1.-z*.99473684);
      float ao=0.;
      for(int j=0;j<6;j++){
        float a=float(j)*1.0472;
        float other=texture(depthMap,uv+stepUV*vec2(cos(a),sin(a))*5.).r;
        float delta=dist-.5/(1.-other*.99473684);
        ao+=smoothstep(.04,.25,delta)*(1.-smoothstep(.35,1.6,delta));
      }
      c*=1.-ao*.055;
      vec4 air=texture(mist,uv);
      float y=luma(c);
      c=mix(vec3(y),c,.86);
      c=(c-.39)*1.12+.375;
      c=mix(c,c*vec3(.74,1.02,1.13)+vec3(.009,.023,.045),1.-smoothstep(.04,.52,y));
      c*=mix(vec3(.8,.92,1.09),vec3(1.06,.99,.9),day);
      c+=vec3(1.,.79,.47)*air.a*(.10+.33*day);
      c+=air.rgb*(.50-.13*day);
      c+=vec3(.006,.012,.017);
      c=1.-(1.-min(c,vec3(.74)))*exp(-max(c-.74,0.)*3.2);
      c+=(hash(gl_FragCoord.xy)-.5)*.009;
      result=vec4(c,1.);
    }`);
  const width=canvas.width,height=canvas.height;
  function target(w,h,depth=false){
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    function attachment(isDepth){
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,isDepth?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h,0,
        isDepth?gl.DEPTH_COMPONENT:gl.RGBA,isDepth?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
      for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,isDepth?gl.NEAREST:gl.LINEAR);
      for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,isDepth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      return tex;
    }
    const color=attachment(false),z=depth?attachment(true):null;
    return {fb,color,z,w,h,ok:gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE};
  }
  const main=target(width,height,true),a=target(width/4,height/4),b=target(width/4,height/4);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const ok=main.ok&&a.ok&&b.ok&&[scatter,blur,grade].every(p=>gl.getProgramParameter(p,gl.LINK_STATUS));
  const vao=gl.createVertexArray();
  const loc=new Map();
  for(const p of [scatter,blur,grade])loc.set(p,Object.fromEntries(
    'scene depthMap sunMap mist inverseVP lightVP eye day clockTime stepUV'.split(' ').map(k=>[k,gl.getUniformLocation(p,k)])));
  function bind(unit,texture,u){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(u,unit);
  }
  function pass(p,t,dx,dy){
    gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);gl.useProgram(p);
    const u=loc.get(p);gl.uniform2f(u.stepUV,dx,dy);return u;
  }
  function draw(){gl.drawArrays(gl.TRIANGLES,0,3)}
  // Rasterise the articulated cast on a coarser grid, then restore its depth
  // when compositing. Scenery still occludes each limb at the correct height.
  const figures=target(width/2,height/2,true);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const ink=program(vertex,`#version 300 es
    precision highp float;
    precision highp sampler2D;
    uniform sampler2D pigment,volume;
    uniform ivec2 grid;
    in vec2 uv;
    out vec4 result;
    float at(ivec2 p){
      return texelFetch(volume,clamp(p,ivec2(0),grid-1),0).r;
    }
    void main(){
      ivec2 p=ivec2(uv*vec2(grid));
      float z=at(p);
      if(z==1.){
        z=min(min(at(p+ivec2(1,0)),at(p-ivec2(1,0))),min(at(p+ivec2(0,1)),at(p-ivec2(0,1))));
        if(z==1.)discard;
        result=vec4(.113,.083,.152,1.);
      }else{
        vec3 c=texelFetch(pigment,p,0).rgb;
        result=vec4(floor(c*23.+.5)/23.,1.);
      }
      gl_FragDepth=z;
    }`);
  const useInk=figures.ok&&gl.getProgramParameter(ink,gl.LINK_STATUS);
  const inkLoc=Object.fromEntries(['pigment','volume','grid'].map(k=>[k,gl.getUniformLocation(ink,k)]));
  function drawCast(distance,paint){
    if(!useInk){paint();return}
    const scale=distance<8?4:distance<12?3:2;
    const w=Math.floor(width/scale),h=Math.floor(height/scale);
    gl.bindFramebuffer(gl.FRAMEBUFFER,figures.fb);
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    paint();
    gl.bindFramebuffer(gl.FRAMEBUFFER,ok?main.fb:null);
    gl.viewport(0,0,width,height);
    gl.bindVertexArray(vao);
    gl.useProgram(ink);
    gl.uniform2i(inkLoc.grid,w,h);
    bind(2,figures.z,inkLoc.volume);
    bind(0,figures.color,inkLoc.pigment);
    draw();
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
  }
  return {
    drawCast,
    begin(enabled){gl.bindFramebuffer(gl.FRAMEBUFFER,enabled&&ok?main.fb:null)},
    finish(cam,light,shadow,day,time){
      if(!ok)return;
      gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(vao);
      let u=pass(scatter,a,1/width,1/height);
      bind(0,main.color,u.scene);bind(1,main.z,u.depthMap);bind(2,shadow,u.sunMap);
      gl.uniformMatrix4fv(u.inverseVP,false,cam.invViewProj);gl.uniformMatrix4fv(u.lightVP,false,light);
      gl.uniform3fv(u.eye,cam.eye);gl.uniform1f(u.clockTime,time);draw();
      u=pass(blur,b,1/a.w,0);bind(3,a.color,u.mist);draw();
      u=pass(blur,a,0,1/a.h);bind(3,b.color,u.mist);draw();
      u=pass(grade,{fb:null,w:width,h:height},1/width,1/height);
      bind(0,main.color,u.scene);bind(1,main.z,u.depthMap);bind(3,a.color,u.mist);
      gl.uniform1f(u.day,day);draw();
      for(let i=3;i>=0;i--){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null)}
      gl.bindVertexArray(null);
    }
  };
}
