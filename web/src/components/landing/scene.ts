import * as THREE from "three";
import { isDark, onThemeChange } from "@/lib/theme";

/* A suspension bridge. On the left its hangers move like a voice; on the right they stand still
   and the words of a caption cross the deck. Scrolling walks the camera across. */

const WORDS = [
  ["আজ", "আমরা", "Database", "Normalization", "নিয়ে", "আলোচনা", "করব।"],
  ["প্রতিটি", "column-এ", "একটি", "করে", "value", "থাকবে।"],
].flat();
const TOWER = 8; // the towers stand at x = -8 and x = 8
const HIGH = 6.6;
const DECK = 1.3;
const END = 30;

const DAY = { sky: "#f3f7f6", steel: "#0c3b3c", sun: "#f8b62d", water: "#d5e4e1", tile: "#0c3b3c", sound: "#e09a0b" };
const NIGHT = { sky: "#061a1b", steel: "#6fa3a0", sun: "#f8b62d", water: "#0a2829", tile: "#123c3d", sound: "#f8b62d" };

const mix = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;

/** Height of the main cable above the water at x. */
function cable(x: number): number {
  const a = Math.abs(x);
  if (a <= TOWER) return mix(DECK + 0.75, HIGH, (x / TOWER) ** 2);
  return Math.max(DECK, mix(HIGH, DECK, (a - TOWER) / 12.5));
}

/** Uneven like speech: bursts of syllables with short rests. */
function voice(x: number, t: number): number {
  const phrase = Math.max(0, Math.sin(x * 0.55 + t * 0.9)) ** 0.6;
  const syllable = 0.5 + 0.5 * Math.sin(x * 3.1 - t * 5.2) * Math.sin(x * 1.7 + t * 2.3);
  return 0.08 + 0.92 * phrase * syllable;
}

function wordTexture(word: string, ink: string, ground: string) {
  const size = 96;
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d")!;
  const font = `600 ${size}px "Anek Bangla Variable", "Noto Sans Bengali Variable", sans-serif`;
  pen.font = font;
  canvas.width = Math.ceil(pen.measureText(word).width + 72);
  canvas.height = 168;
  pen.font = font;
  pen.fillStyle = ground;
  pen.beginPath();
  pen.roundRect(0, 0, canvas.width, canvas.height, 34);
  pen.fill();
  pen.fillStyle = ink;
  pen.textBaseline = "middle";
  pen.fillText(word, 36, canvas.height / 2 + 6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, width: (canvas.width / canvas.height) * 0.95 };
}

