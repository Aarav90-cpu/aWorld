import * as THREE from "three";

type RGB = [number, number, number];

export const AIRPORT_BOUNDS = {
  xMin: -1090,
  xMax: -720,
  zMin: -64,
  zMax: 260,
  centerX: -905,
  centerZ: 98,
  /** Landside Terminal Access Boulevard connecting Airport East drop-off straight into CR-01 at (-733, 319) */
  accessRoadX: -733,
  accessRoadZStart: 256,
  accessRoadZEnd: 325,
  accessRoadHalfW: 7.5,
} as const;

export interface BuiltAirportGeometries {
  runwayGeo: THREE.BufferGeometry;
  apronConcreteGeo: THREE.BufferGeometry;
  taxiwayGeo: THREE.BufferGeometry;
  structuresGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  signageGeo: THREE.BufferGeometry;
  lightsGeo: THREE.BufferGeometry;
  terminalCount: number;
  terminalFloors: number;
  jetBridgeCount: number;
  aircraftCount: number;
  shuttleBusCount: number;
  coneCount: number;
}

/**
 * Growable Float32Array geometry accumulator (zero GC overhead, builds full International Airport in <25ms!).
 */
class FastGeoAcc {
  private pos: Float32Array;
  private norm: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;
  private vCount = 0;
  private cap: number;
  private readonly withColor: boolean;

  constructor(initialVerts = 16384, withColor = true) {
    this.cap = initialVerts;
    this.withColor = withColor;
    this.pos = new Float32Array(initialVerts * 3);
    this.norm = new Float32Array(initialVerts * 3);
    this.uv = new Float32Array(initialVerts * 2);
    this.col = withColor ? new Float32Array(initialVerts * 3) : new Float32Array(0);
  }

  private ensure(addVerts: number): void {
    const needed = this.vCount + addVerts;
    if (needed <= this.cap) return;
    let newCap = this.cap;
    while (newCap < needed) newCap *= 2;
    const grow = (old: Float32Array, stride: number) => {
      const next = new Float32Array(newCap * stride);
      next.set(old);
      return next;
    };
    this.pos = grow(this.pos, 3);
    this.norm = grow(this.norm, 3);
    this.uv = grow(this.uv, 2);
    if (this.withColor) this.col = grow(this.col, 3);
    this.cap = newCap;
  }

  pushVert(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    rgb: RGB = [1, 1, 1],
  ): void {
    const i = this.vCount++;
    const i3 = i * 3;
    const i2 = i * 2;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.norm[i3] = nx; this.norm[i3 + 1] = ny; this.norm[i3 + 2] = nz;
    this.uv[i2] = u; this.uv[i2 + 1] = v;
    if (this.withColor) {
      this.col[i3] = rgb[0]; this.col[i3 + 1] = rgb[1]; this.col[i3 + 2] = rgb[2];
    }
  }

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number,
    rgb: RGB = [1, 1, 1],
  ): void {
    this.ensure(3);
    this.pushVert(ax, ay, az, nx, ny, nz, u0, v0, rgb);
    this.pushVert(bx, by, bz, nx, ny, nz, u1, v1, rgb);
    this.pushVert(cx, cy, cz, nx, ny, nz, u2, v2, rgb);
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number,
    rgb: RGB = [1, 1, 1],
  ): void {
    this.ensure(6);
    this.pushVert(ax, ay, az, nx, ny, nz, u0, v0, rgb);
    this.pushVert(bx, by, bz, nx, ny, nz, u1, v1, rgb);
    this.pushVert(cx, cy, cz, nx, ny, nz, u2, v2, rgb);
    this.pushVert(ax, ay, az, nx, ny, nz, u0, v0, rgb);
    this.pushVert(cx, cy, cz, nx, ny, nz, u2, v2, rgb);
    this.pushVert(dx, dy, dz, nx, ny, nz, u3, v3, rgb);
  }

  /** Horizontal ground quad on XZ plane facing +Y */
  pushFlatRect(
    x0: number, x1: number, z0: number, z1: number, y: number,
    u0: number, v0: number, u1: number, v1: number,
    rgb: RGB = [1, 1, 1],
  ): void {
    // Counter-clockwise when viewed from +Y
    this.pushQuad(
      x0, y, z1,
      x1, y, z1,
      x1, y, z0,
      x0, y, z0,
      0, 1, 0,
      u0, v0, u1, v0, u1, v1, u0, v1,
      rgb,
    );
  }

  /** Axis-aligned or yaw-rotated 3D box anchored at bottom-center (cx, bottomY, cz) */
  pushBox(
    cx: number, bottomY: number, cz: number,
    w: number, h: number, d: number,
    rgb: RGB,
    uvX = 0.15,
    uvY = 0.5,
    yawRad = 0,
    includeBottom = false,
  ): void {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const c = Math.cos(yawRad);
    const s = Math.sin(yawRad);
    const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx * c + lz * s,
      bottomY + ly,
      cz - lx * s + lz * c,
    ];
    const nrm = (nx: number, ny: number, nz: number): [number, number, number] => [
      nx * c + nz * s,
      ny,
      -nx * s + nz * c,
    ];

    const p000 = pt(-hw, 0, -hd), p100 = pt(hw, 0, -hd), p110 = pt(hw, h, -hd), p010 = pt(-hw, h, -hd);
    const p001 = pt(-hw, 0, hd), p101 = pt(hw, 0, hd), p111 = pt(hw, h, hd), p011 = pt(-hw, h, hd);
    const nPz = nrm(0, 0, 1), nNz = nrm(0, 0, -1), nPx = nrm(1, 0, 0), nNx = nrm(-1, 0, 0);

    this.pushQuad(p001[0], p001[1], p001[2], p101[0], p101[1], p101[2], p111[0], p111[1], p111[2], p011[0], p011[1], p011[2], nPz[0], nPz[1], nPz[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
    this.pushQuad(p100[0], p100[1], p100[2], p000[0], p000[1], p000[2], p010[0], p010[1], p010[2], p110[0], p110[1], p110[2], nNz[0], nNz[1], nNz[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
    this.pushQuad(p101[0], p101[1], p101[2], p100[0], p100[1], p100[2], p110[0], p110[1], p110[2], p111[0], p111[1], p111[2], nPx[0], nPx[1], nPx[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
    this.pushQuad(p000[0], p000[1], p000[2], p001[0], p001[1], p001[2], p011[0], p011[1], p011[2], p010[0], p010[1], p010[2], nNx[0], nNx[1], nNx[2], uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
    this.pushQuad(p011[0], p011[1], p011[2], p111[0], p111[1], p111[2], p110[0], p110[1], p110[2], p010[0], p010[1], p010[2], 0, 1, 0, uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
    if (includeBottom) {
      this.pushQuad(p000[0], p000[1], p000[2], p100[0], p100[1], p100[2], p101[0], p101[1], p101[2], p001[0], p001[1], p001[2], 0, -1, 0, uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY, rgb);
    }
  }

  /** Vertical cylinder/frustum/cone anchored at bottom-center (cx, bottomY, cz) */
  pushCylinder(
    cx: number, bottomY: number, cz: number,
    rTop: number, rBot: number, h: number,
    sides: number,
    rgb: RGB,
    uvX = 0.15,
    uvY = 0.5,
    capTop = true,
  ): void {
    const y0 = bottomY;
    const y1 = bottomY + h;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const midA = 0.5 * (a0 + a1);
      const slopeN = (rBot - rTop) / Math.max(h, 0.01);
      const nLen = Math.hypot(1, slopeN) || 1;
      const nx = Math.cos(midA) / nLen;
      const ny = slopeN / nLen;
      const nz = Math.sin(midA) / nLen;

      if (rTop < 0.005) {
        this.pushTri(
          cx + c1 * rBot, y0, cz + s1 * rBot,
          cx + c0 * rBot, y0, cz + s0 * rBot,
          cx, y1, cz,
          nx, ny, nz,
          uvX, uvY, uvX, uvY, uvX, uvY,
          rgb,
        );
      } else {
        this.pushQuad(
          cx + c1 * rBot, y0, cz + s1 * rBot,
          cx + c0 * rBot, y0, cz + s0 * rBot,
          cx + c0 * rTop, y1, cz + s0 * rTop,
          cx + c1 * rTop, y1, cz + s1 * rTop,
          nx, ny, nz,
          uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY,
          rgb,
        );
        if (capTop) {
          this.pushTri(
            cx, y1, cz,
            cx + c1 * rTop, y1, cz + s1 * rTop,
            cx + c0 * rTop, y1, cz + s0 * rTop,
            0, 1, 0,
            uvX, uvY, uvX, uvY, uvX, uvY,
            rgb,
          );
        }
      }
    }
  }

  /** Horizontal cylinder along local X axis (used for aircraft fuselages & jet engines!) */
  pushHorizontalTube(
    cx: number, cy: number, cz: number,
    x0: number, x1: number,
    r0: number, r1: number,
    sides: number,
    yawRad: number,
    rgb: RGB,
    uvX = 0.75,
    uvY = 0.5,
  ): void {
    const c = Math.cos(yawRad);
    const s = Math.sin(yawRad);
    const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx * c + lz * s,
      cy + ly,
      cz - lx * s + lz * c,
    ];
    const nrm = (nx: number, ny: number, nz: number): [number, number, number] => [
      nx * c + nz * s,
      ny,
      -nx * s + nz * c,
    ];

    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const midA = 0.5 * (a0 + a1);
      const p00 = pt(x0, Math.sin(a0) * r0, Math.cos(a0) * r0);
      const p01 = pt(x0, Math.sin(a1) * r0, Math.cos(a1) * r0);
      const p11 = pt(x1, Math.sin(a1) * r1, Math.cos(a1) * r1);
      const p10 = pt(x1, Math.sin(a0) * r1, Math.cos(a0) * r1);
      const nW = nrm(0, Math.sin(midA), Math.cos(midA));
      this.pushQuad(
        p00[0], p00[1], p00[2],
        p10[0], p10[1], p10[2],
        p11[0], p11[1], p11[2],
        p01[0], p01[1], p01[2],
        nW[0], nW[1], nW[2],
        uvX, uvY, uvX, uvY, uvX, uvY, uvX, uvY,
        rgb,
      );
    }
  }

  toGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    if (this.vCount === 0) {
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(6), 2));
      if (this.withColor) geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(9), 3));
      return geo;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.vCount * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(this.norm.subarray(0, this.vCount * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(this.uv.subarray(0, this.vCount * 2), 2));
    if (this.withColor) {
      geo.setAttribute("color", new THREE.BufferAttribute(this.col.subarray(0, this.vCount * 3), 3));
    }
    geo.computeBoundingSphere();
    return geo;
  }
}

