import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

/**
 * Shared GLSL coastline SDF + reactive ocean wave physics used by both vertex & fragment shaders
 * so 3D vertex wave elevation & beach slope match per-pixel sand/foam/caustics to the millimeter!
 */
export const ISLAND_COAST_COMMON_GLSL = /* glsl */ `
const vec2 ISLAND_CENTER = vec2(40.0, -355.0);
const vec2 ISLAND_RADII  = vec2(1140.0, 980.0);

float sminCoast(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float islandCoastSdf(vec2 wp) {
  vec2 d0 = wp - ISLAND_CENTER;
  float ang = atan(d0.y, d0.x);

  float coastWarp = 1.0
    + 0.055 * cos(ang * 2.0 - 0.35)
    + 0.042 * sin(ang * 3.0 + 0.72)
    + 0.028 * cos(ang * 5.0 - 1.15)
    + 0.016 * sin(ang * 7.0 + 0.40);

  vec2 n = d0 / (ISLAND_RADII * coastWarp);
  float baseDist = (length(n) - 1.0) * 1040.0;

  // Expansion Lobe 1: Flat Southwest/West Coastal Plateau (future Airport zone)
  vec2 ap = (wp - vec2(-980.0, 140.0)) / vec2(380.0, 320.0);
  float airportLobe = (length(ap) - 1.0) * 340.0;

  // Expansion Lobe 2: Flat Southeast/East Coastal Peninsula (future Football Stadium bay)
  vec2 st = (wp - vec2(990.0, 120.0)) / vec2(350.0, 310.0);
  float stadiumLobe = (length(st) - 1.0) * 320.0;

  float d = sminCoast(baseDist, airportLobe, 175.0);
  d = sminCoast(d, stadiumLobe, 175.0);

  // Scenic South Promenade Bay curve bringing golden beaches & ocean closer to South City
  vec2 bay = (wp - vec2(-210.0, 535.0)) / vec2(290.0, 200.0);
  float southBayIndent = exp(-dot(bay, bay)) * 135.0;
  d += southBayIndent;

  return d;
}

// Evaluates multi-directional ocean swell + reactive circular splash waves from objects falling into the water!
// Returns vec3(height, foamBoost, impactEnergy)
vec3 evalOceanWaves(
  vec2 wp,
  float timeSec,
  float windStrength,
  vec2 windDir,
  float sdf,
  vec4 impactPos[4],
  vec4 impactParams[4]
) {
  float shoreDamp = smoothstep(-2.0, 26.0, sdf);
  float wScale = 0.65 + 0.48 * clamp(windStrength, 0.0, 3.0);
  vec2 wd = normalize(windDir + vec2(0.0001));
  vec2 wpRot = vec2(-wd.y, wd.x);

  // 4 layered directional Gerstner-like ocean wave trains
  float h = 0.0;
  float ph1 = dot(wp, wd * 0.048 + wpRot * 0.015) - timeSec * (1.55 * wScale);
  float ph2 = dot(wp, wd * 0.082 - wpRot * 0.044) - timeSec * (2.15 * wScale);
  float ph3 = dot(wp, -wd * 0.032 + wpRot * 0.095) - timeSec * (1.85 * wScale);
  float ph4 = dot(wp, wd * 0.165 + wpRot * 0.125) - timeSec * (3.10 * wScale);

  h += sin(ph1) * 0.34 * wScale;
  h += sin(ph2) * 0.21 * wScale;
  h += sin(ph3) * 0.14 * wScale;
  h += sin(ph4) * 0.07 * wScale;

  // Rolling shoreline surf wave cresting smoothly as it approaches the beach!
  float surfPhase = sdf * 0.22 - timeSec * 1.95;
  float surfWave = pow(max(0.0, sin(surfPhase)), 3.0) * smoothstep(95.0, 4.0, sdf) * smoothstep(-4.0, 6.0, sdf);
  h += surfWave * 0.32;

  h *= shoreDamp;

  float foamBoost = smoothstep(0.45, 0.92, surfWave);
  float impactEnergy = 0.0;

  // Dynamic Reactive Water Impacts: circular dispersive wave trains + splash crown + whitewater foam!
  for (int i = 0; i < 4; i++) {
    float strength = impactParams[i].x;
    if (strength <= 0.001) continue;
    vec2 center = impactPos[i].xy;
    float frontR = impactPos[i].z;
    float progress = impactParams[i].y;
    float elapsed = impactParams[i].z;

    float d = length(wp - center);
    float bandWidth = max(14.0, frontR * 0.55);
    float behindFront = frontR - d;

    // Expanding wave packet envelope centered behind the leading front
    float env = exp(-pow((d - frontR * 0.86) / bandWidth, 2.0)) * smoothstep(-6.0, 5.0, behindFront);
    // Dispersive harmonic concentric rings
    float k = 0.62 - 0.16 * progress;
    float ringWave = cos((d - frontR) * k - elapsed * 2.2);
    float waveAmp = strength * 1.15 * env * shoreDamp;
    h += ringWave * waveAmp;

    // Initial central rebound splash crown right at impact center
    float crownEnv = exp(-d * d / 58.0) * smoothstep(0.42, 0.0, progress);
    float crownPlume = sin(progress * 3.14159265 * 2.5) * crownEnv * strength * 2.2 * shoreDamp;
    h += max(0.0, crownPlume);

    float ringFoam = smoothstep(0.18, 0.85, ringWave) * env * strength * 1.25 + crownEnv * strength * 1.65;
    foamBoost += ringFoam;
    impactEnergy += env * strength + crownEnv * strength;
  }

  return vec3(h, clamp(foamBoost, 0.0, 1.8), clamp(impactEnergy, 0.0, 2.0));
}
`;

