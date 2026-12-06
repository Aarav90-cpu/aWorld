import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  MOUNTAIN_TUNNELS,
  ROAD_NODES,
  ROAD_ROUTES,
  UNDERPASS_TRENCH,
  carvedMountainHeightAt,
  computePlantedMedianSpans,
  evaluateAllTunnelPortals,
  evaluateRoadPoint,
  getRoadNode,
  sampleFrameAtT,
  sampleRoadFrames,
} from "./roadNetworkMath";
import type {
  RoadNodeDef,
  RoadRouteDef,
  RoadStyle,
  SampledRoadFrame,
  StatueStyle,
} from "./roadTypes";

export interface BuiltRoadNetworkGeometries {
  roadsByStyle: Record<RoadStyle, THREE.BufferGeometry>;
  junctionsGeo: THREE.BufferGeometry;
  crosswalkThroatsGeo: THREE.BufferGeometry;
  interchangeApronsGeo: THREE.BufferGeometry;
  concreteGeo: THREE.BufferGeometry;
  brickGeo: THREE.BufferGeometry;
  tunnelInteriorGeo: THREE.BufferGeometry;
  tunnelSignGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
  woodBarkGeo: THREE.BufferGeometry;
  leafCardsGeo: THREE.BufferGeometry;
  flowerGeo: THREE.BufferGeometry;
  metalStatueGeo: THREE.BufferGeometry;
  lampGlowGeo: THREE.BufferGeometry;
  nightLightBeamsGeo: THREE.BufferGeometry;
  nightLightPoolsGeo: THREE.BufferGeometry;
  nightLightFlaresGeo: THREE.BufferGeometry;
  speedbreakersGeo: THREE.BufferGeometry;
  mountainsGeo: THREE.BufferGeometry;
}

const FLUSH_GROUND_Y = 0.16;

function normalizeForMerge(
  raw: THREE.BufferGeometry,
  keepColor = false,
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (keepColor && !g.attributes.color) {
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    cols.fill(1);
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  }
  for (const key of Object.keys(g.attributes)) {
    if (
      key !== "position" &&
      key !== "normal" &&
      key !== "uv" &&
      (!keepColor || key !== "color")
    ) {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function setConstantUvX(geo: THREE.BufferGeometry, ux: number): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    arr[i * 2] = ux;
    arr[i * 2 + 1] = 0.5;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(arr, 2));
  return geo;
}

function setConstantColor(
  geo: THREE.BufferGeometry,
  r: number,
  g: number,
  b: number,
): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = r;
    arr[i * 3 + 1] = g;
    arr[i * 3 + 2] = b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

function safeMerge(
  geos: THREE.BufferGeometry[],
  keepColor = false,
): THREE.BufferGeometry {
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
  const normalized = geos.map((g) => normalizeForMerge(g, keepColor));
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error("Failed to merge road geometries");
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function sampleFrameAtDistance(
  frames: readonly SampledRoadFrame[],
  targetDist: number,
): SampledRoadFrame {
  const total = frames[frames.length - 1].distance;
  if (targetDist <= 0) return frames[0];
  if (targetDist >= total) return frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (b.distance >= targetDist) {
      const span = Math.max(b.distance - a.distance, 1e-5);
      const localF = (targetDist - a.distance) / span;
      const t = a.t + (b.t - a.t) * localF;
      return sampleFrameAtT(frames, t);
    }
  }
  return frames[frames.length - 1];
}

function extractFramesByDistance(
  frames: readonly SampledRoadFrame[],
  startDist: number,
  endDist: number,
): SampledRoadFrame[] {
  const out: SampledRoadFrame[] = [sampleFrameAtDistance(frames, startDist)];
  for (const f of frames) {
    if (f.distance > startDist + 0.5 && f.distance < endDist - 0.5) {
      out.push(f);
    }
  }
  out.push(sampleFrameAtDistance(frames, endDist));
  return out;
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Global spatial registry preventing duplicate / clustered street lightpoles
 * and guaranteeing zero poles EVER land inside a crossroads roundabout carriageway!
 */
class LightpoleRegistry {
  private readonly placed: { x: number; y: number; z: number }[] = [];
  private readonly crossroads = ROAD_NODES.filter((n) => n.kind === "crossroads4");

  canPlace(x: number, y: number, z: number, minSpacing = 30.0, allowCrossroadsEdge = false): boolean {
    // Reject any ground-level pole inside a roundabout's drivable asphalt disc
    if (y < 3.5 && !allowCrossroadsEdge) {
      for (const node of this.crossroads) {
        const d = Math.hypot(x - node.x, z - node.z);
        if (d < node.plazaRadius + 3.5) {
          return false;
        }
      }
    }

    for (const p of this.placed) {
      if (Math.abs(p.y - y) > 4.5) continue;
      if (Math.hypot(p.x - x, p.z - z) < minSpacing) {
        return false;
      }
    }
    return true;
  }

  readonly nightBeamParts: THREE.BufferGeometry[] = [];
  readonly nightPoolParts: THREE.BufferGeometry[] = [];
  readonly nightFlareParts: THREE.BufferGeometry[] = [];

  register(x: number, y: number, z: number): void {
    this.placed.push({ x, y, z });
  }

  addLuminaireGlow(
    headX: number,
    headY: number,
    headZ: number,
    groundY: number,
    r = 1.0,
    g = 0.72,
    b = 0.30,
    poolRadius = 10.6,
    flareSize = 4.2,
  ): void {
    const coneH = Math.max(headY - groundY - 0.14, 1.5);
    const cone = new THREE.CylinderGeometry(0.38, Math.min(poolRadius * 0.56, 6.2), coneH, 12, 1, true);
    const cCount = cone.attributes.position.count;
    const cCols = new Float32Array(cCount * 3);
    for (let i = 0; i < cCount; i++) {
      cCols[i * 3] = r;
      cCols[i * 3 + 1] = g;
      cCols[i * 3 + 2] = b;
    }
    cone.setAttribute("color", new THREE.BufferAttribute(cCols, 3));
    cone.translate(headX, groundY + 0.08 + coneH * 0.5, headZ);
    this.nightBeamParts.push(cone);

    // Soft radial projected light pool flush over road/plaza surface beneath luminaire
    const pool = new THREE.CircleGeometry(poolRadius, 16);
    pool.rotateX(-Math.PI * 0.5);
    const pCount = pool.attributes.position.count;
    const pCols = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pCols[i * 3] = r;
      pCols[i * 3 + 1] = g;
      pCols[i * 3 + 2] = b;
    }
    pool.setAttribute("color", new THREE.BufferAttribute(pCols, 3));
    pool.translate(headX, groundY + 0.065, headZ);
    this.nightPoolParts.push(pool);

    // 3D crossed HDR bloom star-flare around the luminaire diffuser (visible from all 360° angles!)
    this.addBloomFlare(headX, headY - 0.08, headZ, flareSize, r, g, b);
  }

  addBloomFlare(
    x: number,
    y: number,
    z: number,
    size: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const angles = [0, Math.PI * 0.33, Math.PI * 0.66];
    for (const ang of angles) {
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateY(ang);
      const count = card.attributes.position.count;
      const cols = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        cols[i * 3] = r;
        cols[i * 3 + 1] = g;
        cols[i * 3 + 2] = b;
      }
      card.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      card.translate(x, y, z);
      this.nightFlareParts.push(card);
    }
  }

  addArchitecturalUplight(
    x: number,
    baseY: number,
    z: number,
    beaconX: number,
    beaconY: number,
    beaconZ: number,
    r = 1.0,
    g = 0.78,
    b = 0.34,
  ): void {
    // Upward dramatic monument spotlight cone (bright at island base -> soft fade up into night sky)
    const upH = 12.0;
    const cone = new THREE.CylinderGeometry(6.8, 3.6, upH, 16, 1, true);
    const uvAttr = cone.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      // Invert V so v=1.0 is at the bright uplight ring base and v=0.0 fades softly toward the sky!
      uvAttr.setY(i, 1.0 - uvAttr.getY(i));
    }
    const cCount = cone.attributes.position.count;
    const cCols = new Float32Array(cCount * 3);
    for (let i = 0; i < cCount; i++) {
      cCols[i * 3] = r;
      cCols[i * 3 + 1] = g;
      cCols[i * 3 + 2] = b;
    }
    cone.setAttribute("color", new THREE.BufferAttribute(cCols, 3));
    cone.translate(x, baseY + upH * 0.5, z);
    this.nightBeamParts.push(cone);

    // Wide golden uplight pool across the roundabout island garden & inner circulatory asphalt!
    const pool = new THREE.CircleGeometry(17.5, 22);
    pool.rotateX(-Math.PI * 0.5);
    const pCount = pool.attributes.position.count;
    const pCols = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pCols[i * 3] = r;
      pCols[i * 3 + 1] = g;
      pCols[i * 3 + 2] = b;
    }
    pool.setAttribute("color", new THREE.BufferAttribute(pCols, 3));
    pool.translate(x, baseY + 0.08, z);
    this.nightPoolParts.push(pool);

    // Radiant golden HDR flare crowning the statue's torch/beacon orb!
    this.addBloomFlare(beaconX, beaconY, beaconZ, 6.8, 1.0, 0.86, 0.48);
  }

  addTunnelPortalLightSpill(
    x: number,
    y: number,
    z: number,
    outX: number,
    outZ: number,
  ): void {
    // Subtle cool-white modern LED spill pool pouring cleanly from the tunnel mouth onto the threshold!
    const spill = new THREE.CircleGeometry(14.0, 20);
    spill.rotateX(-Math.PI * 0.5);
    const pCount = spill.attributes.position.count;
    const pCols = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pCols[i * 3] = 0.48;
      pCols[i * 3 + 1] = 0.58;
      pCols[i * 3 + 2] = 0.70;
    }
    spill.setAttribute("color", new THREE.BufferAttribute(pCols, 3));
    spill.translate(x + outX * 4.5, y + 0.08, z + outZ * 4.5);
    this.nightPoolParts.push(spill);
  }
}

/**
 * Computes exact lateral bounds [latLeft, latRight] for a route frame, smoothly tapering
 * from 0 width to full width across highway entrance/exit gore zones (taperStart / taperEnd)!
 */
function computeFrameLateralBounds(
  route: RoadRouteDef,
  distance: number,
  totalLen: number,
): { latLeft: number; latRight: number; isTapered: boolean; widthFrac: number } {
  const halfW = route.width * 0.5;
  let latLeft = -halfW;
  let latRight = halfW;
  let isTapered = false;
  let widthFrac = 1.0;

  if (route.taperStart && distance < route.taperStart.lengthMeters) {
    const raw = distance / Math.max(route.taperStart.lengthMeters, 1);
    const f = 0.03 + 0.97 * smoothstep01(raw);
    widthFrac = Math.min(widthFrac, f);
    isTapered = true;
    if (route.taperStart.anchorSide === "right") {
      latRight = halfW;
      latLeft = halfW - route.width * f;
    } else {
      latLeft = -halfW;
      latRight = -halfW + route.width * f;
    }
  }

  if (route.taperEnd && totalLen - distance < route.taperEnd.lengthMeters) {
    const raw = (totalLen - distance) / Math.max(route.taperEnd.lengthMeters, 1);
    const f = 0.03 + 0.97 * smoothstep01(raw);
    widthFrac = Math.min(widthFrac, f);
    isTapered = true;
    if (route.taperEnd.anchorSide === "right") {
      latRight = halfW;
      latLeft = halfW - route.width * f;
    } else {
      latLeft = -halfW;
      latRight = -halfW + route.width * f;
    }
  }

  return { latLeft, latRight, isTapered, widthFrac };
}

/**
 * Extrudes a 3D paved asphalt road slab along sampled frames with smooth tapered highway gores
 * and exact trimming at curved bell-mouth roundabout throats!
 */
