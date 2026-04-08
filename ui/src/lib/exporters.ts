import type { MeshData, FieldData, BoundaryCondition, SolverSettings, ResidualPoint } from '../store/types';
import { useStore } from '../store/useStore';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  useStore.getState().addToast({ type: 'success', message: `Exported: ${filename}` });
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

export function exportCSV(
  mesh: MeshData,
  fields: Record<string, FieldData>,
  activeField: string | null
) {
  const field = activeField ? fields[activeField] : null;
  const headers = ['x', 'y', 'z', 'nx', 'ny', 'nz', 'patchId', 'fieldValue'];
  const rows: string[] = [headers.join(',')];

  const vertexCount = mesh.positions.length / 3;
  for (let i = 0; i < vertexCount; i++) {
    const pi = i * 3;
    const x = mesh.positions[pi];
    const y = mesh.positions[pi + 1];
    const z = mesh.positions[pi + 2];
    const nx = mesh.normals[pi];
    const ny = mesh.normals[pi + 1];
    const nz = mesh.normals[pi + 2];
    // patchIds is per-vertex (3 entries per triangle, matching meshLoader)
    const patchId = mesh.patchIds[i];
    const fieldValue = field ? field.values[i] : '';
    rows.push(`${x},${y},${z},${nx},${ny},${nz},${patchId},${fieldValue}`);
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
  triggerDownload(blob, `openfoam_mesh_${timestamp()}.csv`);
}

export function exportVTK(
  mesh: MeshData,
  fields: Record<string, FieldData>,
  activeField: string | null
) {
  const field = activeField ? fields[activeField] : null;
  const nPoints = mesh.positions.length / 3;
  const nPolys = nPoints / 3;

  let xml = `<?xml version="1.0"?>\n`;
  xml += `<VTKFile type="PolyData" version="0.1" byte_order="LittleEndian">\n`;
  xml += `  <PolyData>\n`;
  xml += `    <Piece NumberOfPoints="${nPoints}" NumberOfPolys="${nPolys}">\n`;

  // PointData
  if (field) {
    xml += `      <PointData Scalars="${field.name}">\n`;
    xml += `        <DataArray type="Float32" Name="${field.name}" format="ascii">\n`;
    xml += `          `;
    for (let i = 0; i < nPoints; i++) {
      xml += field.values[i].toString();
      if (i < nPoints - 1) xml += ' ';
    }
    xml += `\n        </DataArray>\n`;
    xml += `      </PointData>\n`;
  }

  // Points
  xml += `      <Points>\n`;
  xml += `        <DataArray type="Float32" NumberOfComponents="3" format="ascii">\n`;
  xml += `          `;
  for (let i = 0; i < mesh.positions.length; i++) {
    xml += mesh.positions[i].toString();
    if (i < mesh.positions.length - 1) xml += ' ';
  }
  xml += `\n        </DataArray>\n`;
  xml += `      </Points>\n`;

  // Polys
  xml += `      <Polys>\n`;
  xml += `        <DataArray type="Int32" Name="connectivity" format="ascii">\n`;
  xml += `          `;
  for (let i = 0; i < nPoints; i++) {
    xml += i.toString();
    if (i < nPoints - 1) xml += ' ';
  }
  xml += `\n        </DataArray>\n`;
  xml += `        <DataArray type="Int32" Name="offsets" format="ascii">\n`;
  xml += `          `;
  for (let i = 0; i < nPolys; i++) {
    xml += ((i + 1) * 3).toString();
    if (i < nPolys - 1) xml += ' ';
  }
  xml += `\n        </DataArray>\n`;
  xml += `      </Polys>\n`;

  xml += `    </Piece>\n`;
  xml += `  </PolyData>\n`;
  xml += `</VTKFile>\n`;

  const blob = new Blob([xml], { type: 'application/xml' });
  triggerDownload(blob, `openfoam_${timestamp()}.vtp`);
}

export function exportJSON(
  mesh: MeshData,
  fields: Record<string, FieldData>,
  boundaryConditions: BoundaryCondition[],
  solverSettings: SolverSettings
) {
  const fieldEntries: Record<string, { name: string; min: number; max: number; time: string; values: number[] }> = {};
  for (const [key, fd] of Object.entries(fields)) {
    fieldEntries[key] = {
      name: fd.name,
      min: fd.min,
      max: fd.max,
      time: fd.time,
      values: Array.from(fd.values),
    };
  }

  const data = {
    mesh: {
      nCells: mesh.nCells,
      nFaces: mesh.nFaces,
      nPoints: mesh.nPoints,
      bounds: mesh.bounds,
      patchNames: mesh.patchNames,
    },
    fields: fieldEntries,
    boundaryConditions,
    solverSettings,
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `openfoam_case_${timestamp()}.json`);
}

export function exportResiduals(residuals: ResidualPoint[]) {
  const headers = ['iteration', 'field', 'initial', 'final'];
  const rows: string[] = [headers.join(',')];
  for (const r of residuals) {
    rows.push(`${r.iteration},${r.field},${r.initial},${r.final}`);
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
  triggerDownload(blob, `openfoam_residuals_${timestamp()}.csv`);
}

export function exportHighResScreenshot() {
  const canvas = document.querySelector('canvas');
  if (!canvas) {
    useStore.getState().addToast({ type: 'error', message: 'No canvas found for screenshot' });
    return;
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = canvas.width * 2;
  offscreen.height = canvas.height * 2;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, offscreen.width, offscreen.height);

  offscreen.toBlob((blob) => {
    if (blob) {
      triggerDownload(blob, `openfoam_screenshot_2x_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`);
    }
  }, 'image/png');
}
