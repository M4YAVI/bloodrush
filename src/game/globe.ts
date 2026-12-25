import type { Game } from './engine';
import { COUNTRIES, COUNTRY_ORDER, MAP_H, MAP_W, SOVEREIGN_COUNTRIES } from './world';
import { EARTH_CONTINENT_PINS, sampleEarthLonLat } from './earthMap';
import { clamp, hash2, mkCanvas, normAng, smoothstep, TAU, vnoise } from './util';

const FONT = "'Oswald','Arial Narrow','Helvetica Neue',sans-serif";
const TEX_W = 1024;
const TEX_H = 512;
const GLOBE_BUF = 384;
const LAT_SPAN = 1.18; // ~67.6°N to 67.6°S wider Earth-like continent span with polar ice caps
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 2.6;
const MAX_PITCH = 1.08;

export interface GlobeState {
  yaw: number;
  pitch: number;
  zoom: number;
  targetYaw: number | null;
  targetPitch: number | null;
  velYaw: number;
  velPitch: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
}

export function createGlobeState(): GlobeState {
  return {
    yaw: 0,
    pitch: 0.1,
    zoom: 1.0,
    targetYaw: null,
    targetPitch: null,
    velYaw: 0,
    velPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  };
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  x: number;
  y: number;
  z: number;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  alpha: number;
}

const STARS: readonly Star[] = Array.from({ length: 130 }, (_, i) => ({
  x: hash2(i, 1, 907),
  y: hash2(i, 2, 907),
  r: 0.6 + hash2(i, 3, 907) * 1.4,
  phase: hash2(i, 4, 907) * TAU,
  alpha: 0.25 + hash2(i, 5, 907) * 0.65,
}));

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function worldToLonLat(wx: number, wy: number): { lon: number; lat: number } {
  const u = clamp(wx / MAP_W, 0, 1);
  const v = clamp(wy / MAP_H, 0, 1);
  return {
    lon: (u - 0.5) * TAU,
    lat: (0.5 - v) * 2 * LAT_SPAN,
  };
}

/**
 * Exact inverse of GlobeRenderer's orthographic projection.
 * Maps a logical screen click (sx, sy) on the atlas globe back to world (x, y),
 * or returns null if the click fell outside the visible hemisphere.
 */
export function screenToWorldOnGlobe(
  state: GlobeState,
  sx: number,
  sy: number,
  lw: number,
  lh: number,
): { x: number; y: number } | null {
  const sideW = lw >= 1180 ? 390 : 320;
  const padX = lw >= 1180 ? 44 : 24;
  const availW = lw - sideW - padX * 3;
  const availH = lh - 138;
  const baseR = clamp(Math.min(availW * 0.48, availH * 0.48), 185, 348);
  const R = baseR * state.zoom;
  const cx = padX + availW * 0.5;
  const cy = 78 + availH * 0.5;

  const vx = (sx - cx) / R;
  const vy = (cy - sy) / R;
  const r2 = vx * vx + vy * vy;
  if (r2 > 1.0) return null;
  const vz = Math.sqrt(Math.max(0, 1 - r2));

  const cosP = Math.cos(state.pitch);
  const sinP = Math.sin(state.pitch);
  const cosY = Math.cos(state.yaw);
  const sinY = Math.sin(state.yaw);

  // Inverse X rotation by -pitch
  const x1 = vx;
  const y1 = vy * cosP + vz * sinP;
  const z1 = -vy * sinP + vz * cosP;

  // Inverse Y rotation by -yaw
  const x = x1 * cosY + z1 * sinY;
  const y = y1;
  const z = -x1 * sinY + z1 * cosY;

  const lat = Math.asin(clamp(y, -1, 1));
  const lon = Math.atan2(x, z);

  const u = clamp(lon / TAU + 0.5, 0.004, 0.996);
  const v = clamp(0.5 - lat / (2 * LAT_SPAN), 0.01, 0.99);
  return { x: u * MAP_W, y: v * MAP_H };
}

function lonLatToVec(lon: number, lat: number, out: Vec3) {
  const cosLat = Math.cos(lat);
  out.x = cosLat * Math.sin(lon);
  out.y = Math.sin(lat);
  out.z = cosLat * Math.cos(lon);
}

export function focusGlobeOnWorld(state: GlobeState, wx: number, wy: number, immediate = true) {
  const { lon, lat } = worldToLonLat(wx, wy);
  const clampedPitch = clamp(lat, -MAX_PITCH, MAX_PITCH);
  state.velYaw = 0;
  state.velPitch = 0;
  if (immediate) {
    state.yaw = lon;
    state.pitch = clampedPitch;
    state.targetYaw = null;
    state.targetPitch = null;
  } else {
    state.targetYaw = lon;
    state.targetPitch = clampedPitch;
  }
}

export function zoomGlobe(state: GlobeState, deltaY: number) {
  const step = deltaY > 0 ? -0.14 : 0.14;
  state.zoom = clamp(state.zoom + step * state.zoom * 0.85, MIN_ZOOM, MAX_ZOOM);
}

export function updateGlobe(state: GlobeState, dt: number) {
  if (state.dragging) return;
  if (state.targetYaw !== null && state.targetPitch !== null) {
    const k = clamp(dt * 8, 0, 1);
    const dy = normAng(state.targetYaw - state.yaw);
    const dp = state.targetPitch - state.pitch;
    state.yaw = normAng(state.yaw + dy * k);
    state.pitch = clamp(state.pitch + dp * k, -MAX_PITCH, MAX_PITCH);
    if (Math.abs(dy) < 0.002 && Math.abs(dp) < 0.002) {
      state.yaw = state.targetYaw;
      state.pitch = state.targetPitch;
      state.targetYaw = null;
      state.targetPitch = null;
    }
    return;
  }
  if (Math.abs(state.velYaw) > 0.0005 || Math.abs(state.velPitch) > 0.0005) {
    state.yaw = normAng(state.yaw + state.velYaw * dt);
    state.pitch = clamp(state.pitch + state.velPitch * dt, -MAX_PITCH, MAX_PITCH);
    const damp = Math.exp(-5.5 * dt);
    state.velYaw *= damp;
    state.velPitch *= damp;
  }
}

