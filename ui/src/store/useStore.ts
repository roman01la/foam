import { create } from 'zustand';
import type {
  MeshData,
  FieldData,
  VectorFieldData,
  ArrowGlyphConfig,
  TimeStep,
  BoundaryCondition,
  SolverSettings,
  ResidualPoint,
  RenderMode,
  ColorMap,
  NavSection,
  SolverState,
  CutPlaneConfig,
  ProbeData,
  Toast,
  IsoSurfaceConfig,
  StreamlineConfig,
  ComparisonState,
  ViewportConfig,
} from './types';

interface AppState {
  // Mesh
  mesh: MeshData | null;
  setMesh: (mesh: MeshData) => void;

  // Fields
  fields: Record<string, FieldData>;
  activeField: string | null;
  setField: (name: string, data: FieldData) => void;
  setActiveField: (name: string | null) => void;

  // Vector fields
  vectorFields: Record<string, VectorFieldData>;
  setVectorField: (name: string, data: VectorFieldData) => void;

  // Arrow glyphs
  arrowGlyphs: ArrowGlyphConfig;
  setArrowGlyphs: (config: Partial<ArrowGlyphConfig>) => void;

  // Timesteps
  timeSteps: TimeStep[];
  currentTime: string;
  setTimeSteps: (steps: TimeStep[]) => void;
  setCurrentTime: (time: string) => void;

  // Boundary conditions
  boundaryConditions: BoundaryCondition[];
  setBoundaryConditions: (bcs: BoundaryCondition[]) => void;
  updateBoundaryCondition: (patchName: string, bc: Partial<BoundaryCondition>) => void;

  // Solver
  solverSettings: SolverSettings;
  setSolverSettings: (settings: Partial<SolverSettings>) => void;
  solverState: SolverState;
  setSolverState: (state: SolverState) => void;

  // Residuals
  residuals: ResidualPoint[];
  addResidual: (point: ResidualPoint) => void;
  clearResiduals: () => void;

  // Visualization
  renderMode: RenderMode;
  setRenderMode: (mode: RenderMode) => void;
  colorMap: ColorMap;
  setColorMap: (map: ColorMap) => void;
  fieldRange: [number, number];
  setFieldRange: (range: [number, number]) => void;
  showEdges: boolean;
  toggleEdges: () => void;
  selectedPatch: string | null;
  setSelectedPatch: (patch: string | null) => void;

  // Cut Plane
  cutPlane: CutPlaneConfig | null;
  setCutPlane: (config: CutPlaneConfig | null) => void;
  toggleCutPlane: () => void;

  // Point Probe
  probeEnabled: boolean;
  probeData: ProbeData | null;
  setProbeEnabled: (enabled: boolean) => void;
  setProbeData: (data: ProbeData | null) => void;

  // Iso-surface
  isoEnabled: boolean;
  isoValue: number | null;
  setIsoEnabled: (enabled: boolean) => void;
  setIsoValue: (value: number | null) => void;

  // Streamlines
  streamlineConfig: StreamlineConfig;
  setStreamlineConfig: (config: Partial<StreamlineConfig>) => void;

  // Time Animation
  animating: boolean;
  animationSpeed: number;
  setAnimating: (animating: boolean) => void;
  setAnimationSpeed: (speed: number) => void;

  // UI
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;

  // Loading
  loading: boolean;
  loadingMessage: string;
  setLoading: (loading: boolean, message?: string) => void;

  // Toasts
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;

  // Screenshot
  captureScreenshot: (() => void) | null;
  setCaptureScreenshot: (fn: (() => void) | null) => void;

  // Console
  consoleLines: string[];
  addConsoleLine: (line: string) => void;
  clearConsole: () => void;

  // Comparison
  comparison: ComparisonState;
  setComparisonEnabled: (enabled: boolean) => void;
  setComparisonViewport: (side: 'left' | 'right', config: Partial<ViewportConfig>) => void;

  // Wizard
  wizardOpen: boolean;
  setWizardOpen: (open: boolean) => void;
}

const MAX_CONSOLE_LINES = 5000;

