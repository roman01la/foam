import { useMemo } from 'react';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { getColorMapColors } from './colorMaps';
import type { MeshData, VectorFieldData, StreamlineConfig, ColorMap } from '../../store/types';

/**
 * Spatial hash grid for fast nearest-centroid lookups during RK4 integration.
 * Stores triangle centroid positions and their associated vectors.
 */
interface SpatialGrid {
  cellSize: number;
  invCellSize: number;
  minX: number;
  minY: number;
  minZ: number;
  // Map from cell key to array of indices into centroids/vectors arrays
  cells: Map<number, number[]>;
  cx: Float32Array; // centroid x
  cy: Float32Array; // centroid y
  cz: Float32Array; // centroid z
  vx: Float32Array; // vector x at centroid
  vy: Float32Array; // vector y at centroid
  vz: Float32Array; // vector z at centroid
  mag: Float32Array; // magnitude at centroid
  nxDim: number;
  nyDim: number;
}

function buildSpatialGrid(mesh: MeshData, vf: VectorFieldData): SpatialGrid {
  const positions = mesh.positions;
  const nTris = positions.length / 9;

  const cx = new Float32Array(nTris);
  const cy = new Float32Array(nTris);
  const cz = new Float32Array(nTris);
  const vx = new Float32Array(nTris);
  const vy = new Float32Array(nTris);
  const vz = new Float32Array(nTris);
  const mag = new Float32Array(nTris);

  // Compute centroids and average vectors per triangle
  for (let t = 0; t < nTris; t++) {
    const b = t * 9;
    cx[t] = (positions[b] + positions[b + 3] + positions[b + 6]) / 3;
    cy[t] = (positions[b + 1] + positions[b + 4] + positions[b + 7]) / 3;
    cz[t] = (positions[b + 2] + positions[b + 5] + positions[b + 8]) / 3;

    const vBase = t * 3;
    vx[t] = (vf.valuesX[vBase] + vf.valuesX[vBase + 1] + vf.valuesX[vBase + 2]) / 3;
    vy[t] = (vf.valuesY[vBase] + vf.valuesY[vBase + 1] + vf.valuesY[vBase + 2]) / 3;
    vz[t] = (vf.valuesZ[vBase] + vf.valuesZ[vBase + 1] + vf.valuesZ[vBase + 2]) / 3;
    mag[t] = (vf.magnitudes[vBase] + vf.magnitudes[vBase + 1] + vf.magnitudes[vBase + 2]) / 3;
  }

  const bounds = mesh.bounds;
  const dx = bounds.max[0] - bounds.min[0];
  const dy = bounds.max[1] - bounds.min[1];
  const dz = bounds.max[2] - bounds.min[2];
  const maxDim = Math.max(dx, dy, dz, 1e-10);
  // Target ~20 cells along the largest dimension
  const cellSize = maxDim / 20;
  const invCellSize = 1 / cellSize;
  const minX = bounds.min[0];
  const minY = bounds.min[1];
  const minZ = bounds.min[2];
  const nxDim = Math.ceil(dx / cellSize) + 1;
  const nyDim = Math.ceil(dy / cellSize) + 1;

  const cells = new Map<number, number[]>();
  for (let t = 0; t < nTris; t++) {
    const ix = Math.floor((cx[t] - minX) * invCellSize);
    const iy = Math.floor((cy[t] - minY) * invCellSize);
    const iz = Math.floor((cz[t] - minZ) * invCellSize);
    const key = ix + iy * nxDim + iz * nxDim * nyDim;
    let bucket = cells.get(key);
    if (!bucket) {
      bucket = [];
      cells.set(key, bucket);
    }
    bucket.push(t);
  }

  return { cellSize, invCellSize, minX, minY, minZ, cells, cx, cy, cz, vx, vy, vz, mag, nxDim, nyDim };
}

/**
 * Sample the vector field at a point using nearest-centroid lookup via spatial hash.
 * Returns [vx, vy, vz, magnitude] or null if no nearby centroid found.
 */
function sampleField(
  grid: SpatialGrid,
  x: number,
  y: number,
  z: number,
): [number, number, number, number] | null {
  const ix = Math.floor((x - grid.minX) * grid.invCellSize);
  const iy = Math.floor((y - grid.minY) * grid.invCellSize);
  const iz = Math.floor((z - grid.minZ) * grid.invCellSize);

  let bestDist = Infinity;
  let bestIdx = -1;

  // Search 3x3x3 neighborhood
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      for (let dk = -1; dk <= 1; dk++) {
        const key = (ix + di) + (iy + dj) * grid.nxDim + (iz + dk) * grid.nxDim * grid.nyDim;
        const bucket = grid.cells.get(key);
        if (!bucket) continue;
        for (const idx of bucket) {
          const ddx = grid.cx[idx] - x;
          const ddy = grid.cy[idx] - y;
          const ddz = grid.cz[idx] - z;
          const dist = ddx * ddx + ddy * ddy + ddz * ddz;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        }
      }
    }
  }

  if (bestIdx < 0) return null;
  return [grid.vx[bestIdx], grid.vy[bestIdx], grid.vz[bestIdx], grid.mag[bestIdx]];
}

