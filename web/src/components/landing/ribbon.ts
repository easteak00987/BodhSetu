import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  DirectionalLight,
  FrontSide,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";

const LONG = 280;
const WIDE = 6;
const WORDS = "আজ আমরা Database Normalization নিয়ে আলোচনা করব।   এখন একটা example দেখি।   ";
const FONT = '640 150px "Anek Bangla Variable", "Noto Sans Bengali Variable", sans-serif';

const PATHS = {
  wide: { width: 2.05, z: 14, rise: 1.5, points: [[-13, -4.4, 0], [-7.5, -3.1, 2.2], [-2.6, -1.5, 2.4], [1.8, -1.2, 0], [6, -1, -2.4], [10, -0.35, -1.5], [15, 0.6, 1]] },
  tall: { width: 2, z: 17, rise: 0, points: [[-7, -1.9, 0], [-4, -1.3, 1.4], [-1.4, -0.4, 1.7], [0.8, -0.3, 0], [3, 0.2, -1.6], [5, 1.3, -1], [8, 2.2, 1]] },
};

/** One side is sound, the other is words. Drawn twice, so it passes behind and in front of the title. */
export async function startRibbon(
  behind: HTMLCanvasElement,
  before: HTMLCanvasElement,
  hero: HTMLElement,
  ready: () => void,
) {
  await document.fonts.load(FONT, "আজ Database");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layers = [behind, before].map((canvas, i) => {
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    // Small overlap, so no seam shows where the two halves meet.
    renderer.clippingPlanes = [new Plane(new Vector3(0, 0, i ? 1 : -1), 0.02)];
    return renderer;
  });

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 60);
  scene.add(new HemisphereLight("#ffffff", "#9aa6d8", 1.9));
  const sun = new DirectionalLight("#ffffff", 2.4);
  sun.position.set(-3, 7, 8);
  scene.add(sun);

  const geometry = new BufferGeometry();
  const count = (LONG + 1) * (WIDE + 1);
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  const uv = new Float32Array(count * 2);
  const index: number[] = [];
  for (let i = 0; i <= LONG; i++)
    for (let j = 0; j <= WIDE; j++) {
      uv.set([i / LONG, j / WIDE], (i * (WIDE + 1) + j) * 2);
      if (i === LONG || j === WIDE) continue;
      const a = i * (WIDE + 1) + j;
      const b = a + WIDE + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setIndex(index);

  const words = texture(drawWords);
  const sound = texture(drawSound);
  const materials = [
    new MeshStandardMaterial({ map: words, side: FrontSide, roughness: 0.55 }),
    new MeshStandardMaterial({ map: sound, side: BackSide, roughness: 0.5 }),
  ];
  for (const material of materials) {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  let path = PATHS.wide;
  let points: Vector3[] = [];
  let tangents: Vector3[] = [];
  let scroll = 0;
  let time = 0;
  const pointer = { x: 0, y: 0, nowX: 0, nowY: 0 };

  function resize() {
    const box = behind.getBoundingClientRect();
    path = box.width / box.height > 0.95 ? PATHS.wide : PATHS.tall;
    const curve = new CatmullRomCurve3(path.points.map((p) => new Vector3(...p)));
    points = curve.getSpacedPoints(LONG);
    tangents = points.map((_, i) => curve.getTangentAt(i / LONG));
    const repeat = curve.getLength() / path.width / (words.image.width / words.image.height);
    words.repeat.x = repeat;
    sound.repeat.x = curve.getLength() / path.width / 4;
    camera.aspect = box.width / box.height;
    camera.updateProjectionMatrix();
    for (const layer of layers) layer.setSize(box.width, box.height, false);
    draw();
  }

  const side = new Vector3();
  const depth = new Vector3();
  const spot = new Vector3();
  function draw() {
    const twist = 0.47 - scroll * 0.75; // scrolling turns the whole ribbon over to words
    for (let i = 0; i <= LONG; i++) {
      const u = i / LONG;
      const t = tangents[i];
      const turned = Math.min(1, Math.max(0, (u - twist) / 0.2 + 0.5));
      const angle =
        Math.PI * (turned * turned * (3 - 2 * turned)) + Math.PI +
        0.34 * Math.sin(u * 9 - time * 0.7) + pointer.nowY * 0.25 * Math.sin(u * 5);
      side.set(-t.y, t.x, 0).normalize();
      depth.crossVectors(t, side);
      const lift = 0.16 * Math.sin(u * 13 - time * 1.1);
      for (let j = 0; j <= WIDE; j++) {
        const across = (j / WIDE - 0.5) * path.width;
        spot
          .copy(points[i])
          .addScaledVector(side, Math.cos(angle) * across + lift)
          .addScaledVector(depth, Math.sin(angle) * across);
        position.setXYZ(i * (WIDE + 1) + j, spot.x, spot.y, spot.z);
      }
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    words.offset.x = -time * 0.018;
    sound.offset.x = -time * 0.05;
    camera.position.set(pointer.nowX * 0.7, pointer.nowY * -0.4 - scroll * path.rise, path.z - scroll * 4.5);
    camera.lookAt(0, -scroll * path.rise, 0);
    for (const layer of layers) layer.render(scene, camera);
  }

  let frame = 0;
  let last = 0;
  let seen = true;
  let paused = calm;
  function step(now: number) {
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) time += passed;
    const goal = calm ? 0 : Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - innerHeight)));
    scroll += (goal - scroll) * 0.12;
    pointer.nowX += (pointer.x - pointer.nowX) * 0.05;
    pointer.nowY += (pointer.y - pointer.nowY) * 0.05;
    draw();
    frame = seen && !calm ? requestAnimationFrame(step) : 0;
  }
  function move(e: PointerEvent) {
    if (e.pointerType === "touch" || paused) return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }

  const size = new ResizeObserver(resize);
  size.observe(behind);
  const view = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen && !frame && !calm) frame = requestAnimationFrame(step);
  });
  view.observe(behind);
  addEventListener("pointermove", move, { passive: true });
  resize();
  ready();

  return {
    pause: (value: boolean) => (paused = value),
    stop() {
      cancelAnimationFrame(frame);
      seen = false;
      size.disconnect();
      view.disconnect();
      removeEventListener("pointermove", move);
      geometry.dispose();
      for (const thing of [words, sound, ...materials, ...layers]) thing.dispose();
    },
  };
}

function texture(paint: (pen: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.height = 256;
  paint(canvas.getContext("2d")!);
  const map = new CanvasTexture(canvas);
  map.wrapS = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function drawWords(pen: CanvasRenderingContext2D) {
  pen.font = FONT;
  pen.canvas.width = Math.ceil(pen.measureText(WORDS).width);
  pen.fillStyle = "#1f3fe0";
  pen.fillRect(0, 0, pen.canvas.width, 256);
  pen.fillStyle = "#ffffff";
  pen.font = FONT;
  pen.textBaseline = "alphabetic";
  pen.fillText(WORDS, 0, 172);
}

function drawSound(pen: CanvasRenderingContext2D) {
  pen.canvas.width = 1024;
  pen.fillStyle = "#ff6a3d";
  pen.fillRect(0, 0, 1024, 256);
  pen.fillStyle = "#170a05";
  for (let i = 0; i < 40; i++) {
    const quiet = i % 20 > 15;
    const tall = quiet ? 8 : 24 + 150 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
    pen.beginPath();
    pen.roundRect(i * 25.6 + 7, 128 - tall / 2, 11, tall, 5.5);
    pen.fill();
  }
}
