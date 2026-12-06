import { CLOUD_COMMON_GLSL } from "../shaders/cloudCommon.glsl";

/**
 * Shared vertex shader passing world position, world normal, and UVs.
 */
export const ROAD_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const HORIZON_FOG_SNIPPET = /* glsl */ `
  vec3 horizonDir = normalize(vec3(viewDir.x, 0.008, viewDir.z));
  vec3 horizonMist = computeSkyAtmosphere(horizonDir, sunDir);
  float sunHorizAlign = pow(max(dot(horizonDir, sunDir), 0.0), 5.0);
  horizonMist += vec3(0.20, 0.16, 0.10) * sunHorizAlign * uSunIntensity * (1.0 - uNightFactor);
  float fogFactor = 1.0 - exp(-pow(dist * 0.00046, 1.35));
`;

const TUNNEL_LIGHT_EVAL_SNIPPET = /* glsl */ `
vec3 evalTunnelEnclosure(vec3 wp) {
  float inTun = 0.0;
  float alongOut = 0.0;
  float depthOut = 0.0;
  for (int k = 0; k < 2; k++) {
    int i0 = k * 2;
    int i1 = i0 + 1;
    float halfW = uTunnelPortalPos[i0].w;
    if (halfW > 0.5) {
      vec3 p0 = uTunnelPortalPos[i0].xyz;
      vec3 p1 = uTunnelPortalPos[i1].xyz;
      vec2 d0 = normalize(uTunnelPortalDir[i0].xz);
      vec2 d1 = normalize(uTunnelPortalDir[i1].xz);
      float archH = uTunnelPortalDir[i0].y;
      float along0 = dot(wp.xz - p0.xz, d0);
      float along1 = dot(wp.xz - p1.xz, d1);
      // Chord-based lateral bound (generous enough for gentle curved bore, strict enough to stay clear of surface roads)
      vec2 seg = p1.xz - p0.xz;
      float segLen2 = max(dot(seg, seg), 1.0);
      float proj = clamp(dot(wp.xz - p0.xz, seg) / segLen2, 0.0, 1.0);
      float latChord = length(wp.xz - (p0.xz + seg * proj));
      if (along0 > -1.0 && along1 > -1.0 && latChord < halfW + 34.0 && wp.y < archH + 1.8 && wp.y > -1.5) {
        float depth = min(along0, along1);
        float mask = smoothstep(-0.8, 10.5, depth);
        if (mask > inTun) {
          inTun = mask;
          alongOut = along0;
          depthOut = depth;
        }
      }
    }
  }
  return vec3(inTun, alongOut, depthOut);
}
`;

/**
 * Ultra-realistic anisotropic mipmapped asphalt road shader with:
 * - 1024x1024 16x-anisotropic crushed basalt/granite tarmac texture (ZERO distance shimmering/crawling!)
 * - Realistic tire-wear tracks, subtle asphalt sheen & multi-scale aggregate micro-variation
 * - Crisp fwidth-antialiased markings for 6-lane expressways (with dashed gore lines), 4-lane avenues,
 *   2-lane flyovers/underways, clean ramps, mountain passes, 4-lane highway tunnels (with cat's-eye studs),
 *   flush roundabout rings & flared crosswalk approach throats!
 * - Real analytical tunnel interior lighting pools & wet-tarmac overhead LED specular light ribbons!
 */
export const ROAD_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform float uRoadStyle; // 0=expressway6, 1=arterial4, 2=local2, 3=ramp1, 4=mountain2, 5=crossroadsRoundabout, 6=crosswalkThroat, 7=tunnel4
uniform sampler2D uAsphaltMap;
uniform vec4 uTunnelPortalPos[4];
uniform vec4 uTunnelPortalDir[4];

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

${TUNNEL_LIGHT_EVAL_SNIPPET}

// Analytic screen-space box-filtered periodic square wave:
// Crisp 1px edges close up; smoothly converges to its exact average (duty) at distance -> ZERO temporal shimmer!
float aaPulse(float x, float duty) {
  float w = max(fwidth(x), 0.0005);
  float x0 = x - 0.5 * w;
  float x1 = x + 0.5 * w;
  float i0 = floor(x0) * duty + min(fract(x0), duty);
  float i1 = floor(x1) * duty + min(fract(x1), duty);
  return clamp((i1 - i0) / w, 0.0, 1.0);
}

// Energy-conserving screen-space anti-aliased lane stripe (never pops or flickers when narrower than 1px!)
float aaLine(float x, float center, float halfW) {
  float d = abs(x - center);
  float fw = max(fwidth(x) * 1.15, 0.0014);
  float coverage = clamp((halfW * 2.0) / max(fw, halfW * 2.0), 0.14, 1.0);
  float w = max(halfW, fw * 0.65);
  return (1.0 - smoothstep(w - fw * 0.5, w + fw * 0.5, d)) * coverage;
}

