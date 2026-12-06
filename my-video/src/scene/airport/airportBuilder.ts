import * as THREE from "three";
import {
  AIRPORT_LAYOUT,
  getAirportAircraftPlacements,
  getAirportSafetyConePositions,
  getAirportShuttleBusPlacements,
  type AirportAircraftSpec,
  type AirportTerminalSpec,
} from "./airportMath";

type RGB = [number, number, number];

// Vertex-color material UV.x codes matching STREET_PROP_FRAGMENT_SHADER (0.15 concrete/matte, 0.45 painted/wood, 0.75 metallic)
const UV_MATTE = 0.15;
const UV_PAINT = 0.45;
const UV_METAL = 0.75;

const GLASS_CURTAIN = 0.20;
const GLASS_CAB = 0.52;

const CONCRETE_WALL: RGB = [0.76, 0.75, 0.72];
const BARRICADE_RED: RGB = [0.84, 0.18, 0.16];
const BARRICADE_WHITE: RGB = [0.94, 0.94, 0.92];
const CONE_ORANGE: RGB = [0.98, 0.38, 0.06];
const TAXI_ASPHALT: RGB = [0.16, 0.17, 0.19];
const TAXI_YELLOW: RGB = [0.96, 0.76, 0.10];
const ROAD_WHITE: RGB = [0.94, 0.95, 0.97];
const TERM_CONCRETE: RGB = [0.86, 0.87, 0.89];
const TERM_DARK_STEEL: RGB = [0.18, 0.22, 0.27];
const TERM_GLASS: RGB = [0.15, 0.40, 0.56];
const ATC_GLASS: RGB = [0.14, 0.46, 0.44];
const BRIDGE_BODY: RGB = [0.82, 0.84, 0.87];
const AIRCRAFT_WHITE: RGB = [0.95, 0.96, 0.98];
const AIRCRAFT_WING: RGB = [0.74, 0.77, 0.82];
const AIRCRAFT_ENGINE: RGB = [0.32, 0.35, 0.40];
const BUS_WHITE: RGB = [0.94, 0.95, 0.97];
const BUS_STRIPE: RGB = [0.10, 0.48, 0.86];

const LIVERY_COLORS: readonly RGB[] = [
  [0.10, 0.32, 0.74], // Aurora Royal Blue
  [0.82, 0.16, 0.22], // Crimson Air
  [0.08, 0.56, 0.54], // Coastal Teal
  [0.90, 0.54, 0.10], // Sunburst Gold
  [0.24, 0.22, 0.52], // Meridian Indigo
];

class AirportGeoAcc {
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
    const pv = (p: [number, number, number], u: [number, number]) => {
      this.pos.push(p[0], p[1], p[2]);
      this.norm.push(n[0], n[1], n[2]);
      this.uv.push(u[0], u[1]);
      if (this.includeColor) {
        this.col.push(rgb[0], rgb[1], rgb[2]);
      }
    };
    pv(a, ua); pv(b, ub); pv(c, uc);
    pv(a, ua); pv(c, uc); pv(d, ud);
  }

  pushBox(
    cx: number,
    bottomY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    rgb: RGB,
    uvX: number,
    yawRad = 0,
  ): void {
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const hw = w * 0.5;
    const hd = d * 0.5;
    const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx * cosY + lz * sinY,
      bottomY + ly,
      cz - lx * sinY + lz * cosY,
    ];
    const nr = (nx: number, ny: number, nz: number): [number, number, number] => [
      nx * cosY + nz * sinY,
      ny,
      -nx * sinY + nz * cosY,
    ];
    const p000 = pt(-hw, 0, -hd), p100 = pt(hw, 0, -hd), p110 = pt(hw, h, -hd), p010 = pt(-hw, h, -hd);
    const p001 = pt(-hw, 0, hd), p101 = pt(hw, 0, hd), p111 = pt(hw, h, hd), p011 = pt(-hw, h, hd);
    const uv0: [number, number] = [uvX, 0.5];
    this.pushQuad(p001, p101, p111, p011, nr(0, 0, 1), uv0, uv0, uv0, uv0, rgb);
    this.pushQuad(p100, p000, p010, p110, nr(0, 0, -1), uv0, uv0, uv0, uv0, rgb);
    this.pushQuad(p101, p100, p110, p111, nr(1, 0, 0), uv0, uv0, uv0, uv0, rgb);
    this.pushQuad(p000, p001, p011, p010, nr(-1, 0, 0), uv0, uv0, uv0, uv0, rgb);
    this.pushQuad(p011, p111, p110, p010, [0, 1, 0], uv0, uv0, uv0, uv0, rgb);
    this.pushQuad(p000, p100, p101, p001, [0, -1, 0], uv0, uv0, uv0, uv0, rgb);
  }

  pushCylinder(
    cx: number,
    bottomY: number,
    cz: number,
    rTop: number,
    rBot: number,
    h: number,
    sides: number,
    rgb: RGB,
    uvX: number,
  ): void {
    const uv0: [number, number] = [uvX, 0.5];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const mid = 0.5 * (a0 + a1);
      const b0: [number, number, number] = [cx + Math.cos(a0) * rBot, bottomY, cz + Math.sin(a0) * rBot];
      const b1: [number, number, number] = [cx + Math.cos(a1) * rBot, bottomY, cz + Math.sin(a1) * rBot];
      const t1: [number, number, number] = [cx + Math.cos(a1) * rTop, bottomY + h, cz + Math.sin(a1) * rTop];
      const t0: [number, number, number] = [cx + Math.cos(a0) * rTop, bottomY + h, cz + Math.sin(a0) * rTop];
      this.pushQuad(b1, b0, t0, t1, [Math.cos(mid), 0, Math.sin(mid)], uv0, uv0, uv0, uv0, rgb);
      if (rTop > 0.01) {
        const tc: [number, number, number] = [cx, bottomY + h, cz];
        this.pushQuad(tc, t1, t0, tc, [0, 1, 0], uv0, uv0, uv0, uv0, rgb);
      }
    }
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

