import { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { getColorMapColors } from './colorMaps';

const MAX_INSTANCES = 5000;

// Build a merged arrow geometry (shaft + head) pointing along +Y
function createArrowGeometry(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6, 1);
  shaft.translate(0, 0.35, 0);
  const head = new THREE.ConeGeometry(0.06, 0.3, 6);
  head.translate(0, 0.85, 0);

  const merged = new THREE.BufferGeometry();
  const shaftPos = shaft.getAttribute('position') as THREE.BufferAttribute;
  const headPos = head.getAttribute('position') as THREE.BufferAttribute;
  const shaftNorm = shaft.getAttribute('normal') as THREE.BufferAttribute;
  const headNorm = head.getAttribute('normal') as THREE.BufferAttribute;
  const shaftIdx = shaft.getIndex()!;
  const headIdx = head.getIndex()!;

  const totalVerts = shaftPos.count + headPos.count;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);

  positions.set(new Float32Array(shaftPos.array), 0);
  positions.set(new Float32Array(headPos.array), shaftPos.count * 3);
  normals.set(new Float32Array(shaftNorm.array), 0);
  normals.set(new Float32Array(headNorm.array), shaftNorm.count * 3);

  const shaftIndices = new Uint16Array(shaftIdx.array);
  const headIndices = new Uint16Array(headIdx.count);
  for (let i = 0; i < headIdx.count; i++) {
    headIndices[i] = (headIdx.array as Uint16Array | Uint32Array)[i] + shaftPos.count;
  }

  const indices = new Uint16Array(shaftIndices.length + headIndices.length);
  indices.set(shaftIndices, 0);
  indices.set(headIndices, shaftIndices.length);

  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));

  shaft.dispose();
  head.dispose();

  return merged;
}

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _matrix = new THREE.Matrix4();
const _color = new THREE.Color();

export function ArrowGlyphs() {
  const mesh = useStore((s) => s.mesh);
  const vectorFields = useStore((s) => s.vectorFields);
  const activeField = useStore((s) => s.activeField);
  const arrowGlyphs = useStore((s) => s.arrowGlyphs);
  const fieldRange = useStore((s) => s.fieldRange);
  const colorMap = useStore((s) => s.colorMap);

  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const arrowGeo = useMemo(() => createArrowGeometry(), []);

  // Compute instance data: matrices + colors
  const instanceData = useMemo(() => {
    if (!arrowGlyphs.enabled || !mesh || !activeField) return null;

    const vf = vectorFields[activeField];
    if (!vf) return null;

    const positions = mesh.positions;
    const nTris = positions.length / 9;
    if (nTris === 0) return null;

    // Determine stride to subsample triangles
    const desiredCount = Math.min(MAX_INSTANCES, Math.max(1, Math.floor(nTris * arrowGlyphs.density)));
    const stride = Math.max(1, Math.floor(nTris / desiredCount));
    const count = Math.min(desiredCount, Math.ceil(nTris / stride));

    const matrices = new Float32Array(count * 16);
    const colors = new Float32Array(count * 3);

    // Get color map LUT
    const cmData = getColorMapColors(colorMap);
    const rangeMin = fieldRange[0];
    const rangeSpan = fieldRange[1] - fieldRange[0] || 1;

    // Compute a reference scale: use mesh bounding box diagonal / 50
    const bMin = mesh.bounds.min;
    const bMax = mesh.bounds.max;
    const diag = Math.sqrt(
      (bMax[0] - bMin[0]) ** 2 + (bMax[1] - bMin[1]) ** 2 + (bMax[2] - bMin[2]) ** 2
    );
    const baseScale = (diag / 50) * arrowGlyphs.scale;

    // Max magnitude for normalizing arrow length
    const maxMag = vf.max || 1;

    let idx = 0;
    for (let t = 0; t < nTris && idx < count; t += stride) {
      const base9 = t * 9;
      const base3 = t * 3;

      // Triangle centroid
      const cx = (positions[base9] + positions[base9 + 3] + positions[base9 + 6]) / 3;
      const cy = (positions[base9 + 1] + positions[base9 + 4] + positions[base9 + 7]) / 3;
      const cz = (positions[base9 + 2] + positions[base9 + 5] + positions[base9 + 8]) / 3;

      // Average vector at triangle vertices
      const vx = (vf.valuesX[base3] + vf.valuesX[base3 + 1] + vf.valuesX[base3 + 2]) / 3;
      const vy = (vf.valuesY[base3] + vf.valuesY[base3 + 1] + vf.valuesY[base3 + 2]) / 3;
      const vz = (vf.valuesZ[base3] + vf.valuesZ[base3 + 1] + vf.valuesZ[base3 + 2]) / 3;
      const mag = Math.sqrt(vx * vx + vy * vy + vz * vz);

      if (mag < 1e-30) {
        // Zero vector: make invisible
        _matrix.makeScale(0, 0, 0);
      } else {
        // Direction
        _dir.set(vx / mag, vy / mag, vz / mag);
        _quat.setFromUnitVectors(_up, _dir);

        // Scale proportional to magnitude
        const s = baseScale * (mag / maxMag);
        _pos.set(cx, cy, cz);
        _scale.set(s, s, s);
        _matrix.compose(_pos, _quat, _scale);
      }

      _matrix.toArray(matrices, idx * 16);

      // Color by magnitude
      const t01 = Math.max(0, Math.min(1, (mag - rangeMin) / rangeSpan));
      const ci = Math.round(t01 * 255) * 4;
      colors[idx * 3] = cmData[ci] / 255;
      colors[idx * 3 + 1] = cmData[ci + 1] / 255;
      colors[idx * 3 + 2] = cmData[ci + 2] / 255;

      idx++;
    }

    return { matrices, colors, count: idx };
  }, [mesh, vectorFields, activeField, arrowGlyphs, fieldRange, colorMap]);

  // Apply matrices and colors to the instanced mesh
  useEffect(() => {
    const im = instancedRef.current;
    if (!im || !instanceData) return;

    im.count = instanceData.count;

    for (let i = 0; i < instanceData.count; i++) {
      _matrix.fromArray(instanceData.matrices, i * 16);
      im.setMatrixAt(i, _matrix);
      _color.setRGB(
        instanceData.colors[i * 3],
        instanceData.colors[i * 3 + 1],
        instanceData.colors[i * 3 + 2],
      );
      im.setColorAt(i, _color);
    }

    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [instanceData]);

  if (!arrowGlyphs.enabled || !instanceData || instanceData.count === 0) return null;

  return (
    <instancedMesh
      ref={instancedRef}
      args={[arrowGeo, undefined, instanceData.count]}
      frustumCulled={false}
    >
      <meshStandardMaterial
        vertexColors
        roughness={0.6}
        metalness={0.1}
      />
    </instancedMesh>
  );
}