// Crisp painted asphalt directional lane arrow ("this way / that way"):
// lx in [-1, 1] across lane width, ly in [-1, 1] along arrow length (points +ly when dirSign = +1)
// branchSide: 0 = straight only, +1 = straight + right branch, -1 = straight + left branch
float aaLaneArrow(float lx, float ly, float dirSign, float branchSide) {
  float y = ly * dirSign;
  float x = lx * dirSign;
  if (abs(x) > 1.1 || abs(y) > 1.15) return 0.0;
  float fw = max(fwidth(x) + fwidth(y), 0.015);

  // Straight shaft + triangular arrowhead
  float shaft = (1.0 - smoothstep(0.14 - fw, 0.14 + fw, abs(x)))
              * smoothstep(-0.88 - fw, -0.88 + fw, y)
              * (1.0 - smoothstep(0.32 - fw, 0.32 + fw, y));
  float headW = clamp((0.92 - y) * 0.68, 0.0, 0.48);
  float head = (1.0 - smoothstep(headW - fw, headW + fw, abs(x)))
             * smoothstep(0.24 - fw, 0.24 + fw, y)
             * (1.0 - smoothstep(0.92 - fw, 0.92 + fw, y));
  float arrow = max(shaft, head);

  // Optional exit/turn branch chevron arrow ("this way / that way" split lane indicator!)
  if (abs(branchSide) > 0.5) {
    float bx = x * branchSide;
    float diag = abs((bx - 0.10) - (y + 0.18) * 0.85);
    float branchShaft = (1.0 - smoothstep(0.13 - fw, 0.13 + fw, diag))
                      * smoothstep(-0.18 - fw, -0.18 + fw, y)
                      * (1.0 - smoothstep(0.46 - fw, 0.46 + fw, y))
                      * smoothstep(0.05 - fw, 0.05 + fw, bx);
    // Diagonal tip head
    vec2 tip = vec2(bx - 0.62, y - 0.44);
    float tipDist = max(abs(tip.x + tip.y) * 0.72, abs(tip.x - tip.y) * 0.85);
    float branchHead = (1.0 - smoothstep(0.24 - fw, 0.24 + fw, tipDist))
                     * smoothstep(0.22, 0.38, bx);
    arrow = max(arrow, max(branchShaft, branchHead));
  }
  return clamp(arrow, 0.0, 1.0);
}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);

  vec2 wp = vWorldPos.xz;

  // 16x Anisotropic mipmapped realistic crushed-aggregate tarmac (2 layered world scales to eliminate tiling!)
  vec3 aspFine  = texture2D(uAsphaltMap, wp * 0.135).rgb;
  vec3 aspBroad = texture2D(uAsphaltMap, wp * 0.032 + vec2(0.37, 0.61)).rgb;
  float macroPatch = texture(uCloudNoise3D, vec3(wp.x * 0.018, 0.35, wp.y * 0.018)).a;

  // Realistic dark slate-charcoal tarmac calibrated for ACES Filmic tone mapping
  vec3 asphaltCol = mix(aspFine, aspBroad, 0.32) * 0.44;
  asphaltCol *= mix(0.86, 1.14, macroPatch);

  // Subtle aggregate micro-roughness derived cleanly from mipmapped texture luminance (ZERO noisy flicker!)
  float texLum = dot(aspFine, vec3(0.299, 0.587, 0.114));
  float stoneGlint = smoothstep(0.26, 0.48, texLum) * (1.0 - smoothstep(28.0, 210.0, dist));
  vec3 baseN = normalize(vWorldNormal);
  vec3 N = baseN;

  float u = vUv.x;
  float meters = vUv.y;
  bool isSideWall = baseN.y < 0.65;

  if (!isSideWall && (uRoadStyle < 4.5 || uRoadStyle > 6.5)) {
    // Subtle lighter dusty road shoulders
    float edgeDust = smoothstep(0.065, 0.0, u) + smoothstep(0.935, 1.0, u);
    asphaltCol = mix(asphaltCol, vec3(0.095, 0.10, 0.108), clamp(edgeDust, 0.0, 1.0) * 0.36);

    // Authentic darker polished rubber tire-wear wheel tracks along each lane center
    float laneCount = (uRoadStyle < 0.5) ? 6.0 : ((uRoadStyle < 1.5 || uRoadStyle > 6.5) ? 4.0 : 2.0);
    float trackWave = sin(u * 3.14159265 * laneCount);
    float tireWear = smoothstep(0.50, 0.96, abs(trackWave));
    asphaltCol *= mix(1.0, 0.80, tireWear * 0.46);
  }

  if (isSideWall) {
    asphaltCol = mix(vec3(0.24, 0.25, 0.27), vec3(0.35, 0.36, 0.39), macroPatch);
  }

  float whitePaint = 0.0;
  float yellowPaint = 0.0;
  float catEyeStud = 0.0;

  if (!isSideWall) {
    if (uRoadStyle < 0.5) {
      // STYLE 0: 6-LANE DIVIDED EXPRESSWAY (with dashed gore merge/exit lines across elevated openings!)
      float goreDash = aaPulse(meters / 5.5, 0.48);
      bool onViaduct = vWorldPos.y > 7.5;
      bool westGore = onViaduct && (
        (vWorldPos.z >= -180.0 && vWorldPos.z <= -104.0) ||
        (vWorldPos.z >= -304.0 && vWorldPos.z <= -234.0)
      );
      bool eastGore = onViaduct && (vWorldPos.z >= -202.0 && vWorldPos.z <= -130.0);

      whitePaint += aaLine(u, 0.045, 0.0085) * (westGore ? goreDash : 1.0);
      whitePaint += aaLine(u, 0.955, 0.0085) * (eastGore ? goreDash : 1.0);

      yellowPaint += aaLine(u, 0.440, 0.009);
      yellowPaint += aaLine(u, 0.560, 0.009);

      float dash = aaPulse(meters / 12.0, 0.40);
      whitePaint += aaLine(u, 0.175, 0.007) * dash;
      whitePaint += aaLine(u, 0.308, 0.007) * dash;
      whitePaint += aaLine(u, 0.692, 0.007) * dash;
      whitePaint += aaLine(u, 0.825, 0.007) * dash;

      // Painted Highway Directional Lane Arrows ("this way / that way") every 58m!
      float arrowCell = fract((meters + 14.0) / 58.0);
      float arrowY = (arrowCell * 58.0 - 29.0) / 3.4;
      if (abs(arrowY) < 1.2) {
        // Right carriageway (+meters): straight inner/mid + split-exit outer lane!
        whitePaint += aaLaneArrow((u - 0.626) / 0.044, arrowY, 1.0, 0.0);
        whitePaint += aaLaneArrow((u - 0.758) / 0.044, arrowY, 1.0, 0.0);
        whitePaint += aaLaneArrow((u - 0.890) / 0.044, arrowY, 1.0, 1.0);
        // Left carriageway (-meters): straight inner/mid + split-exit outer lane!
        whitePaint += aaLaneArrow((u - 0.374) / 0.044, arrowY, -1.0, 0.0);
        whitePaint += aaLaneArrow((u - 0.242) / 0.044, arrowY, -1.0, 0.0);
        whitePaint += aaLaneArrow((u - 0.110) / 0.044, arrowY, -1.0, 1.0);
      }
    } else if (uRoadStyle < 1.5) {
      // STYLE 1: 4-LANE DIVIDED CITY AVENUE (with central planted green median & turn bays)
      whitePaint += aaLine(u, 0.045, 0.010);
      whitePaint += aaLine(u, 0.955, 0.010);

      yellowPaint += aaLine(u, 0.422, 0.010);
      yellowPaint += aaLine(u, 0.578, 0.010);

      float dash = aaPulse(meters / 9.0, 0.40);
      whitePaint += aaLine(u, 0.232, 0.0085) * dash;
      whitePaint += aaLine(u, 0.768, 0.0085) * dash;

      // Painted City Avenue Directional Arrows every 46m (straight inner + straight/turn outer!)
      float avCell = fract((meters + 10.0) / 46.0);
      float avY = (avCell * 46.0 - 23.0) / 2.8;
      if (abs(avY) < 1.2) {
        whitePaint += aaLaneArrow((u - 0.673) / 0.062, avY, 1.0, 0.0);
        whitePaint += aaLaneArrow((u - 0.861) / 0.062, avY, 1.0, 1.0);
        whitePaint += aaLaneArrow((u - 0.327) / 0.062, avY, -1.0, 0.0);
        whitePaint += aaLaneArrow((u - 0.139) / 0.062, avY, -1.0, 1.0);
      }
    } else if (uRoadStyle < 2.5) {
      // STYLE 2: 2-LANE FLYOVER / UNDERWAY
      whitePaint += aaLine(u, 0.065, 0.015);
      whitePaint += aaLine(u, 0.935, 0.015);

      float dash = aaPulse(meters / 8.0, 0.42);
      yellowPaint += aaLine(u, 0.50, 0.016) * dash;
    } else if (uRoadStyle < 3.5) {
      // STYLE 3: EXPRESSWAY ENTRY / EXIT RAMP
      whitePaint += aaLine(u, 0.075, 0.018);
      yellowPaint += aaLine(u, 0.925, 0.018);
      float rampDash = aaPulse(meters / 7.5, 0.36);
      whitePaint += aaLine(u, 0.50, 0.011) * rampDash * 0.55;
      float rCell = fract((meters + 8.0) / 36.0);
      float rY = (rCell * 36.0 - 18.0) / 2.6;
      if (abs(rY) < 1.2) {
        whitePaint += aaLaneArrow((u - 0.50) / 0.14, rY, 1.0, 0.0);
      }
    } else if (uRoadStyle < 4.5) {
      // STYLE 4: 2-LANE MOUNTAIN SUMMIT HIGHWAY
      whitePaint += aaLine(u, 0.07, 0.016);
      whitePaint += aaLine(u, 0.93, 0.016);

      yellowPaint += aaLine(u, 0.474, 0.014);
      yellowPaint += aaLine(u, 0.526, 0.014);
    } else if (uRoadStyle < 5.5) {
      // STYLE 5: FLUSH 4-WAY STATUE CROSSROADS ROUNDABOUT RING
      vec2 lp = (vUv - 0.5) * 2.0;
      float r = length(lp);
      float ang = atan(lp.y, lp.x);

      yellowPaint += aaLine(r, 0.355, 0.015);

      float ringPhase = (ang / 6.2831853) * 20.0;
      float ringW = max((length(fwidth(lp)) / max(r, 0.15)) * (20.0 / 6.2831853), 0.002);
      float rx0 = ringPhase - 0.5 * ringW;
      float rx1 = ringPhase + 0.5 * ringW;
      float ri0 = floor(rx0) * 0.50 + min(fract(rx0), 0.50);
      float ri1 = floor(rx1) * 0.50 + min(fract(rx1), 0.50);
      float ringDash = clamp((ri1 - ri0) / ringW, 0.0, 1.0);
      whitePaint += aaLine(r, 0.64, 0.013) * ringDash;
    } else if (uRoadStyle < 6.5) {
      // STYLE 6: FLUSH CURVED BELL-MOUTH ROUNDABOUT APPROACH THROAT
      float ax = abs(u);
      whitePaint += aaLine(ax, 0.945, 0.016);

      float inZebra = smoothstep(2.9, 3.15, meters) * (1.0 - smoothstep(6.05, 6.3, meters));
      float inWidth = 1.0 - smoothstep(0.76, 0.82, ax);
      float outsideSplitter = smoothstep(0.11, 0.16, ax);
      float zebraBars = aaPulse(u * 6.5, 0.54);
      whitePaint += zebraBars * inZebra * inWidth * outsideSplitter;

      float inYield = smoothstep(0.75, 0.92, meters) * (1.0 - smoothstep(1.38, 1.55, meters));
      float yieldDash = aaPulse(u * 4.5, 0.52);
      whitePaint += yieldDash * inYield * inWidth * outsideSplitter;
    } else {
      // STYLE 7: REAL-LIFE 4-LANE HIGHWAY TUNNEL ROADWAY (2 lanes each way + double yellow + cat's-eye studs!)
      whitePaint += aaLine(u, 0.042, 0.0095);
      whitePaint += aaLine(u, 0.958, 0.0095);

      // Crisp double solid yellow center divider separating opposing 2-lane carriageways
      yellowPaint += aaLine(u, 0.483, 0.0085);
      yellowPaint += aaLine(u, 0.517, 0.0085);

      // Dashed white lane dividers splitting each carriageway into 2 full highway lanes!
      float dash = aaPulse(meters / 10.0, 0.42);
      whitePaint += aaLine(u, 0.265, 0.0085) * dash;
      whitePaint += aaLine(u, 0.735, 0.0085) * dash;

      // Reflective cat's-eye road studs every 8m along lane dividers & center!
      float studPulse = aaPulse((meters + 1.5) / 8.0, 0.06);
      catEyeStud = studPulse * (
        aaLine(u, 0.265, 0.008) + aaLine(u, 0.735, 0.008) + aaLine(u, 0.50, 0.009)
      );
    }
  }

  float paintWear = mix(0.86, 1.0, smoothstep(0.18, 0.65, texLum * 2.0));
  whitePaint = clamp(whitePaint, 0.0, 1.0) * paintWear;
  yellowPaint = clamp(yellowPaint, 0.0, 1.0) * paintWear;

  vec3 roadPaintWhite  = vec3(0.88, 0.89, 0.91);
  vec3 roadPaintYellow = vec3(0.95, 0.66, 0.05);

  vec3 albedo = asphaltCol;
  albedo = mix(albedo, roadPaintYellow, yellowPaint * 0.96);
  albedo = mix(albedo, roadPaintWhite, whitePaint * 0.96);

  // Real tunnel enclosure & lighting evaluation (0 outside, smooth portal transition to 1 inside!)
  vec3 tunInfo = evalTunnelEnclosure(vWorldPos);
  float inTunnel = tunInfo.x;
  float tunAlong = tunInfo.y;

  vec3 moonDir = normalize(uMoonDir);
  vec3 activeLightDir = normalize(mix(sunDir, moonDir, step(0.5, uNightFactor)));

  float shadowAltitude = 215.0;
  float tToCloud = (shadowAltitude - vWorldPos.y) / max(activeLightDir.y, 0.12);
  vec3 cloudSamplePos = vWorldPos + activeLightDir * tToCloud;
  float dummyRim = 0.0;
  float cloudOcc = sampleCloudDensity(cloudSamplePos, false, dummyRim);
  float shadowMask = clamp(cloudOcc * 1.45, 0.0, 0.72) * (1.0 - smoothstep(480.0, 2600.0, dist));

  float ndotlDay = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  float outdoor = 1.0 - inTunnel;
  float daylight = outdoor * (1.0 - uNightFactor);
  float nightOut = outdoor * uNightFactor;

  vec3 sunLight = vec3(1.18, 1.10, 0.96) * ndotlDay * (1.0 - shadowMask * 0.72) * uSunIntensity * daylight;
  vec3 skyFill  = mix(vec3(0.22, 0.25, 0.30), vec3(0.38, 0.54, 0.78), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * daylight;

  // Outdoor sunlight specular + subtle asphalt grazing Fresnel sheen
  vec3 halfVecDay = normalize(sunDir + toCam);
  float roughness = mix(0.76, 0.36, stoneGlint * 0.55 + (whitePaint + yellowPaint) * 0.25);
  float specPow = mix(14.0, 68.0, 1.0 - roughness);
  float specDay = pow(max(dot(N, halfVecDay), 0.0), specPow) * ndotlDay * (1.0 - shadowMask * 0.85) * daylight;
  float fresnelDay = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 4.0) * 0.075 * daylight;
  vec3 specCol = vec3(1.0, 0.95, 0.86) * specDay * mix(0.16, 0.36, stoneGlint) * uSunIntensity
               + vec3(0.65, 0.80, 1.0) * fresnelDay;

  // IMMENSE NIGHTTIME ROAD LIGHTING:
  // Cool silvery moonlight + warm golden periodic streetlamp pools + wet-night specular ribbons + retro-reflective lanes!
  vec3 nightDiffuse = vec3(0.0);
  vec3 nightSpec = vec3(0.0);
  vec3 nightRetroGlow = vec3(0.0);
  if (nightOut > 0.001) {
    vec3 moonLight = vec3(0.16, 0.24, 0.42) * ndotlMoon * (1.0 - shadowMask * 0.55);
    vec3 nightSkyAmb = mix(vec3(0.018, 0.028, 0.056), vec3(0.055, 0.088, 0.165), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));

    // Periodic golden streetlamp illumination along every highway/avenue/roundabout
    float polePeriod = (uRoadStyle < 0.5) ? 46.0 : ((uRoadStyle < 1.5) ? 42.0 : 52.0);
    float lampWave = (uRoadStyle > 4.5 && uRoadStyle < 6.5)
      ? 0.80
      : (0.28 + 0.72 * pow(0.5 + 0.5 * cos(meters * (6.2831853 / polePeriod)), 2.2));
    vec3 goldenStreet = vec3(1.15, 0.68, 0.24) * (0.34 + 0.62 * lampWave) * uNightLightIntensity;

    nightDiffuse = (moonLight + nightSkyAmb + goldenStreet * 0.54) * nightOut;

    // Shimmering wet-night tarmac reflections (cool silver moon sheen + stretched golden lamp ribbons!)
    vec3 halfMoon = normalize(moonDir + toCam);
    float moonSpec = pow(max(dot(N, halfMoon), 0.0), specPow * 0.9) * ndotlMoon;
    float grazing = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 2.8);
    float laneRibbon = (uRoadStyle > 4.5 && uRoadStyle < 6.5)
      ? 0.55
      : (0.28 + 0.72 * (exp(-pow((u - 0.25) * 4.0, 2.0)) + exp(-pow((u - 0.75) * 4.0, 2.0))));

    nightSpec = (
        vec3(0.55, 0.75, 1.0) * (moonSpec * 0.38 + grazing * 0.14)
      + vec3(1.12, 0.66, 0.22) * grazing * laneRibbon * lampWave * 0.34 * uNightLightIntensity
    ) * nightOut;

    // Retro-reflective glass-bead road paint catches headlights & streetlamps vividly at night!
    vec3 paintGlow = roadPaintWhite * whitePaint * 0.32 + roadPaintYellow * yellowPaint * 0.46;
    // Sparkling highway cat's-eye studs on expressways & avenues at night!
    float nightStud = 0.0;
    if (!isSideWall && uRoadStyle < 1.5) {
      float sp = aaPulse((meters + 2.0) / 14.0, 0.05);
      nightStud = sp * (aaLine(u, 0.440, 0.008) + aaLine(u, 0.560, 0.008));
    }
    nightRetroGlow = (paintGlow * (0.42 + 0.58 * lampWave) + vec3(1.35, 0.90, 0.24) * nightStud) * nightOut * uNightLightIntensity;
  }

  // Real-life Highway Tunnel Interior Lighting Effects:
  // Periodic overhead twin-row LED light pools + side-wall LED spill + stretched glossy tarmac light ribbons!
  vec3 tunDiffuse = vec3(0.0);
  vec3 tunSpec = vec3(0.0);
  if (inTunnel > 0.001) {
    float ceilPool = 0.56 + 0.44 * pow(0.5 + 0.5 * cos(tunAlong * (6.2831853 / 12.0)), 2.2);
    float wallPool = 0.42 + 0.58 * pow(0.5 + 0.5 * cos((tunAlong - 4.0) * (6.2831853 / 16.0)), 2.8);
    float edgeProx = exp(-pow(u * 4.5, 2.0)) + exp(-pow((1.0 - u) * 4.5, 2.0));
    float ceilRowL = exp(-pow((u - 0.18) * 4.2, 2.0));
    float ceilRowR = exp(-pow((u - 0.82) * 4.2, 2.0));
    float ceilCenter = exp(-pow((u - 0.50) * 2.4, 2.0));

    // Bright modern cool-white ceiling LED illumination + warm-white wall bounce on 4-lane roadway
    vec3 ledWhite = vec3(0.96, 0.99, 1.06);
    vec3 sideWarm = vec3(1.08, 0.92, 0.72);
    tunDiffuse = (ledWhite * (0.62 + 0.55 * ceilPool) * (0.65 + 0.35 * ceilCenter)
                + sideWarm * wallPool * edgeProx * 0.45) * inTunnel;

    // Realistic stretched glossy specular reflections of the overhead LED rows down the tarmac!
    float grazing = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 2.4);
    float ribbon = (ceilRowL + ceilRowR) * (0.45 + 0.55 * ceilPool) + edgeProx * wallPool * 0.4;
    tunSpec = ledWhite * ribbon * grazing * mix(0.28, 0.55, 1.0 - roughness) * inTunnel;
  }

  vec3 studGlow = vec3(1.35, 1.15, 0.55) * catEyeStud * (0.25 + 0.95 * inTunnel + 0.75 * nightOut);
  vec3 litColor = albedo * (sunLight * 1.00 + skyFill * 0.48 + nightDiffuse + tunDiffuse * 1.15)
                + specCol + nightSpec + nightRetroGlow + tunSpec + studGlow;

  ${HORIZON_FOG_SNIPPET}
  // Inside tunnels replace sky horizon mist with subtle warm-cool enclosed tunnel depth haze!
  vec3 tunHaze = vec3(0.14, 0.16, 0.19);
  float tunFog = 1.0 - exp(-dist * 0.0036);
  vec3 finalOutdoor = mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0));
  vec3 finalTunnel  = mix(litColor, tunHaze, clamp(tunFog * 0.65, 0.0, 0.72));
  vec3 finalColor   = mix(finalOutdoor, finalTunnel, inTunnel);

  gl_FragColor = vec4(finalColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Architectural cast-concrete & carved travertine stone shader for flyover decks, tapered bridge piers,
 * Jersey parapets, median planter curbs, tunnel keystones/coping, mountain guardrails & statue pedestals.
 */
export const CONCRETE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform vec4 uTunnelPortalPos[4];
uniform vec4 uTunnelPortalDir[4];

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

${TUNNEL_LIGHT_EVAL_SNIPPET}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);

  float grain = texture(uCloudNoise3D, vWorldPos * 0.16).b;
  float stain = texture(uCloudNoise3D, vWorldPos * 0.035).a;

  vec3 concreteBase = mix(vec3(0.38, 0.40, 0.43), vec3(0.64, 0.65, 0.67), grain * 0.5 + stain * 0.5);
  float undersideAO = mix(0.56, 1.0, smoothstep(-0.3, 0.5, N.y));
  concreteBase *= undersideAO;

  vec3 tunInfo = evalTunnelEnclosure(vWorldPos);
  float inTunnel = tunInfo.x;
  float tunAlong = tunInfo.y;
  float outdoor = 1.0 - inTunnel;
  float daylight = outdoor * (1.0 - uNightFactor);
  float nightOut = outdoor * uNightFactor;

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  vec3 sunLight = vec3(1.16, 1.08, 0.95) * ndotl * uSunIntensity * daylight;
  vec3 skyAmb = mix(vec3(0.26, 0.30, 0.37), vec3(0.50, 0.64, 0.84), N.y * 0.5 + 0.5) * daylight;

  // Moonlit concrete + warm golden streetlamp & statue uplight bounce on curbs, piers & viaducts!
  vec3 nightLight = (
      vec3(0.14, 0.21, 0.36) * ndotlMoon
    + mix(vec3(0.06, 0.055, 0.07), vec3(0.055, 0.085, 0.16), N.y * 0.5 + 0.5)
    + vec3(0.42, 0.27, 0.11) * (0.45 + 0.55 * smoothstep(14.0, 0.5, vWorldPos.y)) * uNightLightIntensity
  ) * nightOut;

  vec3 tunLight = vec3(0.0);
  if (inTunnel > 0.001) {
    float wallPool = 0.52 + 0.48 * pow(0.5 + 0.5 * cos((tunAlong - 4.0) * (6.2831853 / 16.0)), 2.5);
    float ceilPool = 0.58 + 0.42 * pow(0.5 + 0.5 * cos(tunAlong * (6.2831853 / 12.0)), 2.0);
    tunLight = (vec3(0.95, 0.98, 1.04) * ceilPool * 0.68 + vec3(1.06, 0.92, 0.72) * wallPool * 0.42) * inTunnel;
  }

  vec3 litColor = concreteBase * (sunLight * 0.96 + skyAmb * 0.48 + nightLight + tunLight);

  ${HORIZON_FOG_SNIPPET}
  vec3 tunHaze = vec3(0.14, 0.16, 0.19);
  float tunFog = 1.0 - exp(-dist * 0.0036);
  vec3 finalOutdoor = mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0));
  vec3 finalTunnel  = mix(litColor, tunHaze, clamp(tunFog * 0.65, 0.0, 0.72));
  gl_FragColor = vec4(mix(finalOutdoor, finalTunnel, inTunnel), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Authentic procedural Red/Terracotta Running-Bond Brick Masonry shader for Mountain Tunnel Portals,
 * arched voussoir brick outlines, and flared brick wing retaining walls!
 */
export const BRICK_MASONRY_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

float brickHash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);

  // Tri-planar / UV-scaled brick courses with screen-space derivative filtering (zero distant shimmer!)
  vec2 uvBrick = vUv * vec2(1.45, 3.4);
  vec2 fwBrick = max(fwidth(uvBrick), vec2(0.002));
  float brickDetailFade = 1.0 - smoothstep(0.28, 0.78, max(fwBrick.x, fwBrick.y));

  float row = floor(uvBrick.y);
  float colOffset = mod(row, 2.0) * 0.5;
  vec2 cell = vec2(floor(uvBrick.x + colOffset), row);
  vec2 f = fract(vec2(uvBrick.x + colOffset, uvBrick.y));

  // Screen-space anti-aliased pale lime-mortar joints between bricks
  float mxW = max(0.04, fwBrick.x * 0.8);
  float myW = max(0.055, fwBrick.y * 0.8);
  float mortarX = smoothstep(0.055, 0.055 + mxW, f.x) * (1.0 - smoothstep(0.945 - mxW, 0.945, f.x));
  float mortarY = smoothstep(0.09, 0.09 + myW, f.y) * (1.0 - smoothstep(0.91 - myW, 0.91, f.y));
  float isBrick = mix(0.78, mortarX * mortarY, brickDetailFade);

  float idRand = brickHash(cell);
  float idRand2 = brickHash(cell + vec2(19.7, -7.3));
  float microTex = texture(uCloudNoise3D, vWorldPos * 0.32).b;

  vec3 clayDeep   = vec3(0.28, 0.068, 0.042);
  vec3 clayWarm   = vec3(0.52, 0.145, 0.075);
  vec3 clayOchre  = vec3(0.46, 0.195, 0.095);
  vec3 avgBrick   = vec3(0.42, 0.125, 0.066);
  vec3 brickCol   = mix(clayDeep, clayWarm, idRand);
  brickCol        = mix(brickCol, clayOchre, idRand2 * 0.42);
  brickCol        = mix(avgBrick, brickCol, brickDetailFade);
  brickCol       *= mix(0.84, 1.12, microTex);

  vec3 mortarCol = vec3(0.54, 0.52, 0.48) * mix(0.88, 1.06, microTex);
  vec3 albedo = mix(mortarCol, brickCol, isBrick);

  float groundWear = smoothstep(0.0, 2.4, vWorldPos.y);
  albedo *= mix(0.76, 1.0, groundWear);

  vec3 bumpedN = normalize(N + vec3((f.x - 0.5) * 0.14, (f.y - 0.5) * 0.16, 0.0) * (1.0 - isBrick) * brickDetailFade);

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(bumpedN, sunDir), 0.0);
  float ndotlMoon = max(dot(bumpedN, moonDir), 0.0);
  vec3 sunLight = vec3(1.18, 1.09, 0.95) * ndotl * uSunIntensity * (1.0 - uNightFactor);
  vec3 skyAmb = mix(vec3(0.22, 0.25, 0.31), vec3(0.46, 0.60, 0.80), bumpedN.y * 0.5 + 0.5) * (1.0 - uNightFactor);

  // Brick tunnel portals warmly illuminated by portal floodlamps + interior tunnel glow + cool moonlight!
  vec3 nightBrickLight = (
      vec3(0.14, 0.22, 0.38) * ndotlMoon
    + vec3(0.04, 0.06, 0.12)
    + vec3(0.68, 0.46, 0.22) * smoothstep(18.0, 0.0, vWorldPos.y) * uNightLightIntensity
  ) * uNightFactor;

  vec3 litColor = albedo * (sunLight * 1.22 + skyAmb * 0.72 + nightBrickLight);

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Real-Life Modern 4-Lane Architectural Highway Tunnel Interior Shader:
 * - Lower vertical side walls (vUv.x < 0.22 || vUv.x > 0.78): Smooth, FLAT bright reflective
 *   ceramic/precast concrete cladding panels with clean anti-aliased panel joints, reflective
 *   safety guide band, and luminous radial light cones cast around every side-wall LED fixture!
 * - Upper arched vault (0.22..0.78): Sleek dark-slate acoustic precast concrete arch segments
 *   with crisp structural ring ribs every 12m and bright glowing twin overhead LED strip halos!
 */
