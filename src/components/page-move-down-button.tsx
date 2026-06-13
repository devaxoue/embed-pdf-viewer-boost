import { useDocumentState } from '@embedpdf/core/react';
import { useScroll } from '@embedpdf/plugin-scroll/react';
import { PageMoveDownIcon, PageMoveUpIcon } from './icons';
import { ToolbarButton } from './ui';
import { movePageInOrder } from '../utils/page-order';
import { usePageOrder } from '../utils/page-order-store';

type PageMoveButtonProps = {
  documentId: string;
};

export function PageMoveUpButton({ documentId }: PageMoveButtonProps) {
  const documentState = useDocumentState(documentId);
  const pageCount = documentState?.document?.pageCount ?? 0;
  const { order, setOrder } = usePageOrder(documentId, pageCount);
  const {
    provides: scroll,
    state: { currentPage },
  } = useScroll(documentId);

  const visualIndex = order.indexOf(currentPage - 1);
  const canMoveUp = visualIndex > 0;

  const handleMoveUp = () => {
    if (!canMoveUp) return;

    setOrder(movePageInOrder(order, visualIndex, visualIndex - 1));
    scroll?.scrollToPage({ pageNumber: currentPage - 1, behavior: 'instant' });
  };

  return (
    <ToolbarButton
      onClick={handleMoveUp}
      disabled={!canMoveUp}
      aria-label="Move current page up"
      title="Move Current Page Up"
    >
      <PageMoveUpIcon className="h-4 w-4" />
    </ToolbarButton>
  );
}

export function PageMoveDownButton({ documentId }: PageMoveButtonProps) {
  const documentState = useDocumentState(documentId);
  const pageCount = documentState?.document?.pageCount ?? 0;
  const { order, setOrder } = usePageOrder(documentId, pageCount);
  const {
    provides: scroll,
    state: { currentPage },
  } = useScroll(documentId);

  const visualIndex = order.indexOf(currentPage - 1);
  const canMoveDown = visualIndex >= 0 && visualIndex < order.length - 1;

  const handleMoveDown = () => {
    if (!canMoveDown) return;

    setOrder(movePageInOrder(order, visualIndex, visualIndex + 1));
    scroll?.scrollToPage({ pageNumber: currentPage + 1, behavior: 'instant' });
  };

  return (
    <ToolbarButton
      onClick={handleMoveDown}
      disabled={!canMoveDown}
      aria-label="Move current page down"
      title="Move Current Page Down"
    >
      <PageMoveDownIcon className="h-4 w-4" />
    </ToolbarButton>
  );
}
