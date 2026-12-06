import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MOUNTAIN_TUNNELS,
  ROAD_NODES,
  ROAD_ROUTES,
  carvedMountainHeightAt,
  computePlantedMedianSpans,
  computeRoadCameraPose,
  computeRouteStats,
  evaluateAllTunnelPortals,
  getRoadNode,
  mountainHeightAt,
  sampleFrameAtT,
  sampleRoadFrames,
  underpassTrenchSignedDist,
} from "./roadNetworkMath";
import type { RoadCameraView } from "./roadTypes";

function segmentDist2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { dist: number; t1: number; t2: number } {
  // Check exact intersection first
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  const qpx = cx - ax;
  const qpz = cz - az;

  if (Math.abs(denom) > 1e-6) {
    const t = (qpx * sZ - qpz * sX) / denom;
    const u = (qpx * rZ - qpz * rX) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return { dist: 0, t1: t, t2: u };
    }
  }

  // Otherwise check endpoint-to-segment distances
  const ptToSeg = (px: number, pz: number, x1: number, z1: number, x2: number, z2: number) => {
    const vx = x2 - x1;
    const vz = z2 - z1;
    const l2 = vx * vx + vz * vz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / l2)) : 0;
    return { dist: Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t)), t };
  };

  const c1 = ptToSeg(ax, az, cx, cz, dx, dz);
  const c2 = ptToSeg(bx, bz, cx, cz, dx, dz);
  const c3 = ptToSeg(cx, cz, ax, az, bx, bz);
  const c4 = ptToSeg(dx, dz, ax, az, bx, bz);

  let best = { dist: c1.dist, t1: 0, t2: c1.t };
  if (c2.dist < best.dist) best = { dist: c2.dist, t1: 1, t2: c2.t };
  if (c3.dist < best.dist) best = { dist: c3.dist, t1: c3.t, t2: 0 };
  if (c4.dist < best.dist) best = { dist: c4.dist, t1: c4.t, t2: 1 };
  return best;
}

