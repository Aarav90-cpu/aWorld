import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

const SHARED_FOG_SNIPPET = /* glsl */ `
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  horizonMist += vec3(0.20, 0.16, 0.10) * pow(max(dot(horizonDir, sunDir), 0.0), 5.0) * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00045, 1.35));
`;

/**
 * Architectural Interlocking Sidewalk Paver & Granite Curbstone Shader:
 * - Renders clean beveled granite curbs (`vUv.x < 0.12`), tactile yellow-buff pedestrian edge strip,
 *   interlocking ashlar/herringbone concrete pavers across the promenade, and subtle recessed gutter sheen!
 */
export const FOOTPATH_PAVER_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

float fpHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 N = normalize(vWorldNormal);

  float u = vUv.x;
  float meters = vUv.y;
  float macroTone = texture(uCloudNoise3D, vWorldPos * 0.04).a;

  // Running-bond architectural interlocking concrete pavers (0.6m x 0.4m tiles)
  vec2 tileCoord = vec2(u * 5.2, meters * 1.45);
  float row = floor(tileCoord.y);
  tileCoord.x += mod(row, 2.0) * 0.5;
  vec2 tileId = floor(tileCoord);
  vec2 tileF = fract(tileCoord);
  vec2 fw = max(fwidth(tileCoord), vec2(0.004));

  float groutX = smoothstep(0.0, max(0.045, fw.x * 1.2), tileF.x) * (1.0 - smoothstep(1.0 - max(0.045, fw.x * 1.2), 1.0, tileF.x));
  float groutY = smoothstep(0.0, max(0.050, fw.y * 1.2), tileF.y) * (1.0 - smoothstep(1.0 - max(0.050, fw.y * 1.2), 1.0, tileF.y));
  float paverFace = groutX * groutY;

  float tileRand = fpHash(tileId);
  vec3 paverWarm = mix(vec3(0.56, 0.55, 0.52), vec3(0.66, 0.64, 0.60), tileRand);
  vec3 groutCol  = vec3(0.28, 0.28, 0.27);
  vec3 albedo = mix(groutCol, paverWarm, mix(0.45, 1.0, paverFace));

  // Beveled granite curbstone along road-facing edge (u < 0.14)
  float isCurb = 1.0 - smoothstep(0.10, 0.14, u);
  float curbJoint = smoothstep(0.0, 0.035, fract(meters * 0.65)) * (1.0 - smoothstep(0.965, 1.0, fract(meters * 0.65)));
  vec3 graniteCurb = vec3(0.44, 0.45, 0.47) * mix(0.75, 1.04, curbJoint);
  albedo = mix(albedo, graniteCurb, isCurb);

  // Subtle recessed concrete storm drainage channel along outer road gutter (u < 0.04)
  float isGutter = 1.0 - smoothstep(0.01, 0.045, u);
  albedo = mix(albedo, vec3(0.22, 0.23, 0.25), isGutter * 0.72);

  // Subtle warm limestone promenade accent border near outer footpath edge
  float outerTrim = smoothstep(0.90, 0.94, u);
  albedo = mix(albedo, vec3(0.48, 0.47, 0.44), outerTrim * 0.55);

  albedo *= mix(0.90, 1.08, macroTone);

  float ndotlDay  = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);

  vec3 dayLight = vec3(0.98, 0.92, 0.82) * ndotlDay * uSunIntensity
                + mix(vec3(0.20, 0.22, 0.25), vec3(0.40, 0.54, 0.76), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * 0.46;

  // Warm rhythmic streetlamp illumination washing softly across every footpath at night!
  float lampWave = 0.34 + 0.66 * pow(0.5 + 0.5 * cos(meters * (6.2831853 / 42.0)), 2.0);
  vec3 nightLight = vec3(0.14, 0.22, 0.38) * ndotlMoon
                  + vec3(0.03, 0.048, 0.09)
                  + vec3(1.05, 0.64, 0.24) * (0.28 + 0.58 * lampWave) * uNightLightIntensity;

  vec3 halfDay = normalize(sunDir + toCam);
  float specDay = pow(max(dot(N, halfDay), 0.0), 32.0) * 0.10 * (1.0 - uNightFactor);

  vec3 litColor = albedo * mix(dayLight, nightLight, uNightFactor) + vec3(1.0, 0.96, 0.88) * specDay;

  ${SHARED_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Multi-Material Street Furniture & Civic Props Shader (Per-Vertex Color + UV.x Material Code):
 * - vUv.x ~ 0.15: Warm oiled teak/cedar hardwood bench slats (fine longitudinal wood grain!)
 * - vUv.x ~ 0.45: Glossy cast-iron red fire hydrant enamel (high-gloss clearcoat specular!)
 * - vUv.x ~ 0.75: Dark forged cast-iron / anodized steel (manhole waffle tread, storm drain grates,
 *                 bench armrests, signal poles, highway gantry trusses & billboard monopoles!)
 * - vUv.x ~ 0.92: Palm coconut husks & warm architectural accents
 */
export const STREET_PROP_FRAGMENT_SHADER = /* glsl */ `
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
  float isWood    = 1.0 - smoothstep(0.22, 0.34, matCode);
  float isHydrant = smoothstep(0.32, 0.40, matCode) * (1.0 - smoothstep(0.55, 0.64, matCode));
  float isMetal   = smoothstep(0.62, 0.72, matCode) * (1.0 - smoothstep(0.86, 0.91, matCode));

  vec3 baseCol = vColor;

  // Fine wood grain striations for park bench slats
  if (isWood > 0.05) {
    float grain = texture(uCloudNoise3D, vec3(vWorldPos.x * 1.4, vWorldPos.y * 6.0, vWorldPos.z * 1.4)).r;
    baseCol *= mix(0.82, 1.16, grain);
  }

  // Subtle cast-iron waffle/slotted tread detail for manholes & storm drain grates
  if (isMetal > 0.05 && N.y > 0.7) {
    float treadX = sin(vWorldPos.x * 46.0) * 0.5 + 0.5;
    float treadZ = sin(vWorldPos.z * 46.0) * 0.5 + 0.5;
    float tread = smoothstep(0.25, 0.75, treadX * treadZ);
    baseCol *= mix(0.76, 1.18, tread);
  }

  float ndotlDay  = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  vec3 halfDay  = normalize(sunDir + toCam);
  vec3 halfMoon = normalize(moonDir + toCam);

  float specExp = mix(24.0, 96.0, max(isHydrant, isMetal * 0.75));
  float specAmt = mix(0.18, 0.85, max(isHydrant * 0.92, isMetal * 0.72));
  float specDay  = pow(max(dot(N, halfDay), 0.0), specExp) * specAmt * uSunIntensity;
  float specMoon = pow(max(dot(N, halfMoon), 0.0), specExp * 1.1) * specAmt * 0.55;
  float fresnel  = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 3.6);

  vec3 dayLit = baseCol * (
      vec3(1.04, 0.96, 0.85) * ndotlDay * uSunIntensity
    + mix(vec3(0.20, 0.21, 0.24), vec3(0.44, 0.60, 0.84), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * 0.46
  ) + vec3(1.0, 0.96, 0.88) * specDay * 0.78
    + vec3(0.54, 0.72, 0.94) * fresnel * (0.10 + 0.24 * max(isHydrant, isMetal));

  vec3 nightLit = baseCol * (
      vec3(0.18, 0.28, 0.50) * ndotlMoon
    + vec3(0.042, 0.066, 0.125)
    + vec3(1.04, 0.66, 0.26) * 0.68 * clamp(uNightLightIntensity, 0.75, 2.0)
  ) + vec3(0.74, 0.88, 1.0) * specMoon
    + vec3(1.0, 0.70, 0.32) * fresnel * 0.30 * clamp(uNightLightIntensity, 0.75, 2.0);

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  ${SHARED_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Time-Synchronized Animated Traffic Signal LED Lens Shader:
 * - vUv.x encodes lens slot: < 0.33 = RED, 0.33..0.66 = AMBER, > 0.66 = GREEN
 * - vUv.y encodes directional phase offset (0.0 = E/W cycle, 0.5 = N/S orthogonal cycle!)
 * - Deterministic 14-second cycle: 0..5.6s GREEN, 5.6..7.0s AMBER, 7.0..14.0s RED!
 */
export const TRAFFIC_SIGNAL_LED_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);

  float phaseOffset = vUv.y * 14.0;
  float cycleT = mod(uTime + phaseOffset, 14.0);

  float isGreenActive = step(cycleT, 5.6);
  float isAmberActive = step(5.6, cycleT) * step(cycleT, 7.0);
  float isRedActive   = step(7.0, cycleT);

  float lensSel = vUv.x;
  vec3 activeCol = vec3(0.0);
  vec3 dimCol = vec3(0.04, 0.04, 0.045);
  float activeMask = 0.0;

  if (lensSel < 0.33) {
    // RED LED
    activeCol = vec3(2.8, 0.14, 0.08);
    dimCol = vec3(0.09, 0.02, 0.02);
    activeMask = isRedActive;
  } else if (lensSel < 0.66) {
    // AMBER LED
    activeCol = vec3(2.7, 1.45, 0.08);
    dimCol = vec3(0.09, 0.06, 0.015);
    activeMask = isAmberActive;
  } else {
    // GREEN LED
    activeCol = vec3(0.10, 2.55, 0.68);
    dimCol = vec3(0.015, 0.08, 0.035);
    activeMask = isGreenActive;
  }

  float nightBoost = mix(1.0, 1.65 * clamp(uNightLightIntensity, 0.7, 2.0), uNightFactor);
  vec3 litColor = mix(dimCol, activeCol * nightBoost, activeMask);

  ${SHARED_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor * 0.7, 0.0, 0.9)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Overhead Retro-Reflective Highway Directional Gantry Signboard Shader:
 * - Crisp emerald-green highway signboards in Day, with bright retro-reflective legibility & top wash at Night!
 */
export const HIGHWAY_SIGN_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uSignMap;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);

  vec3 texCol = texture2D(uSignMap, vUv).rgb;
  float ndotl = max(dot(N, sunDir), 0.0);

  vec3 dayLit = texCol * (vec3(1.08, 1.05, 0.98) * (0.48 + 0.72 * ndotl) * uSunIntensity + vec3(0.28, 0.34, 0.42));
  // Highway gantry signs have overhead fluorescent/LED sign fixtures + retro-reflective sheeting at night!
  float topFixture = 0.68 + 0.42 * smoothstep(0.15, 0.95, vUv.y);
  vec3 nightLit = texCol * vec3(0.95, 1.02, 1.08) * (0.95 * topFixture * clamp(uNightLightIntensity, 0.8, 1.8));

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  ${SHARED_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor * 0.85, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Floodlit Controllable Commercial Advertising Billboard Screen Shader:
 * - Crisp architectural matte-satin print in Day, and dramatic floodlight-illuminated commercial brilliance at Night!
 */
export const BILLBOARD_SCREEN_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform float uBrightness;
uniform sampler2D uBillboardMap;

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

  vec3 texCol = texture2D(uBillboardMap, vUv).rgb;
  float ndotl = max(dot(N, sunDir), 0.0);

  // Subtle top floodlight scallops across the billboard face at night (4 overhead floodlight fixtures!)
  float lampScallops = 0.72 + 0.38 * pow(0.5 + 0.5 * cos((vUv.x * 4.0 - 0.5) * 6.2831853), 1.6);
  float topWash = smoothstep(0.0, 0.92, vUv.y) * 0.35 + 0.75;

  vec3 halfDay = normalize(sunDir + toCam);
  float vinylSheen = pow(max(dot(N, halfDay), 0.0), 42.0) * 0.14 * (1.0 - uNightFactor);

  vec3 dayLit = texCol * (0.68 + 0.58 * ndotl * uSunIntensity) * clamp(uBrightness, 0.5, 2.0)
              + vec3(1.0, 0.98, 0.92) * vinylSheen;
  vec3 nightLit = texCol * vec3(1.04, 1.00, 0.94) * (1.18 * lampScallops * topWash * clamp(uBrightness, 0.5, 2.0) * clamp(uNightLightIntensity * 0.88, 0.65, 1.7));

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  ${SHARED_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor * 0.85, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Ringed Fibrous Coconut Palm Trunk Bark Shader (horizontal leaf-scar rings + coastal salt-bleached warmth!)
 */
export const PALM_TRUNK_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 N = normalize(vWorldNormal);

  // Horizontal coconut-palm growth rings along vUv.y
  float ring = sin(vUv.y * 56.0 + sin(vUv.x * 12.56) * 0.8) * 0.5 + 0.5;
  float fiber = texture(uCloudNoise3D, vec3(vWorldPos.x * 0.45, vWorldPos.y * 1.4, vWorldPos.z * 0.45)).r;

  vec3 ringDark  = vec3(0.22, 0.17, 0.13);
  vec3 ringWarm  = vec3(0.46, 0.39, 0.31);
  vec3 crownTint = vec3(0.32, 0.34, 0.22);

  vec3 albedo = mix(ringDark, ringWarm, smoothstep(0.18, 0.84, ring * 0.72 + fiber * 0.28));
  albedo = mix(albedo, crownTint, smoothstep(0.84, 1.0, vUv.y) * 0.55);

  float ndotlDay  = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);

  vec3 dayLit = albedo * (
      vec3(1.22, 1.13, 0.95) * ndotlDay * uSunIntensity
    + mix(vec3(0.18, 0.19, 0.18), vec3(0.44, 0.58, 0.78), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * 0.74
  );
  vec3 nightLit = albedo * (
      vec3(0.15, 0.24, 0.42) * ndotlMoon
    + vec3(0.032, 0.052, 0.095)
  );

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  ${SHARED_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
