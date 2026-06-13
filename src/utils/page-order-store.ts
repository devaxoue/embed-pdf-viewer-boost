import { useSyncExternalStore } from 'react';
import type { PdfEngine, PdfDocumentObject } from '@embedpdf/models';
import type { PluginRegistry } from '@embedpdf/core';
import { DocumentManagerPlugin } from '@embedpdf/plugin-document-manager/react';
import { ViewManagerPlugin } from '@embedpdf/plugin-view-manager/react';

/**
 * App-level page-order store.
 *
 * The published @embedpdf packages render pages strictly in source order, so
 * the page-reorder feature is owned by the app: a *pending* order (expressed as
 * source page indexes) is kept here, previewed in the thumbnail sidebar, and
 * then committed by physically re-extracting the document in the new order and
 * reloading it into the active view (see `applyPageOrder`).
 */

type Listener = () => void;

const overrides: Record<string, number[]> = {};
const listeners = new Set<Listener>();

const emit = () => listeners.forEach((listener) => listener());

const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Repair an incoming order against the current page count: drop invalid or
 * duplicate entries and append any pages that are missing, in source order.
 */
export function normalizePageOrder(incoming: number[], pageCount: number): number[] {
  const seen = new Set<number>();
  const order: number[] = [];

  for (const pageIndex of incoming) {
    if (
      Number.isInteger(pageIndex) &&
      pageIndex >= 0 &&
      pageIndex < pageCount &&
      !seen.has(pageIndex)
    ) {
      seen.add(pageIndex);
      order.push(pageIndex);
    }
  }

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    if (!seen.has(pageIndex)) {
      order.push(pageIndex);
    }
  }

  return order;
}

export function setStoredPageOrder(documentId: string, order: number[]): void {
  overrides[documentId] = order;
  emit();
}

export function clearStoredPageOrder(documentId: string): void {
  if (documentId in overrides) {
    delete overrides[documentId];
    emit();
  }
}

const getSnapshot = (documentId: string) => overrides[documentId];

/**
 * Subscribe to the pending order for a document. Returns a fully-normalized
 * order plus helpers to mutate it.
 */
export function usePageOrder(documentId: string, pageCount: number) {
  const stored = useSyncExternalStore(
    subscribe,
    () => getSnapshot(documentId),
    () => getSnapshot(documentId),
  );

  const order = normalizePageOrder(stored ?? [], pageCount);
  const isChanged = order.some((pageIndex, visualIndex) => pageIndex !== visualIndex);

  return {
    order,
    isChanged,
    setOrder: (next: number[]) => setStoredPageOrder(documentId, next),
    reset: () => clearStoredPageOrder(documentId),
  };
}

/**
 * Commit the pending order: extract the pages into a new buffer in the desired
 * order, open it, swap it into the same view in place of the original document,
 * then close the original. Returns the new document id (or null on failure).
 */
export async function applyPageOrder(
  registry: PluginRegistry,
  engine: PdfEngine,
  documentId: string,
  order: number[],
): Promise<string | null> {
  const docManager = registry
    .getPlugin<DocumentManagerPlugin>(DocumentManagerPlugin.id)
    ?.provides();
  const viewManager = registry.getPlugin<ViewManagerPlugin>(ViewManagerPlugin.id)?.provides();

  const doc: PdfDocumentObject | null = docManager?.getDocument(documentId) ?? null;
  if (!docManager || !doc) return null;

  const buffer = await engine.extractPages(doc, order).toPromise();
  const name = (doc as { name?: string }).name ?? 'reordered.pdf';

  const response = await docManager
    .openDocumentBuffer({ buffer, name, autoActivate: false })
    .toPromise();
  await response.task.toPromise();
  const newDocumentId = response.documentId;

  const viewId = viewManager?.getDocumentView(documentId) ?? null;
  if (viewManager && viewId) {
    const docsInView = viewManager.getViewDocuments(viewId);
    const index = docsInView.indexOf(documentId);
    viewManager.addDocumentToView(viewId, newDocumentId, index >= 0 ? index : undefined);
    viewManager.setViewActiveDocument(viewId, newDocumentId);
    viewManager.removeDocumentFromView(viewId, documentId);
  }

  docManager.closeDocument(documentId);
  clearStoredPageOrder(documentId);

  return newDocumentId;
}
