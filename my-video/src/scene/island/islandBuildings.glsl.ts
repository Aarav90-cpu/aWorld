import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

/**
 * Architectural Building Opaque Material Fragment Shader (Day + Night):
 * - Flat 2D painted facade windows have been REMOVED — real 3D recessed windows, frames,
 *   sills, lintels, reflective glass panes, and 3D cantilevered balconies are now built
 *   in true 3D geometry in `islandBuildingsBuilder.ts`!
 * - Uses per-vertex albedo color (`vColor`) + `vUv.x` material role:
 *     0.15 => Matte Architectural Stucco / Limestone / Brick Facade with subtle floor reveals & tactile plaster grain
 *     0.45 => Rooftop / Pitched Roof / Parapet / Terracotta Tile / Balcony Concrete Slab
 *     0.75 => Brushed Architectural Aluminum / Curtain-Wall Mullions / Railings / AC Steel
 */
export const LOWPOLY_BUILDING_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 N = normalize(vWorldNormal);

  float matCode = vUv.x;

  float isFacade = 1.0 - smoothstep(0.24, 0.34, matCode);
  float isRoof   = smoothstep(0.32, 0.42, matCode) * (1.0 - smoothstep(0.56, 0.66, matCode));
  float isMetal  = smoothstep(0.64, 0.72, matCode);

  vec3 baseCol = vColor;

  // Tactile macro + fine architectural plaster / travertine / brick surface texture
  float macroTex = texture(uCloudNoise3D, vWorldPos * 0.075).r;
  float fineTex  = texture(uCloudNoise3D, vWorldPos * 0.42).g;
  baseCol *= mix(0.93, 1.06, macroTex) * mix(0.96, 1.04, fineTex);

  // Subtle horizontal architectural floor-slab reveal joints on tall vertical stone/stucco walls
  float isVerticalWall = 1.0 - smoothstep(0.35, 0.65, abs(N.y));
  if (isFacade > 0.35 && isVerticalWall > 0.5 && vWorldPos.y > 2.2) {
    float floorPhase = fract(vWorldPos.y / 3.55);
    float revealLine = 1.0 - smoothstep(0.0, 0.045, floorPhase) * smoothstep(1.0, 0.96, floorPhase);
    baseCol *= mix(1.0, 0.89, revealLine * 0.65);
  }

  // Soft ground-contact ambient occlusion at building plinth
  float groundAO = mix(0.68, 1.0, smoothstep(0.0, 3.4, vWorldPos.y));
  float roofShade = isRoof > 0.5 ? mix(0.88, 1.08, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) : 1.0;

  // Directional Sun/Moon key + sky hemisphere fill + metallic trim reflections
  float ndotlDay  = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  vec3 halfDay  = normalize(sunDir + toCam);
  vec3 halfMoon = normalize(moonDir + toCam);

  vec3 skyRefl = computeSkyAtmosphere(reflect(viewDir, N), sunDir);
  float fresnel = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 3.4);

  float gloss = isMetal * 0.85;
  float specDay  = pow(max(dot(N, halfDay), 0.0), mix(18.0, 82.0, gloss)) * mix(0.06, 0.78, gloss) * uSunIntensity;
  float specMoon = pow(max(dot(N, halfMoon), 0.0), mix(24.0, 88.0, gloss)) * mix(0.04, 0.52, gloss);
  float rimDay   = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 3.0) * max(dot(sunDir, -viewDir) * 0.5 + 0.5, 0.0) * 0.14 * uSunIntensity;

  // Crisp sculptural daylight contrast (rich sunlit faces vs natural cool-shaded facades!)
  vec3 dayHemi = mix(vec3(0.24, 0.22, 0.20), vec3(0.46, 0.62, 0.86), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 dayLit = baseCol * (
      vec3(1.06, 0.98, 0.86) * ndotlDay * uSunIntensity
    + dayHemi * 0.44
    + vec3(0.20, 0.18, 0.16) * (1.0 - ndotlDay) * 0.08 * uSunIntensity
  ) * groundAO * roofShade
    + skyRefl * isMetal * (0.18 + 0.34 * fresnel) * (1.0 - uNightFactor)
    + vec3(1.0, 0.96, 0.88) * (specDay * 0.72 + rimDay * 0.65);

  // Enhanced cinematic nighttime city lighting: warm streetlamp facade pools + moonlight rim + skyscraper crown glow!
  float lampPool = 0.78 + 0.28 * sin(vWorldPos.x * 0.19) * cos(vWorldPos.z * 0.19);
  float streetBounce = exp(-vWorldPos.y * 0.056) * 0.46 * lampPool * clamp(uNightLightIntensity, 0.75, 2.0);
  float lobbyGlow = exp(-vWorldPos.y * 0.18) * 0.24 * clamp(uNightLightIntensity, 0.75, 2.0);
  float crownBand = smoothstep(32.0, 56.0, vWorldPos.y) * (0.45 + 0.55 * isMetal) * 0.28 * clamp(uNightLightIntensity, 0.75, 2.0);
  vec3 crownCol = mix(vec3(0.38, 0.74, 1.00), vec3(1.00, 0.78, 0.42), fract(sin(dot(floor(vWorldPos.xz * 0.04), vec2(12.9898, 78.233))) * 43758.5453));

  vec3 nightLit = baseCol * (
      vec3(0.18, 0.28, 0.52) * ndotlMoon
    + vec3(0.036, 0.058, 0.115)
    + vec3(1.02, 0.65, 0.28) * streetBounce
    + vec3(1.00, 0.82, 0.54) * lobbyGlow
  ) * groundAO * roofShade
    + crownCol * crownBand
    + vec3(0.72, 0.88, 1.0) * (specMoon + fresnel * 0.10 * ndotlMoon);

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  // Seamless atmospheric horizon mist matching sky dome & ocean
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  horizonMist += vec3(0.22, 0.17, 0.11) * pow(max(dot(horizonDir, sunDir), 0.0), 5.0) * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00042, 1.35));

  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Physically Inspired Reflective Architectural Glass Shader (Glass Towers, 3D Recessed Windows & Balcony Glass Railings):
 * - `vUv.x` glass role:
 *     0.20 => Full Skyscraper / Glass Tower Curtain Wall (panelized tempered glass with micro-warped normals,
 *             vivid sky + drifting 3D clouds + sun/moon + reflected neighboring skyline & ocean + interior parallax!)
 *     0.52 => 3D Recessed Residential / Patio Window Glazing (mirror-clear reflections + warm lived-in room glow at night!)
 *     0.85 => Tempered Balcony Glass Balustrade / Skylight Canopy (bright azure edge sheen + crisp reflections)
 */
