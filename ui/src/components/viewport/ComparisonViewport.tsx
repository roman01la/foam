import { Canvas } from '@react-three/fiber';
import { OrbitControls, GizmoHelper, GizmoViewport, Grid } from '@react-three/drei';
import { useStore } from '../../store/useStore';
import { ComparisonMeshSurface } from './ComparisonMeshSurface';
import { ComparisonColorBar } from './ComparisonColorBar';

export function ComparisonViewport() {
  const comparison = useStore((s) => s.comparison);
  if (!comparison.enabled) return null;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex' }}>
      {/* Left viewport */}
      <div style={{ flex: 1, position: 'relative', borderRight: '1px solid #2a2a4a' }}>
        <div
          style={{
            position: 'absolute',
            top: 6,
            left: 10,
            color: '#00d4ff',
            fontSize: 11,
            zIndex: 10,
            fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
            textShadow: '0 1px 3px rgba(0,0,0,0.8)',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          Left
        </div>
        <Canvas
          camera={{ position: [3, 2, 3], fov: 50, near: 0.01, far: 1000 }}
          style={{ background: '#1a1a2e' }}
          gl={{ antialias: true }}
        >
          <ambientLight intensity={0.4} />
          <directionalLight position={[5, 8, 5]} intensity={0.7} />
          <OrbitControls makeDefault />
          <GizmoHelper alignment="bottom-right" margin={[50, 50]}>
            <GizmoViewport
              axisColors={['#e74c3c', '#2ecc71', '#3498db']}
              labelColor="white"
            />
          </GizmoHelper>
          <Grid
            infiniteGrid
            cellSize={0.5}
            cellThickness={0.5}
            sectionSize={5}
            sectionThickness={1}
            sectionColor="#4a4a6a"
            cellColor="#2a2a4a"
            fadeDistance={30}
            fadeStrength={1}
          />
          <ComparisonMeshSurface side="left" />
        </Canvas>
        <ComparisonColorBar side="left" />
      </div>

      {/* Right viewport */}
      <div style={{ flex: 1, position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            top: 6,
            left: 10,
            color: '#00d4ff',
            fontSize: 11,
            zIndex: 10,
            fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
            textShadow: '0 1px 3px rgba(0,0,0,0.8)',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          Right
        </div>
        <Canvas
          camera={{ position: [3, 2, 3], fov: 50, near: 0.01, far: 1000 }}
          style={{ background: '#1a1a2e' }}
          gl={{ antialias: true }}
        >
          <ambientLight intensity={0.4} />
          <directionalLight position={[5, 8, 5]} intensity={0.7} />
          <OrbitControls makeDefault />
          <GizmoHelper alignment="bottom-right" margin={[50, 50]}>
            <GizmoViewport
              axisColors={['#e74c3c', '#2ecc71', '#3498db']}
              labelColor="white"
            />
          </GizmoHelper>
          <Grid
            infiniteGrid
            cellSize={0.5}
            cellThickness={0.5}
            sectionSize={5}
            sectionThickness={1}
            sectionColor="#4a4a6a"
            cellColor="#2a2a4a"
            fadeDistance={30}
            fadeStrength={1}
          />
          <ComparisonMeshSurface side="right" />
        </Canvas>
        <ComparisonColorBar side="right" />
      </div>
    </div>
  );
}