function buildRoadRibbonGeometry(
  route: RoadRouteDef,
  frames: SampledRoadFrame[],
): THREE.BufferGeometry {
  const halfW = route.width * 0.5;
  const curbW = 0.45;
  const skirtDrop = route.followsMountain ? 5.2 : 0.24;

  const totalLen = frames[frames.length - 1].distance;
  const fromNode = getRoadNode(route.fromNode);
  const toNode = getRoadNode(route.toNode);

  const computeTrim = (node: RoadNodeDef): number => {
    if (node.plazaRadius <= 0) return 0;
    if (node.kind === "crossroads4") {
      // Meet the flush curved bell-mouth approach throat cleanly at plazaRadius + 9.8m!
      return node.plazaRadius + 9.8;
    }
    const chord = Math.sqrt(Math.max(0, node.plazaRadius * node.plazaRadius - halfW * halfW));
    return Math.max(0, chord - 1.4);
  };

  const trimStart = frames[0].pos.y < 1.0 ? computeTrim(fromNode) : 0;
  const trimEnd = frames[frames.length - 1].pos.y < 1.0 ? computeTrim(toNode) : 0;

  const ribbonFrames =
    trimStart + trimEnd < totalLen - 6 && (trimStart > 0.5 || trimEnd > 0.5)
      ? extractFramesByDistance(frames, trimStart, totalLen - trimEnd)
      : frames;

  const cols = 4;
  const rows = ribbonFrames.length;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i < rows; i++) {
    const f = ribbonFrames[i];
    const bounds = computeFrameLateralBounds(route, f.distance, totalLen);
    const edgeCurb = curbW * (0.25 + 0.75 * bounds.widthFrac);
    const profileOffsets = [
      { lat: bounds.latLeft - edgeCurb, up: -skirtDrop, u: -0.04 },
      { lat: bounds.latLeft, up: 0, u: 0.0 },
      { lat: bounds.latRight, up: 0, u: 1.0 },
      { lat: bounds.latRight + edgeCurb, up: -skirtDrop, u: 1.04 },
    ];

    for (let j = 0; j < cols; j++) {
      const p = profileOffsets[j];
      const idx = i * cols + j;
      positions[idx * 3] = f.pos.x + f.right.x * p.lat + f.up.x * p.up;
      positions[idx * 3 + 1] = f.pos.y + f.right.y * p.lat + f.up.y * p.up;
      positions[idx * 3 + 2] = f.pos.z + f.right.z * p.lat + f.up.z * p.up;
      uvs[idx * 2] = p.u;
      uvs[idx * 2 + 1] = f.distance;
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = (i + 1) * cols + j;
      const d = (i + 1) * cols + j + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to sweep a constant-width rectangular cross-section along frames.
 */
function buildSweptBoxStrip(
  frames: SampledRoadFrame[],
  latLeft: number,
  latRight: number,
  upBottom: number,
  upTop: number,
): THREE.BufferGeometry {
  return buildVariableSweptBoxStrip(
    frames,
    () => ({ latLeft, latRight }),
    upBottom,
    upTop,
  );
}

/**
 * Sweeps a variable-width rectangular cross-section (used for tapered concrete bridge box-girders
 * and smoothly curving outer Jersey parapets along highway entrance/exit gore tapers!).
 */
function buildVariableSweptBoxStrip(
  frames: SampledRoadFrame[],
  boundsFn: (f: SampledRoadFrame) => { latLeft: number; latRight: number },
  upBottom: number,
  upTop: number,
): THREE.BufferGeometry {
  const n = frames.length;
  if (n < 2) return safeMerge([]);

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    u0: number,
    u1: number,
  ) => {
    positions.push(
      a.x, a.y, a.z,
      b.x, b.y, b.z,
      c.x, c.y, c.z,
      a.x, a.y, a.z,
      c.x, c.y, c.z,
      d.x, d.y, d.z,
    );
    uvs.push(0, u0, 1, u0, 1, u1, 0, u0, 1, u1, 0, u1);
  };

  const pt = (f: SampledRoadFrame, lat: number, up: number) =>
    new THREE.Vector3(
      f.pos.x + f.right.x * lat + f.up.x * up,
      f.pos.y + f.right.y * lat + f.up.y * up,
      f.pos.z + f.right.z * lat + f.up.z * up,
    );

  const facePairs: [number, number][] = [
    [1, 0],
    [2, 1],
    [3, 2],
    [0, 3],
  ];

  for (let i = 0; i < n - 1; i++) {
    const f0 = frames[i];
    const f1 = frames[i + 1];
    const b0 = boundsFn(f0);
    const b1 = boundsFn(f1);
    const c0 = [
      { lat: b0.latLeft, up: upBottom },
      { lat: b0.latRight, up: upBottom },
      { lat: b0.latRight, up: upTop },
      { lat: b0.latLeft, up: upTop },
    ];
    const c1 = [
      { lat: b1.latLeft, up: upBottom },
      { lat: b1.latRight, up: upBottom },
      { lat: b1.latRight, up: upTop },
      { lat: b1.latLeft, up: upTop },
    ];
    for (const [k0, k1] of facePairs) {
      const a = pt(f0, c0[k0].lat, c0[k0].up);
      const b = pt(f0, c0[k1].lat, c0[k1].up);
      const c = pt(f1, c1[k1].lat, c1[k1].up);
      const d = pt(f1, c1[k0].lat, c1[k0].up);
      pushQuad(a, b, c, d, f0.distance, f1.distance);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds a composite multi-part architectural street lightpole with global deduplication!
 */
function addCompositeLightpole(
  x: number,
  baseY: number,
  z: number,
  armDirX: number,
  armDirZ: number,
  twinArm: boolean,
  mastHeight: number,
  concreteParts: THREE.BufferGeometry[],
  metalParts: THREE.BufferGeometry[],
  lampParts: THREE.BufferGeometry[],
  registry?: LightpoleRegistry,
  minSpacing = 30.0,
  allowCrossroadsEdge = false,
): boolean {
  if (registry) {
    if (!registry.canPlace(x, baseY, z, minSpacing, allowCrossroadsEdge)) {
      return false;
    }
    registry.register(x, baseY, z);
  }

  const yaw = Math.atan2(armDirX, armDirZ);

  const collar = new THREE.CylinderGeometry(0.26, 0.34, 0.62, 8);
  collar.translate(x, baseY + 0.31, z);
  concreteParts.push(collar);

  const mast = new THREE.CylinderGeometry(0.10, 0.18, mastHeight, 8);
  setConstantUvX(mast, 0.2);
  mast.translate(x, baseY + mastHeight * 0.5 + 0.34, z);
  metalParts.push(mast);

  const cap = new THREE.CylinderGeometry(0.06, 0.12, 0.24, 8);
  setConstantUvX(cap, 0.2);
  cap.translate(x, baseY + mastHeight + 0.46, z);
  metalParts.push(cap);

  const addArm = (sign: 1 | -1) => {
    const reach = twinArm ? 2.15 : 2.45;
    const dx = armDirX * sign;
    const dz = armDirZ * sign;
    const armY = baseY + mastHeight + 0.16;

    const arm = new THREE.BoxGeometry(0.11, 0.12, reach);
    setConstantUvX(arm, 0.2);
    arm.rotateX(-0.14);
    arm.rotateY(yaw + (sign < 0 ? Math.PI : 0));
    arm.translate(x + dx * (reach * 0.5), armY + 0.14, z + dz * (reach * 0.5));
    metalParts.push(arm);

    const headX = x + dx * reach;
    const headY = armY + 0.32;
    const headZ = z + dz * reach;
    const head = new THREE.BoxGeometry(0.46, 0.14, 0.92);
    setConstantUvX(head, 0.2);
    head.rotateY(yaw + (sign < 0 ? Math.PI : 0));
    head.translate(headX, headY, headZ);
    metalParts.push(head);

    const lens = new THREE.BoxGeometry(0.36, 0.08, 0.72);
    lens.rotateY(yaw + (sign < 0 ? Math.PI : 0));
    lens.translate(headX, headY - 0.09, headZ);
    lampParts.push(lens);

    if (registry) {
      // Rich warm golden-amber urban streetlamp beam, projected asphalt pool, and HDR bloom flare!
      registry.addLuminaireGlow(
        headX,
        headY - 0.09,
        headZ,
        baseY,
        1.0,
        0.74,
        0.32,
        twinArm ? 11.4 : 10.2,
        4.2,
      );
    }
  };

  addArm(1);
  if (twinArm) {
    addArm(-1);
  }
  return true;
}

/**
 * Helper to create a curved 3D V-folded botanical leaf-sprig quad (gives realistic parallax depth from every angle!).
 */
function createFoldedSprigCard(width: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    // Gentle organic cup/fold so the sprig looks genuinely 3D rather than a flat billboard
    const foldZ = -Math.abs(px) * 0.28 - (py / Math.max(height, 0.01)) * (py / Math.max(height, 0.01)) * 0.18 * height;
    pos.setZ(i, foldZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to add a tapered woody cylinder segment connecting world points `a` -> `b` (for trunks & branches!).
 */
function addBranchSegment(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rBottom: number,
  rTop: number,
  radialSegs: number,
  woodBarkParts: THREE.BufferGeometry[],
): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 0.05) return;

  const cyl = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegs, 1, false);
  // Align +Y cylinder axis along `dir`
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
  cyl.applyQuaternion(quat);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  cyl.translate(mid.x, mid.y, mid.z);
  woodBarkParts.push(cyl);
}

const FLOWER_PALETTE: readonly [number, number, number][] = [
  [0.98, 0.34, 0.58], // Magenta-rose bougainvillea / sakura pink
  [1.00, 0.82, 0.14], // Golden cassia / marigold yellow
  [1.00, 0.48, 0.22], // Coral-vermilion hibiscus orange
  [0.98, 0.94, 0.88], // Warm ivory-white jasmine
  [0.82, 0.48, 0.96], // Jacaranda lavender-violet
];

/**
 * Adds a crossed 3D flowering blossom cluster at (x, y, z) tinted with rich botanical flower color!
 */
function addFlowerCluster(
  x: number,
  y: number,
  z: number,
  size: number,
  seed: number,
  paletteIdx: number,
  flowerParts: THREE.BufferGeometry[],
): void {
  const [cr, cg, cb] = FLOWER_PALETTE[Math.abs(paletteIdx) % FLOWER_PALETTE.length];
  const baseYaw = deterministicHash(seed) * Math.PI * 2;
  for (let k = 0; k < 2; k++) {
    const card = createFoldedSprigCard(size, size);
    card.rotateX((deterministicHash(seed + k * 3.1) - 0.5) * 0.95);
    card.rotateY(baseYaw + k * Math.PI * 0.52);
    card.translate(x, y, z);
    setConstantColor(card, cr, cg, cb);
    flowerParts.push(card);
  }
}

/**
 * Adds a dense natural multi-card leafy shrub (replaces smooth uniform green balls!) with optional blossoms!
 */
function addLeafyShrubCluster(
  x: number,
  baseY: number,
  z: number,
  radius: number,
  seed: number,
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
  withFlowers: boolean,
  flowerPaletteIdx: number,
): void {
  const cardCount = 5;
  const baseRot = deterministicHash(seed) * Math.PI * 2;
  for (let i = 0; i < cardCount; i++) {
    const ang = baseRot + (i / cardCount) * Math.PI * 2;
    const tilt = 0.25 + deterministicHash(seed + i * 4.3) * 0.52;
    const w = radius * (1.28 + deterministicHash(seed + i * 7.1) * 0.35);
    const h = radius * (1.18 + deterministicHash(seed + i * 2.9) * 0.30);
    const card = createFoldedSprigCard(w, h);
    card.rotateX(tilt);
    card.rotateY(ang);
    card.translate(
      x + Math.cos(ang) * radius * 0.24,
      baseY + h * 0.42,
      z + Math.sin(ang) * radius * 0.24,
    );
    leafParts.push(card);
  }
  // Top crown sprig capping the shrub horizontally
  const crown = createFoldedSprigCard(radius * 1.35, radius * 1.25);
  crown.rotateX(-Math.PI * 0.42);
  crown.rotateY(baseRot + 0.7);
  crown.translate(x, baseY + radius * 0.82, z);
  leafParts.push(crown);

  if (withFlowers) {
    const fCount = 2;
    for (let f = 0; f < fCount; f++) {
      const fang = baseRot + f * 2.6 + 0.5;
      addFlowerCluster(
        x + Math.cos(fang) * radius * 0.45,
        baseY + radius * (0.68 + f * 0.18),
        z + Math.sin(fang) * radius * 0.45,
        radius * 0.62,
        seed + f * 17.3,
        flowerPaletteIdx,
        flowerParts,
      );
    }
  }
}

/**
 * Adds a REALISTIC multi-branch boulevard tree:
 * - Root-flared, subtly curved 3-segment furrowed-bark trunk (`woodBarkGeo`)
 * - 5 primary spreading structural boughs + 2 forked secondary limbs per bough (`woodBarkGeo`)
 * - 36 individual alpha-cutout serrated botanical leaf-sprig cards (`leafCardsGeo`)
 * - Ornamental flowering blossoms (`flowerGeo`) nestled organically throughout the outer canopy!
 */
function addRealisticBoulevardTree(
  x: number,
  baseY: number,
  z: number,
  scale: number,
  seed: number,
  woodBarkParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
): void {
  const s = scale;
  const leanX = (deterministicHash(seed + 1.3) - 0.5) * 0.34 * s;
  const leanZ = (deterministicHash(seed + 2.7) - 0.5) * 0.34 * s;

  // 1. Tall, clearly visible root-flared organic 3-segment furrowed-bark trunk
  const p0 = new THREE.Vector3(x, baseY, z);
  const p1 = new THREE.Vector3(x + leanX * 0.30, baseY + 1.25 * s, z + leanZ * 0.30);
  const p2 = new THREE.Vector3(x + leanX * 0.78, baseY + 2.55 * s, z + leanZ * 0.78);
  const p3 = new THREE.Vector3(x + leanX * 1.05, baseY + 3.35 * s, z + leanZ * 1.05);

  addBranchSegment(p0, p1, 0.32 * s, 0.22 * s, 7, woodBarkParts);
  addBranchSegment(p1, p2, 0.22 * s, 0.165 * s, 7, woodBarkParts);
  addBranchSegment(p2, p3, 0.165 * s, 0.105 * s, 6, woodBarkParts);

  const leafTipCenters: THREE.Vector3[] = [
    new THREE.Vector3(p3.x, p3.y + 0.65 * s, p3.z),
  ];

  // 2. Five wide-spreading structural boughs + forked secondary limbs for an authentic broad umbrella canopy!
  const boughCount = 5;
  const baseAz = deterministicHash(seed + 5.1) * Math.PI * 2;
  const treeFlowerColor = Math.floor(deterministicHash(seed + 9.4) * FLOWER_PALETTE.length);

  for (let b = 0; b < boughCount; b++) {
    const az = baseAz + (b / boughCount) * Math.PI * 2 + (deterministicHash(seed + b * 7.1) - 0.5) * 0.42;
    const attachT = 0.58 + (b / boughCount) * 0.40;
    const startPt = new THREE.Vector3().lerpVectors(p1, p3, attachT);

    // Wide spreading horizontal reach (pitch 0.24..0.54 rad = graceful outward spreading crown!)
    const bLen = (1.65 + deterministicHash(seed + b * 3.7) * 0.65) * s;
    const pitch = 0.24 + deterministicHash(seed + b * 5.9) * 0.30;
    const bEnd = new THREE.Vector3(
      startPt.x + Math.cos(az) * Math.cos(pitch) * bLen,
      startPt.y + Math.sin(pitch) * bLen,
      startPt.z + Math.sin(az) * Math.cos(pitch) * bLen,
    );

    addBranchSegment(startPt, bEnd, 0.115 * s, 0.058 * s, 5, woodBarkParts);
    leafTipCenters.push(bEnd.clone());

    // Two wide forked secondary limbs radiating off each primary bough!
    for (const forkSign of [-1, 1] as const) {
      const fAz = az + forkSign * (0.52 + deterministicHash(seed + b * 11 + forkSign) * 0.26);
      const fPitch = pitch + 0.10 + deterministicHash(seed + b * 13 + forkSign) * 0.24;
      const fLen = (0.95 + deterministicHash(seed + b * 17 + forkSign) * 0.42) * s;
      const fStart = new THREE.Vector3().lerpVectors(startPt, bEnd, 0.58);
      const fEnd = new THREE.Vector3(
        fStart.x + Math.cos(fAz) * Math.cos(fPitch) * fLen,
        fStart.y + Math.sin(fPitch) * fLen,
        fStart.z + Math.sin(fAz) * Math.cos(fPitch) * fLen,
      );
      addBranchSegment(fStart, fEnd, 0.058 * s, 0.025 * s, 4, woodBarkParts);
      leafTipCenters.push(fEnd);
    }
  }

  // 3. Layered individual serrated botanical leaf-sprig cards crowning EVERY branch tip
  for (let c = 0; c < leafTipCenters.length; c++) {
    const tip = leafTipCenters[c];
    const cardsHere = c === 0 ? 4 : 2;
    for (let k = 0; k < cardsHere; k++) {
      const h = (1.58 + deterministicHash(seed + c * 19 + k * 7.3) * 0.62) * s;
      const w = h * 0.98;
      const card = createFoldedSprigCard(w, h);
      const rx = (deterministicHash(seed + c * 5.3 + k * 11.1) - 0.5) * 1.25;
      const ry = deterministicHash(seed + c * 8.9 + k * 4.7) * Math.PI * 2;
      const rz = (deterministicHash(seed + c * 3.1 + k * 9.7) - 0.5) * 0.95;
      card.rotateX(rx);
      card.rotateY(ry);
      card.rotateZ(rz);
      card.translate(
        tip.x + (deterministicHash(seed + c * 13 + k) - 0.5) * 0.42 * s,
        tip.y + (deterministicHash(seed + c * 15 + k) - 0.25) * 0.35 * s,
        tip.z + (deterministicHash(seed + c * 21 + k) - 0.5) * 0.42 * s,
      );
      leafParts.push(card);
    }

    // 4. Vivid ornamental flowering blossoms perched visibly on outer sunlit crown tips!
    if (c > 0 && c % 2 === 1) {
      addFlowerCluster(
        tip.x + (deterministicHash(seed + c * 29) - 0.5) * 0.38 * s,
        tip.y + 0.32 * s,
        tip.z + (deterministicHash(seed + c * 31) - 0.5) * 0.38 * s,
        0.88 * s,
        seed + c * 41,
        treeFlowerColor,
        flowerParts,
      );
    }
  }
}

/**
 * Builds raised concrete planter dividers filled with realistic leafy shrubs, blooming flower clusters,
 * multi-branch boulevard trees, and clean non-overlapping street lightpoles (center median twin-arms ONLY
 * on divided avenues — zero redundant outer curb clutter!).
 */
function buildPlantedMediansAndLightpoles(
  route: RoadRouteDef,
  frames: SampledRoadFrame[],
  concreteParts: THREE.BufferGeometry[],
  foliageParts: THREE.BufferGeometry[],
  woodBarkParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
  metalParts: THREE.BufferGeometry[],
  lampParts: THREE.BufferGeometry[],
  poleRegistry: LightpoleRegistry,
): void {
  const totalLen = frames[frames.length - 1].distance;
  const halfW = route.width * 0.5;
  const tunnelSpec = MOUNTAIN_TUNNELS.find((t) => t.routeId === route.id);

  const isInsideTunnel = (t: number) =>
    tunnelSpec ? t >= tunnelSpec.startT - 0.025 && t <= tunnelSpec.endT + 0.025 : false;

  // 1. Planted Green Median Dividers + U-Turn Openings + Twin-Arm Center Lightpoles
  if (route.hasPlantedMedian) {
    const { spans } = computePlantedMedianSpans(route, frames);
    const planterHalfW = route.style === "expressway6" ? 1.15 : 1.05;
    const hedgeHalfW = planterHalfW - 0.28;

    for (let sIdx = 0; sIdx < spans.length; sIdx++) {
      const span = spans[sIdx];
      const subFrames = extractFramesByDistance(frames, span.startDist, span.endDist);
      if (subFrames.length < 2) continue;

      // Raised beveled architectural concrete planter curb
      concreteParts.push(
        buildSweptBoxStrip(subFrames, -planterHalfW, planterHalfW, -0.02, 0.42),
      );
      const startF = subFrames[0];
      const endF = subFrames[subFrames.length - 1];
      for (const noseF of [startF, endF]) {
        const noseCap = new THREE.CylinderGeometry(planterHalfW, planterHalfW + 0.08, 0.43, 10);
        noseCap.translate(noseF.pos.x, noseF.pos.y + 0.205, noseF.pos.z);
        concreteParts.push(noseCap);
      }

      // Lush groundcover soil/grass strip atop the planter bed
      foliageParts.push(
        buildSweptBoxStrip(subFrames, -hedgeHalfW, hedgeHalfW, 0.43, 0.68),
      );

      // Natural varied leafy shrub clusters + vibrant flowers along the planted median!
      const spanLen = span.endDist - span.startDist;
      const shrubStep = 4.8;
      let bushIdx = 0;
      for (let d = span.startDist + 2.4; d <= span.endDist - 2.4; d += shrubStep) {
        const f = sampleFrameAtDistance(frames, d);
        bushIdx++;
        const hSeed = d * 0.19 + sIdx * 13.7;
        const r = 0.62 + deterministicHash(hSeed) * 0.34;
        const latJitter = (deterministicHash(hSeed + 4.1) - 0.5) * 0.36;
        addLeafyShrubCluster(
          f.pos.x + f.right.x * latJitter,
          f.pos.y + 0.56,
          f.pos.z + f.right.z * latJitter,
          r,
          hSeed,
          leafParts,
          flowerParts,
          bushIdx % 2 === 0,
          (bushIdx + sIdx) % FLOWER_PALETTE.length,
        );
      }

      // Multi-branch boulevard trees with bark, spreading branches, leaves & blossoms!
      if (spanLen >= 28) {
        const treeStep = 28;
        for (let d = span.startDist + 14; d <= span.endDist - 14; d += treeStep) {
          const f = sampleFrameAtDistance(frames, d);
          const scale = 1.05 + deterministicHash(d * 0.31 + sIdx * 5.3) * 0.30;
          addRealisticBoulevardTree(
            f.pos.x,
            f.pos.y + 0.48,
            f.pos.z,
            scale,
            d + sIdx * 19,
            woodBarkParts,
            leafParts,
            flowerParts,
          );
        }
      }

      // Majestic mature broad-canopy flowering roadside avenue trees strictly outside curbs (AV-01, AV-02, AV-04A)!
      if (route.id === "AV-01" || route.id === "AV-02" || route.id === "AV-04A") {
        for (let d = span.startDist + 16; d <= span.endDist - 16; d += 38) {
          const f = sampleFrameAtDistance(frames, d);
          // Skip near underpass trench or elevated viaduct piers
          if (Math.abs(f.pos.x + 82) < 22 && f.pos.z > -165 && f.pos.z < -40) continue;
          if (Math.abs(f.pos.x - 10) < 28 && Math.abs(f.pos.z + 135) < 26) continue;
          const side: 1 | -1 = Math.round(d / 38) % 2 === 0 ? 1 : -1;
          const lat = side * (halfW + 4.8);
          const tx = f.pos.x + f.right.x * lat;
          const tz = f.pos.z + f.right.z * lat;
          const sMature = 1.38 + deterministicHash(d * 0.71 + sIdx * 11) * 0.34;
          // Raised circular stone tree well on sidewalk
          const well = new THREE.CylinderGeometry(1.15, 1.25, 0.28, 12);
          well.translate(tx, 0.14, tz);
          concreteParts.push(well);
          addRealisticBoulevardTree(
            tx,
            0.22,
            tz,
            sMature,
            d * 1.7 + sIdx * 23,
            woodBarkParts,
            leafParts,
            flowerParts,
          );
        }
      }

      // Clean twin-arm median lightpoles ONLY (kept >= 44m apart inside long medians, zero curb doubling!)
      const poleDists: number[] = [];
      if (spanLen < 48) {
        poleDists.push((span.startDist + span.endDist) * 0.5);
      } else {
        poleDists.push(span.startDist + 5.0);
        poleDists.push(span.endDist - 5.0);
        const innerLen = spanLen - 10.0;
        const spacing = Math.max(route.lightpoleSpacing, 48);
        const midCount = Math.floor(innerLen / spacing) - 1;
        for (let k = 1; k <= midCount; k++) {
          poleDists.push(span.startDist + 5.0 + (innerLen * k) / (midCount + 1));
        }
      }

      for (const pd of poleDists) {
        const pf = sampleFrameAtDistance(frames, pd);
        addCompositeLightpole(
          pf.pos.x,
          pf.pos.y + 0.38,
          pf.pos.z,
          pf.right.x,
          pf.right.z,
          true,
          8.6,
          concreteParts,
          metalParts,
          lampParts,
          poleRegistry,
          36.0,
        );
      }
    }
  }

  // 2. Shoulder / Elevated Viaduct / Single-Carriageway Lightpoles
  //    (Skipped on flat divided avenues that already have clean twin-arm center median poles!)
  if (route.lightpoleSpacing > 0 && (!route.hasPlantedMedian || route.hasBridgeStructure)) {
    const startMargin = route.taperStart ? route.taperStart.lengthMeters + 16 : 42;
    const endMargin = route.taperEnd ? route.taperEnd.lengthMeters + 16 : 42;
    const spacing = Math.max(route.lightpoleSpacing, 52);

    let idx = 0;
    for (let d = startMargin; d <= totalLen - endMargin; d += spacing) {
      const f = sampleFrameAtDistance(frames, d);
      idx++;

      if (isInsideTunnel(f.t)) continue;
      if (route.isUnderpass && f.pos.y < -0.5) continue;

      if (route.style === "expressway6" && f.pos.y > 1.35) {
        // Elevated Expressway Viaduct: clean twin-arm lightpoles atop central concrete barrier
        addCompositeLightpole(
          f.pos.x,
          f.pos.y + 0.88,
          f.pos.z,
          f.right.x,
          f.right.z,
          true,
          8.8,
          concreteParts,
          metalParts,
          lampParts,
          poleRegistry,
          44.0,
        );
      } else if (!route.hasPlantedMedian) {
        // Single-carriageway roads, flyovers, mountain passes & exit ramps: clean staggered single-arm curb poles
        const side: 1 | -1 = idx % 2 === 0 ? 1 : -1;
        const latOffset = side * (halfW + 0.85);
        const px = f.pos.x + f.right.x * latOffset;
        const pz = f.pos.z + f.right.z * latOffset;
        const baseY = route.followsMountain ? f.pos.y - 0.1 : f.pos.y;
        addCompositeLightpole(
          px,
          baseY,
          pz,
          -f.right.x * side,
          -f.right.z * side,
          false,
          8.0,
          concreteParts,
          metalParts,
          lampParts,
          poleRegistry,
          38.0,
        );
      }
    }
  }
}

/**
 * Builds concrete bridge decks (tapered smoothly across highway gores!), curving outer Jersey parapets
 * (zero blunt rectangular end caps!), tapered T-piers (skipped inside taper noses & road crossings!),
 * mountain guardrails, and recessed underpass retaining walls.
 */
function buildRouteConcreteStructures(
  route: RoadRouteDef,
  frames: SampledRoadFrame[],
  concreteParts: THREE.BufferGeometry[],
): void {
  const halfW = route.width * 0.5;
  const totalLen = frames[frames.length - 1].distance;

  if (route.hasBridgeStructure) {
    let run: SampledRoadFrame[] = [];
    const flushRun = () => {
      if (run.length < 3) {
        run = [];
        return;
      }
      const deckBottom = route.style === "expressway6" ? -1.55 : -1.25;
      const deckTop = route.style === "expressway6" ? -0.22 : -0.26;

      // Variable-width concrete box-girder underside matches tapered gore edges 1:1!
      concreteParts.push(
        buildVariableSweptBoxStrip(
          run,
          (f) => {
            const b = computeFrameLateralBounds(route, f.distance, totalLen);
            const pad = 0.45 * (0.2 + 0.8 * b.widthFrac);
            return { latLeft: b.latLeft - pad, latRight: b.latRight + pad };
          },
          deckBottom,
          deckTop,
        ),
      );

      // Left & right Jersey parapets follow the exact tapered outer edge & open seamlessly across gore zones!
      const openings = route.parapetOpenings ?? [];
      const emitSideParapet = (side: "left" | "right") => {
        const isOpenAt = (z: number) =>
          openings.some((op) => op.side === side && z >= op.zMin && z <= op.zMax);

        let seg: SampledRoadFrame[] = [];
        const flushSeg = () => {
          if (seg.length >= 2) {
            concreteParts.push(
              buildVariableSweptBoxStrip(
                seg,
                (f) => {
                  const b = computeFrameLateralBounds(route, f.distance, totalLen);
                  if (side === "left") {
                    return { latLeft: b.latLeft - 0.65, latRight: b.latLeft + 0.05 };
                  }
                  return { latLeft: b.latRight - 0.05, latRight: b.latRight + 0.65 };
                },
                -0.32,
                0.98,
              ),
            );
          }
          seg = [];
        };
        for (const f of run) {
          if (isOpenAt(f.pos.z)) {
            flushSeg();
          } else {
            seg.push(f);
          }
        }
        flushSeg();
      };

      emitSideParapet("left");
      emitSideParapet("right");

      if (route.style === "expressway6") {
        concreteParts.push(buildSweptBoxStrip(run, -0.58, 0.58, -0.04, 0.94));
      }

      let lastPierDist = run[0].distance - 18;
      for (let i = 2; i < run.length - 2; i++) {
        const f = run[i];
        if (f.pos.y < 3.0) continue;
        if (f.distance - lastPierDist < 34) continue;

        // NEVER place piers inside tapered ramp gore noses beside EX-02!
        if (route.taperStart && f.distance < route.taperStart.lengthMeters + 8) continue;
        if (route.taperEnd && totalLen - f.distance < route.taperEnd.lengthMeters + 8) continue;

        const overAv01 = Math.abs(f.pos.z + 135) < 18 && f.pos.x > -38 && f.pos.x < 48;
        const overAv06 = Math.abs(f.pos.z + 650) < 18 && Math.abs(f.pos.x + 45) < 24;
        const overAv03B = Math.abs(f.pos.z + 595) < 18 && Math.abs(f.pos.x + 40) < 26;
        const overAv03A = Math.abs(f.pos.x + 148) < 18 && Math.abs(f.pos.z + 328) < 22;
        const nearUnderpass = Math.abs(f.pos.x + 82) < 12 && f.pos.z > -240 && f.pos.z < 10;
        if (overAv01 || overAv06 || overAv03B || overAv03A || nearUnderpass) continue;

        lastPierDist = f.distance;

        const pierHeight = f.pos.y - 1.25;
        if (pierHeight <= 0.8) continue;

        const yaw = Math.atan2(f.tangent.x, f.tangent.z);
        const shaftRadius = route.width > 18 ? 1.55 : 0.98;
        const shaft = new THREE.CylinderGeometry(
          shaftRadius * 0.86,
          shaftRadius * 1.08,
          pierHeight,
          10,
        );
        shaft.translate(f.pos.x, pierHeight * 0.5, f.pos.z);
        concreteParts.push(shaft);

        const plinth = new THREE.BoxGeometry(
          shaftRadius * 3.1,
          0.65,
          shaftRadius * 3.1,
        );
        plinth.rotateY(yaw);
        plinth.translate(f.pos.x, 0.32, f.pos.z);
        concreteParts.push(plinth);

        const capW = Math.max(route.width * 0.78, 5.4);
        const cap = new THREE.BoxGeometry(capW, 1.05, 2.35);
        cap.rotateY(yaw);
        cap.translate(f.pos.x, f.pos.y - 1.75, f.pos.z);
        concreteParts.push(cap);
      }

      run = [];
    };

    for (const f of frames) {
      if (f.pos.y > 1.35) {
        run.push(f);
      } else {
        flushRun();
      }
    }
    flushRun();
  }

  // 2. Mountain highway roadside guardrails along climbs & switchbacks
  if (route.followsMountain) {
    let run: SampledRoadFrame[] = [];
    const flushMountainRun = () => {
      if (run.length < 3) {
        run = [];
        return;
      }
      concreteParts.push(
        buildSweptBoxStrip(run, -(halfW + 0.48), -(halfW + 0.04), -0.4, 0.78),
      );
      concreteParts.push(
        buildSweptBoxStrip(run, halfW + 0.04, halfW + 0.48, -0.4, 0.78),
      );
      run = [];
    };

    for (const f of frames) {
      if (f.pos.y > 3.2) {
        run.push(f);
      } else {
        flushMountainRun();
      }
    }
    flushMountainRun();
  }

  // 3. Recessed Underway (UW-01) concrete retaining walls & box-culvert deck beneath Crescent Central Ave
  if (route.isUnderpass) {
    const sunkenFrames = frames.filter((f) => f.pos.y < -0.1);
    if (sunkenFrames.length >= 3) {
      const buildWall = (side: -1 | 1) => {
        const innerLat = side * (halfW + 0.22);
        const outerLat = side * (halfW + 1.15);
        const positions: number[] = [];
        const uvs: number[] = [];

        const pushQuad = (
          a: THREE.Vector3,
          b: THREE.Vector3,
          c: THREE.Vector3,
          d: THREE.Vector3,
          u0: number,
          u1: number,
        ) => {
          positions.push(
            a.x, a.y, a.z,
            b.x, b.y, b.z,
            c.x, c.y, c.z,
            a.x, a.y, a.z,
            c.x, c.y, c.z,
            d.x, d.y, d.z,
          );
          uvs.push(0, u0, 1, u0, 1, u1, 0, u0, 1, u1, 0, u1);
        };

        const computeWallTopY = (idx: number, z: number): number => {
          if (Math.abs(z - UNDERPASS_TRENCH.bridgeCenterZ) < 13.0) return -0.08;
          const edgeDist = Math.min(idx, sunkenFrames.length - 1 - idx);
          const ramp = Math.min(1, edgeDist / 5);
          return 0.36 * ramp * ramp * (3 - 2 * ramp);
        };

        for (let i = 0; i < sunkenFrames.length - 1; i++) {
          const f0 = sunkenFrames[i];
          const f1 = sunkenFrames[i + 1];
          const topY0 = computeWallTopY(i, f0.pos.z);
          const topY1 = computeWallTopY(i + 1, f1.pos.z);
          const bot0 = f0.pos.y - 0.35;
          const bot1 = f1.pos.y - 0.35;

          const inBot0 = new THREE.Vector3(f0.pos.x + f0.right.x * innerLat, bot0, f0.pos.z + f0.right.z * innerLat);
          const inTop0 = new THREE.Vector3(f0.pos.x + f0.right.x * innerLat, topY0, f0.pos.z + f0.right.z * innerLat);
          const inTop1 = new THREE.Vector3(f1.pos.x + f1.right.x * innerLat, topY1, f1.pos.z + f1.right.z * innerLat);
          const inBot1 = new THREE.Vector3(f1.pos.x + f1.right.x * innerLat, bot1, f1.pos.z + f1.right.z * innerLat);

          const outTop0 = new THREE.Vector3(f0.pos.x + f0.right.x * outerLat, topY0, f0.pos.z + f0.right.z * outerLat);
          const outTop1 = new THREE.Vector3(f1.pos.x + f1.right.x * outerLat, topY1, f1.pos.z + f1.right.z * outerLat);

          if (side === 1) {
            pushQuad(inBot0, inTop0, inTop1, inBot1, f0.distance, f1.distance);
            pushQuad(inTop0, outTop0, outTop1, inTop1, f0.distance, f1.distance);
          } else {
            pushQuad(inTop0, inBot0, inBot1, inTop1, f0.distance, f1.distance);
            pushQuad(outTop0, inTop0, inTop1, outTop1, f0.distance, f1.distance);
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
      };

      concreteParts.push(buildWall(-1));
      concreteParts.push(buildWall(1));

      const portalCross = sunkenFrames.reduce((best, f) =>
        Math.abs(f.pos.z - UNDERPASS_TRENCH.bridgeCenterZ) <
        Math.abs(best.pos.z - UNDERPASS_TRENCH.bridgeCenterZ)
          ? f
          : best,
      );
      const yaw = Math.atan2(portalCross.tangent.x, portalCross.tangent.z);
      const roofSlab = new THREE.BoxGeometry(
        UNDERPASS_TRENCH.halfWidth * 2.15,
        0.74,
        24.0,
      );
      roofSlab.rotateY(yaw);
      roofSlab.translate(portalCross.pos.x, -0.35, portalCross.pos.z);
      concreteParts.push(roofSlab);
    }
  }
}

/**
 * Adds a huge industrial brushed-steel tunnel ceiling jet ventilation fan
 * using a RIGHT-HANDED orthonormal basis (det = +1) so faces never invert!
 */
function addTunnelJetFan(
  frame: SampledRoadFrame,
  latOffset: number,
  archHeight: number,
  metalParts: THREE.BufferGeometry[],
): void {
  const fanR = 0.96;
  const fanLen = 4.2;
  const fanCenterY = archHeight - 1.85; // 9.55m center inside 11.4m vault -> 8.59m road clearance & clean ceiling gap!

  // Right-handed orthonormal basis: X = right, Y = up, Z = -tangent (det = +1!)
  const xAxis = new THREE.Vector3(frame.right.x, 0, frame.right.z).normalize();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(-frame.tangent.x, 0, -frame.tangent.z).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  basis.setPosition(
    frame.pos.x + frame.right.x * latOffset,
    frame.pos.y + fanCenterY,
    frame.pos.z + frame.right.z * latOffset,
  );

  // 1. Massive cylindrical brushed-stainless-steel outer duct shroud (uv.x = 0.40 -> bright brushed steel!)
  const duct = new THREE.CylinderGeometry(fanR, fanR, fanLen, 18, 1, true);
  duct.rotateX(Math.PI * 0.5);
  setConstantUvX(duct, 0.40);
  duct.applyMatrix4(basis);
  metalParts.push(duct);

  // 2. Heavy rolled steel inlet & outlet flange rings
  for (const zEnd of [-fanLen * 0.49, fanLen * 0.49]) {
    const flange = new THREE.TorusGeometry(fanR + 0.05, 0.095, 8, 20);
    flange.translate(0, 0, zEnd);
    setConstantUvX(flange, 0.44);
    flange.applyMatrix4(basis);
    metalParts.push(flange);
  }

  // 3. Twin heavy steel suspension brackets anchored cleanly upward into the concrete vault
  for (const zBr of [-fanLen * 0.30, fanLen * 0.30]) {
    for (const xSide of [-0.58, 0.58]) {
      const hanger = new THREE.BoxGeometry(0.14, 1.35, 0.20);
      hanger.translate(xSide, fanR + 0.52, zBr);
      setConstantUvX(hanger, 0.20);
      hanger.applyMatrix4(basis);
      metalParts.push(hanger);
    }
  }

  // 4. Central turbine motor nacelle
  const hub = new THREE.CylinderGeometry(0.32, 0.32, 2.0, 12);
  hub.rotateX(Math.PI * 0.5);
  setConstantUvX(hub, 0.22);
  hub.applyMatrix4(basis);
  metalParts.push(hub);

  // 5. Six pitched industrial rotor fan blades inside the duct
  for (let b = 0; b < 6; b++) {
    const ang = (b / 6) * Math.PI * 2;
    const blade = new THREE.BoxGeometry(0.18, fanR - 0.16, 0.38);
    blade.rotateY(0.55);
    blade.translate(0, (fanR - 0.16) * 0.5 + 0.14, 0);
    blade.rotateZ(ang);
    setConstantUvX(blade, 0.44);
    blade.applyMatrix4(basis);
    metalParts.push(blade);
  }
}

/**
 * Adds an overhead 4-lane highway tunnel steel gantry carrying a double-sided illuminated LED
 * `80 KM/H` speed-limit & 4-lane arrow Variable Message Sign (RIGHT-HANDED basis det = +1
 * so BOTH front and rear screens face oncoming traffic upright, un-mirrored, and never culled!).
 */
function addTunnelSpeedometerGantry(
  frame: SampledRoadFrame,
  innerHalfWidth: number,
  archHeight: number,
  metalParts: THREE.BufferGeometry[],
  signParts: THREE.BufferGeometry[],
): void {
  const signW = 14.8; // Spans all 4 highway lanes!
  const signH = 2.55;
  const signY = 6.95; // Generous 5.65m+ vertical truck clearance above 4-lane roadway!

  // Right-handed orthonormal basis: X = right, Y = up, Z = -tangent (det = +1!)
  const xAxis = new THREE.Vector3(frame.right.x, 0, frame.right.z).normalize();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(-frame.tangent.x, 0, -frame.tangent.z).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  basis.setPosition(frame.pos.x, frame.pos.y, frame.pos.z);

  // Overhead horizontal steel truss beam spanning cleanly across the upper tunnel vault
  const spanW = innerHalfWidth * 1.56;
  const beamY = signY + signH * 0.5 + 0.24;
  const beam = new THREE.BoxGeometry(spanW, 0.28, 0.30);
  beam.translate(0, beamY, 0);
  setConstantUvX(beam, 0.20);
  beam.applyMatrix4(basis);
  metalParts.push(beam);

  // Vertical steel ceiling hanger rods at lat = ±4.4m (strictly clear of LED light rows at ±5.8m!)
  for (const hx of [-4.4, 4.4]) {
    const rodLen = Math.max(1.2, archHeight - beamY - 0.15);
    const rod = new THREE.CylinderGeometry(0.095, 0.095, rodLen, 8);
    rod.translate(hx, beamY + rodLen * 0.5, 0);
    setConstantUvX(rod, 0.20);
    rod.applyMatrix4(basis);
    metalParts.push(rod);
  }

  // Dark anodized aluminum LED VMS sign cabinet housing
  const cabinet = new THREE.BoxGeometry(signW + 0.30, signH + 0.24, 0.42);
  cabinet.translate(0, signY, 0);
  setConstantUvX(cabinet, 0.14);
  cabinet.applyMatrix4(basis);
  metalParts.push(cabinet);

  // Front LED display face (+Z in right-handed basis = -tangent = facing oncoming drivers entering South/East!)
  const frontFace = new THREE.PlaneGeometry(signW, signH);
  frontFace.translate(0, signY, 0.24);
  frontFace.applyMatrix4(basis);
  signParts.push(frontFace);

  // Rear LED display face (-Z = +tangent = facing drivers traveling from the opposite portal!)
  const rearFace = new THREE.PlaneGeometry(signW, signH);
  rearFace.rotateY(Math.PI);
  rearFace.translate(0, signY, -0.24);
  rearFace.applyMatrix4(basis);
  signParts.push(rearFace);
}

/**
 * Builds REAL-LIFE Grand 4-Lane Architectural Mountain Tunnels (APPLIES TO EVERY SINGLE TUNNEL!):
 * - Massive 23.2m-wide x 11.4m-tall cross-section with SMOOTH FLAT vertical lower ceramic-clad walls
 *   (y = 0..4.6m, zero rock blobs!) & sleek precast concrete arch vault overhead (y = 4.6..11.4m)
 * - Raised concrete side maintenance footpaths (2.75m wide x 0.56m tall) + galvanized steel handrails
 * - Recessed flat-wall side LED light fixtures every 16m + emerald emergency exit beacons every 48m
 *   + amber curb guide LEDs every 10m
 * - Twin continuous overhead linear ceiling LED light rows along the upper arch shoulders (every 12m)
 * - Strictly staggered ZERO-PHASING huge twin brushed-steel ceiling jet fans (d = 48, 108, 168m...)
 *   and 4-lane illuminated `80 KM/H` overhead LED gantries (d = 18, 78, 138m...)
 * - Monumental red-brick masonry arch portals & flared wing walls matching the grand 4-lane cross-section!
 */
function buildMountainTunnels(
  brickParts: THREE.BufferGeometry[],
  concreteParts: THREE.BufferGeometry[],
  tunnelInteriorParts: THREE.BufferGeometry[],
  tunnelSignParts: THREE.BufferGeometry[],
  metalParts: THREE.BufferGeometry[],
  lampParts: THREE.BufferGeometry[],
  poleRegistry: LightpoleRegistry,
): void {
  const portals = evaluateAllTunnelPortals();
  const FLAT_WALL_HEIGHT = 4.6;

  // 1. Smooth Flat-Wall + Arched Concrete Interior Barrels & Properly Spaced Tunnel Systems (ALL tunnels!)
  for (const tunnel of MOUNTAIN_TUNNELS) {
    const route = ROAD_ROUTES.find((r) => r.id === tunnel.routeId);
    if (!route) continue;
    const allFrames = sampleRoadFrames(route);
    const boreFrames: SampledRoadFrame[] = [];
    const steps = 88;
    for (let i = 0; i <= steps; i++) {
      const t =
        tunnel.startT +
        0.002 +
        (tunnel.endT - tunnel.startT - 0.004) * (i / steps);
      boreFrames.push(sampleFrameAtT(allFrames, t));
    }

    const boreStartDist = boreFrames[0].distance;
    const boreEndDist = boreFrames[boreFrames.length - 1].distance;

    // Grand modern highway tunnel profile:
    // - Smooth FLAT vertical side walls (0..4.6m, u in [0..0.22] and [0.78..1.0])
    // - Smooth elliptical precast concrete vault arch above (4.6m..archHeight, u in [0.22..0.78])
    const halfW = tunnel.innerHalfWidth + 0.14;
    const springH = FLAT_WALL_HEIGHT;
    const archR = tunnel.archHeight - springH + 0.14;
    const archPts = 28;
    const profile: { lat: number; up: number; u: number }[] = [];
    profile.push({ lat: -halfW, up: -0.25, u: 0.0 });
    profile.push({ lat: -halfW, up: springH * 0.5, u: 0.11 });
    profile.push({ lat: -halfW, up: springH, u: 0.22 });
    for (let k = 1; k < archPts; k++) {
      const ang = Math.PI - (k / archPts) * Math.PI; // PI -> 0
      profile.push({
        lat: Math.cos(ang) * halfW,
        up: springH + Math.sin(ang) * archR,
        u: 0.22 + (k / archPts) * 0.56,
      });
    }
    profile.push({ lat: halfW, up: springH, u: 0.78 });
    profile.push({ lat: halfW, up: springH * 0.5, u: 0.89 });
    profile.push({ lat: halfW, up: -0.25, u: 1.0 });

    const cols = profile.length;
    const rows = boreFrames.length;
    const positions = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices: number[] = [];

    for (let i = 0; i < rows; i++) {
      const f = boreFrames[i];
      const relDist = f.distance - boreStartDist;
      for (let j = 0; j < cols; j++) {
        const p = profile[j];
        const idx = i * cols + j;
        positions[idx * 3] = f.pos.x + f.right.x * p.lat + f.up.x * p.up;
        positions[idx * 3 + 1] = f.pos.y + f.right.y * p.lat + f.up.y * p.up;
        positions[idx * 3 + 2] = f.pos.z + f.right.z * p.lat + f.up.z * p.up;
        uvs[idx * 2] = p.u;
        uvs[idx * 2 + 1] = relDist;
      }
    }

    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = i * cols + j + 1;
        const c = (i + 1) * cols + j;
        const d = (i + 1) * cols + j + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const barrel = new THREE.BufferGeometry();
    barrel.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    barrel.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    barrel.setIndex(indices);
    barrel.computeVertexNormals();
    tunnelInteriorParts.push(barrel);

    // 2. Raised Concrete Side Maintenance Footpaths (flush against flat walls, clear of 17.6m 4-lane road!)
    const roadHalfW = route.width * 0.5; // 8.8m
    const roadEdgeLat = roadHalfW + 0.06; // 8.86m -> ZERO road phasing!
    const wallEdgeLat = halfW - 0.04; // Flush strictly inside barrel lining -> ZERO brick headwall Z-fighting!
    const footpathH = 0.56;

    concreteParts.push(
      buildSweptBoxStrip(boreFrames, -wallEdgeLat, -roadEdgeLat, -0.1, footpathH),
    );
    concreteParts.push(
      buildSweptBoxStrip(boreFrames, roadEdgeLat, wallEdgeLat, -0.1, footpathH),
    );

    // Continuous brushed-galvanized steel pedestrian handrails strictly on footpath inner rim!
    for (const side of [-1, 1] as const) {
      const railLat = side * (roadEdgeLat + 0.28);
      const topRail = buildSweptBoxStrip(boreFrames, railLat - 0.045, railLat + 0.045, footpathH + 0.96, footpathH + 1.04);
      setConstantUvX(topRail, 0.40);
      metalParts.push(topRail);

      const midRail = buildSweptBoxStrip(boreFrames, railLat - 0.032, railLat + 0.032, footpathH + 0.48, footpathH + 0.55);
      setConstantUvX(midRail, 0.40);
      metalParts.push(midRail);
    }

    // Handrail stanchions (every 6m) + warm amber curb guide LEDs (every 10m)
    let lastPostDist = boreStartDist;
    let lastDelineatorDist = boreStartDist;
    for (let i = 1; i < boreFrames.length - 1; i++) {
      const f = boreFrames[i];
      if (f.distance - lastPostDist >= 6.0) {
        lastPostDist = f.distance;
        for (const side of [-1, 1] as const) {
          const lat = side * (roadEdgeLat + 0.28);
          const post = new THREE.CylinderGeometry(0.04, 0.045, 1.04, 6);
          setConstantUvX(post, 0.40);
          post.translate(
            f.pos.x + f.right.x * lat,
            f.pos.y + footpathH + 0.52,
            f.pos.z + f.right.z * lat,
          );
          metalParts.push(post);
        }
      }
      if (f.distance - lastDelineatorDist >= 10.0) {
        lastDelineatorDist = f.distance;
        const yaw = Math.atan2(f.tangent.x, f.tangent.z);
        for (const side of [-1, 1] as const) {
          const lat = side * (roadEdgeLat - 0.02);
          const delin = new THREE.BoxGeometry(0.12, 0.15, 0.60);
          setConstantUvX(delin, 0.15); // warm amber curb LED
          delin.rotateY(yaw);
          delin.translate(
            f.pos.x + f.right.x * lat,
            f.pos.y + footpathH - 0.14,
            f.pos.z + f.right.z * lat,
          );
          lampParts.push(delin);
        }
      }
    }

    // 3. Recessed Side-Wall LED Light Fixtures (every 16m, y = 3.22m on BOTH flat vertical side walls!)
    for (let d = boreStartDist + 4; d <= boreEndDist - 4; d += 16) {
      const f = sampleFrameAtDistance(allFrames, d);
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);
      for (const side of [-1, 1] as const) {
        const wallLat = side * (halfW - 0.12);
        const bx = f.pos.x + f.right.x * wallLat;
        const bz = f.pos.z + f.right.z * wallLat;

        // Sleek dark recessed fixture housing
        const housing = new THREE.BoxGeometry(0.24, 0.48, 2.35);
        setConstantUvX(housing, 0.18);
        housing.rotateY(yaw);
        housing.translate(bx, f.pos.y + 3.22, bz);
        metalParts.push(housing);

        // Glowing daylight-white LED diffuser panel facing into the tunnel
        const ledLat = side * (halfW - 0.25);
        const led = new THREE.BoxGeometry(0.08, 0.32, 2.05);
        setConstantUvX(led, 0.52); // bright cool-white tunnel LED
        led.rotateY(yaw);
        led.translate(f.pos.x + f.right.x * ledLat, f.pos.y + 3.22, f.pos.z + f.right.z * ledLat);
        lampParts.push(led);
      }
    }

    // 4. Illuminated Emerald-Green Emergency Exit / SOS Wall Beacons (every 48m on BOTH flat walls!)
    for (let d = boreStartDist + 24; d <= boreEndDist - 16; d += 48) {
      const f = sampleFrameAtDistance(allFrames, d);
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);
      for (const side of [-1, 1] as const) {
        const wallLat = side * (halfW - 0.14);
        const frameBox = new THREE.BoxGeometry(0.18, 0.92, 1.35);
        setConstantUvX(frameBox, 0.18);
        frameBox.rotateY(yaw);
        frameBox.translate(f.pos.x + f.right.x * wallLat, f.pos.y + 1.92, f.pos.z + f.right.z * wallLat);
        metalParts.push(frameBox);

        const greenSign = new THREE.BoxGeometry(0.08, 0.72, 1.12);
        setConstantUvX(greenSign, 0.85); // luminous emerald emergency exit marker!
        greenSign.rotateY(yaw);
        const sLat = side * (halfW - 0.24);
        greenSign.translate(f.pos.x + f.right.x * sLat, f.pos.y + 1.92, f.pos.z + f.right.z * sLat);
        lampParts.push(greenSign);
      }
    }

    // 5. Twin Continuous Overhead Linear LED Ceiling Light Rows (lat = ±5.8m, every 12m — strictly clear of fans & gantries!)
    const ledRowLat = 5.8;
    const ledRowY =
      springH +
      archR * Math.sqrt(Math.max(0.05, 1 - (ledRowLat / halfW) * (ledRowLat / halfW))) -
      0.34;
    for (let d = boreStartDist + 6; d <= boreEndDist - 6; d += 12) {
      const f = sampleFrameAtDistance(allFrames, d);
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);
      for (const side of [-1, 1] as const) {
        const lx = f.pos.x + f.right.x * (side * ledRowLat);
        const lz = f.pos.z + f.right.z * (side * ledRowLat);
        const strip = new THREE.BoxGeometry(0.55, 0.18, 5.4);
        setConstantUvX(strip, 0.52); // crisp modern daylight-white overhead LED strip
        strip.rotateY(yaw);
        strip.translate(lx, f.pos.y + ledRowY, lz);
        lampParts.push(strip);
      }
    }

    // 6. STRICTLY STAGGERED ZERO-PHASING Overhead 4-Lane `80 KM/H` VMS Gantries (d = 18, 78, 138, 198...)
    const gantryDists: number[] = [];
    for (let d = boreStartDist + 18; d <= boreEndDist - 16; d += 60) {
      gantryDists.push(d);
    }
    if (gantryDists.length === 0) {
      gantryDists.push((boreStartDist + boreEndDist) * 0.5);
    }
    for (const gd of gantryDists) {
      const f = sampleFrameAtDistance(allFrames, gd);
      addTunnelSpeedometerGantry(
        f,
        tunnel.innerHalfWidth,
        tunnel.archHeight,
        metalParts,
        tunnelSignParts,
      );
    }

    // 7. STRICTLY STAGGERED ZERO-PHASING Huge Twin Brushed-Steel Ceiling Jet Fans (d = 48, 108, 168... -> 30m away from every gantry!)
    for (let d = boreStartDist + 48; d <= boreEndDist - 18; d += 60) {
      const f = sampleFrameAtDistance(allFrames, d);
      addTunnelJetFan(f, -2.8, tunnel.archHeight, metalParts);
      addTunnelJetFan(f, 2.8, tunnel.archHeight, metalParts);
    }
  }

  // 2. Monumental Red-Brick Masonry Arch Portals at ALL 4 tunnel entrances/exits!
  for (const portal of portals) {
    const pHalfW = portal.portalWidth * 0.5;
    const pH = portal.portalHeight;
    const iHalfW = portal.innerHalfWidth;
    const springH = FLAT_WALL_HEIGHT;
    const archR = portal.archHeight - springH;

    const outX = -portal.inwardDir.x;
    const outZ = -portal.inwardDir.z;
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(portal.right.x, 0, portal.right.z),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(outX, 0, outZ),
    );
    basis.setPosition(portal.pos.x, portal.pos.y - 0.2, portal.pos.z);

    // Expand brick headwall arch cutout by +0.20m relative to the interior tunnel barrel so
    // brick masonry and tiled tunnel lining NEVER share coplanar triangles at the tunnel entrance!
    const hwInnerW = iHalfW + 0.20;
    const hwArchR = archR + 0.20;
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-pHalfW, 0);
    wallShape.lineTo(-hwInnerW, 0);
    wallShape.lineTo(-hwInnerW, springH);
    const holeSegs = 28;
    for (let k = 1; k < holeSegs; k++) {
      const ang = Math.PI - (k / holeSegs) * Math.PI;
      wallShape.lineTo(Math.cos(ang) * hwInnerW, springH + Math.sin(ang) * hwArchR);
    }
    wallShape.lineTo(hwInnerW, springH);
    wallShape.lineTo(hwInnerW, 0);
    wallShape.lineTo(pHalfW, 0);
    wallShape.lineTo(pHalfW, pH);
    wallShape.lineTo(-pHalfW, pH);
    wallShape.closePath();

    const headwall = new THREE.ExtrudeGeometry(wallShape, {
      depth: 6.4,
      bevelEnabled: false,
      steps: 1,
    });
    headwall.translate(0, 0, -5.6);
    const hwPos = headwall.attributes.position;
    const hwUv = new Float32Array(hwPos.count * 2);
    for (let v = 0; v < hwPos.count; v++) {
      hwUv[v * 2] = hwPos.getX(v) + hwPos.getZ(v) * 0.5;
      hwUv[v * 2 + 1] = hwPos.getY(v);
    }
    headwall.setAttribute("uv", new THREE.BufferAttribute(hwUv, 2));
    headwall.applyMatrix4(basis);
    brickParts.push(headwall);

    // Projecting Brick Voussoir Arch Ring (stepped cleanly proud of headwall front face z=+0.80 -> z=+0.96!)
    const ringThickness = 1.65;
    const ringSegs = 19;
    for (let k = 0; k < ringSegs; k++) {
      const t0 = k / ringSegs;
      const t1 = (k + 1) / ringSegs;
      const aMid = Math.PI - ((t0 + t1) * 0.5) * Math.PI;
      const isKeystone = k === Math.floor(ringSegs / 2);

      const radialMidX = Math.cos(aMid) * (hwInnerW + ringThickness * 0.48);
      const radialMidY = springH + Math.sin(aMid) * (hwArchR + ringThickness * 0.48);
      const arcSpan = (Math.PI / ringSegs) * (hwInnerW + ringThickness * 0.6) * 1.08;

      const block = new THREE.BoxGeometry(
        isKeystone ? arcSpan * 1.22 : arcSpan,
        isKeystone ? ringThickness * 1.32 : ringThickness,
        isKeystone ? 1.85 : 1.38,
      );
      const bPos = block.attributes.position;
      const bUv = new Float32Array(bPos.count * 2);
      for (let v = 0; v < bPos.count; v++) {
        bUv[v * 2] = bPos.getX(v) + k * 0.7;
        bUv[v * 2 + 1] = bPos.getY(v) + k * 0.25;
      }
      block.setAttribute("uv", new THREE.BufferAttribute(bUv, 2));
      block.rotateZ(aMid - Math.PI * 0.5);
      block.translate(radialMidX, radialMidY, 0.96);
      block.applyMatrix4(basis);

      if (isKeystone) {
        concreteParts.push(block);
      } else {
        brickParts.push(block);
      }
    }

    for (const side of [-1, 1] as const) {
      const jamb = new THREE.BoxGeometry(1.45, springH, 1.15);
      const jPos = jamb.attributes.position;
      const jUv = new Float32Array(jPos.count * 2);
      for (let v = 0; v < jPos.count; v++) {
        jUv[v * 2] = jPos.getX(v) + jPos.getZ(v);
        jUv[v * 2 + 1] = jPos.getY(v) + springH * 0.5;
      }
      jamb.setAttribute("uv", new THREE.BufferAttribute(jUv, 2));
      jamb.translate(side * (hwInnerW + 0.74), springH * 0.5, 0.94);
      jamb.applyMatrix4(basis);
      brickParts.push(jamb);

      const impost = new THREE.BoxGeometry(1.85, 0.55, 1.48);
      impost.translate(side * (hwInnerW + 0.78), springH, 1.00);
      impost.applyMatrix4(basis);
      concreteParts.push(impost);

      const buttress = new THREE.BoxGeometry(2.1, pH + 0.45, 2.2);
      const btPos = buttress.attributes.position;
      const btUv = new Float32Array(btPos.count * 2);
      for (let v = 0; v < btPos.count; v++) {
        btUv[v * 2] = btPos.getX(v) + btPos.getZ(v);
        btUv[v * 2 + 1] = btPos.getY(v) + pH * 0.5;
      }
      buttress.setAttribute("uv", new THREE.BufferAttribute(btUv, 2));
      buttress.translate(side * (pHalfW - 0.55), (pH + 0.45) * 0.5, 0.78);
      buttress.applyMatrix4(basis);
      brickParts.push(buttress);

      const cap = new THREE.BoxGeometry(2.5, 0.52, 2.55);
      cap.translate(side * (pHalfW - 0.65), pH + 0.68, 0.65);
      cap.applyMatrix4(basis);
      concreteParts.push(cap);

      const wingLen = 13.5;
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(wingLen, 0);
      wingShape.lineTo(wingLen, 1.4);
      wingShape.lineTo(0, springH + 2.4);
      wingShape.closePath();

      const wing = new THREE.ExtrudeGeometry(wingShape, {
        depth: 1.35,
        bevelEnabled: false,
        steps: 1,
      });
      const wPos = wing.attributes.position;
      const wUv = new Float32Array(wPos.count * 2);
      for (let v = 0; v < wPos.count; v++) {
        wUv[v * 2] = wPos.getX(v);
        wUv[v * 2 + 1] = wPos.getY(v);
      }
      wing.setAttribute("uv", new THREE.BufferAttribute(wUv, 2));
      wing.rotateY(-Math.PI * 0.5 + side * 0.34);
      wing.translate(side * (iHalfW + 1.55), 0, 0.85);
      wing.applyMatrix4(basis);
      brickParts.push(wing);
    }

    const cornice = new THREE.BoxGeometry(portal.portalWidth + 0.9, 0.72, 2.45);
    cornice.translate(0, pH + 0.28, 0.45);
    cornice.applyMatrix4(basis);
    concreteParts.push(cornice);

    // Luminous cool-white tunnel light spill pouring out of the grand 4-lane portal at night!
    poleRegistry.addTunnelPortalLightSpill(
      portal.pos.x,
      portal.pos.y,
      portal.pos.z,
      -portal.inwardDir.x,
      -portal.inwardDir.z,
    );

    // One clean approach lightpole on each side of the brick portal mouth (deduplicated via registry!)
    for (const side of [-1, 1] as const) {
      const lpLocal = new THREE.Vector3(side * (iHalfW + 2.6), 0.1, 8.5).applyMatrix4(basis);
      addCompositeLightpole(
        lpLocal.x,
        portal.pos.y,
        lpLocal.z,
        -portal.right.x * side,
        -portal.right.z * side,
        false,
        7.8,
        concreteParts,
        metalParts,
        lampParts,
        poleRegistry,
        16.0,
      );
    }
  }
}

