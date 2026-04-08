/**
 * Case template registry and procedural mesh generators.
 * Each template produces a complete case: mesh, fields, BCs, solver settings.
 */

import { useStore } from '../store/useStore';
import type { MeshData } from '../store/types';

export interface CaseTemplate {
  id: string;
  name: string;
  description: string;
  application: string;
  category: 'thermal' | 'flow' | 'transport';
  difficulty: 'beginner' | 'intermediate';
}

export const TEMPLATES: CaseTemplate[] = [
  { id: 'heated-plate', name: 'Heated Plate', description: '2D plate with hot/cold boundaries', application: 'laplacianFoam', category: 'thermal', difficulty: 'beginner' },
  { id: 'cavity', name: 'Lid-Driven Cavity', description: '2D square cavity with moving lid', application: 'simpleFoam', category: 'flow', difficulty: 'beginner' },
  { id: 'backward-step', name: 'Backward-Facing Step', description: 'Flow over a sudden expansion', application: 'simpleFoam', category: 'flow', difficulty: 'intermediate' },
  { id: 'channel-flow', name: 'Channel Flow', description: 'Fully developed flow between parallel plates', application: 'simpleFoam', category: 'flow', difficulty: 'beginner' },
];

export function loadTemplate(templateId: string): void {
  switch (templateId) {
    case 'heated-plate': return generateHeatedPlate();
    case 'cavity': return generateCavity();
    case 'backward-step': return generateBackwardStep();
    case 'channel-flow': return generateChannelFlow();
  }
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Add a quad (4 corners, CCW winding) as two triangles to the output arrays. */
function addQuad(
  p0: number[], p1: number[], p2: number[], p3: number[],
  pid: number,
  positions: number[], normals: number[], patchIds: number[],
) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
  let nx = e1[1] * e2[2] - e1[2] * e2[1];
  let ny = e1[2] * e2[0] - e1[0] * e2[2];
  let nz = e1[0] * e2[1] - e1[1] * e2[0];
  const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (len > 0) { nx /= len; ny /= len; nz /= len; }

  // tri 1: p0, p1, p2
  positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  // tri 2: p0, p2, p3
  positions.push(p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
  for (let v = 0; v < 6; v++) normals.push(nx, ny, nz);
  for (let v = 0; v < 6; v++) patchIds.push(pid);
}

/**
 * Build a complete 2D structured grid mesh for a rectangular region.
 *
 * The mesh is a thin slab (dz thick). For each cell (i,j), the 8 corner
 * points are generated. Boundary faces on left/right/top/bottom are emitted
 * with the corresponding patch id. Front (z=0) and back (z=dz) faces are
 * emitted with the frontAndBack patch id.
 *
 * patchOrder: [leftPid, rightPid, bottomPid, topPid, frontAndBackPid]
 */
interface Grid2DResult {
  positions: number[];
  normals: number[];
  patchIds: number[];
  nPoints: number;
  /** For each cell (i,j): the center (x,y) */
  cellCenters: Array<[number, number]>;
}

function buildGrid2D(
  nx: number, ny: number,
  x0: number, x1: number,
  y0: number, y1: number,
  dz: number,
  patchAssign: (face: 'left' | 'right' | 'bottom' | 'top' | 'front' | 'back', i: number, j: number) => number,
): Grid2DResult {
  const dx = (x1 - x0) / nx;
  const dy = (y1 - y0) / ny;
  const positions: number[] = [];
  const normals: number[] = [];
  const patchIds: number[] = [];
  const cellCenters: Array<[number, number]> = [];

  // Grid point: (i,j) has x = x0 + i*dx, y = y0 + j*dy
  // Cell (i,j) corners (8 points for the hex):
  function pt(i: number, j: number, z: number): number[] {
    return [x0 + i * dx, y0 + j * dy, z];
  }

  // Collect cell centers
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      cellCenters.push([x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy]);
    }
  }

  // Boundary faces
  // Left boundary (i=0): face normal -x
  for (let j = 0; j < ny; j++) {
    const pid = patchAssign('left', 0, j);
    addQuad(pt(0, j, 0), pt(0, j, dz), pt(0, j + 1, dz), pt(0, j + 1, 0), pid, positions, normals, patchIds);
  }
  // Right boundary (i=nx): face normal +x
  for (let j = 0; j < ny; j++) {
    const pid = patchAssign('right', nx, j);
    addQuad(pt(nx, j, 0), pt(nx, j + 1, 0), pt(nx, j + 1, dz), pt(nx, j, dz), pid, positions, normals, patchIds);
  }
  // Bottom boundary (j=0): face normal -y
  for (let i = 0; i < nx; i++) {
    const pid = patchAssign('bottom', i, 0);
    addQuad(pt(i, 0, 0), pt(i + 1, 0, 0), pt(i + 1, 0, dz), pt(i, 0, dz), pid, positions, normals, patchIds);
  }
  // Top boundary (j=ny): face normal +y
  for (let i = 0; i < nx; i++) {
    const pid = patchAssign('top', i, ny);
    addQuad(pt(i, ny, 0), pt(i, ny, dz), pt(i + 1, ny, dz), pt(i + 1, ny, 0), pid, positions, normals, patchIds);
  }
  // Front face (z=0): face normal -z
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const pid = patchAssign('front', i, j);
      addQuad(pt(i, j, 0), pt(i, j + 1, 0), pt(i + 1, j + 1, 0), pt(i + 1, j, 0), pid, positions, normals, patchIds);
    }
  }
  // Back face (z=dz): face normal +z
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const pid = patchAssign('back', i, j);
      addQuad(pt(i, j, dz), pt(i + 1, j, dz), pt(i + 1, j + 1, dz), pt(i, j + 1, dz), pid, positions, normals, patchIds);
    }
  }

  const nPoints = (nx + 1) * (ny + 1) * 2; // front + back vertices
  return { positions, normals, patchIds, nPoints, cellCenters };
}

