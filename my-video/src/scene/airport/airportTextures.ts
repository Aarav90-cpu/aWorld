import * as THREE from "three";

/**
 * Generates a realistic 1024x2048 grooved Runway 18/36 texture with threshold piano keys,
 * painted "18" & "36" designators, aiming point rectangles, touchdown zone markings, dashed centerline,
 * solid white edge lines, and subtle dark rubber touchdown tire-skid zones!
 */
export function createAirportRunwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Dark weathered grooved tarmac base
  ctx.fillStyle = "#2b2e34";
  ctx.fillRect(0, 0, w, h);

  // Fine asphalt grain & longitudinal runway grooving
  for (let i = 0; i < 6500; i++) {
    const gx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const gy = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const x = Math.abs(gx) * w;
    const y = Math.abs(gy) * h;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.09)";
    ctx.fillRect(x, y, 3, 6);
  }

  // Rubber touchdown tire-skid shading near both runway ends
  const drawSkid = (centerY: number) => {
    const g = ctx.createRadialGradient(w * 0.5, centerY, 18, w * 0.5, centerY, 240);
    g.addColorStop(0, "rgba(12, 13, 16, 0.62)");
    g.addColorStop(1, "rgba(12, 13, 16, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(w * 0.24, centerY - 260, w * 0.52, 520);
  };
  drawSkid(440);
  drawSkid(h - 440);

  // Solid crisp white runway edge stripes
  ctx.fillStyle = "#eceff4";
  ctx.fillRect(54, 18, 22, h - 36);
  ctx.fillRect(w - 76, 18, 22, h - 36);

  // Piano-key threshold bars at both ends
  const drawPianoKeys = (yStart: number) => {
    const bars = 10;
    const barW = 36;
    const barH = 148;
    const span = w - 210;
    for (let i = 0; i < bars; i++) {
      if (i === 4 || i === 5) continue; // Center gap
      const bx = 105 + (i / (bars - 1)) * (span - barW);
      ctx.fillRect(bx, yStart, barW, barH);
    }
  };
  drawPianoKeys(34);
  drawPianoKeys(h - 34 - 148);

  // Painted runway designator numbers "18" (North) and "36" (South)
  ctx.save();
  ctx.fillStyle = "#f2f5f9";
  ctx.font = "900 132px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("18", w * 0.5, 278);
  ctx.save();
  ctx.translate(w * 0.5, h - 278);
  ctx.rotate(Math.PI);
  ctx.fillText("36", 0, 0);
  ctx.restore();
  ctx.restore();

  // Wide aiming-point rectangles & touchdown zone pairs
  for (const ty of [430, h - 550]) {
    ctx.fillRect(210, ty, 92, 120);
    ctx.fillRect(w - 302, ty, 92, 120);
  }
  for (const ty of [620, 740, h - 680, h - 800]) {
    ctx.fillRect(240, ty, 44, 62);
    ctx.fillRect(w - 284, ty, 44, 62);
  }

  // Dashed white runway centerline
  for (let y = 390; y < h - 410; y += 116) {
    ctx.fillRect(w * 0.5 - 12, y, 24, 68);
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
 * Generates a realistic 1024x1024 Airport Concrete Apron texture with poured concrete slab expansion joints,
 * subtle weathered oil/tire staining, and crisp micro-aggregate grit.
 */
export function createAirportConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.fillStyle = "#b8b4aa";
  ctx.fillRect(0, 0, size, size);

  const cells = 8;
  const cell = size / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const h = Math.sin((r * 37.1 + c * 19.7) * 12.9898) * 43758.5453;
      const frac = h - Math.floor(h);
      const v = Math.round(176 + (frac - 0.5) * 18);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 7})`;
      ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }

  // Expansion joint tar lines between poured concrete apron slabs
  ctx.strokeStyle = "rgba(48, 47, 44, 0.58)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle aggregate speckle
  for (let i = 0; i < 4000; i++) {
    const x = Math.abs((Math.sin(i * 19.19) * 43758.5453) % 1) * size;
    const y = Math.abs((Math.sin(i * 47.31) * 43758.5453) % 1) * size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(40,40,38,0.08)";
    ctx.fillRect(x, y, 2, 2);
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
 * Generates a crisp 1024x512 Airport Signage Atlas:
 * - Top half (v: 0.5..1.0): "AURORA INT'L • TERMINAL 1"
 * - Bottom half (v: 0.0..0.5): "AURORA INT'L • TERMINAL 2"
 */
export function createAirportSignAtlasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const drawPanel = (y0: number, title: string, accent: string) => {
    const grad = ctx.createLinearGradient(0, y0, w, y0 + 256);
    grad.addColorStop(0, "#0b1a2e");
    grad.addColorStop(1, "#132d4e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, w, 256);

    ctx.fillStyle = accent;
    ctx.fillRect(0, y0, w, 16);
    ctx.fillRect(0, y0 + 240, w, 16);

    ctx.fillStyle = "#93c5fd";
    ctx.font = "700 34px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("AURORA INTERNATIONAL AIRPORT", w * 0.5, y0 + 78);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 84px system-ui, -apple-system, sans-serif";
    ctx.fillText(title, w * 0.5, y0 + 168);
  };

  drawPanel(0, "TERMINAL 1  •  GATES A1–A4", "#38bdf8");
  drawPanel(256, "TERMINAL 2  •  GATES B1–B4", "#fbbf24");

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
