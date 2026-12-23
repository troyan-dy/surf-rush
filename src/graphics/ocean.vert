uniform sampler2D uProfile;
uniform float uTime;
uniform float uMeters;
uniform vec3 uRider;
varying vec3 vWorld;
varying vec3 vNormalSea;
varying vec3 vSide;
varying vec4 vFields; // transverse arc, lip foam, barrel, relative elevation
varying vec3 vWake;

vec2 curve(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  float j=1.-t;
  return (a*j*j + 3.*b*j*t)*j + (3.*c*j*t+d*t*t)*t;
}

// Parametric cross section. A heightfield cannot turn over to form a hollow tube.
// Both sides of the thin sheet join the same lip. Param 2 is the rideable seam.
vec2 section(float p, vec4 row) {
  float r=row.w;
  vec2 q;
  if (p<=2.) {
    q = vec2(p, .3*exp(.69*(p-2.)));
  } else {
    vec2 wall = vec2(4.65-1.6*r, .687);
    vec2 top = vec2(6.83-6.34*r, .93+.061*(1.-r));
    vec2 edge = vec2(7.6-11.2*r,1.-1.18*r*r*r);
    edge.x-=1.72*smoothstep(.29,.64,r)*(1.-smoothstep(.64,.965,r));
    vec2 m = vec2(1.48-1.94*r,.178);
    vec2 n = vec2(.64-2.69*r, .05-.102*r);
    if(p<4.) q=curve(vec2(2.,.30),vec2(2.82,.47),wall-m*.74,wall,(p-2.)*.5);
    else if(p<6.) q=curve(wall,wall+m,top-n,top,(p-4.)*.5);
    else if(p<8.) q=curve(top,top+n*.79,edge+vec2(-.26+.54*r,.013+.36*r*r*r),edge,(p-6.)*.5);
    else if(p<10.) q=curve(edge,edge+vec2(-.051-.5*r,.103+.62*r*r*r),vec2(5.8-8.6*r,1.04),vec2(8.7-5.8*r,1.043),(p-8.)*.5);
    else {
      float t = p - 10.;
      q = vec2(8.7-5.8*r+t,1.043*exp(-.009*t*t));
    }
  }
  return vec2(row.x+q.x, row.y+row.z*q.y);
}

void main() {
  float p = position.x;
  int i = int(position.y);
  float s = uMeters-position.z;
  vec4 row = texelFetch(uProfile,ivec2(i,0),0);
  vec4 a = texelFetch(uProfile,ivec2(i-1,0),0);
  vec4 b = texelFetch(uProfile,ivec2(i+1,0),0);
  vec4 w = texelFetch(uProfile,ivec2(i,1),0);
  vWake = w.xyz;
  vec2 center=section(p,row);
  vec2 dx=section(p+.005,row)-section(p-.005,row);
  vec2 ds=section(p,b)-section(p,a);
  vec3 norm=normalize(cross(vec3(dx,0.),vec3(ds,-w.w)));
  vSide=normalize(vec3(dx,0.));
  float r=row.w;
  float foam=exp(-abs(p-8.)*(1.9-r*.93));
  float outer=smoothstep(3.,11.,-p);
  float arc=p+max(0.,p-2.)*r*.65;
  float t=uTime;
  vec2 uv=vec2(arc,s);
  float ripple = sin(dot(uv,vec2(3.2,1.6))-t*3.5)*.021 + sin(dot(uv,vec2(5.7,-.85))+t*4.3)*.011;
  ripple += .013*sin(p*1.72+s*3.51+t*2.35);
  float chop = sin(p*.57-s*.14+t*.93)*.225+sin(p*.81+s*.414-t*1.47)*.123 + sin(p*1.8+s*.21-t*1.93)*.071;
  float crest = sin(6.56*s+3.*t)*.046 + sin(4.4*s-4.9*t)*.064 + sin(s*2.37-t*3.01)*.096;
  float contact = smoothstep(.16,1.2,distance(vec2(center.x,position.z),uRider.xz));
  vec3 world=vec3(center,position.z);
  world += norm*ripple*(contact+smoothstep(2.,5.,p)*1.2)*(1.-.81*foam);
  world.y += outer*chop+crest*foam;
  world.x += sin(s*3.26+t)*.12*foam;
  vFields=vec4(arc,foam,r,(center.y-row.y)/row.z);
  vWorld=world;
  vNormalSea=norm;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
