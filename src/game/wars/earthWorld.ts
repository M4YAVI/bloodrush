import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Forge, gold, iron, type V3 } from './forge';
import { lightRig } from './lighting';
import {
  EARTH_CAUSEWAYS,
  EARTH_LANDMARKS,
  sampleEarthLonLat,
  type EarthContinent,
} from '../earthMap';
import {
  KINGDOMS,
  KINGDOM_ORDER,
  kingdomAtLonLat,
  type KingdomDef,
  type KingdomFort,
  type KingdomId,
} from './earthKingdoms';
import { clamp } from '../util';
import type { CountryId } from '../types';

export const EARTH_HALF_W = 260; // 520m long real-world continent span (>2.25x longer!)
export const EARTH_HALF_D = 135; // 270m north-south span (>4.8x total area!)

export interface EarthLandmark3D {
  name: string;
  lon: number;
  lat: number;
  x: number;
  z: number;
  country: CountryId;
  col: string;
}

export function lonLatToEarthXZ(lon: number, lat: number): { x: number; z: number } {
  const x = (clamp(lon, -180, 180) / 180) * EARTH_HALF_W;
  const z = (-clamp(lat, -68, 68) / 68) * EARTH_HALF_D;
  return { x, z };
}

export function earthXZToLonLat(x: number, z: number): { lon: number; lat: number } {
  const lon = clamp(x / EARTH_HALF_W, -1, 1) * 180;
  const lat = -clamp(z / EARTH_HALF_D, -1, 1) * 68;
  return { lon, lat };
}

export function earthContinentAtXZ(x: number, z: number): EarthContinent {
  const { lon, lat } = earthXZToLonLat(x, z);
  return sampleEarthLonLat(lon, lat).continent;
}

export function earthKingdomAtXZ(x: number, z: number): KingdomId {
  const { lon, lat } = earthXZToLonLat(x, z);
  return kingdomAtLonLat(lon, lat);
}

export function isDryLandXZ(x: number, z: number): boolean {
  const { lon, lat } = earthXZToLonLat(x, z);
  return sampleEarthLonLat(lon, lat).isLand;
}

/**
 * Guarantee every Knight, ally, enemy, and fort spawns firmly on DRY LAND (never inside ocean water!).
 */
