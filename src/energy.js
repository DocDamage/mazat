// The Energy look: comic cover lighting. Two saturated colors burn along the
// edges of a dimly lit figure, charge its hair and eyes, fill the backdrop and
// bloom past the outline. It lives in the editor preview only.
import {
  BackSide,
  Color,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { backdrops } from "./shading.js";

// Blue and red carry little luminance. Lift them so every hue glows alike.
function charge(target, hex) {
  target.set(hex);
  const value = 0.2126 * target.r + 0.7152 * target.g + 0.0722 * target.b;
  return target.multiplyScalar(
    Math.min(2.2, Math.max(1, 0.34 / (value + 0.02))),
  );
}
const edges = `
#ifndef OUTLINE
{
  vec3 energyView = normalize(vViewPosition);
  float energyEdge = 1. - abs(dot(normal, energyView));
  float energySoft = smoothstep(.34, 1., energyEdge);
  float energyHard = smoothstep(.60, .68, energyEdge);
  float energySide = normal.x + .22 * normal.y;
  float energyLeft = smoothstep(.02, .5, -energySide);
  float energyRight = smoothstep(.02, .5, energySide);
  vec3 energyRim = energyA * energyLeft + energyB * energyRight;
  // Sink the sides into shadow first, so the edges have something to burn on.
  ENERGY_OUT *= mix(1., .16, smoothstep(.22, .62, energyEdge) * ENERGY_DEPTH);
  ENERGY_OUT += energyRim * (.22 * energySoft + .75 * energyHard) * energyGlow;
}
#endif
`;
// Brown skin reads by its highlights. Lay a warm, hard-edged sheen on it.
const skin = `
#ifndef OUTLINE
{
  vec3 H = normalize(normalize(vViewPosition) + normalize(vec3(.35,.75,.62)));
  float sheen = dot(normal, H);
  // Pale skin is already bright, and would clip.
  float deep = 1. - smoothstep(.12, .5, dot(diffuseColor.rgb, vec3(.30,.59,.11)));
  col *= mix(.8, 1.25, deep);
  col += (diffuseColor.rgb * .9 + .035) * (smoothstep(.72,.80,sheen) * .30 + smoothstep(.90,.94,sheen) * .28) * mix(.12, 1., deep) * ENERGY_DEPTH;
}
#endif
`;
const hair = `
#ifndef OUTLINE
{
  float flow = normal.x + .4 * sin(vViewPosition.y * 19. + normal.y * 2.);
  vec3 charged = mix(energyA, energyB, smoothstep(-.3, .3, flow));
  charged /= max(1., max(charged.r, max(charged.g, charged.b)));
  float value = dot(col, vec3(.30,.59,.11));
  float form = .05 + .62 * smoothstep(-.15, .9, normal.y + .35 * normal.z);
  col = mix(col, charged * (form + .5 * value), energyHair);
}
#endif
`;
const iris = `
#ifndef OUTLINE
  col = mix(col, (energyB + .04) * (.28 + 2.2 * dot(diffuseColor.rgb, vec3(.30,.59,.11))), energyEyes);
#endif
`;
const uniforms = {
  energyA: { value: new Color() },
  energyB: { value: new Color() },
  energyGlow: { value: 1 },
  energyHair: { value: 0 },
  energyEyes: { value: 0 },
};
const declare =
  "uniform vec3 energyA, energyB; uniform float energyGlow, energyHair, energyEyes;\n";
// Clothes use standard materials. cloth.js adds the same edge light to them.
export function chargeCloth(shader) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader =
    declare +
    shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      edges
        .replaceAll("ENERGY_OUT", "outgoingLight")
        .replace("ENERGY_DEPTH", "1.") + "#include <opaque_fragment>",
    );
}

