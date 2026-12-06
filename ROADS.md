# Planned Continuous Road Network Atlas (`ROADS.md`)

> **Coordinate System:** Right-handed 3D world meters (`X+` East, `Y+` Elevation, `Z-` North).  
> **Network Guarantee:** 100% single connected closed-loop planned graph (**24 interconnected routes**, **15 planned nodes**, **0 dead ends**, **0 unintended road-to-road or road-to-mountain phasing**).  
> **Total Paved Network Length:** **13,040 m (~13.04 km)** of ultra-realistic gritty crushed-gravel asphalt with anti-aliased procedural lane markings, **41** raised 3D yellow-and-black speedbreakers, **55** landscaped median U-turn openings, **430+** composite architectural street lightpoles, **4** true 4-way Statue Crossroads roundabouts, and **2** vaulted brick-arch mountain tunnels (**4** red-brick masonry portals).

---

## 1. Planned Continuous Master Graph Overview

Every single route connects exact shared planned nodes (`fromNode -> toNode`), forming one continuous drivable loop system: you can exit the elevated **Aurora Grand Expressway**, descend to **East Plaza Statue Crossroads (`X2`)**, drive through the **Serpentine Brick Tunnel (`TUN-01`)** or climb **Serpentine Crest Mountain Pass (`MT-02`)**, weave across divided landscaped city avenues with green planted medians and U-turn turn-bays, loop through any of the **4 Statue Crossroads (`X1–X4`)**, dip through the **Obsidian Cut Underway (`UW-01`)**, soar across the **Helios Arch Flyover (`FL-01`)**, pierce **West Horizon Bluff (`TUN-02`)**, and circulate endlessly along the closed **Grand Orbital Expressway (`EX-05 / EX-06 / EX-07`)** and return seamlessly to any avenue.

---

## 2. Complete Route Directory (24 Connected Routes)