export const ARCHITECTURAL_GLASS_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

float glassHash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 41.37);
  return fract(p.x * p.y);
}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 baseN = normalize(vWorldNormal);

  float glassMode = vUv.x;
  float bldgSeed  = vUv.y;

  float isCurtainWall = 1.0 - smoothstep(0.30, 0.42, glassMode);
  float isBalustrade  = smoothstep(0.70, 0.80, glassMode);

  // Project wall local axes for crisp tempered-glass panel grid & micro-bow distortion (authentic skyscraper reflections!)
  vec3 upAxis = abs(baseN.y) < 0.85 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangentX = normalize(cross(upAxis, baseN));
  vec3 tangentY = normalize(cross(baseN, tangentX));

  float panelU = dot(vWorldPos, tangentX);
  float panelV = dot(vWorldPos, tangentY);

  float panelW = isCurtainWall > 0.5 ? 2.45 : 1.35;
  float panelH = isCurtainWall > 0.5 ? 3.45 : 1.75;
  vec2 panelIdx = floor(vec2(panelU / panelW, panelV / panelH));
  vec2 panelF   = fract(vec2(panelU / panelW, panelV / panelH));

  // Subtle per-pane tempered glass micro-tilt + edge pillowing (makes reflections shimmer across real glass panes!)
  float paneTiltX = (glassHash21(panelIdx + bldgSeed * 17.3) - 0.5) * 0.055;
  float paneTiltY = (glassHash21(panelIdx * 1.31 + bldgSeed * 29.1) - 0.5) * 0.048;
  vec2 bow = (panelF - 0.5) * 0.04;
  float warpAmp = mix(0.35, 1.0, isCurtainWall);
  vec3 N = normalize(
    baseN
    + tangentX * (paneTiltX + bow.x) * warpAmp
    + tangentY * (paneTiltY + bow.y) * warpAmp
  );

  // Subtle dark silicone panel seam on curtain-wall towers
  float seamU = smoothstep(0.0, 0.032, panelF.x) * smoothstep(1.0, 0.968, panelF.x);
  float seamV = smoothstep(0.0, 0.035, panelF.y) * smoothstep(1.0, 0.965, panelF.y);
  float paneInteriorMask = mix(1.0, seamU * seamV, isCurtainWall);

  // --- LIVE ENVIRONMENT REFLECTION (Sky Dome + Drifting 3D Clouds + Sun/Moon + City Skyline + Coastal Ocean) ---
  vec3 reflDir = normalize(reflect(viewDir, N));

  // 1. Live atmospheric sky reflection
  vec3 skyRefl = computeSkyAtmosphere(vec3(reflDir.x, max(reflDir.y, 0.02), reflDir.z), sunDir);

  // 2. Live drifting volumetric clouds reflected in the glass!
  if (reflDir.y > 0.02 && uCloudCoverage > 0.02) {
    float cloudT = 260.0 / max(reflDir.y, 0.08);
    vec3 cloudSamplePos = vWorldPos + reflDir * min(cloudT, 2400.0);
    vec3 uvCloud = vec3(
      cloudSamplePos.x * 0.00075 + uTime * uCloudSpeed * 0.006,
      cloudSamplePos.y * 0.0005,
      cloudSamplePos.z * 0.00075 - uTime * uCloudSpeed * 0.004
    );
    float cNoise = texture(uCloudNoise3D, uvCloud).r * 0.65 + texture(uCloudNoise3D, uvCloud * 2.3 + 0.31).g * 0.35;
    float cloudMask = smoothstep(0.72 - uCloudCoverage * 0.42, 0.92 - uCloudCoverage * 0.25, cNoise);
    float horizonFade = smoothstep(0.02, 0.16, reflDir.y);
    vec3 cloudDayCol = mix(vec3(0.84, 0.90, 0.98), vec3(1.18, 1.15, 1.08), clamp(dot(reflDir, sunDir) * 0.5 + 0.5, 0.0, 1.0));
    vec3 cloudNightCol = vec3(0.11, 0.16, 0.28);
    vec3 cloudCol = mix(cloudDayCol, cloudNightCol, uNightFactor);
    skyRefl = mix(skyRefl, cloudCol, cloudMask * horizonFade * 0.85);
  }

  // 3. Reflected Neighboring City Skyline Silhouette & Glowing Tower Windows near the horizon!
  float reflAz = atan(reflDir.z, reflDir.x);
  float cityBin = floor((reflAz + 3.14159) * 14.0 + bldgSeed * 9.0);
  float cityH1 = 0.03 + 0.16 * glassHash21(vec2(cityBin, 1.7));
  float cityH2 = 0.02 + 0.11 * glassHash21(vec2(floor((reflAz + 3.14159) * 26.0), 4.3));
  float skylineTop = max(cityH1, cityH2);
  float inSkyline = smoothstep(skylineTop + 0.015, skylineTop - 0.012, reflDir.y) * smoothstep(-0.04, 0.02, reflDir.y);
  vec3 cityDayCol = mix(vec3(0.46, 0.55, 0.66), vec3(0.78, 0.80, 0.82), glassHash21(vec2(cityBin, 7.1)));
  float reflWinU = fract((reflAz + 3.14159) * 85.0);
  float reflWinV = fract(reflDir.y * 120.0);
  float reflWinSpark = step(0.32, reflWinU) * step(reflWinU, 0.72) * step(0.3, reflWinV) * step(reflWinV, 0.75)
    * step(0.55, glassHash21(vec2(floor((reflAz + 3.14159) * 85.0), floor(reflDir.y * 120.0))));
  vec3 cityNightCol = vec3(0.04, 0.07, 0.13) + vec3(1.0, 0.74, 0.36) * reflWinSpark * 0.95 * uNightLightIntensity;
  vec3 envRefl = mix(skyRefl, mix(cityDayCol, cityNightCol, uNightFactor), inSkyline * 0.78);

  // 4. Reflected Shimmering Turquoise Ocean / Warm Island Ground for downward reflection rays!
  if (reflDir.y < 0.01) {
    float downT = smoothstep(0.01, -0.22, reflDir.y);
    float waveShimmer = 0.5 + 0.5 * sin(reflAz * 24.0 + reflDir.y * 48.0 + uTime * 2.2);
    vec3 oceanDay = mix(vec3(0.14, 0.44, 0.58), vec3(0.32, 0.62, 0.74), waveShimmer * 0.35);
    vec3 oceanNight = vec3(0.03, 0.06, 0.12) + vec3(0.24, 0.36, 0.55) * waveShimmer * 0.18;
    envRefl = mix(envRefl, mix(oceanDay, oceanNight, uNightFactor), downT * 0.88);
  }

  // 5. Crisp Sun & Moon Mirror Glare directly on glass panes!
  float sunGlare  = pow(max(dot(reflDir, sunDir), 0.0), 120.0) * 3.8 * uSunIntensity * (1.0 - uNightFactor);
  float sunSheen  = pow(max(dot(reflDir, sunDir), 0.0), 16.0) * 0.48 * uSunIntensity * (1.0 - uNightFactor);
  float moonGlare = pow(max(dot(reflDir, moonDir), 0.0), 96.0) * 1.65 * uNightFactor;
  envRefl += vec3(1.00, 0.95, 0.84) * (sunGlare + sunSheen) + vec3(0.70, 0.86, 1.00) * moonGlare;

  // --- PARALLAX INTERIOR ROOMS / OFFICES BEHIND THE GLASS ---
  float roomRand = glassHash21(panelIdx * 1.47 + bldgSeed * 23.1);
  float roomHue  = glassHash21(panelIdx * 3.19 + bldgSeed * 11.7);
  float floorBand = smoothstep(0.06, 0.18, panelF.y) * (1.0 - smoothstep(0.84, 0.96, panelF.y));
  float blindDepth = mix(0.66, 1.18, panelF.y);
  vec3 warmRoom   = vec3(1.00, 0.78, 0.44);
  vec3 amberRoom  = vec3(1.00, 0.64, 0.28);
  vec3 officeRoom = vec3(0.78, 0.92, 1.00);
  vec3 roomCol = mix(warmRoom, amberRoom, smoothstep(0.25, 0.62, roomHue));
  roomCol = mix(roomCol, officeRoom, smoothstep(0.68, 0.92, roomHue));
  roomCol *= blindDepth;

  float isOccupied = smoothstep(0.30, 0.42, roomRand);
  float lobbyBoost = exp(-vWorldPos.y * 0.14) * 0.45;
  float interiorMask = (1.0 - isBalustrade) * mix(1.0, floorBand, isCurtainWall);

  vec3 tintCol = vColor;
  vec3 dayInterior = tintCol * mix(0.36, 0.62, panelF.y) + roomCol * isOccupied * 0.11 * interiorMask;
  vec3 nightInterior = tintCol * 0.18 + roomCol * (isOccupied * 1.68 + lobbyBoost) * interiorMask * clamp(uNightLightIntensity, 0.8, 2.0);
  vec3 interiorCol = mix(dayInterior, nightInterior, smoothstep(0.16, 0.80, uNightFactor));

  // Physical Schlick Fresnel: strong architectural mirror reflection at glancing angles & crisp clear-sky tint head-on!
  float ndotv = clamp(dot(N, toCam), 0.0, 1.0);
  float F0 = mix(0.24, 0.36, isCurtainWall);
  float fresnel = F0 + (1.0 - F0) * pow(1.0 - ndotv, 3.2);
  float reflMix = isBalustrade > 0.5 ? clamp(0.45 + 0.48 * fresnel, 0.0, 0.95) : clamp(fresnel * 1.08, 0.20, 0.94);

  vec3 glassColor = mix(interiorCol, envRefl * mix(vec3(0.84, 0.94, 1.00), vec3(1.0), 0.55), reflMix);
  glassColor = mix(vec3(0.08, 0.10, 0.13), glassColor, paneInteriorMask);
  glassColor += vec3(0.24, 0.40, 0.52) * isBalustrade * (1.0 - uNightFactor) * 0.30;

  // Seamless atmospheric horizon mist
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  horizonMist += vec3(0.20, 0.16, 0.10) * pow(max(dot(horizonDir, sunDir), 0.0), 5.0) * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00044, 1.35));

  gl_FragColor = vec4(mix(glassColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Wind-Physics Reactive Hanging Clothes Vertex Shader:
 * - Pinned strictly at the top clothesline wire (`uv.y = 1.0` => zero displacement!).
 * - Free bottom hem (`hang = 1.0 - uv.y`) billows naturally downwind along `uWindDir`,
 *   with traveling sinusoidal fabric waves, gust envelopes, lateral hem flutter, and wave-perturbed normals!
 */
export const WIND_CLOTH_VERTEX_SHADER = /* glsl */ `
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

  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vec3 worldN = normalize(mat3(modelMatrix) * normal);

  // Strict top-edge clothespin pin: hang = 0 at top wire (uv.y = 1), hang = 1 at bottom hem (uv.y = 0)
  float hang = clamp(1.0 - uv.y, 0.0, 1.0);
  float bend = hang * hang;

  vec2 wDir = length(uWindDir) > 0.001 ? normalize(uWindDir) : vec2(0.84, 0.54);
  vec2 wPerp = vec2(-wDir.y, wDir.x);

  float phase = dot(worldPos.xz, vec2(0.47, 0.63)) + worldPos.y * 0.29 + uv.x * 2.1;
  float gust  = 0.72 + 0.34 * sin(uTime * 1.45 + phase * 0.45) + 0.18 * sin(uTime * 3.1 + phase * 0.9);
  float wAmp  = max(uWindStrength, 0.15) * gust;

  // 1. Steady downwind billow + upward lift as fabric swings outward on the clothesline
  float billow = bend * 0.36 * wAmp;
  // 2. Traveling cloth ripple wave flowing down from clothespins to bottom hem
  float ripple = sin(uTime * 6.2 - hang * 6.8 + uv.x * 3.4 + phase) * 0.12 * bend * wAmp;
  // 3. Fast high-frequency hem flutter along the free bottom edge
  float flutter = sin(uTime * 11.4 + uv.x * 7.2 + phase * 1.7) * 0.055 * pow(hang, 2.4) * wAmp;

  worldPos.x += wDir.x * (billow + ripple) + wPerp.x * flutter;
  worldPos.z += wDir.y * (billow + ripple) + wPerp.y * flutter;
  worldPos.y += bend * 0.13 * min(wAmp, 2.2) + ripple * 0.18;

  // Perturb normal smoothly so sunlight catches every moving fabric fold!
  float foldSlope = cos(uTime * 6.2 - hang * 6.8 + uv.x * 3.4 + phase) * 0.44 * hang * min(wAmp, 1.8);
  vec3 pertN = normalize(worldN + vec3(wDir.x, 0.28, wDir.y) * foldSlope);

  vWorldPos = worldPos.xyz;
  vWorldNormal = pertN;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

/**
 * Cotton / Linen Hanging Clothes Fragment Shader (Day + Night):
 * - Double-sided woven textile shading with subtle fabric grain, fold crease AO, and warm backlit sunlight translucency!
 */
export const WIND_CLOTH_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);

  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  float weave = 0.94 + 0.06 * sin(vUv.x * 54.0) * sin(vUv.y * 54.0);
  float topPinShade = mix(0.84, 1.0, smoothstep(1.0, 0.88, vUv.y));
  vec3 clothAlbedo = vColor * weave * topPinShade;

  float ndotlDay = max(dot(N, sunDir), 0.0);
  float wrapSun = clamp(dot(N, sunDir) * 0.55 + 0.45, 0.0, 1.0);
  float backlit = pow(clamp(dot(viewDir, sunDir), 0.0, 1.0), 2.8) * 0.52;

  vec3 dayHemi = mix(vec3(0.32, 0.30, 0.28), vec3(0.56, 0.72, 0.96), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 dayLit = clothAlbedo * (
      vec3(1.22, 1.14, 0.98) * (ndotlDay * 0.75 + wrapSun * 0.32 + backlit) * uSunIntensity
    + dayHemi * 0.65
  );

  float ndotlMoon = max(dot(N, moonDir), 0.0);
  float streetWarm = exp(-vWorldPos.y * 0.06) * 0.28 * uNightLightIntensity;
  vec3 nightLit = clothAlbedo * (
      vec3(0.16, 0.25, 0.44) * ndotlMoon
    + vec3(0.036, 0.056, 0.105)
    + vec3(1.00, 0.68, 0.30) * streetWarm
  );

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00044, 1.35));

  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
