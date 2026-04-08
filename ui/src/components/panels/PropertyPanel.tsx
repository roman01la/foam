import { useState, type CSSProperties, type ReactElement } from 'react';
import { useStore } from '../../store/useStore';
import type { RenderMode, ColorMap, BoundaryCondition, ViewportConfig } from '../../store/types';

const colors = {
  bg: '#16213e',
  bgInput: '#1a1a2e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
  success: '#00ff88',
  error: '#ff4444',
};

const s = {
  container: {
    width: 280,
    minWidth: 280,
    height: '100%',
    background: colors.bg,
    borderLeft: `1px solid ${colors.border}`,
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 12,
    color: colors.text,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    userSelect: 'none',
  } as CSSProperties,
  header: {
    padding: '8px 12px',
    fontSize: 10,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    color: colors.textMuted,
    borderBottom: `1px solid ${colors.border}`,
  } as CSSProperties,
  body: {
    flex: 1,
    overflowY: 'auto',
    padding: '8px 12px',
  } as CSSProperties,
  sectionTitle: {
    fontSize: 11,
    fontWeight: 600,
    color: colors.accent,
    marginTop: 12,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  } as CSSProperties,
  row: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '4px 0',
    fontSize: 11,
  } as CSSProperties,
  label: {
    color: colors.textMuted,
    fontSize: 11,
  } as CSSProperties,
  value: {
    color: colors.text,
    fontSize: 11,
    textAlign: 'right',
  } as CSSProperties,
  select: {
    background: colors.bgInput,
    color: colors.text,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    padding: '4px 6px',
    fontSize: 11,
    fontFamily: 'inherit',
    outline: 'none',
    width: '100%',
    marginBottom: 6,
  } as CSSProperties,
  input: {
    background: colors.bgInput,
    color: colors.text,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    padding: '4px 6px',
    fontSize: 11,
    fontFamily: 'inherit',
    outline: 'none',
    width: 80,
  } as CSSProperties,
  inputFull: {
    background: colors.bgInput,
    color: colors.text,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    padding: '4px 6px',
    fontSize: 11,
    fontFamily: 'inherit',
    outline: 'none',
    width: '100%',
    marginBottom: 6,
  } as CSSProperties,
  rangeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  } as CSSProperties,
  slider: {
    flex: 1,
    accentColor: colors.accent,
  } as CSSProperties,
  radioGroup: {
    display: 'flex',
    gap: 4,
    marginBottom: 6,
  } as CSSProperties,
  radioBtn: (active: boolean) =>
    ({
      flex: 1,
      padding: '5px 4px',
      fontSize: 10,
      textAlign: 'center',
      cursor: 'pointer',
      borderRadius: 3,
      border: `1px solid ${active ? colors.accent : colors.border}`,
      background: active ? colors.accent + '22' : 'transparent',
      color: active ? colors.accent : colors.textMuted,
      transition: 'all 0.15s',
    }) as CSSProperties,
  patchCard: (selected: boolean) =>
    ({
      padding: '6px 8px',
      marginBottom: 6,
      borderRadius: 4,
      border: `1px solid ${selected ? colors.accent : colors.border}`,
      background: selected ? colors.accent + '10' : 'transparent',
      cursor: 'pointer',
    }) as CSSProperties,
  button: (variant: 'primary' | 'danger') =>
    ({
      padding: '6px 14px',
      fontSize: 11,
      fontFamily: 'inherit',
      fontWeight: 600,
      border: 'none',
      borderRadius: 4,
      cursor: 'pointer',
      color: '#fff',
      background: variant === 'primary' ? colors.accent : colors.error,
      marginTop: 8,
    }) as CSSProperties,
  tsItem: (active: boolean) =>
    ({
      padding: '4px 8px',
      cursor: 'pointer',
      borderRadius: 3,
      background: active ? colors.accent + '22' : 'transparent',
      color: active ? colors.accent : colors.text,
      marginBottom: 2,
      fontSize: 11,
    }) as CSSProperties,
};

