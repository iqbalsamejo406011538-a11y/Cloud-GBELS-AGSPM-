/**
 * Utility functions for digital signatures and official rubber stamps:
 * 1. 100% Automatic White / Off-White Paper Background Elimination (Zero Background Box / Frame)
 * 2. Ink color tinting (Blue Ballpoint / Fountain Pen, Deep Black Ink, Official Green, Stamp Violet / Red)
 * 3. Contrast enhancement & anti-aliased edge smoothing for realistic pen & seal look
 * 4. Auto-crop / trim transparent borders
 */

export interface ProcessSignatureOptions {
  threshold?: number; // 0-255 luminance cutoff (default 205)
  contrast?: number; // 1.0 - 2.5 (default 1.4)
  inkColor?: 'original' | 'blue' | 'black' | 'green' | 'violet' | 'red';
  autoTrim?: boolean;
}

export function processSignatureImage(
  dataUrl: string,
  options: ProcessSignatureOptions = {}
): Promise<string> {
  const {
    threshold = 205,
    contrast = 1.4,
    inkColor = 'original',
    autoTrim = true
  } = options;

  return new Promise((resolve) => {
    if (!dataUrl) {
      resolve('');
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;

        if (!width || !height) {
          resolve(dataUrl);
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        // Ensure transparent start
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;

        // Color maps for realistic ink tinting
        const inkPalettes: Record<string, [number, number, number]> = {
          blue: [16, 68, 172],      // Classic royal blue fountain/ballpoint pen
          black: [20, 20, 24],      // Deep dense black ink
          green: [4, 120, 87],      // Official government emerald green ink
          violet: [107, 33, 168],   // Official rubber stamp violet/purple
          red: [220, 38, 38]        // Official rubber stamp red
        };

        const targetInk = inkPalettes[inkColor];

        // Track bounding box for auto-trim
        let minX = width;
        let minY = height;
        let maxX = 0;
        let maxY = 0;
        let hasInk = false;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          // If already completely transparent, skip
          if (a === 0) continue;

          // Perceived luminance (0 = black, 255 = pure white)
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          if (lum >= threshold) {
            // Paper background: MUST BE 100% TRANSPARENT (NO GREY BOX OR FRAME)
            data[i + 3] = 0;
          } else {
            // Ink pixel
            // Calculate ink strength from 0 (at threshold) to 1 (pure dark ink)
            const inkStrength = (threshold - lum) / threshold;

            // Cut off microscopic scanner noise/haze
            if (inkStrength < 0.04) {
              data[i + 3] = 0;
              continue;
            }

            // Apply contrast curve for crisp, realistic ink strokes
            const enhancedStrength = Math.min(1, Math.pow(inkStrength, 1 / contrast));
            const finalAlpha = Math.min(255, Math.round(255 * enhancedStrength));

            if (finalAlpha <= 2) {
              data[i + 3] = 0;
              continue;
            }

            const pixelIdx = i / 4;
            const px = pixelIdx % width;
            const py = Math.floor(pixelIdx / width);

            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
            hasInk = true;

            if (targetInk) {
              // Tint with authentic pen / stamp ink color
              data[i] = targetInk[0];
              data[i + 1] = targetInk[1];
              data[i + 2] = targetInk[2];
              data[i + 3] = finalAlpha;
            } else {
              // Retain original color but eliminate any paper background influence
              data[i + 3] = finalAlpha;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        // Auto-trim to tight bounding box with a 4px breathing margin
        if (autoTrim && hasInk && maxX > minX && maxY > minY) {
          const pad = 4;
          const cropX = Math.max(0, minX - pad);
          const cropY = Math.max(0, minY - pad);
          const cropW = Math.min(width - cropX, (maxX - minX) + pad * 2);
          const cropH = Math.min(height - cropY, (maxY - minY) + pad * 2);

          // Constrain max dimension to 500px for crisp quality and minimal storage footprint (<30KB)
          const MAX_DIM = 500;
          let outW = cropW;
          let outH = cropH;
          if (cropW > MAX_DIM || cropH > MAX_DIM) {
            if (cropW > cropH) {
              outW = MAX_DIM;
              outH = Math.round((cropH * MAX_DIM) / cropW);
            } else {
              outH = MAX_DIM;
              outW = Math.round((cropW * MAX_DIM) / cropH);
            }
          }

          const trimmedCanvas = document.createElement('canvas');
          trimmedCanvas.width = outW;
          trimmedCanvas.height = outH;
          const trimCtx = trimmedCanvas.getContext('2d');
          if (trimCtx) {
            trimCtx.clearRect(0, 0, outW, outH);
            trimCtx.imageSmoothingEnabled = true;
            trimCtx.imageSmoothingQuality = 'high';
            trimCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
            resolve(trimmedCanvas.toDataURL('image/png'));
            return;
          }
        }

        // Fallback for non-trimmed canvas: scale down if needed
        const MAX_DIM = 500;
        if (width > MAX_DIM || height > MAX_DIM) {
          const scaledCanvas = document.createElement('canvas');
          const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
          scaledCanvas.width = Math.round(width * scale);
          scaledCanvas.height = Math.round(height * scale);
          const sCtx = scaledCanvas.getContext('2d');
          if (sCtx) {
            sCtx.clearRect(0, 0, scaledCanvas.width, scaledCanvas.height);
            sCtx.imageSmoothingEnabled = true;
            sCtx.imageSmoothingQuality = 'high';
            sCtx.drawImage(canvas, 0, 0, scaledCanvas.width, scaledCanvas.height);
            resolve(scaledCanvas.toDataURL('image/png'));
            return;
          }
        }

        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        console.error('Error processing signature image:', err);
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

