'use client';

import { memo } from 'react';
import { CalendarCheck2, Sparkles } from 'lucide-react';

export type MochiAppTab = 'board' | 'tasks';

interface BottomNavBarProps {
  activeTab: MochiAppTab;
  onChangeTab: (tab: MochiAppTab) => void;
  openTaskCount: number;
  overdueTaskCount: number;
  hidden?: boolean;
}

export const BottomNavBar = memo(function BottomNavBar({
  activeTab,
  onChangeTab,
  openTaskCount,
  overdueTaskCount,
  hidden = false,
}: BottomNavBarProps) {
  if (hidden) return null;

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 inset-x-0 z-30 pointer-events-none safe-area-bottom-nav pt-2"
    >
      <div className="pointer-events-auto max-w-md mx-auto bg-[#FFFDF9] border border-[#EAE2D6] rounded-[1.5rem] p-1.5 shadow-[0_8px_24px_-8px_rgba(45,41,38,0.18)]">
        <div role="tablist" className="relative grid grid-cols-2 items-center">
          {/* GPU-composited sliding active pill */}
          <span
            aria-hidden="true"
            style={{
              transform:
                activeTab === 'tasks'
                  ? 'translate3d(100%, 0, 0)'
                  : 'translate3d(0%, 0, 0)',
            }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-[1.1rem] bg-[#2D2926] shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'board'}
            onClick={() => onChangeTab('board')}
            className={`relative z-10 min-h-[44px] px-3 py-2 rounded-[1.1rem] text-xs font-bold flex items-center justify-center gap-2 transition-colors duration-200 ${
              activeTab === 'board'
                ? 'text-[#FAF7F2]'
                : 'text-[#7C726A] hover:text-[#2D2926]'
            }`}
          >
            <Sparkles
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'board' ? 'text-[#F4A5AE]' : 'text-[#7C726A]'
              }`}
            />
            <span>Mochi</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tasks'}
            onClick={() => onChangeTab('tasks')}
            className={`relative z-10 min-h-[44px] px-3 py-2 rounded-[1.1rem] text-xs font-bold flex items-center justify-center gap-2 transition-colors duration-200 ${
              activeTab === 'tasks'
                ? 'text-[#FAF7F2]'
                : 'text-[#7C726A] hover:text-[#2D2926]'
            }`}
          >
            <CalendarCheck2
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'tasks' ? 'text-[#A7D7C5]' : 'text-[#7C726A]'
              }`}
            />
            <span>Tasks</span>
            {openTaskCount > 0 && (
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold inline-flex items-center justify-center transition-colors ${
                  overdueTaskCount > 0
                    ? activeTab === 'tasks'
                      ? 'bg-[#E46E7D] text-white'
                      : 'bg-[#FFF0F2] text-[#C74B5B] border border-[#F8CFD5]'
                    : activeTab === 'tasks'
                    ? 'bg-[#FAF7F2]/20 text-[#FAF7F2]'
                    : 'bg-[#F3ECE2] text-[#2D2926]'
                }`}
              >
                {openTaskCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </nav>
  );
});