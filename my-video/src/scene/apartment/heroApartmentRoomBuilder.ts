import * as THREE from "three";
import {
  generateIslandBuildingLayout,
  type PlannedBuilding,
} from "../island/islandBuildingsMath";

type RGB = [number, number, number];

/**
 * Selected 6th-Floor Hero Apartment Building ("BLDG-324" — 9-story Uptown Residence at (-203.11, 29.95)
 * facing straight North over Aurora Monument Crossroads X1, downtown glass skyscrapers & mountains!).
 *
 * Shared single source of truth used by:
 * - `island/islandBuildingsBuilder.ts` (cuts the REAL hollow 6th-floor window opening in BLDG-324's front facade!)
 * - `apartment/heroApartmentRoomBuilder.ts` (furnishes the full 3D apartment room directly behind that window!)
 * - `roads/roadNetworkMath.ts` (exterior-to-interior & interior-looking-out 6th-floor camera presets!)
 */
export const HERO_APARTMENT_BUILDING_ID = "BLDG-324";
export const HERO_APARTMENT_FLOOR_NUMBER = 6;

export const HERO_APARTMENT_ROOM_SPEC = {
  /** Floor 6 slab elevation (m) inside BLDG-324 */
  floorY: 16.68,
  /** Floor 6 ceiling elevation (m) — generous 3.20m modern ceiling */
  ceilingY: 19.88,
  /** Interior half-width along local X (-3.85 .. +3.85 = 7.70m wide) */
  halfWidthX: 3.85,
  /** Interior back wall at +1.10m, interior front window wall at +7.18m (6.08m deep!) */
  backWallLocalZ: 1.10,
  frontInnerLocalZ: 7.18,
  /** Exterior front shaft plane (shaftD = 16.32 * 0.90 = 14.688 -> +7.344m) */
  frontOuterLocalZ: 7.344,
  /** True 3D panoramic sliding window opening cut straight out of BLDG-324's 6th-floor front facade! */
  windowCutout: {
    uMin: -2.45,
    uMax: 2.45,
    yMin: 17.32,
    yMax: 19.62,
  },
} as const;

export interface HeroApartmentWorldTransform {
  building: PlannedBuilding;
  originX: number;
  originY: number;
  originZ: number;
  cosY: number;
  sinY: number;
  roomFloorCenter: [number, number, number];
  windowCenterWorld: [number, number, number];
  forwardOut: [number, number, number];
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

// Curated coastal luxury apartment palette (calibrated for ACES Filmic!)
const CEILING_WHITE: RGB = [0.90, 0.89, 0.85];
const BASEBOARD_WHITE: RGB = [0.89, 0.87, 0.82];
const WOOD_WALNUT: RGB = [0.34, 0.21, 0.12];
const WOOD_WALNUT_DARK: RGB = [0.24, 0.14, 0.08];
const WOOD_OAK: RGB = [0.62, 0.45, 0.28];
const METAL_FRAME: RGB = [0.14, 0.16, 0.19];
const METAL_CHROME: RGB = [0.76, 0.78, 0.82];
const METAL_BRASS: RGB = [0.82, 0.64, 0.32];
const LED_WARM: RGB = [0.98, 0.84, 0.62];
const LED_CYAN: RGB = [0.34, 0.82, 0.98];
const FABRIC_BOUCLE: RGB = [0.84, 0.80, 0.74];
const FABRIC_TERRACOTTA: RGB = [0.70, 0.31, 0.22];
const FABRIC_NAVY: RGB = [0.18, 0.26, 0.39];
const FABRIC_CHARCOAL: RGB = [0.18, 0.20, 0.23];
const DESK_MAT_SLATE: RGB = [0.16, 0.18, 0.21];
const LINEN_WHITE: RGB = [0.90, 0.88, 0.84];
const LEAF_GREEN: RGB = [0.20, 0.42, 0.22];
const POT_CERAMIC: RGB = [0.80, 0.76, 0.69];
const AC_WHITE: RGB = [0.88, 0.88, 0.87];
const BOOK_COLORS: readonly RGB[] = [
  [0.68, 0.23, 0.20],
  [0.18, 0.38, 0.58],
  [0.80, 0.60, 0.22],
  [0.24, 0.46, 0.34],
  [0.82, 0.78, 0.71],
  [0.46, 0.28, 0.50],
];

class RoomGeoAcc {
  private pos: number[] = [];
  private norm: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private readonly includeColor: boolean;

  constructor(includeColor = true) {
    this.includeColor = includeColor;
  }

  pushQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
    ud: [number, number],
    rgb: RGB,
  ): void {
    const pushV = (p: [number, number, number], u: [number, number]) => {
      this.pos.push(p[0], p[1], p[2]);
      this.norm.push(n[0], n[1], n[2]);
      this.uv.push(u[0], u[1]);
      if (this.includeColor) {
        this.col.push(rgb[0], rgb[1], rgb[2]);
      }
    };
    pushV(a, ua); pushV(b, ub); pushV(c, uc);
    pushV(a, ua); pushV(c, uc); pushV(d, ud);
  }

  toBufferGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.norm), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    if (this.includeColor) {
      geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

function toW(tr: HeroApartmentWorldTransform, lx: number, ly: number, lz: number): [number, number, number] {
  return heroApartmentLocalToWorld(tr, lx, ly, lz);
}

function toWN(tr: HeroApartmentWorldTransform, nx: number, ny: number, nz: number): [number, number, number] {
  return [nx * tr.cosY + nz * tr.sinY, ny, -nx * tr.sinY + nz * tr.cosY];
}

function pushBox(
  acc: RoomGeoAcc,
  tr: HeroApartmentWorldTransform,
  cx: number,
  bottomY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  rgb: RGB,
  matCode: number,
): void {
  const x0 = cx - w * 0.5;
  const x1 = cx + w * 0.5;
  const y0 = bottomY;
  const y1 = bottomY + h;
  const z0 = cz - d * 0.5;
  const z1 = cz + d * 0.5;

  const p000 = toW(tr, x0, y0, z0);
  const p100 = toW(tr, x1, y0, z0);
  const p110 = toW(tr, x1, y1, z0);
  const p010 = toW(tr, x0, y1, z0);
  const p001 = toW(tr, x0, y0, z1);
  const p101 = toW(tr, x1, y0, z1);
  const p111 = toW(tr, x1, y1, z1);
  const p011 = toW(tr, x0, y1, z1);

  const uv0: [number, number] = [matCode, 0.5];
  acc.pushQuad(p001, p101, p111, p011, toWN(tr, 0, 0, 1), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p100, p000, p010, p110, toWN(tr, 0, 0, -1), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p101, p100, p110, p111, toWN(tr, 1, 0, 0), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p000, p001, p011, p010, toWN(tr, -1, 0, 0), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p011, p111, p110, p010, [0, 1, 0], uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p000, p100, p101, p001, [0, -1, 0], uv0, uv0, uv0, uv0, rgb);
}

/**
 * Yaw-rotated local box inside room coordinates (ideal for ergonomic chair legs, angled monitors, desk arms, studio speakers!).
 */
function pushYawBox(
  acc: RoomGeoAcc,
  tr: HeroApartmentWorldTransform,
  cx: number,
  bottomY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  yawRad: number,
  rgb: RGB,
  matCode: number,
): void {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const pt = (lx: number, ly: number, lz: number): [number, number, number] =>
    toW(tr, cx + lx * c + lz * s, bottomY + ly, cz - lx * s + lz * c);
  const nm = (nx: number, ny: number, nz: number): [number, number, number] =>
    toWN(tr, nx * c + nz * s, ny, -nx * s + nz * c);

  const hx = w * 0.5;
  const hz = d * 0.5;
  const p000 = pt(-hx, 0, -hz);
  const p100 = pt(hx, 0, -hz);
  const p110 = pt(hx, h, -hz);
  const p010 = pt(-hx, h, -hz);
  const p001 = pt(-hx, 0, hz);
  const p101 = pt(hx, 0, hz);
  const p111 = pt(hx, h, hz);
  const p011 = pt(-hx, h, hz);

  const uv0: [number, number] = [matCode, 0.5];
  acc.pushQuad(p001, p101, p111, p011, nm(0, 0, 1), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p100, p000, p010, p110, nm(0, 0, -1), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p101, p100, p110, p111, nm(1, 0, 0), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p000, p001, p011, p010, nm(-1, 0, 0), uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p011, p111, p110, p010, [0, 1, 0], uv0, uv0, uv0, uv0, rgb);
  acc.pushQuad(p000, p100, p101, p001, [0, -1, 0], uv0, uv0, uv0, uv0, rgb);
}

function pushCylinder(
  acc: RoomGeoAcc,
  tr: HeroApartmentWorldTransform,
  cx: number,
  bottomY: number,
  cz: number,
  rTop: number,
  rBot: number,
  h: number,
  sides: number,
  rgb: RGB,
  matCode: number,
): void {
  const uv0: [number, number] = [matCode, 0.5];
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const mid = 0.5 * (a0 + a1);
    const b0 = toW(tr, cx + Math.cos(a0) * rBot, bottomY, cz + Math.sin(a0) * rBot);
    const b1 = toW(tr, cx + Math.cos(a1) * rBot, bottomY, cz + Math.sin(a1) * rBot);
    const t1 = toW(tr, cx + Math.cos(a1) * rTop, bottomY + h, cz + Math.sin(a1) * rTop);
    const t0 = toW(tr, cx + Math.cos(a0) * rTop, bottomY + h, cz + Math.sin(a0) * rTop);
    acc.pushQuad(b1, b0, t0, t1, toWN(tr, Math.cos(mid), 0, Math.sin(mid)), uv0, uv0, uv0, uv0, rgb);
    if (rTop > 0.01) {
      const tc = toW(tr, cx, bottomY + h, cz);
      acc.pushQuad(tc, t1, t0, tc, [0, 1, 0], uv0, uv0, uv0, uv0, rgb);
    }
  }
}

