/**
 * Load OpenFOAM mesh and field data from case files.
 * Works standalone (no WASM) by parsing OpenFOAM text files directly.
 * Returns data in the format expected by the Three.js viewport.
 */

import type { MeshData, FieldData, VectorFieldData, BoundaryCondition, TimeStep } from '../store/types';

// Parse OpenFOAM file: strip comments, find data after FoamFile header
function parseOFFile(content: string): string {
  const clean = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
  const headerEnd = clean.indexOf('}');
  return clean.substring(headerEnd + 1).trim();
}

// Find outermost (...) block
function findOuterParens(data: string, startFrom = 0): string {
  const open = data.indexOf('(', startFrom);
  if (open < 0) return '';
  let depth = 0, close = -1;
  for (let i = open; i < data.length; i++) {
    if (data[i] === '(') depth++;
    else if (data[i] === ')') { depth--; if (depth === 0) { close = i; break; } }
  }
  return close >= 0 ? data.substring(open + 1, close) : '';
}

function parseNumberList(content: string): number[] {
  const data = parseOFFile(content);
  const m = data.match(/^(\d+)/);
  if (!m) return [];
  const inner = findOuterParens(data, m[0].length);
  if (!inner) return [];
  return inner.trim().split(/\s+/).map(Number);
}

function parsePoints(content: string): number[][] {
  const data = parseOFFile(content);
  const inner = findOuterParens(data, 0);
  const pts: number[][] = [];
  const re = /\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)]+)\s*\)/g;
  let m;
  while ((m = re.exec(inner)) !== null) {
    pts.push([parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])]);
  }
  return pts;
}

function parseFaces(content: string): number[][] {
  const data = parseOFFile(content);
  const inner = findOuterParens(data, 0);
  const faces: number[][] = [];
  const re = /\d+\s*\(([^)]+)\)/g;
  let m;
  while ((m = re.exec(inner)) !== null) {
    faces.push(m[1].trim().split(/\s+/).map(Number));
  }
  return faces;
}

interface PatchInfo {
  name: string;
  type: string;
  nFaces: number;
  startFace: number;
}

function parseBoundary(content: string): PatchInfo[] {
  const data = parseOFFile(content);
  const inner = findOuterParens(data, 0);
  const patches: PatchInfo[] = [];
  const re = /(\w+)\s*\{([^}]+)\}/g;
  let m;
  while ((m = re.exec(inner)) !== null) {
    const body = m[2];
    patches.push({
      name: m[1],
      type: body.match(/type\s+(\w+)/)?.[1] || 'patch',
      nFaces: parseInt(body.match(/nFaces\s+(\d+)/)?.[1] || '0'),
      startFace: parseInt(body.match(/startFace\s+(\d+)/)?.[1] || '0'),
    });
  }
  return patches;
}

// Triangulate a polygon face using fan triangulation
function triangulateFace(
  face: number[], points: number[][],
  positions: number[], normals: number[], patchIds: number[], patchId: number
) {
  if (face.length < 3) return;

  const p0 = points[face[0]];
  // Compute face normal from first triangle
  const p1 = points[face[1]], p2 = points[face[2]];
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let nx = e1[1] * e2[2] - e1[2] * e2[1];
  let ny = e1[2] * e2[0] - e1[0] * e2[2];
  let nz = e1[0] * e2[1] - e1[1] * e2[0];
  const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (len > 1e-30) { nx /= len; ny /= len; nz /= len; }

  for (let i = 1; i < face.length - 1; i++) {
    const pa = points[face[i]], pb = points[face[i + 1]];
    positions.push(p0[0], p0[1], p0[2], pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]);
    for (let v = 0; v < 3; v++) normals.push(nx, ny, nz);
    patchIds.push(patchId, patchId, patchId);
  }
}

export interface CaseFiles {
  points: string;
  faces: string;
  owner: string;
  neighbour: string;
  boundary: string;
  fields?: Record<string, string>;  // fieldName -> file content
}

/**
 * Load mesh from parsed OpenFOAM file contents.
 */
