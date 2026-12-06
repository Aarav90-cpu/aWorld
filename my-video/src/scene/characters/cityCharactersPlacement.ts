import * as THREE from "three";
import {
  ROAD_ROUTES,
  sampleFrameAtT,
  sampleRoadFrames,
} from "../roads/roadNetworkMath";
import {
  HERO_APARTMENT_ROOM_SPEC,
  getHeroApartmentWorldTransform,
  heroApartmentLocalToWorld,
} from "../apartment/heroApartmentRoomBuilder";
import type { FootwearMode, PersonPoseMode } from "./guy/basePersonRig";
import {
  type EmberFrameState,
  doubleBlinkAt,
  eyeAnchorsForShape,
} from "./ember/emberPhysics";
import { type LumiFrameState, createLumiPoseState } from "./lumi/lumiRig";
import {
  type VillainFrameState,
  computeAntennaRadar,
  mouthEatEnvelope,
  slowDignifiedBlinkAt,
} from "./villain/villainPhysics";
import { clamp01 } from "./shared/animation";

export type CharacterPlacementMode = "city_plaza" | "apartment";

export interface ManPlacementState {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  pose: PersonPoseMode;
  footwear: FootwearMode;
  holdPhone: boolean;
  lookUpOverride: number;
}

export interface CityCharactersFrame {
  mode: CharacterPlacementMode;
  man: ManPlacementState;
  ember: {
    state: EmberFrameState;
    scale: number;
  };
  lumi: {
    state: LumiFrameState;
    scale: number;
  };
  villain: {
    state: VillainFrameState;
    scale: number;
  };
}

/** Matches `FOOTPATH_TOP_Y` in `islandPropsBuilder.ts` so every foot stands flush on the pavers. */
export const CITY_PLAZA_FOOTPATH_Y = 0.34;

export interface CityPlazaAnchor {
  origin: [number, number, number];
  forward: [number, number, number];
  right: [number, number, number];
  facingYaw: number;
}

let cachedPlazaAnchor: CityPlazaAnchor | null = null;

/**
 * Computes a deterministic, road-aligned promenade anchor on Crescent Central Avenue (AV-01)
 * right-hand footpath (t = 0.415, lateral +11.12m, y = 0.34m) facing toward the approaching
 * promenade camera with skyscrapers, streetlamps, trees & SMART billboard right behind them!
 */
export function getCityPlazaAnchor(): CityPlazaAnchor {
  if (cachedPlazaAnchor) return cachedPlazaAnchor;
  const av01 = ROAD_ROUTES.find((r) => r.id === "AV-01") ?? ROAD_ROUTES[0];
  const frames = sampleRoadFrames(av01);
  const f = sampleFrameAtT(frames, 0.415);

  // Center of the 3.45m right-hand footpath outside the 18.8m roadway (+9.4m .. +12.85m -> +11.12m)
  const latCenter = av01.width * 0.5 + 1.72;
  const ox = f.pos.x + f.right.x * latCenter;
  const oz = f.pos.z + f.right.z * latCenter;

  // Face back down the promenade toward approaching viewers (-tangent tilted slightly toward the avenue)
  const rawFx = -f.tangent.x * 0.94 - f.right.x * 0.34;
  const rawFz = -f.tangent.z * 0.94 - f.right.z * 0.34;
  const fLen = Math.hypot(rawFx, rawFz) || 1;
  const fx = rawFx / fLen;
  const fz = rawFz / fLen;
  // Right vector orthogonal to forward on XZ plane (Y-up cross product: forward × up -> right)
  const rx = -fz;
  const rz = fx;
  const facingYaw = Math.atan2(fx, fz);

  cachedPlazaAnchor = {
    origin: [ox, CITY_PLAZA_FOOTPATH_Y, oz],
    forward: [fx, 0, fz],
    right: [rx, 0, rz],
    facingYaw,
  };
  return cachedPlazaAnchor;
}

/**
 * Helper to construct a lively, expressive EmberFrameState directly at any world position
 * without needing a full 30s showcase choreography curve.
 */