function rectsOverlap(a: Rect, b: Rect, pad = 4): boolean {
  return !(a.x1 + pad < b.x0 || a.x0 - pad > b.x1 || a.y1 + pad < b.y0 || a.y0 - pad > b.y1);
}

function canPlace(placed: Rect[], r: Rect, pad = 4): boolean {
  for (let i = 0; i < placed.length; i++) {
    if (rectsOverlap(placed[i], r, pad)) return false;
  }
  placed.push(r);
  return true;
}

class GlobeRenderer {
  private texCanvas: HTMLCanvasElement;
  private texCtx: CanvasRenderingContext2D;
  private texPixels: Uint8ClampedArray | null = null;
  private texVersion = -1;
  private texWorldRef: object | null = null;

  private sphereCanvas: HTMLCanvasElement;
  private sphereCtx: CanvasRenderingContext2D;
  private sphereImg: ImageData;

  private lastYaw = NaN;
  private lastPitch = NaN;
  private lastSunLon = NaN;
  private lastTexVersion = -1;
  private lastCloudBucket = -1;

  // Scratch vectors to avoid per-frame allocations
  private vTmp: Vec3 = { x: 0, y: 0, z: 0 };

  constructor() {
    this.texCanvas = mkCanvas(TEX_W, TEX_H);
    this.texCtx = this.texCanvas.getContext('2d')!;
    this.sphereCanvas = mkCanvas(GLOBE_BUF, GLOBE_BUF);
    this.sphereCtx = this.sphereCanvas.getContext('2d')!;
    this.sphereImg = this.sphereCtx.createImageData(GLOBE_BUF, GLOBE_BUF);
  }

