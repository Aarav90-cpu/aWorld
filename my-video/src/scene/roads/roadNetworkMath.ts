import { clamp, easeInOutCubic, type CameraPose } from "../skyMath";
import type {
  MedianSpanSpec,
  MountainPeakDef,
  MountainTunnelDef,
  RoadCameraView,
  RoadNodeDef,
  RoadRouteDef,
  RoadRouteStats,
  SampledRoadFrame,
  UnderpassTrenchDef,
  Vec3Point,
} from "./roadTypes";

/**
 * Planned Sculptural White Mountain Peaks positioned deliberately around the continuous road network:
 * - Eastern Massif: pierced cleanly by TUN-01 (Serpentine Brick Tunnel) AND climbed cleanly over the
 *   summit by MT-02 (Serpentine Crest Mountain Pass) with roadbed-carved terrain (zero phasing!).
 * - Western Bluff: pierced cleanly by TUN-02 (West Bluff Brick Tunnel) linking X4 to the Outer Orbital.
 */
export const MOUNTAIN_PEAKS: readonly MountainPeakDef[] = [
  {
    name: "Serpentine Main Summit",
    x: 270,
    z: -425,
    height: 52,
    radiusX: 118,
    radiusZ: 122,
    rotationRad: 0.25,
  },
  {
    name: "East Ridge Shoulder",
    x: 418,
    z: -335,
    height: 36,
    radiusX: 112,
    radiusZ: 118,
    rotationRad: -0.22,
  },
  {
    name: "North Mountain Shoulder",
    x: 345,
    z: -575,
    height: 34,
    radiusX: 118,
    radiusZ: 115,
    rotationRad: 0.18,
  },
  {
    name: "Far Eastern Spire",
    x: 520,
    z: -510,
    height: 46,
    radiusX: 132,
    radiusZ: 148,
    rotationRad: 0.42,
  },
  {
    name: "West Horizon Bluff",
    x: -510,
    z: -475,
    height: 42,
    radiusX: 108,
    radiusZ: 112,
    rotationRad: -0.28,
  },
];

/**
 * Planned Master Road Nodes (12 Nodes — ZERO dead ends!):
 * - X1, X2, X3, X4 are true 4-way Statue Crossroads (each has EXACTLY 4 connected at-grade avenues/highways
 *   meeting around a wide drivable roundabout with a sculpted central monument statue!).
 * - H0..H_SE are planned interchange & elevated viaduct merge nodes binding the entire city, mountain,
 *   flyover, underway, and closed orbital expressway into ONE continuous connected loop network.
 */
export const ROAD_NODES: readonly RoadNodeDef[] = [
  {
    id: "X1",
    name: "Aurora Monument Crossroads",
    kind: "crossroads4",
    x: -145,
    y: 0,
    z: -95,
    plazaRadius: 25.0,
    islandRadius: 7.8,
    statueStyle: "aurora_winged",
    primaryAngleRad: -0.18,
    notes:
      "Primary 4-way civic roundabout crossroads featuring the sculpted Aurora Winged Monument at its center, uniting Crescent Central Ave (E), Westbend Parkway (W), Meridian Blvd (N), and Southbay Collector (S).",
  },
  {
    id: "X2",
    name: "East Plaza Mountain Gateway",
    kind: "crossroads4",
    x: 195,
    y: 0,
    z: -170,
    plazaRadius: 25.5,
    islandRadius: 8.0,
    statueStyle: "armillary_compass",
    primaryAngleRad: 0.14,
    notes:
      "4-way mountain gateway crossroads crowned by the Armillary Compass Monument, distributing traffic between Crescent Central Ave (W), Serpentine Brick Tunnel Hwy (N), Serpentine Summit Pass (E), and Harborview East Ring (S).",
  },
  {
    id: "X3",
    name: "North Valley Monument Crossroads",
    kind: "crossroads4",
    x: 95,
    y: 0,
    z: -640,
    plazaRadius: 24.5,
    islandRadius: 7.6,
    statueStyle: "valley_spire",
    primaryAngleRad: -0.22,
    notes:
      "4-way northern valley crossroads centered on the Rising Valley Spire Monument, uniting Meridian Blvd (S), Serpentine Brick Tunnel Hwy (E), North Valley Blvd (W), and Horizon North Arterial (N).",
  },
  {
    id: "X4",
    name: "Westbend Civic Crossroads",
    kind: "crossroads4",
    x: -335,
    y: 0,
    z: -390,
    plazaRadius: 24.5,
    islandRadius: 7.6,
    statueStyle: "civic_crest",
    primaryAngleRad: 0.08,
    notes:
      "4-way western civic crossroads anchored by the Triumphal Winged Crest Monument, connecting Westbend Parkway (S), North Valley Blvd (N), Helios Arch Flyover (E), and West Bluff Brick Tunnel Hwy (W).",
  },
  {
    id: "H0",
    name: "South Horizon Orbital Apex",
    kind: "interchange",
    x: 20,
    y: 0,
    z: 360,
    plazaRadius: 17.0,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Southern orbital expressway convergence uniting the West Orbital Expressway, East Orbital Expressway, and Aurora Grand Expressway South Approach with zero dead ends.",
  },
  {
    id: "H1",
    name: "South City Expressway Gateway",
    kind: "interchange",
    x: 15,
    y: 0,
    z: 165,
    plazaRadius: 17.5,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Major 4-way highway gateway linking the Aurora Grand Expressway viaduct launch (N), South Orbital Approach (S), Southbay Collector (W), and Harborview East Ring (E).",
  },
  {
    id: "H2",
    name: "North Basin Expressway Touchdown",
    kind: "interchange",
    x: -18,
    y: 0,
    z: -485,
    plazaRadius: 16.0,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Northern viaduct touchdown where the Aurora Grand Expressway descends to grade and connects via a sweeping collector slip to Meridian Blvd.",
  },
  {
    id: "H3",
    name: "North Horizon Orbital Interchange",
    kind: "interchange",
    x: 210,
    y: 0,
    z: -985,
    plazaRadius: 18.0,
    islandRadius: 0,
    primaryAngleRad: 0.2,
    notes:
      "Northern horizon orbital hub uniting Aurora Expressway North, Horizon North Arterial, Serpentine Crest Mountain Pass descent, and both East & West Orbital Expressway arcs.",
  },
  {
    id: "H4",
    name: "West Horizon Orbital Interchange",
    kind: "interchange",
    x: -690,
    y: 0,
    z: -565,
    plazaRadius: 16.5,
    islandRadius: 0,
    primaryAngleRad: -0.35,
    notes:
      "Western horizon expressway hub receiving traffic emerging from West Bluff Brick Tunnel and looping seamlessly north to H3 and south to H0.",
  },
  {
    id: "H_SW",
    name: "Obsidian Underway & West Exit Junction",
    kind: "junction3",
    x: -85,
    y: 0,
    z: 88,
    plazaRadius: 13.0,
    islandRadius: 0,
    primaryAngleRad: -0.45,
    notes:
      "Smooth multi-way collector interchange uniting Southbay Collector, Obsidian Cut Underway, and the Aurora Monument Viaduct Exit Ramp (EX-EXIT-2).",
  },
  {
    id: "H_MID_W",
    name: "Meridian Underway & Slip Hub",
    kind: "junction3",
    x: -102,
    y: 0,
    z: -385,
    plazaRadius: 13.5,
    islandRadius: 0,
    primaryAngleRad: 0.15,
    notes:
      "Planned northern basin junction uniting Obsidian Cut Underway's north ascent, Meridian Blvd, and the Expressway North Touchdown Slip.",
  },
  {
    id: "H_SE",
    name: "Harborview Exit Ramp Merge",
    kind: "junction3",
    x: 162,
    y: 0,
    z: -25,
    plazaRadius: 12.2,
    islandRadius: 0,
    primaryAngleRad: 0.3,
    notes:
      "Planned eastern merge where the elevated Aurora Viaduct Exit Ramp lands tangentially onto Harborview East Ring just south of East Plaza.",
  },
  {
    id: "H_VIA_S",
    name: "Aurora Viaduct East Exit Gore",
    kind: "viaduct_merge",
    x: 25.3,
    y: 10.6,
    z: -198,
    plazaRadius: 0,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Elevated 10.6m expressway outer-shoulder tapered deceleration gore feeding the East Plaza Viaduct Exit Ramp cleanly off Aurora Grand Expressway.",
  },
  {
    id: "H_VIA_SW",
    name: "Aurora Viaduct West Exit Gore",
    kind: "viaduct_merge",
    x: -8.7,
    y: 10.6,
    z: -175,
    plazaRadius: 0,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Elevated 10.6m expressway outer-shoulder tapered deceleration gore feeding the Aurora Monument Viaduct Exit Ramp directly toward X1 and Obsidian Underway.",
  },
  {
    id: "H_VIA_N",
    name: "Aurora Viaduct Flyover Merge",
    kind: "viaduct_merge",
    x: -8.4,
    y: 10.6,
    z: -238,
    plazaRadius: 0,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Elevated 10.6m expressway outer-shoulder tapered acceleration merge receiving Helios Arch Flyover cleanly from Westbend Civic Crossroads.",
  },
  {
    id: "H_E",
    name: "East Horizon Orbital Interchange",
    kind: "interchange",
    x: 810,
    y: 0,
    z: -390,
    plazaRadius: 17.0,
    islandRadius: 0,
    primaryAngleRad: 0.05,
    notes:
      "Eastern orbital expressway hub uniting East Horizon Orbital North (EX-05), East Horizon Orbital South (EX-05B), and the East Coastal Expressway Link (CR-CON-E).",
  },
  {
    id: "C_S",
    name: "South Coast Corniche Interchange",
    kind: "interchange",
    x: 20,
    y: 0,
    z: 420,
    plazaRadius: 15.5,
    islandRadius: 0,
    primaryAngleRad: 0,
    notes:
      "Southern perimeter coastal ring road interchange uniting South Promenade Bay Ring West (CR-01), East (CR-06), and the South Coastal Expressway Link (CR-CON-S) to H0.",
  },
  {
    id: "C_SW",
    name: "Southwest Airport Coast Junction",
    kind: "junction3",
    x: -1130,
    y: 0,
    z: -41,
    plazaRadius: 14.0,
    islandRadius: 0,
    primaryAngleRad: 0.35,
    notes:
      "Western perimeter coastal bend along the Airport plateau shoreline connecting CR-01 and CR-02.",
  },
  {
    id: "C_W",
    name: "West Coast Corniche Interchange",
    kind: "interchange",
    x: -904,
    y: 0,
    z: -608,
    plazaRadius: 15.5,
    islandRadius: 0,
    primaryAngleRad: -0.28,
    notes:
      "Western coastal perimeter ring interchange linking CR-02, CR-03, and the West Coastal Expressway Link (CR-CON-W) directly to H4.",
  },
  {
    id: "C_N",
    name: "North Coast Corniche Interchange",
    kind: "interchange",
    x: 255,
    y: 0,
    z: -1159,
    plazaRadius: 15.5,
    islandRadius: 0,
    primaryAngleRad: 0.18,
    notes:
      "Northern coastal perimeter ring interchange linking CR-03, CR-04, and the North Coastal Expressway Link (CR-CON-N) directly to H3.",
  },
  {
    id: "C_E",
    name: "East Coast Corniche Interchange",
    kind: "interchange",
    x: 1156,
    y: 0,
    z: -355,
    plazaRadius: 15.5,
    islandRadius: 0,
    primaryAngleRad: 0.08,
    notes:
      "Eastern coastal perimeter ring interchange linking CR-04, CR-05, and the East Coastal Expressway Link (CR-CON-E) directly to H_E.",
  },
  {
    id: "C_SE",
    name: "Southeast Stadium Coast Junction",
    kind: "junction3",
    x: 700,
    y: 0,
    z: 305,
    plazaRadius: 14.0,
    islandRadius: 0,
    primaryAngleRad: -0.4,
    notes:
      "Southeastern coastal perimeter junction along the Stadium peninsula bay linking CR-05 and CR-06.",
  },
];