interface RoundaboutArmInfo {
  angle: number; // atan2(dirZ, dirX) in (-PI, PI]
  dirX: number;
  dirZ: number;
  rightX: number;
  rightZ: number;
  halfW: number;
  throatStartDist: number;
  throatEndDist: number;
  endCenterX: number;
  endCenterZ: number;
}

/**
 * Discovers the exact 4 connected incoming road arms for a `crossroads4` node,
 * sorted counter-clockwise by world angle so flared bell-mouth throats, curved outer curbs,
 * splitter islands, and mid-bisector perimeter lightpoles align with 100% geometric precision!
 */
function discoverCrossroadsArms(
  node: RoadNodeDef,
  sampledRoutes: Map<string, { route: RoadRouteDef; frames: SampledRoadFrame[] }>,
): RoundaboutArmInfo[] {
  const arms: RoundaboutArmInfo[] = [];
  const throatEndDist = node.plazaRadius + 10.0;

  for (const { route, frames } of sampledRoutes.values()) {
    const isStart = route.fromNode === node.id;
    const isEnd = route.toNode === node.id;
    if (!isStart && !isEnd) continue;

    const totalLen = frames[frames.length - 1].distance;
    const targetD = isStart
      ? Math.min(throatEndDist, totalLen * 0.5)
      : Math.max(totalLen - throatEndDist, totalLen * 0.5);
    const f = sampleFrameAtDistance(frames, targetD);

    const dx = f.pos.x - node.x;
    const dz = f.pos.z - node.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    const rightX = -dirZ;
    const rightZ = dirX;
    const angle = Math.atan2(dirZ, dirX);

    arms.push({
      angle,
      dirX,
      dirZ,
      rightX,
      rightZ,
      halfW: route.width * 0.5,
      throatStartDist: node.plazaRadius - 1.4,
      throatEndDist: len,
      endCenterX: f.pos.x,
      endCenterZ: f.pos.z,
    });
  }

  arms.sort((a, b) => a.angle - b.angle);
  return arms;
}

