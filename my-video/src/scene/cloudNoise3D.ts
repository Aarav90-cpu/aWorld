import * as THREE from "three";

/**
 * Deterministic periodic 3D hash returning [0, 1) for seamless tiling with period `p`.
 */
function hash3Periodic(
  ix: number,
  iy: number,
  iz: number,
  period: number,
  seed: number,
): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const z = ((iz % period) + period) % period;
  let n =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(z, 2147483647) +
    Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise3D(
  x: number,
  y: number,
  z: number,
  period: number,
  seed: number,
): number {
  const px = x * period;
  const py = y * period;
  const pz = z * period;

  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const iz = Math.floor(pz);

  const fx = px - ix;
  const fy = py - iy;
  const fz = pz - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3Periodic(ix, iy, iz, period, seed);
  const c100 = hash3Periodic(ix + 1, iy, iz, period, seed);
  const c010 = hash3Periodic(ix, iy + 1, iz, period, seed);
  const c110 = hash3Periodic(ix + 1, iy + 1, iz, period, seed);
  const c001 = hash3Periodic(ix, iy, iz + 1, period, seed);
  const c101 = hash3Periodic(ix + 1, iy, iz + 1, period, seed);
  const c011 = hash3Periodic(ix, iy + 1, iz + 1, period, seed);
  const c111 = hash3Periodic(ix + 1, iy + 1, iz + 1, period, seed);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;

  const xy0 = x00 + (x10 - x00) * uy;
  const xy1 = x01 + (x11 - x01) * uy;

  return xy0 + (xy1 - xy0) * uz;
}

/**
 * Tileable 3D inverted Worley cellular noise (1 at cauliflower puff centers, 0 at crevices).
 */
function tileableWorley3D(
  x: number,
  y: number,
  z: number,
  cells: number,
  seed: number,
): number {
  const px = x * cells;
  const py = y * cells;
  const pz = z * cells;

  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const iz = Math.floor(pz);

  const fx = px - ix;
  const fy = py - iy;
  const fz = pz - iz;

  let minDistSq = 4.0;

  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx;
        const cy = iy + dy;
        const cz = iz + dz;
        const jx = hash3Periodic(cx, cy, cz, cells, seed);
        const jy = hash3Periodic(cx, cy, cz, cells, seed + 101);
        const jz = hash3Periodic(cx, cy, cz, cells, seed + 211);

        const rx = dx + jx - fx;
        const ry = dy + jy - fy;
        const rz = dz + jz - fz;
        const d2 = rx * rx + ry * ry + rz * rz;
        if (d2 < minDistSq) {
          minDistSq = d2;
        }
      }
    }
  }

  return Math.max(0, Math.min(1, 1 - Math.sqrt(minDistSq)));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

function remap01(
  val: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  const t = clamp01((val - inMin) / Math.max(inMax - inMin, 1e-5));
  return outMin + t * (outMax - outMin);
}

/**
 * Generates raw RGBA bytes for a seamless N×N×N Nubis-style Perlin-Worley cloud volume texture:
 * - R: True Nubis Perlin-Worley cumulus base shape (high dynamic contrast for distinct clouds)
 * - G: 3-octave Worley cauliflower billow stack (crisp puffy cumulus domes)
 * - B: High-frequency Worley wispy edge erosion
 * - A: Broad smooth macro weather coverage noise (for realistic cloud clusters & clear sky gaps)
 */
export function buildCloudNoise3DBytes(size = 48): Uint8Array {
  const data = new Uint8Array(size * size * size * 4);
  const invSize = 1 / size;
  let ptr = 0;

  for (let z = 0; z < size; z++) {
    const fz = z * invSize;
    for (let y = 0; y < size; y++) {
      const fy = y * invSize;
      for (let x = 0; x < size; x++) {
        const fx = x * invSize;

        // Multi-octave tileable FBM for organic macro cumulus envelopes
        const fbmLow =
          tileableValueNoise3D(fx, fy, fz, 3, 11) * 0.62 +
          tileableValueNoise3D(fx, fy, fz, 6, 29) * 0.26 +
          tileableValueNoise3D(fx, fy, fz, 12, 47) * 0.12;

        // 3 frequencies of inverted Worley cells for genuine cauliflower cumulus lobes
        const w1 = tileableWorley3D(fx, fy, fz, 4, 71);
        const w2 = tileableWorley3D(fx, fy, fz, 8, 131);
        const w3 = tileableWorley3D(fx, fy, fz, 16, 197);

        const worleyFbm = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
        // Authentic Nubis Perlin-Worley remap: sharp cauliflower cloud crowns & crisp empty sky
        const perlinWorley = remap01(fbmLow, 1.0 - worleyFbm, 1.0, 0.0, 1.0);

        // Contrast-stretched macro coverage field so clouds cluster naturally with wide blue sky avenues
        const rawMacro =
          tileableValueNoise3D(fx, fy, fz, 2, 311) * 0.65 +
          tileableValueNoise3D(fx, fy, fz, 5, 409) * 0.35;
        const macroCoverage = remap01(rawMacro, 0.24, 0.78, 0.0, 1.0);

        data[ptr++] = clampByte(perlinWorley);
        data[ptr++] = clampByte(worleyFbm);
        data[ptr++] = clampByte(w2 * 0.45 + w3 * 0.55);
        data[ptr++] = clampByte(macroCoverage);
      }
    }
  }

  return data;
}

let cachedCloudTexture: THREE.Data3DTexture | null = null;

/**
 * Returns a cached seamless 48×48×48 hardware-interpolated 3D cloud noise texture.
 */
export function getCloudNoise3DTexture(): THREE.Data3DTexture {
  if (cachedCloudTexture) {
    return cachedCloudTexture;
  }
  const size = 48;
  const bytes = buildCloudNoise3DBytes(size);
  const tex = new THREE.Data3DTexture(bytes, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  cachedCloudTexture = tex;
  return tex;
}