export const useStore = create<AppState>()((set, get) => ({
  // Mesh
  mesh: null,
  setMesh: (mesh) => set({ mesh }),

  // Fields
  fields: {},
  activeField: null,
  setField: (name, data) =>
    set((state) => ({
      fields: { ...state.fields, [name]: data },
    })),
  setActiveField: (name) => {
    const state = get();
    const update: Partial<AppState> = { activeField: name };
    if (name && state.fields[name]) {
      update.fieldRange = [state.fields[name].min, state.fields[name].max];
    } else if (name && state.vectorFields[name]) {
      update.fieldRange = [state.vectorFields[name].min, state.vectorFields[name].max];
    }
    set(update);
  },

  // Vector fields
  vectorFields: {},
  setVectorField: (name, data) =>
    set((state) => ({
      vectorFields: { ...state.vectorFields, [name]: data },
    })),

  // Arrow glyphs
  arrowGlyphs: { enabled: false, scale: 1.0, density: 0.5 },
  setArrowGlyphs: (config) =>
    set((state) => ({
      arrowGlyphs: { ...state.arrowGlyphs, ...config },
    })),

  // Timesteps
  timeSteps: [],
  currentTime: '0',
  setTimeSteps: (steps) => set({ timeSteps: steps }),
  setCurrentTime: (time) => set({ currentTime: time }),

  // Boundary conditions
  boundaryConditions: [],
  setBoundaryConditions: (bcs) => set({ boundaryConditions: bcs }),
  updateBoundaryCondition: (patchName, bc) =>
    set((state) => ({
      boundaryConditions: state.boundaryConditions.map((existing) =>
        existing.patchName === patchName ? { ...existing, ...bc } : existing,
      ),
    })),

  // Solver
  solverSettings: {
    application: 'laplacianFoam',
    endTime: 3,
    deltaT: 0.001,
    writeInterval: 0.5,
    solver: 'PCG',
    preconditioner: 'DIC',
    tolerance: 1e-6,
    relTol: 0,
  },
  setSolverSettings: (settings) =>
    set((state) => ({
      solverSettings: { ...state.solverSettings, ...settings },
    })),
  solverState: 'idle',
  setSolverState: (solverState) => set({ solverState }),

  // Residuals
  residuals: [],
  addResidual: (point) =>
    set((state) => ({
      residuals: [...state.residuals, point],
    })),
  clearResiduals: () => set({ residuals: [] }),

  // Visualization
  renderMode: 'surface',
  setRenderMode: (mode) => set({ renderMode: mode }),
  colorMap: 'jet',
  setColorMap: (map) => set({ colorMap: map }),
  fieldRange: [0, 1],
  setFieldRange: (range) => set({ fieldRange: range }),
  showEdges: false,
  toggleEdges: () => set((state) => ({ showEdges: !state.showEdges })),
  selectedPatch: null,
  setSelectedPatch: (patch) => set({ selectedPatch: patch }),

  // Cut Plane
  cutPlane: null,
  setCutPlane: (config) => set({ cutPlane: config }),
  toggleCutPlane: () =>
    set((state) => {
      if (state.cutPlane) {
        return { cutPlane: { ...state.cutPlane, enabled: !state.cutPlane.enabled } };
      }
      // Initialize with defaults based on mesh bounds
      const mesh = state.mesh;
      const mid = mesh
        ? (mesh.bounds.min[0] + mesh.bounds.max[0]) / 2
        : 0;
      return {
        cutPlane: { enabled: true, axis: 'x', position: mid },
      };
    }),

  // Point Probe
  probeEnabled: false,
  probeData: null,
  setProbeEnabled: (enabled) => set({ probeEnabled: enabled, probeData: enabled ? null : null }),
  setProbeData: (data) => set({ probeData: data }),

  // Iso-surface
  isoEnabled: false,
  isoValue: null,
  setIsoEnabled: (enabled) => set({ isoEnabled: enabled }),
  setIsoValue: (value) => set({ isoValue: value }),

  // Streamlines
  streamlineConfig: { enabled: false, numSeeds: 15, stepSize: 0.01, maxSteps: 500 },
  setStreamlineConfig: (config) =>
    set((state) => ({
      streamlineConfig: { ...state.streamlineConfig, ...config },
    })),

  // Time Animation
  animating: false,
  animationSpeed: 2,
  setAnimating: (animating) => set({ animating }),
  setAnimationSpeed: (speed) => set({ animationSpeed: speed }),

  // UI
  activeSection: 'mesh',
  setActiveSection: (section) => set({ activeSection: section }),

  // Loading
  loading: false,
  loadingMessage: '',
  setLoading: (loading, message) => set({ loading, loadingMessage: message ?? '' }),

  // Toasts
  toasts: [],
  addToast: (toast) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 5000);
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  // Screenshot
  captureScreenshot: null,
  setCaptureScreenshot: (fn) => set({ captureScreenshot: fn }),

  // Console
  consoleLines: [],
  addConsoleLine: (line) =>
    set((state) => ({
      consoleLines:
        state.consoleLines.length >= MAX_CONSOLE_LINES
          ? [...state.consoleLines.slice(-MAX_CONSOLE_LINES + 1), line]
          : [...state.consoleLines, line],
    })),
  clearConsole: () => set({ consoleLines: [] }),

  // Comparison
  comparison: {
    enabled: false,
    left: { activeField: null, colorMap: 'jet', fieldRange: [0, 1], renderMode: 'surface' },
    right: { activeField: null, colorMap: 'viridis', fieldRange: [0, 1], renderMode: 'surface' },
  },
  setComparisonEnabled: (enabled) => {
    const state = get();
    if (enabled) {
      set({
        comparison: {
          enabled: true,
          left: {
            activeField: state.activeField,
            colorMap: state.colorMap,
            fieldRange: [...state.fieldRange] as [number, number],
            renderMode: state.renderMode,
          },
          right: {
            activeField: state.activeField,
            colorMap: 'viridis',
            fieldRange: [...state.fieldRange] as [number, number],
            renderMode: state.renderMode,
          },
        },
      });
    } else {
      set({ comparison: { ...state.comparison, enabled: false } });
    }
  },
  setComparisonViewport: (side, config) =>
    set((state) => ({
      comparison: {
        ...state.comparison,
        [side]: { ...state.comparison[side], ...config },
      },
    })),

  // Wizard
  wizardOpen: false,
  setWizardOpen: (open) => set({ wizardOpen: open }),
}));
