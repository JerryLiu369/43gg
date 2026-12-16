// 美术贴图按原始纸面色值混合。画面以左上角为原点，单位为 CSS 像素。
export const quad = `
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy*2.,0.,1.);
}`;

const noise = `
float hash(vec2 p){
  vec3 r=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  r+=dot(r,r.yzx+33.33);
  return fract((r.x+r.y)*r.z);
}`;

export const sky =
  noise +
  `
varying vec2 vUv;
uniform vec2 screen;
uniform vec4 moon;
uniform sampler2D paper,foil;
uniform float time;
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*screen;
  vec2 d=(p-moon.xy)/moon.z;
  float r=length(d);
  vec3 base=texture2D(paper,vUv).rgb;
  vec3 c=base*.83+vec3(.018,.047,.084)*pow(1.-vUv.y,2.);
  float lit=smoothstep(-.53,.53,d.x/max(.01,r)+2.*moon.w-1.);
  c+=vec3(.205,.147,.074)*exp(-abs(r-1.)*1.45)*(.32+.68*lit);
  vec2 axis=vec2(screen.x*.5,screen.y*.38)-moon.xy;
  float reach=max(2.,length(axis)/moon.z+1.55);
  axis=normalize(axis+vec2(.001));
  float along=dot(d,axis);
  float across=dot(d,vec2(axis.y,-axis.x))/(.51+max(0.,along)*.37);
  float bands=pow(.5+.5*sin(across*18.+sin(across*42.)*.43+time*.11),4.);
  float rays=(.046+.029*bands)*(1.-smoothstep(.12,1.,abs(across)));
  rays*=smoothstep(.68,1.27,along)*(1.-smoothstep(reach*.49,reach,along));
  c+=rays*vec3(1.,.79,.41);
  float faint=abs(fract((r-1.)*12.)-.5);
  c+=vec3(1.,.86,.62)*mix(.03,.22,lit)*(1.-smoothstep(.0,.115,faint))*smoothstep(1.,1.04,r)*(1.-smoothstep(1.10,1.34,r));
  if(r<1.02){
    vec2 uv=vec2(.5)+d*vec2(.483,-.483);
    vec3 metal=texture2D(foil,uv).rgb;
    float grain=hash(floor(p/3.));
    float x=sqrt(max(0.,1.-d.y*d.y));
    float width=1.5/moon.z;
    float light=smoothstep(-.049,.049,d.x-(1.-2.*moon.w)*x);
    if(moon.w>.999) light=1.;
    float rim=1.-smoothstep(0.,width,abs(r-.992));
    vec3 dark=mix(vec3(.094,.141,.22),metal,.16)+grain*.009;
    vec3 bright=metal*vec3(1.11,1.035,.917)+vec3(.093,.072,.048);
    bright+=.08*pow(max(0.,cos(d.x*3.+d.y*2.-time*.28)),8.);
    vec3 disk=mix(dark,bright,light)+vec3(.52,.40,.19)*rim;
    c=mix(c,disk,1.-smoothstep(1.-width,1.,r));
  }
  gl_FragColor=vec4(c,1.);
}`;