function appendTerminalBuilding(
  propAcc: AirportGeoAcc,
  glassAcc: AirportGeoAcc,
  signAcc: AirportGeoAcc,
  term: AirportTerminalSpec,
  signPanelTop: boolean,
): void {
  const { x, z, width: W, depth: D, height: H, floors } = term;
  // Solid concrete ground plinth + structural core
  propAcc.pushBox(x, 0.14, z, W + 2.4, 1.2, D + 2.4, TERM_CONCRETE, UV_MATTE);
  propAcc.pushBox(x, 1.34, z, W - 0.8, H - 1.34, D - 0.8, [0.22, 0.26, 0.32], UV_METAL);

  // Reflective 7-story architectural glass curtain wall wrapping all 4 sides!
  glassAcc.pushBox(x, 1.5, z, W, H - 2.2, D, TERM_GLASS, GLASS_CURTAIN);

  // Horizontal 7-story brushed aluminum floor spandrel bands & vertical curtain mullions!
  const floorH = (H - 2.0) / floors;
  for (let fl = 0; fl <= floors; fl++) {
    const fy = 1.5 + fl * floorH;
    propAcc.pushBox(x, fy, z, W + 0.55, 0.42, D + 0.55, TERM_CONCRETE, UV_MATTE);
  }
  const ribCount = 12;
  for (let i = 0; i <= ribCount; i++) {
    const rz = z - D * 0.5 + (i / ribCount) * D;
    propAcc.pushBox(x - W * 0.5 - 0.12, 1.5, rz, 0.30, H - 1.8, 0.34, TERM_DARK_STEEL, UV_METAL);
    propAcc.pushBox(x + W * 0.5 + 0.12, 1.5, rz, 0.30, H - 1.8, 0.34, TERM_DARK_STEEL, UV_METAL);
  }

  // Sweeping cantilevered architectural terminal roof wing canopy
  propAcc.pushBox(x - 1.6, H, z, W + 7.2, 1.15, D + 5.0, TERM_CONCRETE, UV_MATTE);
  propAcc.pushBox(x - 1.6, H + 1.15, z, W + 3.2, 0.85, D + 2.0, TERM_DARK_STEEL, UV_METAL);

  // Illuminated rooftop signboard facing airside (-X) & landside (+X)
  const v0 = signPanelTop ? 0.505 : 0.005;
  const v1 = signPanelTop ? 0.995 : 0.495;
  const signW = 28.0;
  const signH = 4.6;
  const signY0 = H + 2.0;
  propAcc.pushBox(x - W * 0.5 - 0.8, signY0 - 0.2, z, 0.65, signH + 0.4, signW + 0.8, TERM_DARK_STEEL, UV_METAL);
  // Airside (-X) sign face
  signAcc.pushQuad(
    [x - W * 0.5 - 1.16, signY0, z - signW * 0.5],
    [x - W * 0.5 - 1.16, signY0, z + signW * 0.5],
    [x - W * 0.5 - 1.16, signY0 + signH, z + signW * 0.5],
    [x - W * 0.5 - 1.16, signY0 + signH, z - signW * 0.5],
    [-1, 0, 0],
    [0.01, v0], [0.99, v0], [0.99, v1], [0.01, v1],
    [1, 1, 1],
  );

  // 4 Articulated Passenger Jet Bridges ("legs") extending off the LEFT (-X airside!) of each terminal!
  for (const gz of term.gateZ) {
    const rotundaX = x - W * 0.5 - 1.8;
    // Cylindrical terminal-side rotunda tower
    propAcc.pushCylinder(rotundaX, 0.14, gz, 2.35, 2.35, 7.4, 10, TERM_DARK_STEEL, UV_METAL);
    // Main telescopic boarding tunnel leg reaching from rotunda (-812) out to aircraft door (-830.5)
    const bridgeLen = 19.2;
    const bridgeMidX = rotundaX - bridgeLen * 0.5 - 0.6;
    propAcc.pushBox(bridgeMidX, 4.35, gz, bridgeLen, 2.55, 2.55, BRIDGE_BODY, UV_METAL);
    // Side glass strips along jet bridge leg!
    glassAcc.pushBox(bridgeMidX, 4.85, gz, bridgeLen - 2.4, 1.35, 2.64, TERM_GLASS, GLASS_CURTAIN);
    // Aircraft docking accordion canopy cab at the tip
    const cabX = rotundaX - bridgeLen - 1.2;
    propAcc.pushBox(cabX, 4.25, gz, 2.4, 2.75, 2.85, TERM_DARK_STEEL, UV_METAL);
    // Steerable twin-column wheeled hydraulic support leg down to the concrete apron
    const legX = cabX + 2.8;
    propAcc.pushBox(legX, 0.75, gz - 0.95, 0.42, 3.7, 0.42, TERM_DARK_STEEL, UV_METAL);
    propAcc.pushBox(legX, 0.75, gz + 0.95, 0.42, 3.7, 0.42, TERM_DARK_STEEL, UV_METAL);
    propAcc.pushBox(legX, 0.18, gz, 1.25, 0.62, 2.45, [0.12, 0.13, 0.15], UV_MATTE);
  }
}

