import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  ROAD_NODES,
  ROAD_ROUTES,
  evaluateRoadPoint,
  sampleFrameAtT,
  sampleRoadFrames,
  underpassTrenchSignedDist,
} from "../roads/roadNetworkMath";
import type { RoadRouteDef, SampledRoadFrame } from "../roads/roadTypes";
import {
  ISLAND_BILLBOARD_SPECS,
  generateBeachPalmPlacements,
} from "./islandMath";
import {
  generateIslandCityPlan,
  type HighwaySignPlacement,
} from "./islandBuildingsMath";

export interface BuiltIslandPropsGeometries {
  footpathsGeo: THREE.BufferGeometry;
  streetPropsGeo: THREE.BufferGeometry;
  trafficSignalLedGeo: THREE.BufferGeometry;
  highwaySignFaceGeo: THREE.BufferGeometry;
  /** Roadside MUTCD destination, direction & distance signboards (2x2 atlas!) */
  roadsideSignFaceGeo: THREE.BufferGeometry;
  /** 4 separate billboard screen geometries so each billboard displays its own controllable ad! */
  billboardScreenGeos: THREE.BufferGeometry[];
  /** Additional wind-animated roadside planter bushes & flowers */
  roadsideLeafGeo: THREE.BufferGeometry;
  roadsideFlowerGeo: THREE.BufferGeometry;
  /** Beach coconut palm trunks & wind-swaying pinnate fronds */
  palmTrunkGeo: THREE.BufferGeometry;
  palmFrondGeo: THREE.BufferGeometry;
}

const FLUSH_GROUND_Y = 0.16;
const FOOTPATH_TOP_Y = 0.34;
const FOOTPATH_WIDTH = 3.45;

// Ground-level city avenues & collectors where managed footpaths, drainage, manholes & street furniture belong!
const FOOTPATH_ROUTE_IDS = new Set([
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

function detHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function normalizeGeo(raw: THREE.BufferGeometry, keepColor = false): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (keepColor && !g.attributes.color) {
    const count = g.attributes.position.count;
    const arr = new Float32Array(count * 3);
    arr.fill(1);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== "position" && key !== "normal" && key !== "uv" && (!keepColor || key !== "color")) {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function safeMerge(geos: THREE.BufferGeometry[], keepColor = false): THREE.BufferGeometry {
  if (geos.length === 0) {
    const empty = new THREE.BufferGeometry();
    empty.setAttribute("position", new THREE.BufferAttribute(new Float32Array(0), 3));
    empty.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(0), 3));
    empty.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(0), 2));
    if (keepColor) {
      empty.setAttribute("color", new THREE.BufferAttribute(new Float32Array(0), 3));
    }
    return empty;
  }
  const normalized = geos.map((g) => normalizeGeo(g, keepColor));
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error("Failed to merge island props geometries");
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function paintProp(
  geo: THREE.BufferGeometry,
  r: number,
  g: number,
  b: number,
  matCodeUvX: number,
): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  const cols = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = r;
    cols[i * 3 + 1] = g;
    cols[i * 3 + 2] = b;
    uvs[i * 2] = matCodeUvX;
    uvs[i * 2 + 1] = 0.5;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function setConstantUv(geo: THREE.BufferGeometry, ux: number, uy: number): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    uvs[i * 2] = ux;
    uvs[i * 2 + 1] = uy;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Strictly RIGHT-HANDED orthonormal placement matrix (det = +1 — NEVER mirrors text or flips triangle winding!).
 * Given forward +Z unit direction `(faceX, 0, faceZ)`:
 *   Y = (0, 1, 0)
 *   X = cross(Y, Z) = (faceZ, 0, -faceX)  => viewer facing -Z sees +X to their right (upright, unmirrored UVs!).
 */
function makeRoadMatrix(
  x: number,
  y: number,
  z: number,
  faceX: number,
  faceZ: number,
): THREE.Matrix4 {
  const len = Math.hypot(faceX, faceZ) || 1;
  const fzX = faceX / len;
  const fzZ = faceZ / len;
  const rxX = fzZ;
  const rxZ = -fzX;
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(rxX, 0, rxZ),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(fzX, 0, fzZ),
  );
  m.setPosition(x, y, z);
  return m;
}

/**
 * Checks whether a world XZ point sits safely clear of every planned node plaza,
 * underpass trench, and any OTHER road spline (prevents footpaths/benches/hydrants from ever clipping roads!).
 */
function createRoadClearanceTester(
  allRoutes: Map<string, { route: RoadRouteDef; frames: SampledRoadFrame[] }>,
) {
  return (x: number, z: number, ownRouteId: string, extraClearance = 3.8): boolean => {
    // 1. Keep clear of all planned junctions & roundabout bell-mouths (flow cleanly right up to crosswalks!)
    for (const node of ROAD_NODES) {
      if (node.plazaRadius <= 0) continue;
      const clearR = node.plazaRadius + (node.kind === "crossroads4" ? 10.0 : 8.5);
      if (Math.hypot(x - node.x, z - node.z) < clearR) {
        return false;
      }
    }

    // 2. Keep clear of sunken underpass trench
    if (underpassTrenchSignedDist(x, z) < 9.5) {
      return false;
    }

    // 3. Keep clear of all OTHER ground-level roads (elevated viaducts > 5m high pass cleanly overhead!)
    for (const [rid, { route, frames }] of allRoutes.entries()) {
      if (rid === ownRouteId) continue;
      const minClear = route.width * 0.5 + extraClearance;
      const minClearSq = minClear * minClear;
      for (let i = 0; i < frames.length; i += 2) {
        const f = frames[i];
        if (f.pos.y > 5.0 || f.pos.y < -2.0) continue;
        const dx = x - f.pos.x;
        const dz = z - f.pos.z;
        if (dx * dx + dz * dz < minClearSq) {
          return false;
        }
      }
    }

    return true;
  };
}

/**
 * Sweeps a raised interlocking-paver sidewalk slab with beveled curbstone along a contiguous span of road frames.
 */
