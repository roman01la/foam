/**
 * Load the demo flange case from bundled files.
 * In production, this would come from the WASM OpenFOAM module.
 * For the UI demo, we fetch pre-generated case files.
 */

import { loadCase } from './meshLoader';
import { useStore } from '../store/useStore';

export async function loadDemoCase(basePath = '/cases/flange') {
  const store = useStore.getState();
  store.addConsoleLine('Loading case from ' + basePath + '...');

  const files: Record<string, string> = {};
  const meshFiles = [
    'constant/polyMesh/points',
    'constant/polyMesh/faces',
    'constant/polyMesh/owner',
    'constant/polyMesh/neighbour',
    'constant/polyMesh/boundary',
  ];

  // Also try to load fields from initial and result directories
  const fieldFiles = ['0/T'];

  const allFiles = [...meshFiles, ...fieldFiles];

  for (const f of allFiles) {
    try {
      const resp = await fetch(`${basePath}/${f}`);
      if (resp.ok) {
        files[f] = await resp.text();
      }
    } catch {
      // File not available
    }
  }

  if (!files['constant/polyMesh/points']) {
    store.addConsoleLine('ERROR: Could not load mesh files');
    return;
  }

  store.addConsoleLine('Parsing mesh...');
  const { mesh, fields, vectorFields, boundaryConditions, timeSteps } = loadCase(files);

  store.setMesh(mesh);
  store.addConsoleLine(`Mesh loaded: ${mesh.nCells} cells, ${mesh.nFaces} faces, ${mesh.nPoints} points`);
  store.addConsoleLine(`Patches: ${mesh.patchNames.join(', ')}`);
  store.addConsoleLine(`Bounds: [${mesh.bounds.min.map(v => v.toFixed(4)).join(', ')}] to [${mesh.bounds.max.map(v => v.toFixed(4)).join(', ')}]`);

  // Load fields
  for (const [key, field] of Object.entries(fields)) {
    store.setField(key, field);
    store.addConsoleLine(`Field ${key}: range [${field.min.toFixed(2)}, ${field.max.toFixed(2)}]`);
  }

  for (const [key, vf] of Object.entries(vectorFields)) {
    store.setVectorField(key, vf);
    store.addConsoleLine(`Vector field ${key}: |magnitude| [${vf.min.toFixed(2)}, ${vf.max.toFixed(2)}]`);
  }

  if (Object.keys(fields).length > 0) {
    const firstKey = Object.keys(fields)[0];
    store.setActiveField(firstKey);
    const f = fields[firstKey];
    store.setFieldRange([f.min, f.max]);
  } else if (Object.keys(vectorFields).length > 0) {
    const firstKey = Object.keys(vectorFields)[0];
    store.setActiveField(firstKey);
    const vf = vectorFields[firstKey];
    store.setFieldRange([vf.min, vf.max]);
  }

  store.setBoundaryConditions(boundaryConditions);
  store.setTimeSteps(timeSteps);

  store.addConsoleLine('Case loaded successfully.');
}

/**
 * Generate a simple 1D demo case in-memory (no file loading needed).
 */
export function loadInlineDemo() {
  const store = useStore.getState();
  store.addConsoleLine('Generating inline demo mesh...');

  const nCells = 20;
  const dx = 1.0 / nCells;
  const dy = 0.1, dz = 0.1;

  // Build points
  const points: number[][] = [];
  for (let i = 0; i <= nCells; i++) {
    const x = i * dx;
    points.push([x, 0, 0], [x, dy, 0], [x, dy, dz], [x, 0, dz]);
  }

  // Build boundary face triangles for the 1D case
  // Left face (x=0), Right face (x=1), top/bottom/front/back
  const positions: number[] = [];
  const normals: number[] = [];
  const patchIds: number[] = [];
  const patchNames = ['left', 'right', 'frontAndBack'];

  // Helper to add a quad as two triangles
  function addQuad(p0: number[], p1: number[], p2: number[], p3: number[], pid: number) {
    const e1 = [p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2]];
    const e2 = [p3[0]-p0[0], p3[1]-p0[1], p3[2]-p0[2]];
    let nx = e1[1]*e2[2]-e1[2]*e2[1], ny = e1[2]*e2[0]-e1[0]*e2[2], nz = e1[0]*e2[1]-e1[1]*e2[0];
    const len = Math.sqrt(nx*nx+ny*ny+nz*nz);
    if (len > 0) { nx/=len; ny/=len; nz/=len; }

    // tri 1: p0, p1, p2
    positions.push(p0[0],p0[1],p0[2], p1[0],p1[1],p1[2], p2[0],p2[1],p2[2]);
    // tri 2: p0, p2, p3
    positions.push(p0[0],p0[1],p0[2], p2[0],p2[1],p2[2], p3[0],p3[1],p3[2]);
    for (let v = 0; v < 6; v++) normals.push(nx, ny, nz);
    for (let v = 0; v < 6; v++) patchIds.push(pid);
  }

  // Left face (patch 0)
  addQuad(points[0], points[1], points[2], points[3], 0);
  // Right face (patch 1)
  const r = nCells * 4;
  addQuad(points[r], points[r+3], points[r+2], points[r+1], 1);

  // Top/bottom/front/back (patch 2)
  for (let i = 0; i < nCells; i++) {
    const p = i * 4;
    addQuad(points[p], points[p+4], points[p+5], points[p+1], 2); // bottom
    addQuad(points[p+3], points[p+2], points[p+6], points[p+7], 2); // top
    addQuad(points[p], points[p+3], points[p+7], points[p+4], 2); // front
    addQuad(points[p+1], points[p+5], points[p+6], points[p+2], 2); // back
  }

  // Generate T field: T(x) = 1 - x (steady state)
  const cellValues: number[] = [];
  for (let i = 0; i < nCells; i++) {
    cellValues.push(1.0 - (i + 0.5) / nCells);
  }

  // Map to surface vertices (simplified: all frontAndBack faces get their cell's value)
  const scalarValues: number[] = [];
  // Left face: 2 tris * 3 verts = 6 values
  for (let v = 0; v < 6; v++) scalarValues.push(1.0);
  // Right face: 6 values
  for (let v = 0; v < 6; v++) scalarValues.push(0.0);
  // Top/bottom/front/back: 4 faces per cell, 2 tris per face, 3 verts per tri
  for (let i = 0; i < nCells; i++) {
    const val = cellValues[i];
    for (let v = 0; v < 4 * 2 * 3; v++) scalarValues.push(val);
  }

  const bounds: { min: [number, number, number]; max: [number, number, number] } = {
    min: [0, 0, 0], max: [1, dy, dz]
  };

  const mesh = {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    patchIds: new Int32Array(patchIds),
    patchNames,
    nCells,
    nFaces: 19 + 2 + nCells * 4,
    nPoints: points.length,
    bounds,
  };

  store.setMesh(mesh);
  store.setField('0/T', {
    name: 'T',
    values: new Float32Array(scalarValues),
    min: 0,
    max: 1,
    time: '0',
  });
  store.setActiveField('0/T');
  store.setFieldRange([0, 1]);
  store.setBoundaryConditions([
    { patchName: 'left', type: 'fixedValue', value: 1 },
    { patchName: 'right', type: 'fixedValue', value: 0 },
    { patchName: 'frontAndBack', type: 'empty' },
  ]);
  store.setTimeSteps([{ label: '0', fields: ['T'] }]);
  store.addConsoleLine(`Demo loaded: ${nCells} cells, T field [0, 1]`);
}
