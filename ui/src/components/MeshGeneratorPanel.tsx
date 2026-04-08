import { useState, type CSSProperties } from 'react';
import { useStore } from '../store/useStore';
import {
  generateRectMesh,
  generateCylinderMesh,
  generateLShapeMesh,
} from '../lib/meshGenerator';
import type {
  RectMeshParams,
  CylinderMeshParams,
  LShapeMeshParams,
} from '../lib/meshGenerator';

const colors = {
  bg: '#1a1a2e',
  panel: '#16213e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
  success: '#00ff88',
};

const font = "'JetBrains Mono', 'Fira Code', 'Consolas', monospace";

type GeneratorType = 'rectangle' | 'cylinder' | 'lshape';

const defaultRect: RectMeshParams = {
  nx: 20, ny: 20,
  x0: 0, x1: 1, y0: 0, y1: 1,
  dz: 0.01,
  gradingX: 1.0, gradingY: 1.0,
  patchNames: ['left', 'right', 'bottom', 'top', 'frontAndBack'],
};

const defaultCylinder: CylinderMeshParams = {
  nr: 8, nTheta: 16,
  rInner: 0.1, rOuter: 1.0,
  dz: 0.01,
  patchNames: ['inner', 'outer', 'frontAndBack'],
};

const defaultLShape: LShapeMeshParams = {
  nxInlet: 10, nyInlet: 5,
  nxExpansion: 15, nyExpansion: 10,
  inletLength: 0.5, inletHeight: 0.5,
  expansionLength: 1.5, totalHeight: 1.0,
  dz: 0.01,
  patchNames: ['inlet', 'outlet', 'walls', 'step', 'frontAndBack'],
};

interface GeneratedSummary {
  nCells: number;
  nPoints: number;
  patches: string[];
}