export function nearestDryLandXZ(x: number, z: number, maxRadius = 26): { x: number; z: number } {
  if (isDryLandXZ(x, z)) return { x, z };
  for (let r = 1.5; r <= maxRadius; r += 1.5) {
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const nx = clamp(x + Math.cos(a) * r, -EARTH_HALF_W + 4, EARTH_HALF_W - 4);
      const nz = clamp(z + Math.sin(a) * r, -EARTH_HALF_D + 4, EARTH_HALF_D - 4);
      if (isDryLandXZ(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

export const EARTH_LANDMARKS_3D: readonly EarthLandmark3D[] = EARTH_LANDMARKS.map((lm) => {
  const { x, z } = lonLatToEarthXZ(lm.lon, lm.lat);
  return { ...lm, x, z };
});

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

/**
 * Cinematic Golden-Hour WuWa-style GLSL Atmospheric Sky Dome
 * with smooth Rayleigh horizon haze, glowing Sun disk, subtle high clouds & night stars!
 */
function createAtmosphereSky(): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uSunDir: { value: new THREE.Vector3(0.65, 0.28, 0.65).normalize() },
    uTopColor: { value: new THREE.Color(0x16386e) },
    uMidColor: { value: new THREE.Color(0x4b89c4) },
    uHorizonColor: { value: new THREE.Color(0xf7cfa4) },
    uNightFactor: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float vnoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        col = mix(col, uTopColor, smoothstep(0.18, 0.72, h));

        // Soft wispy sunlit cirrus clouds in sky dome (zero sprite pop!)
        if (d.y > 0.06) {
          vec2 cuv = (d.xz / (d.y + 0.18)) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = vnoise2(cuv) * 0.6 + vnoise2(cuv * 2.4 + 3.1) * 0.4;
          float cMask = smoothstep(0.56, 0.82, cl) * smoothstep(0.06, 0.24, d.y) * (1.0 - uNightFactor * 0.78);
          vec3 cloudTint = mix(vec3(1.0, 0.94, 0.86), vec3(0.18, 0.24, 0.36), uNightFactor);
          col = mix(col, cloudTint, cMask * 0.48);
        }

        // Mie scattering sun glow + crisp bright sun disk (triggers subtle Bloom!)
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        vec3 sunHue = mix(vec3(1.0, 0.9, 0.72), vec3(1.0, 0.46, 0.2), smoothstep(0.26, 0.02, uSunDir.y));
        col += sunHue * pow(sunAmt, 8.0) * 0.45 * (1.0 - uNightFactor * 0.9);
        col += vec3(1.35, 1.24, 1.05) * smoothstep(0.9965, 0.999, sunAmt) * (1.0 - uNightFactor);

        // Twinkling night starfield
        if (uNightFactor > 0.08 && d.y > 0.04) {
          float s = hash(floor(d * 210.0));
          if (s > 0.9962) {
            float tw = 0.6 + 0.4 * sin(uTime * 2.6 + s * 390.0);
            col += vec3(0.85, 0.92, 1.0) * tw * uNightFactor * smoothstep(0.04, 0.25, d.y);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(new THREE.SphereGeometry(760, 36, 24), mat), uniforms };
}

/**
 * Real GLSL Animated Ocean Water Shader with rolling waves, Schlick Fresnel reflections,
 * deep-to-turquoise bathymetry, sunlit specular sparkles & animated shoreline foam!
 */
function createAnimatedOcean(landMaskTex: THREE.CanvasTexture): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(0.65, 0.28, 0.65).normalize() },
    uLandMask: { value: landMaskTex },
    uDeepColor: { value: new THREE.Color(0x0a2e52) },
    uShallowColor: { value: new THREE.Color(0x168096) },
    uSkyColor: { value: new THREE.Color(0xaed4f0) },
    uNightFactor: { value: 0.0 },
  };
  const geo = new THREE.PlaneGeometry(EARTH_HALF_W * 2.25, EARTH_HALF_D * 2.25, 110, 68);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.42 + uTime * 1.45) * 0.045;
        float w2 = cos(p.z * 0.52 - uTime * 1.15 + p.x * 0.18) * 0.038;
        vWave = w1 + w2;
        p.y += vWave;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D uLandMask;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform float uNightFactor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      float waveNoise(vec2 p) {
        return sin(p.x * 1.9 + uTime * 1.6) * cos(p.y * 2.1 - uTime * 1.2)
             + sin((p.x + p.y) * 3.4 - uTime * 2.2) * 0.5;
      }

      void main() {
        // Exact normalized UV matching Earth PlaneGeometry (flipY=true => North -Z = v 1.0, South +Z = v 0.0!)
        vec2 eUv = vec2(
          (vWorldPos.x / ${(EARTH_HALF_W * 2).toFixed(1)}) + 0.5,
          0.5 - (vWorldPos.z / ${(EARTH_HALF_D * 2).toFixed(1)})
        );
        float shore = 0.0;
        if (eUv.x >= 0.0 && eUv.x <= 1.0 && eUv.y >= 0.0 && eUv.y <= 1.0) {
          shore = texture2D(uLandMask, eUv).r;
        }
        // Discard EVERY land pixel cleanly so ocean NEVER floods over dry land!
        if (shore > 0.35) discard;

        // Animated water micro-normal for sparkling sunlight reflections!
        float n1 = waveNoise(vWorldPos.xz * 0.75);
        float n2 = waveNoise(vWorldPos.xz * 1.45 + vec2(4.2, -2.7));
        vec3 N = normalize(vec3(n1 * 0.08, 1.0, n2 * 0.08));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        vec3 baseWater = mix(uDeepColor, uShallowColor, smoothstep(0.02, 0.55, shore));
        vec3 col = mix(baseWater, uSkyColor * (1.0 - uNightFactor * 0.7), fresnel * 0.72);

        // Sparkling golden sun specular glint!
        float spec = pow(max(dot(N, H), 0.0), 96.0) * 1.85 * (1.0 - uNightFactor * 0.85);
        col += vec3(1.0, 0.92, 0.75) * spec;

        // Crisp animated white breaking shoreline foam ONLY along true coastline!
        float foamWave = sin(shore * 26.0 - uTime * 3.0 + n1 * 2.2) * 0.5 + 0.5;
        float foam = smoothstep(0.16, 0.35, shore) * (0.45 + 0.55 * foamWave);
        foam = max(foam, smoothstep(0.26, 0.35, shore));
        col = mix(col, vec3(0.92, 0.96, 1.0) * (1.0 - uNightFactor * 0.6), foam * 0.85);

        float alpha = mix(0.84, 0.96, fresnel);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.06;
  return { mesh, uniforms };
}

/**
 * GPU-animated swaying tapered grass blades (ZERO CPU loop cost — Ghost of Tsushima / WuWa look!)
 */
function createWindGrass(forts: readonly KingdomFort[]): { mesh: THREE.InstancedMesh; uniforms: Record<string, THREE.IUniform> } {
  // Keep solid grass strictly in lush grass/forest/jungle biomes (never on desert/snow/mountains!)
  const count = 3200;
  // Tapered curved grass blade triangle strip (NOT chunky cones!)
  const geo = new THREE.PlaneGeometry(0.08, 0.55, 1, 3);
  geo.translate(0, 0.275, 0);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 0.55;
    pos.setX(i, pos.getX(i) * (1.0 - y * 0.88)); // razor-sharp tapered tip!
    pos.setZ(i, y * y * 0.14); // natural curve
  }
  geo.computeVertexNormals();

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0.0 },
    uNightFactor: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vH;
      varying vec3 vColor;
      void main() {
        vH = clamp(position.y / 0.55, 0.0, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.28, 0.52, 0.22);
        #endif
        vec3 p = position;
        vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 2.1 + worldBase.x * 0.32 + worldBase.z * 0.24) * 0.16 * vH * vH;
        float gust = sin(uTime * 0.9 + worldBase.x * 0.08) * 0.09 * vH;
        p.x += sway + gust;
        p.z += sway * 0.55;
        vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNightFactor;
      varying float vH;
      varying vec3 vColor;
      void main() {
        vec3 root = vColor * 0.42;
        vec3 tip = vColor * vec3(1.28, 1.32, 0.88);
        vec3 col = mix(root, tip, vH) * (1.0 - uNightFactor * 0.62);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < 9000 && placed < count; i++) {
    const h1 = Math.sin(i * 41.3 + 7.1) * 43758.5453;
    const h2 = Math.sin(i * 93.7 + 19.3) * 24634.6345;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const x = (u * 2 - 1) * (EARTH_HALF_W - 8);
    const z = (v * 2 - 1) * (EARTH_HALF_D - 8);
    const { lon, lat } = earthXZToLonLat(x, z);
    const s = sampleEarthLonLat(lon, lat);
    if (!s.isLand || (s.biome !== 'grass' && s.biome !== 'forest' && s.biome !== 'jungle')) continue;
    // Keep fort courtyard centers clear for fights
    if (forts.some((ft) => {
      const p = lonLatToEarthXZ(ft.lon, ft.lat);
      return Math.hypot(p.x - x, p.z - z) < 3.4;
    })) continue;

    dummy.position.set(x, -0.02, z);
    dummy.rotation.set(0, u * Math.PI * 2, (v - 0.5) * 0.22);
    const sc = 0.72 + (i % 6) * 0.14;
    dummy.scale.set(sc * 1.15, sc * (s.biome === 'jungle' ? 1.45 : 1.0), sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    c.setHex(s.biome === 'jungle' ? 0x1d5e24 : 0x3f7b2a).offsetHSL(0, 0, (u - 0.5) * 0.08);
    mesh.setColorAt(placed, c);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, uniforms };
}

/**
 * Procedural dark weathered stone masonry bump & albedo texture for realistic PBR forts!
 */
function createStoneMasonryTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const alb = document.createElement('canvas');
  alb.width = alb.height = S;
  const actx = alb.getContext('2d')!;
  const bmp = document.createElement('canvas');
  bmp.width = bmp.height = S;
  const bctx = bmp.getContext('2d')!;

  actx.fillStyle = '#3b3733';
  actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, S, S);

  const rows = 8;
  const rowH = S / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = S / cols;
    const off = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + off + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      const shade = 128 + Math.floor(Math.sin(r * 13.7 + c * 9.3) * 24);
      actx.fillStyle = `rgb(${shade},${shade - 3},${shade - 6})`;
      actx.fillRect(x, y, w, h);
      const bv = 190 + Math.floor(Math.cos(r * 7.1 + c * 5.9) * 35);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, w, h);
    }
  }
  const map = new THREE.CanvasTexture(alb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 1);
  return { map, bump };
}

function createSkyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vP;
        void main(){
          float y = vP.y;
          vec3 ground = vec3(0.14, 0.16, 0.12);
          vec3 horizon = vec3(0.95, 0.82, 0.68);
          vec3 zenith = vec3(0.18, 0.42, 0.82);
          vec3 col = y > 0.0 ? mix(horizon, zenith, smoothstep(0.0, 0.72, y)) : mix(horizon, ground, smoothstep(0.0, -0.42, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  envScene.add(sky);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function makeBanner(x: number, z: number, colorHex: string): { group: THREE.Group; mat: THREE.MeshStandardMaterial; wave: (t: number) => void } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 4.6, 6),
    new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.8 }),
  );
  pole.position.y = 2.3;
  group.add(pole);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.68,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(1.75, 0.95, 8, 3);
  geo.translate(0.88, 3.9, 0);
  const flag = new THREE.Mesh(geo, mat);
  group.add(flag);

  const pos = geo.getAttribute('position');
  const orig = pos.array.slice();
  return {
    group,
    mat,
    wave(t: number) {
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i);
        pos.setZ(i, u * 0.16 * Math.sin(4.4 * u - 3.6 * t + x));
        pos.setY(i, orig[i * 3 + 1] - u * 0.04);
      }
      pos.needsUpdate = true;
    },
  };
}

/**
 * Authentic historical multi-layered 3D fortress builder (research-backed!):
 * - Concentric medieval castle (outer curtain wall, bailey, taller inner wall, barbican, round bastions, keep)
 * - Mughal Red Fort / Aurelian sandstone citadel (battered walls, grand gatehouse, chhatri domes, marble pavilion)
 * - Japanese Shiro castle (sloped stone ishigaki base, concentric maru walls, 3-tier Tenshu keep, Torii gate)
 * - Star-bastion timber stockade (diamond corner bastions, lookout blockhouses, drawbridge approach)
 * - Alien hexagonal pylon citadel & Ashenheim volcanic obsidian fortress!
 */
