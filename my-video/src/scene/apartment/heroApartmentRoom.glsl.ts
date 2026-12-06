import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

/**
 * Physically calibrated 6th-floor luxury apartment interior shader:
 * - Supports procedural architectural plaster/wood/metal/emissive surfaces AND textured Honey-Walnut
 *   hardwood floor, 2-zone designer wallpaper, gallery paintings, woven area rug, and dual studio monitors (`uUseMap > 0.5`).
 * - Daytime: natural soft daylight entering exclusively through the wide 6th-floor window with realistic
 *   front-to-back falloff, cozy shaded interior depth, crisp corner AO, and indoor lamps switched OFF/subtle!
 * - Nighttime: rich, atmospheric warm chandelier & bedside/desk lamp pools with gentle inverse-square falloff,
 *   subtle cool workstation monitor glow, and non-clipping warm filaments calibrated cleanly for ACES Filmic!
 */
export const HERO_ROOM_INTERIOR_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform float uUseMap;
uniform sampler2D uRoomMap;
uniform vec3 uRoomOrigin;
uniform vec3 uRoomForward;
uniform vec3 uRoomRight;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 toCam = -viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  // Compute local room coordinates relative to BLDG-324's 6th floor (floorY=16.68, ceilingY=19.88)
  vec3 rel = vWorldPos - uRoomOrigin;
  float lx = dot(rel, uRoomRight);
  float ly = rel.y - 16.68;
  float lz = dot(rel, uRoomForward);

  // Architectural room-corner & floor-contact ambient occlusion for authentic depth & grounding
  float wallDistX = smoothstep(0.0, 0.95, 3.85 - abs(lx));
  float wallDistZ = smoothstep(0.0, 0.95, min(lz - 1.10, 7.18 - lz));
  float floorCeilDist = smoothstep(0.0, 0.65, min(ly, 3.20 - ly));
  float cornerAO = mix(0.62, 1.0, clamp(wallDistX * 0.36 + wallDistZ * 0.34 + floorCeilDist * 0.30 + 0.10, 0.0, 1.0));
  // Extra soft contact shadow directly under furniture near the hardwood floor
  float floorShadow = mix(0.84, 1.0, smoothstep(0.0, 0.24, ly));
  float totalAO = cornerAO * floorShadow;

  float micro = texture(uCloudNoise3D, vWorldPos * 1.45).b;

  vec3 baseCol = vColor;
  float roughness = 0.78;
  float metalness = 0.0;
  float emissiveMask = 0.0;
  float isScreenGlow = 0.0;

  if (uUseMap > 0.5) {
    vec4 texSample = texture2D(uRoomMap, vUv);
    baseCol = texSample.rgb * vColor;
    // Detect studio monitor screen quads (art atlas bottom-right u > 0.505, v < 0.495, encoded via vColor.b > 0.995 & vColor.r < 0.995)
    if (vColor.b > 0.995 && vColor.r < 0.995 && vUv.x > 0.50 && vUv.y < 0.50) {
      isScreenGlow = 1.0;
      emissiveMask = 0.82;
      roughness = 0.20;
    } else if (abs(N.y) > 0.75) {
      // Satin honey-walnut floor planks or woven rug
      roughness = 0.42;
    } else {
      // Matte silk-linen designer wallpaper & gallery art canvas
      roughness = 0.84;
    }
  } else {
    float matCode = vUv.x;
    if (matCode > 0.85) {
      // Warm chandelier bulbs, bedside/desk lamp diffusers, LED cove strip & subtle PC accents
      emissiveMask = 1.0;
      roughness = 0.22;
    } else if (matCode > 0.60) {
      // Brushed brass, dark anodized aluminum window/chair frames & chrome gas piston
      metalness = 0.85;
      roughness = 0.28;
      baseCol *= (0.94 + 0.12 * micro);
    } else if (matCode > 0.32) {
      // Warm walnut & natural oak furniture & door wood grain
      float grain = sin(vWorldPos.x * 18.0 + vWorldPos.z * 14.0 + vWorldPos.y * 8.0 + micro * 4.5) * 0.055;
      baseCol *= (0.96 + grain);
      roughness = 0.46;
    } else {
      // Matte architectural plaster, bouclé sofa, bed linens & ceramic vessels
      baseCol *= (0.96 + 0.08 * micro);
      roughness = 0.86;
    }
  }

  // =========================================================================
  // 1. CALIBRATED DAYTIME NATURAL WINDOW DAYLIGHT (ZERO OVEREXPOSURE!)
  // =========================================================================
  float daylight = 1.0 - uNightFactor;
  float windowNear = smoothstep(0.95, 7.25, lz);
  vec3 windowLightDir = normalize(uRoomForward * 0.78 + vec3(0.0, 0.54, 0.0) + sunDir * 0.22);
  float sunInRoom = max(dot(N, windowLightDir), 0.0);
  // Soft sunlit floor/furniture patch streaming through the panoramic window cutout (u: -2.45..+2.45)
  float sunShaft = smoothstep(2.9, 6.95, lz) * smoothstep(2.85, 0.35, abs(lx)) * smoothstep(2.35, 0.0, ly);
  float sunScale = clamp(uSunIntensity, 0.75, 1.15);

  // Balanced irradiance: ~0.92..1.18 near window, settling smoothly to ~0.42..0.58 near back feature wall!
  vec3 dayKey = vec3(1.02, 0.98, 0.92) * (0.24 + 0.50 * sunInRoom + 0.26 * sunShaft) * (0.48 + 0.52 * windowNear) * sunScale * daylight;
  vec3 daySkyBounce = mix(vec3(0.24, 0.22, 0.19), vec3(0.42, 0.48, 0.56), N.y * 0.5 + 0.5) * (0.32 + 0.20 * windowNear) * daylight;

  // =========================================================================
  // 2. CALIBRATED NIGHTTIME PRACTICAL INTERIOR LIGHTING (COZY & MOODY!)
  // =========================================================================
  // Point Light 1: Ceiling Sputnik Chandelier (0.0, 2.55, 4.15)
  vec3 toChand = vec3(0.0, 2.55, 4.15) - vec3(lx, ly, lz);
  float chandDist = max(length(toChand), 0.45);
  float chandAtten = 1.0 / (1.0 + 0.32 * chandDist * chandDist);
  vec3 chandDirW = normalize(uRoomRight * toChand.x + vec3(0.0, toChand.y, 0.0) + uRoomForward * toChand.z);
  float chandNdotL = clamp(dot(N, chandDirW) * 0.72 + 0.28, 0.12, 1.0);

  // Point Light 2: Left & Right Bedside Table Lamps (-3.03 / -0.27, 1.05, 1.46)
  vec3 toBedL = vec3(-3.03, 1.05, 1.46) - vec3(lx, ly, lz);
  vec3 toBedR = vec3(-0.27, 1.05, 1.46) - vec3(lx, ly, lz);
  float bedLAtten = 1.0 / (1.0 + 0.85 * dot(toBedL, toBedL));
  float bedRAtten = 1.0 / (1.0 + 0.85 * dot(toBedR, toBedR));

  // Point Light 3: Brass Architect Desk Lamp (2.66, 1.24, 6.02)
  vec3 toDesk = vec3(2.66, 1.24, 6.02) - vec3(lx, ly, lz);
  float deskAtten = 1.0 / (1.0 + 0.92 * dot(toDesk, toDesk));

  // Point Light 4: Subtle Cool-Blue Dual-Monitor Workstation Spill (2.55, 1.15, 5.25)
  vec3 toMon = vec3(2.55, 1.15, 5.25) - vec3(lx, ly, lz);
  float monAtten = 1.0 / (1.0 + 1.15 * dot(toMon, toMon));

  // Keep indoor fixtures gently off in broad daylight (only 4% warm ambient) and cozy balanced at night!
  float nightGain = clamp(uNightLightIntensity, 0.75, 1.65) * 0.62;
  float indoorScale = mix(0.04, nightGain, uNightFactor);

  vec3 warmIndoor = (
      vec3(1.06, 0.80, 0.50) * chandAtten * chandNdotL * 0.78
    + vec3(1.10, 0.72, 0.38) * (bedLAtten + bedRAtten) * 0.56
    + vec3(1.08, 0.78, 0.44) * deskAtten * 0.62
    + vec3(0.32, 0.58, 0.92) * monAtten * 0.24
    + vec3(0.14, 0.11, 0.09) * (0.42 + 0.58 * (1.0 - clamp(ly / 3.2, 0.0, 1.0)))
  ) * indoorScale;

  // Soft cool city-sky & moonlight fill near the panoramic window at night
  vec3 nightWindowFill = vec3(0.09, 0.14, 0.25) * windowNear * 0.42 * uNightFactor;

  // Crisp subtle specular highlights on hardwood floor, walnut door, chrome chair & brass fixtures
  vec3 keyDirSpec = mix(windowLightDir, chandDirW, uNightFactor);
  vec3 halfSpec = normalize(keyDirSpec + toCam);
  float specPow = mix(56.0, 12.0, roughness);
  float spec = pow(max(dot(N, halfSpec), 0.0), specPow) * mix(0.46, 0.05, roughness);
  vec3 specCol = mix(vec3(1.0, 0.96, 0.90), baseCol, metalness) * spec * (daylight * 0.55 + uNightFactor * 0.36);

  vec3 litColor = baseCol * (dayKey + daySkyBounce + warmIndoor + nightWindowFill) * totalAO + specCol;

  if (emissiveMask > 0.01) {
    if (isScreenGlow > 0.5) {
      // Crisp, readable workstation displays in both day & night (never washed out!)
      float scrBoost = mix(0.92, 1.24, uNightFactor);
      litColor = mix(litColor, baseCol * scrBoost, emissiveMask);
    } else {
      // Lamp shades & LED cove strips: soft warm off-white matte in daytime, cozy golden glow at night!
      float bulbBoost = mix(0.82, 1.48 * clamp(uNightLightIntensity * 0.78, 0.8, 1.25), uNightFactor);
      litColor = mix(litColor, baseCol * bulbBoost, mix(0.35, 1.0, uNightFactor));
    }
  }

  gl_FragColor = vec4(litColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Ultra-clear translucent architectural sliding glass & balcony balustrade shader for the 6th-floor apartment:
 * - High optical transparency (alpha ~0.12..0.38 via Fresnel) so you see STRAIGHT INTO the furnished 6th-floor room
 *   and STRAIGHT OUT over Aurora Island's skyscrapers & clouds!
 */
export const HERO_ROOM_WINDOW_GLASS_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  float ndotv = clamp(dot(N, toCam), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 3.2);

  vec3 reflDir = reflect(viewDir, N);
  reflDir.y = abs(reflDir.y) * 0.85 + 0.06;
  vec3 skyRefl = computeSkyAtmosphere(normalize(reflDir), sunDir);

  vec3 halfVec = normalize(sunDir + toCam);
  float sunGlint = pow(max(dot(N, halfVec), 0.0), 140.0) * 1.15 * uSunIntensity * (1.0 - uNightFactor);

  vec3 glassTint = mix(vec3(0.74, 0.86, 0.92), vec3(0.20, 0.32, 0.48), uNightFactor);
  vec3 col = mix(glassTint * 0.42, skyRefl * 0.88, 0.62) + vec3(1.0, 0.96, 0.88) * sunGlint;
  float alpha = clamp(0.10 + fresnel * 0.32 + sunGlint * 0.20, 0.09, 0.48);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