export function getRoadNode(id: string): RoadNodeDef {
  const found = ROAD_NODES.find((n) => n.id === id);
  if (!found) {
    throw new Error(`Unknown planned road node: ${id}`);
  }
  return found;
}

/**
 * Exact sunken trench corridor for UW-01 (Obsidian Cut Underway),
 * shared by both the 3D underpass builder and the infinite white floor cutout shader.
 */
export const UNDERPASS_TRENCH: UnderpassTrenchDef = {
  startX: -79,
  startZ: -6,
  endX: -96,
  endZ: -242,
  halfWidth: 6.4,
  maxDepth: -6.4,
  bridgeCenterX: -85,
  bridgeCenterZ: -115,
};

/**
 * Base organic mountain elevation BEFORE surface roadbed carving.
 * Automatically flattens cleanly to 0 across all flat city avenues, intersections, and outer orbital corridors
 * so mountain terrain NEVER lifts or clips flat roads.
 */
export function rawMountainHeightAt(x: number, z: number): number {
  let h = 0;

  for (let i = 0; i < MOUNTAIN_PEAKS.length; i++) {
    const p = MOUNTAIN_PEAKS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const cosR = Math.cos(p.rotationRad);
    const sinR = Math.sin(p.rotationRad);
    const lx = dx * cosR - dz * sinR;
    const lz = dx * sinR + dz * cosR;
    const normSq =
      (lx * lx) / (p.radiusX * p.radiusX) + (lz * lz) / (p.radiusZ * p.radiusZ);

    if (normSq < 5.5) {
      const ridge =
        1.0 +
        0.075 * Math.sin(lx * 0.042 + lz * 0.032) +
        0.04 * Math.cos(lx * 0.085 - lz * 0.07);
      h += p.height * Math.exp(-normSq * 1.22) * ridge;
    }
  }

  const smoothMask = (dist: number, innerR: number, outerR: number): number => {
    if (dist >= outerR) return 1;
    if (dist <= innerR) return 0;
    const t = (dist - innerR) / (outerR - innerR);
    return t * t * (3 - 2 * t);
  };

  // Keep central expressway spine & underpass valley strictly flat (y = 0)
  const expCorridorMask =
    Math.abs(x + 10) < 115 && z > -920
      ? smoothMask(Math.abs(x + 10), 70, 115)
      : 1;

  // Keep all 4 Statue Crossroads + key surface junctions strictly flat (y = 0)
  const x1Mask = smoothMask(Math.hypot(x - -145, z - -95), 60, 110);
  const x2Mask = smoothMask(Math.hypot(x - 195, z - -170), 58, 108);
  const x3Mask = smoothMask(Math.hypot(x - 95, z - -640), 58, 108);
  const x4Mask = smoothMask(Math.hypot(x - -335, z - -390), 52, 92);
  const h3Mask = smoothMask(Math.hypot(x - 210, z - -985), 55, 105);
  const h4Mask = smoothMask(Math.hypot(x - -690, z - -565), 55, 95);

  // Keep East Plaza -> Crescent Ave corridor (z > -205) and North Valley Ave (z < -620, x < 160) clean
  const av1Mask =
    x > -170 && x < 245 && z > -225 && z < -60
      ? smoothMask(Math.abs(z - (-135)), 38, 82)
      : 1;
  const av6Mask =
    x > -360 && x < 130 && z > -700 && z < -545
      ? smoothMask(Math.abs(z - (-625)), 38, 78)
      : 1;

  // Keep far outer orbital expressways strictly flat on the white plain
  const outerEastMask = x > 640 ? smoothMask(740 - x, 0, 100) : 1;
  const outerWestMask = x < -645 ? smoothMask(x - -735, 0, 90) : 1;

  const raw =
    h *
    expCorridorMask *
    x1Mask *
    x2Mask *
    x3Mask *
    x4Mask *
    h3Mask *
    h4Mask *
    av1Mask *
    av6Mask *
    outerEastMask *
    outerWestMask;

  return raw < 0.04 ? 0 : raw;
}

/**
 * Public elevation query used by roads and cameras.
 */
export function mountainHeightAt(x: number, z: number): number {
  return rawMountainHeightAt(x, z);
}

/**
 * Signed distance to the underpass trench cutout in XZ (negative = inside recessed opening).
 */
export function underpassTrenchSignedDist(x: number, z: number): number {
  const ax = UNDERPASS_TRENCH.startX;
  const az = UNDERPASS_TRENCH.startZ;
  const bx = UNDERPASS_TRENCH.endX;
  const bz = UNDERPASS_TRENCH.endZ;
  const abx = bx - ax;
  const abz = bz - az;
  const denom = abx * abx + abz * abz;
  const t =
    denom > 1e-5
      ? clamp(((x - ax) * abx + (z - az) * abz) / denom, 0, 1)
      : 0;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return Math.hypot(x - cx, z - cz) - UNDERPASS_TRENCH.halfWidth;
}

/**
 * 2 Real Mountain Tunnels with Brick Masonry Arch Portals & Lit Vaulted Interiors:
 * - TUN-01 pierces Serpentine Main Summit directly between East Plaza (X2) and North Valley (X3).
 * - TUN-02 pierces West Horizon Bluff directly between Westbend Crossroads (X4) and West Orbital (H4).
 */
export const MOUNTAIN_TUNNELS: readonly MountainTunnelDef[] = [
  {
    id: "TUN-01",
    name: "Serpentine Grand 4-Lane Brick Tunnel",
    routeId: "MT-01",
    startT: 0.27,
    endT: 0.70,
    innerHalfWidth: 11.6,
    archHeight: 11.4,
    portalWidth: 30.0,
    portalHeight: 15.8,
    notes:
      "Grand 23.2m-wide x 11.4m-tall 4-lane architectural mountain tunnel piercing straight beneath Serpentine Main Summit with smooth flat reflective ceramic-clad lower side walls, recessed side wall LED lights, raised concrete maintenance footpaths with galvanized handrails, twin overhead linear ceiling light rows, huge staggered ceiling jet ventilation fans, and illuminated 4-lane 80 KM/H LED overhead gantries.",
  },
  {
    id: "TUN-02",
    name: "West Bluff Grand 4-Lane Brick Tunnel",
    routeId: "MT-03",
    startT: 0.24,
    endT: 0.76,
    innerHalfWidth: 11.4,
    archHeight: 11.2,
    portalWidth: 29.5,
    portalHeight: 15.4,
    notes:
      "Grand 22.8m-wide x 11.2m-tall 4-lane architectural mountain tunnel cutting cleanly through West Horizon Bluff with flat clad lower side walls, recessed side wall LEDs, raised side footpaths, huge staggered ceiling jet fans, and illuminated 4-lane 80 KM/H LED gantries.",
  },
];

/**
 * 19 Planned, Interconnected Continuous Routes — ZERO Dead Ends, ZERO Random Splines, ZERO Phasing!
 * Every single route explicitly binds two planned nodes in ROAD_NODES so you can drive continuously
 * anywhere across the city avenues, 4-way statue crossroads, planted green median U-turn bays,
 * elevated expressway viaducts, flyovers, recessed underways, brick mountain tunnels, mountain summit
 * passes, and closed outer orbital loops!
 */
