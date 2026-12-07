import { Canvas, type CanvasProps, useFrame, useThree } from "@react-three/fiber";
import { type CSSProperties, type ReactNode, useCallback, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

import { holdLayerFrame, useAssetResolver, useLayer } from "@uberscene/kit";

export type ThreeSceneProps = Omit<CanvasProps, "frameloop">;

const FILL: CSSProperties = { position: "absolute", inset: 0 };

/**
 * A React Three Fiber canvas on the video's clock. It never draws on its own: every frame the player shows (or the
 * export captures) advances the scene to the layer's time, so `state.clock.elapsedTime` in `useFrame` is seconds
 * since the layer started, scrubbing backwards works, and two renders of a frame are the same picture.
 *
 * It fills its Layer unless `style` says otherwise, and keeps its drawing buffer so the export can capture it.
 */
export function ThreeScene({ children, gl, style, ...rest }: ThreeSceneProps) {
  // A renderer or a factory is the caller's own; options get a kept drawing buffer unless they say otherwise.
  const options = (
    typeof gl === "function" || isRenderer(gl) ? gl : { preserveDrawingBuffer: true, ...(gl as object | undefined) }
  ) as NonNullable<CanvasProps["gl"]>;
  // The renderer is created after mount; until the clock has drawn the first frame, an export must not capture.
  const ready = useRef<(() => void) | null>(null);
  ready.current ??= holdLayerFrame();
  const drawn = useCallback(() => ready.current?.(), []);
  useLayoutEffect(() => drawn, [drawn]);
  return (
    <Canvas {...rest} frameloop="never" gl={options} style={{ ...FILL, ...style }}>
      {children}
      {/* Last, so the children's useFrame subscriptions exist before the first advance. */}
      <VideoClock onDrawn={drawn} />
    </Canvas>
  );
}

function VideoClock({ onDrawn }: { readonly onDrawn: () => void }) {
  const { elapsed } = useLayer();
  const advance = useThree((s) => s.advance);
  useLayoutEffect(() => {
    advance(elapsed, true);
    onDrawn();
  }, [advance, elapsed, onDrawn]);
  return null;
}

function isRenderer(gl: unknown): boolean {
  return (
    typeof gl === "object" && gl !== null && "render" in gl && typeof (gl as { render: unknown }).render === "function"
  );
}

/** What `setup` gets once, when the scene is created. */
export interface ThreeSetup {
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  readonly renderer: THREE.WebGLRenderer;
  /** The three.js namespace, so pasted code that writes `THREE.Mesh` runs as it is. */
  readonly THREE: typeof THREE;
  /** The canvas size in composition pixels. */
  readonly width: number;
  readonly height: number;
}

/** What `setup` gets beyond the scene: the manifest's media, and a way to draw again after a late load. */
export interface ThreeSetupMedia {
  /**
   * An image of the manifest (`"asset:portrait"`) as a texture, in sRGB. It is returned at once and filled in when
   * the file is read; the scene is drawn again then, and an export waits for it.
   */
  readonly texture: (ref: string) => THREE.Texture;
  /**
   * The URL of an asset of the manifest, for a loader of your own (a glTF model). Pass the promise of your load to
   * `hold` so an export waits for it too.
   */
  readonly asset: (ref: string) => Promise<string>;
  /** Keeps an export from capturing until the promise settles, then draws the scene again. Returns the promise. */
  readonly hold: <T>(loading: Promise<T>) => Promise<T>;
  /** A glTF model of the manifest (`"asset:capsule.glb"`), read and held: its `scene` is ready to add. */
  readonly model: (ref: string) => Promise<GLTF>;
  /**
   * An HDR picture of the manifest (`"asset:studio.hdr"`) as an environment map, read and held: assign it to
   * `scene.environment` to light the scene by it and reflect it.
   */
  readonly environment: (ref: string) => Promise<THREE.Texture>;
}

/** What `update` gets on every frame. */
export interface ThreeFrame extends ThreeSetup {
  /** Seconds since the layer started. */
  readonly time: number;
  /** 0..1 through the layer. */
  readonly t: number;
  /** The layer's length in seconds. */
  readonly duration: number;
  /** Seconds since the previous frame drawn; negative after a scrub back. Prefer `time`. */
  readonly delta: number;
}

export type ThreeUpdate = (frame: ThreeFrame) => void;
/** Return an update function, or `{ update, dispose }`; objects `setup` added to the scene are removed after it. */
// biome-ignore lint/suspicious/noConfusingVoidType: a setup may return nothing; `void` lets one without a return statement type-check.
type ThreeSetupResult = ThreeUpdate | { update?: ThreeUpdate; dispose?: () => void } | void;
export type ThreeSetupFn = (setup: ThreeSetup & ThreeSetupMedia) => ThreeSetupResult;

export interface ThreeCamera {
  readonly position?: readonly [number, number, number];
  readonly lookAt?: readonly [number, number, number];
  readonly fov?: number;
  readonly near?: number;
  readonly far?: number;
  readonly zoom?: number;
  readonly orthographic?: boolean;
}

/** What draws `<Three>`: the tag's props, resolved, and its React Three Fiber children. */
export function ThreeLayer(props: {
  readonly setup?: unknown;
  readonly camera?: unknown;
  readonly background?: unknown;
  readonly children?: ReactNode;
}) {
  const camera = (props.camera ?? {}) as ThreeCamera;
  return (
    // The camera type is fixed when the canvas is made, so switching it makes a new one.
    <ThreeScene key={camera.orthographic ? "ortho" : "persp"} orthographic={camera.orthographic === true}>
      <CameraRig {...camera} />
      {typeof props.background === "string" ? <color attach="background" args={[props.background]} /> : null}
      {typeof props.setup === "function" ? <Setup setup={props.setup as ThreeSetupFn} /> : null}
      {props.children}
    </ThreeScene>
  );
}

/** The literal camera props, applied on every change, so the inspector can move the camera. */
function CameraRig({ position, lookAt, fov, near, far, zoom }: ThreeCamera) {
  const camera = useThree((s) => s.camera);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the tuples are compared by value, so a new array with the same numbers does not re-apply the camera.
  useLayoutEffect(() => {
    if (position) camera.position.set(...position);
    if (camera instanceof THREE.PerspectiveCamera && fov !== undefined) camera.fov = fov;
    if (near !== undefined) (camera as THREE.PerspectiveCamera).near = near;
    if (far !== undefined) (camera as THREE.PerspectiveCamera).far = far;
    if (zoom !== undefined) (camera as THREE.PerspectiveCamera).zoom = zoom;
    if (lookAt) camera.lookAt(...lookAt);
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
  }, [camera, position?.join(), lookAt?.join(), fov, near, far, zoom]);
  return null;
}

/** Runs plain three.js: `setup` once per scene, its `update` on every frame the video shows. */
function Setup({ setup }: { readonly setup: ThreeSetupFn }) {
  const { scene, camera, gl, size, advance } = useThree();
  const clock = useLayer();
  const resolve = useAssetResolver();
  const update = useRef<ThreeUpdate | null>(null);
  const layer = useRef(clock);
  layer.current = clock;
  // biome-ignore lint/correctness/useExhaustiveDependencies: setup runs once per scene; a resize must not rebuild what it added.
  useLayoutEffect(() => {
    const before = new Set(scene.children);
    let live = true;
    const holds = new Set<() => void>();
    const hold = <T,>(loading: Promise<T>): Promise<T> => {
      const release = holdLayerFrame();
      holds.add(release);
      const done = () => {
        // Draw the frame the layer is on with what has loaded, before an export is let through to capture it.
        if (live) advance(layer.current.elapsed, true);
        holds.delete(release);
        release();
      };
      loading.then(done, done);
      return loading;
    };
    const asset = (ref: string): Promise<string> =>
      resolve(ref).then((url) => {
        if (url === null) throw new Error(`<Three>: "${ref}" has no file to load`);
        return url;
      });
    const texture = (ref: string): THREE.Texture => {
      const made = new THREE.Texture();
      made.colorSpace = THREE.SRGBColorSpace;
      void hold(
        asset(ref).then(
          (url) =>
            new Promise<void>((loaded, failed) => {
              const image = new Image();
              image.onload = () => {
                made.image = image;
                made.needsUpdate = true;
                loaded();
              };
              image.onerror = () => failed(new Error(`<Three>: could not read the image "${ref}"`));
              image.src = url;
            }),
        ),
      ).catch((error: unknown) => console.error(error));
      return made;
    };
    const model = (ref: string): Promise<GLTF> => hold(asset(ref).then((url) => new GLTFLoader().loadAsync(url)));
    const environment = (ref: string): Promise<THREE.Texture> =>
      hold(
        asset(ref)
          .then((url) => new HDRLoader().loadAsync(url))
          .then((picture) => {
            const maker = new THREE.PMREMGenerator(gl);
            const map = maker.fromEquirectangular(picture).texture;
            picture.dispose();
            maker.dispose();
            return map;
          }),
      );
    const result = setup({
      scene,
      camera,
      renderer: gl,
      THREE,
      width: size.width,
      height: size.height,
      texture,
      asset,
      hold,
      model,
      environment,
    });
    update.current = typeof result === "function" ? result : (result?.update ?? null);
    const dispose = typeof result === "object" && result ? result.dispose : undefined;
    return () => {
      live = false;
      for (const release of holds) release();
      holds.clear();
      update.current = null;
      dispose?.();
      for (const child of [...scene.children])
        if (!before.has(child)) {
          scene.remove(child);
          disposeTree(child);
        }
    };
  }, [setup, scene, camera, gl, advance, resolve]);
  useFrame((state, delta) => {
    const { t, duration } = layer.current;
    update.current?.({
      scene: state.scene,
      camera: state.camera,
      renderer: state.gl,
      THREE,
      width: state.size.width,
      height: state.size.height,
      time: state.clock.elapsedTime,
      t,
      duration,
      delta,
    });
  });
  return null;
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) m.dispose();
  });
}