export const ISLAND_SURFACE_VERTEX_SHADER = /* glsl */ `
${ISLAND_COAST_COMMON_GLSL}

uniform float uTime;
uniform float uIslandMode;
uniform float uWindStrength;
uniform vec2 uWindDir;
uniform vec4 uWaterImpactPos[4];
uniform vec4 uWaterImpactParams[4];

varying vec3 vWorldPos;
varying float vCoastSdf;
varying float vWaveHeight;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  float sdf = 0.0;
  float wH = 0.0;

  if (uIslandMode > 0.5) {
    sdf = islandCoastSdf(worldPosition.xz);
    // Gentle beach slope from y = 0 inland (-78m) down to y = -0.42m at water's edge
    float beachSlope = -0.42 * pow(smoothstep(-78.0, 0.0, sdf), 1.8);
    // Water surface sits cleanly at seaLevel = -0.34m with real 3D wave swells & impact splashes!
    vec3 wEval = evalOceanWaves(
      worldPosition.xz,
      uTime,
      uWindStrength,
      uWindDir,
      sdf,
      uWaterImpactPos,
      uWaterImpactParams
    );
    wH = wEval.x;
    float waterY = -0.34 + wH;
    // Blend seamlessly from dry land/beach onto the ocean surface
    float waterMask = smoothstep(-2.5, 4.5, sdf);
    // Keep very distant horizon flat at sea level to avoid vertex aliasing
    float distFade = 1.0 - smoothstep(1450.0, 3200.0, length(worldPosition.xz - ISLAND_CENTER));
    worldPosition.y = mix(beachSlope, waterY, waterMask) * distFade + (-0.34) * waterMask * (1.0 - distFade);
  }

  vWorldPos = worldPosition.xyz;
  vCoastSdf = sdf;
  vWaveHeight = wH;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const ISLAND_SURFACE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}
${ISLAND_COAST_COMMON_GLSL}

uniform float uSunIntensity;
uniform float uIslandMode;
uniform float uWindStrength;
uniform vec2 uWindDir;
uniform float uUnderpassEnabled;
uniform vec4 uUnderpassSeg;
uniform float uUnderpassHalfWidth;
uniform vec4 uWaterImpactPos[4];
uniform vec4 uWaterImpactParams[4];

varying vec3 vWorldPos;
varying float vCoastSdf;
varying float vWaveHeight;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vNoise2(p);
    p = m * p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return v;
}

// High-frequency fine water capillary ripples for crystal-clear sunlight & moonlight sparkle
float waterDetailHeight(vec2 wp, float timeSec, vec2 wd, float windStr) {
  vec2 wr = vec2(-wd.y, wd.x);
  float s = 0.7 + 0.5 * windStr;
  float a = vNoise2(wp * 0.24 + wd * timeSec * 1.15 * s);
  float b = vNoise2(wp * 0.58 - wr * timeSec * 1.55 * s + vec2(4.2, 8.9));
  float c = vNoise2(wp * 1.45 + (wd + wr) * timeSec * 2.1 * s);
  return (a * 0.52 + b * 0.31 + c * 0.17) * 0.18 * s;
}

void main() {
  // Open recessed trench cleanly through the island surface when the underpass is active
  if (uUnderpassEnabled > 0.5) {
    vec2 a = uUnderpassSeg.xy;
    vec2 b = uUnderpassSeg.zw;
    vec2 pa = vWorldPos.xz - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    float trenchDist = length(pa - ba * h);
    if (trenchDist < uUnderpassHalfWidth) {
      discard;
    }
  }

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 activeLightDir = normalize(mix(sunDir, moonDir, step(0.5, uNightFactor)));

  // Real-time volumetric cloud shadows (including holes smashed by 3D cloud impacts!)
  float shadowAltitude = 215.0;
  float tToCloud = (shadowAltitude - vWorldPos.y) / max(activeLightDir.y, 0.12);
  vec3 cloudSamplePos = vWorldPos + activeLightDir * tToCloud;
  float dummyRim = 0.0;
  float cloudOcc = sampleCloudDensity(cloudSamplePos, false, dummyRim);
  float cloudOccSoft = sampleCloudDensity(cloudSamplePos + vec3(32.0, 20.0, -24.0), false, dummyRim);
  float shadowMask = clamp((cloudOcc * 0.65 + cloudOccSoft * 0.35) * 1.45, 0.0, 0.78);
  shadowMask *= (1.0 - smoothstep(450.0, 2800.0, dist));

  // Fallback: Preserve pure infinite architectural white plain for InfiniteSky4K / CloudImpactDemo4K
  if (uIslandMode < 0.5) {
    vec3 normal = vec3(0.0, 1.0, 0.0);
    float microFade = 1.0 - smoothstep(14.0, 180.0, dist);
    float fineGrain = texture(uCloudNoise3D, vec3(vWorldPos.x * 0.09, 0.15, vWorldPos.z * 0.09)).b;
    float broadSheen = texture(uCloudNoise3D, vec3(vWorldPos.x * 0.009, 0.55, vWorldPos.z * 0.009)).a;
    float surfaceMicro = mix(0.984, 1.0, (fineGrain * 0.5 + broadSheen * 0.5)) * microFade + (1.0 - microFade);

    vec3 sunlitWhite = vec3(0.98, 0.985, 1.0) * (0.96 + 0.14 * uSunIntensity);
    vec3 shadedWhite = vec3(0.62, 0.73, 0.89);
    vec3 dayBase = mix(sunlitWhite, shadedWhite, shadowMask * 0.58) * surfaceMicro;
    vec3 nightBase = mix(vec3(0.017, 0.028, 0.056), vec3(0.007, 0.012, 0.026), shadowMask * 0.55) * surfaceMicro;
    vec3 baseColor = mix(dayBase, nightBase, uNightFactor);

    vec3 halfVec = normalize(activeLightDir + toCam);
    float specBroad = pow(max(dot(normal, halfVec), 0.0), mix(16.0, 26.0, uNightFactor));
    float specTight = pow(max(dot(normal, halfVec), 0.0), mix(88.0, 120.0, uNightFactor));
    vec3 glint = mix(
      vec3(1.0, 0.94, 0.82) * (specBroad * 0.11 + specTight * 0.16) * uSunIntensity,
      vec3(0.58, 0.78, 1.00) * (specBroad * 0.075 + specTight * 0.22),
      uNightFactor
    ) * (1.0 - shadowMask * 0.82);

    float fresnel = pow(1.0 - clamp(dot(normal, toCam), 0.0, 1.0), 4.2);
    vec3 skyReflect = computeSkyAtmosphere(reflect(viewDir, normal), sunDir);
    vec3 floorColor = mix(baseColor + glint, skyReflect * mix(1.08, 1.35, uNightFactor), fresnel * mix(0.22, 0.42, uNightFactor));

    vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
    vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
    horizonMist += vec3(0.20, 0.16, 0.10) * pow(max(dot(horizonDir, sunDir), 0.0), 5.0) * uSunIntensity * (1.0 - uNightFactor);
    float fogFactor = 1.0 - exp(-pow(dist * 0.00046, 1.35));
    gl_FragColor = vec4(mix(floorColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // =========================================================================
  // REALISTIC COASTAL ISLAND TERRAIN + PHOTOREALISTIC SAND + REACTIVE OCEAN!
  // =========================================================================
  vec2 wp = vWorldPos.xz;
  float sdf = islandCoastSdf(wp);

  // Subtle organic coastline micro-irregularity so the water's edge looks 100% real (never geometric!)
  float shoreWarp = (fbm2(wp * 0.022) - 0.5) * 9.5 + (vNoise2(wp * 0.095) - 0.5) * 2.2;
  float localSdf = sdf + shoreWarp;

  // Animated swash tide line lapping gently up & down the foreshore sand
  float swashWave = sin(uTime * 1.45 + vNoise2(wp * 0.015) * 5.2) * 2.8;
  float waterEdge = localSdf + swashWave;

  // -------------------------------------------------------------------------
  // 1. LAND BIOMES: Manicured Coastal Turf -> Dune Grass -> Photorealistic Quartz Sand -> Wet Sand
  // -------------------------------------------------------------------------
  float microFade = 1.0 - smoothstep(25.0, 320.0, dist);
  float grassMacro = fbm2(wp * 0.016);
  float grassMed   = fbm2(wp * 0.085);
  float grassBlade = vNoise2(wp * 0.72);

  // Lush realistic island coastal meadow / urban park turf (rich multi-scale grass blades & clover micro-variation!)
  float grassFine  = vNoise2(wp * 2.45);
  float grassTuft  = vNoise2(wp * 0.28 + vec2(9.1, 4.3));
  vec3 turfDeep   = vec3(0.088, 0.172, 0.060);
  vec3 turfLush   = vec3(0.165, 0.278, 0.095);
  vec3 turfSunlit = vec3(0.245, 0.325, 0.120);
  vec3 turfDry    = vec3(0.275, 0.245, 0.132);

  vec3 grassCol = mix(turfDeep, turfLush, smoothstep(0.20, 0.80, grassMacro));
  grassCol = mix(grassCol, turfSunlit, smoothstep(0.32, 0.85, grassMed) * 0.58);
  grassCol = mix(grassCol, turfDry, smoothstep(0.62, 0.90, grassMacro * 0.65 + grassTuft * 0.35) * 0.34);
  float bladeDetail = grassBlade * 0.55 + grassFine * 0.45;
  grassCol *= mix(0.76, 1.18, bladeDetail * microFade + 0.5 * (1.0 - microFade));

  // Subtle natural soil & coastal dune scrub belt transitioning into golden beach sand
  float beachNoise = (fbm2(wp * 0.032) - 0.5) * 18.0;
  float sandBlend = smoothstep(-86.0, -48.0, localSdf + beachNoise);

  // PHOTOREALISTIC SAND SHADER:
  // Multi-scale wind-blown aeolian sand ripples + fine mineral grain + sunlit quartz silica sparkles!
  vec2 wd = normalize(uWindDir + vec2(0.0001));
  vec2 wr = vec2(-wd.y, wd.x);
  float rippleCoord = dot(wp, wd) * 2.15 + fbm2(wp * 0.14) * 3.8;
  float rippleSlope = cos(rippleCoord);
  float rippleCrest = sin(rippleCoord) * 0.5 + 0.5;
  float fineSandGrain = vNoise2(wp * 3.8);
  float shellSpeck = smoothstep(0.84, 0.96, vNoise2(wp * 6.8 + vec2(17.3, 9.1)));
  float darkMineral = smoothstep(0.80, 0.95, vNoise2(wp * 8.4 + vec2(3.7, 21.5)));

  // Authentic warm golden-ivory tropical quartz sand palette (calibrated for ACES Filmic!)
  vec3 drySandWarm  = vec3(0.66, 0.54, 0.36);
  vec3 drySandLight = vec3(0.80, 0.70, 0.51);
  vec3 drySandCrest = vec3(0.88, 0.80, 0.62);
  vec3 sandCol = mix(drySandWarm, drySandLight, smoothstep(0.22, 0.84, grassMacro * 0.55 + fineSandGrain * 0.45));
  sandCol = mix(sandCol, drySandCrest, rippleCrest * 0.28 * microFade);
  sandCol = mix(sandCol, vec3(0.95, 0.91, 0.82), shellSpeck * 0.30 * microFade);
  sandCol = mix(sandCol, vec3(0.32, 0.25, 0.18), darkMineral * 0.22 * microFade);

  // Wet wave-washed foreshore sand (rich dark golden-umber + mirror-smooth sheen near shoreline!)
  float wetSandMask = smoothstep(-16.5, -1.0, localSdf + swashWave * 0.65);
  vec3 wetSandCol = sandCol * vec3(0.42, 0.38, 0.33);
  sandCol = mix(sandCol, wetSandCol, wetSandMask * 0.90);

  // Perturbed sand & turf surface normal for crisp raking sunlight & moonlight across every sand ripple & grass tuft!
  vec3 landNormal = normalize(vec3(
    wd.x * rippleSlope * 0.28 * sandBlend * (1.0 - wetSandMask * 0.82) * microFade + (grassMed - 0.5) * 0.16 * (1.0 - sandBlend) * microFade,
    1.0,
    wd.y * rippleSlope * 0.28 * sandBlend * (1.0 - wetSandMask * 0.82) * microFade + (grassFine - 0.5) * 0.16 * (1.0 - sandBlend) * microFade
  ));

  vec3 landAlbedo = mix(grassCol, sandCol, sandBlend);

  // Day + Night lighting on Island Land & Beach Sand
  float ndotlLandDay  = max(dot(landNormal, sunDir), 0.0);
  float ndotlLandMoon = max(dot(landNormal, moonDir), 0.0);

  vec3 daySunLand = vec3(1.04, 0.97, 0.85) * ndotlLandDay * (1.0 - shadowMask * 0.68) * uSunIntensity;
  vec3 daySkyLand = mix(vec3(0.20, 0.24, 0.22), vec3(0.40, 0.56, 0.78), clamp(landNormal.y * 0.5 + 0.5, 0.0, 1.0));

  // Sunlit dry-sand crystalline silica micro-sparkles + wet-sand glossy Fresnel sky reflection!
  vec3 halfLandDay = normalize(sunDir + toCam);
  float sparkleNoise = hash21(floor(wp * 5.2 + toCam.xz * 2.4));
  float sandSparkle = smoothstep(0.955, 0.996, sparkleNoise) * sandBlend * (1.0 - wetSandMask) * microFade * (1.0 - shadowMask * 0.8);
  float wetSpecDay = pow(max(dot(landNormal, halfLandDay), 0.0), 84.0) * wetSandMask * 0.75 * (1.0 - shadowMask * 0.8);
  float wetFresnel = pow(1.0 - clamp(dot(landNormal, toCam), 0.0, 1.0), 3.8) * wetSandMask;

  vec3 landDayLit = landAlbedo * (daySunLand * 0.94 + daySkyLand * 0.42)
                  + vec3(1.0, 0.96, 0.86) * (sandSparkle * 0.52 + wetSpecDay) * uSunIntensity;
  vec3 landSkyRefl = computeSkyAtmosphere(reflect(viewDir, landNormal), sunDir);
  landDayLit = mix(landDayLit, landSkyRefl * 0.98, wetFresnel * 0.48);

  // Night lighting on Island Land & Beach Sand: cool moonlit shores + warm golden city ambient bounce!
  vec3 halfLandMoon = normalize(moonDir + toCam);
  float wetSpecMoon = pow(max(dot(landNormal, halfLandMoon), 0.0), 96.0) * wetSandMask * 0.55;
  float cityDist = length(wp - vec2(15.0, -290.0));
  float cityGlow = exp(-cityDist * cityDist / (430.0 * 430.0)) * 0.085 * uNightLightIntensity;
  vec3 landNightLit = landAlbedo * (
      vec3(0.14, 0.22, 0.40) * ndotlLandMoon * (1.0 - shadowMask * 0.55)
    + vec3(0.025, 0.042, 0.082)
    + vec3(1.0, 0.62, 0.22) * cityGlow
  ) + vec3(0.65, 0.82, 1.0) * wetSpecMoon;
  landNightLit = mix(landNightLit, landSkyRefl * 1.25, wetFresnel * 0.45);

  vec3 landColor = mix(landDayLit, landNightLit, uNightFactor);

  // -------------------------------------------------------------------------
  // 2. REACTIVE OCEAN WATER SHADER (Waves + Impact Ripples + Turquoise Shallows + Surf Foam!)
  // -------------------------------------------------------------------------
  float waterBlend = smoothstep(-0.8, 1.6, waterEdge);
  vec3 finalSurface = landColor;

  if (waterBlend > 0.002) {
    // Evaluate wave height & exact finite-difference normal (includes reactive water impacts!)
    vec3 wC = evalOceanWaves(wp, uTime, uWindStrength, uWindDir, localSdf, uWaterImpactPos, uWaterImpactParams);
    float eps = mix(0.65, 2.8, smoothstep(80.0, 1200.0, dist));
    float hC = wC.x + waterDetailHeight(wp, uTime, wd, uWindStrength) * (1.0 - smoothstep(140.0, 1400.0, dist));
    float hX = evalOceanWaves(wp + vec2(eps, 0.0), uTime, uWindStrength, uWindDir, localSdf, uWaterImpactPos, uWaterImpactParams).x
             + waterDetailHeight(wp + vec2(eps, 0.0), uTime, wd, uWindStrength) * (1.0 - smoothstep(140.0, 1400.0, dist));
    float hZ = evalOceanWaves(wp + vec2(0.0, eps), uTime, uWindStrength, uWindDir, localSdf, uWaterImpactPos, uWaterImpactParams).x
             + waterDetailHeight(wp + vec2(0.0, eps), uTime, wd, uWindStrength) * (1.0 - smoothstep(140.0, 1400.0, dist));

    vec3 waterN = normalize(vec3((hC - hX) / eps * 1.65, 1.0, (hC - hZ) / eps * 1.65));

    // Optical Beer-Lambert coastal depth gradient: clear sunlit turquoise -> tropical emerald -> deep sapphire!
    float waterDepth = max(0.0, waterEdge);
    float shallowFrac = exp(-waterDepth * 0.024);
    float midFrac     = exp(-waterDepth * 0.0055);

    vec3 deepOceanDay   = vec3(0.012, 0.068, 0.165);
    vec3 midOceanDay    = vec3(0.018, 0.215, 0.305);
    vec3 shallowTurqDay = vec3(0.075, 0.485, 0.495);

    vec3 waterBodyDay = mix(deepOceanDay, midOceanDay, midFrac);
    waterBodyDay = mix(waterBodyDay, shallowTurqDay, shallowFrac * 0.85);

    // Shimmering refracted sandy seabed + animated sunlit underwater caustics in the clear shallows!
    float caustics1 = vNoise2(wp * 0.34 + vec2(uTime * 0.55, -uTime * 0.42));
    float caustics2 = vNoise2(wp * 0.42 - vec2(uTime * 0.48, uTime * 0.36));
    float caustics = pow(1.0 - abs(caustics1 - caustics2), 6.0) * shallowFrac * (1.0 - shadowMask * 0.7);
    vec3 refractedSand = wetSandCol * (0.95 + 0.55 * caustics) * (daySunLand + daySkyLand * 0.6);
    waterBodyDay = mix(waterBodyDay, refractedSand, pow(shallowFrac, 2.2) * 0.62);

    // Subsurface tropical turquoise wave-crest translucency when backlit by the sun!
    float sssWave = pow(clamp(dot(viewDir, sunDir), 0.0, 1.0), 3.0) * smoothstep(0.0, 0.45, wC.x + 0.15) * (1.0 - shadowMask * 0.7);
    waterBodyDay += vec3(0.04, 0.42, 0.38) * sssWave * 0.55 * uSunIntensity;

    // Night ocean body: deep velvety midnight-navy with cool lunar subsurface shimmer
    vec3 deepOceanNight = vec3(0.003, 0.010, 0.028);
    vec3 shallowNight   = vec3(0.012, 0.045, 0.075);
    vec3 waterBodyNight = mix(deepOceanNight, shallowNight, shallowFrac * 0.75);
    vec3 waterBody = mix(waterBodyDay, waterBodyNight, uNightFactor);

    // Physical Schlick Fresnel sky & cloud reflection across the undulating wave facets!
    float ndotv = clamp(dot(waterN, toCam), 0.0, 1.0);
    float fresnel = 0.03 + 0.97 * pow(1.0 - ndotv, 4.5);
    vec3 reflDir = reflect(viewDir, waterN);
    reflDir.y = abs(reflDir.y) + 0.018;
    vec3 skyRefl = computeSkyAtmosphere(normalize(reflDir), sunDir);
    // Subtle reflected cloud luminance on water surface
    vec3 waterColor = mix(waterBody, skyRefl * mix(1.05, 1.38, uNightFactor), clamp(fresnel * mix(0.88, 0.94, uNightFactor), 0.0, 0.95));

    // Sparkling Diamond Sun Glitter Path (Day) & Shimmering Silver Moon Glitter Path (Night)!
    vec3 halfW = normalize(activeLightDir + toCam);
    float specWide  = pow(max(dot(waterN, halfW), 0.0), mix(36.0, 42.0, uNightFactor));
    float specSharp = pow(max(dot(waterN, halfW), 0.0), mix(260.0, 320.0, uNightFactor));
    vec3 dayGlitter   = vec3(1.0, 0.95, 0.84) * (specWide * 0.28 + specSharp * 2.6) * uSunIntensity;
    vec3 nightGlitter = vec3(0.68, 0.84, 1.00) * (specWide * 0.24 + specSharp * 2.15);
    waterColor += mix(dayGlitter, nightGlitter, uNightFactor) * (1.0 - shadowMask * 0.85);

    // Animated Breaking Shoreline Surf Foam + Reactive Impact Splash Whitewater Rings!
    float foamNoise = fbm2(wp * 0.28 + vec2(uTime * 0.22, -uTime * 0.18));
    float shoreFoamLine = smoothstep(5.5, 0.0, waterDepth) * smoothstep(0.28, 0.68, foamNoise + 0.22);
    float breakingWaveFoam = smoothstep(0.22, 0.85, wC.y * (0.65 + 0.55 * foamNoise));
    float whitecapFoam = smoothstep(0.34, 0.72, wC.x * 1.1 + foamNoise * 0.45) * smoothstep(25.0, 120.0, waterDepth) * clamp(uWindStrength * 0.5, 0.0, 0.85);
    float totalFoam = clamp(shoreFoamLine * 0.95 + breakingWaveFoam * 0.92 + whitecapFoam * 0.45, 0.0, 1.0);

    vec3 foamDay   = vec3(0.95, 0.98, 1.0) * (0.68 + 0.38 * max(dot(waterN, sunDir), 0.0) * uSunIntensity) * (1.0 - shadowMask * 0.42);
    vec3 foamNight = vec3(0.32, 0.44, 0.64) * (0.45 + 0.55 * max(dot(waterN, moonDir), 0.0)) + vec3(0.14, 0.18, 0.26);
    waterColor = mix(waterColor, mix(foamDay, foamNight, uNightFactor), totalFoam);

    finalSurface = mix(landColor, waterColor, waterBlend);
  }

  // Seamless atmospheric horizon mist blending ocean cleanly into the sky dome
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  float sunHorizAlign = pow(max(dot(horizonDir, sunDir), 0.0), 5.0);
  horizonMist += vec3(0.20, 0.16, 0.10) * sunHorizAlign * uSunIntensity * (1.0 - uNightFactor);

  float fogFactor = 1.0 - exp(-pow(dist * 0.00044, 1.35));
  vec3 finalColor = mix(finalSurface, horizonMist, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(finalColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Real-Time Wind Physics Vertex Shader for ALL Broadleaf Tree Leaves, Roadside Bushes & Blossoms!
 * - Traveling spatial wind gust pressure waves sweep across world XZ in uWindDir
 * - Height & tip flexibility weight (`uv.y` & local elevation) keeps stems anchored while leaves sway & flutter realistically!
 */
export const WIND_LEAF_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uWindStrength;
uniform vec2 uWindDir;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec3 wp = worldPosition.xyz;

  // Height-based trunk/canopy flex + sprig-tip wind flutter (anchored near base y ~ 0.4m)
  float heightFlex = clamp((wp.y - 0.35) * 0.16, 0.08, 1.0);
  float tipFlex = clamp(1.0 - uv.y * 0.72, 0.25, 1.0);
  vec2 wd = normalize(uWindDir + vec2(0.0001));
  vec2 wr = vec2(-wd.y, wd.x);

  float gustPhase = dot(wp.xz, wd) * 0.055 - uTime * (1.45 + 0.55 * uWindStrength);
  float gust = 0.65 + 0.45 * sin(gustPhase) + 0.25 * cos(gustPhase * 1.9 + wp.x * 0.03);
  float primarySway = sin(uTime * 2.1 + dot(wp.xz, vec2(0.14, 0.11))) * 0.16 * uWindStrength * gust;
  float leafFlutter = sin(uTime * 6.8 + wp.x * 2.3 + wp.z * 1.9 + wp.y * 3.1) * 0.055 * uWindStrength;

  vec2 dispXZ = wd * (primarySway + 0.09 * uWindStrength * gust) * heightFlex * tipFlex
              + wr * (leafFlutter * heightFlex * tipFlex);
  wp.xz += dispXZ;
  wp.y += cos(uTime * 5.2 + wp.x * 1.7 + wp.z * 2.1) * 0.032 * uWindStrength * tipFlex;

  vWorldPos = wp;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

/**
 * Wind-Animated Vertex Shader for Ornamental Multi-Petal Flower Blossoms (preserves per-vertex color!)
 */
export const WIND_FLOWER_VERTEX_SHADER = /* glsl */ `
attribute vec3 color;

