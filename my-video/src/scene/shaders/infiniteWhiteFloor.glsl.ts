import { CLOUD_COMMON_GLSL } from "./cloudCommon.glsl";

export const WHITE_FLOOR_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const WHITE_FLOOR_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform float uUnderpassEnabled;
uniform vec4 uUnderpassSeg; // xy = startXZ, zw = endXZ
uniform float uUnderpassHalfWidth;

varying vec3 vWorldPos;

void main() {
  // Open recessed trench cleanly through the infinite white floor when the underway is active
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
  vec3 normal = vec3(0.0, 1.0, 0.0);

  // 1. Subtle architectural alabaster micro-grain using hardware 3D texture fetch
  float microFade = 1.0 - smoothstep(14.0, 180.0, dist);
  float fineGrain = texture(uCloudNoise3D, vec3(vWorldPos.x * 0.09, 0.15, vWorldPos.z * 0.09)).b;
  float broadSheen = texture(uCloudNoise3D, vec3(vWorldPos.x * 0.009, 0.55, vWorldPos.z * 0.009)).a;
  float surfaceMicro = mix(0.984, 1.0, (fineGrain * 0.5 + broadSheen * 0.5)) * microFade + (1.0 - microFade);

  // 2. Real-time projected volumetric cloud shadows (including holes smashed by 3D impacts!)
  float shadowAltitude = 215.0;
  float tToCloud = (shadowAltitude - vWorldPos.y) / max(activeLightDir.y, 0.12);
  vec3 cloudSamplePos = vWorldPos + activeLightDir * tToCloud;
  float dummyRim = 0.0;
  float cloudOcc = sampleCloudDensity(cloudSamplePos, false, dummyRim);
  float cloudOccSoft = sampleCloudDensity(cloudSamplePos + vec3(32.0, 20.0, -24.0), false, dummyRim);
  float shadowMask = clamp((cloudOcc * 0.65 + cloudOccSoft * 0.35) * 1.45, 0.0, 0.78);
  shadowMask *= (1.0 - smoothstep(450.0, 2800.0, dist));

  // 3. Day: luminous alabaster white | Night: moonlit silver-indigo architectural plain with warm city bounce!
  vec3 sunlitWhite = vec3(0.98, 0.985, 1.0) * (0.96 + 0.14 * uSunIntensity);
  vec3 shadedWhite = vec3(0.62, 0.73, 0.89);
  vec3 dayBase = mix(sunlitWhite, shadedWhite, shadowMask * 0.58) * surfaceMicro;

  vec3 moonlitPlain = vec3(0.017, 0.028, 0.056);
  vec3 moonShadow   = vec3(0.007, 0.012, 0.026);
  vec3 nightBase = mix(moonlitPlain, moonShadow, shadowMask * 0.55) * surfaceMicro;
  // Subtle warm golden city-wide ambient reflection near the illuminated urban core
  float cityDist = length(vWorldPos.xz - vec2(15.0, -290.0));
  float cityBounce = exp(-cityDist * cityDist / (360.0 * 360.0)) * 0.024 * uNightLightIntensity;
  nightBase += vec3(1.0, 0.62, 0.22) * cityBounce;

  vec3 baseColor = mix(dayBase, nightBase, uNightFactor);

  // 4. Silky warm sun glint (day) OR shimmering silvery moonlight path (night) across the flat plain!
  vec3 halfVec = normalize(activeLightDir + toCam);
  float specBroad = pow(max(dot(normal, halfVec), 0.0), mix(16.0, 26.0, uNightFactor));
  float specTight = pow(max(dot(normal, halfVec), 0.0), mix(88.0, 120.0, uNightFactor));
  vec3 dayGlint   = vec3(1.0, 0.94, 0.82) * (specBroad * 0.11 + specTight * 0.16) * uSunIntensity;
  vec3 nightGlint = vec3(0.58, 0.78, 1.00) * (specBroad * 0.075 + specTight * 0.22);
  vec3 celestialGlint = mix(dayGlint, nightGlint, uNightFactor) * (1.0 - shadowMask * 0.82);

  // 5. Delicate grazing-angle Fresnel reflection picking up the sky (rich blue day OR starry moonlit night)
  float ndotv = clamp(dot(normal, toCam), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 4.2);
  vec3 reflectDir = reflect(viewDir, normal);
  vec3 skyReflect = computeSkyAtmosphere(reflectDir, sunDir);
  vec3 floorColor = mix(baseColor + celestialGlint, skyReflect * mix(1.08, 1.35, uNightFactor), fresnel * mix(0.22, 0.42, uNightFactor));

  // 6. Clean infinite-horizon atmospheric perspective blend into the exact sky horizon color
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  float sunHorizAlign = pow(max(dot(horizonDir, sunDir), 0.0), 5.0);
  horizonMist += vec3(0.20, 0.16, 0.10) * sunHorizAlign * uSunIntensity * (1.0 - uNightFactor);

  float fogFactor = 1.0 - exp(-pow(dist * 0.00046, 1.35));
  vec3 finalColor = mix(floorColor, horizonMist, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(finalColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
