import { CLOUD_COMMON_GLSL } from "./cloudCommon.glsl";

export const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uRaySteps;
uniform float uSunIntensity;

varying vec3 vWorldPos;

// Interleaved Gradient Noise for clean, temporal-stable ray jitter (zero slice banding)
float ignNoise(vec2 pixelCoord) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(pixelCoord, magic.xy)));
}

// Henyey-Greenstein phase function for realistic Mie forward/back scattering in clouds
float henyeyGreenstein(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0001);
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
}

// Dual-lobe HG: blazing forward silver-lining rims + rich creamy sunlit cumulus domes
float cloudPhase(float cosTheta) {
  float forwardSharp = henyeyGreenstein(cosTheta, 0.82);
  float forwardSoft  = henyeyGreenstein(cosTheta, 0.34);
  float backSoft     = henyeyGreenstein(cosTheta, -0.25);
  return mix(mix(backSoft, forwardSoft, 0.70), forwardSharp, 0.36);
}

// 3-step exponential directional sun light march for deep, dimensional cumulus self-shadowing
float marchSunTransmittance(vec3 pos, vec3 sunDir) {
  float opticalDepth = 0.0;
  float dummyRim = 0.0;

  opticalDepth += sampleCloudDensity(pos + sunDir * 14.0, false, dummyRim) * 20.0;
  opticalDepth += sampleCloudDensity(pos + sunDir * 42.0, false, dummyRim) * 44.0;
  opticalDepth += sampleCloudDensity(pos + sunDir * 96.0, false, dummyRim) * 76.0;

  return opticalDepth * 0.022;
}

/**
 * Radiant, photorealistic, limb-darkened IMAX-grade sun with rich golden Mie aureole,
 * velvety solar corona, delicate optical sunburst rays, and tight golden anamorphic shimmer.
 */
