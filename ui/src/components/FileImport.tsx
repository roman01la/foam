import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { loadCase } from '../lib/meshLoader';
import { parseSTL } from '../lib/stlLoader';

/**
 * Recursively read all files from a FileSystemDirectoryEntry.
 */
function readDirectoryEntries(entry: FileSystemDirectoryEntry): Promise<FileSystemFileEntry[]> {
  return new Promise((resolve) => {
    const reader = entry.createReader();
    const allEntries: FileSystemFileEntry[] = [];

    function readBatch() {
      reader.readEntries(async (entries) => {
        if (entries.length === 0) {
          resolve(allEntries);
          return;
        }
        for (const e of entries) {
          if (e.isFile) {
            allEntries.push(e as FileSystemFileEntry);
          } else if (e.isDirectory) {
            const sub = await readDirectoryEntries(e as FileSystemDirectoryEntry);
            allEntries.push(...sub);
          }
        }
        readBatch();
      });
    }

    readBatch();
  });
}

function fileEntryToFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    entry.file(resolve, reject);
  });
}

/**
 * Build a relative-path-to-content map from a set of file entries.
 * Strips the top-level directory name so paths look like 'constant/polyMesh/points'.
 */
async function buildFileContents(
  entries: FileSystemFileEntry[],
  rootPrefix: string,
): Promise<Record<string, string>> {
  const contents: Record<string, string> = {};
  for (const entry of entries) {
    const file = await fileEntryToFile(entry);
    let path = entry.fullPath;
    // Remove leading slash and root dir prefix
    if (path.startsWith('/')) path = path.slice(1);
    if (rootPrefix && path.startsWith(rootPrefix + '/')) {
      path = path.slice(rootPrefix.length + 1);
    }
    contents[path] = await file.text();
  }
  return contents;
}

/**
 * Build file contents from a FileList (from <input webkitdirectory>).
 */
async function buildFileContentsFromFileList(files: FileList): Promise<Record<string, string>> {
  const contents: Record<string, string> = {};
  // Find common root prefix
  let commonPrefix = '';
  if (files.length > 0) {
    const first = (files[0] as any).webkitRelativePath as string;
    if (first) {
      commonPrefix = first.split('/')[0];
    }
  }
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    let path = (file as any).webkitRelativePath as string || file.name;
    if (commonPrefix && path.startsWith(commonPrefix + '/')) {
      path = path.slice(commonPrefix.length + 1);
    }
    contents[path] = await file.text();
  }
  return contents;
}

async function importCase(fileContents: Record<string, string>) {
  const store = useStore.getState();

  if (!fileContents['constant/polyMesh/points']) {
    store.addToast({ type: 'error', message: 'Invalid OpenFOAM case: missing constant/polyMesh/points' });
    return;
  }

  store.setLoading(true, 'Parsing OpenFOAM case...');
  store.addConsoleLine('Loading imported case...');

  try {
    // Yield to let UI update
    await new Promise((r) => setTimeout(r, 10));

    const { mesh, fields, vectorFields, boundaryConditions, timeSteps } = loadCase(fileContents);

    store.setMesh(mesh);
    store.addConsoleLine(`Mesh loaded: ${mesh.nCells} cells, ${mesh.nFaces} faces, ${mesh.nPoints} points`);
    store.addConsoleLine(`Patches: ${mesh.patchNames.join(', ')}`);

    for (const [key, field] of Object.entries(fields)) {
      store.setField(key, field);
      store.addConsoleLine(`Field ${key}: range [${field.min.toFixed(2)}, ${field.max.toFixed(2)}]`);
    }

    for (const [key, vf] of Object.entries(vectorFields)) {
      store.setVectorField(key, vf);
      store.addConsoleLine(`Vector field ${key}: |magnitude| [${vf.min.toFixed(2)}, ${vf.max.toFixed(2)}]`);
    }

    if (Object.keys(fields).length > 0) {
      const firstKey = Object.keys(fields)[0];
      store.setActiveField(firstKey);
      const f = fields[firstKey];
      store.setFieldRange([f.min, f.max]);
    } else if (Object.keys(vectorFields).length > 0) {
      const firstKey = Object.keys(vectorFields)[0];
      store.setActiveField(firstKey);
      const vf = vectorFields[firstKey];
      store.setFieldRange([vf.min, vf.max]);
    }

    store.setBoundaryConditions(boundaryConditions);
    store.setTimeSteps(timeSteps);
    store.addConsoleLine('Case loaded successfully.');
    store.addToast({ type: 'success', message: 'Case loaded successfully' });
  } catch (err: any) {
    store.addConsoleLine(`ERROR: ${err.message}`);
    store.addToast({ type: 'error', message: `Failed to load case: ${err.message}` });
  } finally {
    store.setLoading(false);
  }
}

