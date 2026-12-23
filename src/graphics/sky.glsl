uniform sampler2D uSky;
uniform vec3 uSkyMap;
uniform vec3 uSun;
uniform vec3 uSunlight;
uniform vec3 uHaze;

vec3 skyColor(vec3 d) {
  float az = atan(d.x, -d.z);
  float el = asin(clamp(d.y, -1., 1.));
  float a=az-uSkyMap.x;
  vec2 tex = vec2(uSkyMap.z+a*mix(.68,.418,smoothstep(-.46,0.,a)), 1. - uSkyMap.y + el / .864);
  float border = smoothstep(.51, .79, abs(tex.x - .5));
  if(tex.x<.14) tex.x=.14*exp((tex.x-.14)/.14);
  if(tex.x>.90) tex.x=1.-.10*exp((.90-tex.x)/.10);
  vec3 horizon = texture2D(uSky, tex).rgb;
  vec3 top = mix(uHaze, vec3(.067,.262,.438), smoothstep(.0, .82, el));
  vec3 sky = mix(horizon, top, max(border, smoothstep(.8, 1.35, tex.y)));
  return sky;
}