// Material UV.x codes matching LOWPOLY_BUILDING_FRAGMENT_SHADER & ARCHITECTURAL_GLASS_FRAGMENT_SHADER
const MAT_CONCRETE = 0.15;
const MAT_ROOF = 0.45;
const MAT_METAL = 0.75;
const GLASS_CURTAIN = 0.20;
const GLASS_CANOPY = 0.85;

// Palette constants
const WHITE_ALBEDO: RGB = [0.95, 0.96, 0.98];
const CONCRETE_LIGHT: RGB = [0.78, 0.79, 0.80];
const CONCRETE_DARK: RGB = [0.56, 0.58, 0.61];
const STEEL_SILVER: RGB = [0.76, 0.80, 0.85];
const STEEL_DARK: RGB = [0.22, 0.25, 0.30];
const ROOF_GRAPHITE: RGB = [0.28, 0.31, 0.36];
const TERMINAL_GLASS_TINT: RGB = [0.52, 0.78, 0.95];
const ATC_GLASS_TINT: RGB = [0.42, 0.74, 0.88];
const SAFETY_ORANGE: RGB = [0.98, 0.40, 0.06];
const SAFETY_RED: RGB = [0.88, 0.16, 0.14];
const AVIATION_YELLOW: RGB = [0.96, 0.78, 0.12];
const ASPHALT_MARKING_WHITE: RGB = [0.94, 0.95, 0.97];
const ASPHALT_ROAD_DARK: RGB = [0.20, 0.22, 0.26];
const RUBBER_DARK: RGB = [0.12, 0.13, 0.15];
const BUS_BLUE: RGB = [0.10, 0.36, 0.76];
const BUS_CREAM: RGB = [0.94, 0.96, 0.98];

interface AirlineLivery {
  tail: RGB;
  stripe: RGB;
  engine: RGB;
}

const AIRLINE_LIVERIES: readonly AirlineLivery[] = [
  { tail: [0.08, 0.34, 0.78], stripe: [0.94, 0.72, 0.14], engine: [0.10, 0.36, 0.78] }, // Aurora Cobalt & Gold
  { tail: [0.04, 0.58, 0.62], stripe: [0.06, 0.64, 0.68], engine: [0.88, 0.90, 0.93] }, // Pacific Teal
  { tail: [0.82, 0.14, 0.20], stripe: [0.86, 0.18, 0.22], engine: [0.80, 0.16, 0.20] }, // Solaris Crimson
  { tail: [0.12, 0.20, 0.44], stripe: [0.18, 0.68, 0.92], engine: [0.14, 0.24, 0.48] }, // Horizon Navy & Cyan
];

/**
 * Adds a vivid orange-and-white reflective aviation safety cone grounded at (x, y, z).
 */
function appendSafetyCone(acc: FastGeoAcc, x: number, y: number, z: number): void {
  // Heavy black rubber weighted base
  acc.pushBox(x, y, z, 0.46, 0.06, 0.46, RUBBER_DARK, MAT_ROOF, 0.5);
  // Lower orange cone body
  acc.pushCylinder(x, y + 0.06, z, 0.11, 0.18, 0.34, 6, SAFETY_ORANGE, MAT_ROOF, 0.5, false);
  // Crisp white reflective collar stripe
  acc.pushCylinder(x, y + 0.40, z, 0.075, 0.11, 0.18, 6, WHITE_ALBEDO, MAT_ROOF, 0.5, false);
  // Upper orange cone tip
  acc.pushCylinder(x, y + 0.58, z, 0.015, 0.075, 0.24, 6, SAFETY_ORANGE, MAT_ROOF, 0.5, true);
}

/**
 * Adds a concrete Jersey blast barricade segment with alternating red/white aviation safety stripes + perimeter security fence!
 */
function appendBarricadeRun(
  acc: FastGeoAcc,
  x0: number, z0: number,
  x1: number, z1: number,
  y: number,
  withSecurityFence = true,
): void {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1.0) return;
  const yawRad = Math.atan2(dx, dz);
  const segLen = 5.0;
  const count = Math.max(1, Math.round(len / segLen));
  const step = len / count;
  const ux = dx / len;
  const uz = dz / len;

  for (let i = 0; i < count; i++) {
    const dMid = (i + 0.5) * step;
    const mx = x0 + ux * dMid;
    const mz = z0 + uz * dMid;
    // Lower tapered concrete Jersey barrier base
    acc.pushBox(mx, y, mz, 0.85, 0.55, step - 0.12, CONCRETE_LIGHT, MAT_CONCRETE, 0.3, yawRad);
    // Upper concrete barrier wall with red/white alternating aviation hazard blocks
    const hazardRgb = i % 2 === 0 ? SAFETY_RED : WHITE_ALBEDO;
    acc.pushBox(mx, y + 0.55, mz, 0.42, 0.58, step - 0.14, CONCRETE_DARK, MAT_CONCRETE, 0.3, yawRad);
    acc.pushBox(mx, y + 0.78, mz, 0.48, 0.28, step * 0.72, hazardRgb, MAT_ROOF, 0.3, yawRad);

    // Galvanized perimeter security fence posts & top horizontal tension rails
    if (withSecurityFence) {
      const postX = x0 + ux * (i * step);
      const postZ = z0 + uz * (i * step);
      acc.pushBox(postX, y + 1.12, postZ, 0.10, 1.85, 0.10, STEEL_SILVER, MAT_METAL, 0.4, yawRad);
      acc.pushBox(mx, y + 2.88, mz, 0.06, 0.06, step, STEEL_SILVER, MAT_METAL, 0.4, yawRad);
      acc.pushBox(mx, y + 2.02, mz, 0.05, 0.05, step, STEEL_SILVER, MAT_METAL, 0.4, yawRad);
    }
  }
}

/**
 * Builds an iconic 7-story Glass Airport Terminal (~28m tall) with gleaming Fresnel reflective
 * glass facades on all sides, protruding 3D structural aluminum mullions, 7 articulated floor slabs,
 * cantilevered aerodynamic wing roof, landside drop-off portico, and illuminated rooftop terminal signage!
 */
