/**
 * Browser WebGPU compute helper.
 * Provides device initialization, buffer management, and shader dispatch.
 * Reusable for any GPU compute task (iso-surface, solver kernels, etc.).
 */

let _device: GPUDevice | null = null;
let _initPromise: Promise<GPUDevice | null> | null = null;

/** Get (or lazily init) the WebGPU device. Returns null if unsupported. */
export async function getGPUDevice(): Promise<GPUDevice | null> {
  if (_device) return _device;
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    if (typeof navigator === 'undefined' || !navigator.gpu) return null;
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) return null;
      _device = await adapter.requestDevice();
      _device.lost.then(() => {
        _device = null;
        _initPromise = null;
      });
      return _device;
    } catch {
      return null;
    }
  })();

  return _initPromise;
}

/** Check if WebGPU is available (synchronous — only reliable after first init). */
export function isWebGPUAvailable(): boolean {
  return _device != null;
}

/** Create a GPU buffer with storage usage, initialized from typed array data. */
export function createStorageBuffer(
  device: GPUDevice,
  data: Float32Array | Int32Array | Uint32Array,
): GPUBuffer {
  const buffer = device.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    mappedAtCreation: true,
  });
  const dst = buffer.getMappedRange();
  if (data instanceof Float32Array) {
    new Float32Array(dst).set(data);
  } else if (data instanceof Int32Array) {
    new Int32Array(dst).set(data);
  } else {
    new Uint32Array(dst).set(data);
  }
  buffer.unmap();
  return buffer;
}

/** Create a read-write storage buffer (for shader output). */
export function createOutputBuffer(device: GPUDevice, size: number): GPUBuffer {
  return device.createBuffer({
    size,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
}

/** Create a uniform buffer initialized from an ArrayBuffer. */
export function createUniformBuffer(device: GPUDevice, data: ArrayBuffer): GPUBuffer {
  const buffer = device.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    mappedAtCreation: true,
  });
  new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data));
  buffer.unmap();
  return buffer;
}

/** Read a GPU buffer back to CPU as Float32Array. */
export async function readBufferFloat32(
  device: GPUDevice,
  buffer: GPUBuffer,
  size: number,
): Promise<Float32Array> {
  const staging = device.createBuffer({
    size,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const encoder = device.createCommandEncoder();
  encoder.copyBufferToBuffer(buffer, 0, staging, 0, size);
  device.queue.submit([encoder.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  const result = new Float32Array(staging.getMappedRange().slice(0));
  staging.unmap();
  staging.destroy();
  return result;
}

/** Read a GPU buffer back to CPU as Uint32Array. */
export async function readBufferUint32(
  device: GPUDevice,
  buffer: GPUBuffer,
  size: number,
): Promise<Uint32Array> {
  const staging = device.createBuffer({
    size,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const encoder = device.createCommandEncoder();
  encoder.copyBufferToBuffer(buffer, 0, staging, 0, size);
  device.queue.submit([encoder.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  const result = new Uint32Array(staging.getMappedRange().slice(0));
  staging.unmap();
  staging.destroy();
  return result;
}

const _pipelineCache = new Map<string, GPUComputePipeline>();

/** Compile and cache a compute pipeline from WGSL source. */
export function createComputePipeline(
  device: GPUDevice,
  shaderCode: string,
  label: string,
): GPUComputePipeline {
  const cached = _pipelineCache.get(label);
  if (cached) return cached;

  const module = device.createShaderModule({ code: shaderCode, label });
  const pipeline = device.createComputePipeline({
    layout: 'auto',
    compute: { module, entryPoint: 'main' },
  });
  _pipelineCache.set(label, pipeline);
  return pipeline;
}