export const ROAD_ROUTES: readonly RoadRouteDef[] = [
  // =========================================================================
  // 1. AURORA GRAND EXPRESSWAY SPINE & CLOSED CONTINUOUS ORBITAL LOOP
  // =========================================================================
  {
    id: "EX-01",
    name: "Aurora Expressway South Approach",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 26.0,
    fromNode: "H0",
    toNode: "H1",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 58,
    segments: 48,
    controlPoints: [
      { x: 20, y: 0, z: 360 },
      { x: 18, y: 0, z: 265 },
      { x: 15, y: 0, z: 165 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "South Horizon Orbital Apex", connectsTo: "H0 / EX-05 / EX-06", t: 0.0 },
      { kind: "interchange", label: "South City Gateway", connectsTo: "H1 / AV-04 / AV-05", t: 1.0 },
    ],
    description:
      "6-lane divided southern expressway trunk with landscaped green median and lightpoles uniting the outer orbital loop with the South City Gateway.",
  },
  {
    id: "EX-02",
    name: "Aurora Grand Expressway Viaduct",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 26.0,
    fromNode: "H1",
    toNode: "H2",
    groundOffsetY: 0.22,
    hasBridgeStructure: true,
    parapetOpenings: [
      { side: "right", zMin: -202, zMax: -130 }, // East Plaza Exit Ramp (EX-EXIT-1) tapered gore opening
      { side: "left", zMin: -180, zMax: -104 },  // Aurora Monument Exit Ramp (EX-EXIT-2) tapered gore opening
      { side: "left", zMin: -304, zMax: -234 },  // Helios Arch Flyover Entry (FL-01) tapered merge opening
    ],
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 54,
    segments: 140,
    controlPoints: [
      { x: 15, y: 0, z: 165 },
      { x: 14, y: 1.2, z: 65 },
      { x: 10, y: 8.6, z: -45 },
      { x: 8, y: 10.6, z: -165 },
      { x: 10, y: 10.6, z: -275 },
      { x: 2, y: 7.4, z: -380 },
      { x: -18, y: 0, z: -485 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "South City Gateway Launch", connectsTo: "H1", t: 0.0 },
      { kind: "flyover", label: "Soars 10.6m above Crescent Central Ave", connectsTo: "AV-01", t: 0.45 },
      { kind: "exit", label: "East Plaza Tapered Viaduct Exit Gore", connectsTo: "H_VIA_S / EX-EXIT-1", t: 0.50 },
      { kind: "exit", label: "Aurora Monument Tapered Viaduct Exit Gore", connectsTo: "H_VIA_SW / EX-EXIT-2", t: 0.51 },
      { kind: "entry", label: "Receives Helios Arch Flyover Tapered Acceleration Merge", connectsTo: "H_VIA_N / FL-01", t: 0.67 },
      { kind: "interchange", label: "North Basin Expressway Touchdown", connectsTo: "H2", t: 1.0 },
    ],
    description:
      "Flagship 6-lane elevated concrete viaduct soaring 10.6m cleanly above Crescent Central Avenue on tapered T-piers with open-gore Jersey parapets and twin-arm viaduct streetlamps.",
  },
  {
    id: "EX-03",
    name: "Aurora Expressway North Overpass",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 25.5,
    fromNode: "H2",
    toNode: "H3",
    groundOffsetY: 0.20,
    hasBridgeStructure: true,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 58,
    segments: 110,
    controlPoints: [
      { x: -18, y: 0, z: -485 },
      { x: -34, y: 8.2, z: -565 },
      { x: -45, y: 10.4, z: -618 }, // 10.2m clearance above AV-03B & AV-06!
      { x: -44, y: 10.0, z: -668 },
      { x: -10, y: 4.5, z: -760 },
      { x: 68, y: 0, z: -865 },
      { x: 210, y: 0, z: -985 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "North Basin Touchdown", connectsTo: "H2", t: 0.0 },
      { kind: "flyover", label: "Overpasses North Valley Blvd (10.2m clearance)", connectsTo: "AV-06", t: 0.34 },
      { kind: "interchange", label: "North Horizon Orbital Interchange", connectsTo: "H3", t: 1.0 },
    ],
    description:
      "Curving 6-lane northern expressway rising onto an overpass bridge over North Valley Boulevard before sweeping smoothly into the North Horizon Orbital Interchange.",
  },
  {
    id: "EX-04",
    name: "North Basin Expressway Slip",
    category: "Expressway Entry Ramp",
    style: "ramp1",
    lanes: 1,
    width: 8.6,
    fromNode: "H_MID_W",
    toNode: "H2",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 58,
    segments: 55,
    controlPoints: [
      { x: -102, y: 0, z: -385 },
      { x: -82, y: 0, z: -425 },
      { x: -46, y: 0, z: -456 },
      { x: -18, y: 0, z: -485 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "Connects from Meridian Blvd & Obsidian Underway", connectsTo: "H_MID_W / AV-03 / UW-01", t: 0.0 },
      { kind: "entry", label: "Tangential Slip Merge into Aurora Expressway North/South", connectsTo: "H2 / EX-02 / EX-03", t: 1.0 },
    ],
    description:
      "High-speed sweeping tangential expressway connector ramp uniting Meridian Boulevard and the Obsidian Cut Underway directly into the Aurora Grand Expressway.",
  },
  {
    id: "EX-05",
    name: "East Horizon Orbital Expressway North",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 24.5,
    fromNode: "H3",
    toNode: "H_E",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 68,
    segments: 96,
    controlPoints: [
      { x: 210, y: 0, z: -985 },
      { x: 520, y: 0, z: -1010 },
      { x: 760, y: 0, z: -760 },
      { x: 810, y: 0, z: -390 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "North Horizon Orbital Interchange", connectsTo: "H3", t: 0.0 },
      { kind: "interchange", label: "East Horizon Orbital Interchange", connectsTo: "H_E / EX-05B / CR-CON-E", t: 1.0 },
    ],
    description:
      "Northeastern orbital expressway sweeping wide around the eastern mountain massif into the East Horizon Orbital Interchange.",
  },
  {
    id: "EX-05B",
    name: "East Horizon Orbital Expressway South",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 24.5,
    fromNode: "H_E",
    toNode: "H0",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 68,
    segments: 96,
    controlPoints: [
      { x: 810, y: 0, z: -390 },
      { x: 690, y: 0, z: -10 },
      { x: 425, y: 0, z: 255 },
      { x: 20, y: 0, z: 360 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "East Horizon Orbital Interchange", connectsTo: "H_E / EX-05 / CR-CON-E", t: 0.0 },
      { kind: "interchange", label: "South Horizon Orbital Apex", connectsTo: "H0 / CR-CON-S", t: 1.0 },
    ],
    description:
      "Southeastern orbital expressway sweeping down from H_E and closing seamlessly into the South Orbital Apex.",
  },
  {
    id: "EX-06",
    name: "West-North Orbital Expressway",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 24.5,
    fromNode: "H3",
    toNode: "H4",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 68,
    segments: 130,
    controlPoints: [
      { x: 210, y: 0, z: -985 },
      { x: -115, y: 0, z: -1080 },
      { x: -465, y: 0, z: -990 },
      { x: -690, y: 0, z: -785 },
      { x: -690, y: 0, z: -565 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "North Horizon Orbital Interchange", connectsTo: "H3", t: 0.0 },
      { kind: "interchange", label: "West Horizon Orbital Interchange", connectsTo: "H4 / MT-03", t: 1.0 },
    ],
    description:
      "Sweeping northwestern orbital expressway arcing gracefully across the far horizon to connect the North and West Orbital Interchanges.",
  },
  {
    id: "EX-07",
    name: "West-South Orbital Expressway",
    category: "Expressway",
    style: "expressway6",
    lanes: 6,
    width: 24.5,
    fromNode: "H4",
    toNode: "H0",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 68,
    segments: 135,
    controlPoints: [
      { x: -690, y: 0, z: -565 },
      { x: -750, y: 0, z: -260 },
      { x: -620, y: 0, z: 45 },
      { x: -345, y: 0, z: 275 },
      { x: 20, y: 0, z: 360 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "West Horizon Orbital Interchange", connectsTo: "H4 / MT-03", t: 0.0 },
      { kind: "interchange", label: "South Horizon Orbital Apex", connectsTo: "H0", t: 1.0 },
    ],
    description:
      "Sweeping southwestern orbital expressway completing the 100% closed outer horizon loop with planted green medians and continuous lightpoles.",
  },

  // =========================================================================
  // 2. DIVIDED 4-LANE CITY AVENUES WITH PLANTED GREEN MEDIANS, U-TURN BAYS & LIGHTPOLES
  // =========================================================================
  {
    id: "AV-01",
    name: "Crescent Central Avenue",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.6,
    fromNode: "X1",
    toNode: "X2",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 52,
    segments: 110,
    controlPoints: [
      { x: -145, y: 0, z: -95 },
      { x: -85, y: 0, z: -115 }, // Bridges cleanly over UW-01 (-6.4m)!
      { x: 10, y: 0, z: -135 },  // Passes cleanly under EX-02 Viaduct (10.6m)!
      { x: 112, y: 0, z: -152 },
      { x: 195, y: 0, z: -170 },
    ],
    speedbreakers: [
      { t: 0.17, count: 2, note: "East exit calming humps leaving Aurora Monument Crossroads (X1)" },
      { t: 0.79, count: 2, note: "West approach calming humps entering East Plaza Gateway (X2)" },
    ],
    connections: [
      { kind: "crossroads", label: "Aurora Monument 4-Way Crossroads (East Arm)", connectsTo: "X1", t: 0.0 },
      { kind: "underpass", label: "Bridges over Obsidian Cut Underway", connectsTo: "UW-01", t: 0.2 },
      { kind: "flyover", label: "Passes beneath Aurora Viaduct (10.6m clearance)", connectsTo: "EX-02", t: 0.48 },
      { kind: "crossroads", label: "East Plaza Gateway 4-Way Crossroads (West Arm)", connectsTo: "X2", t: 1.0 },
    ],
    description:
      "Signature 4-lane landscaped city boulevard with raised planted green median dividers, dedicated U-turn openings framed by twin-arm lightpoles, speedbreakers, and crisp lane markings uniting X1 and X2.",
  },
  {
    id: "AV-02",
    name: "Westbend Grand Parkway",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.2,
    fromNode: "X1",
    toNode: "X4",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 100,
    controlPoints: [
      { x: -145, y: 0, z: -95 },
      { x: -245, y: 0, z: -102 },
      { x: -322, y: 0, z: -178 },
      { x: -348, y: 0, z: -282 },
      { x: -335, y: 0, z: -390 },
    ],
    speedbreakers: [
      { t: 0.22, count: 2, note: "Westbound calming speedbreakers leaving X1" },
      { t: 0.80, count: 2, note: "South approach humps entering Westbend Crossroads (X4)" },
    ],
    connections: [
      { kind: "crossroads", label: "Aurora Monument 4-Way Crossroads (West Arm)", connectsTo: "X1", t: 0.0 },
      { kind: "crossroads", label: "Westbend Civic 4-Way Crossroads (South Arm)", connectsTo: "X4", t: 1.0 },
    ],
    description:
      "Gracefully curved 4-lane divided parkway with lush planted median hedges, regular U-turn openings, and boulevard lightpoles linking Aurora Monument Crossroads to Westbend.",
  },
  {
    id: "AV-03A",
    name: "Meridian Boulevard South",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.2,
    fromNode: "X1",
    toNode: "H_MID_W",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 85,
    controlPoints: [
      { x: -145, y: 0, z: -95 },
      { x: -158, y: 0, z: -195 },
      { x: -148, y: 0, z: -295 }, // Passes cleanly beneath FL-01 Helios Arch Flyover (12.4m)!
      { x: -102, y: 0, z: -385 },
    ],
    speedbreakers: [
      { t: 0.24, count: 2, note: "North departure calming bars leaving X1" },
    ],
    connections: [
      { kind: "crossroads", label: "Aurora Monument 4-Way Crossroads (North Arm)", connectsTo: "X1", t: 0.0 },
      { kind: "flyover", label: "Passes cleanly beneath Helios Arch Flyover", connectsTo: "FL-01", t: 0.68 },
      { kind: "interchange", label: "Meridian Underway & Slip Hub", connectsTo: "H_MID_W / UW-01 / EX-04", t: 1.0 },
    ],
    description:
      "4-lane divided northbound avenue with planted green median strips, turn bays, and lightpoles running beneath Helios Arch Flyover to the Meridian Slip Hub.",
  },
  {
    id: "AV-03B",
    name: "Meridian Boulevard North",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.2,
    fromNode: "H_MID_W",
    toNode: "X3",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 90,
    controlPoints: [
      { x: -102, y: 0, z: -385 },
      { x: -106, y: 0, z: -495 },
      { x: -68, y: 0, z: -582 },
      { x: 18, y: 0, z: -616 },
      { x: 95, y: 0, z: -640 },
    ],
    speedbreakers: [
      { t: 0.78, count: 2, note: "South approach humps entering North Valley Crossroads (X3)" },
    ],
    connections: [
      { kind: "interchange", label: "Meridian Underway & Slip Hub", connectsTo: "H_MID_W / AV-03A / EX-04", t: 0.0 },
      { kind: "crossroads", label: "North Valley 4-Way Crossroads (South Arm)", connectsTo: "X3", t: 1.0 },
    ],
    description:
      "Continuation of Meridian Boulevard sweeping northeast with green median dividers, U-turn bays, and streetlamps into North Valley Monument Crossroads.",
  },
  {
    id: "AV-04A",
    name: "Southbay Collector West",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 17.8,
    fromNode: "X1",
    toNode: "H_SW",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 65,
    controlPoints: [
      { x: -145, y: 0, z: -95 },
      { x: -148, y: 0, z: -5 },
      { x: -124, y: 0, z: 55 },
      { x: -85, y: 0, z: 88 },
    ],
    speedbreakers: [
      { t: 0.28, count: 2, note: "South approach humps to Aurora Monument Crossroads (X1)" },
    ],
    connections: [
      { kind: "crossroads", label: "Aurora Monument 4-Way Crossroads (South Arm)", connectsTo: "X1", t: 0.0 },
      { kind: "interchange", label: "Obsidian Underway South Junction", connectsTo: "H_SW / UW-01", t: 1.0 },
    ],
    description:
      "Landscaped 4-lane southern avenue connecting Aurora Monument Crossroads directly to the Obsidian Cut Underway mouth.",
  },
  {
    id: "AV-04B",
    name: "Southbay Collector East",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 17.8,
    fromNode: "H_SW",
    toNode: "H1",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 55,
    controlPoints: [
      { x: -85, y: 0, z: 88 },
      { x: -38, y: 0, z: 132 },
      { x: 15, y: 0, z: 165 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "Obsidian Underway South Junction", connectsTo: "H_SW / UW-01", t: 0.0 },
      { kind: "interchange", label: "South City Expressway Gateway", connectsTo: "H1 / EX-01 / EX-02", t: 1.0 },
    ],
    description:
      "Divided 4-lane avenue linking the Obsidian Cut Underway junction directly into the South City Expressway Gateway.",
  },
  {
    id: "AV-05A",
    name: "Harborview East Ring North",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "X2",
    toNode: "H_SE",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 55,
    controlPoints: [
      { x: 195, y: 0, z: -170 },
      { x: 198, y: 0, z: -95 },
      { x: 162, y: 0, z: -25 },
    ],
    speedbreakers: [
      { t: 0.30, count: 2, note: "South approach humps entering East Plaza Gateway (X2)" },
    ],
    connections: [
      { kind: "crossroads", label: "East Plaza Gateway 4-Way Crossroads (South Arm)", connectsTo: "X2", t: 0.0 },
      { kind: "interchange", label: "Harborview Exit Ramp Merge", connectsTo: "H_SE / EX-EXIT-1", t: 1.0 },
    ],
    description:
      "4-lane planted-median avenue linking East Plaza Gateway smoothly to the Aurora Viaduct Exit Ramp landing.",
  },
  {
    id: "AV-05B",
    name: "Harborview East Ring South",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "H_SE",
    toNode: "H1",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 54,
    segments: 65,
    controlPoints: [
      { x: 162, y: 0, z: -25 },
      { x: 122, y: 0, z: 72 },
      { x: 70, y: 0, z: 135 },
      { x: 15, y: 0, z: 165 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "Harborview Exit Ramp Merge", connectsTo: "H_SE / EX-EXIT-1", t: 0.0 },
      { kind: "interchange", label: "South City Expressway Gateway", connectsTo: "H1 / EX-01 / EX-02", t: 1.0 },
    ],
    description:
      "Curving 4-lane landscaped ring avenue closing the southeastern city loop directly back into the South City Expressway Gateway.",
  },
  {
    id: "AV-06",
    name: "North Valley Boulevard",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.2,
    fromNode: "X3",
    toNode: "X4",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 56,
    segments: 120,
    controlPoints: [
      { x: 95, y: 0, z: -640 },
      { x: -45, y: 0, z: -650 }, // Passes cleanly under EX-03 North Overpass (9.8m)!
      { x: -190, y: 0, z: -628 },
      { x: -292, y: 0, z: -535 },
      { x: -335, y: 0, z: -390 },
    ],
    speedbreakers: [
      { t: 0.14, count: 2, note: "West approach calming humps leaving North Valley Crossroads (X3)" },
      { t: 0.85, count: 2, note: "North approach calming humps entering Westbend Crossroads (X4)" },
    ],
    connections: [
      { kind: "crossroads", label: "North Valley 4-Way Crossroads (West Arm)", connectsTo: "X3", t: 0.0 },
      { kind: "flyover", label: "Passes cleanly beneath Aurora Expressway North Overpass", connectsTo: "EX-03", t: 0.25 },
      { kind: "crossroads", label: "Westbend Civic 4-Way Crossroads (North Arm)", connectsTo: "X4", t: 1.0 },
    ],
    description:
      "Broad sweeping 4-lane northern city boulevard with green planted median dividers, U-turn openings, and boulevard lightpoles uniting North Valley and Westbend Crossroads.",
  },
  {
    id: "AV-07",
    name: "Horizon North Arterial",
    category: "City Avenue",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "X3",
    toNode: "H3",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 56,
    segments: 85,
    controlPoints: [
      { x: 95, y: 0, z: -640 },
      { x: 112, y: 0, z: -760 },
      { x: 155, y: 0, z: -880 },
      { x: 210, y: 0, z: -985 },
    ],
    speedbreakers: [
      { t: 0.18, count: 2, note: "North departure calming bars leaving X3" },
    ],
    connections: [
      { kind: "crossroads", label: "North Valley 4-Way Crossroads (North Arm)", connectsTo: "X3", t: 0.0 },
      { kind: "interchange", label: "North Horizon Orbital Interchange", connectsTo: "H3 / EX-03 / EX-05 / EX-06 / MT-02", t: 1.0 },
    ],
    description:
      "Divided 4-lane northern arterial linking North Valley Monument Crossroads straight into the North Horizon Orbital Interchange.",
  },

  // =========================================================================
  // 3. GRADE-SEPARATED FLYOVER, ELEVATED VIADUCT EXIT & RECESSED UNDERWAY
  // =========================================================================
  {
    id: "FL-01",
    name: "Helios Arch Flyover",
    category: "Flyover",
    style: "local2",
    lanes: 2,
    width: 10.6,
    fromNode: "X4",
    toNode: "H_VIA_N",
    groundOffsetY: 0.22,
    hasBridgeStructure: true,
    parapetOpenings: [
      { side: "left", zMin: -306, zMax: -232 }, // Open inner parapet along EX-02 parallel merge lane
    ],
    taperEnd: { anchorSide: "left", lengthMeters: 62 },
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 58,
    segments: 120,
    controlPoints: [
      { x: -335, y: 0, z: -390 },
      { x: -245, y: 3.8, z: -372 },
      { x: -148, y: 12.8, z: -332 }, // 12.6m clearance right above AV-03A!
      { x: -62, y: 12.8, z: -314 },
      { x: -11.6, y: 10.75, z: -292 },
      { x: -8.4, y: 10.6, z: -238 },  // Smooth tapered zero-width merge flush with EX-02 West shoulder!
    ],
    speedbreakers: [
      { t: 0.12, count: 1, note: "West flyover ascent warning hump leaving X4" },
    ],
    connections: [
      { kind: "crossroads", label: "Westbend Civic 4-Way Crossroads (East Arm)", connectsTo: "X4", t: 0.0 },
      { kind: "flyover", label: "High-Arc Span over Meridian Blvd (12.6m clearance)", connectsTo: "AV-03A", t: 0.48 },
      { kind: "entry", label: "Tapered Acceleration Merge onto Aurora Viaduct", connectsTo: "H_VIA_N / EX-02", t: 1.0 },
    ],
    description:
      "Soaring 2-lane architectural flyover sweeping east from Westbend Civic Crossroads on tapered concrete T-piers, clearing Meridian Boulevard by 12.6m and tapering smoothly into a flush acceleration merge onto Aurora Viaduct.",
  },
  {
    id: "EX-EXIT-1",
    name: "East Plaza Viaduct Exit Ramp",
    category: "Expressway Exit Ramp",
    style: "ramp1",
    lanes: 1,
    width: 8.6,
    fromNode: "H_VIA_S",
    toNode: "H_SE",
    groundOffsetY: 0.22,
    hasBridgeStructure: true,
    parapetOpenings: [
      { side: "right", zMin: -206, zMax: -130 }, // Open inner parapet along EX-02 East exit gore
    ],
    taperStart: { anchorSide: "right", lengthMeters: 62 },
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 58,
    segments: 110,
    controlPoints: [
      { x: 25.3, y: 10.6, z: -198 }, // Smooth tapered zero-width diverge flush with EX-02 East shoulder!
      { x: 25.6, y: 10.45, z: -136 }, // Full width just before peeling east cleanly above AV-01!
      { x: 46, y: 8.6, z: -84 },
      { x: 88, y: 4.8, z: -54 },
      { x: 134, y: 1.3, z: -36 },
      { x: 162, y: 0, z: -25 },      // Smooth tangential touchdown onto Harborview East Ring!
    ],
    speedbreakers: [
      { t: 0.84, count: 2, note: "Exit ramp deceleration humps before Harborview merge" },
    ],
    connections: [
      { kind: "exit", label: "Tapered East-Shoulder Exit Gore off Aurora Viaduct (10.6m)", connectsTo: "H_VIA_S / EX-02", t: 0.0 },
      { kind: "interchange", label: "Tangential Touchdown onto Harborview East Ring toward X2", connectsTo: "H_SE / AV-05A / AV-05B", t: 1.0 },
    ],
    description:
      "Sweeping elevated concrete off-ramp tapering smoothly from zero to full width off the East shoulder of Aurora Grand Expressway viaduct and curving down into Harborview East Ring toward East Plaza.",
  },
  {
    id: "EX-EXIT-2",
    name: "Aurora Monument Viaduct Exit Ramp",
    category: "Expressway Exit Ramp",
    style: "ramp1",
    lanes: 1,
    width: 8.6,
    fromNode: "H_VIA_SW",
    toNode: "H_SW",
    groundOffsetY: 0.22,
    hasBridgeStructure: true,
    parapetOpenings: [
      { side: "left", zMin: -182, zMax: -104 }, // Open inner parapet along EX-02 West exit gore
    ],
    taperStart: { anchorSide: "left", lengthMeters: 62 },
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 58,
    segments: 110,
    controlPoints: [
      { x: -8.7, y: 10.6, z: -175 }, // Smooth tapered zero-width diverge flush with EX-02 West shoulder!
      { x: -9.8, y: 10.25, z: -110 }, // Full width clearing cleanly above AV-01!
      { x: -21, y: 7.2, z: -48 },
      { x: -45, y: 3.4, z: 18 },
      { x: -68, y: 0.8, z: 62 },
      { x: -85, y: 0, z: 88 },       // Smooth tangential merge into H_SW (X1 & UW-01)!
    ],
    speedbreakers: [
      { t: 0.84, count: 2, note: "Exit ramp deceleration humps before Southbay & Underway merge" },
    ],
    connections: [
      { kind: "exit", label: "Tapered West-Shoulder Exit Gore off Aurora Viaduct (10.6m)", connectsTo: "H_VIA_SW / EX-02", t: 0.0 },
      { kind: "interchange", label: "Tangential Merge into Southbay Collector & Obsidian Underway", connectsTo: "H_SW / AV-04A / UW-01", t: 1.0 },
    ],
    description:
      "Sweeping elevated western off-ramp tapering smoothly from zero to full width off the West shoulder of Aurora Grand Expressway viaduct and curving down to Aurora Monument Crossroads (X1) and Obsidian Cut Underway.",
  },
  {
    id: "UW-01",
    name: "Obsidian Cut Underway",
    category: "Underway",
    style: "local2",
    lanes: 2,
    width: 10.6,
    fromNode: "H_SW",
    toNode: "H_MID_W",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: true,
    hasPlantedMedian: false,
    lightpoleSpacing: 60,
    segments: 110,
    controlPoints: [
      { x: -85, y: 0, z: 88 },
      { x: -81, y: 0, z: 24 },
      { x: -79, y: -0.2, z: -8 },
      { x: -81, y: -4.4, z: -60 },
      { x: -85, y: -6.4, z: -115 }, // Exact 6.4m clearance beneath AV-01 Crescent Central Ave!
      { x: -91, y: -4.6, z: -175 },
      { x: -96, y: -0.2, z: -238 },
      { x: -99, y: 0, z: -310 },
      { x: -102, y: 0, z: -385 },
    ],
    speedbreakers: [
      { t: 0.17, count: 2, note: "South descent portal speedbreakers" },
      { t: 0.78, count: 2, note: "North exit calming speedbreakers" },
    ],
    connections: [
      { kind: "interchange", label: "South Collector Entry off Southbay Collector", connectsTo: "H_SW / AV-04A / AV-04B", t: 0.0 },
      { kind: "underpass", label: "Box-Culvert Underpass beneath Crescent Central Ave (-6.4m)", connectsTo: "AV-01", t: 0.43 },
      { kind: "interchange", label: "North Ascent Merge into Meridian Blvd & Expressway Slip", connectsTo: "H_MID_W / AV-03A / EX-04", t: 1.0 },
    ],
    description:
      "Depressed 2-lane urban underway dipping 6.4m beneath Crescent Central Avenue inside cast-concrete retaining walls and a box-culvert bridge roof, reconnecting seamlessly into Meridian Boulevard.",
  },

  // =========================================================================
  // 4. REAL MOUNTAIN TUNNELS (BRICK OUTLINES) & CARVED-ROADBED MOUNTAIN PASS
  // =========================================================================
  {
    id: "MT-01",
    name: "Serpentine Brick Tunnel Highway",
    category: "Mountain Tunnel Highway",
    style: "tunnel4",
    lanes: 4,
    width: 17.6,
    fromNode: "X2",
    toNode: "X3",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: true,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 60,
    segments: 120,
    controlPoints: [
      { x: 195, y: 0, z: -170 },
      { x: 230, y: 0, z: -255 },
      { x: 256, y: 0, z: -340 }, // Enters South Brick Tunnel Portal right into Serpentine Mountain!
      { x: 258, y: 0, z: -435 }, // Deep inside grand 4-lane illuminated tunnel beneath Serpentine Summit!
      { x: 215, y: 0, z: -535 }, // Exits North Brick Tunnel Portal cleanly into valley!
      { x: 158, y: 0, z: -600 },
      { x: 95, y: 0, z: -640 },
    ],
    speedbreakers: [
      { t: 0.16, count: 2, note: "South approach calming humps before Brick Tunnel Portal" },
      { t: 0.85, count: 2, note: "North tunnel exit calming humps approaching X3" },
    ],
    connections: [
      { kind: "crossroads", label: "East Plaza Gateway 4-Way Crossroads (North Arm)", connectsTo: "X2", t: 0.0 },
      { kind: "tunnel", label: "Serpentine Grand 4-Lane Brick Tunnel (TUN-01, 240m vaulted bore)", connectsTo: "TUN-01", t: 0.5 },
      { kind: "crossroads", label: "North Valley 4-Way Crossroads (East Arm)", connectsTo: "X3", t: 1.0 },
    ],
    description:
      "4-lane mountain tunnel highway piercing straight through Serpentine Main Summit inside a grand 23.2m-wide x 11.4m-tall illuminated modern tunnel with flat clad side walls, recessed side LEDs, raised maintenance footpaths, huge staggered ceiling jet ventilation fans, illuminated 80 KM/H 4-lane gantries, and red-brick masonry portals.",
  },
  {
    id: "MT-02",
    name: "Serpentine Crest Mountain Pass",
    category: "Mountain Summit Highway",
    style: "mountain2",
    lanes: 2,
    width: 11.0,
    fromNode: "X2",
    toNode: "H3",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: true,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 64,
    segments: 190,
    controlPoints: [
      { x: 195, y: 0, z: -170 },
      { x: 298, y: 0, z: -175 },
      { x: 405, y: 0, z: -235 },
      { x: 465, y: 0, z: -338 },
      { x: 410, y: 0, z: -425 },
      { x: 315, y: 0, z: -440 }, // Climbs cleanly over Serpentine Main Summit (~48m), high above TUN-01!
      { x: 382, y: 0, z: -555 },
      { x: 358, y: 0, z: -680 },
      { x: 292, y: 0, z: -820 },
      { x: 210, y: 0, z: -985 },
    ],
    speedbreakers: [
      { t: 0.11, count: 2, note: "East mountain ascent warning humps leaving X2" },
      { t: 0.80, count: 2, note: "Northern descent hairpin calming humps toward H3" },
    ],
    connections: [
      { kind: "crossroads", label: "East Plaza Gateway 4-Way Crossroads (East Arm)", connectsTo: "X2", t: 0.0 },
      { kind: "summit", label: "Serpentine Main Summit Pass (~48m elevation above TUN-01)", connectsTo: "Serpentine Summit", t: 0.50 },
      { kind: "interchange", label: "North Horizon Orbital Interchange", connectsTo: "H3 / EX-03 / EX-05 / AV-07", t: 1.0 },
    ],
    description:
      "Dramatic winding 2-lane mountain climb ascending East Ridge Shoulder and crossing Serpentine Main Summit (~48m) on a cleanly carved mountain shelf with concrete guardrails and lightpoles before descending into H3.",
  },
  {
    id: "MT-03",
    name: "West Bluff Brick Tunnel Highway",
    category: "Mountain Tunnel Highway",
    style: "tunnel4",
    lanes: 4,
    width: 17.6,
    fromNode: "X4",
    toNode: "H4",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: true,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 62,
    segments: 105,
    controlPoints: [
      { x: -335, y: 0, z: -390 },
      { x: -422, y: 0, z: -432 }, // Enters East Brick Portal into West Horizon Bluff!
      { x: -512, y: 0, z: -475 }, // Deep inside grand 4-lane illuminated tunnel beneath 42m bluff!
      { x: -602, y: 0, z: -520 }, // Exits West Brick Portal cleanly!
      { x: -690, y: 0, z: -565 },
    ],
    speedbreakers: [
      { t: 0.16, count: 2, note: "East portal calming speedbreakers leaving Westbend (X4)" },
    ],
    connections: [
      { kind: "crossroads", label: "Westbend Civic 4-Way Crossroads (West Arm)", connectsTo: "X4", t: 0.0 },
      { kind: "tunnel", label: "West Bluff Grand 4-Lane Brick Tunnel (TUN-02, 200m vaulted bore)", connectsTo: "TUN-02", t: 0.5 },
      { kind: "interchange", label: "West Horizon Orbital Interchange", connectsTo: "H4 / EX-06 / EX-07", t: 1.0 },
    ],
    description:
      "4-lane western gateway piercing cleanly through West Horizon Bluff inside a grand 22.8m-wide x 11.2m-tall illuminated modern highway tunnel with flat clad side walls, recessed side lights, raised footpaths, huge ceiling jet fans, and 80 KM/H 4-lane gantries linking Westbend Civic Crossroads directly to the West Horizon Orbital Expressway.",
  },

  // =========================================================================
  // 5. 360-DEGREE OUTER COASTAL PERIMETER RING ROAD & EXPRESSWAY CONNECTORS
  // =========================================================================
  {
    id: "CR-01",
    name: "South-West Coastal Corniche Ring",
    category: "Coastal Ring Road",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "C_S",
    toNode: "C_SW",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 64,
    segments: 155,
    controlPoints: [
      { x: 20, y: 0, z: 420 },
      { x: -160, y: 0, z: 388 },
      { x: -375, y: 0, z: 364 },
      { x: -620, y: 0, z: 305 },
      { x: -860, y: 0, z: 338 },
      { x: -1110, y: 0, z: 308 },
      { x: -1210, y: 0, z: 140 },
      { x: -1130, y: 0, z: -41 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "South Coast Corniche Interchange", connectsTo: "C_S / CR-CON-S / CR-06", t: 0.0 },
      { kind: "interchange", label: "Southwest Airport Coast Junction", connectsTo: "C_SW / CR-02", t: 1.0 },
    ],
    description:
      "Scenic 4-lane divided oceanfront coastal ring road hugging South Promenade Bay and sweeping around the outer rim of the Southwest Airport plateau inland of the palm beaches.",
  },
  {
    id: "CR-02",
    name: "West Coast Corniche Ring",
    category: "Coastal Ring Road",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "C_SW",
    toNode: "C_W",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 64,
    segments: 90,
    controlPoints: [
      { x: -1130, y: 0, z: -41 },
      { x: -1065, y: 0, z: -200 },
      { x: -984, y: 0, z: -355 },
      { x: -945, y: 0, z: -485 },
      { x: -904, y: 0, z: -608 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "Southwest Airport Coast Junction", connectsTo: "C_SW / CR-01", t: 0.0 },
      { kind: "interchange", label: "West Coast Corniche Interchange", connectsTo: "C_W / CR-CON-W / CR-03", t: 1.0 },
    ],
    description:
      "4-lane divided western shoreline ring road running parallel to the western golden sand beaches into the West Coast Corniche Interchange.",
  },
  {
    id: "CR-03",
    name: "North-West Coastal Corniche Ring",
    category: "Coastal Ring Road",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "C_W",
    toNode: "C_N",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 64,
    segments: 145,
    controlPoints: [
      { x: -904, y: 0, z: -608 },
      { x: -822, y: 0, z: -853 },
      { x: -655, y: 0, z: -1050 },
      { x: -421, y: 0, z: -1153 },
      { x: -186, y: 0, z: -1200 },
      { x: 40, y: 0, z: -1202 },
      { x: 255, y: 0, z: -1159 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "West Coast Corniche Interchange", connectsTo: "C_W / CR-CON-W / CR-02", t: 0.0 },
      { kind: "interchange", label: "North Coast Corniche Interchange", connectsTo: "C_N / CR-CON-N / CR-04", t: 1.0 },
    ],
    description:
      "Sweeping 4-lane divided northwestern oceanfront ring road tracing the northern coastline outside the orbital expressway.",
  },
  {
    id: "CR-04",
    name: "North-East Coastal Corniche Ring",
    category: "Coastal Ring Road",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "C_N",
    toNode: "C_E",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 64,
    segments: 135,
    controlPoints: [
      { x: 255, y: 0, z: -1159 },
      { x: 469, y: 0, z: -1098 },
      { x: 679, y: 0, z: -994 },
      { x: 848, y: 0, z: -822 },
      { x: 1006, y: 0, z: -614 },
      { x: 1156, y: 0, z: -355 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "North Coast Corniche Interchange", connectsTo: "C_N / CR-CON-N / CR-03", t: 0.0 },
      { kind: "interchange", label: "East Coast Corniche Interchange", connectsTo: "C_E / CR-CON-E / CR-05", t: 1.0 },
    ],
    description:
      "Panoramic 4-lane divided northeastern coastal boulevard curving around the eastern mountain headlands above the surf.",
  },
  {
    id: "CR-05",
    name: "East-South Coastal Corniche Ring",
    category: "Coastal Ring Road",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "C_E",
    toNode: "C_SE",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 64,
    segments: 130,
    controlPoints: [
      { x: 1156, y: 0, z: -355 },
      { x: 1194, y: 0, z: -46 },
      { x: 1215, y: 0, z: 130 },
      { x: 1125, y: 0, z: 278 },
      { x: 890, y: 0, z: 330 },
      { x: 700, y: 0, z: 305 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "East Coast Corniche Interchange", connectsTo: "C_E / CR-CON-E / CR-04", t: 0.0 },
      { kind: "interchange", label: "Southeast Stadium Coast Junction", connectsTo: "C_SE / CR-06", t: 1.0 },
    ],
    description:
      "4-lane divided oceanfront ring road skirting the outer coast of the Southeast Stadium peninsula while keeping the interior sports pad open.",
  },
  {
    id: "CR-06",
    name: "South-East Coastal Corniche Ring",
    category: "Coastal Ring Road",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "C_SE",
    toNode: "C_S",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 64,
    segments: 100,
    controlPoints: [
      { x: 700, y: 0, z: 305 },
      { x: 475, y: 0, z: 398 },
      { x: 252, y: 0, z: 437 },
      { x: 20, y: 0, z: 420 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "Southeast Stadium Coast Junction", connectsTo: "C_SE / CR-05", t: 0.0 },
      { kind: "interchange", label: "South Coast Corniche Interchange", connectsTo: "C_S / CR-CON-S / CR-01", t: 1.0 },
    ],
    description:
      "4-lane divided coastal ring road closing the 360-degree outer oceanfront loop seamlessly into the South Coast Corniche Interchange.",
  },
  {
    id: "CR-CON-S",
    name: "South Coastal Expressway Link",
    category: "Coastal Expressway Link",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "H0",
    toNode: "C_S",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: false,
    lightpoleSpacing: 46,
    segments: 24,
    controlPoints: [
      { x: 20, y: 0, z: 360 },
      { x: 20, y: 0, z: 390 },
      { x: 20, y: 0, z: 420 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "South Horizon Orbital Apex", connectsTo: "H0 / EX-01 / EX-05B / EX-07", t: 0.0 },
      { kind: "interchange", label: "South Coast Corniche Interchange", connectsTo: "C_S / CR-01 / CR-06", t: 1.0 },
    ],
    description:
      "Direct 4-lane expressway-to-coastal-ring spur uniting the South Orbital Apex (H0) cleanly with the South Coast Corniche.",
  },
  {
    id: "CR-CON-W",
    name: "West Coastal Expressway Link",
    category: "Coastal Expressway Link",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "H4",
    toNode: "C_W",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 56,
    segments: 40,
    controlPoints: [
      { x: -690, y: 0, z: -565 },
      { x: -797, y: 0, z: -586 },
      { x: -904, y: 0, z: -608 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "West Horizon Orbital Interchange", connectsTo: "H4 / EX-06 / EX-07 / MT-03", t: 0.0 },
      { kind: "interchange", label: "West Coast Corniche Interchange", connectsTo: "C_W / CR-02 / CR-03", t: 1.0 },
    ],
    description:
      "Direct 4-lane western expressway spur linking H4 cleanly onto the Outer Coastal Perimeter Ring Road.",
  },
  {
    id: "CR-CON-N",
    name: "North Coastal Expressway Link",
    category: "Coastal Expressway Link",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "H3",
    toNode: "C_N",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 56,
    segments: 36,
    controlPoints: [
      { x: 210, y: 0, z: -985 },
      { x: 232, y: 0, z: -1072 },
      { x: 255, y: 0, z: -1159 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "North Horizon Orbital Interchange", connectsTo: "H3 / EX-03 / EX-05 / EX-06 / AV-07", t: 0.0 },
      { kind: "interchange", label: "North Coast Corniche Interchange", connectsTo: "C_N / CR-03 / CR-04", t: 1.0 },
    ],
    description:
      "Direct 4-lane northern expressway spur linking H3 cleanly onto the Outer Coastal Perimeter Ring Road.",
  },
  {
    id: "CR-CON-E",
    name: "East Coastal Expressway Link",
    category: "Coastal Expressway Link",
    style: "arterial4",
    lanes: 4,
    width: 18.0,
    fromNode: "H_E",
    toNode: "C_E",
    groundOffsetY: 0.16,
    hasBridgeStructure: false,
    followsMountain: false,
    hasMountainTunnel: false,
    isUnderpass: false,
    hasPlantedMedian: true,
    lightpoleSpacing: 58,
    segments: 56,
    controlPoints: [
      { x: 810, y: 0, z: -390 },
      { x: 983, y: 0, z: -372 },
      { x: 1156, y: 0, z: -355 },
    ],
    speedbreakers: [],
    connections: [
      { kind: "interchange", label: "East Horizon Orbital Interchange", connectsTo: "H_E / EX-05 / EX-05B", t: 0.0 },
      { kind: "interchange", label: "East Coast Corniche Interchange", connectsTo: "C_E / CR-04 / CR-05", t: 1.0 },
    ],
    description:
      "Direct 4-lane eastern expressway spur linking H_E cleanly onto the Outer Coastal Perimeter Ring Road.",
  },
];

