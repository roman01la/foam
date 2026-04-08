import type { CSSProperties, ReactNode } from 'react';
import { Box, Layers, Frame, Play, BarChart3, ChevronRight, ChevronDown } from 'lucide-react';
import { useStore } from '../../store/useStore';
import type { NavSection } from '../../store/types';

const colors = {
  bg: '#16213e',
  bgHover: '#1a2a50',
  bgActive: '#1e3460',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
};

const styles = {
  container: {
    width: 200,
    minWidth: 200,
    height: '100%',
    background: colors.bg,
    borderRight: `1px solid ${colors.border}`,
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 12,
    color: colors.text,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    userSelect: 'none',
  } as CSSProperties,
  header: {
    padding: '8px 12px',
    fontSize: 10,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    color: colors.textMuted,
    borderBottom: `1px solid ${colors.border}`,
  } as CSSProperties,
  tree: {
    flex: 1,
    overflowY: 'auto',
    padding: '4px 0',
  } as CSSProperties,
  sectionRow: (active: boolean) =>
    ({
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      padding: '6px 10px',
      cursor: 'pointer',
      background: active ? colors.bgActive : 'transparent',
      color: active ? colors.accent : colors.text,
      borderLeft: active ? `2px solid ${colors.accent}` : '2px solid transparent',
      transition: 'background 0.1s, color 0.1s',
    }) as CSSProperties,
  childItem: (active: boolean) =>
    ({
      display: 'flex',
      alignItems: 'center',
      gap: 4,
      padding: '3px 10px 3px 34px',
      cursor: 'pointer',
      fontSize: 11,
      color: active ? colors.accent : colors.textMuted,
      background: active ? colors.bgActive : 'transparent',
      transition: 'background 0.1s, color 0.1s',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    }) as CSSProperties,
  stat: {
    padding: '2px 10px 2px 34px',
    fontSize: 10,
    color: colors.textMuted,
    whiteSpace: 'nowrap',
  } as CSSProperties,
};

interface SectionDef {
  key: NavSection;
  label: string;
  icon: ReactNode;
}

const sections: SectionDef[] = [
  { key: 'mesh', label: 'Mesh', icon: <Box size={14} /> },
  { key: 'fields', label: 'Fields', icon: <Layers size={14} /> },
  { key: 'boundaryConditions', label: 'Boundary Conditions', icon: <Frame size={14} /> },
  { key: 'solver', label: 'Solver', icon: <Play size={14} /> },
  { key: 'results', label: 'Results', icon: <BarChart3 size={14} /> },
];

function formatNumber(n: number): string {
  return n.toLocaleString();
}

export function NavTree() {
  const activeSection = useStore((s) => s.activeSection);
  const setActiveSection = useStore((s) => s.setActiveSection);
  const mesh = useStore((s) => s.mesh);
  const fields = useStore((s) => s.fields);
  const activeField = useStore((s) => s.activeField);
  const setActiveField = useStore((s) => s.setActiveField);
  const boundaryConditions = useStore((s) => s.boundaryConditions);
  const selectedPatch = useStore((s) => s.selectedPatch);
  const setSelectedPatch = useStore((s) => s.setSelectedPatch);
  const timeSteps = useStore((s) => s.timeSteps);
  const currentTime = useStore((s) => s.currentTime);
  const setCurrentTime = useStore((s) => s.setCurrentTime);

  const fieldNames = Object.keys(fields);

  return (
    <div style={styles.container}>
      <div style={styles.header}>Project Tree</div>
      <div style={styles.tree}>
        {sections.map((sec) => {
          const isActive = activeSection === sec.key;
          return (
            <div key={sec.key}>
              <div
                style={styles.sectionRow(isActive)}
                onClick={() => setActiveSection(sec.key)}
                onMouseEnter={(e) => {
                  if (!isActive) e.currentTarget.style.background = colors.bgHover;
                }}
                onMouseLeave={(e) => {
                  if (!isActive) e.currentTarget.style.background = 'transparent';
                }}
              >
                {isActive ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                {sec.icon}
                <span>{sec.label}</span>
              </div>

              {/* Mesh children */}
              {isActive && sec.key === 'mesh' && mesh && (
                <div>
                  <div style={styles.stat}>Cells: {formatNumber(mesh.nCells)}</div>
                  <div style={styles.stat}>Faces: {formatNumber(mesh.nFaces)}</div>
                  <div style={styles.stat}>Points: {formatNumber(mesh.nPoints)}</div>
                </div>
              )}

              {/* Fields children */}
              {isActive && sec.key === 'fields' && fieldNames.length > 0 && (
                <div>
                  {fieldNames.map((name) => (
                    <div
                      key={name}
                      style={styles.childItem(activeField === name)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveField(name);
                      }}
                    >
                      {name}
                    </div>
                  ))}
                </div>
              )}

              {/* Boundary Conditions children */}
              {isActive && sec.key === 'boundaryConditions' && boundaryConditions.length > 0 && (
                <div>
                  {boundaryConditions.map((bc) => (
                    <div
                      key={bc.patchName}
                      style={styles.childItem(selectedPatch === bc.patchName)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPatch(
                          selectedPatch === bc.patchName ? null : bc.patchName,
                        );
                      }}
                    >
                      {bc.patchName}
                    </div>
                  ))}
                </div>
              )}

              {/* Results children */}
              {isActive && sec.key === 'results' && timeSteps.length > 0 && (
                <div>
                  {timeSteps.map((ts) => (
                    <div
                      key={ts.label}
                      style={styles.childItem(currentTime === ts.label)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentTime(ts.label);
                      }}
                    >
                      t = {ts.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