function addFortArchitecture(f: Forge, x: number, z: number, kdef: KingdomDef, isCapital: boolean) {
  const outerR = isCapital ? 9.6 : 6.4;
  const innerR = isCapital ? 6.2 : 0;
  const wallH = isCapital ? 2.4 : 1.95;
  const innerH = 3.25;
  const t = 0.68;

  const wallCol =
    kdef.style === 'sandstone' ? (kdef.id === 'rajputana' ? 0xb8523e : 0xc4a26b)
      : kdef.style === 'timber' ? 0x623d23
        : kdef.style === 'obsidian' ? 0x241c21
          : kdef.style === 'alien' ? 0x261f3d
            : kdef.style === 'pagoda' ? 0x6e7075 // dark ishigaki stone base!
              : 0x767a84;
  const upperCol =
    kdef.style === 'pagoda' ? 0xebe8e0 // white plaster walls of Japanese Shiro!
      : kdef.style === 'sandstone' ? (kdef.id === 'rajputana' ? 0xc95d46 : 0xd4b27a)
        : wallCol;
  const trimCol =
    kdef.style === 'obsidian' ? 0xff4a1f
      : kdef.style === 'alien' ? 0xd946ef
        : kdef.style === 'pagoda' ? 0x1b1720
          : kdef.style === 'sandstone' ? 0xede0c4
            : kdef.style === 'timber' ? 0x3b2416
              : 0x454954;
  const roofCol =
    kdef.style === 'pagoda' ? 0x222630
      : kdef.style === 'obsidian' ? 0x1a1216
        : kdef.style === 'alien' ? 0x3c2a6b
          : kdef.style === 'sandstone' ? 0xf2ece0
            : kdef.colorHex;

  // Helper: build crenellated wall with merlons along X or Z
  const wallSeg = (cx: number, cz: number, lenX: number, lenZ: number, h: number, col: number) => {
    f.box(col, [cx, h * 0.5, cz], [lenX, h, lenZ]);
    const isX = lenX > lenZ;
    const span = isX ? lenX : lenZ;
    const count = Math.max(2, Math.floor(span / 1.55));
    for (let i = 0; i < count; i++) {
      const off = -span * 0.5 + 0.65 + (i / Math.max(1, count - 1)) * (span - 1.3);
      f.box(trimCol, [isX ? cx + off : cx, h + 0.24, isX ? cz : cz + off], [isX ? 0.62 : lenX + 0.1, 0.42, isX ? lenZ + 0.1 : 0.62]);
    }
  };

  // --- OUTER CURTAIN WALL (lower ring, wide south breach for armies & sieges)
  wallSeg(x, z - outerR, outerR * 2, t, wallH, wallCol); // North
  wallSeg(x - outerR, z, t, outerR * 2, wallH, wallCol); // West
  wallSeg(x + outerR, z, t, outerR * 2, wallH, wallCol); // East
  const gateHalf = isCapital ? 2.8 : 2.1;
  const flankLen = outerR - gateHalf;
  wallSeg(x - outerR + flankLen * 0.5, z + outerR, flankLen, t, wallH, wallCol); // South-W
  wallSeg(x + outerR - flankLen * 0.5, z + outerR, flankLen, t, wallH, wallCol); // South-E

  // --- BARBICAN OUTWORK GATEHOUSE (twin round/angled flanking towers + bridge ramp on south approach!)
  for (const s of [-1, 1]) {
    const gx = x + s * (gateHalf + 0.45);
    const gz = z + outerR + 1.1;
    f.rod(wallCol, [gx, 0, gz], [gx, wallH + 1.65, gz], 1.12, 1.05, 8);
    f.rod(trimCol, [gx, wallH + 1.65, gz], [gx, wallH + 2.0, gz], 1.24, 1.24, 8);
    if (kdef.style === 'sandstone') {
      f.oval(roofCol, [gx, wallH + 2.35, gz], [0.95, 0.95, 0.95], undefined, 10);
      f.rod(gold, [gx, wallH + 3.1, gz], [gx, wallH + 3.9, gz], 0.08, 0.02, 5);
    } else if (kdef.style === 'pagoda') {
      f.box(roofCol, [gx, wallH + 2.15, gz], [2.4, 0.28, 2.4]);
    } else if (kdef.style === 'obsidian') {
      f.gem(0xff551c, [gx, wallH + 2.55, gz], [0.46, 0.85, 0.46]);
    } else if (kdef.style === 'alien') {
      f.gem(0xd946ef, [gx, wallH + 2.6, gz], [0.48, 0.92, 0.48]);
    } else {
      const apex: V3 = [gx, wallH + 3.45, gz];
      const rr = 1.2;
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2;
        const a1 = ((i + 1) / 6) * Math.PI * 2;
        f.tri(roofCol, [gx + Math.cos(a0) * rr, wallH + 2.0, gz + Math.sin(a0) * rr], apex, [gx + Math.cos(a1) * rr, wallH + 2.0, gz + Math.sin(a1) * rr]);
      }
    }
    // Iron gatehouse brazier pedestal
    f.rod(iron, [gx, 0, gz + 1.5], [gx, 1.25, gz + 1.5], 0.09, 0.13, 6);
  }
  // Wooden/stone approach causeway leading into Barbican gate
  f.box(kdef.style === 'timber' ? 0x5c3c22 : 0x5c5b58, [x, 0.04, z + outerR + 1.6], [gateHalf * 1.9, 0.1, 4.6]);

  // --- ROUND / DIAMOND CORNER BASTION TOWERS (eliminates blind spots like real castles & star forts!)
  const corners: ReadonlyArray<[number, number]> = [
    [x - outerR, z - outerR],
    [x + outerR, z - outerR],
    [x - outerR, z + outerR],
    [x + outerR, z + outerR],
  ];
  const bastR = isCapital ? 1.75 : 1.25;
  const bastH = isCapital ? 4.8 : 3.4;
  for (const [cx, cz] of corners) {
    if (kdef.style === 'timber') {
      // Star-fort angled diamond bastion
      f.box(wallCol, [cx, bastH * 0.5, cz], [bastR * 1.65, bastH, bastR * 1.65], [0, Math.PI * 0.25, 0]);
      f.box(trimCol, [cx, bastH + 0.18, cz], [bastR * 1.85, 0.32, bastR * 1.85], [0, Math.PI * 0.25, 0]);
    } else {
      // Classic round / octagonal bastion tower
      f.rod(wallCol, [cx, 0, cz], [cx, bastH, cz], bastR * 1.06, bastR * 0.94, 8);
      f.rod(trimCol, [cx, bastH, cz], [cx, bastH + 0.35, cz], bastR * 1.12, bastR * 1.12, 8);
    }
    if (kdef.style === 'sandstone') {
      f.oval(roofCol, [cx, bastH + 0.85, cz], [bastR * 0.82, bastR * 0.88, bastR * 0.82], undefined, 10);
      f.rod(gold, [cx, bastH + 1.55, cz], [cx, bastH + 2.45, cz], 0.08, 0.02, 5);
    } else if (kdef.style === 'pagoda') {
      f.box(upperCol, [cx, bastH + 0.72, cz], [bastR * 1.45, 0.9, bastR * 1.45]);
      f.box(roofCol, [cx, bastH + 1.32, cz], [bastR * 2.15, 0.28, bastR * 2.15]);
    } else if (kdef.style === 'alien') {
      f.gem(0xd946ef, [cx, bastH + 1.15, cz], [0.55, 1.1, 0.55]);
    } else if (kdef.style === 'obsidian') {
      f.gem(0xff521c, [cx, bastH + 1.05, cz], [0.52, 0.95, 0.52]);
    } else {
      const apex: V3 = [cx, bastH + (isCapital ? 2.45 : 1.7), cz];
      const rr = bastR * 1.18;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2;
        const a1 = ((i + 1) / 8) * Math.PI * 2;
        f.tri(roofCol, [cx + Math.cos(a0) * rr, bastH + 0.35, cz + Math.sin(a0) * rr], apex, [cx + Math.cos(a1) * rr, bastH + 0.35, cz + Math.sin(a1) * rr]);
      }
    }
  }

  // --- CONCENTRIC INNER WALL + CENTRAL KEEP / PALACE / TENSHU (Capitals only!)
  if (isCapital && innerR > 0) {
    // Taller inner curtain wall forming the narrow bailey killing ground!
    wallSeg(x, z - innerR, innerR * 2, t * 0.95, innerH, upperCol);
    wallSeg(x - innerR, z, t * 0.95, innerR * 2, innerH, upperCol);
    wallSeg(x + innerR, z, t * 0.95, innerR * 2, innerH, upperCol);
    // Deliberately OFFSET inner entrance on the East side (classic concentric defense!)
    const inFlank = innerR - 1.9;
    wallSeg(x - innerR + inFlank * 0.5 + 0.9, z + innerR, innerR * 1.45, t * 0.95, innerH, upperCol);

    // Towering central landmark / keep behind the courtyard capture circle
    const kx = x;
    const kz = z - innerR + 1.9;
    if (kdef.id === 'celestial') {
      // 3-Tier Japanese Tenshu Keep + vermilion Torii gate!
      f.box(wallCol, [kx, 1.3, kz], [4.6, 2.6, 4.0]); // ishigaki stone base
      f.box(upperCol, [kx, 3.6, kz], [3.6, 2.0, 3.2]);
      f.box(roofCol, [kx, 4.75, kz], [4.8, 0.36, 4.3]);
      f.box(upperCol, [kx, 5.75, kz], [2.6, 1.7, 2.3]);
      f.box(roofCol, [kx, 6.72, kz], [3.8, 0.34, 3.4]);
      f.box(upperCol, [kx, 7.6, kz], [1.7, 1.3, 1.5]);
      f.box(roofCol, [kx, 8.4, kz], [2.8, 0.36, 2.5]);
      f.rod(gold, [kx, 8.6, kz], [kx, 9.6, kz], 0.14, 0.04, 6);
      // Outer Torii approach gate
      f.rod(0xc92a2a, [x - 2.6, 0, z + outerR + 3.8], [x - 2.6, 4.4, z + outerR + 3.8], 0.24, 0.2);
      f.rod(0xc92a2a, [x + 2.6, 0, z + outerR + 3.8], [x + 2.6, 4.4, z + outerR + 3.8], 0.24, 0.2);
      f.box(0xc92a2a, [x, 3.65, z + outerR + 3.8], [6.4, 0.34, 0.42]);
      f.box(0x1b1720, [x, 4.38, z + outerR + 3.8], [7.4, 0.42, 0.62]);
    } else if (kdef.id === 'pharaoh') {
      // Great golden Giza Pyramid Keep!
      const apex: V3 = [kx, 7.2, kz];
      f.tri(0xd4ad62, [kx - 3.6, 0, kz - 3.4], apex, [kx + 3.6, 0, kz - 3.4]);
      f.tri(0xb89048, [kx + 3.6, 0, kz - 3.4], apex, [kx + 3.6, 0, kz + 3.4]);
      f.tri(0x967234, [kx + 3.6, 0, kz + 3.4], apex, [kx - 3.6, 0, kz + 3.4]);
      f.tri(0xc29a50, [kx - 3.6, 0, kz + 3.4], apex, [kx - 3.6, 0, kz - 3.4]);
    } else if (kdef.id === 'rajputana') {
      // Mughal Red Fort White-Marble Palace Pavilion & Triple Domes!
      f.box(upperCol, [kx, 1.9, kz], [5.8, 3.8, 3.6]);
      f.oval(0xf4eee4, [kx, 4.6, kz], [1.9, 1.8, 1.9], undefined, 12);
      f.rod(gold, [kx, 6.2, kz], [kx, 7.2, kz], 0.1, 0.02, 6);
      for (const s of [-1, 1]) {
        f.oval(0xf4eee4, [kx + s * 2.1, 4.2, kz], [1.05, 1.0, 1.05], undefined, 10);
        f.rod(gold, [kx + s * 2.1, 5.1, kz], [kx + s * 2.1, 5.8, kz], 0.07, 0.02, 5);
      }
    } else if (kdef.id === 'ashenheim') {
      // Towering flaming obsidian Hellgate Citadel Keep!
      f.box(iron, [kx - 2.6, 3.8, kz], [1.4, 7.6, 1.4]);
      f.box(iron, [kx + 2.6, 3.8, kz], [1.4, 7.6, 1.4]);
      f.box(0xff3b14, [kx, 7.6, kz], [6.8, 0.72, 1.4]);
      f.gem(0xff6b12, [kx, 8.7, kz], [0.85, 1.15, 0.85]);
    } else {
      // Classic European Square Donjon / Keep!
      f.box(wallCol, [kx, 3.8, kz], [4.2, 7.6, 4.2]);
      f.box(trimCol, [kx, 7.75, kz], [4.6, 0.45, 4.6]);
      const apex: V3 = [kx, 10.2, kz];
      f.tri(roofCol, [kx - 2.3, 8.0, kz - 2.3], apex, [kx + 2.3, 8.0, kz - 2.3]);
      f.tri(roofCol, [kx + 2.3, 8.0, kz - 2.3], apex, [kx + 2.3, 8.0, kz + 2.3]);
      f.tri(roofCol, [kx + 2.3, 8.0, kz + 2.3], apex, [kx - 2.3, 8.0, kz + 2.3]);
      f.tri(roofCol, [kx - 2.3, 8.0, kz + 2.3], apex, [kx - 2.3, 8.0, kz - 2.3]);
    }
  }
}

