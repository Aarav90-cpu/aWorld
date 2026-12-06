import test from "node:test";
import assert from "node:assert/strict";
import {
  AIRPORT_LAYOUT,
  getAirportAircraftPlacements,
  getAirportSafetyConePositions,
  getAirportShuttleBusPlacements,
} from "./airportMath";
import { buildAirportGeometries } from "./airportBuilder";
import { islandCoastSdf } from "../island/islandMath";
import { generateIslandBuildingLayout } from "../island/islandBuildingsMath";
import { computeRoadCameraPose } from "../roads/roadNetworkMath";

test("Aurora International Airport fits cleanly inland on the SW Airport Plateau with zero building overlaps", () => {
  const bb = AIRPORT_LAYOUT.barricadeBounds;
  const corners: [number, number][] = [
    [bb.minX, bb.minZ],
    [bb.maxX, bb.minZ],
    [bb.minX, bb.maxZ],
    [bb.maxX, bb.maxZ],
  ];
  for (const [cx, cz] of corners) {
    const sdf = islandCoastSdf(cx, cz);
    assert.ok(sdf < -12, `Airport corner (${cx}, ${cz}) must sit inland of beach, got sdf=${sdf}`);
  }

  const buildings = generateIslandBuildingLayout();
  for (const b of buildings) {
    const inside =
      b.x > bb.minX - 6 &&
      b.x < bb.maxX + 6 &&
      b.z > bb.minZ - 6 &&
      b.z < bb.maxZ + 6;
    assert.equal(inside, false, `Building ${b.id} at (${b.x},${b.z}) must not overlap airport plateau`);
  }
});

test("Airport includes 2 seven-story glass terminals, 8 left-side jet bridges, >=10 aircraft, ATC tower, buses & cones", () => {
  assert.equal(AIRPORT_LAYOUT.terminals.length, 2);
  for (const term of AIRPORT_LAYOUT.terminals) {
    assert.equal(term.floors, 7);
    assert.equal(term.gateZ.length, 4);
  }
  assert.ok(AIRPORT_LAYOUT.atcTower.totalHeight >= 55);
  assert.ok(getAirportAircraftPlacements().length >= 11);
  assert.ok(getAirportShuttleBusPlacements().length >= 4);
  assert.ok(getAirportSafetyConePositions().length >= 40);

  const built = buildAirportGeometries();
  assert.equal(built.stats.terminalCount, 2);
  assert.equal(built.stats.jetBridgeCount, 8);
  assert.ok(built.stats.aircraftCount >= 11);

  const geos = [
    built.runwayGeo,
    built.apronGeo,
    built.airportPropsGeo,
    built.airportGlassGeo,
    built.airportSignGeo,
    built.airportGlowGeo,
  ];
  for (const g of geos) {
    const pos = g.getAttribute("position");
    assert.ok(pos && pos.count >= 6);
    g.dispose();
  }
});

test("Airport showcase and overview cameras return smooth finite poses", () => {
  for (const view of ["airport_terminal", "airport_overview"] as const) {
    for (const t of [0, 5, 10]) {
      const pose = computeRoadCameraPose(view, t, 10, true);
      assert.ok(pose.position.every(Number.isFinite));
      assert.ok(pose.lookAt.every(Number.isFinite));
      assert.ok(pose.position[1] > 10);
    }
  }
});