function buildEmberWorldState(
  pos: THREE.Vector3,
  tSec: number,
  facingYaw: number,
  phaseOffset = 0,
): EmberFrameState {
  const t = tSec + phaseOffset;
  const breath = Math.sin(t * 2.15) * 0.038;
  const bounceWave = Math.sin(t * 2.8);
  const bounceLift = Math.max(0, bounceWave) * 0.11;
  const squashY = 1.0 + bounceWave * 0.032;
  const squashXZ = 1.0 / Math.sqrt(Math.max(0.85, squashY));

  // Friendly periodic wave pulse every ~4.5 seconds
  const waveCycle = (t % 4.5) / 4.5;
  const waveRight =
    waveCycle > 0.25 && waveCycle < 0.55
      ? Math.sin(((waveCycle - 0.25) / 0.30) * Math.PI)
      : 0;
  const waveLeft =
    waveCycle > 0.72 && waveCycle < 0.92
      ? Math.sin(((waveCycle - 0.72) / 0.20) * Math.PI) * 0.75
      : 0;

  const blink = doubleBlinkAt(t, 0.4);
  const anchors = eyeAnchorsForShape("mochi");
  const glanceX = Math.sin(t * 0.85) * 0.14;
  const glanceY = Math.sin(t * 1.3 + 0.6) * 0.08;

  const livePos = new THREE.Vector3(pos.x, pos.y + bounceLift, pos.z);
  const vy = Math.cos(t * 2.8) * 0.35;
  const trail: [number, number, number][] = [
    [livePos.x, livePos.y, livePos.z],
    [livePos.x, livePos.y, livePos.z],
    [livePos.x, livePos.y, livePos.z],
    [livePos.x, livePos.y, livePos.z],
    [livePos.x, livePos.y, livePos.z],
  ];

  return {
    position: livePos,
    velocity: new THREE.Vector3(0, vy, 0),
    speed: Math.abs(vy),
    headingYaw: facingYaw + Math.sin(t * 0.9) * 0.16,
    leanPitch: Math.sin(t * 1.4) * 0.05,
    leanRoll: Math.sin(t * 1.15) * 0.07 + waveRight * 0.06,
    squashScale: [squashXZ, squashY, squashXZ],
    skirtTrail: [Math.sin(t * 2.0) * 0.08, -bounceLift * 0.45, Math.cos(t * 1.7) * 0.08],
    footRipplePhase: t * 4.4,
    footRippleAmp: 0.48 + 0.14 * (Math.sin(t * 2.15) * 0.5 + 0.5),
    breath,
    waveLeft,
    waveRight,
    shapeFrom: "mochi",
    shapeTo: "mochi",
    morphBlend: 0,
    shapeActionPhase: t,
    bulbLit: 0,
    trailWorld: trail,
    smearStrength: 0,
    clipPlaneEnabled: false,
    clipPlanePoint: [0, 0, 0],
    clipPlaneNormal: [0, 0, 1],
    surfaceRippleTime: -1,
    surfaceRippleOrigin: [0, 0],
    flatDrawingOpacity: 0,
    flatDrawingPos: [0, 0],
    flatDrawingSquash: [1, 1],
    peelProgress: 0,
    peelRevealObject: 0,
    skinCoatMode: 0,
    wordReveal: 0,
    wordText: "",
    leftEye: {
      offset: [anchors.left[0], anchors.left[1], anchors.left[2]],
      stretchX: 1.0,
      stretchY: 1.0 + bounceWave * 0.04,
      blink,
      squint: 0,
      glance: [glanceX, glanceY],
    },
    rightEye: {
      offset: [anchors.right[0], anchors.right[1], anchors.right[2]],
      stretchX: 1.0,
      stretchY: 1.0 + bounceWave * 0.04,
      blink,
      squint: 0,
      glance: [glanceX, glanceY],
    },
    glowIntensity: 1.0,
    scaredGlow: 0,
  };
}

/**
 * Helper to construct a lively, expressive VillainFrameState directly at any world position,
 * with twin radar antennas actively tracking Ember, slow dignified blinks & periodic crimson grin!
 */