/**
 * Builds a smooth curved flared bell-mouth approach throat connecting an incoming road
 * seamlessly into a flush roundabout (top surface strictly at FLUSH_GROUND_Y = 0.16!)
 * plus a raised triangular concrete splitter island!
 */
function buildRoundaboutApproachThroat(
  node: RoadNodeDef,
  arm: RoundaboutArmInfo,
  throatParts: THREE.BufferGeometry[],
  concreteParts: THREE.BufferGeometry[],
): void {
  const stations = 10;
  const cols = 2;
  const positions = new Float32Array((stations + 1) * cols * 3);
  const uvs = new Float32Array((stations + 1) * cols * 2);
  const indices: number[] = [];

  // Flare widens gently by +6.4m into a graceful bell-mouth curve where the arm meets the circular ring!
  const flareExtra = Math.min(6.4, arm.halfW * 0.72);
  const spanDist = Math.max(arm.throatEndDist - arm.throatStartDist, 4.0);

  for (let i = 0; i <= stations; i++) {
    const s = i / stations; // 0 = circle mouth, 1 = straight incoming road junction
    const dist = arm.throatStartDist + s * spanDist;
    const flare = Math.pow(1 - s, 2.35) * flareExtra;
    const w = arm.halfW + flare;
    const cx = node.x + arm.dirX * dist;
    const cz = node.z + arm.dirZ * dist;
    // Meters measured outward from outer roundabout rim (0 at plazaRadius -> 10m at straight road!)
    const metersOut = dist - node.plazaRadius;

    for (let j = 0; j < cols; j++) {
      const sign = j === 0 ? -1 : 1;
      const idx = i * cols + j;
      positions[idx * 3] = cx + arm.rightX * sign * w;
      positions[idx * 3 + 1] = FLUSH_GROUND_Y;
      positions[idx * 3 + 2] = cz + arm.rightZ * sign * w;
      uvs[idx * 2] = sign; // -1 .. +1 across throat width (used by STYLE 6 crosswalk & yield shader!)
      uvs[idx * 2 + 1] = metersOut;
    }
  }

  for (let i = 0; i < stations; i++) {
    const a = i * cols;
    const b = i * cols + 1;
    const c = (i + 1) * cols;
    const d = (i + 1) * cols + 1;
    // Outward arm (+dir) with right = (-dirZ, dirX): winding (a, b, c) + (b, d, c) gives +Y normal!
    indices.push(a, b, c);
    indices.push(b, d, c);
  }

  const throatGeo = new THREE.BufferGeometry();
  throatGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  throatGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  throatGeo.setIndex(indices);
  throatGeo.computeVertexNormals();
  throatParts.push(throatGeo);

  // Raised Triangular Concrete Splitter Island dividing entry & exit lanes on each approach arm!
  if (arm.halfW >= 7.0) {
    const spShape = new THREE.Shape();
    spShape.moveTo(-1.15, 0.0);
    spShape.lineTo(1.15, 0.0);
    spShape.lineTo(0.42, 6.8);
    spShape.lineTo(-0.42, 6.8);
    spShape.closePath();

    const splitter = new THREE.ExtrudeGeometry(spShape, {
      depth: 0.28,
      bevelEnabled: false,
      steps: 1,
    });
    // ExtrudeGeometry builds in XY extruded along +Z; map X->right, Z->up, Y->outward dir!
    splitter.rotateX(-Math.PI * 0.5);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(arm.rightX, 0, arm.rightZ),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-arm.dirX, 0, -arm.dirZ),
    );
    const startR = node.plazaRadius + 1.5;
    basis.setPosition(
      node.x + arm.dirX * startR,
      FLUSH_GROUND_Y,
      node.z + arm.dirZ * startR,
    );
    splitter.applyMatrix4(basis);
    concreteParts.push(splitter);
  }
}