  private bakeTexture(g: Game) {
    const isEarth = g.world.planet === 'earth';
    const mm = g.world.minimap;
    const cm = g.world.countryMap;
    const mw = mm.width;
    const mh = mm.height;
    const cw = cm?.width ?? 0;
    const ch = cm?.height ?? 0;

    // Sample minimap & countryMap into flat pixel buffers once per war border change
    const mmCv = mkCanvas(TEX_W, Math.floor(TEX_H * 0.68));
    const mmCtx = mmCv.getContext('2d')!;
    mmCtx.drawImage(mm, 0, 0, mw, mh, 0, 0, mmCv.width, mmCv.height);
    const mmData = mmCtx.getImageData(0, 0, mmCv.width, mmCv.height).data;

    let cmData: Uint8ClampedArray | null = null;
    if (cm && cw > 0 && ch > 0) {
      const cmCv = mkCanvas(TEX_W, mmCv.height);
      const cmCtx = cmCv.getContext('2d')!;
      cmCtx.drawImage(cm, 0, 0, cw, ch, 0, 0, cmCv.width, cmCv.height);
      cmData = cmCtx.getImageData(0, 0, cmCv.width, cmCv.height).data;
    }

    const out = this.texCtx.createImageData(TEX_W, TEX_H);
    const dst = out.data;
    const bandH = mmCv.height;

    if (isEarth) {
      // High-craft REAL-WORLD EARTH equirectangular satellite globe texture!
      for (let ty = 0; ty < TEX_H; ty++) {
        const latRad = (0.5 - (ty + 0.5) / TEX_H) * Math.PI;
        const latDeg = (latRad * 180) / Math.PI;
        const vRaw = (LAT_SPAN - latRad) / (2 * LAT_SPAN);
        const sy = clamp(Math.floor(vRaw * bandH), 0, bandH - 1);

        for (let tx = 0; tx < TEX_W; tx++) {
          const lonDeg = ((tx + 0.5) / TEX_W - 0.5) * 360;
          const s = sampleEarthLonLat(lonDeg, latDeg);
          let r = s.r;
          let gr = s.g;
          let b = s.b;

          // Overlay crisp translucent political faction tint ONLY on land (keeps real oceans & shores crisp!)
          if (s.isLand && cmData && vRaw >= 0 && vRaw <= 1) {
            const si = (sy * TEX_W + tx) * 4;
            const ca = cmData[si + 3] / 255;
            if (ca > 0.05) {
              const blend = clamp(ca * 0.42, 0, 0.46);
              r = r * (1 - blend) + cmData[si] * blend;
              gr = gr * (1 - blend) + cmData[si + 1] * blend;
              b = b * (1 - blend) + cmData[si + 2] * blend;
            }
          }

          const p = (ty * TEX_W + tx) * 4;
          dst[p] = clamp(Math.round(r), 0, 255);
          dst[p + 1] = clamp(Math.round(gr), 0, 255);
          dst[p + 2] = clamp(Math.round(b), 0, 255);
          dst[p + 3] = 255;
        }
      }

      this.texCtx.putImageData(out, 0, 0);
      this.texPixels = dst;
      this.texVersion = g.world.countryVersion;
      this.texWorldRef = g.world;
      this.lastTexVersion = -1;
      return;
    }

    for (let ty = 0; ty < TEX_H; ty++) {
      const lat = (0.5 - (ty + 0.5) / TEX_H) * Math.PI;
      const absLat = Math.abs(lat);
      const vRaw = (LAT_SPAN - lat) / (2 * LAT_SPAN); // 0 = north rim, 1 = south rim

      for (let tx = 0; tx < TEX_W; tx++) {
        const u = (tx + 0.5) / TEX_W;
        // Seamless periodic noise around longitude (period = 12, 24)
        const nMacro = vnoise(u * 12, ty / TEX_H * 6, 41, 12);
        const nMid = vnoise(u * 24, ty / TEX_H * 12, 97, 24);
        const nFine = vnoise(u * 48, ty / TEX_H * 24, 151, 48);
        const coastWarp = (nMacro - 0.5) * 0.14 + (nMid - 0.5) * 0.06 + (nFine - 0.5) * 0.025;

        // Distance inside the habitable continent belt (> 0 = land, < 0 = ocean)
        const edgeDist = Math.min(vRaw, 1 - vRaw);
        // Sculpt gentle organic outer coastline around polar rims with continuous wrap (no hard vertical cut!)
        const seamDist = Math.min(u, 1 - u);
        const seamChannel = seamDist * 14 + (nMid - 0.5) * 0.28 + (nFine - 0.5) * 0.12;
        const landMask = edgeDist + coastWarp * 0.38;
        const isLand = landMask > -0.014 && vRaw >= -0.045 && vRaw <= 1.045;

        const p = (ty * TEX_W + tx) * 4;

        // Base deep ocean with bathymetry variation
        const depth = clamp(0.35 + nMacro * 0.4 + nMid * 0.25, 0, 1);
        let r = 8 + depth * 18;
        let gr = 32 + depth * 36;
        let b = 62 + depth * 54;

        // Coastal turquoise shelf outside continents
        if (!isLand) {
          const shelf = smoothstep(-0.075, -0.008, Math.min(landMask, seamChannel * 0.12 - 0.04));
          if (shelf > 0.01) {
            r += shelf * 18;
            gr += shelf * 58;
            b += shelf * 68;
          }
          // Subtle scattered ocean islands at mid-latitudes
          const island = nMid * 0.65 + nFine * 0.35;
          if (absLat < 1.18 && island > 0.84) {
            const k = smoothstep(0.84, 0.9, island);
            r = r * (1 - k) + 52 * k;
            gr = gr * (1 - k) + 92 * k;
            b = b * (1 - k) + 54 * k;
          }
        } else {
          // Sample real terrain minimap + political country borders
          const sy = clamp(Math.floor(vRaw * bandH), 0, bandH - 1);
          const si = (sy * TEX_W + tx) * 4;
          r = mmData[si];
          gr = mmData[si + 1];
          b = mmData[si + 2];

          // Subtle topographic darkening so political borders pop sharply like a real atlas globe
          r *= 0.82;
          gr *= 0.86;
          b *= 0.82;

          if (cmData) {
            const ca = cmData[si + 3] / 255;
            if (ca > 0.02) {
              const blend = clamp(ca * 0.88, 0, 0.92);
              r = r * (1 - blend) + cmData[si] * blend;
              gr = gr * (1 - blend) + cmData[si + 1] * blend;
              b = b * (1 - blend) + cmData[si + 2] * blend;
            }
          }

          // Crisp sandy/coastal rim right at the continent shoreline
          if (landMask < 0.014 || seamChannel < 0.145) {
            const edgeK = 0.55;
            r = r * (1 - edgeK) + 190 * edgeK;
            gr = gr * (1 - edgeK) + 215 * edgeK;
            b = b * (1 - edgeK) + 205 * edgeK;
          }
        }

        // Polar ice caps (Arctic & Antarctic) wrapping cleanly around the top & bottom poles
        const iceThreshold = 1.24 + (nMacro - 0.5) * 0.12 + (nMid - 0.5) * 0.05;
        if (absLat > iceThreshold - 0.08) {
          const iceK = smoothstep(iceThreshold - 0.08, iceThreshold + 0.06, absLat);
          const snow = 0.88 + nFine * 0.12;
          r = r * (1 - iceK) + (214 * snow) * iceK;
          gr = gr * (1 - iceK) + (232 * snow) * iceK;
          b = b * (1 - iceK) + (246 * snow) * iceK;
        }

        dst[p] = clamp(Math.round(r), 0, 255);
        dst[p + 1] = clamp(Math.round(gr), 0, 255);
        dst[p + 2] = clamp(Math.round(b), 0, 255);
        dst[p + 3] = 255;
      }
    }

    this.texCtx.putImageData(out, 0, 0);
    this.texPixels = dst;
    this.texVersion = g.world.countryVersion;
    this.texWorldRef = g.world;
    this.lastTexVersion = -1; // Force sphere raster refresh
  }

