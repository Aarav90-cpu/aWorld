import { clamp, smoothstep } from "../skyMath";
import {
  MOUNTAIN_PEAKS,
  ROAD_NODES,
  ROAD_ROUTES,
  carvedMountainHeightAt,
  evaluateRoadPoint,
  sampleRoadFrames,
} from "../roads/roadNetworkMath";

export const MAX_WATER_IMPACTS = 4;

/**
 * Island geometry constants shared between TypeScript placement math and GLSL shaders!
 * Center (40, -355) cleanly encloses the entire planned continuous road network
 * (x in [-720, +830], z in [-1095, +385]) PLUS generous flat coastal expansion zones
 * on the West/Southwest (future Airport runway plateau) and East/Southeast (future Football Stadium bay).
 */
export const ISLAND_CENTER_X = 40.0;
export const ISLAND_CENTER_Z = -355.0;
export const ISLAND_RADIUS_X = 1140.0;
export const ISLAND_RADIUS_Z = 980.0;

export interface WaterImpactEvent {
  /** World-space X coordinate on the ocean surface */
  x: number;
  /** World-space Z coordinate on the ocean surface */
  z: number;
  /** Time in seconds when the object strikes the water */
  startSec: number;
  /** Duration in seconds for the expanding wave train & foam splash */
  durationSec: number;
  /** Maximum wave ring propagation radius in meters */
  maxRadius: number;
  /** Wave height & splash amplitude multiplier (0..2.5) */
  strength: number;
}

export interface EvaluatedWaterImpact {
  x: number;
  z: number;
  /** Current expanding front radius in meters */
  radius: number;
  /** Active wave amplitude (0 when inactive) */
  strength: number;
  /** Normalized progress 0..1 */
  progress: number;
  /** Time elapsed since impact in seconds */
  elapsed: number;
}

export interface BeachPalmPlacement {
  x: number;
  y: number;
  z: number;
  height: number;
  leanAngle: number;
  leanDirRad: number;
  crownRotRad: number;
  seed: number;
}

export interface TrafficSignalState {
  phase: "green" | "amber" | "red";
  greenIntensity: number;
  amberIntensity: number;
  redIntensity: number;
}

export interface BillboardPlacementSpec {
  id: string;
  routeId: string;
  t: number;
  side: -1 | 1;
  extraOffset: number;
  poleHeight: number;
  boardWidth: number;
  faceReverse?: boolean;
}

/**
 * 24 Planned Architectural Illuminated Billboards spanning every expressway, viaduct & city avenue!
 * Shared cleanly between islandPropsBuilder (3D construction) and islandBuildingsMath (clearance exclusion)!
 */