/**
 * RK4 integration of a single streamline from a seed point.
 * Returns array of {x, y, z, magnitude} points.
 */
function traceStreamline(
  grid: SpatialGrid,
  seedX: number,
  seedY: number,
  seedZ: number,
  stepSize: number,
  maxSteps: number,
): { positions: Float32Array; magnitudes: Float32Array; count: number } {
  const posArr = new Float32Array(maxSteps * 3);
  const magArr = new Float32Array(maxSteps);

  let x = seedX;
  let y = seedY;
  let z = seedZ;
  let count = 0;

  for (let step = 0; step < maxSteps; step++) {
    const v0 = sampleField(grid, x, y, z);
    if (!v0) break;

    // Store current point
    posArr[count * 3] = x;
    posArr[count * 3 + 1] = y;
    posArr[count * 3 + 2] = z;
    magArr[count] = v0[3];
    count++;

    // Normalize velocity for consistent step sizes
    const len0 = Math.sqrt(v0[0] * v0[0] + v0[1] * v0[1] + v0[2] * v0[2]);
    if (len0 < 1e-10) break;
    const n0x = v0[0] / len0;
    const n0y = v0[1] / len0;
    const n0z = v0[2] / len0;

    // k1
    const k1x = n0x * stepSize;
    const k1y = n0y * stepSize;
    const k1z = n0z * stepSize;

    // k2
    const v1 = sampleField(grid, x + k1x * 0.5, y + k1y * 0.5, z + k1z * 0.5);
    if (!v1) break;
    const len1 = Math.sqrt(v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2]);
    if (len1 < 1e-10) break;
    const k2x = (v1[0] / len1) * stepSize;
    const k2y = (v1[1] / len1) * stepSize;
    const k2z = (v1[2] / len1) * stepSize;

    // k3
    const v2 = sampleField(grid, x + k2x * 0.5, y + k2y * 0.5, z + k2z * 0.5);
    if (!v2) break;
    const len2 = Math.sqrt(v2[0] * v2[0] + v2[1] * v2[1] + v2[2] * v2[2]);
    if (len2 < 1e-10) break;
    const k3x = (v2[0] / len2) * stepSize;
    const k3y = (v2[1] / len2) * stepSize;
    const k3z = (v2[2] / len2) * stepSize;

    // k4
    const v3 = sampleField(grid, x + k3x, y + k3y, z + k3z);
    if (!v3) break;
    const len3 = Math.sqrt(v3[0] * v3[0] + v3[1] * v3[1] + v3[2] * v3[2]);
    if (len3 < 1e-10) break;
    const k4x = (v3[0] / len3) * stepSize;
    const k4y = (v3[1] / len3) * stepSize;
    const k4z = (v3[2] / len3) * stepSize;

    // RK4 update
    x += (k1x + 2 * k2x + 2 * k3x + k4x) / 6;
    y += (k1y + 2 * k2y + 2 * k3y + k4y) / 6;
    z += (k1z + 2 * k2z + 2 * k3z + k4z) / 6;
  }

  return { positions: posArr, magnitudes: magArr, count };
}

/**
 * Generate seed points along a line perpendicular to the dominant flow direction,
 * placed at the mesh center.
 */