export function FileImport() {
  const [dragging, setDragging] = useState(false);
  const dragCounter = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stlInputRef = useRef<HTMLInputElement>(null);

  const handleDragEnter = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (dragCounter.current === 1) setDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) setDragging(false);
  }, []);

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(async (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setDragging(false);

    // Check for STL files
    const droppedItems = e.dataTransfer?.items;
    if (droppedItems && droppedItems.length === 1) {
      const file = droppedItems[0].getAsFile?.();
      if (file && /\.stl$/i.test(file.name)) {
        const store = useStore.getState();
        store.setLoading(true, 'Parsing STL file...');
        try {
          await new Promise(r => setTimeout(r, 10));
          const buffer = await file.arrayBuffer();
          const mesh = parseSTL(buffer, file.name);
          store.setMesh(mesh);
          store.setActiveField(null);
          store.setBoundaryConditions([]);
          store.setTimeSteps([]);
          store.addConsoleLine(`STL loaded: ${file.name} — ${mesh.nFaces} triangles`);
          store.addToast({ type: 'success', message: `STL loaded: ${mesh.nFaces.toLocaleString()} triangles` });
        } catch (err: any) {
          store.addConsoleLine(`ERROR: ${err.message}`);
          store.addToast({ type: 'error', message: `Failed to load STL: ${err.message}` });
        } finally {
          store.setLoading(false);
        }
        return; // Don't continue with OpenFOAM case import
      }
    }

    const items = e.dataTransfer?.items;
    if (!items || items.length === 0) return;

    const store = useStore.getState();
    store.setLoading(true, 'Reading files...');

    try {
      const fileContents: Record<string, string> = {};

      // Try webkitGetAsEntry for directory support
      const firstEntry = items[0].webkitGetAsEntry?.();
      if (firstEntry?.isDirectory) {
        const dirEntry = firstEntry as FileSystemDirectoryEntry;
        const rootPrefix = dirEntry.name;
        const entries = await readDirectoryEntries(dirEntry);
        const contents = await buildFileContents(entries, rootPrefix);
        Object.assign(fileContents, contents);
      } else {
        // Individual files - read them all
        for (let i = 0; i < items.length; i++) {
          const entry = items[i].webkitGetAsEntry?.();
          if (entry?.isDirectory) {
            const dirEntry = entry as FileSystemDirectoryEntry;
            const entries = await readDirectoryEntries(dirEntry);
            const contents = await buildFileContents(entries, dirEntry.name);
            Object.assign(fileContents, contents);
          } else if (entry?.isFile) {
            const file = await fileEntryToFile(entry as FileSystemFileEntry);
            fileContents[file.name] = await file.text();
          }
        }
      }

      store.setLoading(false);
      await importCase(fileContents);
    } catch (err: any) {
      store.setLoading(false);
      store.addToast({ type: 'error', message: `Failed to read files: ${err.message}` });
    }
  }, []);

  useEffect(() => {
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, [handleDragEnter, handleDragLeave, handleDragOver, handleDrop]);

  const handleFileInputChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const store = useStore.getState();
    store.setLoading(true, 'Reading files...');

    try {
      const fileContents = await buildFileContentsFromFileList(files);
      store.setLoading(false);
      await importCase(fileContents);
    } catch (err: any) {
      store.setLoading(false);
      store.addToast({ type: 'error', message: `Failed to read files: ${err.message}` });
    }

    // Reset input so same directory can be selected again
    e.target.value = '';
  }, []);

  const handleSTLInputChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const store = useStore.getState();
    store.setLoading(true, 'Parsing STL file...');
    try {
      await new Promise(r => setTimeout(r, 10));
      const buffer = await file.arrayBuffer();
      const mesh = parseSTL(buffer, file.name);
      store.setMesh(mesh);
      store.setActiveField(null);
      store.setBoundaryConditions([]);
      store.setTimeSteps([]);
      store.addConsoleLine(`STL loaded: ${file.name} — ${mesh.nFaces} triangles`);
      store.addToast({ type: 'success', message: `STL loaded: ${mesh.nFaces.toLocaleString()} triangles` });
    } catch (err: any) {
      store.addConsoleLine(`ERROR: ${err.message}`);
      store.addToast({ type: 'error', message: `Failed to load STL: ${err.message}` });
    } finally {
      store.setLoading(false);
      e.target.value = '';
    }
  }, []);

  return (
    <>
      {/* Hidden file input for the Load Case button */}
      <input
        ref={fileInputRef}
        type="file"
        /* @ts-expect-error webkitdirectory is not in standard types */
        webkitdirectory=""
        directory=""
        multiple
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
      />

      {/* Hidden file input for STL import */}
      <input
        ref={stlInputRef}
        type="file"
        accept=".stl,.STL"
        style={{ display: 'none' }}
        onChange={handleSTLInputChange}
      />

      {/* Drag-and-drop overlay */}
      {dragging && (
        <div style={styles.overlay}>
          <div style={styles.content}>
            <div style={styles.icon}>&#128194;</div>
            <div style={styles.text}>Drop OpenFOAM case or STL file</div>
            <div style={styles.subtext}>Folder, case files, or .stl geometry</div>
          </div>
        </div>
      )}
    </>
  );
}

/** Open the file picker programmatically (called from Toolbar). */
export function openFilePicker() {
  // Find the hidden input and click it
  const input = document.querySelector<HTMLInputElement>('input[webkitdirectory]');
  input?.click();
}

/** Open the STL file picker programmatically (called from Toolbar). */
export function openSTLPicker() {
  const input = document.querySelector<HTMLInputElement>('input[accept=".stl,.STL"]');
  input?.click();
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 9999,
    background: 'rgba(0, 0, 0, 0.75)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backdropFilter: 'blur(4px)',
  },
  content: {
    textAlign: 'center',
    color: '#e0e0e0',
    pointerEvents: 'none',
  },
  icon: {
    fontSize: 64,
    marginBottom: 16,
  },
  text: {
    fontSize: 24,
    fontWeight: 700,
    color: '#00d4ff',
    marginBottom: 8,
  },
  subtext: {
    fontSize: 14,
    color: '#8892a4',
  },
};