uniform float uTime;
uniform float uWindStrength;
uniform vec2 uWindDir;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vUv = uv;
  vColor = color;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec3 wp = worldPosition.xyz;

  float heightFlex = clamp((wp.y - 0.35) * 0.16, 0.08, 1.0);
  vec2 wd = normalize(uWindDir + vec2(0.0001));
  vec2 wr = vec2(-wd.y, wd.x);

  float gustPhase = dot(wp.xz, wd) * 0.055 - uTime * (1.45 + 0.55 * uWindStrength);
  float gust = 0.65 + 0.45 * sin(gustPhase);
  float sway = sin(uTime * 2.1 + dot(wp.xz, vec2(0.14, 0.11))) * 0.15 * uWindStrength * gust;
  float flutter = sin(uTime * 6.8 + wp.x * 2.3 + wp.z * 1.9) * 0.048 * uWindStrength;

  wp.xz += (wd * (sway + 0.08 * uWindStrength * gust) + wr * flutter) * heightFlex;
  wp.y += cos(uTime * 5.0 + wp.x * 1.6 + wp.z * 1.9) * 0.028 * uWindStrength * heightFlex;

  vWorldPos = wp;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

/**
 * Dedicated Coastal Coconut Palm Frond Wind-Physics Vertex Shader:
 * - `uv.y` runs 0.0 (crown hub — rigidly anchored!) to 1.0 (arching frond tip — maximum sweeping breeze sway!)
 * - `abs(uv.x - 0.5) * 2.0` drives fast realistic individual pinnate leaflet flutter along the frond edges!
 */