function buildFootpathRibbon(
  frames: SampledRoadFrame[],
  side: -1 | 1,
  roadHalfWidth: number,
): THREE.BufferGeometry | null {
  if (frames.length < 2) return null;

  const latInner = side * (roadHalfWidth - 0.04);
  const latOuter = side * (roadHalfWidth + FOOTPATH_WIDTH);
  const yBot = -0.08;
  const yTop = FOOTPATH_TOP_Y;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    n: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
  ) => {
    positions.push(...a, ...b, ...c);
    normals.push(...n, ...n, ...n);
    uvs.push(...ua, ...ub, ...uc);
  };

  const pushQuad = (
    p00: [number, number, number],
    p10: [number, number, number],
    p11: [number, number, number],
    p01: [number, number, number],
    n: [number, number, number],
    u00: [number, number],
    u10: [number, number],
    u11: [number, number],
    u01: [number, number],
  ) => {
    pushTri(p00, p10, p11, n, u00, u10, u11);
    pushTri(p00, p11, p01, n, u00, u11, u01);
  };

  for (let i = 0; i < frames.length - 1; i++) {
    const f0 = frames[i];
    const f1 = frames[i + 1];

    const i0Top: [number, number, number] = [
      f0.pos.x + f0.right.x * latInner,
      yTop,
      f0.pos.z + f0.right.z * latInner,
    ];
    const o0Top: [number, number, number] = [
      f0.pos.x + f0.right.x * latOuter,
      yTop,
      f0.pos.z + f0.right.z * latOuter,
    ];
    const i1Top: [number, number, number] = [
      f1.pos.x + f1.right.x * latInner,
      yTop,
      f1.pos.z + f1.right.z * latInner,
    ];
    const o1Top: [number, number, number] = [
      f1.pos.x + f1.right.x * latOuter,
      yTop,
      f1.pos.z + f1.right.z * latOuter,
    ];

    const i0Bot: [number, number, number] = [i0Top[0], yBot, i0Top[2]];
    const o0Bot: [number, number, number] = [o0Top[0], yBot, o0Top[2]];
    const i1Bot: [number, number, number] = [i1Top[0], yBot, i1Top[2]];
    const o1Bot: [number, number, number] = [o1Top[0], yBot, o1Top[2]];

    const d0 = f0.distance;
    const d1 = f1.distance;

    // Top paver deck (u = 0 at curbstone, u = 1 at outer footpath edge)
    if (side > 0) {
      pushQuad(i0Top, i1Top, o1Top, o0Top, [0, 1, 0], [0, d0], [0, d1], [1, d1], [1, d0]);
    } else {
      pushQuad(o0Top, o1Top, i1Top, i0Top, [0, 1, 0], [1, d0], [1, d1], [0, d1], [0, d0]);
    }

    // Inner road-facing vertical granite curb face
    const nIn: [number, number, number] = [-side * f0.right.x, 0, -side * f0.right.z];
    pushQuad(i0Bot, i0Top, i1Top, i1Bot, nIn, [0.06, d0], [0.06, d0], [0.06, d1], [0.06, d1]);

    // Outer grass-facing curb face
    const nOut: [number, number, number] = [side * f0.right.x, 0, side * f0.right.z];
    pushQuad(o0Top, o0Bot, o1Bot, o1Top, nOut, [0.95, d0], [0.95, d0], [0.95, d1], [0.95, d1]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Composite Multi-Part Architectural Park Bench:
 * - 3 sculpted cast-iron leg/armrest frames + 4 warm cedar hardwood seat planks + 3 angled backrest planks!
 * Pivot at bottom-center; faces +X in local space (rotated to face straight toward the road!).
 */
function addParkBench(
  x: number,
  y: number,
  z: number,
  faceX: number,
  faceZ: number,
  propParts: THREE.BufferGeometry[],
): void {
  const mat = makeRoadMatrix(x, y, z, faceX, faceZ);

  // Local +Z faces the road, local X spans bench length (2.25m)
  const addIron = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.14, 0.16, 0.19, 0.75));
  };
  const addWood = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.46, 0.27, 0.14, 0.15));
  };

  // 3 Cast-iron structural leg frames & armrests
  for (const lx of [-0.95, 0.0, 0.95]) {
    const frontLeg = new THREE.BoxGeometry(0.08, 0.46, 0.08);
    frontLeg.translate(lx, 0.23, 0.24);
    addIron(frontLeg);

    const rearLeg = new THREE.BoxGeometry(0.08, 0.88, 0.08);
    rearLeg.rotateX(-0.16);
    rearLeg.translate(lx, 0.44, -0.24);
    addIron(rearLeg);

    const seatBar = new THREE.BoxGeometry(0.08, 0.07, 0.56);
    seatBar.translate(lx, 0.44, 0.0);
    addIron(seatBar);

    if (Math.abs(lx) > 0.5) {
      const arm = new THREE.BoxGeometry(0.075, 0.06, 0.54);
      arm.translate(lx, 0.68, 0.02);
      addIron(arm);

      const armPost = new THREE.BoxGeometry(0.065, 0.24, 0.065);
      armPost.translate(lx, 0.56, 0.24);
      addIron(armPost);
    }
  }

  // 4 Warm hardwood seat slats
  for (let s = 0; s < 4; s++) {
    const slat = new THREE.BoxGeometry(2.28, 0.045, 0.11);
    slat.translate(0, 0.485, -0.18 + s * 0.13);
    addWood(slat);
  }

  // 3 Angled hardwood backrest slats
  for (let b = 0; b < 3; b++) {
    const back = new THREE.BoxGeometry(2.28, 0.11, 0.045);
    back.rotateX(-0.18);
    back.translate(0, 0.66 + b * 0.135, -0.24 - b * 0.025);
    addWood(back);
  }
}

/**
 * Composite Classic Red Cast-Iron Fire Hydrant (7 distinct sculptural parts!):
 * Flanged base, fluted barrel, twin side hose nozzles with brass/silver caps,
 * main front steamer nozzle, upper ribbed flange, domed bonnet & top pentagon nut!
 */
function addFireHydrant(
  x: number,
  y: number,
  z: number,
  faceX: number,
  faceZ: number,
  propParts: THREE.BufferGeometry[],
): void {
  const mat = makeRoadMatrix(x, y, z, faceX, faceZ);

  const addRed = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.78, 0.10, 0.09, 0.45));
  };
  const addCap = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.74, 0.76, 0.79, 0.75));
  };

  // Base flange & octagonal plinth
  const baseFlange = new THREE.CylinderGeometry(0.24, 0.27, 0.10, 10);
  baseFlange.translate(0, 0.05, 0);
  addRed(baseFlange);

  // Main cast-iron barrel body
  const barrel = new THREE.CylinderGeometry(0.165, 0.19, 0.62, 12);
  barrel.translate(0, 0.40, 0);
  addRed(barrel);

  // Upper bolted flange collar
  const collar = new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12);
  collar.translate(0, 0.72, 0);
  addRed(collar);

  // Domed top bonnet
  const bonnet = new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  bonnet.translate(0, 0.74, 0);
  addRed(bonnet);

  // Top pentagon operating nut
  const topNut = new THREE.CylinderGeometry(0.055, 0.065, 0.09, 5);
  topNut.translate(0, 0.94, 0);
  addCap(topNut);

  // Twin side hose outlet nozzles + chained caps
  const sideNozzle = new THREE.CylinderGeometry(0.065, 0.065, 0.46, 10);
  sideNozzle.rotateZ(Math.PI * 0.5);
  sideNozzle.translate(0, 0.54, 0);
  addRed(sideNozzle);

  for (const s of [-1, 1] as const) {
    const cap = new THREE.CylinderGeometry(0.078, 0.078, 0.055, 8);
    cap.rotateZ(Math.PI * 0.5);
    cap.translate(s * 0.24, 0.54, 0);
    addCap(cap);
  }

  // Front steamer nozzle facing the roadway
  const frontNozzle = new THREE.CylinderGeometry(0.088, 0.088, 0.22, 10);
  frontNozzle.rotateX(Math.PI * 0.5);
  frontNozzle.translate(0, 0.52, 0.14);
  addRed(frontNozzle);

  const frontCap = new THREE.CylinderGeometry(0.10, 0.10, 0.055, 8);
  frontCap.rotateX(Math.PI * 0.5);
  frontCap.translate(0, 0.52, 0.25);
  addCap(frontCap);
}

