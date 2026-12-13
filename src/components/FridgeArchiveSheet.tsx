'use client';

import { useState } from 'react';
import { BookOpen, Download, Image as ImageIcon, Trash2 } from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import { formatRelativeTime } from '@/lib/time';
import type { DoodleArchiveItem, PromptJournalEntry } from '@/types/mochi';

interface FridgeArchiveSheetProps {
  open: boolean;
  onClose: () => void;
  archive: DoodleArchiveItem[];
  journal: PromptJournalEntry[];
  onDeleteArchive: (item: DoodleArchiveItem) => Promise<void>;
}

export function FridgeArchiveSheet({
  open,
  onClose,
  archive,
  journal,
  onDeleteArchive,
}: FridgeArchiveSheetProps) {
  const [tab, setTab] = useState<'fridge' | 'journal'>('fridge');
  const [selectedItem, setSelectedItem] = useState<DoodleArchiveItem | null>(null);

  return (
    <>
      <AdaptiveSheet
        open={open}
        onClose={onClose}
        title="Fridge Archive & Journal"
        maxWidthClass="max-w-md sm:max-w-xl"
        fixedHeight
        headerSlot={
          <div className="flex items-center gap-1.5 bg-[#F3ECE2] p-1 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setTab('fridge')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === 'fridge'
                  ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                  : 'text-[#7C726A]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Fridge ({archive.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('journal')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === 'journal'
                  ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                  : 'text-[#7C726A]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Journal ({journal.length})
            </button>
          </div>
        }
      >
        <div className="p-4">
          {tab === 'fridge' ? (
            archive.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center px-6 py-12">
                <span className="text-4xl mb-2">🧲</span>
                <p className="text-sm font-bold text-[#2D2926]">Your Fridge is empty</p>
                <p className="text-xs text-[#7C726A] mt-1">
                  Switch the canvas to <strong>Draw</strong> and tap{' '}
                  <strong>Save to Fridge</strong> to pin favorite doodles here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {archive.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-2 shadow-2xs flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="aspect-[4/3] rounded-xl overflow-hidden bg-[#FAF7F2] border border-[#EAE2D6]/60 mb-2"
                    >
                      {item.signedUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.signedUrl}
                          alt={item.caption || 'Saved Mochi doodle'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#7C726A]">
                          Loading...
                        </div>
                      )}
                    </button>
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-medium text-[#7C726A]">
                        {formatRelativeTime(item.created_at)}
                      </span>
                      <div className="flex items-center gap-1">
                        {item.signedUrl && (
                          <a
                            href={item.signedUrl}
                            download={`mochi-${item.created_at.slice(0, 10)}.png`}
                            aria-label="Download doodle"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7C726A] hover:text-[#2D2926]"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteArchive(item)}
                          aria-label="Delete saved doodle"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7C726A] hover:text-[#C74B5B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : journal.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center px-6 py-12">
              <span className="text-4xl mb-2">📖</span>
              <p className="text-sm font-bold text-[#2D2926]">No revealed answers yet</p>
              <p className="text-xs text-[#7C726A] mt-1">
                Whenever both of you reply to Today&apos;s Question, it gets tucked safely into this shared journal.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {journal.map((entry) => (
                <article
                  key={entry.prompt_date}
                  className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 shadow-2xs"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#7C726A]">
                    {entry.prompt_date}
                  </p>
                  <h3 className="text-sm font-bold text-[#2D2926] mt-0.5 mb-2.5">
                    {entry.question}
                  </h3>
                  <div className="space-y-2">
                    {entry.responses.map((resp) => (
                      <div
                        key={resp.user_id}
                        className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6]/80 px-3 py-2"
                      >
                        <p className="text-[11px] font-bold text-[#7C726A]">
                          {resp.avatar_emoji} {resp.display_name}
                        </p>
                        <p className="text-xs text-[#2D2926] mt-0.5">{resp.answer}</p>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </AdaptiveSheet>

      {/* Lightbox */}
      {selectedItem && selectedItem.signedUrl && (
        <div
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-60 bg-[#2D2926]/75 animate-scrim-fade flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#FFFDF9] rounded-3xl p-3 shadow-2xl animate-sheet-enter"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedItem.signedUrl}
              alt="Saved Mochi doodle"
              className="w-full rounded-2xl border border-[#EAE2D6]"
            />
            <div className="flex items-center justify-between pt-3 px-1">
              <span className="text-xs text-[#7C726A]">
                Saved {formatRelativeTime(selectedItem.created_at)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#2D2926] text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}