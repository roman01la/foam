import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { generateColorMapTexture } from './colorMaps';

const cutPlaneVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const cutPlaneFragmentShader = /* glsl */ `
  uniform sampler2D colorMapTex;
  uniform float uMin;
  uniform float uMax;
  uniform bool hasField;
  uniform vec3 uDefaultColor;
  uniform int uAxis; // 0=x, 1=y, 2=z
  uniform float uBoundsMin;
  uniform float uBoundsMax;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vec3 lightDir = normalize(vec3(0.5, 1.0, 0.8));
    float diff = max(dot(vNormal, lightDir), 0.0) * 0.5 + 0.5;

    vec3 color;
    if (hasField) {
      // Use position along a secondary axis to create gradient coloring on the plane
      float range = uBoundsMax - uBoundsMin;
      float coord;
      if (uAxis == 0) {
        coord = vWorldPos.y; // For X-cut, color by Y
      } else if (uAxis == 1) {
        coord = vWorldPos.x; // For Y-cut, color by X
      } else {
        coord = vWorldPos.x; // For Z-cut, color by X
      }
      // Map field range onto the coordinate range for visualization
      float t = range > 0.0 ? clamp((coord - uBoundsMin) / range, 0.0, 1.0) : 0.5;
      // Remap t through the field min/max range
      float fieldRange = uMax - uMin;
      float fieldVal = uMin + t * fieldRange;
      float ft = fieldRange > 0.0 ? clamp((fieldVal - uMin) / fieldRange, 0.0, 1.0) : 0.5;
      color = texture2D(colorMapTex, vec2(ft, 0.5)).rgb;
    } else {
      color = uDefaultColor;
    }

    gl_FragColor = vec4(color * diff, 0.9);
  }
`;

export function CutPlane() {
  const cutPlane = useStore((s) => s.cutPlane);
  const mesh = useStore((s) => s.mesh);
  const fields = useStore((s) => s.fields);
  const activeField = useStore((s) => s.activeField);
  const colorMap = useStore((s) => s.colorMap);
  const fieldRange = useStore((s) => s.fieldRange);

  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const colorMapTexture = useMemo(() => {
    return generateColorMapTexture(colorMap);
  }, [colorMap]);

  useEffect(() => {
    return () => { colorMapTexture.dispose(); };
  }, [colorMapTexture]);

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

  const uniforms = useMemo(() => ({
    colorMapTex: { value: null as THREE.Texture | null },
    uMin: { value: 0 },
    uMax: { value: 1 },
    hasField: { value: false },
    uDefaultColor: { value: new THREE.Color(0.4, 0.7, 1.0) },
    uAxis: { value: 0 },
    uBoundsMin: { value: 0 },
    uBoundsMax: { value: 1 },
  }), []);

  if (!cutPlane || !cutPlane.enabled || !mesh) return null;

  const { bounds } = mesh;
  const sizeX = bounds.max[0] - bounds.min[0];
  const sizeY = bounds.max[1] - bounds.min[1];
  const sizeZ = bounds.max[2] - bounds.min[2];
  const centerX = (bounds.min[0] + bounds.max[0]) / 2;
  const centerY = (bounds.min[1] + bounds.max[1]) / 2;
  const centerZ = (bounds.min[2] + bounds.max[2]) / 2;

  // Determine plane size, position, rotation, and secondary axis bounds based on cut axis
  let planeWidth: number;
  let planeHeight: number;
  let position: [number, number, number];
  let rotation: [number, number, number];
  let axisIndex: number;
  let boundsMin: number;
  let boundsMax: number;

  const padding = 1.1; // Slight oversize so plane extends past mesh edges

  switch (cutPlane.axis) {
    case 'x':
      planeWidth = sizeZ * padding;
      planeHeight = sizeY * padding;
      position = [cutPlane.position, centerY, centerZ];
      rotation = [0, Math.PI / 2, 0];
      axisIndex = 0;
      boundsMin = bounds.min[1];
      boundsMax = bounds.max[1];
      break;
    case 'y':
      planeWidth = sizeX * padding;
      planeHeight = sizeZ * padding;
      position = [centerX, cutPlane.position, centerZ];
      rotation = [Math.PI / 2, 0, 0];
      axisIndex = 1;
      boundsMin = bounds.min[0];
      boundsMax = bounds.max[0];
      break;
    case 'z':
    default:
      planeWidth = sizeX * padding;
      planeHeight = sizeY * padding;
      position = [centerX, centerY, cutPlane.position];
      rotation = [0, 0, 0];
      axisIndex = 2;
      boundsMin = bounds.min[0];
      boundsMax = bounds.max[0];
      break;
  }

  // Update axis-dependent uniforms
  uniforms.uAxis.value = axisIndex;
  uniforms.uBoundsMin.value = boundsMin;
  uniforms.uBoundsMax.value = boundsMax;

  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[planeWidth, planeHeight, 1, 1]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={cutPlaneVertexShader}
        fragmentShader={cutPlaneFragmentShader}
        uniforms={uniforms}
        side={THREE.DoubleSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