export const PALM_FROND_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uWindStrength;
uniform vec2 uWindDir;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec3 wp = worldPosition.xyz;

  float tipWeight = pow(clamp(uv.y, 0.0, 1.0), 1.45);
  float edgeWeight = abs(uv.x - 0.5) * 2.0;

  vec2 wd = normalize(uWindDir + vec2(0.0001));
  vec2 wr = vec2(-wd.y, wd.x);

  // Sweeping ocean breeze gusts pushing whole arching palm fronds with elastic spring-back!
  float gustPhase = dot(wp.xz, wd) * 0.025 - uTime * (1.35 + 0.45 * uWindStrength);
  float gust = 0.72 + 0.48 * sin(gustPhase) + 0.24 * sin(gustPhase * 2.15 + 1.3);

  float bendMag = (0.42 + 0.34 * sin(uTime * 1.85 + wp.x * 0.06 + wp.z * 0.05)) * uWindStrength * gust * tipWeight;
  float tipBob  = sin(uTime * 2.65 + wp.x * 0.11 + wp.z * 0.09) * 0.28 * uWindStrength * tipWeight;
  float leafletFlutter = sin(uTime * 7.8 + uv.y * 14.0 + wp.x * 0.8 + wp.z * 0.7) * 0.11 * uWindStrength * edgeWeight * (0.35 + 0.65 * tipWeight);

  wp.xz += wd * bendMag + wr * (leafletFlutter * 0.85);
  wp.y  += tipBob - abs(bendMag) * 0.18 + leafletFlutter * 0.65;

  vWorldPos = wp;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