export const ISLAND_BILLBOARD_SPECS: readonly BillboardPlacementSpec[] = [
  // 1-4: Hero Central City & Aurora Viaduct Billboards
  { id: "BB-01", routeId: "AV-01", t: 0.36, side: 1, extraOffset: 6.4, poleHeight: 6.8, boardWidth: 12.2, faceReverse: true },
  { id: "BB-02", routeId: "EX-02", t: 0.45, side: 1, extraOffset: 8.8, poleHeight: 14.0, boardWidth: 14.4, faceReverse: true },
  { id: "BB-03", routeId: "AV-01", t: 0.70, side: -1, extraOffset: 6.5, poleHeight: 7.2, boardWidth: 11.8, faceReverse: false },
  { id: "BB-04", routeId: "AV-04A", t: 0.45, side: 1, extraOffset: 6.4, poleHeight: 7.0, boardWidth: 12.0, faceReverse: true },
  // 5-8: Aurora Grand Expressway North/South & Viaduct Left Flank
  { id: "BB-05", routeId: "EX-01", t: 0.42, side: 1, extraOffset: 7.6, poleHeight: 8.2, boardWidth: 13.2, faceReverse: true },
  { id: "BB-06", routeId: "EX-01", t: 0.68, side: -1, extraOffset: 7.6, poleHeight: 8.6, boardWidth: 13.6, faceReverse: false },
  { id: "BB-07", routeId: "EX-02", t: 0.28, side: -1, extraOffset: 9.0, poleHeight: 13.8, boardWidth: 14.2, faceReverse: true },
  { id: "BB-08", routeId: "EX-02", t: 0.68, side: -1, extraOffset: 8.8, poleHeight: 13.5, boardWidth: 14.0, faceReverse: true },
  // 9-12: Westbend Parkway & Meridian Boulevard Downtown/Uptown Corridor
  { id: "BB-09", routeId: "AV-02", t: 0.32, side: 1, extraOffset: 6.4, poleHeight: 7.0, boardWidth: 11.6, faceReverse: true },
  { id: "BB-10", routeId: "AV-02", t: 0.68, side: -1, extraOffset: 6.5, poleHeight: 7.4, boardWidth: 12.2, faceReverse: false },
  { id: "BB-11", routeId: "AV-03A", t: 0.48, side: -1, extraOffset: 6.6, poleHeight: 7.2, boardWidth: 11.6, faceReverse: true },
  { id: "BB-12", routeId: "AV-03B", t: 0.52, side: 1, extraOffset: 6.6, poleHeight: 7.6, boardWidth: 12.4, faceReverse: false },
  // 13-16: Southbay Collector, Harborview East Ring & East Plaza Approach
  { id: "BB-13", routeId: "AV-04B", t: 0.50, side: -1, extraOffset: 6.4, poleHeight: 6.8, boardWidth: 11.6, faceReverse: false },
  { id: "BB-14", routeId: "AV-05A", t: 0.36, side: 1, extraOffset: 6.6, poleHeight: 7.2, boardWidth: 12.0, faceReverse: true },
  { id: "BB-15", routeId: "AV-05A", t: 0.72, side: -1, extraOffset: 6.6, poleHeight: 7.4, boardWidth: 12.4, faceReverse: false },
  { id: "BB-16", routeId: "AV-05B", t: 0.48, side: 1, extraOffset: 6.5, poleHeight: 7.2, boardWidth: 11.8, faceReverse: true },
  // 17-20: North Valley, Horizon Arterial & North Expressway
  { id: "BB-17", routeId: "AV-06", t: 0.46, side: 1, extraOffset: 6.5, poleHeight: 7.2, boardWidth: 11.8, faceReverse: true },
  { id: "BB-18", routeId: "EX-03", t: 0.40, side: 1, extraOffset: 7.8, poleHeight: 8.6, boardWidth: 13.6, faceReverse: true },
  { id: "BB-19", routeId: "EX-03", t: 0.74, side: -1, extraOffset: 7.8, poleHeight: 8.4, boardWidth: 13.2, faceReverse: false },
  { id: "BB-20", routeId: "AV-07", t: 0.52, side: -1, extraOffset: 6.6, poleHeight: 7.2, boardWidth: 12.0, faceReverse: false },
  // 21-24: Outer Coastal Orbital Expressways (West, Northwest & East Bays!)
  { id: "BB-21", routeId: "EX-05", t: 0.32, side: 1, extraOffset: 8.2, poleHeight: 8.4, boardWidth: 13.8, faceReverse: true },
  { id: "BB-22", routeId: "EX-05", t: 0.68, side: -1, extraOffset: 8.2, poleHeight: 8.2, boardWidth: 13.4, faceReverse: false },
  { id: "BB-23", routeId: "EX-06", t: 0.48, side: 1, extraOffset: 8.0, poleHeight: 8.4, boardWidth: 13.4, faceReverse: true },
  { id: "BB-24", routeId: "EX-07", t: 0.42, side: -1, extraOffset: 8.0, poleHeight: 8.4, boardWidth: 13.6, faceReverse: false },
];

export interface MountainTreePlacement {
  x: number;
  y: number;
  z: number;
  height: number;
  canopyRadius: number;
  species: "broadleaf" | "pine" | "flowering_alpine";
  leanX: number;
  leanZ: number;
  seed: number;
}

export interface MountainBoulderPlacement {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  yawRad: number;
  seed: number;
}

