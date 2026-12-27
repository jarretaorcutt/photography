/* The 3D stage: a bowling ball tiled with photographs, a lane, pins, and the wall the tiles land on.
   Everything is a function of one number (p, 0 to 1), so scrolling back runs it in reverse. */
import * as THREE from '../vendor/three.module.min.js';
import { TILES, GRID, COLS, ROWS, HOLES } from './tiles.js';

THREE.ColorManagement.enabled = false;

const PIN_Z = -62, HIT_Z = PIN_Z + 1.5, FOV = 36;
export const HIT = 0.46;                       // where in the scroll the ball meets the pins
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/* Light shared by every surface: two round softboxes, like the ones on the photo lane. */
const LIGHT = /* glsl */`
  vec3 env(vec3 d){
    vec3 c = mix(vec3(.62,.45,.28), vec3(.16,.32,.95), smoothstep(-.12,.2,d.y));
    c = mix(c, vec3(.55,.68,1.), smoothstep(.35,1.,d.y));
    c += 1.5 * smoothstep(.90,.93,dot(d,normalize(vec3(-.62,.55,.56))));
    c += .9 * smoothstep(.93,.955,dot(d,normalize(vec3(.70,.42,.58))));
    return c;
  }
  float key(vec3 n){ return max(0.,dot(n,normalize(vec3(-.55,.70,.62))))*.95 + max(0.,dot(n,normalize(vec3(.75,.25,.5))))*.38; }
`;

const TILE_VERT = /* glsl */`
  attribute vec3 aN; attribute vec2 aSize; attribute float aCell; attribute vec3 aTint; attribute vec2 aWall; attribute vec4 aRnd;
  uniform vec3 uBall, uWall, uRight, uUp, uFwd; uniform mat3 uRot; uniform vec2 uWallSize; uniform float uBurst, uIntro, uMirror;
  varying vec2 vUv; varying vec2 vWallUv; varying vec2 vCell; varying vec3 vTint, vNorm, vPos; varying float vE; varying vec2 vAsp;
  mat3 turn(vec3 a, float t){ float s=sin(t),c=cos(t),k=1.-c; return mat3(k*a.x*a.x+c,k*a.x*a.y+a.z*s,k*a.x*a.z-a.y*s, k*a.x*a.y-a.z*s,k*a.y*a.y+c,k*a.y*a.z+a.x*s, k*a.x*a.z+a.y*s,k*a.y*a.z-a.x*s,k*a.z*a.z+c); }
  void main(){
    float d = aRnd.x*.55;
    float t = clamp((uBurst*1.55 - d), 0., 1.);
    float e = t*t*t*(t*(t*6.-15.)+10.);
    float i = clamp(uIntro*1.8 - aRnd.y*.8, 0., 1.); i = 1.-pow(1.-i,3.);
    vec3 n = uRot*aN, up = vec3(0.,1.,0.);
    vec3 tx = uRot*normalize(cross(up,aN)), ty = cross(n,tx);
    vec3 axis = normalize(aRnd.xyz*2.-1.+.001);
    vec3 A = uBall + n*(1.004 + (1.-i)*(3.+aRnd.z*5.)) + (1.-i)*vec3(aRnd.w-.5,aRnd.x,aRnd.z-.5)*5.;
    vec2 g = (aWall+.5)/vec2(${COLS}.,${ROWS}.) - .5;
    vec3 C = uWall + uRight*g.x*uWallSize.x + uUp*g.y*uWallSize.y;
    float arc = sin(3.14159*e);
    vec3 fling = n*(2.5+aRnd.w*4.) + uUp*(aRnd.y*3.) + uRight*(aRnd.z-.5)*9.;
    vec3 P = mix(A,C,e) + fling*arc;
    vec3 bx = normalize(mix(tx,uRight,e)+1e-4), bz = normalize(mix(n,-uFwd,e)+1e-4);
    vec3 by = normalize(cross(bz,bx)); bx = cross(by,bz);
    mat3 spin = turn(axis, arc*(4.+aRnd.w*9.) + (1.-i)*6.);
    bx = spin*bx; by = spin*by; bz = spin*bz;
    vec2 size = mix(aSize*.94, uWallSize/vec2(${COLS}.,${ROWS}.)*1.006, e) * mix(1., 1.5, arc*aRnd.z) * i;
    P += bx*position.x*size.x + by*position.y*size.y;
    if(uMirror>.5){ P.y = -P.y; bz.y = -bz.y; }
    vUv = uv; vWallUv = (aWall+uv)/vec2(${COLS}.,${ROWS}.); vCell = vec2(mod(aCell,${GRID}.), floor(aCell/${GRID}.));
    vTint = aTint; vNorm = normalize(bz + (aRnd.xyz-.5)*.20*(1.-e)); vPos = P; vE = e; vAsp = size/max(size.x,size.y);
    gl_Position = projectionMatrix*viewMatrix*vec4(P,1.);
  }`;

