/**
 * Utilities for handling, cropping, compressing, cleaning, and sanitizing
 * Science & Mathematics diagrams on QuestionItem objects.
 */

export interface DiagramPresetItem {
  id: string;
  label: string;
  category: 'Mathematics' | 'Science';
  svg: string;
}

export const QUICK_DIAGRAM_PRESETS: DiagramPresetItem[] = [
  {
    id: 'math-right-triangle',
    category: 'Mathematics',
    label: 'Right Triangle ABC',
    svg: `<svg viewBox="0 0 260 175" xmlns="http://www.w3.org/2000/svg" width="260" height="175"><rect width="260" height="175" fill="#ffffff"/><polygon points="55,140 205,140 55,35" fill="#f8fafc" stroke="#0f172a" stroke-width="2.2"/><polyline points="55,124 71,124 71,140" fill="none" stroke="#0f172a" stroke-width="1.6"/><text x="40" y="34" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f172a">A</text><text x="38" y="152" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f172a">B</text><text x="210" y="152" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f172a">C</text><text x="122" y="158" font-family="sans-serif" font-size="12" fill="#1e293b">b = 4 cm</text><text x="12" y="92" font-family="sans-serif" font-size="12" fill="#1e293b">a = 3 cm</text><text x="140" y="80" font-family="sans-serif" font-size="12" fill="#1e293b">c = ?</text></svg>`
  },
  {
    id: 'math-circle-radius',
    category: 'Mathematics',
    label: 'Circle (Radius & Diameter)',
    svg: `<svg viewBox="0 0 220 180" xmlns="http://www.w3.org/2000/svg" width="220" height="180"><rect width="220" height="180" fill="#ffffff"/><circle cx="110" cy="90" r="64" fill="#f8fafc" stroke="#0f172a" stroke-width="2.2"/><line x1="46" y1="90" x2="174" y2="90" stroke="#0f172a" stroke-width="1.8" stroke-dasharray="4 3"/><line x1="110" y1="90" x2="156" y2="45" stroke="#1d4ed8" stroke-width="2"/><circle cx="110" cy="90" r="3" fill="#0f172a"/><text x="105" y="106" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">O</text><text x="135" y="64" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1d4ed8">r</text><text x="72" y="84" font-family="sans-serif" font-size="11" fill="#334155">Diameter</text></svg>`
  },
  {
    id: 'math-angles-line',
    category: 'Mathematics',
    label: 'Angles on Straight Line',
    svg: `<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg" width="260" height="150"><rect width="260" height="150" fill="#ffffff"/><line x1="25" y1="118" x2="235" y2="118" stroke="#0f172a" stroke-width="2.2"/><line x1="130" y1="118" x2="195" y2="35" stroke="#0f172a" stroke-width="2.2"/><path d="M 102 118 A 28 28 0 0 1 147 96" fill="none" stroke="#1e40af" stroke-width="1.6"/><path d="M 147 96 A 28 28 0 0 1 158 118" fill="none" stroke="#047857" stroke-width="1.6"/><circle cx="130" cy="118" r="3" fill="#0f172a"/><text x="22" y="136" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">A</text><text x="125" y="136" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">O</text><text x="228" y="136" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">B</text><text x="198" y="34" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">C</text><text x="92" y="96" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1e40af">x°</text><text x="163" y="106" font-family="sans-serif" font-size="12" font-weight="bold" fill="#047857">60°</text></svg>`
  },
  {
    id: 'math-rectangle',
    category: 'Mathematics',
    label: 'Rectangle (L × W)',
    svg: `<svg viewBox="0 0 260 155" xmlns="http://www.w3.org/2000/svg" width="260" height="155"><rect width="260" height="155" fill="#ffffff"/><rect x="45" y="32" width="170" height="86" fill="#f8fafc" stroke="#0f172a" stroke-width="2.2"/><text x="108" y="136" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">Length = 8 cm</text><text x="8" y="80" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0f172a">4 cm</text></svg>`
  },
  {
    id: 'science-circuit',
    category: 'Science',
    label: 'Simple Electric Circuit',
    svg: `<svg viewBox="0 0 260 165" xmlns="http://www.w3.org/2000/svg" width="260" height="165"><rect width="260" height="165" fill="#ffffff"/><polyline points="55,125 55,40 112,40" fill="none" stroke="#0f172a" stroke-width="2"/><polyline points="148,40 205,40 205,125 145,125" fill="none" stroke="#0f172a" stroke-width="2"/><line x1="125" y1="125" x2="55" y2="125" stroke="#0f172a" stroke-width="2"/><circle cx="130" cy="40" r="16" fill="#fef9c3" stroke="#0f172a" stroke-width="2"/><line x1="120" y1="30" x2="140" y2="50" stroke="#0f172a" stroke-width="1.6"/><line x1="140" y1="30" x2="120" y2="50" stroke="#0f172a" stroke-width="1.6"/><line x1="125" y1="112" x2="125" y2="138" stroke="#0f172a" stroke-width="2.4"/><line x1="137" y1="118" x2="137" y2="132" stroke="#0f172a" stroke-width="3.2"/><text x="115" y="18" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0f172a">Bulb</text><text x="112" y="154" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0f172a">Battery (+ -)</text></svg>`
  },
  {
    id: 'science-plant-cell',
    category: 'Science',
    label: 'Plant Cell Diagram',
    svg: `<svg viewBox="0 0 260 175" xmlns="http://www.w3.org/2000/svg" width="260" height="175"><rect width="260" height="175" fill="#ffffff"/><rect x="35" y="25" width="150" height="125" rx="14" fill="#ecfdf5" stroke="#065f46" stroke-width="3"/><rect x="43" y="33" width="134" height="109" rx="10" fill="#ffffff" stroke="#059669" stroke-width="1.5"/><ellipse cx="122" cy="95" rx="34" ry="26" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.6"/><circle cx="72" cy="64" r="16" fill="#fef3c7" stroke="#b45309" stroke-width="1.8"/><circle cx="72" cy="64" r="5" fill="#92400e"/><ellipse cx="75" cy="118" rx="11" ry="6" fill="#bbf7d0" stroke="#15803d" stroke-width="1.3"/><line x1="88" y1="60" x2="195" y2="45" stroke="#475569" stroke-width="1.1"/><text x="198" y="49" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0f172a">Nucleus</text><line x1="156" y1="95" x2="195" y2="95" stroke="#475569" stroke-width="1.1"/><text x="198" y="99" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0f172a">Vacuole</text><line x1="185" y1="130" x2="195" y2="136" stroke="#475569" stroke-width="1.1"/><text x="198" y="140" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0f172a">Cell Wall</text></svg>`
  }
];

