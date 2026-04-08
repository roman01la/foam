import { useStore } from '../store/useStore';

const typeColors: Record<string, { bg: string; border: string; icon: string }> = {
  info: { bg: '#1a2a4e', border: '#3498db', icon: 'i' },
  error: { bg: '#3a1a1a', border: '#e74c3c', icon: '!' },
  success: { bg: '#1a3a1a', border: '#2ecc71', icon: '\u2713' },
};

export function ToastContainer() {
  const toasts = useStore((s) => s.toasts);
  const removeToast = useStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div style={styles.container}>
      {toasts.map((toast) => {
        const colors = typeColors[toast.type] || typeColors.info;
        return (
          <div
            key={toast.id}
            style={{
              ...styles.toast,
              background: colors.bg,
              borderLeft: `3px solid ${colors.border}`,
            }}
          >
            <span style={{ ...styles.icon, color: colors.border }}>
              {colors.icon}
            </span>
            <span style={styles.message}>{toast.message}</span>
            <button
              style={styles.close}
              onClick={() => removeToast(toast.id)}
            >
              &times;
            </button>
          </div>
        );
      })}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    position: 'fixed',
    bottom: 16,
    right: 16,
    zIndex: 10001,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    maxWidth: 360,
  },
  toast: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 14px',
    borderRadius: 6,
    boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
    fontSize: 12,
    color: '#e0e0e0',
    animation: 'openfoam-toast-in 0.2s ease-out',
  },
  icon: {
    fontWeight: 700,
    fontSize: 14,
    flexShrink: 0,
    width: 18,
    textAlign: 'center',
  },
  message: {
    flex: 1,
    lineHeight: 1.4,
  },
  close: {
    background: 'none',
    border: 'none',
    color: '#8892a4',
    cursor: 'pointer',
    fontSize: 16,
    padding: '0 2px',
    lineHeight: 1,
    flexShrink: 0,
  },
};
