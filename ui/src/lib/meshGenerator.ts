/**
 * Parametric mesh generators for common OpenFOAM geometries.
 * Each generator produces MeshData compatible with the Three.js renderer.
 */

import type { MeshData } from '../store/types';

// ---------------------------------------------------------------------------
// Shared helper
// ---------------------------------------------------------------------------

/** Add a quad (4 corners, CCW winding) as two triangles to the output arrays. */
export function addQuad(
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

// ---------------------------------------------------------------------------
// Geometric grading helper
// ---------------------------------------------------------------------------

/**
 * Compute N+1 positions along [start, start+length] with geometric grading.
 * ratio = 1.0 gives uniform spacing.
 * ratio > 1 means cells grow toward the positive direction (refinement near start).
 * position_i = start + L * (ratio^i - 1) / (ratio^N - 1)
 */
function gradedPositions(start: number, length: number, n: number, ratio: number): number[] {
  const pts: number[] = [];
  if (Math.abs(ratio - 1.0) < 1e-12) {
    // Uniform spacing
    for (let i = 0; i <= n; i++) {
      pts.push(start + length * i / n);
    }
  } else {
    const denom = Math.pow(ratio, n) - 1;
    for (let i = 0; i <= n; i++) {
      pts.push(start + length * (Math.pow(ratio, i) - 1) / denom);
    }
  }
  return pts;
}

// ---------------------------------------------------------------------------
// A. Rectangular mesh with grading
// ---------------------------------------------------------------------------

export interface RectMeshParams {
  nx: number; ny: number;
  x0: number; x1: number;
  y0: number; y1: number;
  dz: number;
  gradingX: number;
  gradingY: number;
  patchNames: string[]; // [left, right, bottom, top, frontAndBack]
}

export function generateRectMesh(params: RectMeshParams): MeshData {
  const { nx, ny, x0, x1, y0, y1, dz, gradingX, gradingY, patchNames } = params;
  const positions: number[] = [];
  const normals: number[] = [];
  const patchIds: number[] = [];

  const xPos = gradedPositions(x0, x1 - x0, nx, gradingX);
  const yPos = gradedPositions(y0, y1 - y0, ny, gradingY);

  function pt(ix: number, iy: number, z: number): number[] {
    return [xPos[ix], yPos[iy], z];
  }

  // Patch indices: 0=left, 1=right, 2=bottom, 3=top, 4=frontAndBack

  // Left boundary (x=x0)
  for (let j = 0; j < ny; j++) {
    addQuad(pt(0, j, 0), pt(0, j, dz), pt(0, j + 1, dz), pt(0, j + 1, 0), 0, positions, normals, patchIds);
  }
  // Right boundary (x=x1)
  for (let j = 0; j < ny; j++) {
    addQuad(pt(nx, j, 0), pt(nx, j + 1, 0), pt(nx, j + 1, dz), pt(nx, j, dz), 1, positions, normals, patchIds);
  }
  // Bottom boundary (y=y0)
  for (let i = 0; i < nx; i++) {
    addQuad(pt(i, 0, 0), pt(i + 1, 0, 0), pt(i + 1, 0, dz), pt(i, 0, dz), 2, positions, normals, patchIds);
  }
  // Top boundary (y=y1)
  for (let i = 0; i < nx; i++) {
    addQuad(pt(i, ny, 0), pt(i, ny, dz), pt(i + 1, ny, dz), pt(i + 1, ny, 0), 3, positions, normals, patchIds);
  }
  // Front face (z=0)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      addQuad(pt(i, j, 0), pt(i, j + 1, 0), pt(i + 1, j + 1, 0), pt(i + 1, j, 0), 4, positions, normals, patchIds);
    }
  }
  // Back face (z=dz)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      addQuad(pt(i, j, dz), pt(i + 1, j, dz), pt(i + 1, j + 1, dz), pt(i, j + 1, dz), 4, positions, normals, patchIds);
    }
  }

  const nCells = nx * ny;
  const nBoundaryFaces = ny + ny + nx + nx + 2 * nx * ny;
  const nInternalFaces = (nx - 1) * ny + nx * (ny - 1);
  const nPoints = (nx + 1) * (ny + 1) * 2;

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    patchIds: new Int32Array(patchIds),
    patchNames,
    nCells,
    nFaces: nInternalFaces + nBoundaryFaces,
    nPoints,
    bounds: { min: [x0, y0, 0], max: [x1, y1, dz] },
  };
}

// ---------------------------------------------------------------------------
// B. Cylindrical mesh (O-grid style)
// ---------------------------------------------------------------------------

export interface CylinderMeshParams {
  nr: number;
  nTheta: number;
  rInner: number;
  rOuter: number;
  dz: number;
  patchNames: string[]; // [inner, outer, frontAndBack]
}