vec3 renderPhotorealisticSun(vec3 rayDir, vec3 sunDir, float cloudTransmittance) {
  float cosTheta = clamp(dot(rayDir, sunDir), -1.0, 1.0);
  float angle = acos(cosTheta);

  // 1. Limb-darkened incandescent photosphere disc (blazing white-gold core -> molten amber rim)
  float discRadius = 0.0215;
  float rNorm = clamp(angle / discRadius, 0.0, 1.0);
  float mu = sqrt(max(1.0 - rNorm * rNorm, 0.0));
  float limb = 0.30 + 0.70 * pow(mu, 0.48);
  float discMask = 1.0 - smoothstep(discRadius * 0.84, discRadius * 1.08, angle);
  vec3 discColor = mix(vec3(1.0, 0.72, 0.30), vec3(1.0, 0.995, 0.95), limb);
  vec3 sunDisc = discColor * discMask * (24.0 * limb) * cloudTransmittance;

  // 2. Multi-tiered Mie solar aureole & atmospheric golden corona
  float moltenRim   = exp(-angle * 30.0);
  float innerCorona = exp(-angle * 10.0);
  float silkyBloom  = exp(-angle * 3.1);

  vec3 coronaColor =
      vec3(1.0, 0.92, 0.70) * moltenRim   * 3.6 * mix(0.20, 1.0, cloudTransmittance)
    + vec3(1.0, 0.81, 0.50) * innerCorona * 0.94 * mix(0.30, 1.0, cloudTransmittance)
    + vec3(0.98, 0.85, 0.64) * silkyBloom * 0.19;

  // 3. Delicate cinema optical diffraction sunburst + focused golden anamorphic shimmer
  vec3 upRef = abs(sunDir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 sunRight = normalize(cross(upRef, sunDir));
  vec3 sunUp = cross(sunDir, sunRight);
  vec2 sunPlane = vec2(dot(rayDir, sunRight), dot(rayDir, sunUp));
  float phi = atan(sunPlane.y, sunPlane.x);

  float star6  = pow(abs(cos(phi * 3.0 + 0.22)), 26.0);
  float star12 = pow(abs(cos(phi * 6.0 - 0.14)), 38.0);
  float rayFalloff = exp(-angle * 12.0) * smoothstep(discRadius * 0.6, discRadius * 1.8, angle);
  // Focused golden lens shimmer near the sun (does not streak hard across screen edges)
  float anamorphic = exp(-abs(sunPlane.y) * 95.0) * exp(-abs(sunPlane.x) * 14.0);
  float anamorphicFine = exp(-abs(sunPlane.y) * 230.0) * exp(-abs(sunPlane.x) * 16.0);

  vec3 opticalFlare = (
      vec3(1.0, 0.92, 0.72) * (star6 * 0.58 + star12 * 0.28) * rayFalloff
    + vec3(1.0, 0.86, 0.60) * anamorphic * 0.32
    + vec3(1.0, 0.96, 0.84) * anamorphicFine * 0.45
  ) * cloudTransmittance;

  // 4. Subtle warm optical halo ring
  float ringInner = exp(-pow((angle - 0.115) / 0.018, 2.0)) * 0.045 * cloudTransmittance;
  vec3 subtleHalo = vec3(1.0, 0.93, 0.78) * ringInner;

  return (sunDisc + coronaColor + opticalFlare + subtleHalo) * uSunIntensity;
}

/**
 * Crisp multi-layer astronomical starfield + delicate Milky Way dust band across the night dome.
 */
vec3 renderNightStars(vec3 rayDir, vec3 moonDir, float cloudTransmittance) {
  if (uNightFactor <= 0.001 || rayDir.y <= 0.01) return vec3(0.0);

  float horizonFade = smoothstep(0.02, 0.24, rayDir.y);
  // Suppress stars inside the moon's disc & intense immediate glare
  float moonAngle = acos(clamp(dot(rayDir, moonDir), -1.0, 1.0));
  float moonGlareMask = smoothstep(0.042, 0.13, moonAngle);

  // Spherical star grid hash (2 octaves: bright hero stars + dense pinpoint backdrop)
  vec3 p1 = rayDir * 210.0;
  vec3 id1 = floor(p1);
  vec3 f1 = fract(p1) - 0.5;
  vec3 h1 = fract(sin(vec3(
    dot(id1, vec3(127.1, 311.7, 74.7)),
    dot(id1, vec3(269.5, 183.3, 246.1)),
    dot(id1, vec3(113.5, 271.9, 124.6))
  )) * 43758.5453);
  vec3 off1 = (h1 - 0.5) * 0.62;
  float d1 = length(f1 - off1);
  float starPresence1 = step(0.955, h1.x);
  float twinkle1 = 0.72 + 0.28 * sin(uTime * (2.4 + h1.y * 4.5) + h1.z * 62.8);
  float brightStar = exp(-d1 * d1 * 95.0) * starPresence1 * (0.65 + 1.65 * pow(h1.y, 2.0)) * twinkle1;

  vec3 p2 = rayDir * 410.0;
  vec3 id2 = floor(p2);
  vec3 f2 = fract(p2) - 0.5;
  vec3 h2 = fract(sin(vec3(
    dot(id2, vec3(157.3, 241.9, 91.3)),
    dot(id2, vec3(313.1, 129.7, 211.7)),
    dot(id2, vec3(97.7,  283.1, 173.9))
  )) * 29713.2187);
  float d2 = length(f2 - (h2 - 0.5) * 0.58);
  float starPresence2 = step(0.925, h2.x);
  float fineStar = exp(-d2 * d2 * 110.0) * starPresence2 * (0.28 + 0.62 * h2.y);

  // Realistic astronomical star color temperature (cool sapphire-white -> ivory -> warm gold)
  vec3 starTemp1 = mix(vec3(0.68, 0.82, 1.0), vec3(1.0, 0.88, 0.68), h1.z);
  vec3 starTemp2 = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.94, 0.82), h2.z);

  // Subtle diagonal Milky Way stardust band high across the velvet sky
  vec3 galAxis = normalize(vec3(0.46, 0.28, 0.84));
  float galBand = exp(-pow(dot(rayDir, galAxis) * 4.2, 2.0));
  float galDust = texture(uCloudNoise3D, rayDir * 2.8 + vec3(0.15, 0.35, 0.22)).r;
  float galRift = texture(uCloudNoise3D, rayDir * 6.5).g;
  vec3 milkyWay = vec3(0.018, 0.028, 0.056) * galBand * smoothstep(0.28, 0.85, galDust) * (0.55 + 0.45 * galRift);

  vec3 stars = (starTemp1 * brightStar * 2.25 + starTemp2 * fineStar * 1.15 + milkyWay);
  return stars * horizonFade * moonGlareMask * cloudTransmittance * uNightFactor;
}

/**
 * Photorealistic full moon with procedural lunar maria (dark basalt seas), highland craters,
 * delicate Tycho ejecta glow, spherical limb shading, silvery atmospheric corona, and 22-deg ice halo!
 */
