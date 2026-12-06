// The room the film lives in: a dark studio, a wooden desk under one warm lamp, a cutting mat, NASA prints lying on
// it, and a desk model of the Gemini capsule on a brass stand. Everything is lit by the scene's own light, so a
// print has a sheen where the lamp falls on it and a shadow where its curled edge lifts off the wood.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { aim, type Shot } from "./lens";

type Setup = Parameters<ThreeSetupFunction>[0];
// biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
type Three = any;

/** A print on the desk: its picture, where its middle is, its width, how far it is turned, and its toning. */
export interface Print {
  readonly asset: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  /** Height over width of the paper. */
  readonly aspect: number;
  /** Turned on the desk, in radians. */
  readonly turn: number;
  /** How brown the print has gone: 0 is as shot, 1 is full sepia. */
  readonly sepia: number;
  /** Which print lies on which: higher is on top. */
  readonly layer: number;
  /** How far the picture is enlarged before it is cropped to the paper; 1 by default. */
  readonly zoom?: number;
  /** The point of the picture that sits at the paper's middle, as fractions of the picture; its own middle by default. */
  readonly centre?: readonly [number, number];
  /** What its subject stands against, for cutting it out: a light sky by default. */
  readonly sky?: "dark";
  /** A hole cut through the cut-out: its corners, as fractions of the paper from its top left. */
  readonly hole?: readonly (readonly [number, number])[];
}

export const PRINTS = {
  helmet: { asset: "asset:helmet", x: 0.0, z: 0.12, width: 0.24, aspect: 1.25, turn: -0.06, sepia: 0.55, layer: 5 },
  recovery: { asset: "asset:recovery", x: -0.27, z: -0.1, width: 0.27, aspect: 1, turn: 0.21, sepia: 0.5, layer: 3 },
  trainer: {
    asset: "asset:llrv",
    x: 0.29,
    z: 0.33,
    width: 0.3,
    aspect: 0.72,
    turn: -0.3,
    sepia: 0.4,
    layer: 4,
    zoom: 2.3,
  },
  control: { asset: "asset:control", x: -0.3, z: 0.4, width: 0.3, aspect: 0.72, turn: 0.1, sepia: 0.15, layer: 2 },
  after: { asset: "asset:inlm", x: -0.02, z: -0.36, width: 0.24, aspect: 1.02, turn: 0.38, sepia: 0.1, layer: 1 },
  fullmoon: {
    asset: "asset:fullmoon",
    x: 0.21,
    z: -0.75,
    width: 0.26,
    aspect: 1,
    turn: 0.07,
    sepia: 0.6,
    layer: 1,
    zoom: 1.2,
    centre: [0.48, 0.5],
    sky: "dark",
  },
  eagle: {
    asset: "asset:eagle",
    x: 0.4,
    z: -0.42,
    width: 0.26,
    aspect: 1,
    turn: -0.1,
    sepia: 0.6,
    layer: 2,
    sky: "dark",
    hole: [
      [0.43, 0.3],
      [0.52, 0.27],
      [0.53, 0.37],
      [0.45, 0.4],
    ],
  },
} as const satisfies Record<string, Print>;

/** Where the model's stand is on the desk, and how high the capsule's middle sits. */
export const MODEL = { x: 0.2, z: -0.1, height: 0.23, tall: 0.2 } as const;

const PAPER = "#ebe5d6";
/** How strongly the studio's map lights the desk. */
const STUDIO = 0.12;
/** The lamp's and the red light's strength at the desk. */
export const LIGHT = { key: 34, rim: 2.2, fill: 0.18 } as const;
/** Where on the desk the lamp points. */
export const LAMP_AT = [0.1, 0, 0.02] as const;
/** Where the red light sits from what it lights: behind, to the right and below. */
export const RIM_FROM = [0.25, -0.13, -0.35] as const;

/**
 * What is not sky in a picture taken against black: every lit dot, closed up into one solid shape (`subject`), and
 * that shape grown by the width of paper a pair of scissors leaves round it (`edge`). 1 is inside.
 */