const colorMaps: ColorMap[] = ['jet', 'viridis', 'coolwarm', 'grayscale', 'plasma'];
const renderModes: { key: RenderMode; label: string }[] = [
  { key: 'surface', label: 'Surface' },
  { key: 'wireframe', label: 'Wire' },
  { key: 'surfaceEdges', label: 'Edges' },
];
const bcTypes = [
  'fixedValue', 'zeroGradient', 'empty', 'symmetry',
  'fixedGradient', 'inletOutlet', 'noSlip', 'slip',
  'calculated', 'processor', 'wedge', 'cyclic',
];
const solverTypes = ['PCG', 'PBiCGStab', 'smoothSolver', 'GAMG'];
const preconditioners = ['DIC', 'DILU', 'FDIC', 'none'];

function MeshPanel() {
  const mesh = useStore((st) => st.mesh);
  if (!mesh) return <div style={{ color: colors.textMuted, padding: '12px 0' }}>No mesh loaded</div>;

  const fmt = (n: number) => n.toLocaleString();
  const bMin = mesh.bounds.min;
  const bMax = mesh.bounds.max;

  return (
    <>
      <div style={s.sectionTitle}>Statistics</div>
      <div style={s.row}><span style={s.label}>Cells</span><span style={s.value}>{fmt(mesh.nCells)}</span></div>
      <div style={s.row}><span style={s.label}>Faces</span><span style={s.value}>{fmt(mesh.nFaces)}</span></div>
      <div style={s.row}><span style={s.label}>Points</span><span style={s.value}>{fmt(mesh.nPoints)}</span></div>
      <div style={s.row}><span style={s.label}>Patches</span><span style={s.value}>{mesh.patchNames.length}</span></div>

      <div style={s.sectionTitle}>Bounding Box</div>
      <div style={s.row}><span style={s.label}>X</span><span style={s.value}>{bMin[0].toFixed(4)} .. {bMax[0].toFixed(4)}</span></div>
      <div style={s.row}><span style={s.label}>Y</span><span style={s.value}>{bMin[1].toFixed(4)} .. {bMax[1].toFixed(4)}</span></div>
      <div style={s.row}><span style={s.label}>Z</span><span style={s.value}>{bMin[2].toFixed(4)} .. {bMax[2].toFixed(4)}</span></div>
    </>
  );
}

