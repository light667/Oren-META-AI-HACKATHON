/**
 * Oren en 3D : le petit agent en céramique blanche, construit entièrement
 * en code avec three.js (aucune image, aucun modèle à télécharger).
 *
 * Chargé à la demande par oren-robot.tsx. La tête reprend le logo :
 * antenne, cadre turquoise, écran noir, deux yeux et un sourire.
 *
 * Trois états de caméra suivent le défilement (0 = accueil, 1 = gros plan
 * sur la tête, 2 = promesses : l'écran affiche un guillemet).
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FOV, QUOTE_FROM, cameraPose, clamp, easeToward } from "./robot-math";

export type OrenScene = {
  /** Progression du défilement, 0..2 (une unité par section). */
  setScroll(progress: number): void;
  /** Pointeur normalisé, -1..1 sur chaque axe. */
  setPointer(x: number, y: number): void;
  dispose(): void;
};

const SHELL = "#eeebe6";
const SHELL_LIGHT = "#f8f6f2";
const JOINT = "#1b1b1f";
const DEEP = "#0f0f12";
const PEDESTAL = "#2a2928";
const RING_STOPS: [number, string][] = [
  [0, "#5eead4"],
  [0.18, "#2dd4bf"],
  [0.34, "#14b8a6"],
  [0.5, "#0d9488"],
  [0.66, "#14b8a6"],
  [0.82, "#2dd4bf"],
  [1, "#5eead4"],
];
const LEDS = ["#5eead4", "#2dd4bf", "#0d9488"];
const EYE_FILL = "#dafff9";
const EYE_GLOW = "#5eead4";

/** Générateur pseudo-aléatoire stable : le robot est le même à chaque visite. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function roundedRect(width: number, height: number, radius: number) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/** Cadre arrondi (anneau) extrudé, UV ramenés à 0..1 sur ses bords. */
function frameGeometry(
  outer: [number, number, number],
  inner: [number, number, number],
  depth: number,
  bevel: number,
) {
  const shape = roundedRect(...outer);
  const hole = roundedRect(...inner);
  shape.holes.push(new THREE.Path(hole.getPoints(24)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 24,
  });
  remapUv(geometry);
  return geometry;
}

function remapUv(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const w = box.max.x - box.min.x || 1;
  const h = box.max.y - box.min.y || 1;
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - box.min.x) / w;
    uv[i * 2 + 1] = (pos.getY(i) - box.min.y) / h;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

function ringTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createConicGradient(Math.PI * 1.1, size / 2, size / 2);
  RING_STOPS.forEach(([stop, color]) => gradient.addColorStop(stop, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Écran du visage : yeux, sourire, clignement, et guillemet en mode « promesses ». */
function createFace() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let quote = false;
  let mix = 1; // 0..1 : part du nouveau visage pendant le fondu
  let openness = 1; // 1 = yeux ouverts, 0.1 = clignement
  let nextBlink = 2.5 + Math.random() * 3;
  let blinkStart = -1;
  let dirty = true;

  function drawEyes(alpha: number) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = EYE_FILL;
    ctx.strokeStyle = EYE_FILL;
    ctx.shadowColor = EYE_GLOW;
    ctx.shadowBlur = 18;
    for (const [x, y] of [
      [196, 250],
      [316, 242],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 36, 46 * openness, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Le sourire d'Oren
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(256, 290, 72, Math.PI * 0.26, Math.PI * 0.74);
    ctx.stroke();
  }

  function drawQuote(alpha: number) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = EYE_FILL;
    ctx.shadowColor = EYE_GLOW;
    ctx.shadowBlur = 18;
    ctx.font = "bold 520px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.fillText("“", 256, 470);
  }

  function draw() {
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, size, size);
    if (quote) {
      if (mix < 1) drawEyes(1 - mix);
      drawQuote(mix);
    } else {
      if (mix < 1) drawQuote(1 - mix);
      drawEyes(mix);
    }
    texture.needsUpdate = true;
  }

  return {
    texture,
    setQuote(next: boolean) {
      if (next === quote) return;
      quote = next;
      mix = 1 - mix;
      dirty = true;
    },
    update(time: number) {
      if (mix < 1) {
        mix = Math.min(1, mix + 0.05);
        dirty = true;
      }
      if (!quote) {
        if (blinkStart < 0 && time > nextBlink) blinkStart = time;
        if (blinkStart >= 0) {
          const t = (time - blinkStart) / 0.18;
          openness = t >= 1 ? 1 : 1 - 0.9 * Math.sin(Math.PI * t);
          if (t >= 1) {
            blinkStart = -1;
            nextBlink = time + 2.5 + Math.random() * 3;
          }
          dirty = true;
        }
      }
      if (dirty) {
        draw();
        dirty = false;
      }
    },
  };
}