vec3 renderPhotorealisticMoon(vec3 rayDir, vec3 moonDir, float cloudTransmittance) {
  if (uNightFactor <= 0.001) return vec3(0.0);

  float cosTheta = clamp(dot(rayDir, moonDir), -1.0, 1.0);
  float angle = acos(cosTheta);

  vec3 upRef = abs(moonDir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 moonRight = normalize(cross(upRef, moonDir));
  vec3 moonUp = cross(moonDir, moonRight);

  // Crisp telephoto full moon disc (radius ~0.039 rad — commanding, unmistakable, with clear maria & craters!)
  float discRadius = 0.039;
  float discMask = 1.0 - smoothstep(discRadius * 0.94, discRadius * 1.03, angle);

  vec3 moonDisc = vec3(0.0);
  if (discMask > 0.001) {
    vec2 localP = vec2(dot(rayDir, moonRight), dot(rayDir, moonUp)) / discRadius;
    float r2 = dot(localP, localP);
    float z = sqrt(max(1.0 - r2, 0.0));
    vec3 surfN = normalize(vec3(localP.x, localP.y, z));

    // Procedural lunar maria (dark basaltic basins) + bright highland regolith using hardware 3D noise
    float mareBroad = texture(uCloudNoise3D, surfN * 0.95 + vec3(0.32, 0.41, 0.18)).r;
    float mareShape = texture(uCloudNoise3D, surfN * 2.25 + vec3(0.68, 0.19, 0.54)).g;
    float craters   = texture(uCloudNoise3D, surfN * 6.2  + vec3(0.11, 0.77, 0.39)).b;
    float microReg  = texture(uCloudNoise3D, surfN * 13.5 + vec3(0.45, 0.21, 0.83)).a;

    // Classic asymmetric maria distribution (rich dark basins on upper-left & center-right)
    float basinBias = smoothstep(-0.32, 0.52, surfN.y * 0.55 - surfN.x * 0.35 + 0.18);
    float mariaMask = smoothstep(0.36, 0.68, mareBroad * 0.62 + mareShape * 0.38 + basinBias * 0.16);

    // Subtle Tycho-like bright southern crater & radial ejecta rays
    vec2 tychoRel = localP - vec2(-0.16, -0.50);
    float tychoD = length(tychoRel);
    float tychoAngle = atan(tychoRel.y, tychoRel.x);
    float tychoRays = pow(max(sin(tychoAngle * 7.0 + 0.8) * 0.5 + 0.5, 0.0), 4.0) * exp(-tychoD * 3.8);
    float tychoCore = exp(-tychoD * tychoD * 180.0);

    vec3 highlandCol = vec3(0.92, 0.94, 0.98);
    vec3 mariaCol    = vec3(0.20, 0.24, 0.31);
    vec3 albedo = mix(highlandCol, mariaCol, mariaMask * 0.88);
    albedo *= mix(0.78, 1.15, craters * 0.65 + microReg * 0.35);
    albedo += vec3(0.18, 0.20, 0.24) * (tychoCore * 0.8 + tychoRays * 0.32);

    // Subtle waxing-full spherical shading (slight sculpted shadow along the far left limb)
    vec3 lunarSun = normalize(vec3(0.32, 0.18, 0.93));
    float ndotl = max(dot(surfN, lunarSun), 0.0);
    float limbShade = mix(0.58, 1.0, pow(z, 0.36)) * (0.18 + 0.82 * pow(ndotl, 0.72));

    // Calibrated peak radiance (1.42) so ACES Filmic preserves crisp dark lunar maria without blowing out!
    moonDisc = albedo * limbShade * 1.42 * discMask * cloudTransmittance;
  }

  // Silvery-blue atmospheric lunar corona & delicate 22-deg lunar ice-crystal halo (kept outside disc!)
  float outsideDisc = smoothstep(discRadius * 0.88, discRadius * 1.18, angle);
  float innerGlow = exp(-max(angle - discRadius, 0.0) * 24.0) * outsideDisc;
  float midCorona = exp(-angle * 7.5);
  float wideVeil  = exp(-angle * 3.0);
  float iceHalo   = exp(-pow((angle - 0.175) / 0.022, 2.0)) * 0.042;

  vec3 corona =
      vec3(0.84, 0.91, 1.00) * innerGlow * 0.38 * mix(0.20, 1.0, cloudTransmittance)
    + vec3(0.48, 0.68, 1.00) * midCorona * 0.16 * mix(0.35, 1.0, cloudTransmittance)
    + vec3(0.25, 0.42, 0.78) * wideVeil  * 0.042
    + vec3(0.58, 0.76, 1.00) * iceHalo   * mix(0.35, 1.0, cloudTransmittance);

  return (moonDisc + corona) * uNightFactor;
}

/**
 * Delicate high-altitude wind-sheared ice-crystal cirrus filaments (y = 840).
 */
vec4 renderHighCirrus(vec3 rayOrigin, vec3 rayDir, vec3 sunDir) {
  if (rayDir.y <= 0.04) return vec4(0.0);

  float t = (840.0 - rayOrigin.y) / rayDir.y;
  if (t <= 0.0 || t > 18000.0) return vec4(0.0);

  vec2 uv = (rayOrigin.xz + rayDir.xz * t) * 0.00014;
  uv += vec2(uTime * 0.0008 * uCloudSpeed, uTime * 0.0003 * uCloudSpeed);

  vec2 stretch = vec2(uv.x * 2.8, uv.y * 0.48);
  float warp = texture(uCloudNoise3D, vec3(stretch.x, 0.62, stretch.y)).a;
  float streak = texture(uCloudNoise3D, vec3(stretch.x * 2.4 + warp * 0.35, 0.38, stretch.y * 2.4 - warp * 0.25)).r;
  float mask = smoothstep(0.60, 0.86, streak) * smoothstep(0.04, 0.24, rayDir.y);

  float sunDot = max(dot(rayDir, sunDir), 0.0);
  vec3 dayCirrus = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.95, 0.84), pow(sunDot, 3.0));

  vec3 moonDir = normalize(uMoonDir);
  float moonDot = max(dot(rayDir, moonDir), 0.0);
  vec3 nightCirrus = mix(vec3(0.06, 0.11, 0.22), vec3(0.48, 0.64, 0.92), pow(moonDot, 3.5));

  vec3 cirrusCol = mix(dayCirrus, nightCirrus, uNightFactor);
  // Less cloudy at night -> softer gossamer cirrus density
  float cirrusAlpha = mask * mix(0.24, 0.11, uNightFactor);
  return vec4(cirrusCol, cirrusAlpha);
}