/**
 * Builds curved raised concrete perimeter curbs ONLY along the 4 non-road corner arcs
 * between adjacent flared roundabout arms, plus EXACTLY 4 clean perimeter lightpoles placed
 * strictly OUTSIDE the roundabout at the exact mid-bisector of each corner arc!
 */
function buildRoundaboutCornerCurbsAndPoles(
  node: RoadNodeDef,
  arms: readonly RoundaboutArmInfo[],
  concreteParts: THREE.BufferGeometry[],
  metalStatueParts: THREE.BufferGeometry[],
  lampParts: THREE.BufferGeometry[],
  poleRegistry: LightpoleRegistry,
): void {
  if (arms.length < 2) return;

  const rIn = node.plazaRadius - 0.05;
  const rOut = node.plazaRadius + 0.95;

  for (let i = 0; i < arms.length; i++) {
    const a0 = arms[i];
    const a1 = arms[(i + 1) % arms.length];

    let gap = a1.angle - a0.angle;
    if (gap <= 0) gap += Math.PI * 2;

    // Angular clearance consumed by each flared bell-mouth arm opening
    const clear0 = Math.atan2(a0.halfW + Math.min(6.4, a0.halfW * 0.72), node.plazaRadius);
    const clear1 = Math.atan2(a1.halfW + Math.min(6.4, a1.halfW * 0.72), node.plazaRadius);

    const arcStart = a0.angle + clear0;
    const arcEnd = a0.angle + gap - clear1;

    if (arcEnd > arcStart + 0.06) {
      const segs = 10;
      const curbFrames: SampledRoadFrame[] = [];
      const rMid = (rIn + rOut) * 0.5;
      for (let k = 0; k <= segs; k++) {
        const ang = arcStart + (arcEnd - arcStart) * (k / segs);
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        curbFrames.push({
          pos: { x: node.x + cosA * rMid, y: FLUSH_GROUND_Y, z: node.z + sinA * rMid },
          tangent: { x: -sinA, y: 0, z: cosA },
          right: { x: cosA, y: 0, z: sinA },
          up: { x: 0, y: 1, z: 0 },
          distance: k * 2.0,
          t: k / segs,
        });
      }
      concreteParts.push(buildSweptBoxStrip(curbFrames, -0.50, 0.50, -0.18, 0.34));
    }

    // Place EXACTLY ONE outer-curb pole strictly OUTSIDE the roundabout curb at the exact corner mid-bisector!
    const midAng = a0.angle + gap * 0.5;
    const poleR = node.plazaRadius + 3.0;
    addCompositeLightpole(
      node.x + Math.cos(midAng) * poleR,
      0.06,
      node.z + Math.sin(midAng) * poleR,
      -Math.cos(midAng),
      -Math.sin(midAng),
      false,
      8.6,
      concreteParts,
      metalStatueParts,
      lampParts,
      poleRegistry,
      16.0,
      true,
    );
  }
}

