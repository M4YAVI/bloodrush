import * as THREE from 'three';

export type V3 = [number, number, number];
export type V2 = [number, number];
type Ring = [y: number, width: number, depth: number, dip?: number, z?: number, x?: number];
const up = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const paint = new THREE.Color();
const vector = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const rotation = new THREE.Euler();
const orientation = new THREE.Quaternion();
const origin: V3 = [0, 0, 0];
const ones: V3 = [1, 1, 1];

// Paint straight into one vertex buffer per moving part, not one draw call per rivet.
export class Forge {
  private positions: number[] = [];
  private colors: number[] = [];

  tri(c: number, a: V3, b: V3, d: V3) {
    this.positions.push(...a, ...b, ...d);
    paint.setHex(c);
    for (let i = 0; i < 3; i++) this.colors.push(paint.r, paint.g, paint.b);
  }

  quad(c: number, a: V3, b: V3, d: V3, e: V3) {
    this.tri(c, a, b, d);
    this.tri(c, a, d, e);
  }

  geometry(geo: THREE.BufferGeometry, c: number, p: V3 = origin, r: V3 | THREE.Quaternion = origin, s: V3 = ones) {
    const q = r instanceof THREE.Quaternion ? r : orientation.setFromEuler(rotation.set(...r));
    matrix.compose(new THREE.Vector3(...p), q, new THREE.Vector3(...s));
    const v = geo.getAttribute('position');
    paint.setHex(c);
    const idx = geo.index;
    const n = idx ? idx.count : v.count;
    for (let i = 0; i < n; i++) {
      vector.fromBufferAttribute(v, idx ? idx.getX(i) : i).applyMatrix4(matrix);
      this.positions.push(vector.x, vector.y, vector.z);
      this.colors.push(paint.r, paint.g, paint.b);
    }
    geo.dispose();
  }

  box(c: number, p: V3, size: V3, r?: V3) {
    this.geometry(new THREE.BoxGeometry(...size), c, p, r);
  }

  gem(c: number, p: V3, s: V3, r?: V3, detail = 0) {
    this.geometry(new THREE.IcosahedronGeometry(1, detail), c, p, r, s);
  }

  oval(c: number, p: V3, s: V3, r?: V3, n = 8) {
    this.geometry(new THREE.SphereGeometry(1, n, n / 2), c, p, r, s);
  }

  rod(c: number, a: V3, b: V3, base: number, end = base, sides = 7) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const geo = new THREE.CylinderGeometry(end, base, d.length(), sides);
    const q = orientation.setFromUnitVectors(up, d.normalize());
    this.geometry(geo, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q);
  }

  path(c: number, line: V3[], radius: number, sides = 6) {
    for (let i = 1; i < line.length; i++) this.rod(c, line[i - 1], line[i], radius, radius, sides);
  }

  hoop(c: number, p: V3, radius: number, width: number, s: V3 = ones, r?: V3, n = 10) {
    this.geometry(new THREE.TorusGeometry(radius, width, 5, n), c, p, r, s);
  }

  // Stack elliptical sections. The dip at the front gives armor its chevron profile.
  rings(color: number | number[], sections: Ring[], n = 8, angle = 0) {
    let prev: V3[] = [];
    sections.forEach(([y, w, d, dip = 0, z = 0, x = 0], k) => {
      const c = typeof color === 'number' ? color : color[Math.max(0, k - 1) % color.length];
      const pts: V3[] = [];
      for (let i = 0; i < n; i++) {
        const a = angle + i * TAU / n;
        const v = Math.cos(a);
        pts.push([x + Math.sin(a) * w, y - dip * Math.max(0, v) ** 3, z + d * v]);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (prev.length) this.quad(c, prev[i], prev[j], pts[j], pts[i]);
        else this.tri(c, [x, y, z], pts[j], pts[i]);
        if (k === sections.length - 1) this.tri(c, [x, y, z], pts[i], pts[j]);
      }
      prev = pts;
    });
  }

  plate(c: number, points: V2[], p: V3, depth: number, r?: V3, bevel = 0) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
    });
    geo.translate(0, 0, -depth / 2);
    this.geometry(geo, c, p, r);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export const enamel = new THREE.MeshPhongMaterial({
  vertexColors: true, specular: 0x34364b, shininess: 22, side: THREE.DoubleSide,
});
export const matte = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

const cache = new Map<string, THREE.BufferGeometry>();

export function part(parent: THREE.Object3D, name: string, key: string, draw: (f: Forge) => void, material: THREE.Material = enamel) {
  let geometry = cache.get(key);
  if (!geometry) {
    const f = new Forge();
    draw(f);
    geometry = f.build();
    cache.set(key, geometry);
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function branch(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}

export const palettes = {
  blue: { cloth: 0x2151b0, dark: 0x112e71, body: 0x2454bc, paint: 0x3165bf, bright: 0x528de1, accent: 0x5eb7ff },
  red: { cloth: 0xbc292e, dark: 0x782037, body: 0xd0393f, paint: 0xdf413b, bright: 0xf35b43, accent: 0xff9362 },
};
export type Palette = typeof palettes.blue;
export const gold = 0xffbb49;
export const bronze = 0xbf7029;
export const pale = 0xffdf8c;
export const steel = 0x98aed1;
export const silver = 0xd3e5f8;
export const iron = 0x475875;
export const ink = 0x152343;
export const mail = 0x334265;
export const leather = 0x994531;
export const brown = 0x54283a;
export const tan = 0xc16b39;
export const ivory = 0xffefce;
export const fur = 0x6d3d31;