/**
 * Recessed Slotted Cast-Iron Curb Storm Drainage Grate set cleanly along the road gutter line!
 */
function addStormDrainGrate(
  x: number,
  y: number,
  z: number,
  tx: number,
  tz: number,
  rx: number,
  rz: number,
  propParts: THREE.BufferGeometry[],
): void {
  const mat = makeRoadMatrix(x, y, z, tx, tz);

  // Outer cast-iron gutter frame
  const frame = new THREE.BoxGeometry(0.62, 0.045, 1.32);
  frame.applyMatrix4(mat);
  propParts.push(paintProp(frame, 0.18, 0.19, 0.21, 0.75));

  // Dark recessed storm drain basin throat
  const basin = new THREE.BoxGeometry(0.46, 0.052, 1.12);
  basin.applyMatrix4(mat);
  propParts.push(paintProp(basin, 0.03, 0.035, 0.045, 0.75));

  // 7 crisp transverse iron grate bars across the dark storm slot!
  for (let b = -3; b <= 3; b++) {
    const bar = new THREE.BoxGeometry(0.48, 0.06, 0.055);
    bar.translate(0, 0.004, b * 0.155);
    bar.applyMatrix4(mat);
    propParts.push(paintProp(bar, 0.26, 0.28, 0.31, 0.75));
  }
}

/**
 * Flush Cast-Iron Circular Municipal Road Manhole Cover set cleanly into the asphalt lane!
 */
function addRoadManhole(
  x: number,
  y: number,
  z: number,
  propParts: THREE.BufferGeometry[],
): void {
  // Heavy outer cast-iron collar ring
  const collar = new THREE.CylinderGeometry(0.54, 0.57, 0.032, 18);
  collar.translate(x, y + 0.008, z);
  propParts.push(paintProp(collar, 0.17, 0.18, 0.20, 0.75));

  // Inner cast-iron waffle-textured lid
  const lid = new THREE.CylinderGeometry(0.45, 0.45, 0.038, 18);
  lid.translate(x, y + 0.012, z);
  propParts.push(paintProp(lid, 0.24, 0.25, 0.27, 0.75));

  // Center municipal boss & twin pick-hole bars
  const boss = new THREE.CylinderGeometry(0.13, 0.15, 0.044, 12);
  boss.translate(x, y + 0.014, z);
  propParts.push(paintProp(boss, 0.19, 0.20, 0.22, 0.75));
}

/**
 * Raised Granite Roadside Planter Box with dense wind-swaying botanical leaves & ornamental flowers!
 */
function addRoadsidePlanterBush(
  x: number,
  y: number,
  z: number,
  tx: number,
  tz: number,
  rx: number,
  rz: number,
  seed: number,
  propParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
): void {
  const mat = makeRoadMatrix(x, y, z, tx, tz);

  // Granite planter surround + dark mulch soil bed
  const box = new THREE.BoxGeometry(1.18, 0.44, 2.35);
  box.translate(0, 0.22, 0);
  box.applyMatrix4(mat);
  propParts.push(paintProp(box, 0.46, 0.47, 0.48, 0.15));

  const soil = new THREE.BoxGeometry(0.98, 0.46, 2.15);
  soil.translate(0, 0.23, 0);
  soil.applyMatrix4(mat);
  propParts.push(paintProp(soil, 0.16, 0.12, 0.09, 0.15));

  // 2 lush interlocking botanical shrub clusters inside the planter (animated by WIND_LEAF_VERTEX_SHADER!)
  for (const oz of [-0.55, 0.55]) {
    const cx = x + tx * oz;
    const cz = z + tz * oz;
    const cy = y + 0.46;
    const cardCount = 9;
    for (let c = 0; c < cardCount; c++) {
      const ang = (c / cardCount) * Math.PI * 2 + detHash(seed + c * 4.3 + oz) * 0.55;
      const tilt = 0.28 + detHash(seed + c * 7.1) * 0.65;
      const w = 0.85 + detHash(seed + c * 9.3) * 0.35;
      const h = 0.82 + detHash(seed + c * 11.1) * 0.32;
      const card = new THREE.PlaneGeometry(w, h);
      card.rotateX(tilt);
      card.rotateY(ang);
      card.translate(
        cx + Math.cos(ang) * 0.22,
        cy + 0.34 + (c % 3) * 0.12,
        cz + Math.sin(ang) * 0.22,
      );
      leafParts.push(card);
    }

    // Vibrant flowering accents atop the trimmed roadside bush
    const palette: [number, number, number][] = [
      [0.98, 0.52, 0.68],
      [1.0, 0.80, 0.18],
      [0.98, 0.44, 0.26],
      [0.74, 0.54, 0.98],
    ];
    const col = palette[Math.abs(Math.floor(seed + oz * 3)) % palette.length];
    for (let f = 0; f < 3; f++) {
      const a = detHash(seed * 2.1 + f * 6.3 + oz) * Math.PI * 2;
      const fl = new THREE.PlaneGeometry(0.42, 0.42);
      fl.rotateX(-0.55 + detHash(seed + f) * 0.3);
      fl.rotateY(a);
      fl.translate(cx + Math.cos(a) * 0.30, cy + 0.68 + f * 0.05, cz + Math.sin(a) * 0.30);
      const count = fl.attributes.position.count;
      const cols = new Float32Array(count * 3);
      for (let k = 0; k < count; k++) {
        cols[k * 3] = col[0];
        cols[k * 3 + 1] = col[1];
        cols[k * 3 + 2] = col[2];
      }
      fl.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      flowerParts.push(fl);
    }
  }
}

/**
 * Composite Cantilevered Traffic Signal Assembly with Time-Synchronized Red / Amber / Green LED Lenses!
 */