export interface BuiltHeroApartmentRoomGeometries {
  roomShellAndFurnitureGeo: THREE.BufferGeometry;
  wallpaperWallsGeo: THREE.BufferGeometry;
  hardwoodFloorGeo: THREE.BufferGeometry;
  artAndRugGeo: THREE.BufferGeometry;
  windowGlassGeo: THREE.BufferGeometry;
  curtainsGeo: THREE.BufferGeometry;
  transform: HeroApartmentWorldTransform;
  furnitureItemCount: number;
}

/**
 * Helper to tile a vertical wallpapered wall strip into either Zone A (u: 0.01..0.49) or Zone B (u: 0.51..0.99)
 * in clean real-world ~2.4m horizontal wallpaper repeats so the designer pattern never stretches!
 */
function pushWallpaperStrip(
  wallAcc: RoomGeoAcc,
  tr: HeroApartmentWorldTransform,
  pStart: [number, number],
  pEnd: [number, number],
  y0: number,
  y1: number,
  floorY: number,
  ceilingY: number,
  localNormal: [number, number, number],
  zone: "ivory_botanical" | "sage_accent",
): void {
  const dx = pEnd[0] - pStart[0];
  const dz = pEnd[1] - pStart[1];
  const totalLen = Math.hypot(dx, dz);
  if (totalLen < 0.02 || y1 <= y0 + 0.01) return;

  const repeatSpan = 2.35;
  const segs = Math.max(1, Math.round(totalLen / repeatSpan));
  const uMin = zone === "ivory_botanical" ? 0.008 : 0.508;
  const uMax = zone === "ivory_botanical" ? 0.492 : 0.992;
  const v0 = Math.max(0, Math.min(1, (y0 - floorY) / (ceilingY - floorY)));
  const v1 = Math.max(0, Math.min(1, (y1 - floorY) / (ceilingY - floorY)));
  const nW = toWN(tr, localNormal[0], localNormal[1], localNormal[2]);

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const x0 = pStart[0] + dx * t0;
    const z0 = pStart[1] + dz * t0;
    const x1 = pStart[0] + dx * t1;
    const z1 = pStart[1] + dz * t1;
    // Clamp uMax proportionally for narrow wall piers so pattern scale stays uniform
    const segLen = totalLen / segs;
    const uEnd = uMin + (uMax - uMin) * Math.min(1.0, segLen / repeatSpan);

    wallAcc.pushQuad(
      toW(tr, x0, y0, z0),
      toW(tr, x1, y0, z1),
      toW(tr, x1, y1, z1),
      toW(tr, x0, y1, z0),
      nW,
      [uMin, v0],
      [uEnd, v0],
      [uEnd, v1],
      [uMin, v1],
      [1, 1, 1],
    );
  }
}

/**
 * Builds the complete ultra-detailed 3D 6th-floor apartment room directly inside BLDG-324's cut-out front window!
 * Includes:
 * - 2-Zone Designer Wallpaper (Warm Ivory Botanical-Deco + Deep Sage-Bronze Geometric Feature Wall) + 3D Chair Rail & Crown Molding
 * - Full Recessed 3-Panel Walnut Interior Apartment Door with Brass Lever Handle, Hinges & Smart Thermostat/Light Switch
 * - Pro Dual-Monitor Creator Workstation (Curved 34" Ultrawide + 24" Portrait IDE, VESA Arm, Tempered-Glass PC Tower, Mechanical Keyboard, Studio Speakers, Boom Mic, Headphones & Architect Lamp)
 * - Sculpted 5-Star Caster Ergonomic High-Back Swivel Chair with Contoured Lumbar, Headrest & 4D Armrests
 * - Queen Platform Bed, Designer Bouclé Sofa, Walnut Bookshelf, Wall AC Unit, Sputnik Chandelier & Wind-Swaying Curtains!
 */
