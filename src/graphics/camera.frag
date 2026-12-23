uniform sampler2D uColor;
uniform sampler2D uFoam;
uniform sampler2D uNormal;
uniform float uClock;
uniform float uWet;
uniform float uFilm;
uniform float uRatio;
uniform vec3 uGlass;
uniform vec3 uDeep;
uniform vec3 uSunlight;
varying vec2 vUV;

vec3 submerged(vec2 uv) {
  vec2 p=uv-.5;
  p.x*=uRatio;
  float t=uClock;
  float rad=length(p-vec2(-.12,.33));
  vec3 clouds=texture2D(uFoam, p*vec2(.72,.58)+vec2(.05,.06)*t).rgb;
  vec3 eddies=texture2D(uNormal, p*.4+vec2(.022,.12)*t).rgb;
  vec2 projected=p/vec2(1.44-uv.y,.55+uv.y);
  float caustic=texture2D(uNormal,projected*vec2(.32,.68)+.04*eddies.rg-t*.102).b;
  float rays=texture2D(uFoam, vec2(projected.x*.91+.005*clouds.r+t*.037,p.y*.013)).g;
  vec3 deep=mix(uDeep*.64,uGlass, (1.-.81*rad)*(.9+.16*clouds.r));
  deep+=uSunlight*pow(max(0.,1.-rad*.81),3.)*(rays*.76+.12+.41*caustic);
  deep+=uGlass*pow(uv.y,3.)*smoothstep(.31,.96,caustic);
  deep+=vec3(.11,.14,.16)*smoothstep(.63,.98,clouds.r+.46*clouds.g)*(.45+.44*rays);
  // Buoyant flecks rising across three distinct depths.
  for(int j=0;j<3;j++){
    float index=float(j);
    vec2 buoy=texture2D(uFoam,p*(.48+index*.47)+vec2(.04,-.11-.12*index)*t+.27*index).rg;
    deep+=vec3(.68,.95,1.)*smoothstep(.79,.99,buoy.g)*buoy.r*.68;
  }
  return deep;
}

void main(){
  vec2 uv=vUV-.5;
  float falloff=dot(uv,uv);
  vec2 coord=vUV;
  if(uWet>.0||uFilm>.0){
    vec2 drift=texture2D(uNormal,uv*.62+vec2(.02,.137)*uClock).rg-.5;
    coord+=drift*(uWet*.13+uFilm*.039*smoothstep(.04,.31,falloff));
  }
  vec3 raw=texture2D(uColor,coord).rgb;
  vec3 color=sRGBTransferOETF(vec4(raw,1.)).rgb;
  // Film contrast with a restrained lift in the deepest shadows.
  color=color+vec3(.004,.006,.009)+.065*color*(color-.52)*(1.-color)*3.1;
  if(uWet>.001) color=mix(color,submerged(vUV),smoothstep(.0,.86,uWet));
  color*=1.-.41*falloff*falloff-.104*falloff;
  gl_FragColor=vec4(color,1.);
}
