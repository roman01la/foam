// Mesh data extracted from WASM (flat arrays for Three.js)
export interface MeshData {
  positions: Float32Array; // triangle vertices (3 floats per vertex, 3 vertices per tri)
  normals: Float32Array; // per-vertex normals
  patchIds: Int32Array; // per-vertex patch index (3 identical entries per triangle)
  patchNames: string[]; // patch name for each patch index
  nCells: number;
  nFaces: number;
  nPoints: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

// Scalar field data
export interface FieldData {
  name: string;
  values: Float32Array; // per-triangle-vertex scalar values (for coloring)
  min: number;
  max: number;
  time: string; // timestep label
}

// Vector field data (e.g., velocity U)
export interface VectorFieldData {
  name: string;
  valuesX: Float32Array; // per-triangle-vertex X component
  valuesY: Float32Array;
  valuesZ: Float32Array;
  magnitudes: Float32Array; // pre-computed magnitudes
  min: number; // min magnitude
  max: number; // max magnitude
  time: string;
}

// Arrow glyph configuration
export interface ArrowGlyphConfig {
  enabled: boolean;
  scale: number; // arrow size multiplier
  density: number; // 0-1, fraction of cells to show
}

// Available timesteps
export interface TimeStep {
  label: string;
  fields: string[]; // field names available at this timestep
}

// Boundary condition for a patch
export interface BoundaryCondition {
  patchName: string;
  type: string; // fixedValue, zeroGradient, empty, etc.
  value?: number | number[]; // for fixedValue
}

// Solver settings
export interface SolverSettings {
  application: string;
  endTime: number;
  deltaT: number;
  writeInterval: number;
  solver: string; // PCG, webGPUPCG, etc.
  preconditioner: string; // DIC, DILU, etc.
  tolerance: number;
  relTol: number;
}

// Residual data point for plotting
export interface ResidualPoint {
  time: number;
  iteration: number;
  field: string;
  initial: number;
  final: number;
}

// Render mode
export type RenderMode = 'surface' | 'wireframe' | 'surfaceEdges';

// Color map names
export type ColorMap = 'jet' | 'viridis' | 'coolwarm' | 'grayscale' | 'plasma';

// Navigation tree node
export type NavSection =
  | 'mesh'
  | 'fields'
  | 'boundaryConditions'
  | 'solver'
  | 'results';

// Solver state
export type SolverState = 'idle' | 'running' | 'converged' | 'diverged' | 'error';

// Cut plane configuration
export interface CutPlaneConfig {
  enabled: boolean;
  axis: 'x' | 'y' | 'z';
  position: number;
}

// Probe data from click-to-inspect
export interface ProbeData {
  position: [number, number, number];
  value: number;
}

// Iso-surface configuration
export interface IsoSurfaceConfig {
  enabled: boolean;
  value: number;
}

// Streamline tracing configuration
export interface StreamlineConfig {
  enabled: boolean;
  numSeeds: number; // 5-50
  stepSize: number; // integration step
  maxSteps: number; // max integration steps per seed
}

// Per-viewport configuration for comparison mode
export interface ViewportConfig {
  activeField: string | null;
  colorMap: ColorMap;
  fieldRange: [number, number];
  renderMode: RenderMode;
}

// Comparison state
export interface ComparisonState {
  enabled: boolean;
  left: ViewportConfig;
  right: ViewportConfig;
}

// Toast notification
export interface Toast {
  id: string;
  type: 'info' | 'error' | 'success';
  message: string;
}
