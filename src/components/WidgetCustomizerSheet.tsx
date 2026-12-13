'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  LayoutGrid,
  MonitorSmartphone,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import { useAdaptiveViewport } from '@/components/AdaptiveViewportProvider';
import { HomeScreenWidgetGuide } from '@/components/widgets/HomeScreenWidgetGuide';
import {
  BOARD_THEME_META,
  getDefaultWidgetPreferences,
  reorderWidget,
  toggleWidget,
  updateWidgetConfig,
  WIDGET_CATALOG,
  WIDGET_SURFACE_META,
} from '@/lib/widgets';
import type { BoardLayoutMode } from '@/lib/viewport';
import type {
  BoardTheme,
  DensityPreference,
  UserWidgetPreferences,
  WidgetId,
  WidgetSize,
  WidgetSurface,
} from '@/types/mochi';

interface WidgetCustomizerSheetProps {
  open: boolean;
  onClose: () => void;
  prefs: UserWidgetPreferences;
  layoutMode: BoardLayoutMode;
  demoMode?: boolean;
  initialTab?: 'widgets' | 'display' | 'homescreen';
  onChangePrefs: (next: UserWidgetPreferences) => void;
}

const DENSITY_OPTIONS: { value: DensityPreference; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Adapts to your phone/tablet' },
  { value: 'compact', label: 'Compact', hint: 'Fits more on small screens' },
  { value: 'comfortable', label: 'Cozy', hint: 'Balanced spacing' },
  { value: 'spacious', label: 'Spacious', hint: 'Airy padding & larger gaps' },
];