/**
 * Smooth signed-distance-like function (in approximate meters) to the island coastline!
 *   sdf < 0   => INLAND (solid island ground & city/expansion zones)
 *   sdf == 0  => MEAN SHORELINE (wet-sand water's edge)
 *   sdf > 0   => OPEN OCEAN (positive distance offshore in meters)
 *
 * Mirrors the exact GLSL `islandCoastSdf(vec2 wp)` in `islandTerrainOcean.glsl.ts`
 * so 3D beaches, coconut palms, ocean waves, and terrain elevations align to the millimeter!
 */
export function islandCoastSdf(x: number, z: number): number {
  const dx = x - ISLAND_CENTER_X;
  const dz = z - ISLAND_CENTER_Z;
  const ang = Math.atan2(dz, dx);

  // Organic multi-harmonic coastal bays & headlands
  const coastWarp =
    1.0 +
    0.055 * Math.cos(ang * 2.0 - 0.35) +
    0.042 * Math.sin(ang * 3.0 + 0.72) +
    0.028 * Math.cos(ang * 5.0 - 1.15) +
    0.016 * Math.sin(ang * 7.0 + 0.40);

  // Base elliptical island body enclosing all roads + orbital expressways
  const nx = dx / (ISLAND_RADIUS_X * coastWarp);
  const nz = dz / (ISLAND_RADIUS_Z * coastWarp);
  const baseDist = (Math.hypot(nx, nz) - 1.0) * 1040.0;

  // Expansion Lobe 1: Flat Southwest/West Coastal Plateau (reserved for future International Airport!)
  const apDx = (x - -980.0) / 380.0;
  const apDz = (z - 140.0) / 320.0;
  const airportLobe = (Math.hypot(apDx, apDz) - 1.0) * 340.0;

  // Expansion Lobe 2: Flat Southeast/East Coastal Peninsula (reserved for future Football Stadium & Sports Park!)
  const stDx = (x - 990.0) / 350.0;
  const stDz = (z - 120.0) / 310.0;
  const stadiumLobe = (Math.hypot(stDx, stDz) - 1.0) * 320.0;

  // Smooth union (polynomial smin, k = 160m) so expansion zones blend naturally into sweeping sandy beaches!
  const smin = (a: number, b: number, k: number): number => {
    const h = clamp(0.5 + (0.5 * (b - a)) / k, 0.0, 1.0);
    return b * (1.0 - h) + a * h - k * h * (1.0 - h);
  };

  let d = smin(baseDist, airportLobe, 175.0);
  d = smin(d, stadiumLobe, 175.0);

  // Gently pull South Promenade Bay slightly inward so sandy beaches & turquoise water are closer to South City!
  const bayDx = (x - -210.0) / 290.0;
  const bayDz = (z - 535.0) / 200.0;
  const southBayIndent = Math.exp(-(bayDx * bayDx + bayDz * bayDz)) * 135.0;
  d += southBayIndent;

  return d;
}

/**
 * Evaluates natural ground/seabed elevation across the island and surrounding ocean.
 * - Strictly 0.0 everywhere inland where sdf <= -75m (keeps all city avenues & roads 100% flush!)
 * - Gently slopes down across the dry & wet sandy beach (-75m .. 0m) to sea level (-0.42m at shoreline)
 * - Drops smoothly into turquoise shallows (-0.42m .. -3.8m) and deep sapphire ocean floor (-18m)
 */
export function islandGroundHeightAt(x: number, z: number): number {
  const sdf = islandCoastSdf(x, z);
  if (sdf <= -78.0) {
    return 0.0;
  }
  if (sdf < 0.0) {
    // Gentle sandy beach slope toward the water's edge
    const t = smoothstep(-78.0, 0.0, sdf);
    return -0.42 * t * t;
  }
  // Offshore seabed depth profile
  const shallow = smoothstep(0.0, 140.0, sdf);
  const deep = smoothstep(90.0, 620.0, sdf);
  return -0.42 - shallow * 4.4 - deep * 16.0;
}

/**
 * Evaluates up to MAX_WATER_IMPACTS deterministic splash/wave events at timeSec
 * so objects falling into the ocean produce physically plausible dispersive circular waves + splashes!
 */
