import test from "node:test";
import assert from "node:assert/strict";
import {
  ROAD_NODES,
  ROAD_ROUTES,
  carvedMountainHeightAt,
  evaluateRoadPoint,
  sampleRoadFrames,
  underpassTrenchSignedDist,
} from "../roads/roadNetworkMath";
import { islandCoastSdf } from "./islandMath";
import {
  ALLEYWAY_GAP_MIN,
  FUTURE_ROAD_CORRIDOR_WIDTH,
  generateIslandBuildingLayout,
  generateIslandCityPlan,
  isInReservedExpansionZone,
  orientedBuildingEdgeGap,
  orientedCompoundWallGap,
  yawToWorldAxes,
} from "./islandBuildingsMath";
import { buildIslandBuildingsGeometry } from "./islandBuildingsBuilder";

test("Island city layout creates dense human-city distribution with malls, downtown skyscrapers, uptown residences, parks, secondary streets and highway signage", () => {
  const plan = generateIslandCityPlan();
  const buildings = plan.buildings;
  assert.ok(
    buildings.length >= 360,
    `Expected dense island city (>= 360 buildings with compounds & parks), got ${buildings.length}`,
  );
  assert.equal(buildings.length, generateIslandBuildingLayout().length);

  const districts = new Set(buildings.map((b) => b.district));
  assert.ok(districts.has("downtown_core"), "Must include downtown_core district");
  assert.ok(districts.has("uptown"), "Must include distinct uptown district");
  assert.ok(districts.has("midtown"), "Must include midtown transition district");
  assert.ok(districts.has("coastal_suburb"), "Must include coastal_suburb district");

  const malls = buildings.filter((b) => b.archetype === "mall");
  assert.ok(malls.length >= 5, `Expected >= 5 large shopping malls, got ${malls.length}`);
  assert.ok(
    malls.every((m) => m.width >= 42 && m.depth >= 28 && m.lotWidth >= m.width + 6 && m.lotDepth >= m.depth + 16),
    "All malls must have large commercial footprints and spacious front parking/gate forecourts",
  );

  const supertalls = buildings.filter((b) => b.archetype === "supertall");
  assert.ok(supertalls.length >= 4, `Expected >= 4 Downtown supertall skyscrapers, got ${supertalls.length}`);

  const uptownRes = buildings.filter((b) => b.archetype === "uptown_residence");
  assert.ok(uptownRes.length >= 20, `Expected >= 20 Uptown residential towers, got ${uptownRes.length}`);

  // Verify EVERY building parcel has generous IRL setback for wrap-around footpaths, entrance/exit & perimeter wall!
  for (const b of buildings) {
    assert.ok(
      b.lotWidth >= b.width + 4.0 && b.lotDepth >= b.depth + 5.0,
      `${b.id} compound lot (${b.lotWidth}x${b.lotDepth}) too tight for building (${b.width}x${b.depth})`,
    );
  }
  const walledCount = buildings.filter((b) => b.hasCompoundWall).length;
  assert.ok(walledCount >= 260, `Expected >= 260 walled residential/mall compounds, got ${walledCount}`);

  // Verify natural "huger -> smaller" human-city height gradient: Downtown Core > Uptown > Coastal Suburbs!
  const avgHeight = (list: typeof buildings) =>
    list.reduce((s, b) => s + b.height, 0) / Math.max(1, list.length);
  const dtAvg = avgHeight(buildings.filter((b) => b.district === "downtown_core"));
  const utAvg = avgHeight(buildings.filter((b) => b.district === "uptown" && b.archetype !== "mall"));
  const subAvg = avgHeight(buildings.filter((b) => b.district === "coastal_suburb" && b.archetype !== "mall"));

  assert.ok(
    dtAvg > utAvg && utAvg > subAvg,
    `Expected natural city height gradient Downtown (${dtAvg.toFixed(1)}m) > Uptown (${utAvg.toFixed(1)}m) > Coastal Suburb (${subAvg.toFixed(1)}m)`,
  );

  // Verify dedicated residential neighborhood parks & playgrounds!
  assert.ok(
    plan.parks.length >= 10,
    `Expected >= 10 residential neighborhood parks & playgrounds, got ${plan.parks.length}`,
  );
  assert.ok(
    plan.parks.every((p) => p.hasPlayground),
    "Every neighborhood park should include a children's playground",
  );

  // Verify connected secondary neighborhood street network & intersections!
  assert.ok(
    plan.secondaryStreets.length >= 50,
    `Expected >= 50 secondary neighborhood street segments, got ${plan.secondaryStreets.length}`,
  );
  assert.ok(
    plan.streetIntersections.length >= 20,
    `Expected >= 20 secondary street crosswalk intersections, got ${plan.streetIntersections.length}`,
  );

  // Verify highway & expressway directional + distance signboards!
  const gantries = plan.highwaySigns.filter((s) => s.kind === "gantry");
  const roadsideSigns = plan.highwaySigns.filter((s) => s.kind === "roadside_distance");
  assert.ok(gantries.length >= 6, `Expected >= 6 overhead highway gantries, got ${gantries.length}`);
  assert.ok(roadsideSigns.length >= 14, `Expected >= 14 roadside destination/distance signboards, got ${roadsideSigns.length}`);
});

