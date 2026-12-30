// The one program every event film is drawn with (WebGL2). It plays nothing by itself: each pixel is told,
// by a baked MAP, WHEN it is drawn (R), when its cloth arrives (G) and when the light reaches it (B), all in
// seconds of an 8-second span, and the picture at any moment is arithmetic on `now`.
//
// Three kinds of layer, bottom to top, each output premultiplied:
//   0 ROOM    a whole photograph: gold thread on bare ground → silk → the lights rise like a dimmer
//   1 CUTOUT  one piece on nothing (the chandelier), with the rod it hangs from and its shade
//   2 FLOOR   the wall and the floor with the plan drawn on it, in perspective
//
// The look is a decision, not a default: nothing bounces, drops or pops, no line is thick, one movement at
// a time (docs/decisions/first-run.md, "The event films").

export const VERTEX = `#version 300 es
in vec2 at; void main(){ gl_Position = vec4(at, 0., 1.); }`;

export const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D photo, ink, map, bloom, spark;
uniform vec2 view;      // the canvas, device pixels
uniform vec4 rect;      // where this layer's picture stands: x, y, w, h
uniform float unit;     // device pixels to one drawing unit
uniform int kind;
uniform float day, over, drawAt, clothAt, lightAt, clock, zoom, clothPace, hush;
uniform vec2 eye;
out vec4 result;

const float SPAN = 8.;
const vec3 GOLD = vec3(1., .80, .50);