export const TUNNEL_INTERIOR_FRAGMENT_SHADER = /* glsl */ `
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

  // Perimeter coordinate u (0 = left floor, 0.22 = left springline 4.6m, 0.5 = crown 11.4m, 0.78 = right springline, 1.0 = right floor)
  float u = vUv.x;
  float meters = vUv.y;
  float wallH = min(u, 1.0 - u) / 0.22; // 0 at floor, 1.0 at top of flat vertical side wall (4.6m)
  float isFlatWall = 1.0 - smoothstep(0.95, 1.03, wallH);

  // Subtle smooth precast micro-tone (clean architectural concrete, ZERO noisy grit!)
  float subtleTone = texture(uCloudNoise3D, vWorldPos * 0.04).a;

  // 1. Flat Lower Reflective Ceramic/Precast Wall Panels (clean white-ivory architectural cladding!)
  vec2 tileCoord = vec2(meters / 2.4, wallH * 4.0);
  vec2 tileFw = max(fwidth(tileCoord), vec2(0.002));
  vec2 tileF = fract(tileCoord);
  float seamX = smoothstep(0.0, max(0.022, tileFw.x * 1.1), tileF.x) * (1.0 - smoothstep(1.0 - max(0.022, tileFw.x * 1.1), 1.0, tileF.x));
  float seamY = smoothstep(0.0, max(0.026, tileFw.y * 1.1), tileF.y) * (1.0 - smoothstep(1.0 - max(0.026, tileFw.y * 1.1), 1.0, tileF.y));
  float tileFace = mix(0.84, 1.0, seamX * seamY);

  vec3 ceramicPanel = vec3(0.68, 0.71, 0.74) * mix(0.94, 1.04, subtleTone) * tileFace;
  // Subtle lower concrete baseboard plinth & crisp green/white horizontal highway safety stripe at y~1.3m
  float plinth = 1.0 - smoothstep(0.14, 0.19, wallH);
  ceramicPanel = mix(ceramicPanel, vec3(0.32, 0.34, 0.37), plinth);
  float safetyStripe = smoothstep(0.27, 0.29, wallH) * (1.0 - smoothstep(0.33, 0.35, wallH));
  ceramicPanel = mix(ceramicPanel, vec3(0.12, 0.56, 0.34), safetyStripe * 0.85);
  // Dark acoustic shadow reveal right at the flat-wall-to-arch-ceiling cornice line
  float cornice = smoothstep(0.92, 0.99, wallH) * (1.0 - smoothstep(0.99, 1.06, wallH));

  // 2. Upper Smooth Precast Concrete Vault Ceiling with crisp structural segment rings every 12m
  float ringPhase = fract(meters / 12.0);
  float ringJoint = 1.0 - smoothstep(0.0, 0.035, min(ringPhase, 1.0 - ringPhase));
  vec3 vaultConcrete = vec3(0.155, 0.168, 0.188) * mix(0.92, 1.08, subtleTone);
  vaultConcrete = mix(vaultConcrete, vec3(0.085, 0.095, 0.11), ringJoint * 0.65);

  vec3 baseAlbedo = mix(vaultConcrete, ceramicPanel, isFlatWall);
  baseAlbedo *= (1.0 - cornice * 0.45);

  // 3. REALISTIC TUNNEL LIGHTING EFFECTS:
  //    (A) Side Wall Recessed LED Lamp Halos (mounted at wallH ~ 0.70, every 16m along BOTH flat walls!)
  float sidePhase = (meters - 4.0) / 16.0;
  float sideDistZ = abs(fract(sidePhase + 0.5) - 0.5) * 16.0;
  float sideDistY = abs(wallH - 0.70) * 4.6;
  float sideLampHalo = exp(-(sideDistZ * sideDistZ * 0.065 + sideDistY * sideDistY * 0.42)) * isFlatWall;

  //    (B) Twin Overhead Continuous Linear Ceiling LED Strip Halos (at u = 0.35 and u = 0.65 every 12m!)
  float ceilPhase = meters / 12.0;
  float ceilDistZ = abs(fract(ceilPhase + 0.5) - 0.5) * 12.0;
  float stripGlowZ = smoothstep(4.2, 1.6, ceilDistZ);
  float ceilRowDist = min(abs(u - 0.35), abs(u - 0.65));
  float ceilStripHalo = exp(-ceilRowDist * ceilRowDist * 190.0) * (0.48 + 0.52 * stripGlowZ) * (1.0 - isFlatWall * 0.85);
  float ceilAmbientPool = (0.58 + 0.42 * pow(0.5 + 0.5 * cos(meters * (6.2831853 / 12.0)), 2.0));

  //    (C) Subtle Emerald Emergency Exit Glow every 48m along lower flat wall
  float sosPhase = (meters - 24.0) / 48.0;
  float sosDistZ = abs(fract(sosPhase + 0.5) - 0.5) * 48.0;
  float sosDistY = abs(wallH - 0.42) * 4.6;
  float sosHalo = exp(-(sosDistZ * sosDistZ * 0.12 + sosDistY * sosDistY * 0.75)) * isFlatWall;

  //    (D) Crisp reflective ceramic specular sheen along the flat lower walls!
  float fresnel = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 3.0);
  vec3 wallGloss = vec3(0.85, 0.92, 1.0) * fresnel * isFlatWall * (0.14 + 0.22 * ceilAmbientPool);

  vec3 coolWhiteLED = vec3(0.95, 0.99, 1.06);
  vec3 warmWallLED  = vec3(1.12, 0.98, 0.80);

  vec3 diffuseLight = coolWhiteLED * (0.44 + 0.56 * ceilAmbientPool) * mix(0.68, 0.98, isFlatWall)
                    + warmWallLED * sideLampHalo * 0.95;

  vec3 litColor = baseAlbedo * diffuseLight
                + warmWallLED * sideLampHalo * 0.28
                + coolWhiteLED * ceilStripHalo * 0.62
                + vec3(0.12, 0.85, 0.38) * sosHalo * 0.24
                + wallGloss;

  // Atmospheric tunnel depth haze (replaces bright blue sky fog inside enclosed bores!)
  vec3 tunHaze = vec3(0.14, 0.16, 0.19);
  float tunFog = 1.0 - exp(-dist * 0.0036);
  gl_FragColor = vec4(mix(litColor, tunHaze, clamp(tunFog * 0.65, 0.0, 0.72)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Fibrous furrowed wood-bark shader for multi-branch tree trunks, primary boughs & secondary limbs!
 */
export const BARK_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

float barkHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float barkNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(barkHash(i), barkHash(i + vec2(1.0, 0.0)), u.x),
    mix(barkHash(i + vec2(0.0, 1.0)), barkHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);

  // Vertically stretched bark ridges & fibrous fissures
  vec2 bp = vec2(vUv.x * 11.0, vUv.y * 2.2);
  float furrow = barkNoise(bp) * 0.6 + barkNoise(bp * 2.6 + vec2(3.1, 1.7)) * 0.4;
  float fineGrain = barkNoise(bp * 7.0);

  vec3 creviceDark = vec3(0.068, 0.045, 0.030);
  vec3 barkWarm    = vec3(0.195, 0.132, 0.088);
  vec3 lichenGrey  = vec3(0.24, 0.21, 0.17);

  vec3 albedo = mix(creviceDark, barkWarm, smoothstep(0.22, 0.82, furrow));
  albedo = mix(albedo, lichenGrey, smoothstep(0.68, 0.94, fineGrain) * 0.28);

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  vec3 sunLight = vec3(1.18, 1.10, 0.94) * ndotl * uSunIntensity * (1.0 - uNightFactor);
  vec3 skyFill  = mix(vec3(0.14, 0.16, 0.18), vec3(0.36, 0.48, 0.64), N.y * 0.5 + 0.5) * (1.0 - uNightFactor);
  vec3 nightBark = (
      vec3(0.12, 0.19, 0.34) * ndotlMoon
    + vec3(0.035, 0.055, 0.10)
    + vec3(0.56, 0.36, 0.14) * uNightLightIntensity
  ) * uNightFactor;
  vec3 litColor = albedo * (sunLight * 1.2 + skyFill * 0.78 + nightBark);

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Alpha-cutout individual botanical leaf-sprig shader with serrated silhouettes, leaf veins,
 * double-sided lighting, and sunlit green-gold translucency!
 */
export const LEAF_CANOPY_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uLeafMap;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec4 tex = texture2D(uLeafMap, vUv);
  if (tex.a < 0.42) discard;

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  // Gentle organic canopy tonal diversity per branch cluster
  float hueVar = texture(uCloudNoise3D, vWorldPos * 0.09).r;
  vec3 tint = mix(vec3(0.86, 0.96, 0.84), vec3(1.12, 1.06, 0.82), hueVar);
  vec3 leafAlbedo = tex.rgb * tint;

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  float wrapSun = max((dot(N, sunDir) + 0.48) / 1.48, 0.0);
  float backLight = pow(clamp(dot(viewDir, sunDir), 0.0, 1.0), 2.5) * 0.35;

  vec3 sunLight = vec3(1.20, 1.13, 0.94) * (ndotl * 0.72 + wrapSun * 0.48) * uSunIntensity * (1.0 - uNightFactor);
  vec3 skyFill  = mix(vec3(0.11, 0.18, 0.12), vec3(0.35, 0.52, 0.68), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - uNightFactor);

  // Night foliage: cool silvery moonlit tops + warm golden streetlamp under-canopy glow!
  float wrapMoon = max((dot(N, moonDir) + 0.45) / 1.45, 0.0);
  float underside = clamp(1.0 - (N.y * 0.5 + 0.5), 0.0, 1.0);
  vec3 nightLeafLight = (
      vec3(0.16, 0.25, 0.42) * wrapMoon
    + vec3(0.035, 0.06, 0.10)
    + vec3(0.72, 0.48, 0.18) * (0.45 + 0.55 * underside) * uNightLightIntensity
  ) * uNightFactor;

  vec3 litColor = leafAlbedo * (sunLight * 1.18 + skyFill * 0.78 + nightLeafLight)
                + leafAlbedo * vec3(0.45, 0.55, 0.12) * backLight * uSunIntensity * (1.0 - uNightFactor);

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Vertex shader forwarding per-vertex flower colors alongside world pos/normal/UV.
 */
export const FLOWER_VERTEX_SHADER = /* glsl */ `
attribute vec3 color;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vUv = uv;
  vColor = color;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

