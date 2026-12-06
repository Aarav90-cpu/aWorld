import { Composition, Folder } from "remotion";
import { InfiniteSkyScene } from "./scene/InfiniteSkyScene";
import { InfiniteSkySchema } from "./scene/schema";
import { DEFAULT_BILLBOARDS } from "./scene/island/islandTextures";

const ISLAND_SHARED = {
  windStrength: 1.15,
  windDirectionDeg: 32,
  waterImpacts: [
    {
      x: -185,
      z: 482,
      startSec: -1.4,
      durationSec: 7.5,
      maxRadius: 82,
      strength: 1.85,
    },
    {
      x: -245,
      z: 498,
      startSec: 0.6,
      durationSec: 7.5,
      maxRadius: 88,
      strength: 1.75,
    },
  ],
  billboards: DEFAULT_BILLBOARDS,
};

const DAY_DEFAULTS = {
  timeOfDay: "day" as const,
  moonElevation: 24,
  moonAzimuth: 18,
  nightLightingIntensity: 1.35,
  ...ISLAND_SHARED,
};

const NIGHT_DEFAULTS = {
  timeOfDay: "night" as const,
  sunElevation: 24,
  sunAzimuth: 8,
  sunIntensity: 1.15,
  ...ISLAND_SHARED,
};