export function MeshGeneratorPanel() {
  const store = useStore;
  const [type, setType] = useState<GeneratorType>('rectangle');
  const [rectParams, setRectParams] = useState<RectMeshParams>({ ...defaultRect });
  const [cylParams, setCylParams] = useState<CylinderMeshParams>({ ...defaultCylinder });
  const [lParams, setLParams] = useState<LShapeMeshParams>({ ...defaultLShape });
  const [summary, setSummary] = useState<GeneratedSummary | null>(null);

  const handleGenerate = () => {
    let mesh;
    switch (type) {
      case 'rectangle':
        mesh = generateRectMesh(rectParams);
        break;
      case 'cylinder':
        mesh = generateCylinderMesh(cylParams);
        break;
      case 'lshape':
        mesh = generateLShapeMesh(lParams);
        break;
    }

    const state = store.getState();
    state.setMesh(mesh);
    state.setBoundaryConditions(
      mesh.patchNames.map((name) => ({
        patchName: name,
        type: name === 'frontAndBack' ? 'empty' : 'zeroGradient',
      })),
    );
    state.setTimeSteps([]);
    state.setActiveField(null);
    state.addConsoleLine(
      `Generated ${type} mesh: ${mesh.nCells} cells, ${mesh.nPoints} points, ${mesh.patchNames.length} patches`,
    );

    setSummary({
      nCells: mesh.nCells,
      nPoints: mesh.nPoints,
      patches: mesh.patchNames,
    });
  };

  const tabs: { key: GeneratorType; label: string }[] = [
    { key: 'rectangle', label: 'Rectangle' },
    { key: 'cylinder', label: 'Cylinder' },
    { key: 'lshape', label: 'L-Shape' },
  ];

  const renderNumberInput = (
    label: string,
    value: number,
    onChange: (v: number) => void,
    step?: number,
  ) => (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input
        type="number"
        style={styles.input}
        value={value}
        step={step ?? (Number.isInteger(value) ? 1 : 0.01)}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      />
    </div>
  );

  const renderRectForm = () => (
    <div style={styles.formGrid}>
      {renderNumberInput('Cells X', rectParams.nx, (v) => setRectParams({ ...rectParams, nx: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('Cells Y', rectParams.ny, (v) => setRectParams({ ...rectParams, ny: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('X min', rectParams.x0, (v) => setRectParams({ ...rectParams, x0: v }))}
      {renderNumberInput('X max', rectParams.x1, (v) => setRectParams({ ...rectParams, x1: v }))}
      {renderNumberInput('Y min', rectParams.y0, (v) => setRectParams({ ...rectParams, y0: v }))}
      {renderNumberInput('Y max', rectParams.y1, (v) => setRectParams({ ...rectParams, y1: v }))}
      {renderNumberInput('Slab dz', rectParams.dz, (v) => setRectParams({ ...rectParams, dz: v }), 0.001)}
      {renderNumberInput('Grading X', rectParams.gradingX, (v) => setRectParams({ ...rectParams, gradingX: v }), 0.1)}
      {renderNumberInput('Grading Y', rectParams.gradingY, (v) => setRectParams({ ...rectParams, gradingY: v }), 0.1)}
    </div>
  );

  const renderCylinderForm = () => (
    <div style={styles.formGrid}>
      {renderNumberInput('Radial cells', cylParams.nr, (v) => setCylParams({ ...cylParams, nr: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('Circ. cells', cylParams.nTheta, (v) => setCylParams({ ...cylParams, nTheta: Math.max(3, Math.round(v)) }))}
      {renderNumberInput('Inner radius', cylParams.rInner, (v) => setCylParams({ ...cylParams, rInner: Math.max(0, v) }))}
      {renderNumberInput('Outer radius', cylParams.rOuter, (v) => setCylParams({ ...cylParams, rOuter: v }))}
      {renderNumberInput('Slab dz', cylParams.dz, (v) => setCylParams({ ...cylParams, dz: v }), 0.001)}
    </div>
  );

  const renderLShapeForm = () => (
    <div style={styles.formGrid}>
      {renderNumberInput('Inlet cells X', lParams.nxInlet, (v) => setLParams({ ...lParams, nxInlet: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('Inlet cells Y', lParams.nyInlet, (v) => setLParams({ ...lParams, nyInlet: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('Expansion cells X', lParams.nxExpansion, (v) => setLParams({ ...lParams, nxExpansion: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('Expansion cells Y', lParams.nyExpansion, (v) => setLParams({ ...lParams, nyExpansion: Math.max(1, Math.round(v)) }))}
      {renderNumberInput('Inlet length', lParams.inletLength, (v) => setLParams({ ...lParams, inletLength: v }))}
      {renderNumberInput('Inlet height', lParams.inletHeight, (v) => setLParams({ ...lParams, inletHeight: v }))}
      {renderNumberInput('Expansion length', lParams.expansionLength, (v) => setLParams({ ...lParams, expansionLength: v }))}
      {renderNumberInput('Total height', lParams.totalHeight, (v) => setLParams({ ...lParams, totalHeight: v }))}
      {renderNumberInput('Slab dz', lParams.dz, (v) => setLParams({ ...lParams, dz: v }), 0.001)}
    </div>
  );

  return (
    <div style={styles.container}>
      {/* Type selector tabs */}
      <div style={styles.tabs}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            style={{
              ...styles.tab,
              borderColor: type === tab.key ? colors.accent : colors.border,
              color: type === tab.key ? colors.accent : colors.textMuted,
              background: type === tab.key ? colors.accent + '15' : 'transparent',
            }}
            onClick={() => { setType(tab.key); setSummary(null); }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Parameter form */}
      <div style={styles.formContainer}>
        {type === 'rectangle' && renderRectForm()}
        {type === 'cylinder' && renderCylinderForm()}
        {type === 'lshape' && renderLShapeForm()}
      </div>

      {/* Generate button */}
      <button style={styles.generateBtn} onClick={handleGenerate}>
        Generate Mesh
      </button>

      {/* Summary */}
      {summary && (
        <div style={styles.summary}>
          <div style={{ fontSize: 11, color: colors.success, fontWeight: 600, marginBottom: 6 }}>
            Mesh generated
          </div>
          <div style={styles.summaryRow}>
            <span style={styles.summaryLabel}>Cells:</span>
            <span style={styles.summaryValue}>{summary.nCells.toLocaleString()}</span>
          </div>
          <div style={styles.summaryRow}>
            <span style={styles.summaryLabel}>Points:</span>
            <span style={styles.summaryValue}>{summary.nPoints.toLocaleString()}</span>
          </div>
          <div style={styles.summaryRow}>
            <span style={styles.summaryLabel}>Patches:</span>
            <span style={styles.summaryValue}>{summary.patches.join(', ')}</span>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  container: {
    marginTop: 8,
    padding: 14,
    borderRadius: 6,
    border: `1px solid ${colors.border}`,
    background: colors.panel,
  },
  tabs: {
    display: 'flex',
    gap: 8,
    marginBottom: 14,
  },
  tab: {
    flex: 1,
    padding: '7px 10px',
    fontSize: 12,
    fontWeight: 600,
    fontFamily: font,
    border: `2px solid`,
    borderRadius: 4,
    background: 'transparent',
    cursor: 'pointer',
    textAlign: 'center' as const,
    transition: 'border-color 0.15s, color 0.15s',
  },
  formContainer: {
    marginBottom: 12,
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr 1fr',
    gap: 10,
  },
  field: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 3,
  },
  label: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.04em',
    fontFamily: font,
  },
  input: {
    background: colors.bg,
    color: colors.text,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    padding: '5px 8px',
    fontSize: 12,
    fontFamily: font,
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box' as const,
  },
  generateBtn: {
    width: '100%',
    padding: '9px 16px',
    fontSize: 12,
    fontWeight: 600,
    fontFamily: font,
    border: `1px solid ${colors.accent}`,
    borderRadius: 4,
    background: colors.accent + '20',
    color: colors.accent,
    cursor: 'pointer',
    transition: 'background 0.15s',
  },
  summary: {
    marginTop: 12,
    padding: 10,
    borderRadius: 4,
    border: `1px solid ${colors.border}`,
    background: colors.bg,
  },
  summaryRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 11,
    marginBottom: 2,
  },
  summaryLabel: {
    color: colors.textMuted,
    fontFamily: font,
  },
  summaryValue: {
    color: colors.text,
    fontWeight: 600,
    fontFamily: font,
  },
};