export function loadMesh(files: CaseFiles): {
  mesh: MeshData;
  patches: PatchInfo[];
  faces: number[][];
  owner: number[];
} {
  const points = parsePoints(files.points);
  const faces = parseFaces(files.faces);
  const owner = parseNumberList(files.owner);
  const neighbour = parseNumberList(files.neighbour);
  const patches = parseBoundary(files.boundary);

  let nCells = 0;
  for (let i = 0; i < owner.length; i++) { if (owner[i] >= nCells) nCells = owner[i] + 1; }

  const posArr: number[] = [];
  const normArr: number[] = [];
  const pidArr: number[] = [];

  for (let pi = 0; pi < patches.length; pi++) {
    const patch = patches[pi];
    for (let i = 0; i < patch.nFaces; i++) {
      const fi = patch.startFace + i;
      if (fi < faces.length) {
        triangulateFace(faces[fi], points, posArr, normArr, pidArr, pi);
      }
    }
  }

  // Compute bounding box
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    min[0] = Math.min(min[0], p[0]); min[1] = Math.min(min[1], p[1]); min[2] = Math.min(min[2], p[2]);
    max[0] = Math.max(max[0], p[0]); max[1] = Math.max(max[1], p[1]); max[2] = Math.max(max[2], p[2]);
  }

  return {
    mesh: {
      positions: new Float32Array(posArr),
      normals: new Float32Array(normArr),
      patchIds: new Int32Array(pidArr),
      patchNames: patches.map(p => p.name),
      nCells,
      nFaces: faces.length,
      nPoints: points.length,
      bounds: { min, max },
    },
    patches,
    faces,
    owner,
  };
}

/**
 * Map cell-centered scalar field to boundary surface vertices.
 */
export function mapFieldToSurface(
  cellValues: number[],
  owner: number[],
  faces: number[][],
  patches: PatchInfo[],
): Float32Array {
  const scalars: number[] = [];

  for (const patch of patches) {
    for (let i = 0; i < patch.nFaces; i++) {
      const fi = patch.startFace + i;
      const cellId = owner[fi];
      const value = cellValues[cellId] ?? 0;
      const nVerts = faces[fi]?.length ?? 0;
      const nTris = Math.max(0, nVerts - 2);
      for (let t = 0; t < nTris * 3; t++) scalars.push(value);
    }
  }

  return new Float32Array(scalars);
}

/**
 * Parse an OpenFOAM volScalarField file.
 */
export function parseScalarField(content: string): { values: number[]; uniform: boolean } {
  const uniMatch = content.match(/internalField\s+uniform\s+([^\s;]+)/);
  if (uniMatch) {
    return { values: [parseFloat(uniMatch[1])], uniform: true };
  }

  const listMatch = content.match(
    /internalField\s+nonuniform List<scalar>\s*\n(\d+)\s*\n\(\n([\s\S]*?)\n\)/
  );
  if (listMatch) {
    return {
      values: listMatch[2].trim().split('\n').map(s => parseFloat(s.trim())),
      uniform: false,
    };
  }

  return { values: [], uniform: true };
}

/**
 * Parse an OpenFOAM volVectorField file.
 */
export function parseVectorField(content: string): { values: number[][]; uniform: boolean } {
  // Match uniform vector: internalField uniform (x y z);
  const uniMatch = content.match(/internalField\s+uniform\s+\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)]+)\s*\)/);
  if (uniMatch) {
    return { values: [[parseFloat(uniMatch[1]), parseFloat(uniMatch[2]), parseFloat(uniMatch[3])]], uniform: true };
  }

  // Match nonuniform List<vector>
  const listMatch = content.match(
    /internalField\s+nonuniform List<vector>\s*\n(\d+)\s*\n\(\n([\s\S]*?)\n\)/
  );
  if (listMatch) {
    const values: number[][] = [];
    const re = /\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)]+)\s*\)/g;
    let m;
    while ((m = re.exec(listMatch[2])) !== null) {
      values.push([parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])]);
    }
    return { values, uniform: false };
  }

  return { values: [], uniform: true };
}

/**
 * Parse boundary conditions from a volScalarField file.
 */
export function parseBoundaryConditions(content: string, patchNames: string[]): BoundaryCondition[] {
  const bcs: BoundaryCondition[] = [];
  // Use brace-depth matching to find boundaryField block
  const bfStart = content.indexOf('boundaryField');
  if (bfStart < 0) return bcs;
  const braceStart = content.indexOf('{', bfStart);
  let depth = 0, braceEnd = -1;
  for (let i = braceStart; i < content.length; i++) {
    if (content[i] === '{') depth++;
    else if (content[i] === '}') { depth--; if (depth === 0) { braceEnd = i; break; } }
  }
  const bfMatch = braceEnd > 0 ? [null, content.substring(braceStart + 1, braceEnd)] : null;
  if (!bfMatch) return bcs;

  const body = bfMatch[1];
  for (const name of patchNames) {
    const patchRe = new RegExp(`${name}\\s*\\{([^}]+)\\}`);
    const m = body.match(patchRe);
    if (m) {
      const pBody = m[1];
      const type = pBody.match(/type\s+(\w+)/)?.[1] || 'fixedValue';
      const valMatch = pBody.match(/value\s+uniform\s+([^\s;]+)/);
      bcs.push({
        patchName: name,
        type,
        value: valMatch ? parseFloat(valMatch[1]) : undefined,
      });
    }
  }
  return bcs;
}

