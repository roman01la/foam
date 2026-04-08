import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { generateColorMapTexture } from './colorMaps';

const vertexShader = /* glsl */ `
  attribute float scalar;
  attribute vec3 color;
  varying float vScalar;
  varying vec3 vNormal;
  varying vec3 vColor;

  void main() {
    vScalar = scalar;
    vColor = color;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D colorMapTex;
  uniform float uMin;
  uniform float uMax;
  uniform bool hasField;
  varying float vScalar;
  varying vec3 vNormal;
  varying vec3 vColor;

  void main() {
    vec3 lightDir = normalize(vec3(0.5, 1.0, 0.8));
    float diff = max(dot(vNormal, lightDir), 0.0) * 0.6 + 0.4;

    vec3 color;
    if (hasField) {
      float range = uMax - uMin;
      float t = range > 0.0 ? clamp((vScalar - uMin) / range, 0.0, 1.0) : 0.5;
      color = texture2D(colorMapTex, vec2(t, 0.5)).rgb;
    } else {
      color = vColor;
    }

    gl_FragColor = vec4(color * diff, 1.0);
  }
`;

export function MeshSurface() {
  const mesh = useStore((s) => s.mesh);
  const fields = useStore((s) => s.fields);
  const activeField = useStore((s) => s.activeField);
  const renderMode = useStore((s) => s.renderMode);
  const colorMap = useStore((s) => s.colorMap);
  const fieldRange = useStore((s) => s.fieldRange);
  const selectedPatch = useStore((s) => s.selectedPatch);

  const geometryRef = useRef<THREE.BufferGeometry>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const wireframeMaterialRef = useRef<THREE.MeshBasicMaterial>(null);

  // Generate color map texture (dispose old on change)
  const colorMapTexture = useMemo(() => {
    const tex = generateColorMapTexture(colorMap);
    return tex;
  }, [colorMap]);

  useEffect(() => {
    return () => { colorMapTexture.dispose(); };
  }, [colorMapTexture]);

  // Build / update geometry when mesh or field data changes
  useEffect(() => {
    const geo = geometryRef.current;
    if (!geo || !mesh) return;

    geo.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));

    const fieldData = activeField ? fields[activeField] : null;
    if (fieldData) {
      geo.setAttribute('scalar', new THREE.BufferAttribute(fieldData.values, 1));
    } else {
      geo.deleteAttribute('scalar');
    }

    geo.computeBoundingSphere();
  }, [mesh, fields, activeField]);

  // Update shader uniforms
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;

    mat.uniforms.colorMapTex.value = colorMapTexture;
    mat.uniforms.uMin.value = fieldRange[0];
    mat.uniforms.uMax.value = fieldRange[1];
    mat.uniforms.hasField.value = activeField != null && fields[activeField] != null;
    mat.needsUpdate = true;
  }, [colorMapTexture, fieldRange, activeField, fields]);

  // Per-patch highlighting via vertex color buffer
  useEffect(() => {
    const geo = geometryRef.current;
    if (!geo || !mesh) return;

    const nVerts = mesh.positions.length / 3;
    const vertColors = new Float32Array(nVerts * 3);
    const patchIndex = selectedPatch ? mesh.patchNames.indexOf(selectedPatch) : -1;

    // patchIds is per-vertex (3 identical entries per triangle from meshLoader)
    for (let i = 0; i < nVerts; i++) {
      const isSelected = patchIndex >= 0 && mesh.patchIds[i] === patchIndex;
      vertColors[i * 3] = isSelected ? 0.2 : 0.6;
      vertColors[i * 3 + 1] = isSelected ? 0.8 : 0.6;
      vertColors[i * 3 + 2] = isSelected ? 1.0 : 0.7;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(vertColors, 3));
  }, [mesh, selectedPatch]);

  // Stable uniforms object (created once, updated imperatively)
  const uniforms = useMemo(() => ({
    colorMapTex: { value: null as THREE.Texture | null },
    uMin: { value: 0 },
    uMax: { value: 1 },
    hasField: { value: false },
  }), []);

  if (!mesh) return null;

  const isWireframe = renderMode === 'wireframe';
  const showSurfaceEdges = renderMode === 'surfaceEdges';

  return (
    <group>
      {/* Solid surface (hidden in pure wireframe mode) */}
      {!isWireframe && (
        <mesh>
          <bufferGeometry ref={geometryRef} />
          <shaderMaterial
            ref={materialRef}
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            side={THREE.DoubleSide}
            uniforms={uniforms}
          />
        </mesh>
      )}

      {/* Wireframe overlay or standalone wireframe */}
      {(isWireframe || showSurfaceEdges) && (
        <mesh>
          <bufferGeometry>
            {/* Share the same attribute data */}
            <bufferAttribute
              attach="attributes-position"
              array={mesh.positions}
              count={mesh.positions.length / 3}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-normal"
              array={mesh.normals}
              count={mesh.normals.length / 3}
              itemSize={3}
            />
          </bufferGeometry>
          <meshBasicMaterial
            ref={wireframeMaterialRef}
            wireframe
            color={isWireframe ? '#4a9eff' : '#000000'}
            opacity={isWireframe ? 1.0 : 0.15}
            transparent={showSurfaceEdges}
            depthTest
          />
        </mesh>
      )}
    </group>
  );
}
