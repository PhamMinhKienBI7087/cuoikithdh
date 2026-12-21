import * as THREE from 'three';
import { woodTex, bgTex } from './util.js';

// a common lab-bench scene
export function makeStage(env, { radius = 3.2, bg } = {}) {
  const scene = new THREE.Scene();
  scene.background = bgTex(...(bg || []));
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  const hemi = new THREE.HemisphereLight(0xf3f7ff, 0x8a7a60, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(2.2, 4, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; sc.left = -2.2; sc.right = 2.2; sc.top = 2.2; sc.bottom = -2.2; sc.near = 0.5; sc.far = 10;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.6); fill.position.set(-3, 2, -1.5); scene.add(fill);
  const table = new THREE.Mesh(new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.7, metalness: 0 }));
  table.receiveShadow = true; scene.add(table);
  return scene;
}

export function shadowAll(obj, cast = true, receive = true) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
}