function againstBlack(picture: ImageData): { subject: Uint8Array; edge: Uint8Array } {
  const [w, h] = [picture.width, picture.height];
  const boards = [0, 1].map(() => {
    const board = document.createElement("canvas");
    board.width = w;
    board.height = h;
    const pen = board.getContext("2d", { willReadFrequently: true });
    if (!pen) throw new Error("no 2d canvas");
    return { board, pen };
  });
  const [first, second] = boards as [(typeof boards)[0], (typeof boards)[0]];
  /** A shape blurred by `soft` pixels, then kept where it is still over `level`: grown when low, shrunk when high. */
  const spread = (shape: Uint8Array, soft: number, level: number): Uint8Array => {
    const dots = first.pen.createImageData(w, h);
    for (let i = 0; i < shape.length; i++) dots.data[i * 4 + 3] = shape[i] ? 255 : 0;
    first.pen.putImageData(dots, 0, 0);
    second.pen.clearRect(0, 0, w, h);
    second.pen.filter = `blur(${soft}px)`;
    second.pen.drawImage(first.board, 0, 0);
    second.pen.filter = "none";
    const read = second.pen.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(shape.length);
    for (let i = 0; i < out.length; i++) out[i] = (read[i * 4 + 3] ?? 0) > level * 255 ? 1 : 0;
    return out;
  };
  const dots = picture.data;
  const lit = new Uint8Array(w * h);
  for (let i = 0; i < lit.length; i++) {
    const level = (dots[i * 4] ?? 0) * 0.3 + (dots[i * 4 + 1] ?? 0) * 0.59 + (dots[i * 4 + 2] ?? 0) * 0.11;
    lit[i] = level > 14 ? 1 : 0;
  }
  // Grown, the lit parts join into one closed outline. What the sky cannot reach from the picture's edge without
  // crossing that outline is the subject, its unlit side too. Shrunk again, the outline is back where it was.
  const closed = spread(lit, 14, 0.1);
  const sky = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let [head, tail] = [0, 0];
  const reach = (i: number) => {
    if (sky[i] || closed[i]) return;
    sky[i] = 1;
    queue[tail++] = i;
  };
  for (let x = 0; x < w; x++) {
    reach(x);
    reach((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    reach(y * w);
    reach(y * w + w - 1);
  }
  while (head < tail) {
    const i = queue[head++] ?? 0;
    const x = i % w;
    if (x > 0) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i >= w) reach(i - w);
    if (i < (h - 1) * w) reach(i + w);
  }
  const filled = new Uint8Array(w * h);
  for (let i = 0; i < filled.length; i++) filled[i] = sky[i] ? 0 : 1;
  const subject = spread(filled, 14, 0.84);
  return { subject, edge: spread(subject, 5, 0.12) };
}

/**
 * A photograph as a paper print: a white border, the picture toned, a faint paper tooth. `"cut"` is only the
 * picture's subject, on nothing (a craft cut out of its sky); `"emptied"` is the print with that painted out.
 * Against a light sky the subject is what is dark; against black (`sky: "dark"`) it is cut with a rim of paper.
 */
export async function printPicture(
  { asset }: Setup,
  THREE: Three,
  print: Print,
  how: "print" | "cut" | "emptied" = "print",
): Promise<Three> {
  const image = await asset(print.asset).then(
    (url) =>
      new Promise<HTMLImageElement>((loaded, failed) => {
        const made = new Image();
        made.onload = () => loaded(made);
        made.onerror = () => failed(new Error(`could not read ${print.asset}`));
        made.src = url;
      }),
  );
  const width = 1024;
  const height = Math.round(width * print.aspect);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  if (how !== "cut") {
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, width, height);
  }
  // The picture fills the paper inside its border, cropped about its middle.
  const border = Math.round(width * 0.055);
  const [w, h] = [width - border * 2, height - border * 2];
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * (print.zoom ?? 1);
  const [sw, sh] = [w / scale, h / scale];
  const [cu, cv] = print.centre ?? [0.5, 0.5];
  const [sx, sy] = [image.naturalWidth * cu - sw / 2, image.naturalHeight * cv - sh / 2];
  pen.filter = `grayscale(${print.sepia}) sepia(${print.sepia}) contrast(1.08) brightness(0.96)`;
  pen.drawImage(image, sx, sy, sw, sh, border, border, w, h);
  pen.filter = "none";
  if (how !== "print" && print.sky === "dark") {
    const picture = pen.getImageData(border, border, w, h);
    const dots = picture.data;
    const { subject, edge } = againstBlack(picture);
    const paper = [235, 229, 214];
    for (let i = 0; i < subject.length; i++) {
      if (how === "emptied") {
        // Where it was cut from, the desk shows through the print.
        if (edge[i]) dots[i * 4 + 3] = 0;
      } else if (!subject[i]) {
        for (let c = 0; c < 3; c++) dots[i * 4 + c] = paper[c] ?? 0;
        dots[i * 4 + 3] = edge[i] ? 255 : 0;
      }
    }
    pen.putImageData(picture, border, border);
    if (how === "cut" && print.hole) {
      pen.globalCompositeOperation = "destination-out";
      pen.beginPath();
      for (const [u, v] of print.hole) pen.lineTo(u * width, v * height);
      pen.fill();
      pen.globalCompositeOperation = "source-over";
    }
  } else if (how !== "print") {
    const picture = pen.getImageData(border, border, w, h);
    const dots = picture.data;
    const light = (i: number) => ((dots[i] ?? 0) * 0.3 + (dots[i + 1] ?? 0) * 0.59 + (dots[i + 2] ?? 0) * 0.11) / 255;
    // The sky's colour: the average of what is light.
    const sky = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < dots.length; i += 4) {
      if (light(i) < 0.8) continue;
      sky[0] = (sky[0] ?? 0) + (dots[i] ?? 0);
      sky[1] = (sky[1] ?? 0) + (dots[i + 1] ?? 0);
      sky[2] = (sky[2] ?? 0) + (dots[i + 2] ?? 0);
      count++;
    }
    for (let i = 0; i < dots.length; i += 4) {
      const level = light(i);
      if (how === "cut") {
        dots[i + 3] = 255 * Math.min(1, Math.max(0, (0.74 - level) / 0.16));
      } else if (level < 0.8) {
        dots[i] = (sky[0] ?? 0) / count;
        dots[i + 1] = (sky[1] ?? 0) / count;
        dots[i + 2] = (sky[2] ?? 0) / count;
      }
    }
    pen.putImageData(picture, border, border);
  }
  // Tooth: a little noise over everything, so the paper is never a flat colour.
  const grain = pen.getImageData(0, 0, width, height);
  let seed = 11 + print.layer;
  for (let i = 0; i < grain.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const speck = ((seed / 2147483647) * 2 - 1) * 7;
    grain.data[i] = (grain.data[i] ?? 0) + speck;
    grain.data[i + 1] = (grain.data[i + 1] ?? 0) + speck;
    grain.data[i + 2] = (grain.data[i + 2] ?? 0) + speck;
  }
  if (how !== "cut") pen.putImageData(grain, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * A print's subject as a cut-out of its own, lying exactly on its print until it is lifted. `lift(true)` shows it and
 * leaves the print with the place it was cut from; where it then goes is the caller's.
 */
export function cutOut(
  setup: Setup,
  made: Room,
  name: keyof typeof PRINTS,
): { cut: Three; lift: (on: boolean) => void } {
  const { scene, THREE } = setup;
  const print: Print = PRINTS[name];
  const shape = new THREE.PlaneGeometry(print.width, print.width * print.aspect);
  shape.rotateX(-Math.PI / 2);
  const cut = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }),
  );
  cut.rotation.y = print.turn;
  cut.castShadow = true;
  cut.visible = false;
  scene.add(cut);
  let whole: Three = null;
  let emptied: Three = null;
  void setup.hold(printPicture(setup, THREE, print, "cut")).then((picture) => {
    cut.material.map = picture;
    cut.material.needsUpdate = true;
  });
  void setup.hold(printPicture(setup, THREE, print, "emptied")).then((picture) => {
    emptied = picture;
  });
  return {
    cut,
    lift: (on) => {
      const paper = made.papers[name];
      if (!whole && paper.material.map) whole = paper.material.map;
      if (whole && emptied) paper.material.map = on ? emptied : whole;
      cut.visible = on;
    },
  };
}

