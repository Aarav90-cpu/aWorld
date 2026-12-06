import { z } from "zod";

export const CloudImpactEventSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
  startSec: z.number().min(0),
  durationSec: z.number().min(0.1),
  maxRadius: z.number().min(5).max(600),
  strength: z.number().min(0).max(2.5),
  swirl: z.number().min(0).max(2.5),
  vx: z.number().optional(),
  vy: z.number().optional(),
  vz: z.number().optional(),
});

export const WaterImpactEventSchema = z.object({
  x: z.number(),
  z: z.number(),
  startSec: z.number().min(-10),
  durationSec: z.number().min(0.2),
  maxRadius: z.number().min(8).max(400),
  strength: z.number().min(0).max(2.5),
});

export const BillboardThemeSchema = z.enum([
  "island_resort",
  "luxury_auto",
  "tech_future",
  "coffee_roast",
  "sports_energy",
  "custom",
]);

export const BillboardConfigSchema = z.object({
  id: z.string(),
  brand: z.string(),
  headline: z.string(),
  subheadline: z.string(),
  accentColor: z.string(),
  theme: BillboardThemeSchema,
  brightness: z.number().min(0.5).max(2.0),
  imageSrc: z.string().optional(),
});

export const RoadCameraViewSchema = z.enum([
  "aerial_sweep",
  "flyover_hero",
  "mountain_pass",
  "tunnel_drive",
  "expressway_drive",
  "overview_map",
  "street_promenade",
  "coastal_beach",
  "coastal_ring",
  "building_closeup",
  "airport_overview",
  "airport_terminal",
  "apartment_window_room",
  "apartment_interior_view",
  "smart_billboard",
  "characters_city_plaza",
  "characters_apartment",
]);

export const TimeOfDaySchema = z.enum(["day", "night"]);

export const InfiniteSkySchema = z.object({
  timeOfDay: TimeOfDaySchema,
  sunElevation: z.number().min(4).max(65),
  sunAzimuth: z.number().min(-60).max(60),
  sunIntensity: z.number().min(0.5).max(2.0),
  moonElevation: z.number().min(6).max(75),
  moonAzimuth: z.number().min(-80).max(80),
  nightLightingIntensity: z.number().min(0.4).max(2.2),
  cloudCoverage: z.number().min(0.0).max(1.0),
  cloudSpeed: z.number().min(0.0).max(4.0),
  windStrength: z.number().min(0.0).max(3.0),
  windDirectionDeg: z.number().min(-180).max(180),
  cameraGlide: z.boolean(),
  showRoads: z.boolean(),
  cameraView: RoadCameraViewSchema,
  impacts: z.array(CloudImpactEventSchema),
  waterImpacts: z.array(WaterImpactEventSchema),
  billboards: z.array(BillboardConfigSchema),
});

export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;
export type InfiniteSkyProps = z.infer<typeof InfiniteSkySchema>;
