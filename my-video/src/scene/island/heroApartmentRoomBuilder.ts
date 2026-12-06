import * as THREE from "three";
import { generateIslandBuildingLayout, type PlannedBuilding } from "./islandBuildingsMath";

type RGB = [number, number, number];

/**
 * Selected 6th-Floor Hero Apartment Building ("BLDG-324" — 9-story Uptown Residence at (-203.1, 30.0)
 * facing straight North over Aurora Monument Crossroads X1, downtown glass skyscrapers & mountains!).
 *
 * Shared single source of truth used by:
 * - `islandBuildingsBuilder.ts` (to cut the REAL hollow 6th-floor window opening in BLDG-324's front facade!)
 * - `heroApartmentRoomBuilder.ts` (to furnish the complete 3D apartment room directly behind that window!)
 * - `roadNetworkMath.ts` (for exterior-to-interior & interior-looking-out 6th-floor camera presets!)
 */
export const HERO_APARTMENT_BUILDING_ID = "BLDG-324";

export const HERO_APARTMENT_FLOOR_NUMBER = 6;

export const HERO_APARTMENT_ROOM_SPEC = {
  /** Floor 6 floor slab elevation (m) inside BLDG-324 (baseH=4.575 + 4*3.025 = 16.68m) */
  floorY: 16.68,
  /** Floor 6 ceiling elevation (m) — generous 3.20m modern architectural ceiling */
  ceilingY: 19.88,
  /** Interior width along local X (-3.85 .. +3.85 = 7.70m) */
  halfWidthX: 3.85,
  /** Interior depth along local Z: back wall at +1.10m, interior front window wall at +7.18m (6.08m deep!) */
  backWallLocalZ: 1.10,
  frontInnerLocalZ: 7.18,
  /** Exterior front shaft facade plane (shaftD = 16.3 * 0.90 = 14.67 -> +7.335m) */
  frontOuterLocalZ: 7.335,
  /** True 3D panoramic sliding window opening cut straight out of BLDG-324's 6th-floor facade! */
  windowCutout: {
    uMin: -2.45,
    uMax: 2.45,
    yMin: 17.32,
    yMax: 19.62,
  },
} as const;

export interface HeroApartmentWorldTransform {
  building: PlannedBuilding;
  /** Building local-frame origin in world space */
  originX: number;
  originY: number;
  originZ: number;
  cosY: number;
  sinY: number;
  /** World-space center of the 6th-floor room floor */
  roomFloorCenter: [number, number, number];
  /** World-space center of the 6th-floor open window aperture */
  windowCenterWorld: [number, number, number];
  /** Unit world vector pointing straight OUT the 6th-floor window (+Z local) */
  forwardOut: [number, number, number];
  /** Unit world vector pointing to the room's right wall (+X local) */
  rightDir: [number, number, number];
}

let cachedTransform: HeroApartmentWorldTransform | null = null;

export function getHeroApartmentWorldTransform(): HeroApartmentWorldTransform {
  if (cachedTransform) return cachedTransform;
  const layout = generateIslandBuildingLayout();
  const building =
    layout.find((b) => b.id === HERO_APARTMENT_BUILDING_ID) ??
    layout.find((b) => b.archetype === "uptown_residence" && b.height >= 26) ??
    layout[0];

  const cosY = Math.cos(building.yawRad);
  const sinY = Math.sin(building.yawRad);
  const originX = building.x + sinY * building.buildingOffsetZ;
  const originY = building.y;
  const originZ = building.z + cosY * building.buildingOffsetZ;

  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    originX + lx * cosY + lz * sinY,
    originY + ly,
    originZ - lx * sinY + lz * cosY,
  ];

  const midZ = 0.5 * (HERO_APARTMENT_ROOM_SPEC.backWallLocalZ + HERO_APARTMENT_ROOM_SPEC.frontInnerLocalZ);
  const winMidY = 0.5 * (HERO_APARTMENT_ROOM_SPEC.windowCutout.yMin + HERO_APARTMENT_ROOM_SPEC.windowCutout.yMax);

  cachedTransform = {
    building,
    originX,
    originY,
    originZ,
    cosY,
    sinY,
    roomFloorCenter: toWorld(0, HERO_APARTMENT_ROOM_SPEC.floorY, midZ),
    windowCenterWorld: toWorld(0, winMidY, HERO_APARTMENT_ROOM_SPEC.frontOuterLocalZ),
    forwardOut: [sinY, 0, cosY],
    rightDir: [cosY, 0, -sinY],
  };
  return cachedTransform;
}

export function heroApartmentLocalToWorld(
  tr: HeroApartmentWorldTransform,
  lx: number,
  ly: number,
  lz: number,
): [number, number, number] {
  return [
    tr.originX + lx * tr.cosY + lz * tr.sinY,
    tr.originY + ly,
    tr.originZ - lx * tr.sinY + lz * tr.cosY,
  ];
}

// Material UV.x codes matching HERO_ROOM_INTERIOR_FRAGMENT_SHADER
const MAT_PLASTER = 0.15;
const MAT_WOOD = 0.45;
const MAT_METAL = 0.75;
const MAT_EMISSIVE = 0.95;

// Warm curated modern coastal interior palette
const WALL_CREAM: RGB = [0.91, 0.89, 0.84];
const WALL_ACCENT_SAGE: RGB = [0.40, 0.49, 0.46];
const CEILING_WHITE: RGB = [0.96, 0.95, 0.92];
const TRIM_WHITE: RGB = [0.95, 0.94, 0.91];
const WALNUT_DARK: RGB = [0.36, 0.23, 0.14];
const OAK_WARM: RGB = [0.64, 0.46, 0.29];
const CHARCOAL_METAL: RGB = [0.16, 0.18, 0.21];
const BRASS_GOLD: RGB = [0.84, 0.68, 0.36];
const BOUCLE_CREAM: RGB = [0.90, 0.87, 0.81];
const DUVET_TERRACOTTA: RGB = [0.76, 0.36, 0.26];
const PILLOW_MUSTARD: RGB = [0.88, 0.68, 0.25];
const PILLOW_NAVY: RGB = [0.19, 0.29, 0.44];
const PILLOW_SAGE: RGB = [0.46, 0.60, 0.52];
const SHEET_WHITE: RGB = [0.96, 0.95, 0.93];
const LAMP_GLOW_WARM: RGB = [1.00, 0.86, 0.60];
const COVE_GLOW_WARM: RGB = [1.00, 0.82, 0.54];
const MARBLE_SILL: RGB = [0.88, 0.87, 0.85];
const TERRACOTTA_POT: RGB = [0.72, 0.37, 0.23];
const PLANT_LEAF_GREEN: RGB = [0.22, 0.46, 0.24];
const PLANT_LEAF_LIGHT: RGB = [0.30, 0.58, 0.30];
const CURTAIN_LINEN: RGB = [0.95, 0.93, 0.89];