  private renderSphere(yaw: number, pitch: number, sunLon: number, cloudShift: number) {
    const tex = this.texPixels;
    if (!tex) return;

    const dst = this.sphereImg.data;
    const S = GLOBE_BUF;
    const half = S * 0.5;
    const invR = 1 / (half - 1);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    // Sun direction vector (gentle axial tilt so poles catch warm sunlight too)
    const sunLat = 0.24;
    const cosSL = Math.cos(sunLat);
    const sunX = cosSL * Math.sin(sunLon);
    const sunY = Math.sin(sunLat);
    const sunZ = cosSL * Math.cos(sunLon);

    for (let py = 0; py < S; py++) {
      const vy = (half - py - 0.5) * invR;
      const vy2 = vy * vy;
      const rowOff = py * S * 4;

      for (let px = 0; px < S; px++) {
        const vx = (px + 0.5 - half) * invR;
        const r2 = vx * vx + vy2;
        const idx = rowOff + px * 4;

        if (r2 > 1.0) {
          dst[idx + 3] = 0;
          continue;
        }

        const vz = Math.sqrt(1 - r2);
        // Smooth antialiased limb alpha over last ~1.5px
        const limbAlpha = r2 > 0.985 ? clamp((1.0 - r2) / 0.015, 0, 1) : 1;

        // Inverse rotation: screen view -> unit sphere world coords
        const x1 = vx;
        const y1 = vy * cosP + vz * sinP;
        const z1 = -vy * sinP + vz * cosP;
        const sx = x1 * cosY + z1 * sinY;
        const sy = y1;
        const sz = -x1 * sinY + z1 * cosY;

        const lon = Math.atan2(sx, sz);
        const lat = Math.asin(clamp(sy, -1, 1));

        // Equirectangular texture sample
        const uf = lon / TAU + 0.5;
        const vf = 0.5 - lat / Math.PI;
        const tx = ((Math.floor(uf * TEX_W) % TEX_W) + TEX_W) % TEX_W;
        const ty = clamp(Math.floor(vf * TEX_H), 0, TEX_H - 1);
        const ti = (ty * TEX_W + tx) * 4;

        let r = tex[ti];
        let gr = tex[ti + 1];
        let b = tex[ti + 2];

        // Subtle drifting cloud wisps (cheap seamless hash noise)
        const cu = (uf + cloudShift) * 8;
        const cv = vf * 4;
        const cloud = vnoise(cu, cv, 613, 8) * 0.62 + vnoise(cu * 2, cv * 2, 739, 16) * 0.38;
        if (cloud > 0.67) {
          const ck = smoothstep(0.67, 0.88, cloud) * 0.32;
          r = r * (1 - ck) + 235 * ck;
          gr = gr * (1 - ck) + 244 * ck;
          b = b * (1 - ck) + 255 * ck;
        }

        // Day/night terminator shading (kept brightly legible on night side for tactical map use!)
        const ndl = sx * sunX + sy * sunY + sz * sunZ;
        const day = smoothstep(-0.22, 0.32, ndl);
        const light = 0.52 + day * 0.58;
        r *= light;
        gr *= light;
        b *= light + (1 - day) * 0.08;

        // Subtle warm twilight band right along the terminator
        const twi = Math.max(0, 1 - Math.abs(ndl + 0.02) * 7.5);
        if (twi > 0.01) {
          r += twi * 22;
          gr += twi * 8;
          b -= twi * 6;
        }

        // Soft specular sun glint on the planet surface
        if (ndl > 0.5 && vz > 0.25) {
          const spec = Math.pow(clamp((ndl * 0.65 + vz * 0.35), 0, 1), 16) * 0.16;
          r += spec * 255;
          gr += spec * 245;
          b += spec * 235;
        }

        // Rayleigh atmospheric blue Fresnel rim glow
        const rim = Math.pow(1 - vz, 2.8);
        const rimStrength = rim * (0.48 + day * 0.36);
        r = r * (1 - rimStrength) + 96 * rimStrength;
        gr = gr * (1 - rimStrength) + 186 * rimStrength;
        b = b * (1 - rimStrength) + 255 * rimStrength;

        dst[idx] = clamp(Math.round(r), 0, 255);
        dst[idx + 1] = clamp(Math.round(gr), 0, 255);
        dst[idx + 2] = clamp(Math.round(b), 0, 255);
        dst[idx + 3] = Math.round(limbAlpha * 255);
      }
    }

    this.sphereCtx.putImageData(this.sphereImg, 0, 0);
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.lastSunLon = sunLon;
    this.lastTexVersion = this.texVersion;
    this.lastCloudBucket = Math.floor(cloudShift * 400);
  }

  private projectLonLat(
    lon: number,
    lat: number,
    cx: number,
    cy: number,
    R: number,
    cosY: number,
    sinY: number,
    cosP: number,
    sinP: number,
  ): Projected {
    lonLatToVec(lon, lat, this.vTmp);
    const x1 = this.vTmp.x * cosY - this.vTmp.z * sinY;
    const z1 = this.vTmp.x * sinY + this.vTmp.z * cosY;
    const y1 = this.vTmp.y;
    const vx = x1;
    const vy = y1 * cosP - z1 * sinP;
    const vz = y1 * sinP + z1 * cosP;
    return {
      x: cx + vx * R,
      y: cy - vy * R,
      z: vz,
    };
  }

  private projectWorld(
    wx: number,
    wy: number,
    cx: number,
    cy: number,
    R: number,
    cosY: number,
    sinY: number,
    cosP: number,
    sinP: number,
  ): Projected {
    const { lon, lat } = worldToLonLat(wx, wy);
    return this.projectLonLat(lon, lat, cx, cy, R, cosY, sinY, cosP, sinP);
  }

