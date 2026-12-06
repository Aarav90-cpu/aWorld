import * as THREE from "three";

/**
 * Generates a 1024x1024 Warm Honey-Walnut Architectural Hardwood Plank Floor texture
 * (staggered wide-plank boards, organic wood grain, satin sheen variation & recessed plank bevels).
 */
export function createHardwoodFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  ctx.fillStyle = "#96693d";
  ctx.fillRect(0, 0, size, size);

  const plankRows = 12;
  const plankH = size / plankRows;

  for (let row = 0; row < plankRows; row++) {
    const y0 = row * plankH;
    const cols = 3;
    const offset = (row * 373) % size;
    for (let c = -1; c <= cols; c++) {
      const x0 = c * (size / cols) + offset - size;
      const w = size / cols;
      const seed = row * 31.7 + c * 17.3;
      const shade = Math.sin(seed * 12.9898) * 43758.5453;
      const tone = shade - Math.floor(shade);

      const r = Math.round(146 + (tone - 0.5) * 28);
      const g = Math.round(102 + (tone - 0.5) * 22);
      const b = Math.round(62 + (tone - 0.5) * 16);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x0, y0, w, plankH);

      // Fine natural oak wood-grain streaks
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, w, plankH);
      ctx.clip();
      for (let s = 0; s < 16; s++) {
        const sy = y0 + (s / 16) * plankH;
        ctx.strokeStyle =
          s % 2 === 0 ? "rgba(68, 38, 16, 0.16)" : "rgba(218, 178, 128, 0.11)";
        ctx.lineWidth = 1.4 + (s % 3);
        ctx.beginPath();
        ctx.moveTo(x0, sy);
        ctx.bezierCurveTo(
          x0 + w * 0.33,
          sy + Math.sin(seed + s) * 6,
          x0 + w * 0.66,
          sy - Math.cos(seed + s) * 6,
          x0 + w,
          sy,
        );
        ctx.stroke();
      }
      ctx.restore();

      // Recessed plank bevel seam
      ctx.strokeStyle = "rgba(44, 24, 10, 0.48)";
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, plankH - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a 2048x1024 Hand-Painted Impasto Brushstroke 2-Zone Room Wallpaper Atlas:
 * - LEFT HALF (u: 0.00..0.50, canvas x: 0..1024): Warm Sun-Baked Terracotta, Ochre-Sand, Apricot-Linen &
 *   Muted Coastal Sage Hand-Painted Brushstroke Mural Wallpaper for the Left, Right & Front Window Walls —
 *   layered with visible broad washes, directional bristle streaks, impasto paint-ridge highlights, painterly
 *   botanical olive/eucalyptus strokes, and a richly brushed warm-umber lower dado zone aligned to the chair rail!
 * - RIGHT HALF (u: 0.50..1.00, canvas x: 1024..2048): Expressive Fine-Art Impasto Feature Wall in Deep
 *   Prussian-Teal, Peacock-Blue, Slate-Indigo & Burnished Ochre-Gold sweeping brushstrokes for the Back Accent Wall!
 */
