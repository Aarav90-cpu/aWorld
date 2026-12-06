import * as THREE from "three";

function createFallbackTex(r: number, g: number, b: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function finalizeCanvasTex(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-Resolution ICAO / FAA Runway 18 / 36 Procedural Surface Texture (512 x 2048):
 * - UV.x: across runway width (0 = west edge, 1 = east edge)
 * - UV.y: along full 304m runway length (0 = south threshold 36, 1 = north threshold 18)
 * Includes grooved asphalt aggregate, rubber touchdown tire skids, yellow blast-pad chevrons,
 * 12-bar piano-key thresholds, bold "18" and "36" numerals, aiming points, touchdown-zone bars,
 * dashed centerline, and continuous side boundary stripes!
 */
export function createAirportRunwayTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTex(56, 60, 68);
  }
  const w = 512;
  const h = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTex(56, 60, 68);

  // 1. Rich grooved aviation asphalt base
  ctx.fillStyle = "#2b2f36";
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal friction grooves & subtle asphalt aggregate speckle
  for (let y = 0; y < h; y += 4) {
    const lum = 40 + ((Math.sin(y * 0.37) * 0.5 + 0.5) * 10);
    ctx.fillStyle = `rgba(${lum}, ${lum + 3}, ${lum + 8}, 0.25)`;
    ctx.fillRect(0, y, w, 2);
  }
  for (let i = 0; i < 6500; i++) {
    const px = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * w;
    const py = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1 * h;
    const bright = i % 3 === 0 ? 74 : 26;
    ctx.fillStyle = `rgba(${bright}, ${bright + 2}, ${bright + 5}, 0.16)`;
    ctx.fillRect(px, py, 2, 2);
  }

  // 2. Shoulder asphalt strips outside outer edge lines (slightly weathered lighter concrete-asphalt shoulders)
  ctx.fillStyle = "#3b4048";
  ctx.fillRect(0, 0, 28, h);
  ctx.fillRect(w - 28, 0, 28, h);

  // Diagonal yellow shoulder chevrons along edges
  ctx.strokeStyle = "#d9a726";
  ctx.lineWidth = 4;
  for (let y = 40; y < h - 40; y += 64) {
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(24, y + 18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w - 4, y);
    ctx.lineTo(w - 24, y + 18);
    ctx.stroke();
  }

  // 3. Realistic rubber tire touchdown skid zones (soft dark dual landing-gear tracks)
  const drawSkidZone = (centerY: number) => {
    for (const side of [-1, 1]) {
      const gx = w * 0.5 + side * 44;
      const grad = ctx.createRadialGradient(gx, centerY, 8, gx, centerY, 175);
      grad.addColorStop(0, "rgba(10, 12, 16, 0.58)");
      grad.addColorStop(0.55, "rgba(14, 16, 20, 0.28)");
      grad.addColorStop(1, "rgba(14, 16, 20, 0)");
      ctx.fillStyle = grad;
      ctx.save();
      ctx.translate(gx, centerY);
      ctx.scale(0.32, 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, 165, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };
  drawSkidZone(430);
  drawSkidZone(h - 430);

  // 4. Yellow Blast-Pad Chevrons at both outer runway ends
  const drawBlastPad = (yStart: number, dir: 1 | -1) => {
    ctx.strokeStyle = "#f2b824";
    ctx.lineWidth = 10;
    for (let k = 0; k < 2; k++) {
      const tipY = yStart + dir * (22 + k * 42);
      ctx.beginPath();
      ctx.moveTo(42, tipY + dir * 32);
      ctx.lineTo(w * 0.5, tipY);
      ctx.lineTo(w - 42, tipY + dir * 32);
      ctx.stroke();
    }
  };
  drawBlastPad(8, 1);
  drawBlastPad(h - 8, -1);

  // 5. Crisp White Continuous Side Edge Lines
  ctx.fillStyle = "#f2f4f7";
  ctx.fillRect(32, 92, 10, h - 184);
  ctx.fillRect(w - 42, 92, 10, h - 184);

  // 6. Piano-Key Threshold Stripes + Runway Numerals ("18" top / "36" bottom) + Aiming & Touchdown Bars
  const drawRunwayEnd = (isTop: boolean) => {
    ctx.save();
    if (!isTop) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }

    // Threshold transverse bar
    ctx.fillStyle = "#f4f6f9";
    ctx.fillRect(32, 92, w - 64, 10);

    // 12 crisp piano-key threshold stripes (6 left + 6 right of center gap)
    const barW = 18;
    const barH = 112;
    const barY = 112;
    for (let i = 0; i < 5; i++) {
      const xL = 56 + i * 34;
      const xR = w - 56 - barW - i * 34;
      ctx.fillRect(xL, barY, barW, barH);
      ctx.fillRect(xR, barY, barW, barH);
    }

    // Giant ICAO runway designation numerals ("18" at north end, "36" at south end)
    ctx.save();
    ctx.translate(w * 0.5, 294);
    ctx.fillStyle = "#f6f8fb";
    ctx.font = "900 108px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.scale(0.86, 1.22);
    ctx.fillText(isTop ? "18" : "36", 0, 0);
    ctx.restore();

    // Aiming Point Twin Wide White Blocks
    ctx.fillStyle = "#f4f6f9";
    ctx.fillRect(88, 396, 54, 140);
    ctx.fillRect(w - 142, 396, 54, 140);

    // Touchdown Zone Markings (3-bar then 2-bar then 1-bar sets)
    const drawTDZ = (yPos: number, count: number) => {
      for (let i = 0; i < count; i++) {
        ctx.fillRect(72 + i * 24, yPos, 14, 72);
        ctx.fillRect(w - 86 - i * 24, yPos, 14, 72);
      }
    };
    drawTDZ(586, 3);
    drawTDZ(706, 2);
    drawTDZ(820, 1);

    ctx.restore();
  };
  drawRunwayEnd(true);
  drawRunwayEnd(false);

  // 7. Bold White Dashed Runway Centerline
  ctx.fillStyle = "#f5f7fa";
  for (let y = 372; y < h - 372; y += 98) {
    ctx.fillRect(w * 0.5 - 8, y, 16, 56);
  }

  return finalizeCanvasTex(canvas, maxAnisotropy, false);
}

/**
 * Multi-Slab Brushed Poured-Concrete Airport Apron Texture (1024 x 1024, tiled):
 * Realistic concrete expansion joints, subtle per-slab tone variation, aggregate grain & light oil weathering!
 */
export function createAirportConcreteApronTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTex(178, 176, 170);
  }
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTex(178, 176, 170);

  const tiles = 8;
  const step = size / tiles;

  // Individual poured concrete slabs with realistic subtle warm-cool shade variance
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      const h = ((Math.sin(gx * 37.1 + gy * 91.7) * 43758.5453) % 1 + 1) % 1;
      const base = Math.round(170 + (h - 0.5) * 20);
      ctx.fillStyle = `rgb(${base + 3}, ${base + 1}, ${base - 4})`;
      ctx.fillRect(gx * step, gy * step, step, step);
    }
  }

  // Subtle brushed concrete micro-grain
  for (let i = 0; i < 12000; i++) {
    const px = ((Math.sin(i * 19.31) * 43758.5453) % 1 + 1) % 1 * size;
    const py = ((Math.sin(i * 73.17) * 43758.5453) % 1 + 1) % 1 * size;
    const v = i % 2 === 0 ? 220 : 120;
    ctx.fillStyle = `rgba(${v}, ${v}, ${v - 5}, 0.09)`;
    ctx.fillRect(px, py, 3, 2);
  }

  // Dark tarred expansion joint seams between poured concrete slabs
  ctx.strokeStyle = "rgba(56, 58, 62, 0.72)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle light bevel next to every expansion seam
  ctx.strokeStyle = "rgba(235, 234, 228, 0.28)";
  ctx.lineWidth = 2;
  for (let i = 0; i < tiles; i++) {
    const p = i * step + 3;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  return finalizeCanvasTex(canvas, maxAnisotropy, true);
}

