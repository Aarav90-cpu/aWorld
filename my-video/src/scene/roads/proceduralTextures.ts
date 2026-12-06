import * as THREE from "three";

/**
 * High-resolution procedural realistic asphalt, botanical foliage/flower textures,
 * and 4-lane illuminated tunnel LED gantry signage generated deterministically on HTML5 <canvas>
 * (zero external image assets!). All textures enable full trilinear mipmaps + 16x anisotropic
 * filtering to eliminate texture crawling/shimmering at grazing road angles.
 */

function createFallbackTexture(r: number, g: number, b: number, a: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 1024x1024 tileable ultra-realistic highway asphalt texture with multi-scale crushed basalt/granite
 * aggregate stones, subtle bitumen tonal variation, fine mineral flecks, and micro-pores.
 * Configured with trilinear mipmaps + `anisotropy = 16` to completely prevent road shimmering/crawling!
 */
export function createRealisticAsphaltTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTexture(48, 50, 54, 255);
  }
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTexture(48, 50, 54, 255);

  const rand = seededRand(42071);

  // Rich neutral dark-charcoal asphalt bitumen base
  ctx.fillStyle = "#32353a";
  ctx.fillRect(0, 0, size, size);

  // 1. Subtle large-scale weathered bitumen roller patches (seamless wrap via 3x3 tiling)
  for (let i = 0; i < 64; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 45 + rand() * 95;
    const shade = Math.round(40 + rand() * 24);
    const alpha = 0.08 + rand() * 0.12;
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const px = x + ox;
        const py = y + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
        grad.addColorStop(0, `rgba(${shade}, ${shade + 1}, ${shade + 3}, ${alpha})`);
        grad.addColorStop(1, `rgba(${shade}, ${shade + 1}, ${shade + 3}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Pixel-level crushed granite & basalt aggregate stones (realistic multi-grain tarmac!)
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;

  // Fine continuous mineral sand matrix
  for (let i = 0; i < d.length; i += 4) {
    const n1 = rand();
    const n2 = rand();
    const grain = (n1 - 0.5) * 26 + (n2 > 0.94 ? 22 : n2 < 0.06 ? -18 : 0);
    d[i] = Math.max(14, Math.min(130, d[i] + grain));
    d[i + 1] = Math.max(15, Math.min(132, d[i + 1] + grain));
    d[i + 2] = Math.max(17, Math.min(136, d[i + 2] + grain + 1));
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // 3. Medium crushed stone chips (2–4.5px dark basalt, mid-slate & pale quartz aggregate flecks)
  for (let i = 0; i < 9500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.1 + rand() * 2.4;
    const ry = 0.9 + rand() * 2.0;
    const rot = rand() * Math.PI;
    const pick = rand();
    let rCol: number;
    let gCol: number;
    let bCol: number;
    if (pick < 0.42) {
      // Dark wet basalt chip
      const v = Math.round(22 + rand() * 18);
      rCol = v;
      gCol = v + 1;
      bCol = v + 3;
    } else if (pick < 0.84) {
      // Medium slate aggregate
      const v = Math.round(52 + rand() * 26);
      rCol = v;
      gCol = v + 1;
      bCol = v + 3;
    } else {
      // Subtle pale quartz/feldspar glints (authentic sunlit road sparkle!)
      const v = Math.round(88 + rand() * 34);
      rCol = v + 2;
      gCol = v + 1;
      bCol = v;
    }
    ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${0.55 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Subtle longitudinal paving roller micro-streaks + rare hairline bitumen seal cracks
  ctx.strokeStyle = "rgba(18, 20, 23, 0.24)";
  ctx.lineWidth = 1.4;
  for (let c = 0; c < 14; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rand() - 0.5) * 28;
      cy += 8 + rand() * 22;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x512 alpha-cutout botanical leafy sprig texture with central woody stem,
 * branching petioles, and 13 crisp individual serrated elliptical leaves with veins
 * and realistic deep-forest-to-sunlit-olive tonal variation.
 */
export function createLeafSprigTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTexture(48, 108, 44, 255);
  }
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTexture(48, 108, 44, 255);

  ctx.clearRect(0, 0, size, size);

  // Subtle central twig & side stems
  ctx.lineCap = "round";
  ctx.strokeStyle = "#4b3826";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.quadraticCurveTo(size * 0.48, size * 0.52, size * 0.51, size * 0.14);
  ctx.stroke();

  const drawSingleLeaf = (
    cx: number,
    cy: number,
    len: number,
    wid: number,
    angle: number,
    tone: number,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Petiole stem
    ctx.strokeStyle = "#4d3d26";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -14);
    ctx.stroke();

    // Natural deep-forest to sunlit-olive leaf gradient (realistic, never neon!)
    const grad = ctx.createLinearGradient(0, 0, 0, -len);
    const gBase = Math.round(72 + tone * 28);
    const gMid = Math.round(112 + tone * 38);
    const gTip = Math.round(146 + tone * 38);
    grad.addColorStop(0.0, `rgb(${Math.round(28 + tone * 14)}, ${gBase}, ${Math.round(24 + tone * 10)})`);
    grad.addColorStop(0.55, `rgb(${Math.round(48 + tone * 24)}, ${gMid}, ${Math.round(32 + tone * 14)})`);
    grad.addColorStop(1.0, `rgb(${Math.round(86 + tone * 30)}, ${gTip}, ${Math.round(44 + tone * 16)})`);

    // Serrated botanical leaf blade silhouette
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const teeth = 7;
    for (let i = 1; i <= teeth; i++) {
      const f = i / teeth;
      const profile = Math.sin(f * Math.PI) * (1.0 - 0.15 * f);
      const y = -f * len;
      const xOut = wid * profile;
      const xIn = wid * profile * 0.87;
      ctx.lineTo(xOut, y + len * 0.045);
      ctx.lineTo(xIn, y);
    }
    ctx.lineTo(0, -len * 1.04);
    for (let i = teeth; i >= 1; i--) {
      const f = i / teeth;
      const profile = Math.sin(f * Math.PI) * (1.0 - 0.15 * f);
      const y = -f * len;
      const xOut = -wid * profile;
      const xIn = -wid * profile * 0.87;
      ctx.lineTo(xIn, y);
      ctx.lineTo(xOut, y + len * 0.045);
    }
    ctx.closePath();
    ctx.fill();

    // Dark subtle rim for crisp leaf separation
    ctx.strokeStyle = "rgba(16, 36, 14, 0.58)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Central midrib & pinnate leaf veins
    ctx.strokeStyle = "rgba(155, 198, 98, 0.52)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -len * 0.92);
    ctx.stroke();

    ctx.lineWidth = 1.25;
    for (let v = 1; v <= 5; v++) {
      const vf = v / 6.2;
      const vy = -vf * len;
      const vw = wid * Math.sin(vf * Math.PI) * 0.72;
      ctx.beginPath();
      ctx.moveTo(0, vy);
      ctx.lineTo(vw, vy - len * 0.11);
      ctx.moveTo(0, vy);
      ctx.lineTo(-vw, vy - len * 0.11);
      ctx.stroke();
    }

    ctx.restore();
  };

  const leaves: [number, number, number, number, number, number][] = [
    [0.50, 0.86, 134, 48, -0.95, 0.15],
    [0.50, 0.84, 138, 50, 0.92, 0.25],
    [0.49, 0.72, 154, 56, -0.78, 0.35],
    [0.51, 0.70, 152, 54, 0.80, 0.45],
    [0.49, 0.56, 158, 58, -0.68, 0.55],
    [0.51, 0.54, 160, 56, 0.66, 0.62],
    [0.49, 0.40, 146, 52, -0.58, 0.72],
    [0.51, 0.38, 144, 52, 0.56, 0.80],
    [0.50, 0.26, 130, 46, -0.42, 0.88],
    [0.51, 0.25, 128, 45, 0.44, 0.92],
    [0.50, 0.17, 120, 43, 0.02, 0.98],
    [0.44, 0.62, 114, 42, -1.25, 0.42],
    [0.56, 0.58, 116, 42, 1.22, 0.50],
  ];

  for (const [nx, ny, len, wid, ang, tone] of leaves) {
    drawSingleLeaf(nx * size, ny * size, len, wid, ang, tone);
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

/**
 * 256x256 alpha-cutout multi-petal ornamental flower cluster texture.
 * Petals are painted bright neutral-white so per-vertex RGB colors tint each cluster
 * richly into cherry-blossom pink, golden-yellow, coral-orange, lavender, or ivory!
 */
export function createFlowerClusterTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTexture(255, 220, 230, 255);
  }
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTexture(255, 220, 230, 255);

  ctx.clearRect(0, 0, size, size);

  const drawBlossom = (cx: number, cy: number, radius: number, petals: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    ctx.fillStyle = "#3c702a";
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2 + 0.4;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.72, radius * 0.24, radius * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      const grad = ctx.createRadialGradient(0, -radius * 0.25, radius * 0.08, 0, -radius * 0.52, radius * 0.65);
      grad.addColorStop(0.0, "#d8d4d2");
      grad.addColorStop(0.35, "#f7f5f4");
      grad.addColorStop(1.0, "#ffffff");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.08);
      ctx.bezierCurveTo(
        radius * 0.46,
        -radius * 0.22,
        radius * 0.44,
        -radius * 0.96,
        0,
        -radius * 1.0,
      );
      ctx.bezierCurveTo(
        -radius * 0.44,
        -radius * 0.96,
        -radius * 0.46,
        -radius * 0.22,
        0,
        -radius * 0.08,
      );
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(120, 110, 115, 0.28)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    const centerGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, radius * 0.26);
    centerGrad.addColorStop(0, "#ffe46b");
    centerGrad.addColorStop(0.7, "#e5a31d");
    centerGrad.addColorStop(1, "rgba(190, 120, 15, 0.2)");
    ctx.fillStyle = centerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  drawBlossom(128, 126, 58, 5, 0.15);
  drawBlossom(68, 86, 40, 5, 0.85);
  drawBlossom(188, 92, 42, 5, -0.45);
  drawBlossom(82, 180, 38, 5, 1.4);
  drawBlossom(176, 176, 40, 5, -1.1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x256 real-life 4-lane highway tunnel overhead LED Variable Message Sign (VMS) texture:
 * - Four distinct lane control bays aligned directly over each of the 4 tunnel lanes!
 * - Luminous glowing emerald-green downward lane-open arrows (↓)
 * - Twin regulatory red-ringed `80` LED speed limit displays with amber radar speed ticks
 * - Center high-contrast `80 KM/H • RADAR` highway tunnel telemetry banner!
 */
export function createTunnelSpeedSignTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTexture(20, 24, 30, 255);
  }
  const w = 1024;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTexture(20, 24, 30, 255);

  // Dark anodized aluminum LED matrix cabinet face
  ctx.fillStyle = "#080b10";
  ctx.fillRect(0, 0, w, h);

  // Subtle LED matrix grid pattern for realistic highway VMS sign look
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  for (let gx = 10; gx < w - 10; gx += 12) {
    for (let gy = 10; gy < h - 10; gy += 12) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // Brushed metallic outer frame bezel
  ctx.strokeStyle = "#3a4554";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Vertical bay dividers separating 4 lanes + central speed telemetry bay
  ctx.strokeStyle = "#1c242f";
  ctx.lineWidth = 4;
  for (const bx of [210, 415, 609, 814]) {
    ctx.beginPath();
    ctx.moveTo(bx, 14);
    ctx.lineTo(bx, h - 14);
    ctx.stroke();
  }

  const drawLaneArrow = (cx: number, cy: number, scale = 1.0) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.shadowColor = "#00ff7f";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#22ff92";
    ctx.beginPath();
    ctx.moveTo(-18, -68);
    ctx.lineTo(18, -68);
    ctx.lineTo(18, 6);
    ctx.lineTo(50, 6);
    ctx.lineTo(0, 74);
    ctx.lineTo(-50, 6);
    ctx.lineTo(-18, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const drawSpeedDial80 = (cx: number, cy: number, radius: number) => {
    ctx.save();
    ctx.shadowColor = "#ff1f1f";
    ctx.shadowBlur = 24;
    ctx.strokeStyle = "#ff2e2e";
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#0b0f15";
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 9, 0, Math.PI * 2);
    ctx.fill();

    // Illuminated amber/red speedometer tick arc
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * 0.82 + (i / 12) * Math.PI * 1.36;
      const r0 = radius - 22;
      const r1 = i % 3 === 0 ? radius - 12 : radius - 16;
      ctx.strokeStyle = i >= 9 ? "#ff4242" : "#ffbe38";
      ctx.lineWidth = i % 3 === 0 ? 3.5 : 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Crisp luminous white LED digits "80"
    ctx.save();
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(radius * 0.92)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("80", cx, cy + 5);
    ctx.restore();
  };

  // Lane 1 (Far Left): Glowing green lane-open arrow
  drawLaneArrow(108, 128, 1.0);

  // Lane 2 (Inner Left): Glowing red-ring 80 Speed Limit LED Sign
  drawSpeedDial80(312, 118, 76);
  ctx.save();
  ctx.shadowColor = "#ffae19";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#ffc745";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("KM/H", 312, 224);
  ctx.restore();

  // Center Tunnel Radar & Headlights Telemetry Bay
  ctx.save();
  ctx.shadowColor = "#ffaa1d";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#ffbf36";
  ctx.font = "900 30px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("LIMIT 80", 512, 74);
  ctx.fillStyle = "#52f7ff";
  ctx.shadowColor = "#24e0ff";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("RADAR ACTIVE", 512, 132);
  ctx.fillStyle = "#22ff92";
  ctx.shadowColor = "#00ff7f";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("4 LANES OPEN", 512, 188);
  ctx.restore();

  // Lane 3 (Inner Right): Glowing red-ring 80 Speed Limit LED Sign
  drawSpeedDial80(712, 118, 76);
  ctx.save();
  ctx.shadowColor = "#ffae19";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#ffc745";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("KM/H", 712, 224);
  ctx.restore();

  // Lane 4 (Far Right): Glowing green lane-open arrow
  drawLaneArrow(916, 128, 1.0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