function addTrafficSignalPole(
  x: number,
  y: number,
  z: number,
  armDirX: number,
  armDirZ: number,
  faceApproachX: number,
  faceApproachZ: number,
  phaseOffsetNorm: number, // 0.0 or 0.5 for orthogonal directions
  propParts: THREE.BufferGeometry[],
  signalLedParts: THREE.BufferGeometry[],
): void {
  // Right-handed basis: +Z faces oncoming traffic (faceApproach), +X points to oncoming driver's RIGHT,
  // so the cantilevered mast arm reaches LEFTWARD over the road lanes along -X!
  const poleMat = makeRoadMatrix(x, y, z, faceApproachX, faceApproachZ);

  const addSteel = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(poleMat);
    propParts.push(paintProp(g, 0.16, 0.18, 0.21, 0.75));
  };
  const addHousing = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(poleMat);
    propParts.push(paintProp(g, 0.08, 0.09, 0.10, 0.75));
  };

  // Concrete anchor plinth + tapered octagonal steel mast pole (6.8m tall)
  const base = new THREE.CylinderGeometry(0.32, 0.38, 0.45, 8);
  base.translate(0, 0.22, 0);
  addSteel(base);

  const mast = new THREE.CylinderGeometry(0.13, 0.19, 6.7, 10);
  mast.translate(0, 3.55, 0);
  addSteel(mast);

  // Cantilevered horizontal mast arm extending 5.4m cleanly LEFTWARD (-X) over the roadway lanes!
  const arm = new THREE.CylinderGeometry(0.085, 0.125, 5.4, 8);
  arm.rotateZ(Math.PI * 0.5);
  arm.translate(-2.65, 6.45, 0);
  addSteel(arm);

  // Diagonal tension knee-brace for authentic civil-engineering silhouette
  const brace = new THREE.CylinderGeometry(0.045, 0.055, 1.85, 6);
  brace.rotateZ(Math.PI * 0.28);
  brace.translate(-0.72, 5.88, 0);
  addSteel(brace);

  // Twin vertical 3-aspect signal heads hanging from the boom + 1 pole-side secondary head!
  const headPositions: [number, number][] = [
    [-2.55, 6.02],
    [-4.65, 6.02],
    [-0.24, 3.85],
  ];

  for (const [hx, hy] of headPositions) {
    // Signal cabinet box with bright yellow safety backplate trim
    const backplate = new THREE.BoxGeometry(0.56, 1.32, 0.06);
    backplate.translate(hx, hy, -0.04);
    backplate.applyMatrix4(poleMat);
    propParts.push(paintProp(backplate, 0.92, 0.72, 0.08, 0.45));

    const body = new THREE.BoxGeometry(0.44, 1.20, 0.34);
    body.translate(hx, hy, 0.08);
    addHousing(body);

    // 3 LED Lenses: Red (top), Amber (mid), Green (bottom) + hooded sun visors!
    const lensSpecs: { dy: number; uvX: number }[] = [
      { dy: 0.36, uvX: 0.16 }, // RED
      { dy: 0.0, uvX: 0.50 },  // AMBER
      { dy: -0.36, uvX: 0.84 }, // GREEN
    ];

    for (const ls of lensSpecs) {
      // Sun hood visor
      const visor = new THREE.CylinderGeometry(0.15, 0.15, 0.24, 10, 1, true, -Math.PI * 0.45, Math.PI * 0.9);
      visor.rotateX(Math.PI * 0.5);
      visor.translate(hx, hy + ls.dy, 0.30);
      addHousing(visor);

      // Luminous LED lens face facing oncoming drivers (+Z in poleMat)
      const lens = new THREE.CircleGeometry(0.135, 14);
      lens.translate(hx, hy + ls.dy, 0.265);
      lens.applyMatrix4(poleMat);
      setConstantUv(lens, ls.uvX, phaseOffsetNorm);
      signalLedParts.push(lens);
    }
  }
}

function remapPlaneUvs(
  plane: THREE.BufferGeometry,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
): void {
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
}

/**
 * Full-Span Steel Truss Overhead Highway Directional Gantry Sign with Route Badges, Destinations & Distances!
 */
function addHighwayOverheadGantry(
  sign: HighwaySignPlacement,
  propParts: THREE.BufferGeometry[],
  highwaySignParts: THREE.BufferGeometry[],
): void {
  const roadWidth = sign.roadWidth;
  const halfSpan = roadWidth * 0.5 + 1.85;
  const clearH = 7.45;
  const boardW = Math.min(15.2, Math.max(10.8, roadWidth * 0.72));
  const boardH = boardW * (341 / 1024);

  const mat = makeRoadMatrix(sign.x, sign.y, sign.z, sign.faceX, sign.faceZ);

  const addGalv = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.54, 0.58, 0.62, 0.75));
  };

  // Left & Right twin tubular steel portal piers outside shoulders
  for (const s of [-1, 1] as const) {
    const px = s * halfSpan;
    const base = new THREE.BoxGeometry(0.95, 0.85, 1.35);
    base.translate(px, 0.42, 0);
    addGalv(base);

    for (const dz of [-0.36, 0.36]) {
      const col = new THREE.CylinderGeometry(0.18, 0.22, clearH + 1.9, 8);
      col.translate(px, (clearH + 1.9) * 0.5, dz);
      addGalv(col);
    }
  }

  // Horizontal overhead truss chords (upper & lower, front & back)
  const fullSpan = halfSpan * 2.0 + 0.4;
  for (const ty of [clearH, clearH + 1.45]) {
    for (const dz of [-0.36, 0.36]) {
      const chord = new THREE.CylinderGeometry(0.11, 0.11, fullSpan, 8);
      chord.rotateZ(Math.PI * 0.5);
      chord.translate(0, ty, dz);
      addGalv(chord);
    }
  }

  // Diagonal steel web bracing along the overhead truss
  const bays = 10;
  const bayW = fullSpan / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = -fullSpan * 0.5 + (i + 0.5) * bayW;
    const strut = new THREE.CylinderGeometry(0.055, 0.055, 1.72, 6);
    strut.rotateZ(i % 2 === 0 ? 0.55 : -0.55);
    strut.translate(x0, clearH + 0.72, 0);
    addGalv(strut);
  }

  // Signboard structural aluminum backing box + 3 top sign-wash lamp fixtures (both faces)
  const signBack = new THREE.BoxGeometry(boardW + 0.24, boardH + 0.24, 0.24);
  signBack.translate(0, clearH + 0.65, 0.0);
  addGalv(signBack);

  for (const lx of [-boardW * 0.32, 0, boardW * 0.32]) {
    for (const side of [-1, 1] as const) {
      const arm = new THREE.BoxGeometry(0.08, 0.08, 0.95);
      arm.translate(lx, clearH + 0.65 + boardH * 0.5 + 0.14, side * 0.52);
      addGalv(arm);
      const hood = new THREE.BoxGeometry(0.42, 0.14, 0.24);
      hood.translate(lx, clearH + 0.65 + boardH * 0.5 + 0.08, side * 0.96);
      addGalv(hood);
    }
  }

  // Remap UVs to exact vertical slice in 3-panel gantry atlas (boardIndex 0=top, 1=mid, 2=bot)
  const idx = ((sign.boardIndex % 3) + 3) % 3;
  const v1 = 1.0 - idx / 3.0;
  const v0 = 1.0 - (idx + 1) / 3.0;

  const frontFace = new THREE.PlaneGeometry(boardW, boardH);
  remapPlaneUvs(frontFace, 0.002, 0.998, v0 + 0.002, v1 - 0.002);
  frontFace.translate(0, clearH + 0.65, 0.14);
  frontFace.applyMatrix4(mat);
  highwaySignParts.push(frontFace);

  const backFace = new THREE.PlaneGeometry(boardW, boardH);
  remapPlaneUvs(backFace, 0.002, 0.998, v0 + 0.002, v1 - 0.002);
  backFace.rotateY(Math.PI);
  backFace.translate(0, clearH + 0.65, -0.14);
  backFace.applyMatrix4(mat);
  highwaySignParts.push(backFace);
}

