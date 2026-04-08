import { useState, type CSSProperties } from 'react';
import { useStore } from '../store/useStore';
import { loadInlineDemo } from '../lib/demoCase';
import { openFilePicker } from './FileImport';
import { TEMPLATES, loadTemplate } from '../lib/templates';
import { X, Check, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { MeshGeneratorPanel } from './MeshGeneratorPanel';

const colors = {
  bg: '#1a1a2e',
  panel: '#16213e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
  success: '#00ff88',
  error: '#ff4444',
};

const font = "'JetBrains Mono', 'Fira Code', 'Consolas', monospace";

const SOLVERS = [
  { id: 'laplacianFoam', name: 'laplacianFoam', desc: 'Steady-state heat diffusion', available: true },
  { id: 'simpleFoam', name: 'simpleFoam', desc: '2D lid-driven cavity flow', available: true },
  { id: 'pimpleFoam', name: 'pimpleFoam', desc: 'Transient incompressible', available: false },
  { id: 'scalarTransportFoam', name: 'scalarTransportFoam', desc: 'Passive scalar transport', available: true },
] as const;

const STEP_LABELS = [
  'Select Application',
  'Load or Generate Mesh',
  'Configure Boundary Conditions',
  'Solver Parameters',
  'Review & Run',
];

const BC_TYPES = ['fixedValue', 'zeroGradient', 'empty', 'symmetry'];
const SOLVER_TYPES = ['PCG', 'PBiCGStab', 'smoothSolver', 'GAMG'];
const PRECONDITIONERS = ['DIC', 'DILU', 'FDIC', 'none'];

export function CaseWizard() {
  const wizardOpen = useStore((st) => st.wizardOpen);
  const setWizardOpen = useStore((st) => st.setWizardOpen);
  const mesh = useStore((st) => st.mesh);
  const boundaryConditions = useStore((st) => st.boundaryConditions);
  const updateBoundaryCondition = useStore((st) => st.updateBoundaryCondition);
  const solverSettings = useStore((st) => st.solverSettings);
  const setSolverSettings = useStore((st) => st.setSolverSettings);
  const setSolverState = useStore((st) => st.setSolverState);

  const [step, setStep] = useState(0);
  const [selectedSolver, setSelectedSolver] = useState<string>('laplacianFoam');

  if (!wizardOpen) return null;

  const close = () => {
    setWizardOpen(false);
    setStep(0);
  };

  const canNext = (): boolean => {
    switch (step) {
      case 0: return !!selectedSolver;
      case 1: return mesh != null;
      case 2: return true;
      case 3: return true;
      default: return false;
    }
  };

  const handleNext = () => {
    if (step < 4 && canNext()) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const handleLoadDemo = () => {
    loadInlineDemo();
  };

  const handleImportCase = () => {
    openFilePicker();
  };

  const handleLoadTemplate = (templateId: string) => {
    loadTemplate(templateId);
    const template = TEMPLATES.find(t => t.id === templateId);
    if (template) setSelectedSolver(template.application);
  };

  const handleRun = () => {
    setSolverSettings({ application: selectedSolver });
    setSolverState('running');
    close();
  };

  // --- Step renderers ---

  const renderStepIndicator = () => (
    <div style={styles.stepIndicator}>
      {STEP_LABELS.map((label, i) => {
        const completed = i < step;
        const active = i === step;
        return (
          <div key={i} style={styles.stepItem}>
            {i > 0 && (
              <div style={{
                ...styles.stepLine,
                background: completed ? colors.success : colors.border,
              }} />
            )}
            <div style={{
              ...styles.stepCircle,
              background: completed ? colors.success : active ? colors.accent : 'transparent',
              borderColor: completed ? colors.success : active ? colors.accent : colors.border,
              color: completed || active ? colors.bg : colors.textMuted,
            }}>
              {completed ? <Check size={12} /> : i + 1}
            </div>
            <span style={{
              ...styles.stepLabel,
              color: active ? colors.accent : completed ? colors.success : colors.textMuted,
            }}>{label}</span>
          </div>
        );
      })}
    </div>
  );

  const renderStep0 = () => (
    <div>
      <h3 style={styles.sectionTitle}>Select Application</h3>
      <div style={styles.solverGrid}>
        {SOLVERS.map((solver) => {
          const selected = selectedSolver === solver.id;
          const disabled = !solver.available;
          return (
            <button
              key={solver.id}
              style={{
                ...styles.solverCard,
                borderColor: selected ? colors.accent : colors.border,
                background: selected ? colors.accent + '15' : colors.panel,
                opacity: disabled ? 0.5 : 1,
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}
              onClick={() => { if (!disabled) setSelectedSolver(solver.id); }}
              disabled={disabled}
            >
              <div style={{ fontSize: 13, fontWeight: 600, color: selected ? colors.accent : colors.text }}>
                {solver.name}
              </div>
              <div style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
                {solver.desc}
              </div>
              {disabled && (
                <span style={styles.comingSoonBadge}>Coming soon</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderStep1 = () => (
    <div>
      <h3 style={styles.sectionTitle}>Quick Start</h3>
      <div style={styles.meshOptions}>
        <button style={styles.meshOptionBtn} onClick={handleLoadDemo}>
          <div style={{ fontSize: 24, marginBottom: 8 }}>&#9638;</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Use Demo Mesh</div>
          <div style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
            Load a pre-built 1D flange case
          </div>
        </button>
        <button style={styles.meshOptionBtn} onClick={handleImportCase}>
          <div style={{ fontSize: 24, marginBottom: 8 }}>&#128194;</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Import Case Folder</div>
          <div style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
            Select an OpenFOAM case directory
          </div>
        </button>
      </div>
      <h3 style={{ ...styles.sectionTitle, marginTop: 20 }}>Or Generate a Mesh</h3>
      <MeshGeneratorPanel />
      <h3 style={{ ...styles.sectionTitle, marginTop: 20 }}>Or Choose a Template</h3>
      <div style={styles.templateGrid}>
        {TEMPLATES.map(t => (
          <button key={t.id} style={styles.templateCard} onClick={() => handleLoadTemplate(t.id)}>
            <div style={{ fontSize: 13, fontWeight: 600, color: colors.text }}>{t.name}</div>
            <div style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>{t.description}</div>
            <div style={{ fontSize: 10, color: colors.accent, marginTop: 6 }}>{t.application}</div>
          </button>
        ))}
      </div>
      {mesh && (
        <div style={styles.meshSummary}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Check size={16} style={{ color: colors.success }} />
            <span style={{ color: colors.success, fontWeight: 600 }}>Mesh Loaded</span>
          </div>
          <div style={styles.summaryGrid}>
            <div style={styles.summaryItem}>
              <span style={styles.summaryLabel}>Cells</span>
              <span style={styles.summaryValue}>{mesh.nCells.toLocaleString()}</span>
            </div>
            <div style={styles.summaryItem}>
              <span style={styles.summaryLabel}>Faces</span>
              <span style={styles.summaryValue}>{mesh.nFaces.toLocaleString()}</span>
            </div>
            <div style={styles.summaryItem}>
              <span style={styles.summaryLabel}>Points</span>
              <span style={styles.summaryValue}>{mesh.nPoints.toLocaleString()}</span>
            </div>
            <div style={styles.summaryItem}>
              <span style={styles.summaryLabel}>Patches</span>
              <span style={styles.summaryValue}>{mesh.patchNames.length}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderStep2 = () => (
    <div>
      <h3 style={styles.sectionTitle}>Configure Boundary Conditions</h3>
      {(!mesh || boundaryConditions.length === 0) ? (
        <div style={{ color: colors.textMuted, fontSize: 12, padding: '16px 0' }}>
          No patches available. Load a mesh first.
        </div>
      ) : (
        <div style={styles.bcList}>
          {boundaryConditions.map((bc) => (
            <div key={bc.patchName} style={styles.bcRow}>
              <div style={styles.bcPatchName}>{bc.patchName}</div>
              <select
                style={styles.input}
                value={bc.type}
                onChange={(e) => updateBoundaryCondition(bc.patchName, { type: e.target.value })}
              >
                {BC_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              {bc.type === 'fixedValue' && (
                <input
                  type="number"
                  style={{ ...styles.input, width: 80 }}
                  value={bc.value != null ? (Array.isArray(bc.value) ? bc.value[0] : bc.value) : 0}
                  onChange={(e) => updateBoundaryCondition(bc.patchName, { value: parseFloat(e.target.value) || 0 })}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderStep3 = () => (
    <div>
      <h3 style={styles.sectionTitle}>Solver Parameters</h3>
      <div style={styles.formGrid}>
        <div style={styles.formField}>
          <label style={styles.formLabel}>End Time</label>
          <input
            type="number"
            style={styles.input}
            value={solverSettings.endTime}
            onChange={(e) => setSolverSettings({ endTime: parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div style={styles.formField}>
          <label style={styles.formLabel}>Delta T</label>
          <input
            type="number"
            style={styles.input}
            value={solverSettings.deltaT}
            step="0.001"
            onChange={(e) => setSolverSettings({ deltaT: parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div style={styles.formField}>
          <label style={styles.formLabel}>Write Interval</label>
          <input
            type="number"
            style={styles.input}
            value={solverSettings.writeInterval}
            step="0.1"
            onChange={(e) => setSolverSettings({ writeInterval: parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div style={styles.formField}>
          <label style={styles.formLabel}>Solver Type</label>
          <select
            style={styles.input}
            value={solverSettings.solver}
            onChange={(e) => setSolverSettings({ solver: e.target.value })}
          >
            {SOLVER_TYPES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div style={styles.formField}>
          <label style={styles.formLabel}>Preconditioner</label>
          <select
            style={styles.input}
            value={solverSettings.preconditioner}
            onChange={(e) => setSolverSettings({ preconditioner: e.target.value })}
          >
            {PRECONDITIONERS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div style={styles.formField}>
          <label style={styles.formLabel}>Tolerance</label>
          <input
            type="number"
            style={styles.input}
            value={solverSettings.tolerance}
            step="1e-7"
            onChange={(e) => setSolverSettings({ tolerance: parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div style={styles.formField}>
          <label style={styles.formLabel}>Rel Tol</label>
          <input
            type="number"
            style={styles.input}
            value={solverSettings.relTol}
            step="0.01"
            onChange={(e) => setSolverSettings({ relTol: parseFloat(e.target.value) || 0 })}
          />
        </div>
      </div>
    </div>
  );

  const renderStep4 = () => (
    <div>
      <h3 style={styles.sectionTitle}>Review & Run</h3>
      <div style={styles.reviewGrid}>
        <div style={styles.reviewCard}>
          <div style={styles.reviewCardTitle}>Application</div>
          <div style={styles.reviewCardValue}>{selectedSolver}</div>
        </div>
        <div style={styles.reviewCard}>
          <div style={styles.reviewCardTitle}>Mesh</div>
          <div style={styles.reviewCardValue}>
            {mesh ? `${mesh.nCells} cells, ${mesh.patchNames.length} patches` : 'Not loaded'}
          </div>
        </div>
        <div style={styles.reviewCard}>
          <div style={styles.reviewCardTitle}>Boundary Conditions</div>
          <div style={{ fontSize: 11, color: colors.textMuted }}>
            {boundaryConditions.map((bc) => (
              <div key={bc.patchName}>
                {bc.patchName}: {bc.type}{bc.type === 'fixedValue' && bc.value != null ? ` = ${bc.value}` : ''}
              </div>
            ))}
          </div>
        </div>
        <div style={styles.reviewCard}>
          <div style={styles.reviewCardTitle}>Solver Settings</div>
          <div style={{ fontSize: 11, color: colors.textMuted }}>
            <div>End Time: {solverSettings.endTime}, Delta T: {solverSettings.deltaT}</div>
            <div>Write Interval: {solverSettings.writeInterval}</div>
            <div>Solver: {solverSettings.solver}, Preconditioner: {solverSettings.preconditioner}</div>
            <div>Tolerance: {solverSettings.tolerance}, Rel Tol: {solverSettings.relTol}</div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, marginTop: 24, justifyContent: 'center' }}>
        <button style={styles.primaryBtn} onClick={handleRun}>
          <Play size={14} /> Run Solver
        </button>
        <button style={styles.secondaryBtn} onClick={close}>
          Save & Close
        </button>
      </div>
    </div>
  );

  const stepRenderers = [renderStep0, renderStep1, renderStep2, renderStep3, renderStep4];

  return (
    <div style={styles.overlay} onClick={close}>
      <div style={styles.card} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={styles.header}>
          <span style={styles.headerTitle}>New Case Setup</span>
          <button style={styles.closeBtn} onClick={close}>
            <X size={16} />
          </button>
        </div>

        {/* Step indicator */}
        {renderStepIndicator()}

        {/* Step content */}
        <div style={styles.content}>
          {stepRenderers[step]()}
        </div>

        {/* Navigation */}
        {step < 4 && (
          <div style={styles.nav}>
            <button
              style={{
                ...styles.navBtn,
                opacity: step === 0 ? 0.3 : 1,
                cursor: step === 0 ? 'not-allowed' : 'pointer',
              }}
              onClick={handleBack}
              disabled={step === 0}
            >
              <ChevronLeft size={14} /> Back
            </button>
            <button
              style={{
                ...styles.navBtn,
                ...styles.navBtnPrimary,
                opacity: canNext() ? 1 : 0.4,
                cursor: canNext() ? 'pointer' : 'not-allowed',
              }}
              onClick={handleNext}
              disabled={!canNext()}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 10000,
    background: 'rgba(0,0,0,0.7)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: font,
  },
  card: {
    width: 680,
    maxHeight: '80vh',
    overflow: 'auto',
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: 8,
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    borderBottom: `1px solid ${colors.border}`,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: colors.accent,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: colors.textMuted,
    cursor: 'pointer',
    padding: 4,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndicator: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px 20px',
    gap: 0,
    borderBottom: `1px solid ${colors.border}`,
  },
  stepItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  stepLine: {
    width: 32,
    height: 2,
    borderRadius: 1,
    marginRight: 6,
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: '50%',
    border: '2px solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 11,
    fontWeight: 700,
    flexShrink: 0,
    fontFamily: font,
  },
  stepLabel: {
    fontSize: 10,
    whiteSpace: 'nowrap',
    fontFamily: font,
  },
  content: {
    padding: '20px 24px',
    flex: 1,
    overflow: 'auto',
  },
  nav: {
    display: 'flex',
    justifyContent: 'space-between',
    padding: '12px 20px',
    borderTop: `1px solid ${colors.border}`,
  },
  navBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 16px',
    fontSize: 12,
    fontFamily: font,
    border: `1px solid ${colors.border}`,
    borderRadius: 4,
    background: 'transparent',
    color: colors.text,
    cursor: 'pointer',
  },
  navBtnPrimary: {
    borderColor: colors.accent,
    color: colors.accent,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 600,
    color: colors.text,
    marginTop: 0,
    marginBottom: 16,
    fontFamily: font,
  },
  solverGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
  },
  solverCard: {
    position: 'relative' as const,
    padding: '16px',
    borderRadius: 6,
    border: '2px solid',
    textAlign: 'left' as const,
    fontFamily: font,
    transition: 'border-color 0.15s',
  },
  comingSoonBadge: {
    position: 'absolute' as const,
    top: 8,
    right: 8,
    fontSize: 9,
    padding: '2px 6px',
    borderRadius: 3,
    background: colors.border,
    color: colors.textMuted,
    fontFamily: font,
  },
  templateGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 10,
    marginTop: 12,
  },
  templateCard: {
    padding: 14,
    borderRadius: 6,
    border: `2px solid ${colors.border}`,
    background: colors.panel,
    color: colors.text,
    cursor: 'pointer',
    textAlign: 'left' as const,
    fontFamily: font,
    transition: 'border-color 0.15s',
  },
  meshOptions: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 16,
  },
  meshOptionBtn: {
    padding: '24px 16px',
    borderRadius: 6,
    border: `2px solid ${colors.border}`,
    background: colors.panel,
    color: colors.text,
    cursor: 'pointer',
    textAlign: 'center' as const,
    fontFamily: font,
    transition: 'border-color 0.15s',
  },
  meshSummary: {
    marginTop: 16,
    padding: 16,
    borderRadius: 6,
    border: `1px solid ${colors.border}`,
    background: colors.panel,
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr 1fr 1fr',
    gap: 12,
  },
  summaryItem: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 2,
  },
  summaryLabel: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: 600,
    color: colors.text,
  },
  bcList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 8,
  },
  bcRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '8px 12px',
    borderRadius: 4,
    background: colors.panel,
    border: `1px solid ${colors.border}`,
  },
  bcPatchName: {
    fontSize: 12,
    fontWeight: 600,
    color: colors.accent,
    minWidth: 120,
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
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 14,
  },
  formField: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 4,
  },
  formLabel: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    fontFamily: font,
  },
  reviewGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
  },
  reviewCard: {
    padding: 14,
    borderRadius: 6,
    border: `1px solid ${colors.border}`,
    background: colors.panel,
  },
  reviewCardTitle: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    marginBottom: 6,
    fontFamily: font,
  },
  reviewCardValue: {
    fontSize: 13,
    fontWeight: 600,
    color: colors.text,
    fontFamily: font,
  },
  primaryBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 24px',
    fontSize: 13,
    fontWeight: 600,
    fontFamily: font,
    border: `1px solid ${colors.success}`,
    borderRadius: 4,
    background: colors.success + '20',
    color: colors.success,
    cursor: 'pointer',
  },
  secondaryBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 24px',
    fontSize: 13,
    fontFamily: font,
    border: `1px solid ${colors.border}`,
    borderRadius: 4,
    background: 'transparent',
    color: colors.textMuted,
    cursor: 'pointer',
  },
};
