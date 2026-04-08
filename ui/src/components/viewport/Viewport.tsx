import { Canvas } from '@react-three/fiber';
import { OrbitControls, GizmoHelper, GizmoViewport, Grid } from '@react-three/drei';
import { MeshSurface } from './MeshSurface';
import { ColorBar } from './ColorBar';
import { CutPlane } from './CutPlane';
import { PointProbe } from './PointProbe';
import { IsoSurface } from './IsoSurface';
import { Streamlines } from './Streamlines';
import { ArrowGlyphs } from './ArrowGlyphs';
import { ScreenshotCapture } from '../../lib/screenshot';

export function Viewport() {
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <Canvas
        camera={{ position: [3, 2, 3], fov: 50, near: 0.01, far: 1000 }}
        style={{ background: '#1a1a2e' }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
      >
        {/* Lighting */}
        <ambientLight intensity={0.4} />
        <directionalLight position={[5, 8, 5]} intensity={0.7} />

        {/* Controls */}
        <OrbitControls makeDefault />

        {/* Axis gizmo in bottom-right corner */}
        <GizmoHelper alignment="bottom-right" margin={[60, 60]}>
          <GizmoViewport
            axisColors={['#e74c3c', '#2ecc71', '#3498db']}
            labelColor="white"
          />
        </GizmoHelper>

        {/* Ground grid */}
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

        {/* CFD mesh surface */}
        <MeshSurface />

        {/* Cut plane visualization */}
        <CutPlane />

        {/* Point probe (click-to-inspect) */}
        <PointProbe />

        {/* Iso-surface lines */}
        <IsoSurface />

        {/* Streamline visualization */}
        <Streamlines />

        {/* Arrow glyphs for vector fields */}
        <ArrowGlyphs />

        {/* Screenshot capture (registers function in store) */}
        <ScreenshotCapture />
      </Canvas>

      {/* HTML overlay for the color bar */}
      <ColorBar />
    </div>
  );
}
