import {
  ROAD_NODES,
  ROAD_ROUTES,
  carvedMountainHeightAt,
  evaluateRoadPoint,
  sampleFrameAtT,
  sampleRoadFrames,
  underpassTrenchSignedDist,
} from "../roads/roadNetworkMath";
import type { SampledRoadFrame } from "../roads/roadTypes";
import { ISLAND_BILLBOARD_SPECS, islandCoastSdf } from "./islandMath";
import { AIRPORT_BOUNDS } from "./islandAirportBuilder";

export type BuildingArchetype =
  | "supertall"
  | "tower"
  | "mall"
  | "uptown_residence"
  | "midrise"
  | "mixed_use"
  | "coastal_condo"
  | "villa";

export type BuildingDistrict =
  | "downtown_core"
  | "downtown_ring"
  | "uptown"
  | "midtown"
  | "coastal_suburb";

export interface PlannedBuilding {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Building architectural footprint width along local X (meters) */
  width: number;
  /** Building architectural footprint depth along local Z (meters) */
  depth: number;
  /** Surrounding compound parcel width along local X (meters, strictly > width for footpath/setback/wall) */
  lotWidth: number;
  /** Surrounding compound parcel depth along local Z (meters, strictly > depth for front entrance/exit + wall) */
  lotDepth: number;
  /** Rearward offset (along local -Z) of building center inside compound lot so front courtyard/driveway is deeper */
  buildingOffsetZ: number;
  /** Total architectural height in meters */
  height: number;
  /**
   * Yaw orientation around +Y in radians matching Three.js `Matrix4.makeRotationY(yawRad)`:
   * - Local +X in world XZ = (cos(yawRad), -sin(yawRad))
   * - Local +Z in world XZ = (sin(yawRad),  cos(yawRad))  <-- FRONT FACADE & GATED ENTRANCE/EXIT facing the street!
   */
  yawRad: number;
  archetype: BuildingArchetype;
  district: BuildingDistrict;
  /** Deterministic palette/style index */
  paletteIdx: number;
  /** True when the building parcel includes a surrounding perimeter compound wall & gate pillars */
  hasCompoundWall: boolean;
  /** True when the front/side compound includes striped surface parking bays & gated vehicle entry/exit */
  hasParkingForecourt: boolean;
  /** Block column/row index for structured street corridors (-999 for organic road-curve infill) */
  blockCol: number;
  blockRow: number;
  /** True for organic street-hugging infill tucked into curved road pockets */
  isCurveInfill: boolean;
  seed: number;
}

export interface PlannedPark {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  yawRad: number;
  district: BuildingDistrict;
  blockCol: number;
  blockRow: number;
  hasPlayground: boolean;
  hasSportsCourt: boolean;
  seed: number;
}

export type StreetEndpointKind = "intersection" | "avenue_tie" | "turnaround";

export interface SecondaryStreetSegment {
  id: string;
  axis: "NS" | "EW";
  gridIndex: number;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  /** Unit tangent along start -> end */
  tx: number;
  tz: number;
  /** Unit right vector perpendicular to tangent: (-tz, tx) */
  rx: number;
  rz: number;
  length: number;
  width: number;
  sidewalkWidth: number;
  startKind: StreetEndpointKind;
  endKind: StreetEndpointKind;
}

export interface SecondaryIntersection {
  id: string;
  x: number;
  z: number;
  yawRad: number;
  size: number;
  hasPosX: boolean;
  hasNegX: boolean;
  hasPosZ: boolean;
  hasNegZ: boolean;
}

export interface HighwaySignPlacement {
  id: string;
  kind: "gantry" | "roadside_distance";
  routeId: string;
  t: number;
  x: number;
  y: number;
  z: number;
  /** Direction the sign face looks toward oncoming traffic (world XZ unit vector) */
  faceX: number;
  faceZ: number;
  roadWidth: number;
  /** Atlas panel index (0..2 for gantries, 0..3 for roadside distance/service boards) */
  boardIndex: number;
}

export interface IslandCityPlan {
  buildings: PlannedBuilding[];
  parks: PlannedPark[];
  secondaryStreets: SecondaryStreetSegment[];
  streetIntersections: SecondaryIntersection[];
  highwaySigns: HighwaySignPlacement[];
}

/**
 * Reserved expansion pads (Airport SW plateau & Football Stadium SE peninsula) kept 100% open for future builds!
 */
export const RESERVED_EXPANSION_ZONES = [
  { name: "Future Airport Plateau (SW)", x: -980, z: 140, radiusX: 355, radiusZ: 285 },
  { name: "Future Football Stadium Bay (SE)", x: 990, z: 120, radiusX: 325, radiusZ: 275 },
] as const;

/**
 * Planned billboard coordinates (matching islandPropsBuilder.ts) so buildings/streets never clip billboards!
 */
const BILLBOARD_EXCLUSION_SPECS = ISLAND_BILLBOARD_SPECS;

/**
 * Key scenic camera foreground bubbles so no building sits directly inside a camera lens!
 */
const CAMERA_CLEAR_ZONES = [
  { x: -195, z: -22, r: 18 },
  { x: 226, z: -238, r: 20 },
  { x: -195, z: 120, r: 18 },
] as const;

// IRL Apartment Complex & Urban Super-Block Dimensions (derived from standard metric site planning):
// - Secondary neighborhood 2-lane street: 7.6m asphalt + 2.2m interlocking paver sidewalk each side = 12.0m ROW
// - Street corridor between opposing compound walls: 13.2m (0.6m verge each side); facade-to-facade >= 19m!
// - Individual compound lot inside a 2x2 super-block: 28.0m x 26.6m (houses a 14–19m building with 3.5–5.5m front
//   setback for gated entrance/exit + parking/garden + 1.6m wrap-around internal footpath + 2.0m perimeter wall!)
// - Internal paved pedestrian/service alleyway between 2x2 compound walls inside a super-block: 4.2m–4.4m!
export const SECONDARY_ROAD_WIDTH = 7.6;
export const SECONDARY_SIDEWALK_WIDTH = 2.2;
export const FUTURE_ROAD_CORRIDOR_WIDTH = 15.6;
export const ALLEYWAY_GAP_MIN = 4.2;

export const GRID_ORIGIN_X = 25.0;
export const GRID_ORIGIN_Z = -345.0;
export const GRID_ANGLE = -0.14;

const LOT_CELL_W = 29.0;
const LOT_CELL_D = 27.5;
export const SUPERBLOCK_W = LOT_CELL_W * 2 + FUTURE_ROAD_CORRIDOR_WIDTH; // 73.6m
export const SUPERBLOCK_D = LOT_CELL_D * 2 + FUTURE_ROAD_CORRIDOR_WIDTH; // 70.6m

const COMPOUND_LOT_W = 28.0;
const COMPOUND_LOT_D = 26.6;
const FULL_BLOCK_W = 58.6;
const FULL_BLOCK_D = 55.6;

function detHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Maps local super-block grid coordinates `(lx, lz)` into world XZ coordinates.
 */
export function gridLocalToWorld(lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(GRID_ANGLE);
  const s = Math.sin(GRID_ANGLE);
  return {
    x: GRID_ORIGIN_X + lx * c - lz * s,
    z: GRID_ORIGIN_Z + lx * s + lz * c,
  };
}

/**
 * Three.js `makeRotationY(yawRad)` exact local XZ axes in world coordinates:
 * - localX = (cos(yaw), -sin(yaw))
 * - localZ = (sin(yaw),  cos(yaw))  <-- front direction (+Z)
 */
export function yawToWorldAxes(yawRad: number): {
  xX: number;
  xZ: number;
  zX: number;
  zZ: number;
} {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  return { xX: c, xZ: -s, zX: s, zZ: c };
}

/**
 * Returns true if point (x, z) lies inside either reserved expansion zone (Airport SW or Stadium SE).
 */
export function isInReservedExpansionZone(x: number, z: number, margin = 0): boolean {
  // Exact rectangular guard for the built International Airport compound & its landside access road to CR-01
  if (
    x >= AIRPORT_BOUNDS.xMin - margin - 6 &&
    x <= AIRPORT_BOUNDS.xMax + margin + 6 &&
    z >= AIRPORT_BOUNDS.zMin - margin - 6 &&
    z <= AIRPORT_BOUNDS.zMax + margin + 6
  ) {
    return true;
  }
  if (
    Math.abs(x - AIRPORT_BOUNDS.accessRoadX) <= AIRPORT_BOUNDS.accessRoadHalfW + margin + 5 &&
    z >= AIRPORT_BOUNDS.accessRoadZStart - margin &&
    z <= AIRPORT_BOUNDS.accessRoadZEnd + margin + 6
  ) {
    return true;
  }
  for (const zone of RESERVED_EXPANSION_ZONES) {
    const nx = (x - zone.x) / (zone.radiusX + margin);
    const nz = (z - zone.z) / (zone.radiusZ + margin);
    if (nx * nx + nz * nz < 1.0) {
      return true;
    }
  }
  return false;
}

