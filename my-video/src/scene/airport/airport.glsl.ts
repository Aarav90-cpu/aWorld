import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

const AIRPORT_FOG_SNIPPET = /* glsl */ `
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  float sunHorizAlign = pow(max(dot(horizonDir, sunDir), 0.0), 5.0);
  horizonMist += vec3(0.20, 0.16, 0.10) * sunHorizAlign * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00046, 1.35));
`;

/**
 * Textured Airport Surface shader (Runway 18/36 markings & Concrete Expansion-Joint Apron).
 */
export const AIRPORT_SURFACE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uSurfaceMap;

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

  vec3 albedo = texture2D(uSurfaceMap, vUv).rgb;
  float daylight = 1.0 - uNightFactor;

  float ndotl = max(dot(N, sunDir), 0.0);
  vec3 halfVec = normalize(sunDir + toCam);
  float spec = pow(max(dot(N, halfVec), 0.0), 34.0) * 0.18 * daylight;

  vec3 dayLit = albedo * (vec3(0.98, 0.93, 0.84) * ndotl * uSunIntensity + vec3(0.36, 0.48, 0.66) * 0.42) * daylight
              + vec3(1.0, 0.96, 0.88) * spec;

  float ndotlMoon = max(dot(N, moonDir), 0.0);
  // Warm apron floodlight glow across the terminal tarmac at night!
  vec3 nightLit = albedo * (
      vec3(0.18, 0.28, 0.48) * ndotlMoon
    + vec3(0.18, 0.16, 0.14) * uNightLightIntensity
  ) * uNightFactor;

  vec3 litColor = dayLit + nightLit;
  ${AIRPORT_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Illuminated Airport Terminal 1 & Terminal 2 Facade Signboards shader.
 */
export const AIRPORT_SIGN_FRAGMENT_SHADER = /* glsl */ `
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

  vec3 texCol = texture2D(uSignMap, vUv).rgb;
  float lum = mix(1.05, 1.95 * uNightLightIntensity, uNightFactor);
  vec3 litColor = texCol * lum;

  ${AIRPORT_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor * 0.65, 0.0, 0.75)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Runway edge/threshold lights, blue taxiway edge lights & ATC red obstruction beacon shader.
 */
export const AIRPORT_GLOW_FRAGMENT_SHADER = /* glsl */ `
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

  float pulse = 0.86 + 0.14 * sin(uTime * 3.8 + vWorldPos.z * 0.08);
  float boost = mix(1.15, 2.85 * uNightLightIntensity, uNightFactor) * pulse;
  vec3 litColor = vColor * boost;

  ${AIRPORT_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor * 0.35, 0.0, 0.55)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
