import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { continueRender, delayRender, staticFile } from "remotion";
import { MAX_CLOUD_IMPACTS, type EvaluatedCloudImpact } from "../skyMath";
import { getCloudNoise3DTexture } from "../cloudNoise3D";
import {
  createFlowerClusterTexture,
  createLeafSprigTexture,
  createRealisticAsphaltTexture,
  createTunnelSpeedSignTexture,
} from "./proceduralTextures";
import { buildRoadNetworkGeometries } from "./roadGeometryBuilder";
import { evaluateAllTunnelPortals } from "./roadNetworkMath";
import {
  BARK_FRAGMENT_SHADER,
  BRICK_MASONRY_FRAGMENT_SHADER,
  CONCRETE_FRAGMENT_SHADER,
  FLOWER_FRAGMENT_SHADER,
  FLOWER_VERTEX_SHADER,
  FOLIAGE_FRAGMENT_SHADER,
  LAMP_GLOW_FRAGMENT_SHADER,
  LEAF_CANOPY_FRAGMENT_SHADER,
  METAL_STATUE_FRAGMENT_SHADER,
  NIGHT_LIGHT_BEAM_FRAGMENT_SHADER,
  NIGHT_LIGHT_FLARE_FRAGMENT_SHADER,
  NIGHT_LIGHT_POOL_FRAGMENT_SHADER,
  ROAD_FRAGMENT_SHADER,
  ROAD_VERTEX_SHADER,
  SPEEDBREAKER_FRAGMENT_SHADER,
  TUNNEL_INTERIOR_FRAGMENT_SHADER,
  TUNNEL_SIGN_FRAGMENT_SHADER,
  WHITE_MOUNTAIN_FRAGMENT_SHADER,
} from "./roadSurface.glsl";
import type { RoadStyle } from "./roadTypes";
import { buildIslandPropsGeometries } from "../island/islandPropsBuilder";
import {
  BILLBOARD_SCREEN_FRAGMENT_SHADER,
  FOOTPATH_PAVER_FRAGMENT_SHADER,
  HIGHWAY_SIGN_FRAGMENT_SHADER,
  PALM_TRUNK_FRAGMENT_SHADER,
  STREET_PROP_FRAGMENT_SHADER,
  TRAFFIC_SIGNAL_LED_FRAGMENT_SHADER,
} from "../island/islandProps.glsl";
import {
  PALM_FROND_FRAGMENT_SHADER,
  PALM_FROND_VERTEX_SHADER,
  WIND_FLOWER_VERTEX_SHADER,
  WIND_LEAF_VERTEX_SHADER,
} from "../island/islandTerrainOcean.glsl";
import {
  DEFAULT_BILLBOARDS,
  SMART_BILLBOARD_IMAGE_PATH,
  createBillboardTexture,
  createCoconutPalmFrondTexture,
  createHighwayDirectionSignTexture,
  createRoadsideDistanceSignAtlasTexture,
  type BillboardConfig,
} from "../island/islandTextures";
import { buildIslandBuildingsGeometry } from "../island/islandBuildingsBuilder";
import { buildIslandUrbanDetailsGeometries } from "../island/islandUrbanDetailsBuilder";
import {
  ARCHITECTURAL_GLASS_FRAGMENT_SHADER,
  LOWPOLY_BUILDING_FRAGMENT_SHADER,
  WIND_CLOTH_FRAGMENT_SHADER,
  WIND_CLOTH_VERTEX_SHADER,
} from "../island/islandBuildings.glsl";
import { buildHeroApartmentRoomGeometries } from "../apartment/heroApartmentRoomBuilder";
import {
  createHardwoodFloorTexture,
  createRoomArtAtlasTexture,
  createRoomWallpaperTexture,
} from "../apartment/heroApartmentRoomTextures";
import {
  HERO_ROOM_INTERIOR_FRAGMENT_SHADER,
  HERO_ROOM_WINDOW_GLASS_FRAGMENT_SHADER,
} from "../apartment/heroApartmentRoom.glsl";
import { buildAirportGeometries } from "../airport/airportBuilder";
import {
  createAirportConcreteTexture,
  createAirportRunwayTexture,
  createAirportSignAtlasTexture,
} from "../airport/airportTextures";
import {
  AIRPORT_GLOW_FRAGMENT_SHADER,
  AIRPORT_SIGN_FRAGMENT_SHADER,
  AIRPORT_SURFACE_FRAGMENT_SHADER,
} from "../airport/airport.glsl";

interface CityRoadNetworkProps {
  timeSec: number;
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  nightFactor: number;
  nightLightingIntensity: number;
  sunIntensity: number;
  cloudCoverage: number;
  cloudSpeed: number;
  windStrength: number;
  windDir: [number, number];
  billboards: readonly BillboardConfig[];
  evaluatedImpacts: readonly EvaluatedCloudImpact[];
}

const STYLE_ORDER: { key: RoadStyle; code: number }[] = [
  { key: "expressway6", code: 0 },
  { key: "arterial4", code: 1 },
  { key: "local2", code: 2 },
  { key: "ramp1", code: 3 },
  { key: "mountain2", code: 4 },
  { key: "tunnel4", code: 7 },
];

