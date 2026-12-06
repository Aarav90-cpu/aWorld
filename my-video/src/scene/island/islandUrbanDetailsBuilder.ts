import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  generateIslandCityPlan,
  gridLocalToWorld,
  SUPERBLOCK_D,
  SUPERBLOCK_W,
  type PlannedBuilding,
  type PlannedPark,
  type SecondaryIntersection,
  type SecondaryStreetSegment,
} from "./islandBuildingsMath";
import {
  generateMountainForestPlacements,
  type MountainBoulderPlacement,
  type MountainTreePlacement,
} from "./islandMath";

export interface BuiltUrbanDetailsGeometries {
  /** Secondary neighborhood 2-lane asphalt street ribbons + intersection pads + cul-de-sacs (local2 asphalt shader) */
  secondaryRoadsGeo: THREE.BufferGeometry;
  /** Secondary street interlocking-paver sidewalks, building wrap-around footpaths, alleyways & park trails */
  secondarySidewalksGeo: THREE.BufferGeometry;
  /** Compound perimeter walls, gate piers, security booths, driveways, parking stripes, parks, playgrounds, sports courts, streetlamps & drains */
  urbanPropsGeo: THREE.BufferGeometry;
  /** Park & courtyard shade tree trunks/branches (woodBarkMat) */
  urbanBarkGeo: THREE.BufferGeometry;
  /** Park & courtyard wind-swaying tree/shrub canopies (leafCardsMat) */
  urbanLeafGeo: THREE.BufferGeometry;
  /** Park & courtyard wind-swaying flowers (flowerMat) */
  urbanFlowerGeo: THREE.BufferGeometry;
  /** Warm night-glowing secondary streetlamp heads, park globe lamps & compound gate-pillar lanterns (lampGlowMat) */
  urbanLampGlowGeo: THREE.BufferGeometry;
}

type RGB = [number, number, number];

// Material UV.x codes matching STREET_PROP_FRAGMENT_SHADER:
// 0.15 => Matte architectural stone / plaster / timber / rubber surfacing / turf / painted markings
// 0.45 => Glossy enamel (playground slide, red fire hydrants, sports hoops, boom barrier stripes)
// 0.75 => Dark forged cast-iron / anodized steel (gates, streetlamp poles, swingset frames, bollards, drains)
const PROP_MATTE = 0.15;
const PROP_GLOSS = 0.45;
const PROP_METAL = 0.75;

const STREET_ASPHALT_Y = 0.145;
const INTERSECTION_ASPHALT_Y = 0.152;
const SIDEWALK_TOP_Y = 0.30;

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
  if (!merged) throw new Error("Failed to merge urban details geometries");
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function paintProp(
  raw: THREE.BufferGeometry,
  rgb: RGB,
  matCodeUvX: number,
): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  if (geo !== raw) raw.dispose();
  const count = geo.attributes.position.count;
  const cols = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = rgb[0];
    cols[i * 3 + 1] = rgb[1];
    cols[i * 3 + 2] = rgb[2];
    uvs[i * 2] = matCodeUvX;
    uvs[i * 2 + 1] = 0.5;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function makeYawMatrix(x: number, y: number, z: number, yawRad: number): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  m.makeRotationY(yawRad);
  m.setPosition(x, y, z);
  return m;
}

/**
 * Helper to create a flat horizontal textured quad slab with custom UVs (used for roads & paver sidewalks!).
 */
function createHorizontalRibbonQuad(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rx: number,
  rz: number,
  latMin: number,
  latMax: number,
  y: number,
  uMin: number,
  uMax: number,
  vStart: number,
  vEnd: number,
): THREE.BufferGeometry {
  const p0x = ax + rx * latMin;
  const p0z = az + rz * latMin;
  const p1x = ax + rx * latMax;
  const p1z = az + rz * latMax;
  const p2x = bx + rx * latMax;
  const p2z = bz + rz * latMax;
  const p3x = bx + rx * latMin;
  const p3z = bz + rz * latMin;

  const positions = new Float32Array([
    p0x, y, p0z, p2x, y, p2z, p1x, y, p1z,
    p0x, y, p0z, p3x, y, p3z, p2x, y, p2z,
  ]);
  const normals = new Float32Array([
    0, 1, 0, 0, 1, 0, 0, 1, 0,
    0, 1, 0, 0, 1, 0, 0, 1, 0,
  ]);
  const uvs = new Float32Array([
    uMin, vStart, uMax, vEnd, uMax, vStart,
    uMin, vStart, uMin, vEnd, uMax, vEnd,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return g;
}

/**
 * Creates a raised interlocking-paver sidewalk slab box (with proper paver top UV + granite curb sides!).
 */
function createPaverRectInLocal(
  w: number,
  d: number,
  ox: number,
  topY: number,
  oz: number,
  thickness: number,
  mat: THREE.Matrix4,
  uSpan = 0.85,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, thickness, d);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    // Map local coordinates into clean repeating paver coordinates (u in [0.16..0.88] avoids curb stripe on courtyard pads!)
    uv.setXY(i, 0.18 + ((px / Math.max(w, 0.1)) + 0.5) * uSpan * 0.72, pz + d * 0.5);
  }
  g.translate(ox, topY - thickness * 0.5, oz);
  g.applyMatrix4(mat);
  return g;
}

/**
 * Builds a single crisp secondary neighborhood street segment:
 * - 2-lane crushed-aggregate asphalt roadway (pulled back cleanly at intersections so centerlines never clash!)
 * - Raised interlocking-paver footpaths & granite curbs on BOTH sides
 * - Semicircular turnaround bulb at dead-end turnarounds + crosswalk bars at main-avenue T-junction ties
 * - Dark-gunmetal neighborhood streetlamps (with warm night lamp glow!), curb storm drain grates & corner hydrants!
 */
