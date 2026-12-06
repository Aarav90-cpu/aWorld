import React, { useEffect, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import {
  AbsoluteFill,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import {
  MAX_CLOUD_IMPACTS,
  computeCameraPose,
  computeEffectiveCloudCoverage,
  computeMoonDirection,
  computeSunDirection,
  evaluateCloudImpacts,
} from "./skyMath";
import type { InfiniteSkyProps } from "./schema";
import { getCloudNoise3DTexture } from "./cloudNoise3D";
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
} from "./shaders/atmosphereClouds.glsl";
import {
  ISLAND_SURFACE_FRAGMENT_SHADER,
  ISLAND_SURFACE_VERTEX_SHADER,
} from "./island/islandTerrainOcean.glsl";
import {
  ISLAND_CENTER_X,
  ISLAND_CENTER_Z,
  MAX_WATER_IMPACTS,
  evaluateWaterImpacts,
} from "./island/islandMath";
import { CityRoadNetwork } from "./roads/CityRoadNetwork";
import { CityCharacters } from "./characters/CityCharacters";
import {
  UNDERPASS_TRENCH,
  computeRoadCameraPose,
} from "./roads/roadNetworkMath";

let cachedSoftwareGl: boolean | null = null;

function isSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) {
    return cachedSoftwareGl;
  }
  if (typeof document === "undefined") {
    return false;
  }
  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2");
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    cachedSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

function createImpactUniformSlots() {
  const posRadius: THREE.Vector4[] = [];
  const params: THREE.Vector4[] = [];
  const prevPos: THREE.Vector3[] = [];
  for (let i = 0; i < MAX_CLOUD_IMPACTS; i++) {
    posRadius.push(new THREE.Vector4(0, -10000, 0, 0));
    params.push(new THREE.Vector4(0, 0, 1, 0));
    prevPos.push(new THREE.Vector3(0, -10000, 0));
  }
  return { posRadius, params, prevPos };
}

function createWaterImpactUniformSlots() {
  const pos: THREE.Vector4[] = [];
  const params: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_WATER_IMPACTS; i++) {
    pos.push(new THREE.Vector4(0, -99999, 0, 0));
    params.push(new THREE.Vector4(0, 0, 0, 0));
  }
  return { pos, params };
}

/**
 * Builds a single seamless non-uniformly spaced 136x136 horizontal island+ocean surface grid:
 * - High vertex resolution across the island, sandy beaches, coastal expansion plateaus & nearshore surf
 *   (so 3D beach slopes, ocean wave swells & reactive splash plumes displace smoothly!)
 * - Stretches quadratically out to +/- 9500m to meet the horizon with ZERO seam!
 */
function buildSeamlessIslandOceanGrid(): THREE.BufferGeometry {
  const segs = 136;
  const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i); // -1 .. +1
    const uz = pos.getZ(i); // -1 .. +1
    const stretch = (u: number): number => {
      const s = Math.sign(u);
      const a = Math.abs(u);
      // Dense ~20m spacing across core [-1850, +1850], smooth cubic stretch out to +/- 9500m horizon!
      return s * (a * 1750.0 + Math.pow(a, 3.6) * 7750.0);
    };
    pos.setXYZ(i, stretch(ux), 0, stretch(uz));
  }
  pos.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

interface WorldProps extends InfiniteSkyProps {
  timeSec: number;
  durationSec: number;
  softwareGl: boolean;
  isRendering: boolean;
}