/**
 * Alpha-cutout multi-petal ornamental flower blossom shader tinted vibrantly per cluster
 * (magenta-pink, golden-yellow, coral-orange, lavender, and ivory-white!).
 */
export const FLOWER_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uFlowerMap;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vec4 tex = texture2D(uFlowerMap, vUv);
  if (tex.a < 0.42) discard;

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  // Preserve green calyx leaves & golden stamens while tinting white petals with rich per-cluster blossom color
  float saturation = max(max(tex.r, tex.g), tex.b) - min(min(tex.r, tex.g), tex.b);
  float isPetal = 1.0 - smoothstep(0.14, 0.34, saturation);
  vec3 albedo = mix(tex.rgb, tex.rgb * vColor, isPetal);

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  float wrapSun = max((dot(N, sunDir) + 0.55) / 1.55, 0.0);
  float wrapMoon = max((dot(N, moonDir) + 0.50) / 1.50, 0.0);
  vec3 sunLight = vec3(1.18, 1.12, 0.98) * (ndotl * 0.65 + wrapSun * 0.52) * uSunIntensity * (1.0 - uNightFactor);
  vec3 skyFill  = mix(vec3(0.20, 0.22, 0.26), vec3(0.45, 0.58, 0.76), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - uNightFactor);
  vec3 nightFlower = (
      vec3(0.18, 0.26, 0.44) * wrapMoon
    + vec3(0.76, 0.54, 0.24) * 0.75 * uNightLightIntensity
  ) * uNightFactor;
  vec3 litColor = albedo * (sunLight * 1.15 + skyFill * 0.78 + nightFlower);

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Self-illuminated LED overhead tunnel speedometer & lane-control gantry display shader!
 */