interface OrientedBox2D {
  x: number;
  z: number;
  width: number;
  depth: number;
  yawRad: number;
}

/**
 * Computes exact edge-to-edge minimum gap between two oriented rectangular footprints in XZ (SAT).
 * Uses the exact Three.js `makeRotationY(yawRad)` basis!
 */
export function orientedBoxEdgeGap(a: OrientedBox2D, b: OrientedBox2D): number {
  const aAx = yawToWorldAxes(a.yawRad);
  const bAx = yawToWorldAxes(b.yawRad);

  const dx = b.x - a.x;
  const dz = b.z - a.z;

  const aHW = a.width * 0.5;
  const aHD = a.depth * 0.5;
  const bHW = b.width * 0.5;
  const bHD = b.depth * 0.5;

  const axes: [number, number][] = [
    [aAx.xX, aAx.xZ],
    [aAx.zX, aAx.zZ],
    [bAx.xX, bAx.xZ],
    [bAx.zX, bAx.zZ],
  ];

  let maxSignedGap = -Infinity;
  for (const [ux, uz] of axes) {
    const centerDist = Math.abs(dx * ux + dz * uz);
    const projA =
      aHW * Math.abs(aAx.xX * ux + aAx.xZ * uz) +
      aHD * Math.abs(aAx.zX * ux + aAx.zZ * uz);
    const projB =
      bHW * Math.abs(bAx.xX * ux + bAx.xZ * uz) +
      bHD * Math.abs(bAx.zX * ux + bAx.zZ * uz);
    const gap = centerDist - (projA + projB);
    if (gap > maxSignedGap) {
      maxSignedGap = gap;
    }
  }

  return maxSignedGap;
}

/**
 * Computes exact edge-to-edge gap between two buildings' architectural walls (accounting for `buildingOffsetZ`).
 */
export function orientedBuildingEdgeGap(a: PlannedBuilding, b: PlannedBuilding): number {
  const aAx = yawToWorldAxes(a.yawRad);
  const bAx = yawToWorldAxes(b.yawRad);
  return orientedBoxEdgeGap(
    {
      x: a.x + aAx.zX * a.buildingOffsetZ,
      z: a.z + aAx.zZ * a.buildingOffsetZ,
      width: a.width,
      depth: a.depth,
      yawRad: a.yawRad,
    },
    {
      x: b.x + bAx.zX * b.buildingOffsetZ,
      z: b.z + bAx.zZ * b.buildingOffsetZ,
      width: b.width,
      depth: b.depth,
      yawRad: b.yawRad,
    },
  );
}

/**
 * Computes exact edge-to-edge gap between two buildings' outer compound perimeter walls!
 */
export function orientedCompoundWallGap(a: PlannedBuilding, b: PlannedBuilding): number {
  return orientedBoxEdgeGap(
    { x: a.x, z: a.z, width: a.lotWidth, depth: a.lotDepth, yawRad: a.yawRad },
    { x: b.x, z: b.z, width: b.lotWidth, depth: b.lotDepth, yawRad: b.yawRad },
  );
}

/**
 * Signed distance from world point `(px, pz)` to an oriented box (<= 0 means inside box).
 */
function pointToOrientedBoxDist(px: number, pz: number, box: OrientedBox2D): number {
  const ax = yawToWorldAxes(box.yawRad);
  const dx = px - box.x;
  const dz = pz - box.z;
  const localX = dx * ax.xX + dz * ax.xZ;
  const localZ = dx * ax.zX + dz * ax.zZ;
  const hw = box.width * 0.5;
  const hd = box.depth * 0.5;
  const ox = Math.max(0, Math.abs(localX) - hw);
  const oz = Math.max(0, Math.abs(localZ) - hd);
  return Math.hypot(ox, oz);
}

/**
 * Evaluates a smooth, organic multi-peak "human city" skyline height potential (0.0 .. 1.0):
 * - Peak 1 (1.0): DOWNTOWN FINANCIAL CORE centered near Aurora Crossroads / Crescent Ave / Aurora Viaduct
 * - Peak 2 (0.68): UPTOWN PRESTIGE & CIVIC CORE centered across North Valley & Westbend Heights
 * - Peak 3 (0.48): EAST PLAZA COMMERCIAL HUB near East Plaza Gateway
 */
export function evaluateCityHeightGradient(x: number, z: number): {
  downtownStrength: number;
  uptownStrength: number;
  combinedHeightFactor: number;
  district: BuildingDistrict;
} {
  const dtDx = (x - 10) / 225;
  const dtDz = (z - -145) / 195;
  const downtownPeak = Math.exp(-(dtDx * dtDx + dtDz * dtDz));

  const dt2Dx = (x - 165) / 190;
  const dt2Dz = (z - -75) / 160;
  const downtownEast = Math.exp(-(dt2Dx * dt2Dx + dt2Dz * dt2Dz)) * 0.72;

  const downtownStrength = Math.max(downtownPeak, downtownEast);

  const ut1Dx = (x - -235) / 270;
  const ut1Dz = (z - -455) / 235;
  const ut2Dx = (x - 65) / 260;
  const ut2Dz = (z - -655) / 225;
  const uptownStrength = Math.max(
    Math.exp(-(ut1Dx * ut1Dx + ut1Dz * ut1Dz)),
    Math.exp(-(ut2Dx * ut2Dx + ut2Dz * ut2Dz)),
  );

  const sdf = islandCoastSdf(x, z);
  const coastTaper = smoothstep01(-90, -290, sdf);

  const combinedHeightFactor = Math.min(
    1.0,
    Math.max(downtownStrength * 1.05, uptownStrength * 0.68) * (0.45 + 0.55 * coastTaper),
  );

  let district: BuildingDistrict;
  if (downtownStrength >= 0.54) {
    district = "downtown_core";
  } else if (downtownStrength >= 0.24) {
    district = "downtown_ring";
  } else if (uptownStrength >= 0.32) {
    district = "uptown";
  } else if (sdf > -245) {
    district = "coastal_suburb";
  } else {
    district = "midtown";
  }

  return { downtownStrength, uptownStrength, combinedHeightFactor, district };
}

interface RoadSpatialSample {
  routeId: string;
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  tx: number;
  tz: number;
  isElevated: boolean;
  isAtGradeAvenue: boolean;
}

const AVENUE_ROUTE_IDS = new Set([
  "AV-01",
  "AV-02",
  "AV-03A",
  "AV-03B",
  "AV-04A",
  "AV-04B",
  "AV-05A",
  "AV-05B",
  "AV-06",
  "AV-07",
]);

function buildRoadSpatialSamples(): {
  samples: RoadSpatialSample[];
  sampledMap: Map<string, { width: number; frames: SampledRoadFrame[] }>;
  billboardPoints: { x: number; z: number }[];
} {
  const samples: RoadSpatialSample[] = [];
  const sampledMap = new Map<string, { width: number; frames: SampledRoadFrame[] }>();

  for (const route of ROAD_ROUTES) {
    evaluateRoadPoint(route, 0);
    const frames = sampleRoadFrames(route);
    sampledMap.set(route.id, { width: route.width, frames });
    const halfW = route.width * 0.5;
    const isAv = AVENUE_ROUTE_IDS.has(route.id);
    for (const f of frames) {
      samples.push({
        routeId: route.id,
        x: f.pos.x,
        y: f.pos.y,
        z: f.pos.z,
        halfWidth: halfW,
        tx: f.tangent.x,
        tz: f.tangent.z,
        isElevated: f.pos.y > 4.5,
        isAtGradeAvenue: isAv && f.pos.y <= 1.2 && f.pos.y >= -0.5,
      });
    }
  }

  const billboardPoints: { x: number; z: number }[] = [];
  for (const bs of BILLBOARD_EXCLUSION_SPECS) {
    const entry = sampledMap.get(bs.routeId);
    if (!entry) continue;
    const f = sampleFrameAtT(entry.frames, bs.t);
    const lat = bs.side * (entry.width * 0.5 + bs.extraOffset);
    billboardPoints.push({
      x: f.pos.x + f.right.x * lat,
      z: f.pos.z + f.right.z * lat,
    });
  }

  return { samples, sampledMap, billboardPoints };
}

/**
 * Returns 9 oriented footprint test points (center + 4 corners + 4 edge midpoints) using Three.js `makeRotationY` basis.
 */