function appendSevenStoryTerminal(
  structAcc: FastGeoAcc,
  glassAcc: FastGeoAcc,
  signAcc: FastGeoAcc,
  lightAcc: FastGeoAcc,
  cx: number,
  cz: number,
  widthX: number, // 24m deep (East-West)
  lengthZ: number, // 84m long (North-South)
  terminalIndex: 0 | 1,
): void {
  const floors = 7;
  const floorH = 3.85;
  const totalH = floors * floorH; // 26.95m (7 full stories!)
  const yBase = 0.08;
  const seedNorm = terminalIndex === 0 ? 0.24 : 0.72;

  // 1. Ground structural granite podium plinth & recessed arrival concourse base
  structAcc.pushBox(cx, yBase, cz, widthX + 1.6, 0.75, lengthZ + 1.6, CONCRETE_DARK, MAT_CONCRETE, seedNorm);

  // 2. Full 7-Story Gleaming Fresnel Glass Curtain Wall Box (all 4 sides reflect sky, clouds & glow at night!)
  const gW = widthX - 0.5;
  const gD = lengthZ - 0.5;
  glassAcc.pushBox(cx, yBase + 0.75, cz, gW, totalH - 0.75, gD, TERMINAL_GLASS_TINT, GLASS_CURTAIN, seedNorm);

  // 3. 7 Distinct Protruding Horizontal Structural Floor Slabs (clearly articulating all 7 floors!)
  for (let f = 1; f <= floors; f++) {
    const fy = yBase + f * floorH;
    const isTopCornice = f === floors;
    const slabH = isTopCornice ? 0.85 : 0.46;
    const overhang = isTopCornice ? 1.8 : 0.65;
    structAcc.pushBox(
      cx, fy - slabH * 0.5, cz,
      widthX + overhang, slabH, lengthZ + overhang,
      isTopCornice ? STEEL_SILVER : CONCRETE_LIGHT,
      isTopCornice ? MAT_METAL : MAT_CONCRETE,
      seedNorm,
      0,
      true,
    );
  }

  // 4. Protruding 3D Brushed-Aluminum Curtain-Wall Mullions & Structural Columns along West (Airside) & East (Landside) glass facades!
  const zBays = 14;
  for (let i = 0; i <= zBays; i++) {
    const mz = cz - lengthZ * 0.5 + (i / zBays) * lengthZ;
    const isMajorPier = i % 2 === 0;
    const colW = isMajorPier ? 0.52 : 0.22;
    const colD = isMajorPier ? 0.48 : 0.24;
    // West (Left/Airside) glass facade mullions
    structAcc.pushBox(cx - widthX * 0.5 - 0.08, yBase, mz, colW, totalH, colD, isMajorPier ? STEEL_SILVER : STEEL_DARK, MAT_METAL, seedNorm);
    // East (Right/Landside) glass facade mullions
    structAcc.pushBox(cx + widthX * 0.5 + 0.08, yBase, mz, colW, totalH, colD, isMajorPier ? STEEL_SILVER : STEEL_DARK, MAT_METAL, seedNorm);
  }
  const xBays = 4;
  for (let i = 1; i < xBays; i++) {
    const mx = cx - widthX * 0.5 + (i / xBays) * widthX;
    structAcc.pushBox(mx, yBase, cz - lengthZ * 0.5 - 0.08, 0.30, totalH, 0.34, STEEL_DARK, MAT_METAL, seedNorm);
    structAcc.pushBox(mx, yBase, cz + lengthZ * 0.5 + 0.08, 0.30, totalH, 0.34, STEEL_DARK, MAT_METAL, seedNorm);
  }

  // 5. Sweeping Cantilevered Aerodynamic Gull-Wing Roof Canopy + Central Skylight Spine!
  const roofY = yBase + totalH + 0.4;
  structAcc.pushBox(cx, roofY, cz, widthX + 7.5, 0.85, lengthZ + 5.2, WHITE_ALBEDO, MAT_METAL, seedNorm, 0, true);
  structAcc.pushBox(cx, roofY + 0.85, cz, widthX + 2.4, 1.35, lengthZ - 2.0, ROOF_GRAPHITE, MAT_ROOF, seedNorm);
  // Reflective glass skylight spine crowning the terminal roof
  glassAcc.pushBox(cx, roofY + 2.20, cz, 7.2, 1.15, lengthZ - 10.0, TERMINAL_GLASS_TINT, GLASS_CANOPY, seedNorm);

  // 6. Landside (East) Elevated Departure/Arrival Glass Drop-Off Canopy & Support Columns
  const canopyX = cx + widthX * 0.5 + 3.8;
  structAcc.pushBox(canopyX, yBase + 4.9, cz, 7.4, 0.38, lengthZ - 6.0, STEEL_SILVER, MAT_METAL, seedNorm, 0, true);
  glassAcc.pushBox(canopyX, yBase + 5.28, cz, 6.8, 0.14, lengthZ - 8.0, TERMINAL_GLASS_TINT, GLASS_CANOPY, seedNorm);
  for (let i = 0; i < 6; i++) {
    const pz = cz - lengthZ * 0.42 + (i / 5) * (lengthZ * 0.84);
    structAcc.pushCylinder(canopyX + 3.1, yBase, pz, 0.24, 0.28, 4.9, 6, STEEL_SILVER, MAT_METAL, seedNorm);
    // Warm drop-off soffit lights under the landside canopy
    lightAcc.pushBox(canopyX, yBase + 4.82, pz, 1.8, 0.12, 1.4, [1.0, 0.86, 0.62], 0.1, 0.2);
  }

  // 7. Crisp Illuminated Rooftop Terminal Signs ("TERMINAL 1" / "TERMINAL 2") facing BOTH Airside (West) and Landside (East)!
  const signW = 24.0;
  const signH = 5.4;
  const signY = roofY + 2.1;
  const u0 = terminalIndex === 0 ? 0.0 : 0.5;
  const u1 = terminalIndex === 0 ? 0.5 : 1.0;
  // Cabinet backing box on West (Airside) fascia
  structAcc.pushBox(cx - widthX * 0.5 - 1.2, signY, cz, 0.7, signH + 0.5, signW + 0.6, STEEL_DARK, MAT_METAL, seedNorm);
  // Airside West-facing glowing sign face (-X normal)
  signAcc.pushQuad(
    cx - widthX * 0.5 - 1.58, signY, cz + signW * 0.5,
    cx - widthX * 0.5 - 1.58, signY, cz - signW * 0.5,
    cx - widthX * 0.5 - 1.58, signY + signH, cz - signW * 0.5,
    cx - widthX * 0.5 - 1.58, signY + signH, cz + signW * 0.5,
    -1, 0, 0,
    u0, 0.5, u1, 0.5, u1, 1.0, u0, 1.0,
  );
  // Landside East-facing glowing sign face (+X normal)
  structAcc.pushBox(cx + widthX * 0.5 + 1.2, signY, cz, 0.7, signH + 0.5, signW + 0.6, STEEL_DARK, MAT_METAL, seedNorm);
  signAcc.pushQuad(
    cx + widthX * 0.5 + 1.58, signY, cz - signW * 0.5,
    cx + widthX * 0.5 + 1.58, signY, cz + signW * 0.5,
    cx + widthX * 0.5 + 1.58, signY + signH, cz + signW * 0.5,
    cx + widthX * 0.5 + 1.58, signY + signH, cz - signW * 0.5,
    1, 0, 0,
    u0, 0.5, u1, 0.5, u1, 1.0, u0, 1.0,
  );

  // Subtle architectural LED roofline accent strip along the terminal wing canopy!
  const accentRgb: RGB = terminalIndex === 0 ? [0.35, 0.82, 1.0] : [1.0, 0.84, 0.36];
  lightAcc.pushBox(cx - widthX * 0.5 - 3.6, roofY + 0.25, cz, 0.22, 0.26, lengthZ + 4.4, accentRgb, 0.1, 0.5);
  lightAcc.pushBox(cx + widthX * 0.5 + 3.6, roofY + 0.25, cz, 0.22, 0.26, lengthZ + 4.4, accentRgb, 0.1, 0.5);
}

/**
 * Builds an articulated Passenger Boarding Jet Bridge ("Leg") extending LEFT (-X) from the
 * terminal's airside glass facade straight onto the forward boarding door of a parked commercial airliner!
 */
