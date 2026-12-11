import { describe, expect, it } from 'vitest';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  clampStickerPosition,
  denormalizePoint,
  getStrokeSvgPath,
  normalizePoint,
  popLastStroke,
} from './canvas';
import type { CanvasStroke } from '@/types/mochi';

describe('canvas helpers', () => {
  it('normalizes and denormalizes coordinates across viewports', () => {
    const rect = { left: 20, top: 40, width: 500, height: 375 };
    const norm = normalizePoint(270, 227.5, rect, 0.7);
    expect(norm.x).toBe(CANVAS_WIDTH / 2);
    expect(norm.y).toBe(CANVAS_HEIGHT / 2);
    expect(norm.p).toBe(0.7);

    const denorm = denormalizePoint(norm, 320, 240);
    expect(denorm.x).toBe(160);
    expect(denorm.y).toBe(120);
  });

  it('clamps out-of-bounds pointer events safely', () => {
    const rect = { left: 100, top: 100, width: 200, height: 200 };
    const pt = normalizePoint(50, 999, rect);
    expect(pt.x).toBe(0);
    expect(pt.y).toBe(CANVAS_HEIGHT);
  });

  it('generates valid SVG path data from a stroke', () => {
    const stroke: CanvasStroke = {
      id: 's1',
      color: '#2D2926',
      size: 10,
      authorId: 'u1',
      points: [
        { x: 100, y: 100, p: 0.5 },
        { x: 140, y: 120, p: 0.6 },
        { x: 190, y: 150, p: 0.6 },
      ],
    };
    const path = getStrokeSvgPath(stroke);
    expect(path.startsWith('M ')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
  });

  it('pops the last stroke safely without mutating input', () => {
    const strokes: CanvasStroke[] = [
      { id: '1', color: '#000', size: 6, authorId: 'u1', points: [] },
      { id: '2', color: '#000', size: 6, authorId: 'u1', points: [] },
    ];
    const undone = popLastStroke(strokes);
    expect(undone).toHaveLength(1);
    expect(undone[0].id).toBe('1');
    expect(strokes).toHaveLength(2);
    expect(popLastStroke([])).toEqual([]);
  });

  it('clamps sticker coordinates inside the sticky note bounds', () => {
    const clamped = clampStickerPosition({
      id: 'st1',
      path: 'room/stickers/a.webp',
      x: -50,
      y: 900,
      width: 200,
      height: 150,
      rotation: 4,
    });
    expect(clamped.x).toBe(16);
    expect(clamped.y).toBe(CANVAS_HEIGHT - 150 - 16);
  });
});
