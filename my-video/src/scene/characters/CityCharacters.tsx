import React, { useMemo } from "react";
import * as THREE from "three";
import { BasePerson } from "./guy/BasePerson";
import { EmberCharacter } from "./ember/EmberCharacter";
import { LumiCharacter } from "./lumi/LumiCharacter";
import { VillainCharacter } from "./villain/VillainCharacter";
import type { HalftonePalette } from "./shared/halftoneMaterial";
import {
  type CharacterPlacementMode,
  evaluateCityCharactersFrame,
} from "./cityCharactersPlacement";

export interface CityCharactersProps {
  timeSec: number;
  mode: CharacterPlacementMode;
  timeOfDay: "day" | "night";
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  nightLightingIntensity: number;
}

/**
 * Renders ALL 4 imported characters from ARKHandlesMusic/Characters directly inside our new Aurora Island City:
 * - The Man (`BasePerson`: 54-bone smooth cel-shaded rig, red beanie, green winking-Ember tee, yellow jeans & phone)
 * - Ember (`EmberCharacter`: pure GLSL3 raymarched SDF orange halftone sprite)
 * - Lumi (`LumiCharacter`: pure GLSL3 raymarched SDF pink sprite + 3D ruby-red fluttering bowtie)
 * - Villain (`VillainCharacter`: pure GLSL3 raymarched SDF black beach-ball with crimson outline, radar antennas & grin)
 */
export const CityCharacters: React.FC<CityCharactersProps> = ({
  timeSec,
  mode,
  timeOfDay,
  sunDir,
  moonDir,
  nightLightingIntensity,
}) => {
  const frame = evaluateCityCharactersFrame(mode, timeSec);

  const isNight = timeOfDay === "night";
  const manX = frame.man.position[0];
  const manY = frame.man.position[1];
  const manZ = frame.man.position[2];
  const sunX = sunDir[0];
  const sunY = sunDir[1];
  const sunZ = sunDir[2];
  const moonX = moonDir[0];
  const moonY = moonDir[1];
  const moonZ = moonDir[2];

  // Sync BasePerson's smooth cel lighting palette cleanly with Aurora Island's Day/Night atmosphere!
  const manPalette: HalftonePalette = useMemo(() => {
    const keyDir = isNight
      ? new THREE.Vector3(moonX, Math.max(0.35, moonY), moonZ).normalize()
      : new THREE.Vector3(sunX, Math.max(0.45, sunY), sunZ).normalize();

    return {
      paperColor: new THREE.Color("#f6f2ea"),
      fogColor: new THREE.Color(isNight ? "#0b1428" : "#bdd8f2"),
      // Ultra-light outdoor fog so the Man stays crisp at all promenade/aerial distances
      fogDensity: mode === "apartment" ? 0.0 : 0.00055,
      lightDir: keyDir,
      keyColor: new THREE.Color(
        isNight
          ? mode === "apartment"
            ? "#ffdcb0"
            : "#b4ccfa"
          : "#fff7ea",
      ),
      fillColor: new THREE.Color(
        isNight
          ? mode === "apartment"
            ? "#9c7b5c"
            : "#3e5788"
          : "#8cb6e0",
      ),
      // Warm chandelier / streetlamp practical point light right above & in front of him!
      pointPos: new THREE.Vector3(manX, manY + 2.6, manZ + 0.8),
      pointColor: new THREE.Color(isNight ? "#ffcf8c" : "#fff4de"),
      pointIntensity: isNight
        ? (mode === "apartment" ? 1.55 : 1.35) * Math.min(1.5, nightLightingIntensity)
        : mode === "apartment"
          ? 0.65
          : 0.45,
    };
  }, [
    isNight,
    mode,
    manX,
    manY,
    manZ,
    sunX,
    sunY,
    sunZ,
    moonX,
    moonY,
    moonZ,
    nightLightingIntensity,
  ]);

  return (
    <group name="aurora-city-characters">
      {/* 1. The Man (BasePerson — 54-bone smooth cel rig) */}
      <BasePerson
        tSec={timeSec}
        pose={frame.man.pose}
        footwear={frame.man.footwear}
        holdPhone={frame.man.holdPhone}
        lookUpOverride={frame.man.lookUpOverride}
        palette={manPalette}
        position={frame.man.position}
        rotation={frame.man.rotation}
        scale={frame.man.scale}
        showContactShadow={true}
      />

      {/* 2. Ember (Orange Halftone Raymarched SDF Sprite) */}
      <EmberCharacter
        state={frame.ember.state}
        tSec={timeSec}
        scale={frame.ember.scale}
      />

      {/* 3. Lumi (Pink Halftone Raymarched SDF Sprite + 3D Ruby-Red Bowtie) */}
      <LumiCharacter
        state={frame.lumi.state}
        tSec={timeSec}
        scale={frame.lumi.scale}
      />

      {/* 4. Villain (Black Beach-Ball SDF with Crimson Outline, Spring Antennas & Unzipping Grin) */}
      <VillainCharacter
        state={frame.villain.state}
        tSec={timeSec}
        scale={frame.villain.scale}
      />
    </group>
  );
};