function appendJetBridgeLeg(
  structAcc: FastGeoAcc,
  glassAcc: FastGeoAcc,
  terminalAirsideX: number,
  gateZ: number,
  aircraftDoorX: number,
  aircraftDoorZ: number,
): void {
  const yBase = 0.08;
  const deckY = 4.35;
  const rotundaX = terminalAirsideX - 2.6;

  // 1. Elevated Terminal Connector Stub & Cylindrical Glass Rotunda Hub
  structAcc.pushBox(terminalAirsideX - 1.3, deckY - 0.2, gateZ, 2.8, 3.0, 3.2, STEEL_SILVER, MAT_METAL, 0.4, 0, true);
  structAcc.pushCylinder(rotundaX, yBase, gateZ, 1.1, 1.3, deckY, 8, CONCRETE_LIGHT, MAT_CONCRETE, 0.4);
  structAcc.pushCylinder(rotundaX, deckY - 0.15, gateZ, 2.35, 2.35, 3.15, 10, WHITE_ALBEDO, MAT_METAL, 0.4);
  glassAcc.pushCylinder(rotundaX, deckY + 0.75, gateZ, 2.40, 2.40, 1.55, 10, TERMINAL_GLASS_TINT, GLASS_CURTAIN, 0.4, false);

  // 2. Telescopic Articulated Boarding Bridge Corridor stretching from rotunda to aircraft forward door!
  const dx = aircraftDoorX - rotundaX;
  const dz = aircraftDoorZ - gateZ;
  const span = Math.hypot(dx, dz);
  const midX = 0.5 * (rotundaX + aircraftDoorX);
  const midZ = 0.5 * (gateZ + aircraftDoorZ);
  const yawRad = Math.atan2(dx, dz);

  // Main structural lower & upper beams + roof of the jet bridge tunnel
  structAcc.pushBox(midX, deckY, midZ, 2.55, 0.42, span, STEEL_SILVER, MAT_METAL, 0.5, yawRad, true);
  structAcc.pushBox(midX, deckY + 2.35, midZ, 2.65, 0.40, span, WHITE_ALBEDO, MAT_METAL, 0.5, yawRad, true);
  // Gleaming reflective glass side walls along the passenger boarding tunnel!
  glassAcc.pushBox(midX, deckY + 0.42, midZ, 2.48, 1.93, span - 1.2, TERMINAL_GLASS_TINT, GLASS_CURTAIN, 0.5, yawRad);

  // Corrugated steel reinforcement ribs along tunnel span
  const ribCount = 5;
  for (let i = 1; i < ribCount; i++) {
    const f = i / ribCount;
    const rx = rotundaX + dx * f;
    const rz = gateZ + dz * f;
    structAcc.pushBox(rx, deckY - 0.05, rz, 2.72, 2.82, 0.24, STEEL_DARK, MAT_METAL, 0.5, yawRad);
  }

  // 3. Telescopic Hydraulic Support Leg Column + Dual Wheeled Drive Bogie Carriage grounded on the concrete apron!
  const legF = 0.78;
  const legX = rotundaX + dx * legF;
  const legZ = gateZ + dz * legF;
  structAcc.pushBox(legX, yBase + 0.55, legZ, 3.1, 0.35, 1.15, AVIATION_YELLOW, MAT_METAL, 0.5, yawRad);
  // Twin vertical telescoping steel leg cylinders
  const px = -dz / Math.max(span, 0.01);
  const pz = dx / Math.max(span, 0.01);
  for (const side of [-1, 1]) {
    const lx = legX + px * (side * 1.25);
    const lz = legZ + pz * (side * 1.25);
    structAcc.pushCylinder(lx, yBase + 0.7, lz, 0.22, 0.26, deckY - 0.6, 6, STEEL_SILVER, MAT_METAL, 0.5);
    // Heavy black rubber drive tires resting flush on concrete apron
    structAcc.pushBox(lx, yBase, lz, 0.42, 0.78, 0.85, RUBBER_DARK, MAT_ROOF, 0.5, yawRad);
  }

  // 4. Accordion Rubber Docking Cab Canopy sealed cleanly onto the parked airliner's forward cabin door!
  structAcc.pushBox(aircraftDoorX + 0.3, deckY - 0.1, aircraftDoorZ, 2.65, 2.85, 2.1, RUBBER_DARK, MAT_ROOF, 0.5, yawRad, true);
}

/**
 * Builds an iconic 58m-tall Airport Air Traffic Control (ATC) Tower with fluted concrete shaft,
 * mid-level radar gallery, cantilevered 360° flared reflective-glass control cab, rotating radar bar,
 * communications spires, and pulsing red aviation obstruction beacon!
 */
function appendAtcControlTower(
  structAcc: FastGeoAcc,
  glassAcc: FastGeoAcc,
  signAcc: FastGeoAcc,
  lightAcc: FastGeoAcc,
  cx: number,
  cz: number,
): void {
  const yBase = 0.08;

  // 1. Two-story concrete operations base podium + glass entrance
  structAcc.pushBox(cx, yBase, cz, 19.5, 6.2, 19.5, CONCRETE_LIGHT, MAT_CONCRETE, 0.33);
  glassAcc.pushBox(cx - 9.8, yBase + 0.8, cz, 0.25, 4.4, 13.0, ATC_GLASS_TINT, GLASS_CURTAIN, 0.33);
  structAcc.pushBox(cx, yBase + 6.2, cz, 20.6, 0.65, 20.6, STEEL_SILVER, MAT_METAL, 0.33, 0, true);

  // Illuminated "AURORA INT'L AIRPORT" sign on the ATC base podium facing Airside (West)!
  signAcc.pushQuad(
    cx - 9.95, yBase + 4.4, cz + 6.4,
    cx - 9.95, yBase + 4.4, cz - 6.4,
    cx - 9.95, yBase + 6.8, cz - 6.4,
    cx - 9.95, yBase + 6.8, cz + 6.4,
    -1, 0, 0,
    0.0, 0.0, 0.5, 0.0, 0.5, 0.5, 0.0, 0.5,
  );

  // 2. Sculpted Tapered Octagonal Concrete Shaft (y = 6.8..42.5m) with 8 Vertical Structural Ribs!
  structAcc.pushCylinder(cx, yBase + 6.8, cz, 3.8, 5.4, 35.7, 8, CONCRETE_LIGHT, MAT_CONCRETE, 0.33);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 4.45;
    const rz = cz + Math.sin(a) * 4.45;
    structAcc.pushBox(rx, yBase + 6.8, rz, 0.55, 35.5, 0.85, CONCRETE_DARK, MAT_CONCRETE, 0.33, -a);
  }

  // 3. Mid-shaft Circular Technical / Radar Equipment Balcony (y = 33.5m)
  structAcc.pushCylinder(cx, yBase + 33.0, cz, 6.2, 5.4, 1.4, 12, STEEL_SILVER, MAT_METAL, 0.33);
  structAcc.pushCylinder(cx, yBase + 34.4, cz, 4.9, 4.9, 2.4, 12, CONCRETE_DARK, MAT_CONCRETE, 0.33);

  // 4. Cantilevered Flared Control Cab Lower Funnel (y = 42.2..45.2m) + Outdoor Catwalk Rail
  structAcc.pushCylinder(cx, yBase + 42.0, cz, 7.6, 4.0, 3.2, 12, WHITE_ALBEDO, MAT_METAL, 0.33);
  structAcc.pushCylinder(cx, yBase + 45.2, cz, 8.2, 8.2, 0.45, 12, STEEL_DARK, MAT_METAL, 0.33);

  // 5. Iconic 360° Outward-Sloped Reflective Glass ATC Control Cab (y = 45.6..50.6m)!
  glassAcc.pushCylinder(cx, yBase + 45.6, cz, 7.9, 6.7, 5.0, 12, ATC_GLASS_TINT, GLASS_CURTAIN, 0.33, false);
  // Crisp angled vertical aluminum cab window mullions
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const mx = cx + Math.cos(a) * 7.35;
    const mz = cz + Math.sin(a) * 7.35;
    structAcc.pushBox(mx, yBase + 45.6, mz, 0.22, 5.0, 0.26, STEEL_DARK, MAT_METAL, 0.33, -a);
  }

  // 6. Overhanging Metallic Cab Roof Disc + Rooftop Surface Movement Radar Bar + Red Aviation Obstruction Beacon!
  structAcc.pushCylinder(cx, yBase + 50.6, cz, 8.8, 8.3, 0.9, 12, WHITE_ALBEDO, MAT_METAL, 0.33);
  structAcc.pushCylinder(cx, yBase + 51.5, cz, 4.2, 5.2, 1.4, 10, ROOF_GRAPHITE, MAT_ROOF, 0.33);
  // Rotating white airport surveillance radar bar atop pedestal
  structAcc.pushCylinder(cx, yBase + 52.9, cz, 0.45, 0.55, 1.6, 8, STEEL_SILVER, MAT_METAL, 0.33);
  structAcc.pushBox(cx, yBase + 54.4, cz, 5.4, 0.72, 0.55, WHITE_ALBEDO, MAT_METAL, 0.33, 0.45);
  structAcc.pushBox(cx, yBase + 54.4, cz, 5.4, 0.24, 0.62, SAFETY_RED, MAT_ROOF, 0.33, 0.45);
  // Tall communications spire + pulsing glowing red aviation obstruction beacon (y = 58.2m!)
  structAcc.pushCylinder(cx + 2.2, yBase + 52.8, cz - 1.6, 0.08, 0.18, 5.2, 6, STEEL_SILVER, MAT_METAL, 0.33);
  lightAcc.pushCylinder(cx + 2.2, yBase + 58.0, cz - 1.6, 0.42, 0.42, 0.68, 8, [1.0, 0.14, 0.10], 0.9, 0.25);
  // Warm interior cab glow rim & catwalk aviation beacon ring
  lightAcc.pushCylinder(cx, yBase + 50.35, cz, 8.5, 8.5, 0.22, 12, [1.0, 0.22, 0.16], 0.9, 0.65, false);
}

/**
 * Builds a realistic multi-part 3D Commercial Passenger Airliner grounded cleanly on its landing gear!
 * Local +X is the aircraft NOSE direction (rotates cleanly via `yawRad`; yaw = 0 points nose East `+X` toward terminals!).
 */
