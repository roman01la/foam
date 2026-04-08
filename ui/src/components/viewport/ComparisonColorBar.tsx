import { useMemo } from 'react';
import { useStore } from '../../store/useStore';
import { getColorMapColors } from './colorMaps';

function useComparisonGradientCSS(side: 'left' | 'right'): string {
  const colorMap = useStore((s) => s.comparison[side].colorMap);

  return useMemo(() => {
    const rgba = getColorMapColors(colorMap);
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
    stops.reverse();
    return `linear-gradient(to bottom, ${stops.join(', ')})`;
  }, [colorMap]);
}

export function ComparisonColorBar({ side }: { side: 'left' | 'right' }) {
  const config = useStore((s) => s.comparison[side]);
  const fields = useStore((s) => s.fields);

  const gradient = useComparisonGradientCSS(side);

  if (!config.activeField || !fields[config.activeField]) return null;

  const fieldData = fields[config.activeField];
  const minVal = config.fieldRange[0];
  const maxVal = config.fieldRange[1];

  return (
    <div
      style={{
        position: 'absolute',
        right: 12,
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
      <div
        style={{
          color: '#e0e0e0',
          fontSize: 11,
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
          marginBottom: 4,
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {fieldData.name}
      </div>

      <div
        style={{
          color: '#ccc',
          fontSize: 10,
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
          marginBottom: 3,
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {maxVal.toPrecision(4)}
      </div>

      <div
        style={{
          width: 16,
          height: 180,
          background: gradient,
          borderRadius: 3,
          border: '1px solid rgba(255,255,255,0.15)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
        }}
      />

      <div
        style={{
          color: '#ccc',
          fontSize: 10,
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
          marginTop: 3,
          textShadow: '0 1px 3px rgba(0,0,0,0.8)',
        }}
      >
        {minVal.toPrecision(4)}
      </div>
    </div>
  );
}
