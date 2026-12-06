export const MAX_CLOUD_IMPACTS = 4;

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CloudImpactEvent {
  /** World-space X coordinate of impact center in the cloud layer */
  x: number;
  /** World-space Y altitude of impact center (cloud deck spans ~135..340) */
  y: number;
  /** World-space Z coordinate of impact center (camera looks down -Z) */
  z: number;
  /** Time in seconds when the impact begins */
  startSec: number;
  /** Total duration in seconds for expansion + swirl dissipation */
  durationSec: number;
  /** Maximum cavity / shockwave radius in world units */
  maxRadius: number;
  /** Blast intensity multiplier (0..2) */
  strength: number;
  /** Vortex swirl intensity along the shockwave ring (0..2) */
  swirl: number;
  /** Optional velocity vector (world units/sec) to carve a moving smash trail */
  vx?: number;
  vy?: number;
  vz?: number;
}

export interface EvaluatedCloudImpact {
  /** Current world position of the impact head */
  x: number;
  y: number;
  z: number;
  /** Current expanded shockwave radius */
  radius: number;
  /** Active displacement strength (0 when inactive) */
  strength: number;
  /** Normalized progress 0..1 */
  progress: number;
  /** Thickness of the compressed vapor shockwave rim */
  ringWidth: number;
  /** Swirling curl turbulence strength */
  swirl: number;
  /** Trailing tail point for capsule wake carving */
  prevX: number;
  prevY: number;
  prevZ: number;
}