/** Map a per-cell scalar array to per-triangle-vertex values for coloring.
 *  The grid has boundary faces first, then front/back faces.
 *  Boundary face order: left(ny), right(ny), bottom(nx), top(nx), front(nx*ny), back(nx*ny).
 *  Each face → 2 tris → 6 verts.
 *
 *  For boundary faces, we pick the adjacent cell value.
 *  For front/back faces, cell (i,j) maps to cellValues[j*nx+i].
 */
function mapFieldToSurface(
  nx: number, ny: number,
  cellValues: number[],
): Float32Array {
  const values: number[] = [];

  // Left boundary (i=0)
  for (let j = 0; j < ny; j++) {
    const v = cellValues[j * nx + 0];
    for (let k = 0; k < 6; k++) values.push(v);
  }
  // Right boundary (i=nx-1)
  for (let j = 0; j < ny; j++) {
    const v = cellValues[j * nx + (nx - 1)];
    for (let k = 0; k < 6; k++) values.push(v);
  }
  // Bottom boundary (j=0)
  for (let i = 0; i < nx; i++) {
    const v = cellValues[0 * nx + i];
    for (let k = 0; k < 6; k++) values.push(v);
  }
  // Top boundary (j=ny-1)
  for (let i = 0; i < nx; i++) {
    const v = cellValues[(ny - 1) * nx + i];
    for (let k = 0; k < 6; k++) values.push(v);
  }
  // Front faces (nx*ny cells)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v = cellValues[j * nx + i];
      for (let k = 0; k < 6; k++) values.push(v);
    }
  }
  // Back faces (nx*ny cells)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v = cellValues[j * nx + i];
      for (let k = 0; k < 6; k++) values.push(v);
    }
  }

  return new Float32Array(values);
}

// ---------------------------------------------------------------------------
// Template 1: Heated Plate
// ---------------------------------------------------------------------------

