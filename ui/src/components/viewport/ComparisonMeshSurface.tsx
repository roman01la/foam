import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { generateColorMapTexture } from './colorMaps';

const vertexShader = /* glsl */ `
  attribute float scalar;
  varying float vScalar;
  varying vec3 vNormal;

  void main() {
    vScalar = scalar;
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

  void main() {
    vec3 lightDir = normalize(vec3(0.5, 1.0, 0.8));
    float diff = max(dot(vNormal, lightDir), 0.0) * 0.6 + 0.4;

    vec3 color;
    if (hasField) {
      float range = uMax - uMin;
      float t = range > 0.0 ? clamp((vScalar - uMin) / range, 0.0, 1.0) : 0.5;
      color = texture2D(colorMapTex, vec2(t, 0.5)).rgb;
    } else {
      color = vec3(0.6, 0.6, 0.7);
    }

    gl_FragColor = vec4(color * diff, 1.0);
  }
`;

export function ComparisonMeshSurface({ side }: { side: 'left' | 'right' }) {
  const mesh = useStore((s) => s.mesh);
  const fields = useStore((s) => s.fields);
  const config = useStore((s) => s.comparison[side]);

  const geometryRef = useRef<THREE.BufferGeometry>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const wireframeMaterialRef = useRef<THREE.MeshBasicMaterial>(null);

  // Generate color map texture
  const colorMapTexture = useMemo(() => {
    return generateColorMapTexture(config.colorMap);
  }, [config.colorMap]);

  useEffect(() => {
    return () => { colorMapTexture.dispose(); };
  }, [colorMapTexture]);

  // Build / update geometry when mesh or field data changes
  useEffect(() => {
    const geo = geometryRef.current;
    if (!geo || !mesh) return;

    geo.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));

    const fieldData = config.activeField ? fields[config.activeField] : null;
    if (fieldData) {
      geo.setAttribute('scalar', new THREE.BufferAttribute(fieldData.values, 1));
    } else {
      geo.deleteAttribute('scalar');
    }

    geo.computeBoundingSphere();
  }, [mesh, fields, config.activeField]);

  // Update shader uniforms
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;

    mat.uniforms.colorMapTex.value = colorMapTexture;
    mat.uniforms.uMin.value = config.fieldRange[0];
    mat.uniforms.uMax.value = config.fieldRange[1];
    mat.uniforms.hasField.value = config.activeField != null && fields[config.activeField] != null;
    mat.needsUpdate = true;
  }, [colorMapTexture, config.fieldRange, config.activeField, fields]);

  // Stable uniforms object
  const uniforms = useMemo(() => ({
    colorMapTex: { value: null as THREE.Texture | null },
    uMin: { value: 0 },
    uMax: { value: 1 },
    hasField: { value: false },
  }), []);

  if (!mesh) return null;

  const isWireframe = config.renderMode === 'wireframe';
  const showSurfaceEdges = config.renderMode === 'surfaceEdges';

  return (
    <group>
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

      {(isWireframe || showSurfaceEdges) && (
        <mesh>
          <bufferGeometry>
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
