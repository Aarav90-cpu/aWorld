# Aurora Island 3D City & Characters — Remotion Studio

An interactive, frame-deterministic 3D coastal city and character showcase built with **Remotion 4**, **React Three Fiber**, **Three.js**, and custom **GLSL / GLSL3** shaders.

## What's Inside

- **Aurora Island 3D City (`my-video/src/scene/`)**
  - **Road & Highway Network**: 100% connected multi-level road topology with a 360° outer coastal ring road, elevated expressway viaducts, smooth gore merges/exits, sunken underpass, mountain pass, and vaulted red-brick mountain tunnel.
  - **Urban Architecture & Landmarks**: Downtown glass skyscrapers with live sky reflections, uptown residential compounds with gated walls, balconies with wind-reactive hanging clothes and potted plants, parks, directional highway gantries, and 24 illuminated billboards (including 10 SMART Achiever's Educators banners).
  - **Aurora International Airport**: Concrete apron, Runway 18/36, parallel taxiway, two 7-story glass terminals with 8 left-side jet bridges, 11 parked aircraft, 58m ATC tower, shuttle roads, barricades, and cones.
  - **6th-Floor Luxury Apartment (`BLDG-324`)**: Cut straight into the 6th-floor exterior facade with hand-painted impasto brushstroke wallpaper, Shaker walnut interior door, dual-monitor studio workstation, ergonomic chair, bed, bouclé sofa, split AC, wind-swaying curtains, and balanced day/night lighting.
  - **Volumetric Sky, Mountains & Ocean**: Procedural day/night volumetric clouds, sun/moon lighting, forested mountain peaks with wind-swaying trees, and sandy palm beaches with reactive ocean waves.
- **4 Animated 3D Characters (`my-video/src/scene/characters/`)**
  - **The Man (`BasePerson`)**: 54-bone smooth cel-shaded skinned rig with red knit beanie, winking-Ember graphic tee, yellow jeans, footwear toggle (trainers/socks), and live animated smartphone.
  - **Ember (`EmberCharacter`)**: Pure GLSL3 raymarched SDF orange halftone sprite with spring bounce, blinks, and waving nubs.
  - **Lumi (`LumiCharacter`)**: Pure GLSL3 raymarched SDF rose-pink sprite with 3D fluttering ruby-red bowtie.
  - **Villain (`VillainCharacter`)**: Pure GLSL3 raymarched SDF obsidian beach-ball with hand-drawn crimson outline, Ember-tracking radar spring antennas, slow blinks, and unzipping smile.

## Live Website Deployment (GitHub Pages)

This repository includes `.github/workflows/deploy-pages.yml` to publish the **entire interactive Remotion Studio** live as a static website on GitHub Pages.

### One-Time Setup on GitHub

1. Push this repository to GitHub (`main` or `master` branch).
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push a commit (or trigger **Actions → Deploy Remotion Studio to GitHub Pages → Run workflow**). Your live Remotion Studio URL will appear right in the workflow summary.

## Local Development

```bash
# Install dependencies (root + my-video)
npm install

# Launch interactive Remotion Studio locally on http://localhost:3000
npm run dev

# Run ESLint + TypeScript typecheck
npm run lint

# Run all 11 deterministic unit test suites
npm test

# Build static Remotion Studio website bundle (outputs to my-video/build)
npm run build
```

## Composition Folders in Remotion Studio

| Folder | Compositions |
| --- | --- |
| `00-Characters-In-City` | `CharactersCityPlaza4K`, `NightCharactersCityPlaza4K`, `CharactersApartment4K`, `NightCharactersApartment4K` |
| `01-6th-Floor-Apartment` | `Apartment6thFloor4K`, `Apartment6thFloorInterior4K`, `NightApartment6thFloor4K` |
| `02-Airport` | `AirportShowcase4K`, `AirportOverview4K`, `NightAirport4K` |
| `03-SMART-Billboards` | `SmartBillboard4K` |
| `04-Day-Island` | Day city, buildings, coastal ring, roads, mountain pass, tunnel, promenade & beach views |
| `05-Night-Island` | Night city, roads, mountain pass, tunnel, promenade & beach views |
| `06-Cloud-Sky` | Volumetric day/night sky & cloud impact studies |

## License

MIT — see [LICENSE](./LICENSE).
