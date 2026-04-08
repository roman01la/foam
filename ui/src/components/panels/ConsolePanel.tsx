import { useEffect, useRef, useState, useMemo, type CSSProperties } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { useStore } from '../../store/useStore';

const colors = {
  bg: '#1a1a2e',
  panel: '#16213e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
};

const fieldColors = [
  '#00d4ff',
  '#00ff88',
  '#ff6b6b',
  '#ffd93d',
  '#c084fc',
  '#fb923c',
  '#67e8f9',
  '#a3e635',
];

const s = {
  container: {
    height: 200,
    minHeight: 120,
    background: colors.bg,
    borderTop: `1px solid ${colors.border}`,
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 12,
    color: colors.text,
    userSelect: 'none',
  } as CSSProperties,
  tabs: {
    display: 'flex',
    gap: 0,
    borderBottom: `1px solid ${colors.border}`,
    background: colors.panel,
    flexShrink: 0,
  } as CSSProperties,
  tab: (active: boolean) =>
    ({
      padding: '5px 14px',
      fontSize: 11,
      cursor: 'pointer',
      color: active ? colors.accent : colors.textMuted,
      borderBottom: active ? `2px solid ${colors.accent}` : '2px solid transparent',
      background: 'transparent',
      transition: 'color 0.15s',
    }) as CSSProperties,
  consoleArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '6px 10px',
    fontSize: 11,
    lineHeight: 1.5,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
    color: colors.text,
  } as CSSProperties,
  chartArea: {
    flex: 1,
    padding: '4px 8px 4px 0',
  } as CSSProperties,
};

type Tab = 'console' | 'residuals';

function ConsoleTab() {
  const consoleLines = useStore((st) => st.consoleLines);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [consoleLines.length]);

  return (
    <div ref={ref} style={s.consoleArea}>
      {consoleLines.length === 0 ? (
        <span style={{ color: colors.textMuted }}>No output</span>
      ) : (
        consoleLines.map((line, i) => <div key={i}>{line}</div>)
      )}
    </div>
  );
}

function SolverStatus() {
  const solverState = useStore((st) => st.solverState);
  const residuals = useStore((st) => st.residuals);

  if (solverState === 'idle' && residuals.length === 0) return null;

  const lastResidual = residuals.length > 0 ? residuals[residuals.length - 1] : null;

  let text = '';
  if (solverState === 'running' && lastResidual) {
    text = `Running... Iteration: ${lastResidual.iteration}`;
  } else if (solverState === 'converged' && lastResidual) {
    text = `Converged in ${lastResidual.iteration} iterations | Final: ${lastResidual.initial.toExponential(3)}`;
  } else if (solverState === 'diverged' && lastResidual) {
    text = `Diverged at iteration ${lastResidual.iteration}`;
  } else if (solverState === 'running') {
    text = 'Running...';
  }

  if (!text) return null;

  return (
    <div style={{ fontSize: 10, padding: '4px 8px', color: colors.textMuted }}>
      {text}
    </div>
  );
}

function ResidualsTab() {
  const residuals = useStore((st) => st.residuals);

  const { chartData, fieldNames } = useMemo(() => {
    const byIteration = new Map<number, Record<string, number>>();
    const fNames = new Set<string>();

    for (const r of residuals) {
      fNames.add(r.field);
      let entry = byIteration.get(r.iteration);
      if (!entry) {
        entry = { iteration: r.iteration };
        byIteration.set(r.iteration, entry);
      }
      entry[r.field] = r.initial;
    }

    const data = Array.from(byIteration.values()).sort(
      (a, b) => (a.iteration as number) - (b.iteration as number),
    );
    return { chartData: data, fieldNames: Array.from(fNames) };
  }, [residuals]);

  if (residuals.length === 0) {
    return (
      <div style={{ ...s.chartArea, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: colors.textMuted, fontSize: 11 }}>No residual data</span>
        <SolverStatus />
      </div>
    );
  }

  return (
    <div style={{ ...s.chartArea, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 4, right: 12, bottom: 4, left: 8 }}>
            <CartesianGrid stroke={colors.border} strokeDasharray="3 3" />
            <XAxis
              dataKey="iteration"
              tick={{ fill: colors.textMuted, fontSize: 10 }}
              stroke={colors.border}
              label={{ value: 'Iteration', position: 'insideBottom', fill: colors.textMuted, fontSize: 10, offset: -2 }}
            />
            <YAxis
              scale="log"
              domain={['auto', 'auto']}
              allowDataOverflow
              tick={{ fill: colors.textMuted, fontSize: 10 }}
              stroke={colors.border}
              tickFormatter={(v: number) => v.toExponential(0)}
            />
            <Tooltip
              contentStyle={{
                background: colors.panel,
                border: `1px solid ${colors.border}`,
                borderRadius: 4,
                fontSize: 11,
                fontFamily: 'inherit',
              }}
              labelStyle={{ color: colors.textMuted }}
              formatter={(value) => typeof value === 'number' ? value.toExponential(3) : String(value)}
            />
            <Legend
              wrapperStyle={{ fontSize: 10, paddingTop: 0 }}
            />
            {fieldNames.map((name, i) => (
              <Line
                key={name}
                type="monotone"
                dataKey={name}
                stroke={fieldColors[i % fieldColors.length]}
                dot={false}
                strokeWidth={1.5}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <SolverStatus />
    </div>
  );
}

export function ConsolePanel() {
  const [activeTab, setActiveTab] = useState<Tab>('console');
  const solverState = useStore((st) => st.solverState);

  useEffect(() => {
    if (solverState === 'running') {
      setActiveTab('residuals');
    }
  }, [solverState]);

  return (
    <div style={s.container}>
      <div style={s.tabs}>
        <div style={s.tab(activeTab === 'console')} onClick={() => setActiveTab('console')}>
          Console
        </div>
        <div style={s.tab(activeTab === 'residuals')} onClick={() => setActiveTab('residuals')}>
          Residuals
        </div>
      </div>
      {activeTab === 'console' ? <ConsoleTab /> : <ResidualsTab />}
    </div>
  );
}
