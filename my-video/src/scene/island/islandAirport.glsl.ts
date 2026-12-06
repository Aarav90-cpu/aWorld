import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

/**
 * Physically-Inspired Airport Pavement Shader (Runway 18/36, Parallel/Connector Taxiways & Brushed Concrete Apron):
 * - Samples anisotropic procedural aviation markings texture (`uSurfaceMap`)
 * - Applies warm golden sunlight + cool sky hemisphere fill in Day
 * - Adds crisp illuminated apron high-mast floodlight pools & runway edge light spill across the concrete & asphalt at Night!
 */
export const AIRPORT_SURFACE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uSurfaceMap;
uniform float uSurfaceKind; // 0 = runway, 1 = concrete apron, 2 = taxiway

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 N = normalize(vWorldNormal);

  vec3 texCol = texture2D(uSurfaceMap, vUv).rgb;

  // Subtle macro surface weathering so huge concrete aprons & runways never look flat or repetitive
  float macroNoise = texture(uCloudNoise3D, vWorldPos * 0.018).r;
  texCol *= mix(0.93, 1.07, macroNoise);

  float ndotlDay  = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  vec3 halfDay  = normalize(sunDir + toCam);
  vec3 halfMoon = normalize(moonDir + toCam);

  // Subtle asphalt / concrete glancing specular sheen
  float gloss = uSurfaceKind < 0.5 ? 0.34 : (uSurfaceKind < 1.5 ? 0.22 : 0.30);
  float specDay  = pow(max(dot(N, halfDay), 0.0), 36.0) * gloss * uSunIntensity;
  float specMoon = pow(max(dot(N, halfMoon), 0.0), 40.0) * (gloss * 0.45);

  vec3 dayHemi = mix(vec3(0.28, 0.28, 0.30), vec3(0.56, 0.72, 0.96), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 dayLit = texCol * (
      vec3(1.28, 1.18, 1.00) * ndotlDay * uSunIntensity
    + dayHemi * 0.68
  ) + vec3(1.0, 0.96, 0.88) * specDay;

  // Nighttime High-Mast Apron Floodlight Pools (concentrated over the concrete apron, aircraft stands & terminal gates!)
  float apronFlood = 0.0;
  if (uSurfaceKind > 0.5 && uSurfaceKind < 1.5) {
    // 6 luminous floodlight cones spanning the Terminal 1 & Terminal 2 apron stands
    vec2 cell = fract(vec2((vWorldPos.x + 950.0) / 68.0, (vWorldPos.z + 20.0) / 58.0)) - 0.5;
    float dCell = length(cell);
    apronFlood = exp(-dCell * dCell * 5.2) * 0.92 + 0.34;
  } else if (uSurfaceKind < 0.5) {
    // Runway edge lights softly graze the asphalt edges + bright threshold zones
    float edgeGlow = smoothstep(0.18, 0.02, abs(vUv.x - 0.08)) + smoothstep(0.18, 0.02, abs(vUv.x - 0.92));
    apronFlood = 0.24 + edgeGlow * 0.42;
  } else {
    apronFlood = 0.30;
  }

  vec3 floodCol = mix(vec3(0.85, 0.92, 1.00), vec3(1.00, 0.82, 0.52), uSurfaceKind < 1.5 ? 0.35 : 0.20);
  vec3 nightLit = texCol * (
      vec3(0.16, 0.25, 0.44) * ndotlMoon
    + vec3(0.032, 0.052, 0.095)
    + floodCol * apronFlood * clamp(uNightLightIntensity, 0.75, 1.9)
  ) + vec3(0.75, 0.88, 1.0) * specMoon;

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  // Seamless atmospheric horizon mist
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  horizonMist += vec3(0.20, 0.16, 0.10) * pow(max(dot(horizonDir, sunDir), 0.0), 5.0) * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00044, 1.35));

  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Aviation Emissive Lights Shader (Runway Edge Lights, Green Threshold Bars, Red End/ATC Beacons,
 * Blue Taxiway Edge Lights, Red/White PAPI Bars, Apron Floodlight Bulbs & Aircraft Wingtip Strobes!):
 * - `vColor` supplies exact aviation lamp chromaticity.
 * - `vUv.x` > 0.5 enables realistic rhythmic aviation strobe/beacon pulse!
 */
export const AIRPORT_LIGHT_FRAGMENT_SHADER = /* glsl */ `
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

  float isBeacon = step(0.5, vUv.x);
  float phase = vUv.y * 6.2831853;
  float pulse = isBeacon > 0.5
    ? (0.35 + 1.15 * pow(max(0.0, sin(uTime * 3.4 + phase)), 4.0))
    : 1.0;

  // Crisp glowing beacon day and dramatic high-visibility HDR radiance at night!
  float dayBoost = isBeacon > 0.5 ? 1.15 : 0.72;
  float nightBoost = (isBeacon > 0.5 ? 2.45 : 1.95) * clamp(uNightLightIntensity, 0.8, 1.9);
  vec3 emissive = vColor * mix(dayBoost, nightBoost, smoothstep(0.10, 0.75, uNightFactor)) * pulse;

  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00038, 1.35));

  gl_FragColor = vec4(mix(emissive, horizonMist, clamp(fogFactor * 0.75, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