/**
 * Strips any unsafe scripts, event handlers, or foreignObject from an SVG string.
 */
export function sanitizeDiagramSvg(rawSvg?: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  let cleaned = rawSvg.trim();
  if (!cleaned.toLowerCase().includes('<svg')) return '';

  cleaned = cleaned
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  return cleaned;
}

/**
 * Applies mild paper-whitening filter to remove notebook shadows while preserving ink/diagram strokes.
 */
function whitenPaperBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample bright background percentile (~85th percentile luminance)
    const hist = new Uint32Array(256);
    const totalPixels = w * h;
    for (let i = 0; i < d.length; i += 16) {
      const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      hist[lum]++;
    }
    const sampled = Math.max(1, Math.floor(totalPixels / 4));
    let acc = 0;
    let paperWhite = 215;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= sampled * 0.78) {
        paperWhite = Math.max(145, v);
        break;
      }
    }

    const scale = 255 / Math.max(120, paperWhite);
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum >= paperWhite * 0.94) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      } else {
        d[i] = Math.min(255, Math.max(0, Math.round(d[i] * scale * 0.92)));
        d[i + 1] = Math.min(255, Math.max(0, Math.round(d[i + 1] * scale * 0.92)));
        d[i + 2] = Math.min(255, Math.max(0, Math.round(d[i + 2] * scale * 0.92)));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Ignore CORS / canvas readback errors
  }
}

