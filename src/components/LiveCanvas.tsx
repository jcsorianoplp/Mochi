'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Eraser,
  Eye,
  ImagePlus,
  Palette,
  Pencil,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  BRUSH_SIZES,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  INK_COLORS,
  PAPER_COLORS,
  clampStickerPosition,
  compressImageFile,
  computeCanvasViewport,
  normalizePoint,
  popLastStroke,
  renderCanvasToContext,
} from '@/lib/canvas';
import { formatRelativeTime } from '@/lib/time';
import { WIDGET_SURFACE_META } from '@/lib/widgets';
import type {
  CanvasPoint,
  CanvasState,
  CanvasSticker,
  CanvasStroke,
  RoomMember,
  WidgetSize,
  WidgetSurface,
} from '@/types/mochi';

interface LiveCanvasProps {
  canvasState: CanvasState;
  me: RoomMember;
  partner: RoomMember | null;
  demoMode?: boolean;
  size?: WidgetSize;
  surface?: WidgetSurface;
  showDotGrid?: boolean;
  forceDrawMode?: boolean;
  onModeChange?: (mode: 'view' | 'draw') => void;
  onCommitState: (next: CanvasState, reason?: 'stroke' | 'other') => void;
  onBroadcastStroke: (stroke: CanvasStroke) => void;
  onUploadSticker: (
    file: Blob,
    stickerId: string
  ) => Promise<{ path: string; signedUrl: string }>;
  onSaveToFridge: (pngBlob: Blob, dataUrl: string) => Promise<void>;
  resolveStickerUrl: (path: string) => Promise<string | null>;
}