/** The sheet itself: a plane lying on the desk, its corners curled up a few millimetres. */
function sheet(THREE: Three, print: Print): Three {
  const height = print.width * print.aspect;
  const shape = new THREE.PlaneGeometry(print.width, height, 24, 24);
  shape.rotateX(-Math.PI / 2);
  const place = shape.attributes.position;
  for (let i = 0; i < place.count; i++) {
    const u = place.getX(i) / (print.width / 2);
    const v = place.getZ(i) / (height / 2);
    // A slow bow across the sheet, and corners that lift more than its edges.
    const curl = 0.0016 * u * u + 0.0045 * (u * v) ** 2 * (0.6 + 0.4 * Math.sin(print.layer * 2.1 + u * 2));
    place.setY(i, curl);
  }
  shape.computeVertexNormals();
  const mesh = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.42,
      metalness: 0,
      side: THREE.DoubleSide,
      alphaTest: 0.5,
    }),
  );
  mesh.position.set(print.x, 0.0012 + print.layer * 0.0011, print.z);
  mesh.rotation.y = print.turn;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The cutting mat: dark green, a printed grid, worn. */
function mat(THREE: Three): Three {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 1024;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  pen.fillStyle = "#0d2b25";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  for (let x = 32; x < canvas.width; x += 32) {
    pen.fillStyle = x % 160 === 32 ? "rgba(190,225,205,0.34)" : "rgba(190,225,205,0.1)";
    pen.fillRect(x, 32, x % 160 === 32 ? 2 : 1, canvas.height - 64);
  }
  for (let y = 32; y < canvas.height; y += 32) {
    pen.fillStyle = y % 160 === 32 ? "rgba(190,225,205,0.34)" : "rgba(190,225,205,0.1)";
    pen.fillRect(32, y, canvas.width - 64, y % 160 === 32 ? 2 : 1);
  }
  // Knife marks.
  let seed = 5;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  pen.strokeStyle = "rgba(10,30,24,0.5)";
  for (let i = 0; i < 90; i++) {
    const [x, y, a, l] = [random() * canvas.width, random() * canvas.height, random() * Math.PI, 20 + random() * 160];
    pen.lineWidth = 0.6 + random();
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    pen.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const shape = new THREE.BoxGeometry(1.05, 0.003, 0.7);
  const mesh = new THREE.Mesh(shape, [
    ...[0, 1].map(() => new THREE.MeshStandardMaterial({ color: "#16352d", roughness: 0.9 })),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82 }),
    ...[0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: "#16352d", roughness: 0.9 })),
  ]);
  mesh.position.set(0.02, 0.0015, 0.1);
  mesh.rotation.y = 0.04;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The desk: old wood, with its grain in the light. */