function appendCommercialAirliner(
  structAcc: FastGeoAcc,
  glassAcc: FastGeoAcc,
  lightAcc: FastGeoAcc,
  cx: number,
  cz: number,
  yawRad: number,
  scale: number,
  liveryIdx: number,
): void {
  const livery = AIRLINE_LIVERIES[liveryIdx % AIRLINE_LIVERIES.length];
  const yBase = 0.08;
  const fuseY = yBase + 2.85 * scale;
  const rFuse = 1.85 * scale;
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
    cx + lx * c + lz * s,
    ly,
    cz - lx * s + lz * c,
  ];

  // 1. Main Cylindrical Passenger Fuselage + Tapered Nose Radome + Swept Tail Cone
  structAcc.pushHorizontalTube(cx, fuseY, cz, -10.5 * scale, 9.8 * scale, rFuse, rFuse, 10, yawRad, WHITE_ALBEDO, MAT_METAL, 0.6);
  // Tapered aerodynamic nose & radome tip
  structAcc.pushHorizontalTube(cx, fuseY - 0.15 * scale, cz, 9.8 * scale, 13.4 * scale, rFuse, 0.72 * scale, 10, yawRad, WHITE_ALBEDO, MAT_METAL, 0.6);
  structAcc.pushHorizontalTube(cx, fuseY - 0.30 * scale, cz, 13.4 * scale, 15.0 * scale, 0.72 * scale, 0.12 * scale, 8, yawRad, WHITE_ALBEDO, MAT_METAL, 0.6);
  // Tapered tail cone
  structAcc.pushHorizontalTube(cx, fuseY + 0.35 * scale, cz, -16.8 * scale, -10.5 * scale, 0.35 * scale, rFuse, 10, yawRad, WHITE_ALBEDO, MAT_METAL, 0.6);

  // Dark panoramic cockpit windshield & passenger cabin window belt
  const cp = pt(11.4 * scale, fuseY + 0.45 * scale, 0);
  glassAcc.pushBox(cp[0], cp[1], cp[2], 2.1 * scale, 0.75 * scale, 2.35 * scale, [0.10, 0.18, 0.28], GLASS_CURTAIN, 0.6, yawRad);
  // Airline fuselage cheatline livery stripe along both sides
  const stL = pt(-0.5 * scale, fuseY + 0.08 * scale, rFuse * 0.92);
  const stR = pt(-0.5 * scale, fuseY + 0.08 * scale, -rFuse * 0.92);
  structAcc.pushBox(stL[0], stL[1], stL[2], 20.4 * scale, 0.48 * scale, 0.26 * scale, livery.stripe, MAT_METAL, 0.6, yawRad);
  structAcc.pushBox(stR[0], stR[1], stR[2], 20.4 * scale, 0.48 * scale, 0.26 * scale, livery.stripe, MAT_METAL, 0.6, yawRad);

  // 2. Swept Tapered Main Wings + Upturned Winglets + Under-Wing Turbofan Jet Engines (Left & Right!)
  for (const side of [-1, 1] as const) {
    // Inner thick wing box
    const wIn = pt(-0.5 * scale, fuseY - 0.75 * scale, side * 4.8 * scale);
    structAcc.pushBox(wIn[0], wIn[1], wIn[2], 5.6 * scale, 0.52 * scale, 7.6 * scale, STEEL_SILVER, MAT_METAL, 0.6, yawRad + side * 0.34, true);
    // Outer swept wing panel
    const wOut = pt(-3.5 * scale, fuseY - 0.45 * scale, side * 11.4 * scale);
    structAcc.pushBox(wOut[0], wOut[1], wOut[2], 3.3 * scale, 0.32 * scale, 7.8 * scale, STEEL_SILVER, MAT_METAL, 0.6, yawRad + side * 0.38, true);
    // Distinctive painted upturned winglet!
    const wTip = pt(-5.1 * scale, fuseY - 0.35 * scale, side * 14.9 * scale);
    structAcc.pushBox(wTip[0], wTip[1], wTip[2], 1.7 * scale, 2.1 * scale, 0.22 * scale, livery.tail, MAT_METAL, 0.6, yawRad + side * 0.15);

    // Wingtip Navigation Strobe Light (Red on Port/Left -Z when facing +X, Green on Starboard/Right +Z!)
    const navPos = pt(-5.2 * scale, fuseY + 0.1 * scale, side * 15.1 * scale);
    const navCol: RGB = side < 0 ? [1.0, 0.12, 0.10] : [0.12, 1.0, 0.35];
    lightAcc.pushBox(navPos[0], navPos[1], navPos[2], 0.36, 0.32, 0.36, navCol, 0.9, liveryIdx * 0.2);

    // Twin Under-Wing High-Bypass Turbofan Jet Engine Nacelle + Dark Intake Core + Pylon!
    const engX = 1.6 * scale;
    const engZ = side * 5.6 * scale;
    const engY = fuseY - 1.55 * scale;
    const ep = pt(engX, engY, engZ);
    structAcc.pushHorizontalTube(ep[0], ep[1], ep[2], -1.8 * scale, 2.2 * scale, 0.86 * scale, 1.02 * scale, 8, yawRad, livery.engine, MAT_METAL, 0.6);
    const intakeP = pt(engX + 2.15 * scale, engY, engZ);
    structAcc.pushBox(intakeP[0], intakeP[1] - 0.72 * scale, intakeP[2], 0.25 * scale, 1.44 * scale, 1.44 * scale, RUBBER_DARK, MAT_ROOF, 0.6, yawRad);
    const pylonP = pt(engX - 0.2 * scale, engY + 0.75 * scale, engZ);
    structAcc.pushBox(pylonP[0], pylonP[1], pylonP[2], 2.4 * scale, 0.85 * scale, 0.42 * scale, STEEL_DARK, MAT_METAL, 0.6, yawRad);
  }

  // 3. Tall Painted Vertical Tail Fin Stabilizer + Horizontal Tailplanes
  const finP = pt(-13.2 * scale, fuseY + 1.0 * scale, 0);
  structAcc.pushBox(finP[0], finP[1], finP[2], 4.8 * scale, 5.6 * scale, 0.42 * scale, livery.tail, MAT_METAL, 0.6, yawRad);
  const finTop = pt(-14.6 * scale, fuseY + 5.6 * scale, 0);
  structAcc.pushBox(finTop[0], finTop[1], finTop[2], 3.1 * scale, 1.9 * scale, 0.36 * scale, livery.tail, MAT_METAL, 0.6, yawRad);
  // Tail anti-collision white strobe
  const tailStrobe = pt(-16.1 * scale, fuseY + 7.4 * scale, 0);
  lightAcc.pushBox(tailStrobe[0], tailStrobe[1], tailStrobe[2], 0.34, 0.34, 0.34, [1.0, 0.96, 0.88], 0.9, 0.5);

  for (const side of [-1, 1] as const) {
    const hTail = pt(-14.4 * scale, fuseY + 0.8 * scale, side * 3.2 * scale);
    structAcc.pushBox(hTail[0], hTail[1], hTail[2], 2.4 * scale, 0.26 * scale, 5.2 * scale, STEEL_SILVER, MAT_METAL, 0.6, yawRad + side * 0.32, true);
  }

  // 4. Tricycle Landing Gear Struts & Dual Rubber Wheels grounded flush on concrete apron (yBase!)
  const noseGear = pt(10.8 * scale, yBase, 0);
  structAcc.pushCylinder(noseGear[0], yBase + 0.45, noseGear[2], 0.16 * scale, 0.18 * scale, fuseY - yBase - 1.2, 6, STEEL_SILVER, MAT_METAL, 0.6);
  structAcc.pushBox(noseGear[0], yBase, noseGear[2], 0.85 * scale, 0.72 * scale, 0.62 * scale, RUBBER_DARK, MAT_ROOF, 0.6, yawRad);
  for (const side of [-1, 1] as const) {
    const mainGear = pt(-1.6 * scale, yBase, side * 3.4 * scale);
    structAcc.pushCylinder(mainGear[0], yBase + 0.55, mainGear[2], 0.20 * scale, 0.22 * scale, fuseY - yBase - 1.2, 6, STEEL_SILVER, MAT_METAL, 0.6);
    structAcc.pushBox(mainGear[0], yBase, mainGear[2], 1.35 * scale, 0.95 * scale, 0.95 * scale, RUBBER_DARK, MAT_ROOF, 0.6, yawRad);
  }
}

/**
 * Builds a Detailed 3D Low-Floor Wide-Body Airport Apron Shuttle Bus (12.4m long x 3.0m wide x 3.1m tall)
 * with cobalt/white/yellow airport transfer livery, panoramic tinted glass windows, rooftop AC units,
 * wheels, headlights & glowing amber rooftop strobe beacon!
 */