/**
 * Aviation Asphalt Taxiway Texture (512 x 512, tiled along V):
 * Dark asphalt + crisp black-cased aviation yellow centerline + double yellow shoulder lines!
 */
export function createAirportTaxiwayTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTex(54, 58, 64);
  }
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTex(54, 58, 64);

  ctx.fillStyle = "#31363f";
  ctx.fillRect(0, 0, size, size);

  // Fine asphalt texture speckle
  for (let i = 0; i < 4000; i++) {
    const px = ((Math.sin(i * 15.7) * 43758.5453) % 1 + 1) % 1 * size;
    const py = ((Math.sin(i * 89.3) * 43758.5453) % 1 + 1) % 1 * size;
    const c = i % 2 === 0 ? 78 : 28;
    ctx.fillStyle = `rgba(${c}, ${c + 2}, ${c + 5}, 0.16)`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Double yellow taxiway shoulder boundary lines on left & right edges
  ctx.fillStyle = "#eab308";
  ctx.fillRect(24, 0, 7, size);
  ctx.fillRect(36, 0, 7, size);
  ctx.fillRect(size - 31, 0, 7, size);
  ctx.fillRect(size - 43, 0, 7, size);

  // High-contrast black-bordered FAA yellow taxiway centerline
  ctx.fillStyle = "#111317";
  ctx.fillRect(size * 0.5 - 14, 0, 28, size);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(size * 0.5 - 8, 0, 16, size);

  return finalizeCanvasTex(canvas, maxAnisotropy, true);
}

