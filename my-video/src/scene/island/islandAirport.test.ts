import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIRPORT_BOUNDS, buildIslandAirportGeometries } from "./islandAirportBuilder";
import { generateIslandCityPlan } from "./islandBuildingsMath";
import { islandCoastSdf, generateMountainForestPlacements } from "./islandMath";
import { DEFAULT_BILLBOARDS, SMART_BILLBOARD_IMAGE_PATH } from "./islandTextures";
import { carvedMountainHeightAt, computeRoadCameraPose } from "../roads/roadNetworkMath";
import { InfiniteSkySchema } from "../schema";

describe("Aurora International Airport, Mountain Forest & SMART Billboards", () => {
  it("builds complete International Airport with 2 seven-story terminals, 8 left-side jet bridges, 11 aircraft, 6 shuttle buses, and >= 80 cones", () => {
    const built = buildIslandAirportGeometries();

    assert.equal(built.terminalCount, 2, "must build exactly 2 main glass terminals");
    assert.equal(built.terminalFloors, 7, "each terminal must be 7 floors tall");
    assert.equal(built.jetBridgeCount, 8, "must build 8 passenger jet bridges on the left side of the terminals");
    assert.equal(built.aircraftCount, 11, "must build 8 docked + 3 remote parked commercial aircraft");
    assert.equal(built.shuttleBusCount, 6, "must build 6 detailed airside shuttle buses");
    assert.ok(built.coneCount >= 80, `expected >= 80 safety cones, got ${built.coneCount}`);

    for (const [name, geo] of [
      ["runwayGeo", built.runwayGeo],
      ["apronConcreteGeo", built.apronConcreteGeo],
      ["taxiwayGeo", built.taxiwayGeo],
      ["structuresGeo", built.structuresGeo],
      ["glassGeo", built.glassGeo],
      ["signageGeo", built.signageGeo],
      ["lightsGeo", built.lightsGeo],
    ] as const) {
      const pos = geo.getAttribute("position");
      assert.ok(pos && pos.count > 0, `${name} must have non-zero vertices`);
      for (let i = 0; i < Math.min(pos.count, 500); i++) {
        assert.ok(Number.isFinite(pos.getX(i)), `${name} x must be finite`);
        assert.ok(Number.isFinite(pos.getY(i)), `${name} y must be finite`);
        assert.ok(Number.isFinite(pos.getZ(i)), `${name} z must be finite`);
      }
      geo.dispose();
    }
  });

  it("places the entire airport plateau deep inland on flat ground with zero mountain overlap", () => {
    for (let x = AIRPORT_BOUNDS.xMin; x <= AIRPORT_BOUNDS.xMax; x += 30) {
      for (let z = AIRPORT_BOUNDS.zMin; z <= AIRPORT_BOUNDS.zMax; z += 30) {
        const sdf = islandCoastSdf(x, z);
        const mtn = carvedMountainHeightAt(x, z);
        assert.ok(sdf < -80, `Airport point (${x}, ${z}) too close to coast: sdf=${sdf}`);
        assert.equal(mtn, 0, `Airport point (${x}, ${z}) overlaps mountain terrain: y=${mtn}`);
      }
    }
  });

  it("keeps all city buildings cleanly outside the Airport plateau and Terminal Access Boulevard", () => {
    const plan = generateIslandCityPlan();
    assert.ok(plan.buildings.length >= 600, `expected rich city density, got ${plan.buildings.length}`);
    for (const b of plan.buildings) {
      const inApron =
        b.x >= AIRPORT_BOUNDS.xMin - 4 &&
        b.x <= AIRPORT_BOUNDS.xMax + 4 &&
        b.z >= AIRPORT_BOUNDS.zMin - 4 &&
        b.z <= AIRPORT_BOUNDS.zMax + 4;
      assert.equal(
        inApron,
        false,
        `City building ${b.id} at (${b.x}, ${b.z}) intrudes into Airport plateau!`,
      );
    }
  });

  it("populates dense multi-branch mountain forests across the island peaks", () => {
    const { trees } = generateMountainForestPlacements();
    assert.ok(trees.length >= 160, `expected dense mountain forest (>=160 trees), got ${trees.length}`);
  });

  it("preserves imageSrc through Zod schema for all 10 SMART Achiever's Educators billboards out of 24 total", () => {
    assert.equal(DEFAULT_BILLBOARDS.length, 24, "must define 24 island billboards");
    const smartCount = DEFAULT_BILLBOARDS.filter((b) => b.imageSrc === SMART_BILLBOARD_IMAGE_PATH).length;
    assert.equal(smartCount, 10, "must assign SMART photo to exactly 10 billboards");

    const parsedBillboards = InfiniteSkySchema.shape.billboards.parse(DEFAULT_BILLBOARDS);
    const parsedSmartCount = parsedBillboards.filter(
      (b) => b.imageSrc === SMART_BILLBOARD_IMAGE_PATH,
    ).length;
    assert.equal(
      parsedSmartCount,
      10,
      "Zod schema must preserve imageSrc on all 10 SMART Achiever's Educators billboards",
    );
    assert.equal(InfiniteSkySchema.shape.cameraView.parse("airport_terminal"), "airport_terminal");
    assert.equal(InfiniteSkySchema.shape.cameraView.parse("airport_overview"), "airport_overview");

    const terminalPose = computeRoadCameraPose("airport_terminal", 2.0, 10.0, true);
    const overviewPose = computeRoadCameraPose("airport_overview", 2.0, 10.0, true);
    assert.ok(Number.isFinite(terminalPose.position[0]) && terminalPose.position[1] > 10);
    assert.ok(Number.isFinite(overviewPose.position[0]) && overviewPose.position[1] > 80);
  });
});
