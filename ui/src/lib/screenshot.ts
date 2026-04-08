import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useStore } from '../store/useStore';

/**
 * Capture a screenshot of the Three.js canvas and trigger a download.
 */
function downloadScreenshot(canvas: HTMLCanvasElement) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `openfoam_${timestamp}.png`;

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  useStore.getState().addToast({ type: 'success', message: `Screenshot saved: ${filename}` });
}

/**
 * Component that lives inside the R3F Canvas and registers
 * a screenshot capture function in the store.
 */
export function ScreenshotCapture() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const capture = () => {
      // Force a render to make sure the canvas is current
      downloadScreenshot(gl.domElement);
    };

    useStore.getState().setCaptureScreenshot(capture);

    return () => {
      useStore.getState().setCaptureScreenshot(null);
    };
  }, [gl]);

  return null;
}
