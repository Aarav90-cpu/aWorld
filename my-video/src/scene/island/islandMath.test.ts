import test from "node:test";
import assert from "node:assert/strict";
import {
  ISLAND_BILLBOARD_SPECS,
  MAX_WATER_IMPACTS,
  computeTrafficSignalState,
  computeWorstRoadCoastSdf,
  evaluateWaterImpacts,
  generateBeachPalmPlacements,
  generateMountainForestPlacements,
  islandCoastSdf,
  islandGroundHeightAt,
} from "./islandMath";
import { DEFAULT_BILLBOARDS, SMART_BILLBOARD_IMAGE_PATH } from "./islandTextures";
import { InfiniteSkySchema } from "../schema";
import {
  ROAD_ROUTES,
  carvedMountainHeightAt,
  sampleRoadFrames,
} from "../roads/roadNetworkMath";

test("Island Coastline encloses 100% of all planned roads & nodes safely inland", () => {
  const { worstSdf, worstId } = computeWorstRoadCoastSdf();
  assert.ok(
    worstSdf < -55,
    `Expected every road & node to be >= 55m inland from ocean shoreline, but ${worstId} had sdf=${worstSdf.toFixed(1)}m`,
  );
});

test("Island includes flat coastal expansion plateaus for future Airport (SW) and Football Stadium (SE)", () => {
  // Future SW Airport coastal plateau
  const airportSdf = islandCoastSdf(-980, 140);
  assert.ok(airportSdf < -90, `Airport expansion plateau should be deep inland (got ${airportSdf.toFixed(1)}m)`);
  assert.equal(islandGroundHeightAt(-980, 140), 0.0, "Airport plateau should be strictly flat at y=0");

  // Future SE Football Stadium coastal peninsula
  const stadiumSdf = islandCoastSdf(990, 120);
  assert.ok(stadiumSdf < -90, `Stadium expansion zone should be deep inland (got ${stadiumSdf.toFixed(1)}m)`);
  assert.equal(islandGroundHeightAt(990, 120), 0.0, "Stadium expansion zone should be strictly flat at y=0");

  // Far offshore coordinates must be open ocean
  assert.ok(islandCoastSdf(0, 1100) > 200, "Far south should be open ocean");
  assert.ok(islandCoastSdf(1850, -355) > 200, "Far east should be open ocean");
  assert.ok(islandCoastSdf(-1850, -355) > 200, "Far west should be open ocean");
  assert.ok(islandGroundHeightAt(0, 1100) < -5, "Far open ocean seabed should be deep below sea level");
});

test("evaluateWaterImpacts returns MAX_WATER_IMPACTS entries with physically expanding waves", () => {
  const events = [
    {
      x: -210,
      z: 620,
      startSec: 0.5,
      durationSec: 5.0,
      maxRadius: 95,
      strength: 1.6,
    },
  ];

  const before = evaluateWaterImpacts(events, 0.2);
  assert.equal(before.length, MAX_WATER_IMPACTS);
  assert.equal(before[0].strength, 0);

  const mid = evaluateWaterImpacts(events, 2.0);
  assert.ok(mid[0].strength > 0.3, "Active water impact should have positive wave strength");
  assert.ok(mid[0].radius > 15 && mid[0].radius < 95, "Wave ring should expand smoothly");

  const later = evaluateWaterImpacts(events, 4.0);
  assert.ok(later[0].radius > mid[0].radius, "Wave ring must expand outward over time");
  assert.ok(later[0].strength < mid[0].strength, "Wave energy must attenuate over time");

  const after = evaluateWaterImpacts(events, 6.2);
  assert.equal(after[0].strength, 0, "Expired impact should settle cleanly to zero");
});

test("generateBeachPalmPlacements plants coastal coconut palms strictly on dry beach sand", () => {
  const palms = generateBeachPalmPlacements();
  assert.ok(palms.length >= 90, `Expected lush coastal palm groves (>= 90 palms), got ${palms.length}`);
  for (const p of palms) {
    const sdf = islandCoastSdf(p.x, p.z);
    assert.ok(
      sdf <= -11.0 && sdf >= -72.0,
      `Beach palm at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) has out-of-band sdf=${sdf.toFixed(1)}`,
    );
    assert.ok(p.height >= 8.0 && p.height <= 15.0);
  }
});