export function createOrenScene(canvas: HTMLCanvasElement, options: { reducedMotion: boolean }): OrenScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment(renderer);
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  // Intensité de l'environnement (propriété des matériaux en r160)
  const ENV_INTENSITY = 0.9;

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

  // Lumières
  scene.add(new THREE.HemisphereLight("#fff6ee", "#d9d2c8", 0.7));
  const key = new THREE.DirectionalLight("#fff3e6", 1.7);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 });
  scene.add(key);
  const rim = new THREE.DirectionalLight("#fff0e6", 1.2);
  rim.position.set(4, 2, -4);
  scene.add(rim);
  const fill = new THREE.PointLight("#ffb38a", 2.2, 6);
  fill.position.set(-3.2, 1.2, 0.6);
  scene.add(fill);

  // Matériaux
  const disposables: { dispose(): void }[] = [renderer, pmrem, envTarget];
  const material = <T extends THREE.Material>(m: T) => {
    disposables.push(m);
    if ("envMapIntensity" in m) (m as unknown as { envMapIntensity: number }).envMapIntensity = ENV_INTENSITY;
    return m;
  };
  const shell = material(
    new THREE.MeshPhysicalMaterial({ color: SHELL, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
  );
  const shellLight = material(
    new THREE.MeshPhysicalMaterial({ color: SHELL_LIGHT, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
  );
  const joint = material(new THREE.MeshStandardMaterial({ color: JOINT, roughness: 0.55, metalness: 0.3 }));
  const deep = material(new THREE.MeshStandardMaterial({ color: DEEP, roughness: 0.6, metalness: 0.2 }));
  const pedestalMat = material(new THREE.MeshStandardMaterial({ color: PEDESTAL, roughness: 0.9 }));
  const ringMap = ringTexture();
  disposables.push(ringMap);
  const ring = material(
    new THREE.MeshPhysicalMaterial({
      map: ringMap,
      emissive: "#ffffff",
      emissiveMap: ringMap,
      emissiveIntensity: 0.22,
      roughness: 0.5,
      clearcoat: 0.35,
    }),
  );
  const face = createFace();
  disposables.push(face.texture);
  const screen = material(
    new THREE.MeshPhysicalMaterial({
      color: "#050506",
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      emissive: "#ffffff",
      emissiveMap: face.texture,
      emissiveIntensity: 1.6,
    }),
  );

  const geometry = <T extends THREE.BufferGeometry>(g: T) => {
    disposables.push(g);
    return g;
  };
  function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
    const item = new THREE.Mesh(geometry(g), m);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    return item;
  }
  const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r);
  const ball = (r: number) => new THREE.SphereGeometry(r, 24, 16);

  // ---------------- Construction ----------------
  const robot = new THREE.Group();
  scene.add(robot);
  const body = new THREE.Group();
  robot.add(body);

  // Jambes et pieds
  for (const side of [-1, 1]) {
    body.add(mesh(ball(0.13), joint, side * 0.3, -0.6, 0));
    body.add(mesh(box(0.34, 0.5, 0.38, 0.1), shell, side * 0.3, -0.9, 0));
    body.add(mesh(ball(0.1), joint, side * 0.3, -1.2, 0));
    body.add(mesh(box(0.38, 0.16, 0.52, 0.06), shellLight, side * 0.3, -1.34, 0.06));
  }

  // Torse
  body.add(mesh(box(0.92, 0.22, 0.72, 0.08), deep, 0, -0.52, 0));
  body.add(mesh(box(1.22, 1.12, 0.92, 0.24), shell, 0, 0, 0));
  body.add(mesh(box(1.08, 0.16, 0.8, 0.07), shellLight, 0, 0.5, 0));
  LEDS.forEach((color, i) => {
    const led = material(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4 }));
    body.add(mesh(ball(0.045), led, -0.16 + i * 0.16, 0.22, 0.47));
  });
  // Bras
  const arms: { shoulder: THREE.Group; forearm: THREE.Group; side: number }[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.74, 0.32, 0);
    shoulder.rotation.z = side * 0.16;
    body.add(shoulder);
    shoulder.add(mesh(ball(0.16), joint));
    shoulder.add(mesh(box(0.28, 0.5, 0.32, 0.1), shell, 0, -0.32, 0));
    shoulder.add(mesh(ball(0.11), joint, 0, -0.62, 0));
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.62, 0);
    forearm.rotation.x = -0.35;
    shoulder.add(forearm);
    forearm.add(mesh(box(0.3, 0.42, 0.32, 0.1), shellLight, 0, -0.26, 0));
    forearm.add(mesh(box(0.1, 0.18, 0.12, 0.04), shellLight, -side * 0.17, -0.2, 0.06));
    arms.push({ shoulder, forearm, side });
  }

  // Cou et tête (pivot au cou, centre de la tête 0.78 au-dessus)
  body.add(mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.26, 20), joint, 0, 0.66, 0));
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);
  const H = 0.78;
  head.add(mesh(box(1.5, 1.42, 1.3, 0.2), shell, 0, H, 0));
  head.add(mesh(box(1.28, 1.14, 0.9, 0.14), deep, 0, H, -0.45));
  const random = seeded(7);
  for (let i = 0; i < 26; i++) {
    const onTop = i % 3 === 0;
    const len = 0.08 + random() * 0.22;
    const bar = onTop
      ? mesh(new THREE.BoxGeometry(len, 0.02, 0.03), joint, (random() - 0.5) * 1.0, H + 0.58, -0.3 - random() * 0.5)
      : mesh(new THREE.BoxGeometry(len, 0.03, 0.02), joint, (random() - 0.5) * 1.0, H + (random() - 0.5) * 0.9, -0.91);
    head.add(bar);
  }
  const ringMesh = mesh(frameGeometry([1.5, 1.44, 0.3], [1.08, 1.02, 0.2], 0.1, 0.03), ring, 0, H, 0.6);
  head.add(ringMesh);
  head.add(mesh(frameGeometry([1.08, 1.02, 0.2], [0.94, 0.88, 0.16], 0.06, 0), shellLight, 0, H, 0.62));
  const screenGeometry = new THREE.ShapeGeometry(roundedRect(0.94, 0.88, 0.16), 16);
  remapUv(screenGeometry);
  const screenMesh = mesh(screenGeometry, screen, 0, H, 0.66);
  screenMesh.castShadow = false;
  head.add(screenMesh);
  // Oreilles : deux petits écouteurs turquoise
  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 28), joint, side * 0.79, H, -0.05);
    ear.rotation.z = Math.PI / 2;
    head.add(ear);
    const cap = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 28), ring, side * 0.85, H, -0.05);
    cap.rotation.z = Math.PI / 2;
    head.add(cap);
  }
  // Antenne : le signe d'Oren
  head.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 12), joint, 0, H + 0.86, 0));
  head.add(mesh(ball(0.1), ring, 0, H + 1.07, 0));

  // Socle
  const pedestal = mesh(new THREE.BoxGeometry(1.7, 1.6, 1.7), pedestalMat, 0, -2.22, 0);
  pedestal.castShadow = false;
  scene.add(pedestal);

  // ---------------- Mouvement ----------------
  let target = 0;
  let scroll = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let width = 0;
  let height = 0;
  const clock = new THREE.Clock();
  let raf = 0;
  const lookAt = new THREE.Vector3();

  function resize() {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  function frame() {
    const time = clock.getElapsedTime();
    scroll = easeToward(scroll, target, 0.08, 0.0001);
    pointer.x = easeToward(pointer.x, pointer.tx, 0.06, 0.0001);
    pointer.y = easeToward(pointer.y, pointer.ty, 0.06, 0.0001);

    const pose = cameraPose(scroll, width < 900, width / Math.max(height, 1));
    camera.position.set(pose.cameraX + pointer.x * 0.25, pose.cameraY - pointer.y * 0.1, pose.cameraZ);
    lookAt.set(pose.cameraX, pose.lookY, 0);
    camera.lookAt(lookAt);

    const idle = options.reducedMotion ? 0 : 1;
    robot.rotation.y = pose.bodyYaw + pointer.x * 0.12;
    body.position.y = Math.sin(time * 1.4) * 0.02 * idle;
    head.rotation.set(
      pose.headPitch + pointer.y * 0.18 + Math.sin(time * 0.9) * 0.02 * idle,
      pose.headYaw + pointer.x * 0.45,
      pose.headRoll + Math.sin(time * 0.7) * 0.02 * idle,
    );
    for (const arm of arms) {
      arm.shoulder.rotation.x = Math.sin(time * 1.4 + arm.side) * 0.05 * idle;
      arm.forearm.rotation.x = -0.35 + Math.sin(time * 1.4 + arm.side) * 0.06 * idle;
    }

    face.setQuote(scroll > QUOTE_FROM);
    face.update(time);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);
  raf = requestAnimationFrame(frame);

  return {
    setScroll(progress) {
      target = clamp(progress, 0, 2);
    },
    setPointer(x, y) {
      if (options.reducedMotion) return;
      pointer.tx = clamp(x, -1, 1);
      pointer.ty = clamp(y, -1, 1);
    },
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      disposables.forEach((item) => item.dispose());
    },
  };
}
