export type RoadStyle =
  | "expressway6"
  | "arterial4"
  | "local2"
  | "ramp1"
  | "mountain2"
  | "tunnel4";

export type RoadCameraView =
  | "aerial_sweep"
  | "flyover_hero"
  | "mountain_pass"
  | "tunnel_drive"
  | "expressway_drive"
  | "overview_map"
  | "street_promenade"
  | "coastal_beach"
  | "coastal_ring"
  | "building_closeup"
  | "airport_overview"
  | "airport_terminal"
  | "apartment_window_room"
  | "apartment_interior_view"
  | "smart_billboard"
  | "characters_city_plaza"
  | "characters_apartment";

export type StatueStyle = "aurora_winged" | "armillary_compass" | "valley_spire" | "civic_crest";

export interface Vec3Point {
  x: number;
  y: number;
  z: number;
}

export interface RoadNodeDef {
  id: string;
  name: string;
  kind: "crossroads4" | "interchange" | "viaduct_merge" | "junction3";
  x: number;
  y: number;
  z: number;
  /** Radius of flared paved junction/roundabout plaza (crossroads4 & surface junctions) */
  plazaRadius: number;
  /** Radius of central raised landscaped statue island (0 if not a statue crossroads) */
  islandRadius: number;
  statueStyle?: StatueStyle;
  /** Primary orientation angle in radians for crosswalk/plaza UV alignment */
  primaryAngleRad: number;
  notes: string;
}

export interface SpeedbreakerSpec {
  /** Normalized position along the road spline (0..1) */
  t: number;
  /** Number of consecutive humps/rumble bars in this set (1..3) */
  count: number;
  /** Short descriptive location note for ROADS.md */
  note: string;
}

export interface RoadConnectionMeta {
  kind:
    | "entry"
    | "exit"
    | "crossroads"
    | "underpass"
    | "flyover"
    | "tunnel"
    | "summit"
    | "interchange";
  label: string;
  connectsTo: string;
  t: number;
}

export interface ParapetOpeningSpec {
  side: "left" | "right";
  zMin: number;
  zMax: number;
}

export interface GoreTaperSpec {
  /** Which lateral edge stays anchored flush against the mainline expressway shoulder */
  anchorSide: "left" | "right";
  /** Length in meters over which the outer edge tapers smoothly from zero width to full ramp width */
  lengthMeters: number;
}

export interface RoadRouteDef {
  id: string;
  name: string;
  category:
    | "Expressway"
    | "City Avenue"
    | "Flyover"
    | "Underway"
    | "Expressway Entry Ramp"
    | "Expressway Exit Ramp"
    | "Mountain Tunnel Highway"
    | "Mountain Summit Highway"
    | "Coastal Ring Road"
    | "Coastal Expressway Link";
  style: RoadStyle;
  lanes: number;
  /** Total paved width in world meters */
  width: number;
  /** Planned start node ID in ROAD_NODES */
  fromNode: string;
  /** Planned end node ID in ROAD_NODES */
  toNode: string;
  /** Subtle vertical ground offset to prevent Z-fighting against white floor */
  groundOffsetY: number;
  /** Whether elevated sections (>1.4m) spawn concrete box-girder deck, piers & parapets */
  hasBridgeStructure: boolean;
  /** Optional concrete parapet openings on elevated decks where ramps merge or diverge seamlessly */
  parapetOpenings?: ParapetOpeningSpec[];
  /** Optional smooth zero-to-full-width deceleration gore taper at route start */
  taperStart?: GoreTaperSpec;
  /** Optional smooth full-to-zero-width acceleration merge taper at route end */
  taperEnd?: GoreTaperSpec;
  /** Whether road climbs/descends the mountain surface (terrain carved flush underneath!) */
  followsMountain: boolean;
  /** Whether road passes through a mountain via a brick-arched tunnel */
  hasMountainTunnel: boolean;
  /** Whether road is a recessed urban underpass with concrete retaining walls & box-culvert */
  isUnderpass: boolean;
  /** Whether road includes raised planted green median dividers with periodic U-turn openings */
  hasPlantedMedian: boolean;
  /** Spacing in meters between street lightpoles (0 disables) */
  lightpoleSpacing: number;
  /** Sample resolution for smooth spline extrusion */
  segments: number;
  /** 3D control points (exact first & last points match fromNode and toNode!) */
  controlPoints: Vec3Point[];
  speedbreakers: SpeedbreakerSpec[];
  connections: RoadConnectionMeta[];
  description: string;
}

export interface MountainTunnelDef {
  id: string;
  name: string;
  routeId: string;
  /** Normalized spline parameter where the tunnel enters the mountain */
  startT: number;
  /** Normalized spline parameter where the tunnel exits the mountain */
  endT: number;
  /** Clear interior road arch half-width in meters */
  innerHalfWidth: number;
  /** Clear interior arch height from roadbed to crown in meters */
  archHeight: number;
  /** Brick masonry portal facade width in meters */
  portalWidth: number;
  /** Brick masonry portal facade height above roadbed in meters */
  portalHeight: number;
  notes: string;
}

export interface MountainPeakDef {
  name: string;
  x: number;
  z: number;
  height: number;
  radiusX: number;
  radiusZ: number;
  rotationRad: number;
}

export interface UnderpassTrenchDef {
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  halfWidth: number;
  maxDepth: number;
  /** World Z coordinate where the overhead avenue bridges cleanly over the underway */
  bridgeCenterX: number;
  bridgeCenterZ: number;
}

export interface SampledRoadFrame {
  pos: Vec3Point;
  tangent: Vec3Point;
  right: Vec3Point;
  up: Vec3Point;
  distance: number;
  t: number;
}

export interface MedianSpanSpec {
  startDist: number;
  endDist: number;
}

export interface RoadRouteStats {
  id: string;
  name: string;
  category: RoadRouteDef["category"];
  fromNode: string;
  toNode: string;
  lanes: number;
  width: number;
  lengthMeters: number;
  minY: number;
  maxY: number;
  start: Vec3Point;
  end: Vec3Point;
  speedbreakerCount: number;
  hasPlantedMedian: boolean;
  uTurnOpenings: number;
  lightpoleCount: number;
}