const InfiniteSkyWorld: React.FC<WorldProps> = ({
  timeOfDay,
  sunElevation,
  sunAzimuth,
  sunIntensity,
  moonElevation,
  moonAzimuth,
  nightLightingIntensity,
  cloudCoverage,
  cloudSpeed,
  windStrength,
  windDirectionDeg,
  cameraGlide,
  showRoads,
  cameraView,
  impacts,
  waterImpacts,
  billboards,
  timeSec,
  durationSec,
  softwareGl,
  isRendering,
}) => {
  const { camera, gl, invalidate } = useThree();

  const nightFactor = timeOfDay === "night" ? 1.0 : 0.0;
  const effectiveCloudCoverage = computeEffectiveCloudCoverage(
    cloudCoverage,
    timeOfDay,
  );
  const windRad = (windDirectionDeg * Math.PI) / 180;
  const windDir: [number, number] = [Math.cos(windRad), Math.sin(windRad)];

  // Configure physically-based ACES Filmic tone mapping, sRGB pipeline & HiDPI pixel ratio
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = timeOfDay === "night" ? 1.18 : 0.94;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    if (!isRendering && !softwareGl && typeof window !== "undefined") {
      gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
  }, [gl, isRendering, softwareGl, timeOfDay]);

  const { skyGeometry, floorGeometry, skyMaterial, floorMaterial } =
    useMemo(() => {
      const cloudTex = getCloudNoise3DTexture();
      const skySlots = createImpactUniformSlots();
      const floorSlots = createImpactUniformSlots();
      const waterSlots = createWaterImpactUniformSlots();

      const skyGeo = new THREE.SphereGeometry(9000, 48, 32);
      const floorGeo = buildSeamlessIslandOceanGrid();

      const skyMat = new THREE.ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX_SHADER,
        fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uCloudNoise3D: { value: cloudTex },
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
          uMoonDir: { value: new THREE.Vector3(0.2, 0.42, -0.88) },
          uNightFactor: { value: 0.0 },
          uNightLightIntensity: { value: 1.25 },
          uCloudCoverage: { value: 0.56 },
          uCloudSpeed: { value: 1.0 },
          uSunIntensity: { value: 1.08 },
          uRaySteps: { value: 36 },
          uImpactPosRadius: { value: skySlots.posRadius },
          uImpactParams: { value: skySlots.params },
          uImpactPrevPos: { value: skySlots.prevPos },
        },
      });

      const floorMat = new THREE.ShaderMaterial({
        vertexShader: ISLAND_SURFACE_VERTEX_SHADER,
        fragmentShader: ISLAND_SURFACE_FRAGMENT_SHADER,
        side: THREE.FrontSide,
        depthWrite: true,
        depthTest: true,
        polygonOffset: true,
        polygonOffsetFactor: 3,
        polygonOffsetUnits: 3,
        uniforms: {
          uCloudNoise3D: { value: cloudTex },
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
          uMoonDir: { value: new THREE.Vector3(0.2, 0.42, -0.88) },
          uNightFactor: { value: 0.0 },
          uNightLightIntensity: { value: 1.25 },
          uCloudCoverage: { value: 0.56 },
          uCloudSpeed: { value: 1.0 },
          uSunIntensity: { value: 1.08 },
          uIslandMode: { value: 1.0 },
          uWindStrength: { value: 1.0 },
          uWindDir: { value: new THREE.Vector2(0.85, 0.52) },
          uUnderpassEnabled: { value: 0.0 },
          uUnderpassSeg: {
            value: new THREE.Vector4(
              UNDERPASS_TRENCH.startX,
              UNDERPASS_TRENCH.startZ,
              UNDERPASS_TRENCH.endX,
              UNDERPASS_TRENCH.endZ,
            ),
          },
          uUnderpassHalfWidth: { value: UNDERPASS_TRENCH.halfWidth },
          uImpactPosRadius: { value: floorSlots.posRadius },
          uImpactParams: { value: floorSlots.params },
          uImpactPrevPos: { value: floorSlots.prevPos },
          uWaterImpactPos: { value: waterSlots.pos },
          uWaterImpactParams: { value: waterSlots.params },
        },
      });

      return {
        skyGeometry: skyGeo,
        floorGeometry: floorGeo,
        skyMaterial: skyMat,
        floorMaterial: floorMat,
      };
    }, []);

  useEffect(() => {
    return () => {
      skyGeometry.dispose();
      floorGeometry.dispose();
      skyMaterial.dispose();
      floorMaterial.dispose();
    };
  }, [skyGeometry, floorGeometry, skyMaterial, floorMaterial]);

  // Pure frame-deterministic updates driven strictly by useCurrentFrame()
  const sunDir = computeSunDirection(sunElevation, sunAzimuth);
  const moonDir = computeMoonDirection(moonElevation, moonAzimuth);
  const pose = showRoads
    ? computeRoadCameraPose(cameraView, timeSec, durationSec, cameraGlide)
    : computeCameraPose(timeSec, durationSec, cameraGlide);
  const evaluatedImpacts = evaluateCloudImpacts(impacts, timeSec);
  const evaluatedWaterImpacts = evaluateWaterImpacts(waterImpacts, timeSec);

  camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
  camera.lookAt(pose.lookAt[0], pose.lookAt[1], pose.lookAt[2]);
  if (camera instanceof THREE.PerspectiveCamera && camera.fov !== pose.fov) {
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
  }

  const raySteps = softwareGl && !isRendering ? 28 : 56;

  skyMaterial.uniforms.uTime.value = timeSec;
  (skyMaterial.uniforms.uSunDir.value as THREE.Vector3).set(
    sunDir[0],
    sunDir[1],
    sunDir[2],
  );
  (skyMaterial.uniforms.uMoonDir.value as THREE.Vector3).set(
    moonDir[0],
    moonDir[1],
    moonDir[2],
  );
  skyMaterial.uniforms.uNightFactor.value = nightFactor;
  skyMaterial.uniforms.uNightLightIntensity.value = nightLightingIntensity;
  skyMaterial.uniforms.uCloudCoverage.value = effectiveCloudCoverage;
  skyMaterial.uniforms.uCloudSpeed.value = cloudSpeed;
  skyMaterial.uniforms.uSunIntensity.value = sunIntensity;
  skyMaterial.uniforms.uRaySteps.value = raySteps;

  floorMaterial.uniforms.uTime.value = timeSec;
  (floorMaterial.uniforms.uSunDir.value as THREE.Vector3).set(
    sunDir[0],
    sunDir[1],
    sunDir[2],
  );
  (floorMaterial.uniforms.uMoonDir.value as THREE.Vector3).set(
    moonDir[0],
    moonDir[1],
    moonDir[2],
  );
  floorMaterial.uniforms.uNightFactor.value = nightFactor;
  floorMaterial.uniforms.uNightLightIntensity.value = nightLightingIntensity;
  floorMaterial.uniforms.uCloudCoverage.value = effectiveCloudCoverage;
  floorMaterial.uniforms.uCloudSpeed.value = cloudSpeed;
  floorMaterial.uniforms.uSunIntensity.value = sunIntensity;
  floorMaterial.uniforms.uIslandMode.value = showRoads ? 1.0 : 0.0;
  floorMaterial.uniforms.uWindStrength.value = windStrength;
  (floorMaterial.uniforms.uWindDir.value as THREE.Vector2).set(
    windDir[0],
    windDir[1],
  );
  floorMaterial.uniforms.uUnderpassEnabled.value = showRoads ? 1.0 : 0.0;

  const skyPosArr = skyMaterial.uniforms.uImpactPosRadius
    .value as THREE.Vector4[];
  const skyParamArr = skyMaterial.uniforms.uImpactParams
    .value as THREE.Vector4[];
  const skyPrevArr = skyMaterial.uniforms.uImpactPrevPos
    .value as THREE.Vector3[];

  const floorPosArr = floorMaterial.uniforms.uImpactPosRadius
    .value as THREE.Vector4[];
  const floorParamArr = floorMaterial.uniforms.uImpactParams
    .value as THREE.Vector4[];
  const floorPrevArr = floorMaterial.uniforms.uImpactPrevPos
    .value as THREE.Vector3[];

  for (let i = 0; i < MAX_CLOUD_IMPACTS; i++) {
    const imp = evaluatedImpacts[i];
    skyPosArr[i].set(imp.x, imp.y, imp.z, imp.radius);
    skyParamArr[i].set(imp.strength, imp.progress, imp.ringWidth, imp.swirl);
    skyPrevArr[i].set(imp.prevX, imp.prevY, imp.prevZ);

    floorPosArr[i].set(imp.x, imp.y, imp.z, imp.radius);
    floorParamArr[i].set(imp.strength, imp.progress, imp.ringWidth, imp.swirl);
    floorPrevArr[i].set(imp.prevX, imp.prevY, imp.prevZ);
  }

  const waterPosArr = floorMaterial.uniforms.uWaterImpactPos
    .value as THREE.Vector4[];
  const waterParamArr = floorMaterial.uniforms.uWaterImpactParams
    .value as THREE.Vector4[];
  for (let i = 0; i < MAX_WATER_IMPACTS; i++) {
    const wi = evaluatedWaterImpacts[i];
    waterPosArr[i].set(wi.x, wi.z, wi.radius, 0);
    waterParamArr[i].set(wi.strength, wi.progress, wi.elapsed, 0);
  }

  useLayoutEffect(() => {
    invalidate();
  }, [
    invalidate,
    timeSec,
    timeOfDay,
    sunElevation,
    sunAzimuth,
    sunIntensity,
    moonElevation,
    moonAzimuth,
    nightLightingIntensity,
    cloudCoverage,
    cloudSpeed,
    windStrength,
    windDirectionDeg,
    cameraGlide,
    showRoads,
    cameraView,
    impacts,
    waterImpacts,
    billboards,
  ]);

  return (
    <>
      <hemisphereLight
        args={
          timeOfDay === "night"
            ? ["#203568", "#10182b", 0.58]
            : ["#84c8ff", "#d8ccb8", 0.72]
        }
      />
      <directionalLight
        position={
          timeOfDay === "night"
            ? [moonDir[0] * 400, moonDir[1] * 400, moonDir[2] * 400]
            : [sunDir[0] * 400, sunDir[1] * 400, sunDir[2] * 400]
        }
        intensity={timeOfDay === "night" ? 0.78 : 1.65 * sunIntensity}
        color={timeOfDay === "night" ? "#b4d2ff" : "#fff2dc"}
      />

      <mesh
        geometry={skyGeometry}
        material={skyMaterial}
        position={[pose.position[0], 0, pose.position[2]]}
        renderOrder={-1}
        frustumCulled={false}
      />

      {/* World-anchored seamless Coastal Island Terrain, Sand Beaches & Reactive Ocean Grid */}
      <mesh
        geometry={floorGeometry}
        material={floorMaterial}
        position={
          showRoads
            ? [ISLAND_CENTER_X, 0, ISLAND_CENTER_Z]
            : [pose.position[0], 0, pose.position[2]]
        }
        renderOrder={0}
        frustumCulled={false}
      />

      {showRoads && (
        <>
          <CityRoadNetwork
            timeSec={timeSec}
            sunDir={sunDir}
            moonDir={moonDir}
            nightFactor={nightFactor}
            nightLightingIntensity={nightLightingIntensity}
            sunIntensity={sunIntensity}
            cloudCoverage={effectiveCloudCoverage}
            cloudSpeed={cloudSpeed}
            windStrength={windStrength}
            windDir={windDir}
            billboards={billboards}
            evaluatedImpacts={evaluatedImpacts}
          />
          <CityCharacters
            timeSec={timeSec}
            mode={
              cameraView === "apartment_window_room" ||
              cameraView === "apartment_interior_view" ||
              cameraView === "characters_apartment"
                ? "apartment"
                : "city_plaza"
            }
            timeOfDay={timeOfDay}
            sunDir={sunDir}
            moonDir={moonDir}
            nightLightingIntensity={nightLightingIntensity}
          />
        </>
      )}
    </>
  );
};

export const InfiniteSkyScene: React.FC<InfiniteSkyProps> = (props) => {
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const { isRendering } = useRemotionEnvironment();

  const softwareGl = useMemo(() => isSoftwareWebGL(), []);
  const dpr: number | [number, number] = isRendering
    ? 1
    : softwareGl
      ? 0.45
      : [1, 2];

  const timeSec = frame / fps;
  const durationSec = durationInFrames / fps;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: props.timeOfDay === "night" ? "#050a18" : "#8ec5f8",
      }}
    >
      <ThreeCanvas
        width={width}
        height={height}
        dpr={dpr}
        frameloop="demand"
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          preserveDrawingBuffer: true,
        }}
        camera={{
          fov: 46,
          near: 0.45,
          far: 10500,
          position: [0, 3.2, 0],
        }}
      >
        <InfiniteSkyWorld
          {...props}
          timeSec={timeSec}
          durationSec={durationSec}
          softwareGl={softwareGl}
          isRendering={isRendering}
        />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