/**
 * Compresses & optimizes a diagram image data URL while keeping crisp line detail for A4 printing.
 */
export function compressDiagramImage(
  dataUrl: string,
  maxDim = 1100,
  cleanWhiteBg = false
): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || dataUrl.startsWith('data:image/svg+xml')) {
      resolve(dataUrl);
      return;
    }

    const img = new Image();
    img.onload = () => {
      let targetW = img.width;
      let targetH = img.height;
      if (targetW > maxDim || targetH > maxDim) {
        if (targetW > targetH) {
          targetH = Math.max(1, Math.round((targetH * maxDim) / targetW));
          targetW = maxDim;
        } else {
          targetW = Math.max(1, Math.round((targetW * maxDim) / targetH));
          targetH = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      if (cleanWhiteBg) {
        whitenPaperBackground(ctx, targetW, targetH);
      }

      resolve(canvas.toDataURL('image/jpeg', 0.91));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Crops a normalized [ymin, xmin, ymax, xmax] (0..1000) bounding box from a scanned page image
 * so any Science or Math diagram on a scanned sheet appears literally as-is.
 */
export function cropNormalizedDiagramBox(
  pageDataUrl: string,
  box: number[],
  cleanWhiteBg = false
): Promise<string> {
  return new Promise((resolve) => {
    if (!pageDataUrl || !Array.isArray(box) || box.length !== 4) {
      resolve('');
      return;
    }

    const [rawYMin, rawXMin, rawYMax, rawXMax] = box.map(n => Number(n));
    if ([rawYMin, rawXMin, rawYMax, rawXMax].some(n => isNaN(n))) {
      resolve('');
      return;
    }

    // Add tiny 1.2% safety margin so axis labels / vertex letters aren't clipped
    const ymin = Math.max(0, Math.min(990, rawYMin - 12));
    const xmin = Math.max(0, Math.min(990, rawXMin - 12));
    const ymax = Math.min(1000, Math.max(ymin + 15, rawYMax + 12));
    const xmax = Math.min(1000, Math.max(xmin + 15, rawXMax + 12));

    const img = new Image();
    img.onload = () => {
      const sx = Math.round((xmin / 1000) * img.width);
      const sy = Math.round((ymin / 1000) * img.height);
      const sw = Math.max(20, Math.round(((xmax - xmin) / 1000) * img.width));
      const sh = Math.max(20, Math.round(((ymax - ymin) / 1000) * img.height));

      const maxOut = 1050;
      let outW = sw;
      let outH = sh;
      if (outW > maxOut || outH > maxOut) {
        if (outW > outH) {
          outH = Math.max(1, Math.round((outH * maxOut) / outW));
          outW = maxOut;
        } else {
          outW = Math.max(1, Math.round((outW * maxOut) / outH));
          outH = maxOut;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      if (cleanWhiteBg) {
        whitenPaperBackground(ctx, outW, outH);
      }

      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve('');
    img.src = pageDataUrl;
  });
}

/**
 * Reads an uploaded image or SVG file into diagram fields.
 */
export function readDiagramFile(
  file: File
): Promise<{ diagramUrl?: string; diagramSvg?: string }> {
  return new Promise((resolve) => {
    const lower = file.name.toLowerCase();
    if (file.type === 'image/svg+xml' || lower.endsWith('.svg')) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        const safe = sanitizeDiagramSvg(text);
        if (safe) {
          resolve({ diagramSvg: safe });
        } else {
          resolve({});
        }
      };
      reader.readAsText(file, 'UTF-8');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const raw = String(reader.result || '');
      if (!raw) {
        resolve({});
        return;
      }
      const compressed = await compressDiagramImage(raw, 1100, false);
      resolve({ diagramUrl: compressed });
    };
    reader.readAsDataURL(file);
  });
}
