import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CITY_PLAZA_FOOTPATH_Y,
  evaluateCityCharactersFrame,
  getCityPlazaAnchor,
} from "./cityCharactersPlacement";
import {
  HERO_APARTMENT_ROOM_SPEC,
  getHeroApartmentWorldTransform,
} from "../apartment/heroApartmentRoomBuilder";
import { computeRoadCameraPose } from "../roads/roadNetworkMath";

test("Winking Ember shirt graphic PNG exists in Remotion public/assets/", () => {
  const assetPath = path.resolve(process.cwd(), "my-video/public/assets/ember-wink-3d.png");
  assert.ok(fs.existsSync(assetPath), `Missing ${assetPath}`);
  assert.ok(fs.statSync(assetPath).size > 50_000, "Shirt decal PNG should be non-empty");
});

test("City plaza mode grounds all 4 characters cleanly on AV-01 footpath with non-overlapping spacing", () => {
  const anchor = getCityPlazaAnchor();
  assert.equal(anchor.origin[1], CITY_PLAZA_FOOTPATH_Y);

  for (const t of [0, 2.5, 4.0, 7.8, 9.9]) {
    const frame = evaluateCityCharactersFrame("city_plaza", t);
    assert.equal(frame.mode, "city_plaza");
    assert.equal(frame.man.position[1], CITY_PLAZA_FOOTPATH_Y);
    assert.equal(frame.man.footwear, "trainers");

    // Ensure all 4 characters are finite & well-separated from each other
    const pts = [
      frame.man.position,
      [frame.ember.state.position.x, frame.ember.state.position.y, frame.ember.state.position.z],
      [frame.lumi.state.position.x, frame.lumi.state.position.y, frame.lumi.state.position.z],
      [frame.villain.state.position.x, frame.villain.state.position.y, frame.villain.state.position.z],
    ];
    for (const p of pts) {
      for (const c of p) {
        assert.ok(Number.isFinite(c), `Non-finite character coordinate at t=${t}`);
      }
    }
    const distManEmber = Math.hypot(pts[0][0] - pts[1][0], pts[0][2] - pts[1][2]);
    const distManLumi = Math.hypot(pts[0][0] - pts[2][0], pts[0][2] - pts[2][2]);
    const distManVillain = Math.hypot(pts[0][0] - pts[3][0], pts[0][2] - pts[3][2]);
    assert.ok(distManEmber > 0.9, `Man & Ember too close: ${distManEmber}`);
    assert.ok(distManLumi > 0.9, `Man & Lumi too close: ${distManLumi}`);
    assert.ok(distManVillain > 2.0, `Man & Villain too close: ${distManVillain}`);
    assert.ok(
      Math.abs(frame.ember.state.breath) <= 0.06,
      `Ember breath must stay subtle (<=0.06), got ${frame.ember.state.breath}`,
    );
    assert.ok(
      Math.abs(frame.lumi.state.breath) <= 0.06,
      `Lumi breath must stay subtle (<=0.06), got ${frame.lumi.state.breath}`,
    );
    assert.ok(
      Math.abs(frame.villain.state.breath) <= 0.06,
      `Villain breath must stay subtle (<=0.06), got ${frame.villain.state.breath}`,
    );
  }
});

test("Apartment mode places Man, Ember & Lumi inside 6th-floor room and Villain outside window", () => {
  const tr = getHeroApartmentWorldTransform();
  const frame = evaluateCityCharactersFrame("apartment", 4.0);
  assert.equal(frame.man.position[1], HERO_APARTMENT_ROOM_SPEC.floorY);
  assert.equal(frame.man.footwear, "socks");

  const localZOf = (w: [number, number, number]) => {
    const dx = w[0] - tr.originX;
    const dz = w[2] - tr.originZ;
    return dx * tr.forwardOut[0] + dz * tr.forwardOut[2];
  };

  const manZ = localZOf(frame.man.position);
  const emberZ = localZOf([
    frame.ember.state.position.x,
    frame.ember.state.position.y,
    frame.ember.state.position.z,
  ]);
  const lumiZ = localZOf([
    frame.lumi.state.position.x,
    frame.lumi.state.position.y,
    frame.lumi.state.position.z,
  ]);
  const villainZ = localZOf([
    frame.villain.state.position.x,
    frame.villain.state.position.y,
    frame.villain.state.position.z,
  ]);

  assert.ok(
    manZ > HERO_APARTMENT_ROOM_SPEC.backWallLocalZ + 1.0 &&
      manZ < HERO_APARTMENT_ROOM_SPEC.frontInnerLocalZ - 1.0,
    "Man must stand comfortably inside the 6th-floor room",
  );
  assert.ok(
    emberZ < HERO_APARTMENT_ROOM_SPEC.frontInnerLocalZ &&
      lumiZ < HERO_APARTMENT_ROOM_SPEC.frontInnerLocalZ,
    "Ember & Lumi must float inside the 6th-floor room",
  );
  assert.ok(
    villainZ > HERO_APARTMENT_ROOM_SPEC.frontOuterLocalZ + 1.0,
    "Villain must hover outside the 6th-floor panoramic window peering in",
  );
});

test("New character camera presets produce smooth finite poses", () => {
  for (const view of ["characters_city_plaza", "characters_apartment"] as const) {
    for (const t of [0, 5, 10]) {
      const pose = computeRoadCameraPose(view, t, 10, true);
      for (const v of [...pose.position, ...pose.lookAt, pose.fov]) {
        assert.ok(Number.isFinite(v), `Non-finite camera value for ${view} at t=${t}`);
      }
    }
  }
});