export function LiveCanvas({
  canvasState,
  me,
  partner,
  demoMode = false,
  size = 'standard',
  surface = 'default',
  showDotGrid = true,
  forceDrawMode = false,
  onModeChange,
  onCommitState,
  onBroadcastStroke,
  onUploadSticker,
  onSaveToFridge,
  resolveStickerUrl,
}: LiveCanvasProps) {
  const [mode, setMode] = useState<'view' | 'draw'>('view');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].value);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1].value);
  const [isEraser, setIsEraser] = useState(false);
  const [savingFridge, setSavingFridge] = useState(false);
  const [uploadingSticker, setUploadingSticker] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [activeStroke, setActiveStroke] = useState<CanvasStroke | null>(null);
  const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);
  const [containerBox, setContainerBox] = useState<{ w: number; h: number }>({
    w: 400,
    h: 300,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [, setImageRenderTick] = useState(0);

  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;

  useEffect(() => {
    if (forceDrawMode) {
      setMode('draw');
      onModeChange?.('draw');
    }
  }, [forceDrawMode, onModeChange]);

  function updateMode(next: 'view' | 'draw') {
    setMode(next);
    onModeChange?.(next);
  }

  // Load any sticker images referenced in canvasState
  useEffect(() => {
    let cancelled = false;

    async function loadMissingStickers() {
      for (const sticker of canvasState.stickers) {
        if (loadedImagesRef.current[sticker.id]) continue;
        let src = sticker.dataUrl || null;
        if (!src && sticker.path && !demoMode) {
          src = await resolveStickerUrl(sticker.path);
        }
        if (!src || cancelled) continue;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!cancelled) setImageRenderTick((t) => t + 1);
        };
        img.src = src;
        loadedImagesRef.current[sticker.id] = img;
      }
    }

    loadMissingStickers();
    return () => {
      cancelled = true;
    };
  }, [canvasState.stickers, demoMode, resolveStickerUrl]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    setContainerBox((prev) =>
      Math.abs(prev.w - rect.width) < 1 && Math.abs(prev.h - rect.height) < 1
        ? prev
        : { w: rect.width, h: rect.height }
    );

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const combinedStrokes = activeStroke
      ? [...canvasState.strokes, activeStroke]
      : canvasState.strokes;

    renderCanvasToContext(
      ctx,
      targetW,
      targetH,
      {
        paper_color: canvasState.paper_color,
        strokes: combinedStrokes,
        stickers: canvasState.stickers,
      },
      loadedImagesRef.current,
      showDotGrid
    );
  }, [activeStroke, canvasState, showDotGrid]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(el);
    return () => observer.disconnect();
  }, [redraw]);

  function getUpdatedByLabel(): string {
    if (!canvasState.updated_by) return 'Blank sticky note';
    const who =
      canvasState.updated_by === me.user_id
        ? 'You'
        : partner?.display_name || 'Partner';
    return `${who} · ${formatRelativeTime(canvasState.updated_at)}`;
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (mode !== 'draw' || draggingStickerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const point: CanvasPoint = normalizePoint(e.clientX, e.clientY, rect, e.pressure);

    setActiveStroke({
      id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      points: [point, { ...point }],
      color: inkColor,
      size: brushSize,
      isEraser,
      authorId: me.user_id,
    });
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (mode !== 'draw' || !activeStroke) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const point = normalizePoint(e.clientX, e.clientY, rect, e.pressure);
    setActiveStroke((prev) =>
      prev ? { ...prev, points: [...prev.points, point] } : null
    );
  }

  function handlePointerUp() {
    if (!activeStroke) return;
    const completed = activeStroke;
    setActiveStroke(null);

    const nextState: CanvasState = {
      ...canvasState,
      strokes: [...canvasState.strokes, completed],
      updated_by: me.user_id,
      updated_at: new Date().toISOString(),
    };
    onCommitState(nextState, 'stroke');
    onBroadcastStroke(completed);
  }

  function handleUndo() {
    if (canvasState.strokes.length === 0) return;
    onCommitState(
      {
        ...canvasState,
        strokes: popLastStroke(canvasState.strokes),
        updated_by: me.user_id,
        updated_at: new Date().toISOString(),
      },
      'other'
    );
  }

  function handleClear() {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 2500);
      return;
    }
    setConfirmClear(false);
    onCommitState(
      {
        ...canvasState,
        strokes: [],
        stickers: [],
        updated_by: me.user_id,
        updated_at: new Date().toISOString(),
      },
      'other'
    );
  }

  function handleCyclePaper() {
    const idx = PAPER_COLORS.findIndex((p) => p.value === canvasState.paper_color);
    const nextColor = PAPER_COLORS[(idx + 1) % PAPER_COLORS.length].value;
    onCommitState(
      {
        ...canvasState,
        paper_color: nextColor,
        updated_by: me.user_id,
        updated_at: new Date().toISOString(),
      },
      'other'
    );
  }

  async function handleStickerSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingSticker(true);
    try {
      const compressed = await compressImageFile(file, 512);
      const stickerId = `stk-${Date.now()}`;
      const maxDim = 220;
      const ratio = Math.min(maxDim / compressed.width, maxDim / compressed.height);
      const w = Math.round(compressed.width * ratio);
      const h = Math.round(compressed.height * ratio);

      let path = '';
      let signedUrl = compressed.dataUrl;

      if (!demoMode) {
        const uploaded = await onUploadSticker(compressed.blob, stickerId);
        path = uploaded.path;
        signedUrl = uploaded.signedUrl;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => setImageRenderTick((t) => t + 1);
      img.src = signedUrl;
      loadedImagesRef.current[stickerId] = img;

      const sticker: CanvasSticker = clampStickerPosition({
        id: stickerId,
        path,
        dataUrl: demoMode ? compressed.dataUrl : undefined,
        x: (CANVAS_WIDTH - w) / 2,
        y: (CANVAS_HEIGHT - h) / 2,
        width: w,
        height: h,
        rotation: Math.round((Math.random() - 0.5) * 10),
      });

      onCommitState(
        {
          ...canvasState,
          stickers: [...canvasState.stickers, sticker],
          updated_by: me.user_id,
          updated_at: new Date().toISOString(),
        },
        'stroke'
      );
    } finally {
      setUploadingSticker(false);
    }
  }

  function handleRemoveSticker(stickerId: string) {
    onCommitState(
      {
        ...canvasState,
        stickers: canvasState.stickers.filter((s) => s.id !== stickerId),
        updated_by: me.user_id,
        updated_at: new Date().toISOString(),
      },
      'other'
    );
  }

  async function handleSaveFridge() {
    setSavingFridge(true);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = CANVAS_WIDTH;
      exportCanvas.height = CANVAS_HEIGHT;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) return;

      renderCanvasToContext(
        ctx,
        CANVAS_WIDTH,
        CANVAS_HEIGHT,
        canvasState,
        loadedImagesRef.current,
        showDotGrid
      );

      const dataUrl = exportCanvas.toDataURL('image/png');
      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to export PNG'))),
          'image/png'
        );
      });

      await onSaveToFridge(blob, dataUrl);
    } finally {
      setSavingFridge(false);
    }
  }

  const heightClass =
    size === 'compact'
      ? 'min-h-[205px] max-h-[300px]'
      : size === 'expanded'
      ? 'min-h-[320px]'
      : 'min-h-[245px]';

  const vp = computeCanvasViewport(containerBox.w, containerBox.h);

  return (
    <section
      style={{
        backgroundColor: surfaceMeta.bg,
        borderColor: surfaceMeta.border,
      }}
      className={`flex-1 flex flex-col border rounded-[26px] shadow-[0_14px_32px_-18px_rgba(45,41,38,0.18)] overflow-hidden relative ${heightClass}`}
    >
      {/* Top sticky-note bar */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#EAE2D6]/70 bg-[#FAF7F2]/75 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#F4A5AE] ring-2 ring-[#F4A5AE]/30 shrink-0" />
          <div className="min-w-0 flex items-baseline gap-1.5 truncate">
            <span className="text-xs font-bold text-[#2D2926] shrink-0">
              Fridge Sticky Note
            </span>
            <span className="text-[11px] text-[#7C726A] truncate">
              · {getUpdatedByLabel()}
            </span>
          </div>
        </div>

        {/* View / Draw segmented toggle */}
        <div className="inline-flex p-0.5 rounded-full bg-[#EAE2D6]/70 shrink-0">
          <button
            type="button"
            onClick={() => updateMode('view')}
            className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition ${
              mode === 'view'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A]'
            }`}
          >
            <Eye className="w-3 h-3" />
            View
          </button>
          <button
            type="button"
            onClick={() => updateMode('draw')}
            className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition ${
              mode === 'draw'
                ? 'bg-[#2D2926] text-[#FAF7F2] shadow-2xs'
                : 'text-[#7C726A]'
            }`}
          >
            <Pencil className="w-3 h-3" />
            Draw
          </button>
        </div>
      </div>

      {/* Canvas area */}
      <div
        ref={containerRef}
        className="relative flex-1 w-full select-none overflow-hidden"
        style={{ backgroundColor: canvasState.paper_color || '#FFFDF5' }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full block ${
            mode === 'draw' ? 'cursor-crosshair touch-none' : 'touch-pan-y'
          }`}
        />

        {/* Uniform-scaled sticker drag handles in Draw Mode */}
        {mode === 'draw' &&
          canvasState.stickers.map((sticker) => {
            const leftPx = vp.offsetX + sticker.x * vp.scale;
            const topPx = vp.offsetY + sticker.y * vp.scale;
            const widthPx = sticker.width * vp.scale;
            const heightPx = sticker.height * vp.scale;

            return (
              <div
                key={sticker.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const container = containerRef.current;
                  if (!container) return;
                  const rect = container.getBoundingClientRect();
                  const norm = normalizePoint(e.clientX, e.clientY, rect);
                  dragOffsetRef.current = {
                    dx: norm.x - sticker.x,
                    dy: norm.y - sticker.y,
                  };
                  setDraggingStickerId(sticker.id);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (draggingStickerId !== sticker.id) return;
                  const container = containerRef.current;
                  if (!container) return;
                  const rect = container.getBoundingClientRect();
                  const norm = normalizePoint(e.clientX, e.clientY, rect);
                  const moved = clampStickerPosition({
                    ...sticker,
                    x: norm.x - dragOffsetRef.current.dx,
                    y: norm.y - dragOffsetRef.current.dy,
                  });
                  onCommitState(
                    {
                      ...canvasState,
                      stickers: canvasState.stickers.map((s) =>
                        s.id === sticker.id ? moved : s
                      ),
                      updated_by: me.user_id,
                      updated_at: new Date().toISOString(),
                    },
                    'other'
                  );
                }}
                onPointerUp={() => setDraggingStickerId(null)}
                style={{
                  left: `${leftPx}px`,
                  top: `${topPx}px`,
                  width: `${widthPx}px`,
                  height: `${heightPx}px`,
                }}
                className="absolute border border-dashed border-[#E46E7D]/80 rounded-lg cursor-grab active:cursor-grabbing touch-none"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveSticker(sticker.id);
                  }}
                  aria-label="Remove sticker"
                  className="absolute -top-3 -right-3 w-7 h-7 rounded-full bg-[#2D2926] text-white flex items-center justify-center shadow-xs"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

        {/* Empty hint */}
        {canvasState.strokes.length === 0 &&
          canvasState.stickers.length === 0 &&
          !activeStroke && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <p className="font-hand text-2xl text-[#7C726A]/80">
                Leave a little heart, note, or doodle…
              </p>
              <p className="text-[11px] text-[#7C726A]/70 mt-1">
                Tap <span className="font-semibold">Draw</span> above to start sketching
              </p>
            </div>
          )}
      </div>

      {/* Draw Toolbar (scroll-safe on narrow phones + 40px touch hit targets) */}
      {mode === 'draw' && (
        <div className="px-3 py-2 border-t border-[#EAE2D6]/80 bg-[#FAF7F2] flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            {/* Colors + Eraser */}
            <div className="flex items-center gap-1 shrink-0">
              {INK_COLORS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  aria-label={color.name}
                  onClick={() => {
                    setInkColor(color.value);
                    setIsEraser(false);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                >
                  <span
                    className={`w-6 h-6 rounded-full border-2 block transition ${
                      !isEraser && inkColor === color.value
                        ? 'border-[#2D2926] scale-110'
                        : 'border-white shadow-2xs'
                    }`}
                    style={{ backgroundColor: color.value }}
                  />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsEraser((v) => !v)}
                aria-label="Eraser"
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition ${
                  isEraser
                    ? 'bg-[#2D2926] text-white border-[#2D2926]'
                    : 'bg-[#FFFDF9] text-[#2D2926] border-[#EAE2D6]'
                }`}
              >
                <Eraser className="w-4 h-4" />
              </button>
            </div>

            {/* Brush sizes */}
            <div className="flex items-center gap-1 shrink-0">
              {BRUSH_SIZES.map((b) => (
                <button
                  key={b.name}
                  type="button"
                  aria-label={`${b.name} brush`}
                  onClick={() => setBrushSize(b.value)}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border transition ${
                    brushSize === b.value
                      ? 'bg-[#2D2926] border-[#2D2926]'
                      : 'bg-[#FFFDF9] border-[#EAE2D6]'
                  }`}
                >
                  <span
                    className="rounded-full block"
                    style={{
                      width: Math.max(4, b.value * 0.65),
                      height: Math.max(4, b.value * 0.65),
                      backgroundColor: brushSize === b.value ? '#FAF7F2' : '#2D2926',
                    }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={canvasState.strokes.length === 0}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center gap-1 disabled:opacity-45"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleCyclePaper}
                title="Change sticky note tint"
                aria-label="Change sticky note tint"
                className="w-9 h-9 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[#2D2926] flex items-center justify-center"
              >
                <Palette className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingSticker}
                title="Add photo sticker"
                aria-label="Add photo sticker"
                className="w-9 h-9 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[#2D2926] flex items-center justify-center disabled:opacity-50"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleStickerSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear canvas"
                className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition ${
                  confirmClear
                    ? 'bg-[#E46E7D] text-white border-[#E46E7D]'
                    : 'bg-[#FFFDF9] text-[#7C726A] border-[#EAE2D6]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {confirmClear ? 'Tap to Clear' : ''}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveFridge}
              disabled={savingFridge}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition disabled:opacity-60"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#F4A5AE]" />
              {savingFridge ? 'Saving...' : 'Save to Fridge'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}