const BOOK_COLORS: readonly RGB[] = [
  [0.74, 0.26, 0.22],
  [0.20, 0.40, 0.62],
  [0.84, 0.64, 0.24],
  [0.24, 0.48, 0.38],
  [0.62, 0.34, 0.48],
  [0.86, 0.82, 0.74],
  [0.22, 0.25, 0.32],
];

class RoomGeoAcc {
  private pos: number[] = [];
  private norm: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number,
    rgb: RGB,
  ): void {
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uv.push(u0, v0, u1, v1, u2, v2);
    this.col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number,
    rgb: RGB,
  ): void {
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, u0, v0, u1, v1, u2, v2, rgb);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, v0, u2, v2, u3, v3, rgb);
  }

  toBufferGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

export interface BuiltHeroApartmentRoomGeometries {
  /** Interior walls, ceiling, baseboards, moldings, window frame, balcony, bed, sofa, desk, bookshelf, lamps & plants */
  roomShellAndFurnitureGeo: THREE.BufferGeometry;
  /** Honey-Oak plank hardwood floor mapped with procedural oak grain texture */
  hardwoodFloorGeo: THREE.BufferGeometry;
  /** Framed modern gallery wall art, woven geometric area rug & glowing widescreen studio monitor */
  artAndRugGeo: THREE.BufferGeometry;
  /** Ultra-clear sliding balcony glass panes & 6th-floor exterior balcony glass balustrade */
  windowGlassGeo: THREE.BufferGeometry;
  /** Wind-physics reactive sheer linen curtains framing the open 6th-floor apartment window */
  curtainsGeo: THREE.BufferGeometry;
  transform: HeroApartmentWorldTransform;
  furnitureItemCount: number;
}

/**
 * Builds the complete furnished 6th-floor apartment room directly inside BLDG-324's cut-out window opening!
 */