test("computeTrafficSignalState cycles cleanly across green -> amber -> red with orthogonal offset", () => {
  const sGreen = computeTrafficSignalState(2.0, 0);
  assert.equal(sGreen.phase, "green");
  assert.equal(sGreen.greenIntensity, 1.0);

  const sAmber = computeTrafficSignalState(6.2, 0);
  assert.equal(sAmber.phase, "amber");
  assert.equal(sAmber.amberIntensity, 1.0);

  const sRed = computeTrafficSignalState(9.0, 0);
  assert.equal(sRed.phase, "red");
  assert.equal(sRed.redIntensity, 1.0);

  // Orthogonal direction (+7s) must be RED while primary is GREEN!
  const ortho = computeTrafficSignalState(2.0, 7.0);
  assert.equal(ortho.phase, "red");
});

test("Island billboard catalog provides >= 20 billboards (24) with exactly 10 displaying the attached SMART photo", () => {
  assert.ok(
    ISLAND_BILLBOARD_SPECS.length >= 20,
    `Expected >= 20 billboards, got ${ISLAND_BILLBOARD_SPECS.length}`,
  );
  assert.equal(
    DEFAULT_BILLBOARDS.length,
    ISLAND_BILLBOARD_SPECS.length,
    "DEFAULT_BILLBOARDS count must match ISLAND_BILLBOARD_SPECS count",
  );

  const ids = new Set(ISLAND_BILLBOARD_SPECS.map((s) => s.id));
  assert.equal(ids.size, ISLAND_BILLBOARD_SPECS.length, "All billboard IDs must be unique");

  const smartPhotoBillboards = DEFAULT_BILLBOARDS.filter(
    (b) => b.imageSrc === SMART_BILLBOARD_IMAGE_PATH,
  );
  assert.equal(
    smartPhotoBillboards.length,
    10,
    `Expected exactly 10 billboards displaying SMART photo, got ${smartPhotoBillboards.length}`,
  );

  // Verify Zod schema preserves imageSrc on all 10 SMART photo billboards
  const parsedBillboards = InfiniteSkySchema.shape.billboards.parse(DEFAULT_BILLBOARDS);
  const parsedSmartCount = parsedBillboards.filter(
    (b) => b.imageSrc === SMART_BILLBOARD_IMAGE_PATH,
  ).length;
  assert.equal(
    parsedSmartCount,
    10,
    `Zod BillboardConfigSchema stripped imageSrc (got ${parsedSmartCount}/10)`,
  );
});

test("generateMountainForestPlacements populates mountain peaks with wind-swaying trees strictly clear of all roads & tunnels", () => {
  const { trees, boulders } = generateMountainForestPlacements();
  assert.ok(trees.length >= 150, `Expected >= 150 mountain trees, got ${trees.length}`);
  assert.ok(boulders.length >= 20, `Expected >= 20 mountain boulders, got ${boulders.length}`);

  const speciesSet = new Set(trees.map((t) => t.species));
  assert.ok(speciesSet.has("broadleaf"), "Mountain forest must include broadleaf trees");
  assert.ok(speciesSet.has("pine"), "Mountain forest must include alpine pines");
  assert.ok(speciesSet.has("flowering_alpine"), "Mountain forest must include flowering alpine trees");

  const roadSamples: { x: number; z: number; halfW: number; id: string }[] = [];
  for (const route of ROAD_ROUTES) {
    for (const f of sampleRoadFrames(route)) {
      roadSamples.push({ x: f.pos.x, z: f.pos.z, halfW: route.width * 0.5, id: route.id });
    }
  }

  for (const t of trees) {
    const h = carvedMountainHeightAt(t.x, t.z);
    assert.ok(
      h >= 2.2,
      `Mountain tree at (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) is not on elevated mountain terrain (h=${h.toFixed(2)})`,
    );
    assert.ok(Math.abs(t.y - h) < 0.05, "Mountain tree y must match carved mountain elevation");
    for (const r of roadSamples) {
      const dist = Math.hypot(t.x - r.x, t.z - r.z);
      assert.ok(
        dist >= r.halfW + 5.5,
        `Mountain tree at (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) clips road ${r.id} (dist=${dist.toFixed(1)}m)`,
      );
    }
  }
});