function appendCommercialAircraft(
  propAcc: AirportGeoAcc,
  glassAcc: AirportGeoAcc,
  ac: AirportAircraftSpec,
): void {
  const s = ac.widebody ? 1.18 : 0.96;
  const { x, z } = ac; // Nose points +X!
  const livery = LIVERY_COLORS[ac.liveryIdx % LIVERY_COLORS.length];
  const fusLen = 27.5 * s;
  const fusR = 1.95 * s;
  const fusY = 2.65 * s;

  // Main cylindrical-profile sleek white fuselage + tapered nose cone + tail cone
  propAcc.pushBox(x, fusY, z, fusLen, fusR * 1.9, fusR * 1.85, AIRCRAFT_WHITE, UV_PAINT);
  propAcc.pushBox(x + fusLen * 0.5 + 1.8 * s, fusY + 0.35 * s, z, 3.8 * s, fusR * 1.25, fusR * 1.35, AIRCRAFT_WHITE, UV_PAINT);
  propAcc.pushBox(x - fusLen * 0.5 - 2.2 * s, fusY + 0.65 * s, z, 4.6 * s, fusR * 1.15, fusR * 1.1, AIRCRAFT_WHITE, UV_PAINT);
  // Colored livery belly stripe & cockpit windshield
  propAcc.pushBox(x, fusY + 0.65 * s, z, fusLen * 0.98, 0.42 * s, fusR * 1.90, livery, UV_PAINT);
  glassAcc.pushBox(x + fusLen * 0.5 + 1.4 * s, fusY + 1.05 * s, z, 1.4 * s, 0.52 * s, fusR * 1.28, TERM_GLASS, GLASS_CAB);

  // Swept Left & Right Main Wings + Winglet Tips
  for (const side of [-1, 1] as const) {
    const wingSpan = 13.5 * s;
    propAcc.pushBox(x - 1.2 * s, fusY + 0.4 * s, z + side * (fusR + wingSpan * 0.45), 4.6 * s, 0.42 * s, wingSpan, AIRCRAFT_WING, UV_METAL, side * -0.26);
    propAcc.pushBox(x - 3.6 * s, fusY + 0.72 * s, z + side * (fusR + wingSpan * 0.92), 1.35 * s, 1.85 * s, 0.25 * s, livery, UV_PAINT);
    // Under-wing Turbofan Jet Engine Nacelle
    propAcc.pushBox(x + 0.8 * s, fusY - 0.85 * s, z + side * (fusR + 4.4 * s), 3.4 * s, 1.45 * s, 1.45 * s, AIRCRAFT_ENGINE, UV_METAL);
    propAcc.pushBox(x + 2.4 * s, fusY - 0.72 * s, z + side * (fusR + 4.4 * s), 0.35 * s, 1.20 * s, 1.20 * s, [0.08, 0.09, 0.11], UV_METAL);
    // Horizontal Tail Stabilizer
    propAcc.pushBox(x - fusLen * 0.5 - 2.4 * s, fusY + 1.25 * s, z + side * (3.6 * s), 2.4 * s, 0.28 * s, 5.6 * s, AIRCRAFT_WING, UV_METAL, side * -0.22);
  }
  // Tall Vertical Tail Fin in vibrant airline livery!
  propAcc.pushBox(x - fusLen * 0.5 - 2.0 * s, fusY + 1.55 * s, z, 4.4 * s, 6.4 * s, 0.45 * s, livery, UV_PAINT);

  // Tricycle Landing Gear Struts & Rubber Tires
  propAcc.pushBox(x + fusLen * 0.42, 0.16, z, 0.75 * s, fusY, 0.55 * s, [0.12, 0.13, 0.15], UV_MATTE);
  propAcc.pushBox(x - 1.4 * s, 0.16, z - 2.6 * s, 1.1 * s, fusY, 0.75 * s, [0.12, 0.13, 0.15], UV_MATTE);
  propAcc.pushBox(x - 1.4 * s, 0.16, z + 2.6 * s, 1.1 * s, fusY, 0.75 * s, [0.12, 0.13, 0.15], UV_MATTE);
}

