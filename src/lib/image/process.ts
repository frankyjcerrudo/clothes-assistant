"use client";

export interface ProcessedImage {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

export interface DominantColor {
  hex: string;
  name: string;
}

export function isAcceptedImageFile(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  if (!file.type) {
    return /\.(jpe?g|png|webp|heic|heif|avif|gif)$/i.test(file.name);
  }
  return false;
}

async function loadImageSource(
  blob: Blob
): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("No se pudo leer la imagen."));
    el.src = objectUrl;
  });

  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => URL.revokeObjectURL(objectUrl),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("No se pudo exportar la imagen."));
        }
      },
      mimeType,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("No se pudo convertir la imagen."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("Error leyendo la imagen."));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

async function loadImageUrlSource(imageUrl: string): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const isSvg = imageUrl.startsWith("data:image/svg+xml");

  if (!isSvg) {
    try {
      const response = await fetch(imageUrl, { mode: "cors" });
      if (response.ok) {
        const blob = await response.blob();
        return await loadImageSource(blob);
      }
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    if (!imageUrl.startsWith("data:")) {
      el.crossOrigin = "anonymous";
    }
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("No se pudo preparar la imagen para la IA."));
    el.src = imageUrl;
  });

  return {
    source: img,
    width: img.naturalWidth || 512,
    height: img.naturalHeight || 640,
    cleanup: () => {},
  };
}

export async function rasterizeToPngDataUrl(
  imageUrl: string,
  maxDim = 1024
): Promise<string> {
  const isSvg = imageUrl.startsWith("data:image/svg+xml");
  const { source, width, height, cleanup } = await loadImageUrlSource(imageUrl);

  try {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("No se pudo inicializar el lienzo.");
    }

    if (isSvg) {
      ctx.fillStyle = "#F7F6F3";
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(source, 0, 0, targetW, targetH);
    const pngBlob = await canvasToBlob(canvas, "image/png", 0.92);
    return blobToDataUrl(pngBlob);
  } finally {
    cleanup();
  }
}

export async function rotateImageDataUrl(
  imageUrl: string,
  degrees: 90 | 180 | 270 = 90,
  preserveAlpha = false,
  maxDim = 1280
): Promise<string> {
  const { source, width, height, cleanup } = await loadImageUrlSource(imageUrl);

  try {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const srcW = Math.max(1, Math.round(width * scale));
    const srcH = Math.max(1, Math.round(height * scale));
    const swapAxes = degrees === 90 || degrees === 270;

    const canvas = document.createElement("canvas");
    canvas.width = swapAxes ? srcH : srcW;
    canvas.height = swapAxes ? srcW : srcH;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("No se pudo inicializar el lienzo.");
    }

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);

    let blob: Blob;
    if (preserveAlpha) {
      blob = await canvasToBlob(canvas, "image/png", 0.92);
    } else {
      try {
        blob = await canvasToBlob(canvas, "image/webp", 0.92);
        if (blob.type !== "image/webp") {
          blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
        }
      } catch {
        blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      }
    }

    return blobToDataUrl(blob);
  } finally {
    cleanup();
  }
}

export async function normalizeAndCompressImage(
  file: File,
  maxDim = 1280
): Promise<ProcessedImage> {
  const { source, width, height, cleanup } = await loadImageSource(file);
  try {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("No se pudo inicializar el lienzo de imagen.");
    }
    ctx.drawImage(source, 0, 0, targetW, targetH);

    let blob: Blob;
    try {
      blob = await canvasToBlob(canvas, "image/webp", 0.9);
      if (blob.type !== "image/webp") {
        blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
      }
    } catch {
      blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
    }

    const dataUrl = await blobToDataUrl(blob);
    return { dataUrl, blob, width: targetW, height: targetH };
  } finally {
    cleanup();
  }
}

export async function trimTransparentPadding(
  blob: Blob,
  marginRatio = 0.06
): Promise<string> {
  const { source, width, height, cleanup } = await loadImageSource(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return blobToDataUrl(blob);
    }

    ctx.drawImage(source, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x++) {
        const alpha = data[rowOffset + x * 4 + 3];
        if (alpha > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      return blobToDataUrl(blob);
    }

    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const pad = Math.round(Math.max(boxW, boxH) * marginRatio);

    const outW = boxW + pad * 2;
    const outH = boxH + pad * 2;

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) {
      return blobToDataUrl(blob);
    }

    outCtx.drawImage(canvas, minX, minY, boxW, boxH, pad, pad, boxW, boxH);
    const trimmedBlob = await canvasToBlob(outCanvas, "image/png", 0.92);
    return blobToDataUrl(trimmedBlob);
  } finally {
    cleanup();
  }
}