function generateHeatedPlate(): void {
  const store = useStore.getState();
  store.addConsoleLine('Generating Heated Plate template...');

  const nx = 20, ny = 20;
  const dz = 0.01;
  // Patches: 0=left(hot), 1=right(cold), 2=top, 3=bottom, 4=frontAndBack
  const patchNames = ['left', 'right', 'top', 'bottom', 'frontAndBack'];

  const grid = buildGrid2D(nx, ny, 0, 1, 0, 1, dz, (face) => {
    switch (face) {
      case 'left': return 0;
      case 'right': return 1;
      case 'top': return 2;
      case 'bottom': return 3;
      case 'front': case 'back': return 4;
    }
  });

  const nCells = nx * ny;
  const nBoundaryFaces = ny + ny + nx + nx + 2 * nx * ny;
  const nInternalFaces = (nx - 1) * ny + nx * (ny - 1);

  // Initial T field: linear gradient from left (100) to right (0)
  const cellValues: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) / nx;
      cellValues.push(100 * (1 - x));
    }
  }
  const scalarValues = mapFieldToSurface(nx, ny, cellValues);

  const mesh: MeshData = {
    positions: new Float32Array(grid.positions),
    normals: new Float32Array(grid.normals),
    patchIds: new Int32Array(grid.patchIds),
    patchNames,
    nCells,
    nFaces: nInternalFaces + nBoundaryFaces,
    nPoints: grid.nPoints,
    bounds: { min: [0, 0, 0], max: [1, 1, dz] },
  };

  store.setMesh(mesh);
  store.setField('0/T', { name: 'T', values: scalarValues, min: 0, max: 100, time: '0' });
  store.setActiveField('0/T');
  store.setFieldRange([0, 100]);
  store.setBoundaryConditions([
    { patchName: 'left', type: 'fixedValue', value: 100 },
    { patchName: 'right', type: 'fixedValue', value: 0 },
    { patchName: 'top', type: 'zeroGradient' },
    { patchName: 'bottom', type: 'zeroGradient' },
    { patchName: 'frontAndBack', type: 'empty' },
  ]);
  store.setSolverSettings({
    application: 'laplacianFoam',
    endTime: 3,
    deltaT: 0.001,
    writeInterval: 0.5,
    solver: 'PCG',
    preconditioner: 'DIC',
    tolerance: 1e-6,
    relTol: 0,
  });
  store.setTimeSteps([{ label: '0', fields: ['T'] }]);
  store.addConsoleLine(`Heated Plate loaded: ${nCells} cells, T field [0, 100]`);
}

// ---------------------------------------------------------------------------
// Template 2: Lid-Driven Cavity
// ---------------------------------------------------------------------------

function generateCavity(): void {
  const store = useStore.getState();
  store.addConsoleLine('Generating Lid-Driven Cavity template...');

  const nx = 20, ny = 20;
  const dz = 0.01;
  // Patches: 0=lid(top), 1=fixedWalls(left+right+bottom), 2=frontAndBack
  const patchNames = ['lid', 'fixedWalls', 'frontAndBack'];

  const grid = buildGrid2D(nx, ny, 0, 1, 0, 1, dz, (face) => {
    switch (face) {
      case 'top': return 0;         // lid
      case 'left': case 'right': case 'bottom': return 1; // fixedWalls
      case 'front': case 'back': return 2; // frontAndBack
    }
  });

  const nCells = nx * ny;
  const nBoundaryFaces = ny + ny + nx + nx + 2 * nx * ny;
  const nInternalFaces = (nx - 1) * ny + nx * (ny - 1);

  // Initial velocity magnitude: 0 everywhere
  const cellValues: number[] = new Array(nCells).fill(0);
  const scalarValues = mapFieldToSurface(nx, ny, cellValues);

  const mesh: MeshData = {
    positions: new Float32Array(grid.positions),
    normals: new Float32Array(grid.normals),
    patchIds: new Int32Array(grid.patchIds),
    patchNames,
    nCells,
    nFaces: nInternalFaces + nBoundaryFaces,
    nPoints: grid.nPoints,
    bounds: { min: [0, 0, 0], max: [1, 1, dz] },
  };

  store.setMesh(mesh);
  store.setField('0/U_mag', { name: '|U|', values: scalarValues, min: 0, max: 1, time: '0' });
  store.setActiveField('0/U_mag');
  store.setFieldRange([0, 1]);
  store.setBoundaryConditions([
    { patchName: 'lid', type: 'fixedValue', value: [1, 0, 0] },
    { patchName: 'fixedWalls', type: 'fixedValue', value: [0, 0, 0] },
    { patchName: 'frontAndBack', type: 'empty' },
  ]);
  store.setSolverSettings({
    application: 'simpleFoam',
    endTime: 100,
    deltaT: 1,
    writeInterval: 10,
    solver: 'PBiCGStab',
    preconditioner: 'DILU',
    tolerance: 1e-6,
    relTol: 0.01,
  });
  store.setTimeSteps([{ label: '0', fields: ['U_mag'] }]);
  store.addConsoleLine(`Lid-Driven Cavity loaded: ${nCells} cells, |U| field [0, 1]`);
}

