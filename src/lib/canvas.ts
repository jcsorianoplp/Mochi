import { getStroke } from 'perfect-freehand';
import type { CanvasPoint, CanvasState, CanvasSticker, CanvasStroke } from '@/types/mochi';

export const CANVAS_WIDTH = 1000;
export const CANVAS_HEIGHT = 750;

export const INK_COLORS = [
  { name: 'Charcoal', value: '#2D2926' },
  { name: 'Strawberry', value: '#E46E7D' },
  { name: 'Matcha', value: '#4D8B6F' },
  { name: 'Sky', value: '#5B8FB9' },
  { name: 'Honey', value: '#D98A3D' },
  { name: 'Plum', value: '#8E6AA8' },
] as const;

export const PAPER_COLORS = [
  { name: 'Cream', value: '#FFFDF5' },
  { name: 'Butter', value: '#FFF8D6' },
  { name: 'Blush', value: '#FFF0F2' },
  { name: 'Mint', value: '#F0FAF5' },
  { name: 'Lavender', value: '#F5F1FC' },
] as const;

export const BRUSH_SIZES = [
  { name: 'Fine', value: 6 },
  { name: 'Medium', value: 12 },
  { name: 'Bold', value: 22 },
] as const;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizePoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  pressure = 0.5
): CanvasPoint {
  const safeW = rect.width > 0 ? rect.width : 1;
  const safeH = rect.height > 0 ? rect.height : 1;
  const x = clamp(((clientX - rect.left) / safeW) * CANVAS_WIDTH, 0, CANVAS_WIDTH);
  const y = clamp(((clientY - rect.top) / safeH) * CANVAS_HEIGHT, 0, CANVAS_HEIGHT);
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    p: Math.round(clamp(pressure || 0.5, 0.1, 1) * 100) / 100,
  };
}

export function denormalizePoint(
  point: CanvasPoint,
  targetWidth: number,
  targetHeight: number
): { x: number; y: number } {
  return {
    x: (point.x / CANVAS_WIDTH) * targetWidth,
    y: (point.y / CANVAS_HEIGHT) * targetHeight,
  };
}

export function getSvgPathFromStroke(strokePoints: number[][]): string {
  if (!strokePoints.length) return '';

  const d = strokePoints.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...strokePoints[0], 'Q'] as (string | number)[]
  );

  d.push('Z');
  return d.join(' ');
}

export function getStrokeSvgPath(
  stroke: CanvasStroke,
  targetWidth = CANVAS_WIDTH,
  targetHeight = CANVAS_HEIGHT
): string {
  const scaleX = targetWidth / CANVAS_WIDTH;
  const scaleY = targetHeight / CANVAS_HEIGHT;
  const avgScale = (scaleX + scaleY) / 2;

  const inputPoints = stroke.points.map((pt) => [
    pt.x * scaleX,
    pt.y * scaleY,
    pt.p ?? 0.5,
  ]);

  const outline = getStroke(inputPoints, {
    size: (stroke.isEraser ? stroke.size * 2 : stroke.size) * avgScale,
    thinning: stroke.isEraser ? 0 : 0.45,
    smoothing: 0.55,
    streamline: 0.45,
    simulatePressure: stroke.points.every((pt) => pt.p === undefined || pt.p === 0.5),
  });

  return getSvgPathFromStroke(outline);
}

export function popLastStroke(strokes: CanvasStroke[]): CanvasStroke[] {
  if (strokes.length === 0) return strokes;
  return strokes.slice(0, -1);
}

export function clampStickerPosition(sticker: CanvasSticker): CanvasSticker {
  const width = clamp(sticker.width, 80, 420);
  const height = clamp(sticker.height, 80, 420);
  return {
    ...sticker,
    width,
    height,
    x: clamp(sticker.x, 16, CANVAS_WIDTH - width - 16),
    y: clamp(sticker.y, 16, CANVAS_HEIGHT - height - 16),
  };
}

export function renderCanvasToContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: Pick<CanvasState, 'paper_color' | 'strokes' | 'stickers'>,
  loadedImages: Record<string, HTMLImageElement>,
  includeDotGrid = true
): void {
  const scaleX = width / CANVAS_WIDTH;
  const scaleY = height / CANVAS_HEIGHT;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = state.paper_color || '#FFFDF5';
  ctx.fillRect(0, 0, width, height);

  if (includeDotGrid) {
    ctx.fillStyle = 'rgba(45, 41, 38, 0.08)';
    const step = 36 * ((scaleX + scaleY) / 2);
    for (let gx = step / 2; gx < width; gx += step) {
      for (let gy = step / 2; gy < height; gy += step) {
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(1, 1.2 * scaleX), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (const sticker of state.stickers) {
    const img = loadedImages[sticker.id];
    const sx = sticker.x * scaleX;
    const sy = sticker.y * scaleY;
    const sw = sticker.width * scaleX;
    const sh = sticker.height * scaleY;
    const pad = 8 * scaleX;

    ctx.save();
    ctx.translate(sx + sw / 2, sy + sh / 2);
    ctx.rotate((sticker.rotation * Math.PI) / 180);

    ctx.shadowColor = 'rgba(45, 41, 38, 0.14)';
    ctx.shadowBlur = 10 * scaleX;
    ctx.shadowOffsetY = 4 * scaleY;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-sw / 2 - pad, -sh / 2 - pad, sw + pad * 2, sh + pad * 2.6);

    ctx.shadowColor = 'transparent';
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
    } else {
      ctx.fillStyle = '#F3ECE2';
      ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
    }
    ctx.restore();
  }

  for (const stroke of state.strokes) {
    const pathString = getStrokeSvgPath(stroke, width, height);
    if (!pathString || typeof Path2D === 'undefined') continue;
    const path = new Path2D(pathString);
    ctx.fillStyle = stroke.isEraser ? state.paper_color || '#FFFDF5' : stroke.color;
    ctx.fill(path);
  }
}

export async function compressImageFile(
  file: File,
  maxDimension = 512
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image'));
      el.src = imageUrl;
    });

    const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      offscreen.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('Failed to encode image'))),
        'image/webp',
        0.84
      );
    });

    const dataUrl = offscreen.toDataURL('image/webp', 0.84);
    return { blob, dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