function catmullRomValue(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Evaluates a Catmull-Rom 3D spline at normalized t in [0, 1] with smooth mountain drape on surface mountain routes.
 */
export function evaluateRoadPoint(route: RoadRouteDef, tRaw: number): Vec3Point {
  const pts = route.controlPoints;
  const n = pts.length;
  if (n === 0) return { x: 0, y: 0, z: 0 };
  if (n === 1) return { ...pts[0] };

  const t = clamp(tRaw, 0, 1);
  const scaled = t * (n - 1);
  const seg = Math.min(Math.floor(scaled), n - 2);
  const localT = scaled - seg;

  const p0 = pts[Math.max(seg - 1, 0)];
  const p1 = pts[seg];
  const p2 = pts[seg + 1];
  const p3 = pts[Math.min(seg + 2, n - 1)];

  const x = catmullRomValue(p0.x, p1.x, p2.x, p3.x, localT);
  const rawBaseY = catmullRomValue(p0.y, p1.y, p2.y, p3.y, localT);
  const baseY = route.isUnderpass ? rawBaseY : Math.max(0, rawBaseY);
  const z = catmullRomValue(p0.z, p1.z, p2.z, p3.z, localT);

  const terrainY = route.followsMountain ? rawMountainHeightAt(x, z) : 0;
  const y = terrainY + baseY + route.groundOffsetY;
  return { x, y, z };
}

/**
 * Samples a road spline into evenly-parameterized orthogonal frames (pos, tangent, right, up, cumulative arc length).
 * Always keeps the road deck laterally level so bridges, avenues, and mountain highways drive cleanly.
 */
export function sampleRoadFrames(route: RoadRouteDef): SampledRoadFrame[] {
  const count = Math.max(route.segments, 8);
  const positions: Vec3Point[] = [];

  for (let i = 0; i <= count; i++) {
    positions.push(evaluateRoadPoint(route, i / count));
  }

  // Smooth the longitudinal Y profile gently on surface mountain climbs so grades are silky smooth
  if (route.followsMountain) {
    const smoothedY = positions.map((p) => p.y);
    for (let pass = 0; pass < 3; pass++) {
      const nextY = [...smoothedY];
      for (let i = 1; i < count; i++) {
        nextY[i] = smoothedY[i - 1] * 0.25 + smoothedY[i] * 0.5 + smoothedY[i + 1] * 0.25;
      }
      for (let i = 1; i < count; i++) smoothedY[i] = nextY[i];
    }
    for (let i = 0; i <= count; i++) {
      positions[i].y = Math.max(route.groundOffsetY, smoothedY[i]);
    }
  }

  const frames: SampledRoadFrame[] = [];
  let cumulativeDist = 0;

  for (let i = 0; i <= count; i++) {
    const pos = positions[i];
    if (i > 0) {
      const prev = positions[i - 1];
      cumulativeDist += Math.hypot(
        pos.x - prev.x,
        pos.y - prev.y,
        pos.z - prev.z,
      );
    }

    const pPrev = positions[Math.max(i - 1, 0)];
    const pNext = positions[Math.min(i + 1, count)];
    const tx = pNext.x - pPrev.x;
    const ty = pNext.y - pPrev.y;
    const tz = pNext.z - pPrev.z;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    const tangent: Vec3Point = { x: tx / tLen, y: ty / tLen, z: tz / tLen };

    const rx = -tangent.z;
    const rz = tangent.x;
    const rLen = Math.hypot(rx, rz) || 1;
    const right: Vec3Point = { x: rx / rLen, y: 0, z: rz / rLen };

    const ux = right.y * tangent.z - right.z * tangent.y;
    const uy = right.z * tangent.x - right.x * tangent.z;
    const uz = right.x * tangent.y - right.y * tangent.x;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const up: Vec3Point = { x: ux / uLen, y: uy / uLen, z: uz / uLen };

    frames.push({
      pos,
      tangent,
      right,
      up,
      distance: cumulativeDist,
      t: i / count,
    });
  }

  return frames;
}

/**
 * Interpolates an exact SampledRoadFrame at normalized t in [0, 1] along pre-sampled frames.
 */
export function sampleFrameAtT(frames: readonly SampledRoadFrame[], t: number): SampledRoadFrame {
  const clamped = clamp(t, 0, 1);
  const idxFloat = clamped * (frames.length - 1);
  const i0 = Math.min(Math.floor(idxFloat), frames.length - 1);
  const i1 = Math.min(i0 + 1, frames.length - 1);
  const f = idxFloat - i0;
  const a = frames[i0];
  const b = frames[i1];

  const lerp = (u: number, v: number) => u + (v - u) * f;
  const tx = lerp(a.tangent.x, b.tangent.x);
  const ty = lerp(a.tangent.y, b.tangent.y);
  const tz = lerp(a.tangent.z, b.tangent.z);
  const tLen = Math.hypot(tx, ty, tz) || 1;
  const tangent = { x: tx / tLen, y: ty / tLen, z: tz / tLen };

  const rx = -tangent.z;
  const rz = tangent.x;
  const rLen = Math.hypot(rx, rz) || 1;
  const right = { x: rx / rLen, y: 0, z: rz / rLen };

  const ux = right.y * tangent.z - right.z * tangent.y;
  const uy = right.z * tangent.x - right.x * tangent.z;
  const uz = right.x * tangent.y - right.y * tangent.x;
  const uLen = Math.hypot(ux, uy, uz) || 1;
  const up = { x: ux / uLen, y: uy / uLen, z: uz / uLen };

  return {
    pos: {
      x: lerp(a.pos.x, b.pos.x),
      y: lerp(a.pos.y, b.pos.y),
      z: lerp(a.pos.z, b.pos.z),
    },
    tangent,
    right,
    up,
    distance: lerp(a.distance, b.distance),
    t: clamped,
  };
}

let cachedSurfaceMountainPolylines: { width: number; frames: SampledRoadFrame[] }[] | null = null;
let cachedTunnelPortals: EvaluatedTunnelPortal[] | null = null;

function getSurfaceMountainPolylines() {
  if (!cachedSurfaceMountainPolylines) {
    cachedSurfaceMountainPolylines = ROAD_ROUTES.filter((r) => r.followsMountain).map(
      (route) => ({
        width: route.width,
        frames: sampleRoadFrames(route),
      }),
    );
  }
  return cachedSurfaceMountainPolylines;
}

function getCachedTunnelPortals() {
  if (!cachedTunnelPortals) {
    cachedTunnelPortals = evaluateAllTunnelPortals();
  }
  return cachedTunnelPortals;
}

/**
 * Exact roadbed-carved mountain elevation used when displacing the 3D mountain terrain mesh.
 * Smoothly shelves the mountain strictly BELOW surface mountain roads (roadY - 0.34m across full width)
 * so ZERO mountain triangle can EVER phase/clip through asphalt, while leaving tunnel mountains
 * at full towering height overhead!
 */
export function carvedMountainHeightAt(x: number, z: number): number {
  const baseH = rawMountainHeightAt(x, z);
  if (baseH <= 0.04) return 0;

  let carvedH = baseH;
  const polys = getSurfaceMountainPolylines();

  for (let p = 0; p < polys.length; p++) {
    const poly = polys[p];
    const halfW = poly.width * 0.5;
    const flatRadius = halfW + 1.4;
    const blendOuter = halfW + 11.5;

    let bestDistSq = Infinity;
    let bestRoadY = baseH;
    const frames = poly.frames;

    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i].pos;
      const b = frames[i + 1].pos;
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const denom = abx * abx + abz * abz;
      const segT =
        denom > 1e-5
          ? clamp(((x - a.x) * abx + (z - a.z) * abz) / denom, 0, 1)
          : 0;
      const cx = a.x + abx * segT;
      const cz = a.z + abz * segT;
      const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestRoadY = a.y + (b.y - a.y) * segT;
      }
    }

    if (bestDistSq < blendOuter * blendOuter) {
      const dist = Math.sqrt(bestDistSq);
      const targetY = Math.max(0, bestRoadY - 0.34);
      if (dist <= flatRadius) {
        carvedH = Math.min(carvedH, targetY);
      } else {
        const u = (dist - flatRadius) / (blendOuter - flatRadius);
        const s = u * u * (3 - 2 * u);
        // Smoothly carve down upper hillside slopes and gently feather embankments
        const blended = targetY + (carvedH - targetY) * s;
        carvedH = Math.min(carvedH, blended);
      }
    }
  }

  // 2. Carve clean open-cut approach channels strictly IN FRONT of all 4 brick tunnel portals
  //    so foothill slopes NEVER cover a brick portal face or bury the approach road, while keeping
  //    full towering mountain overburden cleanly BEHIND the portal headwall (along >= 0)!
  const portals = getCachedTunnelPortals();
  for (let i = 0; i < portals.length; i++) {
    const pt = portals[i];
    const dx = x - pt.pos.x;
    const dz = z - pt.pos.z;
    // along > 0 is INSIDE the mountain behind the portal; along < 0 is OUTSIDE on the open approach road!
    const along = dx * pt.inwardDir.x + dz * pt.inwardDir.z;
    const lat = Math.abs(dx * pt.right.x + dz * pt.right.z);

    if (along <= 5.5 && along >= -88.0) {
      const halfCut = pt.portalWidth * 0.56;
      const outerBlend = pt.portalWidth * 1.48;
      if (lat < outerBlend) {
        const latU = clamp((lat - halfCut) / (outerBlend - halfCut), 0, 1);
        const latS = latU * latU * (3 - 2 * latU);

        // Keep the entire front brick portal facade & corner buttresses 100% clear (along <= 0.4m),
        // then ramp smoothly into the full mountainside directly behind the brick headwall (0.4m -> 5.5m)!
        const frontRampU = clamp((along - 0.4) / 5.1, 0, 1);
        const frontRampS = frontRampU * frontRampU * (3 - 2 * frontRampU);

        const farFadeU = clamp((-along - 62.0) / 26.0, 0, 1);
        const farFadeS = farFadeU * farFadeU * (3 - 2 * farFadeU);

        const keepFactor = Math.max(latS, frontRampS, farFadeS);
        carvedH = Math.min(carvedH, carvedH * keepFactor);
      }
    }
  }

  return carvedH < 0.04 ? 0 : carvedH;
}