export const PALM_FROND_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uPalmFrondMap;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec4 tex = texture2D(uPalmFrondMap, vUv);
  if (tex.a < 0.38) discard;

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  // Natural tropical palm tonal diversity (sun-kissed golden tips vs deep emerald rachis)
  float toneVar = texture(uCloudNoise3D, vWorldPos * 0.04).r;
  vec3 palmTint = mix(vec3(0.86, 0.98, 0.80), vec3(1.10, 1.06, 0.78), toneVar * 0.65 + vUv.y * 0.35);
  vec3 albedo = tex.rgb * palmTint;

  float ndotl = max(dot(N, sunDir), 0.0);
  float wrapSun = max((dot(N, sunDir) + 0.52) / 1.52, 0.0);
  float backLight = pow(clamp(dot(viewDir, sunDir), 0.0, 1.0), 2.2) * 0.52;
  vec3 halfDay = normalize(sunDir + toCam);
  float waxySheen = pow(max(dot(N, halfDay), 0.0), 34.0) * 0.24;

  vec3 dayLit = albedo * (
      vec3(1.24, 1.15, 0.94) * (ndotl * 0.65 + wrapSun * 0.55) * uSunIntensity
    + mix(vec3(0.12, 0.20, 0.14), vec3(0.36, 0.54, 0.72), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * 0.78
  ) + albedo * vec3(0.48, 0.62, 0.14) * backLight * uSunIntensity
    + vec3(0.95, 0.98, 0.85) * waxySheen * uSunIntensity;

  float wrapMoon = max((dot(N, moonDir) + 0.48) / 1.48, 0.0);
  vec3 halfMoon = normalize(moonDir + toCam);
  float moonSheen = pow(max(dot(N, halfMoon), 0.0), 40.0) * 0.18;
  vec3 nightLit = albedo * (
      vec3(0.18, 0.28, 0.48) * wrapMoon
    + vec3(0.032, 0.055, 0.095)
  ) + vec3(0.55, 0.75, 1.0) * moonSheen;

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  horizonMist += vec3(0.20, 0.16, 0.10) * pow(max(dot(horizonDir, sunDir), 0.0), 5.0) * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00046, 1.35));

  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
