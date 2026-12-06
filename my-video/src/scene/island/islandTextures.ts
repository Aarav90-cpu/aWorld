import * as THREE from "three";
import { staticFile } from "remotion";

export type BillboardTheme =
  | "island_resort"
  | "luxury_auto"
  | "tech_future"
  | "coffee_roast"
  | "sports_energy"
  | "custom";

export const SMART_BILLBOARD_IMAGE_PATH = "assets/aistudio/image_9e7b8b18.png";

export interface BillboardConfig {
  id: string;
  brand: string;
  headline: string;
  subheadline: string;
  accentColor: string;
  theme: BillboardTheme;
  brightness: number;
  imageSrc?: string;
}

const makeSmartPhotoBillboard = (id: string, brightness = 1.12): BillboardConfig => ({
  id,
  brand: "SMART ACHIEVER'S EDUCATORS",
  headline: "LEARN SMARTER, ACHIEVE BIGGER!",
  subheadline: "EXPERT FACULTY • PROVEN RESULTS • JOIN SMART TODAY",
  accentColor: "#2563eb",
  theme: "custom",
  brightness,
  imageSrc: SMART_BILLBOARD_IMAGE_PATH,
});

/**
 * 24 Controllable Island Billboards (BB-01 .. BB-24):
 * - EXACTLY 10 prominent billboards display the attached SMART Achiever's Educators photo!
 * - 14 billboards display rich custom island commercial ad campaigns!
 */