function buildVillainWorldState(
  basePos: THREE.Vector3,
  emberPos: THREE.Vector3,
  tSec: number,
  facingYaw: number,
): VillainFrameState {
  const hoverY = Math.sin(tSec * 1.75 + 0.4) * 0.14;
  const swayX = Math.sin(tSec * 0.92) * 0.08;
  const pos = new THREE.Vector3(basePos.x + swayX, basePos.y + hoverY, basePos.z);

  const radar = computeAntennaRadar(pos, emberPos, tSec);
  const breath = Math.sin(tSec * 1.55) * 0.022;
  const cycleT = tSec % 10.0;
  // Periodic mischievous unzipping grin / chomp window (3.2s..4.8s & 7.6s..9.0s every 10s)
  const mouth = mouthEatEnvelope(cycleT, [
    [3.2, 4.8],
    [7.6, 9.0],
  ]);
  const blink = slowDignifiedBlinkAt(cycleT, [1.8, 6.2]);

  const squashY = 1.0 + Math.sin(tSec * 1.75) * 0.024 + mouth.unzip * 0.035;
  const squashXZ = 1.0 / Math.sqrt(Math.max(0.85, squashY));
  const vy = Math.cos(tSec * 1.75) * 0.22;
  const trail: [number, number, number][] = [
    [pos.x, pos.y, pos.z],
    [pos.x, pos.y, pos.z],
    [pos.x, pos.y, pos.z],
    [pos.x, pos.y, pos.z],
  ];

  return {
    position: pos,
    velocity: new THREE.Vector3(0, vy, 0),
    speed: Math.abs(vy),
    headingYaw: facingYaw + Math.sin(tSec * 0.65) * 0.14,
    leanPitch: 0.04 + Math.sin(tSec * 1.1) * 0.04,
    leanRoll: Math.sin(tSec * 0.85) * 0.05,
    squashScale: [squashXZ, squashY, squashXZ],
    breath,
    antennaDir: radar.dir,
    antennaStretch: 0.28 + (radar.locked ? 0.26 : 0.0) + Math.sin(tSec * 2.2) * 0.08,
    antennaSproing: Math.sin(tSec * 5.2) * 0.12 * mouth.unzip,
    antennaSpread: 0.14 + mouth.unzip * 0.20,
    radarLocked: radar.locked,
    mouthUnzip: mouth.unzip * 0.78,
    mouthChew: mouth.chew,
    blink,
    eyelidCalm: 0.22,
    eyeGlance: [radar.dir[0] * 0.45, radar.dir[1] * 0.25],
    trailWorld: trail,
    smearStrength: 0,
    opacity: 1.0,
  };
}

/**
 * Evaluates deterministic world positions, poses & animated character states for ALL 4 characters
 * (The Man, Ember, Lumi & Villain) in our new Aurora Island City!
 */
export function evaluateCityCharactersFrame(
  mode: CharacterPlacementMode,
  tSec: number,
): CityCharactersFrame {
  if (mode === "apartment") {
    const tr = getHeroApartmentWorldTransform();
    const fY = HERO_APARTMENT_ROOM_SPEC.floorY;
    const roomYaw = tr.building.yawRad;

    // 1. The Man (BasePerson): Standing barefoot-in-socks on the 6th-floor hardwood floor near the window/rug
    const manPos = heroApartmentLocalToWorld(tr, -0.35, fY, 4.65);
    const lookUpWave = clamp01(Math.sin(tSec * 0.65) * 0.5 + 0.5) * 0.55;

    // 2. Ember: Floating playfully beside the Man & studio workstation
    const emberW = heroApartmentLocalToWorld(tr, 0.92, fY + 0.92, 5.15);
    const emberPos = new THREE.Vector3(...emberW);
    const emberState = buildEmberWorldState(emberPos, tSec, roomYaw + Math.PI - 0.35, 0.0);

    // 3. Lumi: Floating warmly on the Man's other side near the bouclé sofa with fluttering ruby bowtie
    const lumiW = heroApartmentLocalToWorld(
      tr,
      -1.28 + Math.sin(tSec * 1.1) * 0.10,
      fY + 1.06 + Math.sin(tSec * 2.2 + 1.1) * 0.11,
      4.85,
    );
    const lumiState = createLumiPoseState({
      position: lumiW,
      tSec,
      yaw: roomYaw + Math.PI + 0.30,
      roll: Math.sin(tSec * 1.4) * 0.06,
      waveLeft: Math.max(0, Math.sin(tSec * 1.4 - 0.8)) * 0.65,
      glance: [Math.sin(tSec * 0.9) * 0.16, 0.04],
      roseGlow: 1.05,
    });

    // 4. Villain: Hovering mischievously OUTSIDE the cut-out 6th-floor panoramic window peering right in!
    const villainW = heroApartmentLocalToWorld(tr, 0.25, fY + 1.92, 9.45);
    const villainPos = new THREE.Vector3(...villainW);
    const villainState = buildVillainWorldState(
      villainPos,
      emberState.position,
      tSec,
      roomYaw + Math.PI, // Facing straight IN through BLDG-324's window!
    );

    return {
      mode,
      man: {
        position: manPos,
        rotation: [0, roomYaw + 0.18, 0],
        scale: 1.0,
        pose: "standingPhone",
        footwear: "socks",
        holdPhone: true,
        lookUpOverride: lookUpWave,
      },
      ember: {
        state: emberState,
        scale: 0.44,
      },
      lumi: {
        state: lumiState,
        scale: 0.42,
      },
      villain: {
        state: villainState,
        scale: 0.88,
      },
    };
  }

  // Default: "city_plaza" — ALL 4 characters grounded along Crescent Central Avenue (AV-01) footpath promenade!
  const anchor = getCityPlazaAnchor();
  const [ox, oy, oz] = anchor.origin;
  const [fx, , fz] = anchor.forward;
  const [rx, , rz] = anchor.right;
  const yaw = anchor.facingYaw;

  const atLocal = (latRight: number, upY: number, fwd: number): [number, number, number] => [
    ox + rx * latRight + fx * fwd,
    oy + upY,
    oz + rz * latRight + fz * fwd,
  ];

  // 1. The Man (BasePerson): Standing flush on the interlocking paved footpath in sneakers holding his animated phone!
  const manPos = atLocal(0.0, 0.0, 0.0);
  const manLookUp = clamp01(Math.sin(tSec * 0.72 + 0.4) * 0.5 + 0.5) * 0.62;

  // 2. Ember: Bouncing & waving right beside the Man's right side on the promenade
  const emberPos = new THREE.Vector3(...atLocal(1.22, 0.88, 0.55));
  const emberState = buildEmberWorldState(emberPos, tSec, yaw - 0.18, 0.2);

  // 3. Lumi: Floating cheerfully to the Man's left side with her fluttering 3D ruby-red bowtie
  const lumiHover = Math.sin(tSec * 2.3 + 0.9) * 0.12;
  const lumiPosTuple = atLocal(-1.12, 1.05 + lumiHover, 0.45);
  const lumiState = createLumiPoseState({
    position: lumiPosTuple,
    tSec,
    yaw: yaw + 0.22,
    roll: Math.sin(tSec * 1.5) * 0.07,
    waveRight: Math.max(0, Math.sin(tSec * 1.35 + 0.6)) * 0.72,
    glance: [Math.sin(tSec * 0.85) * 0.16, 0.04],
    roseGlow: 1.05,
  });

  // 4. Villain: Towering mischievously beside the promenade curb (~2.5m left-back) with spring antennas tracking Ember!
  const villainPos = new THREE.Vector3(...atLocal(-2.65, 1.56, -0.85));
  const villainState = buildVillainWorldState(
    villainPos,
    emberState.position,
    tSec,
    yaw + 0.34,
  );

  return {
    mode: "city_plaza",
    man: {
      position: manPos,
      rotation: [0, yaw, 0],
      scale: 1.0,
      pose: "standingPhone",
      footwear: "trainers",
      holdPhone: true,
      lookUpOverride: manLookUp,
    },
    ember: {
      state: emberState,
      scale: 0.58,
    },
    lumi: {
      state: lumiState,
      scale: 0.54,
    },
    villain: {
      state: villainState,
      scale: 1.06,
    },
  };
}

