import { useEffect } from 'react';

// Nested tools consume Escape before the workspace handles the same key.
export function useEscape(active: boolean, close: () => void, nested = false) {
  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', key, nested);
    return () => window.removeEventListener('keydown', key, nested);
  }, [active, close, nested]);
}
