export interface AirportTerminalSpec {
  id: "TERMINAL_1" | "TERMINAL_2";
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  floors: number;
  gateZ: readonly number[];
}

export interface AirportAircraftSpec {
  id: string;
  x: number;
  z: number;
  yawRad: number;
  widebody: boolean;
  hasJetBridge: boolean;
  liveryIdx: number;
}

export interface AirportShuttleBusSpec {
  id: string;
  x: number;
  z: number;
  yawRad: number;
}

/**
 * Deterministic spatial plan for Aurora International Airport on the reserved Southwest Airport Plateau
 * (`RESERVED_EXPANSION_ZONES[0]` centered at (-980, 140), radiusX=355, radiusZ=285).
 * Every structure stays strictly clear of all city buildings, primary roads, and the sandy beach shoreline!
 */
export const AIRPORT_LAYOUT = {
  centerX: -936,
  centerZ: 110,
  barricadeBounds: {
    minX: -1112,
    maxX: -760,
    minZ: -58,
    maxZ: 278,
    eastGateZMin: 98,
    eastGateZMax: 122,
  },
  apronBounds: {
    minX: -1096,
    maxX: -772,
    minZ: -48,
    maxZ: 268,
    y: 0.14,
  },
  runway: {
    x: -1052,
    zMin: -42,
    zMax: 262,
    width: 38,
    y: 0.175,
    northLabel: "18",
    southLabel: "36",
  },
  taxiwayA: {
    x: -990,
    zMin: -28,
    zMax: 248,
    width: 16,
    y: 0.168,
    connectorZ: [-18, 110, 238] as readonly number[],
  },
  shuttleRoad: {
    x: -882,
    zMin: -34,
    zMax: 254,
    width: 9.2,
    y: 0.168,
  },
  atcTower: {
    x: -796,
    z: 110,
    shaftHeight: 45,
    cabHeight: 6.5,
    totalHeight: 58,
  },
  terminals: [
    {
      id: "TERMINAL_1",
      label: "TERMINAL 1",
      x: -796,
      z: 22,
      width: 28,
      depth: 96,
      height: 26.6,
      floors: 7,
      gateZ: [-12, 11, 34, 57],
    },
    {
      id: "TERMINAL_2",
      label: "TERMINAL 2",
      x: -796,
      z: 198,
      width: 28,
      depth: 96,
      height: 26.6,
      floors: 7,
      gateZ: [163, 186, 209, 232],
    },
  ] as readonly AirportTerminalSpec[],
} as const;

export function getAirportAircraftPlacements(): AirportAircraftSpec[] {
  const list: AirportAircraftSpec[] = [];
  let idx = 0;
  // 8 commercial jets docked right onto the 8 left-side terminal jet bridges ("legs")
  for (const term of AIRPORT_LAYOUT.terminals) {
    for (const gz of term.gateZ) {
      list.push({
        id: `AC-GATE-${idx + 1}`,
        x: -844,
        z: gz,
        yawRad: Math.PI * 0.5, // Nose pointing +X directly into the jet bridge!
        widebody: idx % 3 === 0,
        hasJetBridge: true,
        liveryIdx: idx % 5,
      });
      idx++;
    }
  }
  // 3 large remote widebody airliners parked on the west concrete apron (served by airport shuttle buses!)
  const remoteZ = [26, 110, 194];
  for (let r = 0; r < remoteZ.length; r++) {
    list.push({
      id: `AC-REMOTE-${r + 1}`,
      x: -932,
      z: remoteZ[r],
      yawRad: Math.PI * 0.5,
      widebody: true,
      hasJetBridge: false,
      liveryIdx: (r + 2) % 5,
    });
  }
  return list;
}

export function getAirportShuttleBusPlacements(): AirportShuttleBusSpec[] {
  const rx = AIRPORT_LAYOUT.shuttleRoad.x;
  return [
    { id: "BUS-01", x: rx - 2.1, z: 24, yawRad: 0 },
    { id: "BUS-02", x: rx + 2.1, z: 96, yawRad: Math.PI },
    { id: "BUS-03", x: rx - 2.1, z: 162, yawRad: 0 },
    { id: "BUS-04", x: rx + 2.1, z: 218, yawRad: Math.PI },
  ];
}

export function getAirportSafetyConePositions(): [number, number][] {
  const cones: [number, number][] = [];
  const rx = AIRPORT_LAYOUT.shuttleRoad.x;
  // Crisp orange safety cones framing the shuttle bus road shoulders & active jet-bridge stand clearances
  for (let z = -26; z <= 248; z += 14) {
    cones.push([rx - 5.4, z]);
    cones.push([rx + 5.4, z]);
  }
  for (const term of AIRPORT_LAYOUT.terminals) {
    for (const gz of term.gateZ) {
      cones.push([-858, gz - 10.5]);
      cones.push([-858, gz + 10.5]);
      cones.push([-826, gz - 10.5]);
    }
  }
  return cones;
}
