import { useMemo, useState, useEffect, useRef } from 'react';
import { useStore } from '../../store/useStore';
import {
  getGPUDevice,
  createStorageBuffer,
  createOutputBuffer,
  createUniformBuffer,
  createComputePipeline,
  readBufferFloat32,
  readBufferUint32,
} from '../../lib/webgpuCompute';

// ---------------------------------------------------------------------------
// WGSL compute shader for iso-surface line extraction
// ---------------------------------------------------------------------------
const ISO_SURFACE_WGSL = /* wgsl */ `
struct Params {
  nTriangles: u32,
  isoValue: f32,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> positions: array<f32>;
@group(0) @binding(2) var<storage, read> scalars: array<f32>;
@group(0) @binding(3) var<storage, read_write> outputLines: array<f32>;
@group(0) @binding(4) var<storage, read_write> lineCount: array<atomic<u32>>;

fn interpolateEdge(p0: vec3f, p1: vec3f, s0: f32, s1: f32, iso: f32) -> vec3f {
  let t = (iso - s0) / (s1 - s0);
  return mix(p0, p1, t);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let triIdx = gid.x;
  if (triIdx >= params.nTriangles) { return; }

  let base = triIdx * 9u;
  let sBase = triIdx * 3u;

  // Load triangle vertices
  let p0 = vec3f(positions[base], positions[base + 1u], positions[base + 2u]);
  let p1 = vec3f(positions[base + 3u], positions[base + 4u], positions[base + 5u]);
  let p2 = vec3f(positions[base + 6u], positions[base + 7u], positions[base + 8u]);

  let s0 = scalars[sBase];
  let s1 = scalars[sBase + 1u];
  let s2 = scalars[sBase + 2u];

  let iso = params.isoValue;

  // Check edge crossings
  let cross01 = (s0 - iso) * (s1 - iso) < 0.0;
  let cross12 = (s1 - iso) * (s2 - iso) < 0.0;
  let cross20 = (s2 - iso) * (s0 - iso) < 0.0;

  let numCrossings = u32(cross01) + u32(cross12) + u32(cross20);
  if (numCrossings != 2u) { return; }

  // Find the two crossing points
  var crossA: vec3f;
  var crossB: vec3f;
  var found = 0u;

  if (cross01) {
    if (found == 0u) { crossA = interpolateEdge(p0, p1, s0, s1, iso); }
    else { crossB = interpolateEdge(p0, p1, s0, s1, iso); }
    found += 1u;
  }
  if (cross12) {
    if (found == 0u) { crossA = interpolateEdge(p1, p2, s1, s2, iso); }
    else { crossB = interpolateEdge(p1, p2, s1, s2, iso); }
    found += 1u;
  }
  if (cross20) {
    if (found == 0u) { crossA = interpolateEdge(p2, p0, s2, s0, iso); }
    else { crossB = interpolateEdge(p2, p0, s2, s0, iso); }
    found += 1u;
  }

  // Atomically allocate space in output buffer
  let lineIdx = atomicAdd(&lineCount[0], 1u);
  let outBase = lineIdx * 6u; // 2 points x 3 floats

  outputLines[outBase]      = crossA.x;
  outputLines[outBase + 1u] = crossA.y;
  outputLines[outBase + 2u] = crossA.z;
  outputLines[outBase + 3u] = crossB.x;
  outputLines[outBase + 4u] = crossB.y;
  outputLines[outBase + 5u] = crossB.z;
}
`;

// ---------------------------------------------------------------------------
// GPU compute dispatch
// ---------------------------------------------------------------------------
async function computeIsoSurfaceGPU(
  positions: Float32Array,
  scalars: Float32Array,
  isoValue: number,
): Promise<Float32Array | null> {
  const device = await getGPUDevice();
  if (!device) return null;

  const nTriangles = positions.length / 9;
  if (nTriangles === 0) return null;

  const maxLines = nTriangles; // worst case: every triangle produces one line

  // --- Uniform buffer (nTriangles: u32, isoValue: f32) ---
  const paramsBuf = new ArrayBuffer(8);
  new Uint32Array(paramsBuf, 0, 1)[0] = nTriangles;
  new Float32Array(paramsBuf, 4, 1)[0] = isoValue;
  const paramsGPU = createUniformBuffer(device, paramsBuf);

  // --- Storage buffers ---
  const posGPU = createStorageBuffer(device, positions);
  const scalarGPU = createStorageBuffer(device, scalars);
  const outGPU = createOutputBuffer(device, maxLines * 6 * 4); // 6 floats * 4 bytes
  const countGPU = createOutputBuffer(device, 4); // single u32 atomic counter

  // Zero-init the counter by writing 0
  const zeroData = new Uint32Array([0]);
  const zeroBuf = createStorageBuffer(device, zeroData);
  const zeroEncoder = device.createCommandEncoder();
  zeroEncoder.copyBufferToBuffer(zeroBuf, 0, countGPU, 0, 4);
  device.queue.submit([zeroEncoder.finish()]);

  // --- Pipeline & bind group ---
  const pipeline = createComputePipeline(device, ISO_SURFACE_WGSL, 'isoSurface');
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: paramsGPU } },
      { binding: 1, resource: { buffer: posGPU } },
      { binding: 2, resource: { buffer: scalarGPU } },
      { binding: 3, resource: { buffer: outGPU } },
      { binding: 4, resource: { buffer: countGPU } },
    ],
  });

  // --- Dispatch ---
  const workgroupCount = Math.ceil(nTriangles / 64);
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.dispatchWorkgroups(workgroupCount);
  pass.end();
  device.queue.submit([encoder.finish()]);

  // --- Read back results ---
  const countResult = await readBufferUint32(device, countGPU, 4);
  const lineCount = countResult[0];

  // Clean up input buffers
  paramsGPU.destroy();
  posGPU.destroy();
  scalarGPU.destroy();
  zeroBuf.destroy();

  if (lineCount === 0) {
    outGPU.destroy();
    countGPU.destroy();
    return null;
  }

  const floatCount = lineCount * 6;
  const linesResult = await readBufferFloat32(device, outGPU, floatCount * 4);

  outGPU.destroy();
  countGPU.destroy();

  return linesResult;
}