function generateSeedPoints(
  mesh: MeshData,
  grid: SpatialGrid,
  numSeeds: number,
): Array<[number, number, number]> {
  const bMin = mesh.bounds.min;
  const bMax = mesh.bounds.max;
  const midX = (bMin[0] + bMax[0]) / 2;
  const midY = (bMin[1] + bMax[1]) / 2;
  const midZ = (bMin[2] + bMax[2]) / 2;

  // Estimate dominant flow direction from a sample of centroids
  let avgVx = 0;
  let avgVy = 0;
  let avgVz = 0;
  const nSamples = Math.min(grid.cx.length, 500);
  const stride = Math.max(1, Math.floor(grid.cx.length / nSamples));
  let sampled = 0;
  for (let i = 0; i < grid.cx.length; i += stride) {
    avgVx += grid.vx[i];
    avgVy += grid.vy[i];
    avgVz += grid.vz[i];
    sampled++;
  }
  if (sampled > 0) {
    avgVx /= sampled;
    avgVy /= sampled;
    avgVz /= sampled;
  }

  // Find the axis most aligned with flow, seed line perpendicular to it
  const absX = Math.abs(avgVx);
  const absY = Math.abs(avgVy);
  const absZ = Math.abs(avgVz);

  // Determine seed line direction (perpendicular to main flow)
  let lineAxisA: 0 | 1 | 2;
  let lineAxisB: 0 | 1 | 2;
  if (absX >= absY && absX >= absZ) {
    // Flow mostly in X, seed line in YZ plane
    lineAxisA = 1;
    lineAxisB = 2;
  } else if (absY >= absX && absY >= absZ) {
    // Flow mostly in Y, seed line in XZ plane
    lineAxisA = 0;
    lineAxisB = 2;
  } else {
    // Flow mostly in Z, seed line in XY plane
    lineAxisA = 0;
    lineAxisB = 1;
  }

  const seeds: Array<[number, number, number]> = [];
  const center = [midX, midY, midZ];

  // Spread seeds along the first perpendicular axis
  const extentA = bMax[lineAxisA] - bMin[lineAxisA];
  const margin = extentA * 0.05;
  const startA = bMin[lineAxisA] + margin;
  const endA = bMax[lineAxisA] - margin;
  const stepA = numSeeds > 1 ? (endA - startA) / (numSeeds - 1) : 0;

  for (let i = 0; i < numSeeds; i++) {
    const seed: [number, number, number] = [center[0], center[1], center[2]];
    seed[lineAxisA] = startA + i * stepA;
    // Keep second perpendicular axis at center
    seed[lineAxisB] = center[lineAxisB];
    seeds.push(seed);
  }

  return seeds;
}

interface StreamlineLineData {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
}

function computeStreamlines(
  mesh: MeshData,
  vf: VectorFieldData,
  config: StreamlineConfig,
  colorMap: ColorMap,
  fieldRange: [number, number],
): StreamlineLineData[] {
  const grid = buildSpatialGrid(mesh, vf);
  const seeds = generateSeedPoints(mesh, grid, config.numSeeds);

  // Get color map LUT
  const colorLUT = getColorMapColors(colorMap);
  const rangeMin = fieldRange[0];
  const rangeSpan = fieldRange[1] - fieldRange[0];
  const invSpan = rangeSpan > 1e-10 ? 1 / rangeSpan : 0;

  const lines: StreamlineLineData[] = [];

  for (const [sx, sy, sz] of seeds) {
    const trace = traceStreamline(grid, sx, sy, sz, config.stepSize, config.maxSteps);
    if (trace.count < 2) continue;

    const positions = new Float32Array(trace.count * 3);
    const colors = new Float32Array(trace.count * 3);

    for (let i = 0; i < trace.count; i++) {
      positions[i * 3] = trace.positions[i * 3];
      positions[i * 3 + 1] = trace.positions[i * 3 + 1];
      positions[i * 3 + 2] = trace.positions[i * 3 + 2];

      // Map magnitude to color
      const t = Math.max(0, Math.min(1, (trace.magnitudes[i] - rangeMin) * invSpan));
      const lutIdx = Math.min(255, Math.floor(t * 255)) * 4;
      colors[i * 3] = colorLUT[lutIdx] / 255;
      colors[i * 3 + 1] = colorLUT[lutIdx + 1] / 255;
      colors[i * 3 + 2] = colorLUT[lutIdx + 2] / 255;
    }

    lines.push({ positions, colors, count: trace.count });
  }

  return lines;
}

export function Streamlines() {
  const mesh = useStore((s) => s.mesh);
  const vectorFields = useStore((s) => s.vectorFields);
  const activeField = useStore((s) => s.activeField);
  const streamlineConfig = useStore((s) => s.streamlineConfig);
  const colorMap = useStore((s) => s.colorMap);
  const fieldRange = useStore((s) => s.fieldRange);

  const streamlineData = useMemo(() => {
    if (!streamlineConfig?.enabled || !mesh || !activeField) return null;
    const vf = vectorFields[activeField];
    if (!vf) return null;

    return computeStreamlines(mesh, vf, streamlineConfig, colorMap, fieldRange);
  }, [mesh, vectorFields, activeField, streamlineConfig, colorMap, fieldRange]);

  if (!streamlineData || streamlineData.length === 0) return null;

  return (
    <group>
      {streamlineData.map((line, i) => (
        <line key={i}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              array={line.positions}
              count={line.count}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-color"
              array={line.colors}
              count={line.count}
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial vertexColors linewidth={2} depthTest />
        </line>
      ))}
    </group>
  );
}