function desk({ texture }: Setup, THREE: Three): Three {
  const maps = ["asset:wood.jpg", "asset:wood-rough.jpg", "asset:wood-normal.jpg"].map((ref) => {
    const map = texture(ref);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2.2, 1.6);
    map.anisotropy = 8;
    return map;
  });
  const [colour, rough, normal] = maps;
  rough.colorSpace = THREE.NoColorSpace;
  normal.colorSpace = THREE.NoColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 3.2),
    new THREE.MeshStandardMaterial({ map: colour, roughnessMap: rough, normalMap: normal, color: "#9a8873" }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/** The capsule as a desk model: NASA's Gemini, a hand tall, tipped on a brass rod over a dark base. */
async function capsule({ model }: Setup, THREE: Three): Promise<{ stand: Three; craft: Three }> {
  const file = await model("asset:capsule.glb");
  const body = file.scene;
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  body.position.sub(middle);
  const craft = new THREE.Group();
  craft.add(body);
  craft.scale.setScalar(MODEL.tall / Math.max(size.x, size.y, size.z));
  body.traverse((part: Three) => {
    if (!part.isMesh) return;
    part.castShadow = true;
    part.receiveShadow = true;
    const skin = part.material;
    skin.envMapIntensity = 1;
    // The file's surfaces are all one dull plastic; give the painted metal a little of metal's shine.
    skin.metalness = 0.55;
    skin.roughness = 0.38;
  });
  craft.position.set(0, MODEL.height, 0);
  craft.rotation.set(0.35, 2.2, -0.5);

  const brass = new THREE.MeshStandardMaterial({ color: "#b8893a", metalness: 1, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: "#15110e", metalness: 0.2, roughness: 0.35 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.014, 64), dark);
  base.position.y = 0.007;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, MODEL.height - 0.03, 20), brass);
  rod.position.y = 0.014 + (MODEL.height - 0.03) / 2;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.01, 32), brass);
  collar.position.y = 0.019;
  for (const part of [base, rod, collar]) {
    part.castShadow = true;
    part.receiveShadow = true;
  }
  const stand = new THREE.Group();
  stand.add(base, rod, collar, craft);
  stand.position.set(MODEL.x, 0.003, MODEL.z);
  return { stand, craft };
}