function appendAirportShuttleBus(
  structAcc: FastGeoAcc,
  glassAcc: FastGeoAcc,
  lightAcc: FastGeoAcc,
  cx: number,
  cz: number,
  yawRad: number,
): void {
  const yBase = 0.09;
  const len = 12.2;
  const wid = 2.95;
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
    cx + lx * c + lz * s,
    ly,
    cz - lx * s + lz * c,
  ];

  // 1. Lower cobalt-blue chassis skirt + upper crisp white body + airport yellow safety stripe
  structAcc.pushBox(cx, yBase + 0.36, cz, wid, 0.92, len, BUS_BLUE, MAT_METAL, 0.45, yawRad, true);
  structAcc.pushBox(cx, yBase + 1.28, cz, wid - 0.04, 0.24, len - 0.06, AVIATION_YELLOW, MAT_ROOF, 0.45, yawRad);
  structAcc.pushBox(cx, yBase + 1.52, cz, wid - 0.06, 1.48, len - 0.10, BUS_CREAM, MAT_METAL, 0.45, yawRad);

  // 2. Panoramic reflective tinted glass passenger windows (both flanks + wide front/rear windshields!)
  glassAcc.pushBox(cx, yBase + 1.56, cz, wid + 0.02, 1.08, len - 0.72, [0.16, 0.28, 0.42], GLASS_CURTAIN, 0.45, yawRad);
  glassAcc.pushBox(cx, yBase + 1.50, cz, wid - 0.38, 1.18, len + 0.02, [0.16, 0.28, 0.42], GLASS_CURTAIN, 0.45, yawRad);

  // 3. Rooftop dual white HVAC cooling pods + amber airport safety strobe beacon
  const ac1 = pt(0, yBase + 3.0, -2.6);
  const ac2 = pt(0, yBase + 3.0, 2.2);
  structAcc.pushBox(ac1[0], ac1[1], ac1[2], 1.75, 0.32, 2.4, WHITE_ALBEDO, MAT_METAL, 0.45, yawRad);
  structAcc.pushBox(ac2[0], ac2[1], ac2[2], 1.75, 0.32, 2.4, WHITE_ALBEDO, MAT_METAL, 0.45, yawRad);
  const beacon = pt(0, yBase + 3.02, 4.9);
  lightAcc.pushCylinder(beacon[0], beacon[1], beacon[2], 0.16, 0.18, 0.24, 6, [1.0, 0.68, 0.06], 0.9, 0.35);

  // 4. Four rubber bus tires grounded cleanly on asphalt/concrete
  for (const sx of [-1, 1] as const) {
    for (const sz of [-3.6, 3.6] as const) {
      const wp = pt(sx * (wid * 0.44), yBase, sz);
      structAcc.pushBox(wp[0], wp[1], wp[2], 0.36, 0.88, 0.92, RUBBER_DARK, MAT_ROOF, 0.45, yawRad);
    }
  }

  // 5. Glowing warm-white front headlights (+Z local) & red rear tail lights (-Z local)
  for (const sx of [-1, 1] as const) {
    const hl = pt(sx * 1.05, yBase + 0.72, len * 0.5 + 0.02);
    lightAcc.pushBox(hl[0], hl[1], hl[2], 0.44, 0.24, 0.10, [1.0, 0.96, 0.84], 0.1, 0.1, yawRad);
    const tl = pt(sx * 1.05, yBase + 0.76, -len * 0.5 - 0.02);
    lightAcc.pushBox(tl[0], tl[1], tl[2], 0.42, 0.24, 0.10, [1.0, 0.14, 0.10], 0.1, 0.1, yawRad);
  }
}

/**
 * Builds a Mobile Airport Passenger Boarding Stairs Vehicle parked beside remote widebody jets!
 */
function appendBoardingStairsTruck(structAcc: FastGeoAcc, cx: number, cz: number, yawRad: number): void {
  const yBase = 0.08;
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
    cx + lx * c + lz * s,
    ly,
    cz - lx * s + lz * c,
  ];
  // Truck chassis
  structAcc.pushBox(cx, yBase + 0.32, cz, 2.2, 0.85, 6.2, WHITE_ALBEDO, MAT_METAL, 0.5, yawRad);
  // Sloped stepped passenger stairs rising to aircraft cabin door height (~4.1m)
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    const sp = pt(0, yBase + 1.15 + f * 2.85, -2.2 + f * 4.4);
    structAcc.pushBox(sp[0], sp[1], sp[2], 1.75, 0.55, 0.95, STEEL_SILVER, MAT_METAL, 0.5, yawRad);
  }
  const topPlat = pt(0, yBase + 4.05, 2.6);
  structAcc.pushBox(topPlat[0], topPlat[1], topPlat[2], 1.95, 0.28, 1.4, AVIATION_YELLOW, MAT_METAL, 0.5, yawRad);
}

/**
 * Builds an Apron High-Mast Floodlight Tower (22m tall galvanized pole + luminous 6-lamp LED head!).
 */
function appendApronFloodlightTower(
  structAcc: FastGeoAcc,
  lightAcc: FastGeoAcc,
  x: number,
  z: number,
): void {
  const yBase = 0.08;
  structAcc.pushCylinder(x, yBase, z, 0.55, 0.72, 1.2, 8, CONCRETE_DARK, MAT_CONCRETE, 0.5);
  structAcc.pushCylinder(x, yBase + 1.2, z, 0.22, 0.42, 20.8, 8, STEEL_SILVER, MAT_METAL, 0.5);
  // Top luminaire crossbar frame
  structAcc.pushBox(x, yBase + 21.8, z, 1.2, 1.2, 4.4, STEEL_DARK, MAT_METAL, 0.5);
  // Brilliant luminous LED apron floodlight array facing West over the aircraft stands
  lightAcc.pushBox(x - 0.55, yBase + 21.85, z, 0.24, 1.0, 4.1, [1.0, 0.96, 0.88], 0.1, 0.2);
}

/**
 * Master Aurora International Airport Geometry Builder!
 * Grounded cleanly inside the flat SW Airport Plateau (`[-1090..-720] x [-64..+260]`, `sdf < -119m`, ZERO road/mountain overlap):
 *  - Perimeter Concrete Jersey Barricades, Security Fencing & ~110 Safety Cones
 *  - Multi-Slab Laid-Down Brushed Concrete Apron with Expansion Joints & Painted Stand Envelopes
 *  - 304m Grooved Asphalt Runway 18 / 36 with Piano Keys, Numerals, Touchdown Zones & PAPI / Edge Lights
 *  - Full-Length Parallel Taxiway A + 4 Connectors with Yellow Centerlines, Hold-Short Bars & Blue Edge Lights
 *  - 58m Sculpted Concrete & 360° Reflective-Glass ATC Control Tower with Rotating Radar & Red Beacon
 *  - TWO 7-Story Reflective-Glass Terminals (`TERMINAL 1` & `TERMINAL 2`) with 8 Left-Side Jet Bridges ("Legs")
 *  - 11 Multi-Part Commercial Airliners (8 docked at Left-Side Jet Bridges + 3 Widebodies on Remote Stands)
 *  - Normal 2-Lane Airside Shuttle Bus Roads + 6 Detailed 3D Airport Shuttle Buses + Landside Access Boulevard tying into CR-01!
 */