export function energy(renderer, scene, camera) {
  const changed = [];
  let composer, bloom, room;
  const backdrop = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        a: uniforms.energyA,
        b: uniforms.energyB,
        time: { value: 0 },
        aspect: { value: 1 },
        kind: { value: 0 },
      },
      vertexShader:
        "varying vec2 p; void main(){ p=position.xy; gl_Position=vec4(position.xy,1.,1.); }",
      fragmentShader: `
varying vec2 p;
uniform vec3 a, b; uniform float time, aspect; uniform int kind;
float hash(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 q){
  vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 q){
  float v=0., k=.5;
  for(int i=0;i<4;i++){ v+=k*noise(q); q=mat2(1.6,1.2,-1.2,1.6)*q; k*=.5; }
  return v;
}
void main(){
  vec2 q=vec2(p.x*aspect,p.y);
  float r=length(q*vec2(1.,.72));
  vec3 color=(a*.010+b*.004)*(1.4-r*.6);
  if(kind==0){
    // Painted ribbons wind around the figure.
    float turn=atan(q.y,q.x)+r*1.9-time*.16;
    vec2 w=vec2(cos(turn),sin(turn))*(1.1+r*.5)+vec2(0.,-time*.07);
    float warp=fbm(w*1.5);
    float n=fbm(w*1.8+warp*2.6+3.);
    float ribbon=pow(1.-abs(2.*n-1.),7.);
    float body=smoothstep(.50,.74,n); body*=body;
    float mask=smoothstep(.22,1.05,r);
    vec3 tint=mix(a,b,smoothstep(.42,.58,warp));
    color+=tint*(body*.55+ribbon*ribbon*.75)*mask*(.25+.95*smoothstep(.35,.62,fbm(w*.9+9.)));
    color+=(tint+.12)*pow(ribbon,6.)*.8*mask;
  }else if(kind==1){
    // Bolts fork down from above and flicker in place.
    for(int i=0;i<5;i++){
      float f=float(i), beat=floor(time*1.6+f*.37);
      float at=(f-2.)*.52+(hash(vec2(f,beat))-.5)*.3;
      float bend=(fbm(vec2(q.y*2.2+f*9.,beat*3.1+f))-.5)*1.1+(noise(vec2(q.y*13.,beat+f*5.))-.5)*.13;
      float d=abs(q.x-at-bend);
      float power=.35+.65*hash(vec2(beat,f+7.));
      vec3 tint=mod(f,2.)<.5?a:b;
      color+=tint*(.0065/(d+.003)+.006/(d+.05))*power*.5;
    }
    color+=mix(a,b,p.x*.5+.5)*.10*pow(fbm(q*2.+time*.05),3.);
  }else{
    color+=(a*smoothstep(1.1,-.6,q.x+q.y)+b*smoothstep(1.1,-.6,-q.x+q.y))*.025;
  }
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`,
    }),
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1000;
  backdrop.visible = false;
  scene.add(backdrop);

  function patch(m) {
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey;
    const role = /hair/i.test(m.name)
      ? "hair"
      : /_EyeIris/.test(m.name)
        ? "iris"
        : "";
    m.customProgramCacheKey = () => key.call(m) + "-energy-" + role;
    m.onBeforeCompile = (shader, r) => {
      compile.call(m, shader, r);
      Object.assign(shader.uniforms, uniforms);
      const last = "// -- Almost done!";
      shader.fragmentShader =
        declare +
        shader.fragmentShader.replace(
          last,
          (role === "hair" ? hair : role === "iris" ? iris : "") +
            (/_SKIN/.test(m.name)
              ? skin.replace(
                  "ENERGY_DEPTH",
                  /_Face_/.test(m.name) ? ".2" : "1.",
                )
              : "") +
            (role === "iris" ||
            /Face(Eye|Brow|Mouth)|EyeWhite|EyeHighlight/.test(m.name)
              ? ""
              : edges
                  .replaceAll("ENERGY_OUT", "col")
                  .replace(
                    "ENERGY_DEPTH",
                    /_Face_/.test(m.name) ? ".35" : ".9",
                  )) +
            last,
        );
    };
    m.needsUpdate = true;
    changed.push({ m, compile, key });
  }
  function restore() {
    for (const { m, compile, key } of changed.splice(0)) {
      m.onBeforeCompile = compile;
      m.customProgramCacheKey = key;
      m.needsUpdate = true;
    }
    backdrop.visible = false;
  }
  let colors;
  return {
    apply(model) {
      restore();
      for (const m of model.materials ?? []) if (m.isMToonMaterial) patch(m);
    },
    restore,
    // Two colored panels in a dark room, so cloth and metal reflect the glow.
    room(settings) {
      const next = settings.primary + settings.secondary;
      if (colors === next) return room.texture;
      const studio = new Scene(),
        probe = new PMREMGenerator(renderer),
        shape = new SphereGeometry(1, 16, 8),
        paints = [];
      const panel = (color, at, size, power) => {
        const paint = new MeshBasicMaterial({
          color: new Color(color).multiplyScalar(power),
        });
        const mesh = new Mesh(shape, paint);
        mesh.position.set(...at);
        mesh.scale.set(...size);
        studio.add(mesh);
        paints.push(paint);
        return paint;
      };
      panel("#15151c", [0, 0, 0], [12, 12, 12], 1).side = BackSide;
      panel(settings.primary, [-6, 1, -1], [1.2, 5, 3], 7);
      panel(settings.secondary, [6, 1, -1], [1.2, 5, 3], 7);
      panel("#ffffff", [0, 7, 4], [2, 0.6, 1.4], 5);
      const old = room;
      room = probe.fromScene(studio, 0.03, 0.1, 60, { size: 128 });
      colors = next;
      old?.dispose();
      probe.dispose();
      shape.dispose();
      for (const paint of paints) paint.dispose();
      return room.texture;
    },
    set(settings) {
      charge(uniforms.energyA.value, settings.primary);
      charge(uniforms.energyB.value, settings.secondary);
      uniforms.energyGlow.value = settings.glow / 100;
      uniforms.energyHair.value = settings.hairGlow / 100;
      uniforms.energyEyes.value = settings.eyeGlow / 100;
      backdrop.material.uniforms.kind.value = Object.keys(backdrops).indexOf(
        settings.backdrop,
      );
      backdrop.visible = true;
      if (bloom) bloom.strength = (0.55 * settings.glow) / 100;
    },
    render(view, dt, settings) {
      const size = renderer.getDrawingBufferSize(new Vector2());
      if (!composer) {
        composer = new EffectComposer(
          renderer,
          new WebGLRenderTarget(size.x, size.y, {
            type: HalfFloatType,
            samples: 4,
          }),
        );
        composer.setPixelRatio(1);
        composer.addPass(new RenderPass(scene, view));
        bloom = new UnrealBloomPass(size.clone(), 0, 0.55, 0.62);
        bloom.strength = (0.55 * settings.glow) / 100;
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
      }
      if (composer._width !== size.x || composer._height !== size.y)
        composer.setSize(size.x, size.y);
      composer.passes[0].camera = view;
      backdrop.material.uniforms.time.value += dt;
      backdrop.material.uniforms.aspect.value = view.aspect;
      composer.render(dt);
    },
  };
}
