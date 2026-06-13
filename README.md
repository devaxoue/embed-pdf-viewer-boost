# EmbedPDF Viewer Boost

A single-page PDF viewer built on the published [EmbedPDF](https://www.embedpdf.com)
packages, React, Vite and Tailwind CSS.

This project was simplified to a single, flat app:

- **One app, one page** — no monorepo, no in-app router. A single page exposes
  two in-place UI modes via a toggle:
  - **Classic UI** — the full imperative React viewer.
  - **Schema UI** — the schema-driven declarative UI (`@embedpdf/plugin-ui` + commands).
- **npm only** — pnpm/turbo/changesets removed.
- **Published packages** — depends on `@embedpdf/*` from npm (no local packages).

## Features

Annotation, redaction, capture, full-text search, thumbnails, export, print,
fullscreen, rotate, zoom, pan, page spreads, text selection, undo/redo history,
split view, and **page reordering**.

### Page reordering

Because the published packages render pages in source order, reordering is owned
by the app: drag/select/renumber pages in the thumbnail sidebar to build a new
order, then **Apply order** to commit it — the document is re-extracted in the
new order (via `engine.extractPages`) and reloaded into the active view, so the
main view, export and print all reflect the new order.

## Getting started

```bash
npm install
npm run dev      # start the dev server (http://localhost:3000)
npm run build    # production build
npm run preview  # preview the production build
npm run lint     # lint
```

## License

MIT
