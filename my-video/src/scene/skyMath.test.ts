import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CLOUD_IMPACTS,
  buildDemoImpactEvents,
  computeCameraPose,
  computeEffectiveCloudCoverage,
  computeMoonDirection,
  computeSunDirection,
  evaluateCloudImpacts,
} from "./skyMath";

test("computeSunDirection returns normalized vector pointing into -Z sky", () => {
  const [x, y, z] = computeSunDirection(24, 0);
  const length = Math.hypot(x, y, z);
  assert.ok(Math.abs(length - 1) < 1e-6);
  assert.ok(y > 0.35 && y < 0.45);
  assert.ok(z < 0);
  assert.ok(Math.abs(x) < 1e-6);
});

test("computeSunDirection responds accurately to positive azimuth", () => {
  const [x, y, z] = computeSunDirection(30, 45);
  assert.ok(x > 0);
  assert.ok(y > 0);
  assert.ok(z < 0);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-6);
});

test("computeMoonDirection returns normalized unit vector in upper hemisphere", () => {
  const [x, y, z] = computeMoonDirection(26, 18);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-6);
  assert.ok(x > 0 && y > 0.4 && z < 0);
});

test("computeEffectiveCloudCoverage keeps night skies noticeably less cloudy than day", () => {
  assert.equal(computeEffectiveCloudCoverage(0.5, "day"), 0.5);
  const nightFromHalf = computeEffectiveCloudCoverage(0.5, "night");
  assert.ok(nightFromHalf > 0.10 && nightFromHalf <= 0.19, `expected sparser night clouds, got ${nightFromHalf}`);
  assert.ok(computeEffectiveCloudCoverage(0.95, "night") <= 0.19);
  assert.equal(computeEffectiveCloudCoverage(0, "night"), 0);
});

test("computeCameraPose stays above white plane and moves smoothly without jumps", () => {
  const durationSec = 10;
  const fps = 30;
  let prev = computeCameraPose(0, durationSec, true);
  assert.ok(prev.position[1] > 1.0);

  for (let f = 1; f <= durationSec * fps; f++) {
    const curr = computeCameraPose(f / fps, durationSec, true);
    assert.ok(curr.position[1] > 1.0, "camera must stay above floor y=0");
    const stepDist = Math.hypot(
      curr.position[0] - prev.position[0],
      curr.position[1] - prev.position[1],
      curr.position[2] - prev.position[2],
    );
    assert.ok(stepDist < 0.3, `camera step too abrupt at frame ${f}: ${stepDist}`);
    prev = curr;
  }
});

test("evaluateCloudImpacts always returns MAX_CLOUD_IMPACTS entries with proper lifecycle", () => {
  const events = buildDemoImpactEvents();

  const before = evaluateCloudImpacts(events, 0.1);
  assert.equal(before.length, MAX_CLOUD_IMPACTS);
  assert.equal(before[0].strength, 0);
  assert.equal(before[0].radius, 0);

  const active = evaluateCloudImpacts(events, 2.0);
  assert.ok(active[0].strength > 0.8);
  assert.ok(active[0].radius > 80);
  assert.notEqual(active[0].x, active[0].prevX, "moving impact should carve wake trail");

  const after = evaluateCloudImpacts(events, 12.0);
  assert.equal(after[0].strength, 0);
  assert.equal(after[1].strength, 0);
});
