/**
 * Shared GLSL utilities for multi-altitude, independently separated 3D volumetric IRL clouds,
 * physical Rayleigh/Mie clear blue sky palette, and physically-grounded 3D cloud-impact shockwaves.
 */
export const CLOUD_COMMON_GLSL = /* glsl */ `
#define MAX_IMPACTS 4
#define CLOUD_BASE 110.0
#define CLOUD_TOP 490.0
#define CLOUD_THICKNESS (CLOUD_TOP - CLOUD_BASE)

uniform highp sampler3D uCloudNoise3D;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uNightFactor;
uniform float uNightLightIntensity;
uniform float uCloudCoverage;
uniform float uCloudSpeed;
uniform vec4 uImpactPosRadius[MAX_IMPACTS]; // xyz = head world pos, w = current radius
uniform vec4 uImpactParams[MAX_IMPACTS];    // x = strength, y = progress, z = ringWidth, w = swirl
uniform vec3 uImpactPrevPos[MAX_IMPACTS];   // xyz = trailing tail world pos for wake carving

float remap(float val, float inMin, float inMax, float outMin, float outMax) {
  return outMin + (clamp(val, inMin, inMax) - inMin) * (outMax - outMin) / max(inMax - inMin, 1e-5);
}

// Distance from world point p to line segment [a, b] for moving cloud-smash wake tunnels
float distToSegment(vec3 p, vec3 a, vec3 b, out vec3 closest) {
  vec3 ab = b - a;
  float denom = dot(ab, ab);
  float t = denom > 1e-4 ? clamp(dot(p - a, ab) / denom, 0.0, 1.0) : 1.0;
  closest = a + ab * t;
  return length(p - closest);
}

/**
 * Computes physical Rayleigh + Mie sky gradient for both vivid cobalt-blue Day
 * and deep velvety astronomical indigo Night with lunar atmospheric glow + warm city skyglow.
 */
vec3 computeSkyAtmosphere(vec3 rayDir, vec3 sunDir) {
  float y = max(rayDir.y, 0.0);
  float sunDot = max(dot(rayDir, sunDir), 0.0);

  // DAY: Calibrated in linear space for ACES Filmic: vivid photographic cobalt-azure blue sky
  vec3 zenithColor  = vec3(0.010, 0.095, 0.52);
  vec3 midSkyColor  = vec3(0.048, 0.305, 0.84);
  vec3 horizonColor = vec3(0.42,  0.70,  0.97);

  vec3 daySky = mix(horizonColor, midSkyColor, pow(clamp(y * 2.65, 0.0, 1.0), 0.54));
  daySky = mix(daySky, zenithColor, pow(clamp(y, 0.0, 1.0), 0.70));

  float horizonBand = exp(-y * 17.5);
  daySky = mix(daySky, vec3(0.76, 0.89, 0.99), horizonBand * 0.56);

  float sunHorizonGlow = pow(sunDot, 5.0) * exp(-y * 3.8);
  daySky += vec3(0.28, 0.21, 0.11) * sunHorizonGlow;

  if (uNightFactor <= 0.001) {
    return daySky;
  }

  // NIGHT: Deep astronomical velvet midnight-indigo zenith -> rich navy mid-sky -> subtle glowing horizon
  vec3 moonDir = normalize(uMoonDir);
  float moonDot = max(dot(rayDir, moonDir), 0.0);

  vec3 nightZenith  = vec3(0.0007, 0.0018, 0.0085);
  vec3 nightMid     = vec3(0.0028, 0.0082, 0.026);
  vec3 nightHorizon = vec3(0.010,  0.021,  0.052);

  vec3 nightSky = mix(nightHorizon, nightMid, pow(clamp(y * 2.9, 0.0, 1.0), 0.52));
  nightSky = mix(nightSky, nightZenith, pow(clamp(y, 0.0, 1.0), 0.65));

  // Delicate silvery lunar atmospheric Mie scattering glow around the full moon
  float moonScatterWide  = pow(moonDot, 5.0) * 0.028;
  float moonScatterInner = pow(moonDot, 28.0) * 0.048;
  nightSky += vec3(0.45, 0.66, 1.0) * (moonScatterWide + moonScatterInner);

  // Warm golden-amber metropolitan skyglow hugging the distant horizon
  float citySkyglow = exp(-y * 12.5) * 0.72 + exp(-y * 30.0) * 0.35;
  nightSky += vec3(0.045, 0.024, 0.008) * citySkyglow * uNightLightIntensity;

  return mix(daySky, nightSky, uNightFactor);
}

/**
 * Evaluates 3D cloud-impact displacement & shockwave torus density modulation.
 * Returns vec3(carveSubtract, shockwaveAdd, rimEnergyBoost) and warps p in-place for swirling turbulence.
 */
vec3 evaluateImpactField(inout vec3 p) {
  float totalCarve = 0.0;
  float totalRing = 0.0;
  float totalRimGlow = 0.0;

  for (int i = 0; i < MAX_IMPACTS; i++) {
    vec4 params = uImpactParams[i];
    float strength = params.x;
    if (strength <= 0.001) continue;

    vec4 headRadius = uImpactPosRadius[i];
    float radius = max(headRadius.w, 1.0);
    float ringWidth = max(params.z, 1.0);
    float swirl = params.w;

    vec3 closest;
    float d = distToSegment(p, uImpactPrevPos[i], headRadius.xyz, closest);

    if (d > radius + ringWidth * 2.5) continue;

    vec3 rel = p - closest;
    vec3 radialDir = rel / max(d, 0.001);

    // Organic 3D billowing turbulence along the shockwave edge
    float blastNoise = texture(uCloudNoise3D, p * 0.0062 + vec3(0.0, -uTime * 0.08, 0.0)).g * 2.0 - 1.0;
    float noisyDist = d + blastNoise * ringWidth * 0.65;

    // 1. Crisp cavity carve punches a clear blue-sky tunnel straight through the smashed cloud
    float cavity = 1.0 - smoothstep(radius * 0.42, radius * 1.04, noisyDist);
    totalCarve += cavity * strength * 2.35;

    // 2. Compressed shockwave torus collar around the blast perimeter (only amplifies real displaced vapor!)
    float ringDist = abs(noisyDist - radius * 1.08);
    float ring = exp(-pow(ringDist / (ringWidth * 0.60), 2.0));
    totalRing += ring * strength * 1.15;
    totalRimGlow += ring * strength * 1.2;

    // 3. Radial outward push + swirling vortex curl along the shockfront
    vec3 tangent = normalize(cross(radialDir, vec3(0.0, 1.0, 0.05)) + vec3(0.001));
    float pushFalloff = exp(-pow(d / (radius * 1.45), 2.0));
    p -= radialDir * (pushFalloff * ringWidth * 0.85 * strength);
    p += tangent * (ring * swirl * ringWidth * 0.72 * strength);
  }

  return vec3(totalCarve, totalRing, totalRimGlow);
}

/**
 * Samples one sculpted, organically separated 3D cumulus layer with wide per-cloud altitude scatter
 * so individual clouds float independently at varied heights with generous blue sky between them.
 */
float sampleCloudLayer(
  vec3 p,
  float curvedY,
  float layerMinY,
  float layerMaxY,
  vec3 seedOffset,
  float windMult,
  float weatherScale,
  float shapeScale,
  float coverageBias,
  bool highDetail
) {
  vec3 wind = vec3(uTime * 7.0 * uCloudSpeed * windMult, 0.0, uTime * 2.2 * uCloudSpeed * windMult);
  vec3 q = p + wind + seedOffset;

  // Single 3D weather fetch drives both wide per-cloud altitude scatter (+/- 58m) and island separation
  vec2 wuv = q.xz * weatherScale;
  vec4 wSample = texture(uCloudNoise3D, vec3(wuv.x, 0.29, wuv.y));
  float altJitter = (wSample.b - 0.5) * 116.0;
  float localY = curvedY + altJitter;
  float h = (localY - layerMinY) / max(layerMaxY - layerMinY, 1.0);
  if (h <= 0.0 || h >= 1.0) {
    return 0.0;
  }

  // Distinct sculptural cumulus clusters separated by crisp clear blue sky avenues
  float weather = wSample.a * 0.62 + wSample.g * 0.38;

  float thresh = mix(0.71, 0.25, clamp(uCloudCoverage + coverageBias, 0.0, 1.0));
  float islandMask = remap(weather, thresh, thresh + 0.28, 0.0, 1.0);
  if (islandMask <= 0.001) {
    return 0.0;
  }

  // Sculpted cumulus height profile: crisp flat condensation base + tall billowing cauliflower summits
  float baseGrad = smoothstep(0.0, 0.14, h);
  float topCap = mix(0.44, 1.0, islandMask);
  float topGrad = 1.0 - smoothstep(topCap * 0.38, topCap, h);
  float heightProfile = baseGrad * topGrad;

  // 3D Nubis Perlin-Worley cauliflower dome sculpting (rich solid interiors + crisp puffy lobes)
  vec4 shapeSample = texture(uCloudNoise3D, q * vec3(shapeScale, shapeScale * 1.32, shapeScale));
  float baseCloud = remap(shapeSample.r, (1.0 - islandMask) * 0.74, 1.0, 0.0, 1.0) * heightProfile;
  float density = clamp(baseCloud * 1.85, 0.0, 1.0);

  if (highDetail && density > 0.002) {
    vec4 detailSample = texture(
      uCloudNoise3D,
      q * vec3(shapeScale * 3.7, shapeScale * 4.3, shapeScale * 3.7) + vec3(0.0, -uTime * 0.015 * uCloudSpeed, 0.0)
    );
    float highFreq = detailSample.g * 0.60 + detailSample.b * 0.40;
    // Crisp billowing cauliflower tufts at sunlit tops, delicate wispy erosion along undersides
    float detailMod = mix(highFreq, 1.0 - highFreq, smoothstep(0.16, 0.70, h));
    density = remap(density, detailMod * 0.40, 1.0, 0.0, 1.0);
  }

  return clamp(density, 0.0, 1.0);
}

/**
 * Multi-altitude 3D Volumetric Cloud Density Sampler:
 * Combines independent low fair-weather cumulus puffs + higher towering mid-altitude cumulus/altocumulus
 * with wide per-cloud height scatter, generous blue-sky gaps, and physically-grounded 3D impact shockwaves.
 */
float sampleCloudDensity(vec3 worldPos, bool highDetail, out float impactRimEnergy) {
  impactRimEnergy = 0.0;

  // Gentle planetary curvature drops far clouds naturally toward the horizon
  float horizDistSq = dot(worldPos.xz, worldPos.xz);
  float curvedY = worldPos.y + horizDistSq * 0.000010;
  float globalH = (curvedY - CLOUD_BASE) / CLOUD_THICKNESS;

  if (globalH <= 0.0 || globalH >= 1.0) {
    return 0.0;
  }

  // Apply 3D cloud-impact shockwave & swirling advection field
  vec3 p = worldPos;
  vec3 impactMod = evaluateImpactField(p);

  // Layer 1: Lower fair-weather puffy cumulus tufts (varied heights ~118..255m +/- 58m, well-separated!)
  float lowCumulus = 0.0;
  if (curvedY >= 60.0 && curvedY <= 315.0) {
    lowCumulus = sampleCloudLayer(
      p,
      curvedY,
      118.0,
      255.0,
      vec3(180.0, 0.0, -420.0),
      0.85,
      0.00056,
      0.00138,
      -0.02,
      highDetail
    );
  }

  // Layer 2: Higher mid-troposphere sculpted towering cumulus (~295..485m +/- 58m, rotated & faster wind!)
  float highCumulus = 0.0;
  if (curvedY >= 235.0 && curvedY <= 545.0) {
    vec3 pUpper = vec3(p.x * 0.80 - p.z * 0.60, p.y, p.x * 0.60 + p.z * 0.80);
    highCumulus = sampleCloudLayer(
      pUpper,
      curvedY,
      295.0,
      485.0,
      vec3(-560.0, 0.0, 310.0),
      1.45,
      0.00044,
      0.00112,
      0.02,
      highDetail
    );
  }

  float baseDensity = max(lowCumulus, highCumulus * 0.96);

  // Physically-grounded impact compression: shockwave ring only compresses & illuminates REAL displaced cloud vapor
  // (never spawns artificial floating white bubbles in empty blue sky!)
  float localCloudPresence = smoothstep(0.006, 0.16, baseDensity);
  impactRimEnergy = impactMod.z * localCloudPresence;
  float density = baseDensity + impactMod.y * localCloudPresence * 0.85 - impactMod.x;

  // Smooth extreme-horizon distance fade
  float distFade = 1.0 - smoothstep(2800.0, 5600.0, length(worldPos.xz));
  return clamp(density * distFade, 0.0, 1.0);
}
`;
