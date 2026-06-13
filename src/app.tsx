import { useState } from 'react';
import { ViewerPage } from './pages/viewer';
import { ViewerSchemaPage } from './pages/viewer-schema';

type ViewerMode = 'classic' | 'schema';

/**
 * Single-page application.
 *
 * Both UI architectures are preserved and selectable in-place (no URL routing):
 *  - "classic" — the full imperative React viewer (all PDF features + page reorder)
 *  - "schema"  — the schema-driven declarative UI (plugin-ui + commands)
 */
export default function App() {
  const [mode, setMode] = useState<ViewerMode>('classic');

  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-3 py-1.5">
        <span className="mr-2 text-sm font-semibold text-gray-700">EmbedPDF</span>
        <ModeButton active={mode === 'classic'} onClick={() => setMode('classic')}>
          Classic UI
        </ModeButton>
        <ModeButton active={mode === 'schema'} onClick={() => setMode('schema')}>
          Schema UI
        </ModeButton>
      </div>
      <div className="min-h-0 flex-1">
        {mode === 'classic' ? <ViewerPage /> : <ViewerSchemaPage />}
      </div>
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'rounded-md px-3 py-1 text-sm font-medium transition-colors ' +
        (active ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100')
      }
    >
      {children}
    </button>
  );
}