export const DEFAULT_BILLBOARDS: BillboardConfig[] = [
  // BB-01 (Photo #1 - Crescent Central Ave Hero)
  makeSmartPhotoBillboard("BB-01", 1.15),
  // BB-02 (Photo #2 - Aurora Grand Expressway Viaduct Right Hero)
  makeSmartPhotoBillboard("BB-02", 1.18),
  // BB-03
  {
    id: "BB-03",
    brand: "SOLARIS BAY RESORT",
    headline: "OCEANFRONT LIVING",
    subheadline: "PRIVATE BEACH VILLAS • EXIT 2 SOUTH BAY",
    accentColor: "#00d4c8",
    theme: "island_resort",
    brightness: 1.15,
  },
  // BB-04 (Photo #3 - Southbay Collector Hero)
  makeSmartPhotoBillboard("BB-04", 1.14),
  // BB-05
  {
    id: "BB-05",
    brand: "VELOCE GT-9",
    headline: "PURE ELECTRIC VELOCITY",
    subheadline: "0–100 IN 1.9S • AURORA FLAGSHIP SHOWROOM",
    accentColor: "#ff5a1f",
    theme: "luxury_auto",
    brightness: 1.2,
  },
  // BB-06 (Photo #4 - Aurora Expressway South Approach)
  makeSmartPhotoBillboard("BB-06", 1.15),
  // BB-07
  {
    id: "BB-07",
    brand: "AETHER CLOUD OS",
    headline: "BUILD TOMORROW TODAY",
    subheadline: "NEXT-GEN SPATIAL COMPUTING • DOWNTOWN",
    accentColor: "#4f8cff",
    theme: "tech_future",
    brightness: 1.2,
  },
  // BB-08 (Photo #5 - Aurora Viaduct Northbound Left Flank)
  makeSmartPhotoBillboard("BB-08", 1.16),
  // BB-09
  {
    id: "BB-09",
    brand: "ROAST & TIDE",
    headline: "FRESH ISLAND ESPRESSO",
    subheadline: "ARTISAN COLD BREW • CRESCENT PROMENADE",
    accentColor: "#f5b041",
    theme: "coffee_roast",
    brightness: 1.12,
  },
  // BB-10 (Photo #6 - Westbend Parkway North)
  makeSmartPhotoBillboard("BB-10", 1.14),
  // BB-11
  {
    id: "BB-11",
    brand: "GALLERIA MEGA MALL",
    headline: "300+ LUXURY STORES",
    subheadline: "DINING • IMAX • FREE EXPRESS PARKING",
    accentColor: "#e11d48",
    theme: "custom",
    brightness: 1.16,
  },
  // BB-12 (Photo #7 - Meridian Blvd Uptown/Downtown)
  makeSmartPhotoBillboard("BB-12", 1.15),
  // BB-13
  {
    id: "BB-13",
    brand: "APEX HYDRATION",
    headline: "FUEL YOUR PEAK",
    subheadline: "OFFICIAL PARTNER • ISLAND STADIUM BAY",
    accentColor: "#10b981",
    theme: "sports_energy",
    brightness: 1.18,
  },
  // BB-14
  {
    id: "BB-14",
    brand: "AURORA AIRWAYS",
    headline: "FLY DIRECT WORLDWIDE",
    subheadline: "NEW TERMINAL OPENING • SOUTHWEST COAST",
    accentColor: "#38bdf8",
    theme: "tech_future",
    brightness: 1.15,
  },
  // BB-15 (Photo #8 - Harborview East Ring)
  makeSmartPhotoBillboard("BB-15", 1.15),
  // BB-16
  {
    id: "BB-16",
    brand: "CRESTVIEW RESIDENCES",
    headline: "SKYLINE PENTHOUSES",
    subheadline: "GATED UPTOWN PARKS • BOOK A PRIVATE TOUR",
    accentColor: "#f59e0b",
    theme: "island_resort",
    brightness: 1.12,
  },
  // BB-17
  {
    id: "BB-17",
    brand: "METRO FIBER 10G",
    headline: "ZERO-LATENCY ISLAND",
    subheadline: "10 GIGABIT SYMMETRIC • EVERY HOME & OFFICE",
    accentColor: "#818cf8",
    theme: "tech_future",
    brightness: 1.18,
  },
  // BB-18 (Photo #9 - North Expressway EX-03)
  makeSmartPhotoBillboard("BB-18", 1.16),
  // BB-19
  {
    id: "BB-19",
    brand: "HORIZON EV MOTORS",
    headline: "SILENT GRAND TOURER",
    subheadline: "800 KM RANGE • TEST DRIVE AT EAST PLAZA",
    accentColor: "#fb7185",
    theme: "luxury_auto",
    brightness: 1.18,
  },
  // BB-20
  {
    id: "BB-20",
    brand: "AZURE YACHT CLUB",
    headline: "SAIL SOLARIS BAY",
    subheadline: "CHARTERS & MARINA BERTHS • SOUTH COAST",
    accentColor: "#14b8a6",
    theme: "island_resort",
    brightness: 1.14,
  },
  // BB-21 (Photo #10 - West Orbital Expressway EX-05)
  makeSmartPhotoBillboard("BB-21", 1.16),
  // BB-22
  {
    id: "BB-22",
    brand: "NOVA CINEMA IMAX",
    headline: "EXPERIENCE IT BIGGER",
    subheadline: "LASER 4K DOLBY ATMOS • GALLERIA ATRIUM",
    accentColor: "#f97316",
    theme: "luxury_auto",
    brightness: 1.16,
  },
  // BB-23
  {
    id: "BB-23",
    brand: "ISLAND MEDICAL CENTER",
    headline: "24/7 CARE EXCELLENCE",
    subheadline: "UPTOWN HEALTH CAMPUS • EXIT 3 NORTH",
    accentColor: "#22c55e",
    theme: "sports_energy",
    brightness: 1.12,
  },
  // BB-24
  {
    id: "BB-24",
    brand: "GOLDEN BEAN ROASTERY",
    headline: "ISLAND MORNING RITUAL",
    subheadline: "SMALL-BATCH ARABICA • OPEN FROM 6 AM",
    accentColor: "#eab308",
    theme: "coffee_roast",
    brightness: 1.12,
  },
];

