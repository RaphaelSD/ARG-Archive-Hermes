import { useLayoutEffect, useRef } from 'react';

const layers = ['viewer', 'mapPreview', 'dialog', 'nested', 'blocking'] as const;
type Layer = typeof layers[number];
type Handler = { layer: Layer; close: () => void };
const handlers = new Set<Handler>();

// A map can be mounted both in the viewer and inside a dialog. Only the
// topmost open tool should handle a keypress, even when focus is elsewhere.
function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' && event.key !== 'Esc' && event.code !== 'Escape' && event.keyCode !== 27) return;
  if (event.defaultPrevented || event.isComposing) return;
  event.preventDefault();
  if (event.repeat) return;
  let top: Handler | undefined;
  for (const entry of handlers) {
    if (!top || layers.indexOf(entry.layer) >= layers.indexOf(top.layer)) top = entry;
  }
  top?.close();
}

export function useEscape(active: boolean, close: () => void, layer: Layer = 'dialog') {
  const latest = useRef(close);
  useLayoutEffect(() => { latest.current = close; }, [close]);
  useLayoutEffect(() => {
    if (!active) return;
    const entry = { layer, close: () => latest.current() };
    if (!handlers.size) window.addEventListener('keydown', handleEscape, true);
    handlers.add(entry);
    return () => {
      handlers.delete(entry);
      if (!handlers.size) window.removeEventListener('keydown', handleEscape, true);
    };
  }, [active, layer]);
}
