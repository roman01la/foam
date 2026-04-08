import { useEffect, useCallback, type CSSProperties } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { useStore } from '../../store/useStore';

const colors = {
  bg: '#16213e',
  bgDark: '#1a1a2e',
  border: '#2a2a4a',
  text: '#e0e0e0',
  textMuted: '#8892a4',
  accent: '#00d4ff',
  success: '#00ff88',
};

const s = {
  container: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 12px',
    background: colors.bg,
    borderTop: `1px solid ${colors.border}`,
    height: 36,
    minHeight: 36,
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 11,
    color: colors.text,
    userSelect: 'none',
  } as CSSProperties,
  iconBtn: (active?: boolean) =>
    ({
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 26,
      height: 26,
      borderRadius: 4,
      border: `1px solid ${active ? colors.accent : colors.border}`,
      background: active ? colors.accent + '22' : 'transparent',
      color: active ? colors.accent : colors.text,
      cursor: 'pointer',
      transition: 'all 0.15s',
      flexShrink: 0,
    }) as CSSProperties,
  slider: {
    flex: 1,
    minWidth: 80,
    height: 4,
    accentColor: colors.accent,
    cursor: 'pointer',
  } as CSSProperties,
  label: {
    fontSize: 10,
    color: colors.textMuted,
    whiteSpace: 'nowrap',
    flexShrink: 0,
  } as CSSProperties,
  timeLabel: {
    fontSize: 11,
    color: colors.accent,
    fontWeight: 600,
    minWidth: 48,
    textAlign: 'center',
    flexShrink: 0,
  } as CSSProperties,
  speedSelect: {
    background: colors.bgDark,
    color: colors.text,
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    padding: '2px 4px',
    fontSize: 10,
    fontFamily: 'inherit',
    outline: 'none',
    cursor: 'pointer',
    flexShrink: 0,
  } as CSSProperties,
};

const SPEEDS = [0.5, 1, 2, 5, 10];

export function TimeControls() {
  const timeSteps = useStore((st) => st.timeSteps);
  const currentTime = useStore((st) => st.currentTime);
  const setCurrentTime = useStore((st) => st.setCurrentTime);
  const animating = useStore((st) => st.animating);
  const setAnimating = useStore((st) => st.setAnimating);
  const animationSpeed = useStore((st) => st.animationSpeed);
  const setAnimationSpeed = useStore((st) => st.setAnimationSpeed);
  const fields = useStore((st) => st.fields);
  const activeField = useStore((st) => st.activeField);
  const setActiveField = useStore((st) => st.setActiveField);

  const stepLabels = timeSteps.map((ts) => ts.label);
  const currentIndex = stepLabels.indexOf(currentTime);
  const hasSteps = stepLabels.length > 0;

  // Load field data for the given timestep
  const loadTimeStep = useCallback(
    (label: string) => {
      setCurrentTime(label);
      // If there is an active field, try to find its data at this timestep
      // Field keys in the store are typically "fieldName@time" or just "fieldName"
      if (activeField) {
        const keyWithTime = `${activeField}@${label}`;
        if (fields[keyWithTime]) {
          setActiveField(keyWithTime);
        }
      }
    },
    [setCurrentTime, activeField, fields, setActiveField],
  );

  const stepForward = useCallback(() => {
    if (!hasSteps) return;
    const nextIndex = Math.min(currentIndex + 1, stepLabels.length - 1);
    loadTimeStep(stepLabels[nextIndex]);
  }, [hasSteps, currentIndex, stepLabels, loadTimeStep]);

  const stepBackward = useCallback(() => {
    if (!hasSteps) return;
    const prevIndex = Math.max(currentIndex - 1, 0);
    loadTimeStep(stepLabels[prevIndex]);
  }, [hasSteps, currentIndex, stepLabels, loadTimeStep]);

  const goToStart = useCallback(() => {
    if (hasSteps) loadTimeStep(stepLabels[0]);
  }, [hasSteps, stepLabels, loadTimeStep]);

  const goToEnd = useCallback(() => {
    if (hasSteps) loadTimeStep(stepLabels[stepLabels.length - 1]);
  }, [hasSteps, stepLabels, loadTimeStep]);

  // Animation playback loop
  useEffect(() => {
    if (!animating || !hasSteps) return;

    const intervalMs = 1000 / animationSpeed;
    const interval = setInterval(() => {
      const state = useStore.getState();
      const labels = state.timeSteps.map((ts) => ts.label);
      const idx = labels.indexOf(state.currentTime);
      if (idx >= labels.length - 1) {
        // Reached the end, stop animating
        state.setAnimating(false);
      } else {
        const nextLabel = labels[idx + 1];
        state.setCurrentTime(nextLabel);
      }
    }, intervalMs);

    return () => clearInterval(interval);
  }, [animating, animationSpeed, hasSteps]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const idx = parseInt(e.target.value, 10);
    if (idx >= 0 && idx < stepLabels.length) {
      loadTimeStep(stepLabels[idx]);
    }
  };

  if (!hasSteps) return null;

  return (
    <div style={s.container}>
      {/* Jump to start */}
      <button style={s.iconBtn()} title="Go to first step" onClick={goToStart}>
        <ChevronsLeft size={14} />
      </button>

      {/* Step backward */}
      <button style={s.iconBtn()} title="Step backward" onClick={stepBackward}>
        <SkipBack size={12} />
      </button>

      {/* Play / Pause */}
      <button
        style={s.iconBtn(animating)}
        title={animating ? 'Pause' : 'Play'}
        onClick={() => setAnimating(!animating)}
      >
        {animating ? <Pause size={12} /> : <Play size={12} />}
      </button>

      {/* Step forward */}
      <button style={s.iconBtn()} title="Step forward" onClick={stepForward}>
        <SkipForward size={12} />
      </button>

      {/* Jump to end */}
      <button style={s.iconBtn()} title="Go to last step" onClick={goToEnd}>
        <ChevronsRight size={14} />
      </button>

      {/* Timeline slider */}
      <input
        type="range"
        min={0}
        max={stepLabels.length - 1}
        value={currentIndex >= 0 ? currentIndex : 0}
        onChange={handleSliderChange}
        style={s.slider}
        title={`Step ${currentIndex + 1} of ${stepLabels.length}`}
      />

      {/* Current timestep label */}
      <span style={s.timeLabel as CSSProperties}>
        t={currentTime}
      </span>

      {/* Speed selector */}
      <span style={s.label as CSSProperties}>Speed:</span>
      <select
        style={s.speedSelect}
        value={animationSpeed}
        onChange={(e) => setAnimationSpeed(parseFloat(e.target.value))}
      >
        {SPEEDS.map((spd) => (
          <option key={spd} value={spd}>
            {spd}x
          </option>
        ))}
      </select>

      {/* Step counter */}
      <span style={s.label as CSSProperties}>
        {currentIndex + 1}/{stepLabels.length}
      </span>
    </div>
  );
}