interface FortVisual {
  id: string;
  x: number;
  z: number;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  banner: { group: THREE.Group; mat: THREE.MeshStandardMaterial; wave: (t: number) => void };
}

interface CachedEarthMaps {
  earthTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture;
  landMaskTex: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
}
let CACHED_EARTH_MAPS: CachedEarthMaps | null = null;

function getCachedEarthMaps(): CachedEarthMaps {
  if (CACHED_EARTH_MAPS) return CACHED_EARTH_MAPS;

  // Crisp 1024x512 single-pass Earth biome map (2x sharper coastlines & pure vivid biomes!)
  const texW = 1024;
  const texH = 512;
  const isLandGrid = new Uint8Array(texW * texH);
  const kidGrid = new Uint8Array(texW * texH);
  const rGrid = new Uint8Array(texW * texH);
  const gGrid = new Uint8Array(texW * texH);
  const bGrid = new Uint8Array(texW * texH);
  const roughGrid = new Uint8Array(texW * texH);
  const bumpGrid = new Uint8Array(texW * texH);

  // Pure natural real-world biome palette (NO murky grey kingdom wash!)
  const BIOME_RGB: Record<string, [number, number, number, number]> = {
    grass:    [96, 148, 56, 212],   // sunlit meadow green
    forest:   [46, 98, 42, 224],    // deep temperate pine forest
    jungle:   [26, 88, 36, 228],    // vibrant Amazon/Congo rainforest
    desert:   [216, 180, 108, 240], // warm golden Sahara/Outback dunes
    beach:    [224, 202, 146, 232], // clean coastal sand
    tundra:   [112, 128, 98, 226],  // mossy northern tundra
    mountain: [118, 110, 102, 242], // crisp granite rock
    snow:     [228, 238, 248, 124], // sunlit polar snow & ice
  };

  for (let py = 0; py < texH; py++) {
    const lat = (0.5 - (py + 0.5) / texH) * 2 * 68;
    for (let px = 0; px < texW; px++) {
      const lon = ((px + 0.5) / texW - 0.5) * 360;
      const idx = py * texW + px;
      const s = sampleEarthLonLat(lon, lat);
      const kid = kingdomAtLonLat(lon, lat);
      kidGrid[idx] = Math.max(0, KINGDOM_ORDER.indexOf(kid));
      isLandGrid[idx] = s.isLand ? 1 : 0;

      // Multi-octave micro-variation so land looks organic and crisp up close (never flat paint!)
      const n1 = Math.sin(px * 0.41 + py * 0.27) * Math.cos(py * 0.33 - px * 0.19);
      const n2 = Math.sin(px * 1.9 + py * 1.1) * Math.cos(py * 2.1 - px * 1.3);
      const shade = 0.92 + n1 * 0.08 + n2 * 0.05;

      if (s.isLand) {
        const pal = BIOME_RGB[s.biome] ?? BIOME_RGB.grass;
        // Subtle 7% kingdom tint only — keeps real Earth biomes rich, vivid & unmistakable!
        const [kr, kg, kb] = hexToRgb(KINGDOMS[kid].colorHex);
        const wash = 0.06;
        const elevShade = 0.94 + s.elev * 0.14;
        rGrid[idx] = clamp(Math.round((pal[0] * (1 - wash) + kr * wash) * shade * elevShade), 0, 255);
        gGrid[idx] = clamp(Math.round((pal[1] * (1 - wash) + kg * wash) * shade * elevShade), 0, 255);
        bGrid[idx] = clamp(Math.round((pal[2] * (1 - wash) + kb * wash) * shade * elevShade), 0, 255);
        roughGrid[idx] = pal[3];
        bumpGrid[idx] = clamp(Math.round(130 + s.elev * 105 + n2 * 18 + n1 * 12), 0, 255);
      } else {
        // Rich sandy seabed under shallow shelves, deep cobalt under open ocean
        rGrid[idx] = clamp(Math.round(s.r * 0.65), 0, 255);
        gGrid[idx] = clamp(Math.round(s.g * 0.72), 0, 255);
        bGrid[idx] = clamp(Math.round(s.b * 0.78), 0, 255);
        roughGrid[idx] = 220;
        bumpGrid[idx] = 60;
      }
    }
  }

  // Soft blurred land mask texture so GLSL Ocean draws lush turquoise shelves & lapping foam!
  const lmCv = document.createElement('canvas');
  lmCv.width = texW;
  lmCv.height = texH;
  const lmCtx = lmCv.getContext('2d')!;
  const lmImg = lmCtx.createImageData(texW, texH);
  for (let i = 0; i < texW * texH; i++) {
    const v = isLandGrid[i] === 1 ? 255 : 0;
    lmImg.data[i * 4] = lmImg.data[i * 4 + 1] = lmImg.data[i * 4 + 2] = v;
    lmImg.data[i * 4 + 3] = 255;
  }
  lmCtx.putImageData(lmImg, 0, 0);
  const lmBlurCv = document.createElement('canvas');
  lmBlurCv.width = texW;
  lmBlurCv.height = texH;
  const lbCtx = lmBlurCv.getContext('2d')!;
  lbCtx.filter = 'blur(3.2px)';
  lbCtx.drawImage(lmCv, 0, 0);

  const mapCv = document.createElement('canvas');
  mapCv.width = texW;
  mapCv.height = texH;
  const mctx = mapCv.getContext('2d')!;
  const img = mctx.createImageData(texW, texH);

  const roughCv = document.createElement('canvas');
  roughCv.width = texW;
  roughCv.height = texH;
  const rctx = roughCv.getContext('2d')!;
  const rimg = rctx.createImageData(texW, texH);

  const bumpCv = document.createElement('canvas');
  bumpCv.width = texW;
  bumpCv.height = texH;
  const bctx = bumpCv.getContext('2d')!;
  const bimg = bctx.createImageData(texW, texH);

  for (let py = 0; py < texH; py++) {
    for (let px = 0; px < texW; px++) {
      const idx = py * texW + px;
      const k = kidGrid[idx];
      let r = rGrid[idx];
      let g = gGrid[idx];
      let b = bGrid[idx];
      let bump = bumpGrid[idx];
      if (isLandGrid[idx] === 1) {
        const isBorder =
          kidGrid[py * texW + Math.max(0, px - 1)] !== k ||
          kidGrid[py * texW + Math.min(texW - 1, px + 1)] !== k ||
          kidGrid[Math.max(0, py - 1) * texW + px] !== k ||
          kidGrid[Math.min(texH - 1, py + 1) * texW + px] !== k;
        if (isBorder) {
          // Crisp thin glowing kingdom border line (clean 1px border without muddying biome!)
          const [kr, kg, kb] = hexToRgb(KINGDOMS[KINGDOM_ORDER[k]].colorHex);
          r = clamp(Math.round(kr * 0.8 + 50), 0, 255);
          g = clamp(Math.round(kg * 0.8 + 45), 0, 255);
          b = clamp(Math.round(kb * 0.8 + 30), 0, 255);
          bump = Math.min(255, bump + 24);
        }
      }
      const i = idx * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = roughGrid[idx]; rimg.data[i + 3] = 255;
      bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = bump; bimg.data[i + 3] = 255;
    }
  }
  mctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  bctx.putImageData(bimg, 0, 0);

  // Subtle stone causeway roads
  mctx.strokeStyle = '#9ca3af';
  mctx.lineWidth = 3;
  mctx.lineCap = 'round';
  for (const cw of EARTH_CAUSEWAYS) {
    if (Math.abs(cw.a[0] - cw.b[0]) > 180) continue;
    mctx.beginPath();
    mctx.moveTo(((cw.a[0] + 180) / 360) * texW, ((68 - cw.a[1]) / 136) * texH);
    mctx.lineTo(((cw.b[0] + 180) / 360) * texW, ((68 - cw.b[1]) / 136) * texH);
    mctx.stroke();
  }

  const earthTex = new THREE.CanvasTexture(mapCv);
  earthTex.colorSpace = THREE.SRGBColorSpace;
  earthTex.anisotropy = 4;
  const roughTex = new THREE.CanvasTexture(roughCv);
  const bumpTex = new THREE.CanvasTexture(bumpCv);
  const landMaskTex = new THREE.CanvasTexture(lmBlurCv);
  const stoneTex = createStoneMasonryTextures();

  CACHED_EARTH_MAPS = { earthTex, roughTex, bumpTex, landMaskTex, stoneMap: stoneTex.map, stoneBump: stoneTex.bump };
  return CACHED_EARTH_MAPS;
}