function createFallback(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x1024 Alpha-Cutout Pinnate Coconut Palm Frond Texture:
 * - Central arched woody golden-green rachis spine (`u = 0.5`, `v = 0` base -> `v = 1` tip)
 * - 34 pairs of slender tapering serrated tropical palm leaflets fanning out symmetrically!
 */
export function createCoconutPalmFrondTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallback(48, 128, 42, 255);
  }
  const w = 512;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallback(48, 128, 42, 255);

  ctx.clearRect(0, 0, w, h);

  // Note: Canvas y=h maps to UV v=0 (frond base), y=0 maps to UV v=1 (frond tip)
  // Central tapered golden-olive rachis stem
  for (let i = 0; i < 64; i++) {
    const t0 = i / 64;
    const t1 = (i + 1) / 64;
    const y0 = h * (1 - t0);
    const y1 = h * (1 - t1);
    ctx.strokeStyle = t0 < 0.25 ? "#8b8d38" : "#6c9332";
    ctx.lineWidth = Math.max(2.5, (1.0 - t0 * 0.85) * 16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y0);
    ctx.lineTo(w * 0.5, y1);
    ctx.stroke();
  }

  // 34 pairs of sleek arching feather leaflets along both sides of the rachis!
  const pairs = 34;
  for (let i = 1; i <= pairs; i++) {
    const f = i / (pairs + 1); // 0.03 .. 0.97 along frond length
    const baseY = h * (1.0 - (0.06 + f * 0.91));
    // Natural frond envelope: short near base, widest at mid-frond, graceful pointed tip
    const envelope = Math.sin(Math.pow(f, 0.78) * Math.PI);
    const bladeLen = (52 + envelope * 195) * (0.92 + 0.16 * Math.sin(i * 2.7));
    const bladeW = 10.5 + envelope * 6.5;

    for (const side of [-1, 1] as const) {
      const sweepUp = -0.32 - f * 0.62 + Math.sin(i * 1.9 + side) * 0.05;
      const tipX = w * 0.5 + side * bladeLen * Math.cos(sweepUp);
      const tipY = baseY + bladeLen * Math.sin(sweepUp);
      const ctrlX = w * 0.5 + side * bladeLen * 0.54;
      const ctrlY = baseY + bladeLen * Math.sin(sweepUp) * 0.28 - 10;

      const grad = ctx.createLinearGradient(w * 0.5, baseY, tipX, tipY);
      const tipSun = Math.round(f * 26);
      grad.addColorStop(0.0, `rgb(${44 + tipSun}, ${106 + tipSun}, 32)`);
      grad.addColorStop(0.55, `rgb(${56 + tipSun}, ${134 + tipSun}, 38)`);
      grad.addColorStop(1.0, `rgb(${84 + tipSun}, ${156 + tipSun}, 46)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, baseY - bladeW * 0.36);
      ctx.quadraticCurveTo(ctrlX, ctrlY - bladeW * 0.55, tipX, tipY);
      ctx.quadraticCurveTo(ctrlX, ctrlY + bladeW * 0.42, w * 0.5, baseY + bladeW * 0.36);
      ctx.closePath();
      ctx.fill();

      // Subtle central leaflet midvein highlight
      ctx.strokeStyle = "rgba(182, 218, 92, 0.42)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, baseY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 3-Panel Vertical Atlas of Retro-Reflective MUTCD Highway Overhead Directional Gantry Signboards!
 * Each panel (1024x341) displays authentic route shields, island destination names, lane-aligned arrows & km distances!
 * Panel 0 (top, v = 2/3..1):    EX-02 / EX-01 Aurora Viaduct & Downtown CBD
 * Panel 1 (mid, v = 1/3..2/3):  EX-03 North Valley Orbital & Serpentine Tunnel
 * Panel 2 (bot, v = 0..1/3):    EX-05 / EX-06 West Orbital, Airport Zone & Galleria Mall
 */
export function createHighwayDirectionSignTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallback(14, 98, 56, 255);
  }
  const w = 1024;
  const h = 1024;
  const panelH = h / 3;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallback(14, 98, 56, 255);

  const drawRouteBadge = (cx: number, cy: number, code: string, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - 58, cy - 21, 116, 42, 10);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(code, cx, cy + 1);
  };

  const drawArrow = (cx: number, cy: number, angleRad: number, scale = 0.92) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(26, -2);
    ctx.lineTo(10, -2);
    ctx.lineTo(10, 30);
    ctx.lineTo(-10, 30);
    ctx.lineTo(-10, -2);
    ctx.lineTo(-26, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  interface GantryBay {
    badge: string;
    badgeColor: string;
    title: string;
    subtitle: string;
    distance: string;
    arrows: number[]; // angles in rad
  }

  const panels: [GantryBay, GantryBay, GantryBay][] = [
    [
      {
        badge: "EXIT 1W",
        badgeColor: "#d97706",
        title: "WESTBEND",
        subtitle: "BEACH • AIRPORT",
        distance: "1.2 km",
        arrows: [-0.58],
      },
      {
        badge: "EX-02",
        badgeColor: "#1d4ed8",
        title: "AURORA VIADUCT",
        subtitle: "DOWNTOWN CBD",
        distance: "0.8 km",
        arrows: [0, 0],
      },
      {
        badge: "EXIT 2E",
        badgeColor: "#d97706",
        title: "EAST PLAZA",
        subtitle: "TUNNEL • STADIUM",
        distance: "1.5 km",
        arrows: [0.58],
      },
    ],
    [
      {
        badge: "AV-03",
        badgeColor: "#0f766e",
        title: "UPTOWN HEIGHTS",
        subtitle: "CENTRAL PARK",
        distance: "0.9 km",
        arrows: [-0.55],
      },
      {
        badge: "EX-03",
        badgeColor: "#1d4ed8",
        title: "NORTH ORBITAL",
        subtitle: "VALLEY LOOP",
        distance: "1.4 km",
        arrows: [0, 0],
      },
      {
        badge: "MT-01",
        badgeColor: "#b45309",
        title: "SERPENTINE TUNNEL",
        subtitle: "EAST BAY",
        distance: "1.8 km",
        arrows: [0.55],
      },
    ],
    [
      {
        badge: "EXIT 4W",
        badgeColor: "#d97706",
        title: "AIRPORT ZONE",
        subtitle: "SOUTH TERMINAL",
        distance: "1.6 km",
        arrows: [-0.58],
      },
      {
        badge: "EX-05",
        badgeColor: "#1d4ed8",
        title: "WEST ORBITAL",
        subtitle: "SOLARIS BAY",
        distance: "1.1 km",
        arrows: [0, 0],
      },
      {
        badge: "AV-01",
        badgeColor: "#15803d",
        title: "GALLERIA MALL",
        subtitle: "DOWNTOWN CORE",
        distance: "2.4 km",
        arrows: [0.58],
      },
    ],
  ];

  for (let pIdx = 0; pIdx < 3; pIdx++) {
    const y0 = pIdx * panelH;
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + panelH);
    bg.addColorStop(0, "#0b6e41");
    bg.addColorStop(1, "#074f2f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, y0, w, panelH);

    // Double-inset crisp white retro-reflective outer border
    ctx.strokeStyle = "#f4f8f5";
    ctx.lineWidth = 9;
    ctx.strokeRect(12, y0 + 12, w - 24, panelH - 24);

    // Bay dividers
    ctx.strokeStyle = "rgba(244, 248, 245, 0.85)";
    ctx.lineWidth = 5;
    for (const bx of [338, 686]) {
      ctx.beginPath();
      ctx.moveTo(bx, y0 + 18);
      ctx.lineTo(bx, y0 + panelH - 18);
      ctx.stroke();
    }

    const centers = [174, 512, 850];
    const bays = panels[pIdx];
    for (let b = 0; b < 3; b++) {
      const bay = bays[b];
      const cx = centers[b];
      drawRouteBadge(cx - 56, y0 + 58, bay.badge, bay.badgeColor);

      // Right-aligned distance badge next to route shield (crisp MUTCD legibility!)
      ctx.fillStyle = "#fef08a";
      ctx.font = "900 28px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(bay.distance, cx + 14, y0 + 59);

      ctx.fillStyle = "#ffffff";
      ctx.font = "900 31px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(bay.title, cx, y0 + 126, 306);

      ctx.font = "700 23px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#d9f7e8";
      ctx.fillText(bay.subtitle, cx, y0 + 168, 306);

      if (bay.arrows.length === 2) {
        drawArrow(cx - 56, y0 + 250, bay.arrows[0], 0.92);
        drawArrow(cx + 56, y0 + 250, bay.arrows[1], 0.92);
      } else {
        drawArrow(cx, y0 + 250, bay.arrows[0], 0.96);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 2x2 Atlas of MUTCD Roadside Destination, Direction & Distance Highway Signboards!
 * - Quadrant 0 (TL, u=0..0.5, v=0.5..1):   Emerald-Green Expressway Guide (Downtown / Beach / Airport / Mall)
 * - Quadrant 1 (TR, u=0.5..1, v=0.5..1):   Emerald-Green Mountain Tunnel & East Stadium Bay Guide
 * - Quadrant 2 (BL, u=0..0.5, v=0..0.5):   Emerald-Green City Avenue & Uptown Parks Guide
 * - Quadrant 3 (BR, u=0.5..1, v=0..0.5):   Highway Blue Motorist Services & Galleria Mall Guide
 */
export function createRoadsideDistanceSignAtlasTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallback(14, 98, 56, 255);
  }
  const size = 1024;
  const qSize = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallback(14, 98, 56, 255);

  const drawMiniArrow = (cx: number, cy: number, angleRad: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(15, -1);
    ctx.lineTo(6, -1);
    ctx.lineTo(6, 17);
    ctx.lineTo(-6, 17);
    ctx.lineTo(-6, -1);
    ctx.lineTo(-15, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  interface SignRow {
    arrowRad: number; // 0 = up, -PI/2 = left, PI/2 = right, +/-0.65 = diagonal
    label: string;
    dist: string;
    icon?: string;
  }

  interface QuadSpec {
    qx: number;
    qy: number;
    header: string;
    isServiceBlue: boolean;
    rows: SignRow[];
  }

  const quads: QuadSpec[] = [
    {
      qx: 0,
      qy: 0,
      header: "EX-01  •  AURORA EXPRESSWAY",
      isServiceBlue: false,
      rows: [
        { arrowRad: 0, label: "DOWNTOWN CBD", dist: "1.2 km" },
        { arrowRad: -0.62, label: "SOLARIS BEACH", dist: "1.8 km" },
        { arrowRad: -Math.PI * 0.5, label: "AIRPORT ZONE", dist: "2.6 km" },
        { arrowRad: 0.62, label: "GALLERIA MALL", dist: "0.7 km" },
      ],
    },
    {
      qx: qSize,
      qy: 0,
      header: "MT-01  •  TUNNEL & EAST BAY",
      isServiceBlue: false,
      rows: [
        { arrowRad: 0, label: "SERPENTINE TUNNEL", dist: "1.5 km" },
        { arrowRad: 0.62, label: "EAST PLAZA", dist: "0.9 km" },
        { arrowRad: Math.PI * 0.5, label: "STADIUM BAY", dist: "2.9 km" },
        { arrowRad: -0.62, label: "UPTOWN PARK", dist: "1.1 km" },
      ],
    },
    {
      qx: 0,
      qy: qSize,
      header: "AV-01  •  METROPOLITAN AVE",
      isServiceBlue: false,
      rows: [
        { arrowRad: 0, label: "UPTOWN HEIGHTS", dist: "1.4 km" },
        { arrowRad: -Math.PI * 0.5, label: "WESTBEND PARK", dist: "0.8 km" },
        { arrowRad: Math.PI * 0.5, label: "DOWNTOWN CORE", dist: "0.6 km" },
        { arrowRad: 0.62, label: "NORTH ORBITAL", dist: "2.1 km" },
      ],
    },
    {
      qx: qSize,
      qy: qSize,
      header: "SERVICES  •  NEXT EXIT",
      isServiceBlue: true,
      rows: [
        { arrowRad: 0.62, label: "GALLERIA MALL", dist: "400 m", icon: "P" },
        { arrowRad: 0, label: "ISLAND MEDICAL", dist: "1.1 km", icon: "H" },
        { arrowRad: Math.PI * 0.5, label: "EXPRESS FUEL", dist: "650 m", icon: "F" },
        { arrowRad: -0.62, label: "SOLARIS BEACH", dist: "1.4 km", icon: "B" },
      ],
    },
  ];

  for (const q of quads) {
    const bg = ctx.createLinearGradient(q.qx, q.qy, q.qx, q.qy + qSize);
    if (q.isServiceBlue) {
      bg.addColorStop(0, "#104c9c");
      bg.addColorStop(1, "#08326d");
    } else {
      bg.addColorStop(0, "#0b6f42");
      bg.addColorStop(1, "#064b2c");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(q.qx, q.qy, qSize, qSize);

    // Retro-reflective white outer frame
    ctx.strokeStyle = "#f4f8f5";
    ctx.lineWidth = 10;
    ctx.strokeRect(q.qx + 14, q.qy + 14, qSize - 28, qSize - 28);

    // Top route header ribbon
    ctx.fillStyle = q.isServiceBlue ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.22)";
    ctx.fillRect(q.qx + 22, q.qy + 22, qSize - 44, 68);
    ctx.strokeStyle = "rgba(244, 248, 245, 0.85)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(q.qx + 20, q.qy + 92);
    ctx.lineTo(q.qx + qSize - 20, q.qy + 92);
    ctx.stroke();

    ctx.fillStyle = "#fef08a";
    ctx.font = "900 24px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(q.header, q.qx + qSize * 0.5, q.qy + 57, qSize - 64);

    // 4 stacked MUTCD destination rows with left directional arrow, uppercase location & right-aligned distance!
    for (let i = 0; i < q.rows.length; i++) {
      const row = q.rows[i];
      const ry = q.qy + 144 + i * 92;

      if (i > 0) {
        ctx.strokeStyle = "rgba(244, 248, 245, 0.25)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(q.qx + 32, ry - 46);
        ctx.lineTo(q.qx + qSize - 32, ry - 46);
        ctx.stroke();
      }

      if (row.icon) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(q.qx + 36, ry - 20, 40, 40, 8);
        ctx.fill();
        ctx.fillStyle = "#08326d";
        ctx.font = "900 26px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(row.icon, q.qx + 56, ry + 1);
      } else {
        drawMiniArrow(q.qx + 56, ry, row.arrowRad);
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 27px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(row.label, q.qx + 92, ry + 1, 258);

      ctx.fillStyle = "#fef08a";
      ctx.font = "900 27px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(row.dist, q.qx + qSize - 36, ry + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const billboardImageCache = new Map<string, Promise<HTMLImageElement | null>>();

function buildBillboardImageCandidates(rawPath: string): string[] {
  if (/^(https?:|data:|blob:)/i.test(rawPath)) {
    return [rawPath];
  }
  const clean = rawPath.replace(/^\/+/, "");
  const candidates: string[] = [];
  const pushUnique = (u: string) => {
    if (u && !candidates.includes(u)) candidates.push(u);
  };

  // 1. Primary: Remotion's official staticFile() (resolves window.remotion_staticBase in Studio & bundle!)
  try {
    pushUnique(staticFile(clean));
  } catch {
    // ignore outside Remotion runtime
  }

  // 2. Explicit window.remotion_staticBase fallback
  if (typeof window !== "undefined") {
    const win = window as unknown as { remotion_staticBase?: string };
    if (typeof win.remotion_staticBase === "string" && win.remotion_staticBase.length > 0) {
      pushUnique(`${win.remotion_staticBase.replace(/\/+$/, "")}/${clean}`);
    }
  }

  // 3. Standard public/root fallbacks
  pushUnique(`/public/${clean}`);
  pushUnique(`/${clean}`);
  return candidates;
}

function loadCachedBillboardImage(rawPath: string): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || typeof Image === "undefined") {
    return Promise.resolve(null);
  }
  const existing = billboardImageCache.get(rawPath);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const candidates = buildBillboardImageCandidates(rawPath);
    let idx = 0;

    const tryNext = () => {
      if (idx >= candidates.length) {
        resolve(null);
        return;
      }
      const url = candidates[idx++];
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          tryNext();
        }
      };
      img.onerror = () => tryNext();
      img.src = url;
    };

    tryNext();
  });

  billboardImageCache.set(rawPath, promise);
  return promise;
}

/**
 * Dynamic 1024x576 Controllable Commercial Billboard Texture Generator!
 * Renders agency-grade highway/city billboard artwork AND edge-to-edge custom photo billboards
 * (such as the 10 SMART Achiever's Educators boards) directly from user-editable Remotion props.
 */
export function createBillboardTexture(
  config: BillboardConfig,
  maxAnisotropy = 16,
  onImageReady?: () => void,
): THREE.Texture {
  if (typeof document === "undefined") {
    onImageReady?.();
    return createFallback(24, 34, 52, 255);
  }
  const w = 1024;
  const h = 576;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    onImageReady?.();
    return createFallback(24, 34, 52, 255);
  }

  const accent = config.accentColor || "#00d4c8";

  // 1. Rich bespoke thematic background art
  const bg = ctx.createLinearGradient(0, 0, w, h);
  switch (config.theme) {
    case "island_resort":
      bg.addColorStop(0, "#052f46");
      bg.addColorStop(0.55, "#0b5c73");
      bg.addColorStop(1, "#0d8c8a");
      break;
    case "luxury_auto":
      bg.addColorStop(0, "#090b12");
      bg.addColorStop(0.55, "#191c28");
      bg.addColorStop(1, "#2a1216");
      break;
    case "tech_future":
      bg.addColorStop(0, "#070e26");
      bg.addColorStop(0.5, "#112456");
      bg.addColorStop(1, "#1e1b4b");
      break;
    case "coffee_roast":
      bg.addColorStop(0, "#1c110a");
      bg.addColorStop(0.55, "#3a2112");
      bg.addColorStop(1, "#5c3317");
      break;
    case "sports_energy":
      bg.addColorStop(0, "#061b14");
      bg.addColorStop(0.5, "#0b3d28");
      bg.addColorStop(1, "#132642");
      break;
    default:
      bg.addColorStop(0, "#0f172a");
      bg.addColorStop(1, "#1e293b");
      break;
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 2. Stylized geometric editorial graphic motif on right flank
  ctx.save();
  const glow = ctx.createRadialGradient(w * 0.82, h * 0.45, 20, w * 0.82, h * 0.45, 360);
  glow.addColorStop(0, accent);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Dynamic diagonal speed ribbons / coastal arcs
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(w * 0.88, h * 0.52, 110 + i * 54, Math.PI * 0.65, Math.PI * 1.48);
    ctx.stroke();
  }
  ctx.restore();

  // Accent vertical brand bar on left
  ctx.fillStyle = accent;
  ctx.fillRect(46, 62, 14, h - 124);

  // Brand tag pill
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.beginPath();
  ctx.roundRect(84, 66, Math.min(540, config.brand.length * 22 + 54), 48, 8);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = "900 26px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(config.brand.toUpperCase(), 106, 91);

  // Bold ultra-legible billboard headline (auto-fitted cleanly)
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.48)";
  ctx.shadowBlur = 14;
  const headline = config.headline.toUpperCase();
  const fontSize = headline.length > 18 ? 64 : headline.length > 13 ? 74 : 84;
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(headline, 84, 245, w - 140);
  ctx.restore();

  // Subheadline & CTA ribbon
  ctx.fillStyle = "rgba(241, 245, 249, 0.90)";
  ctx.font = "700 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(config.subheadline.toUpperCase(), 84, 345, w - 150);

  // Bottom sleek accent rule + location tag
  ctx.fillStyle = accent;
  ctx.fillRect(84, 412, 240, 8);
  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.font = "700 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("AURORA ISLAND METROPOLITAN NETWORK", 344, 418);

  // Subtle metallic frame trim
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  // If this billboard carries a custom photo (e.g. SMART Achiever's Educators), decode and paint it edge-to-edge!
  if (config.imageSrc && typeof window !== "undefined") {
    void loadCachedBillboardImage(config.imageSrc).then((img) => {
      if (img) {
        const srcAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const dstAspect = w / h;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (srcAspect > dstAspect) {
          sw = img.naturalHeight * dstAspect;
          sx = (img.naturalWidth - sw) * 0.5;
        } else {
          sh = img.naturalWidth / dstAspect;
          sy = (img.naturalHeight - sh) * 0.5;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);
        tex.needsUpdate = true;
      }
      onImageReady?.();
    });
  } else {
    onImageReady?.();
  }

  return tex;
}