function sampleFootprintPoints(
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  yawRad: number,
): [number, number][] {
  const ax = yawToWorldAxes(yawRad);
  const wx = ax.xX * halfW;
  const wz = ax.xZ * halfW;
  const dx = ax.zX * halfD;
  const dz = ax.zZ * halfD;
  return [
    [x, z],
    [x + wx + dx, z + wz + dz],
    [x - wx + dx, z - wz + dz],
    [x + wx - dx, z + wz - dz],
    [x - wx - dx, z - wz - dz],
    [x + wx, z + wz],
    [x - wx, z - wz],
    [x + dx, z + dz],
    [x - dx, z - dz],
  ];
}

/**
 * Builds the comprehensive highway, expressway & arterial directional + distance signboard placements:
 * - 6 Full-span steel truss overhead gantries (`EX-01`, `EX-02`, `EX-03`, `EX-05`, `EX-06`, `AV-01`)
 * - 18 MUTCD-standard roadside destination/distance (km) & blue service boards along all expressways,
 *   highways, mountain approaches & major avenues!
 */
function buildHighwaySignPlacements(
  sampledMap: Map<string, { width: number; frames: SampledRoadFrame[] }>,
): HighwaySignPlacement[] {
  const signs: HighwaySignPlacement[] = [];

  const gantrySpecs: { routeId: string; t: number; boardIndex: number }[] = [
    { routeId: "EX-02", t: 0.42, boardIndex: 0 }, // Hero Aurora Viaduct overhead gantry
    { routeId: "EX-01", t: 0.54, boardIndex: 0 }, // South City Expressway approach gantry
    { routeId: "EX-03", t: 0.58, boardIndex: 1 }, // North Basin Expressway -> Uptown / North Valley / Tunnel
    { routeId: "EX-05", t: 0.48, boardIndex: 2 }, // West Orbital -> Westbend Beach / Airport Zone / Downtown
    { routeId: "EX-06", t: 0.52, boardIndex: 1 }, // North Horizon Orbital -> North Valley / Uptown / Stadium
    { routeId: "AV-01", t: 0.34, boardIndex: 0 }, // Crescent Central Ave directional gantry
  ];

  let gantryIdx = 1;
  for (const gs of gantrySpecs) {
    const entry = sampledMap.get(gs.routeId);
    if (!entry) continue;
    const f = sampleFrameAtT(entry.frames, gs.t);
    signs.push({
      id: `GANTRY-${String(gantryIdx++).padStart(2, "0")}`,
      kind: "gantry",
      routeId: gs.routeId,
      t: gs.t,
      x: Number(f.pos.x.toFixed(2)),
      y: Number(f.pos.y.toFixed(2)),
      z: Number(f.pos.z.toFixed(2)),
      faceX: -f.tangent.x,
      faceZ: -f.tangent.z,
      roadWidth: entry.width,
      boardIndex: gs.boardIndex,
    });
  }

  // Roadside Destination, Direction & Distance Signboards (km / m + Blue Mall/Service Boards!)
  // Placed cleanly outside road shoulder/footpath on the right-hand shoulder facing oncoming traffic!
  const roadsideSpecs: {
    routeId: string;
    t: number;
    side: -1 | 1;
    boardIndex: number;
    faceReverse: boolean;
  }[] = [
    { routeId: "EX-01", t: 0.28, side: 1, boardIndex: 0, faceReverse: true },   // South Approach -> Downtown/Uptown km
    { routeId: "EX-01", t: 0.78, side: -1, boardIndex: 2, faceReverse: false }, // Southbound -> East Plaza / Stadium km
    { routeId: "EX-02", t: 0.22, side: 1, boardIndex: 3, faceReverse: true },   // Viaduct ramp climb -> Blue Services / Mall
    { routeId: "EX-03", t: 0.32, side: 1, boardIndex: 0, faceReverse: true },   // North Expressway -> Downtown / North Valley km
    { routeId: "EX-03", t: 0.78, side: -1, boardIndex: 1, faceReverse: false }, // Northbound -> Westbend / Airport km
    { routeId: "EX-05", t: 0.26, side: 1, boardIndex: 1, faceReverse: true },   // West Orbital -> Airport / Westbend Beach km
    { routeId: "EX-05", t: 0.72, side: -1, boardIndex: 3, faceReverse: false }, // West Orbital -> Uptown Galleria Mall services
    { routeId: "EX-06", t: 0.30, side: 1, boardIndex: 2, faceReverse: true },   // North Orbital -> East Plaza / Tunnel / Stadium km
    { routeId: "EX-06", t: 0.74, side: -1, boardIndex: 0, faceReverse: false }, // North Orbital -> Downtown / Uptown km
    { routeId: "EX-07", t: 0.32, side: 1, boardIndex: 2, faceReverse: true },   // East Orbital -> Stadium Bay / East Plaza km
    { routeId: "EX-07", t: 0.70, side: -1, boardIndex: 3, faceReverse: false }, // East Orbital -> Mall / Dining / Fuel services
    { routeId: "AV-01", t: 0.20, side: 1, boardIndex: 2, faceReverse: true },   // Crescent Central Ave -> East Plaza / Tunnel km
    { routeId: "AV-01", t: 0.62, side: -1, boardIndex: 1, faceReverse: false }, // Crescent Central Ave -> Westbend / Airport km
    { routeId: "AV-02", t: 0.44, side: 1, boardIndex: 0, faceReverse: true },   // Meridian Blvd -> Uptown / North Valley km
    { routeId: "AV-03A", t: 0.48, side: 1, boardIndex: 1, faceReverse: true },  // Westbend Pkwy -> Beach / Airport km
    { routeId: "AV-04A", t: 0.30, side: -1, boardIndex: 3, faceReverse: false },// Southbay Collector -> Galleria Mall & Services
    { routeId: "AV-05A", t: 0.52, side: 1, boardIndex: 2, faceReverse: true },  // Harborview East Ring -> Stadium / Tunnel km
    { routeId: "MT-01", t: 0.16, side: 1, boardIndex: 2, faceReverse: true },   // Serpentine Tunnel approach distance board!
  ];

  let rsIdx = 1;
  for (const rs of roadsideSpecs) {
    const entry = sampledMap.get(rs.routeId);
    if (!entry) continue;
    const f = sampleFrameAtT(entry.frames, rs.t);
    if (f.pos.y > 4.2 || f.pos.y < -0.5) continue;
    const isAv = AVENUE_ROUTE_IDS.has(rs.routeId);
    const latOffset = entry.width * 0.5 + (isAv ? 4.35 : 3.25);
    const sx = f.pos.x + f.right.x * (rs.side * latOffset);
    const sz = f.pos.z + f.right.z * (rs.side * latOffset);
    const sgn = rs.faceReverse ? -1 : 1;
    // Slight 12-degree ergonomic angle toward approaching drivers!
    const faceX = f.tangent.x * sgn * 0.98 - f.right.x * rs.side * 0.20;
    const faceZ = f.tangent.z * sgn * 0.98 - f.right.z * rs.side * 0.20;
    const fl = Math.hypot(faceX, faceZ) || 1;

    signs.push({
      id: `RSIGN-${String(rsIdx++).padStart(2, "0")}`,
      kind: "roadside_distance",
      routeId: rs.routeId,
      t: rs.t,
      x: Number(sx.toFixed(2)),
      y: Number(Math.max(0.0, f.pos.y).toFixed(2)),
      z: Number(sz.toFixed(2)),
      faceX: faceX / fl,
      faceZ: faceZ / fl,
      roadWidth: entry.width,
      boardIndex: rs.boardIndex,
    });
  }

  return signs;
}

let cachedCityPlan: IslandCityPlan | null = null;

/**
 * Master IRL Island Metropolis Planner:
 * 1. PASS 1: Landmark Shopping Malls (full-block commercial compounds with parking forecourts & IN/OUT driveways!)
 * 2. PASS 2: Dedicated Neighborhood Parks & Children's Playgrounds across residential districts (Uptown, Midtown, Suburbs!)
 * 3. PASS 3: Dense Urban Super-Blocks with IRL apartment compound setbacks, perimeter walls, wrap-around footpaths,
 *            and street-facing gated entrances/exits (Downtown CBD -> Uptown -> Midtown -> Coastal Suburbs gradient!)
 * 4. PASS 4: Organic Street-Fronting Curved-Avenue Infill facing straight onto the curving primary boulevards!
 * 5. PASS 5: Connected Secondary Neighborhood Street Network (2-lane asphalt + sidewalks + crosswalk intersections +
 *            clean flush T-junction tie-ins into every ground-level city avenue!)
 * 6. PASS 6: Comprehensive MUTCD Highway, Expressway & Arterial Directional + Distance Signboards!
 */