/** Returns a stop function, or undefined when this device cannot draw 3D. */
export async function startBridge(canvas: HTMLCanvasElement, track: HTMLElement, onReady: () => void) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    return;
  }
  await document.fonts.load('600 48px "Anek Bangla Variable"', "আজ Database").catch(() => {});

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 160);
  scene.fog = new THREE.Fog("#fff", 24, 70);
  const steel = new THREE.MeshLambertMaterial();
  const soft = new THREE.MeshLambertMaterial(); // hangers take a colour each
  const light = new THREE.DirectionalLight("#fff", 2.2);
  light.position.set(-6, 10, 12);
  const fill = new THREE.HemisphereLight("#fff", "#8fb5b1", 1.4);
  scene.add(light, fill);

  // The bridge, and the same shapes again upside down as its reflection.
  const bridge = new THREE.Group();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
    mesh.position.set(x, y, z);
    bridge.add(mesh);
  };
  box(END * 2, 0.16, 2.5, 0, DECK, 0);
  box(END * 2, 0.34, 0.1, 0, DECK, 1.28);
  box(END * 2, 0.34, 0.1, 0, DECK, -1.28);
  for (const x of [-TOWER, TOWER]) {
    for (const z of [-1.5, 1.5]) box(0.46, HIGH + 1.4, 0.4, x, HIGH / 2 - 0.4, z);
    box(0.4, 0.34, 3, x, HIGH - 0.35, 0);
    box(0.34, 0.24, 3, x, HIGH - 1.7, 0);
    box(1.5, 1, 4.2, x, 0, 0);
  }
  for (const z of [-1.4, 1.4]) {
    const points = Array.from({ length: 121 }, (_, i) => {
      const x = mix(-END, END, i / 120);
      return new THREE.Vector3(x, cable(x), z);
    });
    bridge.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.065, 8), steel));
  }
  const spots: [number, number][] = [];
  for (let x = -22; x <= 22; x += 0.5)
    if (Math.abs(Math.abs(x) - TOWER) > 0.4) spots.push([x, 1.4], [x, -1.4]);
  const hangers = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), soft, spots.length);
  hangers.frustumCulled = false;
  bridge.add(hangers);
  const mirror = bridge.clone();
  mirror.scale.y = -1;
  const mirroredHangers = mirror.children.at(-1) as THREE.InstancedMesh;
  mirroredHangers.instanceMatrix = hangers.instanceMatrix;
  scene.add(bridge, mirror);

  const waterLook = {
    colour: { value: new THREE.Color() },
    sky: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    time: { value: 0 },
  };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 200),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: waterLook,
      vertexShader: `varying vec3 at; void main(){ vec4 w = modelMatrix*vec4(position,1.); at = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 at; uniform vec3 colour, sky, glow; uniform float time;
        void main(){
          float far = smoothstep(14., 62., distance(at, cameraPosition));
          float ripple = sin(at.z*3.4 + sin(at.x*.7 + time*.5)*1.6 + time*.8) * sin(at.x*.9 - time*.35 + at.z*.6);
          float path = exp(-pow((at.x + 1. - at.z*.1)/5.5, 2.)) * smoothstep(.35, 1., ripple);
          vec3 c = mix(colour, glow, path*.75);
          gl_FragColor = vec4(mix(c, sky, far), mix(.8 + ripple*.07, 1., far));
          #include <colorspace_fragment>
        }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 1;
  scene.add(water);

  const sun = new THREE.Mesh(new THREE.CircleGeometry(8.5, 96), new THREE.MeshBasicMaterial({ fog: false }));
  sun.position.set(-5, 5.2, -46);
  scene.add(sun);

  const tiles = WORDS.map((word) => {
    const material = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.95), material);
    mesh.renderOrder = 3;
    scene.add(mesh);
    return { word, mesh, material, width: 1, gap: 0 };
  });

  const soundInk = new THREE.Color();
  const steelInk = new THREE.Color();
  const tint = new THREE.Color();
  function paint() {
    const look = isDark() ? NIGHT : DAY;
    const sky = new THREE.Color(look.sky);
    scene.background = sky;
    (scene.fog as THREE.Fog).color.copy(sky);
    steel.color.set(look.steel);
    steelInk.set(look.steel);
    soundInk.set(look.sound);
    sun.material.color.set(look.sun);
    waterLook.colour.value.set(look.water);
    waterLook.sky.value.copy(sky);
    waterLook.glow.value.set(look.sun);
    fill.intensity = isDark() ? 1.1 : 1.9;
    let at = 0;
    for (const tile of tiles) {
      tile.material.map?.dispose();
      const made = wordTexture(tile.word, "#ffffff", look.tile);
      tile.material.map = made.texture;
      tile.width = made.width;
      tile.mesh.scale.x = made.width;
      tile.gap = at + made.width / 2;
      at += made.width + 0.28;
    }
    road = at;
    spots.forEach(([x], i) => hangers.setColorAt(i, tint.copy(soundInk).lerp(steelInk, smooth(x, -9, -5))));
    hangers.instanceColor!.needsUpdate = true;
    mirroredHangers.instanceColor = hangers.instanceColor;
  }
  let road = 1;
  paint();

  const from = { eye: new THREE.Vector3(), look: new THREE.Vector3() };
  const to = { eye: new THREE.Vector3(), look: new THREE.Vector3() };
  const look = new THREE.Vector3();
  let ratio = Math.min(devicePixelRatio || 1, 2);
  function fit() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (camera.aspect < 0.9) {
      from.eye.set(1, 3, 31);
      from.look.set(-7.6, 7.6, 0);
      to.eye.set(1, 3, 24);
      to.look.set(3.6, 5.6, 0);
    } else {
      from.eye.set(2, 3, 25);
      from.look.set(-8.6, 6.3, 0);
      to.eye.set(-0.5, 2.8, 18);
      to.look.set(2.6, 5.7, 0);
    }
  }
  fit();

  const at = new THREE.Matrix4();
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  let walked = -1;
  function draw(dt: number, t: number) {
    const area = track.getBoundingClientRect();
    const goal = Math.min(1, Math.max(0, -area.top / Math.max(1, area.height - innerHeight)));
    walked = walked < 0 || calm.matches ? goal : walked + (goal - walked) * (1 - Math.exp(-dt * 6));
    lean.x += (lean.tx - lean.x) * (1 - Math.exp(-dt * 3));
    lean.y += (lean.ty - lean.y) * (1 - Math.exp(-dt * 3));
    const p = smooth(walked, 0, 1);
    camera.position.lerpVectors(from.eye, to.eye, p);
    camera.position.x += lean.x * 0.9;
    camera.position.y += lean.y * -0.35;
    camera.lookAt(look.lerpVectors(from.look, to.look, p));

    spots.forEach(([x, z], i) => {
      const room = Math.max(x < -TOWER ? 1.9 : 0.01, cable(x) - DECK);
      const still = smooth(x, -9, -5);
      const tall = room * mix(0.1 + 0.9 * voice(x, t), 1, still);
      const thick = mix(0.12, 0.028, still);
      at.makeScale(thick, tall, thick).setPosition(x, DECK + mix(tall, room, still) / 2, z);
      hangers.setMatrixAt(i, at);
    });
    hangers.instanceMatrix.needsUpdate = true;

    const start = -8;
    for (const tile of tiles) {
      const along = (((tile.gap + t * 0.75) % road) + road) % road;
      const x = start + along;
      tile.mesh.position.set(x, DECK + 1.05 + Math.sin(t * 1.1 + tile.gap) * 0.05, 2);
      tile.material.opacity = smooth(x, start + 0.4, start + 2.4) * (1 - smooth(x, start + road - 3, start + road - 0.6));
      tile.mesh.visible = tile.material.opacity > 0.01;
    }
    waterLook.time.value = t;
    renderer.render(scene, camera);
  }

  let frame = 0;
  let last = 0;
  let time = 6;
  let slow = 0;
  let seen = true;
  let lost = false;
  function loop(now: number) {
    frame = 0;
    if (!seen || document.hidden || lost) return;
    const ms = last ? now - last : 16;
    last = now;
    const dt = Math.min(ms / 1000, 0.05);
    if (!calm.matches) time += dt;
    draw(dt, time);
    // Less sharp is better than slow. It never goes back up, so it cannot flicker.
    slow = ms > 24 && ms < 250 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 30 && ratio > 0.8) {
      ratio *= 0.8;
      slow = 0;
      fit();
    }
    if (!calm.matches) frame = requestAnimationFrame(loop);
  }
  const wake = () => {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(loop);
  };

  const sizes = new ResizeObserver(() => {
    fit();
    wake();
  });
  sizes.observe(canvas);
  const views = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
  });
  views.observe(canvas);
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch" || calm.matches) return;
    lean.tx = (e.clientX / innerWidth) * 2 - 1;
    lean.ty = (e.clientY / innerHeight) * 2 - 1;
  };
  const lose = (e: Event) => {
    e.preventDefault();
    lost = true;
    canvas.dataset.lost = "";
  };
  const repaint = () => {
    paint();
    draw(0, time);
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  calm.addEventListener("change", wake);
  canvas.addEventListener("webglcontextlost", lose);
  const stopTheme = onThemeChange(repaint);
  draw(0, time);
  onReady();
  wake();

  return () => {
    lost = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
    views.disconnect();
    stopTheme();
    removeEventListener("pointermove", move);
    removeEventListener("scroll", wake);
    document.removeEventListener("visibilitychange", wake);
    calm.removeEventListener("change", wake);
    canvas.removeEventListener("webglcontextlost", lose);
    scene.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    tiles.forEach((tile) => tile.material.map?.dispose());
    renderer.dispose();
  };
}