/**
 * Twin-Post MUTCD Roadside Destination, Direction & Distance Highway Signboard (Emerald Green / Service Blue)!
 */
function addRoadsideDistanceSignboard(
  sign: HighwaySignPlacement,
  propParts: THREE.BufferGeometry[],
  roadsideSignParts: THREE.BufferGeometry[],
): void {
  const boardW = 5.4;
  const boardH = 4.2;
  const bottomClearY = 3.2;
  const centerY = bottomClearY + boardH * 0.5;

  const mat = makeRoadMatrix(sign.x, sign.y, sign.z, sign.faceX, sign.faceZ);
  const addGalv = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.58, 0.62, 0.66, 0.75));
  };

  // Twin galvanized steel I-beam breakaway posts + concrete footing pads
  for (const sx of [-1, 1] as const) {
    const px = sx * (boardW * 0.32);
    const foot = new THREE.BoxGeometry(0.62, 0.36, 0.62);
    foot.translate(px, 0.18, 0);
    addGalv(foot);

    const post = new THREE.BoxGeometry(0.18, bottomClearY + boardH - 0.25, 0.22);
    post.translate(px, (bottomClearY + boardH - 0.25) * 0.5, 0);
    addGalv(post);
  }

  // Horizontal rear structural aluminum channels
  for (const cy of [bottomClearY + 0.85, bottomClearY + boardH - 0.85]) {
    const bar = new THREE.BoxGeometry(boardW - 0.3, 0.12, 0.14);
    bar.translate(0, cy, -0.12);
    addGalv(bar);
  }

  // Aluminum sign cabinet frame + dual top night sign-wash light arms
  const frame = new THREE.BoxGeometry(boardW + 0.18, boardH + 0.18, 0.18);
  frame.translate(0, centerY, 0);
  addGalv(frame);

  for (const lx of [-1.45, 1.45]) {
    const arm = new THREE.BoxGeometry(0.07, 0.07, 0.78);
    arm.translate(lx, bottomClearY + boardH + 0.12, 0.42);
    addGalv(arm);
    const lamp = new THREE.BoxGeometry(0.36, 0.12, 0.20);
    lamp.translate(lx, bottomClearY + boardH + 0.08, 0.78);
    addGalv(lamp);
  }

  // Map UVs to exact 2x2 quadrant of createRoadsideDistanceSignAtlasTexture
  // 0=TL(u:0..0.5, v:0.5..1), 1=TR(u:0.5..1, v:0.5..1), 2=BL(u:0..0.5, v:0..0.5), 3=BR(u:0.5..1, v:0..0.5)
  const q = ((sign.boardIndex % 4) + 4) % 4;
  const col = q % 2;
  const row = Math.floor(q / 2);
  const u0 = col * 0.5 + 0.004;
  const u1 = (col + 1) * 0.5 - 0.004;
  const v1 = 1.0 - row * 0.5 - 0.004;
  const v0 = 1.0 - (row + 1) * 0.5 + 0.004;

  const front = new THREE.PlaneGeometry(boardW, boardH);
  remapPlaneUvs(front, u0, u1, v0, v1);
  front.translate(0, centerY, 0.11);
  front.applyMatrix4(mat);
  roadsideSignParts.push(front);

  const back = new THREE.PlaneGeometry(boardW, boardH);
  remapPlaneUvs(back, u0, u1, v0, v1);
  back.rotateY(Math.PI);
  back.translate(0, centerY, -0.11);
  back.applyMatrix4(mat);
  roadsideSignParts.push(back);
}

/**
 * Architectural Steel Monopole Illuminated Commercial Billboard (with catwalk & 4 top floodlight arms!)
 * Returns the screen face BufferGeometry so each billboard renders its own controllable CanvasTexture!
 */
function buildSingleBillboard(
  x: number,
  y: number,
  z: number,
  faceX: number,
  faceZ: number,
  poleHeight: number,
  boardWidth: number,
  propParts: THREE.BufferGeometry[],
): THREE.BufferGeometry {
  const mat = makeRoadMatrix(x, y, z, faceX, faceZ);

  const boardHeight = boardWidth * (9 / 16); // crisp 16:9 widescreen aspect (matches photo & 1024x576 ads!)
  const centerY = poleHeight + boardHeight * 0.5;

  const addSteel = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, 0.18, 0.20, 0.24, 0.75));
  };

  // Heavy cylindrical anchor footing + structural steel monopole column
  const footing = new THREE.CylinderGeometry(0.75, 0.92, 0.75, 12);
  footing.translate(0, 0.37, 0);
  addSteel(footing);

  const column = new THREE.CylinderGeometry(0.42, 0.54, poleHeight + 1.2, 12);
  column.translate(0, (poleHeight + 1.2) * 0.5, 0);
  addSteel(column);

  // Horizontal steel torque tube & billboard cabinet frame
  const torqueTube = new THREE.CylinderGeometry(0.24, 0.24, boardWidth * 0.84, 8);
  torqueTube.rotateZ(Math.PI * 0.5);
  torqueTube.translate(0, centerY, -0.22);
  addSteel(torqueTube);

  const cabinet = new THREE.BoxGeometry(boardWidth + 0.45, boardHeight + 0.45, 0.46);
  cabinet.translate(0, centerY, 0);
  addSteel(cabinet);

  // Service catwalk deck + handrail beneath front face
  const catwalk = new THREE.BoxGeometry(boardWidth + 0.6, 0.12, 0.85);
  catwalk.translate(0, poleHeight - 0.18, 0.62);
  addSteel(catwalk);

  // 4 Overhead floodlight lamp arms along the top edge (double-sided!)
  for (let i = 0; i < 4; i++) {
    const lx = (-0.36 + i * 0.24) * boardWidth;
    for (const side of [-1, 1] as const) {
      const arm = new THREE.BoxGeometry(0.10, 0.10, 1.35);
      arm.translate(lx, poleHeight + boardHeight + 0.32, side * 0.72);
      addSteel(arm);

      const lampHead = new THREE.BoxGeometry(0.48, 0.16, 0.28);
      lampHead.translate(lx, poleHeight + boardHeight + 0.25, side * 1.35);
      addSteel(lampHead);
    }
  }

  // Double-sided commercial billboard display faces (UVs upright 0..1!)
  const front = new THREE.PlaneGeometry(boardWidth, boardHeight);
  front.translate(0, centerY, 0.255);
  front.applyMatrix4(mat);

  const back = new THREE.PlaneGeometry(boardWidth, boardHeight);
  back.rotateY(Math.PI);
  back.translate(0, centerY, -0.255);
  back.applyMatrix4(mat);

  return safeMerge([front, back]);
}

