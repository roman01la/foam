import { useState, useEffect, useRef, useCallback, type CSSProperties } from 'react';
import { Play, Square, Maximize, Camera, FolderOpen, Download, Wand2, Box, Columns } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { openFilePicker, openSTLPicker } from '../FileImport';
import type { RenderMode, ColorMap } from '../../store/types';
import { exportCSV, exportVTK, exportJSON, exportResiduals, exportHighResScreenshot } from '../../lib/exporters';

const colors = {
  bg: '#16213e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
  success: '#00ff88',
  error: '#ff4444',
  bgInput: '#1a1a2e',
};

const s = {
  bar: {
    height: 40,
    minHeight: 40,
    background: colors.bg,
    borderBottom: `1px solid ${colors.border}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 12px',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 12,
    color: colors.text,
    userSelect: 'none',
    gap: 12,
  } as CSSProperties,
  left: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  } as CSSProperties,
  title: {
    fontSize: 14,
    fontWeight: 700,
    color: colors.accent,
    letterSpacing: '0.04em',
  } as CSSProperties,
  center: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'center',
  } as CSSProperties,
  right: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  } as CSSProperties,
  select: {
    background: colors.bgInput,
    color: colors.text,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    padding: '3px 6px',
    fontSize: 11,
    fontFamily: 'inherit',
    outline: 'none',
    cursor: 'pointer',
  } as CSSProperties,
  modeBtn: (active: boolean) =>
    ({
      padding: '4px 8px',
      fontSize: 10,
      cursor: 'pointer',
      borderRadius: 3,
      border: `1px solid ${active ? colors.accent : colors.border}`,
      background: active ? colors.accent + '22' : 'transparent',
      color: active ? colors.accent : colors.textMuted,
      fontFamily: 'inherit',
      transition: 'all 0.15s',
    }) as CSSProperties,
  iconBtn: (color?: string) =>
    ({
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 28,
      height: 28,
      borderRadius: 4,
      border: `1px solid ${colors.border}`,
      background: 'transparent',
      color: color ?? colors.text,
      cursor: 'pointer',
      transition: 'background 0.15s',
    }) as CSSProperties,
  separator: {
    width: 1,
    height: 20,
    background: colors.border,
    margin: '0 4px',
  } as CSSProperties,
  dropdownWrap: {
    position: 'relative',
  } as CSSProperties,
  dropdownMenu: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: 4,
    background: colors.bg,
    border: `1px solid ${colors.border}`,
    borderRadius: 4,
    padding: '4px 0',
    minWidth: 200,
    zIndex: 1000,
    boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
  } as CSSProperties,
  dropdownItem: (disabled: boolean, hovered: boolean) =>
    ({
      padding: '6px 12px',
      fontSize: 11,
      cursor: disabled ? 'default' : 'pointer',
      color: disabled ? colors.textMuted + '66' : colors.text,
      background: hovered && !disabled ? colors.accent + '22' : 'transparent',
      border: 'none',
      width: '100%',
      textAlign: 'left' as const,
      fontFamily: 'inherit',
      display: 'block',
    }) as CSSProperties,
  dropdownSep: {
    height: 1,
    background: colors.border,
    margin: '4px 0',
  } as CSSProperties,
};

const renderModes: { key: RenderMode; label: string }[] = [
  { key: 'surface', label: 'Surface' },
  { key: 'wireframe', label: 'Wireframe' },
  { key: 'surfaceEdges', label: 'Surface+Edges' },
];

const colorMaps: ColorMap[] = ['jet', 'viridis', 'coolwarm', 'grayscale', 'plasma'];

export function Toolbar() {
  const renderMode = useStore((st) => st.renderMode);
  const setRenderMode = useStore((st) => st.setRenderMode);
  const activeField = useStore((st) => st.activeField);
  const setActiveField = useStore((st) => st.setActiveField);
  const fields = useStore((st) => st.fields);
  const colorMap = useStore((st) => st.colorMap);
  const setColorMap = useStore((st) => st.setColorMap);
  const solverState = useStore((st) => st.solverState);
  const setSolverState = useStore((st) => st.setSolverState);
  const captureScreenshot = useStore((st) => st.captureScreenshot);
  const setWizardOpen = useStore((st) => st.setWizardOpen);
  const mesh = useStore((st) => st.mesh);
  const boundaryConditions = useStore((st) => st.boundaryConditions);
  const solverSettings = useStore((st) => st.solverSettings);
  const residuals = useStore((st) => st.residuals);

  const comparisonEnabled = useStore((st) => st.comparison.enabled);
  const setComparisonEnabled = useStore((st) => st.setComparisonEnabled);

  const fieldNames = Object.keys(fields);
  const isRunning = solverState === 'running';

  const [exportOpen, setExportOpen] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [exportOpen]);

  const handleExport = useCallback((action: () => void) => {
    action();
    setExportOpen(false);
  }, []);

  const noMesh = mesh == null;

  return (
    <div style={s.bar}>
      {/* Left: title + load */}
      <div style={s.left}>
        <span style={s.title}>OpenFOAM</span>
        <div style={s.separator} />
        <button
          style={s.iconBtn()}
          title="Load Case"
          onClick={openFilePicker}
        >
          <FolderOpen size={14} />
        </button>
        <button style={s.iconBtn()} title="Import STL" onClick={openSTLPicker}>
          <Box size={14} />
        </button>
        <button style={s.iconBtn()} title="New Case Wizard" onClick={() => setWizardOpen(true)}>
          <Wand2 size={14} />
        </button>
      </div>

      {/* Center: controls */}
      <div style={s.center}>
        {renderModes.map((rm) => (
          <button
            key={rm.key}
            style={s.modeBtn(renderMode === rm.key)}
            onClick={() => setRenderMode(rm.key)}
          >
            {rm.label}
          </button>
        ))}

        <div style={s.separator} />

        <select
          style={s.select}
          value={activeField ?? ''}
          onChange={(e) => setActiveField(e.target.value || null)}
        >
          <option value="">No Field</option>
          {fieldNames.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>

        <select
          style={s.select}
          value={colorMap}
          onChange={(e) => setColorMap(e.target.value as ColorMap)}
        >
          {colorMaps.map((cm) => (
            <option key={cm} value={cm}>{cm}</option>
          ))}
        </select>
      </div>

      {/* Right: actions */}
      <div style={s.right}>
        <button
          style={s.iconBtn(comparisonEnabled ? colors.accent : undefined)}
          title={comparisonEnabled ? 'Exit comparison' : 'Compare fields'}
          onClick={() => setComparisonEnabled(!comparisonEnabled)}
        >
          <Columns size={14} />
        </button>
        <div style={s.separator} />
        <button
          style={s.iconBtn(isRunning ? colors.error : colors.success)}
          title={isRunning ? 'Stop solver' : 'Run solver'}
          onClick={() => setSolverState(isRunning ? 'idle' : 'running')}
        >
          {isRunning ? <Square size={14} /> : <Play size={14} />}
        </button>
        <button style={s.iconBtn()} title="Fit view">
          <Maximize size={14} />
        </button>
        <button
          style={s.iconBtn()}
          title="Screenshot (S)"
          onClick={() => captureScreenshot?.()}
        >
          <Camera size={14} />
        </button>
        <div ref={exportRef} style={s.dropdownWrap}>
          <button
            style={s.iconBtn()}
            title="Export"
            onClick={() => setExportOpen((v) => !v)}
          >
            <Download size={14} />
          </button>
          {exportOpen && (
            <div style={s.dropdownMenu}>
              <button
                style={s.dropdownItem(noMesh, hoveredItem === 'csv')}
                onMouseEnter={() => setHoveredItem('csv')}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => !noMesh && mesh && handleExport(() => exportCSV(mesh, fields, activeField))}
              >
                Export CSV
              </button>
              <button
                style={s.dropdownItem(noMesh, hoveredItem === 'vtk')}
                onMouseEnter={() => setHoveredItem('vtk')}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => !noMesh && mesh && handleExport(() => exportVTK(mesh, fields, activeField))}
              >
                Export VTK (ParaView)
              </button>
              <button
                style={s.dropdownItem(noMesh, hoveredItem === 'json')}
                onMouseEnter={() => setHoveredItem('json')}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => !noMesh && mesh && handleExport(() => exportJSON(mesh, fields, boundaryConditions, solverSettings))}
              >
                Export JSON
              </button>
              <button
                style={s.dropdownItem(residuals.length === 0, hoveredItem === 'residuals')}
                onMouseEnter={() => setHoveredItem('residuals')}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => residuals.length > 0 && handleExport(() => exportResiduals(residuals))}
              >
                Export Residuals CSV
              </button>
              <div style={s.dropdownSep} />
              <button
                style={s.dropdownItem(false, hoveredItem === 'hires')}
                onMouseEnter={() => setHoveredItem('hires')}
                onMouseLeave={() => setHoveredItem(null)}
                onClick={() => handleExport(exportHighResScreenshot)}
              >
                High-Res Screenshot (2x)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