export interface CameraPose {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

const DEG_TO_RAD = Math.PI / 180;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutExpo(t: number): number {
  const x = clamp(t, 0, 1);
  return x >= 1 ? 1 : 1 - Math.pow(2, -9 * x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Computes a normalized world-space unit vector pointing toward the sun.
 * Camera faces -Z by default, so azimuth = 0 places the sun straight ahead (-Z).
 */
export function computeSunDirection(
  elevationDeg: number,
  azimuthDeg: number,
): [number, number, number] {
  const elev = clamp(elevationDeg, 1, 89) * DEG_TO_RAD;
  const azim = azimuthDeg * DEG_TO_RAD;

  const cosElev = Math.cos(elev);
  const x = Math.sin(azim) * cosElev;
  const y = Math.sin(elev);
  const z = -Math.cos(azim) * cosElev;

  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/**
 * Computes a normalized world-space unit vector pointing toward the full moon.
 */
export function computeMoonDirection(
  elevationDeg: number,
  azimuthDeg: number,
): [number, number, number] {
  const elev = clamp(elevationDeg, 4, 88) * DEG_TO_RAD;
  const azim = azimuthDeg * DEG_TO_RAD;

  const cosElev = Math.cos(elev);
  const x = Math.sin(azim) * cosElev;
  const y = Math.sin(elev);
  const z = -Math.cos(azim) * cosElev;

  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/**
 * Computes effective volumetric cloud coverage:
 * At night, automatically clears the sky to light, sculptural moonlit wisps (less cloudy!)
 * so the cratered full moon, twinkling stars, and night horizon shine clearly.
 */
export function computeEffectiveCloudCoverage(
  baseCoverage: number,
  timeOfDay: "day" | "night",
): number {
  const clamped = clamp(baseCoverage, 0, 1);
  if (timeOfDay === "night") {
    return clamp(clamped * 0.34, 0, 0.19);
  }
  return clamped;
}

/**
 * Pure function of time for smooth, majestic camera motion over the infinite white surface.
 * Always keeps the camera above y > 0 with gentle upward pitch framing the flat white horizon,
 * towering volumetric clouds, and the sun near the upper sky.
 */
export function computeCameraPose(
  timeSec: number,
  durationSec: number,
  glideEnabled = true,
): CameraPose {
  const safeDuration = Math.max(durationSec, 0.001);
  const u = clamp(timeSec / safeDuration, 0, 1);
  const eased = easeInOutCubic(u);

  if (!glideEnabled) {
    return {
      position: [0, 3.2, 0],
      lookAt: [0, 14.5, -100],
      fov: 46,
    };
  }

  // Slow continuous glide forward over the infinite white plain with a subtle lateral arc
  const forwardZ = -u * 38;
  const lateralX = Math.sin(u * Math.PI) * 5.5;
  const heightY = 2.8 + eased * 1.4;

  // Gently sweep gaze upward slightly as we glide to showcase both infinite floor and towering sky
  const lookAheadZ = forwardZ - 120;
  const lookAtX = lateralX * 0.45 + Math.sin(u * Math.PI * 0.7) * 3.0;
  const lookAtY = 17.5 + eased * 3.5;

  return {
    position: [lateralX, heightY, forwardZ],
    lookAt: [lookAtX, lookAtY, lookAheadZ],
    fov: 46 - eased * 1.5,
  };
}

/**
 * Evaluates up to MAX_CLOUD_IMPACTS cloud-smash events at a deterministic timestamp.
 * Drives the volumetric cloud shader's cavity carve, expanding shockwave torus,
 * swirling turbulence, and moving capsule wake trail.
 */
export function evaluateCloudImpacts(
  events: readonly CloudImpactEvent[],
  timeSec: number,
): EvaluatedCloudImpact[] {
  const result: EvaluatedCloudImpact[] = [];

  for (let i = 0; i < MAX_CLOUD_IMPACTS; i++) {
    const ev = events[i];
    if (!ev || ev.durationSec <= 0 || ev.maxRadius <= 0 || ev.strength <= 0) {
      result.push({
        x: 0,
        y: -10000,
        z: 0,
        radius: 0,
        strength: 0,
        progress: 0,
        ringWidth: 1,
        swirl: 0,
        prevX: 0,
        prevY: -10000,
        prevZ: 0,
      });
      continue;
    }

    const elapsed = timeSec - ev.startSec;
    if (elapsed <= 0 || elapsed >= ev.durationSec) {
      result.push({
        x: ev.x,
        y: ev.y,
        z: ev.z,
        radius: 0,
        strength: 0,
        progress: elapsed <= 0 ? 0 : 1,
        ringWidth: 1,
        swirl: 0,
        prevX: ev.x,
        prevY: ev.y,
        prevZ: ev.z,
      });
      continue;
    }

    const p = clamp(elapsed / ev.durationSec, 0, 1);

    // Rapid blast expansion followed by slow drift
    const expansion = easeOutExpo(clamp(p * 1.35, 0, 1));
    const radius = ev.maxRadius * (0.14 + 0.86 * expansion);

    // Fast punch-in, sustained dramatic cavity, then smooth vapor recovery
    const attack = smoothstep(0.0, 0.08, p);
    const decay = 1.0 - smoothstep(0.45, 1.0, p);
    const activeStrength = ev.strength * attack * decay;

    // Ring starts tight and sharp on smash, widens as shockwave dissipates
    const ringWidth = ev.maxRadius * (0.16 + 0.24 * p);

    // Moving wake support (e.g. an object smashing diagonally through a cloud bank)
    const vx = ev.vx ?? 0;
    const vy = ev.vy ?? 0;
    const vz = ev.vz ?? 0;
    const headX = ev.x + vx * elapsed;
    const headY = ev.y + vy * elapsed;
    const headZ = ev.z + vz * elapsed;

    const trailWindow = Math.min(elapsed, 0.9);
    const prevX = headX - vx * trailWindow;
    const prevY = headY - vy * trailWindow;
    const prevZ = headZ - vz * trailWindow;

    result.push({
      x: headX,
      y: headY,
      z: headZ,
      radius,
      strength: activeStrength,
      progress: p,
      ringWidth,
      swirl: ev.swirl * (1.0 - 0.55 * p),
      prevX,
      prevY,
      prevZ,
    });
  }

  return result;
}

/**
 * Sample high-energy cloud smash events for the CloudImpactDemo4K composition,
 * proving the shader responds dynamically to multi-point impacts & moving wakes.
 */
export function buildDemoImpactEvents(): CloudImpactEvent[] {
  return [
    {
      x: -115,
      y: 225,
      z: -620,
      startSec: 0.6,
      durationSec: 6.5,
      maxRadius: 155,
      strength: 1.45,
      swirl: 1.25,
      vx: 42,
      vy: 14,
      vz: -25,
    },
    {
      x: 165,
      y: 205,
      z: -540,
      startSec: 2.2,
      durationSec: 5.5,
      maxRadius: 130,
      strength: 1.35,
      swirl: 1.1,
      vx: -30,
      vy: 18,
      vz: -18,
    },
  ];
}
