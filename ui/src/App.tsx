import { useEffect } from 'react';
import { Allotment } from 'allotment';
import 'allotment/dist/style.css';
import { Viewport } from './components/viewport/Viewport';
import { ComparisonViewport } from './components/viewport/ComparisonViewport';
import { NavTree } from './components/panels/NavTree';
import { PropertyPanel } from './components/panels/PropertyPanel';
import { ConsolePanel } from './components/panels/ConsolePanel';
import { Toolbar } from './components/toolbar/Toolbar';
import { StatusBar } from './components/toolbar/StatusBar';
import { TimeControls } from './components/panels/TimeControls';
import { FileImport } from './components/FileImport';
import { ToastContainer } from './components/Toast';
import { LoadingOverlay } from './components/LoadingOverlay';
import { CaseWizard } from './components/CaseWizard';
import { useKeyboardShortcuts } from './lib/shortcuts';
import { loadInlineDemo } from './lib/demoCase';
import { useSolverRunner } from './lib/solverRunner';
import { useStore } from './store/useStore';

export default function App() {
  const comparisonEnabled = useStore((st) => st.comparison.enabled);

  useEffect(() => {
    loadInlineDemo();
  }, []);

  useKeyboardShortcuts();
  useSolverRunner();

  return (
    <div style={styles.app}>
      <Toolbar />
      <div style={styles.main}>
        <Allotment>
          <Allotment.Pane preferredSize={200} minSize={150} maxSize={300}>
            <NavTree />
          </Allotment.Pane>
          <Allotment.Pane>
            <Allotment vertical>
              <Allotment.Pane>
                {comparisonEnabled ? <ComparisonViewport /> : <Viewport />}
              </Allotment.Pane>
              <Allotment.Pane preferredSize={200} minSize={100} maxSize={400}>
                <TimeControls />
                <ConsolePanel />
              </Allotment.Pane>
            </Allotment>
          </Allotment.Pane>
          <Allotment.Pane preferredSize={280} minSize={200} maxSize={400}>
            <PropertyPanel />
          </Allotment.Pane>
        </Allotment>
      </div>
      <StatusBar />
      <FileImport />
      <ToastContainer />
      <LoadingOverlay />
      <CaseWizard />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  app: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    width: '100vw',
    overflow: 'hidden',
    background: '#1a1a2e',
    color: '#e0e0e0',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 13,
  },
  main: {
    flex: 1,
    overflow: 'hidden',
  },
};