/**
 * Computes planted green median island spans along a divided route, deliberately leaving
 * crisp paved U-turn / median turn-bay openings every ~95m (and staying clear of junctions & bridges!).
 */
export function computePlantedMedianSpans(
  route: RoadRouteDef,
  frames: readonly SampledRoadFrame[],
): { spans: MedianSpanSpec[]; uTurnOpenings: number } {
  if (!route.hasPlantedMedian || frames.length < 4) {
    return { spans: [], uTurnOpenings: 0 };
  }

  const totalLen = frames[frames.length - 1].distance;
  const endClearance = 34; // stay clear of crossroads roundabouts & interchange aprons
  const usableStart = endClearance;
  const usableEnd = totalLen - endClearance;

  if (usableEnd - usableStart < 24) {
    return { spans: [], uTurnOpenings: 0 };
  }

  const islandTargetLen = route.style === "expressway6" ? 105 : 74;
  const turnBayGap = route.style === "expressway6" ? 20 : 18;
  const cycle = islandTargetLen + turnBayGap;

  const usableLen = usableEnd - usableStart;
  const islandCount = Math.max(1, Math.round((usableLen + turnBayGap) / cycle));
  const totalGaps = Math.max(0, islandCount - 1) * turnBayGap;
  const actualIslandLen = (usableLen - totalGaps) / islandCount;

  const spans: MedianSpanSpec[] = [];
  let cursor = usableStart;

  for (let i = 0; i < islandCount; i++) {
    const s0 = cursor;
    const s1 = cursor + actualIslandLen;
    cursor = s1 + turnBayGap;

    // Skip elevated bridge segments where a solid concrete Jersey barrier is used instead of soil planters
    const midDist = (s0 + s1) * 0.5;
    const midFrame = sampleFrameAtT(frames, midDist / Math.max(totalLen, 1));
    if (midFrame.pos.y > 1.2) continue;

    if (s1 - s0 >= 14) {
      spans.push({ startDist: s0, endDist: s1 });
    }
  }

  // Every route with planted medians has openings between islands + clear turn zones at both ends
  const uTurnOpenings = Math.max(0, spans.length - 1);
  return { spans, uTurnOpenings };
}

