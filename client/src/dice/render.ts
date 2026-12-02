import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { UP_VECTORS, type DieFace } from './faces';

const SIZE = 148;
const ROLL_MS = 2200;
const SETTLE_AT = 0.75;
const CAMERA = new THREE.Vector3(3, 2.7, 5).setLength(6.5);
export const TOWARD_CAMERA = CAMERA.clone().normalize();

const loader = new GLTFLoader();
const models = new Map<string, Promise<THREE.Object3D>>();

function loadModel(name: string) {
  let model = models.get(name);
  if (!model) {
    model = loader.loadAsync(`/dice-models/PolyhedralDice/${name}.gltf`).then((gltf) => gltf.scene.children[0]);
    model.catch(() => models.delete(name));
    models.set(name, model);
  }
  return model;
}

export function restingQuaternion(face: DieFace) {
  const up = UP_VECTORS[face.model]?.[face.value];
  if (!up) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...up).normalize(), TOWARD_CAMERA);
}

export function showDie(canvas: HTMLCanvasElement, face: DieFace) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return () => undefined;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.copy(CAMERA);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.8));
  const light = new THREE.DirectionalLight(0xffffff, 2.4);
  light.position.set(2, 5, 4);
  scene.add(light);

  let frame = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    renderer.dispose();
  };

  loadModel(face.model)
    .then((source) => {
      if (stopped) return;
      const model = source.clone(true);
      model.position.set(0, 0, 0);
      model.quaternion.identity();
      const bounds = new THREE.Box3().setFromObject(model);
      model.position.sub(bounds.getCenter(new THREE.Vector3()));
      const size = bounds.getSize(new THREE.Vector3());
      const pivot = new THREE.Group();
      pivot.scale.setScalar(2.2 / Math.max(size.x, size.y, size.z));
      pivot.add(model);
      scene.add(pivot);

      const end = restingQuaternion(face);
      const start = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, -0.8, 0.4));
      const spinAxis = new THREE.Vector3(1, 0.7, 0.4).normalize();
      const spin = new THREE.Quaternion();
      const spinningEnd = new THREE.Quaternion();
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      const started = performance.now();

      const animate = (now: number) => {
        if (stopped) return;
        const progress = reducedMotion ? 1 : Math.min((now - started) / ROLL_MS, 1);
        if (progress < SETTLE_AT) {
          const t = progress / SETTLE_AT;
          spin.setFromAxisAngle(spinAxis, Math.PI * 8 * t);
          pivot.quaternion.copy(start).multiply(spin);
          spinningEnd.copy(pivot.quaternion);
          pivot.position.y = Math.sin(t * Math.PI * 6) * 0.12 * (1 - t);
        } else {
          const t = (progress - SETTLE_AT) / (1 - SETTLE_AT);
          pivot.quaternion.copy(spinningEnd).slerp(end, 1 - (1 - t) * (1 - t));
          pivot.position.y = 0;
        }
        renderer.render(scene, camera);
        if (progress < 1) frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    })
    .catch(stop);

  return stop;
}