describe("Planned Continuous Road Network Topology & Physics", () => {
  it("forms ONE single 100% connected graph with ZERO dead ends", () => {
    const adjacency = new Map<string, string[]>();
    for (const node of ROAD_NODES) {
      adjacency.set(node.id, []);
    }

    // Add edges for every route plus internal viaduct connections along EX-02 (H1-H_VIA_S-H_VIA_N-H2)
    for (const route of ROAD_ROUTES) {
      assert.ok(adjacency.has(route.fromNode), `Missing fromNode ${route.fromNode}`);
      assert.ok(adjacency.has(route.toNode), `Missing toNode ${route.toNode}`);
      adjacency.get(route.fromNode)!.push(route.toNode);
      adjacency.get(route.toNode)!.push(route.fromNode);
    }
    // EX-02 elevated viaduct passes directly through H_VIA_SW, H_VIA_S, and H_VIA_N
    const viaEdges: [string, string][] = [
      ["H1", "H_VIA_SW"],
      ["H_VIA_SW", "H_VIA_S"],
      ["H_VIA_S", "H_VIA_N"],
      ["H_VIA_N", "H2"],
    ];
    for (const [u, v] of viaEdges) {
      adjacency.get(u)!.push(v);
      adjacency.get(v)!.push(u);
    }

    // Verify ZERO dead ends: every node must have degree >= 2!
    for (const node of ROAD_NODES) {
      const deg = adjacency.get(node.id)!.length;
      assert.ok(deg >= 2, `Node ${node.id} (${node.name}) is a dead end (degree=${deg})`);
    }

    // BFS from X1 must reach 100% of all nodes
    const visited = new Set<string>(["X1"]);
    const queue = ["X1"];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of adjacency.get(cur) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    assert.equal(
      visited.size,
      ROAD_NODES.length,
      `Graph is disconnected! Reached ${visited.size}/${ROAD_NODES.length} nodes`,
    );
  });

  it("ensures all 4 Statue Crossroads have EXACTLY 4 connected roads and sculpted center statues", () => {
    const crossroads = ROAD_NODES.filter((n) => n.kind === "crossroads4");
    assert.equal(crossroads.length, 4, "Expected 4 planned 4-way Statue Crossroads");

    for (const xNode of crossroads) {
      const connected = ROAD_ROUTES.filter(
        (r) => r.fromNode === xNode.id || r.toNode === xNode.id,
      );
      assert.equal(
        connected.length,
        4,
        `Crossroads ${xNode.id} (${xNode.name}) must have exact degree 4, found ${connected.length} (${connected.map((c) => c.id).join(", ")})`,
      );
      assert.ok(xNode.islandRadius >= 7.0, `Crossroads ${xNode.id} needs spacious statue island`);
      assert.ok(xNode.statueStyle, `Crossroads ${xNode.id} must define a center statueStyle`);
    }
  });

  it("snaps every route's start and end coordinates accurately to its planned nodes", () => {
    for (const route of ROAD_ROUTES) {
      const frames = sampleRoadFrames(route);
      const from = getRoadNode(route.fromNode);
      const to = getRoadNode(route.toNode);

      const startDist = Math.hypot(
        frames[0].pos.x - from.x,
        frames[0].pos.z - from.z,
      );
      const endDist = Math.hypot(
        frames[frames.length - 1].pos.x - to.x,
        frames[frames.length - 1].pos.z - to.z,
      );

      assert.ok(
        startDist < 0.5,
        `Route ${route.id} start misses node ${from.id} by ${startDist.toFixed(2)}m`,
      );
      assert.ok(
        endDist < 0.5,
        `Route ${route.id} end misses node ${to.id} by ${endDist.toFixed(2)}m`,
      );
    }
  });

  it("guarantees ZERO unintended road-to-road phasing (every non-incident XZ crossing has >= 6.0m vertical clearance)", () => {
    const sampled = ROAD_ROUTES.map((route) => ({
      route,
      frames: sampleRoadFrames(route),
    }));

    const sharesEndpointOrViaduct = (a: (typeof ROAD_ROUTES)[number], b: (typeof ROAD_ROUTES)[number]) => {
      const aNodes = new Set([a.fromNode, a.toNode]);
      if (a.id === "EX-02") {
        aNodes.add("H_VIA_S");
        aNodes.add("H_VIA_SW");
        aNodes.add("H_VIA_N");
      }
      const bNodes = new Set([b.fromNode, b.toNode]);
      if (b.id === "EX-02") {
        bNodes.add("H_VIA_S");
        bNodes.add("H_VIA_SW");
        bNodes.add("H_VIA_N");
      }
      for (const n of aNodes) {
        if (bNodes.has(n)) return true;
      }
      return false;
    };

    for (let i = 0; i < sampled.length; i++) {
      for (let j = i + 1; j < sampled.length; j++) {
        const A = sampled[i];
        const B = sampled[j];
        if (sharesEndpointOrViaduct(A.route, B.route)) continue;

        // Sample coarsely every 4 frames for fast exact segment crossing check
        const stepA = Math.max(1, Math.floor(A.frames.length / 40));
        const stepB = Math.max(1, Math.floor(B.frames.length / 40));

        for (let ia = 0; ia < A.frames.length - stepA; ia += stepA) {
          const a0 = A.frames[ia].pos;
          const a1 = A.frames[Math.min(ia + stepA, A.frames.length - 1)].pos;
          for (let ib = 0; ib < B.frames.length - stepB; ib += stepB) {
            const b0 = B.frames[ib].pos;
            const b1 = B.frames[Math.min(ib + stepB, B.frames.length - 1)].pos;

            const hit = segmentDist2D(a0.x, a0.z, a1.x, a1.z, b0.x, b0.z, b1.x, b1.z);
            if (hit.dist < 1.0) {
              const yA = a0.y + (a1.y - a0.y) * hit.t1;
              const yB = b0.y + (b1.y - b0.y) * hit.t2;
              const clearance = Math.abs(yA - yB);
              assert.ok(
                clearance >= 6.0,
                `Unintended road phasing between ${A.route.id} (y=${yA.toFixed(1)}) and ${B.route.id} (y=${yB.toFixed(1)}) — clearance=${clearance.toFixed(1)}m < 6.0m`,
              );
            }
          }
        }
      }
    }
  });

  it("carves mountain terrain strictly beneath surface mountain roads (ZERO mountain clipping) while keeping real overburden above brick tunnels", () => {
    // 1. Surface mountain highway MT-02 must ALWAYS sit strictly above carvedMountainHeightAt across full width
    const mtSummit = ROAD_ROUTES.find((r) => r.id === "MT-02")!;
    const frames = sampleRoadFrames(mtSummit);
    let peakY = 0;
    for (const f of frames) {
      if (f.pos.y > peakY) peakY = f.pos.y;
      const halfW = mtSummit.width * 0.5;
      for (const lat of [-halfW, 0, halfW]) {
        const px = f.pos.x + f.right.x * lat;
        const pz = f.pos.z + f.right.z * lat;
        const terrainY = carvedMountainHeightAt(px, pz);
        assert.ok(
          terrainY <= f.pos.y - 0.15,
          `Mountain terrain (${terrainY.toFixed(2)}m) clips through MT-02 (${f.pos.y.toFixed(2)}m) at (${px.toFixed(0)}, ${pz.toFixed(0)})`,
        );
      }
    }
    assert.ok(peakY > 36, `MT-02 should climb high over Serpentine Summit, got ${peakY.toFixed(1)}m`);

    // 2. EVERY brick mountain tunnel must be a grand 4-lane highway bore (>=22m wide, >=11m tall)
    //    with clean clearance for both raised footpaths AND >= 20m solid mountain overburden!
    const portals = evaluateAllTunnelPortals();
    assert.equal(portals.length, MOUNTAIN_TUNNELS.length * 2);
    for (const tun of MOUNTAIN_TUNNELS) {
      const route = ROAD_ROUTES.find((r) => r.id === tun.routeId)!;
      assert.equal(route.lanes, 4, `Tunnel route ${route.id} must be a 4-lane highway`);
      assert.equal(route.style, "tunnel4", `Tunnel route ${route.id} must use tunnel4 style`);
      assert.ok(tun.innerHalfWidth >= 11.0, `Tunnel ${tun.id} must be wide (>=22m bore)`);
      assert.ok(tun.archHeight >= 11.0, `Tunnel ${tun.id} must be tall (>=11m arch)`);
      assert.ok(
        tun.innerHalfWidth - route.width * 0.5 >= 2.4,
        `Tunnel ${tun.id} must have >=2.4m footpath clearance on each side without road phasing`,
      );
      const tFrames = sampleRoadFrames(route);
      const mid = sampleFrameAtT(tFrames, (tun.startT + tun.endT) * 0.5);
      const overburden = mountainHeightAt(mid.pos.x, mid.pos.z) - mid.pos.y;
      assert.ok(
        overburden >= 20,
        `Tunnel ${tun.id} needs solid mountain overhead (>=20m), got ${overburden.toFixed(1)}m`,
      );
    }
  });

  it("generates planted green median dividers with U-turn openings, lightpoles, underpass trench, and safe cameras", () => {
    const crescent = ROAD_ROUTES.find((r) => r.id === "AV-01")!;
    const cFrames = sampleRoadFrames(crescent);
    const { spans, uTurnOpenings } = computePlantedMedianSpans(crescent, cFrames);
    assert.ok(spans.length >= 2, `AV-01 should have >=2 planted median islands, got ${spans.length}`);
    assert.ok(uTurnOpenings >= 1, `AV-01 should have >=1 dedicated U-turn opening, got ${uTurnOpenings}`);

    const stats = computeRouteStats(crescent);
    assert.ok(stats.lightpoleCount >= 10, `AV-01 should spawn street lightpoles, got ${stats.lightpoleCount}`);
    assert.ok(stats.speedbreakerCount >= 4, `AV-01 should include speedbreakers`);

    // Underpass trench centered right below Crescent Ave crossing
    assert.ok(underpassTrenchSignedDist(-85, -115) < -3.0);
    assert.ok(underpassTrenchSignedDist(200, 200) > 100);

    // Every exterior camera trajectory stays safely above ground & mountains
    const views: RoadCameraView[] = [
      "aerial_sweep",
      "flyover_hero",
      "mountain_pass",
      "expressway_drive",
      "overview_map",
    ];
    for (const view of views) {
      for (const t of [0, 2, 5, 8, 11]) {
        const pose = computeRoadCameraPose(view, t, 12, true);
        const ground = carvedMountainHeightAt(pose.position[0], pose.position[2]);
        assert.ok(
          pose.position[1] > ground + 2.5,
          `Camera view=${view} t=${t} clips terrain (y=${pose.position[1]}, terrain=${ground})`,
        );
      }
    }

    // Tunnel interior drive camera stays strictly inside tunnel clearance (y between 2.2m and 5.2m)
    for (const t of [0, 3, 6, 9, 11]) {
      const pose = computeRoadCameraPose("tunnel_drive", t, 12, true);
      assert.ok(
        pose.position[1] >= 2.2 && pose.position[1] <= 5.2,
        `tunnel_drive camera height out of tunnel clearance: y=${pose.position[1]}`,
      );
    }
  });

  it("opens viaduct and ramp concrete parapets and applies smooth zero-to-full-width gore tapers", () => {
    const ex02 = ROAD_ROUTES.find((r) => r.id === "EX-02")!;
    const fl01 = ROAD_ROUTES.find((r) => r.id === "FL-01")!;
    const exit1 = ROAD_ROUTES.find((r) => r.id === "EX-EXIT-1")!;
    const exit2 = ROAD_ROUTES.find((r) => r.id === "EX-EXIT-2")!;

    assert.ok((ex02.parapetOpenings?.length ?? 0) >= 3, "EX-02 must open parapets for all 3 elevated gores");
    assert.ok((fl01.parapetOpenings?.length ?? 0) >= 1, "FL-01 must open inner parapet along EX-02 merge");
    assert.ok((exit1.parapetOpenings?.length ?? 0) >= 1, "EX-EXIT-1 must open inner parapet along EX-02 diverge");
    assert.ok((exit2.parapetOpenings?.length ?? 0) >= 1, "EX-EXIT-2 must open inner parapet along EX-02 diverge");

    assert.equal(exit1.taperStart?.anchorSide, "right");
    assert.ok((exit1.taperStart?.lengthMeters ?? 0) >= 50);
    assert.equal(exit2.taperStart?.anchorSide, "left");
    assert.ok((exit2.taperStart?.lengthMeters ?? 0) >= 50);
    assert.equal(fl01.taperEnd?.anchorSide, "left");
    assert.ok((fl01.taperEnd?.lengthMeters ?? 0) >= 50);

    // Verify all flat avenues share uniform flush y=0.16 groundOffsetY (zero floating step at roundabouts!)
    for (const av of ROAD_ROUTES.filter((r) => r.style === "arterial4")) {
      assert.equal(av.groundOffsetY, 0.16, `Avenue ${av.id} must sit strictly flush at y=0.16`);
    }

    // Verify each gore node's z falls strictly inside EX-02's corresponding parapet opening
    const checkGoreOpen = (nodeId: string, expectedSide: "left" | "right") => {
      const node = getRoadNode(nodeId);
      const hit = ex02.parapetOpenings!.some(
        (op) => op.side === expectedSide && node.z >= op.zMin && node.z <= op.zMax,
      );
      assert.ok(hit, `EX-02 missing ${expectedSide} parapet opening covering ${nodeId} (z=${node.z})`);
    };
    checkGoreOpen("H_VIA_S", "right");
    checkGoreOpen("H_VIA_SW", "left");
    checkGoreOpen("H_VIA_N", "left");
  });

  it("forms a continuous 360-degree Outer Coastal Perimeter Ring Road connected to the Expressway at all 4 cardinal hubs", () => {
    const ringIds = ["CR-01", "CR-02", "CR-03", "CR-04", "CR-05", "CR-06"];
    const linkIds = ["CR-CON-S", "CR-CON-W", "CR-CON-N", "CR-CON-E"];

    for (const id of ringIds) {
      const r = ROAD_ROUTES.find((route) => route.id === id);
      assert.ok(r, `Missing outer coastal ring road arc ${id}`);
      assert.equal(r.category, "Coastal Ring Road");
      assert.equal(r.lanes, 4);
    }

    for (const id of linkIds) {
      const r = ROAD_ROUTES.find((route) => route.id === id);
      assert.ok(r, `Missing coastal-to-expressway connector ${id}`);
      assert.equal(r.category, "Coastal Expressway Link");
    }

    const expectedCycle: [string, string, string][] = [
      ["CR-01", "C_S", "C_SW"],
      ["CR-02", "C_SW", "C_W"],
      ["CR-03", "C_W", "C_N"],
      ["CR-04", "C_N", "C_E"],
      ["CR-05", "C_E", "C_SE"],
      ["CR-06", "C_SE", "C_S"],
    ];
    for (const [id, from, to] of expectedCycle) {
      const r = ROAD_ROUTES.find((route) => route.id === id)!;
      assert.equal(r.fromNode, from);
      assert.equal(r.toNode, to);
    }

    for (const view of ["coastal_ring", "building_closeup"] as RoadCameraView[]) {
      for (const t of [0, 3, 6, 9]) {
        const pose = computeRoadCameraPose(view, t, 10, true);
        const ground = carvedMountainHeightAt(pose.position[0], pose.position[2]);
        assert.ok(
          pose.position[1] > ground + 3.0,
          `Camera view=${view} t=${t} too low (y=${pose.position[1]}, terrain=${ground})`,
        );
      }
    }
  });
});