export function createRoomWallpaperTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  // Deterministic PRNG so Remotion renders identical brushstrokes on every frame
  let rngState = 0x51a7f39d;
  const rand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  /**
   * Draws a single tactile impasto / oil-paint brushstroke with:
   * - Subtle dark impasto drop-edge ridge for thick paint depth
   * - Rounded organic pigment body
   * - Fine parallel bristle-hair highlight & groove streaks along the stroke path
   */
  const drawBrushstroke = (
    x: number,
    y: number,
    len: number,
    thickness: number,
    angle: number,
    baseRGB: [number, number, number],
    alpha: number,
    curve = 0,
  ) => {
    const [r, g, b] = baseRGB;
    const hlR = Math.min(255, r + 28);
    const hlG = Math.min(255, g + 26);
    const hlB = Math.min(255, b + 22);
    const shR = Math.max(0, r - 34);
    const shG = Math.max(0, g - 32);
    const shB = Math.max(0, b - 28);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const halfL = len * 0.5;

    // 1. Subtle impasto paint-ridge shadow edge (gives real painted thickness on the wall)
    ctx.strokeStyle = `rgba(${shR}, ${shG}, ${shB}, ${(alpha * 0.42).toFixed(3)})`;
    ctx.lineWidth = thickness * 1.08;
    ctx.beginPath();
    ctx.moveTo(-halfL, 2.2);
    ctx.quadraticCurveTo(0, curve + 2.2, halfL, 2.2);
    ctx.stroke();

    // 2. Main opaque/semi-opaque pigment body
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(-halfL, 0);
    ctx.quadraticCurveTo(0, curve, halfL, 0);
    ctx.stroke();

    // 3. Individual parallel bristle streaks (lighter ridge highlights & darker bristle grooves)
    const bristleCount = Math.max(4, Math.min(9, Math.round(thickness / 4.5)));
    for (let i = 0; i < bristleCount; i++) {
      const t = (i + 0.5) / bristleCount - 0.5; // -0.5..+0.5 across brush width
      const offY = t * thickness * 0.84;
      const isHighlight = i % 2 === 0;
      const streakAlpha = alpha * (isHighlight ? 0.34 : 0.28);
      ctx.strokeStyle = isHighlight
        ? `rgba(${hlR}, ${hlG}, ${hlB}, ${streakAlpha.toFixed(3)})`
        : `rgba(${shR}, ${shG}, ${shB}, ${streakAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, thickness / (bristleCount * 1.65));
      const trim = (rand() - 0.5) * len * 0.14;
      ctx.beginPath();
      ctx.moveTo(-halfL + Math.abs(trim) * 0.5, offY);
      ctx.quadraticCurveTo(0, curve + offY, halfL - Math.abs(trim) * 0.5, offY);
      ctx.stroke();
    }

    ctx.restore();
  };

  // Helper to paint a stroke seamlessly wrapping horizontally inside a 1024px zone
  const drawWrappedStroke = (
    zoneOffsetX: number,
    localX: number,
    y: number,
    len: number,
    thickness: number,
    angle: number,
    rgb: [number, number, number],
    alpha: number,
    curve = 0,
  ) => {
    drawBrushstroke(zoneOffsetX + localX, y, len, thickness, angle, rgb, alpha, curve);
    if (localX < len) {
      drawBrushstroke(zoneOffsetX + localX + 1024, y, len, thickness, angle, rgb, alpha, curve);
    } else if (localX > 1024 - len) {
      drawBrushstroke(zoneOffsetX + localX - 1024, y, len, thickness, angle, rgb, alpha, curve);
    }
  };

  // =========================================================================
  // ZONE A (Left Half: x = 0..1024): Warm Terracotta, Ochre & Sage Hand-Painted Brushstroke Walls
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1024, height);
  ctx.clip();

  // Rich, grounded warm plaster underpainting (clear tonal separation from ceiling & bright sky!)
  const warmBase = ctx.createLinearGradient(0, 0, 0, height);
  warmBase.addColorStop(0.0, "#b89f82");
  warmBase.addColorStop(0.66, "#c8af8f");
  warmBase.addColorStop(0.69, "#967458");
  warmBase.addColorStop(1.0, "#7c5c43");
  ctx.fillStyle = warmBase;
  ctx.fillRect(0, 0, 1024, height);

  const upperPaletteA: [number, number, number][] = [
    [212, 187, 152], // Warm ochre cream
    [194, 158, 121], // Sun-baked sand
    [182, 134, 99],  // Soft terracotta clay
    [224, 206, 178], // Impasto linen highlight
    [146, 160, 138], // Muted coastal sage wash
    [164, 146, 122], // Warm taupe shadow
    [206, 168, 114], // Honey ochre dab
    [128, 144, 148], // Dusty sea-slate undertone
  ];

  // Pass 1: Broad expressive cross-hatched under-washes across upper wall (y: 0..704)
  for (let i = 0; i < 420; i++) {
    const lx = rand() * 1024;
    const ly = rand() * 700;
    const len = 85 + rand() * 115;
    const thick = 26 + rand() * 34;
    const angle = (rand() < 0.55 ? -0.35 : 0.35) + (rand() - 0.5) * 0.55;
    const col = upperPaletteA[Math.floor(rand() * upperPaletteA.length)];
    const curve = (rand() - 0.5) * 24;
    drawWrappedStroke(0, lx, ly, len, thick, angle, col, 0.58 + rand() * 0.25, curve);
  }

  // Pass 2: Medium tactile impasto brushstrokes with strong visible bristle texture
  for (let i = 0; i < 680; i++) {
    const lx = rand() * 1024;
    const ly = rand() * 696;
    const len = 42 + rand() * 66;
    const thick = 13 + rand() * 19;
    const angle = (rand() - 0.5) * 1.15;
    const col = upperPaletteA[Math.floor(rand() * upperPaletteA.length)];
    const curve = (rand() - 0.5) * 18;
    drawWrappedStroke(0, lx, ly, len, thick, angle, col, 0.68 + rand() * 0.24, curve);
  }

  // Pass 3: Hand-painted Impressionist Botanical Stems & Leaves (painted in bold single brushstrokes!)
  const branchCenters = [140, 390, 650, 890];
  for (let b = 0; b < branchCenters.length; b++) {
    const bx = branchCenters[b];
    const startY = 696;
    const topY = 95 + (b % 2) * 85;
    const sway = (b % 2 === 0 ? 1 : -1) * 34;
    // Sweeping umber-olive stem painted in segmented strokes
    const stemSteps = 7;
    for (let s = 0; s < stemSteps; s++) {
      const t = (s + 0.5) / stemSteps;
      const sy = startY + (topY - startY) * t;
      const sx = bx + Math.sin(t * Math.PI * 1.35) * sway;
      const ang = -Math.PI * 0.5 + Math.cos(t * Math.PI * 1.35) * 0.22 * (b % 2 === 0 ? 1 : -1);
      drawWrappedStroke(0, sx, sy, 92, 8.5, ang, [86, 98, 76], 0.72, 6);

      // Pair of expressive painted sage/olive & ochre leaves branching off each segment
      if (s >= 1) {
        const leafColL: [number, number, number] =
          s % 2 === 0 ? [98, 124, 96] : [132, 152, 118];
        const leafColR: [number, number, number] =
          s % 2 === 0 ? [184, 126, 86] : [112, 136, 106];
        drawWrappedStroke(0, sx - 28, sy - 8, 56, 18, -0.58, leafColL, 0.78, -9);
        drawWrappedStroke(0, sx + 28, sy - 12, 54, 17, 0.58, leafColR, 0.78, 9);
      }
    }
    // Warm sunlit golden-ochre blossom dabs near top of branch
    drawWrappedStroke(0, bx + sway * 0.3, topY - 12, 32, 22, 0.2, [218, 166, 94], 0.85, 5);
    drawWrappedStroke(0, bx + sway * 0.3 + 18, topY + 6, 26, 18, -0.3, [232, 202, 146], 0.82, -4);
  }

  // Pass 4: Crisp accent impasto highlight & warm terracotta finishing dabs
  for (let i = 0; i < 260; i++) {
    const lx = rand() * 1024;
    const ly = rand() * 688;
    const len = 22 + rand() * 34;
    const thick = 6 + rand() * 10;
    const angle = (rand() - 0.5) * 1.4;
    const col: [number, number, number] =
      i % 3 === 0 ? [238, 222, 196] : i % 3 === 1 ? [174, 112, 78] : [114, 134, 116];
    drawWrappedStroke(0, lx, ly, len, thick, angle, col, 0.72, (rand() - 0.5) * 10);
  }

  // Lower 31% (canvas y: 704..1024 -> aligns cleanly with the 3D chair rail at y = floorY + 1.00m!):
  // Hand-Painted Warm Terracotta-Umber Wainscot Dado with bold vertical & cross-brushed impasto strokes!
  const dadoPaletteA: [number, number, number][] = [
    [142, 102, 74],  // Warm burnt umber-clay
    [158, 116, 86],  // Terracotta sienna
    [122, 86, 62],   // Deep espresso-clay shadow
    [172, 134, 98],  // Ochre-clay highlight
    [134, 108, 86],  // Warm chestnut taupe
  ];
  for (let i = 0; i < 360; i++) {
    const lx = rand() * 1024;
    const ly = 706 + rand() * 316;
    const isVert = rand() < 0.72;
    const len = isVert ? 68 + rand() * 96 : 48 + rand() * 64;
    const thick = 16 + rand() * 24;
    const angle = isVert
      ? Math.PI * 0.5 + (rand() - 0.5) * 0.16
      : (rand() - 0.5) * 0.25;
    const col = dadoPaletteA[Math.floor(rand() * dadoPaletteA.length)];
    drawWrappedStroke(0, lx, ly, len, thick, angle, col, 0.76 + rand() * 0.2, (rand() - 0.5) * 10);
  }

  // Bold hand-painted horizontal border stripe right along the chair-rail seam (y = 700)
  for (let x = 0; x < 1024; x += 44) {
    drawWrappedStroke(0, x + 22, 702, 72, 14, (rand() - 0.5) * 0.08, [96, 66, 46], 0.85, 2);
    drawWrappedStroke(0, x + 22, 692, 68, 9, (rand() - 0.5) * 0.08, [224, 198, 152], 0.78, -2);
  }
  ctx.restore();

  // =========================================================================
  // ZONE B (Right Half: x = 1024..2048): Deep Prussian-Teal, Indigo & Gold Impasto Feature Wall
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(1024, 0, 1024, height);
  ctx.clip();

  const deepBase = ctx.createLinearGradient(1024, 0, 1024, height);
  deepBase.addColorStop(0.0, "#1c3d46");
  deepBase.addColorStop(0.55, "#19363f");
  deepBase.addColorStop(1.0, "#132931");
  ctx.fillStyle = deepBase;
  ctx.fillRect(1024, 0, 1024, height);

  const paletteB: [number, number, number][] = [
    [34, 78, 88],    // Deep peacock teal
    [46, 102, 110],  // Coastal sea-teal highlight
    [26, 56, 74],    // Moody Prussian indigo
    [62, 122, 120],  // Painterly verdigris sage
    [22, 46, 54],    // Deep pine-slate shadow
    [54, 88, 104],   // Slate cerulean dab
    [186, 142, 76],  // Burnished ochre-gold accent
    [154, 96, 62],   // Warm burnt-sienna brushstroke
  ];

  // Pass 1: Broad sweeping Impressionist wave under-strokes across the entire feature wall
  for (let i = 0; i < 460; i++) {
    const lx = rand() * 1024;
    const ly = rand() * height;
    const waveAngle = Math.sin((lx / 1024) * Math.PI * 2 + (ly / height) * 2.4) * 0.42;
    const len = 90 + rand() * 130;
    const thick = 26 + rand() * 36;
    const col = paletteB[Math.floor(rand() * 6)]; // deep teal/indigo base strokes
    drawWrappedStroke(1024, lx, ly, len, thick, waveAngle + (rand() - 0.5) * 0.25, col, 0.64 + rand() * 0.24, (rand() - 0.5) * 28);
  }

  // Pass 2: Dense swirling tactile impasto brushstrokes following expressive coastal currents
  for (let i = 0; i < 820; i++) {
    const lx = rand() * 1024;
    const ly = rand() * height;
    const flowAngle =
      Math.cos((lx / 1024) * Math.PI * 4 + (ly / height) * 3.0) * 0.48 +
      (rand() - 0.5) * 0.35;
    const len = 44 + rand() * 68;
    const thick = 12 + rand() * 20;
    const pick = rand();
    const col =
      pick < 0.80
        ? paletteB[Math.floor(rand() * 6)]
        : pick < 0.93
          ? paletteB[6] // Ochre-gold highlight strokes
          : paletteB[7]; // Warm burnt-sienna strokes
    drawWrappedStroke(1024, lx, ly, len, thick, flowAngle, col, 0.72 + rand() * 0.22, (rand() - 0.5) * 22);
  }

  // Pass 3: Luminous fine-art gold-leaf & turquoise impasto highlight dabs for unmistakable painterly shimmer
  for (let i = 0; i < 320; i++) {
    const lx = rand() * 1024;
    const ly = rand() * height;
    const flowAngle = Math.cos((lx / 1024) * Math.PI * 4 + (ly / height) * 3.0) * 0.45;
    const len = 24 + rand() * 42;
    const thick = 6 + rand() * 11;
    const col: [number, number, number] =
      i % 3 === 0 ? [216, 174, 98] : i % 3 === 1 ? [94, 156, 152] : [236, 204, 134];
    drawWrappedStroke(1024, lx, ly, len, thick, flowAngle + (rand() - 0.5) * 0.4, col, 0.76, (rand() - 0.5) * 14);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp 1024x512 4-quadrant interior artwork, rug & dual-monitor UI atlas:
 * - Top-Left (u: 0..0.5, v: 0.5..1): Coastal Sunset Gallery Painting (warm horizon & ocean waves)
 * - Top-Right (u: 0.5..1, v: 0.5..1): Mid-Century Bauhaus Geometric Print
 * - Bottom-Left (u: 0..0.5, v: 0..0.5): Hand-Woven Cream & Terracotta Geometric Area Rug
 * - Bottom-Right (u: 0.5..1, v: 0..0.5): Detailed Dark Studio Creator Workstation Display UI
 *   (Left 68%: 3D Viewport + Timeline + Node Graph for Primary Ultrawide; Right 32%: Vertical Code/Terminal IDE for Portrait Monitor!)
 */
export function createRoomArtAtlasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  // 1. TOP-LEFT (canvas y: 0..256, x: 0..512 -> UV v: 0.5..1.0, u: 0..0.5): Coastal Sunset Painting
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 175);
  skyGrad.addColorStop(0, "#1d3b66");
  skyGrad.addColorStop(0.52, "#d97054");
  skyGrad.addColorStop(1, "#ecc482");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 512, 175);
  ctx.fillStyle = "#fff1c1";
  ctx.beginPath();
  ctx.arc(256, 148, 42, 0, Math.PI * 2);
  ctx.fill();
  const seaGrad = ctx.createLinearGradient(0, 175, 0, 256);
  seaGrad.addColorStop(0, "#24557a");
  seaGrad.addColorStop(1, "#0f2c44");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 175, 512, 81);
  ctx.fillStyle = "rgba(255, 224, 150, 0.55)";
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(216 + i * 4, 182 + i * 11, 80 - i * 8, 4);
  }

  // 2. TOP-RIGHT (canvas y: 0..256, x: 512..1024 -> UV v: 0.5..1.0, u: 0.5..1.0): Bauhaus Arch Print
  ctx.fillStyle = "#ece4d7";
  ctx.fillRect(512, 0, 512, 256);
  ctx.fillStyle = "#b8502c";
  ctx.beginPath();
  ctx.arc(710, 140, 74, Math.PI, 0);
  ctx.lineTo(784, 226);
  ctx.lineTo(636, 226);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#264653";
  ctx.beginPath();
  ctx.arc(825, 92, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#dfb558";
  ctx.fillRect(558, 44, 62, 182);
  ctx.strokeStyle = "#1d2a33";
  ctx.lineWidth = 5;
  ctx.strokeRect(536, 20, 464, 216);

  // 3. BOTTOM-LEFT (canvas y: 256..512, x: 0..512 -> UV v: 0..0.5, u: 0..0.5): Woven Geometric Rug
  ctx.fillStyle = "#d9cfc0";
  ctx.fillRect(0, 256, 512, 256);
  ctx.strokeStyle = "rgba(116, 98, 78, 0.16)";
  ctx.lineWidth = 2;
  for (let y = 260; y < 512; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#8e422c";
  ctx.lineWidth = 10;
  ctx.strokeRect(26, 282, 460, 204);
  ctx.strokeStyle = "#29373e";
  ctx.lineWidth = 6;
  for (let gx = 92; gx <= 420; gx += 108) {
    ctx.beginPath();
    ctx.moveTo(gx, 314);
    ctx.lineTo(gx + 44, 384);
    ctx.lineTo(gx, 454);
    ctx.lineTo(gx - 44, 384);
    ctx.closePath();
    ctx.stroke();
  }

  // 4. BOTTOM-RIGHT (canvas y: 256..512, x: 512..1024 -> UV v: 0..0.5, u: 0.5..1.0): Dual Studio Monitors
  // 4a. Primary Ultrawide Studio Monitor UI (x: 512..860 -> u: 0.50..0.84)
  const monGrad = ctx.createLinearGradient(512, 256, 860, 512);
  monGrad.addColorStop(0, "#0b1322");
  monGrad.addColorStop(1, "#132036");
  ctx.fillStyle = monGrad;
  ctx.fillRect(512, 256, 348, 256);
  // Top App Header & macOS-style dots
  ctx.fillStyle = "#192942";
  ctx.fillRect(518, 262, 336, 20);
  ctx.fillStyle = "#ef4444";
  ctx.beginPath(); ctx.arc(530, 272, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath(); ctx.arc(542, 272, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#22c55e";
  ctx.beginPath(); ctx.arc(554, 272, 4, 0, Math.PI * 2); ctx.fill();
  // Central 3D Coastal Island Viewport
  const vpGrad = ctx.createLinearGradient(524, 290, 524, 424);
  vpGrad.addColorStop(0, "#1e6fa8");
  vpGrad.addColorStop(0.58, "#8fd3f4");
  vpGrad.addColorStop(0.60, "#0d6491");
  vpGrad.addColorStop(1, "#083d5c");
  ctx.fillStyle = vpGrad;
  ctx.fillRect(524, 290, 232, 134);
  // Stylized skyline & sun inside 3D viewport
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath(); ctx.arc(640, 340, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1e293b";
  for (let b = 0; b < 9; b++) {
    const bh = 16 + ((b * 13) % 28);
    ctx.fillRect(560 + b * 18, 370 - bh, 12, bh);
  }
  // Right Inspector Panel
  ctx.fillStyle = "#152339";
  ctx.fillRect(764, 290, 88, 134);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#38bdf8" : "#818cf8";
    ctx.fillRect(772, 302 + i * 19, 36 + ((i * 17) % 34), 9);
  }
  // Multi-track Video / Shader Timeline
  ctx.fillStyle = "#0e192b";
  ctx.fillRect(524, 432, 328, 70);
  ctx.fillStyle = "#0ea5e9"; ctx.fillRect(532, 442, 196, 14);
  ctx.fillStyle = "#a855f7"; ctx.fillRect(734, 442, 108, 14);
  ctx.fillStyle = "#f59e0b"; ctx.fillRect(532, 462, 144, 14);
  ctx.fillStyle = "#10b981"; ctx.fillRect(682, 462, 150, 14);
  ctx.fillStyle = "#f43f5e"; ctx.fillRect(532, 482, 248, 12);

  // 4b. Secondary Vertical Portrait Code/Terminal Monitor UI (x: 860..1024 -> u: 0.84..1.00)
  ctx.fillStyle = "#0b111d";
  ctx.fillRect(860, 256, 164, 256);
  ctx.fillStyle = "#162235";
  ctx.fillRect(864, 260, 156, 18);
  const codePalette = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#e2e8f0", "#f472b6"];
  for (let line = 0; line < 18; line++) {
    const ly = 286 + line * 12;
    const indent = (line % 4 === 1 || line % 4 === 2) ? 14 : 0;
    ctx.fillStyle = "#475569";
    ctx.fillRect(870, ly, 10, 6);
    ctx.fillStyle = codePalette[line % codePalette.length];
    ctx.fillRect(886 + indent, ly, 26 + ((line * 19) % 44), 6);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(920 + indent + ((line * 7) % 18), ly, 30 + ((line * 11) % 36), 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