function ComparisonSideControls({ side, label }: { side: 'left' | 'right'; label: string }) {
  const config = useStore((st) => st.comparison[side]);
  const setComparisonViewport = useStore((st) => st.setComparisonViewport);
  const fields = useStore((st) => st.fields);

  const fieldNames = Object.keys(fields);

  return (
    <>
      <div style={s.sectionTitle}>Comparison - {label}</div>
      <div style={{ marginBottom: 4 }}>
        <span style={s.label}>Field</span>
        <select
          style={s.select}
          value={config.activeField ?? ''}
          onChange={(e) => {
            const name = e.target.value || null;
            const update: Partial<ViewportConfig> = { activeField: name };
            if (name && fields[name]) {
              update.fieldRange = [fields[name].min, fields[name].max];
            }
            setComparisonViewport(side, update);
          }}
        >
          <option value="">None</option>
          {fieldNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      <div style={{ marginBottom: 4 }}>
        <span style={s.label}>Color Map</span>
        <select
          style={s.select}
          value={config.colorMap}
          onChange={(e) => setComparisonViewport(side, { colorMap: e.target.value as ColorMap })}
        >
          {colorMaps.map((cm) => (
            <option key={cm} value={cm}>{cm}</option>
          ))}
        </select>
      </div>
      <div style={{ marginBottom: 4 }}>
        <span style={s.label}>Render Mode</span>
        <div style={s.radioGroup}>
          {renderModes.map((rm) => (
            <div
              key={rm.key}
              style={s.radioBtn(config.renderMode === rm.key)}
              onClick={() => setComparisonViewport(side, { renderMode: rm.key })}
            >
              {rm.label}
            </div>
          ))}
        </div>
      </div>
      {config.activeField && fields[config.activeField] && (
        <div style={{ marginBottom: 8 }}>
          <div style={s.rangeRow}>
            <span style={{ ...s.label, width: 28 }}>Min</span>
            <input
              type="range"
              style={s.slider}
              min={fields[config.activeField].min}
              max={fields[config.activeField].max}
              step={((fields[config.activeField].max - fields[config.activeField].min) / 200) || 0.01}
              value={config.fieldRange[0]}
              onChange={(e) => setComparisonViewport(side, { fieldRange: [Number(e.target.value), config.fieldRange[1]] })}
            />
            <input
              type="number"
              style={s.input}
              value={config.fieldRange[0]}
              onChange={(e) => setComparisonViewport(side, { fieldRange: [Number(e.target.value), config.fieldRange[1]] })}
            />
          </div>
          <div style={s.rangeRow}>
            <span style={{ ...s.label, width: 28 }}>Max</span>
            <input
              type="range"
              style={s.slider}
              min={fields[config.activeField].min}
              max={fields[config.activeField].max}
              step={((fields[config.activeField].max - fields[config.activeField].min) / 200) || 0.01}
              value={config.fieldRange[1]}
              onChange={(e) => setComparisonViewport(side, { fieldRange: [config.fieldRange[0], Number(e.target.value)] })}
            />
            <input
              type="number"
              style={s.input}
              value={config.fieldRange[1]}
              onChange={(e) => setComparisonViewport(side, { fieldRange: [config.fieldRange[0], Number(e.target.value)] })}
            />
          </div>
        </div>
      )}
    </>
  );
}

function FieldsPanel() {
  const fields = useStore((st) => st.fields);
  const activeField = useStore((st) => st.activeField);
  const setActiveField = useStore((st) => st.setActiveField);
  const colorMap = useStore((st) => st.colorMap);
  const setColorMap = useStore((st) => st.setColorMap);
  const renderMode = useStore((st) => st.renderMode);
  const setRenderMode = useStore((st) => st.setRenderMode);
  const fieldRange = useStore((st) => st.fieldRange);
  const setFieldRange = useStore((st) => st.setFieldRange);
  const vectorFields = useStore((st) => st.vectorFields);
  const arrowGlyphs = useStore((st) => st.arrowGlyphs);
  const setArrowGlyphs = useStore((st) => st.setArrowGlyphs);
  const streamlineConfig = useStore((st) => st.streamlineConfig);
  const setStreamlineConfig = useStore((st) => st.setStreamlineConfig);
  const comparison = useStore((st) => st.comparison);

  const fieldNames = Object.keys(fields);
  const vectorFieldNames = Object.keys(vectorFields);
  const currentField = activeField ? fields[activeField] : null;
  const currentVectorField = activeField ? vectorFields[activeField] : null;
  const hasVectorFields = vectorFieldNames.length > 0;

  return (
    <>
      {comparison.enabled && (
        <>
          <ComparisonSideControls side="left" label="Left" />
          <ComparisonSideControls side="right" label="Right" />
          <div style={{ height: 1, background: '#2a2a4a', margin: '12px 0' }} />
        </>
      )}

      <div style={s.sectionTitle}>Field</div>
      <select
        style={s.select}
        value={activeField ?? ''}
        onChange={(e) => setActiveField(e.target.value || null)}
      >
        <option value="">None</option>
        {fieldNames.map((name) => (
          <option key={name} value={name}>{name}</option>
        ))}
        {vectorFieldNames.map((name) => (
          <option key={name} value={name}>{name} (vector)</option>
        ))}
      </select>

      {currentField && (
        <>
          <div style={s.row}>
            <span style={s.label}>Min</span>
            <span style={s.value}>{currentField.min.toExponential(3)}</span>
          </div>
          <div style={s.row}>
            <span style={s.label}>Max</span>
            <span style={s.value}>{currentField.max.toExponential(3)}</span>
          </div>
        </>
      )}
      {currentVectorField && (
        <>
          <div style={s.row}>
            <span style={s.label}>Type</span>
            <span style={s.value}>vector</span>
          </div>
          <div style={s.row}>
            <span style={s.label}>|Min|</span>
            <span style={s.value}>{currentVectorField.min.toExponential(3)}</span>
          </div>
          <div style={s.row}>
            <span style={s.label}>|Max|</span>
            <span style={s.value}>{currentVectorField.max.toExponential(3)}</span>
          </div>
        </>
      )}

      <div style={s.sectionTitle}>Color Map</div>
      <select
        style={s.select}
        value={colorMap}
        onChange={(e) => setColorMap(e.target.value as ColorMap)}
      >
        {colorMaps.map((cm) => (
          <option key={cm} value={cm}>{cm}</option>
        ))}
      </select>

      <div style={s.sectionTitle}>Range</div>
      <div style={s.rangeRow}>
        <span style={{ ...s.label, width: 28 }}>Min</span>
        <input
          type="range"
          style={s.slider}
          min={currentField?.min ?? 0}
          max={currentField?.max ?? 1}
          step={(((currentField?.max ?? 1) - (currentField?.min ?? 0)) / 200) || 0.01}
          value={fieldRange[0]}
          onChange={(e) => setFieldRange([Number(e.target.value), fieldRange[1]])}
        />
        <input
          type="number"
          style={s.input}
          value={fieldRange[0]}
          onChange={(e) => setFieldRange([Number(e.target.value), fieldRange[1]])}
        />
      </div>
      <div style={s.rangeRow}>
        <span style={{ ...s.label, width: 28 }}>Max</span>
        <input
          type="range"
          style={s.slider}
          min={currentField?.min ?? 0}
          max={currentField?.max ?? 1}
          step={(((currentField?.max ?? 1) - (currentField?.min ?? 0)) / 200) || 0.01}
          value={fieldRange[1]}
          onChange={(e) => setFieldRange([fieldRange[0], Number(e.target.value)])}
        />
        <input
          type="number"
          style={s.input}
          value={fieldRange[1]}
          onChange={(e) => setFieldRange([fieldRange[0], Number(e.target.value)])}
        />
      </div>

      <div style={s.sectionTitle}>Render Mode</div>
      <div style={s.radioGroup}>
        {renderModes.map((rm) => (
          <div
            key={rm.key}
            style={s.radioBtn(renderMode === rm.key)}
            onClick={() => setRenderMode(rm.key)}
          >
            {rm.label}
          </div>
        ))}
      </div>

      {hasVectorFields && (
        <>
          <div style={s.sectionTitle}>Streamlines</div>
          <div style={s.row}>
            <span style={s.label}>Enable</span>
            <input
              type="checkbox"
              checked={streamlineConfig.enabled}
              onChange={(e) => setStreamlineConfig({ enabled: e.target.checked })}
              style={{ accentColor: colors.accent }}
            />
          </div>
          {streamlineConfig.enabled && (
            <>
              <div style={s.rangeRow}>
                <span style={{ ...s.label, width: 50 }}>Seeds</span>
                <input
                  type="range"
                  style={s.slider}
                  min={3}
                  max={50}
                  step={1}
                  value={streamlineConfig.numSeeds}
                  onChange={(e) => setStreamlineConfig({ numSeeds: Number(e.target.value) })}
                />
                <span style={{ ...s.value, width: 24 }}>{streamlineConfig.numSeeds}</span>
              </div>
              <div style={s.rangeRow}>
                <span style={{ ...s.label, width: 50 }}>Step</span>
                <input
                  type="range"
                  style={s.slider}
                  min={0.001}
                  max={0.1}
                  step={0.001}
                  value={streamlineConfig.stepSize}
                  onChange={(e) => setStreamlineConfig({ stepSize: Number(e.target.value) })}
                />
                <span style={{ ...s.value, width: 40 }}>{streamlineConfig.stepSize.toFixed(3)}</span>
              </div>
              <div style={s.rangeRow}>
                <span style={{ ...s.label, width: 50 }}>Steps</span>
                <input
                  type="range"
                  style={s.slider}
                  min={50}
                  max={1000}
                  step={50}
                  value={streamlineConfig.maxSteps}
                  onChange={(e) => setStreamlineConfig({ maxSteps: Number(e.target.value) })}
                />
                <span style={{ ...s.value, width: 32 }}>{streamlineConfig.maxSteps}</span>
              </div>
            </>
          )}

          <div style={s.sectionTitle}>Vector Glyphs</div>
          <div style={s.row}>
            <span style={s.label}>Show Arrows</span>
            <input
              type="checkbox"
              checked={arrowGlyphs.enabled}
              onChange={(e) => setArrowGlyphs({ enabled: e.target.checked })}
              style={{ accentColor: colors.accent }}
            />
          </div>
          {arrowGlyphs.enabled && (
            <>
              <div style={s.rangeRow}>
                <span style={{ ...s.label, width: 50 }}>Scale</span>
                <input
                  type="range"
                  style={s.slider}
                  min={0.1}
                  max={5}
                  step={0.1}
                  value={arrowGlyphs.scale}
                  onChange={(e) => setArrowGlyphs({ scale: Number(e.target.value) })}
                />
                <span style={{ ...s.value, width: 32 }}>{arrowGlyphs.scale.toFixed(1)}</span>
              </div>
              <div style={s.rangeRow}>
                <span style={{ ...s.label, width: 50 }}>Density</span>
                <input
                  type="range"
                  style={s.slider}
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={arrowGlyphs.density}
                  onChange={(e) => setArrowGlyphs({ density: Number(e.target.value) })}
                />
                <span style={{ ...s.value, width: 32 }}>{arrowGlyphs.density.toFixed(2)}</span>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}

function getValidation(bc: BoundaryCondition): { message: string; color: string } | null {
  if (!bc.type) {
    return { message: 'No BC type set', color: '#ff9800' };
  }
  if (bc.type === 'fixedValue' && bc.value == null) {
    return { message: 'Value required', color: colors.error };
  }
  return null;
}

function formatBcExport(boundaryConditions: BoundaryCondition[]): string {
  const lines: string[] = ['boundaryField', '{'];
  for (const bc of boundaryConditions) {
    lines.push(`    ${bc.patchName}`);
    lines.push('    {');
    lines.push(`        type    ${bc.type};`);
    if (bc.type === 'fixedValue' && bc.value != null) {
      if (Array.isArray(bc.value)) {
        lines.push(`        value   uniform (${bc.value.join(' ')});`);
      } else {
        lines.push(`        value   uniform ${bc.value};`);
      }
    }
    lines.push('    }');
  }
  lines.push('}');
  return lines.join('\n');
}

function FixedValueInput({ bc, updateBoundaryCondition }: {
  bc: BoundaryCondition;
  updateBoundaryCondition: (name: string, updates: Partial<BoundaryCondition>) => void;
}) {
  const isVector = Array.isArray(bc.value);
  const [vectorMode, setVectorMode] = useState(isVector);

  const toggleMode = () => {
    const newVectorMode = !vectorMode;
    setVectorMode(newVectorMode);
    if (newVectorMode) {
      const scalar = typeof bc.value === 'number' ? bc.value : 0;
      updateBoundaryCondition(bc.patchName, { value: [scalar, 0, 0] });
    } else {
      const scalar = Array.isArray(bc.value) ? bc.value[0] : (typeof bc.value === 'number' ? bc.value : 0);
      updateBoundaryCondition(bc.patchName, { value: scalar });
    }
  };

  const toggleStyle: CSSProperties = {
    padding: '2px 6px',
    fontSize: 9,
    fontFamily: 'inherit',
    fontWeight: 600,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    cursor: 'pointer',
    color: colors.accent,
    background: colors.bgInput,
    flexShrink: 0,
  };

  if (vectorMode) {
    const vec = Array.isArray(bc.value) ? bc.value : [typeof bc.value === 'number' ? bc.value : 0, 0, 0];
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={s.label}>Value</span>
          <button style={toggleStyle} onClick={toggleMode}>vector</button>
        </div>
        {['x', 'y', 'z'].map((axis, i) => (
          <div key={axis} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
            <span style={{ ...s.label, width: 12, textAlign: 'right' }}>{axis}</span>
            <input
              type="number"
              style={{ ...s.input, flex: 1, width: 'auto' }}
              value={vec[i] ?? 0}
              onChange={(e) => {
                const newVec = [...vec];
                newVec[i] = Number(e.target.value);
                updateBoundaryCondition(bc.patchName, { value: newVec });
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={(e) => e.stopPropagation()}>
      <span style={s.label}>Value</span>
      <input
        type="number"
        style={s.input}
        value={typeof bc.value === 'number' ? bc.value : 0}
        onChange={(e) => updateBoundaryCondition(bc.patchName, { value: Number(e.target.value) })}
      />
      <button style={toggleStyle} onClick={toggleMode}>scalar</button>
    </div>
  );
}

function BoundaryConditionsPanel() {
  const boundaryConditions = useStore((st) => st.boundaryConditions);
  const updateBoundaryCondition = useStore((st) => st.updateBoundaryCondition);
  const selectedPatch = useStore((st) => st.selectedPatch);
  const setSelectedPatch = useStore((st) => st.setSelectedPatch);

  if (boundaryConditions.length === 0) {
    return <div style={{ color: colors.textMuted, padding: '12px 0' }}>No boundary conditions defined</div>;
  }

  const allEmpty = boundaryConditions.length > 0 && boundaryConditions.every((bc) => bc.type === 'empty');

  const handleExport = () => {
    const text = formatBcExport(boundaryConditions);
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'boundaryConditions.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div style={s.sectionTitle}>Patch Conditions</div>
      {allEmpty && (
        <div style={{ fontSize: 10, color: colors.accent, marginBottom: 6 }}>
          All patches set to empty
        </div>
      )}
      {boundaryConditions.map((bc) => {
        const selected = selectedPatch === bc.patchName;
        const validation = getValidation(bc);
        return (
          <div
            key={bc.patchName}
            style={s.patchCard(selected)}
            onClick={() => setSelectedPatch(selected ? null : bc.patchName)}
          >
            <div style={{ fontWeight: 600, marginBottom: 4, color: selected ? colors.accent : colors.text }}>
              {bc.patchName}
            </div>
            <div style={{ marginBottom: 4 }}>
              <select
                style={{ ...s.select, marginBottom: 0 }}
                value={bc.type}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => updateBoundaryCondition(bc.patchName, { type: e.target.value })}
              >
                {bcTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            {bc.type === 'fixedValue' && (
              <FixedValueInput bc={bc} updateBoundaryCondition={updateBoundaryCondition} />
            )}
            {validation && (
              <div style={{ fontSize: 10, color: validation.color, marginTop: 4 }}>
                {validation.message}
              </div>
            )}
          </div>
        );
      })}
      <button style={s.button('primary')} onClick={handleExport}>
        Export BCs
      </button>
    </>
  );
}

function SolverPanel() {
  const solverSettings = useStore((st) => st.solverSettings);
  const setSolverSettings = useStore((st) => st.setSolverSettings);
  const solverState = useStore((st) => st.solverState);
  const setSolverState = useStore((st) => st.setSolverState);

  const isRunning = solverState === 'running';

  return (
    <>
      <div style={s.sectionTitle}>controlDict</div>
      <div style={s.row}>
        <span style={s.label}>Application</span>
        <span style={s.value}>{solverSettings.application}</span>
      </div>
      <div style={s.row}>
        <span style={s.label}>End Time</span>
        <input
          type="number"
          style={s.input}
          value={solverSettings.endTime}
          onChange={(e) => setSolverSettings({ endTime: Number(e.target.value) })}
        />
      </div>
      <div style={s.row}>
        <span style={s.label}>Delta T</span>
        <input
          type="number"
          style={s.input}
          step={0.0001}
          value={solverSettings.deltaT}
          onChange={(e) => setSolverSettings({ deltaT: Number(e.target.value) })}
        />
      </div>
      <div style={s.row}>
        <span style={s.label}>Write Interval</span>
        <input
          type="number"
          style={s.input}
          step={0.1}
          value={solverSettings.writeInterval}
          onChange={(e) => setSolverSettings({ writeInterval: Number(e.target.value) })}
        />
      </div>

      <div style={s.sectionTitle}>fvSolution</div>
      <div style={{ marginBottom: 4 }}>
        <span style={s.label}>Solver</span>
        <select
          style={s.select}
          value={solverSettings.solver}
          onChange={(e) => setSolverSettings({ solver: e.target.value })}
        >
          {solverTypes.map((sv) => (
            <option key={sv} value={sv}>{sv}</option>
          ))}
        </select>
      </div>
      <div style={{ marginBottom: 4 }}>
        <span style={s.label}>Preconditioner</span>
        <select
          style={s.select}
          value={solverSettings.preconditioner}
          onChange={(e) => setSolverSettings({ preconditioner: e.target.value })}
        >
          {preconditioners.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
      <div style={s.row}>
        <span style={s.label}>Tolerance</span>
        <input
          type="number"
          style={s.input}
          step={1e-7}
          value={solverSettings.tolerance}
          onChange={(e) => setSolverSettings({ tolerance: Number(e.target.value) })}
        />
      </div>
      <div style={s.row}>
        <span style={s.label}>Rel. Tolerance</span>
        <input
          type="number"
          style={s.input}
          step={0.01}
          value={solverSettings.relTol}
          onChange={(e) => setSolverSettings({ relTol: Number(e.target.value) })}
        />
      </div>

      <div style={{ marginTop: 12 }}>
        <button
          style={s.button(isRunning ? 'danger' : 'primary')}
          onClick={() => setSolverState(isRunning ? 'idle' : 'running')}
        >
          {isRunning ? 'Stop Solver' : 'Run Solver'}
        </button>
      </div>
    </>
  );
}

function ResultsPanel() {
  const timeSteps = useStore((st) => st.timeSteps);
  const currentTime = useStore((st) => st.currentTime);
  const setCurrentTime = useStore((st) => st.setCurrentTime);

  if (timeSteps.length === 0) {
    return <div style={{ color: colors.textMuted, padding: '12px 0' }}>No results available</div>;
  }

  return (
    <>
      <div style={s.sectionTitle}>Time Steps</div>
      {timeSteps.map((ts) => (
        <div
          key={ts.label}
          style={s.tsItem(currentTime === ts.label)}
          onClick={() => setCurrentTime(ts.label)}
        >
          <div>t = {ts.label}</div>
          {ts.fields.length > 0 && (
            <div style={{ fontSize: 10, color: colors.textMuted, marginTop: 1 }}>
              {ts.fields.join(', ')}
            </div>
          )}
        </div>
      ))}
    </>
  );
}

const panelMap: Record<string, () => ReactElement> = {
  mesh: MeshPanel,
  fields: FieldsPanel,
  boundaryConditions: BoundaryConditionsPanel,
  solver: SolverPanel,
  results: ResultsPanel,
};

const sectionLabels: Record<string, string> = {
  mesh: 'Mesh Properties',
  fields: 'Field Properties',
  boundaryConditions: 'Boundary Conditions',
  solver: 'Solver Settings',
  results: 'Results',
};

export function PropertyPanel() {
  const activeSection = useStore((st) => st.activeSection);
  const Panel = panelMap[activeSection];

  return (
    <div style={s.container}>
      <div style={s.header}>{sectionLabels[activeSection] ?? 'Properties'}</div>
      <div style={s.body}>
        {Panel ? <Panel /> : null}
      </div>
    </div>
  );
}