test("ZERO building compound lots or parks overlap primary roads, footpaths, roundabouts, mountains, beaches, ocean, or reserved airport/stadium zones", () => {
  const plan = generateIslandCityPlan();

  const allRoadSamples: { x: number; z: number; halfWidth: number; isElevated: boolean; routeId: string }[] = [];
  for (const route of ROAD_ROUTES) {
    evaluateRoadPoint(route, 0);
    const frames = sampleRoadFrames(route);
    for (const f of frames) {
      allRoadSamples.push({
        x: f.pos.x,
        z: f.pos.z,
        halfWidth: route.width * 0.5,
        isElevated: f.pos.y > 4.5,
        routeId: route.id,
      });
    }
  }

  const checkBoxClear = (
    id: string,
    x: number,
    z: number,
    width: number,
    depth: number,
    yawRad: number,
  ) => {
    // 1. Strictly inland (clear of beach sand & coconut palm groves!)
    const sdf = islandCoastSdf(x, z);
    assert.ok(
      sdf <= -82.0,
      `${id} at (${x},${z}) too close to beach/ocean: sdf=${sdf.toFixed(1)}`,
    );

    // 2. Strictly on flat terrain (zero mountain clipping!)
    const mtnH = carvedMountainHeightAt(x, z);
    assert.ok(
      mtnH <= 1.5,
      `${id} at (${x},${z}) clips mountain terrain: h=${mtnH.toFixed(2)}`,
    );

    // 3. Strictly clear of underpass trench
    assert.ok(
      underpassTrenchSignedDist(x, z) >= 9.0,
      `${id} clips Obsidian Cut Underway trench`,
    );

    // 4. Strictly outside reserved SW Airport plateau & SE Football Stadium bay
    assert.equal(
      isInReservedExpansionZone(x, z, 0),
      false,
      `${id} encroaches into reserved Airport or Stadium expansion zone`,
    );

    // 5. Clear of all roundabout / crossroads plazas
    for (const node of ROAD_NODES) {
      const d = Math.hypot(x - node.x, z - node.z);
      assert.ok(
        d >= node.plazaRadius + 10.0,
        `${id} too close to node ${node.id}: d=${d.toFixed(1)}`,
      );
    }

    // 6. Oriented OUTER compound lot clear of every primary road ribbon + sidewalk!
    const halfW = width * 0.5;
    const halfD = depth * 0.5;
    const boundR = Math.hypot(halfW, halfD);
    const ax = yawToWorldAxes(yawRad);
    for (const s of allRoadSamples) {
      const margin = s.halfWidth + (s.isElevated ? 5.2 : 4.2);
      const dx = s.x - x;
      const dz = s.z - z;
      if (dx * dx + dz * dz >= (margin + boundR) ** 2) continue;
      const localX = dx * ax.xX + dz * ax.xZ;
      const localZ = dx * ax.zX + dz * ax.zZ;
      const clampX = Math.max(-halfW, Math.min(halfW, localX));
      const clampZ = Math.max(-halfD, Math.min(halfD, localZ));
      const dist = Math.hypot(localX - clampX, localZ - clampZ);
      assert.ok(
        dist >= margin,
        `${id} compound overlaps road ${s.routeId} (dist=${dist.toFixed(1)}, required>=${margin.toFixed(1)})`,
      );
    }
  };

  for (const b of plan.buildings) {
    checkBoxClear(b.id, b.x, b.z, b.lotWidth, b.lotDepth, b.yawRad);
  }
  for (const pk of plan.parks) {
    checkBoxClear(pk.id, pk.x, pk.z, pk.width, pk.depth, pk.yawRad);
  }
});

