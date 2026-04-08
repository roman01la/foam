import { useCallback, useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';

/**
 * PointProbe: click-to-inspect tool.
 * When probeEnabled is true, clicking on the mesh surface shows
 * the scalar value at the intersection point.
 */
export function PointProbe() {
  const probeEnabled = useStore((s) => s.probeEnabled);
  const probeData = useStore((s) => s.probeData);
  const setProbeData = useStore((s) => s.setProbeData);
  const fields = useStore((s) => s.fields);
  const activeField = useStore((s) => s.activeField);

  const { scene, camera, gl } = useThree();

  const handleClick = useCallback(
    (event: MouseEvent) => {
      if (!probeEnabled) return;

      const rect = gl.domElement.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, camera);

      // Collect all mesh objects from the scene
      const meshObjects: THREE.Mesh[] = [];
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          meshObjects.push(obj as THREE.Mesh);
        }
      });

      const intersects = raycaster.intersectObjects(meshObjects, false);
      if (intersects.length === 0) return;

      const hit = intersects[0];
      const point = hit.point;

      // Try to read scalar value from the intersected geometry
      let value = 0;
      const geo = (hit.object as THREE.Mesh).geometry;
      const scalarAttr = geo?.getAttribute('scalar') as THREE.BufferAttribute | null;

      if (scalarAttr && hit.face) {
        // Average the scalar values at the three face vertices
        const a = scalarAttr.getX(hit.face.a);
        const b = scalarAttr.getX(hit.face.b);
        const c = scalarAttr.getX(hit.face.c);
        value = (a + b + c) / 3;
      } else if (activeField && fields[activeField]) {
        // Fallback: use the midpoint of the field range
        const fd = fields[activeField];
        value = (fd.min + fd.max) / 2;
      }

      setProbeData({
        position: [point.x, point.y, point.z],
        value,
      });
    },
    [probeEnabled, camera, scene, gl, fields, activeField, setProbeData],
  );

  // Attach click listener to the canvas
  useEffect(() => {
    const el = gl.domElement;
    if (probeEnabled) {
      el.addEventListener('click', handleClick);
    }
    return () => {
      el.removeEventListener('click', handleClick);
    };
  }, [probeEnabled, gl, handleClick]);

  if (!probeData) return null;

  const [px, py, pz] = probeData.position;

  return (
    <group>
      {/* Marker sphere at intersection */}
      <mesh position={[px, py, pz]}>
        <sphereGeometry args={[0.02, 16, 16]} />
        <meshBasicMaterial color="#ff4444" />
      </mesh>

      {/* Label */}
      <Html
        position={[px, py, pz]}
        style={{
          pointerEvents: 'none',
          userSelect: 'none',
          transform: 'translate(12px, -50%)',
        }}
      >
        <div
          style={{
            background: 'rgba(0,0,0,0.85)',
            color: '#e0e0e0',
            padding: '4px 8px',
            borderRadius: 4,
            fontSize: 11,
            fontFamily: "'JetBrains Mono', monospace",
            whiteSpace: 'nowrap',
            border: '1px solid rgba(255,255,255,0.15)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
          }}
        >
          <div style={{ color: '#00d4ff', marginBottom: 2 }}>Probe</div>
          <div>x: {px.toFixed(4)}</div>
          <div>y: {py.toFixed(4)}</div>
          <div>z: {pz.toFixed(4)}</div>
          <div style={{ marginTop: 2, color: '#00ff88' }}>
            val: {probeData.value.toPrecision(5)}
          </div>
        </div>
      </Html>
    </group>
  );
}