/**
 * Deterministic hero camera pose framing ALL 4 characters together on the Crescent Central Avenue promenade
 * against our new city's glass skyscrapers, streetlamps, trees & SMART billboard!
 */
export function computeCharactersCityPlazaCamera(
  u: number,
  e: number,
): { position: [number, number, number]; lookAt: [number, number, number]; fov: number } {
  const anchor = getCityPlazaAnchor();
  const [ox, oy, oz] = anchor.origin;
  const [fx, , fz] = anchor.forward;
  const [rx, , rz] = anchor.right;

  // Sweep gently left-to-right ~7.2m in front of the cast at cinematic waist-to-eye height
  const sidePan = -1.6 + e * 2.8;
  const dist = 7.4 - e * 1.1;
  const camY = oy + 1.82 + Math.sin(u * Math.PI) * 0.28;

  return {
    position: [
      ox + fx * dist + rx * sidePan,
      camY,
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

/**
 * Deterministic hero camera pose inside BLDG-324's 6th-floor apartment room framing
 * the Man, Ember & Lumi inside the brushstroke-wallpapered room with Villain peeking through the panoramic window!
 */
export function computeCharactersApartmentCamera(
  u: number,
  e: number,
): { position: [number, number, number]; lookAt: [number, number, number]; fov: number } {
  const tr = getHeroApartmentWorldTransform();
  const fY = HERO_APARTMENT_ROOM_SPEC.floorY;

  return {
    position: heroApartmentLocalToWorld(
      tr,
      -0.85 + e * 1.65,
      fY + 1.62 + Math.sin(u * Math.PI) * 0.12,
      1.95 + e * 0.55,
    ),
    lookAt: heroApartmentLocalToWorld(
      tr,
      -0.05 + e * 0.15,
      fY + 1.32,
      6.15,
    ),
    fov: 54,
  };
}