| ID | Route Name | Category | Planned Nodes | Lanes & Width | Length | Elevation (Y) | Planted Median & U-Turns | Speedbreakers | Lightpoles |
|---|---|---|---|---|---:|---:|---|---:|---:|
| **EX-01** | Aurora Expressway South Approach | Expressway | `H0 -> H1` | 6 lanes (`26.0m`) | 195 m | `0.1m` | Yes (plaza approach) | 0 | 6 |
| **EX-02** | Aurora Grand Expressway Viaduct | Expressway | `H1 -> H2` | 6 lanes (`26.0m`) | 653 m | `0.2m .. 11.1m` | Concrete Jersey + Twin Lamps | 0 | 14 |
| **EX-03** | Aurora Expressway North Overpass | Expressway | `H2 -> H3` | 6 lanes (`25.5m`) | 602 m | `0.1m .. 10.8m` | Yes (flat north section) | 0 | 22 |
| **EX-04** | North Basin Expressway Slip | Expressway Entry Ramp | `H_MID_W -> H2` | 1 lane (`8.2m`) | 131 m | `0.1m` | No | 0 | 2 |
| **EX-05** | East Horizon Orbital Expressway | Expressway | `H3 -> H0` | 6 lanes (`24.5m`) | 2,246 m | `0.1m` | Yes (`17` U-turn bays) | 0 | 74 |
| **EX-06** | West-North Orbital Expressway | Expressway | `H3 -> H4` | 6 lanes (`24.5m`) | 1,237 m | `0.1m` | Yes (`9` U-turn bays) | 0 | 42 |
| **EX-07** | West-South Orbital Expressway | Expressway | `H4 -> H0` | 6 lanes (`24.5m`) | 1,385 m | `0.1m` | Yes (`10` U-turn bays) | 0 | 46 |
| **AV-01** | Crescent Central Avenue | City Avenue | `X1 -> X2` | 4 lanes (`18.6m`) | 349 m | `0.1m` | Yes (`2` U-turn bays) | 4 | 16 |
| **AV-02** | Westbend Grand Parkway | City Avenue | `X1 -> X4` | 4 lanes (`18.2m`) | 428 m | `0.1m` | Yes (`3` U-turn bays) | 4 | 20 |
| **AV-03A** | Meridian Boulevard South | City Avenue | `X1 -> H_MID_W` | 4 lanes (`18.2m`) | 303 m | `0.1m` | Yes (`2` U-turn bays) | 2 | 14 |
| **AV-03B** | Meridian Boulevard North | City Avenue | `H_MID_W -> X3` | 4 lanes (`18.2m`) | 381 m | `0.1m` | Yes (`3` U-turn bays) | 2 | 18 |
| **AV-04A** | Southbay Collector West | City Avenue | `X1 -> H_SW` | 4 lanes (`17.8m`) | 207 m | `0.1m` | Yes (`1` U-turn bay) | 2 | 8 |
| **AV-04B** | Southbay Collector East | City Avenue | `H_SW -> H1` | 4 lanes (`17.8m`) | 127 m | `0.1m` | Yes (island divider) | 0 | 4 |
| **AV-05A** | Harborview East Ring North | City Avenue | `X2 -> H_SE` | 4 lanes (`18.0m`) | 154 m | `0.1m` | Yes (island divider) | 2 | 6 |
| **AV-05B** | Harborview East Ring South | City Avenue | `H_SE -> H1` | 4 lanes (`18.0m`) | 250 m | `0.1m` | Yes (`1` U-turn bay) | 0 | 10 |
| **AV-06** | North Valley Boulevard | City Avenue | `X3 -> X4` | 4 lanes (`18.2m`) | 580 m | `0.1m` | Yes (`5` U-turn bays) | 4 | 26 |
| **AV-07** | Horizon North Arterial | City Avenue | `X3 -> H3` | 4 lanes (`18.0m`) | 367 m | `0.1m` | Yes (`2` U-turn bays) | 2 | 16 |
| **FL-01** | Helios Arch Flyover | Flyover | `X4 -> H_VIA_N` | 2 lanes (`10.6m`) | 378 m | `0.2m .. 13.0m` | Open-gore merge + lamps | 1 | 8 |
| **EX-EXIT-1** | East Plaza Viaduct Exit Ramp | Expressway Exit Ramp | `H_VIA_S -> H_SE` | 1 lane (`8.6m`) | 238 m | `0.2m .. 10.6m` | Open-gore diverge + lamps | 2 | 5 |
| **EX-EXIT-2** | Aurora Monument Viaduct Exit Ramp | Expressway Exit Ramp | `H_VIA_SW -> H_SW` | 1 lane (`8.6m`) | 276 m | `0.2m .. 10.6m` | Open-gore diverge + lamps | 2 | 6 |
| **UW-01** | Obsidian Cut Underway | Underway | `H_SW -> H_MID_W` | 2 lanes (`10.6m`) | 474 m | `-6.3m .. 0.2m` | Tapered cut + portal lamps | 4 | 11 |
| **MT-01** | Serpentine Brick Tunnel Highway | Mountain Tunnel Highway | `X2 -> X3` | 2 lanes (`11.2m`) | 547 m | `0.1m` | Brick portals + ceiling LEDs | 4 | 13 |
| **MT-02** | Serpentine Crest Mountain Pass | Mountain Summit Highway | `X2 -> H3` | 2 lanes (`11.0m`) | 1,170 m | `0.2m .. 58.5m` | Carved shelf + guardrails | 4 | 24 |
| **MT-03** | West Bluff Brick Tunnel Highway | Mountain Tunnel Highway | `X4 -> H4` | 2 lanes (`11.0m`) | 396 m | `0.1m` | Brick portals + ceiling LEDs | 2 | 8 |

---

## 3. Four 4-Way Statue Crossroads (`X1 – X4`)

Every crossroads is a **strictly flush (`y = 0.16m`) 4-road connected roundabout** with **curved flared bell-mouth approach throats** matching the exact 4 incoming road angles, raised triangular splitter islands, aligned approach zebra crosswalks & yield bars, curved non-road perimeter curbs, **4 deduplicated outer-corner lightpoles**, a landscaped flowering garden island ring, a stepped stone pedestal, and a unique multi-part **sculpted bronze center statue**:

| Node | Crossroads Name | Location `(X, Z)` | Plaza / Island Radius | 4 Connected Roads | Center Bronze Statue Monument |
|---|---|---|---:|---|---|
| **X1** | **Aurora Monument Crossroads** | `(-145, -95)` | `25.0m` / `7.8m` | `AV-01` (E), `AV-02` (W), `AV-03A` (N), `AV-04A` (S) | **Aurora Winged Torch-Bearer** — heroic winged classical figure with halo and glowing solar torch |
| **X2** | **East Plaza Mountain Gateway** | `(195, -170)` | `25.5m` / `8.0m` | `AV-01` (W), `MT-01` (N Tunnel), `MT-02` (E Summit), `AV-05A` (S) | **Armillary Compass Sphere** — intersecting bronze celestial rings, directional spear & gilded core orb |
| **X3** | **North Valley Monument Crossroads** | `(95, -640)` | `24.5m` / `7.6m` | `AV-03B` (S), `MT-01` (E Tunnel), `AV-06` (W), `AV-07` (N) | **Rising Valley Spire** — three spiraling bronze flame ribbons crowning a glowing summit lantern |
| **X4** | **Westbend Civic Crossroads** | `(-335, -390)` | `24.5m` / `7.6m` | `AV-02` (S), `AV-06` (N), `FL-01` (E Flyover), `MT-03` (W Tunnel) | **Triumphal Winged Crest** — colonnaded bronze rotunda topped by an outstretched winged emblem |

---

## 4. Brick-Arch Mountain Tunnels (`TUN-01`, `TUN-02`)

Where highways pass through mountain massifs, the white mountain surface opens via exact arched bore cutouts framed by **running-bond red/terracotta brick masonry portals**, **19-segment projecting brick voussoir arch rings**, **carved pale travertine stone keystones & imposts**, and **flared brick wing retaining walls**. Inside each bore:
- **Wavy, gritty excavated-rock & sprayed-shotcrete vault lining** with organic 3D surface displacement and mineral seepage streaks.
- **Raised concrete side maintenance footpaths (`1.45m W × 0.48m H`)** along BOTH walls with continuous steel handrails and glowing amber curb delineators.
- **Huge twin industrial ceiling jet ventilation fans** (`1.6m` diameter steel shrouds, end flanges, suspension hangers, central hubs & 6 pitched turbine blades every `34m`).
- **Illuminated overhead LED `80 KM/H • RADAR` speedometer & green lane-control gantries** every `44m` (first gantry `13m` inside the portal).

| Tunnel ID | Tunnel Name | Route | Entry Portal `(X, Z)` | Exit Portal `(X, Z)` | Bore Clearances | Max Rock Overburden |
|---|---|---|---|---|---|---:|
| **TUN-01** | **Serpentine Grand Brick Tunnel** | `MT-01` (`X2 -> X3`) | `(247, -302)` | `(206, -545)` | `14.8m W × 8.3m H` arch (`23.8m` brick facade) | `~50 m` (beneath `MT-02` summit pass!) |
| **TUN-02** | **West Bluff Brick Tunnel** | `MT-03` (`X4 -> H4`) | `(-418, -430)` | `(-606, -522)` | `14.4m W × 8.1m H` arch (`23.0m` brick facade) | `~42 m` (West Horizon Bluff) |

---

## 5. Tapered Expressway Entries, Exits, Flyovers & Underways (Zero Phasing)

All grade-separated crossings maintain **`>= 6.0 m` vertical clearance**, and every elevated viaduct entrance/exit (`FL-01`, `EX-EXIT-1`, `EX-EXIT-2`) uses **smooth 62m zero-to-full-width tapered acceleration/deceleration gores** flush with `EX-02`'s outer shoulders (`y = 10.6 m`), continuous curving outer parapets, and dashed expressway merge/exit shoulder markings:

