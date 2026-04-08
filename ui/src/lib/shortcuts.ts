import { useEffect } from 'react';
import { useStore } from '../store/useStore';

/**
 * Hook that registers global keyboard shortcuts.
 * Should be called once in App.tsx.
 */
export function useKeyboardShortcuts() {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Don't capture when user is typing in form elements
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const state = useStore.getState();

      switch (e.key) {
        case '1':
          state.setRenderMode('surface');
          break;
        case '2':
          state.setRenderMode('wireframe');
          break;
        case '3':
          state.setRenderMode('surfaceEdges');
          break;
        case 'r':
        case 'R':
          // Reset camera - dispatch a custom event that the viewport can listen to
          window.dispatchEvent(new CustomEvent('openfoam:reset-camera'));
          break;
        case 'f':
        case 'F':
          // Toggle field coloring
          if (state.activeField) {
            state.setActiveField(null);
          } else {
            // Re-enable with first available field
            const fieldNames = Object.keys(state.fields);
            if (fieldNames.length > 0) {
              state.setActiveField(fieldNames[0]);
            }
          }
          break;
        case 'c':
        case 'C':
          state.toggleCutPlane();
          break;
        case 'p':
        case 'P':
          state.setProbeEnabled(!state.probeEnabled);
          break;
        case ' ':
          e.preventDefault();
          state.setAnimating(!state.animating);
          break;
        case 's':
        case 'S':
          if (state.captureScreenshot) {
            state.captureScreenshot();
          }
          break;
        case 'Escape':
          state.setSelectedPatch(null);
          state.setProbeEnabled(false);
          state.setProbeData(null);
          break;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