/**
 * Builds a unique composite Bronze & Stone Center Statue Monument framed by a lush, natural
 * flowering roundabout garden (individual botanical leaf shrubs + colorful multi-petal flowers!).
 */
function buildCrossroadsCenterStatue(
  node: RoadNodeDef,
  concreteParts: THREE.BufferGeometry[],
  foliageParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
  metalStatueParts: THREE.BufferGeometry[],
  lampParts: THREE.BufferGeometry[],
  poleRegistry: LightpoleRegistry,
): void {
  const cx = node.x;
  const cz = node.z;
  const r = node.islandRadius;
  const style: StatueStyle = node.statueStyle ?? "aurora_winged";

  // 1. Raised Circular Architectural Stone Island Curb + Lush Green Lawn Bed
  const outerCurb = new THREE.CylinderGeometry(r, r + 0.35, 0.44, 36);
  outerCurb.translate(cx, FLUSH_GROUND_Y + 0.22, cz);
  concreteParts.push(outerCurb);

  const lawnMound = new THREE.CylinderGeometry(r - 0.58, r - 0.42, 0.34, 32);
  lawnMound.translate(cx, FLUSH_GROUND_Y + 0.36, cz);
  foliageParts.push(lawnMound);

  // Natural botanical flowering garden ring encircling the statue pedestal!
  const shrubCount = 12;
  for (let i = 0; i < shrubCount; i++) {
    const ang = (i / shrubCount) * Math.PI * 2 + (deterministicHash(i * 5.3 + cx) - 0.5) * 0.14;
    const sr = r - 1.55;
    const bushR = 0.72 + deterministicHash(i * 7.3 + cx) * 0.28;
    addLeafyShrubCluster(
      cx + Math.cos(ang) * sr,
      FLUSH_GROUND_Y + 0.44,
      cz + Math.sin(ang) * sr,
      bushR,
      i * 11.7 + cx,
      leafParts,
      flowerParts,
      true,
      i % FLOWER_PALETTE.length,
    );
  }

  // 2. Tall Stepped Octagonal Carved Stone Monument Pedestal
  const step1 = new THREE.CylinderGeometry(3.6, 3.9, 0.55, 8);
  step1.translate(cx, 0.72, cz);
  concreteParts.push(step1);

  const step2 = new THREE.CylinderGeometry(2.85, 3.15, 0.55, 8);
  step2.translate(cx, 1.25, cz);
  concreteParts.push(step2);

  const plinthShaft = new THREE.CylinderGeometry(1.75, 2.05, 2.65, 8);
  plinthShaft.translate(cx, 2.82, cz);
  concreteParts.push(plinthShaft);

  const plinthCornice = new THREE.CylinderGeometry(2.25, 1.85, 0.52, 8);
  plinthCornice.translate(cx, 4.35, cz);
  concreteParts.push(plinthCornice);

  const addBronze = (geo: THREE.BufferGeometry) => {
    setConstantUvX(geo, 0.82);
    metalStatueParts.push(geo);
  };

  const baseY = 4.6;

  if (style === "aurora_winged") {
    const bronzePlinth = new THREE.CylinderGeometry(1.45, 1.65, 0.45, 12);
    bronzePlinth.translate(cx, baseY + 0.22, cz);
    addBronze(bronzePlinth);

    const robe = new THREE.CylinderGeometry(0.68, 1.15, 2.85, 12);
    robe.translate(cx, baseY + 1.85, cz);
    addBronze(robe);

    const torso = new THREE.CylinderGeometry(0.78, 0.62, 1.55, 12);
    torso.translate(cx, baseY + 3.95, cz);
    addBronze(torso);

    const shoulders = new THREE.SphereGeometry(0.86, 12, 8);
    shoulders.scale(1.35, 0.62, 0.75);
    shoulders.translate(cx, baseY + 4.55, cz);
    addBronze(shoulders);

    const head = new THREE.SphereGeometry(0.48, 12, 10);
    head.translate(cx, baseY + 5.38, cz);
    addBronze(head);

    const halo = new THREE.TorusGeometry(1.45, 0.14, 10, 24);
    halo.translate(cx, baseY + 5.45, cz - 0.15);
    addBronze(halo);

    const arm = new THREE.CylinderGeometry(0.16, 0.22, 2.35, 8);
    arm.rotateZ(-0.24);
    arm.translate(cx + 0.82, baseY + 5.75, cz);
    addBronze(arm);

    const torchCup = new THREE.ConeGeometry(0.45, 0.7, 10);
    torchCup.rotateX(Math.PI);
    torchCup.translate(cx + 1.08, baseY + 6.95, cz);
    addBronze(torchCup);

    const beaconOrb = new THREE.SphereGeometry(0.54, 12, 10);
    beaconOrb.translate(cx + 1.08, baseY + 7.55, cz);
    lampParts.push(beaconOrb);

    for (const side of [-1, 1] as const) {
      for (let tier = 0; tier < 3; tier++) {
        const wingBlade = new THREE.BoxGeometry(2.65 - tier * 0.45, 0.58 - tier * 0.08, 0.22);
        wingBlade.rotateZ(side * (0.48 - tier * 0.14));
        wingBlade.rotateY(side * -0.28);
        wingBlade.translate(
          cx + side * (1.75 - tier * 0.15),
          baseY + 4.85 - tier * 0.68,
          cz - 0.35,
        );
        addBronze(wingBlade);
      }
    }
  } else if (style === "armillary_compass") {
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const strut = new THREE.BoxGeometry(0.42, 2.6, 0.42);
      strut.rotateZ(0.28);
      strut.rotateY(ang);
      strut.translate(cx + Math.cos(ang) * 1.15, baseY + 1.25, cz + Math.sin(ang) * 1.15);
      addBronze(strut);
    }

    const sphereCenterY = baseY + 4.4;
    const rings = [
      { rx: 0, ry: 0, rz: 0, r: 2.55, tube: 0.20 },
      { rx: Math.PI * 0.5, ry: 0.35, rz: 0, r: 2.35, tube: 0.18 },
      { rx: 0.55, ry: Math.PI * 0.45, rz: 0.4, r: 2.1, tube: 0.16 },
      { rx: -0.65, ry: -Math.PI * 0.35, rz: 0.25, r: 1.85, tube: 0.14 },
    ];
    for (const rg of rings) {
      const torus = new THREE.TorusGeometry(rg.r, rg.tube, 10, 28);
      torus.rotateX(rg.rx);
      torus.rotateY(rg.ry);
      torus.rotateZ(rg.rz);
      torus.translate(cx, sphereCenterY, cz);
      addBronze(torus);
    }

    const spear = new THREE.CylinderGeometry(0.12, 0.16, 7.6, 8);
    spear.rotateZ(0.48);
    spear.translate(cx, sphereCenterY, cz);
    addBronze(spear);

    const coreOrb = new THREE.SphereGeometry(0.75, 14, 10);
    coreOrb.translate(cx, sphereCenterY, cz);
    lampParts.push(coreOrb);
  } else if (style === "valley_spire") {
    for (let k = 0; k < 3; k++) {
      const baseAng = (k / 3) * Math.PI * 2;
      for (let seg = 0; seg < 6; seg++) {
        const u = seg / 6;
        const rad = 1.45 * (1 - u * 0.72);
        const ang = baseAng + u * 2.1;
        const bar = new THREE.BoxGeometry(0.42 * (1 - u * 0.45), 1.35, 0.34);
        bar.rotateY(-ang);
        bar.rotateZ(0.22);
        bar.translate(
          cx + Math.cos(ang) * rad,
          baseY + 0.75 + seg * 1.08,
          cz + Math.sin(ang) * rad,
        );
        addBronze(bar);
      }
    }
    const crownRing = new THREE.TorusGeometry(1.15, 0.18, 10, 20);
    crownRing.rotateX(Math.PI * 0.5);
    crownRing.translate(cx, baseY + 6.4, cz);
    addBronze(crownRing);

    const spireTip = new THREE.ConeGeometry(0.48, 2.2, 8);
    spireTip.translate(cx, baseY + 7.9, cz);
    addBronze(spireTip);

    const lantern = new THREE.SphereGeometry(0.55, 12, 10);
    lantern.translate(cx, baseY + 6.5, cz);
    lampParts.push(lantern);
  } else {
    const colCount = 6;
    for (let i = 0; i < colCount; i++) {
      const ang = (i / colCount) * Math.PI * 2;
      const col = new THREE.CylinderGeometry(0.22, 0.25, 3.2, 8);
      col.translate(cx + Math.cos(ang) * 1.45, baseY + 1.6, cz + Math.sin(ang) * 1.45);
      addBronze(col);
    }
    const domeRing = new THREE.CylinderGeometry(1.85, 1.85, 0.45, 16);
    domeRing.translate(cx, baseY + 3.35, cz);
    addBronze(domeRing);

    const dome = new THREE.SphereGeometry(1.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.translate(cx, baseY + 3.55, cz);
    addBronze(dome);

    const crestBody = new THREE.ConeGeometry(0.65, 2.1, 8);
    crestBody.translate(cx, baseY + 5.7, cz);
    addBronze(crestBody);

    for (const side of [-1, 1] as const) {
      const wing = new THREE.BoxGeometry(2.55, 0.72, 0.24);
      wing.rotateZ(side * 0.36);
      wing.translate(cx + side * 1.45, baseY + 5.85, cz);
      addBronze(wing);
    }

    const finial = new THREE.SphereGeometry(0.48, 12, 10);
    finial.translate(cx, baseY + 7.1, cz);
    lampParts.push(finial);
  }

  // Dramatic golden architectural uplight beam, plaza glow pool & upper beacon flare for every crossroads statue!
  const beaconX = style === "aurora_winged" ? cx + 1.08 : cx;
  const beaconY =
    style === "aurora_winged"
      ? baseY + 7.55
      : style === "armillary_compass"
        ? baseY + 4.4
        : style === "valley_spire"
          ? baseY + 6.5
          : baseY + 7.1;
  poleRegistry.addArchitecturalUplight(cx, FLUSH_GROUND_Y, cz, beaconX, beaconY, cz);
}

