import { useStore } from '../store/useStore';

export function LoadingOverlay() {
  const loading = useStore((s) => s.loading);
  const message = useStore((s) => s.loadingMessage);

  if (!loading) return null;

  return (
    <div style={styles.overlay}>
      <div style={styles.content}>
        <div style={styles.spinner} />
        <div style={styles.message}>{message || 'Loading...'}</div>
      </div>
      <style>{spinnerKeyframes}</style>
    </div>
  );
}

const spinnerKeyframes = `
@keyframes openfoam-spin {
  to { transform: rotate(360deg); }
}
`;

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 10000,
    background: 'rgba(0, 0, 0, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backdropFilter: 'blur(2px)',
  },
  content: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
  },
  spinner: {
    width: 40,
    height: 40,
    border: '3px solid rgba(255, 255, 255, 0.15)',
    borderTopColor: '#00d4ff',
    borderRadius: '50%',
    animation: 'openfoam-spin 0.8s linear infinite',
  },
  message: {
    color: '#e0e0e0',
    fontSize: 14,
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  },
};
