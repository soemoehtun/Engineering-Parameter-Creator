import React, { useRef, useState } from 'react';
import { SavedGisFiles } from '../SavedGisFiles';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { readKmlDocuments, parseKmlPointsAsync, collectFieldNames } from '../../utils/gisImport';
import { importVectorFiles } from '../../utils/vectorImport';
import { GIS_FEATURE } from '../../utils/gisAppearance';
import { createSampleData, SAMPLE_COLUMNS } from '../../utils/sampleData';
import { ChevronDown, Upload, Table2, FileSpreadsheet } from 'lucide-react';

export const UploadTab = ({
  data,
  headers,
  fileName,
  onDataLoaded,
  loading,
  importProgress,
  setImportProgress,
  onClearData,
  savedMeasurements,
  onToggleMeasurement,
  onRemoveMeasurement,
  onEditMeasurement,
  onZoomMeasurement,
  showPreview,
  setShowPreview,
}) => {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [workbook, setWorkbook] = useState(null);

  const cleanHeader = (h) => String(h || '').trim().replace(/^\uFEFF/, '');

  const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));
  const processData = async (rows, cols, name, currentSheet = '') => {
    const cleanCols = (cols || []).map(cleanHeader).filter(Boolean);
    const list = rows || [];
    const validRows = [];
    const keyCache = new Map();
    const resolveKey = (raw) => {
      let clean = keyCache.get(raw);
      if (clean === undefined) {
        clean = cleanHeader(raw);
        keyCache.set(raw, clean);
      }
      return clean;
    };

    setImportProgress({ phase: 'prepare', label: 'Preparing records', name, percent: 0 });
    for (let i = 0; i < list.length; i++) {
      const row = list[i];
      const cleanRow = {};
      let hasValue = false;
      for (const rawKey in row) {
        const cleanKey = resolveKey(rawKey);
        if (cleanKey) {
          const val = row[rawKey];
          cleanRow[cleanKey] = val;
          if (!hasValue && val !== '' && val !== null && val !== undefined) hasValue = true;
        }
      }
      if (row[GIS_FEATURE]) cleanRow[GIS_FEATURE] = row[GIS_FEATURE];
      if (hasValue) validRows.push(cleanRow);
      if ((i + 1) % 15000 === 0) {
        setImportProgress({ phase: 'prepare', label: 'Preparing records', name, percent: Math.round(100 * (i + 1) / list.length) });
        await yieldToBrowser();
      }
    }

    onDataLoaded(validRows, cleanCols, name);
    setSelectedSheet(currentSheet);
  };

  const processFile = (file, selectedFiles = [file]) => {
    if (!file) return;
    setImportProgress({ phase: 'read', label: 'Reading file', name: file.name });
    setShowPreview(false);
    setWorkbook(null);
    setSheetNames([]);
    setSelectedSheet('');
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
      setSheetNames([]);
      setSelectedSheet('');
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        worker: true,
        complete: async (results) => {
          try { await processData(results.data, results.meta.fields || [], file.name); }
          catch (err) { alert('Error preparing CSV file: ' + err.message); setImportProgress(null); }
        },
        error: (err) => {
          alert('Error parsing CSV file: ' + err.message);
          setImportProgress(null);
        },
      });
    } else if (ext === 'xlsx' || ext === 'xls') {
      const reader = new FileReader();
      reader.onprogress = (event) => { if (event.lengthComputable) setImportProgress({ phase: 'read', label: 'Reading file', name: file.name, percent: Math.round(100 * event.loaded / event.total) }); };
      reader.onerror = () => { alert('Unable to read the spreadsheet.'); setImportProgress(null); };
      reader.onload = async (evt) => {
        try {
          const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', dense: true });
          setWorkbook(wb);
          setSheetNames(wb.SheetNames || []);
          const firstSheet = wb.SheetNames[0] || '';
          setSelectedSheet(firstSheet);
          const ws = wb.Sheets[firstSheet];
          const json = XLSX.utils.sheet_to_json(ws, { defval: '' });
          if (json.length > 0) {
            await processData(json, Object.keys(json[0]), file.name, firstSheet);
          } else {
            alert('Spreadsheet appears to be empty.');
            setImportProgress(null);
          }
        } catch (err) {
          alert('Error parsing Excel file: ' + err.message);
          setImportProgress(null);
        }
      };
      reader.readAsArrayBuffer(file);
    } else if (ext === 'kml' || ext === 'kmz') {
      readKmlDocuments(file, { withAssets: true }).then(async (documents) => {
        const rows = [];
        setImportProgress({ phase: 'parse', label: 'Parsing GIS features', name: file.name, percent: 0 });
        await yieldToBrowser();
        for (let i = 0; i < documents.length; i++) {
          const { text, assets } = documents[i];
          const batch = await parseKmlPointsAsync(text, assets, (fraction) => setImportProgress({ phase: 'parse', label: 'Parsing GIS features', name: file.name, percent: Math.round(100 * (i + fraction) / documents.length) }));
          for (const row of batch) rows.push(row);
        }
        if (!rows.length) throw new Error('No placemark records found.');
        await processData(rows, collectFieldNames(rows), file.name);
      }).catch((err) => {
        alert(`Error parsing ${ext.toUpperCase()} file: ` + err.message);
        setImportProgress(null);
      });
    } else if (['zip', 'shp', 'shx', 'dbf', 'prj', 'cpg', 'tab', 'map', 'dat', 'id', 'ind'].includes(ext)) {
      importVectorFiles(selectedFiles).then(async (rows) => {
        await processData(rows, collectFieldNames(rows), file.name);
      }).catch((err) => {
        alert('Error importing GIS file: ' + err.message);
        setImportProgress(null);
      });
    } else {
      alert('Unsupported file format. Upload CSV, TSV, Excel, TXT, KML, KMZ, ZIP Shapefile or MapInfo TAB files.');
      setImportProgress(null);
    }
  };

  const handleSheetChange = (sheetName) => {
    if (!workbook || !workbook.Sheets[sheetName]) return;
    setSelectedSheet(sheetName);
    const ws = workbook.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json(ws, { defval: '' });
    if (json.length > 0) {
      processData(json, Object.keys(json[0]), fileName, sheetName);
    }
  };

  const handleSelectedFiles = (fileList) => {
    const files = Array.from(fileList || []);
    const main = files.find((file) => /\.(zip|shp|tab)$/i.test(file.name)) || files[0];
    if (main) processFile(main, files);
  };

  const handleFileUpload = (e) => {
    handleSelectedFiles(e.target.files);
    e.target.value = '';
  };

  // One-click load: 100 fictional sites, 3 sectors and 3 LTE bands each.
  const handleLoadSample = () => {
    setWorkbook(null);
    setSheetNames([]);
    setShowPreview(false);
    processData(createSampleData(), SAMPLE_COLUMNS, 'sample_100_sites_900_cells.csv');
  };

  return (
    <div className="panel-enter file-input-panel">
      <div className="sidebar-section intro-section">
        <div className="section-kicker intro-step">STEP 01</div>
        <h1>Load your site data.</h1>
        <p>Load your site coordinates to map your cells and create a KMZ file.</p>
      </div>
      <div className="import-panel border-top">
      <section
        className={`import-card${dragging ? ' dragging' : ''}`}
        aria-label="Import file"
        aria-busy={loading}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!loading) handleSelectedFiles(e.dataTransfer.files);
        }}
      >
        <div className="import-upload-label">
          <span id="site-file-label">File Dataset</span>
          <span role="status">{loading ? 'importing…' : data.length > 0 ? 'loaded' : 'required'}</span>
        </div>
        <button
          type="button"
          className={`import-dropzone${loading ? ' is-importing' : data.length === 0 ? ' is-empty' : ''}`}
          disabled={loading}
          aria-labelledby="site-file-label import-drop-title"
          onClick={() => fileInputRef.current?.click()}
        >
          {data.length > 0 && !loading
            ? <Table2 size={17} strokeWidth={1.8} aria-hidden="true" />
            : <Upload size={18} strokeWidth={1.8} aria-hidden="true" />}
          <span className="import-file-description">
            <strong id="import-drop-title" title={fileName || undefined}>
              {loading ? importProgress?.name || 'Importing file…' : data.length > 0 ? fileName : 'Drop file to upload'}
            </strong>
            {!loading && data.length > 0 && <span>{`${selectedSheet ? `${selectedSheet} · ` : ''}${data.length.toLocaleString()} rows · ${headers.length.toLocaleString()} columns`}</span>}
            {!loading && data.length === 0 && <span className="import-format-note">CSV · TSV · XLSX · XLS · TXT · KML · KMZ · ZIP/SHP · TAB</span>}
          </span>
        </button>
        {loading && <div className="import-render-progress" role="status" aria-live="polite">
          <div className="action-button action-blue import-render-banner"><Upload size={14} aria-hidden="true" />{importProgress?.label || 'Importing file'}…</div>
          <div className="progress-row">
            <div className="progress-track" role="progressbar" aria-label={importProgress?.label || 'Import progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={importProgress?.percent}>
              <div className={`progress-fill${Number.isFinite(importProgress?.percent) ? '' : ' indeterminate'}`} style={Number.isFinite(importProgress?.percent) ? { width: `${importProgress.percent}%` } : undefined} />
            </div>
            <span className="progress-pct">{Number.isFinite(importProgress?.percent) ? `${importProgress.percent}%` : 'Working…'}</span>
          </div>
        </div>}
        <input
          ref={fileInputRef}
          aria-label="Choose sites file"
          accept=".csv,.tsv,.xlsx,.xls,.txt,.kml,.kmz,.zip,.shp,.shx,.dbf,.prj,.cpg,.tab,.map,.dat,.id,.ind"
          multiple
          type="file"
          hidden
          disabled={loading}
          onChange={handleFileUpload}
        />
        {data.length > 0 && <div className="import-file-actions">
          <button
            type="button"
            disabled={loading || data.length === 0}
            aria-expanded={showPreview && data.length > 0}
            aria-controls="import-preview"
            onClick={() => setShowPreview((visible) => !visible)}
          >
            {showPreview && data.length > 0 ? 'Hide preview' : 'Preview'}
          </button>
        </div>}

        {sheetNames.length > 0 && data.length > 0 && <div className="import-worksheet-row">
          <label htmlFor="import-worksheet">Worksheet</label>
          <div className="import-select-wrap">
            <select
              id="import-worksheet"
              value={data.length > 0 ? selectedSheet : ''}
              disabled={loading || data.length === 0 || sheetNames.length === 0}
              onChange={(e) => handleSheetChange(e.target.value)}
            >
              <option value="">{data.length > 0 && sheetNames.length === 0 ? 'Not applicable' : 'Select worksheet'}</option>
              {sheetNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <ChevronDown size={19} aria-hidden="true" />
          </div>
        </div>}

        {data.length === 0 ? (
          <button type="button" className="import-sample" disabled={loading} onClick={handleLoadSample}>
            <FileSpreadsheet size={16} aria-hidden="true" /> Load sample dataset (100 sites)
          </button>
        ) : (
          <div className="import-summary">
            <span>Click the file above to replace it.</span>
            <button type="button" disabled={loading} onClick={onClearData}>Remove</button>
          </div>
        )}

      </section>
      </div>
      <SavedGisFiles items={savedMeasurements} onToggle={onToggleMeasurement} onRemove={onRemoveMeasurement} onZoom={onZoomMeasurement} onEdit={onEditMeasurement} />
    </div>
  );
};