export const MyComposition = () => {
  return (
    <>
      <Folder name="00-Characters-In-City">
        <Composition
          id="CharactersCityPlaza4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 26,
            sunAzimuth: 20,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 0.95,
            windStrength: 1.25,
            windDirectionDeg: 32,
            cameraGlide: true,
            showRoads: true,
            cameraView: "characters_city_plaza",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightCharactersCityPlaza4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 18,
            moonAzimuth: 22,
            nightLightingIntensity: 1.45,
            cloudCoverage: 0.34,
            cloudSpeed: 0.9,
            windStrength: 1.2,
            cameraGlide: true,
            showRoads: true,
            cameraView: "characters_city_plaza",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="CharactersApartment4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 26,
            sunAzimuth: 18,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 0.9,
            windStrength: 1.35,
            windDirectionDeg: 28,
            cameraGlide: true,
            showRoads: true,
            cameraView: "characters_apartment",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightCharactersApartment4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 16,
            moonAzimuth: 20,
            nightLightingIntensity: 1.5,
            cloudCoverage: 0.34,
            cloudSpeed: 0.85,
            windStrength: 1.2,
            cameraGlide: true,
            showRoads: true,
            cameraView: "characters_apartment",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>

      <Folder name="01-6th-Floor-Apartment">
        <Composition
          id="Apartment6thFloor4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 26,
            sunAzimuth: 18,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 0.9,
            windStrength: 1.35,
            windDirectionDeg: 28,
            cameraGlide: true,
            showRoads: true,
            cameraView: "apartment_window_room",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="Apartment6thFloorInterior4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 16,
            sunIntensity: 1.04,
            cloudCoverage: 0.44,
            cloudSpeed: 0.9,
            windStrength: 1.4,
            windDirectionDeg: 28,
            cameraGlide: true,
            showRoads: true,
            cameraView: "apartment_interior_view",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightApartment6thFloor4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 16,
            moonAzimuth: 20,
            nightLightingIntensity: 1.5,
            cloudCoverage: 0.34,
            cloudSpeed: 0.85,
            windStrength: 1.2,
            cameraGlide: true,
            showRoads: true,
            cameraView: "apartment_window_room",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>

      <Folder name="02-Airport">
        <Composition
          id="AirportShowcase4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 26,
            sunAzimuth: -32,
            sunIntensity: 1.02,
            cloudCoverage: 0.4,
            cloudSpeed: 1.0,
            windStrength: 1.25,
            windDirectionDeg: 32,
            cameraGlide: true,
            showRoads: true,
            cameraView: "airport_terminal",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="AirportOverview4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 28,
            sunAzimuth: -24,
            sunIntensity: 1.02,
            cloudCoverage: 0.36,
            cloudSpeed: 1.0,
            windStrength: 1.2,
            cameraGlide: true,
            showRoads: true,
            cameraView: "airport_overview",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightAirport4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 15,
            moonAzimuth: -26,
            nightLightingIntensity: 1.5,
            cloudCoverage: 0.32,
            cloudSpeed: 0.85,
            windStrength: 1.2,
            cameraGlide: true,
            showRoads: true,
            cameraView: "airport_terminal",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>

      <Folder name="03-SMART-Billboards">
        <Composition
          id="SmartBillboard4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 25,
            sunAzimuth: 22,
            sunIntensity: 1.02,
            cloudCoverage: 0.4,
            cloudSpeed: 0.95,
            windStrength: 1.25,
            cameraGlide: true,
            showRoads: true,
            cameraView: "smart_billboard",
            impacts: [],
          }}
          durationInFrames={240}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>

      <Folder name="04-Day-Island">
        <Composition
          id="BuildingDetails4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 28,
            sunIntensity: 1.02,
            cloudCoverage: 0.44,
            cloudSpeed: 1.0,
            windStrength: 1.6,
            windDirectionDeg: 35,
            cameraGlide: true,
            showRoads: true,
            cameraView: "building_closeup",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="CoastalRing4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 21,
            sunAzimuth: -26,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 1.0,
            windStrength: 1.4,
            windDirectionDeg: 30,
            cameraGlide: true,
            showRoads: true,
            cameraView: "coastal_ring",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="IslandPromenade4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 22,
            sunAzimuth: 18,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 1.0,
            windStrength: 1.35,
            cameraGlide: true,
            showRoads: true,
            cameraView: "street_promenade",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="IslandBeachCoast4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 19,
            sunAzimuth: -38,
            sunIntensity: 1.02,
            cloudCoverage: 0.44,
            cloudSpeed: 1.0,
            windStrength: 1.45,
            windDirectionDeg: 28,
            cameraGlide: true,
            showRoads: true,
            cameraView: "coastal_beach",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="CityRoads4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 8,
            sunIntensity: 1.02,
            cloudCoverage: 0.48,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: true,
            cameraView: "aerial_sweep",
            impacts: [],
          }}
          durationInFrames={360}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="CityRoadsCloseUp4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 60,
            sunIntensity: 1.06,
            cloudCoverage: 0.32,
            cloudSpeed: 1,
            cameraGlide: true,
            showRoads: true,
            cameraView: "flyover_hero" as const,
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="MountainPassRoads4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 8,
            sunIntensity: 1.02,
            cloudCoverage: 0.48,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: true,
            cameraView: "mountain_pass",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="TunnelInterior4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 8,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: true,
            cameraView: "tunnel_drive",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="ExpresswayDrive4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 24,
            sunAzimuth: 8,
            sunIntensity: 1.02,
            cloudCoverage: 0.42,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: true,
            cameraView: "expressway_drive",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="RoadNetworkOverview4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 26,
            sunAzimuth: 12,
            sunIntensity: 1.02,
            cloudCoverage: 0.36,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: true,
            cameraView: "overview_map",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>

      <Folder name="05-Night-Island">
        <Composition
          id="NightPromenade4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 14.0,
            moonAzimuth: 52,
            nightLightingIntensity: 1.45,
            cloudCoverage: 0.34,
            cloudSpeed: 0.85,
            windStrength: 1.2,
            cameraGlide: true,
            showRoads: true,
            cameraView: "street_promenade",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightBeachCoast4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 13.5,
            moonAzimuth: -42,
            nightLightingIntensity: 1.4,
            cloudCoverage: 0.34,
            cloudSpeed: 0.85,
            windStrength: 1.3,
            cameraGlide: true,
            showRoads: true,
            cameraView: "coastal_beach",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightCityRoads4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 11.5,
            moonAzimuth: 18,
            nightLightingIntensity: 1.45,
            cloudCoverage: 0.4,
            cloudSpeed: 0.85,
            cameraGlide: true,
            showRoads: true,
            cameraView: "aerial_sweep",
            impacts: [],
          }}
          durationInFrames={360}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightRoundabout4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            sunAzimuth: 60,
            moonElevation: 13.0,
            moonAzimuth: 44,
            nightLightingIntensity: 1.45,
            cloudCoverage: 0.34,
            cloudSpeed: 0.85,
            cameraGlide: true,
            showRoads: true,
            cameraView: "flyover_hero",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightExpressway4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 12.5,
            moonAzimuth: 4,
            nightLightingIntensity: 1.45,
            cloudCoverage: 0.36,
            cloudSpeed: 0.85,
            cameraGlide: true,
            showRoads: true,
            cameraView: "expressway_drive",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="NightTunnelPortal4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...NIGHT_DEFAULTS,
            moonElevation: 19.0,
            moonAzimuth: -10,
            nightLightingIntensity: 1.35,
            cloudCoverage: 0.32,
            cloudSpeed: 0.85,
            cameraGlide: true,
            showRoads: true,
            cameraView: "tunnel_drive",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>

      <Folder name="06-Sky-and-Clouds">
        <Composition
          id="InfiniteSky4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 22.5,
            sunAzimuth: 4,
            sunIntensity: 1.15,
            cloudCoverage: 0.5,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: false,
            cameraView: "aerial_sweep",
            impacts: [],
          }}
          durationInFrames={300}
          fps={30}
          width={3840}
          height={2160}
        />
        <Composition
          id="CloudImpactDemo4K"
          component={InfiniteSkyScene}
          schema={InfiniteSkySchema}
          defaultProps={{
            ...DAY_DEFAULTS,
            sunElevation: 22.5,
            sunAzimuth: 4,
            sunIntensity: 1.15,
            cloudCoverage: 0.68,
            cloudSpeed: 1.0,
            cameraGlide: true,
            showRoads: false,
            cameraView: "aerial_sweep",
            impacts: [
              {
                x: 220,
                y: 340,
                z: -640,
                startSec: 0.3,
                durationSec: 6.8,
                maxRadius: 215,
                strength: 2.15,
                swirl: 1.75,
                vx: -28,
                vy: 14,
                vz: -24,
              },
              {
                x: -185,
                y: 210,
                z: -660,
                startSec: 1.2,
                durationSec: 6.2,
                maxRadius: 190,
                strength: 2.05,
                swirl: 1.65,
                vx: 36,
                vy: 18,
                vz: -20,
              },
            ],
          }}
          durationInFrames={240}
          fps={30}
          width={3840}
          height={2160}
        />
      </Folder>
    </>
  );
};
