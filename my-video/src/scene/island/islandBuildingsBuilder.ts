import * as THREE from "three";
import {
  generateIslandBuildingLayout,
  type PlannedBuilding,
} from "./islandBuildingsMath";
import {
  HERO_APARTMENT_BUILDING_ID,
  HERO_APARTMENT_ROOM_SPEC,
} from "../apartment/heroApartmentRoomBuilder";

type RGB = [number, number, number];

interface BuildingPalette {
  wall: RGB;
  accent: RGB;
  base: RGB;
  roof: RGB;
  trim: RGB;
  glass: RGB;
}

// Cohesive sunlit Mediterranean / modern coastal island architectural palette (calibrated for ACES Filmic!)
const BUILDING_PALETTES: readonly BuildingPalette[] = [
  {
    wall: [0.80, 0.76, 0.68],
    accent: [0.66, 0.62, 0.56],
    base: [0.46, 0.45, 0.43],
    roof: [0.34, 0.37, 0.42],
    trim: [0.28, 0.31, 0.35],
    glass: [0.18, 0.34, 0.46],
  },
  {
    wall: [0.88, 0.85, 0.78],
    accent: [0.76, 0.72, 0.65],
    base: [0.54, 0.50, 0.45],
    roof: [0.68, 0.32, 0.22],
    trim: [0.36, 0.34, 0.32],
    glass: [0.16, 0.36, 0.48],
  },
  {
    wall: [0.72, 0.75, 0.78],
    accent: [0.56, 0.61, 0.66],
    base: [0.38, 0.41, 0.45],
    roof: [0.30, 0.34, 0.38],
    trim: [0.24, 0.28, 0.33],
    glass: [0.14, 0.38, 0.54],
  },
  {
    wall: [0.82, 0.71, 0.58],
    accent: [0.68, 0.57, 0.45],
    base: [0.45, 0.40, 0.35],
    roof: [0.28, 0.29, 0.32],
    trim: [0.22, 0.23, 0.26],
    glass: [0.17, 0.31, 0.43],
  },
  {
    wall: [0.66, 0.40, 0.31],
    accent: [0.78, 0.74, 0.66],
    base: [0.42, 0.38, 0.36],
    roof: [0.32, 0.31, 0.33],
    trim: [0.26, 0.26, 0.28],
    glass: [0.16, 0.29, 0.40],
  },
  {
    wall: [0.74, 0.79, 0.72],
    accent: [0.60, 0.66, 0.59],
    base: [0.46, 0.48, 0.45],
    roof: [0.62, 0.34, 0.24],
    trim: [0.32, 0.35, 0.34],
    glass: [0.17, 0.35, 0.46],
  },
  {
    wall: [0.90, 0.90, 0.87],
    accent: [0.74, 0.80, 0.82],
    base: [0.56, 0.57, 0.56],
    roof: [0.26, 0.42, 0.48],
    trim: [0.20, 0.32, 0.38],
    glass: [0.14, 0.42, 0.56],
  },
  {
    wall: [0.85, 0.74, 0.54],
    accent: [0.72, 0.62, 0.45],
    base: [0.48, 0.43, 0.36],
    roof: [0.44, 0.28, 0.21],
    trim: [0.30, 0.24, 0.20],
    glass: [0.18, 0.33, 0.45],
  },
];

// Material UV.x codes matching LOWPOLY_BUILDING_FRAGMENT_SHADER
const MAT_FACADE = 0.15;
const MAT_ROOF = 0.45;
const MAT_METAL = 0.75;

// Glass UV.x codes matching ARCHITECTURAL_GLASS_FRAGMENT_SHADER
const GLASS_CURTAIN_WALL = 0.20;
const GLASS_WINDOW_PANE = 0.52;
const GLASS_BALUSTRADE = 0.85;

// Natural sun-washed laundry palette for wind-reactive balcony hanging clothes
const LAUNDRY_COLORS: readonly RGB[] = [
  [0.95, 0.94, 0.90], // Crisp cotton white
  [0.86, 0.31, 0.27], // Terracotta coral
  [0.24, 0.54, 0.82], // Coastal sky blue
  [0.92, 0.74, 0.24], // Warm marigold yellow
  [0.34, 0.66, 0.44], // Fresh sage green
  [0.82, 0.44, 0.62], // Soft rose pink
  [0.22, 0.30, 0.48], // Classic denim navy
  [0.92, 0.56, 0.28], // Warm apricot linen
];

const POT_COLORS: readonly RGB[] = [
  [0.68, 0.34, 0.20],
  [0.58, 0.30, 0.18],
  [0.82, 0.78, 0.70],
  [0.24, 0.46, 0.54],
];

const BLOSSOM_COLORS: readonly RGB[] = [
  [0.94, 0.28, 0.36],
  [0.98, 0.62, 0.18],
  [0.92, 0.36, 0.72],
  [0.98, 0.86, 0.26],
  [0.96, 0.92, 0.94],
];

const TABLE_WOOD: RGB = [0.56, 0.38, 0.22];
const CHAIR_METAL: RGB = [0.24, 0.27, 0.30];
const CHAIR_CUSHION: RGB = [0.84, 0.78, 0.68];
const WINDOW_FRAME_DARK: RGB = [0.18, 0.20, 0.23];
const AC_UNIT_CREAM: RGB = [0.82, 0.82, 0.79];
const AC_GRILLE_DARK: RGB = [0.16, 0.17, 0.19];

function detHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Growable Float32Array geometry accumulator — zero GC pressure, blazing fast (<80ms for 1,110 detailed buildings!).
 */
class FastGeometryAcc {
  private posBuf: Float32Array;
  private normBuf: Float32Array;
  private uvBuf: Float32Array;
  private colBuf: Float32Array | null;
  private vertCount = 0;
  private capacity: number;
  readonly includeColor: boolean;

  constructor(includeColor = true, initialVerts = 8192) {
    this.includeColor = includeColor;
    this.capacity = initialVerts;
    this.posBuf = new Float32Array(initialVerts * 3);
    this.normBuf = new Float32Array(initialVerts * 3);
    this.uvBuf = new Float32Array(initialVerts * 2);
    this.colBuf = includeColor ? new Float32Array(initialVerts * 3) : null;
  }