function appendSecondaryStreet(
  seg: SecondaryStreetSegment,
  roadParts: THREE.BufferGeometry[],
  sidewalkParts: THREE.BufferGeometry[],
  propParts: THREE.BufferGeometry[],
  lampGlowParts: THREE.BufferGeometry[],
): void {
  const halfW = seg.width * 0.5;
  const swW = seg.sidewalkWidth;

  // Pull back striped carriageway cleanly from intersection boxes (4.8m) so intersection pad is crisp!
  const trimStart = seg.startKind === "intersection" ? 4.8 : 0.0;
  const trimEnd = seg.endKind === "intersection" ? 4.8 : 0.0;
  const usableLen = seg.length - trimStart - trimEnd;
  if (usableLen < 3.0) return;

  const ax = seg.startX + seg.tx * trimStart;
  const az = seg.startZ + seg.tz * trimStart;
  const bx = seg.endX - seg.tx * trimEnd;
  const bz = seg.endZ - seg.tz * trimEnd;

  // 1. Main 2-lane asphalt carriageway (u = 0..1 triggers dashed yellow centerline & white edge stripes in local2 shader!)
  roadParts.push(
    createHorizontalRibbonQuad(
      ax,
      az,
      bx,
      bz,
      seg.rx,
      seg.rz,
      -halfW,
      halfW,
      STREET_ASPHALT_Y,
      0.0,
      1.0,
      0.0,
      usableLen,
    ),
  );

  // 2. Raised Interlocking-Paver Sidewalks on BOTH sides (pulled back at avenue ties to join main avenue footpath flush!)
  const swTrimStart =
    seg.startKind === "intersection" ? 5.2 : seg.startKind === "avenue_tie" ? 3.8 : 0.5;
  const swTrimEnd =
    seg.endKind === "intersection" ? 5.2 : seg.endKind === "avenue_tie" ? 3.8 : 0.5;
  const swLen = seg.length - swTrimStart - swTrimEnd;

  if (swLen >= 4.0) {
    const sx0 = seg.startX + seg.tx * swTrimStart;
    const sz0 = seg.startZ + seg.tz * swTrimStart;
    const sx1 = seg.endX - seg.tx * swTrimEnd;
    const sz1 = seg.endZ - seg.tz * swTrimEnd;

    const midX = (sx0 + sx1) * 0.5;
    const midZ = (sz0 + sz1) * 0.5;
    const segYaw = Math.atan2(seg.tx, seg.tz);
    const segMat = makeYawMatrix(midX, 0, midZ, segYaw);

    for (const side of [-1, 1] as const) {
      // Sidewalk box slab (top at SIDEWALK_TOP_Y = 0.30, curb thickness 0.28m)
      const latCenter = side * (halfW + swW * 0.5);
      const swGeo = new THREE.BoxGeometry(swW, 0.28, swLen);
      // Map UVs so curbstone (u = 0..0.14) sits along the inner road-facing edge!
      const pos = swGeo.attributes.position;
      const uv = swGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        // side = +1 -> inner road edge is at -swW/2; side = -1 -> inner road edge is at +swW/2
        const distFromCurb = side > 0 ? (px + swW * 0.5) / swW : (swW * 0.5 - px) / swW;
        uv.setXY(i, Math.max(0, Math.min(1, distFromCurb)), pz + swLen * 0.5);
      }
      swGeo.translate(latCenter, SIDEWALK_TOP_Y - 0.14, 0);
      swGeo.applyMatrix4(segMat);
      sidewalkParts.push(swGeo);
    }

    // 3. Neighborhood Streetlamps, Curb Storm Drains & Fire Hydrants spaced cleanly along the street!
    const lampStep = 30.0;
    let lampIdx = 0;
    for (let d = 10.0; d < swLen - 9.0; d += lampStep) {
      const side = lampIdx % 2 === 0 ? 1 : -1;
      const lx = sx0 + seg.tx * d + seg.rx * (side * (halfW + 0.55));
      const lz = sz0 + seg.tz * d + seg.rz * (side * (halfW + 0.55));
      const faceRoadYaw = Math.atan2(-side * seg.rx, -side * seg.rz);
      const lampMat = makeYawMatrix(lx, SIDEWALK_TOP_Y, lz, faceRoadYaw);

      // Tapered dark-gunmetal streetlamp pole + curved luminaire arm
      const plinth = new THREE.CylinderGeometry(0.16, 0.20, 0.35, 6);
      plinth.translate(0, 0.175, 0);
      plinth.applyMatrix4(lampMat);
      propParts.push(paintProp(plinth, [0.16, 0.18, 0.21], PROP_METAL));

      const pole = new THREE.CylinderGeometry(0.075, 0.115, 6.2, 6);
      pole.translate(0, 3.25, 0);
      pole.applyMatrix4(lampMat);
      propParts.push(paintProp(pole, [0.15, 0.17, 0.20], PROP_METAL));

      const arm = new THREE.BoxGeometry(0.11, 0.10, 1.45);
      arm.translate(0, 6.25, 0.65);
      arm.applyMatrix4(lampMat);
      propParts.push(paintProp(arm, [0.15, 0.17, 0.20], PROP_METAL));

      const head = new THREE.BoxGeometry(0.32, 0.12, 0.56);
      head.translate(0, 6.22, 1.32);
      head.applyMatrix4(lampMat);
      propParts.push(paintProp(head, [0.22, 0.24, 0.27], PROP_METAL));

      // Warm glowing LED diffuser lens facing downward (lights up vividly at night!)
      const glow = new THREE.BoxGeometry(0.24, 0.08, 0.44);
      glow.translate(0, 6.14, 1.32);
      glow.applyMatrix4(lampMat);
      lampGlowParts.push(glow);

      // Matching cast-iron storm drain grate tucked right into the street gutter beside the pole!
      const gx = sx0 + seg.tx * d + seg.rx * (side * (halfW - 0.30));
      const gz = sz0 + seg.tz * d + seg.rz * (side * (halfW - 0.30));
      const drain = new THREE.BoxGeometry(0.52, 0.04, 1.05);
      drain.applyMatrix4(makeYawMatrix(gx, STREET_ASPHALT_Y + 0.015, gz, segYaw));
      propParts.push(paintProp(drain, [0.12, 0.13, 0.15], PROP_METAL));

      // Red fire hydrant near every second lamp post on opposite sidewalk edge!
      if (lampIdx % 2 === 1) {
        const hx = sx0 + seg.tx * d + seg.rx * (-side * (halfW + 0.58));
        const hz = sz0 + seg.tz * d + seg.rz * (-side * (halfW + 0.58));
        const hyd = new THREE.CylinderGeometry(0.14, 0.17, 0.72, 7);
        hyd.translate(hx, SIDEWALK_TOP_Y + 0.36, hz);
        propParts.push(paintProp(hyd, [0.78, 0.10, 0.09], PROP_GLOSS));
      }

      lampIdx++;
    }
  }

  // 4. Seamless Flared Avenue T-Junction Asphalt Weld + Crosswalk & Stop Bar (ZERO gaps at any angle!)
  const addEndAvenueWeldAndCrosswalk = (
    endX: number,
    endZ: number,
    inwardTx: number,
    inwardTz: number,
  ) => {
    const yaw = Math.atan2(inwardTx, inwardTz);
    // Extend an unstriped asphalt weld apron 3.4m OUTWARD into the primary avenue's outer lane
    // (sits 0.018m below primary avenue surface so avenue markings paint cleanly on top with zero Z-fighting!)
    const weldGeo = new THREE.PlaneGeometry(seg.width + 3.6, 4.4);
    weldGeo.rotateX(-Math.PI * 0.5);
    const wuv = weldGeo.attributes.uv;
    for (let i = 0; i < wuv.count; i++) wuv.setXY(i, 0.25, 0.5);
    weldGeo.translate(0, STREET_ASPHALT_Y - 0.004, -1.6);
    weldGeo.applyMatrix4(makeYawMatrix(endX, 0, endZ, yaw));
    roadParts.push(weldGeo);

    const m = makeYawMatrix(endX + inwardTx * 2.5, STREET_ASPHALT_Y + 0.024, endZ + inwardTz * 2.5, yaw);
    for (let s = -2; s <= 2; s++) {
      const stripe = new THREE.BoxGeometry(0.58, 0.016, 2.2);
      stripe.translate(s * 1.25, 0, 0);
      stripe.applyMatrix4(m);
      propParts.push(paintProp(stripe, [0.92, 0.92, 0.90], PROP_MATTE));
    }
    // White stop bar right behind crosswalk
    const stopBar = new THREE.BoxGeometry(halfW - 0.3, 0.016, 0.42);
    stopBar.translate(halfW * 0.48, 0, 1.75);
    stopBar.applyMatrix4(m);
    propParts.push(paintProp(stopBar, [0.92, 0.92, 0.90], PROP_MATTE));
  };

  if (seg.startKind === "avenue_tie") {
    addEndAvenueWeldAndCrosswalk(seg.startX, seg.startZ, seg.tx, seg.tz);
  }
  if (seg.endKind === "avenue_tie") {
    addEndAvenueWeldAndCrosswalk(seg.endX, seg.endZ, -seg.tx, -seg.tz);
  }

  // 5. Neat Semicircular Cul-de-Sac Turnaround Bulb at dead-end turnarounds (ZERO abrupt chopped road stubs!)
  const addTurnaroundBulb = (ex: number, ez: number) => {
    const disc = new THREE.CircleGeometry(halfW + 1.4, 16);
    disc.rotateX(-Math.PI * 0.5);
    // Keep UVs inside clean asphalt zone (u = 0.25) so no centerline cuts through the bulb!
    const uv = disc.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25, 0.5);
    disc.translate(ex, STREET_ASPHALT_Y + 0.004, ez);
    roadParts.push(disc);

    // Outer granite curb ring around the cul-de-sac
    const curb = new THREE.CylinderGeometry(halfW + 2.5, halfW + 2.6, 0.24, 16);
    curb.translate(ex, SIDEWALK_TOP_Y - 0.14, ez);
    // Place sidewalk curb ring slightly below asphalt disc center so only outer collar shows cleanly!
    const ring = new THREE.RingGeometry(halfW + 1.35, halfW + 2.8, 16);
    ring.rotateX(-Math.PI * 0.5);
    ring.translate(ex, SIDEWALK_TOP_Y - 0.02, ez);
    sidewalkParts.push(ring);
    curb.dispose();
  };

  if (seg.startKind === "turnaround") {
    addTurnaroundBulb(seg.startX, seg.startZ);
  }
  if (seg.endKind === "turnaround") {
    addTurnaroundBulb(seg.endX, seg.endZ);
  }
}

/**
 * Builds a clean flush asphalt intersection pad & 4-way painted zebra crosswalks wherever secondary streets cross!
 */