/**
 * Generates raised 3D beveled trapezoidal speedbreaker humps flush on the road surface.
 */
function buildRouteSpeedbreakers(
  route: RoadRouteDef,
  frames: SampledRoadFrame[],
  speedbreakerParts: THREE.BufferGeometry[],
): void {
  if (route.speedbreakers.length === 0) return;

  const totalLen = frames[frames.length - 1].distance;
  const barDepth = 1.55;
  const barHeight = 0.26;
  const spacing = 3.2;

  const lateralSpans: [number, number][] = route.hasPlantedMedian
    ? [
        [-(route.width * 0.46), -1.45],
        [1.45, route.width * 0.46],
      ]
    : [[-(route.width * 0.45), route.width * 0.45]];

  for (const spec of route.speedbreakers) {
    const centerDist = spec.t * totalLen;
    for (let k = 0; k < spec.count; k++) {
      const offsetDist = (k - (spec.count - 1) * 0.5) * spacing;
      const targetDist = Math.max(2, Math.min(totalLen - 2, centerDist + offsetDist));
      const frame = sampleFrameAtDistance(frames, targetDist);

      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(frame.tangent.x, frame.tangent.y, frame.tangent.z),
        new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z),
        new THREE.Vector3(frame.right.x, frame.right.y, frame.right.z),
      );
      basis.setPosition(frame.pos.x, frame.pos.y + 0.025, frame.pos.z);

      for (const [latMin, latMax] of lateralSpans) {
        const segW = latMax - latMin;
        if (segW < 1.0) continue;

        const shape = new THREE.Shape();
        shape.moveTo(-barDepth * 0.5, 0);
        shape.lineTo(-barDepth * 0.28, barHeight);
        shape.lineTo(barDepth * 0.28, barHeight);
        shape.lineTo(barDepth * 0.5, 0);
        shape.closePath();

        const hump = new THREE.ExtrudeGeometry(shape, {
          depth: segW,
          bevelEnabled: false,
          steps: 1,
        });
        hump.translate(0, 0, latMin);

        const posAttr = hump.attributes.position;
        const uvArr = new Float32Array(posAttr.count * 2);
        for (let v = 0; v < posAttr.count; v++) {
          uvArr[v * 2] = posAttr.getZ(v);
          uvArr[v * 2 + 1] = posAttr.getX(v);
        }
        hump.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
        hump.applyMatrix4(basis);
        speedbreakerParts.push(hump);
      }
    }
  }
}