const BILLBOARD_SLOT_COUNT = DEFAULT_BILLBOARDS.length;

function createSharedUniformSlots() {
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

function createTunnelPortalUniforms() {
  const portals = evaluateAllTunnelPortals();
  const posArr: THREE.Vector4[] = [];
  const dirArr: THREE.Vector4[] = [];
  for (let i = 0; i < 4; i++) {
    const p = portals[i];
    if (p) {
      posArr.push(new THREE.Vector4(p.pos.x, p.pos.y, p.pos.z, p.innerHalfWidth));
      dirArr.push(
        new THREE.Vector4(p.inwardDir.x, p.archHeight, p.inwardDir.z, 54.0),
      );
    } else {
      posArr.push(new THREE.Vector4(0, -9999, 0, 0));
      dirArr.push(new THREE.Vector4(0, 7, 1, 0));
    }
  }
  return { posArr, dirArr };
}

export const CityRoadNetwork: React.FC<CityRoadNetworkProps> = ({
  timeSec,
  sunDir,
  moonDir,
  nightFactor,
  nightLightingIntensity,
  sunIntensity,
  cloudCoverage,
  cloudSpeed,
  windStrength,
  windDir,
  billboards,
  evaluatedImpacts,
}) => {
  const { gl, invalidate } = useThree();

  const maxAniso = useMemo(
    () => Math.min(16, Math.max(1, gl.capabilities.getMaxAnisotropy())),
    [gl],
  );

  // Explicitly load the SMART Achiever's Educators PNG from Remotion's public/ folder via staticFile() + THREE.TextureLoader!
  const [smartBannerTex, setSmartBannerTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let cancelled = false;
    let settled = false;
    let loadedTex: THREE.Texture | null = null;
    const renderHandle = delayRender("Loading SMART Achiever's Educators billboard banner");

    const finishRender = () => {
      if (!settled) {
        settled = true;
        continueRender(renderHandle);
      }
    };

    const safetyTimer = window.setTimeout(finishRender, 5000);
    const loader = new THREE.TextureLoader();
    const assetUrl = staticFile(SMART_BILLBOARD_IMAGE_PATH);

    loader.load(
      assetUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          finishRender();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        loadedTex = tex;
        setSmartBannerTex(tex);
        invalidate();
        window.clearTimeout(safetyTimer);
        finishRender();
      },
      undefined,
      () => {
        window.clearTimeout(safetyTimer);
        finishRender();
      },
    );

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      finishRender();
      if (loadedTex) {
        loadedTex.dispose();
      }
    };
  }, [maxAniso, invalidate]);

  // Serialize controllable billboard props into a stable key so live Inspector edits re-render billboard ads!
  const normalizedBillboards: BillboardConfig[] = [];
  for (let i = 0; i < BILLBOARD_SLOT_COUNT; i++) {
    normalizedBillboards.push(billboards[i] ?? DEFAULT_BILLBOARDS[i]);
  }
  const billboardKey = JSON.stringify(normalizedBillboards);

  const billboardTextures = useMemo(() => {
    const parsed = JSON.parse(billboardKey) as BillboardConfig[];
    return parsed.map((cfg) => createBillboardTexture(cfg, maxAniso));
  }, [billboardKey, maxAniso]);

  useEffect(() => {
    return () => {
      for (const tex of billboardTextures) {
        tex.dispose();
      }
    };
  }, [billboardTextures]);

  const {
    geometries,
    islandGeometries,
    buildingsData,
    urbanDetails,
    heroRoomData,
    airportData,
    materials,
    allMaterials,
    textures,
  } = useMemo(() => {
      const cloudTex = getCloudNoise3DTexture();
      const asphaltTex = createRealisticAsphaltTexture(maxAniso);
      const leafTex = createLeafSprigTexture(maxAniso);
      const flowerTex = createFlowerClusterTexture(maxAniso);
      const signTex = createTunnelSpeedSignTexture(maxAniso);
      const palmFrondTex = createCoconutPalmFrondTexture(maxAniso);
      const highwaySignTex = createHighwayDirectionSignTexture(maxAniso);
      const roadsideSignTex = createRoadsideDistanceSignAtlasTexture(maxAniso);
      const hardwoodFloorTex = createHardwoodFloorTexture(maxAniso);
      const roomWallpaperTex = createRoomWallpaperTexture(maxAniso);
      const roomArtAtlasTex = createRoomArtAtlasTexture(maxAniso);
      const airportRunwayTex = createAirportRunwayTexture(maxAniso);
      const airportConcreteTex = createAirportConcreteTexture(maxAniso);
      const airportSignTex = createAirportSignAtlasTexture(maxAniso);

      const builtGeos = buildRoadNetworkGeometries();
      const builtIsland = buildIslandPropsGeometries();
      const builtBuildings = buildIslandBuildingsGeometry();
      const builtUrbanDetails = buildIslandUrbanDetailsGeometries();
      const builtHeroRoom = buildHeroApartmentRoomGeometries();
      const builtAirport = buildAirportGeometries();
      const tunnelUniforms = createTunnelPortalUniforms();

      const makeBaseUniforms = (extra?: Record<string, THREE.IUniform>) => {
        const slots = createSharedUniformSlots();
        return {
          uCloudNoise3D: { value: cloudTex },
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
          uMoonDir: { value: new THREE.Vector3(0.2, 0.42, -0.88) },
          uNightFactor: { value: 0.0 },
          uNightLightIntensity: { value: 1.2 },
          uCloudCoverage: { value: 0.5 },
          uCloudSpeed: { value: 1.0 },
          uSunIntensity: { value: 1.15 },
          uWindStrength: { value: 1.0 },
          uWindDir: { value: new THREE.Vector2(0.85, 0.52) },
          uImpactPosRadius: { value: slots.posRadius },
          uImpactParams: { value: slots.params },
          uImpactPrevPos: { value: slots.prevPos },
          ...extra,
        };
      };

      const makeRoadUniforms = (styleCode: number) =>
        makeBaseUniforms({
          uRoadStyle: { value: styleCode },
          uAsphaltMap: { value: asphaltTex },
          uTunnelPortalPos: { value: tunnelUniforms.posArr },
          uTunnelPortalDir: { value: tunnelUniforms.dirArr },
        });

      const roadMats: Record<RoadStyle, THREE.ShaderMaterial> = {
        expressway6: new THREE.ShaderMaterial({
          vertexShader: ROAD_VERTEX_SHADER,
          fragmentShader: ROAD_FRAGMENT_SHADER,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          uniforms: makeRoadUniforms(0),
        }),
        arterial4: new THREE.ShaderMaterial({
          vertexShader: ROAD_VERTEX_SHADER,
          fragmentShader: ROAD_FRAGMENT_SHADER,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          uniforms: makeRoadUniforms(1),
        }),
        local2: new THREE.ShaderMaterial({
          vertexShader: ROAD_VERTEX_SHADER,
          fragmentShader: ROAD_FRAGMENT_SHADER,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          uniforms: makeRoadUniforms(2),
        }),
        ramp1: new THREE.ShaderMaterial({
          vertexShader: ROAD_VERTEX_SHADER,
          fragmentShader: ROAD_FRAGMENT_SHADER,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          uniforms: makeRoadUniforms(3),
        }),
        mountain2: new THREE.ShaderMaterial({
          vertexShader: ROAD_VERTEX_SHADER,
          fragmentShader: ROAD_FRAGMENT_SHADER,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          uniforms: makeRoadUniforms(4),
        }),
        tunnel4: new THREE.ShaderMaterial({
          vertexShader: ROAD_VERTEX_SHADER,
          fragmentShader: ROAD_FRAGMENT_SHADER,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          uniforms: makeRoadUniforms(7),
        }),
      };

      const junctionMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: ROAD_FRAGMENT_SHADER,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: makeRoadUniforms(5),
      });

      const throatMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: ROAD_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        uniforms: makeRoadUniforms(6),
      });

      const apronMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: ROAD_FRAGMENT_SHADER,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        uniforms: makeRoadUniforms(2),
      });

      const concreteMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: CONCRETE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
        uniforms: makeBaseUniforms({
          uTunnelPortalPos: { value: tunnelUniforms.posArr },
          uTunnelPortalDir: { value: tunnelUniforms.dirArr },
        }),
      });

      const brickMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: BRICK_MASONRY_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        uniforms: makeBaseUniforms(),
      });

      const tunnelInteriorMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: TUNNEL_INTERIOR_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const tunnelSignMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: TUNNEL_SIGN_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uSignMap: { value: signTex } }),
      });

      const foliageMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: FOLIAGE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const woodBarkMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: BARK_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      // Wind-physics animated botanical leaf canopies (trees, shrubs & roadside planter bushes!)
      const leafCardsMat = new THREE.ShaderMaterial({
        vertexShader: WIND_LEAF_VERTEX_SHADER,
        fragmentShader: LEAF_CANOPY_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uLeafMap: { value: leafTex } }),
      });

      // Wind-physics animated ornamental blossoms!
      const flowerMat = new THREE.ShaderMaterial({
        vertexShader: WIND_FLOWER_VERTEX_SHADER,
        fragmentShader: FLOWER_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uFlowerMap: { value: flowerTex } }),
      });

      // Coastal Coconut Palm Trunks & Wind-Physics Pinnate Fronds!
      const palmTrunkMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: PALM_TRUNK_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const palmFrondMat = new THREE.ShaderMaterial({
        vertexShader: PALM_FROND_VERTEX_SHADER,
        fragmentShader: PALM_FROND_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uPalmFrondMap: { value: palmFrondTex } }),
      });

      // Interlocking Footpath Pavers, Street Furniture (benches, hydrants, manholes, drains), Traffic Signals & Highway Signs!
      const footpathMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: FOOTPATH_PAVER_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        uniforms: makeBaseUniforms(),
      });

      const streetPropMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: STREET_PROP_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const buildingMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: LOWPOLY_BUILDING_FRAGMENT_SHADER,
        side: THREE.FrontSide,
        uniforms: makeBaseUniforms(),
      });

      const buildingGlassMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: ARCHITECTURAL_GLASS_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const windClothMat = new THREE.ShaderMaterial({
        vertexShader: WIND_CLOTH_VERTEX_SHADER,
        fragmentShader: WIND_CLOTH_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const trafficSignalLedMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: TRAFFIC_SIGNAL_LED_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const highwaySignMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: HIGHWAY_SIGN_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uSignMap: { value: highwaySignTex } }),
      });

      const roadsideSignMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: HIGHWAY_SIGN_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uSignMap: { value: roadsideSignTex } }),
      });

      // 4 Controllable Commercial Billboard Screen Materials!
      const billboardMats: THREE.ShaderMaterial[] = [];
      for (let i = 0; i < BILLBOARD_SLOT_COUNT; i++) {
        billboardMats.push(
          new THREE.ShaderMaterial({
            vertexShader: ROAD_VERTEX_SHADER,
            fragmentShader: BILLBOARD_SCREEN_FRAGMENT_SHADER,
            side: THREE.DoubleSide,
            uniforms: makeBaseUniforms({
              uBillboardMap: { value: null },
              uBrightness: { value: 1.15 },
            }),
          }),
        );
      }

      const metalStatueMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: METAL_STATUE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({
          uTunnelPortalPos: { value: tunnelUniforms.posArr },
          uTunnelPortalDir: { value: tunnelUniforms.dirArr },
        }),
      });

      const lampGlowMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: LAMP_GLOW_FRAGMENT_SHADER,
        uniforms: makeBaseUniforms(),
      });

      const nightLightBeamMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: NIGHT_LIGHT_BEAM_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: makeBaseUniforms(),
      });

      const nightLightPoolMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: NIGHT_LIGHT_POOL_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
        uniforms: makeBaseUniforms(),
      });

      const nightLightFlareMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: NIGHT_LIGHT_FLARE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: makeBaseUniforms(),
      });

      const speedbreakerMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: SPEEDBREAKER_FRAGMENT_SHADER,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: makeBaseUniforms(),
      });

      const mountainMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: WHITE_MOUNTAIN_FRAGMENT_SHADER,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
        uniforms: makeBaseUniforms({
          uTunnelPortalPos: { value: tunnelUniforms.posArr },
          uTunnelPortalDir: { value: tunnelUniforms.dirArr },
        }),
      });

      // 6th-Floor Hero Apartment Room Materials (BLDG-324 interior plaster/furniture, hardwood floor, gallery art & clear sliding glass)
      const roomOriginVec = new THREE.Vector3(
        builtHeroRoom.transform.originX,
        builtHeroRoom.transform.originY,
        builtHeroRoom.transform.originZ,
      );
      const roomForwardVec = new THREE.Vector3(...builtHeroRoom.transform.forwardOut);
      const roomRightVec = new THREE.Vector3(...builtHeroRoom.transform.rightDir);

      const heroRoomMainMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: HERO_ROOM_INTERIOR_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({
          uUseMap: { value: 0.0 },
          uRoomMap: { value: hardwoodFloorTex },
          uRoomOrigin: { value: roomOriginVec.clone() },
          uRoomForward: { value: roomForwardVec.clone() },
          uRoomRight: { value: roomRightVec.clone() },
        }),
      });

      const heroRoomWallMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: HERO_ROOM_INTERIOR_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({
          uUseMap: { value: 1.0 },
          uRoomMap: { value: roomWallpaperTex },
          uRoomOrigin: { value: roomOriginVec.clone() },
          uRoomForward: { value: roomForwardVec.clone() },
          uRoomRight: { value: roomRightVec.clone() },
        }),
      });

      const heroRoomFloorMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: HERO_ROOM_INTERIOR_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({
          uUseMap: { value: 1.0 },
          uRoomMap: { value: hardwoodFloorTex },
          uRoomOrigin: { value: roomOriginVec.clone() },
          uRoomForward: { value: roomForwardVec.clone() },
          uRoomRight: { value: roomRightVec.clone() },
        }),
      });

      const heroRoomArtMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: HERO_ROOM_INTERIOR_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({
          uUseMap: { value: 1.0 },
          uRoomMap: { value: roomArtAtlasTex },
          uRoomOrigin: { value: roomOriginVec.clone() },
          uRoomForward: { value: roomForwardVec.clone() },
          uRoomRight: { value: roomRightVec.clone() },
        }),
      });

      const heroRoomGlassMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: HERO_ROOM_WINDOW_GLASS_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: makeBaseUniforms(),
      });

      // Aurora International Airport Materials (Grooved Runway 18/36, Expansion-Joint Apron, Terminal Signs & Runway/Taxiway Lights)
      const airportRunwayMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: AIRPORT_SURFACE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: makeBaseUniforms({ uSurfaceMap: { value: airportRunwayTex } }),
      });

      const airportApronMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: AIRPORT_SURFACE_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        uniforms: makeBaseUniforms({ uSurfaceMap: { value: airportConcreteTex } }),
      });

      const airportSignMat = new THREE.ShaderMaterial({
        vertexShader: ROAD_VERTEX_SHADER,
        fragmentShader: AIRPORT_SIGN_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms({ uSignMap: { value: airportSignTex } }),
      });

      const airportGlowMat = new THREE.ShaderMaterial({
        vertexShader: FLOWER_VERTEX_SHADER,
        fragmentShader: AIRPORT_GLOW_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: makeBaseUniforms(),
      });

      const list: THREE.ShaderMaterial[] = [
        ...Object.values(roadMats),
        junctionMat,
        throatMat,
        apronMat,
        concreteMat,
        brickMat,
        tunnelInteriorMat,
        tunnelSignMat,
        foliageMat,
        woodBarkMat,
        leafCardsMat,
        flowerMat,
        palmTrunkMat,
        palmFrondMat,
        footpathMat,
        streetPropMat,
        buildingMat,
        buildingGlassMat,
        windClothMat,
        trafficSignalLedMat,
        highwaySignMat,
        roadsideSignMat,
        ...billboardMats,
        metalStatueMat,
        lampGlowMat,
        nightLightBeamMat,
        nightLightPoolMat,
        nightLightFlareMat,
        speedbreakerMat,
        mountainMat,
        heroRoomMainMat,
        heroRoomWallMat,
        heroRoomFloorMat,
        heroRoomArtMat,
        heroRoomGlassMat,
        airportRunwayMat,
        airportApronMat,
        airportSignMat,
        airportGlowMat,
      ];

      return {
        geometries: builtGeos,
        islandGeometries: builtIsland,
        buildingsData: builtBuildings,
        urbanDetails: builtUrbanDetails,
        heroRoomData: builtHeroRoom,
        airportData: builtAirport,
        materials: {
          roadMats,
          junctionMat,
          throatMat,
          apronMat,
          concreteMat,
          brickMat,
          tunnelInteriorMat,
          tunnelSignMat,
          foliageMat,
          woodBarkMat,
          leafCardsMat,
          flowerMat,
          palmTrunkMat,
          palmFrondMat,
          footpathMat,
          streetPropMat,
          buildingMat,
          buildingGlassMat,
          windClothMat,
          trafficSignalLedMat,
          highwaySignMat,
          roadsideSignMat,
          billboardMats,
          metalStatueMat,
          lampGlowMat,
          nightLightBeamMat,
          nightLightPoolMat,
          nightLightFlareMat,
          speedbreakerMat,
          mountainMat,
          heroRoomMainMat,
          heroRoomWallMat,
          heroRoomFloorMat,
          heroRoomArtMat,
          heroRoomGlassMat,
          airportRunwayMat,
          airportApronMat,
          airportSignMat,
          airportGlowMat,
        },
        allMaterials: list,
        textures: [
          asphaltTex,
          leafTex,
          flowerTex,
          signTex,
          palmFrondTex,
          highwaySignTex,
          roadsideSignTex,
          hardwoodFloorTex,
          roomWallpaperTex,
          roomArtAtlasTex,
          airportRunwayTex,
          airportConcreteTex,
          airportSignTex,
        ],
      };
    }, [maxAniso]);

  useEffect(() => {
    return () => {
      for (const style of STYLE_ORDER) {
        geometries.roadsByStyle[style.key].dispose();
      }
      geometries.junctionsGeo.dispose();
      geometries.crosswalkThroatsGeo.dispose();
      geometries.interchangeApronsGeo.dispose();
      geometries.concreteGeo.dispose();
      geometries.brickGeo.dispose();
      geometries.tunnelInteriorGeo.dispose();
      geometries.tunnelSignGeo.dispose();
      geometries.foliageGeo.dispose();
      geometries.woodBarkGeo.dispose();
      geometries.leafCardsGeo.dispose();
      geometries.flowerGeo.dispose();
      geometries.metalStatueGeo.dispose();
      geometries.lampGlowGeo.dispose();
      geometries.nightLightBeamsGeo.dispose();
      geometries.nightLightPoolsGeo.dispose();
      geometries.nightLightFlaresGeo.dispose();
      geometries.speedbreakersGeo.dispose();
      geometries.mountainsGeo.dispose();

      islandGeometries.footpathsGeo.dispose();
      islandGeometries.streetPropsGeo.dispose();
      islandGeometries.trafficSignalLedGeo.dispose();
      islandGeometries.highwaySignFaceGeo.dispose();
      islandGeometries.roadsideSignFaceGeo.dispose();
      for (const bg of islandGeometries.billboardScreenGeos) bg.dispose();
      islandGeometries.roadsideLeafGeo.dispose();
      islandGeometries.roadsideFlowerGeo.dispose();
      islandGeometries.palmTrunkGeo.dispose();
      islandGeometries.palmFrondGeo.dispose();
      buildingsData.buildingsGeo.dispose();
      buildingsData.buildingsGlassGeo.dispose();
      buildingsData.buildingsClothGeo.dispose();
      buildingsData.buildingsLeafGeo.dispose();
      buildingsData.buildingsFlowerGeo.dispose();

      urbanDetails.secondaryRoadsGeo.dispose();
      urbanDetails.secondarySidewalksGeo.dispose();
      urbanDetails.urbanPropsGeo.dispose();
      urbanDetails.urbanBarkGeo.dispose();
      urbanDetails.urbanLeafGeo.dispose();
      urbanDetails.urbanFlowerGeo.dispose();
      urbanDetails.urbanLampGlowGeo.dispose();

      heroRoomData.roomShellAndFurnitureGeo.dispose();
      heroRoomData.wallpaperWallsGeo.dispose();
      heroRoomData.hardwoodFloorGeo.dispose();
      heroRoomData.artAndRugGeo.dispose();
      heroRoomData.windowGlassGeo.dispose();
      heroRoomData.curtainsGeo.dispose();

      airportData.runwayGeo.dispose();
      airportData.apronGeo.dispose();
      airportData.airportPropsGeo.dispose();
      airportData.airportGlassGeo.dispose();
      airportData.airportSignGeo.dispose();
      airportData.airportGlowGeo.dispose();

      for (const mat of allMaterials) {
        mat.dispose();
      }
      for (const tex of textures) {
        tex.dispose();
      }
    };
  }, [geometries, islandGeometries, buildingsData, urbanDetails, heroRoomData, airportData, allMaterials, textures]);

  // Bind live controllable billboard textures & brightness uniforms!
  // For the 10 SMART Achiever's Educators billboards, bind the crisp staticFile() THREE.TextureLoader texture directly!
  for (let i = 0; i < BILLBOARD_SLOT_COUNT; i++) {
    const bMat = materials.billboardMats[i];
    const cfg = normalizedBillboards[i];
    const useSmartPhoto = cfg.imageSrc === SMART_BILLBOARD_IMAGE_PATH && smartBannerTex !== null;
    bMat.uniforms.uBillboardMap.value = useSmartPhoto ? smartBannerTex : billboardTextures[i];
    bMat.uniforms.uBrightness.value = cfg.brightness;
  }

  for (const mat of allMaterials) {
    mat.uniforms.uTime.value = timeSec;
    (mat.uniforms.uSunDir.value as THREE.Vector3).set(
      sunDir[0],
      sunDir[1],
      sunDir[2],
    );
    (mat.uniforms.uMoonDir.value as THREE.Vector3).set(
      moonDir[0],
      moonDir[1],
      moonDir[2],
    );
    mat.uniforms.uNightFactor.value = nightFactor;
    mat.uniforms.uNightLightIntensity.value = nightLightingIntensity;
    mat.uniforms.uCloudCoverage.value = cloudCoverage;
    mat.uniforms.uCloudSpeed.value = cloudSpeed;
    mat.uniforms.uSunIntensity.value = sunIntensity;
    mat.uniforms.uWindStrength.value = windStrength;
    (mat.uniforms.uWindDir.value as THREE.Vector2).set(windDir[0], windDir[1]);

    const posArr = mat.uniforms.uImpactPosRadius.value as THREE.Vector4[];
    const paramArr = mat.uniforms.uImpactParams.value as THREE.Vector4[];
    const prevArr = mat.uniforms.uImpactPrevPos.value as THREE.Vector3[];
    for (let i = 0; i < MAX_CLOUD_IMPACTS; i++) {
      const imp = evaluatedImpacts[i];
      posArr[i].set(imp.x, imp.y, imp.z, imp.radius);
      paramArr[i].set(imp.strength, imp.progress, imp.ringWidth, imp.swirl);
      prevArr[i].set(imp.prevX, imp.prevY, imp.prevZ);
    }
  }

  return (
    <group name="city-road-network">
      {/* Coastal Island Verdant & Limestone Mountains with Arched Tunnel Cutouts */}
      <mesh
        geometry={geometries.mountainsGeo}
        material={materials.mountainMat}
        renderOrder={1}
        frustumCulled={false}
      />

      {/* Flush highway interchange merge aprons */}
      <mesh
        geometry={geometries.interchangeApronsGeo}
        material={materials.apronMat}
        renderOrder={2}
        frustumCulled={false}
      />

      {/* Flush curved bell-mouth roundabout approach throats with aligned zebra crosswalks & yield bars */}
      <mesh
        geometry={geometries.crosswalkThroatsGeo}
        material={materials.throatMat}
        renderOrder={2}
        frustumCulled={false}
      />

      {/* Flush 4-Way Statue Crossroads Roundabout Circulatory Rings */}
      <mesh
        geometry={geometries.junctionsGeo}
        material={materials.junctionMat}
        renderOrder={2}
        frustumCulled={false}
      />

      {/* Anisotropic crushed-aggregate asphalt road ribbons with directional lane arrows */}
      {STYLE_ORDER.map(({ key }) => (
        <mesh
          key={key}
          geometry={geometries.roadsByStyle[key]}
          material={materials.roadMats[key]}
          renderOrder={3}
          frustumCulled={false}
        />
      ))}

      {/* Connected Secondary Neighborhood 2-Lane Asphalt Streets, Crosswalk Intersections & Cul-de-Sac Bulbs */}
      <mesh
        geometry={urbanDetails.secondaryRoadsGeo}
        material={materials.roadMats.local2}
        renderOrder={3}
        frustumCulled={false}
      />

      {/* Raised Interlocking Concrete Paver Footpaths & Granite Curbs along Ground-Level City Roads */}
      <mesh
        geometry={islandGeometries.footpathsGeo}
        material={materials.footpathMat}
        renderOrder={4}
        frustumCulled={false}
      />

      {/* Secondary Neighborhood Sidewalks, Compound Wrap-Around Footpaths, Alleyways & Park Jogging Paths */}
      <mesh
        geometry={urbanDetails.secondarySidewalksGeo}
        material={materials.footpathMat}
        renderOrder={4}
        frustumCulled={false}
      />

      {/* Grand 4-lane flat-wall modern architectural mountain tunnel interiors */}
      <mesh
        geometry={geometries.tunnelInteriorGeo}
        material={materials.tunnelInteriorMat}
        renderOrder={4}
        frustumCulled={false}
      />

      {/* Concrete viaduct decks, tapered T-piers, footpaths, splitter islands, curbs & statue pedestals */}
      <mesh
        geometry={geometries.concreteGeo}
        material={materials.concreteMat}
        renderOrder={4}
        frustumCulled={false}
      />

      {/* Red-terracotta running-bond brick mountain tunnel portals, arched voussoir outlines & wing walls */}
      <mesh
        geometry={geometries.brickGeo}
        material={materials.brickMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Managed Roadside Benches, Red Fire Hydrants, Storm Drain Grates, Road Manholes, Signal Poles, Gantries & Billboards */}
      <mesh
        geometry={islandGeometries.streetPropsGeo}
        material={materials.streetPropMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Detailed Island Buildings: 3D window frames, sills, cantilevered balconies, flower pots, bistro tables & chairs */}
      <mesh
        geometry={buildingsData.buildingsGeo}
        material={materials.buildingMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Reflective Architectural Glass Towers, Mall Skylights, 3D Window Glazing & Tempered Glass Balustrades */}
      <mesh
        geometry={buildingsData.buildingsGlassGeo}
        material={materials.buildingGlassMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Wind-Physics Reactive Hanging Clothes on Residential Balcony Clotheslines */}
      <mesh
        geometry={buildingsData.buildingsClothGeo}
        material={materials.windClothMat}
        renderOrder={6}
        frustumCulled={false}
      />

      {/* Wind-Swaying Potted Balcony Plant Leaves & Blossoms */}
      <mesh
        geometry={buildingsData.buildingsLeafGeo}
        material={materials.leafCardsMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={buildingsData.buildingsFlowerGeo}
        material={materials.flowerMat}
        renderOrder={6}
        frustumCulled={false}
      />

      {/* 6th-Floor Hero Apartment Furnished Interior Room directly behind BLDG-324's cut-out window */}
      <mesh
        geometry={heroRoomData.roomShellAndFurnitureGeo}
        material={materials.heroRoomMainMat}
        renderOrder={5}
        frustumCulled={false}
      />
      <mesh
        geometry={heroRoomData.wallpaperWallsGeo}
        material={materials.heroRoomWallMat}
        renderOrder={5}
        frustumCulled={false}
      />
      <mesh
        geometry={heroRoomData.hardwoodFloorGeo}
        material={materials.heroRoomFloorMat}
        renderOrder={5}
        frustumCulled={false}
      />
      <mesh
        geometry={heroRoomData.artAndRugGeo}
        material={materials.heroRoomArtMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={heroRoomData.curtainsGeo}
        material={materials.windClothMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={heroRoomData.windowGlassGeo}
        material={materials.heroRoomGlassMat}
        renderOrder={8}
        frustumCulled={false}
      />

      {/* Aurora International Airport: Textured Concrete Apron, Runway 18/36, Taxiways, 2x7-Story Glass Terminals, 8 Left-Side Jet Bridges, 11 Aircraft, ATC Tower, Shuttle Buses & Cones */}
      <mesh
        geometry={airportData.apronGeo}
        material={materials.airportApronMat}
        renderOrder={2}
        frustumCulled={false}
      />
      <mesh
        geometry={airportData.runwayGeo}
        material={materials.airportRunwayMat}
        renderOrder={3}
        frustumCulled={false}
      />
      <mesh
        geometry={airportData.airportPropsGeo}
        material={materials.streetPropMat}
        renderOrder={5}
        frustumCulled={false}
      />
      <mesh
        geometry={airportData.airportGlassGeo}
        material={materials.buildingGlassMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={airportData.airportSignGeo}
        material={materials.airportSignMat}
        renderOrder={7}
        frustumCulled={false}
      />
      <mesh
        geometry={airportData.airportGlowGeo}
        material={materials.airportGlowMat}
        renderOrder={7}
        frustumCulled={false}
      />

      {/* Compound Perimeter Walls, Gated Entrances/Exits, Guardhouses, Parking Bays, Parks, Playgrounds & Sports Courts */}
      <mesh
        geometry={urbanDetails.urbanPropsGeo}
        material={materials.streetPropMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Planted median turf beds & roundabout statue lawns */}
      <mesh
        geometry={geometries.foliageGeo}
        material={materials.foliageMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Furrowed wood-bark multi-branch boulevard tree trunks & coastal coconut palm trunks */}
      <mesh
        geometry={geometries.woodBarkGeo}
        material={materials.woodBarkMat}
        renderOrder={5}
        frustumCulled={false}
      />
      <mesh
        geometry={islandGeometries.palmTrunkGeo}
        material={materials.palmTrunkMat}
        renderOrder={5}
        frustumCulled={false}
      />
      <mesh
        geometry={urbanDetails.urbanBarkGeo}
        material={materials.woodBarkMat}
        renderOrder={5}
        frustumCulled={false}
      />

      {/* Wind-Physics Animated Broadleaf Canopies, Roadside Planter Bushes, Park/Courtyard Trees & Beach Coconut Palm Fronds */}
      <mesh
        geometry={geometries.leafCardsGeo}
        material={materials.leafCardsMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={islandGeometries.roadsideLeafGeo}
        material={materials.leafCardsMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={urbanDetails.urbanLeafGeo}
        material={materials.leafCardsMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={islandGeometries.palmFrondGeo}
        material={materials.palmFrondMat}
        renderOrder={6}
        frustumCulled={false}
      />

      {/* Wind-Physics Animated Ornamental Flower Blossoms (Trees, Medians, Statue Gardens, Parks & Sidewalk Planters) */}
      <mesh
        geometry={geometries.flowerGeo}
        material={materials.flowerMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={islandGeometries.roadsideFlowerGeo}
        material={materials.flowerMat}
        renderOrder={6}
        frustumCulled={false}
      />
      <mesh
        geometry={urbanDetails.urbanFlowerGeo}
        material={materials.flowerMat}
        renderOrder={6}
        frustumCulled={false}
      />

      {/* Dark gunmetal lightpoles, tunnel jet fans, handrails, gantries & patinated bronze center statues */}
      <mesh
        geometry={geometries.metalStatueGeo}
        material={materials.metalStatueMat}
        renderOrder={6}
        frustumCulled={false}
      />

      {/* Overhead Retro-Reflective Highway Directional Gantry Signboards & Roadside Distance/Service Boards */}
      <mesh
        geometry={islandGeometries.highwaySignFaceGeo}
        material={materials.highwaySignMat}
        renderOrder={7}
        frustumCulled={false}
      />
      <mesh
        geometry={islandGeometries.roadsideSignFaceGeo}
        material={materials.roadsideSignMat}
        renderOrder={7}
        frustumCulled={false}
      />

      {/* 4 User-Controllable Illuminated Advertising Billboard Screens */}
      {islandGeometries.billboardScreenGeos.map((bGeo, idx) => (
        <mesh
          key={`billboard-screen-${idx}`}
          geometry={bGeo}
          material={materials.billboardMats[idx]}
          renderOrder={7}
          frustumCulled={false}
        />
      ))}

      {/* Time-Synchronized Animated Red / Amber / Green Traffic Signal LED Lenses */}
      <mesh
        geometry={islandGeometries.trafficSignalLedGeo}
        material={materials.trafficSignalLedMat}
        renderOrder={7}
        frustumCulled={false}
      />

      {/* Illuminated overhead LED 80 km/h speedometer & green lane-control tunnel gantry displays */}
      <mesh
        geometry={geometries.tunnelSignGeo}
        material={materials.tunnelSignMat}
        renderOrder={7}
        frustumCulled={false}
      />

      {/* Warm glowing streetlamp diffusers, compound gate lanterns, park globe lamps & tunnel lights */}
      <mesh
        geometry={geometries.lampGlowGeo}
        material={materials.lampGlowMat}
        renderOrder={7}
        frustumCulled={false}
      />
      <mesh
        geometry={urbanDetails.urbanLampGlowGeo}
        material={materials.lampGlowMat}
        renderOrder={7}
        frustumCulled={false}
      />

      {/* Raised 3D yellow-and-black chevron speedbreakers */}
      <mesh
        geometry={geometries.speedbreakersGeo}
        material={materials.speedbreakerMat}
        renderOrder={7}
        frustumCulled={false}
      />

      {/* Immense Nighttime Additive Lighting Effects: projected pools, volumetric beams & HDR bloom flares */}
      {nightFactor > 0.01 && (
        <>
          <mesh
            geometry={geometries.nightLightPoolsGeo}
            material={materials.nightLightPoolMat}
            renderOrder={8}
            frustumCulled={false}
          />
          <mesh
            geometry={geometries.nightLightBeamsGeo}
            material={materials.nightLightBeamMat}
            renderOrder={9}
            frustumCulled={false}
          />
          <mesh
            geometry={geometries.nightLightFlaresGeo}
            material={materials.nightLightFlareMat}
            renderOrder={10}
            frustumCulled={false}
          />
        </>
      )}
    </group>
  );
};