function appendSecondaryIntersection(
  inter: SecondaryIntersection,
  roadParts: THREE.BufferGeometry[],
  propParts: THREE.BufferGeometry[],
): void {
  const mat = makeYawMatrix(inter.x, 0, inter.z, inter.yawRad);
  const padSize = inter.size;

  // Clean unstriped asphalt intersection box (u = 0.25 -> smooth crushed aggregate asphalt with zero stray dashes!)
  const pad = new THREE.PlaneGeometry(padSize, padSize);
  pad.rotateX(-Math.PI * 0.5);
  const uv = pad.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.24, 0.5);
  }
  pad.translate(0, INTERSECTION_ASPHALT_Y, 0);
  pad.applyMatrix4(mat);
  roadParts.push(pad);

  // Crisp white zebra crosswalk stripes on each actually-connected leg!
  const addLegCrosswalk = (localYaw: number) => {
    const legMat = new THREE.Matrix4().multiplyMatrices(
      mat,
      new THREE.Matrix4().makeRotationY(localYaw),
    );
    for (let s = -2; s <= 2; s++) {
      const bar = new THREE.BoxGeometry(0.55, 0.016, 2.05);
      bar.translate(s * 1.25, INTERSECTION_ASPHALT_Y + 0.018, padSize * 0.42);
      bar.applyMatrix4(legMat);
      propParts.push(paintProp(bar, [0.92, 0.92, 0.90], PROP_MATTE));
    }
  };

  if (inter.hasPosZ) addLegCrosswalk(0);
  if (inter.hasNegZ) addLegCrosswalk(Math.PI);
  if (inter.hasPosX) addLegCrosswalk(Math.PI * 0.5);
  if (inter.hasNegX) addLegCrosswalk(-Math.PI * 0.5);
}

/**
 * Adds a compact wind-swaying shade tree (trunk + canopy leaf cards + optional blossoms) for parks & courtyards!
 */