// ---------------------------------------------------------------------------
// CPU fallback (original algorithm)
// ---------------------------------------------------------------------------
function computeIsoSurfaceCPU(
  positions: Float32Array,
  scalars: Float32Array,
  isoValue: number,
): Float32Array | null {
  const lines: number[] = [];
  const nTris = positions.length / 9;

  for (let t = 0; t < nTris; t++) {
    const base = t * 3;
    const v = [scalars[base], scalars[base + 1], scalars[base + 2]];
    const p = [
      [positions[t * 9], positions[t * 9 + 1], positions[t * 9 + 2]],
      [positions[t * 9 + 3], positions[t * 9 + 4], positions[t * 9 + 5]],
      [positions[t * 9 + 6], positions[t * 9 + 7], positions[t * 9 + 8]],
    ];

    // Find edge crossings
    const crossings: number[][] = [];
    const edges: [number, number][] = [
      [0, 1],
      [1, 2],
      [2, 0],
    ];
    for (const [a, b] of edges) {
      if ((v[a] - isoValue) * (v[b] - isoValue) < 0) {
        const t_interp = (isoValue - v[a]) / (v[b] - v[a]);
        crossings.push([
          p[a][0] + t_interp * (p[b][0] - p[a][0]),
          p[a][1] + t_interp * (p[b][1] - p[a][1]),
          p[a][2] + t_interp * (p[b][2] - p[a][2]),
        ]);
      }
    }

    // Draw line between crossings (should be exactly 2 for a valid iso-line)
    if (crossings.length === 2) {
      lines.push(...crossings[0], ...crossings[1]);
    }
  }

  return lines.length > 0 ? new Float32Array(lines) : null;
}

// ---------------------------------------------------------------------------
// React component
// ---------------------------------------------------------------------------

/**
 * Iso-surface: renders a surface where a scalar field equals a given value.
 * Uses marching-tetrahedra-lite: for each boundary triangle, if the scalar
 * value crosses the iso-value between vertices, interpolate to find the
 * intersection contour. Renders as thick lines on the mesh surface.
 *
 * Prefers a WebGPU compute shader path when available; falls back to CPU.
 */
export function IsoSurface() {
  const mesh = useStore((s) => s.mesh);
  const fields = useStore((s) => s.fields);
  const activeField = useStore((s) => s.activeField);
  const isoValue = useStore((s) => s.isoValue);
  const isoEnabled = useStore((s) => s.isoEnabled);

  const [gpuAvailable, setGpuAvailable] = useState(false);
  const [gpuLinePositions, setGpuLinePositions] = useState<Float32Array | null>(null);

  // Track whether an in-flight GPU compute is stale
  const gpuRequestId = useRef(0);

  // Try to init WebGPU on mount
  useEffect(() => {
    let cancelled = false;
    getGPUDevice().then((d) => {
      if (!cancelled) setGpuAvailable(d != null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // CPU fallback — only runs when GPU is not available
  const cpuLinePositions = useMemo(() => {
    if (gpuAvailable) return null;
    if (!isoEnabled || isoValue == null || !mesh || !activeField) return null;
    const fieldData = fields[activeField];
    if (!fieldData) return null;
    return computeIsoSurfaceCPU(mesh.positions, fieldData.values, isoValue);
  }, [mesh, fields, activeField, isoValue, isoEnabled, gpuAvailable]);

  // GPU path
  useEffect(() => {
    if (!gpuAvailable) {
      setGpuLinePositions(null);
      return;
    }
    if (!isoEnabled || isoValue == null || !mesh || !activeField) {
      setGpuLinePositions(null);
      return;
    }
    const fieldData = fields[activeField];
    if (!fieldData) {
      setGpuLinePositions(null);
      return;
    }

    const requestId = ++gpuRequestId.current;

    computeIsoSurfaceGPU(mesh.positions, fieldData.values, isoValue)
      .then((result) => {
        // Only apply if this is still the latest request
        if (requestId === gpuRequestId.current) {
          setGpuLinePositions(result);
        }
      })
      .catch(() => {
        // GPU compute failed — fall back to CPU for this and future invocations
        if (requestId === gpuRequestId.current) {
          setGpuAvailable(false);
          setGpuLinePositions(null);
        }
      });
  }, [mesh, fields, activeField, isoValue, isoEnabled, gpuAvailable]);

  const linePositions = gpuAvailable ? gpuLinePositions : cpuLinePositions;

  if (!linePositions) return null;

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          array={linePositions}
          count={linePositions.length / 3}
          itemSize={3}
        />
      </bufferGeometry>
      <lineBasicMaterial color="#ffffff" linewidth={2} depthTest />
    </lineSegments>
  );
}