export async function removeGarmentBackground(
  inputBlob: Blob,
  onProgress?: (pct: number, label: string) => void
): Promise<string> {
  const { removeBackground } = await import("@imgly/background-removal");

  const resultBlob = await removeBackground(inputBlob, {
    model: "isnet_quint8",
    output: {
      format: "image/png",
      quality: 0.92,
    },
    progress: (key, current, total) => {
      if (!onProgress) return;
      const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
      const pct = Math.round(ratio * 100);
      if (key.startsWith("fetch")) {
        onProgress(pct, "Descargando modelo de recorte (solo la primera vez)...");
      } else if (key.startsWith("compute")) {
        onProgress(pct, "Recortando fondo...");
      } else {
        onProgress(pct, "Preparando imagen...");
      }
    },
  });

  onProgress?.(98, "Ajustando encuadre...");
  const trimmedDataUrl = await trimTransparentPadding(resultBlob, 0.06);
  onProgress?.(100, "Fondo recortado");
  return trimmedDataUrl;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }

  return [h * 60, s, l];
}

function colorNameFromRgb(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);

  if (l < 0.16) return "Negro";
  if (l > 0.9 && s < 0.25) return "Blanco";
  if (s < 0.12) {
    if (l < 0.35) return "Gris oscuro";
    if (l < 0.72) return "Gris";
    return "Gris claro";
  }

  if (h >= 20 && h < 52) {
    if (l > 0.68 && s < 0.48) return "Beige";
    if (l < 0.36) return "Marrón";
    if (s > 0.45 && l > 0.42 && l < 0.64) return "Terracota";
    if (h >= 40) return "Mostaza";
    return "Camel";
  }

  if (h >= 52 && h < 70) {
    return l > 0.62 ? "Amarillo" : "Mostaza";
  }

  if (h >= 70 && h < 165) {
    if (h < 105 && l < 0.46) return "Verde oliva";
    return l < 0.32 ? "Verde oscuro" : "Verde";
  }

  if (h >= 165 && h < 200) {
    return "Turquesa";
  }

  if (h >= 200 && h < 255) {
    if (l < 0.28) return "Azul marino";
    if (l > 0.7) return "Azul celeste";
    return "Azul";
  }

  if (h >= 255 && h < 310) {
    return l < 0.35 ? "Berenjena" : "Malva";
  }

  if (h >= 310 && h < 345) {
    return l > 0.66 ? "Rosa" : "Burdeos";
  }

  // Red zone (345..360 or 0..20)
  if (l < 0.35) return "Burdeos";
  if (l > 0.68) return "Rosa";
  return "Rojo";
}

export async function extractDominantColor(
  dataUrl: string
): Promise<DominantColor> {
  const blob = await dataUrlToBlob(dataUrl);
  const { source, width, height, cleanup } = await loadImageSource(blob);
  try {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { hex: "#8A857C", name: "Gris" };
    }

    ctx.drawImage(source, 0, 0, width, height, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const buckets = new Map<
      string,
      { count: number; rSum: number; gSum: number; bSum: number }
    >();

    // Ignore outer 10% margin to focus on the garment center
    const start = Math.floor(size * 0.1);
    const end = Math.ceil(size * 0.9);

    for (let y = start; y < end; y++) {
      for (let x = start; x < end; x++) {
        const idx = (y * size + x) * 4;
        const a = data[idx + 3];
        if (a < 200) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        const rq = Math.floor(r / 24);
        const gq = Math.floor(g / 24);
        const bq = Math.floor(b / 24);
        const key = `${rq},${gq},${bq}`;

        const existing = buckets.get(key);
        if (existing) {
          existing.count += 1;
          existing.rSum += r;
          existing.gSum += g;
          existing.bSum += b;
        } else {
          buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
        }
      }
    }

    let best: { count: number; rSum: number; gSum: number; bSum: number } | null =
      null;
    for (const bucket of buckets.values()) {
      if (!best || bucket.count > best.count) {
        best = bucket;
      }
    }

    if (!best) {
      return { hex: "#8A857C", name: "Gris" };
    }

    const r = Math.round(best.rSum / best.count);
    const g = Math.round(best.gSum / best.count);
    const b = Math.round(best.bSum / best.count);

    return {
      hex: rgbToHex(r, g, b),
      name: colorNameFromRgb(r, g, b),
    };
  } finally {
    cleanup();
  }
}
