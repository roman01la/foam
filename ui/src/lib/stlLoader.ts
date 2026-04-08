import type { MeshData } from '../store/types';

/**
 * Parse an STL file (binary or ASCII) and return MeshData
 * compatible with the existing Three.js renderer.
 */
export function parseSTL(buffer: ArrayBuffer, filename: string): MeshData {
  // Detect format: check if it starts with "solid" and contains "facet"
  const headerBytes = buffer.slice(0, Math.min(1000, buffer.byteLength));
  const text = new TextDecoder().decode(headerBytes);
  const isASCII = text.startsWith('solid') && text.includes('facet');

  if (isASCII) {
    return parseASCII(new TextDecoder().decode(buffer), filename);
  }
  return parseBinary(buffer, filename);
}

function stripExtension(filename: string): string {
  return filename.replace(/\.stl$/i, '');
}

function parseBinary(buffer: ArrayBuffer, filename: string): MeshData {
  const view = new DataView(buffer);
  // Skip 80-byte header
  const nTriangles = view.getUint32(80, true); // little-endian

  const positions = new Float32Array(nTriangles * 9);
  const normals = new Float32Array(nTriangles * 9);

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  for (let i = 0; i < nTriangles; i++) {
    const offset = 84 + i * 50;

    // Normal (3 floats)
    const nx = view.getFloat32(offset + 0, true);
    const ny = view.getFloat32(offset + 4, true);
    const nz = view.getFloat32(offset + 8, true);

    // 3 vertices (9 floats starting at offset + 12)
    for (let v = 0; v < 3; v++) {
      const vOffset = offset + 12 + v * 12;
      const x = view.getFloat32(vOffset + 0, true);
      const y = view.getFloat32(vOffset + 4, true);
      const z = view.getFloat32(vOffset + 8, true);

      const idx = i * 9 + v * 3;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;

      normals[idx] = nx;
      normals[idx + 1] = ny;
      normals[idx + 2] = nz;

      // Update bounding box
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }

    // Skip 2-byte attribute byte count (already accounted for in 50-byte stride)
  }

  // patchIds is per-vertex (3 entries per triangle), matching meshLoader convention
  const patchIds = new Int32Array(nTriangles * 3).fill(0);

  return {
    positions,
    normals,
    patchIds,
    patchNames: [stripExtension(filename)],
    nCells: 0,
    nFaces: nTriangles,
    nPoints: nTriangles * 3,
    bounds: { min, max },
  };
}

function parseASCII(text: string, filename: string): MeshData {
  const facetRegex = /facet\s+normal\s+([-\deE.+]+)\s+([-\deE.+]+)\s+([-\deE.+]+)\s+outer\s+loop\s+vertex\s+([-\deE.+]+)\s+([-\deE.+]+)\s+([-\deE.+]+)\s+vertex\s+([-\deE.+]+)\s+([-\deE.+]+)\s+([-\deE.+]+)\s+vertex\s+([-\deE.+]+)\s+([-\deE.+]+)\s+([-\deE.+]+)\s+endloop\s+endfacet/g;

  const posArr: number[] = [];
  const normArr: number[] = [];

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  let match: RegExpExecArray | null;
  while ((match = facetRegex.exec(text)) !== null) {
    const nx = parseFloat(match[1]);
    const ny = parseFloat(match[2]);
    const nz = parseFloat(match[3]);

    for (let v = 0; v < 3; v++) {
      const x = parseFloat(match[4 + v * 3]);
      const y = parseFloat(match[5 + v * 3]);
      const z = parseFloat(match[6 + v * 3]);

      posArr.push(x, y, z);
      normArr.push(nx, ny, nz);

      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }
  }

  const nTriangles = posArr.length / 9;
  if (nTriangles === 0) {
    throw new Error('No triangles found in STL file');
  }

  const positions = new Float32Array(posArr);
  const normals = new Float32Array(normArr);
  // patchIds is per-vertex (3 entries per triangle), matching meshLoader convention
  const patchIds = new Int32Array(nTriangles * 3).fill(0);

  return {
    positions,
    normals,
    patchIds,
    patchNames: [stripExtension(filename)],
    nCells: 0,
    nFaces: nTriangles,
    nPoints: nTriangles * 3,
    bounds: { min, max },
  };
}