float ss(float a, float b, float x){ return smoothstep(a, b, x); }
float grey(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
bool outside(vec2 u){ return u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.; }

vec3 ground(vec2 v){
  return day > .5
    ? mix(vec3(.985, .963, .925), vec3(.925, .880, .815), ss(.1, 1.05, distance(v, vec2(.36, .38))))
    : mix(vec3(.118, .216, .365), vec3(.055, .105, .195), ss(.05, .95, distance(v, vec2(.36, .42))));
}
// A thread: gold while the needle is on it, then at rest.
vec4 thread(float a, float since, float rest){
  float on = ss(0., .07, since), run = exp(-pow(max(since, 0.) / .34, 1.2)) * on;
  vec3 still = day > .5 ? vec3(.42, .27, .16) : vec3(.80, .72, .60);
  vec3 lit = day > .5 ? vec3(.80, .55, .22) : vec3(1., .86, .60);
  return vec4(mix(still, lit, run), clamp(a * on * rest + a * run * .45, 0., 1.));
}
float dimmer(float since){ float l = ss(0., 1.9, since); return l * l * (3. - 2. * l) * .35 + l * .65; }
vec3 sparkle(vec2 uv, float light){
  vec2 s = texture(spark, uv).rg;
  return vec3(1., .95, .84) * s.r * pow(max(0., sin(clock * (.9 + s.g * .8) + s.g * 43.)), 18.) * light;
}
vec3 unlit(vec3 p){ return mix(vec3(grey(p)), p, .88) * (day > .5 ? vec3(.80, .755, .72) : vec3(.66, .67, .74)); }

vec4 room(vec2 px, vec2 v){
  vec2 uv = ((px - rect.xy) / rect.zw - eye) / zoom + eye;
  // A hall drawn back into may end a little inside the picture for a moment: its curtains go on, mirrored.
  if (over > .5) uv = 1. - abs(1. - abs(uv));
  vec3 bare = ground(v);
  if (outside(uv)) return over > .5 ? vec4(0.) : vec4(bare, 1.);
  vec3 when = texture(map, uv).rgb * SPAN;
  vec3 p = texture(photo, uv).rgb;
  float a = pow(texture(ink, uv).r, 1.35);
  float slow = day > .5 && over < .5 ? 2.1 : 1.35;
  float d = clothAt - when.g * clothPace, k = ss(0., slow, d), front = exp(-pow((d - .36) / .30, 2.)) * ss(0., .12, d);
  float lum = grey(p), L = dimmer(lightAt - when.b * .95);
  // hush: an arrival nobody is meant to see (a piece handed over to its own photograph): no gold on its edge.
  front *= 1. - hush;
  vec3 real = mix(unlit(p), p * 1.02, L);
  vec3 c = real;
  if (over < .5) {
    vec4 t = thread(a, drawAt - when.r, day > .5 ? .62 : .50);
    c = mix(bare, t.rgb, t.a * (1. - k));
    // Ivory deepens to chocolate through champagne, never through grey: the two are met in log light, and
    // a shadow with no colour of its own is lent the cloth's while it is still pale.
    vec3 deep = max(real, vec3(.012));
    if (day > .5) {
      float g = grey(deep), sat = (deep.r - deep.b) / max(max(deep.r, max(deep.g, deep.b)), .02);
      deep = mix(deep, vec3(g) * vec3(1.42, .93, .62) + vec3(.012, .006, .002), (1. - ss(.07, .26, g)) * (1. - ss(.22, .55, sat)) * (1. - ss(.45, 1., k)));
    }
    vec3 dye = exp(mix(log(max(c, vec3(.012))), log(deep), k));
    dye *= mix(vec3(1.), day > .5 ? vec3(1.10, .98, .84) : vec3(1.05, 1., .96), sin(k * 3.14159) * .8 * (1. - ss(.25, .6, lum) * .75));
    c = mix(mix(c, real, k), dye, day > .5 ? .96 : .6);
  }
  vec3 add = GOLD * front * (.10 + 1.5 * lum + a * .30) * (over > .5 ? .30 : day > .5 ? .16 : .46);
  add += a * (1. - L) * k * exp(-max(d - .6, 0.) / .8) * GOLD * .16;
  float breath = 1. + .05 * sin(clock * 1.7 + uv.x * 9.) + .03 * sin(clock * 3.1 + uv.y * 7.);
  vec3 lamps = texture(bloom, uv).rgb * vec3(1., .86, .66) * (L * .50 * breath + .04 * k) * (1. - c * .55) + sparkle(uv, L * 1.15);
  add += over > .5 ? lamps * k : lamps; // no lamp shines before the room it hangs in is there
  // Half brown over cream is grey, and grey reads as smoke: it passes through champagne instead.
  if (over > .5 && day > .5) add += vec3(.09, .025, -.03) * 4. * k * (1. - k) * (1. - hush) * (1. - ss(.3, .7, lum));
  add += (hash(px + fract(clock) * 61.) - .5) * .012;
  return over > .5 ? vec4(max(c * k + add * ss(0., .3, d), 0.), k) : vec4(c + add, 1.);
}

vec4 cutout(vec2 px){
  vec2 uv = (px - rect.xy) / rect.zw;
  vec4 o = vec4(0.);
  float light = dimmer(lightAt - .35);
  // the rod, from the top of the page to the crown
  float mid = abs(px.x - rect.x - rect.z * .5) / unit;
  if (uv.y < .07) {
    float rod = (1. - ss(.8, 1.4, mid)) * ss(0., .12, (drawAt + .25) * .22 - (px.y / max(rect.y + rect.w * .07, 1.)) * .15);
    vec3 brass = mix(vec3(.88, .72, .47), vec3(.54, .39, .19), clamp(mid, 0., 1.));
    o = vec4(brass, 1.) * rod * (.55 + .45 * light);
  }
  // its shade, a little below and behind it (the lower half of the bloom sheet)
  vec2 su = uv - vec2(0., .045);
  float pad = ss(0., .08, su.x) * ss(0., .08, 1. - su.x) * ss(0., .05, su.y) * ss(0., .05, 1. - su.y);
  if (outside(uv) && outside(su)) return o;
  vec3 when = texture(map, uv).rgb * SPAN;
  float d = clothAt - when.g * clothPace, k = ss(0., 1.35, d), front = exp(-pow((d - .36) / .30, 2.)) * ss(0., .12, d);
  if (!outside(su)) {
    float shade = texture(bloom, vec2(su.x, .5 + clamp(su.y, .01, .99) * .5)).r * pad * ss(0., 1.6, clothAt - su.y * 2.4) * (day > .5 ? .20 : .40);
    o = vec4(day > .5 ? vec3(.35, .18, .04) : vec3(0.), 1.) * shade + o * (1. - shade);
  }
  if (outside(uv)) return o;
  vec4 ph = texture(photo, uv);
  float al = ph.a, a = pow(texture(ink, uv).r, 1.35), since = drawAt - when.r;
  vec3 p = ph.rgb / max(al, .004);
  float lum = grey(p), L = dimmer(lightAt - when.b * .95);
  float back = ss(0., .9, since + .25) * al * .9;
  vec3 bc = day > .5 ? vec3(.985, .958, .915) : vec3(.112, .205, .35);
  o = vec4(bc, 1.) * back + o * (1. - back);
  vec4 t = thread(a, since, day > .5 ? .62 : .50);
  t.a *= (1. - k) * ss(0., .15, al + a * .4) * al;
  o = vec4(t.rgb, 1.) * t.a + o * (1. - t.a);
  o = vec4(mix(unlit(p), p * 1.02, L), 1.) * k * al + o * (1. - k * al);
  o.rgb += GOLD * front * al * (.12 + 1.35 * lum + a * .22) * (day > .5 ? .24 : .48);
  float breath = 1. + .05 * sin(clock * 1.7 + uv.x * 9.);
  vec3 glow = texture(bloom, vec2(uv.x, clamp(uv.y, .01, .99) * .5)).rgb * vec3(1., .86, .66) * L * (day > .5 ? .30 : .55) * breath;
  glow *= ss(0., .16, uv.x) * ss(0., .16, 1. - uv.x) * ss(-.02, .08, uv.y) * ss(0., .1, 1. - uv.y);
  o.rgb += glow;
  o.a = max(o.a, clamp(max(glow.r, max(glow.g, glow.b)) * (day > .5 ? .75 : .15), 0., 1.));
  o.rgb += sparkle(uv, L * 1.1) * al;
  return o;
}

vec4 stand(vec2 px, vec2 v){
  // rect: x = the middle, y = the top, z = the wall's light; the camera is a 1300-unit perspective over a floor
  // laid back 64 degrees (the mock-up's own CSS numbers, solved for the point under the pixel).
  vec2 q = (px - rect.xy) / unit;
  float light = dimmer(lightAt - .2), lit = .12 + .88 * light;
  vec3 c;
  const float C = .43837, S = .89879;
  float h = q.y - 72., Y = 1300. * (h - 868.) / (h * S + 1300. * C), X = q.x * (1300. - Y * S) / 1300.;
  vec2 uv = vec2(X / 1800. + .5, Y / 1012. + 1.);
  if (uv.y < 0. || h < 0.) {
    vec3 wall = day > .5 ? vec3(.972, .945, .906) : vec3(.106, .190, .310);
    float near = max(0., 1. - length((q - vec2(0., 300.)) / vec2(720., 520.)));
    c = mix(wall, day > .5 ? vec3(1., .808, .541) : vec3(.431, .667, .96), near * (day > .5 ? .60 : .34) * lit);
    c *= mix(1., day > .5 ? .985 : .90, ss(150., 322., q.y));
  } else {
    c = day > .5 ? mix(vec3(.953, .914, .855), vec3(1., .980, .949), ss(0., .45, uv.y)) : mix(vec3(.086, .161, .290), vec3(.133, .251, .420), ss(0., .6, uv.y));
    if (!outside(uv)) {
      float a = texture(ink, uv).r, since = drawAt - texture(map, uv).r * SPAN;
      vec4 t = thread(a, since, 1.);
      c = mix(c, t.rgb, t.a * (day > .5 ? .60 : .52) * mix(.25, 1., ss(0., .3, uv.y)));
    }
    float pool = max(0., 1. - length((uv - vec2(.5, .42)) / (day > .5 ? vec2(.42, .60) : vec2(.34, .48)))) * light;
    c = day > .5 ? c * mix(vec3(1.), vec3(1., .745, .392), pool * .55) : 1. - (1. - c) * (1. - vec3(1., .769, .431) * pool * .42);
  }
  c += (hash(px) - .5) * .010;
  float k = over > .5 ? ss(0., 1.1, clothAt - distance(v, vec2(.36, .3)) * 1.5) : 1.;
  return vec4(c, 1.) * k;
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, view.y - gl_FragCoord.y), v = px / view;
  result = kind == 0 ? room(px, v) : kind == 1 ? cutout(px) : stand(px, v);
}`;
