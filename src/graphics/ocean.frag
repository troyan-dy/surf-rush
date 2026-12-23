uniform sampler2D uNormal;
uniform sampler2D uFoam;
uniform float uMeters;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uGlass;
uniform vec3 uLip;
uniform vec3 uRider;
uniform vec3 uPost[4];
uniform float uFloat;
uniform float uYaw;
varying vec3 vWorld;
varying vec3 vNormalSea;
varying vec3 vSide;
varying vec4 vFields;
varying vec3 vWake;
float sat(float n){return clamp(n,0.,1.);}
float sq(float n){return n*n;}
float spot(vec2 d, vec2 size){vec2 q=d/size;return exp(-dot(q,q));}

void main() {
  float t=uTime;
  vec3 eye=cameraPosition-vWorld;
  float dist=length(eye);
  eye/=dist;
  float arc=vFields.x;
  float lip=vFields.y;
  float roll=vFields.z;
  float height=sat(vFields.w);
  float wall=smoothstep(-1.,4.9,arc);
  float outer=smoothstep(2.,14.,-arc);
  float s=uMeters-vWorld.z;
  vec2 uv=vec2(arc-.71*wall,s);
  // Capillary waves slide up the face while wind chop drifts towards shore.
  vec2 flow=vec2(-1.36*t,t*.24);
  vec2 uv1=(uv+flow)*vec2(.127,.096);
  vec3 swell=texture2D(uNormal,uv1).rgb-.5;
  vec3 mid=texture2D(uNormal,(uv+flow*.67)*vec2(.325,.269) + swell.xy*.023).rgb-.5;
  vec3 wind=texture2D(uNormal,(uv-flow*.29)*vec2(1.33,.81)+mid.xy*.062).rgb-.5;
  vec2 slope=(swell.xy*.54+mid.xy*.43+wind.xy*.272)*(1.+outer*.62+lip*1.43);
  slope*=mix(1.,.51,wall);
  vec3 base=normalize(vNormalSea);
  vec3 across=normalize(vSide);
  vec3 along=normalize(cross(base,across));
  vec3 N=normalize(base-across*slope.x-along*slope.y);
  if(dot(base,eye)<0.) N=-N;

  // Screen-space sun glitter, environment reflection and transmitted light.
  float cosine=sat(dot(eye,N));
  vec3 refl=reflect(-eye,N);
  vec3 sky=skyColor(normalize(vec3(refl.x,max(.006,refl.y),refl.z)));
  vec3 reflected=mix(uDeep*.77+uGlass*.24,sky,smoothstep(-.07,.145,refl.y));
  reflected=mix(reflected, uGlass*.35, smoothstep(.67,1.,roll)*smoothstep(.0,.79,refl.x)*.78);
  float fresnel=.043+.907*pow(1.-cosine,4.27);
  float glint=sat(dot(refl,uSun));
  float speck=pow(glint,1540.)*2.25 + pow(glint,211.)*.57 + pow(glint,14.)*.117;
  float farLight=pow(sat(dot(-eye,uSun)),38.);
  float under=smoothstep(.35,1.,roll);
  float tube=under*smoothstep(-4.3,-1.1,arc);
  float cover=under*smoothstep(3.,7.,arc);
  float thick=smoothstep(-4.2,5.1,arc);
  vec3 fm=texture2D(uFoam,uv*vec2(.092,.061)+flow*.054+swell.xy*.019).rgb;
  vec3 ff=texture2D(uFoam,uv*vec2(.284,.318)+flow*.117 + mid.xy*.02).rgb;
  float ray=texture2D(uFoam,uv*vec2(.027,.238)+swell.xy*.012+flow*.035).r;
  float scatter=sat((.36*thick+.48*height+.145*wall)*(.74+fm.r*.41+ray*.294)+swell.z*.125);
  vec3 water=mix(uDeep,uGlass,scatter);
  water=mix(water, uLip, pow(height,3.8)*(.48+fm.r*.41));
  water += uGlass * (.144+mid.z*.06) * (1.-wall)*(1.-outer*.64);
  water *= 1.0-.335*tube+.12*farLight;
  water *= .9 + .173*fm.r + .095*mid.z;
  float belowLip=1.-sat(lip);
  vec3 color=mix(water,reflected,fresnel*(.87-.22*tube));
  color+=speck * uSunlight * (.97-.84*tube)*belowLip;
  color+=uSunlight*farLight*(.051+.048*mid.r);

  // Buoyant flecks, wind-torn seams at the crest and the white strip behind the fins.
  float broken=fm.r*.55+ff.r*.252+ff.g*.184+ff.b*.142;
  float streak=texture2D(uFoam,uv*vec2(.085,.62)+swell.xy*.019+flow*.064).r;
  float froth=lip*(1.02-.39*cover)+broken*.86+streak*.285;
  float white=smoothstep(.966,1.37,froth)*(.48+.48*ff.g);
  white+=smoothstep(.754,.967,broken)*(.18+.51*ff.b)*(.68+wall*.7);
  float breaker=(1.-smoothstep(-3.31,-1.89,arc+.42*ff.r))*smoothstep(.84,.97,roll);
  white+=breaker*smoothstep(.05,.81,broken);
  white+=smoothstep(.09,.22,swell.z)*outer*smoothstep(.55,.75,broken)*.78;
  float back=vWorld.z;
  float span=.128+.33*max(0.,back);
  float d=abs(vWorld.x-vWake.x + mid.z*.22);
  float track=smoothstep(-.5,.4,back)*(1.-smoothstep(3.,8.,back))*vWake.y;
  float wake=exp(-sq((d-span)/(.084+span*.49)))*track;
  wake+=exp(-sq(d/(span*.86)))*track*.69;
  vec3 bits=texture2D(uFoam,uv*vec2(.81,.47)+.043*wind.xy+flow*.17).rgb;
  white+=min(1.09,wake*vWake.z)*(.07+.63*broken+.49*bits.b+.53*(bits.g-.5));
  vec3 bubbles=mix(uHaze*.73,vec3(1.),.26+fm.r*.69);
  bubbles*=mix(vec3(1.),uSunlight,.37);
  bubbles+=uSunlight*sat(farLight*.19+lip*.145);
  bubbles*=1.-cover*.218;
  color+=uGlass*(.21*ray+.22*ff.r)*cover;
  color=mix(color,bubbles,sat(white));

  vec2 delta=vWorld.xz-uRider.xz;
  float cs=cos(uYaw),sn=sin(uYaw);
  vec2 local=mat2(cs,sn,-sn,cs)*delta;
  float contact=spot(local,vec2(.31,1.14));
  float shadow=spot(delta-vec2(.13,.74)+mid.xy*.16,vec2(.35,1.29));
  color *= 1.-(.58*contact+.21*shadow)*(1.-smoothstep(.0,1.48,uRider.y))*(1.-wall)*(1.-.72*sat(white));
  // Distorted reflection below the surfer and the closest pair of gates.
  if(dist<25. && wall<.91) {
    vec3 person=vec3(uRider.x,uFloat+.76,0.)-vWorld;
    vec3 closest=person-refl*max(0.,dot(person,refl));
    float reflectedSuit=exp(-dot(closest.xz,closest.xz)*8.-sq(closest.y)*2.1);
    color*=1.-.79*reflectedSuit*(1.-sat(white));
    for (int i=0;i<4;i++){
      vec3 diff=uPost[i]-vWorld;
      float r2=dot(diff.xz,diff.xz);
      if(r2>7.)continue;
      color*=1.-exp(-r2*5.)*.54;
      diff.y+=.46;
      vec3 gap=diff-refl*max(0.,dot(diff,refl));
      float amt=exp(-dot(gap.xz,gap.xz)*15.9-sq(gap.y)*8.);
      color=mix(color,vec3(.69,.489,.073),amt*(.34+.56*fresnel));
      color+=exp(-sq((sqrt(r2)-.32)*11.))*smoothstep(.37,.84,ff.r)*.31;
    }
  }
  color=mix(color,uHaze,1.-exp(-dist*.0043));
  gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
}
