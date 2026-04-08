import type { CSSProperties } from 'react';
import { useStore } from '../../store/useStore';
import type { SolverState } from '../../store/types';

const colors = {
  bg: '#1a1a2e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
  success: '#00ff88',
  error: '#ff4444',
};

const stateColors: Record<SolverState, string> = {
  idle: '#6b7280',
  running: colors.success,
  converged: colors.accent,
  diverged: '#fbbf24',
  error: colors.error,
};

const stateLabels: Record<SolverState, string> = {
  idle: 'Idle',
  running: 'Running',
  converged: 'Converged',
  diverged: 'Diverged',
  error: 'Error',
};

const s = {
  bar: {
    height: 24,
    minHeight: 24,
    background: colors.bg,
    borderTop: `1px solid ${colors.border}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 12px',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 10,
    color: colors.textMuted,
    userSelect: 'none',
  } as CSSProperties,
  section: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  } as CSSProperties,
  badge: (state: SolverState) =>
    ({
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      padding: '1px 6px',
      borderRadius: 3,
      fontSize: 10,
      fontWeight: 600,
      color: stateColors[state],
      border: `1px solid ${stateColors[state]}44`,
      background: `${stateColors[state]}15`,
    }) as CSSProperties,
  dot: (state: SolverState) =>
    ({
      width: 6,
      height: 6,
      borderRadius: '50%',
      background: stateColors[state],
      animation: state === 'running' ? 'statusPulse 1.5s ease-in-out infinite' : 'none',
    }) as CSSProperties,
};

// Inject keyframes for the pulsing animation
const styleId = 'status-bar-keyframes';
if (typeof document !== 'undefined' && !document.getElementById(styleId)) {
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    @keyframes statusPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }
  `;
  document.head.appendChild(style);
}

export function StatusBar() {
  const solverState = useStore((st) => st.solverState);
  const mesh = useStore((st) => st.mesh);
  const activeField = useStore((st) => st.activeField);
  const fieldRange = useStore((st) => st.fieldRange);

  const meshStats = mesh
    ? `${mesh.nCells.toLocaleString()} cells | ${mesh.nFaces.toLocaleString()} faces`
    : 'No mesh';

  const fieldInfo =
    activeField != null
      ? `${activeField}: [${fieldRange[0].toPrecision(4)}, ${fieldRange[1].toPrecision(4)}]`
      : '';

  return (
    <div style={s.bar}>
      {/* Left: solver state */}
      <div style={s.section}>
        <span style={s.badge(solverState)}>
          <span style={s.dot(solverState)} />
          {stateLabels[solverState]}
        </span>
      </div>

      {/* Center: mesh stats */}
      <div style={s.section}>
        <span>{meshStats}</span>
      </div>

      {/* Right: field + range */}
      <div style={s.section}>
        <span style={{ color: activeField ? colors.text : colors.textMuted }}>
          {fieldInfo}
        </span>
      </div>
    </div>
  );
}