- **Aurora Grand Expressway Viaduct (`EX-02`):** Soars `10.6 m` above `AV-01` Crescent Central Avenue on tapered concrete T-piers (`x ≈ 10, z ≈ -135`) with dashed-shoulder open-gore zones along both East and West outer shoulders.
- **Aurora Expressway North Overpass (`EX-03`):** Clears `AV-03B` and `AV-06` by `10.0–10.4 m` (`x ≈ -45, z ≈ -618..-668`).
- **Helios Arch Flyover (`FL-01`):** Launches east from `X4` Westbend Crossroads, clears `AV-03A` Meridian Blvd by `12.6 m`, and tapers smoothly (`62m` acceleration lane) into `EX-02`'s West shoulder (`H_VIA_N`, `y = 10.6 m`).
- **East Plaza Viaduct Exit Ramp (`EX-EXIT-1`):** Tapers smoothly (`62m` deceleration gore) off `EX-02`'s East shoulder (`H_VIA_S`, `y = 10.6 m`), clears `AV-01` by `10.2 m`, and lands tangentially into `H_SE` on Harborview East Ring (`AV-05A/B`).
- **Aurora Monument Viaduct Exit Ramp (`EX-EXIT-2`):** Tapers smoothly (`62m` deceleration gore) off `EX-02`'s West shoulder (`H_VIA_SW`, `y = 10.6 m`), clears `AV-01` by `10.0 m`, and sweeps smoothly into `H_SW` uniting Southbay Collector (`AV-04A/B`) and Obsidian Cut Underway (`UW-01`).
- **North Basin Expressway Slip (`EX-04`):** Tangential sweeping connector linking `H_MID_W` (`AV-03A/B` + `UW-01`) directly onto `H2` (`EX-02` / `EX-03`).
- **Obsidian Cut Underway (`UW-01`):** Dips `-6.4 m` inside smoothly tapered concrete retaining walls and a box-culvert bridge roof beneath `AV-01` Crescent Central Avenue (`x ≈ -85, z ≈ -115`), connecting `H_SW` cleanly to `H_MID_W`.

---

## 6. Botanical Planted Medians, Branched Trees, Flowers & Clean Street Lightpoles

- **Realistic Multi-Branch Trees & Flowering Gardens:** Divided city avenues (`AV-01`–`AV-07`), orbital expressways, and roundabout statue gardens feature furrowed wood-bark trees with primary boughs & forked secondary limbs, individual alpha-cutout serrated botanical leaf sprigs, and colorful multi-petal flowers (magenta-rose, golden-yellow, coral-orange, lavender, and ivory-white).
- **Ways to Turn Every Time (U-Turn Bays):** Every divided road breaks its planted median into `~74–105 m` bullnose-capped planter islands separated by `18–20 m` paved U-turn openings (**55** mid-block turn openings plus full 360° turning at all **4** Statue Crossroads roundabouts!).
- **Deduplicated Lightpole Management:** A global spatial registry enforces clean `>= 30–44 m` pole spacing across the entire map with zero clustering and zero poles inside asphalt carriageways. Divided avenues use clean twin-arm center median poles only; roundabouts place exactly 4 outer-curb poles on the 4 non-road corner bisectors.

---

## 7. Remotion 4K 30fps Compositions

| Composition ID | Camera View | Showcases |
|---|---|---|
| `CityRoads4K` | `aerial_sweep` | Wide establishing sweep over `X1` & `X2` Statue Crossroads, flowering planted medians, viaduct, flyover, underpass, `TUN-01` brick tunnel entrance, `MT-02` mountain summit climb & orbital expressway |
| `CityRoadsCloseUp4K` | `flyover_hero` | Low hero close-up around `X1` Aurora Monument 4-Way Statue Crossroads, flush curved-fillet roundabout, branched leafy/flowering trees, clean lightpoles, speedbreakers, `UW-01` underpass & viaduct |
| `MountainPassRoads4K` | `mountain_pass` | Direct view from `X2` into the red-brick arch `TUN-01` Mountain Tunnel Portal, rising cleanly to showcase `MT-02` Serpentine Crest Summit with zero terrain clipping |
| `TunnelInterior4K` | `tunnel_drive` | Interior 4K drive gliding straight through `TUN-01` past wavy gritty rock walls, raised concrete footpaths with handrails, huge twin ceiling jet fans, and glowing `80 KM/H` LED speedometer gantries |
| `ExpresswayDrive4K` | `expressway_drive` | Elevated chase view gliding along `EX-02` Aurora Viaduct showcasing smooth zero-to-full-width tapered entrance & exit gores (`EX-EXIT-1`, `EX-EXIT-2`, `FL-01`) |
| `RoadNetworkOverview4K` | `overview_map` | High panoramic map view proving the entire planned continuous closed-loop road network with zero dead ends |
| `InfiniteSky4K` | — | Pure infinite white surface, blue sky, sun & multi-altitude volumetric clouds |
| `CloudImpactDemo4K` | — | Multi-altitude volumetric shader clouds with animated 3D shockwave smash impacts |