/**
 * Sculpted Coastal Coconut Palm Tree:
 * - Curved tapering ringed trunk leaning naturally seaward
 * - Cluster of 5 tropical coconuts hanging snugly under the crown
 * - 11 gracefully arched multi-segment pinnate fronds (animated by PALM_FROND_VERTEX_SHADER!)
 */
function buildCoconutPalmTree(
  x: number,
  y: number,
  z: number,
  height: number,
  leanAngle: number,
  leanDirRad: number,
  crownRotRad: number,
  seed: number,
  palmTrunkParts: THREE.BufferGeometry[],
  palmFrondParts: THREE.BufferGeometry[],
  propParts: THREE.BufferGeometry[],
): void {
  const dirX = Math.cos(leanDirRad);
  const dirZ = Math.sin(leanDirRad);
  const segs = 9;
  const radSegs = 7;

  // 1. Curved tapered palm trunk mesh with clean continuous vUv.y (0..1) for horizontal bark rings!
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let crownX = x;
  let crownY = y + height;
  let crownZ = z;

  const ringPoints: { cx: number; cy: number; cz: number; r: number }[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // Graceful classic tropical palm S-lean curving gently outward then lifting at the crown!
    const curve = Math.sin(t * Math.PI * 0.65) * height * Math.sin(leanAngle);
    const swayLift = height * (t - 0.08 * t * t * Math.sin(leanAngle));
    const cx = x + dirX * curve;
    const cy = y - 0.25 + swayLift;
    const cz = z + dirZ * curve;
    // Root flare at base -> slender upper trunk
    const r = 0.22 + (1.0 - t) * 0.16 + Math.pow(1.0 - t, 4.0) * 0.22;
    ringPoints.push({ cx, cy, cz, r });
    if (i === segs) {
      crownX = cx;
      crownY = cy;
      crownZ = cz;
    }
  }

  for (let i = 0; i <= segs; i++) {
    const p = ringPoints[i];
    const t = i / segs;
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      positions.push(p.cx + nx * p.r, p.cy, p.cz + nz * p.r);
      normals.push(nx, 0.08, nz);
      uvs.push(j / radSegs, t);
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const trunkGeo = new THREE.BufferGeometry();
  trunkGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  trunkGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  trunkGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  trunkGeo.setIndex(indices);
  trunkGeo.computeVertexNormals();
  palmTrunkParts.push(trunkGeo);

  // 2. Cluster of 5 hanging tropical coconuts tucked right under the frond crown!
  for (let c = 0; c < 5; c++) {
    const ca = crownRotRad + (c / 5) * Math.PI * 2 + 0.3;
    const nut = new THREE.SphereGeometry(0.20 + (c % 2) * 0.03, 7, 6);
    nut.scale(0.88, 1.15, 0.88);
    nut.translate(
      crownX + Math.cos(ca) * 0.34,
      crownY - 0.34 - (c % 2) * 0.14,
      crownZ + Math.sin(ca) * 0.34,
    );
    const ripe = c % 2 === 0;
    propParts.push(paintProp(nut, ripe ? 0.36 : 0.28, ripe ? 0.24 : 0.42, ripe ? 0.12 : 0.14, 0.92));
  }

  // 3. 14 Gracefully Arching Multi-Segment Pinnate Coconut Palm Fronds (2 lush full tropical tiers!)
  const frondSpecs = [
    // Upper sun-reaching tier (6 full fronds)
    { count: 6, pitchUp: 0.66, droop: 1.65, length: 4.95, width: 2.02, yOff: 0.22, angOff: 0.0 },
    // Lower sweeping coastal crown tier (8 broad lush fronds)
    { count: 8, pitchUp: 0.26, droop: 2.55, length: 5.75, width: 2.20, yOff: -0.06, angOff: 0.39 },
  ];

  for (const tier of frondSpecs) {
    for (let f = 0; f < tier.count; f++) {
      const fh = detHash(seed * 3.7 + f * 11.3 + tier.count);
      const yaw = crownRotRad + tier.angOff + (f / tier.count) * Math.PI * 2 + (fh - 0.5) * 0.26;
      const fx = Math.cos(yaw);
      const fz = Math.sin(yaw);
      const sx = -fz;
      const sz = fx;

      const fLen = tier.length * (0.88 + fh * 0.24);
      const fWid = tier.width * (0.90 + fh * 0.20);
      const fSegs = 6;

      const fPos: number[] = [];
      const fNorm: number[] = [];
      const fUv: number[] = [];
      const fIdx: number[] = [];

      // Curved V-folded frond ribbon (3 vertices across width: left tip, central raised rachis, right tip)
      // Gives authentic 3D volume from EVERY camera angle (never looks like a flat paper rectangle!)
      for (let s = 0; s <= fSegs; s++) {
        const v = s / fSegs; // 0 = anchored at crown hub, 1 = graceful drooping frond tip
        const reach = v * fLen;
        const archY = Math.sin(v * Math.PI * 0.78) * (fLen * 0.28 * tier.pitchUp) - Math.pow(v, 2.15) * tier.droop;
        const halfW = fWid * 0.5 * (0.25 + 0.75 * Math.sin(Math.pow(v, 0.72) * Math.PI));
        const foldDip = halfW * 0.24; // slight V-arch cross-section!

        const cx = crownX + fx * reach;
        const cy = crownY + tier.yOff + archY;
        const cz = crownZ + fz * reach;

        // Left edge (u = 0)
        fPos.push(cx - sx * halfW, cy - foldDip, cz - sz * halfW);
        fNorm.push(-sx * 0.25, 0.95, -sz * 0.25);
        fUv.push(0.0, v);

        // Central rachis ridge (u = 0.5)
        fPos.push(cx, cy + 0.06, cz);
        fNorm.push(0, 1, 0);
        fUv.push(0.5, v);

        // Right edge (u = 1)
        fPos.push(cx + sx * halfW, cy - foldDip, cz + sz * halfW);
        fNorm.push(sx * 0.25, 0.95, sz * 0.25);
        fUv.push(1.0, v);
      }

      for (let s = 0; s < fSegs; s++) {
        const r0 = s * 3;
        const r1 = (s + 1) * 3;
        fIdx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
        fIdx.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
      }

      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute("position", new THREE.Float32BufferAttribute(fPos, 3));
      fGeo.setAttribute("normal", new THREE.Float32BufferAttribute(fNorm, 3));
      fGeo.setAttribute("uv", new THREE.Float32BufferAttribute(fUv, 2));
      fGeo.setIndex(fIdx);
      fGeo.computeVertexNormals();
      palmFrondParts.push(fGeo);
    }
  }
}

/**
 * Builds ALL managed roadside footpaths, benches, fire hydrants, trimmed planter bushes,
 * storm drainage grates, flush cast-iron road manholes, animated traffic signals,
 * overhead highway directional gantry signs, 4 controllable commercial billboards,
 * and coastal sandy-beach coconut palm groves!
 */
export function buildIslandPropsGeometries(): BuiltIslandPropsGeometries {
  const footpathParts: THREE.BufferGeometry[] = [];
  const propParts: THREE.BufferGeometry[] = [];
  const signalLedParts: THREE.BufferGeometry[] = [];
  const highwaySignParts: THREE.BufferGeometry[] = [];
  const roadsideSignParts: THREE.BufferGeometry[] = [];
  const roadsideLeafParts: THREE.BufferGeometry[] = [];
  const roadsideFlowerParts: THREE.BufferGeometry[] = [];
  const palmTrunkParts: THREE.BufferGeometry[] = [];
  const palmFrondParts: THREE.BufferGeometry[] = [];

  const sampledRoutes = new Map<string, { route: RoadRouteDef; frames: SampledRoadFrame[] }>();
  for (const route of ROAD_ROUTES) {
    evaluateRoadPoint(route, 0);
    sampledRoutes.set(route.id, { route, frames: sampleRoadFrames(route) });
  }

  const isSidewalkClear = createRoadClearanceTester(sampledRoutes);

  // Spatial registry preventing any bench / hydrant / planter from ever overlapping!
  const placedProps: { x: number; z: number; r: number }[] = [];
  const canPlaceProp = (x: number, z: number, minGap: number): boolean => {
    for (const p of placedProps) {
      if (Math.hypot(x - p.x, z - p.z) < minGap + p.r) return false;
    }
    return true;
  };
  const registerProp = (x: number, z: number, r: number) => {
    placedProps.push({ x, z, r });
  };

  // =========================================================================
  // 1. MANAGED ROADSIDE FOOTPATHS, DRAINAGE GRATES, MANHOLES, BENCHES, HYDRANTS & PLANTER BUSHES
  //    (Strictly on at-grade city roads touching the ground!)
  // =========================================================================
  for (const [rid, { route, frames }] of sampledRoutes.entries()) {
    if (!FOOTPATH_ROUTE_IDS.has(rid)) continue;
    const halfW = route.width * 0.5;

    for (const side of [-1, 1] as const) {
      let activeSpan: SampledRoadFrame[] = [];

      const flushSpan = () => {
        if (activeSpan.length >= 2) {
          const ribbon = buildFootpathRibbon(activeSpan, side, halfW);
          if (ribbon) footpathParts.push(ribbon);

          // Populate well-spaced managed street details strictly along this valid footpath span!
          const startD = activeSpan[0].distance;
          const endD = activeSpan[activeSpan.length - 1].distance;
          const spanLen = endD - startD;

          // Helper to interpolate frame inside activeSpan
          const frameAtDist = (targetD: number): SampledRoadFrame => {
            for (let k = 0; k < activeSpan.length - 1; k++) {
              if (activeSpan[k + 1].distance >= targetD) return activeSpan[k];
            }
            return activeSpan[activeSpan.length - 1];
          };

          // A. Slotted Cast-Iron Curb Storm Drainage Grates every 26m along gutter line!
          for (let d = startD + 9.0; d < endD - 8.0; d += 26.0) {
            const f = frameAtDist(d);
            const gx = f.pos.x + f.right.x * (side * (halfW - 0.34));
            const gz = f.pos.z + f.right.z * (side * (halfW - 0.34));
            addStormDrainGrate(gx, FLUSH_GROUND_Y, gz, f.tangent.x, f.tangent.z, f.right.x, f.right.z, propParts);
          }

          // B. Flush Circular Cast-Iron Road Manholes (only once per avenue on side = +1, alternating lanes!)
          if (side === 1) {
            let mhIdx = 0;
            for (let d = startD + 16.0; d < endD - 12.0; d += 38.0) {
              const f = frameAtDist(d);
              const laneSign = mhIdx % 2 === 0 ? 1 : -1;
              const lat = laneSign * (halfW * 0.56);
              const mx = f.pos.x + f.right.x * lat;
              const mz = f.pos.z + f.right.z * lat;
              addRoadManhole(mx, FLUSH_GROUND_Y, mz, propParts);
              mhIdx++;
            }
          }

          // C. Managed Park Benches, Trimmed Planter Bushes & Red Fire Hydrants along the Footpath!
          // Clean rhythm: [Planter Bush] -> 10m -> [Park Bench] -> 10m -> [Planter Bush] + periodic curb Hydrant
          if (spanLen >= 18.0) {
            let slotIdx = side > 0 ? 0 : 1;
            for (let d = startD + 11.0; d < endD - 10.0; d += 14.5) {
              const f = frameAtDist(d);
              const faceX = -side * f.right.x;
              const faceZ = -side * f.right.z;

              if (slotIdx % 3 === 0) {
                // Architectural Park Bench positioned on outer sidewalk facing the avenue!
                const bx = f.pos.x + f.right.x * (side * (halfW + 2.45));
                const bz = f.pos.z + f.right.z * (side * (halfW + 2.45));
                if (canPlaceProp(bx, bz, 3.2)) {
                  addParkBench(bx, FOOTPATH_TOP_Y, bz, faceX, faceZ, propParts);
                  registerProp(bx, bz, 1.6);
                }
              } else if (slotIdx % 3 === 1) {
                // Raised Granite Planter Bush with wind-swaying leaves & flowers!
                const px = f.pos.x + f.right.x * (side * (halfW + 2.55));
                const pz = f.pos.z + f.right.z * (side * (halfW + 2.55));
                if (canPlaceProp(px, pz, 3.0)) {
                  addRoadsidePlanterBush(
                    px,
                    FOOTPATH_TOP_Y,
                    pz,
                    f.tangent.x,
                    f.tangent.z,
                    f.right.x,
                    f.right.z,
                    d * 0.37 + side * 19.0 + rid.length * 7.0,
                    propParts,
                    roadsideLeafParts,
                    roadsideFlowerParts,
                  );
                  registerProp(px, pz, 1.5);
                }
              } else if (slotIdx % 6 === 2) {
                // Classic Red Cast-Iron Fire Hydrant near the curb edge (strictly clear of benches & bushes!)
                const hx = f.pos.x + f.right.x * (side * (halfW + 0.68));
                const hz = f.pos.z + f.right.z * (side * (halfW + 0.68));
                if (canPlaceProp(hx, hz, 2.2)) {
                  addFireHydrant(hx, FOOTPATH_TOP_Y, hz, faceX, faceZ, propParts);
                  registerProp(hx, hz, 0.8);
                }
              }
              slotIdx++;
            }
          }
        }
        activeSpan = [];
      };

      for (const f of frames) {
        if (f.pos.y > 0.75 || f.pos.y < -0.4) {
          flushSpan();
          continue;
        }
        const testX = f.pos.x + f.right.x * (side * (halfW + FOOTPATH_WIDTH * 0.55));
        const testZ = f.pos.z + f.right.z * (side * (halfW + FOOTPATH_WIDTH * 0.55));
        if (isSidewalkClear(testX, testZ, rid, 3.2)) {
          activeSpan.push(f);
        } else {
          flushSpan();
        }
      }
      flushSpan();
    }
  }

  // =========================================================================
  // 2. ANIMATED CANTILEVERED TRAFFIC SIGNALS AT MAJOR CROSSROADS & JUNCTION APPROACHES
  // =========================================================================
  for (const node of ROAD_NODES) {
    if (node.kind !== "crossroads4" && node.id !== "H1" && node.id !== "H_SW") continue;
    for (const [, { route, frames }] of sampledRoutes.entries()) {
      const isStart = route.fromNode === node.id;
      const isEnd = route.toNode === node.id;
      if (!isStart && !isEnd) continue;
      if (route.isUnderpass || route.hasMountainTunnel) continue;

      const total = frames[frames.length - 1].distance;
      const targetDist = isStart
        ? Math.min(total * 0.45, node.plazaRadius + 13.5)
        : Math.max(total * 0.55, total - (node.plazaRadius + 13.5));

      const f = sampleFrameAtT(frames, targetDist / Math.max(total, 1));
      if (f.pos.y > 1.2 || f.pos.y < -0.5) continue;

      // Outward vector pointing AWAY from node along the approach arm
      const outX = isStart ? f.tangent.x : -f.tangent.x;
      const outZ = isStart ? f.tangent.z : -f.tangent.z;
      const oLen = Math.hypot(outX, outZ) || 1;
      const ox = outX / oLen;
      const oz = outZ / oLen;
      // Right-hand side for oncoming traffic approaching the intersection (facing +outX, +outZ!)
      const rightOncomingX = oz;
      const rightOncomingZ = -ox;

      const poleX = f.pos.x + rightOncomingX * (route.width * 0.5 + 1.15);
      const poleZ = f.pos.z + rightOncomingZ * (route.width * 0.5 + 1.15);
      if (!canPlaceProp(poleX, poleZ, 3.0)) continue;

      // Orthogonal phase: mostly E-W approaches = phase 0.0, mostly N-S approaches = phase 0.5!
      const phaseNorm = Math.abs(ox) >= Math.abs(oz) ? 0.0 : 0.5;
      addTrafficSignalPole(
        poleX,
        0.16,
        poleZ,
        -rightOncomingX,
        -rightOncomingZ,
        ox,
        oz,
        phaseNorm,
        propParts,
        signalLedParts,
      );
      registerProp(poleX, poleZ, 1.5);
    }
  }

  // =========================================================================
  // 3. OVERHEAD STEEL TRUSS HIGHWAY GANTRIES & ROADSIDE LOCATION/DIRECTION/DISTANCE SIGNBOARDS
  // =========================================================================
  const cityPlan = generateIslandCityPlan();
  for (const sign of cityPlan.highwaySigns) {
    if (sign.kind === "gantry") {
      addHighwayOverheadGantry(sign, propParts, highwaySignParts);
    } else {
      addRoadsideDistanceSignboard(sign, propParts, roadsideSignParts);
    }
  }

  // =========================================================================
  // 4. 24 CONTROLLABLE ARCHITECTURAL ADVERTISING BILLBOARDS (BB-01 .. BB-24)
  // =========================================================================
  const billboardScreenGeos: THREE.BufferGeometry[] = [];
  for (const bs of ISLAND_BILLBOARD_SPECS) {
    const entry = sampledRoutes.get(bs.routeId);
    if (!entry) {
      billboardScreenGeos.push(safeMerge([]));
      continue;
    }
    const f = sampleFrameAtT(entry.frames, bs.t);
    const lat = bs.side * (entry.route.width * 0.5 + bs.extraOffset);
    const bx = f.pos.x + f.right.x * lat;
    const bz = f.pos.z + f.right.z * lat;
    const sgn = bs.faceReverse ? -1 : 1;
    // Angle slightly (22 deg) toward oncoming road drivers for unmistakable cinematic readability!
    const faceX = f.tangent.x * sgn * 0.92 - f.right.x * bs.side * 0.38;
    const faceZ = f.tangent.z * sgn * 0.92 - f.right.z * bs.side * 0.38;

    const screenGeo = buildSingleBillboard(
      bx,
      0.0,
      bz,
      faceX,
      faceZ,
      bs.poleHeight,
      bs.boardWidth,
      propParts,
    );
    billboardScreenGeos.push(screenGeo);
  }

  // =========================================================================
  // 5. COASTAL COCONUT PALM GROVES ALONG THE GOLDEN SANDY BEACHES!
  // =========================================================================
  const palms = generateBeachPalmPlacements();
  for (const p of palms) {
    buildCoconutPalmTree(
      p.x,
      p.y,
      p.z,
      p.height,
      p.leanAngle,
      p.leanDirRad,
      p.crownRotRad,
      p.seed,
      palmTrunkParts,
      palmFrondParts,
      propParts,
    );
  }

  return {
    footpathsGeo: safeMerge(footpathParts),
    streetPropsGeo: safeMerge(propParts, true),
    trafficSignalLedGeo: safeMerge(signalLedParts),
    highwaySignFaceGeo: safeMerge(highwaySignParts),
    roadsideSignFaceGeo: safeMerge(roadsideSignParts),
    billboardScreenGeos,
    roadsideLeafGeo: safeMerge(roadsideLeafParts),
    roadsideFlowerGeo: safeMerge(roadsideFlowerParts, true),
    palmTrunkGeo: safeMerge(palmTrunkParts),
    palmFrondGeo: safeMerge(palmFrondParts),
  };
}
