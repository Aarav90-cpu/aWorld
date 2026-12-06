import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

/**
 * Architectural 6th-Floor Apartment Interior Shader (Day + Night):
 * - Evaluates realistic indoor lighting directly inside BLDG-324's 6th-floor room:
 *   - Day: Warm golden sunlight beams streaming diagonally through the open 6th-floor window
 *     onto the oak hardwood floor & woven rug + cool azure sky bounce near the window + soft corner AO.
 *   - Night: Cozy warm-amber incandescent glow from the overhead brass chandelier, recessed LED ceiling cove,
 *     bedside table lamps, and study desk lamp while the night skyline glows outside the window!
 * - Uses `vUv.x` material hint when `uUseMap < 0.5`:
 *     0.15 => Matte Architectural Plaster / Linen / Boucle Fabric
 *     0.45 => Satin Walnut / Oak Wood Furniture / Ceramic
 *     0.75 => Brushed Brass / Matte-Black Architectural Metal
 *     0.95 => Self-Illuminated Warm Opal Lamp Shade / LED Ceiling Cove / Monitor Glow
 */
export const HERO_ROOM_INTERIOR_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform float uUseMap;
uniform sampler2D uRoomMap;
uniform vec3 uRoomOrigin;     // World center of the 6th-floor room floor
uniform vec3 uRoomForward;    // Unit world direction out the 6th-floor window (+Z local)
uniform vec3 uRoomRight;      // Unit world direction to the right wall (+X local)

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  // Local room coordinates relative to room center (floor y = 0..3.2, x = -3.85..+3.85, z = -3.04..+3.04 where +3.04 is the open window!)
  vec3 rel = vWorldPos - uRoomOrigin;
  float lx = dot(rel, uRoomRight);
  float ly = rel.y;
  float lz = dot(rel, uRoomForward);

  vec3 baseCol = uUseMap > 0.5 ? texture2D(uRoomMap, vUv).rgb : vColor;

  float matCode = uUseMap > 0.5 ? 0.45 : vUv.x;
  float isWood     = smoothstep(0.32, 0.42, matCode) * (1.0 - smoothstep(0.58, 0.68, matCode));
  float isMetal    = smoothstep(0.62, 0.72, matCode) * (1.0 - smoothstep(0.84, 0.90, matCode));
  float isEmissive = smoothstep(0.88, 0.94, matCode);

  // Subtle architectural plaster / fabric micro-grain on untextured indoor surfaces
  if (uUseMap < 0.5 && isEmissive < 0.5) {
    float grain = texture(uCloudNoise3D, vWorldPos * 1.85).r;
    baseCol *= mix(0.95, 1.04, grain);
  }

  // Soft interior corner / floor-contact ambient occlusion so furniture sits grounded with zero flatness
  float wallDistX = max(0.0, 3.85 - abs(lx));
  float wallDistZ = max(0.0, 3.04 - abs(lz));
  float cornerAO = mix(0.76, 1.0, smoothstep(0.0, 0.75, min(wallDistX, wallDistZ)));
  float floorAO  = mix(0.84, 1.0, smoothstep(0.0, 0.35, ly));
  float ceilAO   = mix(0.88, 1.0, smoothstep(0.0, 0.28, max(0.0, 3.20 - ly)));
  float ao = cornerAO * floorAO * ceilAO;

  // 1. DAYLIGHT POURING THROUGH THE 6TH-FLOOR WINDOW (lz near +3.04)
  vec3 winPos = uRoomOrigin + uRoomForward * 3.15 + vec3(0.0, 1.85, 0.0);
  vec3 toWin = winPos - vWorldPos;
  float winDist = max(length(toWin), 0.35);
  vec3 winDir = toWin / winDist;
  float winNdotL = clamp(dot(N, winDir) * 0.65 + 0.35, 0.0, 1.0);
  float winAtten = 1.0 / (1.0 + 0.075 * winDist * winDist);

  // Warm diagonal sunlight shaft hitting the hardwood floor & rug near the 6th-floor window!
  float sunPatchX = smoothstep(2.95, 1.25, abs(lx + 0.35));
  float sunPatchZ = smoothstep(-0.65, 2.55, lz);
  float floorUp   = smoothstep(0.35, 0.95, N.y);
  float sunShaft  = sunPatchX * sunPatchZ * (0.28 + 0.72 * floorUp) * clamp(uSunIntensity, 0.6, 1.8);

  vec3 dayHemi = mix(vec3(0.46, 0.42, 0.38), vec3(0.68, 0.78, 0.92), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 halfWin = normalize(winDir + toCam);
  float specPow = mix(18.0, 84.0, max(isMetal, isWood * 0.55));
  float specAmt = mix(0.06, 0.65, max(isMetal, isWood * 0.38));
  float specDay = pow(max(dot(N, halfWin), 0.0), specPow) * specAmt * winAtten * 2.4;

  vec3 dayLit = baseCol * (
      vec3(1.18, 1.08, 0.94) * winNdotL * winAtten * 3.1 * uSunIntensity
    + vec3(1.32, 1.12, 0.82) * sunShaft * 0.68
    + dayHemi * 0.58
  ) * ao + vec3(1.0, 0.97, 0.92) * specDay;

  // 2. WARM INTERIOR ARCHITECTURAL LIGHTING (Chandelier + Ceiling Cove + Bedside & Desk Lamps)
  // Always softly on for ambiance in Day, and dramatically rich & cozy at Night!
  vec3 lamp1Pos = uRoomOrigin + vec3(0.0, 2.75, 0.0);                         // Central brass chandelier
  vec3 lamp2Pos = uRoomOrigin + uRoomRight * 1.95 - uRoomForward * 1.85 + vec3(0.0, 1.35, 0.0); // Bedside lamps
  vec3 lamp3Pos = uRoomOrigin - uRoomRight * 3.05 + uRoomForward * 1.65 + vec3(0.0, 1.45, 0.0); // Study desk lamp

  vec3 d1 = lamp1Pos - vWorldPos; float r1 = max(length(d1), 0.3);
  vec3 d2 = lamp2Pos - vWorldPos; float r2 = max(length(d2), 0.3);
  vec3 d3 = lamp3Pos - vWorldPos; float r3 = max(length(d3), 0.3);

  float l1 = (clamp(dot(N, d1 / r1) * 0.65 + 0.35, 0.0, 1.0)) / (1.0 + 0.10 * r1 * r1);
  float l2 = (clamp(dot(N, d2 / r2) * 0.65 + 0.35, 0.0, 1.0)) / (1.0 + 0.24 * r2 * r2);
  float l3 = (clamp(dot(N, d3 / r3) * 0.65 + 0.35, 0.0, 1.0)) / (1.0 + 0.28 * r3 * r3);

  float coveGlow = smoothstep(2.15, 3.18, ly) * 0.42;
  float warmPower = mix(0.32, 1.55 * clamp(uNightLightIntensity, 0.8, 1.9), smoothstep(0.10, 0.80, uNightFactor));

  vec3 halfLamp = normalize(normalize(d1) + toCam);
  float specWarm = pow(max(dot(N, halfLamp), 0.0), specPow) * specAmt * l1 * 1.9 * warmPower;

  vec3 warmColor = vec3(1.00, 0.78, 0.48);
  vec3 interiorWarm = baseCol * (
      warmColor * (l1 * 1.35 + l2 * 0.95 + l3 * 0.85 + coveGlow) * warmPower
  ) * ao + warmColor * specWarm;

  // Cool moonlight grazing the floor right inside the open window at night!
  vec3 nightCoolBounce = baseCol * vec3(0.16, 0.26, 0.46) * (0.25 + 0.75 * winAtten * winNdotL) * ao;
  vec3 nightLit = nightCoolBounce + interiorWarm * 1.15;

  vec3 litColor = mix(dayLit + interiorWarm * 0.36, nightLit, uNightFactor);

  // Self-illuminated lamps, LED ceiling cove, and glowing widescreen monitor
  if (isEmissive > 0.5) {
    float glowBoost = mix(1.45, 2.35 * clamp(uNightLightIntensity, 0.85, 1.9), uNightFactor);
    litColor = baseCol * glowBoost;
  }

  // Subtle distant haze (nearly zero inside the room!)
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, normalize(uSunDir));
  float fogFactor = 1.0 - exp(-pow(dist * 0.00042, 1.35));

  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Ultra-Clear Architectural Sliding Window Pane Shader for the 6th-Floor Apartment:
 * - Translucent tempered glass (`depthWrite: false`, subtle Fresnel sky reflection + crisp specular glint)
 *   so looking INTO the room from outside or OUT over Aurora Island from inside stays crystal-clear!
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
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  vec3 sunDir = normalize(uSunDir);
  vec3 reflDir = normalize(reflect(viewDir, N));
  vec3 skyRefl = computeSkyAtmosphere(vec3(reflDir.x, max(reflDir.y, 0.02), reflDir.z), sunDir);

  float ndotv = clamp(dot(N, toCam), 0.0, 1.0);
  float fresnel = 0.07 + 0.42 * pow(1.0 - ndotv, 3.2);
  float sunGlint = pow(max(dot(reflDir, sunDir), 0.0), 110.0) * 1.8 * uSunIntensity * (1.0 - uNightFactor);

  // Subtle crisp etched edge reflection along perimeter of the sliding glass pane
  float edgeX = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
  float edgeY = smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.97, vUv.y);
  float edgeRim = 1.0 - edgeX * edgeY;

  vec3 glassCol = mix(vec3(0.76, 0.90, 0.98), skyRefl, 0.72) + vec3(1.0, 0.96, 0.88) * sunGlint + vec3(0.65, 0.82, 0.95) * edgeRim * 0.25;
  float alpha = clamp(fresnel * 0.55 + edgeRim * 0.16 + sunGlint * 0.22, 0.09, 0.42);

  gl_FragColor = vec4(glassCol, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
