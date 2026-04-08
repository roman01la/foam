import * as THREE from 'three';
import type { ColorMap } from '../../store/types';

// Interpolate between color stops to produce a 256-entry RGBA array.
function interpolateStops(
  stops: { t: number; r: number; g: number; b: number }[],
): Uint8Array {
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    // Find the two surrounding stops
    let lo = stops[0];
    let hi = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s++) {
      if (t >= stops[s].t && t <= stops[s + 1].t) {
        lo = stops[s];
        hi = stops[s + 1];
        break;
      }
    }
    const range = hi.t - lo.t;
    const f = range === 0 ? 0 : (t - lo.t) / range;
    data[i * 4 + 0] = Math.round(lo.r + f * (hi.r - lo.r));
    data[i * 4 + 1] = Math.round(lo.g + f * (hi.g - lo.g));
    data[i * 4 + 2] = Math.round(lo.b + f * (hi.b - lo.b));
    data[i * 4 + 3] = 255;
  }
  return data;
}

function jetColors(): Uint8Array {
  return interpolateStops([
    { t: 0.0, r: 0, g: 0, b: 127 },
    { t: 0.1, r: 0, g: 0, b: 255 },
    { t: 0.35, r: 0, g: 255, b: 255 },
    { t: 0.5, r: 0, g: 255, b: 0 },
    { t: 0.65, r: 255, g: 255, b: 0 },
    { t: 0.9, r: 255, g: 0, b: 0 },
    { t: 1.0, r: 127, g: 0, b: 0 },
  ]);
}

function viridisColors(): Uint8Array {
  return interpolateStops([
    { t: 0.0, r: 68, g: 1, b: 84 },
    { t: 0.13, r: 71, g: 44, b: 122 },
    { t: 0.25, r: 59, g: 81, b: 139 },
    { t: 0.38, r: 44, g: 113, b: 142 },
    { t: 0.5, r: 33, g: 144, b: 141 },
    { t: 0.63, r: 39, g: 173, b: 129 },
    { t: 0.75, r: 92, g: 200, b: 99 },
    { t: 0.88, r: 170, g: 220, b: 50 },
    { t: 1.0, r: 253, g: 231, b: 37 },
  ]);
}

function coolwarmColors(): Uint8Array {
  return interpolateStops([
    { t: 0.0, r: 59, g: 76, b: 192 },
    { t: 0.25, r: 124, g: 159, b: 237 },
    { t: 0.5, r: 221, g: 221, b: 221 },
    { t: 0.75, r: 224, g: 131, b: 105 },
    { t: 1.0, r: 180, g: 4, b: 38 },
  ]);
}

function grayscaleColors(): Uint8Array {
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    data[i * 4 + 0] = i;
    data[i * 4 + 1] = i;
    data[i * 4 + 2] = i;
    data[i * 4 + 3] = 255;
  }
  return data;
}

function plasmaColors(): Uint8Array {
  return interpolateStops([
    { t: 0.0, r: 13, g: 8, b: 135 },
    { t: 0.13, r: 75, g: 3, b: 161 },
    { t: 0.25, r: 125, g: 3, b: 168 },
    { t: 0.38, r: 168, g: 34, b: 150 },
    { t: 0.5, r: 203, g: 70, b: 121 },
    { t: 0.63, r: 229, g: 107, b: 93 },
    { t: 0.75, r: 248, g: 148, b: 65 },
    { t: 0.88, r: 253, g: 195, b: 40 },
    { t: 1.0, r: 240, g: 249, b: 33 },
  ]);
}

export function getColorMapColors(name: ColorMap): Uint8Array {
  switch (name) {
    case 'jet':
      return jetColors();
    case 'viridis':
      return viridisColors();
    case 'coolwarm':
      return coolwarmColors();
    case 'grayscale':
      return grayscaleColors();
    case 'plasma':
      return plasmaColors();
    default:
      return jetColors();
  }
}

export function generateColorMapTexture(name: ColorMap): THREE.DataTexture {
  const data = getColorMapColors(name);
  const texture = new THREE.DataTexture(data, 256, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