export function evaluateWaterImpacts(
  events: readonly WaterImpactEvent[],
  timeSec: number,
): EvaluatedWaterImpact[] {
  const out: EvaluatedWaterImpact[] = [];

  for (let i = 0; i < MAX_WATER_IMPACTS; i++) {
    const ev = events[i];
    if (!ev || ev.durationSec <= 0 || ev.maxRadius <= 0 || ev.strength <= 0) {
      out.push({ x: 0, z: -99999, radius: 0, strength: 0, progress: 0, elapsed: 0 });
      continue;
    }

    // Loop gracefully every durationSec * 1.15 if event has started, or single-shot within duration
    const elapsed = timeSec - ev.startSec;
    if (elapsed <= 0 || elapsed >= ev.durationSec) {
      out.push({
        x: ev.x,
        z: ev.z,
        radius: 0,
        strength: 0,
        progress: elapsed <= 0 ? 0 : 1,
        elapsed: Math.max(0, elapsed),
      });
      continue;
    }

    const p = clamp(elapsed / ev.durationSec, 0, 1);
    const radius = ev.maxRadius * (0.04 + 0.96 * Math.pow(p, 0.82));
    const attack = smoothstep(0.0, 0.045, p);
    const decay = Math.pow(1.0 - p, 1.25);

    out.push({
      x: ev.x,
      z: ev.z,
      radius,
      strength: ev.strength * attack * decay,
      progress: p,
      elapsed,
    });
  }

  return out;
}

/**
 * Computes deterministic, non-overlapping Red / Amber / Green traffic signal lighting
 * for a given timeSec and directional phaseOffsetSec (orthogonal approaches use +7.0s offset).
 */
export function computeTrafficSignalState(
  timeSec: number,
  phaseOffsetSec: number,
): TrafficSignalState {
  const cycleSec = 14.0;
  const t = (((timeSec + phaseOffsetSec) % cycleSec) + cycleSec) % cycleSec;

  if (t < 5.6) {
    return { phase: "green", greenIntensity: 1.0, amberIntensity: 0.04, redIntensity: 0.04 };
  }
  if (t < 7.0) {
    return { phase: "amber", greenIntensity: 0.04, amberIntensity: 1.0, redIntensity: 0.04 };
  }
  return { phase: "red", greenIntensity: 0.04, amberIntensity: 0.04, redIntensity: 1.0 };
}

function detHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates scenic, naturally clustered Coastal Coconut Palm placements along the golden sandy
 * beaches around the island (especially dense & photogenic along South Beach Bay, Southwest
 * Airport Cove, and Southeast Stadium Bay!) — guaranteed strictly on dry beach sand and well clear of all roads!
 */