function addCompactShadeTree(
  x: number,
  y: number,
  z: number,
  height: number,
  seed: number,
  barkParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
): void {
  const trunkH = height * 0.48;
  const trunk = new THREE.CylinderGeometry(0.14, 0.24, trunkH, 6);
  trunk.translate(x, y + trunkH * 0.5, z);
  barkParts.push(trunk);

  // 2 subtle forked boughs
  for (let b = 0; b < 2; b++) {
    const ang = detHash(seed + b * 7.3) * Math.PI * 2;
    const bough = new THREE.CylinderGeometry(0.06, 0.11, trunkH * 0.45, 5);
    bough.rotateZ(0.52);
    bough.rotateY(ang);
    bough.translate(x + Math.cos(ang) * 0.35, y + trunkH * 0.92, z + Math.sin(ang) * 0.35);
    barkParts.push(bough);
  }

  // 10 crisp wind-swaying botanical leaf cards forming a full rounded crown!
  const crownY = y + trunkH + height * 0.24;
  const crownR = height * 0.34;
  for (let c = 0; c < 10; c++) {
    const a = (c / 10) * Math.PI * 2 + detHash(seed + c * 3.1) * 0.5;
    const elev = (c % 3 - 1) * crownR * 0.42;
    const rad = crownR * (0.35 + detHash(seed + c * 5.7) * 0.55);
    const sz = crownR * (0.95 + detHash(seed + c * 8.9) * 0.45);
    const card = new THREE.PlaneGeometry(sz, sz);
    card.rotateX(0.32 + detHash(seed + c * 2.3) * 0.72);
    card.rotateY(a);
    card.translate(x + Math.cos(a) * rad, crownY + elev, z + Math.sin(a) * rad);
    leafParts.push(card);
  }

  // Occasional sunlit ornamental tree blossoms!
  if (detHash(seed + 17.1) > 0.45) {
    const palette: RGB[] = [
      [0.98, 0.58, 0.74],
      [1.0, 0.84, 0.24],
      [0.96, 0.46, 0.30],
      [0.88, 0.84, 0.98],
    ];
    const col = palette[Math.abs(Math.floor(seed * 3)) % palette.length];
    for (let f = 0; f < 4; f++) {
      const a = detHash(seed * 1.9 + f * 9.1) * Math.PI * 2;
      const fl = new THREE.PlaneGeometry(0.58, 0.58);
      fl.rotateX(-0.45 + detHash(seed + f) * 0.4);
      fl.rotateY(a);
      fl.translate(
        x + Math.cos(a) * crownR * 0.75,
        crownY + crownR * 0.35 + (f % 2) * 0.22,
        z + Math.sin(a) * crownR * 0.75,
      );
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
 * Builds the IRL architectural site-plan compound around EVERY building:
 * - Perimeter masonry boundary wall with stone coping caps & pilasters (or granite civic plaza + bollards for Downtown)
 * - Gated Entrance & Exit opening facing DIRECTLY toward the adjacent street with twin stone gate pillars & warm night lanterns
 * - Security guardhouse & red/white boom barrier on apartments, Uptown towers & Shopping Malls
 * - Flush paved driveway apron connecting from the compound gate across the sidewalk curb cut into the street!
 * - Wrap-around internal pedestrian footpath hugging all 4 sides of the building + lobby entrance walkway
 * - Striped surface parking bays (2.5m x 5.0m) on Shopping Malls & apartment forecourts + manicured courtyard lawn & trees!
 */
function appendBuildingCompound(
  b: PlannedBuilding,
  sidewalkParts: THREE.BufferGeometry[],
  propParts: THREE.BufferGeometry[],
  barkParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
  lampGlowParts: THREE.BufferGeometry[],
): void {
  const mat = makeYawMatrix(b.x, b.y, b.z, b.yawRad);
  const LW = b.lotWidth;
  const LD = b.lotDepth;
  const halfLW = LW * 0.5;
  const halfLD = LD * 0.5;
  const bz = b.buildingOffsetZ;

  const pushBox = (
    w: number,
    h: number,
    d: number,
    ox: number,
    botY: number,
    oz: number,
    rgb: RGB,
    matCode: number,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(ox, botY + h * 0.5, oz);
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, rgb, matCode));
  };

  // Warm cohesive stone/stucco compound wall palette synced to building district!
  const wallCol: RGB =
    b.district === "uptown"
      ? [0.82, 0.77, 0.68]
      : b.district === "coastal_suburb"
        ? [0.88, 0.85, 0.79]
        : [0.74, 0.73, 0.70];
  const capCol: RGB = [0.54, 0.53, 0.50];
  const asphaltDriveCol: RGB = [0.18, 0.19, 0.21];
  const lawnCol: RGB = [0.22, 0.44, 0.18];
  const gateMetalCol: RGB = [0.16, 0.18, 0.22];
  const stripeWhite: RGB = [0.92, 0.92, 0.90];

  // =========================================================================
  // CASE A: LARGE SHOPPING MALL COMMERCIAL COMPOUND (Full Super-Block!)
  //         Dual IN/OUT gated driveways, landscaped central divider, striped parking rows, promenade!
  // =========================================================================
  if (b.archetype === "mall") {
    // 1. Expansive concrete retail promenade wrapping the entire mall footprint
    sidewalkParts.push(
      createPaverRectInLocal(b.width + 6.0, b.depth + 6.0, 0, 0.21, bz, 0.22, mat),
    );

    // 2. Full front & side asphalt parking forecourt pad!
    const forecourtD = halfLD - (bz + b.depth * 0.5 + 2.6);
    if (forecourtD > 4.0) {
      const fcCenterZ = halfLD - forecourtD * 0.5 - 0.5;
      pushBox(LW - 1.6, 0.16, forecourtD, 0, 0.02, fcCenterZ, asphaltDriveCol, PROP_MATTE);

      // Painted white 2.5m x 4.8m parking stall stripes in 2 clean flanks (Left & Right of central grand entry!)
      for (const side of [-1, 1] as const) {
        const startX = side * 7.5;
        const endX = side * (halfLW - 3.2);
        const minX = Math.min(startX, endX);
        const maxX = Math.max(startX, endX);
        for (let px = minX; px <= maxX + 0.1; px += 2.8) {
          pushBox(0.14, 0.02, 4.8, px, 0.18, fcCenterZ + 1.5, stripeWhite, PROP_MATTE);
        }
        // Horizontal curb wheel-stop bar
        pushBox(maxX - minX, 0.14, 0.24, (minX + maxX) * 0.5, 0.18, fcCenterZ - 1.0, capCol, PROP_MATTE);
      }

      // Grand landscaped central mall entrance pedestrian promenade island
      sidewalkParts.push(
        createPaverRectInLocal(5.6, forecourtD + 1.2, 0, 0.26, fcCenterZ, 0.24, mat),
      );
      pushBox(2.4, 0.32, forecourtD * 0.65, 0, 0.24, fcCenterZ, lawnCol, PROP_MATTE);
    }

    // 3. Low ornamental stone perimeter wall along all 4 sides with WIDE dual IN & OUT gated openings at front (+Z)!
    const wallH = 1.45;
    const wallT = 0.42;
    // Back (-Z), Left (-X), Right (+X) perimeter walls + coping
    pushBox(LW, wallH, wallT, 0, 0, -halfLD + wallT * 0.5, wallCol, PROP_MATTE);
    pushBox(LW + 0.16, 0.16, wallT + 0.16, 0, wallH, -halfLD + wallT * 0.5, capCol, PROP_MATTE);
    for (const sx of [-1, 1] as const) {
      pushBox(wallT, wallH, LD, sx * (halfLW - wallT * 0.5), 0, 0, wallCol, PROP_MATTE);
      pushBox(wallT + 0.16, 0.16, LD + 0.16, sx * (halfLW - wallT * 0.5), wallH, 0, capCol, PROP_MATTE);
    }

    // Front (+Z) wall split into 3 clean segments leaving TWO 7.2m wide IN/OUT vehicle gate openings!
    // Openings centered at x = -11.5 (ENTRANCE) and x = +11.5 (EXIT)
    const frontSegs: [number, number][] = [
      [-halfLW, -15.2],
      [-7.8, 7.8],
      [15.2, halfLW],
    ];
    for (const [x0, x1] of frontSegs) {
      const segW = x1 - x0;
      if (segW <= 0.5) continue;
      const cx = (x0 + x1) * 0.5;
      pushBox(segW, 1.15, wallT, cx, 0, halfLD - wallT * 0.5, wallCol, PROP_MATTE);
      pushBox(segW + 0.14, 0.15, wallT + 0.14, cx, 1.15, halfLD - wallT * 0.5, capCol, PROP_MATTE);
    }

    // Twin grand stone gate piers + glowing lanterns + boom barriers + driveway aprons at BOTH IN & OUT gates!
    for (const gx of [-11.5, 11.5]) {
      // Driveway apron bridging across the sidewalk verge right into the neighborhood street!
      pushBox(6.8, 0.30, 4.9, gx, 0.025, halfLD + 1.65, asphaltDriveCol, PROP_MATTE);
      // Security ticket/guard booth beside each gate
      pushBox(1.8, 2.4, 2.2, gx + (gx < 0 ? 4.6 : -4.6), 0.18, halfLD - 1.8, [0.85, 0.86, 0.88], PROP_MATTE);
      pushBox(2.2, 0.22, 2.6, gx + (gx < 0 ? 4.6 : -4.6), 2.58, halfLD - 1.8, [0.22, 0.26, 0.34], PROP_METAL);
      // Red/white striped boom barrier arm!
      pushBox(3.4, 0.12, 0.12, gx, 1.05, halfLD - 1.2, [0.86, 0.14, 0.12], PROP_GLOSS);

      for (const side of [-1, 1] as const) {
        const px = gx + side * 3.7;
        pushBox(0.88, 2.75, 0.88, px, 0, halfLD - 0.35, wallCol, PROP_MATTE);
        pushBox(1.06, 0.20, 1.06, px, 2.75, halfLD - 0.35, capCol, PROP_MATTE);
        const lamp = new THREE.BoxGeometry(0.42, 0.42, 0.42);
        lamp.translate(px, 3.16, halfLD - 0.35);
        lamp.applyMatrix4(mat);
        lampGlowParts.push(lamp);
      }
    }

    // 4 ornamental shade trees framing the Mall front corners
    for (const tx of [-halfLW + 4.5, -3.5, 3.5, halfLW - 4.5]) {
      const tp = new THREE.Vector3(tx, 0.18, halfLD - 3.6).applyMatrix4(mat);
      addCompactShadeTree(tp.x, tp.y, tp.z, 5.4, b.seed + tx * 3.7, barkParts, leafParts, flowerParts);
    }
    return;
  }

  // =========================================================================
  // CASE B: DOWNTOWN CIVIC PLAZA / RETAIL STREETFRONT (No solid residential boundary wall)
  //         Granite plaza apron, stainless security bollards, lobby steps & recessed planter trees!
  // =========================================================================
  if (!b.hasCompoundWall) {
    // Full paved granite civic plaza wrapping the entire parcel up to the sidewalk
    sidewalkParts.push(createPaverRectInLocal(LW, LD, 0, 0.22, 0, 0.24, mat));

    // Subtle dark granite drop-off apron at front street edge (+Z)
    pushBox(Math.min(11.0, LW * 0.55), 0.16, 3.6, 0, 0.08, halfLD - 1.5, asphaltDriveCol, PROP_MATTE);

    // Sleek brushed-steel pedestrian safety bollards lining the front civic plaza edge!
    const bollardCount = 6;
    for (let i = 0; i < bollardCount; i++) {
      const bx = -halfLW + 2.2 + (i / (bollardCount - 1)) * (LW - 4.4);
      if (Math.abs(bx) < 3.4) continue; // Keep central lobby drop-off open!
      const bol = new THREE.CylinderGeometry(0.11, 0.12, 0.92, 6);
      bol.translate(bx, 0.68, halfLD - 0.55);
      bol.applyMatrix4(mat);
      propParts.push(paintProp(bol, [0.32, 0.35, 0.40], PROP_METAL));
    }

    // Twin architectural granite planter boxes flanking the lobby entrance
    for (const sx of [-1, 1] as const) {
      const px = sx * (halfLW - 3.0);
      pushBox(3.4, 0.55, 2.2, px, 0.22, halfLD - 2.6, capCol, PROP_MATTE);
      pushBox(3.0, 0.58, 1.8, px, 0.22, halfLD - 2.6, lawnCol, PROP_MATTE);
      if (detHash(b.seed + sx * 11.3) > 0.35) {
        const tp = new THREE.Vector3(px, 0.72, halfLD - 2.6).applyMatrix4(mat);
        addCompactShadeTree(tp.x, tp.y, tp.z, 4.2, b.seed + sx * 7.1, barkParts, leafParts, flowerParts);
      }
    }
    return;
  }

  // =========================================================================
  // CASE C: RESIDENTIAL APARTMENT / UPTOWN TOWER / CONDO / VILLA COMPOUND!
  //         Surrounding perimeter wall with coping & pilasters, twin lantern gate piers,
  //         open steel gate leaves, paved driveway entrance/exit, wrap-around footpath & courtyard lawn!
  // =========================================================================
  // 1. Manicured courtyard lawn base inside compound walls (grounds the entire property cleanly!)
  pushBox(LW - 0.6, 0.14, LD - 0.6, 0, 0.0, 0, lawnCol, PROP_MATTE);

  // 2. Wrap-around internal interlocking-paver footpath (1.7m wide hugging all 4 sides of building!)
  sidewalkParts.push(
    createPaverRectInLocal(b.width + 3.4, b.depth + 3.4, 0, 0.19, bz, 0.18, mat),
  );

  // 3. Dedicated Front Entrance/Exit Gate Width & Pedestrian Entry Path!
  const isCompactPocket = LW < 17.0;
  const gateOpenW = isCompactPocket ? 3.2 : b.archetype === "villa" ? 4.4 : 6.2;
  const halfGate = gateOpenW * 0.5;
  const frontSetback = halfLD - (bz + b.depth * 0.5);

  // Paved asphalt/stone entrance & exit driveway inside courtyard + curb-cut apron crossing sidewalk to street!
  const driveLen = Math.max(3.2, frontSetback + 1.2);
  const driveCenterZ = halfLD + 0.4 - driveLen * 0.5;
  pushBox(gateOpenW - 0.35, 0.17, driveLen, 0, 0.03, driveCenterZ, asphaltDriveCol, PROP_MATTE);
  const apronReach = isCompactPocket ? 1.8 : 3.4;
  pushBox(
    gateOpenW - 0.55,
    isCompactPocket ? 0.18 : 0.30,
    apronReach,
    0,
    0.025,
    halfLD + apronReach * 0.5,
    asphaltDriveCol,
    PROP_MATTE,
  );

  // Separate raised pedestrian footpath ramp right beside the driveway leading straight to the building lobby!
  if (!isCompactPocket) {
    sidewalkParts.push(
      createPaverRectInLocal(1.8, Math.max(3.0, frontSetback + 0.6), -halfGate - 1.1, 0.21, halfLD - frontSetback * 0.5, 0.19, mat),
    );
  }

  // 4. Striped Surface Visitor Parking Bays inside larger residential apartment forecourts!
  if (b.hasParkingForecourt && frontSetback >= 4.8 && LW >= 22.0) {
    const parkPadW = Math.min(7.5, halfLW - halfGate - 1.4);
    if (parkPadW >= 4.2) {
      const px = halfGate + 0.6 + parkPadW * 0.5;
      const pz = halfLD - 3.1;
      pushBox(parkPadW, 0.16, 4.6, px, 0.03, pz, asphaltDriveCol, PROP_MATTE);
      // 2–3 crisp white parking bay lines
      const bays = Math.max(2, Math.floor(parkPadW / 2.4));
      for (let i = 0; i <= bays; i++) {
        const sx = halfGate + 0.8 + (i / bays) * (parkPadW - 0.4);
        pushBox(0.11, 0.02, 4.2, sx, 0.195, pz, stripeWhite, PROP_MATTE);
      }
    }
  }

  // 5. Surrounding Perimeter Boundary Wall (1.95m side/rear, 1.35m lower front wall for sightline!) + Coping + Pilasters!
  const sideWallH = b.archetype === "villa" ? 1.65 : 2.05;
  const frontWallH = b.archetype === "villa" ? 1.15 : 1.35;
  const wallT = 0.34;

  // Rear wall (-Z)
  pushBox(LW, sideWallH, wallT, 0, 0, -halfLD + wallT * 0.5, wallCol, PROP_MATTE);
  pushBox(LW + 0.14, 0.13, wallT + 0.14, 0, sideWallH, -halfLD + wallT * 0.5, capCol, PROP_MATTE);

  // Left (-X) & Right (+X) side walls
  for (const sx of [-1, 1] as const) {
    const wx = sx * (halfLW - wallT * 0.5);
    pushBox(wallT, sideWallH, LD, wx, 0, 0, wallCol, PROP_MATTE);
    pushBox(wallT + 0.14, 0.13, LD + 0.14, wx, sideWallH, 0, capCol, PROP_MATTE);
    // Corner & mid-wall structural pilasters for authentic architectural rhythm!
    for (const pz of [-halfLD + 0.3, 0, halfLD - 0.3]) {
      pushBox(0.56, sideWallH + 0.22, 0.56, wx, 0, pz, wallCol, PROP_MATTE);
      pushBox(0.68, 0.12, 0.68, wx, sideWallH + 0.22, pz, capCol, PROP_MATTE);
    }
  }

  // Front (+Z) wall left & right flanks framing the gated driveway entrance/exit!
  const flankW = Math.max(0.6, halfLW - halfGate);
  for (const sx of [-1, 1] as const) {
    const fx = sx * (halfGate + flankW * 0.5);
    pushBox(flankW, frontWallH, wallT, fx, 0, halfLD - wallT * 0.5, wallCol, PROP_MATTE);
    pushBox(flankW + 0.10, 0.12, wallT + 0.12, fx, frontWallH, halfLD - wallT * 0.5, capCol, PROP_MATTE);
    // Decorative wrought-iron top railing above lower front wall!
    pushBox(flankW - 0.3, 0.42, 0.08, fx, frontWallH + 0.12, halfLD - wallT * 0.5, gateMetalCol, PROP_METAL);
  }

  // 6. Twin Architectural Gate Pillars + Warm Night Lanterns + Open Wrought-Iron Gate Leaves!
  const pierH = b.archetype === "villa" ? 2.15 : 2.55;
  for (const sx of [-1, 1] as const) {
    const px = sx * (halfGate + 0.32);
    pushBox(0.68, pierH, 0.68, px, 0, halfLD - 0.32, wallCol, PROP_MATTE);
    pushBox(0.84, 0.16, 0.84, px, pierH, halfLD - 0.32, capCol, PROP_MATTE);

    // Warm glowing gate-pillar lantern!
    const lantern = new THREE.BoxGeometry(0.32, 0.34, 0.32);
    lantern.translate(px, pierH + 0.32, halfLD - 0.32);
    lantern.applyMatrix4(mat);
    lampGlowParts.push(lantern);

    // Partially swung-inward dark iron entrance gate leaf (welcoming open gate!)
    const leafW = halfGate * 0.84;
    const leaf = new THREE.BoxGeometry(leafW, 1.48, 0.10);
    leaf.translate(-sx * leafW * 0.5, 0.82, 0);
    leaf.rotateY(sx * 0.95);
    leaf.translate(sx * halfGate, 0, halfLD - 0.32);
    leaf.applyMatrix4(mat);
    propParts.push(paintProp(leaf, gateMetalCol, PROP_METAL));
  }

  // Compact Security Guardhouse Booth inside the main gate on Uptown Residences & Midrise Apartments!
  if ((b.archetype === "uptown_residence" || b.archetype === "midrise") && flankW >= 3.2) {
    const bx = -halfGate - 1.9;
    const bzCabin = halfLD - 1.95;
    pushBox(1.55, 2.25, 1.85, bx, 0.14, bzCabin, [0.86, 0.86, 0.84], PROP_MATTE);
    pushBox(1.95, 0.18, 2.25, bx, 2.39, bzCabin, [0.22, 0.25, 0.30], PROP_METAL);
  }

  // 7. Courtyard Shade Tree tucked into a front/side garden corner inside the compound wall!
  if (detHash(b.seed + 53.7) > 0.32 && flankW >= 3.0) {
    const treeSide = detHash(b.seed + 19.1) > 0.5 ? 1 : -1;
    const tx = treeSide * (halfLW - 2.6);
    const tz = halfLD - 2.6;
    const tp = new THREE.Vector3(tx, 0.14, tz).applyMatrix4(mat);
    addCompactShadeTree(tp.x, tp.y, tp.z, 3.8 + detHash(b.seed) * 1.6, b.seed + 41.3, barkParts, leafParts, flowerParts);
  }
}

/**
 * Builds a Rich IRL Neighborhood Park & Children's Playground occupying a full residential super-block:
 * - Low stone-and-timber perimeter park fence + 4 stone-pillared park gateways facing all 4 bounding streets
 * - Looping paved jogging/walking footpaths meeting at a central circular plaza
 * - Timber gazebo / pergola pavilion + park benches + warm night globe lamps
 * - Colorful Children's Playground on rubberized safety surfacing:
 *     Multi-part A-frame Swingset, Play Tower with peaked canopy & angled red slide, Seesaw!
 * - Community Basketball / Sports Half-Court with crisp white lines & twin backboards/hoops!
 * - Lush wind-swaying shade trees & ornamental flower gardens!
 */
function appendNeighborhoodPark(
  pk: PlannedPark,
  sidewalkParts: THREE.BufferGeometry[],
  propParts: THREE.BufferGeometry[],
  barkParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
  lampGlowParts: THREE.BufferGeometry[],
): void {
  const mat = makeYawMatrix(pk.x, pk.y, pk.z, pk.yawRad);
  const W = pk.width;
  const D = pk.depth;
  const halfW = W * 0.5;
  const halfD = D * 0.5;

  const pushBox = (
    w: number,
    h: number,
    d: number,
    ox: number,
    botY: number,
    oz: number,
    rgb: RGB,
    matCode: number,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(ox, botY + h * 0.5, oz);
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, rgb, matCode));
  };

  const pushCyl = (
    rt: number,
    rb: number,
    h: number,
    ox: number,
    botY: number,
    oz: number,
    rgb: RGB,
    matCode: number,
    segs = 8,
  ) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    g.translate(ox, botY + h * 0.5, oz);
    g.applyMatrix4(mat);
    propParts.push(paintProp(g, rgb, matCode));
  };

  // 1. Lush manicured emerald park turf pad
  pushBox(W - 0.4, 0.15, D - 0.4, 0, 0.0, 0, [0.20, 0.48, 0.17], PROP_MATTE);

  // 2. Low stone-base park perimeter curb & timber/iron railing with 4 wide 6.0m park gateways!
  const wallCol: RGB = [0.78, 0.74, 0.66];
  const capCol: RGB = [0.54, 0.52, 0.48];
  const railCol: RGB = [0.18, 0.22, 0.20];
  const gateHalf = 3.2;

  // North & South perimeter fences
  for (const sz of [-1, 1] as const) {
    const zPos = sz * (halfD - 0.25);
    const segW = halfW - gateHalf;
    for (const sx of [-1, 1] as const) {
      const cx = sx * (gateHalf + segW * 0.5);
      pushBox(segW, 0.62, 0.36, cx, 0.12, zPos, wallCol, PROP_MATTE);
      pushBox(segW, 0.45, 0.08, cx, 0.74, zPos, railCol, PROP_METAL);
      // Park entrance stone pier + warm globe lamp
      const px = sx * (gateHalf + 0.35);
      pushBox(0.76, 2.0, 0.76, px, 0.12, zPos, wallCol, PROP_MATTE);
      pushBox(0.92, 0.16, 0.92, px, 2.12, zPos, capCol, PROP_MATTE);
      const globe = new THREE.SphereGeometry(0.24, 8, 6);
      globe.translate(px, 2.50, zPos);
      globe.applyMatrix4(mat);
      lampGlowParts.push(globe);
    }
  }
  // East & West perimeter fences
  for (const sx of [-1, 1] as const) {
    const xPos = sx * (halfW - 0.25);
    const segD = halfD - gateHalf;
    for (const sz of [-1, 1] as const) {
      const cz = sz * (gateHalf + segD * 0.5);
      pushBox(0.36, 0.62, segD, xPos, 0.12, cz, wallCol, PROP_MATTE);
      pushBox(0.08, 0.45, segD, xPos, 0.74, cz, railCol, PROP_METAL);
      const pz = sz * (gateHalf + 0.35);
      pushBox(0.76, 2.0, 0.76, xPos, 0.12, pz, wallCol, PROP_MATTE);
      pushBox(0.92, 0.16, 0.92, xPos, 2.12, pz, capCol, PROP_MATTE);
    }
  }

  // 3. Cross-axis & Perimeter Looping Paved Jogging/Walking Footpaths + Central Circular Plaza!
  sidewalkParts.push(createPaverRectInLocal(W - 0.4, 3.2, 0, 0.21, 0, 0.16, mat));
  sidewalkParts.push(createPaverRectInLocal(3.2, D - 0.4, 0, 0.21, 0, 0.16, mat));
  // Outer jogging loop path inside perimeter
  sidewalkParts.push(createPaverRectInLocal(W - 8.0, 2.2, 0, 0.20, halfD - 5.2, 0.14, mat));
  sidewalkParts.push(createPaverRectInLocal(W - 8.0, 2.2, 0, 0.20, -halfD + 5.2, 0.14, mat));
  sidewalkParts.push(createPaverRectInLocal(2.2, D - 8.0, halfW - 5.2, 0.20, 0, 0.14, mat));
  sidewalkParts.push(createPaverRectInLocal(2.2, D - 8.0, -halfW + 5.2, 0.20, 0, 0.14, mat));

  // Central Circular Paver Plaza + Timber Pergola / Gazebo Pavilion!
  const plazaCyl = new THREE.CylinderGeometry(6.8, 7.0, 0.18, 20);
  plazaCyl.translate(0, 0.14, 0);
  plazaCyl.applyMatrix4(mat);
  propParts.push(paintProp(plazaCyl, [0.74, 0.71, 0.65], PROP_MATTE));

  // Timber Gazebo Pavilion at center (6 timber columns + warm terracotta hexagonal canopy roof!)
  const gazR = 3.2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    pushCyl(0.14, 0.16, 3.1, Math.cos(a) * gazR, 0.22, Math.sin(a) * gazR, [0.44, 0.27, 0.15], PROP_MATTE, 6);
  }
  const gazRoof = new THREE.ConeGeometry(4.1, 1.65, 6);
  gazRoof.translate(0, 3.1 + 0.22 + 0.82, 0);
  gazRoof.applyMatrix4(mat);
  propParts.push(paintProp(gazRoof, [0.66, 0.30, 0.20], PROP_MATTE));

  // Warm central gazebo lantern + 4 walkway globe lamp posts!
  const gazLight = new THREE.SphereGeometry(0.28, 8, 6);
  gazLight.translate(0, 3.05, 0);
  gazLight.applyMatrix4(mat);
  lampGlowParts.push(gazLight);

  for (const [lx, lz] of [
    [-12, -11],
    [12, -11],
    [-12, 11],
    [12, 11],
  ]) {
    pushCyl(0.08, 0.11, 3.4, lx, 0.15, lz, [0.16, 0.18, 0.21], PROP_METAL, 6);
    const gl = new THREE.SphereGeometry(0.26, 8, 6);
    gl.translate(lx, 3.68, lz);
    gl.applyMatrix4(mat);
    lampGlowParts.push(gl);
  }

  // 4 Park Benches framing the central plaza!
  for (const [bx, bz, rot] of [
    [-5.4, 2.8, 0.5],
    [5.4, 2.8, -0.5],
    [-5.4, -2.8, 2.6],
    [5.4, -2.8, -2.6],
  ]) {
    const bm = new THREE.Matrix4().multiplyMatrices(mat, makeYawMatrix(bx, 0.22, bz, rot));
    const seat = new THREE.BoxGeometry(2.1, 0.10, 0.52);
    seat.translate(0, 0.48, 0);
    seat.applyMatrix4(bm);
    propParts.push(paintProp(seat, [0.48, 0.28, 0.15], PROP_MATTE));
    const back = new THREE.BoxGeometry(2.1, 0.42, 0.08);
    back.translate(0, 0.72, -0.24);
    back.applyMatrix4(bm);
    propParts.push(paintProp(back, [0.48, 0.28, 0.15], PROP_MATTE));
    for (const sx of [-0.85, 0.85]) {
      const leg = new THREE.BoxGeometry(0.10, 0.48, 0.48);
      leg.translate(sx, 0.24, 0);
      leg.applyMatrix4(bm);
      propParts.push(paintProp(leg, [0.15, 0.17, 0.20], PROP_METAL));
    }
  }

  // =========================================================================
  // 4. COLORFUL CHILDREN'S PLAYGROUND ZONE (NW Quadrant: centered at -13.5, -12.5)
  //    Rubberized safety surfacing, A-Frame Swingset, Play Tower with Slide, Seesaw!
  // =========================================================================
  const pgX = -13.5;
  const pgZ = -12.5;
  // Two-tone safety rubberized playground surfacing (warm terracotta + sky-blue play mat!)
  pushBox(14.0, 0.10, 12.0, pgX, 0.15, pgZ, [0.76, 0.42, 0.26], PROP_MATTE);
  pushBox(8.5, 0.11, 7.2, pgX + 1.5, 0.15, pgZ, [0.22, 0.56, 0.78], PROP_MATTE);

  // Low timber playground safety border fence
  pushBox(14.4, 0.55, 0.18, pgX, 0.22, pgZ - 6.1, [0.58, 0.38, 0.22], PROP_MATTE);
  pushBox(0.18, 0.55, 12.2, pgX - 7.1, 0.22, pgZ, [0.58, 0.38, 0.22], PROP_MATTE);

  // A. Multi-part Children's Play Tower + Peaked Bright Yellow Canopy + Angled Red Slide!
  const twX = pgX + 2.2;
  const twZ = pgZ - 1.2;
  // 4 painted steel posts + raised play deck + safety railings
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-1.25, 1.25]) {
      pushCyl(0.08, 0.08, 3.6, twX + sx, 0.24, twZ + sz, [0.14, 0.46, 0.84], PROP_GLOSS, 6);
    }
  }
  pushBox(2.7, 0.18, 2.7, twX, 1.85, twZ, [0.88, 0.62, 0.18], PROP_MATTE);
  pushBox(2.7, 0.75, 0.12, twX, 2.02, twZ - 1.28, [0.14, 0.46, 0.84], PROP_GLOSS);
  pushBox(0.12, 0.75, 2.7, twX - 1.28, 2.02, twZ, [0.14, 0.46, 0.84], PROP_GLOSS);
  // Bright yellow/orange pyramidal play tower roof!
  const playRoof = new THREE.ConeGeometry(2.3, 1.35, 4);
  playRoof.rotateY(Math.PI * 0.25);
  playRoof.translate(twX, 3.84 + 0.67, twZ);
  playRoof.applyMatrix4(mat);
  propParts.push(paintProp(playRoof, [0.96, 0.74, 0.12], PROP_GLOSS));

  // Glossy Red Angled Slide Chute descending from play deck!
  const slide = new THREE.BoxGeometry(0.88, 0.14, 3.6);
  slide.rotateX(0.54);
  slide.translate(twX, 1.15, twZ + 2.65);
  slide.applyMatrix4(mat);
  propParts.push(paintProp(slide, [0.88, 0.16, 0.14], PROP_GLOSS));
  // Climbing ladder steps on the opposite side
  const ladder = new THREE.BoxGeometry(0.82, 0.12, 2.3);
  ladder.rotateX(-0.82);
  ladder.translate(twX + 1.55, 1.05, twZ);
  ladder.applyMatrix4(mat);
  propParts.push(paintProp(ladder, [0.95, 0.74, 0.12], PROP_GLOSS));

  // B. Multi-part Steel A-Frame Swingset with Twin Hanging Seats!
  const swX = pgX - 3.6;
  const swZ = pgZ + 0.4;
  // Top horizontal swing beam
  const topBar = new THREE.CylinderGeometry(0.075, 0.075, 4.4, 6);
  topBar.rotateX(Math.PI * 0.5);
  topBar.translate(swX, 3.15, swZ);
  topBar.applyMatrix4(mat);
  propParts.push(paintProp(topBar, [0.16, 0.58, 0.36], PROP_GLOSS));

  // Twin A-frame legs at both ends
  for (const sz of [-2.1, 2.1]) {
    for (const tilt of [-0.28, 0.28]) {
      const leg = new THREE.CylinderGeometry(0.065, 0.075, 3.2, 6);
      leg.rotateZ(tilt);
      leg.translate(swX + tilt * 1.45, 1.65, swZ + sz);
      leg.applyMatrix4(mat);
      propParts.push(paintProp(leg, [0.16, 0.58, 0.36], PROP_GLOSS));
    }
  }
  // 2 hanging swing seats + chains
  for (const seatZ of [-0.95, 0.95]) {
    pushBox(0.32, 0.08, 0.64, swX, 0.85, swZ + seatZ, [0.92, 0.18, 0.14], PROP_GLOSS);
    for (const cz of [-0.26, 0.26]) {
      pushCyl(0.02, 0.02, 2.25, swX, 0.90, swZ + seatZ + cz, [0.55, 0.58, 0.62], PROP_METAL, 4);
    }
  }

  // C. Colorful Seesaw!
  const ssX = pgX - 0.8;
  const ssZ = pgZ + 4.0;
  pushBox(0.32, 0.65, 0.42, ssX, 0.24, ssZ, [0.22, 0.25, 0.30], PROP_METAL);
  const plank = new THREE.BoxGeometry(3.6, 0.12, 0.34);
  plank.rotateZ(0.18);
  plank.translate(ssX, 0.88, ssZ);
  plank.applyMatrix4(mat);
  propParts.push(paintProp(plank, [0.96, 0.52, 0.12], PROP_GLOSS));

  // =========================================================================
  // 5. COMMUNITY BASKETBALL / MULTI-SPORT COURT (SE Quadrant: centered at +13.5, +12.5)
  // =========================================================================
  if (pk.hasSportsCourt) {
    const ctX = 13.5;
    const ctZ = 12.5;
    // Crisp coastal-teal painted asphalt court with warm terracotta outer apron
    pushBox(18.6, 0.09, 12.0, ctX, 0.15, ctZ, [0.68, 0.34, 0.24], PROP_MATTE);
    pushBox(16.6, 0.105, 10.0, ctX, 0.15, ctZ, [0.16, 0.46, 0.56], PROP_MATTE);

    // Painted white court lines (perimeter, half-court divider, key boxes!)
    const white: RGB = [0.94, 0.94, 0.92];
    pushBox(16.6, 0.02, 0.14, ctX, 0.255, ctZ - 4.93, white, PROP_MATTE);
    pushBox(16.6, 0.02, 0.14, ctX, 0.255, ctZ + 4.93, white, PROP_MATTE);
    pushBox(0.14, 0.02, 10.0, ctX - 8.23, 0.255, ctZ, white, PROP_MATTE);
    pushBox(0.14, 0.02, 10.0, ctX + 8.23, 0.255, ctZ, white, PROP_MATTE);
    pushBox(0.14, 0.02, 10.0, ctX, 0.255, ctZ, white, PROP_MATTE);

    // Twin Steel Basketball Stanchions, White Backboards & Orange Rims!
    for (const sx of [-1, 1] as const) {
      const hx = ctX + sx * 8.65;
      pushCyl(0.11, 0.13, 3.6, hx, 0.24, ctZ, [0.16, 0.18, 0.21], PROP_METAL, 6);
      pushBox(0.95, 0.12, 0.12, hx - sx * 0.45, 3.45, ctZ, [0.16, 0.18, 0.21], PROP_METAL);
      pushBox(0.10, 1.15, 1.80, hx - sx * 0.92, 3.05, ctZ, [0.94, 0.95, 0.96], PROP_MATTE);
      pushBox(0.54, 0.08, 0.54, hx - sx * 1.24, 3.16, ctZ, [0.92, 0.34, 0.08], PROP_GLOSS);
    }
  }

  // =========================================================================
  // 6. LUSH WIND-SWAYING PARK SHADE TREES & ORNAMENTAL GARDENS (NE & SW Lawn Groves!)
  // =========================================================================
  const treeLocalCoords: [number, number, number][] = [
    [13.5, -13.0, 6.2],
    [18.5, -9.5, 5.4],
    [9.5, -17.0, 5.8],
    [19.0, -17.5, 6.0],
    [-14.5, 13.0, 6.4],
    [-19.0, 9.5, 5.5],
    [-10.0, 16.5, 5.8],
    [-18.5, 17.0, 5.2],
    [-21.5, -2.5, 5.6],
    [21.5, 2.5, 5.6],
  ];
  for (let i = 0; i < treeLocalCoords.length; i++) {
    const [tx, tz, th] = treeLocalCoords[i];
    const wp = new THREE.Vector3(tx, 0.15, tz).applyMatrix4(mat);
    addCompactShadeTree(wp.x, wp.y, wp.z, th, pk.seed + i * 13.7, barkParts, leafParts, flowerParts);
  }
}