/**
 * Illuminated 4-Panel Airport Terminal & Runway Guidance Sign Atlas (1024 x 512):
 * - Top-Left (u: 0..0.5, v: 0.5..1): TERMINAL 1 • INTERNATIONAL
 * - Top-Right (u: 0.5..1, v: 0.5..1): TERMINAL 2 • DOMESTIC & GATES
 * - Bottom-Left (u: 0..0.5, v: 0..0.5): AURORA INTERNATIONAL AIRPORT
 * - Bottom-Right (u: 0.5..1, v: 0..0.5): TAXIWAY A | 18-36 HOLD SHORT
 */
export function createAirportSignageTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackTex(16, 40, 82);
  }
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallbackTex(16, 40, 82);

  const drawTerminalPanel = (
    ox: number,
    oy: number,
    pw: number,
    ph: number,
    title: string,
    subtitle: string,
    accent: string,
  ) => {
    const grad = ctx.createLinearGradient(ox, oy, ox + pw, oy + ph);
    grad.addColorStop(0, "#0b1933");
    grad.addColorStop(1, "#162f58");
    ctx.fillStyle = grad;
    ctx.fillRect(ox, oy, pw, ph);

    ctx.fillStyle = accent;
    ctx.fillRect(ox, oy, pw, 14);
    ctx.fillRect(ox, oy + ph - 10, pw, 10);

    // Stylized airplane icon on left
    ctx.save();
    ctx.translate(ox + 64, oy + ph * 0.5);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(-10, -24);
    ctx.lineTo(-16, -24);
    ctx.lineTo(-2, -4);
    ctx.lineTo(-22, -4);
    ctx.lineTo(-28, -14);
    ctx.lineTo(-33, -14);
    ctx.lineTo(-29, 0);
    ctx.lineTo(-33, 14);
    ctx.lineTo(-28, 14);
    ctx.lineTo(-22, 4);
    ctx.lineTo(-2, 4);
    ctx.lineTo(-16, 24);
    ctx.lineTo(-10, 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 54px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(title, ox + 114, oy + ph * 0.42, pw - 132);

    ctx.fillStyle = accent;
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(subtitle, ox + 116, oy + ph * 0.72, pw - 134);

    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 4;
    ctx.strokeRect(ox + 4, oy + 4, pw - 8, ph - 8);
  };

  // Top-left & Top-right (Three.js UV v=0.5..1.0 corresponds to Canvas y=0..256)
  drawTerminalPanel(0, 0, 512, 256, "TERMINAL 1", "INTERNATIONAL • GATES G1–G4", "#38bdf8");
  drawTerminalPanel(512, 0, 512, 256, "TERMINAL 2", "REGIONAL & EXPRESS • GATES G5–G8", "#facc15");

  // Bottom-left (Canvas y=256..512 => UV v=0..0.5)
  drawTerminalPanel(0, 256, 512, 256, "AURORA INT'L", "AIRPORT • SHUTTLE & TAXIWAYS", "#22d3ee");

  // Bottom-right: Authentic FAA Red/White Runway Hold + Black/Yellow Taxiway Guidance Sign
  ctx.fillStyle = "#b91c1c";
  ctx.fillRect(512, 256, 256, 256);
  ctx.fillStyle = "#111827";
  ctx.fillRect(768, 256, 256, 256);
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 10;
  ctx.strokeRect(776, 264, 240, 240);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 76px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("18-36", 640, 384);

  ctx.fillStyle = "#facc15";
  ctx.font = "900 104px system-ui, -apple-system, sans-serif";
  ctx.fillText("A", 896, 384);

  return finalizeCanvasTex(canvas, maxAnisotropy, false);
}
