import * as THREE from 'three';
import type { ArenaId } from './units';

export function lightRig(scene: THREE.Scene, shadows = true) {
  const sky = new THREE.HemisphereLight(0xe0f2ff, 0xbcafe9, 1.84);
  const sun = new THREE.DirectionalLight(0xffefd6, 2.81);
  sun.position.set(11, 17, 8);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.00034;
  sun.shadow.normalBias = .009;
  const rim = new THREE.DirectionalLight(0xfff3c6, 1.28);
  rim.position.set(-5, 5, -9);
  scene.add(sun, sky, rim, sun.target);

  return {
    resize(width: number) {
      const camera = sun.shadow.camera;
      camera.left = camera.bottom = -width;
      camera.right = camera.top = width;
      camera.far = 68;
      camera.updateProjectionMatrix();
      sun.shadow.normalBias = width > 10 ? .024 : .008;
    },
    setMood(arena: ArenaId) {
      switch (arena) {
        case 'desert':
          sky.color.setHex(0xffdfad); sky.groundColor.setHex(0xc98b4e); sky.intensity = 1.7;
          sun.color.setHex(0xffd28a); sun.intensity = 3.1; sun.position.set(15, 13, 6);
          rim.color.setHex(0xffa459); rim.intensity = 1.3;
          break;
        case 'snow':
          sky.color.setHex(0xd4eeff); sky.groundColor.setHex(0x88a8cc); sky.intensity = 2.0;
          sun.color.setHex(0xeaf6ff); sun.intensity = 2.4; sun.position.set(9, 16, 10);
          rim.color.setHex(0x9ed8ff); rim.intensity = 1.35;
          break;
        case 'volcano':
          sky.color.setHex(0x70342e); sky.groundColor.setHex(0xb83814); sky.intensity = 1.65;
          sun.color.setHex(0xff8e47); sun.intensity = 2.65; sun.position.set(10, 14, 9);
          rim.color.setHex(0xff5a1f); rim.intensity = 1.85;
          break;
        case 'trench':
          sky.color.setHex(0xb6c6cf); sky.groundColor.setHex(0x5e584e); sky.intensity = 1.75;
          sun.color.setHex(0xdee6e8); sun.intensity = 2.15; sun.position.set(8, 16, 7);
          rim.color.setHex(0xb3c2cc); rim.intensity = 1.05;
          break;
        case 'fortress':
          sky.color.setHex(0xd8ecff); sky.groundColor.setHex(0x9a949e); sky.intensity = 1.8;
          sun.color.setHex(0xfff0d2); sun.intensity = 2.75; sun.position.set(12, 18, 9);
          rim.color.setHex(0xffdfa8); rim.intensity = 1.3;
          break;
        default:
          sky.color.setHex(0xe0f2ff); sky.groundColor.setHex(0xbcafe9); sky.intensity = 1.84;
          sun.color.setHex(0xffefd6); sun.intensity = 2.81; sun.position.set(11, 17, 8);
          rim.color.setHex(0xfff3c6); rim.intensity = 1.28;
          break;
      }
    },
  };
}