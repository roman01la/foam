import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';

/**
 * React hook that runs solvers when solverState becomes 'running',
 * dispatching to the appropriate solver based on solverSettings.application.
 */
export function useSolverRunner() {
  const solverState = useStore((st) => st.solverState);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (solverState === 'running') {
      const abort = new AbortController();
      abortRef.current = abort;
      runSolver(abort.signal);
      return () => {
        abort.abort();
      };
    }
    // If state changed away from running, abort any active solver
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [solverState]);
}

async function runSolver(signal: AbortSignal) {
  const store = useStore.getState();
  const { solverSettings } = store;

  switch (solverSettings.application) {
    case 'laplacianFoam':
      return runLaplacianSolver(signal);
    case 'simpleFoam':
      return runCavitySolver(signal);
    case 'scalarTransportFoam':
      return runScalarTransportSolver(signal);
    default:
      store.addConsoleLine(`Unknown solver: ${solverSettings.application}`);
      store.setSolverState('error');
  }
}

// ---------------------------------------------------------------------------
// 1D Jacobi Laplacian solver (original)
// ---------------------------------------------------------------------------
async function runLaplacianSolver(signal: AbortSignal) {
  const {
    clearResiduals,
    clearConsole,
    addResidual,
    addConsoleLine,
    setSolverState,
    setField,
    setActiveField,
    setFieldRange,
    addToast,
  } = useStore.getState();

  clearResiduals();
  clearConsole();

  const { solverSettings, mesh, boundaryConditions } = useStore.getState();
  if (!mesh) {
    addConsoleLine('Error: No mesh loaded');
    setSolverState('error');
    return;
  }

  const { tolerance } = solverSettings;
  const nCells = mesh.nCells;

  // Determine boundary values from boundaryConditions
  let leftValue = 0;
  let rightValue = 1;
  for (const bc of boundaryConditions) {
    if (bc.type === 'fixedValue' && bc.value != null) {
      const val = typeof bc.value === 'number' ? bc.value : bc.value[0];
      const name = bc.patchName.toLowerCase();
      if (name.includes('left') || name.includes('inlet') || name === 'hot') {
        leftValue = val;
      } else if (name.includes('right') || name.includes('outlet') || name === 'cold') {
        rightValue = val;
      }
    }
  }

  addConsoleLine(`Solver: Jacobi iteration for 1D Laplacian`);
  addConsoleLine(`Cells: ${nCells}, Left BC: ${leftValue}, Right BC: ${rightValue}`);
  addConsoleLine(`Tolerance: ${tolerance.toExponential(1)}`);
  addConsoleLine('');

  const solution = new Float64Array(nCells);
  const midCell = Math.floor(nCells / 2);
  for (let i = 0; i < nCells; i++) {
    solution[i] = i < midCell ? leftValue : rightValue;
  }

  const maxIterations = 1000;
  let converged = false;
  let finalIteration = 0;
  let finalResidual = Infinity;

  for (let iter = 1; iter <= maxIterations; iter++) {
    if (signal.aborted) return;

    const old = new Float64Array(solution);
    solution[0] = leftValue;
    solution[nCells - 1] = rightValue;
    for (let i = 1; i < nCells - 1; i++) {
      solution[i] = 0.5 * (old[i - 1] + old[i + 1]);
    }

    let sumSq = 0;
    for (let i = 0; i < nCells; i++) {
      const diff = solution[i] - old[i];
      sumSq += diff * diff;
    }
    const residualNorm = Math.sqrt(sumSq / nCells);

    finalIteration = iter;
    finalResidual = residualNorm;

    addResidual({
      time: 0,
      iteration: iter,
      field: 'T',
      initial: residualNorm,
      final: residualNorm,
    });

    if (iter % 10 === 0) {
      addConsoleLine(`Iteration ${iter}: residual = ${residualNorm.toExponential(3)}`);
    }

    if (iter % 5 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (residualNorm < tolerance) {
      converged = true;
      break;
    }
  }

  if (signal.aborted) return;

  // Map solution to surface vertices based on x-position
  const positions = mesh.positions;
  const nVerts = positions.length / 3;
  const values = new Float32Array(nVerts);
  const xMin = mesh.bounds.min[0];
  const xMax = mesh.bounds.max[0];
  const xRange = xMax - xMin || 1;

  for (let i = 0; i < nVerts; i++) {
    const x = positions[i * 3];
    const t = (x - xMin) / xRange;
    const cellIndex = Math.min(Math.floor(t * nCells), nCells - 1);
    values[i] = solution[cellIndex];
  }

  let fMin = Infinity;
  let fMax = -Infinity;
  for (let i = 0; i < nCells; i++) {
    if (solution[i] < fMin) fMin = solution[i];
    if (solution[i] > fMax) fMax = solution[i];
  }

  setField('solved/T', {
    name: 'T',
    values,
    min: fMin,
    max: fMax,
    time: 'solved',
  });
  setActiveField('solved/T');
  setFieldRange([fMin, fMax]);

  if (converged) {
    addConsoleLine('');
    addConsoleLine(`Converged in ${finalIteration} iterations. Final residual: ${finalResidual.toExponential(3)}`);
    setSolverState('converged');
    addToast({ type: 'success', message: `Solver converged in ${finalIteration} iterations` });
  } else {
    addConsoleLine('');
    addConsoleLine(`Diverged: max iterations (${finalIteration}) reached. Residual: ${finalResidual.toExponential(3)}`);
    setSolverState('diverged');
    addToast({ type: 'error', message: `Solver did not converge after ${finalIteration} iterations` });
  }
}

// ---------------------------------------------------------------------------
// 2D Lid-Driven Cavity Solver (SIMPLE-like)
// ---------------------------------------------------------------------------

/** Helper: index into flat NxN array */
function idx(i: number, j: number, N: number): number {
  return j * N + i;
}

async function runCavitySolver(signal: AbortSignal) {
  const {
    clearResiduals,
    clearConsole,
    addResidual,
    addConsoleLine,
    setSolverState,
    setField,
    setActiveField,
    setFieldRange,
    setVectorField,
    addToast,
  } = useStore.getState();

  clearResiduals();
  clearConsole();

  const { solverSettings, mesh } = useStore.getState();
  if (!mesh) {
    addConsoleLine('Error: No mesh loaded');
    setSolverState('error');
    return;
  }

  const tolerance = solverSettings.tolerance;

  // Grid size: derive from nCells but clamp to reasonable range for 2D
  const N = Math.max(10, Math.min(50, Math.round(Math.sqrt(mesh.nCells))));
  const Re = 100; // Reynolds number
  const dx = 1.0 / N;
  const dy = 1.0 / N;
  const dt = 0.001; // pseudo-time step (not used directly, SIMPLE is steady)

  // Under-relaxation factors
  const alphaU = 0.3;
  const alphaP = 0.7;

  const size = N * N;

  // Allocate arrays: u, v velocity on cell centers; p pressure
  const u = new Float64Array(size);    // x-velocity
  const v = new Float64Array(size);    // y-velocity
  const p = new Float64Array(size);    // pressure
  const pp = new Float64Array(size);   // pressure correction

  addConsoleLine(`Solver: SIMPLE cavity flow (2D lid-driven)`);
  addConsoleLine(`Grid: ${N}x${N}, Re = ${Re}, dx = ${dx.toFixed(4)}`);
  addConsoleLine(`Under-relaxation: U=${alphaU}, p=${alphaP}`);
  addConsoleLine(`Tolerance: ${tolerance.toExponential(1)}`);
  addConsoleLine('');

  const maxOuterIter = 200;
  const maxPressureIter = 50;
  const nu = 1.0 / Re; // kinematic viscosity

  // Pre-compute reciprocals to avoid repeated division in hot loops
  const invDx = 1.0 / dx;
  const invDy = 1.0 / dy;
  const invDx2 = invDx * invDx;
  const invDy2 = invDy * invDy;
  const inv2Dx = 0.5 * invDx;
  const inv2Dy = 0.5 * invDy;
  const dxSq = dx * dx;

  // Pre-allocate work arrays outside the iteration loop to avoid GC pressure
  const uStar = new Float64Array(size);
  const vStar = new Float64Array(size);
  const ppOld = new Float64Array(size);

  let converged = false;
  let finalIteration = 0;
  let finalResidualU = Infinity;
  let finalResidualP = Infinity;

  for (let outer = 1; outer <= maxOuterIter; outer++) {
    if (signal.aborted) return;

    // --- Momentum predictor (u*, v*) ---
    // Reset work arrays (cheaper than allocating new ones)
    uStar.fill(0);
    vStar.fill(0);

    for (let j = 1; j < N - 1; j++) {
      const jN = j * N;
      const jPlusN = (j + 1) * N;
      const jMinusN = (j - 1) * N;

      for (let i = 1; i < N - 1; i++) {
        const c = jN + i;
        const e = c + 1;
        const w = c - 1;
        const n = jPlusN + i;
        const s = jMinusN + i;

        // Diffusion (central difference)
        const uc_u = u[c];
        const uc_v = v[c];
        const diffU = nu * ((u[e] - 2 * uc_u + u[w]) * invDx2 + (u[n] - 2 * uc_u + u[s]) * invDy2);
        const diffV = nu * ((v[e] - 2 * uc_v + v[w]) * invDx2 + (v[n] - 2 * uc_v + v[s]) * invDy2);

        // Advection (upwind)
        const dudx = uc_u > 0 ? (uc_u - u[w]) * invDx : (u[e] - uc_u) * invDx;
        const dudy = uc_v > 0 ? (uc_u - u[s]) * invDy : (u[n] - uc_u) * invDy;
        const dvdx = uc_u > 0 ? (uc_v - v[w]) * invDx : (v[e] - uc_v) * invDx;
        const dvdy = uc_v > 0 ? (uc_v - v[s]) * invDy : (v[n] - uc_v) * invDy;

        const advU = -(uc_u * dudx + uc_v * dudy);
        const advV = -(uc_u * dvdx + uc_v * dvdy);

        // Pressure gradient
        const dpdx = (p[e] - p[w]) * inv2Dx;
        const dpdy = (p[n] - p[s]) * inv2Dy;

        uStar[c] = uc_u + alphaU * dt * (diffU + advU - dpdx);
        vStar[c] = uc_v + alphaU * dt * (diffV + advV - dpdy);
      }
    }

    // Apply BCs to uStar, vStar — top lid (u=1), all other walls no-slip
    const topRow = (N - 1) * N;
    for (let i = 0; i < N; i++) {
      uStar[topRow + i] = 1.0;   vStar[topRow + i] = 0.0;   // top (lid)
      uStar[i] = 0.0;            vStar[i] = 0.0;             // bottom
    }
    for (let j = 0; j < N; j++) {
      const jN = j * N;
      uStar[jN] = 0.0;           vStar[jN] = 0.0;            // left
      uStar[jN + N - 1] = 0.0;   vStar[jN + N - 1] = 0.0;   // right
    }

    // --- Pressure correction (Poisson equation solved with Jacobi) ---
    pp.fill(0);

    let pResidual = 0;
    for (let pIter = 0; pIter < maxPressureIter; pIter++) {
      // Swap: copy pp into ppOld (reuse pre-allocated buffer)
      ppOld.set(pp);
      pResidual = 0;

      for (let j = 1; j < N - 1; j++) {
        const jN = j * N;
        const jPlusN = (j + 1) * N;
        const jMinusN = (j - 1) * N;

        for (let i = 1; i < N - 1; i++) {
          const c = jN + i;

          // Divergence of uStar
          const divU = (uStar[c + 1] - uStar[c - 1]) * inv2Dx
                     + (vStar[jPlusN + i] - vStar[jMinusN + i]) * inv2Dy;

          // Jacobi: laplacian(pp) = divU / dt
          const rhs = divU / dt;
          pp[c] = 0.25 * (ppOld[c + 1] + ppOld[c - 1]
                         + ppOld[jPlusN + i] + ppOld[jMinusN + i]
                         - dxSq * rhs);

          const diff = pp[c] - ppOld[c];
          pResidual += diff * diff;
        }
      }
      pResidual = Math.sqrt(pResidual / size);
    }

    // --- Velocity correction ---
    for (let j = 1; j < N - 1; j++) {
      const jN = j * N;
      const jPlusN = (j + 1) * N;
      const jMinusN = (j - 1) * N;

      for (let i = 1; i < N - 1; i++) {
        const c = jN + i;
        uStar[c] -= dt * (pp[c + 1] - pp[c - 1]) * inv2Dx;
        vStar[c] -= dt * (pp[jPlusN + i] - pp[jMinusN + i]) * inv2Dy;
      }
    }

    // Re-apply BCs after correction
    for (let i = 0; i < N; i++) {
      uStar[topRow + i] = 1.0;   vStar[topRow + i] = 0.0;
      uStar[i] = 0.0;            vStar[i] = 0.0;
    }
    for (let j = 0; j < N; j++) {
      const jN = j * N;
      uStar[jN] = 0.0;           vStar[jN] = 0.0;
      uStar[jN + N - 1] = 0.0;   vStar[jN + N - 1] = 0.0;
    }

    // --- Update fields ---
    let residualU = 0;
    for (let k = 0; k < size; k++) {
      const du = uStar[k] - u[k];
      const dv = vStar[k] - v[k];
      residualU += du * du + dv * dv;
    }
    residualU = Math.sqrt(residualU / size);

    // Under-relaxed pressure update
    for (let k = 0; k < size; k++) {
      p[k] += alphaP * pp[k];
      u[k] = uStar[k];
      v[k] = vStar[k];
    }

    finalIteration = outer;
    finalResidualU = residualU;
    finalResidualP = pResidual;

    addResidual({ time: 0, iteration: outer, field: 'U', initial: residualU, final: residualU });
    addResidual({ time: 0, iteration: outer, field: 'p', initial: pResidual, final: pResidual });

    if (outer % 5 === 0) {
      addConsoleLine(`Iteration ${outer}: |U| = ${residualU.toExponential(3)}, |p| = ${pResidual.toExponential(3)}`);
    }

    // Yield to UI every 5 iterations
    if (outer % 5 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (residualU < tolerance && pResidual < tolerance) {
      converged = true;
      break;
    }
  }

  if (signal.aborted) return;

  // --- Map solution to surface vertices ---
  const positions = mesh.positions;
  const nVerts = positions.length / 3;

  const xMin = mesh.bounds.min[0];
  const xMax = mesh.bounds.max[0];
  const yMin = mesh.bounds.min[1];
  const yMax = mesh.bounds.max[1];
  const xRange = xMax - xMin || 1;
  const yRange = yMax - yMin || 1;

  // Velocity magnitude field
  const velMagValues = new Float32Array(nVerts);
  const pressureValues = new Float32Array(nVerts);
  const vfX = new Float32Array(nVerts);
  const vfY = new Float32Array(nVerts);
  const vfZ = new Float32Array(nVerts);
  const mags = new Float32Array(nVerts);

  for (let vi = 0; vi < nVerts; vi++) {
    const x = positions[vi * 3];
    const y = positions[vi * 3 + 1];

    // Normalize to [0,1] range
    const tx = (x - xMin) / xRange;
    const ty = (y - yMin) / yRange;

    // Map to grid cell with bilinear interpolation
    const gx = Math.max(0, Math.min(N - 1, tx * (N - 1)));
    const gy = Math.max(0, Math.min(N - 1, ty * (N - 1)));

    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;

    const ix1 = Math.min(ix + 1, N - 1);
    const iy1 = Math.min(iy + 1, N - 1);

    // Bilinear interpolation
    const uVal = (1 - fx) * (1 - fy) * u[idx(ix, iy, N)]
               + fx * (1 - fy) * u[idx(ix1, iy, N)]
               + (1 - fx) * fy * u[idx(ix, iy1, N)]
               + fx * fy * u[idx(ix1, iy1, N)];

    const vVal = (1 - fx) * (1 - fy) * v[idx(ix, iy, N)]
               + fx * (1 - fy) * v[idx(ix1, iy, N)]
               + (1 - fx) * fy * v[idx(ix, iy1, N)]
               + fx * fy * v[idx(ix1, iy1, N)];

    const pVal = (1 - fx) * (1 - fy) * p[idx(ix, iy, N)]
               + fx * (1 - fy) * p[idx(ix1, iy, N)]
               + (1 - fx) * fy * p[idx(ix, iy1, N)]
               + fx * fy * p[idx(ix1, iy1, N)];

    const mag = Math.sqrt(uVal * uVal + vVal * vVal);

    velMagValues[vi] = mag;
    pressureValues[vi] = pVal;
    vfX[vi] = uVal;
    vfY[vi] = vVal;
    vfZ[vi] = 0;
    mags[vi] = mag;
  }

  // Compute min/max
  let uMin = Infinity, uMax = -Infinity;
  let pMin = Infinity, pMax = -Infinity;
  let magMin = Infinity, magMax = -Infinity;
  for (let vi = 0; vi < nVerts; vi++) {
    if (velMagValues[vi] < uMin) uMin = velMagValues[vi];
    if (velMagValues[vi] > uMax) uMax = velMagValues[vi];
    if (pressureValues[vi] < pMin) pMin = pressureValues[vi];
    if (pressureValues[vi] > pMax) pMax = pressureValues[vi];
    if (mags[vi] < magMin) magMin = mags[vi];
    if (mags[vi] > magMax) magMax = mags[vi];
  }

  // Store scalar fields
  setField('solved/U', {
    name: 'U',
    values: velMagValues,
    min: uMin,
    max: uMax,
    time: 'solved',
  });
  setField('solved/p', {
    name: 'p',
    values: pressureValues,
    min: pMin,
    max: pMax,
    time: 'solved',
  });

  // Store vector field
  setVectorField('solved/U', {
    name: 'U',
    valuesX: vfX,
    valuesY: vfY,
    valuesZ: vfZ,
    magnitudes: mags,
    min: magMin,
    max: magMax,
    time: 'solved',
  });

  setActiveField('solved/U');
  setFieldRange([uMin, uMax]);

  if (converged) {
    addConsoleLine('');
    addConsoleLine(`Converged in ${finalIteration} iterations. |U| = ${finalResidualU.toExponential(3)}, |p| = ${finalResidualP.toExponential(3)}`);
    setSolverState('converged');
    addToast({ type: 'success', message: `Cavity solver converged in ${finalIteration} iterations` });
  } else {
    addConsoleLine('');
    addConsoleLine(`Max iterations (${finalIteration}) reached. |U| = ${finalResidualU.toExponential(3)}, |p| = ${finalResidualP.toExponential(3)}`);
    setSolverState('diverged');
    addToast({ type: 'error', message: `Cavity solver did not converge after ${finalIteration} iterations` });
  }
}

// ---------------------------------------------------------------------------
// Scalar Transport Solver (advection-diffusion)
// ---------------------------------------------------------------------------
async function runScalarTransportSolver(signal: AbortSignal) {
  const {
    clearResiduals,
    clearConsole,
    addResidual,
    addConsoleLine,
    setSolverState,
    setField,
    setActiveField,
    setFieldRange,
    addToast,
  } = useStore.getState();

  clearResiduals();
  clearConsole();

  const { solverSettings, mesh, vectorFields } = useStore.getState();
  if (!mesh) {
    addConsoleLine('Error: No mesh loaded');
    setSolverState('error');
    return;
  }

  const tolerance = solverSettings.tolerance;

  // Grid size
  const N = Math.max(10, Math.min(50, Math.round(Math.sqrt(mesh.nCells))));
  const dx = 1.0 / N;
  const dy = 1.0 / N;
  const D = 0.01; // diffusion coefficient

  const size = N * N;

  // Get velocity field if it exists (from a previous cavity solve), else use uniform flow
  const hasVelocity = vectorFields['solved/U'] != null;

  // Build velocity arrays on the NxN grid
  const Ux = new Float64Array(size);
  const Uy = new Float64Array(size);

  if (hasVelocity) {
    addConsoleLine('Using existing velocity field from previous solve.');
    // We need to sample the vector field onto our grid
    // The vector field is per-vertex; we approximate by sampling at grid centers
    const vf = vectorFields['solved/U'];
    const positions = mesh.positions;
    const nVerts = positions.length / 3;
    const xMin = mesh.bounds.min[0];
    const xMax = mesh.bounds.max[0];
    const yMin = mesh.bounds.min[1];
    const yMax = mesh.bounds.max[1];
    const xRange = xMax - xMin || 1;
    const yRange = yMax - yMin || 1;

    // Build spatial grid for fast nearest-vertex lookup (O(1) per cell instead of O(nVerts))
    const bucketRes = Math.max(N, 20);
    const buckets = new Int32Array(bucketRes * bucketRes).fill(-1);
    const invBucketX = bucketRes / xRange;
    const invBucketY = bucketRes / yRange;

    // Populate buckets with one representative vertex per cell
    for (let vi = 0; vi < nVerts; vi++) {
      const bx = Math.min(bucketRes - 1, Math.max(0, Math.floor((positions[vi * 3] - xMin) * invBucketX)));
      const by = Math.min(bucketRes - 1, Math.max(0, Math.floor((positions[vi * 3 + 1] - yMin) * invBucketY)));
      buckets[by * bucketRes + bx] = vi; // last write wins — good enough for sampling
    }

    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const cx = (i + 0.5) / N;
        const cy = (j + 0.5) / N;

        // Map to bucket grid
        const bx = Math.min(bucketRes - 1, Math.max(0, Math.floor(cx * bucketRes)));
        const by = Math.min(bucketRes - 1, Math.max(0, Math.floor(cy * bucketRes)));

        // Search bucket and immediate neighbors for nearest vertex
        let bestDist = Infinity;
        let bestIdx = 0;
        const wx = xMin + cx * xRange;
        const wy = yMin + cy * yRange;

        for (let dby = -1; dby <= 1; dby++) {
          for (let dbx = -1; dbx <= 1; dbx++) {
            const nbx = bx + dbx;
            const nby = by + dby;
            if (nbx < 0 || nbx >= bucketRes || nby < 0 || nby >= bucketRes) continue;
            const vi = buckets[nby * bucketRes + nbx];
            if (vi < 0) continue;
            const vx = positions[vi * 3];
            const vy = positions[vi * 3 + 1];
            const d2 = (vx - wx) * (vx - wx) + (vy - wy) * (vy - wy);
            if (d2 < bestDist) {
              bestDist = d2;
              bestIdx = vi;
            }
          }
        }

        const c = idx(i, j, N);
        Ux[c] = vf.valuesX[bestIdx];
        Uy[c] = vf.valuesY[bestIdx];
      }
    }
  } else {
    addConsoleLine('No velocity field found. Using uniform flow U=(1,0).');
    for (let k = 0; k < size; k++) {
      Ux[k] = 1.0;
      Uy[k] = 0.0;
    }
  }

  // Concentration field
  const C = new Float64Array(size);
  // Pre-allocate work buffer outside time loop to avoid GC pressure
  const Cold = new Float64Array(size);

  // BCs: left (inlet) = 1, others = zeroGradient
  for (let j = 0; j < N; j++) {
    C[j * N] = 1.0;
  }

  // Pre-compute reciprocals for inner loop
  const invDxT = 1.0 / dx;
  const invDyT = 1.0 / dy;
  const invDx2T = invDxT * invDxT;
  const invDy2T = invDyT * invDyT;

  addConsoleLine(`Solver: Scalar transport (advection-diffusion)`);
  addConsoleLine(`Grid: ${N}x${N}, D = ${D}, dx = ${dx.toFixed(4)}`);
  addConsoleLine(`Tolerance: ${tolerance.toExponential(1)}`);
  addConsoleLine('');

  // CFL-based time step
  let maxVel = 0;
  for (let k = 0; k < size; k++) {
    const vel = Math.abs(Ux[k]) * invDxT + Math.abs(Uy[k]) * invDyT;
    if (vel > maxVel) maxVel = vel;
  }
  const dtAdv = maxVel > 0 ? 0.5 / maxVel : 1.0;
  const dtDiff = 0.25 * dx * dx / D;
  const dt = Math.min(dtAdv, dtDiff, 0.01);

  addConsoleLine(`Time step: ${dt.toExponential(3)}`);

  const maxTimeSteps = 500;
  let converged = false;
  let finalIteration = 0;
  let finalResidual = Infinity;

  for (let step = 1; step <= maxTimeSteps; step++) {
    if (signal.aborted) return;

    // Copy C into pre-allocated Cold buffer (no allocation)
    Cold.set(C);

    // Update interior cells with inlined index arithmetic
    for (let j = 1; j < N - 1; j++) {
      const jN = j * N;
      const jPlusN = (j + 1) * N;
      const jMinusN = (j - 1) * N;

      for (let i = 1; i < N - 1; i++) {
        const c = jN + i;
        const ux = Ux[c];
        const uy = Uy[c];
        const Cc = Cold[c];

        // Upwind advection
        const advX = ux > 0
          ? ux * (Cc - Cold[c - 1]) * invDxT
          : ux * (Cold[c + 1] - Cc) * invDxT;

        const advY = uy > 0
          ? uy * (Cc - Cold[jMinusN + i]) * invDyT
          : uy * (Cold[jPlusN + i] - Cc) * invDyT;

        // Central diffusion
        const diffX = D * (Cold[c + 1] - 2 * Cc + Cold[c - 1]) * invDx2T;
        const diffY = D * (Cold[jPlusN + i] - 2 * Cc + Cold[jMinusN + i]) * invDy2T;

        C[c] = Cc + dt * (-advX - advY + diffX + diffY);
      }
    }

    // BCs — inlined index math
    for (let j = 0; j < N; j++) {
      const jN = j * N;
      C[jN] = 1.0;                             // Inlet (left)
      C[jN + N - 1] = C[jN + N - 2];          // Outlet (right): zero gradient
    }
    for (let i = 0; i < N; i++) {
      C[i] = C[N + i];                         // Bottom: zero gradient
      C[(N - 1) * N + i] = C[(N - 2) * N + i]; // Top: zero gradient
    }

    // Residual: L2 norm of change
    let sumSq = 0;
    for (let k = 0; k < size; k++) {
      const diff = C[k] - Cold[k];
      sumSq += diff * diff;
    }
    const residual = Math.sqrt(sumSq / size);

    finalIteration = step;
    finalResidual = residual;

    addResidual({ time: step * dt, iteration: step, field: 'C', initial: residual, final: residual });

    if (step % 20 === 0) {
      addConsoleLine(`Step ${step} (t=${(step * dt).toFixed(4)}): residual = ${residual.toExponential(3)}`);
    }

    // Yield to UI every 10 steps
    if (step % 10 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (residual < tolerance) {
      converged = true;
      break;
    }
  }

  if (signal.aborted) return;

  // --- Map solution to surface vertices ---
  const positions = mesh.positions;
  const nVerts = positions.length / 3;
  const values = new Float32Array(nVerts);

  const xMin = mesh.bounds.min[0];
  const xMax = mesh.bounds.max[0];
  const yMin = mesh.bounds.min[1];
  const yMax = mesh.bounds.max[1];
  const xRange = xMax - xMin || 1;
  const yRange = yMax - yMin || 1;

  for (let vi = 0; vi < nVerts; vi++) {
    const x = positions[vi * 3];
    const y = positions[vi * 3 + 1];

    const tx = (x - xMin) / xRange;
    const ty = (y - yMin) / yRange;

    const gx = Math.max(0, Math.min(N - 1, tx * (N - 1)));
    const gy = Math.max(0, Math.min(N - 1, ty * (N - 1)));

    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;

    const ix1 = Math.min(ix + 1, N - 1);
    const iy1 = Math.min(iy + 1, N - 1);

    values[vi] = (1 - fx) * (1 - fy) * C[idx(ix, iy, N)]
               + fx * (1 - fy) * C[idx(ix1, iy, N)]
               + (1 - fx) * fy * C[idx(ix, iy1, N)]
               + fx * fy * C[idx(ix1, iy1, N)];
  }

  let fMin = Infinity, fMax = -Infinity;
  for (let vi = 0; vi < nVerts; vi++) {
    if (values[vi] < fMin) fMin = values[vi];
    if (values[vi] > fMax) fMax = values[vi];
  }

  setField('solved/C', {
    name: 'C',
    values,
    min: fMin,
    max: fMax,
    time: 'solved',
  });
  setActiveField('solved/C');
  setFieldRange([fMin, fMax]);

  if (converged) {
    addConsoleLine('');
    addConsoleLine(`Converged in ${finalIteration} steps. Final residual: ${finalResidual.toExponential(3)}`);
    setSolverState('converged');
    addToast({ type: 'success', message: `Scalar transport converged in ${finalIteration} steps` });
  } else {
    addConsoleLine('');
    addConsoleLine(`Completed ${finalIteration} steps (steady state not reached). Residual: ${finalResidual.toExponential(3)}`);
    // For transport, reaching max steps is often acceptable (transient solve)
    setSolverState('converged');
    addToast({ type: 'success', message: `Scalar transport completed ${finalIteration} time steps` });
  }
}