/**
 * Adds paved pedestrian/service alleyways cleanly between the 2x2 building compounds inside each super-block!
 */
function appendSuperblockAlleyways(
  buildings: readonly PlannedBuilding[],
  sidewalkParts: THREE.BufferGeometry[],
): void {
  const blockCounts = new Map<string, { bCol: number; bRow: number; yaw: number; count: number }>();
  for (const b of buildings) {
    if (b.isCurveInfill || b.archetype === "mall") continue;
    const k = `${b.blockCol},${b.blockRow}`;
    const entry = blockCounts.get(k);
    if (entry) {
      entry.count++;
    } else {
      blockCounts.set(k, { bCol: b.blockCol, bRow: b.blockRow, yaw: -(-0.14), count: 1 });
    }
  }

  for (const blk of blockCounts.values()) {
    if (blk.count < 2) continue;
    const { x, z } = gridLocalToWorld(blk.bCol * SUPERBLOCK_W, blk.bRow * SUPERBLOCK_D);
    const mat = makeYawMatrix(x, 0, z, 0.14);
    // Crisp cross-shaped paved pedestrian/service alleyways (4.0m wide) connecting the 2x2 lots to the surrounding streets!
    sidewalkParts.push(createPaverRectInLocal(56.0, 3.8, 0, 0.16, 0, 0.14, mat));
    sidewalkParts.push(createPaverRectInLocal(3.8, 53.0, 0, 0.16, 0, 0.14, mat));
  }
}