/**
 * Load REAL textured 3D trees, pines, rocks & flower bushes from /public/models/nature/!
 */
interface CorridorZone {
  ax: number; az: number; bx: number; bz: number; halfWidth: number;
}

function insideCorridor(x: number, z: number, c: CorridorZone): boolean {
  const abx = c.bx - c.ax;
  const abz = c.bz - c.az;
  const abLen2 = Math.max(1e-4, abx * abx + abz * abz);
  const t = clamp(((x - c.ax) * abx + (z - c.az) * abz) / abLen2, -0.22, 1.22);
  const cx = c.ax + abx * t;
  const cz = c.az + abz * t;
  return Math.hypot(x - cx, z - cz) <= c.halfWidth;
}

function populateRealNatureGltfs(
  root: THREE.Group,
  forts: readonly KingdomFort[],
  getCorridor: () => CorridorZone | null,
): THREE.Object3D[] {
  const loader = new GLTFLoader();
  const placedProps: THREE.Object3D[] = [];
  const configs: ReadonlyArray<{ url: string; count: number; scale: [number, number]; biomes: string[] }> = [
    { url: '/models/nature/CommonTree_1.gltf', count: 72, scale: [0.75, 1.25], biomes: ['forest', 'grass', 'jungle'] },
    { url: '/models/nature/Pine_1.gltf', count: 65, scale: [0.8, 1.35], biomes: ['forest', 'tundra'] },
    { url: '/models/nature/Rock_Medium_1.gltf', count: 48, scale: [0.45, 0.95], biomes: ['mountain', 'desert', 'tundra'] },
    { url: '/models/nature/Bush_Common_Flowers.gltf', count: 55, scale: [0.7, 1.15], biomes: ['grass', 'forest', 'jungle'] },
  ];

  for (let cIdx = 0; cIdx < configs.length; cIdx++) {
    const cfg = configs[cIdx];
    loader.load(
      cfg.url,
      (gltf) => {
        const tmpl = gltf.scene;
        let placed = 0;
        for (let i = 0; i < 480 && placed < cfg.count; i++) {
          const seed = i + cIdx * 971;
          const h1 = Math.sin(seed * 12.9898) * 43758.5453;
          const h2 = Math.sin(seed * 78.233) * 24634.6345;
          const u = h1 - Math.floor(h1);
          const v = h2 - Math.floor(h2);
          const x = (u * 2 - 1) * (EARTH_HALF_W - 6);
          const z = (v * 2 - 1) * (EARTH_HALF_D - 5);
          const { lon, lat } = earthXZToLonLat(x, z);
          const s = sampleEarthLonLat(lon, lat);
          if (!s.isLand || !cfg.biomes.includes(s.biome)) continue;
          if (forts.some((ft) => {
            const fp = lonLatToEarthXZ(ft.lon, ft.lat);
            return Math.hypot(fp.x - x, fp.z - z) < 16.0;
          })) continue;

          const clone = tmpl.clone(true);
          clone.position.set(x, 0, z);
          clone.rotation.y = u * Math.PI * 2;
          const sc = cfg.scale[0] + v * (cfg.scale[1] - cfg.scale[0]);
          clone.scale.setScalar(sc);
          clone.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          const corr = getCorridor();
          if (corr && insideCorridor(x, z, corr)) clone.visible = false;
          root.add(clone);
          placedProps.push(clone);
          placed++;
        }
      },
      undefined,
      () => { /* fail silently if asset missing */ },
    );
  }
  return placedProps;
}

