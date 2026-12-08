import { useState } from 'react';
import {
  Plus,
  RotateCw,
  Copy,
  Trash2,
  FileStack,
  LayoutGrid,
  Download,
} from 'lucide-react';
import type { StudioPage } from '../types/studio';
import { PageThumbnailPreview } from './PageThumbnailPreview';

interface PageThumbnailStripProps {
  pages: StudioPage[];
  activePageId: string;
  onSelectPage: (id: string) => void;
  onAddPage: () => void;
  onDuplicatePage: (id: string) => void;
  onRotatePage: (id: string) => void;
  onDeletePage: (id: string) => void;
  onReorderPages: (fromIndex: number, toIndex: number) => void;
  onExtractSinglePage: (id: string) => void;
  onMergePdf: () => void;
  onOpenOrganizer: () => void;
}

export function PageThumbnailStrip({
  pages,
  activePageId,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onRotatePage,
  onDeletePage,
  onReorderPages,
  onExtractSinglePage,
  onMergePdf,
  onOpenOrganizer,
}: PageThumbnailStripProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  return (
    <div className="h-[112px] shrink-0 bg-white dark:bg-[#11151C] border-t border-[#E2E5EB] dark:border-[#242B36] px-4 flex items-center justify-between gap-4 select-none z-20">
      {/* Scrollable thumbnail list */}
      <div className="flex items-center gap-3 overflow-x-auto studio-scroll py-2 flex-1 min-w-0">
        {pages.map((page, idx) => {
          const isActive = page.id === activePageId;
          const isDropTarget = dropIndex === idx && dragIndex !== null && dragIndex !== idx;

          return (
            <div
              key={page.id}
              draggable
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  setDropIndex(idx);
                }
              }}
              onDragLeave={() => {
                if (dropIndex === idx) setDropIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  onReorderPages(dragIndex, idx);
                }
                setDragIndex(null);
                setDropIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDropIndex(null);
              }}
              onClick={() => onSelectPage(page.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPage(page.id);
                }
              }}
              aria-label={`Página ${idx + 1}: ${page.name}`}
              className={`group relative flex flex-col items-center gap-1 p-1.5 rounded-lg transition-colors shrink-0 ${
                isDropTarget ? 'ring-2 ring-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15' : ''
              } ${
                isActive
                  ? 'bg-[#EFF6FF] dark:bg-[#1D4ED8]/15'
                  : 'hover:bg-[#F1F5F9] dark:hover:bg-[#1C222D]'
              }`}
            >
              <div
                className={`relative rounded-[3px] overflow-hidden border transition-colors flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0D1117] ${
                  isActive
                    ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                    : 'border-[#CBD5E1] dark:border-[#334155]'
                }`}
                style={{ width: 62, height: 68 }}
              >
                <PageThumbnailPreview page={page} maxWidth={56} maxHeight={62} />

                {/* Quick hover action strip */}
                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute inset-x-0 bottom-0 bg-[#0F172A]/85 flex items-center justify-center gap-0.5 py-0.5">
                  <button
                    type="button"
                    title="Girar 90°"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRotatePage(page.id);
                    }}
                    className="p-1 text-white/90 hover:text-white hover:bg-white/15 rounded"
                  >
                    <RotateCw className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    title="Duplicar página"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicatePage(page.id);
                    }}
                    className="p-1 text-white/90 hover:text-white hover:bg-white/15 rounded"
                  >
                    <Copy className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    title="Baixar só esta página em PDF"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExtractSinglePage(page.id);
                    }}
                    className="p-1 text-white/90 hover:text-white hover:bg-white/15 rounded"
                  >
                    <Download className="w-2.5 h-2.5" />
                  </button>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      title="Excluir página"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePage(page.id);
                      }}
                      className="p-1 text-red-300 hover:text-red-200 hover:bg-red-500/30 rounded"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>

              <span
                className={`text-[11px] font-mono tabular-nums leading-none ${
                  isActive
                    ? 'font-semibold text-[#1D4ED8] dark:text-[#60A5FA]'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {idx + 1}
              </span>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onAddPage}
          className="h-[68px] w-[58px] mb-4 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#1D4ED8]/10 text-[#64748B] hover:text-[#1D4ED8] flex flex-col items-center justify-center gap-1 transition-colors shrink-0"
          title="Adicionar nova página em branco"
        >
          <Plus className="w-4 h-4" />
          <span className="text-[10px] font-medium">Nova</span>
        </button>
      </div>

      {/* Right organizer controls */}
      <div className="flex items-center gap-2 shrink-0 pl-3 border-l border-[#E2E5EB] dark:border-[#242B36]">
        <button
          type="button"
          onClick={onMergePdf}
          className="px-3 py-2 text-[12px] font-medium text-[#334155] dark:text-[#E2E8F0] bg-[#F8FAFC] dark:bg-[#1A202B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] dark:hover:bg-[#232B39] border border-[#E2E5EB] dark:border-[#2C3544] rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <FileStack className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Juntar PDF</span>
        </button>
        <button
          type="button"
          onClick={onOpenOrganizer}
          className="px-3 py-2 text-[12px] font-medium text-[#334155] dark:text-[#E2E8F0] bg-[#F8FAFC] dark:bg-[#1A202B] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] dark:hover:bg-[#232B39] border border-[#E2E5EB] dark:border-[#2C3544] rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Organizar ({pages.length})</span>
        </button>
      </div>
    </div>
  );
}
