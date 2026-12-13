'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

interface AdaptiveSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  headerSlot?: React.ReactNode;
  maxWidthClass?: string;
  fixedHeight?: boolean;
  children: React.ReactNode;
}

export function AdaptiveSheet({
  open,
  onClose,
  title,
  headerSlot,
  maxWidthClass = 'max-w-md sm:max-w-lg',
  fixedHeight = false,
  children,
}: AdaptiveSheetProps) {
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#2D2926]/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{
        paddingLeft: 'max(0px, var(--safe-left))',
        paddingRight: 'max(0px, var(--safe-right))',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} bg-[#FAF7F2] border border-[#EAE2D6] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden ${
          fixedHeight ? 'h-[min(86dvh,calc(var(--app-vh)-var(--safe-top)-1rem))]' : 'max-h-[min(88dvh,calc(var(--app-vh)-var(--safe-top)-1rem))]'
        }`}
      >
        {/* Mobile drag handle indicator */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#FFFDF9] shrink-0">
          <span className="w-9 h-1 rounded-full bg-[#DCD2C4]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EAE2D6] bg-[#FFFDF9] shrink-0">
          <div className="min-w-0 flex-1">
            {headerSlot || (
              <h2 className="text-base font-bold text-[#2D2926] truncate">{title}</h2>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title || 'panel'}`}
            className="w-10 h-10 -mr-1 rounded-full bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] hover:text-[#2D2926] flex items-center justify-center shrink-0 active:scale-95 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body with iOS/Android safe-area & keyboard padding */}
        <div className="flex-1 overflow-y-auto overscroll-contain safe-area-sheet">
          {children}
        </div>
      </div>
    </div>
  );
}