void main() {
  vec3 rayOrigin = cameraPosition;
  vec3 rayDir = normalize(vWorldPos - cameraPosition);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 activeLightDir = normalize(mix(sunDir, moonDir, step(0.5, uNightFactor)));

  // 1. Vivid physical blue sky (day) or velvet astronomical indigo sky (night)
  vec3 skyColor = computeSkyAtmosphere(rayDir, sunDir);

  if (rayDir.y <= 0.001) {
    gl_FragColor = vec4(skyColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // 2. High-altitude wispy cirrus streaks behind the cumulus deck
  vec4 cirrus = renderHighCirrus(rayOrigin, rayDir, sunDir);
  skyColor = mix(skyColor, cirrus.rgb, cirrus.a);

  // 3. True 3D Multi-Altitude Volumetric Cumulus Cloud Raymarching
  float cloudTransmittance = 1.0;
  vec3 scatteredLight = vec3(0.0);
  float weightedDist = 0.0;
  float totalWeight = 0.0;

  float ySin = max(rayDir.y, 0.025);
  float tEnter = max((CLOUD_BASE - rayOrigin.y) / ySin, 0.0);
  float tExit  = min((CLOUD_TOP  - rayOrigin.y) / ySin, 5400.0);

  if (uCloudCoverage > 0.002 && tExit > tEnter && tEnter < 4800.0) {
    int steps = int(clamp(uRaySteps, 24.0, 64.0));
    float marchLen = min(tExit - tEnter, 2400.0);
    float dt = marchLen / float(steps);

    float jitter = ignNoise(gl_FragCoord.xy);
    float t = tEnter + jitter * dt;

    float cosTheta = dot(rayDir, activeLightDir);
    float phase = cloudPhase(cosTheta);

    // Day: warm golden-white sun vs cool sky-slate bellies
    vec3 dayLightCol   = vec3(1.32, 1.19, 1.01) * uSunIntensity;
    vec3 dayAmbTop     = vec3(0.42, 0.68, 1.00);
    vec3 dayShadowBly  = vec3(0.24, 0.37, 0.59);
    vec3 dayFloorBnc   = vec3(0.46, 0.58, 0.75);

    // Night: crisp silvery-blue moonlight rims + deep indigo bellies + warm amber city-light underglow!
    vec3 nightLightCol  = vec3(0.54, 0.72, 1.08);
    vec3 nightAmbTop    = vec3(0.032, 0.062, 0.145);
    vec3 nightShadowBly = vec3(0.014, 0.024, 0.056);
    vec3 nightCityBnc   = vec3(0.115, 0.066, 0.024) * uNightLightIntensity;

    vec3 lightColor    = mix(dayLightCol,  nightLightCol,  uNightFactor);
    vec3 skyAmbientTop = mix(dayAmbTop,    nightAmbTop,    uNightFactor);
    vec3 shadowBelly   = mix(dayShadowBly, nightShadowBly, uNightFactor);
    vec3 floorBounce   = mix(dayFloorBnc,  nightCityBnc,   uNightFactor);

    float tEnd = tEnter + marchLen;
    for (int i = 0; i < 64; i++) {
      if (i >= steps || t > tEnd) break;
      if (cloudTransmittance < 0.015) break;

      vec3 samplePos = rayOrigin + rayDir * t;
      float impactRim = 0.0;
      float density = sampleCloudDensity(samplePos, true, impactRim);

      if (density > 0.004) {
        float stepLen = dt * 0.72;
        float hNorm = clamp((samplePos.y + dot(samplePos.xz, samplePos.xz) * 0.000010 - CLOUD_BASE) / CLOUD_THICKNESS, 0.0, 1.0);

        float lightDepth = marchSunTransmittance(samplePos, activeLightDir);
        float beerDirect = exp(-lightDepth * 2.25);
        float beerSecond = exp(-lightDepth * 0.50) * 0.36;
        float beerDeep   = exp(-lightDepth * 0.14) * 0.11;
        float multiScatter = beerDirect + beerSecond + beerDeep;

        float powder = 1.0 - exp(-density * 7.2);
        float sunEnergy = multiScatter * mix(1.0, 0.52 + 0.68 * powder, 0.64);

        vec3 directTerm = lightColor * sunEnergy * (0.42 + phase * 2.55);
        vec3 impactHighlight = lightColor * impactRim * 0.95 * (0.65 + phase * 1.7);

        vec3 baseAmbient = mix(floorBounce, shadowBelly, smoothstep(0.0, 0.30, hNorm));
        vec3 ambientTerm = mix(baseAmbient, skyAmbientTop, smoothstep(0.22, 0.90, hNorm)) * (0.38 + 0.45 * hNorm);

        vec3 stepColor = directTerm + ambientTerm + impactHighlight;

        float sigmaT = density * 0.062;
        float stepTrans = exp(-sigmaT * stepLen);
        float stepAlpha = 1.0 - stepTrans;

        scatteredLight += cloudTransmittance * stepColor * stepAlpha;
        weightedDist += t * cloudTransmittance * stepAlpha;
        totalWeight += cloudTransmittance * stepAlpha;
        cloudTransmittance *= stepTrans;
        t += stepLen;
      } else {
        t += dt * 1.35;
      }
    }
  }

  // Subtle realistic aerial perspective on distant horizon clouds
  float avgCloudDist = totalWeight > 0.001 ? (weightedDist / totalWeight) : 3500.0;
  float aerialFog = 1.0 - exp(-max(avgCloudDist - 550.0, 0.0) * 0.00024);
  vec3 horizonTint = computeSkyAtmosphere(normalize(vec3(rayDir.x, 0.06, rayDir.z)), sunDir);
  vec3 finalCloudColor = mix(scatteredLight, horizonTint * (1.0 - cloudTransmittance), aerialFog * 0.56);

  // 4. Composite blazing Sun (day) OR twinkling Starfield + photorealistic cratered Full Moon (night)
  vec3 sunBehindClouds = renderPhotorealisticSun(rayDir, sunDir, cloudTransmittance) * (1.0 - uNightFactor);
  vec3 nightStars      = renderNightStars(rayDir, moonDir, cloudTransmittance);
  vec3 moonBehindCloud = renderPhotorealisticMoon(rayDir, moonDir, cloudTransmittance);

  float sunEdgeAlign = pow(max(dot(rayDir, sunDir), 0.0), 14.0);
  vec3 daySilverLining = vec3(1.0, 0.90, 0.72) * sunEdgeAlign * (1.0 - cloudTransmittance) * cloudTransmittance * 1.75 * uSunIntensity * (1.0 - uNightFactor);

  float moonEdgeAlign = pow(max(dot(rayDir, moonDir), 0.0), 10.0);
  vec3 moonSilverLining = vec3(0.68, 0.84, 1.0) * moonEdgeAlign * (1.0 - cloudTransmittance) * cloudTransmittance * 1.35 * uNightFactor;

  vec3 finalColor = skyColor * cloudTransmittance
                  + nightStars
                  + finalCloudColor
                  + sunBehindClouds
                  + moonBehindCloud
                  + daySilverLining
                  + moonSilverLining;

  gl_FragColor = vec4(finalColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