export function buildHeroApartmentRoomGeometries(): BuiltHeroApartmentRoomGeometries {
  const tr = getHeroApartmentWorldTransform();
  const S = HERO_APARTMENT_ROOM_SPEC;
  const fy = S.floorY;
  const cy = S.ceilingY;
  const x0 = -S.halfWidthX;
  const x1 = S.halfWidthX;
  const zBack = S.backWallLocalZ;
  const zFrontIn = S.frontInnerLocalZ;
  const zFrontOut = S.frontOuterLocalZ;
  const wc = S.windowCutout;

  const mainAcc = new RoomGeoAcc();
  const floorAcc = new RoomGeoAcc();
  const artAcc = new RoomGeoAcc();
  const glassAcc = new RoomGeoAcc();
  const curtainAcc = new RoomGeoAcc();

  const wPos = (lx: number, ly: number, lz: number) => heroApartmentLocalToWorld(tr, lx, ly, lz);
  const wNorm = (nx: number, ny: number, nz: number): [number, number, number] => [
    nx * tr.cosY + nz * tr.sinY,
    ny,
    -nx * tr.sinY + nz * tr.cosY,
  ];

  const pushLocalQuad = (
    acc: RoomGeoAcc,
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    nLocal: [number, number, number],
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number,
    rgb: RGB,
  ) => {
    const wa = wPos(a[0], a[1], a[2]);
    const wb = wPos(b[0], b[1], b[2]);
    const wcPt = wPos(c[0], c[1], c[2]);
    const wd = wPos(d[0], d[1], d[2]);
    const wn = wNorm(nLocal[0], nLocal[1], nLocal[2]);
    acc.pushQuad(
      wa[0], wa[1], wa[2],
      wb[0], wb[1], wb[2],
      wcPt[0], wcPt[1], wcPt[2],
      wd[0], wd[1], wd[2],
      wn[0], wn[1], wn[2],
      u0, v0, u1, v1, u2, v2, u3, v3,
      rgb,
    );
  };

  const pushBox = (
    acc: RoomGeoAcc,
    cxLoc: number,
    bottomY: number,
    czLoc: number,
    w: number,
    h: number,
    d: number,
    rgb: RGB,
    matCode = MAT_PLASTER,
    yawLocal = 0,
  ) => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const c = Math.cos(yawLocal);
    const s = Math.sin(yawLocal);
    const pt = (x: number, y: number, z: number): [number, number, number] => [
      cxLoc + x * c + z * s,
      bottomY + y,
      czLoc - x * s + z * c,
    ];
    const nrm = (nx: number, ny: number, nz: number): [number, number, number] => [
      nx * c + nz * s,
      ny,
      -nx * s + nz * c,
    ];
    const p000 = pt(-hw, 0, -hd), p100 = pt(hw, 0, -hd), p110 = pt(hw, h, -hd), p010 = pt(-hw, h, -hd);
    const p001 = pt(-hw, 0, hd), p101 = pt(hw, 0, hd), p111 = pt(hw, h, hd), p011 = pt(-hw, h, hd);
    const uv = matCode;
    pushLocalQuad(acc, p001, p101, p111, p011, nrm(0, 0, 1), uv, 0.5, uv, 0.5, uv, 0.5, uv, 0.5, rgb);
    pushLocalQuad(acc, p100, p000, p010, p110, nrm(0, 0, -1), uv, 0.5, uv, 0.5, uv, 0.5, uv, 0.5, rgb);
    pushLocalQuad(acc, p101, p100, p110, p111, nrm(1, 0, 0), uv, 0.5, uv, 0.5, uv, 0.5, uv, 0.5, rgb);
    pushLocalQuad(acc, p000, p001, p011, p010, nrm(-1, 0, 0), uv, 0.5, uv, 0.5, uv, 0.5, uv, 0.5, rgb);
    pushLocalQuad(acc, p011, p111, p110, p010, [0, 1, 0], uv, 0.5, uv, 0.5, uv, 0.5, uv, 0.5, rgb);
    pushLocalQuad(acc, p000, p100, p101, p001, [0, -1, 0], uv, 0.5, uv, 0.5, uv, 0.5, uv, 0.5, rgb);
  };

  const pushCyl = (
    acc: RoomGeoAcc,
    cxLoc: number,
    bottomY: number,
    czLoc: number,
    rTop: number,
    rBot: number,
    h: number,
    sides: number,
    rgb: RGB,
    matCode = MAT_WOOD,
  ) => {
    const y0 = bottomY;
    const y1 = bottomY + h;
    const topC = wPos(cxLoc, y1, czLoc);
    const botC = wPos(cxLoc, y0, czLoc);
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const b0 = wPos(cxLoc + Math.cos(a0) * rBot, y0, czLoc + Math.sin(a0) * rBot);
      const b1 = wPos(cxLoc + Math.cos(a1) * rBot, y0, czLoc + Math.sin(a1) * rBot);
      const t1 = wPos(cxLoc + Math.cos(a1) * rTop, y1, czLoc + Math.sin(a1) * rTop);
      const t0 = wPos(cxLoc + Math.cos(a0) * rTop, y1, czLoc + Math.sin(a0) * rTop);
      const am = 0.5 * (a0 + a1);
      const wn = wNorm(Math.cos(am), 0, Math.sin(am));
      acc.pushQuad(
        b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], t1[0], t1[1], t1[2], t0[0], t0[1], t0[2],
        wn[0], wn[1], wn[2],
        matCode, 0.5, matCode, 0.5, matCode, 0.5, matCode, 0.5, rgb,
      );
      acc.pushTri(
        topC[0], topC[1], topC[2], t0[0], t0[1], t0[2], t1[0], t1[1], t1[2],
        0, 1, 0, matCode, 0.5, matCode, 0.5, matCode, 0.5, rgb,
      );
      acc.pushTri(
        botC[0], botC[1], botC[2], b1[0], b1[1], b1[2], b0[0], b0[1], b0[2],
        0, -1, 0, matCode, 0.5, matCode, 0.5, matCode, 0.5, rgb,
      );
    }
  };

  // =========================================================================
  // 1. ARCHITECTURAL ROOM SHELL (Floor, Walls, Coffered Ceiling & Window Reveals)
  // =========================================================================
  // Honey-Oak plank hardwood floor (tiled 3.4 x 2.8 repeats for crisp realistic plank scale)
  pushLocalQuad(
    floorAcc,
    [x0, fy, zFrontIn], [x1, fy, zFrontIn], [x1, fy, zBack], [x0, fy, zBack],
    [0, 1, 0],
    0, 0, 3.4, 0, 3.4, 2.8, 0, 2.8,
    [1, 1, 1],
  );

  // Back Feature Wall (sage-slate plaster + vertical walnut acoustic slat accent on right behind bed!)
  pushLocalQuad(
    mainAcc,
    [x0, fy, zBack], [x1, fy, zBack], [x1, cy, zBack], [x0, cy, zBack],
    [0, 0, 1],
    MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5,
    WALL_ACCENT_SAGE,
  );
  // 14 Vertical walnut acoustic accent slats behind the headboard
  for (let i = 0; i < 14; i++) {
    const sx = 0.20 + i * 0.24;
    pushBox(mainAcc, sx, fy + 0.12, zBack + 0.03, 0.09, cy - fy - 0.30, 0.05, WALNUT_DARK, MAT_WOOD);
  }

  // Left Interior Wall (+X normal inward) & Right Interior Wall (-X normal inward)
  pushLocalQuad(
    mainAcc,
    [x0, fy, zFrontIn], [x0, fy, zBack], [x0, cy, zBack], [x0, cy, zFrontIn],
    [1, 0, 0],
    MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5,
    WALL_CREAM,
  );
  pushLocalQuad(
    mainAcc,
    [x1, fy, zBack], [x1, fy, zFrontIn], [x1, cy, zFrontIn], [x1, cy, zBack],
    [-1, 0, 0],
    MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5,
    WALL_CREAM,
  );

  // Front Interior Window Wall (4 crisp panels surrounding the exact 6th-floor window opening, normal -Z inward!)
  // Bottom parapet wall below window
  pushLocalQuad(mainAcc, [x1, fy, zFrontIn], [x0, fy, zFrontIn], [x0, wc.yMin, zFrontIn], [x1, wc.yMin, zFrontIn], [0, 0, -1], MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, WALL_CREAM);
  // Top header wall above window
  pushLocalQuad(mainAcc, [x1, wc.yMax, zFrontIn], [x0, wc.yMax, zFrontIn], [x0, cy, zFrontIn], [x1, cy, zFrontIn], [0, 0, -1], MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, WALL_CREAM);
  // Left pier beside window
  pushLocalQuad(mainAcc, [wc.uMin, wc.yMin, zFrontIn], [x0, wc.yMin, zFrontIn], [x0, wc.yMax, zFrontIn], [wc.uMin, wc.yMax, zFrontIn], [0, 0, -1], MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, WALL_CREAM);
  // Right pier beside window
  pushLocalQuad(mainAcc, [x1, wc.yMin, zFrontIn], [wc.uMax, wc.yMin, zFrontIn], [wc.uMax, wc.yMax, zFrontIn], [x1, wc.yMax, zFrontIn], [0, 0, -1], MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, WALL_CREAM);

  // Architectural Ceiling + Recessed Coffered Drop Rim + Glowing Warm LED Cove Strip!
  pushLocalQuad(
    mainAcc,
    [x0, cy, zBack], [x1, cy, zBack], [x1, cy, zFrontIn], [x0, cy, zFrontIn],
    [0, -1, 0],
    MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5, MAT_PLASTER, 0.5,
    CEILING_WHITE,
  );
  // Perimeter ceiling drop soffit framing a recessed tray + glowing warm LED cove strip inside!
  const soffitH = 0.22;
  const soffitW = 0.62;
  const roomW = x1 - x0;
  const roomD = zFrontIn - zBack;
  const midZ = 0.5 * (zBack + zFrontIn);
  pushBox(mainAcc, 0, cy - soffitH, zBack + soffitW * 0.5, roomW, soffitH, soffitW, CEILING_WHITE, MAT_PLASTER);
  pushBox(mainAcc, 0, cy - soffitH, zFrontIn - soffitW * 0.5, roomW, soffitH, soffitW, CEILING_WHITE, MAT_PLASTER);
  pushBox(mainAcc, x0 + soffitW * 0.5, cy - soffitH, midZ, soffitW, soffitH, roomD - soffitW * 2, CEILING_WHITE, MAT_PLASTER);
  pushBox(mainAcc, x1 - soffitW * 0.5, cy - soffitH, midZ, soffitW, soffitH, roomD - soffitW * 2, CEILING_WHITE, MAT_PLASTER);
  // Warm LED cove light ribbons tucked along the inner tray edge
  const coveY = cy - 0.14;
  pushBox(mainAcc, 0, coveY, zBack + soffitW + 0.02, roomW - soffitW * 2, 0.05, 0.04, COVE_GLOW_WARM, MAT_EMISSIVE);
  pushBox(mainAcc, 0, coveY, zFrontIn - soffitW - 0.02, roomW - soffitW * 2, 0.05, 0.04, COVE_GLOW_WARM, MAT_EMISSIVE);
  pushBox(mainAcc, x0 + soffitW + 0.02, coveY, midZ, 0.04, 0.05, roomD - soffitW * 2, COVE_GLOW_WARM, MAT_EMISSIVE);
  pushBox(mainAcc, x1 - soffitW - 0.02, coveY, midZ, 0.04, 0.05, roomD - soffitW * 2, COVE_GLOW_WARM, MAT_EMISSIVE);

  // Crisp White Architectural Baseboards along all 4 walls
  pushBox(mainAcc, 0, fy, zBack + 0.02, roomW, 0.13, 0.04, TRIM_WHITE, MAT_WOOD);
  pushBox(mainAcc, 0, fy, zFrontIn - 0.02, roomW, 0.13, 0.04, TRIM_WHITE, MAT_WOOD);
  pushBox(mainAcc, x0 + 0.02, fy, midZ, 0.04, 0.13, roomD, TRIM_WHITE, MAT_WOOD);
  pushBox(mainAcc, x1 - 0.02, fy, midZ, 0.04, 0.13, roomD, TRIM_WHITE, MAT_WOOD);

  // =========================================================================
  // 2. DEEP 3D 6TH-FLOOR WINDOW FRAME, SLIDING CLEAR GLASS & EXTERIOR BALCONY
  // =========================================================================
  const winW = wc.uMax - wc.uMin;
  const winH = wc.yMax - wc.yMin;
  const revealD = zFrontOut - zFrontIn + 0.16;
  const revealCenterZ = 0.5 * (zFrontIn + zFrontOut);

  // Polished marble interior window sill & deep aluminum jamb/header reveals bridging inner->outer wall!
  pushBox(mainAcc, 0, wc.yMin - 0.06, revealCenterZ - 0.04, winW + 0.24, 0.08, revealD + 0.14, MARBLE_SILL, MAT_WOOD);
  pushBox(mainAcc, 0, wc.yMax - 0.02, revealCenterZ, winW + 0.16, 0.10, revealD, CHARCOAL_METAL, MAT_METAL);
  pushBox(mainAcc, wc.uMin + 0.04, wc.yMin, revealCenterZ, 0.10, winH, revealD, CHARCOAL_METAL, MAT_METAL);
  pushBox(mainAcc, wc.uMax - 0.04, wc.yMin, revealCenterZ, 0.10, winH, revealD, CHARCOAL_METAL, MAT_METAL);

  // Left fixed glass pane + Right sliding glass pane slid halfway open (so breeze & view pour right in!)
  const paneW = winW * 0.49;
  const leftPaneCx = wc.uMin + paneW * 0.5 + 0.04;
  // Left sliding frame rails
  pushBox(mainAcc, wc.uMin + paneW + 0.04, wc.yMin + 0.04, revealCenterZ - 0.02, 0.07, winH - 0.08, 0.06, CHARCOAL_METAL, MAT_METAL);
  // Subtle brushed-steel vertical handle on the sliding stile
  pushBox(mainAcc, wc.uMin + paneW - 0.04, wc.yMin + winH * 0.42, revealCenterZ - 0.07, 0.03, 0.34, 0.05, BRASS_GOLD, MAT_METAL);
  // Ultra-clear left fixed glass pane
  pushLocalQuad(
    glassAcc,
    [leftPaneCx - paneW * 0.48, wc.yMin + 0.05, revealCenterZ - 0.01],
    [leftPaneCx + paneW * 0.48, wc.yMin + 0.05, revealCenterZ - 0.01],
    [leftPaneCx + paneW * 0.48, wc.yMax - 0.05, revealCenterZ - 0.01],
    [leftPaneCx - paneW * 0.48, wc.yMax - 0.05, revealCenterZ - 0.01],
    [0, 0, 1],
    0, 0, 1, 0, 1, 1, 0, 1,
    [1, 1, 1],
  );
  // Right panel slid 65% open (tucked overlapping left panel, leaving the right half wide open!)
  const rightSlidCx = 0.38;
  pushBox(mainAcc, rightSlidCx + paneW * 0.48, wc.yMin + 0.04, revealCenterZ + 0.04, 0.065, winH - 0.08, 0.055, CHARCOAL_METAL, MAT_METAL);
  pushLocalQuad(
    glassAcc,
    [rightSlidCx - paneW * 0.48, wc.yMin + 0.05, revealCenterZ + 0.04],
    [rightSlidCx + paneW * 0.48, wc.yMin + 0.05, revealCenterZ + 0.04],
    [rightSlidCx + paneW * 0.48, wc.yMax - 0.05, revealCenterZ + 0.04],
    [rightSlidCx - paneW * 0.48, wc.yMax - 0.05, revealCenterZ + 0.04],
    [0, 0, 1],
    0, 0, 1, 0, 1, 1, 0, 1,
    [1, 1, 1],
  );

  // Exterior 6th-Floor Architectural Balcony directly outside the window!
  const balW = winW + 1.4;
  const balD = 1.45;
  const balCenterZ = zFrontOut + balD * 0.5;
  pushBox(mainAcc, 0, fy - 0.24, balCenterZ, balW, 0.26, balD, MARBLE_SILL, MAT_PLASTER);
  // Tempered clear glass balcony balustrade + brushed bronze handrail & corner posts
  const railTopY = fy + 1.05;
  pushBox(mainAcc, 0, railTopY, zFrontOut + balD - 0.05, balW, 0.065, 0.08, BRASS_GOLD, MAT_METAL);
  for (const sx of [-1, 1] as const) {
    pushBox(mainAcc, sx * (balW * 0.5 - 0.05), railTopY, balCenterZ, 0.07, 0.065, balD, BRASS_GOLD, MAT_METAL);
    pushBox(mainAcc, sx * (balW * 0.5 - 0.05), fy + 0.02, zFrontOut + balD - 0.05, 0.07, 1.04, 0.07, CHARCOAL_METAL, MAT_METAL);
  }
  pushLocalQuad(
    glassAcc,
    [-balW * 0.49, fy + 0.04, zFrontOut + balD - 0.05],
    [balW * 0.49, fy + 0.04, zFrontOut + balD - 0.05],
    [balW * 0.49, railTopY - 0.02, zFrontOut + balD - 0.05],
    [-balW * 0.49, railTopY - 0.02, zFrontOut + balD - 0.05],
    [0, 0, 1],
    0, 0, 1, 0, 1, 1, 0, 1,
    [1, 1, 1],
  );

  // Sheer Wind-Reactive Linen Curtains hanging from a matte-black rod above the 6th-floor window!
  const rodY = wc.yMax + 0.06;
  const rodZ = zFrontIn - 0.14;
  pushCyl(mainAcc, 0, rodY, rodZ, 0.025, 0.025, 0.02, 6, CHARCOAL_METAL, MAT_METAL);
  pushBox(mainAcc, 0, rodY, rodZ, winW + 1.3, 0.04, 0.04, CHARCOAL_METAL, MAT_METAL);
  for (const side of [-1, 1] as const) {
    const cCols = 5;
    const cRows = 6;
    const cWidth = 0.88;
    const cHeight = rodY - fy - 0.08;
    const startX = side < 0 ? wc.uMin - 0.42 : wc.uMax - 0.46;
    for (let r = 0; r < cRows; r++) {
      const vTop = 1.0 - r / cRows;
      const vBot = 1.0 - (r + 1) / cRows;
      const yTop = fy + 0.08 + vTop * cHeight;
      const yBot = fy + 0.08 + vBot * cHeight;
      for (let c = 0; c < cCols; c++) {
        const u0 = c / cCols;
        const u1 = (c + 1) / cCols;
        const lx0 = startX + u0 * cWidth;
        const lx1 = startX + u1 * cWidth;
        const pleat0 = Math.sin(u0 * Math.PI * 5.0) * 0.07;
        const pleat1 = Math.sin(u1 * Math.PI * 5.0) * 0.07;
        pushLocalQuad(
          curtainAcc,
          [lx0, yBot, rodZ + pleat0],
          [lx1, yBot, rodZ + pleat1],
          [lx1, yTop, rodZ + pleat1],
          [lx0, yTop, rodZ + pleat0],
          [0, 0, -1],
          u0, vBot, u1, vBot, u1, vTop, u0, vTop,
          CURTAIN_LINEN,
        );
      }
    }
  }

  let furnitureItemCount = 0;

  // =========================================================================
  // 3. COMPOSITE MODERN BRASS SPUTNIK CHANDELIER (Center Ceiling)
  // =========================================================================
  const chandY = cy - 0.58;
  pushCyl(mainAcc, 0, cy - 0.08, midZ, 0.16, 0.16, 0.08, 12, BRASS_GOLD, MAT_METAL);
  pushCyl(mainAcc, 0, chandY, midZ, 0.025, 0.025, 0.52, 8, BRASS_GOLD, MAT_METAL);
  pushCyl(mainAcc, 0, chandY - 0.06, midZ, 0.09, 0.09, 0.12, 10, BRASS_GOLD, MAT_METAL);
  for (let arm = 0; arm < 6; arm++) {
    const ang = (arm / 6) * Math.PI * 2 + 0.25;
    const armLen = 0.68;
    const ax = Math.cos(ang) * armLen;
    const az = Math.sin(ang) * armLen;
    pushBox(mainAcc, ax * 0.5, chandY - 0.01, midZ + az * 0.5, armLen, 0.025, 0.025, BRASS_GOLD, MAT_METAL, -ang);
    // Warm glowing opal glass globe bulb
    pushCyl(mainAcc, ax, chandY - 0.09, midZ + az, 0.10, 0.08, 0.16, 8, LAMP_GLOW_WARM, MAT_EMISSIVE);
  }
  furnitureItemCount++;

  // =========================================================================
  // 4. COMPOSITE DESIGNER PLATFORM BED & TWIN NIGHTSTANDS WITH LAMPS (Right-Rear)
  // =========================================================================
  const bedX = 1.92;
  const bedHeadZ = zBack + 0.10;
  const bedW = 2.05;
  const bedLen = 2.28;
  const bedCenterZ = bedHeadZ + bedLen * 0.5;
  // 4 Tapered walnut legs + solid walnut platform frame
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      pushCyl(mainAcc, bedX + sx * (bedW * 0.44), fy, bedCenterZ + sz * (bedLen * 0.44), 0.045, 0.032, 0.22, 8, WALNUT_DARK, MAT_WOOD);
    }
  }
  pushBox(mainAcc, bedX, fy + 0.20, bedCenterZ, bedW + 0.14, 0.20, bedLen + 0.12, WALNUT_DARK, MAT_WOOD);
  // Upholstered tufted cream bouclé headboard
  pushBox(mainAcc, bedX, fy + 0.36, bedHeadZ + 0.08, bedW + 0.24, 1.05, 0.14, BOUCLE_CREAM, MAT_PLASTER);
  pushBox(mainAcc, bedX, fy + 1.39, bedHeadZ + 0.08, bedW + 0.28, 0.05, 0.16, WALNUT_DARK, MAT_WOOD);
  // Plush crisp mattress + turned-down white sheet + terracotta folded duvet blanket
  pushBox(mainAcc, bedX, fy + 0.40, bedCenterZ + 0.04, bedW - 0.04, 0.26, bedLen - 0.12, SHEET_WHITE, MAT_PLASTER);
  pushBox(mainAcc, bedX, fy + 0.43, bedCenterZ + 0.36, bedW + 0.02, 0.27, bedLen * 0.66, DUVET_TERRACOTTA, MAT_PLASTER);
  // 4 Plush layered pillows (2 crisp white back pillows + 2 accent sage/mustard front cushions)
  pushBox(mainAcc, bedX - 0.48, fy + 0.66, bedHeadZ + 0.36, 0.78, 0.24, 0.42, SHEET_WHITE, MAT_PLASTER);
  pushBox(mainAcc, bedX + 0.48, fy + 0.66, bedHeadZ + 0.36, 0.78, 0.24, 0.42, SHEET_WHITE, MAT_PLASTER);
  pushBox(mainAcc, bedX - 0.38, fy + 0.66, bedHeadZ + 0.62, 0.56, 0.28, 0.20, PILLOW_SAGE, MAT_PLASTER);
  pushBox(mainAcc, bedX + 0.38, fy + 0.66, bedHeadZ + 0.62, 0.56, 0.28, 0.20, PILLOW_MUSTARD, MAT_PLASTER);
  furnitureItemCount++;

  // Twin floating walnut nightstands with brass drawer pulls + glowing bedside table lamps!
  for (const side of [-1, 1] as const) {
    const nx = bedX + side * (bedW * 0.5 + 0.46);
    const nz = bedHeadZ + 0.34;
    pushBox(mainAcc, nx, fy + 0.34, nz, 0.54, 0.26, 0.46, WALNUT_DARK, MAT_WOOD);
    pushBox(mainAcc, nx, fy + 0.46, nz + 0.24, 0.22, 0.03, 0.03, BRASS_GOLD, MAT_METAL);
    // 3-part ceramic & linen bedside lamp
    pushCyl(mainAcc, nx, fy + 0.60, nz, 0.08, 0.11, 0.22, 10, BOUCLE_CREAM, MAT_WOOD);
    pushCyl(mainAcc, nx, fy + 0.82, nz, 0.02, 0.02, 0.08, 6, BRASS_GOLD, MAT_METAL);
    pushCyl(mainAcc, nx, fy + 0.88, nz, 0.13, 0.17, 0.24, 12, LAMP_GLOW_WARM, MAT_EMISSIVE);
    furnitureItemCount++;
  }

  // =========================================================================
  // 5. COZY DESIGNER LIVING LOUNGE, WOVEN RUG, BOUCLE SOFA & COFFEE TABLE
  // =========================================================================
  const rugCx = -1.25;
  const rugCz = 4.65;
  const rugW = 3.20;
  const rugD = 2.35;
  // Woven geometric area rug (Bottom-Left atlas quadrant: u: 0..0.5, v: 0..0.5, offset +0.025m above floor!)
  pushLocalQuad(
    artAcc,
    [rugCx - rugW * 0.5, fy + 0.025, rugCz + rugD * 0.5],
    [rugCx + rugW * 0.5, fy + 0.025, rugCz + rugD * 0.5],
    [rugCx + rugW * 0.5, fy + 0.025, rugCz - rugD * 0.5],
    [rugCx - rugW * 0.5, fy + 0.025, rugCz - rugD * 0.5],
    [0, 1, 0],
    0.01, 0.01, 0.49, 0.01, 0.49, 0.49, 0.01, 0.49,
    [1, 1, 1],
  );
  furnitureItemCount++;

  // Composite 8-Part Designer Bouclé Sofa facing the 6th-floor window!
  const sofaX = -1.15;
  const sofaZ = 3.65;
  const sofaW = 2.45;
  const sofaD = 0.96;
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      pushCyl(mainAcc, sofaX + sx * (sofaW * 0.44), fy, sofaZ + sz * (sofaD * 0.38), 0.035, 0.025, 0.16, 8, WALNUT_DARK, MAT_WOOD);
    }
  }
  pushBox(mainAcc, sofaX, fy + 0.15, sofaZ, sofaW, 0.16, sofaD, WALNUT_DARK, MAT_WOOD);
  // 3 Plush sculpted seat cushions
  for (let c = -1; c <= 1; c++) {
    pushBox(mainAcc, sofaX + c * 0.72, fy + 0.31, sofaZ + 0.05, 0.68, 0.18, 0.76, BOUCLE_CREAM, MAT_PLASTER);
  }
  // Backrest + twin padded armrests
  pushBox(mainAcc, sofaX, fy + 0.31, sofaZ - 0.38, sofaW - 0.16, 0.58, 0.22, BOUCLE_CREAM, MAT_PLASTER);
  pushBox(mainAcc, sofaX - sofaW * 0.5 + 0.11, fy + 0.31, sofaZ, 0.22, 0.44, sofaD, BOUCLE_CREAM, MAT_PLASTER);
  pushBox(mainAcc, sofaX + sofaW * 0.5 - 0.11, fy + 0.31, sofaZ, 0.22, 0.44, sofaD, BOUCLE_CREAM, MAT_PLASTER);
  // 3 Accent throw pillows on the sofa
  pushBox(mainAcc, sofaX - 0.82, fy + 0.49, sofaZ - 0.14, 0.38, 0.34, 0.16, DUVET_TERRACOTTA, MAT_PLASTER, 0.22);
  pushBox(mainAcc, sofaX + 0.04, fy + 0.49, sofaZ - 0.17, 0.40, 0.32, 0.15, PILLOW_NAVY, MAT_PLASTER, -0.08);
  pushBox(mainAcc, sofaX + 0.80, fy + 0.49, sofaZ - 0.14, 0.38, 0.34, 0.16, PILLOW_MUSTARD, MAT_PLASTER, -0.24);
  furnitureItemCount++;

  // Round Walnut & Brass Coffee Table + Stacked Art Books & Espresso Mug
  const ctX = -1.15;
  const ctZ = 5.05;
  pushCyl(mainAcc, ctX, fy + 0.40, ctZ, 0.56, 0.56, 0.055, 16, OAK_WARM, MAT_WOOD);
  pushCyl(mainAcc, ctX, fy + 0.38, ctZ, 0.57, 0.57, 0.025, 16, BRASS_GOLD, MAT_METAL);
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2 + 0.4;
    pushCyl(mainAcc, ctX + Math.cos(la) * 0.34, fy + 0.025, ctZ + Math.sin(la) * 0.34, 0.028, 0.022, 0.36, 8, CHARCOAL_METAL, MAT_METAL);
  }
  pushBox(mainAcc, ctX - 0.14, fy + 0.455, ctZ - 0.05, 0.28, 0.045, 0.22, PILLOW_NAVY, MAT_PLASTER, 0.15);
  pushBox(mainAcc, ctX - 0.12, fy + 0.50, ctZ - 0.03, 0.24, 0.035, 0.19, SHEET_WHITE, MAT_PLASTER, -0.10);
  pushCyl(mainAcc, ctX + 0.20, fy + 0.455, ctZ + 0.12, 0.048, 0.042, 0.095, 10, TERRACOTTA_POT, MAT_WOOD);
  furnitureItemCount++;

  // =========================================================================
  // 6. WINDOW-SIDE CREATIVE STUDY DESK, WIDESCREEN MONITOR, CHAIR & BRASS LAMP
  // =========================================================================
  const deskX = x0 + 0.54;
  const deskZ = 5.45;
  const deskW = 0.78;
  const deskLen = 1.65;
  const deskTopY = fy + 0.74;
  // Solid oak tabletop + 4 matte-black steel legs
  pushBox(mainAcc, deskX, deskTopY, deskZ, deskW, 0.055, deskLen, OAK_WARM, MAT_WOOD);
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      pushCyl(mainAcc, deskX + sx * 0.30, fy, deskZ + sz * 0.72, 0.026, 0.020, 0.74, 8, CHARCOAL_METAL, MAT_METAL);
    }
  }
  // Curved Widescreen Studio Monitor facing +X into room
  pushBox(mainAcc, deskX - 0.14, deskTopY + 0.055, deskZ, 0.22, 0.02, 0.34, CHARCOAL_METAL, MAT_METAL);
  pushBox(mainAcc, deskX - 0.16, deskTopY + 0.075, deskZ, 0.05, 0.24, 0.08, CHARCOAL_METAL, MAT_METAL);
  pushBox(mainAcc, deskX - 0.12, deskTopY + 0.20, deskZ, 0.045, 0.46, 0.86, CHARCOAL_METAL, MAT_METAL);
  // Crisp glowing monitor screen face (Bottom-Right atlas quadrant: u: 0.5..1.0, v: 0..0.5)
  pushLocalQuad(
    artAcc,
    [deskX - 0.094, deskTopY + 0.22, deskZ - 0.41],
    [deskX - 0.094, deskTopY + 0.22, deskZ + 0.41],
    [deskX - 0.094, deskTopY + 0.64, deskZ + 0.41],
    [deskX - 0.094, deskTopY + 0.64, deskZ - 0.41],
    [1, 0, 0],
    0.51, 0.01, 0.99, 0.01, 0.99, 0.49, 0.51, 0.49,
    [1, 1, 1],
  );
  // Keyboard + Warm articulated brass architect's desk lamp
  pushBox(mainAcc, deskX + 0.14, deskTopY + 0.055, deskZ, 0.16, 0.02, 0.44, CHARCOAL_METAL, MAT_METAL);
  pushCyl(mainAcc, deskX - 0.08, deskTopY + 0.055, deskZ + 0.62, 0.09, 0.10, 0.03, 10, BRASS_GOLD, MAT_METAL);
  pushCyl(mainAcc, deskX - 0.08, deskTopY + 0.085, deskZ + 0.62, 0.018, 0.018, 0.44, 6, BRASS_GOLD, MAT_METAL);
  pushCyl(mainAcc, deskX + 0.04, deskTopY + 0.44, deskZ + 0.58, 0.06, 0.12, 0.14, 10, LAMP_GLOW_WARM, MAT_EMISSIVE);

  // 5-Part Ergonomic Swivel Studio Chair tucked beside the desk
  const chX = deskX + 0.68;
  const chZ = deskZ + 0.06;
  pushCyl(mainAcc, chX, fy, chZ, 0.26, 0.28, 0.04, 10, CHARCOAL_METAL, MAT_METAL);
  pushCyl(mainAcc, chX, fy + 0.04, chZ, 0.035, 0.04, 0.42, 8, CHARCOAL_METAL, MAT_METAL);
  pushBox(mainAcc, chX, fy + 0.45, chZ, 0.50, 0.09, 0.50, PILLOW_NAVY, MAT_PLASTER, 0.18);
  pushBox(mainAcc, chX + 0.22, fy + 0.52, chZ + 0.04, 0.09, 0.52, 0.46, PILLOW_NAVY, MAT_PLASTER, 0.18);
  furnitureItemCount += 2;

  // =========================================================================
  // 7. FLOOR-TO-CEILING WALNUT BOOKSHELF, FRAMED GALLERY ART & INDOOR PLANT
  // =========================================================================
  const bsX = x0 + 0.24;
  const bsZ = zBack + 1.15;
  const bsD = 1.75;
  const bsH = 2.48;
  // Outer walnut carcass & 5 horizontal shelves
  pushBox(mainAcc, bsX, fy, bsZ - bsD * 0.5 + 0.03, 0.42, bsH, 0.06, WALNUT_DARK, MAT_WOOD);
  pushBox(mainAcc, bsX, fy, bsZ + bsD * 0.5 - 0.03, 0.42, bsH, 0.06, WALNUT_DARK, MAT_WOOD);
  for (let s = 0; s <= 5; s++) {
    const sy = fy + 0.06 + (s / 5) * (bsH - 0.10);
    pushBox(mainAcc, bsX, sy, bsZ, 0.42, 0.045, bsD, WALNUT_DARK, MAT_WOOD);
    // Populate shelves 1..4 with colorful 3D hardcover books & ceramic decor vases!
    if (s >= 1 && s <= 4) {
      let cursorZ = bsZ - bsD * 0.44;
      for (let b = 0; b < 7; b++) {
        const bw = 0.065 + ((b + s) % 3) * 0.015;
        const bh = 0.24 + ((b * 3 + s) % 4) * 0.035;
        const rgb = BOOK_COLORS[(b * 2 + s * 3) % BOOK_COLORS.length];
        if (b === 5) {
          // Sculptural ceramic vase
          pushCyl(mainAcc, bsX + 0.04, sy + 0.045, cursorZ + 0.14, 0.055, 0.085, 0.26, 8, s % 2 === 0 ? TERRACOTTA_POT : BOUCLE_CREAM, MAT_WOOD);
          cursorZ += 0.28;
        } else {
          pushBox(mainAcc, bsX + 0.04, sy + 0.045, cursorZ + bw * 0.5, 0.26, bh, bw, rgb, MAT_PLASTER);
          cursorZ += bw + 0.02;
        }
      }
    }
  }
  furnitureItemCount++;

  // Framed Gallery Wall Art #1 (Coastal Sunset Canvas mounted over the sofa/back-left wall!)
  const art1X = -1.35;
  const art1Y = fy + 1.88;
  const art1W = 1.65;
  const art1H = 1.05;
  pushBox(mainAcc, art1X, art1Y - art1H * 0.5 - 0.04, zBack + 0.03, art1W + 0.10, art1H + 0.10, 0.06, OAK_WARM, MAT_WOOD);
  pushLocalQuad(
    artAcc,
    [art1X - art1W * 0.5, art1Y - art1H * 0.5, zBack + 0.068],
    [art1X + art1W * 0.5, art1Y - art1H * 0.5, zBack + 0.068],
    [art1X + art1W * 0.5, art1Y + art1H * 0.5, zBack + 0.068],
    [art1X - art1W * 0.5, art1Y + art1H * 0.5, zBack + 0.068],
    [0, 0, 1],
    0.01, 0.51, 0.49, 0.51, 0.49, 0.99, 0.01, 0.99,
    [1, 1, 1],
  );

  // Framed Gallery Wall Art #2 (Bauhaus Sage & Terracotta framed print on the right wall!)
  const art2Z = 4.95;
  const art2Y = fy + 1.82;
  const art2W = 1.35;
  const art2H = 0.92;
  pushBox(mainAcc, x1 - 0.03, art2Y - art2H * 0.5 - 0.04, art2Z, 0.06, art2H + 0.10, art2W + 0.10, WALNUT_DARK, MAT_WOOD);
  pushLocalQuad(
    artAcc,
    [x1 - 0.068, art2Y - art2H * 0.5, art2Z + art2W * 0.5],
    [x1 - 0.068, art2Y - art2H * 0.5, art2Z - art2W * 0.5],
    [x1 - 0.068, art2Y + art2H * 0.5, art2Z - art2W * 0.5],
    [x1 - 0.068, art2Y + art2H * 0.5, art2Z + art2W * 0.5],
    [-1, 0, 0],
    0.51, 0.51, 0.99, 0.51, 0.99, 0.99, 0.51, 0.99,
    [1, 1, 1],
  );
  furnitureItemCount += 2;

  // Tall Sunny Corner Potted Fiddle-Leaf Fig / Monstera Plant (Front-Right by the 6th-floor window!)
  const plX = x1 - 0.68;
  const plZ = zFrontIn - 0.66;
  pushCyl(mainAcc, plX, fy, plZ, 0.24, 0.18, 0.44, 12, TERRACOTTA_POT, MAT_WOOD);
  pushCyl(mainAcc, plX, fy + 0.42, plZ, 0.21, 0.21, 0.04, 10, WALNUT_DARK, MAT_PLASTER);
  // Multi-stem woody trunk + 9 lush angled botanical leaves!
  for (let st = 0; st < 3; st++) {
    const sa = st * 2.1 + 0.3;
    const stemH = 0.72 + st * 0.24;
    pushCyl(mainAcc, plX + Math.cos(sa) * 0.05, fy + 0.44, plZ + Math.sin(sa) * 0.05, 0.018, 0.028, stemH, 6, WALNUT_DARK, MAT_WOOD);
    for (let lf = 0; lf < 3; lf++) {
      const la = sa + (lf - 1) * 1.15;
      const ly = fy + 0.72 + st * 0.22 + lf * 0.18;
      const lx = plX + Math.cos(la) * 0.24;
      const lz = plZ + Math.sin(la) * 0.24;
      pushBox(mainAcc, lx, ly, lz, 0.32, 0.03, 0.24, lf % 2 === 0 ? PLANT_LEAF_GREEN : PLANT_LEAF_LIGHT, MAT_PLASTER, la);
    }
  }
  // Companion balcony terracotta olive planter outside on the 6th-floor balcony!
  pushCyl(mainAcc, wc.uMin - 0.18, fy + 0.02, zFrontOut + 0.78, 0.22, 0.16, 0.42, 10, TERRACOTTA_POT, MAT_WOOD);
  for (let lf = 0; lf < 5; lf++) {
    const la = (lf / 5) * Math.PI * 2;
    pushBox(mainAcc, wc.uMin - 0.18 + Math.cos(la) * 0.18, fy + 0.56 + (lf % 2) * 0.18, zFrontOut + 0.78 + Math.sin(la) * 0.18, 0.28, 0.14, 0.22, PLANT_LEAF_GREEN, MAT_PLASTER, la);
  }
  furnitureItemCount += 2;

  return {
    roomShellAndFurnitureGeo: mainAcc.toBufferGeometry(),
    hardwoodFloorGeo: floorAcc.toBufferGeometry(),
    artAndRugGeo: artAcc.toBufferGeometry(),
    windowGlassGeo: glassAcc.toBufferGeometry(),
    curtainsGeo: curtainAcc.toBufferGeometry(),
    transform: tr,
    furnitureItemCount,
  };
}