export const printVertex = `
uniform vec2 screen;
uniform vec4 rect;
varying vec2 vUv;
void main(){
  vUv=vec2(uv.x,1.-uv.y);
  gl_Position=vec4((rect.xy+position.xy*rect.zw)/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
export const printFragment = `
uniform vec4 tint;
uniform sampler2D art;
uniform bool mountain;
varying vec2 vUv;
void main(){
  vec4 layer=texture2D(art,vUv);
  layer.rgb/=max(layer.a,.001);
  layer*=tint;
  if(mountain){
    vec2 pixel=1./vec2(textureSize(art,0));
    float crest=max(0.,layer.a-texture2D(art,vUv+vec2(0.,pixel.y*1.75)).a*tint.a);
    float blue=smoothstep(.0,.6,vUv.y);
    layer.rgb=mix(vec3(.044,.083,.146),layer.rgb,.12+blue*.62);
    layer.rgb+=crest*vec3(.84,.68,.39);
    layer.a*=.79*(.42+.58*smoothstep(.01,.34,abs(vUv.x-.5)));
  }
  gl_FragColor=layer;
}`;

export const barkVertex = `
uniform vec2 screen;
attribute vec4 fiber;
varying vec4 vFiber;
varying vec2 vUv;
void main(){
  vFiber=fiber;
  vUv=uv;
  gl_Position=vec4(position.xy/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;

export const barkFragment =
  noise +
  `
varying vec4 vFiber;
varying vec2 vUv;
uniform sampler2D wood;
uniform float heart;
uniform float time;
void main(){
  float x=vUv.x,y=vUv.y,w=vFiber.x;
  float grain=hash(floor(gl_FragCoord.xy));
  float vein=sin(y*10.+vFiber.z)*.09+sin(y*23.)*.027;
  vec2 knot=vec2(x-.35,(y-.43)*4.);
  float twist=exp(-dot(knot,knot)*5.);
  float u=x+vein+twist*knot.x*.32;
  vec3 tex=texture2D(wood,vec2(u*.235+.46, y*.59+.247)).rgb;
  float detail=smoothstep(3.,21.,w);
  float lum=mix(.47,dot(tex,vec3(.31,.56,.13)),.18+.82*detail);
  lum=.076+.88*lum;
  float ink=sin(36.*u+y*7.)*.048+sin(63.*u-y*17.)*.031;
  float hollow=length(knot*vec2(1.,.66)+.018*sin(u*30.));
  ink+=smoothstep(17.,38.,w)*twist*(.095*sin(39.*hollow)-.012);
  float edge=x*vFiber.y;
  float key=clamp(.15+.32*edge+.69*lum+.105*grain+ink*(.38+.62*detail),.0,1.);
  vec3 c=mix(vec3(.038,.055,.091),vec3(.735,.713,.637),key*.89);
  c*=.56+.76*lum;
  c+=vec3(.12,.10,.062)*ink;
  float aa=min(.4,2./w);
  float rim=smoothstep(.925-aa,.993,abs(x))*(.46+.54*grain);
  float silver=smoothstep(-.19,.66,edge)*(.64+.36*lum);
  c=mix(c,vec3(.97,.964,.879),rim*silver);
  float pulse=pow(max(0.,cos(6.28*(y-time*.43)+vFiber.z)),9.);
  float strength=.5+.29*sin(y*17.+vFiber.z)+.21*sin(y*41.+2.);
  float radius=(.035+.058*strength+.018*pulse)*(.24+.76*heart);
  float sap=1.-smoothstep(radius*.42,radius+aa,abs(x-vein*1.4+.105));
  c=mix(c,vec3(1.,.69,.24)+pulse*vec3(.34,.48,.52),pow(heart,.64)*sap*(.15+.65*strength+.2*pulse)*mix(.51,1.,smoothstep(4.,15.,w)));
  if(vFiber.z<0.) c*=1.-.58*smoothstep(.52,.96,y);
  float end=min(vUv.y,1.-vUv.y);
  float cap=mix(.04,1.,smoothstep(0.,.067,end));
  gl_FragColor=vec4(c,vFiber.w*cap*(1.-smoothstep(1.-aa,1.,abs(x))));
}`;

export const floraVertex = `
uniform vec2 screen;
uniform float time;
attribute vec4 box;
attribute vec4 params;
attribute vec4 tint;
varying vec2 vUv;
varying vec4 vTint;
varying vec3 vData;
void main(){
  float a=params.x;
  float wave=sin(time*1.9+box.x*.029+box.y*.013);
  vec2 local=position.xy*box.zw;
  local.x+=params.w*wave*uv.y;
  vec2 p=box.xy+mat2(cos(a),sin(a),-sin(a),cos(a))*local;
  vUv=uv;
  vTint=tint;
  vData=vec3(params.yz,p.x*.045+p.y*.026-time*.74);
  gl_Position=vec4(p/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;

export const floraFragment = `
uniform sampler2D atlas;
uniform vec4 moon;
varying vec2 vUv;
varying vec4 vTint;
varying vec3 vData;
void main(){
  float i=vData.x;
  vec2 offset=vec2(mod(i,4.),3.-floor(i*.25));
  vec4 src=texture2D(atlas,(offset+.01+.98*vUv)*.25,-.55);
  if(src.a<.018) discard;
  src.rgb/=src.a;
  float full=smoothstep(.9,1.,moon.w);
  float l=clamp(vData.y+.35*full,0.,1.);
  float value=dot(src.rgb,vec3(.32,.55,.13));
  vec3 paint=src.rgb;
  if(i<3.5){
    vec3 dim=mix(mix(paint,vec3(value),.55)*.5,vec3(.106,.165,.235),.38);
    paint=mix(dim,paint,l);
    paint+=smoothstep(.34,.79,value)*vec3(.36,.24,.103)*l;
    paint+=smoothstep(.82,1.,l)*vec3(.087,.047,.013);
  }else if(i<8.5){
    vec3 shade=vec3(.427,.471,.596)*max(.24+.76*l,1.31*value-.31);
    shade+=vec3(.095,.062,.01)*smoothstep(.82,.99,value);
    if(vTint.b>1.1) shade=mix(shade,vec3(.71,.85,1.)*value,.76);
    vec3 sun=paint*vTint.rgb;
    if(vTint.r<.95) sun=value*vTint.rgb*1.14;
    float gleam=pow(max(0.,sin(vData.z)),18.)*smoothstep(.53,.92,value);
    vec3 gold=paint*vec3(1.06,.99,.80);
    paint=mix(shade,sun,smoothstep(.14,.83,l));
    if(vTint.r>.95) paint=mix(paint,gold,.45*full);
    paint+=vec3(.49,.435,.31)*gleam*(l+.2*full);
  }else{
    paint*=vTint.rgb;
  }
  paint=mix(paint,vec3(1.,.99,.88),clamp(vData.y-1.,0.,1.));
  gl_FragColor=vec4(paint,src.a*vTint.a);
}`;

// 四分之一分辨率提亮，横纵分离高斯核，最后用纸纹压回亮部。
export const blur = `
varying vec2 vUv;
uniform sampler2D inputMap;
uniform vec2 stride;
uniform bool extract;
vec3 readAt(vec2 delta){
  vec3 c=texture2D(inputMap,vUv+delta).rgb;
  return extract ? c*smoothstep(.60,.97,dot(c,vec3(.36,.52,.12))) : c;
}
void main(){
  vec3 c=readAt(vec2(0.))*.227;
  c+=(readAt(stride*1.3846)+readAt(-stride*1.3846))*.3162;
  c+=(readAt(stride*3.2308)+readAt(-stride*3.2308))*.0703;
  gl_FragColor=vec4(c,1.);
}`;
export const finish =
  noise +
  `
varying vec2 vUv;
uniform sampler2D imageMap, bloomMap, paper;
void main(){
  vec3 c=texture2D(imageMap,vUv).rgb;
  vec3 halo=texture2D(bloomMap,vUv).rgb;
  c+=(1.-c)*halo*.38;
  vec2 d=(vUv-.5)*2.;
  float fiber=texture2D(paper,vUv).g;
  float grain=hash(gl_FragCoord.xy)-.5;
  float paperTone=clamp(.5+2.4*(fiber-.13)+grain*.42,0.,1.);
  vec3 over=mix(2.*c*paperTone,1.-2.*(1.-c)*(1.-paperTone),step(vec3(.5),c));
  c=mix(c,over,.15);
  c*=1.-.265*smoothstep(.32,1.9,dot(d,d));
  c+=grain*.021;
  gl_FragColor=vec4(c,1.);
}`;
