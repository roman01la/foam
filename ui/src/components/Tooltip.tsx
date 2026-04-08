import { useState, useRef, type ReactNode, type CSSProperties } from 'react';

interface TooltipProps {
  content: string;
  shortcut?: string;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

export function Tooltip({ content, shortcut, children, position = 'bottom' }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = () => {
    timeoutRef.current = setTimeout(() => setVisible(true), 400);
  };
  const hide = () => {
    clearTimeout(timeoutRef.current);
    setVisible(false);
  };

  const offsetStyle: CSSProperties = {
    top: position === 'bottom' ? 'calc(100% + 6px)' : undefined,
    bottom: position === 'top' ? 'calc(100% + 6px)' : undefined,
    left: position === 'right' ? 'calc(100% + 6px)' : position === 'top' || position === 'bottom' ? '50%' : undefined,
    right: position === 'left' ? 'calc(100% + 6px)' : undefined,
    transform: position === 'top' || position === 'bottom' ? 'translateX(-50%)' : 'translateY(-50%)',
  };

  return (
    <div
      style={{ position: 'relative', display: 'inline-flex' }}
      onMouseEnter={show}
      onMouseLeave={hide}
    >
      {children}
      {visible && (
        <div style={{ ...styles.tooltip, ...offsetStyle }}>
          {content}
          {shortcut && <span style={styles.shortcut}>{shortcut}</span>}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  tooltip: {
    position: 'absolute',
    zIndex: 1000,
    background: '#0f0f23',
    border: '1px solid #2a2a4a',
    borderRadius: 4,
    padding: '4px 8px',
    fontSize: 11,
    color: '#ccc',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
  },
  shortcut: {
    marginLeft: 8,
    padding: '1px 4px',
    background: '#2a2a4a',
    borderRadius: 2,
    fontSize: 10,
    color: '#888',
  },
};
