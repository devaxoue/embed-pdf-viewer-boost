import { useDocumentState, useRegistry } from '@embedpdf/core/react';
import { useScroll } from '@embedpdf/plugin-scroll/react';
import { ThumbImg } from '@embedpdf/plugin-thumbnail/react';
import type { ThumbMeta } from '@embedpdf/plugin-thumbnail';
import type { PdfEngine } from '@embedpdf/models';
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';

import { moveSourcePageInOrder, moveSourcePagesInOrder } from '../utils/page-order';
import { applyPageOrder, usePageOrder } from '../utils/page-order-store';

type ThumbnailsSidebarProps = {
  documentId: string;
  /** Optional: required to commit (apply) a reorder. Absent in the schema viewer. */
  engine?: PdfEngine;
  onClose?: () => void;
};

const THUMB_WIDTH = 120;
const LABEL_HEIGHT = 24;

const dragPageIndexesMimeType = 'application/x-embedpdf-page-indexes';

const parseDraggedPageIndexes = (event: DragEvent<HTMLDivElement>): number[] => {
  const raw =
    event.dataTransfer.getData(dragPageIndexesMimeType) || event.dataTransfer.getData('text/plain');

  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((pageIndex): pageIndex is number => Number.isInteger(pageIndex));
    }
  } catch {
    // Fall back to comma-separated text/plain data for browsers that ignore custom drag types.
  }

  return raw
    .split(',')
    .map(Number)
    .filter((pageIndex) => Number.isInteger(pageIndex));
};