export function generateBeachPalmPlacements(): BeachPalmPlacement[] {
  const placements: BeachPalmPlacement[] = [];

  // Sample angles all around the island perimeter and ray-march onto the exact beach sand band (sdf in [-56, -14])
  const ringSamples = 210;
  for (let i = 0; i < ringSamples; i++) {
    const baseAng = (i / ringSamples) * Math.PI * 2.0;
    const h1 = detHash(i * 17.3 + 1.9);
    const h2 = detHash(i * 31.7 + 4.1);
    const h3 = detHash(i * 53.1 + 9.7);

    // Natural grove clustering (leave sunlit open beach stretches between lush palm groves!)
    const groveDensity = 0.55 + 0.45 * Math.sin(baseAng * 7.0 + 0.8) * Math.cos(baseAng * 3.0 - 0.4);
    // Boost palm density along the South/Southwest/Southeast scenic bays (ang in [0.12, 3.02])
    const isScenicSouthCoast = baseAng > 0.12 && baseAng < 3.02;
    if (!isScenicSouthCoast && h1 > groveDensity * 0.68) continue;
    if (isScenicSouthCoast && h1 > 0.92) continue;

    // Binary search radial distance along baseAng to find exact shoreline (sdf == 0)
    let lo = 450.0;
    let hi = 1750.0;
    const cosA = Math.cos(baseAng);
    const sinA = Math.sin(baseAng);
    for (let iter = 0; iter < 14; iter++) {
      const mid = 0.5 * (lo + hi);
      const px = ISLAND_CENTER_X + cosA * mid;
      const pz = ISLAND_CENTER_Z + sinA * mid;
      if (islandCoastSdf(px, pz) < 0.0) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const shoreR = 0.5 * (lo + hi);
    // Spawn 1..3 staggered palms per coastal cluster inside the dry golden beach dune band (15m..54m inland!)
    const clusterCount = isScenicSouthCoast ? (h2 > 0.48 ? 3 : 2) : 1;
    for (let c = 0; c < clusterCount; c++) {
      const ch = detHash(i * 97.1 + c * 43.3 + 7.2);
      const ch2 = detHash(i * 61.9 + c * 29.7 + 2.5);
      const inlandOffset = 16.0 + ch * 38.0;
      const angJitter = (ch2 - 0.5) * 0.028;
      const a = baseAng + angJitter;
      const r = shoreR - inlandOffset;
      const x = ISLAND_CENTER_X + Math.cos(a) * r;
      const z = ISLAND_CENTER_Z + Math.sin(a) * r;

      const sdf = islandCoastSdf(x, z);
      if (sdf > -11.0 || sdf < -72.0) continue;

      const y = islandGroundHeightAt(x, z);
      // Natural graceful lean slightly toward the ocean breeze!
      const leanDirRad = a + (h3 - 0.5) * 0.85;
      const height = 8.8 + ch * 5.6;
      const leanAngle = 0.16 + ch2 * 0.24;

      placements.push({
        x,
        y,
        z,
        height,
        leanAngle,
        leanDirRad,
        crownRotRad: ch * Math.PI * 2.0,
        seed: i * 13.7 + c * 5.1,
      });
    }
  }

  return placements;
}

let cachedMountainForest: {
  trees: MountainTreePlacement[];
  boulders: MountainBoulderPlacement[];
} | null = null;

/**
 * Generates lush, naturally clustered Mountain Forest Trees (animated by wind-physics leaf shaders!)
 * & weathered limestone ridge boulders across ALL 5 island mountain peaks (`MOUNTAIN_PEAKS`),
 * strictly clear of all mountain roads (MT-01/MT-02/MT-03), tunnel portals, and cliff road cuts!
 */
export function generateMountainForestPlacements(): {
  trees: MountainTreePlacement[];
  boulders: MountainBoulderPlacement[];
} {
  if (cachedMountainForest) return cachedMountainForest;

  const roadSamples: { x: number; z: number; clearR: number }[] = [];
  for (const route of ROAD_ROUTES) {
    evaluateRoadPoint(route, 0);
    const frames = sampleRoadFrames(route);
    const clearR = route.width * 0.5 + (route.hasMountainTunnel ? 10.5 : 8.5);
    for (let i = 0; i < frames.length; i += 2) {
      roadSamples.push({ x: frames[i].pos.x, z: frames[i].pos.z, clearR });
    }
  }

  const isClearOfRoads = (x: number, z: number): boolean => {
    for (const node of ROAD_NODES) {
      if (Math.hypot(x - node.x, z - node.z) < node.plazaRadius + 14.0) return false;
    }
    for (const s of roadSamples) {
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz < s.clearR * s.clearR) return false;
    }
    return true;
  };

  const trees: MountainTreePlacement[] = [];
  const boulders: MountainBoulderPlacement[] = [];
  const spacing = 15.5;

  for (let pIdx = 0; pIdx < MOUNTAIN_PEAKS.length; pIdx++) {
    const peak = MOUNTAIN_PEAKS[pIdx];
    const spanX = Math.ceil(peak.radiusX * 1.44);
    const spanZ = Math.ceil(peak.radiusZ * 1.44);

    for (let ox = -spanX; ox <= spanX; ox += spacing) {
      for (let oz = -spanZ; oz <= spanZ; oz += spacing) {
        const seed = pIdx * 997.3 + ox * 3.17 + oz * 5.41;
        const h1 = detHash(seed);
        const h2 = detHash(seed + 11.3);
        const h3 = detHash(seed + 27.9);
        const h4 = detHash(seed + 53.7);

        const x = peak.x + ox + (h1 - 0.5) * (spacing * 0.76);
        const z = peak.z + oz + (h2 - 0.5) * (spacing * 0.76);

        if (islandCoastSdf(x, z) > -86.0) continue;

        const y = carvedMountainHeightAt(x, z);
        // Only plant on elevated mountain slopes/ridges (>= 2.4m above flat city!)
        if (y < 2.4) continue;

        // Avoid steep carved road-cut walls by checking local terrain gradient
        const hx = carvedMountainHeightAt(x + 3.0, z) - carvedMountainHeightAt(x - 3.0, z);
        const hz = carvedMountainHeightAt(x, z + 3.0) - carvedMountainHeightAt(x, z - 3.0);
        const slope = Math.hypot(hx, hz) / 6.0;
        if (slope > 0.92) continue;

        if (!isClearOfRoads(x, z)) continue;

        // Check minimum spacing against already-placed mountain trees (handles overlapping peak foothills!)
        let tooClose = false;
        for (let k = trees.length - 1; k >= 0; k--) {
          const t = trees[k];
          if (Math.hypot(x - t.x, z - t.z) < 9.2) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        // Lush mountain woodland clustering across every peak slope
        const grove = 0.5 + 0.5 * Math.sin(x * 0.022 + z * 0.017) * Math.cos(z * 0.026 - x * 0.014);
        if (h3 > 0.52 + grove * 0.44) {
          // Place weathered limestone ridge boulder in select clearings!
          if (h4 > 0.76 && y > 6.5) {
            boulders.push({
              x: Number(x.toFixed(2)),
              y: Number(y.toFixed(2)),
              z: Number(z.toFixed(2)),
              scaleX: 2.2 + h1 * 3.4,
              scaleY: 1.4 + h2 * 2.1,
              scaleZ: 2.0 + h3 * 3.0,
              yawRad: h4 * Math.PI * 2,
              seed,
            });
          }
          continue;
        }

        // Species mix: lush broadleaf trees on lower/mid slopes, tall alpine pines & flowering trees higher up!
        const altNorm = clamp((y - 2.4) / 38.0, 0, 1);
        const species: MountainTreePlacement["species"] =
          h4 < 0.24 ? "flowering_alpine" : h4 < 0.62 - altNorm * 0.22 ? "broadleaf" : "pine";

        const height = (8.5 + h1 * 7.8) * (1.0 - altNorm * 0.22);
        const canopyRadius = height * (species === "pine" ? 0.34 : 0.44);

        trees.push({
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          z: Number(z.toFixed(2)),
          height: Number(height.toFixed(2)),
          canopyRadius: Number(canopyRadius.toFixed(2)),
          species,
          leanX: (h2 - 0.5) * 0.14,
          leanZ: (h3 - 0.5) * 0.14,
          seed,
        });
      }
    }
  }

  cachedMountainForest = { trees, boulders };
  return cachedMountainForest;
}

/**
 * Verifies every road node and sampled route point across the entire network sits safely inland
 * (used by unit tests to guarantee zero roads ever clip into the beach or ocean!).
 */
export function computeWorstRoadCoastSdf(): { worstSdf: number; worstId: string } {
  let worstSdf = -Infinity;
  let worstId = "none";

  for (const node of ROAD_NODES) {
    const sdf = islandCoastSdf(node.x, node.z);
    if (sdf > worstSdf) {
      worstSdf = sdf;
      worstId = `node:${node.id}`;
    }
  }
  for (const route of ROAD_ROUTES) {
    const frames = sampleRoadFrames(route);
    for (const f of frames) {
      const sdf = islandCoastSdf(f.pos.x, f.pos.z);
      if (sdf > worstSdf) {
        worstSdf = sdf;
        worstId = `route:${route.id}`;
      }
    }
  }

  return { worstSdf, worstId };
}