export function generateIslandCityPlan(): IslandCityPlan {
  if (cachedCityPlan) return cachedCityPlan;

  const { samples: roadSamples, sampledMap, billboardPoints } = buildRoadSpatialSamples();
  const highwaySigns = buildHighwaySignPlacements(sampledMap);

  const CELL = 36;
  const roadGrid = new Map<string, RoadSpatialSample[]>();
  const keyOf = (cx: number, cz: number) => `${cx},${cz}`;

  for (const s of roadSamples) {
    const cx = Math.floor(s.x / CELL);
    const cz = Math.floor(s.z / CELL);
    const k = keyOf(cx, cz);
    let bucket = roadGrid.get(k);
    if (!bucket) {
      bucket = [];
      roadGrid.set(k, bucket);
    }
    bucket.push(s);
  }

  /**
   * Exact oriented box clearance against beaches, reserved Airport/Stadium zones, mountains,
   * sunken underpass trench, roundabouts, billboards, camera lenses, and ALL primary roads + footpaths!
   */
  const isFootprintClearOfEnvironment = (
    x: number,
    z: number,
    width: number,
    depth: number,
    yawRad: number,
    extraRoadMargin = 0.0,
  ): boolean => {
    const halfW = width * 0.5;
    const halfD = depth * 0.5;
    const boundR = Math.hypot(halfW, halfD);

    if (islandCoastSdf(x, z) > -(83.0 + Math.min(halfW, halfD))) return false;
    if (isInReservedExpansionZone(x, z, boundR + 8.0)) return false;

    const pts = sampleFootprintPoints(x, z, halfW, halfD, yawRad);

    for (const [px, pz] of pts) {
      if (islandCoastSdf(px, pz) > -82.0) return false;
      if (isInReservedExpansionZone(px, pz, 8.0)) return false;
      if (carvedMountainHeightAt(px, pz) > 1.30) return false;
      if (underpassTrenchSignedDist(px, pz) < 9.5) return false;
    }

    for (const node of ROAD_NODES) {
      const clearR = node.plazaRadius + (node.kind === "crossroads4" ? 13.5 : 11.5);
      if (Math.hypot(x - node.x, z - node.z) < clearR + boundR * 0.88) {
        for (const [px, pz] of pts) {
          if (Math.hypot(px - node.x, pz - node.z) < clearR) return false;
        }
      }
    }

    for (const bp of billboardPoints) {
      for (const [px, pz] of pts) {
        if (Math.hypot(px - bp.x, pz - bp.z) < 13.0) return false;
      }
    }

    // Keep roadside distance signs cleanly unobstructed!
    for (const hs of highwaySigns) {
      if (hs.kind !== "roadside_distance") continue;
      for (const [px, pz] of pts) {
        if (Math.hypot(px - hs.x, pz - hs.z) < 6.5) return false;
      }
    }

    for (const cam of CAMERA_CLEAR_ZONES) {
      if (Math.hypot(x - cam.x, z - cam.z) < cam.r + boundR * 0.65) return false;
    }

    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const radCells = Math.ceil((boundR + 28) / CELL);
    const ax = yawToWorldAxes(yawRad);

    for (let gx = cx - radCells; gx <= cx + radCells; gx++) {
      for (let gz = cz - radCells; gz <= cz + radCells; gz++) {
        const bucket = roadGrid.get(keyOf(gx, gz));
        if (!bucket) continue;
        for (const s of bucket) {
          // Compound outer wall sits cleanly behind the 3.45m footpath (+0.95m curb clearance = 4.4m from asphalt edge);
          // Elevated viaducts keep 5.5m lateral clearance from piers/shadows.
          const margin = s.halfWidth + (s.isElevated ? 5.8 : 4.4) + extraRoadMargin;
          const quickLim = margin + boundR;
          const dx = s.x - x;
          const dz = s.z - z;
          if (dx * dx + dz * dz >= quickLim * quickLim) continue;

          const localX = dx * ax.xX + dz * ax.xZ;
          const localZ = dx * ax.zX + dz * ax.zZ;
          const clampX = Math.max(-halfW, Math.min(halfW, localX));
          const clampZ = Math.max(-halfD, Math.min(halfD, localZ));
          const distSq = (localX - clampX) ** 2 + (localZ - clampZ) ** 2;
          if (distSq < margin * margin) {
            return false;
          }
        }
      }
    }

    return true;
  };

  const placed: PlannedBuilding[] = [];
  const parks: PlannedPark[] = [];
  const bldgGrid = new Map<string, PlannedBuilding[]>();
  const registerBuilding = (b: PlannedBuilding) => {
    placed.push(b);
    const cx = Math.floor(b.x / CELL);
    const cz = Math.floor(b.z / CELL);
    const k = keyOf(cx, cz);
    let bucket = bldgGrid.get(k);
    if (!bucket) {
      bucket = [];
      bldgGrid.set(k, bucket);
    }
    bucket.push(b);
  };

  const hasClearanceFromPlacedAndParks = (
    cand: PlannedBuilding,
    enforceCorridorForCrossBlock: boolean,
  ): boolean => {
    // Check against all placed parks first
    for (const pk of parks) {
      const gap = orientedBoxEdgeGap(
        { x: cand.x, z: cand.z, width: cand.lotWidth, depth: cand.lotDepth, yawRad: cand.yawRad },
        { x: pk.x, z: pk.z, width: pk.width, depth: pk.depth, yawRad: pk.yawRad },
      );
      if (gap < 11.5) return false;
    }

    const cx = Math.floor(cand.x / CELL);
    const cz = Math.floor(cand.z / CELL);
    const rad = Math.ceil((Math.hypot(cand.lotWidth, cand.lotDepth) * 0.5 + 42) / CELL);
    for (let gx = cx - rad; gx <= cx + rad; gx++) {
      for (let gz = cz - rad; gz <= cz + rad; gz++) {
        const bucket = bldgGrid.get(keyOf(gx, gz));
        if (!bucket) continue;
        for (const other of bucket) {
          const sameBlock =
            !cand.isCurveInfill &&
            !other.isCurveInfill &&
            other.blockCol === cand.blockCol &&
            other.blockRow === cand.blockRow;

          // 1. Compound outer-wall clearance (ZERO overlapping walls, crisp alleyways & 12m+ street corridors!)
          const wallGap = orientedCompoundWallGap(cand, other);
          let minWallGap: number;
          if (cand.archetype === "mall" || other.archetype === "mall") {
            minWallGap = 12.2;
          } else if (enforceCorridorForCrossBlock && !sameBlock && !other.isCurveInfill) {
            minWallGap = 12.2; // Fits 7.6m street + 2x2.2m sidewalks + verges cleanly!
          } else if (sameBlock) {
            minWallGap = 3.2; // Crisp paved internal pedestrian alleyway between compound walls
          } else {
            minWallGap = 2.6;
          }
          if (wallGap < minWallGap) return false;

          // 2. Building-to-building architectural wall clearance
          const bldgGap = orientedBuildingEdgeGap(cand, other);
          if (bldgGap < ALLEYWAY_GAP_MIN) return false;
          if (enforceCorridorForCrossBlock && !sameBlock && !other.isCurveInfill) {
            if (bldgGap < FUTURE_ROAD_CORRIDOR_WIDTH - 2.0) return false;
          }
        }
      }
    }
    return true;
  };

  // Grid directional yaw angles (local +Z facing exact outward street direction!)
  const yawGridPosZ = -GRID_ANGLE; // South street
  const yawGridNegZ = -GRID_ANGLE + Math.PI; // North street
  const yawGridPosX = -GRID_ANGLE + Math.PI * 0.5; // East street
  const yawGridNegX = -GRID_ANGLE - Math.PI * 0.5; // West street

  const occupiedFullBlocks = new Set<string>();
  const activeSuperblocks = new Set<string>();
  let bldgCounter = 1;
  let parkCounter = 1;

  // =========================================================================
  // PASS 1: LARGE LANDMARK SHOPPING MALLS & COMMERCIAL GALLERIAS
  //         Each mall occupies a full super-block with grand entry plaza, parking & IN/OUT driveways!
  // =========================================================================
  const mallBlockAnchors: { bCol: number; bRow: number; w: number; d: number; h: number; pal: number }[] = [
    { bCol: -4, bRow: 2, w: 46, d: 34, h: 17.5, pal: 1 },
    { bCol: 3, bRow: 4, w: 48, d: 34, h: 18.5, pal: 6 },
    { bCol: -6, bRow: -4, w: 46, d: 34, h: 19.0, pal: 0 },
    { bCol: -2, bRow: -7, w: 48, d: 34, h: 20.0, pal: 2 },
    { bCol: 5, bRow: 1, w: 46, d: 34, h: 18.0, pal: 3 },
    { bCol: 5, bRow: -7, w: 44, d: 32, h: 17.0, pal: 7 },
    { bCol: -7, bRow: 4, w: 44, d: 32, h: 16.5, pal: 5 },
    { bCol: 1, bRow: -9, w: 46, d: 32, h: 17.5, pal: 1 },
  ];

  for (const ma of mallBlockAnchors) {
    const searchOffsets: [number, number][] = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
    ];
    for (const [dc, dr] of searchOffsets) {
      const bc = ma.bCol + dc;
      const br = ma.bRow + dr;
      const bKey = `${bc},${br}`;
      if (occupiedFullBlocks.has(bKey)) continue;

      const { x: wx, z: wz } = gridLocalToWorld(bc * SUPERBLOCK_W, br * SUPERBLOCK_D);
      const grad = evaluateCityHeightGradient(wx, wz);
      const yawRad = Math.abs(bc + br) % 2 === 0 ? yawGridPosZ : yawGridNegZ;

      const cand: PlannedBuilding = {
        id: `MALL-${String(bldgCounter).padStart(3, "0")}`,
        x: Number(wx.toFixed(2)),
        y: 0,
        z: Number(wz.toFixed(2)),
        width: ma.w,
        depth: ma.d,
        lotWidth: FULL_BLOCK_W,
        lotDepth: FULL_BLOCK_D,
        buildingOffsetZ: -6.2, // Pushes mall slightly back so front parking forecourt & IN/OUT loop is 16m deep!
        height: ma.h,
        yawRad,
        archetype: "mall",
        district: grad.district,
        paletteIdx: ma.pal,
        hasCompoundWall: true,
        hasParkingForecourt: true,
        blockCol: bc,
        blockRow: br,
        isCurveInfill: false,
        seed: bc * 157.3 + br * 293.1 + 5.7,
      };

      if (
        isFootprintClearOfEnvironment(cand.x, cand.z, cand.lotWidth, cand.lotDepth, cand.yawRad) &&
        hasClearanceFromPlacedAndParks(cand, true)
      ) {
        registerBuilding(cand);
        occupiedFullBlocks.add(bKey);
        activeSuperblocks.add(bKey);
        bldgCounter++;
        break;
      }
    }
  }

  // =========================================================================
  // PASS 2: DEDICATED NEIGHBORHOOD PARKS & CHILDREN'S PLAYGROUNDS IN HOUSING AREAS!
  //         Woven evenly throughout Uptown, Midtown & Coastal Suburbs so every residential area has
  //         parks, swings, slides, sports courts, gazebos, walking trails & shade trees!
  // =========================================================================
  const parkCoords: [number, number][] = [];
  for (let bCol = -15; bCol <= 15; bCol++) {
    for (let bRow = -13; bRow <= 13; bRow++) {
      const bKey = `${bCol},${bRow}`;
      if (occupiedFullBlocks.has(bKey)) continue;

      // Distribute parks cleanly on a spacious staggered residential rhythm (never two parks side-by-side!)
      const hPark = detHash(bCol * 89.3 + bRow * 173.7 + 41.2);
      if (hPark < 0.855) continue;

      // Enforce at least 2 super-blocks between parks so neighborhoods feel balanced & natural
      let tooCloseToPark = false;
      for (const [pc, pr] of parkCoords) {
        if (Math.abs(bCol - pc) <= 2 && Math.abs(bRow - pr) <= 2) {
          tooCloseToPark = true;
          break;
        }
      }
      if (tooCloseToPark) continue;

      const { x: wx, z: wz } = gridLocalToWorld(bCol * SUPERBLOCK_W, bRow * SUPERBLOCK_D);
      const { district } = evaluateCityHeightGradient(wx, wz);

      // Place parks specifically in residential / mixed housing districts (Uptown, Midtown, Coastal Suburbs, Downtown Ring)
      if (district === "downtown_core") continue;

      if (!isFootprintClearOfEnvironment(wx, wz, FULL_BLOCK_W, FULL_BLOCK_D, yawGridPosZ)) {
        continue;
      }

      parks.push({
        id: `PARK-${String(parkCounter++).padStart(2, "0")}`,
        x: Number(wx.toFixed(2)),
        y: 0,
        z: Number(wz.toFixed(2)),
        width: FULL_BLOCK_W,
        depth: FULL_BLOCK_D,
        yawRad: yawGridPosZ,
        district,
        blockCol: bCol,
        blockRow: bRow,
        hasPlayground: true,
        hasSportsCourt: detHash(bCol * 31.1 + bRow * 47.9) > 0.25,
        seed: bCol * 199.1 + bRow * 307.3 + 11.9,
      });
      parkCoords.push([bCol, bRow]);
      occupiedFullBlocks.add(bKey);
      activeSuperblocks.add(bKey);
    }
  }

  // =========================================================================
  // PASS 3: STRUCTURED URBAN SUPER-BLOCKS WITH IRL COMPOUND LOTS, WALLS, FOOTPATHS & GATED ENTRANCES!
  //         Every building sits inside its own 28.0m x 26.6m parcel facing DIRECTLY onto its neighborhood street!
  // =========================================================================
  for (let bCol = -16; bCol <= 16; bCol++) {
    for (let bRow = -14; bRow <= 14; bRow++) {
      const bKey = `${bCol},${bRow}`;
      if (occupiedFullBlocks.has(bKey)) continue;

      const blockCenterLocalX = bCol * SUPERBLOCK_W;
      const blockCenterLocalZ = bRow * SUPERBLOCK_D;
      let placedInBlock = 0;

      for (let subX = 0; subX < 2; subX++) {
        for (let subZ = 0; subZ < 2; subZ++) {
          const lotSeed = bCol * 313.7 + bRow * 191.3 + subX * 37.9 + subZ * 61.1 + 7.5;
          const h1 = detHash(lotSeed);
          const h2 = detHash(lotSeed + 11.3);
          const h3 = detHash(lotSeed + 23.7);
          const h4 = detHash(lotSeed + 41.9);

          // Exact parcel placement: leaves 4.4m paved interior alleyway & 13.2m street corridor!
          const lx = blockCenterLocalX + (subX === 0 ? -16.2 : 16.2);
          const lz = blockCenterLocalZ + (subZ === 0 ? -15.4 : 15.4);
          const { x: wx, z: wz } = gridLocalToWorld(lx, lz);

          if (islandCoastSdf(wx, wz) > -92.0) continue;
          if (isInReservedExpansionZone(wx, wz, 16.0)) continue;

          const { downtownStrength, uptownStrength, combinedHeightFactor, district } =
            evaluateCityHeightGradient(wx, wz);

          // Orient building front (+Z local) DIRECTLY outward toward one of the two bounding neighborhood streets!
          const faceEW = h1 > 0.5;
          let yawRad: number;
          let lotW = COMPOUND_LOT_W;
          let lotD = COMPOUND_LOT_D;
          if (faceEW) {
            yawRad = subX === 0 ? yawGridNegX : yawGridPosX;
            // Swapped local X/Z when rotated 90 deg so lot aligns flush with grid corridor & interior alley!
            lotW = COMPOUND_LOT_D;
            lotD = COMPOUND_LOT_W;
          } else {
            yawRad = subZ === 0 ? yawGridNegZ : yawGridPosZ;
          }

          let archetype: BuildingArchetype;
          let width: number;
          let depth: number;
          let height: number;
          let paletteIdx: number;
          let hasCompoundWall = true;
          let hasParkingForecourt = true;

          if (district === "downtown_core") {
            hasCompoundWall = false; // Downtown skyscrapers use granite civic plazas & bollards instead of residential walls
            if (h3 > 0.42 && downtownStrength > 0.62) {
              archetype = "supertall";
              width = 17.5 + h1 * 3.0;
              depth = 16.0 + h2 * 2.8;
              height = 70.0 + downtownStrength * 44.0 + h4 * 26.0;
              paletteIdx = h2 > 0.5 ? 2 : 0;
            } else if (h3 > 0.14) {
              archetype = "tower";
              width = 16.8 + h1 * 3.2;
              depth = 15.2 + h2 * 2.8;
              height = 40.0 + downtownStrength * 34.0 + h4 * 18.0;
              paletteIdx = [0, 2, 3, 6][Math.floor(h2 * 4) % 4];
            } else {
              archetype = "midrise";
              width = 16.5 + h1 * 3.0;
              depth = 14.8 + h2 * 2.6;
              height = 22.0 + h4 * 16.0;
              paletteIdx = [0, 2, 4, 3][Math.floor(h2 * 4) % 4];
            }
          } else if (district === "downtown_ring") {
            if (h3 > 0.54) {
              archetype = "tower";
              hasCompoundWall = false;
              width = 16.5 + h1 * 3.2;
              depth = 14.8 + h2 * 2.8;
              height = 28.0 + combinedHeightFactor * 36.0 + h4 * 14.0;
              paletteIdx = [0, 2, 3, 4][Math.floor(h2 * 4) % 4];
            } else if (h3 > 0.18) {
              archetype = "midrise";
              width = 16.0 + h1 * 3.2;
              depth = 14.2 + h2 * 2.6;
              height = 17.0 + combinedHeightFactor * 20.0 + h4 * 9.0;
              paletteIdx = [0, 1, 3, 4][Math.floor(h2 * 4) % 4];
            } else {
              archetype = "mixed_use";
              hasCompoundWall = false; // Ground-floor retail storefronts open straight onto sidewalk!
              width = 16.2 + h1 * 3.2;
              depth = 14.0 + h2 * 2.8;
              height = 12.5 + h4 * 8.5;
              paletteIdx = [1, 3, 4, 7][Math.floor(h2 * 4) % 4];
            }
          } else if (district === "uptown") {
            if (h3 > 0.42) {
              archetype = "uptown_residence";
              width = 16.2 + h1 * 3.2;
              depth = 14.2 + h2 * 2.8;
              height = 24.0 + uptownStrength * 34.0 + h4 * 14.0;
              paletteIdx = [1, 3, 4, 7][Math.floor(h2 * 4) % 4];
            } else if (h3 > 0.15) {
              archetype = "midrise";
              width = 15.8 + h1 * 3.2;
              depth = 13.8 + h2 * 2.6;
              height = 15.0 + uptownStrength * 16.0 + h4 * 8.0;
              paletteIdx = [1, 4, 5, 7][Math.floor(h2 * 4) % 4];
            } else {
              archetype = "mixed_use";
              hasCompoundWall = false;
              width = 15.5 + h1 * 3.0;
              depth = 13.6 + h2 * 2.6;
              height = 11.0 + h4 * 7.0;
              paletteIdx = [1, 3, 5, 7][Math.floor(h2 * 4) % 4];
            }
          } else if (district === "midtown") {
            if (h3 > 0.74) {
              archetype = "uptown_residence";
              width = 15.5 + h1 * 3.2;
              depth = 13.8 + h2 * 2.6;
              height = 19.0 + combinedHeightFactor * 22.0 + h4 * 8.0;
              paletteIdx = [0, 1, 3, 4][Math.floor(h2 * 4) % 4];
            } else if (h3 > 0.30) {
              archetype = "midrise";
              width = 15.2 + h1 * 3.2;
              depth = 13.5 + h2 * 2.6;
              height = 12.5 + combinedHeightFactor * 14.0 + h4 * 6.5;
              paletteIdx = [0, 1, 3, 4, 5, 7][Math.floor(h2 * 6) % 6];
            } else if (h3 > 0.12) {
              archetype = "mixed_use";
              hasCompoundWall = false;
              width = 14.8 + h1 * 3.0;
              depth = 13.0 + h2 * 2.4;
              height = 9.5 + h4 * 5.8;
              paletteIdx = [1, 3, 4, 5, 7][Math.floor(h2 * 5) % 5];
            } else {
              archetype = "villa";
              hasParkingForecourt = false;
              width = 13.0 + h1 * 3.0;
              depth = 11.8 + h2 * 2.6;
              height = 6.8 + h4 * 3.6;
              paletteIdx = [1, 5, 6, 7][Math.floor(h2 * 4) % 4];
            }
          } else {
            if (h3 > 0.54) {
              archetype = "coastal_condo";
              width = 15.4 + h1 * 3.2;
              depth = 13.2 + h2 * 2.6;
              height = 10.0 + combinedHeightFactor * 10.0 + h4 * 6.5;
              paletteIdx = [1, 6, 5, 0][Math.floor(h2 * 4) % 4];
            } else if (h3 > 0.18) {
              archetype = "villa";
              hasParkingForecourt = false;
              width = 12.5 + h1 * 3.2;
              depth = 11.2 + h2 * 2.8;
              height = 6.2 + h4 * 3.8;
              paletteIdx = [1, 5, 6, 7][Math.floor(h2 * 4) % 4];
            } else {
              archetype = "mixed_use";
              hasCompoundWall = false;
              width = 14.2 + h1 * 3.0;
              depth = 12.5 + h2 * 2.5;
              height = 8.8 + h4 * 4.8;
              paletteIdx = [1, 3, 6, 7][Math.floor(h2 * 4) % 4];
            }
          }

          // Reserve real IRL setback inside every compound lot:
          // >= 3.2m side/rear walkway + garden AND >= 5.0m front gated driveway/entrance courtyard!
          width = Math.min(width, lotW - 6.4);
          depth = Math.min(depth, lotD - 8.4);
          const rearShift = -(lotD - depth) * 0.18;

          if (wx > -115 && wx < 165 && wz > -180 && wz < -75 && height > 38) {
            height = 20.0 + h4 * 16.0;
          }

          if (!isFootprintClearOfEnvironment(wx, wz, lotW, lotD, yawRad)) continue;

          const candidate: PlannedBuilding = {
            id: `BLDG-${String(bldgCounter).padStart(3, "0")}`,
            x: Number(wx.toFixed(2)),
            y: 0.0,
            z: Number(wz.toFixed(2)),
            width: Number(width.toFixed(2)),
            depth: Number(depth.toFixed(2)),
            lotWidth: Number(lotW.toFixed(2)),
            lotDepth: Number(lotD.toFixed(2)),
            buildingOffsetZ: Number(rearShift.toFixed(2)),
            height: Number(height.toFixed(2)),
            yawRad,
            archetype,
            district,
            paletteIdx,
            hasCompoundWall,
            hasParkingForecourt,
            blockCol: bCol,
            blockRow: bRow,
            isCurveInfill: false,
            seed: lotSeed,
          };

          if (!hasClearanceFromPlacedAndParks(candidate, true)) continue;

          registerBuilding(candidate);
          bldgCounter++;
          placedInBlock++;
        }
      }

      if (placedInBlock > 0) {
        activeSuperblocks.add(bKey);
      }
    }
  }

  // =========================================================================
  // PASS 4: ORGANIC STREET-FRONTING CURVED-AVENUE COMPOUND INFILL!
  //         Every curved-road building sits inside its own compound wall + footpath, with its front gate
  //         & entrance/exit driveway facing STRAIGHT onto the curving primary avenue!
  // =========================================================================
  const infillRouteIds = new Set([
    "AV-01",
    "AV-02",
    "AV-03A",
    "AV-03B",
    "AV-04A",
    "AV-04B",
    "AV-05A",
    "AV-05B",
    "AV-06",
    "AV-07",
    "EX-01",
    "EX-03",
    "EX-05",
    "EX-05B",
    "EX-06",
    "EX-07",
    "CR-01",
    "CR-02",
    "CR-03",
    "CR-04",
    "CR-05",
    "CR-06",
    "CR-CON-S",
    "CR-CON-W",
    "CR-CON-N",
    "CR-CON-E",
  ]);

  for (const route of ROAD_ROUTES) {
    if (!infillRouteIds.has(route.id)) continue;
    const entry = sampledMap.get(route.id);
    if (!entry) continue;
    const frames = entry.frames;
    const totalLen = frames[frames.length - 1].distance;
    const halfW = route.width * 0.5;

    for (const side of [-1, 1] as const) {
      let slot = 0;
      for (let d = 34; d < totalLen - 34; d += 30.0) {
        slot++;
        // Every 4th slot remains open for secondary neighborhood street T-junctions!
        if (slot % 4 === 0) continue;

        const f = sampleFrameAtT(frames, d / Math.max(totalLen, 1));
        if (f.pos.y > 1.2 || f.pos.y < -0.5) continue;

        const seed = d * 1.73 + side * 83.1 + route.id.charCodeAt(0) * 19.7 + slot * 7.3;
        const h1 = detHash(seed);
        const h2 = detHash(seed + 13.7);
        const h3 = detHash(seed + 29.3);

        const lotW = 22.0 + h1 * 4.5; // along road
        const lotD = 19.5 + h2 * 3.5; // perpendicular to road
        const bWidth = lotW - 6.0;
        const bDepth = lotD - 7.6;

        // Place compound front wall cleanly right behind the avenue's 3.45m footpath (+1.1m verge)!
        const latDist = halfW + 4.65 + lotD * 0.5;
        const wx = f.pos.x + f.right.x * (side * latDist);
        const wz = f.pos.z + f.right.z * (side * latDist);

        // Front (+Z local) faces DIRECTLY TOWARD the avenue (`-side * f.right`)!
        const faceToRoadX = -side * f.right.x;
        const faceToRoadZ = -side * f.right.z;
        const roadYaw = Math.atan2(faceToRoadX, faceToRoadZ);

        const { downtownStrength, uptownStrength, district } = evaluateCityHeightGradient(wx, wz);

        let archetype: BuildingArchetype;
        let height: number;
        let paletteIdx: number;
        let hasCompoundWall = true;

        if (district === "downtown_core" || district === "downtown_ring") {
          archetype = h3 > 0.54 ? "tower" : h3 > 0.24 ? "midrise" : "mixed_use";
          hasCompoundWall = archetype === "midrise";
          height =
            archetype === "tower"
              ? 30.0 + downtownStrength * 38.0 + h2 * 14.0
              : archetype === "midrise"
                ? 16.0 + downtownStrength * 16.0 + h2 * 8.0
                : 11.0 + h2 * 6.5;
          paletteIdx = [0, 2, 3, 4][Math.floor(h1 * 4) % 4];
        } else if (district === "uptown") {
          archetype = h3 > 0.42 ? "uptown_residence" : "mixed_use";
          hasCompoundWall = archetype === "uptown_residence";
          height =
            archetype === "uptown_residence"
              ? 20.0 + uptownStrength * 24.0 + h2 * 10.0
              : 11.0 + h2 * 6.5;
          paletteIdx = [1, 3, 4, 7][Math.floor(h1 * 4) % 4];
        } else if (district === "coastal_suburb") {
          archetype = h3 > 0.48 ? "coastal_condo" : "villa";
          height = archetype === "coastal_condo" ? 10.0 + h2 * 7.0 : 6.4 + h2 * 3.6;
          paletteIdx = [1, 5, 6, 7][Math.floor(h1 * 4) % 4];
        } else {
          archetype = h3 > 0.4 ? "midrise" : "mixed_use";
          hasCompoundWall = archetype === "midrise";
          height = archetype === "midrise" ? 13.0 + h2 * 10.0 : 9.5 + h2 * 5.0;
          paletteIdx = [0, 1, 3, 4, 5, 7][Math.floor(h1 * 6) % 6];
        }

        if (wx > -115 && wx < 165 && wz > -180 && wz < -75 && height > 30) {
          height = 16.0 + h2 * 12.0;
        }

        if (!isFootprintClearOfEnvironment(wx, wz, lotW, lotD, roadYaw)) continue;

        const cand: PlannedBuilding = {
          id: `INFILL-${String(bldgCounter).padStart(3, "0")}`,
          x: Number(wx.toFixed(2)),
          y: 0.0,
          z: Number(wz.toFixed(2)),
          width: Number(bWidth.toFixed(2)),
          depth: Number(bDepth.toFixed(2)),
          lotWidth: Number(lotW.toFixed(2)),
          lotDepth: Number(lotD.toFixed(2)),
          buildingOffsetZ: Number((-(lotD - bDepth) * 0.18).toFixed(2)),
          height: Number(height.toFixed(2)),
          yawRad: roadYaw,
          archetype,
          district,
          paletteIdx,
          hasCompoundWall,
          hasParkingForecourt: archetype !== "villa",
          blockCol: -999,
          blockRow: -999,
          isCurveInfill: true,
          seed,
        };

        if (!hasClearanceFromPlacedAndParks(cand, false)) continue;

        registerBuilding(cand);
        bldgCounter++;
      }
    }
  }

  // =========================================================================
  // PASS 4B: COMPACT URBAN POCKET & TRIANGLE-WEDGE INFILL!
  //          Fills remaining open green wedges inside expressway interchanges, near roundabouts,
  //          and along curved road corridors with boutique townhouses, corner mixed-use & midrises
  //          (strictly excluding the Airport SW plateau & Football Stadium SE peninsula!).
  // =========================================================================
  const pocketStep = 23.0;
  for (let px = -1080; px <= 1120; px += pocketStep) {
    for (let pz = -1140; pz <= 420; pz += pocketStep) {
      const seed = px * 0.713 + pz * 1.371 + 41.9;
      const h1 = detHash(seed);
      const h2 = detHash(seed + 19.1);
      const h3 = detHash(seed + 43.7);
      const wx = px + (h1 - 0.5) * 7.5;
      const wz = pz + (h2 - 0.5) * 7.5;

      if (islandCoastSdf(wx, wz) > -90.0) continue;
      if (isInReservedExpansionZone(wx, wz, 14.0)) continue;
      if (carvedMountainHeightAt(wx, wz) > 1.2) continue;

      const lotW = 16.4 + h1 * 3.6;
      const lotD = 15.2 + h2 * 3.2;
      const bWidth = lotW - 4.8;
      const bDepth = lotD - 5.6;
      const pocketYaw = yawGridPosZ + Math.floor(h3 * 4) * (Math.PI * 0.5);

      if (!isFootprintClearOfEnvironment(wx, wz, lotW, lotD, pocketYaw)) continue;

      const { downtownStrength, uptownStrength, district } = evaluateCityHeightGradient(wx, wz);
      let archetype: BuildingArchetype = "mixed_use";
      let height = 9.5 + h3 * 6.5;
      let paletteIdx = [0, 1, 3, 4, 5, 7][Math.floor(h1 * 6) % 6];
      let hasCompoundWall = true;

      if (district === "downtown_core" || district === "downtown_ring") {
        archetype = h3 > 0.52 ? "midrise" : "mixed_use";
        height = archetype === "midrise" ? 16.0 + downtownStrength * 18.0 + h2 * 8.0 : 11.5 + h2 * 6.0;
        hasCompoundWall = false;
        paletteIdx = [0, 2, 3, 4][Math.floor(h1 * 4) % 4];
      } else if (district === "uptown") {
        archetype = h3 > 0.45 ? "uptown_residence" : "mixed_use";
        height = archetype === "uptown_residence" ? 15.0 + uptownStrength * 14.0 + h2 * 6.0 : 10.5 + h2 * 5.0;
        paletteIdx = [1, 3, 4, 7][Math.floor(h1 * 4) % 4];
      } else if (district === "coastal_suburb") {
        archetype = h3 > 0.48 ? "coastal_condo" : "villa";
        height = archetype === "coastal_condo" ? 9.5 + h2 * 5.5 : 6.4 + h2 * 3.2;
        paletteIdx = [1, 5, 6, 7][Math.floor(h1 * 4) % 4];
      }

      if (wx > -115 && wx < 165 && wz > -180 && wz < -75 && height > 24) {
        height = 13.0 + h2 * 8.0;
      }

      const cand: PlannedBuilding = {
        id: `PKT-${String(bldgCounter).padStart(3, "0")}`,
        x: Number(wx.toFixed(2)),
        y: 0.0,
        z: Number(wz.toFixed(2)),
        width: Number(bWidth.toFixed(2)),
        depth: Number(bDepth.toFixed(2)),
        lotWidth: Number(lotW.toFixed(2)),
        lotDepth: Number(lotD.toFixed(2)),
        buildingOffsetZ: Number((-(lotD - bDepth) * 0.16).toFixed(2)),
        height: Number(height.toFixed(2)),
        yawRad: pocketYaw,
        archetype,
        district,
        paletteIdx,
        hasCompoundWall,
        hasParkingForecourt: false,
        blockCol: -999,
        blockRow: -999,
        isCurveInfill: true,
        seed,
      };

      if (!hasClearanceFromPlacedAndParks(cand, false)) continue;

      registerBuilding(cand);
      bldgCounter++;
    }
  }

  // =========================================================================
  // PASS 5: CONNECTED SECONDARY NEIGHBORHOOD STREET NETWORK & CROSSWALK INTERSECTIONS!
  //         Paves the 15.6m grid corridors serving every active super-block, park & mall,
  //         tying seamlessly into every ground-level City Avenue (AV-*) with flush T-junction aprons!
  // =========================================================================
  const secondaryStreets: SecondaryStreetSegment[] = [];
  const intersectionMap = new Map<string, SecondaryIntersection>();

  const getOrCreateIntersection = (colHalf: number, rowHalf: number): SecondaryIntersection => {
    const k = `${colHalf},${rowHalf}`;
    let inter = intersectionMap.get(k);
    if (!inter) {
      const { x, z } = gridLocalToWorld(colHalf * SUPERBLOCK_W, rowHalf * SUPERBLOCK_D);
      inter = {
        id: `SINT-${colHalf}_${rowHalf}`,
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        yawRad: yawGridPosZ,
        size: SECONDARY_ROAD_WIDTH + 2.4,
        hasPosX: false,
        hasNegX: false,
        hasPosZ: false,
        hasNegZ: false,
      };
      intersectionMap.set(k, inter);
    }
    return inter;
  };

  /**
   * Classifies a candidate point along a secondary street corridor:
   * - "open": valid place to build neighborhood street + sidewalks
   * - "avenue_hit": reached the asphalt edge of a ground-level City Avenue (clean T-junction connection!)
   * - "blocked": beach, mountain, reserved Airport/Stadium zone, roundabout, expressway, or infill compound wall!
   */
  const classifyStreetPoint = (x: number, z: number): "open" | "avenue_hit" | "blocked" => {
    if (islandCoastSdf(x, z) > -80.5) return "blocked";
    if (isInReservedExpansionZone(x, z, 8.0)) return "blocked";
    if (carvedMountainHeightAt(x, z) > 1.15) return "blocked";
    if (underpassTrenchSignedDist(x, z) < 9.5) return "blocked";

    for (const node of ROAD_NODES) {
      const clearR = node.plazaRadius + (node.kind === "crossroads4" ? 10.5 : 8.5);
      if (Math.hypot(x - node.x, z - node.z) < clearR) return "blocked";
    }
    for (const bp of billboardPoints) {
      if (Math.hypot(x - bp.x, z - bp.z) < 9.0) return "blocked";
    }

    // Check against primary roads:
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    let hitAvenue = false;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const bucket = roadGrid.get(keyOf(gx, gz));
        if (!bucket) continue;
        for (const s of bucket) {
          if (s.isElevated) continue; // Secondary street passes cleanly UNDERNEATH elevated viaducts!
          const d = Math.hypot(x - s.x, z - s.z);
          if (s.isAtGradeAvenue) {
            if (d < s.halfWidth - 0.6) return "blocked"; // Never cross into avenue median!
            if (d < s.halfWidth + 1.4) hitAvenue = true; // Reached exact avenue outer asphalt curb!
          } else {
            // At-grade Expressway / Ramp / Mountain Highway: stop safely outside expressway shoulder!
            if (d < s.halfWidth + 6.5) return "blocked";
          }
        }
      }
    }
    if (hitAvenue) return "avenue_hit";

    // Never clip any placed building compound lot!
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const bucket = bldgGrid.get(keyOf(gx, gz));
        if (!bucket) continue;
        for (const b of bucket) {
          const distToLot = pointToOrientedBoxDist(x, z, {
            x: b.x,
            z: b.z,
            width: b.lotWidth,
            depth: b.lotDepth,
            yawRad: b.yawRad,
          });
          if (distToLot < SECONDARY_ROAD_WIDTH * 0.5 + 0.6) {
            return "blocked";
          }
        }
      }
    }

    return "open";
  };

  let segCounter = 1;

  // Trace all active N-S and E-W corridor spans (each span runs between two grid intersections!)
  const traceCorridorEdge = (
    axis: "NS" | "EW",
    fixedIdx: number,
    spanStartIdx: number,
  ) => {
    // Only pave streets that actually border an active super-block (building, mall, or park!)
    let touchesCity = false;
    if (axis === "NS") {
      // Corridor at lx = (fixedIdx + 0.5) * SUPERBLOCK_W, running from row (spanStartIdx - 0.5) to (spanStartIdx + 0.5)
      touchesCity =
        activeSuperblocks.has(`${fixedIdx},${spanStartIdx}`) ||
        activeSuperblocks.has(`${fixedIdx + 1},${spanStartIdx}`);
    } else {
      // Corridor at lz = (fixedIdx + 0.5) * SUPERBLOCK_D, running from col (spanStartIdx - 0.5) to (spanStartIdx + 0.5)
      touchesCity =
        activeSuperblocks.has(`${spanStartIdx},${fixedIdx}`) ||
        activeSuperblocks.has(`${spanStartIdx},${fixedIdx + 1}`);
    }
    if (!touchesCity) return;

    const totalSpanLen = axis === "NS" ? SUPERBLOCK_D : SUPERBLOCK_W;
    const steps = 32;
    const stepLen = totalSpanLen / steps;

    const sampleAt = (u: number) => {
      if (axis === "NS") {
        const lx = (fixedIdx + 0.5) * SUPERBLOCK_W;
        const lz = (spanStartIdx - 0.5 + u) * SUPERBLOCK_D;
        return gridLocalToWorld(lx, lz);
      } else {
        const lx = (spanStartIdx - 0.5 + u) * SUPERBLOCK_W;
        const lz = (fixedIdx + 0.5) * SUPERBLOCK_D;
        return gridLocalToWorld(lx, lz);
      }
    };

    const states: ("open" | "avenue_hit" | "blocked")[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = sampleAt(i / steps);
      states.push(classifyStreetPoint(p.x, p.z));
    }

    // Extract contiguous open runs (including exact avenue_hit tie-ins at run boundaries!)
    let runStart = -1;
    for (let i = 0; i <= steps; i++) {
      const isUsable = states[i] === "open" || states[i] === "avenue_hit";
      if (isUsable && runStart === -1) {
        runStart = i;
      }
      const isLast = i === steps;
      if ((!isUsable || isLast) && runStart !== -1) {
        const runEnd = isUsable ? i : i - 1;
        const runLen = (runEnd - runStart) * stepLen;

        if (runLen >= 16.0) {
          const p0 = sampleAt(runStart / steps);
          const p1 = sampleAt(runEnd / steps);
          const dx = p1.x - p0.x;
          const dz = p1.z - p0.z;
          const len = Math.hypot(dx, dz);
          const tx = dx / Math.max(len, 0.001);
          const tz = dz / Math.max(len, 0.001);

          const startKind: StreetEndpointKind =
            states[runStart] === "avenue_hit"
              ? "avenue_tie"
              : runStart === 0
                ? "intersection"
                : "turnaround";
          const endKind: StreetEndpointKind =
            states[runEnd] === "avenue_hit"
              ? "avenue_tie"
              : runEnd === steps
                ? "intersection"
                : "turnaround";

          secondaryStreets.push({
            id: `ST-${axis}-${String(segCounter++).padStart(3, "0")}`,
            axis,
            gridIndex: fixedIdx,
            startX: Number(p0.x.toFixed(2)),
            startZ: Number(p0.z.toFixed(2)),
            endX: Number(p1.x.toFixed(2)),
            endZ: Number(p1.z.toFixed(2)),
            tx,
            tz,
            rx: -tz,
            rz: tx,
            length: Number(len.toFixed(2)),
            width: SECONDARY_ROAD_WIDTH,
            sidewalkWidth: SECONDARY_SIDEWALK_WIDTH,
            startKind,
            endKind,
          });

          // Register grid intersection connectivity flags at exact half-grid endpoints!
          if (startKind === "intersection") {
            if (axis === "NS") {
              const inter = getOrCreateIntersection(fixedIdx + 0.5, spanStartIdx - 0.5);
              inter.hasPosZ = true;
            } else {
              const inter = getOrCreateIntersection(spanStartIdx - 0.5, fixedIdx + 0.5);
              inter.hasPosX = true;
            }
          }
          if (endKind === "intersection") {
            if (axis === "NS") {
              const inter = getOrCreateIntersection(fixedIdx + 0.5, spanStartIdx + 0.5);
              inter.hasNegZ = true;
            } else {
              const inter = getOrCreateIntersection(spanStartIdx + 0.5, fixedIdx + 0.5);
              inter.hasNegX = true;
            }
          }
        }
        runStart = -1;
      }
    }
  };

  for (let c = -16; c <= 16; c++) {
    for (let r = -14; r <= 14; r++) {
      traceCorridorEdge("NS", c, r);
      traceCorridorEdge("EW", r, c);
    }
  }

  // Only emit intersection pads where >= 2 legs meet (real 2-way corner, 3-way T, or 4-way crossroad!)
  const streetIntersections: SecondaryIntersection[] = [];
  for (const inter of intersectionMap.values()) {
    const deg =
      (inter.hasPosX ? 1 : 0) +
      (inter.hasNegX ? 1 : 0) +
      (inter.hasPosZ ? 1 : 0) +
      (inter.hasNegZ ? 1 : 0);
    if (deg >= 2) {
      streetIntersections.push(inter);
    }
  }

  cachedCityPlan = {
    buildings: placed,
    parks,
    secondaryStreets,
    streetIntersections,
    highwaySigns,
  };
  return cachedCityPlan;
}

/**
 * Backward-compatible accessor returning all planned island buildings.
 */
export function generateIslandBuildingLayout(): PlannedBuilding[] {
  return generateIslandCityPlan().buildings;
}