/**
 * Load a case directory (given file contents as a map).
 */
export function loadCase(fileContents: Record<string, string>): {
  mesh: MeshData;
  fields: Record<string, FieldData>;
  vectorFields: Record<string, VectorFieldData>;
  boundaryConditions: BoundaryCondition[];
  timeSteps: TimeStep[];
} {
  const meshFiles: CaseFiles = {
    points: fileContents['constant/polyMesh/points'] || '',
    faces: fileContents['constant/polyMesh/faces'] || '',
    owner: fileContents['constant/polyMesh/owner'] || '',
    neighbour: fileContents['constant/polyMesh/neighbour'] || '',
    boundary: fileContents['constant/polyMesh/boundary'] || '',
  };

  const { mesh, patches, faces, owner } = loadMesh(meshFiles);

  // Parse fields from time directories
  const fields: Record<string, FieldData> = {};
  const vectorFields: Record<string, VectorFieldData> = {};
  const timeSteps: TimeStep[] = [];
  const timeDirs = Object.keys(fileContents)
    .map(k => k.split('/')[0])
    .filter(d => /^\d/.test(d))
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => parseFloat(a) - parseFloat(b));

  for (const time of timeDirs) {
    const fieldNames = Object.keys(fileContents)
      .filter(k => k.startsWith(time + '/'))
      .map(k => k.split('/')[1]);

    timeSteps.push({ label: time, fields: fieldNames });

    for (const fname of fieldNames) {
      const content = fileContents[`${time}/${fname}`];
      if (!content) continue;

      // Detect vector field: contains List<vector> or uniform (x y z)
      const isVector = /List<vector>/.test(content) || /internalField\s+uniform\s+\(/.test(content);

      if (isVector) {
        const { values: vecValues, uniform: vecUniform } = parseVectorField(content);
        if (vecValues.length === 0) continue;

        const cellVectors = vecUniform
          ? Array.from({ length: mesh.nCells }, () => vecValues[0])
          : vecValues;

        // Map each component separately using mapFieldToSurface
        const cellX = cellVectors.map(v => v[0]);
        const cellY = cellVectors.map(v => v[1]);
        const cellZ = cellVectors.map(v => v[2]);

        const surfaceX = mapFieldToSurface(cellX, owner, faces, patches);
        const surfaceY = mapFieldToSurface(cellY, owner, faces, patches);
        const surfaceZ = mapFieldToSurface(cellZ, owner, faces, patches);

        // Compute magnitudes
        const magnitudes = new Float32Array(surfaceX.length);
        let min = Infinity, max = -Infinity;
        for (let i = 0; i < surfaceX.length; i++) {
          const mag = Math.sqrt(surfaceX[i] ** 2 + surfaceY[i] ** 2 + surfaceZ[i] ** 2);
          magnitudes[i] = mag;
          if (mag < min) min = mag;
          if (mag > max) max = mag;
        }

        vectorFields[`${time}/${fname}`] = {
          name: fname,
          valuesX: surfaceX,
          valuesY: surfaceY,
          valuesZ: surfaceZ,
          magnitudes,
          min,
          max,
          time,
        };
      } else {
        const { values, uniform } = parseScalarField(content);
        if (values.length === 0) continue;

        const cellValues = uniform
          ? Array(mesh.nCells).fill(values[0])
          : values;

        const surfaceValues = mapFieldToSurface(cellValues, owner, faces, patches);
        let min = Infinity, max = -Infinity;
        for (const v of cellValues) { if (v < min) min = v; if (v > max) max = v; }

        fields[`${time}/${fname}`] = {
          name: fname,
          values: surfaceValues,
          min,
          max,
          time,
        };
      }
    }
  }

  // Parse BCs from initial time directory
  let boundaryConditions: BoundaryCondition[] = [];
  const initField = fileContents['0/T'] || Object.values(fileContents).find(v => v.includes('boundaryField'));
  if (initField) {
    boundaryConditions = parseBoundaryConditions(initField, mesh.patchNames);
  }

  return { mesh, fields, vectorFields, boundaryConditions, timeSteps };
}