/**
 * Evaluates tunnel portal world position, forward direction (pointing INTO the mountain),
 * lateral right vector, and dimensions for both brick-arch portal mouths of every MountainTunnelDef.
 */
export interface EvaluatedTunnelPortal {
  tunnelId: string;
  side: "entry" | "exit";
  pos: Vec3Point;
  /** Unit horizontal vector pointing INTO the mountain */
  inwardDir: Vec3Point;
  /** Unit horizontal right vector perpendicular to inwardDir */
  right: Vec3Point;
  innerHalfWidth: number;
  archHeight: number;
  portalWidth: number;
  portalHeight: number;
}

export function evaluateAllTunnelPortals(): EvaluatedTunnelPortal[] {
  const portals: EvaluatedTunnelPortal[] = [];

  for (const tunnel of MOUNTAIN_TUNNELS) {
    const route = ROAD_ROUTES.find((r) => r.id === tunnel.routeId);
    if (!route) continue;
    const frames = sampleRoadFrames(route);

    const entryFrame = sampleFrameAtT(frames, tunnel.startT);
    const exitFrame = sampleFrameAtT(frames, tunnel.endT);

    // Entry inwardDir points forward along route (+tangent)
    const eLen = Math.hypot(entryFrame.tangent.x, entryFrame.tangent.z) || 1;
    const eIn = { x: entryFrame.tangent.x / eLen, y: 0, z: entryFrame.tangent.z / eLen };
    const eRight = { x: -eIn.z, y: 0, z: eIn.x };

    portals.push({
      tunnelId: tunnel.id,
      side: "entry",
      pos: entryFrame.pos,
      inwardDir: eIn,
      right: eRight,
      innerHalfWidth: tunnel.innerHalfWidth,
      archHeight: tunnel.archHeight,
      portalWidth: tunnel.portalWidth,
      portalHeight: tunnel.portalHeight,
    });

    // Exit inwardDir points backward into mountain (-tangent)
    const xLen = Math.hypot(exitFrame.tangent.x, exitFrame.tangent.z) || 1;
    const xIn = { x: -exitFrame.tangent.x / xLen, y: 0, z: -exitFrame.tangent.z / xLen };
    const xRight = { x: -xIn.z, y: 0, z: xIn.x };

    portals.push({
      tunnelId: tunnel.id,
      side: "exit",
      pos: exitFrame.pos,
      inwardDir: xIn,
      right: xRight,
      innerHalfWidth: tunnel.innerHalfWidth,
      archHeight: tunnel.archHeight,
      portalWidth: tunnel.portalWidth,
      portalHeight: tunnel.portalHeight,
    });
  }

  return portals;
}