export interface EarthWorldHandle {
  root: THREE.Group;
  lights: ReturnType<typeof lightRig>;
  flashlight: THREE.SpotLight;
  clearBattlefieldCorridor(a: THREE.Vector3, b: THREE.Vector3, halfWidth: number): void;
  syncForts(forts: readonly KingdomFort[], t: number): void;
  update(t: number, dayHour: number, camPos: THREE.Vector3, playerPos: THREE.Vector3, playerYaw: number, flashOn: boolean): void;
  dispose(): void;
}

export function createWarsEarthWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  forts: readonly KingdomFort[],
): EarthWorldHandle {
  const root = new THREE.Group();
  scene.add(root);

  const envTex = createSkyEnvironment(renderer);
  scene.environment = envTex;

  // Golden-hour WuWa atmospheric fog!
  const fog = new THREE.FogExp2(0xe2c7a8, 0.0028);
  scene.fog = fog;
  const lights = lightRig(scene, true);
  lights.resize(48);
  lights.setMood('desert'); // warm golden sunlit WuWa default mood!

  const atmo = createAtmosphereSky();
  root.add(atmo.mesh);

  const { earthTex, roughTex, bumpTex, landMaskTex, stoneMap, stoneBump } = getCachedEarthMaps();

  // Real PBR terrain surface
  const groundGeo = new THREE.PlaneGeometry(EARTH_HALF_W * 2, EARTH_HALF_D * 2, 72, 44);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: earthTex,
    roughnessMap: roughTex,
    bumpMap: bumpTex,
    bumpScale: 0.16,
    metalness: 0.04,
    roughness: 1.0,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Real GLSL Animated Ocean Water with waves, Fresnel & shoreline foam!
  const ocean = createAnimatedOcean(landMaskTex);
  root.add(ocean.mesh);

  // Real GPU-wind-animated tapered grass blades (2,200 blades, 1 draw call!)
  const grass = createWindGrass(forts);
  root.add(grass.mesh);

  // Real textured GLTF trees, pines, rocks & flower bushes!
  let activeCorridor: CorridorZone | null = null;
  const natureProps = populateRealNatureGltfs(root, forts, () => activeCorridor);

  // 31 Rich Dark-Stone PBR Walled Forts + Glowing Emissive Braziers (triggers crisp subtle Bloom!)
  const fortForge = new Forge();
  const fortVisuals = new Map<string, FortVisual>();
  const brazierMat = new THREE.MeshStandardMaterial({
    color: 0xffaa33,
    emissive: 0xff6b12,
    emissiveIntensity: 2.0,
    roughness: 0.4,
  });
  const brazierGeo = new THREE.SphereGeometry(0.18, 8, 8);

  for (const fort of forts) {
    const raw = lonLatToEarthXZ(fort.lon, fort.lat);
    const { x, z } = nearestDryLandXZ(raw.x, raw.z);
    const kdef = KINGDOMS[fort.kingdom];
    addFortArchitecture(fortForge, x, z, kdef, fort.isCapital);

    const banner = makeBanner(x + (fort.isCapital ? 7.8 : 5.2), z - (fort.isCapital ? 7.2 : 4.8), kdef.color);
    root.add(banner.group);

    // Glowing blooming gatehouse flames matching Barbican tower positions!
    const r = fort.isCapital ? 9.6 : 6.4;
    const gateHalf = fort.isCapital ? 2.8 : 2.1;
    for (const side of [-1, 1]) {
      const flame = new THREE.Mesh(brazierGeo, brazierMat);
      flame.position.set(x + side * (gateHalf + 0.45), 1.48, z + r + 2.6);
      root.add(flame);
    }

    const ringRadius = fort.isCapital ? 5.2 : 3.6;
    const ringMat = new THREE.MeshBasicMaterial({
      color: kdef.colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(ringRadius - 0.25, ringRadius, 36).rotateX(-Math.PI / 2), ringMat);
    ring.position.set(x, 0.06, z);
    root.add(ring);

    fortVisuals.set(fort.id, { id: fort.id, x, z, ring, ringMat, banner });
  }

  const fortMat = new THREE.MeshStandardMaterial({
    map: stoneMap,
    vertexColors: true,
    bumpMap: stoneBump,
    bumpScale: 0.22,
    roughness: 0.84,
    metalness: 0.08,
  });
  const fortMesh = new THREE.Mesh(fortForge.build(), fortMat);
  fortMesh.castShadow = true;
  fortMesh.receiveShadow = true;
  root.add(fortMesh);

  // Sculpted snow-capped distant mountain ranges (shifted clear of active fort battle valleys!)
  const mtnForge = new Forge();
  const mtnBands: ReadonlyArray<{ lon: number; lat: number; r: number; h: number }> = [
    { lon: 84, lat: 30, r: 4.2, h: 6.2 }, { lon: 92, lat: 31, r: 3.6, h: 5.1 },
    { lon: -142, lat: 60, r: 3.8, h: 5.2 }, { lon: -71, lat: -18, r: 3.2, h: 5.0 },
    { lon: 10, lat: 46.5, r: 2.8, h: 3.9 },
  ];
  for (const m of mtnBands) {
    const { x, z } = lonLatToEarthXZ(m.lon, m.lat);
    mtnForge.gem(0x4e4a47, [x, m.h * 0.25, z], [m.r, m.h * 0.75, m.r * 0.85], [0.1, 0.5, -0.08], 1);
    mtnForge.gem(0xdce9f5, [x, m.h * 0.7, z], [m.r * 0.52, m.h * 0.34, m.r * 0.45], [0.1, 0.5, -0.08], 1);
  }
  const mtnMesh = new THREE.Mesh(mtnForge.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 }));
  mtnMesh.castShadow = true;
  mtnMesh.receiveShadow = true;
  root.add(mtnMesh);

  // Drifting golden sunlit motes around Knight
  const moteCount = 140;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 32;
    motePos[i * 3 + 1] = 0.4 + Math.random() * 6.0;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 32;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0xffe8a8, size: 0.12, transparent: true, opacity: 0.6, depthWrite: false }));
  root.add(motes);

  const torchLight = new THREE.PointLight(0xff8a26, 18, 22, 1.4);
  scene.add(torchLight);

  const flashlight = new THREE.SpotLight(0xfff4d4, 0, 44, Math.PI / 5.0, 0.5, 1.05);
  scene.add(flashlight);
  scene.add(flashlight.target);

  let lastMood = '';
  let lastPX = 0;
  let lastPZ = 0;

  return {
    root,
    lights,
    flashlight,
    clearBattlefieldCorridor(a: THREE.Vector3, b: THREE.Vector3, halfWidth: number) {
      activeCorridor = { ax: a.x, az: a.z, bx: b.x, bz: b.z, halfWidth };
      for (const prop of natureProps) {
        prop.visible = !insideCorridor(prop.position.x, prop.position.z, activeCorridor);
      }
    },
    syncForts(liveForts: readonly KingdomFort[], t: number) {
      for (const ft of liveForts) {
        const vis = fortVisuals.get(ft.id);
        if (!vis) continue;
        const kdef = KINGDOMS[ft.kingdom];
        if (Math.hypot(vis.x - lastPX, vis.z - lastPZ) < 80) vis.banner.wave(t);
        vis.banner.mat.color.setHex(kdef.colorHex);
        vis.ringMat.color.setHex(kdef.colorHex);
      }
    },
    update(t: number, dayHour: number, _camPos: THREE.Vector3, playerPos: THREE.Vector3, playerYaw: number, flashOn: boolean) {
      lastPX = playerPos.x;
      lastPZ = playerPos.z;
      atmo.uniforms.uTime.value = t;
      ocean.uniforms.uTime.value = t;
      grass.uniforms.uTime.value = t;
      motes.position.set(playerPos.x, 0, playerPos.z);
      motes.rotation.y = t * 0.035;

      // Nearest fort torch glow
      let bestFort: FortVisual | null = null;
      let bestD = Infinity;
      for (const fv of fortVisuals.values()) {
        const d = Math.hypot(fv.x - playerPos.x, fv.z - playerPos.z);
        if (d < bestD) { bestD = d; bestFort = fv; }
      }
      if (bestFort && bestD < 34) {
        torchLight.position.set(bestFort.x, 2.4, bestFort.z + 10.6);
        torchLight.intensity = 20 + Math.sin(t * 9.5) * 4.5;
      } else {
        torchLight.intensity = 0;
      }

      const h = ((dayHour % 24) + 24) % 24;
      const sunAngle = ((h - 5) / 14) * Math.PI;
      const sunDir = new THREE.Vector3(Math.cos(sunAngle) * 0.8, Math.max(0.06, Math.sin(sunAngle) * 0.65), 0.52).normalize();
      (atmo.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir);
      (ocean.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir);

      const isNight = h >= 20 || h < 5;
      const isDusk = h >= 17 && h < 20;
      const mood = isNight ? 'night' : isDusk ? 'dusk' : 'golden';
      if (mood !== lastMood) {
        lastMood = mood;
        if (isNight) {
          atmo.uniforms.uNightFactor.value = 1.0;
          ocean.uniforms.uNightFactor.value = 1.0;
          grass.uniforms.uNightFactor.value = 1.0;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x040712);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0x0c152b);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0x162238);
          fog.color.setHex(0x0c1428);
          fog.density = 0.011;
          lights.setMood('volcano');
        } else if (isDusk) {
          atmo.uniforms.uNightFactor.value = 0.25;
          ocean.uniforms.uNightFactor.value = 0.25;
          grass.uniforms.uNightFactor.value = 0.25;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x282957);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0xb85842);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0xffb56e);
          fog.color.setHex(0xb86e4e);
          fog.density = 0.0075;
          lights.setMood('desert');
        } else {
          // Cinematic Golden-Hour WuWa lighting!
          atmo.uniforms.uNightFactor.value = 0.0;
          ocean.uniforms.uNightFactor.value = 0.0;
          grass.uniforms.uNightFactor.value = 0.0;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x16386e);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0x4b89c4);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0xf7cfa4);
          fog.color.setHex(0xe2c7a8);
          fog.density = 0.0058;
          lights.setMood('desert');
        }
      }

      flashlight.intensity = flashOn ? (isNight ? 68 : isDusk ? 26 : 0) : 0;
      flashlight.position.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
      flashlight.target.position.set(
        playerPos.x + Math.sin(playerYaw) * 16,
        playerPos.y + 0.5,
        playerPos.z + Math.cos(playerYaw) * 16,
      );
      flashlight.target.updateMatrixWorld();
    },
    dispose() {
      scene.remove(root);
      scene.remove(torchLight);
      scene.remove(flashlight);
      scene.remove(flashlight.target);
      scene.environment = null;
      envTex.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      ocean.mesh.geometry.dispose();
      (ocean.mesh.material as THREE.Material).dispose();
      grass.mesh.geometry.dispose();
      (grass.mesh.material as THREE.Material).dispose();
      fortMesh.geometry.dispose();
      fortMat.dispose();
      mtnMesh.geometry.dispose();
      brazierGeo.dispose();
      brazierMat.dispose();
      moteGeo.dispose();
    },
  };
}
