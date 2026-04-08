import { useMemo } from 'react';
import { useStore } from '../../store/useStore';
import { getColorMapColors } from './colorMaps';

/**
 * Builds a CSS linear-gradient string from the active color map.
 * The gradient goes bottom-to-top (min at bottom, max at top).
 */
function useGradientCSS(): string {
  const colorMap = useStore((s) => s.colorMap);

  return useMemo(() => {
    const rgba = getColorMapColors(colorMap);
    // Sample ~16 evenly-spaced stops for the CSS gradient
    const stops: string[] = [];
    const nStops = 16;
    for (let i = 0; i < nStops; i++) {
      const idx = Math.round((i / (nStops - 1)) * 255);
      const r = rgba[idx * 4 + 0];
      const g = rgba[idx * 4 + 1];
      const b = rgba[idx * 4 + 2];
      const pct = ((i / (nStops - 1)) * 100).toFixed(1);
      stops.push(`rgb(${r},${g},${b}) ${pct}%`);
    }
    // Reverse so max is at top
    stops.reverse();
    return `linear-gradient(to bottom, ${stops.join(', ')})`;
  }, [colorMap]);
}

export function ColorBar() {
  const activeField = useStore((s) => s.activeField);
  const fields = useStore((s) => s.fields);
  const fieldRange = useStore((s) => s.fieldRange);

  const gradient = useGradientCSS();

  if (!activeField || !fields[activeField]) return null;

  const fieldData = fields[activeField];
  const minVal = fieldRange[0];
  const maxVal = fieldRange[1];

  return (
    <div
      style={{
        position: 'absolute',
        right: 20,
        top: '50%',
        transform: 'translateY(-50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 10,
      }}
    >
      {/* Field name */}
      <div
        style={{
          color: '#e0e0e0',
          fontSize: 12,
          fontFamily: 'monospace',
          marginBottom: 6,
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {fieldData.name}
      </div>

      {/* Max label */}
      <div
        style={{
          color: '#ccc',
          fontSize: 11,
          fontFamily: 'monospace',
          marginBottom: 4,
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {maxVal.toPrecision(4)}
      </div>

      {/* Gradient bar */}
      <div
        style={{
          width: 20,
          height: 256,
          background: gradient,
          borderRadius: 3,
          border: '1px solid rgba(255,255,255,0.15)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
        }}
      />

      {/* Min label */}
      <div
        style={{
          color: '#ccc',
          fontSize: 11,
          fontFamily: 'monospace',
          marginTop: 4,
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {minVal.toPrecision(4)}
      </div>
    </div>
  );
}