// ---------------------------------------------------------------------------
// Template 3: Backward-Facing Step
// ---------------------------------------------------------------------------

function generateBackwardStep(): void {
  const store = useStore.getState();
  store.addConsoleLine('Generating Backward-Facing Step template...');

  const dz = 0.01;
  // L-shaped domain: upper inlet channel + full expansion region
  // Region A: x=[0, 0.5], y=[0.5, 1.0] — inlet channel (10×5 cells)
  // Region B: x=[0.5, 2.0], y=[0, 1.0] — expansion (15×10 cells)
  const nxA = 10, nyA = 5;
  const nxB = 15, nyB = 10;

  const positions: number[] = [];
  const normals: number[] = [];
  const patchIds: number[] = [];
  // Patches: 0=inlet, 1=outlet, 2=walls, 3=frontAndBack
  const patchNames = ['inlet', 'outlet', 'walls', 'frontAndBack'];

  function pt(x: number, y: number, z: number): number[] { return [x, y, z]; }

  // --- Region A: inlet channel [0, 0.5] x [0.5, 1.0] ---
  const dxA = 0.5 / nxA;
  const dyA = 0.5 / nyA;

  // Left boundary of A (inlet, x=0, y=[0.5,1.0])
  for (let j = 0; j < nyA; j++) {
    const y = 0.5 + j * dyA;
    addQuad(pt(0, y, 0), pt(0, y, dz), pt(0, y + dyA, dz), pt(0, y + dyA, 0), 0, positions, normals, patchIds);
  }
  // Top boundary of A (wall, y=1.0, x=[0, 0.5])
  for (let i = 0; i < nxA; i++) {
    const x = i * dxA;
    addQuad(pt(x, 1, 0), pt(x, 1, dz), pt(x + dxA, 1, dz), pt(x + dxA, 1, 0), 2, positions, normals, patchIds);
  }
  // Bottom boundary of A (wall — the step surface, y=0.5, x=[0, 0.5])
  for (let i = 0; i < nxA; i++) {
    const x = i * dxA;
    addQuad(pt(x, 0.5, 0), pt(x + dxA, 0.5, 0), pt(x + dxA, 0.5, dz), pt(x, 0.5, dz), 2, positions, normals, patchIds);
  }
  // Front/back of A
  for (let j = 0; j < nyA; j++) {
    for (let i = 0; i < nxA; i++) {
      const x = i * dxA;
      const y = 0.5 + j * dyA;
      // front (z=0)
      addQuad(pt(x, y, 0), pt(x, y + dyA, 0), pt(x + dxA, y + dyA, 0), pt(x + dxA, y, 0), 3, positions, normals, patchIds);
      // back (z=dz)
      addQuad(pt(x, y, dz), pt(x + dxA, y, dz), pt(x + dxA, y + dyA, dz), pt(x, y + dyA, dz), 3, positions, normals, patchIds);
    }
  }

  // --- Region B: expansion [0.5, 2.0] x [0, 1.0] ---
  const dxB = 1.5 / nxB;
  const dyB = 1.0 / nyB;

  // Right boundary of B (outlet, x=2.0, y=[0,1.0])
  for (let j = 0; j < nyB; j++) {
    const y = j * dyB;
    addQuad(pt(2, y, 0), pt(2, y + dyB, 0), pt(2, y + dyB, dz), pt(2, y, dz), 1, positions, normals, patchIds);
  }
  // Top boundary of B (wall, y=1.0, x=[0.5, 2.0])
  for (let i = 0; i < nxB; i++) {
    const x = 0.5 + i * dxB;
    addQuad(pt(x, 1, 0), pt(x, 1, dz), pt(x + dxB, 1, dz), pt(x + dxB, 1, 0), 2, positions, normals, patchIds);
  }
  // Bottom boundary of B (wall, y=0, x=[0.5, 2.0])
  for (let i = 0; i < nxB; i++) {
    const x = 0.5 + i * dxB;
    addQuad(pt(x, 0, 0), pt(x + dxB, 0, 0), pt(x + dxB, 0, dz), pt(x, 0, dz), 2, positions, normals, patchIds);
  }
  // Step face (wall, x=0.5, y=[0, 0.5])
  const nyStep = nyB / 2; // 5 faces for the step
  for (let j = 0; j < nyStep; j++) {
    const y = j * dyB;
    addQuad(pt(0.5, y, 0), pt(0.5, y, dz), pt(0.5, y + dyB, dz), pt(0.5, y + dyB, 0), 2, positions, normals, patchIds);
  }
  // Front/back of B
  for (let j = 0; j < nyB; j++) {
    for (let i = 0; i < nxB; i++) {
      const x = 0.5 + i * dxB;
      const y = j * dyB;
      addQuad(pt(x, y, 0), pt(x, y + dyB, 0), pt(x + dxB, y + dyB, 0), pt(x + dxB, y, 0), 3, positions, normals, patchIds);
      addQuad(pt(x, y, dz), pt(x + dxB, y, dz), pt(x + dxB, y + dyB, dz), pt(x, y + dyB, dz), 3, positions, normals, patchIds);
    }
  }

  const nCells = nxA * nyA + nxB * nyB;

  // Initial velocity magnitude field: higher near inlet, zero elsewhere
  const cellValues: number[] = [];
  // Region A cells
  for (let j = 0; j < nyA; j++) {
    for (let i = 0; i < nxA; i++) {
      const yNorm = (j + 0.5) / nyA; // 0..1 within channel
      // parabolic profile
      cellValues.push(4 * yNorm * (1 - yNorm));
    }
  }
  // Region B cells
  for (let j = 0; j < nyB; j++) {
    for (let i = 0; i < nxB; i++) {
      cellValues.push(0);
    }
  }

  // Map to surface: non-trivial because we have a composite mesh.
  // For the backward-step we'll map field values directly to the triangle vertices.
  const totalVerts = positions.length / 3;
  const scalarVals = new Float32Array(totalVerts);

  // Boundary faces for Region A:
  // left(inlet): nyA faces → use inlet channel cell value
  let vi = 0;
  for (let j = 0; j < nyA; j++) {
    const v = cellValues[j * nxA + 0];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // top of A
  for (let i = 0; i < nxA; i++) {
    const v = cellValues[(nyA - 1) * nxA + i];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // bottom of A
  for (let i = 0; i < nxA; i++) {
    const v = cellValues[0 * nxA + i];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // front/back of A
  for (let j = 0; j < nyA; j++) {
    for (let i = 0; i < nxA; i++) {
      const v = cellValues[j * nxA + i];
      for (let k = 0; k < 6; k++) scalarVals[vi++] = v; // front
      for (let k = 0; k < 6; k++) scalarVals[vi++] = v; // back
    }
  }
  // Boundary faces for Region B:
  const bOffset = nxA * nyA; // cell index offset for region B
  // right(outlet)
  for (let j = 0; j < nyB; j++) {
    const v = cellValues[bOffset + j * nxB + (nxB - 1)];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // top of B
  for (let i = 0; i < nxB; i++) {
    const v = cellValues[bOffset + (nyB - 1) * nxB + i];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // bottom of B
  for (let i = 0; i < nxB; i++) {
    const v = cellValues[bOffset + 0 * nxB + i];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // step face
  for (let j = 0; j < nyStep; j++) {
    const v = cellValues[bOffset + j * nxB + 0];
    for (let k = 0; k < 6; k++) scalarVals[vi++] = v;
  }
  // front/back of B
  for (let j = 0; j < nyB; j++) {
    for (let i = 0; i < nxB; i++) {
      const v = cellValues[bOffset + j * nxB + i];
      for (let k = 0; k < 6; k++) scalarVals[vi++] = v; // front
      for (let k = 0; k < 6; k++) scalarVals[vi++] = v; // back
    }
  }

  const nPointsA = (nxA + 1) * (nyA + 1) * 2;
  const nPointsB = (nxB + 1) * (nyB + 1) * 2;

  const mesh: MeshData = {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    patchIds: new Int32Array(patchIds),
    patchNames,
    nCells,
    nFaces: positions.length / 3 / 3, // rough approx: total tris / 2 quads per face... use boundary face count
    nPoints: nPointsA + nPointsB,
    bounds: { min: [0, 0, 0], max: [2, 1, dz] },
  };

  store.setMesh(mesh);
  store.setField('0/U_mag', { name: '|U|', values: scalarVals, min: 0, max: 1, time: '0' });
  store.setActiveField('0/U_mag');
  store.setFieldRange([0, 1]);
  store.setBoundaryConditions([
    { patchName: 'inlet', type: 'fixedValue', value: [1, 0, 0] },
    { patchName: 'outlet', type: 'zeroGradient' },
    { patchName: 'walls', type: 'fixedValue', value: [0, 0, 0] },
    { patchName: 'frontAndBack', type: 'empty' },
  ]);
  store.setSolverSettings({
    application: 'simpleFoam',
    endTime: 200,
    deltaT: 1,
    writeInterval: 20,
    solver: 'PBiCGStab',
    preconditioner: 'DILU',
    tolerance: 1e-6,
    relTol: 0.01,
  });
  store.setTimeSteps([{ label: '0', fields: ['U_mag'] }]);
  store.addConsoleLine(`Backward-Facing Step loaded: ${nCells} cells, |U| field [0, 1]`);
}

// ---------------------------------------------------------------------------
// Template 4: Channel Flow
// ---------------------------------------------------------------------------

function generateChannelFlow(): void {
  const store = useStore.getState();
  store.addConsoleLine('Generating Channel Flow template...');

  const nx = 40, ny = 10;
  const dz = 0.01;
  // Patches: 0=inlet, 1=outlet, 2=walls(top+bottom), 3=frontAndBack
  const patchNames = ['inlet', 'outlet', 'walls', 'frontAndBack'];

  const grid = buildGrid2D(nx, ny, 0, 4, 0, 1, dz, (face) => {
    switch (face) {
      case 'left': return 0;   // inlet
      case 'right': return 1;  // outlet
      case 'top': case 'bottom': return 2; // walls
      case 'front': case 'back': return 3; // frontAndBack
    }
  });

  const nCells = nx * ny;
  const nBoundaryFaces = ny + ny + nx + nx + 2 * nx * ny;
  const nInternalFaces = (nx - 1) * ny + nx * (ny - 1);

  // Initial velocity magnitude: parabolic inlet profile decaying along x
  const cellValues: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const yNorm = (j + 0.5) / ny; // 0..1
      // parabolic profile: 4*y*(1-y), peak = 1
      const uParabolic = 4 * yNorm * (1 - yNorm);
      // decay from inlet: full at x=0, tapers
      const xNorm = (i + 0.5) / nx;
      cellValues.push(uParabolic * (1 - 0.3 * xNorm));
    }
  }
  const scalarValues = mapFieldToSurface(nx, ny, cellValues);
  const minVal = Math.min(...cellValues);
  const maxVal = Math.max(...cellValues);

  const mesh: MeshData = {
    positions: new Float32Array(grid.positions),
    normals: new Float32Array(grid.normals),
    patchIds: new Int32Array(grid.patchIds),
    patchNames,
    nCells,
    nFaces: nInternalFaces + nBoundaryFaces,
    nPoints: grid.nPoints,
    bounds: { min: [0, 0, 0], max: [4, 1, dz] },
  };

  store.setMesh(mesh);
  store.setField('0/U_mag', { name: '|U|', values: scalarValues, min: minVal, max: maxVal, time: '0' });
  store.setActiveField('0/U_mag');
  store.setFieldRange([minVal, maxVal]);
  store.setBoundaryConditions([
    { patchName: 'inlet', type: 'fixedValue', value: [1, 0, 0] },
    { patchName: 'outlet', type: 'zeroGradient' },
    { patchName: 'walls', type: 'fixedValue', value: [0, 0, 0] },
    { patchName: 'frontAndBack', type: 'empty' },
  ]);
  store.setSolverSettings({
    application: 'simpleFoam',
    endTime: 100,
    deltaT: 1,
    writeInterval: 10,
    solver: 'PBiCGStab',
    preconditioner: 'DILU',
    tolerance: 1e-6,
    relTol: 0.01,
  });
  store.setTimeSteps([{ label: '0', fields: ['U_mag'] }]);
  store.addConsoleLine(`Channel Flow loaded: ${nCells} cells, |U| field [${minVal.toFixed(2)}, ${maxVal.toFixed(2)}]`);
}