/**
 * Populates all 5 verdant mountain peaks with multi-branch broadleaf trees, layered alpine conifers,
 * flowering mountain trees (all animated by WIND_LEAF_VERTEX_SHADER / WIND_FLOWER_VERTEX_SHADER!),
 * and weathered limestone alpine boulders grounded firmly into the mountain slopes!
 */
function appendMountainForest(
  trees: readonly MountainTreePlacement[],
  boulders: readonly MountainBoulderPlacement[],
  propParts: THREE.BufferGeometry[],
  barkParts: THREE.BufferGeometry[],
  leafParts: THREE.BufferGeometry[],
  flowerParts: THREE.BufferGeometry[],
): void {
  const flowerPalette: RGB[] = [
    [0.98, 0.54, 0.72], // alpine rhododendron rose
    [1.0, 0.84, 0.24],  // sunlit golden mountain broom
    [0.86, 0.66, 0.98], // highland lavender
    [0.98, 0.48, 0.30], // wild coral blossom
  ];

  for (const t of trees) {
    // Sink roots 1.6m below mountain surface so ZERO tree trunks ever float on steep hillsides!
    const rootSink = 1.6;
    const trunkH = (t.species === "pine" ? t.height * 0.78 : t.height * 0.50) + rootSink;
    const baseR = t.height * 0.036;
    const topR = t.species === "pine" ? baseR * 0.25 : baseR * 0.55;

    const trunk = new THREE.CylinderGeometry(topR, baseR, trunkH, 6);
    trunk.rotateZ(t.leanX);
    trunk.rotateX(t.leanZ);
    trunk.translate(t.x, t.y - rootSink + trunkH * 0.5, t.z);
    barkParts.push(trunk);

    // 4–5 spreading forked timber boughs matching the island's broadleaf trees!
    const boughCount = t.species === "pine" ? 4 : 5;
    for (let b = 0; b < boughCount; b++) {
      const ang = (b / boughCount) * Math.PI * 2 + detHash(t.seed + b * 6.7) * 0.55;
      const bLen = t.canopyRadius * (t.species === "pine" ? 0.72 : 0.84);
      const bY = t.y + (t.species === "pine" ? t.height * (0.38 + b * 0.14) : t.height * (0.42 + (b % 2) * 0.12));
      const bough = new THREE.CylinderGeometry(topR * 0.40, topR * 0.88, bLen, 5);
      bough.rotateZ(t.species === "pine" ? 0.92 : 0.64);
      bough.rotateY(ang);
      bough.translate(t.x + Math.cos(ang) * (bLen * 0.36), bY, t.z + Math.sin(ang) * (bLen * 0.36));
      barkParts.push(bough);
    }

    if (t.species === "pine") {
      // 3 ascending tiered whorls of wind-swaying evergreen sprig cards tapering into an alpine crown!
      const tiers = [
        { yFrac: 0.40, radMult: 1.05, cardSz: 1.04, count: 6 },
        { yFrac: 0.64, radMult: 0.76, cardSz: 0.88, count: 6 },
        { yFrac: 0.88, radMult: 0.40, cardSz: 0.70, count: 4 },
      ];
      for (let ti = 0; ti < tiers.length; ti++) {
        const tier = tiers[ti];
        for (let c = 0; c < tier.count; c++) {
          const a = (c / tier.count) * Math.PI * 2 + ti * 0.55 + detHash(t.seed + ti * 13 + c) * 0.45;
          const r = t.canopyRadius * tier.radMult * (0.45 + detHash(t.seed + c * 3.1 + ti) * 0.42);
          const sz = t.canopyRadius * tier.cardSz * (0.95 + detHash(t.seed + c * 7.3) * 0.35);
          const card = new THREE.PlaneGeometry(sz, sz);
          card.rotateX(0.36 + detHash(t.seed + c * 2.9) * 0.55);
          card.rotateY(a);
          card.translate(
            t.x + Math.cos(a) * r,
            t.y + t.height * tier.yFrac + (detHash(t.seed + c) - 0.5) * 0.8,
            t.z + Math.sin(a) * r,
          );
          leafParts.push(card);
        }
      }
    } else {
      // Full layered broadleaf woodland crown (14 wind-animated botanical leaf sprig cards!)
      const crownBaseY = t.y + t.height * 0.52;
      const crownSpanY = t.height * 0.40;
      const cardCount = 14;
      for (let c = 0; c < cardCount; c++) {
        const a = (c / cardCount) * Math.PI * 2 + detHash(t.seed + c * 4.3) * 0.55;
        const layer = (c % 3) / 2; // 0, 0.5, 1.0
        const r = t.canopyRadius * (0.28 + (1.0 - layer * 0.42) * (0.44 + detHash(t.seed + c * 8.1) * 0.38));
        const sz = t.canopyRadius * (1.02 + detHash(t.seed + c * 11.7) * 0.48);
        const card = new THREE.PlaneGeometry(sz, sz);
        card.rotateX(0.28 + detHash(t.seed + c * 5.9) * 0.82);
        card.rotateY(a);
        card.translate(
          t.x + Math.cos(a) * r,
          crownBaseY + layer * crownSpanY,
          t.z + Math.sin(a) * r,
        );
        leafParts.push(card);
      }

      // Vivid wind-animated mountain wildflowers crowning flowering alpine trees!
      if (t.species === "flowering_alpine") {
        const col = flowerPalette[Math.abs(Math.floor(t.seed * 5)) % flowerPalette.length];
        for (let f = 0; f < 5; f++) {
          const a = detHash(t.seed * 1.9 + f * 7.7) * Math.PI * 2;
          const r = t.canopyRadius * (0.35 + detHash(t.seed + f * 3.3) * 0.45);
          const fl = new THREE.PlaneGeometry(t.canopyRadius * 0.52, t.canopyRadius * 0.52);
          fl.rotateX(-0.35 + detHash(t.seed + f * 4.1) * 0.5);
          fl.rotateY(a);
          fl.translate(
            t.x + Math.cos(a) * r,
            crownBaseY + crownSpanY * (0.55 + detHash(t.seed + f) * 0.45),
            t.z + Math.sin(a) * r,
          );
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
  }

  // Sculpted weathered limestone boulders embedded naturally along high mountain clearings!
  for (const b of boulders) {
    const rock = new THREE.IcosahedronGeometry(1.0, 1);
    rock.scale(b.scaleX, b.scaleY, b.scaleZ);
    rock.rotateY(b.yawRad);
    rock.translate(b.x, b.y + b.scaleY * 0.25, b.z);
    const shade = 0.54 + detHash(b.seed) * 0.14;
    propParts.push(paintProp(rock, [shade, shade * 1.01, shade * 0.98], PROP_MATTE));
  }
}

/**
 * Builds ALL IRL island urban infrastructure in a tiny batched set of BufferGeometries:
 * - Connected secondary neighborhood streets, intersections & cul-de-sacs
 * - Interlocking-paver neighborhood sidewalks, building wrap-around footpaths, alleyways & park trails
 * - Building compound perimeter walls, twin-lantern gated entrances/exits, security booths, driveways & striped parking
 * - Dedicated residential Neighborhood Parks with Children's Playgrounds, Basketball Courts, Gazebos & Shade Trees!
 */
export function buildIslandUrbanDetailsGeometries(): BuiltUrbanDetailsGeometries {
  const plan = generateIslandCityPlan();

  const roadParts: THREE.BufferGeometry[] = [];
  const sidewalkParts: THREE.BufferGeometry[] = [];
  const propParts: THREE.BufferGeometry[] = [];
  const barkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const flowerParts: THREE.BufferGeometry[] = [];
  const lampGlowParts: THREE.BufferGeometry[] = [];

  // 1. Secondary Neighborhood Streets & Intersections
  for (const seg of plan.secondaryStreets) {
    appendSecondaryStreet(seg, roadParts, sidewalkParts, propParts, lampGlowParts);
  }
  for (const inter of plan.streetIntersections) {
    appendSecondaryIntersection(inter, roadParts, propParts);
  }

  // 2. Super-block Internal Paved Alleyways
  appendSuperblockAlleyways(plan.buildings, sidewalkParts);

  // 3. Individual Building Compounds (Walls, Gates, Entrances/Exits, Footpaths, Driveways & Parking!)
  for (const b of plan.buildings) {
    appendBuildingCompound(
      b,
      sidewalkParts,
      propParts,
      barkParts,
      leafParts,
      flowerParts,
      lampGlowParts,
    );
  }

  // 4. Dedicated Neighborhood Parks & Children's Playgrounds in Housing Areas!
  for (const pk of plan.parks) {
    appendNeighborhoodPark(
      pk,
      sidewalkParts,
      propParts,
      barkParts,
      leafParts,
      flowerParts,
      lampGlowParts,
    );
  }

  // 5. Lush Wind-Swaying Mountain Forests, Alpine Flowering Trees & Weathered Limestone Ridge Boulders!
  const mountainForest = generateMountainForestPlacements();
  appendMountainForest(
    mountainForest.trees,
    mountainForest.boulders,
    propParts,
    barkParts,
    leafParts,
    flowerParts,
  );

  const res: BuiltUrbanDetailsGeometries = {
    secondaryRoadsGeo: safeMerge(roadParts, false),
    secondarySidewalksGeo: safeMerge(sidewalkParts, false),
    urbanPropsGeo: safeMerge(propParts, true),
    urbanBarkGeo: safeMerge(barkParts, false),
    urbanLeafGeo: safeMerge(leafParts, false),
    urbanFlowerGeo: safeMerge(flowerParts, true),
    urbanLampGlowGeo: safeMerge(lampGlowParts, false),
  };

  for (const g of roadParts) g.dispose();
  for (const g of sidewalkParts) g.dispose();
  for (const g of propParts) g.dispose();
  for (const g of barkParts) g.dispose();
  for (const g of leafParts) g.dispose();
  for (const g of flowerParts) g.dispose();
  for (const g of lampGlowParts) g.dispose();

  return res;
}