export function generateCylinderMesh(params: CylinderMeshParams): MeshData {
  const { nr, nTheta, rInner, rOuter, dz, patchNames } = params;
  const positions: number[] = [];
  const normals: number[] = [];
  const patchIds: number[] = [];

  const hasInner = rInner > 1e-12;
  // Patch indices: 0=inner (if present), 1=outer, 2=frontAndBack
  // If no inner wall, shift: 0=outer, 1=frontAndBack
  const innerPid = 0;
  const outerPid = hasInner ? 1 : 0;
  const fbPid = hasInner ? 2 : 1;

  const dTheta = (2 * Math.PI) / nTheta;
  const dr = (rOuter - rInner) / nr;

  function ptCyl(ir: number, it: number, z: number): number[] {
    const r = rInner + ir * dr;
    const theta = it * dTheta;
    return [r * Math.cos(theta), r * Math.sin(theta), z];
  }

  // Inner boundary faces (r = rInner)
  if (hasInner) {
    for (let t = 0; t < nTheta; t++) {
      addQuad(
        ptCyl(0, t, 0), ptCyl(0, t, dz),
        ptCyl(0, t + 1, dz), ptCyl(0, t + 1, 0),
        innerPid, positions, normals, patchIds,
      );
    }
  }

  // Outer boundary faces (r = rOuter)
  for (let t = 0; t < nTheta; t++) {
    addQuad(
      ptCyl(nr, t, 0), ptCyl(nr, t + 1, 0),
      ptCyl(nr, t + 1, dz), ptCyl(nr, t, dz),
      outerPid, positions, normals, patchIds,
    );
  }

  // Front face (z=0)
  for (let ir = 0; ir < nr; ir++) {
    for (let t = 0; t < nTheta; t++) {
      addQuad(
        ptCyl(ir, t, 0), ptCyl(ir, t + 1, 0),
        ptCyl(ir + 1, t + 1, 0), ptCyl(ir + 1, t, 0),
        fbPid, positions, normals, patchIds,
      );
    }
  }

  // Back face (z=dz)
  for (let ir = 0; ir < nr; ir++) {
    for (let t = 0; t < nTheta; t++) {
      addQuad(
        ptCyl(ir, t, dz), ptCyl(ir + 1, t, dz),
        ptCyl(ir + 1, t + 1, dz), ptCyl(ir, t + 1, dz),
        fbPid, positions, normals, patchIds,
      );
    }
  }

  const nCells = nr * nTheta;
  // Boundary faces: inner + outer + front + back
  const nInnerFaces = hasInner ? nTheta : 0;
  const nOuterFaces = nTheta;
  const nFrontBack = 2 * nr * nTheta;
  const nBoundaryFaces = nInnerFaces + nOuterFaces + nFrontBack;
  // Internal faces: radial interfaces + circumferential interfaces
  const nInternalFaces = (nr - 1) * nTheta + nr * nTheta; // radial: (nr-1)*nTheta, circ: nr*nTheta (periodic wraps)
  const nPoints = (nr + 1) * nTheta * 2; // front + back

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    patchIds: new Int32Array(patchIds),
    patchNames: hasInner ? patchNames : [patchNames[1], patchNames[2]],
    nCells,
    nFaces: nInternalFaces + nBoundaryFaces,
    nPoints,
    bounds: {
      min: [-rOuter, -rOuter, 0],
      max: [rOuter, rOuter, dz],
    },
  };
}

// ---------------------------------------------------------------------------
// C. L-shaped mesh (backward-facing step)
// ---------------------------------------------------------------------------

export interface LShapeMeshParams {
  nxInlet: number; nyInlet: number;
  nxExpansion: number; nyExpansion: number;
  inletLength: number; inletHeight: number;
  expansionLength: number; totalHeight: number;
  dz: number;
  patchNames: string[]; // [inlet, outlet, walls, step, frontAndBack]
}

