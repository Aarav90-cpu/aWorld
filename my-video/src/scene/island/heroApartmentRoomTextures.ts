import * as THREE from "three";

function createFallback(r: number, g: number, b: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeat: boolean,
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
 * 1024x1024 Warm Honey-Oak Plank Hardwood Floor Texture (tiled cleanly across the 6th-floor apartment):
 * Staggered wood planks, natural warm-amber tone variance, fine wood grain fibers, and crisp plank bevel seams.
 */
export function createHardwoodFloorTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallback(168, 122, 78);
  }
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallback(168, 122, 78);

  const plankRows = 8;
  const plankCols = 3;
  const rowH = size / plankRows;
  const colW = size / plankCols;

  for (let r = 0; r < plankRows; r++) {
    const offset = ((r % 3) * colW) / 3;
    for (let c = -1; c <= plankCols; c++) {
      const px = c * colW + offset;
      const py = r * rowH;
      const h = ((Math.sin(r * 31.7 + c * 97.3) * 43758.5453) % 1 + 1) % 1;
      const red = Math.round(166 + (h - 0.5) * 28);
      const grn = Math.round(122 + (h - 0.5) * 22);
      const blu = Math.round(78 + (h - 0.5) * 16);

      const grad = ctx.createLinearGradient(px, py, px + colW, py + rowH);
      grad.addColorStop(0, `rgb(${red + 6}, ${grn + 5}, ${blu + 3})`);
      grad.addColorStop(0.5, `rgb(${red}, ${grn}, ${blu})`);
      grad.addColorStop(1, `rgb(${red - 8}, ${grn - 6}, ${blu - 5})`);
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, colW, rowH);

      // Fine longitudinal oak wood-grain streaks
      for (let g = 0; g < 18; g++) {
        const gy = py + (g / 18) * rowH + ((Math.sin(g * 13.7 + r * 5.1) * 0.5 + 0.5) * 4);
        ctx.strokeStyle = g % 3 === 0 ? "rgba(74, 46, 22, 0.16)" : "rgba(232, 198, 152, 0.12)";
        ctx.lineWidth = g % 4 === 0 ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(px, gy);
        ctx.bezierCurveTo(
          px + colW * 0.33,
          gy + Math.sin(g + r) * 3.2,
          px + colW * 0.66,
          gy - Math.cos(g + c) * 3.0,
          px + colW,
          gy,
        );
        ctx.stroke();
      }

      // Crisp plank bevel seam
      ctx.strokeStyle = "rgba(52, 32, 16, 0.52)";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px, py, colW, rowH);
    }
  }

  return finalizeTexture(canvas, maxAnisotropy, true);
}

/**
 * 1024x512 4-Panel Interior Art, Woven Rug & Widescreen Monitor Atlas:
 * - Top-Left (u: 0..0.5, v: 0.5..1): Mid-Century Coastal Sunset Canvas Painting
 * - Top-Right (u: 0.5..1, v: 0.5..1): Minimalist Sage & Gold Bauhaus Framed Art
 * - Bottom-Left (u: 0..0.5, v: 0..0.5): Woven Geometric Cream & Terracotta Area Rug
 * - Bottom-Right (u: 0.5..1, v: 0..0.5): Sleek Dark Creative Studio Monitor Display
 */
export function createRoomArtAtlasTexture(maxAnisotropy = 16): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallback(215, 206, 194);
  }
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return createFallback(215, 206, 194);

  // 1. TOP-LEFT (Canvas y: 0..256 => UV v: 0.5..1.0): Coastal Sunset Abstract Canvas
  const g1 = ctx.createLinearGradient(0, 0, 0, 256);
  g1.addColorStop(0, "#1c3b57");
  g1.addColorStop(0.45, "#e07a5f");
  g1.addColorStop(0.75, "#f2cc8f");
  g1.addColorStop(1, "#264653");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "#f4a261";
  ctx.beginPath();
  ctx.arc(256, 134, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1d3557";
  ctx.beginPath();
  ctx.moveTo(0, 205);
  ctx.quadraticCurveTo(140, 152, 270, 192);
  ctx.quadraticCurveTo(395, 224, 512, 168);
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // 2. TOP-RIGHT (Canvas y: 0..256, x: 512..1024): Minimalist Architectural Bauhaus Art
  ctx.fillStyle = "#f5efe6";
  ctx.fillRect(512, 0, 512, 256);
  ctx.fillStyle = "#52796f";
  ctx.beginPath();
  ctx.arc(680, 145, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c86d51";
  ctx.fillRect(720, 44, 150, 168);
  ctx.strokeStyle = "#1f2937";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(825, 128, 62, Math.PI * 0.2, Math.PI * 1.65);
  ctx.stroke();

  // 3. BOTTOM-LEFT (Canvas y: 256..512 => UV v: 0..0.5): Woven Berber / Geometric Area Rug
  ctx.fillStyle = "#e8dfd1";
  ctx.fillRect(0, 256, 512, 256);
  ctx.strokeStyle = "#b56547";
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 276, 464, 216);
  ctx.strokeStyle = "#3d5a58";
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 294, 428, 180);
  // Subtle geometric diamond trellis weave
  ctx.strokeStyle = "rgba(92, 68, 52, 0.34)";
  ctx.lineWidth = 3;
  for (let gx = 64; gx <= 448; gx += 64) {
    for (let gy = 316; gy <= 452; gy += 56) {
      ctx.beginPath();
      ctx.moveTo(gx, gy - 22);
      ctx.lineTo(gx + 26, gy);
      ctx.lineTo(gx, gy + 22);
      ctx.lineTo(gx - 26, gy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // 4. BOTTOM-RIGHT (Canvas y: 256..512, x: 512..1024): Creative Studio Widescreen Monitor UI
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(512, 256, 512, 256);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(528, 272, 480, 24);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(534, 308, 275, 138);
  const mg = ctx.createLinearGradient(534, 308, 809, 446);
  mg.addColorStop(0, "#0ea5e9");
  mg.addColorStop(1, "#1e3a8a");
  ctx.fillStyle = mg;
  ctx.fillRect(534, 308, 275, 138);
  // Right inspector sidebar + timeline bar
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(822, 308, 178, 138);
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(534, 460, 466, 16);
  ctx.fillStyle = "#22d3ee";
  ctx.fillRect(534, 484, 320, 14);

  return finalizeTexture(canvas, maxAnisotropy, false);
}