export function WidgetCustomizerSheet({
  open,
  onClose,
  prefs,
  layoutMode,
  demoMode = false,
  initialTab = 'widgets',
  onChangePrefs,
}: WidgetCustomizerSheetProps) {
  const [tab, setTab] = useState<'widgets' | 'display' | 'homescreen'>(initialTab);
  const { metrics, effectiveDensity } = useAdaptiveViewport();

  const sortedWidgets = [...prefs.widgets].sort((a, b) => a.order - b.order);
  const boardWidgets = sortedWidgets.filter((w) => w.id !== 'task_tracker');
  const taskTabWidget = sortedWidgets.find((w) => w.id === 'task_tracker');
  const enabledBoardCount = boardWidgets.filter((w) => w.enabled).length;

  function handleMove(id: WidgetId, dir: 'up' | 'down') {
    const movedBoard = reorderWidget(boardWidgets, id, dir);
    const merged = taskTabWidget
      ? [...movedBoard, { ...taskTabWidget, order: movedBoard.length }]
      : movedBoard;
    onChangePrefs({
      ...prefs,
      widgets: merged.map((item, idx) => ({ ...item, order: idx })),
    });
  }

  function handleToggle(id: WidgetId) {
    onChangePrefs({
      ...prefs,
      widgets: toggleWidget(prefs.widgets, id),
    });
  }

  function handlePatch(
    id: WidgetId,
    patch: {
      size?: WidgetSize;
      surface?: WidgetSurface;
      options?: Record<string, string | number | boolean>;
    }
  ) {
    onChangePrefs({
      ...prefs,
      widgets: updateWidgetConfig(prefs.widgets, id, patch),
    });
  }

  function handleReset() {
    onChangePrefs(getDefaultWidgetPreferences());
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="Customize Mochi"
      maxWidthClass="max-w-md sm:max-w-xl"
      fixedHeight
      headerSlot={
        <div className="flex items-center gap-1 bg-[#F3ECE2] p-1 rounded-2xl overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTab('widgets')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${
              tab === 'widgets'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Widgets
          </button>
          <button
            type="button"
            onClick={() => setTab('display')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${
              tab === 'display'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A]'
            }`}
          >
            <MonitorSmartphone className="w-3.5 h-3.5" />
            Screen
          </button>
          <button
            type="button"
            onClick={() => setTab('homescreen')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${
              tab === 'homescreen'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Phone Widget
          </button>
        </div>
      }
    >
      <div key={tab} className="p-4 space-y-3 animate-panel-reveal">
        {tab === 'widgets' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#7C726A]">
                Reorder, hide/show, resize, and tint every widget on your board.
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#7C726A] hover:text-[#2D2926] flex items-center gap-1 shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="space-y-2.5">
              {boardWidgets.map((widget, idx) => {
                const meta = WIDGET_CATALOG.find((c) => c.id === widget.id);
                if (!meta) return null;
                const isOnlyEnabled = widget.enabled && enabledBoardCount <= 1;

                return (
                  <div
                    key={widget.id}
                    className={`rounded-2xl border p-3 space-y-2.5 transition ${
                      widget.enabled
                        ? 'bg-[#FFFDF9] border-[#EAE2D6]'
                        : 'bg-[#FAF7F2]/80 border-[#EAE2D6]/60 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#2D2926] truncate">
                          {meta.name}
                        </p>
                        <p className="text-[11px] text-[#7C726A] leading-tight">
                          {meta.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMove(widget.id, 'up')}
                          aria-label={`Move ${meta.name} up`}
                          className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center text-[#2D2926] disabled:opacity-35"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === boardWidgets.length - 1}
                          onClick={() => handleMove(widget.id, 'down')}
                          aria-label={`Move ${meta.name} down`}
                          className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center text-[#2D2926] disabled:opacity-35"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isOnlyEnabled}
                          onClick={() => handleToggle(widget.id)}
                          aria-label={
                            widget.enabled ? `Hide ${meta.name}` : `Show ${meta.name}`
                          }
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center transition disabled:opacity-40 ${
                            widget.enabled
                              ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                              : 'bg-[#FAF7F2] text-[#7C726A] border-[#EAE2D6]'
                          }`}
                        >
                          {widget.enabled ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {widget.enabled && (
                      <div className="space-y-2 pt-2 border-t border-[#EAE2D6]/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#7C726A]">
                            Size
                          </span>
                          <div className="inline-flex bg-[#F3ECE2] p-0.5 rounded-xl">
                            {(['compact', 'standard', 'expanded'] as WidgetSize[]).map(
                              (sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => handlePatch(widget.id, { size: sz })}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition ${
                                    widget.size === sz
                                      ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                                      : 'text-[#7C726A]'
                                  }`}
                                >
                                  {sz}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#7C726A]">
                            Tint
                          </span>
                          <div className="flex items-center gap-1.5">
                            {(Object.keys(WIDGET_SURFACE_META) as WidgetSurface[]).map(
                              (surf) => (
                                <button
                                  key={surf}
                                  type="button"
                                  title={WIDGET_SURFACE_META[surf].label}
                                  aria-label={`${meta.name} tint ${WIDGET_SURFACE_META[surf].label}`}
                                  onClick={() => handlePatch(widget.id, { surface: surf })}
                                  style={{
                                    backgroundColor: WIDGET_SURFACE_META[surf].swatch,
                                  }}
                                  className={`w-7 h-7 rounded-full border-2 transition ${
                                    widget.surface === surf
                                      ? 'border-[#2D2926] scale-110'
                                      : 'border-[#DCD2C4]'
                                  }`}
                                />
                              )
                            )}
                          </div>
                        </div>

                        {widget.id === 'canvas' && (
                          <label className="flex items-center justify-between text-[11px] font-semibold text-[#2D2926] pt-0.5 cursor-pointer">
                            <span>Show paper dot grid</span>
                            <input
                              type="checkbox"
                              checked={widget.options?.showDotGrid !== false}
                              onChange={(e) =>
                                handlePatch('canvas', {
                                  options: { showDotGrid: e.target.checked },
                                })
                              }
                              className="w-4 h-4 accent-[#2D2926]"
                            />
                          </label>
                        )}

                        {widget.id === 'mini_note' && (
                          <label className="flex items-center justify-between text-[11px] font-semibold text-[#2D2926] pt-0.5 cursor-pointer">
                            <span>Handwriting note font</span>
                            <input
                              type="checkbox"
                              checked={widget.options?.handwritingFont !== false}
                              onChange={(e) =>
                                handlePatch('mini_note', {
                                  options: { handwritingFont: e.target.checked },
                                })
                              }
                              className="w-4 h-4 accent-[#2D2926]"
                            />
                          </label>
                        )}

                        {widget.id === 'status_pills' && (
                          <label className="flex items-center justify-between text-[11px] font-semibold text-[#2D2926] pt-0.5 cursor-pointer">
                            <span>Wrap pills across rows (instead of scroll)</span>
                            <input
                              type="checkbox"
                              checked={widget.options?.wrapLayout === true}
                              onChange={(e) =>
                                handlePatch('status_pills', {
                                  options: { wrapLayout: e.target.checked },
                                })
                              }
                              className="w-4 h-4 accent-[#2D2926]"
                            />
                          </label>
                        )}

                        {widget.id === 'presence' && (
                          <label className="flex items-center justify-between text-[11px] font-semibold text-[#2D2926] pt-0.5 cursor-pointer">
                            <span>Show partner update timestamp</span>
                            <input
                              type="checkbox"
                              checked={widget.options?.showTimestamp !== false}
                              onChange={(e) =>
                                handlePatch('presence', {
                                  options: { showTimestamp: e.target.checked },
                                })
                              }
                              className="w-4 h-4 accent-[#2D2926]"
                            />
                          </label>
                        )}

                      </div>
                    )}
                  </div>
                );
              })}

              {taskTabWidget && (
                <div className="rounded-2xl border bg-[#FFFDF9] border-[#EAE2D6] p-3 space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#2D2926]">
                        Tasks Tab Appearance
                      </p>
                      <span className="px-2 py-0.5 rounded-full bg-[#F3ECE2] text-[10px] font-bold text-[#7C726A]">
                        Bottom Nav Tab
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7C726A] leading-tight mt-0.5">
                      Shared Task Tracker lives on its own tab below — customize its card tint &amp; counters here.
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#EAE2D6]/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#7C726A]">
                        Card Tint
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(Object.keys(WIDGET_SURFACE_META) as WidgetSurface[]).map(
                          (surf) => (
                            <button
                              key={surf}
                              type="button"
                              title={WIDGET_SURFACE_META[surf].label}
                              aria-label={`Tasks tab tint ${WIDGET_SURFACE_META[surf].label}`}
                              onClick={() => handlePatch('task_tracker', { surface: surf })}
                              style={{
                                backgroundColor: WIDGET_SURFACE_META[surf].swatch,
                              }}
                              className={`w-7 h-7 rounded-full border-2 transition ${
                                taskTabWidget.surface === surf
                                  ? 'border-[#2D2926] scale-110'
                                  : 'border-[#DCD2C4]'
                              }`}
                            />
                          )
                        )}
                      </div>
                    </div>

                    <label className="flex items-center justify-between text-[11px] font-semibold text-[#2D2926] pt-0.5 cursor-pointer">
                      <span>Show completed task count badge</span>
                      <input
                        type="checkbox"
                        checked={taskTabWidget.options?.showCompletedCount !== false}
                        onChange={(e) =>
                          handlePatch('task_tracker', {
                            options: { showCompletedCount: e.target.checked },
                          })
                        }
                        className="w-4 h-4 accent-[#2D2926]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'display' && (
          <div className="space-y-4">
            <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-[#2D2926]">Screen Density</p>
                <p className="text-[11px] text-[#7C726A]">
                  Mochi automatically adapts for iOS and Android screens, or you can lock your preferred spacing.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DENSITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangePrefs({ ...prefs, density: opt.value })}
                    className={`min-h-[52px] text-left px-3 py-2 rounded-2xl border transition ${
                      prefs.density === opt.value
                        ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                        : 'bg-[#FAF7F2] text-[#2D2926] border-[#EAE2D6]'
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p
                      className={`text-[10px] ${
                        prefs.density === opt.value
                          ? 'text-[#FAF7F2]/75'
                          : 'text-[#7C726A]'
                      }`}
                    >
                      {opt.hint}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-[#2D2926]">Board Background Theme</p>
                <p className="text-[11px] text-[#7C726A]">
                  Personalize the ambient backdrop behind your widgets.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(BOARD_THEME_META) as BoardTheme[]).map((themeKey) => {
                  const meta = BOARD_THEME_META[themeKey];
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => onChangePrefs({ ...prefs, theme: themeKey })}
                      className={`min-h-[46px] px-3 py-2 rounded-2xl border flex items-center gap-2.5 transition ${
                        prefs.theme === themeKey
                          ? 'border-[#2D2926] bg-[#FAF7F2] ring-1 ring-[#2D2926]'
                          : 'border-[#EAE2D6] bg-[#FFFDF9]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border border-[#2D2926]/20 shrink-0"
                        style={{ backgroundColor: meta.swatch }}
                      />
                      <span className="text-xs font-semibold text-[#2D2926] truncate">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-1.5">
              <p className="text-xs font-bold text-[#2D2926]">Adaptive Screen Readout</p>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#7C726A] pt-1">
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
                  <span className="block text-[10px] uppercase font-bold">Platform</span>
                  <span className="text-[#2D2926] font-semibold capitalize">
                    {metrics.platform} ({metrics.displayMode})
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
                  <span className="block text-[10px] uppercase font-bold">Viewport</span>
                  <span className="text-[#2D2926] font-semibold">
                    {metrics.width}×{metrics.height} ({metrics.widthClass}/{metrics.heightClass})
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
                  <span className="block text-[10px] uppercase font-bold">Layout Mode</span>
                  <span className="text-[#2D2926] font-semibold">{layoutMode}</span>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
                  <span className="block text-[10px] uppercase font-bold">Active Density</span>
                  <span className="text-[#2D2926] font-semibold capitalize">
                    {effectiveDensity}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'homescreen' && <HomeScreenWidgetGuide demoMode={demoMode} />}
      </div>
    </AdaptiveSheet>
  );
}