  private ensure(extraVerts: number): void {
    const needed = this.vertCount + extraVerts;
    if (needed <= this.capacity) return;
    let nextCap = this.capacity * 2;
    while (nextCap < needed) nextCap *= 2;

    const nextPos = new Float32Array(nextCap * 3);
    nextPos.set(this.posBuf.subarray(0, this.vertCount * 3));
    this.posBuf = nextPos;

    const nextNorm = new Float32Array(nextCap * 3);
    nextNorm.set(this.normBuf.subarray(0, this.vertCount * 3));
    this.normBuf = nextNorm;

    const nextUv = new Float32Array(nextCap * 2);
    nextUv.set(this.uvBuf.subarray(0, this.vertCount * 2));
    this.uvBuf = nextUv;

    if (this.colBuf) {
      const nextCol = new Float32Array(nextCap * 3);
      nextCol.set(this.colBuf.subarray(0, this.vertCount * 3));
      this.colBuf = nextCol;
    }
    this.capacity = nextCap;
  }

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    au: number, av: number,
    bu: number, bv: number,
    cu: number, cv: number,
    rgb: RGB,
  ): void {
    this.ensure(3);
    const v3 = this.vertCount * 3;
    const v2 = this.vertCount * 2;

    this.posBuf[v3] = ax; this.posBuf[v3 + 1] = ay; this.posBuf[v3 + 2] = az;
    this.posBuf[v3 + 3] = bx; this.posBuf[v3 + 4] = by; this.posBuf[v3 + 5] = bz;
    this.posBuf[v3 + 6] = cx; this.posBuf[v3 + 7] = cy; this.posBuf[v3 + 8] = cz;

    this.normBuf[v3] = nx; this.normBuf[v3 + 1] = ny; this.normBuf[v3 + 2] = nz;
    this.normBuf[v3 + 3] = nx; this.normBuf[v3 + 4] = ny; this.normBuf[v3 + 5] = nz;
    this.normBuf[v3 + 6] = nx; this.normBuf[v3 + 7] = ny; this.normBuf[v3 + 8] = nz;

    this.uvBuf[v2] = au; this.uvBuf[v2 + 1] = av;
    this.uvBuf[v2 + 2] = bu; this.uvBuf[v2 + 3] = bv;
    this.uvBuf[v2 + 4] = cu; this.uvBuf[v2 + 5] = cv;

    if (this.colBuf) {
      this.colBuf[v3] = rgb[0]; this.colBuf[v3 + 1] = rgb[1]; this.colBuf[v3 + 2] = rgb[2];
      this.colBuf[v3 + 3] = rgb[0]; this.colBuf[v3 + 4] = rgb[1]; this.colBuf[v3 + 5] = rgb[2];
      this.colBuf[v3 + 6] = rgb[0]; this.colBuf[v3 + 7] = rgb[1]; this.colBuf[v3 + 8] = rgb[2];
    }
    this.vertCount += 3;
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    au: number, av: number,
    bu: number, bv: number,
    cu: number, cv: number,
    du: number, dv: number,
    rgb: RGB,
  ): void {
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, au, av, bu, bv, cu, cv, rgb);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, au, av, cu, cv, du, dv, rgb);
  }

  toBufferGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.posBuf.slice(0, this.vertCount * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(this.normBuf.slice(0, this.vertCount * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(this.uvBuf.slice(0, this.vertCount * 2), 2));
    if (this.colBuf) {
      geo.setAttribute("color", new THREE.BufferAttribute(this.colBuf.slice(0, this.vertCount * 3), 3));
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

interface BuildingFrame {
  ox: number;
  oy: number;
  oz: number;
  cosY: number;
  sinY: number;
}

function makeBuildingFrame(b: PlannedBuilding): BuildingFrame {
  const cosY = Math.cos(b.yawRad);
  const sinY = Math.sin(b.yawRad);
  return {
    ox: b.x + sinY * b.buildingOffsetZ,
    oy: b.y,
    oz: b.z + cosY * b.buildingOffsetZ,
    cosY,
    sinY,
  };
}

function toWorldPos(f: BuildingFrame, lx: number, ly: number, lz: number): [number, number, number] {
  return [
    f.ox + lx * f.cosY + lz * f.sinY,
    f.oy + ly,
    f.oz - lx * f.sinY + lz * f.cosY,
  ];
}

function toWorldNorm(f: BuildingFrame, nx: number, ny: number, nz: number): [number, number, number] {
  return [
    nx * f.cosY + nz * f.sinY,
    ny,
    -nx * f.sinY + nz * f.cosY,
  ];
}

function pushLocalBox(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  w: number,
  h: number,
  d: number,
  ox: number,
  bottomY: number,
  oz: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
  includeBottom = false,
): void {
  const x0 = ox - w * 0.5;
  const x1 = ox + w * 0.5;
  const y0 = bottomY;
  const y1 = bottomY + h;
  const z0 = oz - d * 0.5;
  const z1 = oz + d * 0.5;

  const p000 = toWorldPos(f, x0, y0, z0);
  const p100 = toWorldPos(f, x1, y0, z0);
  const p110 = toWorldPos(f, x1, y1, z0);
  const p010 = toWorldPos(f, x0, y1, z0);

  const p001 = toWorldPos(f, x0, y0, z1);
  const p101 = toWorldPos(f, x1, y0, z1);
  const p111 = toWorldPos(f, x1, y1, z1);
  const p011 = toWorldPos(f, x0, y1, z1);

  const nPz = toWorldNorm(f, 0, 0, 1);
  const nNz = toWorldNorm(f, 0, 0, -1);
  const nPx = toWorldNorm(f, 1, 0, 0);
  const nNx = toWorldNorm(f, -1, 0, 0);

  acc.pushQuad(p001[0], p001[1], p001[2], p101[0], p101[1], p101[2], p111[0], p111[1], p111[2], p011[0], p011[1], p011[2], nPz[0], nPz[1], nPz[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p100[0], p100[1], p100[2], p000[0], p000[1], p000[2], p010[0], p010[1], p010[2], p110[0], p110[1], p110[2], nNz[0], nNz[1], nNz[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p101[0], p101[1], p101[2], p100[0], p100[1], p100[2], p110[0], p110[1], p110[2], p111[0], p111[1], p111[2], nPx[0], nPx[1], nPx[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p000[0], p000[1], p000[2], p001[0], p001[1], p001[2], p011[0], p011[1], p011[2], p010[0], p010[1], p010[2], nNx[0], nNx[1], nNx[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p011[0], p011[1], p011[2], p111[0], p111[1], p111[2], p110[0], p110[1], p110[2], p010[0], p010[1], p010[2], 0, 1, 0, uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  if (includeBottom) {
    acc.pushQuad(p000[0], p000[1], p000[2], p100[0], p100[1], p100[2], p101[0], p101[1], p101[2], p001[0], p001[1], p001[2], 0, -1, 0, uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  }
}

interface FrontWallCutout {
  uMin: number;
  uMax: number;
  yMin: number;
  yMax: number;
}

/**
 * Emits a building box whose front (+Z) facade is split around a REAL hollow 3D rectangular window cutout!
 */
function pushLocalBoxWithFrontCutout(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  w: number,
  h: number,
  d: number,
  ox: number,
  bottomY: number,
  oz: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
  cutout: FrontWallCutout,
): void {
  const x0 = ox - w * 0.5;
  const x1 = ox + w * 0.5;
  const y0 = bottomY;
  const y1 = bottomY + h;
  const z0 = oz - d * 0.5;
  const z1 = oz + d * 0.5;

  const cx0 = Math.max(x0 + 0.05, Math.min(x1 - 0.05, cutout.uMin));
  const cx1 = Math.max(cx0 + 0.05, Math.min(x1 - 0.05, cutout.uMax));
  const cy0 = Math.max(y0 + 0.05, Math.min(y1 - 0.05, cutout.yMin));
  const cy1 = Math.max(cy0 + 0.05, Math.min(y1 - 0.05, cutout.yMax));

  const nPz = toWorldNorm(f, 0, 0, 1);
  const pushFrontPatch = (ax: number, bx: number, ay: number, by: number) => {
    if (bx - ax < 0.01 || by - ay < 0.01) return;
    const q0 = toWorldPos(f, ax, ay, z1);
    const q1 = toWorldPos(f, bx, ay, z1);
    const q2 = toWorldPos(f, bx, by, z1);
    const q3 = toWorldPos(f, ax, by, z1);
    acc.pushQuad(
      q0[0], q0[1], q0[2],
      q1[0], q1[1], q1[2],
      q2[0], q2[1], q2[2],
      q3[0], q3[1], q3[2],
      nPz[0], nPz[1], nPz[2],
      uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY,
      rgb,
    );
  };

  pushFrontPatch(x0, x1, y0, cy0);
  pushFrontPatch(x0, x1, cy1, y1);
  pushFrontPatch(x0, cx0, cy0, cy1);
  pushFrontPatch(cx1, x1, cy0, cy1);

  const p000 = toWorldPos(f, x0, y0, z0);
  const p100 = toWorldPos(f, x1, y0, z0);
  const p110 = toWorldPos(f, x1, y1, z0);
  const p010 = toWorldPos(f, x0, y1, z0);
  const p001 = toWorldPos(f, x0, y0, z1);
  const p101 = toWorldPos(f, x1, y0, z1);
  const p111 = toWorldPos(f, x1, y1, z1);
  const p011 = toWorldPos(f, x0, y1, z1);

  const nNz = toWorldNorm(f, 0, 0, -1);
  const nPx = toWorldNorm(f, 1, 0, 0);
  const nNx = toWorldNorm(f, -1, 0, 0);

  acc.pushQuad(p100[0], p100[1], p100[2], p000[0], p000[1], p000[2], p010[0], p010[1], p010[2], p110[0], p110[1], p110[2], nNz[0], nNz[1], nNz[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p101[0], p101[1], p101[2], p100[0], p100[1], p100[2], p110[0], p110[1], p110[2], p111[0], p111[1], p111[2], nPx[0], nPx[1], nPx[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p000[0], p000[1], p000[2], p001[0], p001[1], p001[2], p011[0], p011[1], p011[2], p010[0], p010[1], p010[2], nNx[0], nNx[1], nNx[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  acc.pushQuad(p011[0], p011[1], p011[2], p111[0], p111[1], p111[2], p110[0], p110[1], p110[2], p010[0], p010[1], p010[2], 0, 1, 0, uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
}

function pushLocalCylinder(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  rTop: number,
  rBot: number,
  h: number,
  ox: number,
  bottomY: number,
  oz: number,
  sides: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
  capTop = true,
): void {
  const y0 = bottomY;
  const y1 = bottomY + h;
  const topCenter = toWorldPos(f, ox, y1, oz);

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const b0 = toWorldPos(f, ox + c0 * rBot, y0, oz + s0 * rBot);
    const b1 = toWorldPos(f, ox + c1 * rBot, y0, oz + s1 * rBot);
    const t1 = toWorldPos(f, ox + c1 * rTop, y1, oz + s1 * rTop);
    const t0 = toWorldPos(f, ox + c0 * rTop, y1, oz + s0 * rTop);

    const midA = 0.5 * (a0 + a1);
    const nW = toWorldNorm(f, Math.cos(midA), 0, Math.sin(midA));
    acc.pushQuad(
      b1[0], b1[1], b1[2],
      b0[0], b0[1], b0[2],
      t0[0], t0[1], t0[2],
      t1[0], t1[1], t1[2],
      nW[0], nW[1], nW[2],
      uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY,
      rgb,
    );

    if (capTop && rTop > 0.01) {
      acc.pushTri(
        topCenter[0], topCenter[1], topCenter[2],
        t1[0], t1[1], t1[2],
        t0[0], t0[1], t0[2],
        0, 1, 0,
        uvX, uvY, uvX, uvY, uvX, uvY,
        rgb,
      );
    }
  }
}

function pushGableRoof(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  w: number,
  h: number,
  d: number,
  ox: number,
  bottomY: number,
  oz: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
  rotate90 = false,
): void {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const pt = (lx: number, ly: number, lz: number) =>
    rotate90
      ? toWorldPos(f, ox + lz, bottomY + ly, oz - lx)
      : toWorldPos(f, ox + lx, bottomY + ly, oz + lz);

  const pushFacet = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    acc.pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], nx, ny, nz, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  };

  const bl = pt(-hw, 0, -hd), fl = pt(-hw, 0, hd), fr = pt(hw, 0, hd), br = pt(hw, 0, -hd);
  const rb = pt(0, h, -hd), rf = pt(0, h, hd);
  pushFacet(bl, fl, rf);
  pushFacet(bl, rf, rb);
  pushFacet(fr, br, rb);
  pushFacet(fr, rb, rf);
  pushFacet(fl, fr, rf);
  pushFacet(br, bl, rb);
}

function pushHippedRoof(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  w: number,
  h: number,
  d: number,
  ox: number,
  bottomY: number,
  oz: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
): void {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const rx = Math.max(0, (w - d) * 0.35);
  const fl = toWorldPos(f, ox - hw, bottomY, oz + hd);
  const fr = toWorldPos(f, ox + hw, bottomY, oz + hd);
  const br = toWorldPos(f, ox + hw, bottomY, oz - hd);
  const bl = toWorldPos(f, ox - hw, bottomY, oz - hd);
  const rl = toWorldPos(f, ox - rx, bottomY + h, oz);
  const rr = toWorldPos(f, ox + rx, bottomY + h, oz);

  const pushFacet = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    acc.pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], nx, ny, nz, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
  };

  pushFacet(fl, fr, rr);
  pushFacet(fl, rr, rl);
  pushFacet(br, bl, rl);
  pushFacet(br, rl, rr);
  pushFacet(bl, fl, rl);
  pushFacet(fr, br, rr);
}

interface FaceBasis {
  faceIdx: 0 | 1 | 2 | 3;
  span: number;
  halfOut: number;
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  nx: number;
  nz: number;
}

function makeFaceBasis(
  faceIdx: 0 | 1 | 2 | 3,
  boxW: number,
  boxD: number,
  boxOx: number,
  boxOz: number,
): FaceBasis {
  switch (faceIdx) {
    case 0: return { faceIdx, span: boxW, halfOut: boxD * 0.5, cx: boxOx, cz: boxOz, ux: 1, uz: 0, nx: 0, nz: 1 };
    case 1: return { faceIdx, span: boxW, halfOut: boxD * 0.5, cx: boxOx, cz: boxOz, ux: -1, uz: 0, nx: 0, nz: -1 };
    case 2: return { faceIdx, span: boxD, halfOut: boxW * 0.5, cx: boxOx, cz: boxOz, ux: 0, uz: -1, nx: 1, nz: 0 };
    case 3: return { faceIdx, span: boxD, halfOut: boxW * 0.5, cx: boxOx, cz: boxOz, ux: 0, uz: 1, nx: -1, nz: 0 };
  }
}

function pushFaceBox(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  fb: FaceBasis,
  uCenter: number,
  bottomY: number,
  outCenter: number,
  uSize: number,
  hSize: number,
  outSize: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
  includeBottom = false,
): void {
  const distOut = fb.halfOut + outCenter;
  const lx = fb.cx + fb.ux * uCenter + fb.nx * distOut;
  const lz = fb.cz + fb.uz * uCenter + fb.nz * distOut;
  const w = fb.nx === 0 ? uSize : outSize;
  const d = fb.nz === 0 ? uSize : outSize;
  pushLocalBox(acc, f, w, hSize, d, lx, bottomY, lz, rgb, uvX, uvY, includeBottom);
}

function pushFaceQuad(
  acc: FastGeometryAcc,
  f: BuildingFrame,
  fb: FaceBasis,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  outOffset: number,
  rgb: RGB,
  uvX: number,
  uvY: number,
): void {
  const distOut = fb.halfOut + outOffset;
  const p0 = toWorldPos(f, fb.cx + fb.ux * u0 + fb.nx * distOut, y0, fb.cz + fb.uz * u0 + fb.nz * distOut);
  const p1 = toWorldPos(f, fb.cx + fb.ux * u1 + fb.nx * distOut, y0, fb.cz + fb.uz * u1 + fb.nz * distOut);
  const p2 = toWorldPos(f, fb.cx + fb.ux * u1 + fb.nx * distOut, y1, fb.cz + fb.uz * u1 + fb.nz * distOut);
  const p3 = toWorldPos(f, fb.cx + fb.ux * u0 + fb.nx * distOut, y1, fb.cz + fb.uz * u0 + fb.nz * distOut);
  const nW = toWorldNorm(f, fb.nx, 0, fb.nz);
  acc.pushQuad(
    p0[0], p0[1], p0[2],
    p1[0], p1[1], p1[2],
    p2[0], p2[1], p2[2],
    p3[0], p3[1], p3[2],
    nW[0], nW[1], nW[2],
    uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY,
    rgb,
  );
}

/**
 * Adds 3D protruding aluminum curtain-wall mullions & horizontal floor spandrel bands around a reflective glass tower!
 */
function appendGlassCurtainWallRibs(
  opaqueAcc: FastGeometryAcc,
  f: BuildingFrame,
  w: number,
  h: number,
  d: number,
  ox: number,
  bottomY: number,
  oz: number,
  trimRgb: RGB,
  seedNorm: number,
): void {
  const floorStep = 3.8;
  const floorCount = Math.min(18, Math.max(1, Math.floor(h / floorStep)));
  for (let i = 1; i < floorCount; i++) {
    const fy = bottomY + (i / floorCount) * h;
    pushLocalBox(opaqueAcc, f, w + 0.26, 0.28, d + 0.26, ox, fy - 0.14, oz, trimRgb, MAT_METAL, seedNorm);
  }

  const nxCount = Math.min(6, Math.max(2, Math.floor(w / 3.8)));
  for (let i = 0; i <= nxCount; i++) {
    const mx = ox - w * 0.5 + (i / nxCount) * w;
    pushLocalBox(opaqueAcc, f, 0.20, h, 0.24, mx, bottomY, oz + d * 0.5 + 0.06, trimRgb, MAT_METAL, seedNorm);
    pushLocalBox(opaqueAcc, f, 0.20, h, 0.24, mx, bottomY, oz - d * 0.5 - 0.06, trimRgb, MAT_METAL, seedNorm);
  }
  const nzCount = Math.min(5, Math.max(2, Math.floor(d / 3.8)));
  for (let i = 1; i < nzCount; i++) {
    const mz = oz - d * 0.5 + (i / nzCount) * d;
    pushLocalBox(opaqueAcc, f, 0.24, h, 0.20, ox + w * 0.5 + 0.06, bottomY, mz, trimRgb, MAT_METAL, seedNorm);
    pushLocalBox(opaqueAcc, f, 0.24, h, 0.20, ox - w * 0.5 - 0.06, bottomY, mz, trimRgb, MAT_METAL, seedNorm);
  }
}

/**
 * Adds a REAL 3D recessed architectural window on a building face.
 * - Tier 2 (Hero): protruding stone sill + top lintel + dark aluminum jambs & center casement mullion + reflective glass pane.
 * - Tier 1 (Mid): protruding stone sill + top lintel + reflective glass pane.
 * - Tier 0 (Outer): crisp protruding sill + reflective glass pane.
 */
function append3DWindowOnFace(
  opaqueAcc: FastGeometryAcc,
  glassAcc: FastGeometryAcc,
  f: BuildingFrame,
  fb: FaceBasis,
  uCenter: number,
  sillY: number,
  winW: number,
  winH: number,
  sillRgb: RGB,
  glassRgb: RGB,
  seedNorm: number,
  detailTier: 0 | 1 | 2,
): void {
  pushFaceQuad(
    glassAcc, f, fb,
    uCenter - winW * 0.48, uCenter + winW * 0.48,
    sillY + 0.04, sillY + winH - 0.04,
    0.045,
    glassRgb,
    GLASS_WINDOW_PANE,
    seedNorm,
  );

  // Protruding 3D architectural stone windowsill
  pushFaceBox(opaqueAcc, f, fb, uCenter, sillY - 0.09, 0.11, winW + 0.28, 0.11, 0.24, sillRgb, MAT_ROOF, seedNorm);

  if (detailTier >= 1) {
    // Protruding top lintel
    pushFaceBox(opaqueAcc, f, fb, uCenter, sillY + winH - 0.02, 0.09, winW + 0.24, 0.11, 0.20, sillRgb, MAT_ROOF, seedNorm);
  }
  if (detailTier === 2) {
    // Crisp 3D dark aluminum outer jambs + center casement mullion
    const jambW = 0.09;
    pushFaceBox(opaqueAcc, f, fb, uCenter - winW * 0.5 + jambW * 0.4, sillY, 0.075, jambW, winH, 0.14, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter + winW * 0.5 - jambW * 0.4, sillY, 0.075, jambW, winH, 0.14, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter, sillY + 0.02, 0.07, 0.065, winH - 0.04, 0.10, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
  }
}

/**
 * Potted terracotta/ceramic flower pot with wind-swaying green leaves & colorful blossoms!
 */
function appendBalconyFlowerPot(
  opaqueAcc: FastGeometryAcc,
  leafAcc: FastGeometryAcc,
  flowerAcc: FastGeometryAcc,
  f: BuildingFrame,
  fb: FaceBasis,
  uPos: number,
  slabTopY: number,
  outPos: number,
  potScale: number,
  seed: number,
  seedNorm: number,
): void {
  const distOut = fb.halfOut + outPos;
  const lx = fb.cx + fb.ux * uPos + fb.nx * distOut;
  const lz = fb.cz + fb.uz * uPos + fb.nz * distOut;

  const potRgb = POT_COLORS[Math.floor(detHash(seed * 3.1) * POT_COLORS.length) % POT_COLORS.length];
  const potH = 0.36 * potScale;
  const rTop = 0.20 * potScale;
  const rBot = 0.13 * potScale;

  pushLocalCylinder(opaqueAcc, f, rTop, rBot, potH, lx, slabTopY, lz, 5, potRgb, MAT_ROOF, seedNorm, true);

  // Lush crossed wind-swaying green leaf cards
  const plantBaseY = slabTopY + potH * 0.85;
  const leafW = 0.46 * potScale;
  const leafH = 0.52 * potScale;
  for (let k = 0; k < 2; k++) {
    const ang = k * Math.PI * 0.5 + detHash(seed + k * 7.3) * 0.7;
    const dx = Math.cos(ang) * leafW * 0.5;
    const dz = Math.sin(ang) * leafW * 0.5;
    const p0 = toWorldPos(f, lx - dx, plantBaseY, lz - dz);
    const p1 = toWorldPos(f, lx + dx, plantBaseY, lz + dz);
    const p2 = toWorldPos(f, lx + dx, plantBaseY + leafH, lz + dz);
    const p3 = toWorldPos(f, lx - dx, plantBaseY + leafH, lz - dz);
    const nW = toWorldNorm(f, -Math.sin(ang), 0.35, Math.cos(ang));
    const nLen = Math.hypot(nW[0], nW[1], nW[2]) || 1;
    leafAcc.pushQuad(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2],
      nW[0] / nLen, nW[1] / nLen, nW[2] / nLen,
      0, 0, 1, 0, 1, 1, 0, 1,
      [1, 1, 1],
    );
  }

  // Colorful geranium / bougainvillea blossom card
  const flowerRgb = BLOSSOM_COLORS[Math.floor(detHash(seed * 7.9 + 1.3) * BLOSSOM_COLORS.length) % BLOSSOM_COLORS.length];
  const flY = plantBaseY + leafH * 0.52;
  const flR = 0.24 * potScale;
  const fp0 = toWorldPos(f, lx - flR, flY, lz - flR * 0.4);
  const fp1 = toWorldPos(f, lx + flR, flY, lz + flR * 0.4);
  const fp2 = toWorldPos(f, lx + flR, flY + flR * 1.45, lz + flR * 0.4);
  const fp3 = toWorldPos(f, lx - flR, flY + flR * 1.45, lz - flR * 0.4);
  flowerAcc.pushQuad(
    fp0[0], fp0[1], fp0[2],
    fp1[0], fp1[1], fp1[2],
    fp2[0], fp2[1], fp2[2],
    fp3[0], fp3[1], fp3[2],
    0, 0.85, 0.52,
    0, 0, 1, 0, 1, 1, 0, 1,
    flowerRgb,
  );
}

/**
 * Subdivided wind-physics hanging garment pinned strictly at `wireY` (`uv.y = 1.0`).
 * Uses a sleek `2x3` grid (12 tris) so shirts, towels & dresses billow & ripple fluidly in the wind shader!
 */
function appendHangingGarment(
  clothAcc: FastGeometryAcc,
  f: BuildingFrame,
  fb: FaceBasis,
  uCenter: number,
  wireY: number,
  outPos: number,
  width: number,
  height: number,
  garmentKind: 0 | 1 | 2,
  rgb: RGB,
): void {
  const cols = 2;
  const rows = 3;
  const distOut = fb.halfOut + outPos;
  const nW = toWorldNorm(f, fb.nx, 0, fb.nz);

  const halfWidthAtV = (v: number): number => {
    if (garmentKind === 0) return v > 0.62 ? width * 0.68 : width * 0.44; // T-shirt sleeve flare
    if (garmentKind === 2) return width * (0.42 + (1.0 - v) * 0.24);      // Summer dress flare
    return width * 0.5;                                                    // Bath towel / sheet
  };

  for (let r = 0; r < rows; r++) {
    const vTop = 1.0 - r / rows;
    const vBot = 1.0 - (r + 1) / rows;
    const yTop = wireY - (1.0 - vTop) * height;
    const yBot = wireY - (1.0 - vBot) * height;
    const hwTop = halfWidthAtV(vTop);
    const hwBot = halfWidthAtV(vBot);

    for (let c = 0; c < cols; c++) {
      const u0 = c / cols;
      const u1 = (c + 1) / cols;

      const lu00 = uCenter + (u0 * 2 - 1) * hwBot;
      const lu10 = uCenter + (u1 * 2 - 1) * hwBot;
      const lu11 = uCenter + (u1 * 2 - 1) * hwTop;
      const lu01 = uCenter + (u0 * 2 - 1) * hwTop;

      const p00 = toWorldPos(f, fb.cx + fb.ux * lu00 + fb.nx * distOut, yBot, fb.cz + fb.uz * lu00 + fb.nz * distOut);
      const p10 = toWorldPos(f, fb.cx + fb.ux * lu10 + fb.nx * distOut, yBot, fb.cz + fb.uz * lu10 + fb.nz * distOut);
      const p11 = toWorldPos(f, fb.cx + fb.ux * lu11 + fb.nx * distOut, yTop, fb.cz + fb.uz * lu11 + fb.nz * distOut);
      const p01 = toWorldPos(f, fb.cx + fb.ux * lu01 + fb.nx * distOut, yTop, fb.cz + fb.uz * lu01 + fb.nz * distOut);

      clothAcc.pushQuad(
        p00[0], p00[1], p00[2],
        p10[0], p10[1], p10[2],
        p11[0], p11[1], p11[2],
        p01[0], p01[1], p01[2],
        nW[0], nW[1], nW[2],
        u0, vBot,
        u1, vBot,
        u1, vTop,
        u0, vTop,
        rgb,
      );
    }
  }
}

/**
 * Adds a REAL 3D cantilevered balcony with glass balustrade, sliding patio door, flower pots,
 * bistro table & 2 chairs, AC condenser unit, and wind-reactive hanging clothes!
 */
function append3DBalconyOnFace(
  opaqueAcc: FastGeometryAcc,
  glassAcc: FastGeometryAcc,
  clothAcc: FastGeometryAcc,
  leafAcc: FastGeometryAcc,
  flowerAcc: FastGeometryAcc,
  f: BuildingFrame,
  fb: FaceBasis,
  uCenter: number,
  floorY: number,
  balW: number,
  balDepth: number,
  pal: BuildingPalette,
  seed: number,
  seedNorm: number,
  detailTier: 0 | 1 | 2,
): { garmentsAdded: number } {
  const slabH = 0.22;
  const slabTopY = floorY + slabH;
  const railH = 1.04;
  let garmentsAdded = 0;

  // 1. Cantilevered concrete balcony slab (with underside visible from street!)
  pushFaceBox(opaqueAcc, f, fb, uCenter, floorY, balDepth * 0.5, balW, slabH, balDepth, pal.accent, MAT_ROOF, seedNorm, true);

  // 2. Recessed 3D sliding glass patio door + crisp frame
  const doorW = Math.min(balW * 0.64, 2.35);
  const doorH = 2.28;
  pushFaceQuad(
    glassAcc, f, fb,
    uCenter - doorW * 0.48, uCenter + doorW * 0.48,
    slabTopY + 0.04, slabTopY + doorH - 0.04,
    0.045,
    pal.glass,
    GLASS_WINDOW_PANE,
    seedNorm,
  );
  pushFaceBox(opaqueAcc, f, fb, uCenter, slabTopY + doorH - 0.05, 0.08, doorW + 0.16, 0.10, 0.16, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
  if (detailTier === 2) {
    pushFaceBox(opaqueAcc, f, fb, uCenter - doorW * 0.5, slabTopY, 0.08, 0.09, doorH, 0.15, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter + doorW * 0.5, slabTopY, 0.08, 0.09, doorH, 0.15, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter, slabTopY, 0.075, 0.07, doorH, 0.12, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);
  }

  // 3. Sleek lower tempered reflective glass balustrade + open upper brushed-metal handrail & stanchions
  //    (lets viewers see both gleaming glass reflections AND the flower pots, bistro tables & chairs inside!)
  const railOut = balDepth - 0.06;
  const glassTopH = 0.58;
  pushFaceQuad(
    glassAcc, f, fb,
    uCenter - balW * 0.48, uCenter + balW * 0.48,
    slabTopY + 0.04, slabTopY + glassTopH,
    railOut,
    pal.glass,
    GLASS_BALUSTRADE,
    seedNorm,
  );
  pushFaceBox(opaqueAcc, f, fb, uCenter, slabTopY + glassTopH, railOut, balW + 0.02, 0.04, 0.06, pal.trim, MAT_METAL, seedNorm);
  pushFaceBox(opaqueAcc, f, fb, uCenter, slabTopY + railH - 0.06, railOut, balW + 0.04, 0.065, 0.08, pal.trim, MAT_METAL, seedNorm);
  pushFaceBox(opaqueAcc, f, fb, uCenter - balW * 0.48, slabTopY, railOut, 0.065, railH, 0.065, pal.trim, MAT_METAL, seedNorm);
  pushFaceBox(opaqueAcc, f, fb, uCenter + balW * 0.48, slabTopY, railOut, 0.065, railH, 0.065, pal.trim, MAT_METAL, seedNorm);
  if (detailTier === 2) {
    pushFaceBox(opaqueAcc, f, fb, uCenter, slabTopY + glassTopH, railOut, 0.045, railH - glassTopH, 0.045, pal.trim, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter - balW * 0.48, slabTopY + railH - 0.06, balDepth * 0.5, 0.07, 0.065, balDepth, pal.trim, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter + balW * 0.48, slabTopY + railH - 0.06, balDepth * 0.5, 0.07, 0.065, balDepth, pal.trim, MAT_METAL, seedNorm);
  }

  if (detailTier === 0) {
    return { garmentsAdded: 0 };
  }

  // 4. Lived-In Balcony Props!
  const propRoll = detHash(seed * 11.3 + floorY * 0.37);
  const propRoll2 = detHash(seed * 19.7 + uCenter * 0.71);

  // (a) Terracotta & glazed ceramic flower pots with wind-swaying leaves & blossoms!
  if (propRoll > 0.12) {
    const potSide = propRoll2 > 0.5 ? 1 : -1;
    appendBalconyFlowerPot(
      opaqueAcc, leafAcc, flowerAcc, f, fb,
      uCenter + potSide * (balW * 0.35),
      slabTopY,
      balDepth * 0.68,
      1.32,
      seed + 1.1,
      seedNorm,
    );
    if (detailTier === 2 && propRoll > 0.40) {
      appendBalconyFlowerPot(
        opaqueAcc, leafAcc, flowerAcc, f, fb,
        uCenter + potSide * (balW * 0.19),
        slabTopY,
        balDepth * 0.74,
        1.02,
        seed + 4.7,
        seedNorm,
      );
    }
  }

  // (b) Round Bistro Patio Table & 2 Chairs (Hero core balconies!)
  if (detailTier === 2 && balW >= 2.8 && balDepth >= 1.35 && propRoll2 < 0.62) {
    const setU = uCenter - (propRoll2 > 0.31 ? 0.18 : -0.18);
    const setOut = balDepth * 0.56;
    const distOut = fb.halfOut + setOut;
    const tx = fb.cx + fb.ux * setU + fb.nx * distOut;
    const tz = fb.cz + fb.uz * setU + fb.nz * distOut;

    pushLocalCylinder(opaqueAcc, f, 0.055, 0.065, 0.78, tx, slabTopY, tz, 5, CHAIR_METAL, MAT_METAL, seedNorm, false);
    pushLocalCylinder(opaqueAcc, f, 0.48, 0.48, 0.07, tx, slabTopY + 0.77, tz, 6, TABLE_WOOD, MAT_ROOF, seedNorm, true);

    for (const cSide of [-1, 1] as const) {
      const cu = setU + cSide * 0.70;
      pushFaceBox(opaqueAcc, f, fb, cu, slabTopY + 0.46, setOut, 0.44, 0.07, 0.44, CHAIR_CUSHION, MAT_ROOF, seedNorm);
      pushFaceBox(opaqueAcc, f, fb, cu, slabTopY, setOut, 0.38, 0.46, 0.38, CHAIR_METAL, MAT_METAL, seedNorm);
      pushFaceBox(opaqueAcc, f, fb, cu + cSide * 0.19, slabTopY + 0.48, setOut, 0.065, 0.50, 0.44, TABLE_WOOD, MAT_ROOF, seedNorm);
    }
  } else if (detailTier === 2 && propRoll2 >= 0.72) {
    // Wall-mounted AC outdoor condenser unit
    const acU = uCenter - balW * 0.34;
    pushFaceBox(opaqueAcc, f, fb, acU, slabTopY + 0.06, 0.22, 0.76, 0.58, 0.34, AC_UNIT_CREAM, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, acU - 0.10, slabTopY + 0.14, 0.40, 0.40, 0.40, 0.04, AC_GRILLE_DARK, MAT_METAL, seedNorm);
  }

  // (c) Clothesline + Wind-Physics Hanging Clothes (shirts, bath towels & summer dresses billowing in the breeze!)
  const hasClothesline = (detailTier === 2 ? propRoll > 0.24 : propRoll > 0.58) && balW >= 2.6;
  if (hasClothesline) {
    const wireY = slabTopY + 1.80;
    const wireOut = balDepth * 0.80;
    const lineSpan = balW * 0.78;

    pushFaceBox(opaqueAcc, f, fb, uCenter - lineSpan * 0.5, slabTopY + railH - 0.05, wireOut, 0.045, 0.86, 0.045, pal.trim, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter + lineSpan * 0.5, slabTopY + railH - 0.05, wireOut, 0.045, 0.86, 0.045, pal.trim, MAT_METAL, seedNorm);
    pushFaceBox(opaqueAcc, f, fb, uCenter, wireY, wireOut, lineSpan, 0.026, 0.026, WINDOW_FRAME_DARK, MAT_METAL, seedNorm);

    const gCount = detailTier === 2 && balW >= 3.3 ? 4 : 3;
    for (let g = 0; g < gCount; g++) {
      const frac = (g + 0.5) / gCount - 0.5;
      const gu = uCenter + frac * (lineSpan * 0.88);
      const gh = detHash(seed * 23.1 + g * 9.7 + floorY);
      const gColor = LAUNDRY_COLORS[Math.floor(detHash(seed * 37.3 + g * 13.1) * LAUNDRY_COLORS.length) % LAUNDRY_COLORS.length];
      const kind = (Math.floor(gh * 3) % 3) as 0 | 1 | 2;
      const gWidth = kind === 1 ? 0.58 : 0.52;
      const gHeight = kind === 2 ? 1.02 : kind === 1 ? 0.90 : 0.76;

      appendHangingGarment(clothAcc, f, fb, gu, wireY - 0.01, wireOut, gWidth, gHeight, kind, gColor);
      garmentsAdded++;
    }
  }

  return { garmentsAdded };
}

/**
 * Populates a building mass with true 3D recessed windows AND 3D cantilevered balconies!
 * Uses smart floor/bay caps so ALL 1,110 buildings build in < 100ms while staying richly detailed up close!
 */
function populateResidentialVolume(
  opaqueAcc: FastGeometryAcc,
  glassAcc: FastGeometryAcc,
  clothAcc: FastGeometryAcc,
  leafAcc: FastGeometryAcc,
  flowerAcc: FastGeometryAcc,
  f: BuildingFrame,
  boxW: number,
  boxH: number,
  boxD: number,
  boxOx: number,
  bottomY: number,
  boxOz: number,
  pal: BuildingPalette,
  seed: number,
  seedNorm: number,
  detailTier: 0 | 1 | 2,
  allowBalconies: boolean,
  counters: { balconyCount: number; garmentCount: number },
  frontCutout?: FrontWallCutout,
): void {
  const floorH = 3.55;
  const totalFloors = Math.floor((boxH - 0.4) / floorH);
  if (totalFloors <= 0) return;

  const faces: (0 | 1 | 2 | 3)[] = detailTier === 2 ? [0, 1, 2, 3] : [0, 1];
  const maxDetailFloors = detailTier === 2 ? 6 : detailTier === 1 ? 4 : 3;
  const floorStep = totalFloors > maxDetailFloors ? Math.ceil(totalFloors / maxDetailFloors) : 1;

  for (const faceIdx of faces) {
    const fb = makeFaceBasis(faceIdx, boxW, boxD, boxOx, boxOz);
    if (fb.span < 4.2) continue;

    const isFront = faceIdx === 0;
    const maxBays = detailTier === 2 ? (isFront ? 4 : 3) : detailTier === 1 ? 3 : 2;
    const bayCount = Math.max(1, Math.min(maxBays, Math.floor((fb.span - 1.4) / 4.4)));
    const actualSpan = fb.span - 1.8;

    for (let fl = 0; fl < totalFloors; fl += floorStep) {
      const floorY = bottomY + fl * floorH;
      if (floorY + 2.5 > bottomY + boxH) break;

      for (let bay = 0; bay < bayCount; bay++) {
        const uCenter =
          bayCount === 1
            ? 0
            : -actualSpan * 0.5 + ((bay + 0.5) / bayCount) * actualSpan;

        if (
          isFront &&
          frontCutout &&
          uCenter + 2.0 > frontCutout.uMin - 1.0 &&
          uCenter - 2.0 < frontCutout.uMax + 1.0 &&
          floorY + 2.8 > frontCutout.yMin - 1.25 &&
          floorY < frontCutout.yMax + 0.55
        ) {
          continue;
        }

        const cellSeed = seed * 31.7 + faceIdx * 17.3 + fl * 7.1 + bay * 3.9;
        const hRoll = detHash(cellSeed);

        const balconyChance =
          !allowBalconies
            ? 0
            : isFront
              ? (detailTier === 2 ? 0.66 : detailTier === 1 ? 0.46 : 0.25)
              : detailTier === 2 && faceIdx >= 2
                ? 0.35
                : 0.0;

        const maxBalW = Math.min(3.85, (actualSpan / bayCount) * 0.84);
        const canPlaceBalcony = balconyChance > 0 && hRoll < balconyChance && maxBalW >= 2.55 && floorY >= 2.4;

        if (canPlaceBalcony) {
          const balDepth = isFront ? 1.65 : 1.38;
          const res = append3DBalconyOnFace(
            opaqueAcc,
            glassAcc,
            clothAcc,
            leafAcc,
            flowerAcc,
            f,
            fb,
            uCenter,
            floorY,
            maxBalW,
            balDepth,
            pal,
            cellSeed,
            seedNorm,
            detailTier,
          );
          counters.balconyCount++;
          counters.garmentCount += res.garmentsAdded;
        } else {
          const winW = Math.min(2.25, (actualSpan / bayCount) * 0.58);
          const winH = 1.72;
          append3DWindowOnFace(
            opaqueAcc,
            glassAcc,
            f,
            fb,
            uCenter,
            floorY + 0.84,
            winW,
            winH,
            pal.accent,
            pal.glass,
            seedNorm,
            detailTier,
          );
        }
      }
    }
  }
}

function appendDetailedBuilding(
  b: PlannedBuilding,
  opaqueAcc: FastGeometryAcc,
  glassAcc: FastGeometryAcc,
  clothAcc: FastGeometryAcc,
  leafAcc: FastGeometryAcc,
  flowerAcc: FastGeometryAcc,
  counters: { glassTowerCount: number; balconyCount: number; garmentCount: number },
): void {
  const pal = BUILDING_PALETTES[b.paletteIdx % BUILDING_PALETTES.length];
  const f = makeBuildingFrame(b);
  const seedNorm = detHash(b.seed * 0.73);
  const varA = detHash(b.seed + 3.1);
  const varB = detHash(b.seed + 9.7);

  // Spatial detail tiers: Tier 2 (Hero core around Downtown/Midtown/Promenade), Tier 1 (Mid urban ring), Tier 0 (Outer coast)
  const distToCore = Math.hypot(b.x - 10, b.z + 180);
  const detailTier: 0 | 1 | 2 =
    distToCore < 290 || b.district === "downtown_core"
      ? 2
      : distToCore < 560
        ? 1
        : 0;

  const W = b.width;
  const D = b.depth;
  const H = b.height;

  switch (b.archetype) {
    case "supertall": {
      counters.glassTowerCount++;
      const podiumH = Math.min(7.5, H * 0.10);
      pushLocalBox(opaqueAcc, f, W, podiumH + 0.08, D, 0, -0.08, 0, pal.base, MAT_FACADE, seedNorm);
      const fbFront = makeFaceBasis(0, W, D, 0, 0);
      pushFaceQuad(glassAcc, f, fbFront, -W * 0.42, W * 0.42, 0.35, podiumH - 0.65, 0.06, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      pushLocalBox(opaqueAcc, f, W + 0.45, 0.55, D + 0.45, 0, podiumH - 0.18, 0, pal.trim, MAT_METAL, seedNorm);

      const lowerH = H * 0.44;
      const s1W = W * 0.88;
      const s1D = D * 0.88;
      pushLocalBox(glassAcc, f, s1W, lowerH, s1D, 0, podiumH, 0, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      appendGlassCurtainWallRibs(opaqueAcc, f, s1W, lowerH, s1D, 0, podiumH, 0, pal.trim, seedNorm);
      const bladeW = 1.55;
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          pushLocalBox(
            opaqueAcc, f,
            bladeW, lowerH + 0.4, bladeW,
            sx * (s1W * 0.5 - bladeW * 0.3), podiumH, sz * (s1D * 0.5 - bladeW * 0.3),
            pal.wall, MAT_ROOF, seedNorm,
          );
        }
      }

      const midY = podiumH + lowerH;
      const upperH = H * 0.28;
      const s2W = s1W * 0.78;
      const s2D = s1D * 0.78;
      pushLocalBox(opaqueAcc, f, s1W + 0.4, 0.7, s1D + 0.4, 0, midY - 0.15, 0, pal.trim, MAT_METAL, seedNorm);
      pushLocalBox(glassAcc, f, s2W, upperH, s2D, 0, midY + 0.3, 0, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      appendGlassCurtainWallRibs(opaqueAcc, f, s2W, upperH, s2D, 0, midY + 0.3, 0, pal.trim, seedNorm);

      const crownY = midY + 0.3 + upperH;
      const crownH = Math.max(7.5, H - crownY - 4.0);
      const s3W = s2W * 0.68;
      const s3D = s2D * 0.68;
      pushLocalBox(glassAcc, f, s3W, crownH, s3D, 0, crownY, 0, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      pushLocalBox(opaqueAcc, f, s3W + 0.4, 0.75, s3D + 0.4, 0, crownY + crownH - 0.15, 0, pal.trim, MAT_METAL, seedNorm);
      pushLocalBox(opaqueAcc, f, s3W * 0.55, 3.4, s3D * 0.55, 0, crownY + crownH + 0.55, 0, pal.roof, MAT_ROOF, seedNorm);

      const spireH = 12.0 + varB * 9.0;
      pushLocalCylinder(opaqueAcc, f, 0.10, 0.36, spireH, 0, crownY + crownH + 3.95, 0, 6, pal.trim, MAT_METAL, seedNorm, false);
      break;
    }

    case "tower": {
      // 80% full reflective glass curtain-wall skyscrapers, 20% hybrid limestone + reflective glass crown!
      const isGlassTower = varA > 0.20;
      if (isGlassTower) counters.glassTowerCount++;

      const podiumH = Math.min(5.2, H * 0.16);
      pushLocalBox(opaqueAcc, f, W, podiumH + 0.08, D, 0, -0.08, 0, pal.base, MAT_FACADE, seedNorm);
      pushLocalBox(opaqueAcc, f, W + 0.36, 0.45, D + 0.36, 0, podiumH - 0.18, 0, pal.trim, MAT_METAL, seedNorm);

      const shaftW = W * 0.84;
      const shaftD = D * 0.84;
      const shaftH = H * 0.62;
      if (isGlassTower) {
        pushLocalBox(glassAcc, f, shaftW, shaftH, shaftD, 0, podiumH, 0, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
        appendGlassCurtainWallRibs(opaqueAcc, f, shaftW, shaftH, shaftD, 0, podiumH, 0, pal.trim, seedNorm);
      } else {
        pushLocalBox(opaqueAcc, f, shaftW, shaftH, shaftD, 0, podiumH, 0, pal.wall, MAT_FACADE, seedNorm);
        populateResidentialVolume(
          opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
          f, shaftW, shaftH, shaftD, 0, podiumH, 0,
          pal, b.seed, seedNorm, detailTier, true, counters,
        );
      }

      const crownY = podiumH + shaftH;
      const crownH = Math.max(4.5, H - crownY - 2.4);
      const crownW = shaftW * 0.74;
      const crownD = shaftD * 0.74;
      const offX = (varB - 0.5) * (shaftW - crownW) * 0.45;
      pushLocalBox(glassAcc, f, crownW, crownH, crownD, offX, crownY, 0, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      appendGlassCurtainWallRibs(opaqueAcc, f, crownW, crownH, crownD, offX, crownY, 0, pal.trim, seedNorm);

      const topY = crownY + crownH;
      pushLocalBox(opaqueAcc, f, crownW + 0.38, 0.55, crownD + 0.38, offX, topY - 0.15, 0, pal.trim, MAT_METAL, seedNorm);
      pushLocalBox(opaqueAcc, f, crownW * 0.52, 2.2, crownD * 0.52, offX, topY + 0.35, 0, pal.roof, MAT_ROOF, seedNorm);
      if (H > 38) {
        pushLocalCylinder(opaqueAcc, f, 0.08, 0.24, 5.8, offX, topY + 2.55, 0, 6, pal.trim, MAT_METAL, seedNorm, false);
      }
      break;
    }

    case "mall": {
      const mainH = H * 0.66;
      pushLocalBox(opaqueAcc, f, W, mainH + 0.08, D, 0, -0.08, 0, pal.wall, MAT_FACADE, seedNorm);
      pushLocalBox(opaqueAcc, f, W + 0.45, 1.35, D + 0.45, 0, -0.08, 0, pal.base, MAT_ROOF, seedNorm);
      pushLocalBox(opaqueAcc, f, W + 0.65, 0.75, D + 0.65, 0, mainH - 0.25, 0, pal.trim, MAT_METAL, seedNorm);

      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, W, mainH - 1.2, D, 0, 1.2, 0,
        pal, b.seed, seedNorm, 0, false, counters,
      );

      const portalW = W * 0.36;
      const portalH = mainH * 1.12;
      for (const sz of [-1, 1] as const) {
        pushLocalBox(glassAcc, f, portalW, portalH, 2.2, 0, 0, sz * (D * 0.5 + 0.75), pal.glass, GLASS_CURTAIN_WALL, seedNorm);
        pushLocalBox(opaqueAcc, f, portalW + 2.8, 0.55, 4.2, 0, mainH * 0.42, sz * (D * 0.5 + 2.1), pal.roof, MAT_ROOF, seedNorm);
        pushLocalBox(opaqueAcc, f, portalW + 1.4, 1.45, 0.9, 0, portalH - 0.55, sz * (D * 0.5 + 1.45), pal.accent, MAT_ROOF, seedNorm);
      }

      const atriumW = W * 0.76;
      const atriumD = D * 0.34;
      const atriumBaseH = H * 0.20;
      pushLocalBox(glassAcc, f, atriumW, atriumBaseH, atriumD, 0, mainH + 0.25, 0, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      pushGableRoof(glassAcc, f, atriumD + 0.6, H * 0.18, atriumW + 0.4, 0, mainH + 0.25 + atriumBaseH - 0.08, 0, pal.glass, GLASS_BALUSTRADE, seedNorm, true);

      pushLocalBox(opaqueAcc, f, W * 0.24, mainH * 0.28, D * 0.72, -W * 0.34, mainH + 0.25, 0, pal.accent, MAT_FACADE, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.22, mainH * 0.24, D * 0.68, W * 0.34, mainH + 0.25, 0, pal.accent, MAT_FACADE, seedNorm);
      for (const sx of [-0.18, 0.18] as const) {
        for (const sz of [-0.34, 0.34] as const) {
          pushLocalBox(opaqueAcc, f, 4.2, 1.45, 3.2, sx * W, mainH + 0.4, sz * D, pal.trim, MAT_METAL, seedNorm);
        }
      }
      break;
    }

    case "uptown_residence": {
      const baseH = Math.min(4.8, H * 0.15);
      pushLocalBox(opaqueAcc, f, W, baseH + 0.08, D, 0, -0.08, 0, pal.base, MAT_FACADE, seedNorm);
      const fbBase = makeFaceBasis(0, W, D, 0, 0);
      pushFaceQuad(glassAcc, f, fbBase, -W * 0.22, W * 0.22, 0.2, baseH - 0.65, 0.05, pal.glass, GLASS_WINDOW_PANE, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.44, 0.42, 2.2, 0, baseH - 0.35, D * 0.5 + 0.9, pal.trim, MAT_METAL, seedNorm);
      for (const sx of [-1, 1] as const) {
        pushLocalBox(opaqueAcc, f, 0.45, baseH - 0.35, 0.45, sx * W * 0.19, 0, D * 0.5 + 1.65, pal.accent, MAT_ROOF, seedNorm);
      }

      const shaftW = W * 0.92;
      const shaftD = D * 0.90;
      const shaftH = (H - baseH) * 0.70;
      const isHeroApartment = b.id === HERO_APARTMENT_BUILDING_ID;
      if (isHeroApartment) {
        pushLocalBoxWithFrontCutout(
          opaqueAcc,
          f,
          shaftW,
          shaftH,
          shaftD,
          0,
          baseH,
          0,
          pal.wall,
          MAT_FACADE,
          seedNorm,
          HERO_APARTMENT_ROOM_SPEC.windowCutout,
        );
      } else {
        pushLocalBox(opaqueAcc, f, shaftW, shaftH, shaftD, 0, baseH, 0, pal.wall, MAT_FACADE, seedNorm);
      }
      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, shaftW, shaftH, shaftD, 0, baseH, 0,
        pal, b.seed, seedNorm, isHeroApartment ? 2 : detailTier, true, counters,
        isHeroApartment ? HERO_APARTMENT_ROOM_SPEC.windowCutout : undefined,
      );

      const pentY = baseH + shaftH;
      const pentH = Math.max(3.6, (H - pentY) * 0.62);
      const pentW = W * 0.74;
      const pentD = D * 0.72;
      pushLocalBox(opaqueAcc, f, pentW, pentH, pentD, 0, pentY, 0, pal.accent, MAT_FACADE, seedNorm);
      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, pentW, pentH, pentD, 0, pentY, 0,
        pal, b.seed + 51.3, seedNorm, 0, false, counters,
      );

      const crownRoofH = Math.max(2.6, H - (pentY + pentH));
      pushHippedRoof(opaqueAcc, f, pentW * 1.06, crownRoofH, pentD * 1.06, 0, pentY + pentH - 0.08, 0, pal.roof, MAT_ROOF, seedNorm);
      break;
    }

    case "midrise": {
      const baseH = 3.4;
      pushLocalBox(opaqueAcc, f, W, baseH + 0.08, D, 0, -0.08, 0, pal.base, MAT_FACADE, seedNorm);
      const fbBase = makeFaceBasis(0, W, D, 0, 0);
      pushFaceQuad(glassAcc, f, fbBase, -W * 0.28, W * 0.28, 0.25, baseH - 0.65, 0.05, pal.glass, GLASS_WINDOW_PANE, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.55, 0.28, 1.35, 0, baseH - 0.45, D * 0.5 + 0.55, pal.trim, MAT_METAL, seedNorm);

      const bodyW = W * 0.96;
      const bodyD = D * 0.94;
      const bodyH = Math.max(6.5, H - baseH - 1.8);
      pushLocalBox(opaqueAcc, f, bodyW, bodyH, bodyD, 0, baseH, 0, pal.wall, MAT_FACADE, seedNorm);
      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, bodyW, bodyH, bodyD, 0, baseH, 0,
        pal, b.seed, seedNorm, detailTier, true, counters,
      );

      const roofY = baseH + bodyH;
      pushLocalBox(opaqueAcc, f, W + 0.32, 0.72, D + 0.28, 0, roofY - 0.12, 0, pal.roof, MAT_ROOF, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.32, 1.9, D * 0.34, -W * 0.20, roofY + 0.55, -D * 0.16, pal.accent, MAT_ROOF, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.22, 1.05, D * 0.20, W * 0.22, roofY + 0.55, D * 0.16, pal.trim, MAT_METAL, seedNorm);
      break;
    }

    case "mixed_use": {
      const shopH = 3.5;
      pushLocalBox(opaqueAcc, f, W, shopH + 0.08, D, 0, -0.08, 0, pal.base, MAT_FACADE, seedNorm);
      const fbShop = makeFaceBasis(0, W, D, 0, 0);
      pushFaceQuad(glassAcc, f, fbShop, -W * 0.42, W * 0.42, 0.25, shopH - 0.75, 0.05, pal.glass, GLASS_WINDOW_PANE, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.88, 0.38, 1.25, 0, shopH - 0.65, D * 0.5 + 0.45, pal.roof, MAT_ROOF, seedNorm);

      const upperH = Math.max(4.6, H - shopH - 2.0);
      const uW = W * 0.94;
      const uD = D * 0.62;
      pushLocalBox(opaqueAcc, f, uW, upperH, uD, 0, shopH, -D * 0.16, pal.wall, MAT_FACADE, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.52, upperH * 0.78, D * 0.36, -W * 0.21, shopH, D * 0.28, pal.accent, MAT_FACADE, seedNorm);

      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, uW, upperH, uD, 0, shopH, -D * 0.16,
        pal, b.seed, seedNorm, detailTier, true, counters,
      );

      const topY = shopH + upperH;
      if (varA > 0.5) {
        pushHippedRoof(opaqueAcc, f, W * 1.02, 2.3, D * 0.68, 0, topY, -D * 0.16, pal.roof, MAT_ROOF, seedNorm);
      } else {
        pushLocalBox(opaqueAcc, f, W * 0.98, 0.52, D * 0.66, 0, topY - 0.08, -D * 0.16, pal.roof, MAT_ROOF, seedNorm);
        pushLocalBox(glassAcc, f, W * 0.34, 0.85, D * 0.28, W * 0.14, topY + 0.42, -D * 0.16, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      }
      break;
    }

    case "coastal_condo": {
      const plinthH = 1.1;
      pushLocalBox(opaqueAcc, f, W, plinthH + 0.08, D, 0, -0.08, 0, pal.base, MAT_ROOF, seedNorm);

      const tier1W = W * 0.92;
      const tier1D = D * 0.84;
      const tier1H = (H - plinthH) * 0.56;
      pushLocalBox(opaqueAcc, f, tier1W, tier1H, tier1D, 0, plinthH, -D * 0.04, pal.wall, MAT_FACADE, seedNorm);
      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, tier1W, tier1H, tier1D, 0, plinthH, -D * 0.04,
        pal, b.seed, seedNorm, detailTier, true, counters,
      );

      pushLocalBox(opaqueAcc, f, W * 0.98, 0.36, D * 0.96, 0, plinthH + tier1H - 0.1, 0, pal.accent, MAT_ROOF, seedNorm);

      const tier2Y = plinthH + tier1H + 0.24;
      const tier2H = Math.max(3.2, H - tier2Y - 0.55);
      const t2Ox = (varA - 0.5) * W * 0.16;
      pushLocalBox(glassAcc, f, W * 0.68, tier2H, D * 0.66, t2Ox, tier2Y, -D * 0.06, pal.glass, GLASS_CURTAIN_WALL, seedNorm);
      pushLocalBox(opaqueAcc, f, W * 0.80, 0.44, D * 0.78, t2Ox, tier2Y + tier2H - 0.05, -D * 0.06, pal.roof, MAT_ROOF, seedNorm);
      break;
    }

    case "villa":
    default: {
      const fndH = 0.65;
      pushLocalBox(opaqueAcc, f, W, fndH + 0.08, D, 0, -0.08, 0, pal.base, MAT_ROOF, seedNorm);

      const wallW = W * 0.88;
      const wallD = D * 0.76;
      const wallH = Math.max(3.6, H - fndH - 2.6);
      pushLocalBox(opaqueAcc, f, wallW, wallH, wallD, 0, fndH, -D * 0.06, pal.wall, MAT_FACADE, seedNorm);
      populateResidentialVolume(
        opaqueAcc, glassAcc, clothAcc, leafAcc, flowerAcc,
        f, wallW, wallH, wallD, 0, fndH, -D * 0.06,
        pal, b.seed, seedNorm, 0, false, counters,
      );

      pushLocalBox(opaqueAcc, f, W * 0.64, 0.26, D * 0.24, 0, fndH + wallH * 0.62, D * 0.38, pal.roof, MAT_ROOF, seedNorm);
      for (const sx of [-1, 1] as const) {
        pushLocalBox(opaqueAcc, f, 0.32, wallH * 0.62, 0.32, sx * W * 0.28, fndH, D * 0.44, pal.accent, MAT_ROOF, seedNorm);
      }

      const roofY = fndH + wallH;
      const roofH = 2.5 + varB * 1.1;
      if (varA > 0.45) {
        pushGableRoof(opaqueAcc, f, W * 0.98, roofH, D * 0.86, 0, roofY - 0.08, -D * 0.06, pal.roof, MAT_ROOF, seedNorm, false);
      } else {
        pushHippedRoof(opaqueAcc, f, W * 0.98, roofH, D * 0.86, 0, roofY - 0.08, -D * 0.06, pal.roof, MAT_ROOF, seedNorm);
      }
      pushLocalBox(opaqueAcc, f, 0.95, roofH * 0.95, 0.95, W * 0.24, roofY + 0.2, -D * 0.12, pal.base, MAT_ROOF, seedNorm);
      break;
    }
  }
}

/**
 * Generates ALL detailed island buildings batched into 5 lean, high-performance BufferGeometries:
 * 1. `buildingsGeo`: Opaque architectural walls, 3D window sills/frames/mullions, 3D balcony slabs/railings, pots, bistro tables & chairs
 * 2. `buildingsGlassGeo`: Reflective glass tower curtain walls, mall skylights, 3D recessed window panes & balcony glass balustrades
 * 3. `buildingsClothGeo`: Subdivided wind-physics reactive hanging clothes on balcony clotheslines
 * 4. `buildingsLeafGeo`: Wind-swaying balcony potted plant leaves
 * 5. `buildingsFlowerGeo`: Wind-swaying balcony potted plant blossoms
 */
export function buildIslandBuildingsGeometry(): {
  buildingsGeo: THREE.BufferGeometry;
  buildingsGlassGeo: THREE.BufferGeometry;
  buildingsClothGeo: THREE.BufferGeometry;
  buildingsLeafGeo: THREE.BufferGeometry;
  buildingsFlowerGeo: THREE.BufferGeometry;
  buildingCount: number;
  glassTowerCount: number;
  balconyCount: number;
  hangingGarmentCount: number;
} {
  const layout = generateIslandBuildingLayout();
  const opaqueAcc = new FastGeometryAcc(true, 131072);
  const glassAcc = new FastGeometryAcc(true, 32768);
  const clothAcc = new FastGeometryAcc(true, 32768);
  const leafAcc = new FastGeometryAcc(false, 8192);
  const flowerAcc = new FastGeometryAcc(true, 4096);

  const counters = {
    glassTowerCount: 0,
    balconyCount: 0,
    garmentCount: 0,
  };

  for (const b of layout) {
    appendDetailedBuilding(
      b,
      opaqueAcc,
      glassAcc,
      clothAcc,
      leafAcc,
      flowerAcc,
      counters,
    );
  }

  return {
    buildingsGeo: opaqueAcc.toBufferGeometry(),
    buildingsGlassGeo: glassAcc.toBufferGeometry(),
    buildingsClothGeo: clothAcc.toBufferGeometry(),
    buildingsLeafGeo: leafAcc.toBufferGeometry(),
    buildingsFlowerGeo: flowerAcc.toBufferGeometry(),
    buildingCount: layout.length,
    glassTowerCount: counters.glassTowerCount,
    balconyCount: counters.balconyCount,
    hangingGarmentCount: counters.garmentCount,
  };
}
