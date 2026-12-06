import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  HERO_APARTMENT_BUILDING_ID,
  HERO_APARTMENT_FLOOR_NUMBER,
  HERO_APARTMENT_ROOM_SPEC,
  buildHeroApartmentRoomGeometries,
  getHeroApartmentWorldTransform,
} from "./heroApartmentRoomBuilder";
import { generateIslandBuildingLayout } from "../island/islandBuildingsMath";
import {
  DEFAULT_BILLBOARDS,
  SMART_BILLBOARD_IMAGE_PATH,
} from "../island/islandTextures";
import { computeRoadCameraPose } from "../roads/roadNetworkMath";
import { InfiniteSkySchema } from "../schema";

test("SMART Achiever's Educators banner exists in Remotion public/ and is assigned to EXACTLY 10 of 24 billboards", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const publicImgPath = path.resolve(
    testDir,
    "../../../public",
    SMART_BILLBOARD_IMAGE_PATH,
  );
  assert.equal(existsSync(publicImgPath), true, `Missing ${publicImgPath}`);
  assert.ok(statSync(publicImgPath).size > 500_000, "Banner PNG should be full resolution");

  assert.equal(DEFAULT_BILLBOARDS.length, 24);
  const smartSlots = DEFAULT_BILLBOARDS.filter(
    (b) => b.imageSrc === SMART_BILLBOARD_IMAGE_PATH,
  );
  assert.equal(smartSlots.length, 10, "Exactly 10 of 24 billboards must carry the SMART banner");

  // Confirm Zod schema preserves imageSrc on every single SMART slot
  const parsed = InfiniteSkySchema.shape.billboards.parse(DEFAULT_BILLBOARDS);
  const parsedSmart = parsed.filter((b) => b.imageSrc === SMART_BILLBOARD_IMAGE_PATH);
  assert.equal(parsedSmart.length, 10);
});

test("Hero 6th-floor apartment building BLDG-324 exists and window cutout sits strictly inside its shaft facade", () => {
  assert.equal(HERO_APARTMENT_FLOOR_NUMBER, 6);
  const layout = generateIslandBuildingLayout();
  const bldg = layout.find((b) => b.id === HERO_APARTMENT_BUILDING_ID);
  assert.ok(bldg, `Building ${HERO_APARTMENT_BUILDING_ID} must exist in layout`);
  assert.equal(bldg.archetype, "uptown_residence");
  assert.ok(bldg.height >= 28, `Expected tall apartment building, got height=${bldg.height}`);

  const baseH = Math.min(4.8, bldg.height * 0.15);
  const shaftW = bldg.width * 0.92;
  const shaftH = (bldg.height - baseH) * 0.70;
  const cut = HERO_APARTMENT_ROOM_SPEC.windowCutout;

  assert.ok(cut.uMin > -shaftW * 0.5 + 1.0, "Window cutout left edge must stay well inside shaft");
  assert.ok(cut.uMax < shaftW * 0.5 - 1.0, "Window cutout right edge must stay well inside shaft");
  assert.ok(cut.yMin > baseH + 10.0, "Floor 6 window sill must sit on 6th floor above base");
  assert.ok(cut.yMax < baseH + shaftH - 1.0, "Floor 6 window top must stay below shaft roofline");
});

test("buildHeroApartmentRoomGeometries constructs complete furnished 3D 6th-floor room with finite vertices", () => {
  const tr = getHeroApartmentWorldTransform();
  assert.equal(tr.building.id, HERO_APARTMENT_BUILDING_ID);

  const built = buildHeroApartmentRoomGeometries();
  assert.ok(built.furnitureItemCount >= 14, `Expected >= 14 detailed furniture & architectural pieces, got ${built.furnitureItemCount}`);

  const geos = [
    ["roomShellAndFurnitureGeo", built.roomShellAndFurnitureGeo],
    ["wallpaperWallsGeo", built.wallpaperWallsGeo],
    ["hardwoodFloorGeo", built.hardwoodFloorGeo],
    ["artAndRugGeo", built.artAndRugGeo],
    ["windowGlassGeo", built.windowGlassGeo],
    ["curtainsGeo", built.curtainsGeo],
  ] as const;

  for (const [name, geo] of geos) {
    const pos = geo.getAttribute("position");
    assert.ok(pos && pos.count >= 6, `${name} must have geometry vertices`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)), `${name} finite X`);
      assert.ok(Number.isFinite(pos.getY(i)), `${name} finite Y`);
      assert.ok(Number.isFinite(pos.getZ(i)), `${name} finite Z`);
    }
    geo.dispose();
  }
});

test("New 6th-floor apartment & SMART billboard camera presets produce smooth, finite poses", () => {
  const views = [
    "apartment_window_room",
    "apartment_interior_view",
    "smart_billboard",
  ] as const;

  for (const view of views) {
    for (const t of [0, 3.0, 5.0, 9.5]) {
      const pose = computeRoadCameraPose(view, t, 10, true);
      for (let i = 0; i < 3; i++) {
        assert.ok(Number.isFinite(pose.position[i]), `${view} finite pos[${i}]`);
        assert.ok(Number.isFinite(pose.lookAt[i]), `${view} finite lookAt[${i}]`);
      }
      assert.ok(pose.position[1] > 4.0, `${view} camera stays above ground`);
      assert.ok(pose.fov >= 35 && pose.fov <= 70, `${view} sensible FOV`);
    }
  }

  // Verify apartment_window_room starts outside the 6th-floor window and glides straight inside
  const tr = getHeroApartmentWorldTransform();
  const startPose = computeRoadCameraPose("apartment_window_room", 0, 10, true);
  const endPose = computeRoadCameraPose("apartment_window_room", 10, 10, true);
  const dotOut = (p: [number, number, number]) =>
    (p[0] - tr.originX) * tr.forwardOut[0] + (p[2] - tr.originZ) * tr.forwardOut[2];
  assert.ok(dotOut(startPose.position) > HERO_APARTMENT_ROOM_SPEC.frontOuterLocalZ + 3.0, "Starts outside 6th-floor facade");
  assert.ok(dotOut(endPose.position) < HERO_APARTMENT_ROOM_SPEC.frontInnerLocalZ - 0.5, "Glides cleanly inside the 6th-floor room");
});