export function ThumbnailsSidebar({ documentId, engine }: ThumbnailsSidebarProps) {
  const { registry } = useRegistry();
  const documentState = useDocumentState(documentId);
  const { state, provides } = useScroll(documentId);
  const pageCount = documentState?.document?.pageCount ?? 0;
  const { order: pageOrder, isChanged, setOrder, reset } = usePageOrder(documentId, pageCount);

  const [selectedPageIndexes, setSelectedPageIndexes] = useState<number[]>([]);
  const [selectionAnchorPageNumber, setSelectionAnchorPageNumber] = useState<number | null>(null);
  const [selectionFocusPageNumber, setSelectionFocusPageNumber] = useState<number | null>(null);
  const [draggedPageIndexes, setDraggedPageIndexes] = useState<number[]>([]);
  const [dragOverPageNumber, setDragOverPageNumber] = useState<number | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);

  const selectedPageIndexSet = new Set(selectedPageIndexes);
  const draggedPageIndexSet = new Set(draggedPageIndexes);

  const pagesBySourceIndex = new Map(
    (documentState?.document?.pages ?? []).map((page) => [page.index, page] as const),
  );

  const thumbDimensions = (pageIndex: number) => {
    const page = pagesBySourceIndex.get(pageIndex);
    if (!page) {
      return { width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * 1.414) };
    }
    const isRotated90or270 = page.rotation % 2 === 1;
    const effectiveWidth = isRotated90or270 ? page.size.height : page.size.width;
    const effectiveHeight = isRotated90or270 ? page.size.width : page.size.height;
    return {
      width: THUMB_WIDTH,
      height: Math.max(1, Math.round((THUMB_WIDTH * effectiveHeight) / effectiveWidth)),
    };
  };

  useEffect(() => {
    setSelectedPageIndexes([]);
    setSelectionAnchorPageNumber(null);
    setSelectionFocusPageNumber(null);
    setDraggedPageIndexes([]);
    setDragOverPageNumber(null);
  }, [documentId]);

  const updatePageOrder = (nextOrder: number[]) => {
    setOrder(nextOrder);
  };

  const sortPageIndexesByCurrentOrder = (pageIndexes: number[], order = pageOrder) => {
    const pageIndexSet = new Set(pageIndexes);
    return order.filter((pageIndex) => pageIndexSet.has(pageIndex));
  };

  const scrollToPage = (pageNumber: number) => {
    provides?.scrollToPage?.({ pageNumber, behavior: 'instant' });
  };

  const clampPageNumber = (pageNumber: number) =>
    Math.max(1, Math.min(pageNumber, pageOrder.length));

  const selectPageRange = (anchorPageNumber: number, focusPageNumber: number) => {
    if (pageOrder.length === 0) return;

    const anchor = clampPageNumber(anchorPageNumber);
    const focus = clampPageNumber(focusPageNumber);
    const startIndex = Math.min(anchor, focus) - 1;
    const endIndex = Math.max(anchor, focus);

    setSelectedPageIndexes(pageOrder.slice(startIndex, endIndex));
    setSelectionAnchorPageNumber(anchor);
    setSelectionFocusPageNumber(focus);
  };

  const setMovedPageSelection = (nextOrder: number[], sourcePageIndexes: number[]) => {
    const movedPageIndexSet = new Set(sourcePageIndexes);
    const nextSelection = nextOrder.filter((pageIndex) => movedPageIndexSet.has(pageIndex));
    const firstMovedPageNumber =
      nextOrder.findIndex((pageIndex) => movedPageIndexSet.has(pageIndex)) + 1;

    setSelectedPageIndexes(nextSelection);

    if (firstMovedPageNumber > 0) {
      setSelectionAnchorPageNumber(firstMovedPageNumber);
      setSelectionFocusPageNumber(firstMovedPageNumber);
    }
  };

  const handleThumbnailKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.tagName === 'INPUT' || !event.shiftKey) return;

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (pageOrder.length === 0) return;

      const direction = event.key === 'ArrowUp' ? -1 : 1;
      const focusPageNumber =
        selectionFocusPageNumber ?? selectionAnchorPageNumber ?? state.currentPage;
      const nextFocusPageNumber = clampPageNumber(focusPageNumber + direction);
      const anchorPageNumber = selectionAnchorPageNumber ?? focusPageNumber;

      selectPageRange(anchorPageNumber, nextFocusPageNumber);
    }
  };

  const handleThumbnailClick = (
    event: MouseEvent<HTMLDivElement>,
    pageIndex: number,
    pageNumber: number,
  ) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    if (event.shiftKey) {
      const anchorPageNumber =
        selectionAnchorPageNumber ?? selectionFocusPageNumber ?? state.currentPage ?? pageNumber;
      selectPageRange(anchorPageNumber, pageNumber);
    } else if (event.metaKey || event.ctrlKey) {
      const nextSelection = new Set(selectedPageIndexes);
      if (nextSelection.has(pageIndex)) {
        nextSelection.delete(pageIndex);
      } else {
        nextSelection.add(pageIndex);
      }

      setSelectedPageIndexes(sortPageIndexesByCurrentOrder(Array.from(nextSelection)));
      setSelectionAnchorPageNumber(pageNumber);
      setSelectionFocusPageNumber(pageNumber);
    } else {
      setSelectedPageIndexes([pageIndex]);
      setSelectionAnchorPageNumber(pageNumber);
      setSelectionFocusPageNumber(pageNumber);
    }

    sidebarRef.current?.focus();
    // Navigate the main view to the page's source position (the main view is
    // not live-reordered with the published packages until the order is applied).
    scrollToPage(pageIndex + 1);
  };

  const moveSourcePage = (sourcePageIndex: number, toPageNumber: number) => {
    const nextOrder = moveSourcePageInOrder(pageOrder, sourcePageIndex, toPageNumber - 1);
    updatePageOrder(nextOrder);

    if (selectedPageIndexSet.has(sourcePageIndex)) {
      setSelectedPageIndexes(sortPageIndexesByCurrentOrder(selectedPageIndexes, nextOrder));
      setSelectionAnchorPageNumber(toPageNumber);
      setSelectionFocusPageNumber(toPageNumber);
    }
  };

  const moveSourcePages = (sourcePageIndexes: number[], toPageNumber: number) => {
    const nextOrder = moveSourcePagesInOrder(pageOrder, sourcePageIndexes, toPageNumber - 1);
    if (nextOrder === pageOrder) return;

    updatePageOrder(nextOrder);
    setMovedPageSelection(nextOrder, sourcePageIndexes);
  };

  const handleApply = async () => {
    if (!registry || !engine || !isChanged || isApplying) return;
    setIsApplying(true);
    try {
      await applyPageOrder(registry, engine, documentId, pageOrder);
    } catch (error) {
      console.error('Failed to apply page order:', error);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      ref={sidebarRef}
      tabIndex={0}
      aria-label="Page thumbnails"
      onKeyDown={handleThumbnailKeyDown}
      className="flex h-full w-44 shrink-0 flex-col border-r border-gray-200 bg-gray-50"
    >
      {/* Reorder controls */}
      <div className="flex items-center gap-1 border-b border-gray-200 px-2 py-1.5">
        <button
          type="button"
          onClick={handleApply}
          disabled={!isChanged || isApplying || !engine}
          className="flex-1 rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
          title="Apply the new page order to the document"
        >
          {isApplying ? 'Applying…' : 'Apply order'}
        </button>
        <button
          type="button"
          onClick={() => reset()}
          disabled={!isChanged || isApplying}
          className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          title="Reset to the original page order"
        >
          Reset
        </button>
      </div>

      {/* Thumbnails */}
      <div className="flex-1 overflow-auto p-2">
        {pageOrder.map((pageIndex, visualIndex) => {
          const pageNumber = visualIndex + 1;
          const dims = thumbDimensions(pageIndex);
          const isSelected = selectedPageIndexSet.has(pageIndex);
          const isDragging = draggedPageIndexSet.has(pageIndex);
          const isDropTarget = dragOverPageNumber === pageNumber && !isDragging;
          const isCurrent = state.currentPage === pageNumber;

          return (
            <div
              key={pageIndex}
              draggable
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                cursor: isDragging ? 'grabbing' : 'grab',
                padding: '8px',
                opacity: isDragging ? 0.45 : 1,
                backgroundColor: isSelected ? 'rgba(37, 99, 235, 0.08)' : undefined,
              }}
              aria-selected={isSelected}
              onClick={(event) => handleThumbnailClick(event, pageIndex, pageNumber)}
              onDragStart={(event) => {
                const pageIndexesToDrag = isSelected
                  ? sortPageIndexesByCurrentOrder(selectedPageIndexes)
                  : [pageIndex];

                suppressClickRef.current = true;
                setDraggedPageIndexes(pageIndexesToDrag);

                if (!isSelected) {
                  setSelectedPageIndexes([pageIndex]);
                  setSelectionAnchorPageNumber(pageNumber);
                  setSelectionFocusPageNumber(pageNumber);
                }

                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData(dragPageIndexesMimeType, JSON.stringify(pageIndexesToDrag));
                event.dataTransfer.setData('text/plain', pageIndexesToDrag.join(','));
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDragOverPageNumber(pageNumber);
              }}
              onDragLeave={() => {
                setDragOverPageNumber((current) => (current === pageNumber ? null : current));
              }}
              onDrop={(event) => {
                event.preventDefault();
                const sourcePageIndexes =
                  draggedPageIndexes.length > 0 ? draggedPageIndexes : parseDraggedPageIndexes(event);

                if (sourcePageIndexes.length > 0) {
                  moveSourcePages(sourcePageIndexes, pageNumber);
                }

                setDraggedPageIndexes([]);
                setDragOverPageNumber(null);
              }}
              onDragEnd={() => {
                setDraggedPageIndexes([]);
                setDragOverPageNumber(null);
                globalThis.setTimeout(() => {
                  suppressClickRef.current = false;
                }, 0);
              }}
            >
              <div
                style={{
                  width: dims.width,
                  height: dims.height,
                  border: `2px solid ${
                    isDropTarget ? '#10b981' : isSelected || isCurrent ? '#2563eb' : '#d1d5db'
                  }`,
                  borderRadius: '4px',
                  overflow: 'hidden',
                  boxShadow: isDropTarget
                    ? '0 0 0 2px rgba(16, 185, 129, 0.2)'
                    : isSelected || isCurrent
                      ? '0 0 0 2px rgba(37, 99, 235, 0.22)'
                      : 'none',
                }}
              >
                <ThumbImg
                  documentId={documentId}
                  meta={{ pageIndex } as ThumbMeta}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
              <div
                style={{
                  height: LABEL_HEIGHT,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: '4px',
                }}
              >
                <input
                  key={`${pageIndex}-${pageNumber}`}
                  type="text"
                  inputMode="numeric"
                  defaultValue={pageNumber}
                  aria-label={`Move page ${pageNumber}`}
                  className="h-5 w-10 rounded border border-transparent bg-transparent text-center text-xs text-gray-600 outline-none focus:border-blue-400 focus:bg-white"
                  onClick={(event) => event.stopPropagation()}
                  onPointerDown={(event) => event.stopPropagation()}
                  onDragStart={(event) => event.preventDefault()}
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={(event) => {
                    const nextPageNumber = Number(event.currentTarget.value);
                    if (
                      Number.isInteger(nextPageNumber) &&
                      nextPageNumber >= 1 &&
                      nextPageNumber <= pageOrder.length &&
                      nextPageNumber !== pageNumber
                    ) {
                      moveSourcePage(pageIndex, nextPageNumber);
                    } else {
                      event.currentTarget.value = String(pageNumber);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.currentTarget.blur();
                    }
                    if (event.key === 'Escape') {
                      event.currentTarget.value = String(pageNumber);
                      event.currentTarget.blur();
                    }
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