export function buildHeroApartmentRoomGeometries(): BuiltHeroApartmentRoomGeometries {
  const tr = getHeroApartmentWorldTransform();
  const S = HERO_APARTMENT_ROOM_SPEC;
  const fY = S.floorY;
  const cY = S.ceilingY;
  const hw = S.halfWidthX;
  const bz = S.backWallLocalZ;
  const fz = S.frontInnerLocalZ;
  const oz = S.frontOuterLocalZ;
  const cut = S.windowCutout;

  const mainAcc = new RoomGeoAcc(true);
  const wallAcc = new RoomGeoAcc(true);
  const floorAcc = new RoomGeoAcc(true);
  const artAcc = new RoomGeoAcc(true);
  const glassAcc = new RoomGeoAcc(false);
  const curtainAcc = new RoomGeoAcc(true);
  let furnitureItemCount = 0;

  // =========================================================================
  // 1. ARCHITECTURAL ROOM SHELL: HARDWOOD FLOOR, 2-ZONE DESIGNER WALLPAPER & MOLDINGS
  // =========================================================================
  floorAcc.pushQuad(
    toW(tr, -hw, fY, bz),
    toW(tr, hw, fY, bz),
    toW(tr, hw, fY, fz),
    toW(tr, -hw, fY, fz),
    [0, 1, 0],
    [0, 0], [3.2, 0], [3.2, 2.6], [0, 2.6],
    [1, 1, 1],
  );

  // Structural ceiling + coffered perimeter soffit drop + crown molding + subtle LED cove
  mainAcc.pushQuad(
    toW(tr, -hw, cY, fz),
    toW(tr, hw, cY, fz),
    toW(tr, hw, cY, bz),
    toW(tr, -hw, cY, bz),
    [0, -1, 0],
    [MAT_PLASTER, 0.5], [MAT_PLASTER, 0.5], [MAT_PLASTER, 0.5], [MAT_PLASTER, 0.5],
    CEILING_WHITE,
  );
  const soffitH = 0.22;
  pushBox(mainAcc, tr, 0, cY - soffitH, bz + 0.35, hw * 2, soffitH, 0.70, CEILING_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, 0, cY - soffitH, fz - 0.35, hw * 2, soffitH, 0.70, CEILING_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, -hw + 0.35, cY - soffitH, 0.5 * (bz + fz), 0.70, soffitH, fz - bz - 1.4, CEILING_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, hw - 0.35, cY - soffitH, 0.5 * (bz + fz), 0.70, soffitH, fz - bz - 1.4, CEILING_WHITE, MAT_PLASTER);
  // Crisp stepped crown molding framing the room ceiling edges
  pushBox(mainAcc, tr, 0, cY - soffitH - 0.05, bz + 0.04, hw * 2, 0.06, 0.08, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, -hw + 0.04, cY - soffitH - 0.05, 0.5 * (bz + fz), 0.08, 0.06, fz - bz, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, hw - 0.04, cY - soffitH - 0.05, 0.5 * (bz + fz), 0.08, 0.06, fz - bz, BASEBOARD_WHITE, MAT_PLASTER);
  // Subtle recessed LED cove rim inside coffer
  pushBox(mainAcc, tr, 0, cY - soffitH + 0.04, bz + 0.72, hw * 2 - 1.4, 0.035, 0.05, LED_WARM, MAT_EMISSIVE);
  pushBox(mainAcc, tr, 0, cY - soffitH + 0.04, fz - 0.72, hw * 2 - 1.4, 0.035, 0.05, LED_WARM, MAT_EMISSIVE);
  pushBox(mainAcc, tr, -hw + 0.72, cY - soffitH + 0.04, 0.5 * (bz + fz), 0.05, 0.035, fz - bz - 1.44, LED_WARM, MAT_EMISSIVE);
  pushBox(mainAcc, tr, hw - 0.72, cY - soffitH + 0.04, 0.5 * (bz + fz), 0.05, 0.035, fz - bz - 1.44, LED_WARM, MAT_EMISSIVE);

  // Back Feature Wall (Deep Coastal Sage-Teal & Brushed-Bronze Art-Deco Wallpaper) + Vertical Walnut Acoustic Slats behind Bed!
  pushWallpaperStrip(wallAcc, tr, [-hw, bz], [hw, bz], fY, cY, fY, cY, [0, 0, 1], "sage_accent");
  for (let i = 0; i < 11; i++) {
    const sx = -3.25 + i * 0.24;
    pushBox(mainAcc, tr, sx, fY + 0.14, bz + 0.03, 0.075, cY - fY - 0.42, 0.055, WOOD_WALNUT, MAT_WOOD);
  }

  // Left & Right Interior Walls (Warm Ivory-Linen Botanical-Deco Wallpaper + 3D Chair Rail Molding!)
  pushWallpaperStrip(wallAcc, tr, [-hw, fz], [-hw, bz], fY, cY, fY, cY, [1, 0, 0], "ivory_botanical");
  pushWallpaperStrip(wallAcc, tr, [hw, bz], [hw, fz], fY, cY, fY, cY, [-1, 0, 0], "ivory_botanical");

  // 3D Architectural Chair Rail Molding at y = fY + 1.02m along left & right walls
  pushBox(mainAcc, tr, -hw + 0.025, fY + 1.00, 0.5 * (bz + fz), 0.045, 0.055, fz - bz, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, hw - 0.025, fY + 1.00, 0.5 * (bz + fz), 0.045, 0.055, fz - bz, BASEBOARD_WHITE, MAT_PLASTER);

  // Crisp Baseboards around walls (interrupted cleanly around the interior apartment door at x: 1.94..3.02!)
  const doorX = 2.48;
  const doorW = 1.00;
  const doorH = 2.18;
  pushBox(mainAcc, tr, 0.5 * (-hw + (doorX - doorW * 0.5 - 0.08)), fY, bz + 0.02, (doorX - doorW * 0.5 - 0.08) + hw, 0.14, 0.04, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, 0.5 * ((doorX + doorW * 0.5 + 0.08) + hw), fY, bz + 0.02, hw - (doorX + doorW * 0.5 + 0.08), 0.14, 0.04, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, -hw + 0.02, fY, 0.5 * (bz + fz), 0.04, 0.14, fz - bz, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, hw - 0.02, fY, 0.5 * (bz + fz), 0.04, 0.14, fz - bz, BASEBOARD_WHITE, MAT_PLASTER);

  // =========================================================================
  // 1B. RECESSED 3-PANEL WALNUT INTERIOR APARTMENT DOOR + BRASS HARDWARE + SMART THERMOSTAT
  // =========================================================================
  // Outer Molded Door Architrave / Casing Frame + Floor Threshold
  pushBox(mainAcc, tr, doorX - doorW * 0.5 - 0.055, fY, bz + 0.04, 0.11, doorH + 0.11, 0.08, WOOD_WALNUT_DARK, MAT_WOOD);
  pushBox(mainAcc, tr, doorX + doorW * 0.5 + 0.055, fY, bz + 0.04, 0.11, doorH + 0.11, 0.08, WOOD_WALNUT_DARK, MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + doorH, bz + 0.04, doorW + 0.24, 0.12, 0.085, WOOD_WALNUT_DARK, MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + doorH + 0.11, bz + 0.05, doorW + 0.30, 0.045, 0.11, WOOD_WALNUT_DARK, MAT_WOOD); // Decorative header cap
  pushBox(mainAcc, tr, doorX, fY, bz + 0.045, doorW + 0.04, 0.022, 0.09, METAL_CHROME, MAT_METAL); // Metal floor threshold
  // Door Slab Base + Outer Stiles & Horizontal Shaker Rails creating 3 crisp recessed panels!
  pushBox(mainAcc, tr, doorX, fY + 0.02, bz + 0.025, doorW, doorH - 0.02, 0.042, WOOD_WALNUT, MAT_WOOD);
  // Left & Right Vertical Stiles (raised +0.025m proud of panel recess)
  pushBox(mainAcc, tr, doorX - doorW * 0.5 + 0.085, fY + 0.02, bz + 0.05, 0.15, doorH - 0.02, 0.032, WOOD_WALNUT, MAT_WOOD);
  pushBox(mainAcc, tr, doorX + doorW * 0.5 - 0.085, fY + 0.02, bz + 0.05, 0.15, doorH - 0.02, 0.032, WOOD_WALNUT, MAT_WOOD);
  // Bottom, Lower-Mid, Upper-Mid & Top Horizontal Rails
  pushBox(mainAcc, tr, doorX, fY + 0.02, bz + 0.05, doorW - 0.12, 0.20, 0.032, WOOD_WALNUT, MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + 0.82, bz + 0.05, doorW - 0.12, 0.14, 0.032, WOOD_WALNUT, MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + 1.54, bz + 0.05, doorW - 0.12, 0.12, 0.032, WOOD_WALNUT, MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + doorH - 0.16, bz + 0.05, doorW - 0.12, 0.16, 0.032, WOOD_WALNUT, MAT_WOOD);
  // 3 Raised Beveled Center Panel Inserts inside the recessed bays (subtle lighter walnut-oak highlight!)
  pushBox(mainAcc, tr, doorX, fY + 0.26, bz + 0.046, doorW - 0.36, 0.52, 0.018, [0.42, 0.27, 0.16], MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + 1.00, bz + 0.046, doorW - 0.36, 0.50, 0.018, [0.42, 0.27, 0.16], MAT_WOOD);
  pushBox(mainAcc, tr, doorX, fY + 1.70, bz + 0.046, doorW - 0.36, 0.28, 0.018, [0.42, 0.27, 0.16], MAT_WOOD);
  // Brushed Brass Door Hardware: Escutcheon Backplate, Curved Lever Handle, Deadbolt & 3 Barrel Hinges!
  const handleX = doorX - doorW * 0.5 + 0.095;
  pushBox(mainAcc, tr, handleX, fY + 0.90, bz + 0.072, 0.055, 0.22, 0.016, METAL_BRASS, MAT_METAL);
  pushCylinder(mainAcc, tr, handleX, fY + 0.99, bz + 0.095, 0.018, 0.018, 0.035, 8, METAL_BRASS, MAT_METAL);
  pushBox(mainAcc, tr, handleX + 0.065, fY + 0.99, bz + 0.125, 0.145, 0.024, 0.022, METAL_BRASS, MAT_METAL); // Lever arm
  pushCylinder(mainAcc, tr, handleX, fY + 1.14, bz + 0.075, 0.026, 0.026, 0.024, 8, METAL_BRASS, MAT_METAL); // Deadbolt rosette
  for (const hy of [fY + 0.28, fY + 1.08, fY + 1.88]) {
    pushCylinder(mainAcc, tr, doorX + doorW * 0.5 - 0.008, hy, bz + 0.078, 0.014, 0.014, 0.11, 8, METAL_BRASS, MAT_METAL);
  }
  // Wall-Mounted Brushed-Brass Smart Light Switch & Glowing Digital Thermostat beside Door!
  const swX = doorX - doorW * 0.5 - 0.30;
  pushBox(mainAcc, tr, swX, fY + 1.18, bz + 0.018, 0.11, 0.16, 0.022, METAL_BRASS, MAT_METAL);
  pushBox(mainAcc, tr, swX - 0.02, fY + 1.23, bz + 0.032, 0.025, 0.055, 0.014, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, swX + 0.02, fY + 1.23, bz + 0.032, 0.025, 0.055, 0.014, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, swX, fY + 1.42, bz + 0.022, 0.12, 0.12, 0.028, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, swX, fY + 1.445, bz + 0.038, 0.085, 0.07, 0.008, LED_CYAN, MAT_EMISSIVE);
  furnitureItemCount++;

  // Interior Front Window Wall (4 crisp designer-wallpapered surround panels matching BLDG-324's exterior cutout!)
  pushWallpaperStrip(wallAcc, tr, [hw, fz], [-hw, fz], fY, cut.yMin, fY, cY, [0, 0, -1], "ivory_botanical");
  pushWallpaperStrip(wallAcc, tr, [hw, fz], [-hw, fz], cut.yMax, cY, fY, cY, [0, 0, -1], "ivory_botanical");
  pushWallpaperStrip(wallAcc, tr, [cut.uMin, fz], [-hw, fz], cut.yMin, cut.yMax, fY, cY, [0, 0, -1], "ivory_botanical");
  pushWallpaperStrip(wallAcc, tr, [hw, fz], [cut.uMax, fz], cut.yMin, cut.yMax, fY, cY, [0, 0, -1], "ivory_botanical");

  // Solid 3D Architectural Window Reveal / Sill / Jambs / Header bridging interior (fz) to exterior facade (oz)!
  const revealDepth = oz - fz + 0.14;
  const revealMidZ = 0.5 * (fz + oz) + 0.04;
  pushBox(mainAcc, tr, 0, cut.yMin - 0.12, revealMidZ, cut.uMax - cut.uMin + 0.34, 0.12, revealDepth + 0.16, BASEBOARD_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, 0, cut.yMax, revealMidZ, cut.uMax - cut.uMin + 0.34, 0.12, revealDepth, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, cut.uMin - 0.07, cut.yMin, revealMidZ, 0.14, cut.yMax - cut.yMin, revealDepth, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, cut.uMax + 0.07, cut.yMin, revealMidZ, 0.14, cut.yMax - cut.yMin, revealDepth, METAL_FRAME, MAT_METAL);

  // Sliding Balcony Door Glass: Left fixed panel + Right panel SLID WIDE OPEN behind left panel!
  const paneZ = 0.5 * (fz + oz);
  const paneBottom = cut.yMin + 0.02;
  const paneTop = cut.yMax - 0.02;
  pushBox(mainAcc, tr, -1.18, paneBottom, paneZ, 2.48, 0.06, 0.06, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, -1.18, paneTop - 0.06, paneZ, 2.48, 0.06, 0.06, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, 0.04, paneBottom, paneZ, 0.06, paneTop - paneBottom, 0.06, METAL_FRAME, MAT_METAL);
  glassAcc.pushQuad(
    toW(tr, cut.uMin + 0.04, paneBottom + 0.05, paneZ),
    toW(tr, 0.01, paneBottom + 0.05, paneZ),
    toW(tr, 0.01, paneTop - 0.05, paneZ),
    toW(tr, cut.uMin + 0.04, paneTop - 0.05, paneZ),
    toWN(tr, 0, 0, 1),
    [0, 0], [1, 0], [1, 1], [0, 1],
    [1, 1, 1],
  );
  pushBox(mainAcc, tr, -0.22, paneBottom, paneZ - 0.07, 0.06, paneTop - paneBottom, 0.05, METAL_FRAME, MAT_METAL);

  // =========================================================================
  // 2. CANTILEVERED 6TH-FLOOR EXTERIOR BALCONY + CLEAR GLASS BALUSTRADE
  // =========================================================================
  const balW = 5.95;
  const balD = 1.85;
  const balSlabY = fY - 0.22;
  pushBox(mainAcc, tr, 0, balSlabY, oz + balD * 0.5, balW, 0.24, balD, [0.76, 0.73, 0.68], MAT_PLASTER);
  const railZ = oz + balD - 0.08;
  pushBox(mainAcc, tr, 0, fY + 1.02, railZ, balW, 0.06, 0.07, METAL_FRAME, MAT_METAL);
  for (const sx of [-balW * 0.48, -balW * 0.16, balW * 0.16, balW * 0.48]) {
    pushBox(mainAcc, tr, sx, fY, railZ, 0.05, 1.04, 0.05, METAL_FRAME, MAT_METAL);
  }
  pushBox(mainAcc, tr, -balW * 0.48, fY + 1.02, oz + balD * 0.5, 0.06, 0.06, balD, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, balW * 0.48, fY + 1.02, oz + balD * 0.5, 0.06, 0.06, balD, METAL_FRAME, MAT_METAL);
  glassAcc.pushQuad(
    toW(tr, -balW * 0.47, fY + 0.06, railZ),
    toW(tr, balW * 0.47, fY + 0.06, railZ),
    toW(tr, balW * 0.47, fY + 0.99, railZ),
    toW(tr, -balW * 0.47, fY + 0.99, railZ),
    toWN(tr, 0, 0, 1),
    [0, 0], [1, 0], [1, 1], [0, 1],
    [1, 1, 1],
  );
  pushCylinder(mainAcc, tr, -2.35, fY + 0.02, oz + 1.15, 0.24, 0.18, 0.42, 8, FABRIC_TERRACOTTA, MAT_PLASTER);
  pushCylinder(mainAcc, tr, -2.35, fY + 0.42, oz + 1.15, 0.36, 0.14, 0.46, 8, LEAF_GREEN, MAT_PLASTER);
  furnitureItemCount++;

  // =========================================================================
  // 3. WIND-REACTIVE SHEER LINEN CURTAINS FRAMING THE 6TH-FLOOR WINDOW
  // =========================================================================
  pushBox(mainAcc, tr, 0, cut.yMax + 0.09, fz - 0.14, 5.45, 0.035, 0.035, METAL_BRASS, MAT_METAL);
  pushCylinder(mainAcc, tr, -2.74, cut.yMax + 0.075, fz - 0.14, 0.04, 0.04, 0.06, 8, METAL_BRASS, MAT_METAL);
  pushCylinder(mainAcc, tr, 2.74, cut.yMax + 0.075, fz - 0.14, 0.04, 0.04, 0.06, 8, METAL_BRASS, MAT_METAL);
  const addCurtainPanel = (xStart: number, xEnd: number) => {
    const segsX = 6;
    const segsY = 8;
    const topY = cut.yMax + 0.06;
    const botY = fY + 0.06;
    for (let ix = 0; ix < segsX; ix++) {
      const u0 = ix / segsX;
      const u1 = (ix + 1) / segsX;
      const lx0 = xStart + (xEnd - xStart) * u0;
      const lx1 = xStart + (xEnd - xStart) * u1;
      const fold0 = Math.sin(u0 * Math.PI * 5.0) * 0.06;
      const fold1 = Math.sin(u1 * Math.PI * 5.0) * 0.06;
      for (let iy = 0; iy < segsY; iy++) {
        const v0 = iy / segsY;
        const v1 = (iy + 1) / segsY;
        const y0 = topY + (botY - topY) * v0;
        const y1 = topY + (botY - topY) * v1;
        curtainAcc.pushQuad(
          toW(tr, lx0, y0, fz - 0.16 + fold0),
          toW(tr, lx1, y0, fz - 0.16 + fold1),
          toW(tr, lx1, y1, fz - 0.16 + fold1),
          toW(tr, lx0, y1, fz - 0.16 + fold0),
          toWN(tr, 0, 0, -1),
          [u0, v0], [u1, v0], [u1, v1], [u0, v1],
          LINEN_WHITE,
        );
      }
    }
  };
  addCurtainPanel(-2.68, -1.78);
  addCurtainPanel(1.92, 2.68);
  furnitureItemCount++;

  // =========================================================================
  // 4. 6-ARM BRASS SPUTNIK CHANDELIER (CENTERED OVER LIVING SPACE!)
  // =========================================================================
  const chX = 0.0;
  const chZ = 4.15;
  pushCylinder(mainAcc, tr, chX, cY - 0.06, chZ, 0.14, 0.14, 0.06, 10, METAL_BRASS, MAT_METAL); // Ceiling canopy
  pushCylinder(mainAcc, tr, chX, cY - 0.62, chZ, 0.022, 0.022, 0.58, 8, METAL_BRASS, MAT_METAL);
  pushCylinder(mainAcc, tr, chX, cY - 0.68, chZ, 0.095, 0.095, 0.10, 10, METAL_BRASS, MAT_METAL);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.3;
    const bx = chX + Math.cos(ang) * 0.46;
    const bzArm = chZ + Math.sin(ang) * 0.46;
    const by = cY - 0.64 + (i % 2 === 0 ? 0.05 : -0.05);
    pushYawBox(mainAcc, tr, 0.5 * (chX + bx), by, 0.5 * (chZ + bzArm), 0.46, 0.022, 0.022, -ang, METAL_BRASS, MAT_METAL);
    pushCylinder(mainAcc, tr, bx, by - 0.07, bzArm, 0.072, 0.072, 0.13, 10, LED_WARM, MAT_EMISSIVE);
  }
  furnitureItemCount++;

  // =========================================================================
  // 5. QUEEN PLATFORM BED + TUFTED PANEL HEADBOARD + LAYERED PILLOWS + TWIN NIGHTSTANDS
  // =========================================================================
  const bedX = -1.65;
  const bedZ = 2.22;
  pushBox(mainAcc, tr, bedX, fY + 0.18, bedZ, 1.98, 0.22, 2.20, WOOD_WALNUT, MAT_WOOD);
  for (const lx of [-0.88, 0.88]) {
    for (const lz of [-0.98, 0.98]) {
      pushBox(mainAcc, tr, bedX + lx, fY, bedZ + lz, 0.08, 0.18, 0.08, WOOD_WALNUT_DARK, MAT_WOOD);
    }
  }
  // Sculpted 3-Panel Vertical Channel-Tufted Upholstered Headboard framed in walnut!
  pushBox(mainAcc, tr, bedX, fY + 0.20, bz + 0.10, 2.18, 1.24, 0.07, WOOD_WALNUT, MAT_WOOD);
  for (let p = -2; p <= 2; p++) {
    pushBox(mainAcc, tr, bedX + p * 0.41, fY + 0.26, bz + 0.17, 0.38, 1.12, 0.09, FABRIC_BOUCLE, MAT_PLASTER);
  }
  // Plush layered mattress + folded terracotta duvet + 4 layered pillows
  pushBox(mainAcc, tr, bedX, fY + 0.40, bedZ, 1.84, 0.28, 2.04, LINEN_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, bedX, fY + 0.66, bedZ + 0.34, 1.88, 0.10, 1.18, FABRIC_TERRACOTTA, MAT_PLASTER);
  pushBox(mainAcc, tr, bedX, fY + 0.72, bedZ - 0.16, 1.86, 0.06, 0.22, LINEN_WHITE, MAT_PLASTER); // Folded sheet cuff
  pushBox(mainAcc, tr, bedX - 0.44, fY + 0.68, bz + 0.42, 0.72, 0.18, 0.40, LINEN_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, bedX + 0.44, fY + 0.68, bz + 0.42, 0.72, 0.18, 0.40, LINEN_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, bedX - 0.32, fY + 0.68, bz + 0.68, 0.48, 0.20, 0.18, FABRIC_NAVY, MAT_PLASTER);
  pushBox(mainAcc, tr, bedX + 0.32, fY + 0.68, bz + 0.68, 0.48, 0.20, 0.18, FABRIC_TERRACOTTA, MAT_PLASTER);
  furnitureItemCount++;

  // Twin Walnut Nightstands + Brass Drawer Pulls + Warm Table Lamps + Alarm Clock
  for (const nsX of [bedX - 1.38, bedX + 1.38]) {
    pushBox(mainAcc, tr, nsX, fY + 0.14, bz + 0.36, 0.52, 0.44, 0.46, WOOD_WALNUT, MAT_WOOD);
    for (const nlx of [-0.21, 0.21]) {
      for (const nlz of [-0.18, 0.18]) {
        pushCylinder(mainAcc, tr, nsX + nlx, fY, bz + 0.36 + nlz, 0.02, 0.015, 0.14, 6, METAL_BRASS, MAT_METAL);
      }
    }
    pushBox(mainAcc, tr, nsX, fY + 0.44, bz + 0.60, 0.18, 0.025, 0.025, METAL_BRASS, MAT_METAL);
    pushBox(mainAcc, tr, nsX, fY + 0.24, bz + 0.60, 0.18, 0.025, 0.025, METAL_BRASS, MAT_METAL);
    pushCylinder(mainAcc, tr, nsX, fY + 0.58, bz + 0.36, 0.06, 0.085, 0.24, 10, METAL_BRASS, MAT_METAL);
    pushCylinder(mainAcc, tr, nsX, fY + 0.80, bz + 0.36, 0.14, 0.18, 0.24, 10, LED_WARM, MAT_EMISSIVE);
    furnitureItemCount++;
  }

  // =========================================================================
  // 6. WOVEN AREA RUG + DESIGNER BOUCLÉ SOFA + ROUND COFFEE TABLE + ARC FLOOR LAMP
  // =========================================================================
  artAcc.pushQuad(
    toW(tr, -1.55, fY + 0.015, 3.68),
    toW(tr, 1.95, fY + 0.015, 3.68),
    toW(tr, 1.95, fY + 0.015, 6.08),
    toW(tr, -1.55, fY + 0.015, 6.08),
    [0, 1, 0],
    [0.01, 0.01], [0.49, 0.01], [0.49, 0.49], [0.01, 0.49],
    [1, 1, 1],
  );
  furnitureItemCount++;

  // Designer 3-Seater Cream Bouclé Sofa (with walnut plinth base & 3 individual seat cushions!)
  const sofaX = -2.75;
  const sofaZ = 5.05;
  pushBox(mainAcc, tr, sofaX, fY + 0.10, sofaZ, 0.92, 0.07, 2.12, WOOD_WALNUT, MAT_WOOD);
  for (const slz of [-0.96, 0.96]) {
    pushBox(mainAcc, tr, sofaX - 0.38, fY, sofaZ + slz, 0.06, 0.10, 0.06, WOOD_WALNUT_DARK, MAT_WOOD);
    pushBox(mainAcc, tr, sofaX + 0.38, fY, sofaZ + slz, 0.06, 0.10, 0.06, WOOD_WALNUT_DARK, MAT_WOOD);
  }
  for (let sc = -1; sc <= 1; sc++) {
    pushBox(mainAcc, tr, sofaX + 0.04, fY + 0.17, sofaZ + sc * 0.62, 0.88, 0.27, 0.60, FABRIC_BOUCLE, MAT_PLASTER);
    pushBox(mainAcc, tr, sofaX - 0.34, fY + 0.44, sofaZ + sc * 0.62, 0.24, 0.44, 0.59, FABRIC_BOUCLE, MAT_PLASTER);
  }
  pushBox(mainAcc, tr, sofaX, fY + 0.17, sofaZ - 0.99, 0.96, 0.54, 0.22, FABRIC_BOUCLE, MAT_PLASTER);
  pushBox(mainAcc, tr, sofaX, fY + 0.17, sofaZ + 0.99, 0.96, 0.54, 0.22, FABRIC_BOUCLE, MAT_PLASTER);
  pushYawBox(mainAcc, tr, sofaX - 0.12, fY + 0.45, sofaZ - 0.62, 0.20, 0.34, 0.36, 0.22, FABRIC_TERRACOTTA, MAT_PLASTER);
  pushYawBox(mainAcc, tr, sofaX - 0.12, fY + 0.45, sofaZ + 0.62, 0.20, 0.34, 0.36, -0.20, FABRIC_NAVY, MAT_PLASTER);
  furnitureItemCount++;

  // Round Sculpted Oak Coffee Table with fluted pedestal, ceramic tray & coffee mug
  const ctX = -0.92;
  const ctZ = 5.05;
  pushCylinder(mainAcc, tr, ctX, fY, ctZ, 0.22, 0.28, 0.42, 12, WOOD_WALNUT, MAT_WOOD);
  pushCylinder(mainAcc, tr, ctX, fY + 0.42, ctZ, 0.58, 0.58, 0.055, 16, WOOD_OAK, MAT_WOOD);
  pushCylinder(mainAcc, tr, ctX + 0.14, fY + 0.475, ctZ - 0.08, 0.18, 0.18, 0.028, 12, POT_CERAMIC, MAT_PLASTER);
  pushCylinder(mainAcc, tr, ctX + 0.16, fY + 0.503, ctZ - 0.06, 0.045, 0.04, 0.09, 8, LINEN_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, ctX - 0.18, fY + 0.475, ctZ + 0.10, 0.26, 0.045, 0.19, FABRIC_NAVY, MAT_PLASTER);
  pushBox(mainAcc, tr, ctX - 0.16, fY + 0.52, ctZ + 0.09, 0.21, 0.035, 0.15, FABRIC_TERRACOTTA, MAT_PLASTER);
  furnitureItemCount++;

  // Sleek Wall-Mounted Split-System Air Conditioner high on the Left Wall
  pushBox(mainAcc, tr, -hw + 0.14, fY + 2.48, 3.25, 0.24, 0.30, 1.04, AC_WHITE, MAT_PLASTER);
  pushBox(mainAcc, tr, -hw + 0.265, fY + 2.52, 3.25, 0.015, 0.055, 0.92, METAL_FRAME, MAT_METAL); // Air louver slot
  furnitureItemCount++;

  // =========================================================================
  // 7. PRO CREATOR STUDIO DESKTOP WORKSTATION (WALNUT DESK + DUAL MONITORS + GLASS PC + MECH KEYBOARD + SPEAKERS + BOOM MIC!)
  // =========================================================================
  const deskX = 2.66;
  const deskZ = 5.38;
  const deskTopY = fY + 0.74;
  const deskSurfaceY = deskTopY + 0.055;

  // Thick Beveled Walnut Desktop Slab + Brushed Brass Cable Grommet + Under-Desk Steel Frame
  pushBox(mainAcc, tr, deskX, deskTopY, deskZ, 0.90, 0.055, 1.96, WOOD_WALNUT, MAT_WOOD);
  pushBox(mainAcc, tr, deskX, deskTopY - 0.03, deskZ, 0.84, 0.03, 1.88, METAL_FRAME, MAT_METAL); // Under-apron
  pushCylinder(mainAcc, tr, deskX + 0.32, deskSurfaceY, deskZ - 0.42, 0.045, 0.045, 0.01, 10, METAL_BRASS, MAT_METAL); // Cable grommet
  // Matte-Black Steel U-Frame Left Leg + Horizontal Foot Bar
  pushBox(mainAcc, tr, deskX - 0.36, fY + 0.04, deskZ + 0.88, 0.055, 0.70, 0.055, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, deskX + 0.36, fY + 0.04, deskZ + 0.88, 0.055, 0.70, 0.055, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, deskX, fY, deskZ + 0.88, 0.80, 0.045, 0.065, METAL_FRAME, MAT_METAL);
  // Right-Side 3-Drawer Walnut Storage Pedestal with Brass Bar Pulls!
  const pedZ = deskZ - 0.70;
  pushBox(mainAcc, tr, deskX + 0.02, fY + 0.03, pedZ, 0.78, 0.71, 0.48, WOOD_WALNUT_DARK, MAT_WOOD);
  for (let dr = 0; dr < 3; dr++) {
    const dy = fY + 0.08 + dr * 0.21;
    pushBox(mainAcc, tr, deskX - 0.38, dy, pedZ, 0.025, 0.18, 0.44, WOOD_WALNUT, MAT_WOOD);
    pushBox(mainAcc, tr, deskX - 0.405, dy + 0.085, pedZ, 0.022, 0.02, 0.16, METAL_BRASS, MAT_METAL);
  }
  // Large Charcoal Wool-Felt Desk Mat
  pushBox(mainAcc, tr, deskX - 0.10, deskSurfaceY, deskZ + 0.08, 0.46, 0.008, 0.94, DESK_MAT_SLATE, MAT_PLASTER);

  // Articulated VESA Desk-Clamp Dual Monitor Arm
  pushBox(mainAcc, tr, deskX + 0.34, deskSurfaceY, deskZ + 0.06, 0.10, 0.04, 0.10, METAL_FRAME, MAT_METAL); // Desk clamp
  pushCylinder(mainAcc, tr, deskX + 0.34, deskSurfaceY + 0.04, deskZ + 0.06, 0.026, 0.026, 0.46, 8, METAL_FRAME, MAT_METAL); // Vertical pole
  pushYawBox(mainAcc, tr, deskX + 0.25, deskSurfaceY + 0.32, deskZ + 0.10, 0.22, 0.04, 0.04, 0.15, METAL_FRAME, MAT_METAL); // Main arm
  pushYawBox(mainAcc, tr, deskX + 0.23, deskSurfaceY + 0.32, deskZ - 0.26, 0.30, 0.038, 0.038, -0.58, METAL_FRAME, MAT_METAL); // Secondary arm

  // PRIMARY 34" CURVED-BEVEL ULTRAWIDE CREATOR MONITOR (facing chair -X, 3 subtle curved segments!)
  const monCenterZ = deskZ + 0.12;
  const monBotY = deskSurfaceY + 0.16;
  const monH = 0.40;
  // Center panel + gently angled left/right wings for genuine ultrawide curved silhouette!
  pushBox(mainAcc, tr, deskX + 0.16, monBotY, monCenterZ, 0.038, monH, 0.46, METAL_FRAME, MAT_METAL);
  pushYawBox(mainAcc, tr, deskX + 0.145, monBotY, monCenterZ + 0.33, 0.038, monH, 0.22, 0.14, METAL_FRAME, MAT_METAL);
  pushYawBox(mainAcc, tr, deskX + 0.145, monBotY, monCenterZ - 0.33, 0.038, monH, 0.22, -0.14, METAL_FRAME, MAT_METAL);
  // Crisp glowing ultrawide screen surface (mapped to Bottom-Right Left 68%: u 0.505..0.835, v 0.015..0.485, vColor [0.98, 0.99, 1.0] triggers screen glow!)
  const scrCol: RGB = [0.98, 0.99, 1.0];
  // Center screen quad
  artAcc.pushQuad(
    toW(tr, deskX + 0.138, monBotY + 0.022, monCenterZ + 0.225),
    toW(tr, deskX + 0.138, monBotY + 0.022, monCenterZ - 0.225),
    toW(tr, deskX + 0.138, monBotY + monH - 0.018, monCenterZ - 0.225),
    toW(tr, deskX + 0.138, monBotY + monH - 0.018, monCenterZ + 0.225),
    toWN(tr, -1, 0, 0),
    [0.58, 0.02], [0.76, 0.02], [0.76, 0.48], [0.58, 0.48],
    scrCol,
  );
  // Left angled curved wing screen (+Z side)
  artAcc.pushQuad(
    toW(tr, deskX + 0.106, monBotY + 0.022, monCenterZ + 0.43),
    toW(tr, deskX + 0.138, monBotY + 0.022, monCenterZ + 0.225),
    toW(tr, deskX + 0.138, monBotY + monH - 0.018, monCenterZ + 0.225),
    toW(tr, deskX + 0.106, monBotY + monH - 0.018, monCenterZ + 0.43),
    toWN(tr, -0.99, 0, -0.14),
    [0.508, 0.02], [0.58, 0.02], [0.58, 0.48], [0.508, 0.48],
    scrCol,
  );
  // Right angled curved wing screen (-Z side)
  artAcc.pushQuad(
    toW(tr, deskX + 0.138, monBotY + 0.022, monCenterZ - 0.225),
    toW(tr, deskX + 0.106, monBotY + 0.022, monCenterZ - 0.43),
    toW(tr, deskX + 0.106, monBotY + monH - 0.018, monCenterZ - 0.43),
    toW(tr, deskX + 0.138, monBotY + monH - 0.018, monCenterZ - 0.225),
    toWN(tr, -0.99, 0, 0.14),
    [0.76, 0.02], [0.835, 0.02], [0.835, 0.48], [0.76, 0.48],
    scrCol,
  );

  // SECONDARY 24" VERTICAL PORTRAIT CODE/TERMINAL MONITOR angled cleanly on the right-of-viewer (-Z) side!
  const secX = deskX + 0.06;
  const secZ = deskZ - 0.48;
  const secYaw = -0.34;
  pushYawBox(mainAcc, tr, secX, monBotY - 0.04, secZ, 0.036, 0.50, 0.30, secYaw, METAL_FRAME, MAT_METAL);
  const scCos = Math.cos(secYaw);
  const scSin = Math.sin(secYaw);
  const secPt = (lx: number, ly: number, lz: number): [number, number, number] =>
    toW(tr, secX + lx * scCos + lz * scSin, ly, secZ - lx * scSin + lz * scCos);
  artAcc.pushQuad(
    secPt(-0.022, monBotY - 0.018, 0.135),
    secPt(-0.022, monBotY - 0.018, -0.135),
    secPt(-0.022, monBotY + 0.44, -0.135),
    secPt(-0.022, monBotY + 0.44, 0.135),
    toWN(tr, -scCos, 0, scSin),
    [0.848, 0.02], [0.992, 0.02], [0.992, 0.48], [0.848, 0.48],
    scrCol,
  );

  // TEMPERED-GLASS MID-TOWER WORKSTATION PC CASE (on far -Z corner of desk, angled slightly!)
  const pcX = deskX + 0.14;
  const pcZ = deskZ - 0.78;
  pushBox(mainAcc, tr, pcX, deskSurfaceY + 0.02, pcZ, 0.44, 0.46, 0.22, METAL_FRAME, MAT_METAL); // Main chassis
  for (const fx of [-0.16, 0.16]) {
    for (const fzOff of [-0.07, 0.07]) {
      pushCylinder(mainAcc, tr, pcX + fx, deskSurfaceY, pcZ + fzOff, 0.022, 0.022, 0.02, 8, METAL_CHROME, MAT_METAL);
    }
  }
  // Internal hardware visible on +Z side (GPU shroud, cooling fans & subtle cyan accent bar!)
  pushBox(mainAcc, tr, pcX + 0.02, deskSurfaceY + 0.14, pcZ + 0.112, 0.26, 0.055, 0.015, FABRIC_CHARCOAL, MAT_METAL); // GPU
  pushBox(mainAcc, tr, pcX + 0.02, deskSurfaceY + 0.195, pcZ + 0.118, 0.20, 0.014, 0.010, LED_CYAN, MAT_EMISSIVE); // GPU subtle LED strip
  pushCylinder(mainAcc, tr, pcX - 0.18, deskSurfaceY + 0.14, pcZ + 0.02, 0.045, 0.045, 0.09, 10, LED_CYAN, MAT_EMISSIVE); // Front intake glow ring 1
  pushCylinder(mainAcc, tr, pcX - 0.18, deskSurfaceY + 0.28, pcZ + 0.02, 0.045, 0.045, 0.09, 10, LED_CYAN, MAT_EMISSIVE); // Front intake glow ring 2
  // Subtle tinted glass side window on the PC case (+Z facing the user!)
  glassAcc.pushQuad(
    toW(tr, pcX - 0.20, deskSurfaceY + 0.06, pcZ + 0.116),
    toW(tr, pcX + 0.20, deskSurfaceY + 0.06, pcZ + 0.116),
    toW(tr, pcX + 0.20, deskSurfaceY + 0.44, pcZ + 0.116),
    toW(tr, pcX - 0.20, deskSurfaceY + 0.44, pcZ + 0.116),
    toWN(tr, 0, 0, 1),
    [0, 0], [1, 0], [1, 1], [0, 1],
    [1, 1, 1],
  );

  // SCULPTED MECHANICAL KEYBOARD + WALNUT WRIST REST + ERGONOMIC WIRELESS MOUSE
  const kbX = deskX - 0.12;
  const kbZ = deskZ + 0.14;
  pushBox(mainAcc, tr, kbX, deskSurfaceY + 0.008, kbZ, 0.145, 0.022, 0.38, METAL_FRAME, MAT_METAL); // Aluminum wedge body
  // 4 sculpted staggered keycap rows (cream alphas, charcoal mods, terracotta Esc & Enter accents!)
  for (let row = 0; row < 4; row++) {
    const kx = kbX + 0.045 - row * 0.03;
    const ky = deskSurfaceY + 0.028 + (3 - row) * 0.003;
    for (let col = 0; col < 10; col++) {
      const kz = kbZ - 0.16 + col * 0.0355;
      const isAccent = (row === 0 && col === 9) || (row === 2 && col === 0);
      const isMod = col === 0 || col === 9 || row === 3;
      const kCol: RGB = isAccent ? FABRIC_TERRACOTTA : isMod ? FABRIC_CHARCOAL : LINEN_WHITE;
      pushBox(mainAcc, tr, kx, ky, kz, 0.024, 0.012, 0.028, kCol, MAT_PLASTER);
    }
  }
  // Solid Walnut Wrist Rest in front of keyboard
  pushBox(mainAcc, tr, kbX - 0.11, deskSurfaceY + 0.008, kbZ, 0.065, 0.018, 0.37, WOOD_WALNUT, MAT_WOOD);
  // Sculpted Wireless Ergonomic Mouse + Metallic Scroll Wheel
  const msX = deskX - 0.12;
  const msZ = deskZ - 0.22;
  pushBox(mainAcc, tr, msX, deskSurfaceY + 0.008, msZ, 0.115, 0.032, 0.068, FABRIC_CHARCOAL, MAT_PLASTER);
  pushBox(mainAcc, tr, msX + 0.01, deskSurfaceY + 0.036, msZ, 0.075, 0.014, 0.056, FABRIC_CHARCOAL, MAT_PLASTER);
  pushCylinder(mainAcc, tr, msX + 0.035, deskSurfaceY + 0.032, msZ, 0.008, 0.008, 0.022, 8, METAL_CHROME, MAT_METAL);

  // PAIR OF STUDIO REFERENCE MONITOR SPEAKERS (Walnut Cabinets + Brass Woofer Cones + Tweeters!)
  for (const [spZ, spYaw] of [[deskZ + 0.72, 0.24], [deskZ - 0.28, -0.18]] as const) {
    const spX = deskX + 0.24;
    pushYawBox(mainAcc, tr, spX, deskSurfaceY, spZ, 0.18, 0.27, 0.16, spYaw, WOOD_WALNUT, MAT_WOOD);
    pushYawBox(mainAcc, tr, spX - 0.088, deskSurfaceY + 0.015, spZ, 0.018, 0.24, 0.135, spYaw, METAL_FRAME, MAT_METAL);
    pushCylinder(mainAcc, tr, spX - 0.095, deskSurfaceY + 0.065, spZ, 0.044, 0.044, 0.014, 10, METAL_BRASS, MAT_METAL); // Woofer
    pushCylinder(mainAcc, tr, spX - 0.095, deskSurfaceY + 0.185, spZ, 0.022, 0.022, 0.012, 8, METAL_CHROME, MAT_METAL); // Tweeter
  }

  // STUDIO CONDENSER MICROPHONE ON ARTICULATED BOOM ARM + OVER-EAR HEADPHONES ON BRASS STAND + MUG
  pushBox(mainAcc, tr, deskX + 0.36, deskSurfaceY, deskZ + 0.56, 0.055, 0.05, 0.055, METAL_FRAME, MAT_METAL);
  pushYawBox(mainAcc, tr, deskX + 0.22, deskSurfaceY + 0.22, deskZ + 0.48, 0.36, 0.022, 0.022, -0.35, METAL_FRAME, MAT_METAL);
  pushCylinder(mainAcc, tr, deskX + 0.04, deskSurfaceY + 0.16, deskZ + 0.42, 0.026, 0.026, 0.13, 10, METAL_FRAME, MAT_METAL); // Mic capsule
  pushCylinder(mainAcc, tr, deskX + 0.04, deskSurfaceY + 0.24, deskZ + 0.42, 0.028, 0.028, 0.05, 10, METAL_BRASS, MAT_METAL); // Brass grille
  // Brass Headphone Stand + Over-Ear Studio Headphones
  const hpX = deskX - 0.12;
  const hpZ = deskZ + 0.72;
  pushCylinder(mainAcc, tr, hpX, deskSurfaceY, hpZ, 0.065, 0.075, 0.018, 10, METAL_BRASS, MAT_METAL);
  pushCylinder(mainAcc, tr, hpX, deskSurfaceY + 0.018, hpZ, 0.012, 0.012, 0.24, 8, METAL_BRASS, MAT_METAL);
  pushBox(mainAcc, tr, hpX, deskSurfaceY + 0.245, hpZ, 0.04, 0.022, 0.14, FABRIC_CHARCOAL, MAT_PLASTER); // Headband
  pushCylinder(mainAcc, tr, hpX, deskSurfaceY + 0.13, hpZ - 0.065, 0.042, 0.042, 0.05, 10, FABRIC_CHARCOAL, MAT_PLASTER); // Ear cup L
  pushCylinder(mainAcc, tr, hpX, deskSurfaceY + 0.13, hpZ + 0.065, 0.042, 0.042, 0.05, 10, FABRIC_CHARCOAL, MAT_PLASTER); // Ear cup R
  // Ceramic Coffee Mug + Coaster on Desk
  pushCylinder(mainAcc, tr, deskX - 0.16, deskSurfaceY, deskZ + 0.48, 0.05, 0.05, 0.008, 10, WOOD_OAK, MAT_WOOD);
  pushCylinder(mainAcc, tr, deskX - 0.16, deskSurfaceY + 0.008, deskZ + 0.48, 0.04, 0.038, 0.095, 10, POT_CERAMIC, MAT_PLASTER);

  // Articulated 3-Joint Brass Architect Desk Lamp (far +Z corner of desk)
  const dlX = deskX + 0.16;
  const dlZ = deskZ + 0.84;
  pushCylinder(mainAcc, tr, dlX, deskSurfaceY, dlZ, 0.085, 0.095, 0.032, 10, METAL_BRASS, MAT_METAL);
  pushYawBox(mainAcc, tr, dlX + 0.02, deskSurfaceY + 0.03, dlZ, 0.022, 0.30, 0.022, 0.12, METAL_BRASS, MAT_METAL);
  pushYawBox(mainAcc, tr, dlX - 0.06, deskSurfaceY + 0.32, dlZ - 0.04, 0.24, 0.022, 0.022, 0.25, METAL_BRASS, MAT_METAL);
  pushCylinder(mainAcc, tr, dlX - 0.14, deskSurfaceY + 0.24, dlZ - 0.08, 0.045, 0.115, 0.11, 10, METAL_FRAME, MAT_METAL); // Shade hood
  pushCylinder(mainAcc, tr, dlX - 0.14, deskSurfaceY + 0.22, dlZ - 0.08, 0.07, 0.085, 0.04, 10, LED_WARM, MAT_EMISSIVE); // Warm bulb glow
  furnitureItemCount += 4;

  // =========================================================================
  // 7B. SCULPTED HIGH-DETAIL ERGONOMIC EXECUTIVE SWIVEL CHAIR (5-STAR CASTERS + GAS LIFT + LUMBAR + HEADREST + 4D ARMRESTS!)
  // =========================================================================
  const chChairX = deskX - 0.88;
  const chChairZ = deskZ + 0.10;
  // 5-Star Cast-Aluminum Wheelbase + 5 Dual-Wheel Hooded Casters sitting cleanly on floorY!
  pushCylinder(mainAcc, tr, chChairX, fY + 0.065, chChairZ, 0.055, 0.06, 0.06, 10, METAL_CHROME, MAT_METAL);
  for (let leg = 0; leg < 5; leg++) {
    const ang = (leg / 5) * Math.PI * 2 + 0.25;
    const armMidR = 0.175;
    const tipR = 0.32;
    const mx = chChairX + Math.cos(ang) * armMidR;
    const mz = chChairZ + Math.sin(ang) * armMidR;
    const tx = chChairX + Math.cos(ang) * tipR;
    const tz = chChairZ + Math.sin(ang) * tipR;
    pushYawBox(mainAcc, tr, mx, fY + 0.068, mz, 0.31, 0.036, 0.042, -ang, METAL_CHROME, MAT_METAL);
    // Hooded dual-wheel caster touching floorY cleanly!
    pushCylinder(mainAcc, tr, tx, fY + 0.036, tz, 0.026, 0.026, 0.034, 8, METAL_FRAME, MAT_METAL);
    pushCylinder(mainAcc, tr, tx, fY, tz, 0.028, 0.028, 0.042, 10, FABRIC_CHARCOAL, MAT_PLASTER);
  }
  // Chrome Telescopic Gas-Lift Piston + Under-Seat Tilt Mechanism Box + Height Lever
  pushCylinder(mainAcc, tr, chChairX, fY + 0.12, chChairZ, 0.026, 0.034, 0.30, 10, METAL_CHROME, MAT_METAL);
  pushBox(mainAcc, tr, chChairX, fY + 0.38, chChairZ, 0.24, 0.075, 0.22, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, chChairX - 0.04, fY + 0.40, chChairZ - 0.18, 0.025, 0.022, 0.16, METAL_FRAME, MAT_METAL); // Adjust lever

  // Contoured Waterfall Seat Pan (Dark Shell + Layered Navy Cushion + Front Waterfall Lip + Side Bolsters)
  pushBox(mainAcc, tr, chChairX, fY + 0.44, chChairZ, 0.52, 0.045, 0.54, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, chChairX + 0.01, fY + 0.48, chChairZ, 0.49, 0.075, 0.50, FABRIC_NAVY, MAT_PLASTER);
  pushBox(mainAcc, tr, chChairX + 0.25, fY + 0.46, chChairZ, 0.06, 0.07, 0.48, FABRIC_NAVY, MAT_PLASTER); // Waterfall front lip
  pushBox(mainAcc, tr, chChairX - 0.02, fY + 0.52, chChairZ - 0.23, 0.44, 0.045, 0.07, FABRIC_NAVY, MAT_PLASTER); // Left bolster
  pushBox(mainAcc, tr, chChairX - 0.02, fY + 0.52, chChairZ + 0.23, 0.44, 0.045, 0.07, FABRIC_NAVY, MAT_PLASTER); // Right bolster

  // Sculpted Curved Ergonomic Spine + High Mesh/Leather Backrest + Lumbar Pad + Adjustable Headrest!
  pushBox(mainAcc, tr, chChairX - 0.27, fY + 0.42, chChairZ, 0.09, 0.14, 0.16, METAL_CHROME, MAT_METAL); // Lower spine mount
  pushBox(mainAcc, tr, chChairX - 0.28, fY + 0.54, chChairZ, 0.055, 0.52, 0.14, METAL_CHROME, MAT_METAL); // Center Y-spine
  // Lower contoured backrest + protruding ergonomic lumbar support pad
  pushBox(mainAcc, tr, chChairX - 0.25, fY + 0.55, chChairZ, 0.065, 0.28, 0.46, FABRIC_NAVY, MAT_PLASTER);
  pushBox(mainAcc, tr, chChairX - 0.20, fY + 0.62, chChairZ, 0.055, 0.14, 0.38, FABRIC_CHARCOAL, MAT_PLASTER); // Lumbar bolster
  // Upper contoured shoulder backrest + outer anodized frame rails
  pushBox(mainAcc, tr, chChairX - 0.27, fY + 0.82, chChairZ, 0.06, 0.30, 0.48, FABRIC_NAVY, MAT_PLASTER);
  pushBox(mainAcc, tr, chChairX - 0.29, fY + 0.54, chChairZ - 0.23, 0.04, 0.58, 0.035, METAL_FRAME, MAT_METAL);
  pushBox(mainAcc, tr, chChairX - 0.29, fY + 0.54, chChairZ + 0.23, 0.04, 0.58, 0.035, METAL_FRAME, MAT_METAL);
  // Adjustable Contoured Headrest on Chrome Stalk
  pushBox(mainAcc, tr, chChairX - 0.29, fY + 1.11, chChairZ, 0.03, 0.11, 0.06, METAL_CHROME, MAT_METAL);
  pushBox(mainAcc, tr, chChairX - 0.25, fY + 1.18, chChairZ, 0.075, 0.14, 0.28, FABRIC_NAVY, MAT_PLASTER);

  // Dual 4D Padded T-Armrests (L-shaped aluminum struts + wide contoured soft-touch pads!)
  for (const side of [-1, 1] as const) {
    const armZ = chChairZ + side * 0.29;
    pushBox(mainAcc, tr, chChairX - 0.02, fY + 0.44, chChairZ + side * 0.22, 0.045, 0.038, 0.15, METAL_CHROME, MAT_METAL);
    pushBox(mainAcc, tr, chChairX - 0.02, fY + 0.45, armZ, 0.042, 0.24, 0.042, METAL_FRAME, MAT_METAL);
    pushBox(mainAcc, tr, chChairX + 0.02, fY + 0.68, armZ, 0.28, 0.038, 0.088, FABRIC_CHARCOAL, MAT_PLASTER);
  }
  furnitureItemCount += 2;

  // =========================================================================
  // 8. FLOOR-TO-CEILING WALNUT BOOKSHELF (RIGHT-MID WALL — CLEAN WALKWAY TO APARTMENT DOOR!)
  // =========================================================================
  const bsX = hw - 0.22;
  const bsZ = 2.95;
  pushBox(mainAcc, tr, bsX, fY, bsZ, 0.36, 2.38, 1.72, WOOD_WALNUT, MAT_WOOD);
  for (let sh = 0; sh < 5; sh++) {
    const sy = fY + 0.28 + sh * 0.44;
    pushBox(mainAcc, tr, bsX - 0.04, sy, bsZ, 0.32, 0.038, 1.64, WOOD_OAK, MAT_WOOD);
    // Row of varied 3D hardcover books on each shelf
    for (let b = 0; b < 6; b++) {
      const bzBook = bsZ - 0.62 + b * 0.155 + (sh % 2) * 0.22;
      const bh = 0.21 + ((sh * 7 + b * 3) % 4) * 0.032;
      const bCol = BOOK_COLORS[(sh * 3 + b) % BOOK_COLORS.length];
      pushBox(mainAcc, tr, bsX - 0.07, sy + 0.038, bzBook, 0.22, bh, 0.085, bCol, MAT_PLASTER);
    }
    // Decorative ceramic vase or brass sculpture on alternating shelves
    const vz = sh % 2 === 0 ? bsZ + 0.56 : bsZ - 0.56;
    pushCylinder(mainAcc, tr, bsX - 0.07, sy + 0.038, vz, 0.065, 0.095, 0.25, 10, sh % 3 === 0 ? METAL_BRASS : POT_CERAMIC, sh % 3 === 0 ? MAT_METAL : MAT_PLASTER);
  }
  furnitureItemCount++;

  // =========================================================================
  // 9. TWO FRAMED MODERN GALLERY PAINTINGS + INDOOR FIDDLE-LEAF FIG PLANT
  // =========================================================================
  // Painting #1 (Coastal Sunset) above the Sofa on Left Wall (-hw)
  pushBox(mainAcc, tr, -hw + 0.035, fY + 1.24, sofaZ, 0.06, 0.96, 1.48, WOOD_WALNUT, MAT_WOOD);
  artAcc.pushQuad(
    toW(tr, -hw + 0.07, fY + 1.30, sofaZ + 0.68),
    toW(tr, -hw + 0.07, fY + 1.30, sofaZ - 0.68),
    toW(tr, -hw + 0.07, fY + 2.14, sofaZ - 0.68),
    toW(tr, -hw + 0.07, fY + 2.14, sofaZ + 0.68),
    toWN(tr, 1, 0, 0),
    [0.01, 0.51], [0.49, 0.51], [0.49, 0.99], [0.01, 0.99],
    [1, 1, 1],
  );
  // Painting #2 (Bauhaus Arch Print) on Right Wall above Desk
  pushBox(mainAcc, tr, hw - 0.035, fY + 1.56, deskZ - 0.12, 0.06, 0.88, 1.26, WOOD_WALNUT, MAT_WOOD);
  artAcc.pushQuad(
    toW(tr, hw - 0.07, fY + 1.62, deskZ - 0.12 - 0.57),
    toW(tr, hw - 0.07, fY + 1.62, deskZ - 0.12 + 0.57),
    toW(tr, hw - 0.07, fY + 2.38, deskZ - 0.12 + 0.57),
    toW(tr, hw - 0.07, fY + 2.38, deskZ - 0.12 - 0.57),
    toWN(tr, -1, 0, 0),
    [0.51, 0.51], [0.99, 0.51], [0.99, 0.99], [0.51, 0.99],
    [1, 1, 1],
  );
  furnitureItemCount += 2;

  // Tall Indoor Potted Fiddle-Leaf Fig Plant in bright front-left window corner!
  const plX = -3.18;
  const plZ = 6.45;
  pushCylinder(mainAcc, tr, plX, fY, plZ, 0.24, 0.19, 0.44, 12, POT_CERAMIC, MAT_PLASTER);
  pushCylinder(mainAcc, tr, plX, fY + 0.44, plZ, 0.04, 0.05, 0.82, 8, WOOD_WALNUT, MAT_WOOD);
  pushCylinder(mainAcc, tr, plX, fY + 0.96, plZ, 0.42, 0.18, 0.62, 10, LEAF_GREEN, MAT_PLASTER);
  pushCylinder(mainAcc, tr, plX + 0.12, fY + 1.38, plZ - 0.08, 0.28, 0.14, 0.42, 10, [0.24, 0.48, 0.24], MAT_PLASTER);
  furnitureItemCount++;

  return {
    roomShellAndFurnitureGeo: mainAcc.toBufferGeometry(),
    wallpaperWallsGeo: wallAcc.toBufferGeometry(),
    hardwoodFloorGeo: floorAcc.toBufferGeometry(),
    artAndRugGeo: artAcc.toBufferGeometry(),
    windowGlassGeo: glassAcc.toBufferGeometry(),
    curtainsGeo: curtainAcc.toBufferGeometry(),
    transform: tr,
    furnitureItemCount,
  };
}