/**
 * Computes deterministic stats for ROADS.md and unit tests.
 */
export function computeRouteStats(route: RoadRouteDef): RoadRouteStats {
  const frames = sampleRoadFrames(route);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const f of frames) {
    if (f.pos.y < minY) minY = f.pos.y;
    if (f.pos.y > maxY) maxY = f.pos.y;
  }
  const totalLen = frames[frames.length - 1].distance;
  const speedbreakerCount = route.speedbreakers.reduce(
    (sum, sb) => sum + sb.count,
    0,
  );
  const { uTurnOpenings } = computePlantedMedianSpans(route, frames);
  const lightpoleCount =
    route.lightpoleSpacing > 0
      ? Math.max(2, Math.floor(Math.max(0, totalLen - 52) / route.lightpoleSpacing) * (route.hasPlantedMedian ? 2 : 1))
      : 0;

  return {
    id: route.id,
    name: route.name,
    category: route.category,
    fromNode: route.fromNode,
    toNode: route.toNode,
    lanes: route.lanes,
    width: route.width,
    lengthMeters: Math.round(totalLen),
    minY: Number(minY.toFixed(1)),
    maxY: Number(maxY.toFixed(1)),
    start: frames[0].pos,
    end: frames[frames.length - 1].pos,
    speedbreakerCount,
    hasPlantedMedian: route.hasPlantedMedian,
    uTurnOpenings,
    lightpoleCount,
  };
}

/**
 * Deterministic cinematic camera poses crafted to showcase the entire planned continuous road network:
 * - aerial_sweep (CityRoads4K): wide elevated hero shot sweeping over Aurora 4-Way Statue Crossroads (X1),
 *   planted green median dividers + U-turn openings + lightpoles along Crescent Ave, sunken underway,
 *   Aurora Viaduct, Helios Flyover, East Plaza Statue Crossroads (X2), Serpentine Brick Tunnel entrance,
 *   Serpentine Summit Mountain Pass, and the closed Grand Orbital Expressway under blue sky, sun & clouds!
 * - flyover_hero (CityRoadsCloseUp4K): dramatic closer architectural sweep right around Aurora 4-Way
 *   Statue Crossroads (X1), planted green median hedges & U-turn bay with lightpoles, gritty gravel grain,
 *   yellow-black speedbreakers, Obsidian Cut Underway, and soaring Aurora Viaduct!
 * - mountain_pass (MountainPassRoads4K): hero view looking right into the red-brick arch Mountain Tunnel
 *   Portal (TUN-01) from East Plaza Gateway (X2), then rising smoothly to showcase Serpentine Crest Mountain
 *   Pass winding cleanly over the summit with ZERO mountain phasing!
 * - expressway_drive: low-altitude glide directly along Aurora Grand Expressway Viaduct markings & grit.
 * - overview_map: high panoramic bird's-eye view proving the 100% continuous closed-loop road network!
 */