/** Stars, far off and faint, all round and above. Unseen until their material's `opacity` is raised. */
export function stars(THREE: Three, seedFrom = 3): Three {
  const places: number[] = [];
  let seed = seedFrom;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 700; i++) {
    const [a, y] = [random() * Math.PI * 2, random() * 1.2 - 0.2];
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    places.push(Math.cos(a) * r * 40, y * 40, Math.sin(a) * r * 40);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  const look = new THREE.PointsMaterial({
    color: "#cfd8ff",
    size: 2.2,
    sizeAttenuation: false,
    fog: false,
    transparent: true,
    opacity: 0,
  });
  return new THREE.Points(shape, look);
}

export interface Room {
  /** The prints' sheets on the desk, by their names in `PRINTS`. */
  readonly papers: Record<string, Three>;
  /** The lamp over the desk, the red light behind the model, the cold fill; set their `intensity`. */
  readonly key: Three;
  readonly rim: Three;
  readonly fill: Three;
  /** How strongly the studio's map lights the scene; 1 is the desk's own level. */
  readonly studio: (level: number) => void;
  /** The model's stand and the capsule on it, once read; the capsule can be taken off (`scene.attach`). */
  readonly model: Promise<{ stand: Three; craft: Three }>;
  /** Sets the lights for this moment and aims the lens. */
  readonly frame: (shot: Shot, time: number) => void;
}

/** Builds the room into the scene. */
export function room(setup: Setup): Room {
  const { scene, camera, renderer, THREE, environment } = setup;
  camera.near = 0.02;
  camera.far = 60;
  camera.updateProjectionMatrix();
  scene.background = new THREE.Color("#020203");
  scene.fog = new THREE.FogExp2("#020203", 0.55);

  void environment("asset:studio.hdr").then((map) => {
    scene.environment = map;
  });
  scene.environmentIntensity = STUDIO;

  // The lamp: one warm, soft key from up and to the left, the only light that throws shadows.
  const key = new THREE.SpotLight("#ffdcb0", LIGHT.key, 0, 0.5, 1, 2);
  key.position.set(-0.75, 1.15, 0.5);
  key.target.position.set(...LAMP_AT);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.4;
  key.shadow.camera.far = 3;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.002;
  key.shadow.radius = 5;
  // A red edge on the model from behind, as a darkroom's safelight would give. It shines up from below the model's
  // middle in a narrow cone, so it colours the capsule and nothing of the desk.
  const rim = new THREE.SpotLight("#ff2a1a", LIGHT.rim, 1.6, 0.42, 0.6, 2);
  rim.position.set(MODEL.x + RIM_FROM[0], MODEL.height + RIM_FROM[1], MODEL.z + RIM_FROM[2]);
  rim.target.position.set(MODEL.x, MODEL.height, MODEL.z);
  // A cold breath from the right, so the shadow side is never dead black.
  const fill = new THREE.DirectionalLight("#7f9cc8", LIGHT.fill);
  fill.position.set(1.5, 0.8, 1);
  scene.add(key, key.target, rim, rim.target, fill);

  scene.add(desk(setup, THREE), mat(THREE));
  const papers: Record<string, Three> = {};
  for (const [name, print] of Object.entries(PRINTS)) {
    const paper = sheet(THREE, print);
    papers[name] = paper;
    scene.add(paper);
    void setup.hold(printPicture(setup, THREE, print)).then((picture) => {
      paper.material.map = picture;
      paper.material.needsUpdate = true;
    });
  }
  const made = capsule(setup, THREE);
  void made.then(({ stand }) => scene.add(stand));

  return {
    papers,
    key,
    rim,
    fill,
    studio: (level) => {
      scene.environmentIntensity = STUDIO * level;
    },
    model: made,
    frame: (shot, time) => {
      // The canvas can be configured again after setup; say it on every draw.
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMappingExposure = 1;
      aim(camera, THREE, shot, time);
    },
  };
}