export const TUNNEL_SIGN_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform sampler2D uSignMap;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);

  vec3 texCol = texture2D(uSignMap, vUv).rgb;
  // Boost luminous LED elements (red speed rings, white 80 digits, green downward lane arrows, cyan radar)
  float lum = max(texCol.r, max(texCol.g, texCol.b));
  float ledMask = smoothstep(0.16, 0.36, lum);
  vec3 litColor = mix(texCol * 0.85, texCol * 2.45, ledMask);

  vec3 tunHaze = vec3(0.14, 0.16, 0.19);
  float tunFog = 1.0 - exp(-dist * 0.0032);
  gl_FragColor = vec4(mix(litColor, tunHaze, clamp(tunFog * 0.45, 0.0, 0.55)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Lush botanical greenery shader for planted median groundcover beds & roundabout lawns.
 */
export const FOLIAGE_FRAGMENT_SHADER = /* glsl */ `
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
  vec3 N = normalize(vWorldNormal);

  float leafFine  = texture(uCloudNoise3D, vWorldPos * 0.85).b;
  float leafClump = texture(uCloudNoise3D, vWorldPos * 0.14).a;
  float hueShift  = texture(uCloudNoise3D, vWorldPos * 0.055 + vec3(0.2, 0.4, 0.1)).r;

  vec3 forestDeep  = vec3(0.032, 0.115, 0.038);
  vec3 emeraldMid  = vec3(0.068, 0.245, 0.062);
  vec3 oliveSunlit = vec3(0.165, 0.335, 0.072);

  vec3 leafCol = mix(forestDeep, emeraldMid, clamp(leafClump * 0.75 + leafFine * 0.35, 0.0, 1.0));
  leafCol = mix(leafCol, oliveSunlit, clamp(hueShift * 0.45 + smoothstep(0.35, 0.95, N.y) * 0.42, 0.0, 1.0));

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  float wrapSun = max((dot(N, sunDir) + 0.42) / 1.42, 0.0);
  float wrapMoon = max((dot(N, moonDir) + 0.42) / 1.42, 0.0);
  vec3 sunLight = vec3(1.18, 1.12, 0.94) * (ndotl * 0.78 + wrapSun * 0.42) * uSunIntensity * (1.0 - uNightFactor);
  vec3 skyFill  = mix(vec3(0.09, 0.15, 0.11), vec3(0.32, 0.48, 0.62), N.y * 0.5 + 0.5) * (1.0 - uNightFactor);
  vec3 nightFoliage = (
      vec3(0.15, 0.24, 0.42) * wrapMoon
    + vec3(0.68, 0.44, 0.16) * 0.75 * uNightLightIntensity
  ) * uNightFactor;

  vec3 litColor = leafCol * (sunLight * 1.25 + skyFill * 0.75 + nightFoliage);

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Dual-mode architectural metal shader:
 * - vUv.x < 0.5: Brushed dark gunmetal steel for street lightpole masts & luminaire housings
 * - vUv.x >= 0.5: Sculpted patinated architectural bronze & warm gilded highlights for Crossroads Statues!
 */
export const METAL_STATUE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform vec4 uTunnelPortalPos[4];
uniform vec4 uTunnelPortalDir[4];

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

${TUNNEL_LIGHT_EVAL_SNIPPET}

void main() {
  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 toCam = -viewDir;
  vec3 sunDir = normalize(uSunDir);
  vec3 N = normalize(vWorldNormal);

  float patinaNoise = texture(uCloudNoise3D, vWorldPos * 0.28).b;
  bool isBronzeStatue = vUv.x >= 0.5;
  bool isBrushedSteel = vUv.x >= 0.32 && vUv.x < 0.5;

  vec3 baseMetal;
  vec3 specTint;
  float specPow;
  float specStrength;

  if (isBronzeStatue) {
    vec3 darkBronze = vec3(0.14, 0.095, 0.052);
    vec3 warmGold   = vec3(0.56, 0.39, 0.16);
    vec3 verdigris  = vec3(0.12, 0.24, 0.21);
    baseMetal = mix(darkBronze, warmGold, smoothstep(0.15, 0.85, patinaNoise * 0.55 + max(N.y, 0.0) * 0.45));
    baseMetal = mix(baseMetal, verdigris, (1.0 - smoothstep(-0.2, 0.4, N.y)) * 0.24 * patinaNoise);
    specTint = vec3(1.0, 0.84, 0.52);
    specPow = 42.0;
    specStrength = 0.85;
  } else if (isBrushedSteel) {
    // Bright galvanized/stainless industrial steel for tunnel jet ventilation fan shrouds, flanges & handrails
    baseMetal = mix(vec3(0.28, 0.31, 0.35), vec3(0.52, 0.56, 0.62), patinaNoise * 0.45 + max(N.y, 0.0) * 0.35);
    specTint = vec3(0.92, 0.96, 1.0);
    specPow = 64.0;
    specStrength = 0.92;
  } else {
    // Sleek dark architectural charcoal-gunmetal for street lightpoles & gantry trusses
    baseMetal = mix(vec3(0.07, 0.078, 0.09), vec3(0.15, 0.168, 0.19), patinaNoise * 0.5 + max(N.y, 0.0) * 0.3);
    specTint = vec3(0.82, 0.90, 1.0);
    specPow = 54.0;
    specStrength = 0.58;
  }

  vec3 tunInfo = evalTunnelEnclosure(vWorldPos);
  float inTunnel = tunInfo.x;
  float tunAlong = tunInfo.y;
  float outdoor = 1.0 - inTunnel;
  float daylight = outdoor * (1.0 - uNightFactor);
  float nightOut = outdoor * uNightFactor;

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  vec3 halfVec = normalize(sunDir + toCam);
  float spec = pow(max(dot(N, halfVec), 0.0), specPow) * (0.35 + 0.65 * ndotl) * daylight;
  float fresnel = pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 3.0);

  vec3 sunLight = vec3(1.18, 1.10, 0.96) * ndotl * uSunIntensity * daylight;
  vec3 skyAmb   = mix(vec3(0.18, 0.22, 0.28), vec3(0.44, 0.60, 0.82), N.y * 0.5 + 0.5) * daylight;

  // Dramatic night metal lighting: silvery moonlit rims + warm architectural golden uplights on bronze statues!
  vec3 nightMetalLight = vec3(0.0);
  vec3 nightMetalSpec = vec3(0.0);
  if (nightOut > 0.001) {
    float ndotlMoon = max(dot(N, moonDir), 0.0);
    vec3 halfMoon = normalize(moonDir + toCam);
    float specMoon = pow(max(dot(N, halfMoon), 0.0), specPow * 0.85) * (0.35 + 0.65 * ndotlMoon);

    // Upward golden spotlight catching the sculpted bronze Crossroads Statues!
    vec3 upSpotDir = normalize(vec3(0.15, -0.88, 0.45));
    float upCatch = clamp(dot(N, -upSpotDir) * 0.65 + 0.35, 0.12, 1.0);
    float statueBoost = isBronzeStatue ? 2.1 : 0.65;

    nightMetalLight = (
        vec3(0.16, 0.24, 0.42) * ndotlMoon
      + vec3(0.04, 0.06, 0.12)
      + vec3(1.15, 0.76, 0.30) * upCatch * 0.62 * statueBoost * uNightLightIntensity
    ) * nightOut;

    nightMetalSpec = (
        vec3(0.65, 0.82, 1.0) * (specMoon * 0.75 + fresnel * 0.28)
      + vec3(1.0, 0.80, 0.40) * fresnel * 0.55 * statueBoost * uNightLightIntensity
    ) * nightOut;
  }

  vec3 tunLight = vec3(0.0);
  vec3 tunSpec = vec3(0.0);
  if (inTunnel > 0.001) {
    float ceilPool = 0.58 + 0.42 * pow(0.5 + 0.5 * cos(tunAlong * (6.2831853 / 12.0)), 2.0);
    vec3 tunLDir = normalize(vec3(0.0, 0.85, 0.52));
    float tNdotL = clamp(dot(N, tunLDir) * 0.55 + 0.45, 0.2, 1.0);
    vec3 tHalf = normalize(tunLDir + toCam);
    float tSpec = pow(max(dot(N, tHalf), 0.0), specPow * 0.7);
    tunLight = vec3(0.96, 1.0, 1.08) * ceilPool * tNdotL * 1.15 * inTunnel;
    tunSpec  = specTint * (tSpec * 0.65 + fresnel * 0.32) * ceilPool * inTunnel;
  }

  vec3 litColor = baseMetal * (sunLight * 1.15 + skyAmb * 0.78 + nightMetalLight + tunLight)
                + specTint * (spec * specStrength + fresnel * 0.16 * daylight) * uSunIntensity
                + nightMetalSpec
                + tunSpec;

  ${HORIZON_FOG_SNIPPET}
  vec3 tunHaze = vec3(0.14, 0.16, 0.19);
  float tunFog = 1.0 - exp(-dist * 0.0036);
  vec3 finalOutdoor = mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0));
  vec3 finalTunnel  = mix(litColor, tunHaze, clamp(tunFog * 0.65, 0.0, 0.72));
  gl_FragColor = vec4(mix(finalOutdoor, finalTunnel, inTunnel), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Multi-mode luminous LED fixture shader (encoded via vUv.x):
 * - vUv.x < 0.35: Warm golden streetlamp / amber tunnel curb guide LEDs
 * - 0.35 <= vUv.x < 0.70: Bright daylight-white linear tunnel ceiling & side-wall LED strips
 * - vUv.x >= 0.70: Luminous emerald-green tunnel emergency exit / SOS beacon markers
 */
export const LAMP_GLOW_FRAGMENT_SHADER = /* glsl */ `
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

  float nightBoost = mix(1.0, 2.45 * uNightLightIntensity, uNightFactor);
  vec3 glowCol = vec3(2.05, 1.52, 0.76) * nightBoost;
  if (vUv.x >= 0.70) {
    glowCol = vec3(0.18, 2.45, 0.86) * mix(1.0, 1.45, uNightFactor);
  } else if (vUv.x >= 0.35) {
    glowCol = vec3(2.25, 2.38, 2.60) * mix(1.0, 1.4, uNightFactor);
  }

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(glowCol, horizonMist, clamp(fogFactor * 0.35, 0.0, 0.50)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * High-contrast 3D raised speedbreaker shader with alternating yellow-and-black diagonal warning chevrons.
 */
export const SPEEDBREAKER_FRAGMENT_SHADER = /* glsl */ `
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
  vec3 N = normalize(vWorldNormal);

  float grit = texture(uCloudNoise3D, vWorldPos * 0.45).b;
  // Analytic box-filtered diagonal hazard stripes (zero distant speedbreaker shimmer!)
  float stripeCoord = vUv.x * 0.65 + vUv.y * 0.45;
  float sw = max(fwidth(stripeCoord), 0.002);
  float sx0 = stripeCoord - 0.5 * sw;
  float sx1 = stripeCoord + 0.5 * sw;
  float si0 = floor(sx0) * 0.52 + min(fract(sx0), 0.52);
  float si1 = floor(sx1) * 0.52 + min(fract(sx1), 0.52);
  float stripe = clamp((si1 - si0) / sw, 0.0, 1.0);
  vec3 darkRubber = vec3(0.025, 0.026, 0.030) * (0.85 + 0.3 * grit);
  vec3 hazardYellow = vec3(0.96, 0.68, 0.04) * (0.88 + 0.22 * grit);
  vec3 albedo = mix(darkRubber, hazardYellow, stripe);

  vec3 moonDir = normalize(uMoonDir);
  float ndotl = max(dot(N, sunDir), 0.0);
  float ndotlMoon = max(dot(N, moonDir), 0.0);
  vec3 sunLight = vec3(1.2, 1.12, 0.98) * ndotl * uSunIntensity * (1.0 - uNightFactor);
  vec3 skyAmb = mix(vec3(0.24, 0.28, 0.34), vec3(0.48, 0.64, 0.86), N.y * 0.5 + 0.5) * (1.0 - uNightFactor);
  vec3 nightBump = (vec3(0.15, 0.23, 0.38) * ndotlMoon + vec3(0.85, 0.58, 0.24) * 0.75 * uNightLightIntensity) * uNightFactor;
  // Reflective yellow hazard stripes stand out clearly at night!
  vec3 litColor = albedo * (sunLight * 1.2 + skyAmb * 0.72 + nightBump)
                + hazardYellow * stripe * 0.28 * uNightFactor * uNightLightIntensity;

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Sculptural architectural white mountain landform shader matching infiniteWhiteFloor.glsl.ts,
 * WITH exact arched tunnel portal cutouts (uTunnelPortalPos / uTunnelPortalDir) so every brick
 * mountain tunnel opens cleanly straight into the dark vaulted lit tunnel interior with ZERO white blocking!
 */
export const WHITE_MOUNTAIN_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

uniform float uSunIntensity;
uniform vec4 uTunnelPortalPos[4]; // xyz = portal floor center, w = innerHalfWidth
uniform vec4 uTunnelPortalDir[4]; // xz = horizontal unit inwardDir, y = archHeight, w = cutoutDepth

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

void main() {
  // Discard flat zero-height mountain patch skirts so they NEVER Z-fight with the y=0 island ground or tunnel approach!
  if (vWorldPos.y < 0.06) {
    discard;
  }

  // Exact arched tunnel bore cutout at all 4 mountain tunnel mouths so terrain never blocks or flickers against the portal!
  for (int i = 0; i < 4; i++) {
    float halfW = uTunnelPortalPos[i].w;
    if (halfW > 0.1) {
      vec3 p0 = uTunnelPortalPos[i].xyz;
      vec2 inDir = normalize(uTunnelPortalDir[i].xz);
      vec2 rightDir = vec2(-inDir.y, inDir.x);
      float archH = uTunnelPortalDir[i].y;
      float cutDepth = uTunnelPortalDir[i].w + 10.0;

      vec2 dXZ = vWorldPos.xz - p0.xz;
      float along = dot(dXZ, inDir);
      float lat = abs(dot(dXZ, rightDir));
      float localY = vWorldPos.y - p0.y;

      // Cut cleanly from extended portal approach (-48m) deep into the mountain bore (+cutDepth)
      if (along > -48.0 && along < cutDepth && localY > -1.0 && localY < archH + 0.65 && lat < halfW + 1.65) {
        float springH = 4.6;
        float cutW = along < 3.0 ? (halfW + 1.45) : (halfW + 0.42);
        if (localY <= springH) {
          if (lat < cutW) {
            discard;
          }
        } else {
          float nx = lat / cutW;
          float ny = (localY - springH) / max(archH - springH + 0.42, 0.5);
          if (nx * nx + ny * ny < 1.0) {
            discard;
          }
        }
      }
    }
  }

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 viewDir = viewVec / max(dist, 0.0001);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 activeLightDir = normalize(mix(sunDir, moonDir, step(0.5, uNightFactor)));
  vec3 N = normalize(vWorldNormal);

  float micro = texture(uCloudNoise3D, vWorldPos * 0.045).b;
  float strata = texture(uCloudNoise3D, vec3(vWorldPos.x * 0.007, vWorldPos.y * 0.06, vWorldPos.z * 0.007)).a;

  float tToCloud = (215.0 - vWorldPos.y) / max(activeLightDir.y, 0.12);
  float dummyRim = 0.0;
  float cloudOcc = sampleCloudDensity(vWorldPos + activeLightDir * tToCloud, false, dummyRim);
  float shadowMask = clamp(cloudOcc * 1.4, 0.0, 0.72) * (1.0 - smoothstep(450.0, 2600.0, dist));

  float ndotlDay = clamp(dot(N, sunDir), 0.0, 1.0);
  float sunFactor = ndotlDay * (1.0 - shadowMask * 0.65);

  // Photorealistic Coastal Tropical-Island Mountain Biomes:
  // Lush emerald-olive vegetated foothills & terraces transitioning into dramatic striated volcanic-limestone cliffs!
  float slopeSteep = 1.0 - clamp(N.y, 0.0, 1.0);
  float rockMask = smoothstep(0.14, 0.34, slopeSteep + (strata - 0.5) * 0.14)
                 + smoothstep(26.0, 48.0, vWorldPos.y + (micro - 0.5) * 8.0) * 0.55;
  rockMask = clamp(rockMask, 0.0, 1.0);

  vec3 foothillLush = mix(vec3(0.105, 0.205, 0.078), vec3(0.195, 0.305, 0.115), micro);
  vec3 highlandMoss = mix(vec3(0.14, 0.23, 0.10), vec3(0.24, 0.28, 0.14), strata);
  vec3 vegAlbedo    = mix(foothillLush, highlandMoss, smoothstep(4.0, 34.0, vWorldPos.y));

  vec3 rockDark  = vec3(0.20, 0.20, 0.21);
  vec3 rockLight = vec3(0.46, 0.43, 0.38);
  vec3 rockAlbedo = mix(rockDark, rockLight, smoothstep(0.20, 0.85, strata * 0.65 + micro * 0.35));

  vec3 mountainAlbedo = mix(vegAlbedo, rockAlbedo, rockMask);

  // Seamless grass-color grounding right at base (y = 0..2.8m) so mountains grow naturally out of the island meadow!
  float baseBlend = 1.0 - smoothstep(0.0, 2.8, vWorldPos.y);
  mountainAlbedo = mix(mountainAlbedo, vec3(0.145, 0.248, 0.092), baseBlend * 0.72);

  vec3 daySun = vec3(1.04, 0.97, 0.85) * sunFactor * uSunIntensity;
  vec3 daySky = mix(vec3(0.16, 0.21, 0.24), vec3(0.38, 0.54, 0.76), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 dayLit = mountainAlbedo * (daySun * 0.96 + daySky * 0.44);

  // Night coastal island mountains bathed in cool silvery moonlight + warm amber city bounce on lower foothills!
  float ndotlMoon = clamp(dot(N, moonDir), 0.0, 1.0);
  float moonFactor = ndotlMoon * (1.0 - shadowMask * 0.55);
  vec3 nightLit = mountainAlbedo * (
      vec3(0.18, 0.28, 0.50) * moonFactor
    + vec3(0.028, 0.048, 0.092)
  );
  float foothillGlow = exp(-max(vWorldPos.y, 0.0) * 0.065) * 0.065 * uNightLightIntensity;
  nightLit += mountainAlbedo * vec3(1.0, 0.62, 0.22) * foothillGlow * 2.2;

  vec3 litColor = mix(dayLit, nightLit, uNightFactor);

  ${HORIZON_FOG_SNIPPET}
  gl_FragColor = vec4(mix(litColor, horizonMist, clamp(fogFactor, 0.0, 1.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Additive volumetric night streetlamp & architectural statue uplight beam shader!
 * Uses view-dependent Fresnel edge softness so light cones look genuinely atmospheric and silky, never polygonal.
 */
export const NIGHT_LIGHT_BEAM_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  if (uNightFactor <= 0.005) discard;

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 toCam = -viewVec / max(dist, 0.0001);
  vec3 N = normalize(vWorldNormal);

  // Silky soft cylindrical edge falloff (zero hard cone edges!)
  float edgeSoft = pow(abs(dot(N, toCam)), 1.7);
  // Smooth vertical inverse-square decay from bright luminaire source (vUv.y = 1) down to floor (vUv.y = 0)
  float verticalFade = pow(clamp(vUv.y, 0.0, 1.0), 1.65) * smoothstep(0.0, 0.14, vUv.y);
  // Subtle drifting atmospheric night-air dust shimmer
  float mist = 0.84 + 0.16 * texture(uCloudNoise3D, vWorldPos * 0.045 + vec3(uTime * 0.03, 0.0, 0.0)).a;
  float distFade = 1.0 - smoothstep(260.0, 1150.0, dist);

  float intensity = edgeSoft * verticalFade * mist * distFade * 0.29 * uNightFactor * uNightLightIntensity;
  gl_FragColor = vec4(vColor * intensity, 1.0);
}
`;

/**
 * Additive radial ground / asphalt light pool shader projected beneath every streetlamp,
 * crossroads bronze statue monument, and glowing mountain tunnel portal!
 * Calibrated for rich golden-amber cinema glow that NEVER clips lane lines or tarmac to flat white!
 */
export const NIGHT_LIGHT_POOL_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  if (uNightFactor <= 0.005) discard;

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);
  vec3 toCam = -viewVec / max(dist, 0.0001);
  vec3 N = vec3(0.0, 1.0, 0.0);

  vec2 centered = (vUv - 0.5) * 2.0;
  float r = length(centered);
  if (r >= 1.0) discard;

  // Smooth velvety Gaussian pool: warm amber highlight directly under lamp -> seamless feather to zero!
  float core = exp(-r * r * 3.8);
  float wide = exp(-r * r * 1.45) * 0.45;
  float rimFade = 1.0 - smoothstep(0.68, 1.0, r);
  float radial = (core + wide) * rimFade;

  // Subtle grazing-angle tarmac reflection boost without washing out road stripes!
  float grazing = 1.0 + pow(1.0 - clamp(dot(N, toCam), 0.0, 1.0), 3.0) * 0.24;
  float distFade = 1.0 - smoothstep(420.0, 1650.0, dist);

  // Soft-knee saturation keeps golden pools lush and warm rather than flat white!
  vec3 rawGlow = vColor * radial * grazing * distFade * 0.165 * uNightFactor * uNightLightIntensity;
  vec3 glow = rawGlow / (vec3(1.0) + rawGlow * 1.35);
  gl_FragColor = vec4(glow, 1.0);
}
`;

/**
 * Additive 3D HDR cinema bloom halo & horizontal micro-anamorphic glint around every luminaire & statue beacon!
 */
export const NIGHT_LIGHT_FLARE_FRAGMENT_SHADER = /* glsl */ `
${CLOUD_COMMON_GLSL}

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  if (uNightFactor <= 0.005) discard;

  vec3 viewVec = vWorldPos - cameraPosition;
  float dist = length(viewVec);

  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r >= 1.0) discard;

  // Blazing hot white-gold incandescent center + velvety radial bloom + delicate horizontal anamorphic streak!
  float hotCore = exp(-r * r * 38.0);
  float softHalo = exp(-r * r * 7.2) * 0.44;
  float anamorphic = exp(-abs(p.y) * 16.0) * exp(-abs(p.x) * 3.4) * 0.44;
  float edgeMask = 1.0 - smoothstep(0.75, 1.0, r);
  float distFade = 1.0 - smoothstep(550.0, 2100.0, dist);

  vec3 coreCol = mix(vColor, vec3(1.0, 0.96, 0.84), hotCore * 0.72);
  vec3 flare = coreCol * (hotCore * 1.05 + softHalo + anamorphic) * edgeMask * distFade * 0.68 * uNightFactor * uNightLightIntensity;
  gl_FragColor = vec4(flare, 1.0);
}
`;