export function computeRoadCameraPose(
  view: RoadCameraView,
  timeSec: number,
  durationSec: number,
  glideEnabled: boolean,
): CameraPose {
  const safeDuration = Math.max(durationSec, 0.001);
  const u = glideEnabled ? clamp(timeSec / safeDuration, 0, 1) : 0;
  const e = easeInOutCubic(u);

  switch (view) {
    case "flyover_hero": {
      // Intimate hero sweep right past Aurora Monument 4-Way Statue Crossroads (X1) & down Crescent Central Ave
      // showcasing the central bronze statue, 4 connected arms, planted green median + U-turn opening + twin lightpoles,
      // speedbreakers, Obsidian Underway dip, and Aurora Viaduct overhead!
      const x = -205 + e * 145;
      const y = 24 - Math.sin(u * Math.PI) * 5.5;
      const z = -22 - e * 44;
      return {
        position: [x, y, z],
        lookAt: [-75 + e * 115, 5.5 + e * 2.5, -118 - e * 22],
        fov: 48,
      };
    }

    case "mountain_pass": {
      // Starts on the open approach looking straight INTO the dramatic red-brick arch Mountain Tunnel Portal (TUN-01-S
      // at ~250,-308) with the vaulted lit interior clearly visible, then glides smoothly up & right to reveal
      // MT-02 Serpentine Crest Mountain Pass winding cleanly over the summit with ZERO mountain phasing!
      const x = 226 + e * 105;
      const z = -238 - e * 22;
      const terrainFloor = carvedMountainHeightAt(x, z);
      const y = Math.max(10.5 + e * 56, terrainFloor + 10);
      return {
        position: [x, y, z],
        lookAt: [252 + e * 92, 6.2 + e * 28, -315 - e * 95],
        fov: 48,
      };
    }

    case "tunnel_drive": {
      // Smooth interior drive starting just outside TUN-01's grand 4-lane South red-brick arch portal
      // and gliding straight into the soaring 23.2m-wide x 11.4m-tall illuminated modern highway tunnel
      // past flat reflective clad side walls with side LEDs, raised footpaths, glowing 80 KM/H 4-lane
      // overhead gantries, and huge staggered ceiling jet ventilation fans!
      const mt01 = ROAD_ROUTES.find((r) => r.id === "MT-01") ?? ROAD_ROUTES[0];
      const t = 0.22 + u * 0.42;
      const p = evaluateRoadPoint(mt01, t);
      const ahead = evaluateRoadPoint(mt01, Math.min(t + 0.095, 0.72));
      return {
        position: [p.x, p.y + 3.65, p.z],
        lookAt: [ahead.x, ahead.y + 4.35, ahead.z],
        fov: 58,
      };
    }

    case "expressway_drive": {
      // Elevated chase view right over Aurora Grand Expressway Viaduct (EX-02) clearly showcasing
      // the smooth zero-to-full-width tapered exit & acceleration merge gores (EX-EXIT-1, EX-EXIT-2, FL-01)!
      const route = ROAD_ROUTES.find((r) => r.id === "EX-02") ?? ROAD_ROUTES[0];
      const t = 0.34 + u * 0.36;
      const p = evaluateRoadPoint(route, t);
      const ahead = evaluateRoadPoint(route, Math.min(t + 0.14, 0.99));
      return {
        position: [p.x + 2.5, p.y + 18.0, p.z + 24],
        lookAt: [ahead.x, ahead.y + 1.5, ahead.z],
        fov: 48,
      };
    }

    case "street_promenade": {
      // Intimate street-level glide right along Crescent Central Avenue (AV-01) footpath & curb!
      // Showcases interlocking pavers, park benches, red fire hydrants, trimmed planter bushes,
      // storm drain grates, flush road manholes, directional lane arrows, animated traffic signals,
      // controllable commercial billboard BB-01, overhead highway gantry sign, and wind-swaying trees!
      const av01 = ROAD_ROUTES.find((r) => r.id === "AV-01") ?? ROAD_ROUTES[0];
      const t = 0.27 + e * 0.24;
      const p = evaluateRoadPoint(av01, t);
      const ahead = evaluateRoadPoint(av01, Math.min(t + 0.22, 0.92));
      const dx = ahead.x - p.x;
      const dz = ahead.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;
      // Hover cleanly over the right-hand footpath promenade (offset +10.4m laterally, y = 3.55m)
      return {
        position: [p.x + rx * 10.4, 3.55 + Math.sin(u * Math.PI) * 0.55, p.z + rz * 10.4],
        lookAt: [ahead.x + rx * 2.2, 3.45, ahead.z + rz * 2.2],
        fov: 50,
      };
    }

    case "coastal_beach": {
      // Sweeping coastal vista hovering just above South Promenade Bay's turquoise surf looking NW (-X, -Z):
      // Foreground: sparkling turquoise ocean waves + active reactive water splash ripples!
      // Midground: wet glistening foreshore sand, golden quartz ripples & lush swaying coconut palms!
      // Upper Sky (-Z): radiant Sun / cratered Moon casting a shimmering glitter path right across the waves!
      const x = -95 - e * 115;
      const y = 11.8 - Math.sin(u * Math.PI) * 2.0;
      const z = 512 - e * 14;
      return {
        position: [x, y, z],
        lookAt: [-275 - e * 70, 5.4, 385 - e * 45],
        fov: 50,
      };
    }

    case "coastal_ring": {
      // Sweeping elevated coastal vista tracing the Outer Coastal Perimeter Ring Road (CR-01 / CR-06)
      // as it hugs South Promenade Bay's golden palm beaches and connects directly into the Expressway at H0 <-> C_S!
      const x = 155 - e * 295;
      const y = 38 - Math.sin(u * Math.PI) * 9.0;
      const z = 515 - e * 42;
      return {
        position: [x, y, z],
        lookAt: [12 - e * 145, 4.5, 378 - e * 40],
        fov: 50,
      };
    }

    case "building_closeup": {
      // Intimate architectural showcase gliding along the wide downtown-to-midrise corridor near
      // BLDG-558 (73m reflective glass tower at (56, -8)) & BLDG-561 (30m balconied residence at (92, 18), yaw=0.14)
      // showcasing live sky/cloud-reflecting glass curtain walls, 3D recessed windows, cantilevered balconies
      // with terracotta flower pots, bistro tables & chairs, and wind-billowing hanging clothes!
      const x = 108 - e * 36;
      const y = 17.5 + Math.sin(u * Math.PI) * 3.5;
      const z = 41 - e * 11;
      return {
        position: [x, y, z],
        lookAt: [80 - e * 22, 14.5 + e * 4.5, 10 - e * 14],
        fov: 45,
      };
    }

    case "apartment_window_room": {
      // Seamless exterior-to-interior glide right up to BLDG-324's cut-out 6th-floor panoramic window
      // revealing the furnished luxury apartment directly inside the facade!
      const ox = -203.11184523790817;
      const oz = 29.951899592993378;
      const cosY = -0.9902159962126371;
      const sinY = -0.1395431146442365;
      const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
        ox + lx * cosY + lz * sinY,
        ly,
        oz - lx * sinY + lz * cosY,
      ];
      return {
        position: toW(-0.42 + e * 1.02, 18.58 - e * 0.24, 12.4 - e * 6.65),
        lookAt: toW(-0.05 + e * 0.12, 18.12 - e * 0.14, 3.55 - e * 1.25),
        fov: 52,
      };
    }

    case "apartment_interior_view": {
      // Standing directly inside BLDG-324's furnished 6th-floor bedroom/studio looking straight out
      // through the open sliding window over Aurora Monument Crossroads X1, skyscrapers & mountains!
      const ox = -203.11184523790817;
      const oz = 29.951899592993378;
      const cosY = -0.9902159962126371;
      const sinY = -0.1395431146442365;
      const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
        ox + lx * cosY + lz * sinY,
        ly,
        oz - lx * sinY + lz * cosY,
      ];
      return {
        position: toW(1.95 - e * 2.55, 18.46 - Math.sin(u * Math.PI) * 0.14, 2.25 + e * 0.95),
        lookAt: toW(-0.25 + e * 0.55, 18.16, 28.0),
        fov: 58,
      };
    }

    case "characters_city_plaza": {
      // Eye-level cinematic hero shot framing ALL 4 imported characters (The Man, Ember, Lumi & Villain)
      // grounded on Crescent Central Avenue (AV-01) paved footpath against skyscrapers, trees & SMART billboard!
      const av01 = ROAD_ROUTES.find((r) => r.id === "AV-01") ?? ROAD_ROUTES[0];
      const frames = sampleRoadFrames(av01);
      const f = sampleFrameAtT(frames, 0.415);
      const latCenter = av01.width * 0.5 + 1.72;
      const ox = f.pos.x + f.right.x * latCenter;
      const oy = 0.34;
      const oz = f.pos.z + f.right.z * latCenter;
      const rawFx = -f.tangent.x * 0.94 - f.right.x * 0.34;
      const rawFz = -f.tangent.z * 0.94 - f.right.z * 0.34;
      const fLen = Math.hypot(rawFx, rawFz) || 1;
      const fx = rawFx / fLen;
      const fz = rawFz / fLen;
      const rx = -fz;
      const rz = fx;
      const sidePan = -1.6 + e * 2.8;
      const dist = 7.4 - e * 1.1;
      return {
        position: [
          ox + fx * dist + rx * sidePan,
          oy + 1.82 + Math.sin(u * Math.PI) * 0.28,
          oz + fz * dist + rz * sidePan,
        ],
        lookAt: [
          ox - rx * 0.55,
          oy + 1.18,
          oz - rz * 0.55,
        ],
        fov: 44,
      };
    }

    case "characters_apartment": {
      // Intimate 6th-floor apartment hero shot framing The Man, Ember & Lumi inside the painted-wallpaper room
      // with Villain looming playfully right outside the panoramic 6th-floor window!
      const ox = -203.11184523790817;
      const oz = 29.951899592993378;
      const cosY = -0.9902159962126371;
      const sinY = -0.1395431146442365;
      const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
        ox + lx * cosY + lz * sinY,
        ly,
        oz - lx * sinY + lz * cosY,
      ];
      return {
        position: toW(-0.85 + e * 1.65, 16.68 + 1.62 + Math.sin(u * Math.PI) * 0.12, 1.95 + e * 0.55),
        lookAt: toW(-0.05 + e * 0.15, 16.68 + 1.32, 6.15),
        fov: 54,
      };
    }

    case "smart_billboard": {
      // Hero close-up framing BB-01 (SMART Achiever's Educators photo billboard on Crescent Central Ave AV-01)!
      const av01 = ROAD_ROUTES.find((r) => r.id === "AV-01") ?? ROAD_ROUTES[0];
      const frames = sampleRoadFrames(av01);
      const f = sampleFrameAtT(frames, 0.36);
      const side = 1;
      const lat = side * (av01.width * 0.5 + 6.4);
      const bx = f.pos.x + f.right.x * lat;
      const bz = f.pos.z + f.right.z * lat;
      const rawFx = f.tangent.x * -0.92 - f.right.x * 0.38;
      const rawFz = f.tangent.z * -0.92 - f.right.z * 0.38;
      const fLen = Math.hypot(rawFx, rawFz) || 1;
      const fx = rawFx / fLen;
      const fz = rawFz / fLen;
      const rightX = -fz;
      const rightZ = fx;
      const centerY = 6.8 + (12.2 * 9) / 32;
      const dist = 19.2 - e * 3.4;
      const pan = (e - 0.5) * 3.2;
      return {
        position: [bx + fx * dist + rightX * pan, centerY - 0.35 + Math.sin(u * Math.PI) * 0.45, bz + fz * dist + rightZ * pan],
        lookAt: [bx, centerY - 0.15, bz],
        fov: 44,
      };
    }

    case "airport_terminal": {
      // Sweeping airside showcase gliding North along Aurora International Airport's tarmac shuttle road,
      // 7-story glass terminals (TERMINAL 1 & TERMINAL 2), 8 left-side jet bridges ("legs"),
      // parked commercial jetliners, 58m ATC tower, and safety cones!
      return {
        position: [-876 + e * 24, 28 - e * 5 + Math.sin(u * Math.PI) * 2.5, 256 - e * 86],
        lookAt: [-802 - e * 4, 13.5 - e * 1.5, 118 - e * 44],
        fov: 50,
      };
    }

    case "airport_overview": {
      // Elevated panoramic overview of the entire Aurora International Airport complex:
      // Runway 18/36, Parallel Taxiway A, concrete apron, barricades, 2x7-story terminals, ATC tower & 11 aircraft!
      return {
        position: [-1075 + e * 130, 148 - e * 34, 345 - e * 65],
        lookAt: [-930 + e * 18, 8, 110 - e * 12],
        fov: 52,
      };
    }

    case "overview_map": {
      // High bird's-eye panoramic island sweep displaying the entire continuous road network,
      // 360-degree outer coastal ring road, sandy beaches, expansion plateaus, and open ocean!
      const x = -180 + e * 340;
      const y = 540 - e * 55;
      const z = 620 - e * 260;
      return {
        position: [x, y, z],
        lookAt: [30, 0, -345 - e * 90],
        fov: 56,
      };
    }

    case "aerial_sweep":
    default: {
      // Grand establishing sweep: clearly reveals the continuous road map, X1 & X2 Statue Crossroads,
      // lush green planted median dividers, footpaths, billboards, traffic signals, expressway viaduct,
      // coastal mountains, sandy beaches, and surrounding ocean under blue sky, sun/moon & clouds!
      const x = -195 + e * 225;
      const y = 74 - e * 22 + Math.sin(u * Math.PI) * 10;
      const z = 120 - e * 175;
      return {
        position: [x, y, z],
        lookAt: [25 + e * 125, 11 + e * 9, -235 - e * 155],
        fov: 48,
      };
    }
  }
}