export function generateLShapeMesh(params: LShapeMeshParams): MeshData {
  const {
    nxInlet, nyInlet, nxExpansion, nyExpansion,
    inletLength, inletHeight, expansionLength, totalHeight,
    dz, patchNames,
  } = params;

  const positions: number[] = [];
  const normals: number[] = [];
  const patchIds: number[] = [];

  // Patch indices: 0=inlet, 1=outlet, 2=walls, 3=step, 4=frontAndBack
  const PID_INLET = 0;
  const PID_OUTLET = 1;
  const PID_WALLS = 2;
  const PID_STEP = 3;
  const PID_FB = 4;

  // The step height is totalHeight - inletHeight
  const stepHeight = totalHeight - inletHeight;

  // Region A (inlet channel): x=[0, inletLength], y=[stepHeight, totalHeight]
  const dxA = inletLength / nxInlet;
  const dyA = inletHeight / nyInlet;

  function ptA(i: number, j: number, z: number): number[] {
    return [i * dxA, stepHeight + j * dyA, z];
  }

  // Left boundary of A (inlet)
  for (let j = 0; j < nyInlet; j++) {
    addQuad(ptA(0, j, 0), ptA(0, j, dz), ptA(0, j + 1, dz), ptA(0, j + 1, 0), PID_INLET, positions, normals, patchIds);
  }
  // Top boundary of A (wall)
  for (let i = 0; i < nxInlet; i++) {
    addQuad(ptA(i, nyInlet, 0), ptA(i, nyInlet, dz), ptA(i + 1, nyInlet, dz), ptA(i + 1, nyInlet, 0), PID_WALLS, positions, normals, patchIds);
  }
  // Bottom boundary of A (step surface — wall)
  for (let i = 0; i < nxInlet; i++) {
    addQuad(ptA(i, 0, 0), ptA(i + 1, 0, 0), ptA(i + 1, 0, dz), ptA(i, 0, dz), PID_WALLS, positions, normals, patchIds);
  }
  // Front/back of A
  for (let j = 0; j < nyInlet; j++) {
    for (let i = 0; i < nxInlet; i++) {
      addQuad(ptA(i, j, 0), ptA(i, j + 1, 0), ptA(i + 1, j + 1, 0), ptA(i + 1, j, 0), PID_FB, positions, normals, patchIds);
      addQuad(ptA(i, j, dz), ptA(i + 1, j, dz), ptA(i + 1, j + 1, dz), ptA(i, j + 1, dz), PID_FB, positions, normals, patchIds);
    }
  }

  // Region B (expansion): x=[inletLength, inletLength+expansionLength], y=[0, totalHeight]
  const dxB = expansionLength / nxExpansion;
  const dyB = totalHeight / nyExpansion;

  function ptB(i: number, j: number, z: number): number[] {
    return [inletLength + i * dxB, j * dyB, z];
  }

  // Right boundary of B (outlet)
  for (let j = 0; j < nyExpansion; j++) {
    addQuad(ptB(nxExpansion, j, 0), ptB(nxExpansion, j + 1, 0), ptB(nxExpansion, j + 1, dz), ptB(nxExpansion, j, dz), PID_OUTLET, positions, normals, patchIds);
  }
  // Top boundary of B (wall)
  for (let i = 0; i < nxExpansion; i++) {
    addQuad(ptB(i, nyExpansion, 0), ptB(i, nyExpansion, dz), ptB(i + 1, nyExpansion, dz), ptB(i + 1, nyExpansion, 0), PID_WALLS, positions, normals, patchIds);
  }
  // Bottom boundary of B (wall)
  for (let i = 0; i < nxExpansion; i++) {
    addQuad(ptB(i, 0, 0), ptB(i + 1, 0, 0), ptB(i + 1, 0, dz), ptB(i, 0, dz), PID_WALLS, positions, normals, patchIds);
  }
  // Step face (x=inletLength, y=[0, stepHeight])
  const nyStep = Math.round(nyExpansion * stepHeight / totalHeight);
  const dyStep = stepHeight / Math.max(nyStep, 1);
  for (let j = 0; j < nyStep; j++) {
    const y0 = j * dyStep;
    const y1 = (j + 1) * dyStep;
    addQuad(
      [inletLength, y0, 0], [inletLength, y0, dz],
      [inletLength, y1, dz], [inletLength, y1, 0],
      PID_STEP, positions, normals, patchIds,
    );
  }
  // Front/back of B
  for (let j = 0; j < nyExpansion; j++) {
    for (let i = 0; i < nxExpansion; i++) {
      addQuad(ptB(i, j, 0), ptB(i, j + 1, 0), ptB(i + 1, j + 1, 0), ptB(i + 1, j, 0), PID_FB, positions, normals, patchIds);
      addQuad(ptB(i, j, dz), ptB(i + 1, j, dz), ptB(i + 1, j + 1, dz), ptB(i, j + 1, dz), PID_FB, positions, normals, patchIds);
    }
  }

  const nCells = nxInlet * nyInlet + nxExpansion * nyExpansion;
  const nPointsA = (nxInlet + 1) * (nyInlet + 1) * 2;
  const nPointsB = (nxExpansion + 1) * (nyExpansion + 1) * 2;
  const totalTriVerts = positions.length / 3;
  const nFaces = totalTriVerts / 6; // each quad = 2 tris = 6 verts

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    patchIds: new Int32Array(patchIds),
    patchNames,
    nCells,
    nFaces,
    nPoints: nPointsA + nPointsB,
    bounds: {
      min: [0, 0, 0],
      max: [inletLength + expansionLength, totalHeight, dz],
    },
  };
}