export function buildIslandAirportGeometries(): BuiltAirportGeometries {
  const runwayAcc = new FastGeoAcc(64, false);
  const apronAcc = new FastGeoAcc(512, false);
  const taxiwayAcc = new FastGeoAcc(2048, false);
  const structAcc = new FastGeoAcc(65536, true);
  const glassAcc = new FastGeoAcc(16384, true);
  const signAcc = new FastGeoAcc(512, false);
  const lightAcc = new FastGeoAcc(8192, true);

  let coneCount = 0;

  // =========================================================================
  // 1. LAID-DOWN MULTI-SLAB POURED CONCRETE APRON & TERMINAL FORECOURT PAD
  // =========================================================================
  // Main concrete apron pad covering terminals, jet bridges, remote stands, ATC tower & airside roads!
  apronAcc.pushFlatRect(-964, -724, -46, 250, 0.065, 0, 0, 15, 18);
  // Concrete blast-pad shoulder apron backing Runway 18/36 & Taxiway A
  apronAcc.pushFlatRect(-1078, -964, -58, 254, 0.055, 0, 0, 7, 19);

  // =========================================================================
  // 2. MAIN RUNWAY 18 / 36 (304m long x 36m wide at x = -1044, z in [-54, +250])
  // =========================================================================
  const rwyX = -1044;
  const rwyHalfW = 18.0;
  const rwyZ0 = -54;
  const rwyZ1 = 250;
  runwayAcc.pushFlatRect(rwyX - rwyHalfW, rwyX + rwyHalfW, rwyZ0, rwyZ1, 0.088, 0, 0, 1, 1);

  // =========================================================================
  // 3. PARALLEL TAXIWAY A + 4 CONNECTING TAXIWAYS (A1..A4) + HOLD-SHORT BARS
  // =========================================================================
  const twyX = -978;
  const twyHalfW = 9.0;
  // Parallel Taxiway A running full 304m length beside the runway
  taxiwayAcc.pushFlatRect(twyX - twyHalfW, twyX + twyHalfW, rwyZ0, rwyZ1, 0.082, 0, 0, 1, 16);

  // 4 East-West Connector Taxiways linking Runway 18/36 <-> Taxiway A <-> Concrete Apron!
  const connectorZs = [-36, 48, 148, 232];
  for (const cz of connectorZs) {
    // Rotate UVs 90 degrees so the yellow taxiway centerline runs cleanly East-West!
    taxiwayAcc.pushQuad(
      rwyX + rwyHalfW - 1.0, 0.080, cz + 8.5,
      -948, 0.080, cz + 8.5,
      -948, 0.080, cz - 8.5,
      rwyX + rwyHalfW - 1.0, 0.080, cz - 8.5,
      0, 1, 0,
      0, 0, 0, 5.5, 1, 5.5, 1, 0,
    );

    // Crisp FAA Yellow Hold-Short Bars (2 solid + 2 dashed lines before entering Runway 18/36!)
    const holdX = rwyX + rwyHalfW + 11.0;
    structAcc.pushBox(holdX, 0.086, cz, 0.35, 0.02, 14.5, AVIATION_YELLOW, MAT_ROOF, 0.5);
    structAcc.pushBox(holdX + 0.65, 0.086, cz, 0.35, 0.02, 14.5, AVIATION_YELLOW, MAT_ROOF, 0.5);
    for (let d = -6.0; d <= 6.0; d += 2.6) {
      structAcc.pushBox(holdX + 1.35, 0.086, cz + d, 0.35, 0.02, 1.4, AVIATION_YELLOW, MAT_ROOF, 0.5);
    }

    // Illuminated Red/White "18-36 | A" FAA Runway Hold-Short Guidance Sign beside each connector!
    const sx = holdX + 1.5;
    const sz = cz + 11.2;
    structAcc.pushBox(sx, 0.08, sz, 0.45, 1.35, 3.4, STEEL_DARK, MAT_METAL, 0.5);
    signAcc.pushQuad(
      sx + 0.25, 0.22, sz - 1.6,
      sx + 0.25, 0.22, sz + 1.6,
      sx + 0.25, 1.34, sz + 1.6,
      sx + 0.25, 1.34, sz - 1.6,
      1, 0, 0,
      0.5, 0.0, 1.0, 0.0, 1.0, 0.5, 0.5, 0.5,
    );
  }

  // Painted Yellow Apron Taxi Lead-In Spine running North-South along the apron (x = -944)
  structAcc.pushBox(-944, 0.072, 98, 0.65, 0.02, 272, AVIATION_YELLOW, MAT_ROOF, 0.5);

  // =========================================================================
  // 4. NORMAL AIRSIDE SHUTTLE BUS ROADS + LANDSIDE AIRPORT ACCESS BOULEVARD
  // =========================================================================
  // (a) Dedicated 2-Lane Airside Service & Shuttle Bus Road (x = -860, z = -22..+238)
  const busRoadX = -860;
  structAcc.pushBox(busRoadX, 0.074, 108, 9.2, 0.025, 260, ASPHALT_ROAD_DARK, MAT_CONCRETE, 0.5);
  // Crisp white road edges + dashed white lane divider along airside bus road
  structAcc.pushBox(busRoadX - 4.2, 0.088, 108, 0.22, 0.015, 258, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
  structAcc.pushBox(busRoadX + 4.2, 0.088, 108, 0.22, 0.015, 258, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
  for (let z = -14; z <= 230; z += 11) {
    structAcc.pushBox(busRoadX, 0.088, z, 0.22, 0.015, 5.2, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
  }

  // (b) East-West Airside Bus Road Spurs connecting Terminals <-> Airside Bus Spine <-> Remote Aircraft Stands!
  const busCrossZs = [-18, 113, 234];
  for (const bz of busCrossZs) {
    structAcc.pushBox(-835, 0.074, bz, 152, 0.025, 8.6, ASPHALT_ROAD_DARK, MAT_CONCRETE, 0.5);
    for (let x = -904; x <= -768; x += 11) {
      structAcc.pushBox(x, 0.088, bz, 5.0, 0.015, 0.22, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
    }
    // White zebra pedestrian crosswalks where passengers board shuttle buses
    for (let s = -3.0; s <= 3.0; s += 1.2) {
      structAcc.pushBox(-784, 0.090, bz + s, 2.8, 0.015, 0.52, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
    }
  }

  // (c) Landside 2-Lane Terminal Departure/Arrival Drop-Off Boulevard (x = -733, z = -22..+325) tying straight into CR-01!
  const landRoadX = AIRPORT_BOUNDS.accessRoadX;
  structAcc.pushBox(landRoadX, 0.078, 151.5, 13.6, 0.03, 348, ASPHALT_ROAD_DARK, MAT_CONCRETE, 0.5);
  structAcc.pushBox(landRoadX - 6.3, 0.095, 151.5, 0.24, 0.015, 344, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
  structAcc.pushBox(landRoadX + 6.3, 0.095, 151.5, 0.24, 0.015, 344, ASPHALT_MARKING_WHITE, MAT_ROOF, 0.5);
  for (let z = -14; z <= 316; z += 12) {
    structAcc.pushBox(landRoadX, 0.095, z, 0.24, 0.015, 5.6, AVIATION_YELLOW, MAT_ROOF, 0.5);
  }
  // Security entry gatehouse & red/white striped barrier arm at airport boulevard entrance (z = 260)
  structAcc.pushBox(landRoadX - 8.6, 0.08, 258, 3.6, 3.1, 4.4, CONCRETE_LIGHT, MAT_CONCRETE, 0.5);
  structAcc.pushBox(landRoadX - 8.6, 3.18, 258, 4.4, 0.35, 5.2, BUS_BLUE, MAT_METAL, 0.5);

  // =========================================================================
  // 5. TWO 7-STORY GLASS TERMINALS (T1 & T2) + 58m ATC CONTROL TOWER
  // =========================================================================
  const termX = -760;
  const termW = 24.0;
  const termL = 84.0;
  const termAirsideX = termX - termW * 0.5; // -772 (Left side!)

  appendSevenStoryTerminal(structAcc, glassAcc, signAcc, lightAcc, termX, 46, termW, termL, 0);
  appendSevenStoryTerminal(structAcc, glassAcc, signAcc, lightAcc, termX, 180, termW, termL, 1);
  appendAtcControlTower(structAcc, glassAcc, signAcc, lightAcc, -759, 113);

  // =========================================================================
  // 6. EIGHT LEFT-SIDE PASSENGER JET BRIDGES ("LEGS") + 8 DOCKED AIRLINERS!
  // =========================================================================
  const gateZs = [15, 36, 57, 78, 149, 170, 191, 212];
  for (let i = 0; i < gateZs.length; i++) {
    const gz = gateZs[i];
    const jetCenterX = -818;
    const jetCenterZ = gz + 2.2;
    // Aircraft forward port door sits neatly on the right/front-left of the nose (facing East +X toward Terminal!)
    const doorX = jetCenterX + 8.6;
    const doorZ = jetCenterZ - 1.8;

    // Painted yellow aircraft parking lead-in line + nose-wheel stop bar + red safety boundary envelope on concrete!
    structAcc.pushBox(-826, 0.076, jetCenterZ, 52.0, 0.02, 0.45, AVIATION_YELLOW, MAT_ROOF, 0.5);
    structAcc.pushBox(jetCenterX + 10.5, 0.076, jetCenterZ, 0.55, 0.02, 4.6, AVIATION_YELLOW, MAT_ROOF, 0.5);
    structAcc.pushBox(jetCenterX, 0.075, jetCenterZ - 9.4, 34.0, 0.02, 0.35, SAFETY_RED, MAT_ROOF, 0.5);
    structAcc.pushBox(jetCenterX, 0.075, jetCenterZ + 9.4, 34.0, 0.02, 0.35, SAFETY_RED, MAT_ROOF, 0.5);

    // Articulated Left-Side Passenger Jet Bridge ("Leg") extending from Terminal Glass Facade -> Airliner Door!
    appendJetBridgeLeg(structAcc, glassAcc, termAirsideX, gz, doorX, doorZ);

    // Multi-Part Commercial Airliner parked cleanly at Gate G1..G8!
    const jetScale = i % 3 === 1 ? 1.06 : 0.96;
    appendCommercialAirliner(structAcc, glassAcc, lightAcc, jetCenterX, jetCenterZ, 0, jetScale, i);

    // Bright orange-and-white safety cones protecting nose gear & wingtips at every active gate!
    appendSafetyCone(structAcc, jetCenterX + 14.5, 0.08, jetCenterZ - 2.6);
    appendSafetyCone(structAcc, jetCenterX + 14.5, 0.08, jetCenterZ + 2.6);
    appendSafetyCone(structAcc, jetCenterX - 5.2, 0.08, jetCenterZ - 14.8);
    appendSafetyCone(structAcc, jetCenterX - 5.2, 0.08, jetCenterZ + 14.8);
    coneCount += 4;
  }

  // =========================================================================
  // 7. THREE REMOTE WIDEBODY STANDS (R1..R3) SERVED BY AIRSIDE SHUTTLE BUSES!
  // =========================================================================
  const remoteZs = [38, 113, 188];
  for (let i = 0; i < remoteZs.length; i++) {
    const rz = remoteZs[i];
    const rx = -906;

    // Yellow remote stand parking lead-in & red safety box on concrete apron
    structAcc.pushBox(rx - 14, 0.076, rz, 54.0, 0.02, 0.45, AVIATION_YELLOW, MAT_ROOF, 0.5);
    structAcc.pushBox(rx + 12.2, 0.076, rz, 0.55, 0.02, 5.2, AVIATION_YELLOW, MAT_ROOF, 0.5);
    structAcc.pushBox(rx, 0.075, rz - 18.2, 38.0, 0.02, 0.38, SAFETY_RED, MAT_ROOF, 0.5);
    structAcc.pushBox(rx, 0.075, rz + 18.2, 38.0, 0.02, 0.38, SAFETY_RED, MAT_ROOF, 0.5);

    // Widebody long-haul airliner parked on remote concrete stand!
    appendCommercialAirliner(structAcc, glassAcc, lightAcc, rx, rz, 0, 1.18, i + 1);
    // Mobile passenger boarding stairs vehicle docked against forward cabin door!
    appendBoardingStairsTruck(structAcc, rx + 9.2, rz - 5.2, 0.12);

    // Safety cones around widebody engines, nose & wingtips
    appendSafetyCone(structAcc, rx + 17.5, 0.08, rz - 3.2);
    appendSafetyCone(structAcc, rx + 17.5, 0.08, rz + 3.2);
    appendSafetyCone(structAcc, rx - 5.5, 0.08, rz - 17.6);
    appendSafetyCone(structAcc, rx - 5.5, 0.08, rz + 17.6);
    coneCount += 4;
  }

  // =========================================================================
  // 8. SIX DETAILED 3D AIRPORT APRON SHUTTLE BUSES (ON AIRSIDE BUS ROADS & STANDS!)
  // =========================================================================
  const shuttleBuses: { x: number; z: number; yaw: number }[] = [
    { x: -862.2, z: 22, yaw: 0.0 },        // Driving Southbound along airside bus road
    { x: -857.8, z: 82, yaw: Math.PI },    // Driving Northbound along airside bus road
    { x: -862.2, z: 164, yaw: 0.0 },       // Driving Southbound near Terminal 2
    { x: -885.0, z: 30, yaw: -Math.PI * 0.5 },  // Transferring passengers to Remote Stand R1
    { x: -885.0, z: 105, yaw: -Math.PI * 0.5 }, // Boarding passengers at Remote Stand R2
    { x: -796.0, z: 115.2, yaw: Math.PI * 0.5 }, // Staged at Terminal Bus Gate Lounge
  ];
  for (const bus of shuttleBuses) {
    appendAirportShuttleBus(structAcc, glassAcc, lightAcc, bus.x, bus.z, bus.yaw);
  }

  // =========================================================================
  // 9. PERIMETER CONCRETE JERSEY BARRICADES, SECURITY FENCING & EXTRA SAFETY CONES!
  // =========================================================================
  const { xMin, xMax, zMin, zMax } = AIRPORT_BOUNDS;
  // North perimeter barricade wall
  appendBarricadeRun(structAcc, xMin, zMin, xMax, zMin, 0.06, true);
  // West perimeter barricade wall (outside Runway 18/36 safety clearway)
  appendBarricadeRun(structAcc, xMin, zMin, xMin, zMax, 0.06, true);
  // East perimeter barricade wall (landside border)
  appendBarricadeRun(structAcc, xMax, zMin, xMax, zMax, 0.06, true);
  // South perimeter barricade wall (split cleanly at x = -742 .. -724 for Landside Airport Access Boulevard!)
  appendBarricadeRun(structAcc, xMin, zMax, landRoadX - 11, zMax, 0.06, true);
  appendBarricadeRun(structAcc, landRoadX + 11, zMax, xMax, zMax, 0.06, true);

  // Additional safety cones lining airside bus road corners, apron apron-taxiway buffer & terminal bus bays!
  for (let z = -30; z <= 238; z += 18) {
    appendSafetyCone(structAcc, -854.5, 0.08, z);
    appendSafetyCone(structAcc, -951.0, 0.08, z);
    coneCount += 2;
  }
  for (let x = -940; x <= -780; x += 16) {
    appendSafetyCone(structAcc, x, 0.08, -24.5);
    appendSafetyCone(structAcc, x, 0.08, 240.5);
    coneCount += 2;
  }

  // =========================================================================
  // 10. HIGH-MAST APRON FLOODLIGHT TOWERS & FULL AVIATION LIGHTING SYSTEM!
  // =========================================================================
  const floodMastCoords: [number, number][] = [
    [-776, -8], [-776, 98], [-776, 128], [-776, 232],
    [-852, 4], [-852, 113], [-852, 224], [-948, 113],
  ];
  for (const [fx, fz] of floodMastCoords) {
    appendApronFloodlightTower(structAcc, lightAcc, fx, fz);
  }

  // (a) Runway 18 / 36 Edge Lights (crisp white along main stretch, amber in final 60m caution zones!)
  for (let z = rwyZ0 + 8; z <= rwyZ1 - 8; z += 16) {
    const isCautionZone = z < rwyZ0 + 60 || z > rwyZ1 - 60;
    const edgeCol: RGB = isCautionZone ? [1.0, 0.72, 0.14] : [1.0, 0.97, 0.90];
    for (const side of [-1, 1] as const) {
      const lx = rwyX + side * (rwyHalfW + 1.2);
      structAcc.pushCylinder(lx, 0.08, z, 0.14, 0.18, 0.42, 5, AVIATION_YELLOW, MAT_METAL, 0.5);
      lightAcc.pushCylinder(lx, 0.48, z, 0.24, 0.24, 0.34, 6, edgeCol, 0.1, 0.2);
    }
  }

  // (b) Bright Green Runway Threshold Bars & Red Runway End Lights at BOTH ends (18 & 36!)
  for (let x = rwyX - rwyHalfW + 2; x <= rwyX + rwyHalfW - 2; x += 4.5) {
    lightAcc.pushBox(x, 0.24, rwyZ0 + 1.2, 0.55, 0.36, 0.55, [0.10, 1.0, 0.36], 0.1, 0.4);
    lightAcc.pushBox(x, 0.24, rwyZ1 - 1.2, 0.55, 0.36, 0.55, [0.10, 1.0, 0.36], 0.1, 0.4);
    lightAcc.pushBox(x, 0.22, rwyZ0 - 1.8, 0.50, 0.32, 0.50, [1.0, 0.14, 0.10], 0.1, 0.6);
    lightAcc.pushBox(x, 0.22, rwyZ1 + 1.8, 0.50, 0.32, 0.50, [1.0, 0.14, 0.10], 0.1, 0.6);
  }

  // (c) Precision Approach Path Indicator (PAPI) 4-Light Bar beside both touchdown zones (2 White + 2 Red!)
  for (const papiZ of [rwyZ0 + 48, rwyZ1 - 48]) {
    for (let k = 0; k < 4; k++) {
      const px = rwyX - rwyHalfW - 6.0 - k * 2.6;
      const papiCol: RGB = k < 2 ? [1.0, 0.98, 0.90] : [1.0, 0.14, 0.10];
      structAcc.pushBox(px, 0.08, papiZ, 1.1, 0.55, 0.9, STEEL_DARK, MAT_METAL, 0.5);
      lightAcc.pushBox(px, 0.24, papiZ, 0.72, 0.38, 1.02, papiCol, 0.1, 0.3);
    }
  }

  // (d) Glowing Blue Taxiway Edge Lights along Parallel Taxiway A & Connectors!
  const blueLight: RGB = [0.16, 0.54, 1.0];
  for (let z = rwyZ0 + 6; z <= rwyZ1 - 6; z += 16) {
    lightAcc.pushCylinder(twyX - twyHalfW - 0.8, 0.12, z, 0.20, 0.20, 0.36, 6, blueLight, 0.1, 0.5);
    lightAcc.pushCylinder(twyX + twyHalfW + 0.8, 0.12, z, 0.20, 0.20, 0.36, 6, blueLight, 0.1, 0.5);
  }

  return {
    runwayGeo: runwayAcc.toGeometry(),
    apronConcreteGeo: apronAcc.toGeometry(),
    taxiwayGeo: taxiwayAcc.toGeometry(),
    structuresGeo: structAcc.toGeometry(),
    glassGeo: glassAcc.toGeometry(),
    signageGeo: signAcc.toGeometry(),
    lightsGeo: lightAcc.toGeometry(),
    terminalCount: 2,
    terminalFloors: 7,
    jetBridgeCount: gateZs.length,
    aircraftCount: gateZs.length + remoteZs.length,
    shuttleBusCount: shuttleBuses.length,
    coneCount,
  };
}