test("Compound walls NEVER overlap each other, keep clean alleyways/street corridors, and ZERO secondary streets clip any building compound", () => {
  const plan = generateIslandCityPlan();
  const { buildings, secondaryStreets } = plan;
  let minWallGap = Infinity;
  let minSuperblockCorridorGap = Infinity;
  let corridorPairsChecked = 0;

  for (let i = 0; i < buildings.length; i++) {
    const a = buildings[i];
    for (let j = i + 1; j < buildings.length; j++) {
      const b = buildings[j];
      const approxDist = Math.hypot(a.x - b.x, a.z - b.z);
      if (approxDist > 110) continue;

      const wallGap = orientedCompoundWallGap(a, b);
      if (wallGap < minWallGap) minWallGap = wallGap;

      assert.ok(
        wallGap >= 2.2,
        `Compound walls too close or overlapping between ${a.id} & ${b.id}: ${wallGap.toFixed(2)}m`,
      );

      const bldgGap = orientedBuildingEdgeGap(a, b);
      assert.ok(
        bldgGap >= ALLEYWAY_GAP_MIN - 0.05,
        `Building gap too narrow between ${a.id} & ${b.id}: ${bldgGap.toFixed(2)}m`,
      );

      if (!a.isCurveInfill && !b.isCurveInfill && (a.blockCol !== b.blockCol || a.blockRow !== b.blockRow)) {
        corridorPairsChecked++;
        if (bldgGap < minSuperblockCorridorGap) minSuperblockCorridorGap = bldgGap;
        assert.ok(
          bldgGap >= FUTURE_ROAD_CORRIDOR_WIDTH - 0.5,
          `Super-block street corridor too narrow between ${a.id} & ${b.id}: ${bldgGap.toFixed(2)}m`,
        );
      }
    }
  }

  assert.ok(corridorPairsChecked > 150, "Expected many super-block pairs separated by paved street corridors");
  assert.ok(minWallGap >= 2.2);
  assert.ok(minSuperblockCorridorGap >= FUTURE_ROAD_CORRIDOR_WIDTH - 0.5);

  // Verify ZERO secondary neighborhood street segments clip inside ANY building compound wall!
  for (const seg of secondaryStreets) {
    const steps = Math.max(2, Math.ceil(seg.length / 8));
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const sx = seg.startX + (seg.endX - seg.startX) * f;
      const sz = seg.startZ + (seg.endZ - seg.startZ) * f;
      assert.equal(
        isInReservedExpansionZone(sx, sz, 0),
        false,
        `Secondary street ${seg.id} enters reserved expansion zone`,
      );
      for (const b of buildings) {
        const halfW = b.lotWidth * 0.5;
        const halfD = b.lotDepth * 0.5;
        const boundR = Math.hypot(halfW, halfD) + seg.width * 0.5;
        const dx = sx - b.x;
        const dz = sz - b.z;
        if (dx * dx + dz * dz >= boundR * boundR) continue;
        const ax = yawToWorldAxes(b.yawRad);
        const localX = dx * ax.xX + dz * ax.xZ;
        const localZ = dx * ax.zX + dz * ax.zZ;
        const clampX = Math.max(-halfW, Math.min(halfW, localX));
        const clampZ = Math.max(-halfD, Math.min(halfD, localZ));
        const dist = Math.hypot(localX - clampX, localZ - clampZ);
        assert.ok(
          dist >= seg.width * 0.5 - 0.3,
          `Secondary street ${seg.id} asphalt clips into ${b.id} compound wall (dist=${dist.toFixed(2)}m, halfW=${(seg.width * 0.5).toFixed(2)}m)`,
        );
      }
    }
  }
});

test("Detailed building builder generates reflective glass towers, 3D balconies with potted plants, and wind-physics hanging clothes within lean vertex budget", () => {
  const built = buildIslandBuildingsGeometry();
  assert.ok(built.buildingCount >= 360, `Expected >= 360 buildings, got ${built.buildingCount}`);
  assert.ok(built.glassTowerCount >= 12, `Expected >= 12 reflective glass towers, got ${built.glassTowerCount}`);
  assert.ok(built.balconyCount >= 400, `Expected >= 400 3D cantilevered balconies, got ${built.balconyCount}`);
  assert.ok(built.hangingGarmentCount >= 600, `Expected >= 600 wind-reactive hanging garments, got ${built.hangingGarmentCount}`);

  const totalVerts =
    built.buildingsGeo.attributes.position.count +
    built.buildingsGlassGeo.attributes.position.count +
    built.buildingsClothGeo.attributes.position.count +
    built.buildingsLeafGeo.attributes.position.count +
    built.buildingsFlowerGeo.attributes.position.count;
  assert.ok(totalVerts > 50000 && totalVerts < 2500000, `Unexpected vertex count: ${totalVerts}`);
  assert.ok(built.buildingsGlassGeo.attributes.position.count > 5000);
  assert.ok(built.buildingsClothGeo.attributes.position.count > 10000);
  assert.ok(built.buildingsLeafGeo.attributes.position.count > 1000);
  assert.ok(built.buildingsFlowerGeo.attributes.position.count > 500);

  built.buildingsGeo.dispose();
  built.buildingsGlassGeo.dispose();
  built.buildingsClothGeo.dispose();
  built.buildingsLeafGeo.dispose();
  built.buildingsFlowerGeo.dispose();
});