  private drawGraticule(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    R: number,
    cosY: number,
    sinY: number,
    cosP: number,
    sinP: number,
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();

    // Meridians every 30°
    for (let deg = -180; deg < 180; deg += 30) {
      const lon = (deg * Math.PI) / 180;
      const isPrime = deg === 0;
      const isSeam = deg === -180;
      ctx.strokeStyle = isSeam
        ? 'rgba(125, 211, 252, 0.34)'
        : isPrime
          ? 'rgba(255, 255, 255, 0.16)'
          : 'rgba(255, 255, 255, 0.085)';
      ctx.lineWidth = isSeam ? 1.4 : isPrime ? 1.1 : 0.8;
      ctx.setLineDash(isSeam ? [5, 5] : []);
      ctx.beginPath();
      let drawing = false;
      for (let latDeg = -85; latDeg <= 85; latDeg += 4) {
        const pt = this.projectLonLat(lon, (latDeg * Math.PI) / 180, cx, cy, R, cosY, sinY, cosP, sinP);
        if (pt.z > 0) {
          if (!drawing) {
            ctx.moveTo(pt.x, pt.y);
            drawing = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Parallels every 30° + equator emphasis + polar circles
    for (const latDeg of [-60, -30, 0, 30, 60]) {
      const lat = (latDeg * Math.PI) / 180;
      const isEq = latDeg === 0;
      ctx.strokeStyle = isEq ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = isEq ? 1.15 : 0.8;
      ctx.beginPath();
      let drawing = false;
      for (let lonDeg = -180; lonDeg <= 180; lonDeg += 4) {
        const pt = this.projectLonLat((lonDeg * Math.PI) / 180, lat, cx, cy, R, cosY, sinY, cosP, sinP);
        if (pt.z > 0) {
          if (!drawing) {
            ctx.moveTo(pt.x, pt.y);
            drawing = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }

    // Subtle North & South pole pins
    const np = this.projectLonLat(0, Math.PI * 0.5, cx, cy, R, cosY, sinY, cosP, sinP);
    if (np.z > 0.08) {
      ctx.fillStyle = 'rgba(224,242,254,0.75)';
      ctx.font = `700 9px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('N', np.x, np.y + 3);
    }
    const sp = this.projectLonLat(0, -Math.PI * 0.5, cx, cy, R, cosY, sinY, cosP, sinP);
    if (sp.z > 0.08) {
      ctx.fillStyle = 'rgba(224,242,254,0.75)';
      ctx.font = `700 9px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('S', sp.x, sp.y + 3);
    }
    ctx.restore();
  }

  draw(g: Game, ctx: CanvasRenderingContext2D, lw: number, lh: number) {
    const state = g.globe;
    const t = g.time;

    // Re-bake equirectangular planetary texture only when world changes or war redraws borders
    if (!this.texPixels || this.texWorldRef !== g.world || this.texVersion !== g.world.countryVersion) {
      this.bakeTexture(g);
    }

    // Full-screen deep-space backdrop with subtle vignette
    ctx.fillStyle = 'rgba(4, 7, 14, 0.92)';
    ctx.fillRect(0, 0, lw, lh);

    // Deterministic twinkling starfield
    for (let i = 0; i < STARS.length; i++) {
      const st = STARS[i];
      const tw = 0.65 + 0.35 * Math.sin(t * 2.1 + st.phase);
      ctx.fillStyle = `rgba(226, 238, 255, ${(st.alpha * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(st.x * lw, st.y * lh, st.r, 0, TAU);
      ctx.fill();
    }

    // Layout: Hero round Earth globe on the left-center + sleek Ledger panel on the right
    const sideW = lw >= 1180 ? 390 : 320;
    const padX = lw >= 1180 ? 44 : 24;
    const availW = lw - sideW - padX * 3;
    const availH = lh - 138;
    const baseR = clamp(Math.min(availW * 0.48, availH * 0.48), 185, 348);
    const R = baseR * state.zoom;
    const cx = padX + availW * 0.5;
    const cy = 78 + availH * 0.5;

    // Header title
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(g.world.planet === 'earth' ? 'TERRA NOVA · NEW EARTH ATLAS' : 'BATTLEWORLD PLANET ATLAS', cx, 42);
    ctx.fillStyle = 'rgba(186, 214, 240, 0.78)';
    ctx.font = `600 11px ${FONT}`;
    const latDeg = Math.round((state.pitch * 180) / Math.PI);
    const lonDeg = Math.round((state.yaw * 180) / Math.PI);
    ctx.fillText(
      `CENTER ${Math.abs(latDeg)}°${latDeg >= 0 ? 'N' : 'S'} · ${Math.abs(lonDeg)}°${lonDeg >= 0 ? 'E' : 'W'}   ·   ZOOM ${state.zoom.toFixed(1)}×`,
      cx,
      60,
    );

    // Outer Rayleigh atmospheric halo
    const halo = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.18);
    halo.addColorStop(0, 'rgba(72, 168, 255, 0.32)');
    halo.addColorStop(0.52, 'rgba(40, 128, 235, 0.14)');
    halo.addColorStop(1, 'rgba(20, 70, 160, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.18, 0, TAU);
    ctx.fill();

    // Update cached orthographic sphere image when rotated, sun moved, clouds drifted, or texture rebuilt
    const sunLon = ((12 - g.dayHour) / 24) * TAU;
    const cloudShift = (t * 0.004) % 1;
    const cloudBucket = Math.floor(cloudShift * 400);
    if (
      Math.abs(state.yaw - this.lastYaw) > 1e-4 ||
      Math.abs(state.pitch - this.lastPitch) > 1e-4 ||
      Math.abs(sunLon - this.lastSunLon) > 0.015 ||
      this.texVersion !== this.lastTexVersion ||
      cloudBucket !== this.lastCloudBucket
    ) {
      this.renderSphere(state.yaw, state.pitch, sunLon, cloudShift);
    }

    // Clip to planet frame area (so zoomed globe stays neatly inside its viewport frame)
    ctx.save();
    const frameX = padX;
    const frameY = 74;
    const frameW = availW;
    const frameH = availH + 8;
    rr(ctx, frameX - 8, frameY - 4, frameW + 16, frameH + 8, 18);
    ctx.clip();

    // Draw the 3D rasterized Earth sphere
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.sphereCanvas, cx - R, cy - R, R * 2, R * 2);

    const cosY = Math.cos(state.yaw);
    const sinY = Math.sin(state.yaw);
    const cosP = Math.cos(state.pitch);
    const sinP = Math.sin(state.pitch);

    // Subtle spherical lat/long graticules
    this.drawGraticule(ctx, cx, cy, R, cosY, sinY, cosP, sinP);

    // Crisp illuminated atmospheric limb border
    ctx.strokeStyle = 'rgba(135, 206, 255, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();

    // Clip surface markers to the visible disk of the planet
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1, 0, TAU);
    ctx.clip();

    // Pulsing actively contested border sectors (front hemisphere only)
    for (let i = 0; i < g.world.sectors.length; i++) {
      const sec = g.world.sectors[i];
      if (sec.progress <= 0.08 && sec.contestFlash <= 0.15) continue;
      const pt = this.projectWorld(sec.x + sec.w * 0.5, sec.y + sec.h * 0.5, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.06) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 9 + sec.id);
      ctx.strokeStyle = sec.isForest ? '#fef08a' : '#ffffff';
      ctx.globalAlpha = (0.35 + pulse * 0.5) * smoothstep(0.06, 0.35, pt.z);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (3.2 + pulse * 3.5) * Math.sqrt(state.zoom), 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Subtle territory ownership rings
    for (const tr of g.world.territories) {
      const pt = this.projectWorld(tr.x, tr.y, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.06) continue;
      const col = COUNTRIES[tr.owner as keyof typeof COUNTRIES]?.color ?? '#9a9a9a';
      ctx.globalAlpha = 0.24 * smoothstep(0.06, 0.3, pt.z);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(5, 7 * state.zoom * (0.65 + pt.z * 0.35)), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.7 * smoothstep(0.06, 0.3, pt.z);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Live armies & entities across the front hemisphere
    for (let i = 0; i < g.enemies.length; i++) {
      const en = g.enemies[i];
      const pt = this.projectWorld(en.x, en.y, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.05) continue;
      ctx.fillStyle =
        en.faction === 'zombie'
          ? 'rgba(132,204,22,0.85)'
          : en.faction === 'axis'
            ? '#ef4444'
            : en.faction === 'ally'
              ? '#2dd4bf'
              : en.faction === 'modern'
                ? '#5aff96'
                : en.faction === 'ancient'
                  ? '#38bdf8'
                  : en.faction === 'wild'
                    ? '#facc15'
                    : en.faction === 'alien'
                      ? '#d946ef'
                      : '#fb923c';
      const sz = en.type === 'trex' ? 3.5 : 2.1;
      ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
    }

    // Sound wave ripples across the globe
    for (const sr of g.soundRings) {
      const pt = this.projectWorld(sr.x, sr.y, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.06) continue;
      const k = clamp(1 - sr.t / sr.maxT, 0, 1);
      ctx.strokeStyle = sr.col;
      ctx.globalAlpha = k * 0.8;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(3, (sr.r / MAP_W) * R * TAU * pt.z), 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Unactivated glowing ally recruitment beacons (sleek & compact so globe stays ultra clean!)
    for (const ac of g.world.allyCamps) {
      const pt = this.projectWorld(ac.beaconX, ac.beaconY, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.06) continue;
      ctx.fillStyle = ac.activated ? 'rgba(52,245,168,0.28)' : 'rgba(52,245,168,0.82)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ac.activated ? 1.6 : 2.3, 0, TAU);
      ctx.fill();
      if (!ac.activated) {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }
    }

    // Sovereign Nation Forts (diamonds + birth pulses)
    for (const fort of g.world.allForts) {
      const pt = this.projectWorld(fort.x, fort.y, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.06) continue;
      const col = COUNTRIES[fort.owner].color;
      if (fort.birthPulse > 0.05) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = fort.birthPulse * 0.85;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4 + (1 - fort.birthPulse) * 14, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const r = fort.isCapital ? 5.2 : 3.4;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - r);
      ctx.lineTo(pt.x + r, pt.y);
      ctx.lineTo(pt.x, pt.y + r);
      ctx.lineTo(pt.x - r, pt.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = fort.isCapital ? '#fff' : '#000';
      ctx.lineWidth = fort.isCapital ? 1.4 : 0.9;
      ctx.stroke();
    }

    // Extraction beacon on the globe
    const extPt = this.projectWorld(g.world.extract.x, g.world.extract.y, cx, cy, R, cosY, sinY, cosP, sinP);
    if (extPt.z > 0.02) {
      const ep = 0.5 + 0.5 * Math.sin(t * 4.5);
      ctx.fillStyle = `rgba(110, 255, 165, ${(0.35 + ep * 0.45).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(extPt.x, extPt.y, 7 + ep * 4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#052e16';
      ctx.font = `700 9px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('H', extPt.x, extPt.y + 3);
    }

    // --- BIG RED TITAN TRACKER DOTS on the globe/teleport map!
    for (let i = 0; i < g.enemies.length; i++) {
      const en = g.enemies[i];
      if (en.dead || en.faction !== 'titan') continue;
      const tPt = this.projectWorld(en.x, en.y, cx, cy, R, cosY, sinY, cosP, sinP);
      if (tPt.z <= 0.02) continue;
      const isColossus = en.type === 'titan_colossus';
      const pulse = 0.5 + 0.5 * Math.sin(t * 6.5 + en.id);
      const rDot = isColossus ? 8.5 : 4.8;
      // Outer radar ping ring (subtle on normal Titans, crisp beacon on Colossus bosses)
      ctx.save();
      if (isColossus) {
        ctx.strokeStyle = `rgba(255,40,40,${(0.35 + pulse * 0.55).toFixed(2)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(tPt.x, tPt.y, rDot + 4 + pulse * 8, 0, TAU);
        ctx.stroke();
      }
      // Clean glowing red tracker dot
      ctx.fillStyle = '#ff1a1a';
      ctx.strokeStyle = '#fff5f5';
      ctx.lineWidth = isColossus ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.arc(tPt.x, tPt.y, rDot, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (isColossus) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 8px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('BOSS', tPt.x, tPt.y + 2.8);
      }
      ctx.restore();
    }

    // Player marker oriented accurately along tangent heading on sphere
    const p = g.player;
    const pPt = this.projectWorld(p.x, p.y, cx, cy, R, cosY, sinY, cosP, sinP);
    if (pPt.z > 0.02) {
      const fwd = this.projectWorld(
        p.x + Math.cos(p.ang) * 400,
        p.y + Math.sin(p.ang) * 400,
        cx,
        cy,
        R,
        cosY,
        sinY,
        cosP,
        sinP,
      );
      const heading = Math.atan2(fwd.y - pPt.y, fwd.x - pPt.x);
      ctx.save();
      ctx.translate(pPt.x, pPt.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 11 + Math.sin(t * 5) * 2, 0, TAU);
      ctx.stroke();
      ctx.rotate(heading);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -5.5);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end disk clip

    // ---------------- SMART DECLUTTERED LABELS (strict priority, zero overlap!)
    const placed: Rect[] = [];
    ctx.textAlign = 'center';

    const tryPill = (
      px: number,
      py: number,
      text: string,
      sub: string | null,
      borderCol: string,
      textCol: string,
      fontSize: number,
      bgAlpha = 0.84,
      pad = 5,
    ): boolean => {
      ctx.font = `700 ${fontSize}px ${FONT}`;
      const tw = ctx.measureText(text).width;
      const bw = tw + 14;
      const bh = sub ? fontSize + 19 : fontSize + 7;
      const rect: Rect = {
        x0: px - bw * 0.5,
        y0: py - bh * 0.5,
        x1: px + bw * 0.5,
        y1: py + bh * 0.5,
      };
      if (rect.x0 < frameX + 4 || rect.x1 > frameX + frameW - 4 || rect.y0 < frameY + 4 || rect.y1 > frameY + frameH - 4) {
        return false;
      }
      if (!canPlace(placed, rect, pad)) return false;

      ctx.fillStyle = `rgba(6, 10, 18, ${bgAlpha})`;
      rr(ctx, rect.x0, rect.y0, bw, bh, 5);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.fillStyle = textCol;
      ctx.fillText(text, px, sub ? py - 3 : py + fontSize * 0.35);
      if (sub) {
        ctx.font = `600 8px ${FONT}`;
        ctx.fillStyle = borderCol;
        ctx.fillText(sub, px, py + 10);
      }
      return true;
    };

    // Priority 1: Player label
    if (pPt.z > 0.1) {
      tryPill(pPt.x, pPt.y - 22, 'YOU', null, '#e2e8f0', '#ffffff', 10, 0.9, 6);
    }

    // Priority 2: Extraction label
    if (extPt.z > 0.1) {
      tryPill(extPt.x, extPt.y - 22, 'EXTRACTION', null, '#4ade80', '#bbf7d0', 10, 0.9, 6);
    }

    // Priority 3: Real-world continent pins on Terra Nova!
    if (g.world.planet === 'earth') {
      for (const cp of EARTH_CONTINENT_PINS) {
        const pt = this.projectLonLat((cp.lon * Math.PI) / 180, (cp.lat * Math.PI) / 180, cx, cy, R, cosY, sinY, cosP, sinP);
        if (pt.z < 0.14) continue;
        ctx.globalAlpha = smoothstep(0.14, 0.38, pt.z);
        tryPill(pt.x, pt.y, cp.name, null, cp.col, '#ffffff', 10.5, 0.72, 6);
      }
      ctx.globalAlpha = 1;
    }

    // Priority 4: Sovereign Nation labels (always crisp & spaced out on front face)
    for (const cid of SOVEREIGN_COUNTRIES) {
      const ct = g.world.countryCentroids[cid];
      if (!ct || ct.count < 2) continue;
      const pt = this.projectWorld(ct.x, ct.y, cx, cy, R, cosY, sinY, cosP, sinP);
      if (pt.z < 0.16) continue;
      const def = COUNTRIES[cid];
      const nation = g.world.nations[cid];
      const isWar = nation?.status === 'all_out_war';
      ctx.globalAlpha = smoothstep(0.16, 0.42, pt.z);
      tryPill(
        pt.x,
        pt.y,
        `${def.emblem} ${def.short}`,
        isWar ? '⚔ ALL-OUT WAR' : `★ ${def.capitalName}`,
        isWar ? '#ff3b5c' : def.color,
        '#f8fafc',
        ct.count > 45 ? 12 : 11,
        0.82,
        8,
      );
    }
    ctx.globalAlpha = 1;

    // Priority 4: Regional landmarks (ONLY when zoomed in >= 1.25x, strictly collision-checked!)
    if (state.zoom >= 1.25) {
      const landmarkMinZ = state.zoom >= 1.7 ? 0.18 : 0.35;
      for (const lm of g.world.landmarks) {
        const pt = this.projectWorld(lm.x, lm.y, cx, cy, R, cosY, sinY, cosP, sinP);
        if (pt.z < landmarkMinZ) continue;
        ctx.globalAlpha = 0.92 * smoothstep(landmarkMinZ, landmarkMinZ + 0.2, pt.z);
        const placedOk = tryPill(pt.x, pt.y - 11, lm.name, null, lm.col, lm.col, 9, 0.72, 7);
        if (placedOk) {
          ctx.fillStyle = lm.col;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y + 1, 2.5, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore(); // end viewport frame clip

    // Compact controls bar along the bottom of the globe
    const barBottomY = lh - 34;
    ctx.textAlign = 'center';
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.fillText(
      'CLICK TELEPORT   ·   DRAG ROTATE   ·   SCROLL ZOOM   ·   P SWITCH PLANET   ·   R YOU   ·   E EXTRACT   ·   M / ESC CLOSE',
      cx,
      barBottomY,
    );

    // Off-side directional indicator if player or extraction is on the back of Earth!
    const hints: string[] = [];
    if (pPt.z <= 0.1) hints.push('YOU: FAR SIDE (PRESS R)');
    if (extPt.z <= 0.1) hints.push('EXTRACTION: FAR SIDE (PRESS E)');
    if (hints.length > 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = `700 10px ${FONT}`;
      ctx.fillText(hints.join('   ·   '), cx, barBottomY - 18);
    }

    // ---------------- RIGHT SIDE PANEL: Territory Share + Sovereign Nations Ledger
    const sx0 = lw - sideW - padX;
    const sy0 = 36;
    const sh = lh - 72;
    ctx.fillStyle = 'rgba(10, 15, 26, 0.9)';
    rr(ctx, sx0, sy0, sideW, sh, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText('SOVEREIGN NATIONS', sx0 + 20, sy0 + 30);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 10px ${FONT}`;
    ctx.fillText(`PLANET CIRCUMFERENCE · ${MAP_W.toLocaleString()} × ${MAP_H.toLocaleString()}`, sx0 + 20, sy0 + 46);

    // Stacked territory share bar
    const totalSec = Math.max(1, g.world.sectors.length);
    const barW = sideW - 40;
    const barX = sx0 + 20;
    const barY = sy0 + 58;
    let bx = barX;
    for (const cid of COUNTRY_ORDER) {
      const cnt = g.world.countryCounts[cid] || 0;
      if (cnt <= 0) continue;
      const sw = (cnt / totalSec) * barW;
      ctx.fillStyle = COUNTRIES[cid].color;
      ctx.fillRect(bx, barY, sw, 12);
      bx += sw;
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, 12);

    // Nation cards
    let ry = barY + 26;
    const cardH = Math.min(72, Math.floor((sh - 178) / SOVEREIGN_COUNTRIES.length) - 6);
    for (let i = 0; i < SOVEREIGN_COUNTRIES.length; i++) {
      const cid = SOVEREIGN_COUNTRIES[i];
      const def = COUNTRIES[cid];
      const nat = g.world.nations[cid];
      const cnt = g.world.countryCounts[cid] || 0;
      const pct = Math.round((cnt / totalSec) * 100);
      const isWar = nat?.status === 'all_out_war';
      const stTxt = isWar
        ? `⚔ WAR vs ${nat?.warTarget ? COUNTRIES[nat.warTarget].short : '?'}`
        : nat?.status === 'peace'
          ? '🕊 PEACE'
          : '⚡ CLASH';
      const stCol = isWar ? '#ff6b6b' : nat?.status === 'peace' ? '#94a3b8' : '#fde047';

      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      rr(ctx, barX, ry, barW, cardH, 9);
      ctx.fill();
      ctx.strokeStyle = isWar ? 'rgba(255, 72, 96, 0.45)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Color accent bar
      ctx.fillStyle = def.color;
      rr(ctx, barX, ry + 6, 4, cardH - 12, 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = def.color;
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(`${def.emblem} ${def.name}`, barX + 12, ry + 19);

      ctx.textAlign = 'right';
      ctx.fillStyle = stCol;
      ctx.font = `700 10px ${FONT}`;
      ctx.fillText(stTxt, barX + barW - 10, ry + 19);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 10.5px ${FONT}`;
      ctx.fillText(
        `${pct}% LAND  ·  POP ${Math.round(nat?.population ?? 0).toLocaleString()}  ·  ECON ${Math.round(nat?.economy ?? 0)}`,
        barX + 12,
        ry + 36,
      );
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 9.5px ${FONT}`;
      ctx.fillText(
        `★ ${def.capitalName}  ·  ${nat?.forts.length ?? 0} FORTS  ·  APPROVAL ${Math.round(nat?.popularity ?? 0)}%`,
        barX + 12,
        ry + 51,
      );

      // Share meter bar
      if (cardH >= 64) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        rr(ctx, barX + 12, ry + cardH - 10, barW - 24, 4, 2);
        ctx.fill();
        ctx.fillStyle = def.color;
        rr(ctx, barX + 12, ry + cardH - 10, Math.max(4, (barW - 24) * clamp(pct / 30, 0, 1)), 4, 2);
        ctx.fill();
      }

      ry += cardH + 6;
    }

    // Legend footer inside side panel
    const legY = sy0 + sh - 72;
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.moveTo(barX, legY);
    ctx.lineTo(barX + barW, legY);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `600 10px ${FONT}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('◆ FORTS / CAPITALS', barX, legY + 18);
    ctx.fillStyle = '#34f5a8';
    ctx.fillText('● ALLY RECRUIT CAMP', barX + barW * 0.5, legY + 18);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('○ CONTESTED BORDER', barX, legY + 36);
    ctx.fillStyle = '#7dffa0';
    ctx.fillText('H EXTRACTION ZONE', barX + barW * 0.5, legY + 36);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 9.5px ${FONT}`;
    ctx.fillText('Zoom in past 1.3× to reveal regional camp & fortress names.', barX, legY + 56);
    ctx.textAlign = 'left';
  }
}

let sharedRenderer: GlobeRenderer | null = null;

export function drawGlobeAtlas(g: Game, ctx: CanvasRenderingContext2D, lw: number, lh: number) {
  if (!sharedRenderer) sharedRenderer = new GlobeRenderer();
  sharedRenderer.draw(g, ctx, lw, lh);

  // Live teleport crosshair reticle matching the exact (lw, 900) projection space
  const u = Math.max(0.01, g.H / lh);
  const mx = g.mouse.x / u;
  const my = g.mouse.y / u;
  const target = screenToWorldOnGlobe(g.globe, mx, my, lw, lh);
  const col = target ? '#38bdf8' : 'rgba(203, 213, 225, 0.7)';

  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(mx, my, 12, 0, TAU);
  ctx.moveTo(mx - 20, my);
  ctx.lineTo(mx - 6, my);
  ctx.moveTo(mx + 6, my);
  ctx.lineTo(mx + 20, my);
  ctx.moveTo(mx, my - 20);
  ctx.lineTo(mx, my - 6);
  ctx.moveTo(mx, my + 6);
  ctx.lineTo(mx, my + 20);
  ctx.stroke();

  ctx.strokeStyle = col;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(mx, my, 12, 0, TAU);
  ctx.moveTo(mx - 20, my);
  ctx.lineTo(mx - 6, my);
  ctx.moveTo(mx + 6, my);
  ctx.lineTo(mx + 20, my);
  ctx.moveTo(mx, my - 20);
  ctx.lineTo(mx, my - 6);
  ctx.moveTo(mx, my + 6);
  ctx.lineTo(mx, my + 20);
  ctx.stroke();

  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(mx, my, 2.2, 0, TAU);
  ctx.fill();

  if (target) {
    const label = `TELEPORT · ${Math.round(target.x / 10)}m ${Math.round(target.y / 10)}m`;
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
    rr(ctx, mx - tw * 0.5, my + 18, tw, 17, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(label, mx, my + 30);
  }
  ctx.restore();
}