export interface BuiltAirportGeometries {
  runwayGeo: THREE.BufferGeometry;
  apronGeo: THREE.BufferGeometry;
  airportPropsGeo: THREE.BufferGeometry;
  airportGlassGeo: THREE.BufferGeometry;
  airportSignGeo: THREE.BufferGeometry;
  airportGlowGeo: THREE.BufferGeometry;
  stats: {
    terminalCount: number;
    jetBridgeCount: number;
    aircraftCount: number;
    shuttleBusCount: number;
    safetyConeCount: number;
  };
}

/**
 * Builds the entire Aurora International Airport on the Southwest Airport Plateau:
 * - Perimeter concrete barricades & safety striping
 * - Laid-down textured expansion-joint concrete apron
 * - Grooved Runway 18/36 with markings & edge lights
 * - Parallel Taxiway A + 3 connectors + yellow lines + blue taxiway lights
 * - 2-lane airside shuttle bus road + 4 tarmac passenger buses + orange safety cones
 * - 58m sculpted Air Traffic Control (ATC) Tower with 360° green glass cab & radar dome
 * - TWO 7-story reflective-glass Terminals (TERMINAL 1 & TERMINAL 2) with 8 LEFT-side jet bridges ("legs") & 11 parked aircraft!
 */
export function buildAirportGeometries(): BuiltAirportGeometries {
  const runwayAcc = new AirportGeoAcc(false);
  const apronAcc = new AirportGeoAcc(false);
  const propAcc = new AirportGeoAcc(true);
  const glassAcc = new AirportGeoAcc(true);
  const signAcc = new AirportGeoAcc(false);
  const glowAcc = new AirportGeoAcc(true);

  // 1. VAST LAID-DOWN CONCRETE APRON SLAB (expansion-joint textured!)
  const ab = AIRPORT_LAYOUT.apronBounds;
  const apW = ab.maxX - ab.minX;
  const apD = ab.maxZ - ab.minZ;
  apronAcc.pushQuad(
    [ab.minX, ab.y, ab.minZ],
    [ab.minX, ab.y, ab.maxZ],
    [ab.maxX, ab.y, ab.maxZ],
    [ab.maxX, ab.y, ab.minZ],
    [0, 1, 0],
    [0, 0], [0, apD / 28], [apW / 28, apD / 28], [apW / 28, 0],
    [1, 1, 1],
  );

  // 2. GROOVED RUNWAY 18/36 WITH FULL MARKINGS & EDGE / THRESHOLD LIGHTS
  const rw = AIRPORT_LAYOUT.runway;
  runwayAcc.pushQuad(
    [rw.x - rw.width * 0.5, rw.y, rw.zMin],
    [rw.x - rw.width * 0.5, rw.y, rw.zMax],
    [rw.x + rw.width * 0.5, rw.y, rw.zMax],
    [rw.x + rw.width * 0.5, rw.y, rw.zMin],
    [0, 1, 0],
    [0, 1], [0, 0], [1, 0], [1, 1],
    [1, 1, 1],
  );
  // Runway white edge lights + green/red threshold bars!
  for (let z = rw.zMin + 6; z <= rw.zMax - 6; z += 18) {
    glowAcc.pushBox(rw.x - rw.width * 0.5 - 1.2, rw.y + 0.15, z, 0.55, 0.55, 0.55, [1.0, 0.94, 0.78], UV_PAINT);
    glowAcc.pushBox(rw.x + rw.width * 0.5 + 1.2, rw.y + 0.15, z, 0.55, 0.55, 0.55, [1.0, 0.94, 0.78], UV_PAINT);
  }
  for (let gx = -rw.width * 0.42; gx <= rw.width * 0.42; gx += 4.5) {
    glowAcc.pushBox(rw.x + gx, rw.y + 0.12, rw.zMin - 0.8, 0.65, 0.42, 0.65, [0.16, 1.0, 0.42], UV_PAINT);
    glowAcc.pushBox(rw.x + gx, rw.y + 0.12, rw.zMax + 0.8, 0.65, 0.42, 0.65, [1.0, 0.20, 0.16], UV_PAINT);
  }

  // 3. PARALLEL TAXIWAY A + 3 CONNECTORS + YELLOW TAXIWAY CENTERLINES & BLUE EDGE LIGHTS
  const tw = AIRPORT_LAYOUT.taxiwayA;
  propAcc.pushBox(tw.x, tw.y - 0.04, 0.5 * (tw.zMin + tw.zMax), tw.width, 0.06, tw.zMax - tw.zMin, TAXI_ASPHALT, UV_MATTE);
  propAcc.pushBox(tw.x, tw.y + 0.03, 0.5 * (tw.zMin + tw.zMax), 0.48, 0.02, tw.zMax - tw.zMin - 4, TAXI_YELLOW, UV_PAINT);
  for (const cz of tw.connectorZ) {
    // Connector linking Runway 18/36 -> Taxiway A -> West Apron
    propAcc.pushBox(-1010, tw.y - 0.03, cz, 86, 0.05, 14, TAXI_ASPHALT, UV_MATTE);
    propAcc.pushBox(-1010, tw.y + 0.03, cz, 80, 0.02, 0.46, TAXI_YELLOW, UV_PAINT);
    // Double yellow hold-short line before runway
    propAcc.pushBox(-1024, tw.y + 0.035, cz, 1.1, 0.02, 13.0, TAXI_YELLOW, UV_PAINT);
  }
  for (let z = tw.zMin + 6; z <= tw.zMax - 6; z += 18) {
    glowAcc.pushBox(tw.x - tw.width * 0.5 - 0.9, tw.y + 0.12, z, 0.42, 0.48, 0.42, [0.18, 0.54, 1.0], UV_PAINT);
    glowAcc.pushBox(tw.x + tw.width * 0.5 + 0.9, tw.y + 0.12, z, 0.42, 0.48, 0.42, [0.18, 0.54, 1.0], UV_PAINT);
  }

  // Painted yellow aircraft parking lead-in T-lines on concrete apron for all 8 gates + 3 remote stands!
  const aircraft = getAirportAircraftPlacements();
  for (const ac of aircraft) {
    propAcc.pushBox(ac.x - 16, ab.y + 0.03, ac.z, 34, 0.02, 0.42, TAXI_YELLOW, UV_PAINT);
    propAcc.pushBox(ac.x + 12, ab.y + 0.03, ac.z, 0.48, 0.02, 6.2, TAXI_YELLOW, UV_PAINT);
  }

  // 4. DEDICATED 2-LANE AIRSIDE SHUTTLE BUS ROAD + CROSSWALKS + 4 PASSENGER SHUTTLE BUSES!
  const sr = AIRPORT_LAYOUT.shuttleRoad;
  const srLen = sr.zMax - sr.zMin;
  propAcc.pushBox(sr.x, sr.y - 0.04, 0.5 * (sr.zMin + sr.zMax), sr.width, 0.06, srLen, TAXI_ASPHALT, UV_MATTE);
  // White road edge stripes + dashed lane centerlines + crosswalks
  propAcc.pushBox(sr.x - sr.width * 0.46, sr.y + 0.03, 0.5 * (sr.zMin + sr.zMax), 0.24, 0.02, srLen, ROAD_WHITE, UV_PAINT);
  propAcc.pushBox(sr.x + sr.width * 0.46, sr.y + 0.03, 0.5 * (sr.zMin + sr.zMax), 0.24, 0.02, srLen, ROAD_WHITE, UV_PAINT);
  for (let z = sr.zMin + 4; z < sr.zMax - 4; z += 9) {
    propAcc.pushBox(sr.x, sr.y + 0.03, z, 0.22, 0.02, 4.2, ROAD_WHITE, UV_PAINT);
  }
  // Airport East Landside Access Road connecting Terminals/ATC directly out to Coastal Ring Road CR-01!
  propAcc.pushBox(-738, sr.y - 0.03, 110, 96, 0.06, 13.0, TAXI_ASPHALT, UV_MATTE);
  propAcc.pushBox(-738, sr.y + 0.03, 110, 92, 0.02, 0.35, TAXI_YELLOW, UV_PAINT);

  // 4 Detailed 3D Airport Tarmac Shuttle Buses!
  const buses = getAirportShuttleBusPlacements();
  for (const bus of buses) {
    propAcc.pushBox(bus.x, 0.62, bus.z, 2.75, 2.55, 11.4, BUS_WHITE, UV_PAINT, bus.yawRad);
    propAcc.pushBox(bus.x, 1.10, bus.z, 2.82, 0.48, 11.44, BUS_STRIPE, UV_PAINT, bus.yawRad);
    glassAcc.pushBox(bus.x, 1.85, bus.z, 2.84, 0.92, 10.6, TERM_GLASS, GLASS_CAB, bus.yawRad);
    // 4 rubber wheels + roof AC pods
    for (const wz of [-3.4, 3.4]) {
      propAcc.pushBox(bus.x, 0.16, bus.z + wz, 2.86, 0.75, 0.95, [0.10, 0.11, 0.12], UV_MATTE);
    }
    propAcc.pushBox(bus.x, 3.17, bus.z, 1.65, 0.34, 4.4, TERM_CONCRETE, UV_MATTE, bus.yawRad);
  }

  // 5. CONCRETE PERIMETER BARRICADES (RED/WHITE STRIPED JERSEY BARRIERS & SECURITY FENCE POSTS)
  const bb = AIRPORT_LAYOUT.barricadeBounds;
  const addBarricadeRun = (x0: number, z0: number, x1: number, z1: number) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.floor(len / 8.5));
    const yaw = Math.atan2(dx, dz);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const bx = x0 + dx * t;
      const bz = z0 + dz * t;
      // Concrete Jersey barrier base + alternating red/white reflective safety cap
      propAcc.pushBox(bx, 0.12, bz, 1.15, 1.35, 7.8, CONCRETE_WALL, UV_MATTE, yaw);
      propAcc.pushBox(bx, 1.47, bz, 0.85, 0.32, 7.6, i % 2 === 0 ? BARRICADE_RED : BARRICADE_WHITE, UV_PAINT, yaw);
      // Security fence post
      propAcc.pushBox(bx, 1.75, bz, 0.18, 2.2, 0.18, TERM_DARK_STEEL, UV_METAL, yaw);
    }
  };
  addBarricadeRun(bb.minX, bb.minZ, bb.maxX, bb.minZ); // North perimeter
  addBarricadeRun(bb.minX, bb.maxZ, bb.maxX, bb.maxZ); // South perimeter
  addBarricadeRun(bb.minX, bb.minZ, bb.minX, bb.maxZ); // West perimeter (runway side)
  addBarricadeRun(bb.maxX, bb.minZ, bb.maxX, bb.eastGateZMin); // East perimeter North of gate
  addBarricadeRun(bb.maxX, bb.eastGateZMax, bb.maxX, bb.maxZ); // East perimeter South of gate

  // 6. ORANGE TRAFFIC SAFETY CONES ALONG SERVICE LANES & STAND BAYS!
  const cones = getAirportSafetyConePositions();
  for (const [cx, cz] of cones) {
    propAcc.pushBox(cx, 0.15, cz, 0.62, 0.09, 0.62, [0.12, 0.13, 0.14], UV_MATTE);
    propAcc.pushCylinder(cx, 0.24, cz, 0.08, 0.26, 0.85, 6, CONE_ORANGE, UV_PAINT);
    propAcc.pushCylinder(cx, 0.62, cz, 0.15, 0.18, 0.18, 6, BARRICADE_WHITE, UV_PAINT);
  }

  // 7. SCULPTED 58M AIR TRAFFIC CONTROL (ATC) TOWER BETWEEN TERMINAL 1 & TERMINAL 2!
  const atc = AIRPORT_LAYOUT.atcTower;
  propAcc.pushCylinder(atc.x, 0.14, atc.z, 7.8, 9.2, 5.2, 10, TERM_CONCRETE, UV_MATTE); // Base operations podium
  propAcc.pushCylinder(atc.x, 5.34, atc.z, 3.8, 5.4, atc.shaftHeight - 5.2, 10, TERM_CONCRETE, UV_MATTE); // Tapered shaft
  propAcc.pushCylinder(atc.x, atc.shaftHeight - 1.5, atc.z, 7.6, 4.2, 3.2, 10, TERM_DARK_STEEL, UV_METAL); // Observation collar
  // Flared 360° Emerald-Tinted Angled Control Cab Glass!
  glassAcc.pushCylinder(atc.x, atc.shaftHeight + 1.7, atc.z, 9.2, 7.4, atc.cabHeight, 10, ATC_GLASS, GLASS_CAB);
  // Overhanging Cab Roof Deck + Geodesic White Radar Dome + Tall Red/White Antenna Mast + Red Aviation Beacons
  const roofY = atc.shaftHeight + 1.7 + atc.cabHeight;
  propAcc.pushCylinder(atc.x, roofY, atc.z, 9.8, 9.2, 1.35, 10, TERM_CONCRETE, UV_MATTE);
  propAcc.pushCylinder(atc.x + 2.2, roofY + 1.35, atc.z, 1.4, 2.2, 2.6, 10, BARRICADE_WHITE, UV_PAINT);
  propAcc.pushCylinder(atc.x - 1.8, roofY + 1.35, atc.z, 0.16, 0.34, 6.2, 6, BARRICADE_RED, UV_METAL);
  glowAcc.pushBox(atc.x - 1.8, roofY + 7.55, atc.z, 0.95, 0.95, 0.95, [1.0, 0.12, 0.10], UV_PAINT);
  glowAcc.pushBox(atc.x + 2.2, roofY + 4.1, atc.z, 0.85, 0.85, 0.85, [0.22, 1.0, 0.65], UV_PAINT);

  // 8. TWO 7-STORY GLASS TERMINALS + 8 LEFT-SIDE JET BRIDGES ("LEGS") + 11 PARKED AIRCRAFT!
  appendTerminalBuilding(propAcc, glassAcc, signAcc, AIRPORT_LAYOUT.terminals[0], true);
  appendTerminalBuilding(propAcc, glassAcc, signAcc, AIRPORT_LAYOUT.terminals[1], false);

  for (const ac of aircraft) {
    appendCommercialAircraft(propAcc, glassAcc, ac);
  }

  return {
    runwayGeo: runwayAcc.toBufferGeometry(),
    apronGeo: apronAcc.toBufferGeometry(),
    airportPropsGeo: propAcc.toBufferGeometry(),
    airportGlassGeo: glassAcc.toBufferGeometry(),
    airportSignGeo: signAcc.toBufferGeometry(),
    airportGlowGeo: glowAcc.toBufferGeometry(),
    stats: {
      terminalCount: AIRPORT_LAYOUT.terminals.length,
      jetBridgeCount: AIRPORT_LAYOUT.terminals.reduce((s, t) => s + t.gateZ.length, 0),
      aircraftCount: aircraft.length,
      shuttleBusCount: buses.length,
      safetyConeCount: cones.length,
    },
  };
}
