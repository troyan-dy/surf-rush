uniform vec3 uSun;
uniform vec3 uSunlight;
uniform vec3 uGlass;
uniform float uShade;
varying vec3 vRest;
varying vec3 vNorm;
varying vec3 vPoint;

float band(float x, float w) {
  float aa=clamp(fwidth(x)*.68,.0002,.004);
  return 1.-smoothstep(w-aa,w+aa,abs(x));
}
void main() {
  float x=abs(vRest.x), y=vRest.y, z=vRest.z;
  vec3 N=normalize(vNorm);
  vec3 V=normalize(cameraPosition-vPoint);
  vec3 L=normalize(uSun+vec3(-.43,.4,0.));
  float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
  float light=dot(N,L);
  float halfLit=.5+.5*light;
  float grain=fract(52.982*.01*fract(dot(vRest,vec3(43.343,12.741,8.739))*345.83));
  vec3 fabric=vec3(.029,.047,.061);
  vec3 panels=vec3(.076,.097,.113);
  float chest=y+.34*x-.28*z-1.42;
  float shin=y-.56*x-.30*z-.493;
  float sleeves=step(.197,x)*step(1.039,y);
  float fit=step(.0,chest)+sleeves+step(0.,-shin)*.67;
  vec3 base=mix(fabric,panels,clamp(fit,0.,1.));
  float seams=band(chest,.0023)+band(shin,.002)+band(y+.29*z-1.053-.18*x,.002);
  seams+=band(x-.014,.00185)*step(1.09,y)*step(y,1.58)*step(z,.0);
  base=mix(base,vec3(.13,.152,.159),min(seams,1.));
  float armDist=dot(vec3(x-.21,y-1.46,z-.02),vec3(.666,-.744,-.008));
  float wrist=dot(vec3(x-.529,y-1.125,z-.216),vec3(.50,-.483,.72));
  float stripe=band(armDist-.145,.031)*step(1.27,y)*step(.244,vRest.x);
  float ankle=step(y,.156)*step(.10,y)*step(vRest.x,0.);
  base=mix(base,vec3(.011,.016,.018),ankle);
  base=mix(base,vec3(1.,.769,.026),stripe+ankle*band(y-.145,.005));
  float badge=0.;
  // A line-art crest screen printed on the back of the suit.
  if(z<-.027 && y>1.31 && y<1.53 && x<.103) {
    vec2 p=vec2(vRest.x,y-1.423);
    float circle=band(length(p)-.057,.0035);
    float wave=band(p.y-.018*sin(p.x*71.)+.012,.0052)*step(abs(p.x),.044);
    float tip=step(length(p-vec2(-.019,.02)),.013);
    badge=max(circle,max(wave,tip));
    base=mix(base,vec3(.98,.865,.32),badge);
  }
  float skin=max(step(1.602,y),max(step(y,.113),step(-.012,wrist)*step(.442,x)));
  float stubble=smoothstep(1.613,1.635,y)*(1.-smoothstep(1.654,1.697,y-.22*x))*smoothstep(.068,.14,z);
  vec3 tanColor=mix(vec3(.738,.411,.262),vec3(.258,.171,.122),stubble*(.65+.19*grain));
  float brow=band(y-1.727-.08*sin(41.*x)*.10,.004)*band(x-.031,.021)*step(.128,z);
  tanColor=mix(tanColor,vec3(.112,.066,.052),brow);
  base=mix(base,tanColor,skin);
  float ao=.74+.26*smoothstep(-.43,.58,N.y);
  vec3 bounce=(.74*vec3(.72,.81,.94)+.37*uGlass*max(0.,-N.y));
  vec3 diffuse=base*(bounce+max(0.,light)*uSunlight*.81)*(1.-uShade*.179)*ao;
  vec3 reflected=reflect(-V,N);
  float spec=pow(max(0.,dot(L,reflected)),46.)*.49 + pow(max(0.,dot(L,reflected)),8.)*.116;
  float shine=(.5+.5*reflected.y)*(.053+rim*.27);
  vec3 color=diffuse+shine*vec3(.63,.87,1.)*(1.-skin*.47);
  color+=uSunlight*(spec+rim*halfLit*halfLit*.85)*(1.-uShade*.56);
  color+=.034*grain;
  gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
}