const TILE_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D uAtlas, uPhoto; uniform float uMirror, uHeat;
  varying vec2 vUv, vWallUv, vCell, vAsp; varying vec3 vTint, vNorm, vPos; varying float vE;
  ${LIGHT}
  void main(){
    vec2 q = (abs(vUv-.5)*vAsp - (.5*vAsp-.10)); float rim = length(max(q,0.));
    if(rim>.10 && vE<.6) discard;
    vec2 cu = (vCell + vec2(.02) + vec2(vUv.x,1.-vUv.y)*.96)/${GRID}.; cu.y = 1.-cu.y;
    vec3 ph = texture2D(uAtlas, cu).rgb;
    vec3 al = mix(ph, vTint, .30); al = mix(vec3(dot(al,vec3(.33))), al, 1.18);
    vec3 V = normalize(cameraPosition*vec3(1.,uMirror>.5?-1.:1.,1.)-vPos);
    vec3 N = normalize(vNorm); if(!gl_FrontFacing && uMirror<.5) N = -N;
    N = normalize(N + (vUv.x-.5)*.10*vec3(1.,0.,0.) + (vUv.y-.5)*.10*vec3(0.,1.,0.));
    float fr = pow(1.-max(0.,dot(N,V)),4.);
    vec3 lit = al*(.40 + key(N)*.86) + env(reflect(-V,N))*(.085+fr*.5);
    lit *= 1. - .35*smoothstep(.06,.10,rim);
    vec3 wall = texture2D(uPhoto, vWallUv).rgb;
    float land = smoothstep(.55,.98,vE);
    vec3 c = mix(lit, wall, land);
    float a = 1.;
    if(uMirror>.5){ a = .62*(1.-smoothstep(-.2,-2.0,vPos.y))*(1.-land); }
    gl_FragColor = vec4(c,a);
  }`;

export async function createStage(canvas, base = 'img/') {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;           // shaders already work in display colour
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .1, 220);
  const load = u => new THREE.TextureLoader().loadAsync(u);
  const [atlas, photo] = await Promise.all([load(base + 'atlas.webp'), load(base + 'photos/u-30-1600.webp')]);
  for (const t of [atlas, photo]) { t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; }

  /* ---------- photo tiles ---------- */
  const n = TILES.length, geo = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geo.index = plane.index; geo.setAttribute('position', plane.attributes.position); geo.setAttribute('uv', plane.attributes.uv);
  geo.instanceCount = n;
  const buf = { aN: [3, i => TILES[i].slice(0, 3)], aSize: [2, i => TILES[i].slice(3, 5)], aCell: [1, i => [TILES[i][5]]],
    aTint: [3, i => TILES[i].slice(6, 9).map(v => v / 255)], aWall: [2, i => [TILES[i][9], ROWS - 1 - TILES[i][10]]] };
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  buf.aRnd = [4, () => [rnd(), rnd(), rnd(), rnd()]];
  for (const [k, [w, f]] of Object.entries(buf)) {
    const a = new Float32Array(n * w); for (let i = 0; i < n; i++) a.set(f(i), i * w);
    geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, w));
  }
  const U = { uAtlas: { value: atlas }, uPhoto: { value: photo }, uBall: { value: new THREE.Vector3(0, 1, 0) }, uRot: { value: new THREE.Matrix3() },
    uWall: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() },
    uWallSize: { value: new THREE.Vector2(1, 1) }, uBurst: { value: 0 }, uIntro: { value: 0 } };
  const tileMat = mirror => new THREE.ShaderMaterial({ vertexShader: TILE_VERT, fragmentShader: TILE_FRAG, side: THREE.DoubleSide,
    transparent: mirror, depthWrite: true, uniforms: { ...U, uMirror: { value: mirror ? 1 : 0 } } });
  const tiles = new THREE.Mesh(geo, tileMat(false)), tilesM = new THREE.Mesh(geo, tileMat(true));
  tiles.frustumCulled = tilesM.frustumCulled = false; tilesM.renderOrder = 1; tiles.renderOrder = 5;

  /* ---------- the ball's core (the grout between tiles) and finger holes ---------- */
  const simple = (frag, extra = {}) => new THREE.ShaderMaterial({ ...extra,
    vertexShader: 'varying vec3 vN,vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `precision highp float; varying vec3 vN,vP; ${LIGHT} void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vP); ${frag} }` });
  const core = new THREE.Group();
  core.add(new THREE.Mesh(new THREE.SphereGeometry(.985, 48, 32), simple('float f=pow(1.-max(0.,dot(N,V)),3.); gl_FragColor=vec4(vec3(.045,.05,.12)*(.6+key(N))+env(reflect(-V,N))*(.03+f*.25),1.);')));
  const hole = simple('gl_FragColor=vec4(vec3(.012,.012,.03),1.);'), rim = simple('float f=pow(1.-max(0.,dot(N,V)),3.); gl_FragColor=vec4(vec3(.80,.84,.95)*(.25+key(N)*.75)+env(reflect(-V,N))*(.12+f*.3),1.);');
  for (const [x, y, z, r] of HOLES) {
    const g = new THREE.Group(), v = new THREE.Vector3(x, y, z); g.position.copy(v).multiplyScalar(1.0); g.lookAt(v.clone().multiplyScalar(2));
    const c = new THREE.Mesh(new THREE.CircleGeometry(r, 40), hole); c.position.z = .006;
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, .016, 10, 48), rim); t.position.z = .004; g.add(c, t); core.add(g);
  }
  const coreM = core.clone(); coreM.traverse(o => { o.renderOrder = 1; });
  const coreMG = new THREE.Group(); coreMG.scale.y = -1; coreMG.add(coreM);
  coreM.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; } });
  scene.add(core, coreMG, tiles, tilesM);

  /* ---------- lanes ---------- */
  const laneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uBall: U.uBall, uShadow: { value: 1 }, uFade: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`precision highp float; varying vec3 vP; uniform vec3 uBall; uniform float uShadow, uFade;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float line(float v, float w, float aa){ return 1.-smoothstep(w,w+aa,abs(v)); }
      void main(){
        float P=7.4, L=floor((vP.x+P*.5)/P), x=vP.x-L*P, z=vP.z, ax=abs(x);
        float dist=distance(vP,cameraPosition), aa=dist*.0022+.002;
        float b=floor((x+2.7)/5.4*39.), fx=fract((x+2.7)/5.4*39.);
        float cut=floor((z+h(vec2(b,L))*9.)/9.);
        vec3 c=mix(vec3(.80,.60,.36),vec3(.95,.79,.55),h(vec2(b,cut+L*7.)));
        float g=ns(vec2(x*46.,z*.9+b*9.))*.6+ns(vec2(x*120.,z*2.+b*3.))*.4; c*=.93+.13*mix(g,.5,smoothstep(6.,30.,dist));
        c*=1.-.28*(1.-smoothstep(0.,.06+aa*7.,min(fx,1.-fx)))*(1.-smoothstep(14.,34.,dist));
        c=mix(c,vec3(.12,.06,.03),line(z-3.1,.05,aa)*.9);
        /* arrows: seven darts in a V, every fifth board */
        for(int i=-3;i<=3;i++){ float cx=float(i)*.6923, tz=-17.+abs(float(i))*1.15; float u=(z-tz)/1.7; float w=.13*u; if(u>0.&&u<1.) c=mix(c,vec3(.36,.13,.05),1.-smoothstep(w-aa,w+aa,abs(x-cx))); }
        for(int i=-4;i<=4;i++){ if(i==0) continue; float cx=float(i)*.55; c=mix(c,vec3(.36,.13,.05),1.-smoothstep(.06,.06+aa,length(vec2(x-cx,(z+5.)*.5)))); }
        /* gutters and the caps between lanes */
        float gut=smoothstep(2.7-aa,2.7+aa,ax)*(1.-smoothstep(3.42-aa,3.42+aa,ax)); float gd=(ax-3.06)/.36;
        c=mix(c,vec3(.07,.09,.20)+.13*gd*gd+.10*smoothstep(.2,.9,x>0.?-gd:gd),gut);
        c=mix(c,vec3(.72,.77,.90),smoothstep(3.42-aa,3.42+aa,ax));
        /* oil: the lane mirrors the room more the flatter you look at it */
        vec3 V=normalize(cameraPosition-vP); float f=pow(1.-max(0.,V.y),5.);
        c=mix(c,vec3(.45,.58,1.),f*.42*(1.-gut));
        float sheen=exp(-pow((x+uBall.x*0.+.9)*1.1,2.))*.10*(1.-gut); c+=sheen*vec3(1.,.95,.85);
        vec2 sd=(vP.xz-uBall.xz); c*=1.-uShadow*(.62*exp(-dot(sd,sd)*2.6)+.28*exp(-dot(sd-vec2(.5,-.4),sd-vec2(.5,-.4))*.55));
        float a=(1.-smoothstep(42.,86.,dist))*(1.-smoothstep(16.,40.,abs(vP.x)))*uFade;
        float solid = mix(.80,1.,smoothstep(2.6,2.75,ax));
        gl_FragColor=vec4(c,a*solid);
      }` });
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(110, 150), laneMat); lane.rotation.x = -Math.PI / 2; lane.position.z = -58; lane.renderOrder = 3; scene.add(lane);

  /* the masking unit over the pins */
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(90, 4.6), new THREE.ShaderMaterial({ transparent: true, uniforms: { uFade: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `precision highp float; varying vec3 vP; uniform float uFade; void main(){ float y=(vP.y-4.6)/4.6; vec3 c=mix(vec3(1.,.50,.74),vec3(1.,.66,.84),y); c*=.72+.28*smoothstep(0.,.12,y);
      float s=fract(vP.x/3.7); c*=1.-.22*(1.-smoothstep(0.,.012,min(s,1.-s))); float d=distance(vP,cameraPosition); gl_FragColor=vec4(c,(1.-smoothstep(26.,58.,d))*(1.-smoothstep(14.,36.,abs(vP.x)))*uFade); }` }));
  mask.position.set(0, 6.9, PIN_Z - 6); mask.renderOrder = 2; scene.add(mask);

  /* ---------- pins: the official turned profile, in inches ---------- */
  const prof = [[0, 0], [1.01, 0], [1.41, .75], [1.81, 2.25], [2.25, 3.4], [2.38, 4.5], [2.28, 5.9], [1.85, 7.25], [1.24, 8.6], [.98, 9.4], [.90, 10], [.94, 10.9], [1.05, 11.75], [1.17, 12.6], [1.27, 13.5], [1.14, 14.2], [.78, 14.75], [.3, 14.97], [0, 15]];
  const K = 3.25 / 15, curve = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r * K, (y - 5.8) * K)));
  const pinGeo = new THREE.LatheGeometry(curve.getPoints(64), 28);
  const pinMat = m => new THREE.ShaderMaterial({ transparent: true, side: m ? THREE.DoubleSide : THREE.FrontSide, uniforms: { uFade: { value: 1 } },
    vertexShader: 'varying vec3 vN,vP; varying float vY; void main(){ mat4 M=modelMatrix*instanceMatrix; vN=normalize(mat3(M)*normal); vY=position.y; vec4 w=M*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `precision highp float; varying vec3 vN,vP; varying float vY; uniform float uFade; ${LIGHT} void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vP); float y=vY/${K.toFixed(5)}+5.8;
      vec3 c=vec3(.97,.97,.99); float r=step(9.55,y)*step(y,10.15)+step(10.7,y)*step(y,11.3); c=mix(c,vec3(.86,.06,.10),r); float f=pow(1.-max(0.,dot(N,V)),4.);
      c=c*(.46+key(N)*.62)+env(reflect(-V,N))*(.07+f*.35); float d=distance(vP,cameraPosition); gl_FragColor=vec4(c,(1.-smoothstep(40.,74.,d))*uFade${m ? '*.35' : ''}); }` });
  const rack = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) rack.push([(k - r / 2) * 1.42, -r * 1.23, r]);
  const lanes = [-3, -2, -1, 1, 2, 3], still = new THREE.InstancedMesh(pinGeo, pinMat(false), lanes.length * 10);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), H0 = 5.8 * K;
  let k = 0; for (const L of lanes) for (const [x, z] of rack) still.setMatrixAt(k++, M4.makeTranslation(L * 7.4 + x, H0, PIN_Z + z));
  const live = new THREE.InstancedMesh(pinGeo, pinMat(false), 10), liveM = new THREE.InstancedMesh(pinGeo, pinMat(true), 10);
  const mg = new THREE.Group(); mg.scale.y = -1; mg.add(liveM);
  for (const m of [still, live, liveM]) { m.frustumCulled = false; m.renderOrder = 4; } liveM.renderOrder = 1; scene.add(still, live, mg);
  const fly = rack.map(([x, z, r]) => ({ v: new THREE.Vector3(x * 2.6 + (rnd() - .5) * 5, 4 + rnd() * 7, -5 - rnd() * 9 + r), a: new THREE.Vector3(rnd() - .5, (rnd() - .5) * .4, rnd() - .5).normalize(), w: 5 + rnd() * 9, d: r * .05 }));
  function setPins(t) {
    rack.forEach(([x, z], i) => {
      const f = fly[i], u = Math.max(0, t - f.d); let y = f.v.y * u - 9 * u * u, lie = 0;
      if (y < 0 && u > 0) { const T = f.v.y / 9, w = u - T; lie = clamp(w * 3); y = Math.abs(Math.sin(w * 7)) * Math.exp(-w * 4) * .8 - lie * (H0 - .5); }
      V3.set(x + f.v.x * u, H0 + y, PIN_Z + z + f.v.z * u); Q.setFromAxisAngle(f.a, f.w * Math.min(u, 1.1));
      M4.compose(V3, Q, ONE); live.setMatrixAt(i, M4); liveM.setMatrixAt(i, M4);
    });
    live.instanceMatrix.needsUpdate = liveM.instanceMatrix.needsUpdate = true;
  }

  /* ---------- size and render ---------- */
  let W = 1, H = 1;
  function resize(w, h) {
    if (!w || !h) return; W = w; H = h; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 1.75 : 2));
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  const Rx = new THREE.Matrix4(), Ry = new THREE.Matrix4(), look = new THREE.Vector3();
  const tall = () => clamp((1 - W / H) * 1.6);              // 0 on a wide screen, 1 on a phone

  function render({ p = 0, time = 0, px = 0, py = 0, intro = 1, end = false }) {
    const roll = end ? 0 : Math.pow(seg(p, .05, HIT), 1.55), hit = end ? 0 : Math.max(0, p - HIT);
    const z = HIT_Z * roll - hit * 60, tl = tall();
    const burst = end ? 0 : seg(p, HIT + .012, .76), idle = 1 - seg(p, .03, .12);
    U.uBall.value.set(end ? 0 : px * .10 * idle, 1, z); U.uBurst.value = burst; U.uIntro.value = intro;
    Rx.makeRotationX(-roll * 58 - hit * 40 + (end ? .1 : 0) + py * .16 * idle); Ry.makeRotationY((Math.sin(time * .32) * .55 + px * .7) * (end ? 1.4 : mix(.25, 1, idle)));
    Rx.multiply(Ry); U.uRot.value.setFromMatrix4(Rx);
    core.position.copy(U.uBall.value); core.quaternion.setFromRotationMatrix(Rx); coreM.position.copy(core.position); coreM.quaternion.copy(core.quaternion);
    const s = clamp(1 - burst * 9) * clamp(intro * 2.4 - 1.3); core.scale.setScalar(Math.max(.0001, s)); coreM.scale.copy(core.scale);
    core.visible = coreMG.visible = s > .01;

    const near = mix(7.1, 9.4, tl), follow = smooth(seg(p, .05, .3));
    const d = end ? mix(7.6, 10.2, tl) : mix(near, mix(8.6, 13, tl), follow) + smooth(seg(p, HIT - .06, HIT)) * 2.5;
    const h = end ? 2.0 : mix(1.8, 3.0, follow);
    const cz = end ? d : Math.max(z, HIT_Z) + d;
    cam.position.set(px * .25 * idle, h + py * .08 * idle, cz);
    const pitch = end ? mix(.03, -.02, tl) : mix(.030, -.055, follow);
    look.set(px * .08 * idle, h + Math.tan(pitch) * 20, cz - 20); cam.up.set(Math.sin(hit * 2) * .02 * (1 - burst), 1, 0); cam.lookAt(look); cam.updateMatrixWorld();

    cam.matrixWorld.extractBasis(U.uRight.value, U.uUp.value, U.uFwd.value); U.uFwd.value.negate();
    const D = 4, vh = 2 * D * Math.tan(FOV * Math.PI / 360), a = W / H, wa = 16 / 9;
    if (a > wa) U.uWallSize.value.set(vh * a, vh * a / wa); else U.uWallSize.value.set(vh * wa, vh);
    U.uWall.value.copy(cam.position).addScaledVector(U.uFwd.value, D);

    setPins(end ? 0 : hit / (.76 - HIT) * 2.2);
    const world = end ? 1 : 1 - smooth(seg(burst, .55, .9));
    laneMat.uniforms.uFade.value = world; laneMat.uniforms.uShadow.value = (1 - seg(burst, 0, .15)) * clamp(intro * 2 - 1);
    mask.material.uniforms.uFade.value = live.material.uniforms.uFade.value = liveM.material.uniforms.uFade.value = still.material.uniforms.uFade.value = world;
    mask.visible = still.visible = live.visible = mg.visible = !end && world > .01; lane.visible = world > .01; tilesM.visible = burst < .3;
    renderer.render(scene, cam);
  }
  return { resize, render, canvas };
}