/**
 * Builds FLUSH (y = 0.16 — ZERO raised pancake step!) 4-way roundabout circulatory discs,
 * curved flared bell-mouth approach throats with aligned zebra crosswalks & splitter islands,
 * curved non-road perimeter curbs, 4 outer corner lightpoles, sculpted monuments, and flush interchange aprons!
 */
function buildJunctionPlazasAndStatues(
  sampledRoutes: Map<string, { route: RoadRouteDef; frames: SampledRoadFrame[] }>,
  concreteParts: THREE.BufferGeometry[],
  foliageParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
  metalStatueParts: THREE.BufferGeometry[],
  lampParts: THREE.BufferGeometry[],
  poleRegistry: LightpoleRegistry,
): {
  junctionsGeo: THREE.BufferGeometry;
  crosswalkThroatsGeo: THREE.BufferGeometry;
  interchangeApronsGeo: THREE.BufferGeometry;
} {
  const crossroadsParts: THREE.BufferGeometry[] = [];
  const throatParts: THREE.BufferGeometry[] = [];
  const apronParts: THREE.BufferGeometry[] = [];

  for (const node of ROAD_NODES) {
    if (node.plazaRadius <= 0) continue;

    // Strictly FLUSH at FLUSH_GROUND_Y = 0.16 (0cm step!) with 24cm foundation skirt underneath!
    const discH = 0.24;
    const disc = new THREE.CylinderGeometry(node.plazaRadius, node.plazaRadius + 0.45, discH, 48);
    const pos = disc.attributes.position;
    const uv = disc.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      if (node.kind === "crossroads4") {
        uv.setXY(i, 0.5 + lx / (node.plazaRadius * 2), 0.5 + lz / (node.plazaRadius * 2));
      } else {
        uv.setXY(i, 0.25, lz);
      }
    }
    disc.translate(node.x, FLUSH_GROUND_Y - discH * 0.5, node.z);

    if (node.kind === "crossroads4") {
      crossroadsParts.push(disc);

      const arms = discoverCrossroadsArms(node, sampledRoutes);
      for (const arm of arms) {
        buildRoundaboutApproachThroat(node, arm, throatParts, concreteParts);
      }
      buildRoundaboutCornerCurbsAndPoles(
        node,
        arms,
        concreteParts,
        metalStatueParts,
        lampParts,
        poleRegistry,
      );
      buildCrossroadsCenterStatue(
        node,
        concreteParts,
        foliageParts,
        leafParts,
        flowerParts,
        metalStatueParts,
        lampParts,
        poleRegistry,
      );
    } else {
      apronParts.push(disc);
    }
  }

  return {
    junctionsGeo: safeMerge(crossroadsParts),
    crosswalkThroatsGeo: safeMerge(throatParts),
    interchangeApronsGeo: safeMerge(apronParts),
  };
}

/**
 * Builds high-resolution sculptural white architectural mountain landforms using carvedMountainHeightAt(x, z).
 */
function buildMountainLandforms(): THREE.BufferGeometry {
  const buildPatch = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    segX: number,
    segZ: number,
  ): THREE.BufferGeometry => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const centerX = (minX + maxX) * 0.5;
    const centerZ = (minZ + maxZ) * 0.5;
    geo.translate(centerX, 0, centerZ);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = carvedMountainHeightAt(x, z);
      pos.setY(i, h > 0.05 ? h : -0.85);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const eastRange = buildPatch(100, 745, -860, -155, 132, 136);
  const westBluff = buildPatch(-685, -340, -695, -275, 64, 68);

  return safeMerge([eastRange, westBluff]);
}

/**
 * Builds and merges the entire planned continuous 3D road network into optimized batched GPU buffers.
 */
export function buildRoadNetworkGeometries(): BuiltRoadNetworkGeometries {
  const buckets: Record<RoadStyle, THREE.BufferGeometry[]> = {
    expressway6: [],
    arterial4: [],
    local2: [],
    ramp1: [],
    mountain2: [],
    tunnel4: [],
  };

  const concreteParts: THREE.BufferGeometry[] = [];
  const brickParts: THREE.BufferGeometry[] = [];
  const tunnelInteriorParts: THREE.BufferGeometry[] = [];
  const tunnelSignParts: THREE.BufferGeometry[] = [];
  const foliageParts: THREE.BufferGeometry[] = [];
  const woodBarkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const flowerParts: THREE.BufferGeometry[] = [];
  const metalStatueParts: THREE.BufferGeometry[] = [];
  const lampGlowParts: THREE.BufferGeometry[] = [];
  const speedbreakerParts: THREE.BufferGeometry[] = [];

  const poleRegistry = new LightpoleRegistry();
  const sampledRoutes = new Map<string, { route: RoadRouteDef; frames: SampledRoadFrame[] }>();

  for (const route of ROAD_ROUTES) {
    evaluateRoadPoint(route, 0);
    const frames = sampleRoadFrames(route);
    sampledRoutes.set(route.id, { route, frames });
  }

  // Build crossroads roundabouts FIRST so their 4 exact outer corner poles register cleanly in poleRegistry!
  const { junctionsGeo, crosswalkThroatsGeo, interchangeApronsGeo } =
    buildJunctionPlazasAndStatues(
      sampledRoutes,
      concreteParts,
      foliageParts,
      leafParts,
      flowerParts,
      metalStatueParts,
      lampGlowParts,
      poleRegistry,
    );

  for (const { route, frames } of sampledRoutes.values()) {
    buckets[route.style].push(buildRoadRibbonGeometry(route, frames));
    buildRouteConcreteStructures(route, frames, concreteParts);
    buildPlantedMediansAndLightpoles(
      route,
      frames,
      concreteParts,
      foliageParts,
      woodBarkParts,
      leafParts,
      flowerParts,
      metalStatueParts,
      lampGlowParts,
      poleRegistry,
    );
    buildRouteSpeedbreakers(route, frames, speedbreakerParts);
  }

  buildMountainTunnels(
    brickParts,
    concreteParts,
    tunnelInteriorParts,
    tunnelSignParts,
    metalStatueParts,
    lampGlowParts,
    poleRegistry,
  );

  return {
    roadsByStyle: {
      expressway6: safeMerge(buckets.expressway6),
      arterial4: safeMerge(buckets.arterial4),
      local2: safeMerge(buckets.local2),
      ramp1: safeMerge(buckets.ramp1),
      mountain2: safeMerge(buckets.mountain2),
      tunnel4: safeMerge(buckets.tunnel4),
    },
    junctionsGeo,
    crosswalkThroatsGeo,
    interchangeApronsGeo,
    concreteGeo: safeMerge(concreteParts),
    brickGeo: safeMerge(brickParts),
    tunnelInteriorGeo: safeMerge(tunnelInteriorParts),
    tunnelSignGeo: safeMerge(tunnelSignParts),
    foliageGeo: safeMerge(foliageParts),
    woodBarkGeo: safeMerge(woodBarkParts),
    leafCardsGeo: safeMerge(leafParts),
    flowerGeo: safeMerge(flowerParts, true),
    metalStatueGeo: safeMerge(metalStatueParts),
    lampGlowGeo: safeMerge(lampGlowParts),
    nightLightBeamsGeo: safeMerge(poleRegistry.nightBeamParts, true),
    nightLightPoolsGeo: safeMerge(poleRegistry.nightPoolParts, true),
    nightLightFlaresGeo: safeMerge(poleRegistry.nightFlareParts, true),
    speedbreakersGeo: safeMerge(speedbreakerParts),
    mountainsGeo: buildMountainLandforms(),
  };
}
