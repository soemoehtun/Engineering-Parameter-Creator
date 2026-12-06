import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Download } from 'lucide-react';
import { loadMeasurements, persistMeasurements } from './utils/measurements';
import { DataPreview } from './components/DataPreview';
import { Header } from './components/Header';
import { MapToolbar } from './components/Map/MapToolbar';
import { UploadTab } from './components/Tabs/UploadTab';
import { ColumnsTab } from './components/Tabs/ColumnsTab';
import { StyleTab } from './components/Tabs/StyleTab';
import { FilterTab } from './components/Tabs/FilterTab';
import { MapView } from './components/Map/MapView';
import { initWasm } from './utils/wasmBridge';
import { exportKMZ } from './utils/kml';
import { assignCategoryIcons, DEFAULT_SITE_ICON } from './utils/siteMarkers';
import { reconcileLegend, numericCategoryDefault } from './utils/categoryLegends';
import { GIS_FEATURE } from './utils/gisAppearance';

export const App = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  const [activeTab, setActiveTab] = useState('source');
  const [showPreview, setShowPreview] = useState(false);
  const [exportProgress, setExportProgress] = useState(null);
  const [exportError, setExportError] = useState('');
  const exportInFlight = useRef(false);
  const [mapTool, setMapTool] = useState(null);
  const [navigationCommand, setNavigationCommand] = useState(null);
  const [baseMap, setBaseMap] = useState('satellite');
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    const closeDesktopTools = () => {
      if (mobile.matches) setMapTool(null);
    };
    mobile.addEventListener('change', closeDesktopTools);
    return () => mobile.removeEventListener('change', closeDesktopTools);
  }, []);
  const [savedMeasurements, setSavedMeasurements] = useState(loadMeasurements);
  const [measurementFocus, setMeasurementFocus] = useState(null);
  useEffect(() => { persistMeasurements(savedMeasurements); }, [savedMeasurements]);
  const handleSaveMeasurement = ({ coordinates, distance, geometryType = 'LineString', area = 0, bearing = null, tool, name, icon, ...properties }) => {
    setSavedMeasurements((previous) => {
      const prefix = geometryType === 'Point' ? 'Placemark' : tool === 'circle' ? 'Circle' : geometryType === 'Polygon' ? 'Polygon' : tool === 'path' ? 'Path' : 'Ruler Line';
      let number = 1;
      while (previous.some((item) => item.name === `${prefix} ${number}`)) number++;
      return [...previous, { ...properties, id: crypto.randomUUID(), name: name || `${prefix} ${number}`, coordinates, distance, geometryType, area, bearing, tool, visible: true, ...(icon ? { icon } : {}) }];
    });
    setActiveTab('source');
    setSidebarCollapsed(false);
  };
  const [data, setData] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [fileName, setFileName] = useState('');
  const [importProgress, setImportProgress] = useState(null);
  const loading = Boolean(importProgress);
  const finishOriginalImport = useCallback(() => {
    setImportProgress((current) => current?.phase === 'render' ? null : current);
  }, []);
  const [wasmActive, setWasmActive] = useState(false);

  // Column Mappings
  const [mapping, setMapping] = useState({
    SiteName: '',
    SectorName: '',
    Longitude: '',
    Latitude: '',
    Azimuth: '',
    BeamCategory: '',
    RadiusCategory: '',
    ColorCode: '',
    SiteColorColumn: '',
    sitePopupCols: [],
    sectorPopupCols: [],
  });

  // Visual Defaults
  const [defaultBeamwidth, setDefaultBeamwidth] = useState(35);
  const [defaultRadius, setDefaultRadius] = useState(120);
  const [defaultSectorColor, setDefaultSectorColor] = useState('#0ea5e9');
  // Vector point site markers — colored dots
  const [defaultSiteColor, setDefaultSiteColor] = useState('#ffffff');

  // Legends & Dynamic styling
  const [legends, setLegends] = useState({ beam: {}, radius: {}, color: {}, siteColor: {} });
  const legendSources = useRef({});
  const [beamMode, setBeamMode] = useState('default');
  const [radiusMode, setRadiusMode] = useState('default');
  const [colorMode, setColorMode] = useState('default');
  const [colorRanges, setColorRanges] = useState([
    { opMin: '>=', min: '', opMax: '<=', max: '', color: '#22c55e' },
    { opMin: '>=', min: '', opMax: '<=', max: '', color: '#eab308' },
    { opMin: '>=', min: '', opMax: '<=', max: '', color: '#ef4444' },
  ]);

  const [siteColorMode, setSiteColorMode] = useState('default');

  const [opacity, setOpacity] = useState(100);
  const [globalIconScale, setGlobalIconScale] = useState(0.5);
  const [siteCategoryIcons, setSiteCategoryIcons] = useState({});
  const [siteIcon, setSiteIcon] = useState({ ...DEFAULT_SITE_ICON });

  // Search & Filtering from Top Toolbar
  const [searchTerm, setSearchTerm] = useState('');
  const [filterColumn, setFilterColumn] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [focusedSite, setFocusedSite] = useState(null);

  // Visibility switches
  const [visibility, setVisibility] = useState({
    siteMarkers: true,
    beams: true,
    siteLabels: true,
    cellLabels: false,
  });

  // Calculate & Draw Animation state
  const [hasDrawn, setHasDrawn] = useState(false);
  const [originalMode, setOriginalMode] = useState(false);
  const hasOriginalGIS = useMemo(() => data.some((row) => row[GIS_FEATURE]?.geometries?.length), [data]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawProgress, setDrawProgress] = useState(0);
  const [drawTimestamp, setDrawTimestamp] = useState(0);


  // Initialize Go WASM
  useEffect(() => {
    initWasm().then((ready) => {
      setWasmActive(ready);
    });
  }, []);

  // Filtered dataset (filtered only by selected column + value; search box locates without filtering)
  const filteredData = useMemo(() => {
    if (!filterColumn || !filterValue) return data;
    return data.filter((row) => String(row[filterColumn] ?? '').trim() === filterValue);
  }, [data, filterColumn, filterValue]);

  const uniqueFilterValues = useMemo(() => {
    if (!filterColumn || !data.length) return [];
    return [...new Set(data.map((r) => String(r[filterColumn] ?? '').trim()))]
      .filter((v) => v !== '')
      .sort();
  }, [data, filterColumn]);

  const popupHeaders = useMemo(
    () => headers.filter((h) => String(h).trim() && String(h).trim() !== '#'),
    [headers]
  );

  // Trigger map draw on the next animation frame without artificial delay
  useEffect(() => {
    if (!isDrawing) return;
    setDrawProgress(50);
    const frame = requestAnimationFrame(() => {
      setDrawProgress(100);
      setIsDrawing(false);
      setHasDrawn(true);
      setDrawTimestamp(Date.now());
    });
    return () => cancelAnimationFrame(frame);
  }, [isDrawing]);

  // Handle file data upload & smart column matching
  const handleDataLoaded = (validRows, validCols, name) => {
    setData(validRows);
    setHeaders(validCols);
    setFileName(name || 'Uploaded File');
    setBeamMode('default');
    setRadiusMode('default');
    setColorMode('default');
    setSiteColorMode('default');
    // Require explicit "Calculate & Draw" before showing anything on the map.
    // Previously this auto-set hasDrawn=true, which made the Calculate
    // button appear to do nothing (and hid mapping errors).
    setHasDrawn(false);
    const hasGeometry = validRows.some((row) => row[GIS_FEATURE]?.geometries?.length);
    setOriginalMode(hasGeometry);
    setImportProgress(hasGeometry ? { phase: 'render', label: 'Drawing GIS on map', name } : null);
    setIsDrawing(false);
    setDrawProgress(0);
    setDrawTimestamp(hasGeometry ? Date.now() : 0);

    const newMapping = {
      SiteName: '',
      SectorName: '',
      Longitude: '',
      Latitude: '',
      Azimuth: '',
      BeamCategory: '',
      RadiusCategory: '',
      ColorCode: '',
      SiteColorColumn: '',
      sitePopupCols: [...validCols],
      sectorPopupCols: [...validCols],
    };

    const matchCol = (patterns) => {
      return validCols.find((col) => {
        const lower = col.toLowerCase().replace(/[^a-z0-9]/g, '');
        return patterns.some((p) => lower.includes(p));
      });
    };

    newMapping.SiteName = matchCol(['sitename', 'siteid', 'site', 'enodeb', 'gnb', 'bts']) || '';
    newMapping.SectorName = matchCol(['cellname', 'cellid', 'sectorname', 'sectorid', 'cell', 'sector']) || '';
    newMapping.Longitude = matchCol(['longitude', 'long', 'lon', 'lng']) || '';
    newMapping.Latitude = matchCol(['latitude', 'lat']) || '';
    newMapping.Azimuth = matchCol(['azimuth', 'azim', 'dir', 'heading']) || '';
    newMapping.BeamCategory = matchCol(['beamwidth', 'beam', 'bw', 'hbw']) || '';
    newMapping.RadiusCategory = matchCol(['radius', 'rad', 'dist', 'distance']) || '';
    newMapping.ColorCode = matchCol(['band', 'color', 'tech', 'frequency', 'freq', 'operator']) || '';
    newMapping.SiteColorColumn = matchCol(['sitecolor', 'markercolor', 'towercolor', 'band', 'color', 'status', 'type']) || '';

    setMapping(newMapping);
  };

  const getUniqueValues = useCallback(
    (col) => {
      if (!col) return [];
      const values = new Set();
      data.forEach((row) => {
        if (row[col] !== undefined && row[col] !== null) {
          const valStr = String(row[col]).trim();
          if (valStr !== '') values.add(valStr);
        }
      });
      return Array.from(values).sort();
    },
    [data]
  );

  const updateLegend = (type, category, value) => {
    setLegends((prev) => ({
      ...prev,
      [type]: { ...prev[type], [category]: value },
    }));
  };

  const sameLegendSource = (type, column) => {
    const previous = legendSources.current[type];
    legendSources.current[type] = { column, data };
    return previous?.column === column && previous?.data === data;
  };

  // Sync category legends with the selected column, not all previous columns.
  useEffect(() => {
    if (beamMode === 'default') return;
    const unique = getUniqueValues(mapping.BeamCategory);
    const same = sameLegendSource('beam', mapping.BeamCategory);
    setLegends((prev) => ({ ...prev, beam: reconcileLegend(unique, same ? prev.beam : {}, (val) => numericCategoryDefault(val, defaultBeamwidth)) }));
  }, [mapping.BeamCategory, data, defaultBeamwidth, getUniqueValues, beamMode]);

  useEffect(() => {
    if (radiusMode === 'default') return;
    const unique = getUniqueValues(mapping.RadiusCategory);
    const same = sameLegendSource('radius', mapping.RadiusCategory);
    setLegends((prev) => ({ ...prev, radius: reconcileLegend(unique, same ? prev.radius : {}, (val) => numericCategoryDefault(val, defaultRadius)) }));
  }, [mapping.RadiusCategory, data, defaultRadius, getUniqueValues, radiusMode]);

  useEffect(() => {
    if (colorMode !== 'category') return;
    const unique = getUniqueValues(mapping.ColorCode);
    const same = sameLegendSource('color', mapping.ColorCode);
    const localPalette = [
      '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
      '#ec4899', '#06b6d4', '#84cc16', '#64748b', '#3b82f6',
    ];
    setLegends((prev) => ({ ...prev, color: reconcileLegend(unique, same ? prev.color : {}, (_, i) => localPalette[i % localPalette.length]) }));
  }, [mapping.ColorCode, data, getUniqueValues, colorMode]);

  useEffect(() => {
    if (siteColorMode === 'default') return;
    const categories = getUniqueValues(mapping.SiteColorColumn);
    const same = sameLegendSource('siteColor', mapping.SiteColorColumn);
    setSiteCategoryIcons((previous) => assignCategoryIcons(categories, same ? previous : {}));
    setLegends((previous) => ({
      ...previous,
      siteColor: reconcileLegend(categories, same ? previous.siteColor : {}, () => '#ffffff'),
    }));
  }, [mapping.SiteColorColumn, data, getUniqueValues, siteColorMode]);

  // Trigger KMZ Export
  const handleExportKMZ = async () => {
    if (exportInFlight.current) return;
    exportInFlight.current = true;
    setExportError('');
    setExportProgress({ phase: 'Preparing KMZ', percent: 0 });
    try {
      await exportKMZ({
        inputFilename: fileName,
        filteredData: hasDrawn ? filteredData : data,
        mapping,
        legends,
        globalIconScale,
        kmlIconConfig: { ...siteIcon, color: defaultSiteColor, scale: 1 },
        siteCategoryIcons,
        defaultBeamwidth,
        defaultRadius,
        beamMode,
        radiusMode,
        defaultSectorColor,
        defaultSiteColor,
        siteColorMode,
        colorMode,
        colorRanges,
        opacity,
        visibility,
      }, setExportProgress);
    } catch (error) {
      setExportError(error.message || 'KMZ export failed. Please try again.');
    } finally {
      exportInFlight.current = false;
      setExportProgress(null);
    }
  };

  // Clear All Data
  const handleClearData = () => {
    setShowPreview(false);
    if (window.confirm('Are you sure you want to clear all loaded data and reset the map?')) {
      setData([]);
      setOriginalMode(false);
      setHeaders([]);
      setFileName('');
      setBeamMode('default');
      setRadiusMode('default');
      setColorMode('default');
      setSiteColorMode('default');
      setSearchTerm('');
      setFilterColumn('');
      setFilterValue('');
      setFocusedSite(null);
      setHasDrawn(false);
      setIsDrawing(false);
      setDrawProgress(0);
      setActiveTab('source');
    }
  };

  return (
    <div className="app-shell">
      {/* Top Header */}
      <Header
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
        wasmActive={wasmActive}
      />

      {/* Main Workspace */}
      <div className="workspace">
        {!sidebarCollapsed && <button type="button" className="sidebar-backdrop" aria-label="Close settings" onClick={() => setSidebarCollapsed(true)} />}
        {/* Left Sidebar */}
        <aside id="settings-sidebar" className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`} inert={sidebarCollapsed ? '' : undefined}>
          <div className="tabs">
            <button
              type="button"
              className={activeTab === 'source' ? 'active' : ''}
              onClick={() => setActiveTab('source')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
              File Input
            </button>
            <button
              type="button"
              className={activeTab === 'fields' ? 'active' : ''}
              onClick={() => setActiveTab('fields')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18"></rect><line x1="9" y1="3" x2="9" y2="21"></line><line x1="15" y1="3" x2="15" y2="21"></line></svg>
              Fields
            </button>
            <button
              type="button"
              className={activeTab === 'style' ? 'active' : ''}
              onClick={() => setActiveTab('style')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"></path><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"></circle><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"></circle><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"></circle><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"></circle></svg>
              Style
            </button>
            <button
              type="button"
              className={activeTab === 'export' ? 'active' : ''}
              onClick={() => setActiveTab('export')}
            >
              <Download size={16} aria-hidden="true" />
              Export
            </button>
          </div>

          {/* Scrollable Tab Panels */}
          <div className="sidebar-scroll custom-scroll">
            <div hidden={activeTab !== 'source'}>
              <UploadTab
                data={data}
                headers={headers}
                fileName={fileName}
                savedMeasurements={savedMeasurements}
                onToggleMeasurement={(id) => setSavedMeasurements((previous) => previous.map((item) => item.id === id ? { ...item, visible: item.visible === false } : item))}
                onRemoveMeasurement={(id) => setSavedMeasurements((previous) => previous.filter((item) => item.id !== id))}
                onEditMeasurement={(id, changes) => {
                  const item = savedMeasurements.find(feature => feature.id === id);
                  if (!item) return;
                  const updated = { ...item, ...changes };
                  setSavedMeasurements(previous => previous.map(feature => feature.id === id ? { ...feature, ...changes } : feature));
                  if (updated.visible !== false) setMeasurementFocus({ ...updated, timestamp: Date.now() });
                }}
                onZoomMeasurement={(item) => { setMeasurementFocus({ ...item, timestamp: Date.now() }); setMapTool(null); }}
                showPreview={showPreview}
                setShowPreview={setShowPreview}
                onDataLoaded={handleDataLoaded}
                loading={loading}
                importProgress={importProgress}
                setImportProgress={setImportProgress}
                onClearData={handleClearData}
              />
            </div>

            {activeTab === 'fields' && (
              <ColumnsTab
                headers={headers}
                mapping={mapping}
                setMapping={setMapping}
                popupHeaders={popupHeaders}
              />
            )}

            {activeTab === 'style' && (
              <StyleTab
                baseMap={baseMap}
                setBaseMap={setBaseMap}
                defaultBeamwidth={defaultBeamwidth}
                setDefaultBeamwidth={setDefaultBeamwidth}
                defaultRadius={defaultRadius}
                setDefaultRadius={setDefaultRadius}
                defaultSectorColor={defaultSectorColor}
                setDefaultSectorColor={setDefaultSectorColor}
                defaultSiteColor={defaultSiteColor}
                setDefaultSiteColor={setDefaultSiteColor}
                siteColorMode={siteColorMode}
                setSiteColorMode={setSiteColorMode}
                globalIconScale={globalIconScale}
                setGlobalIconScale={setGlobalIconScale}
                siteIcon={siteIcon}
                siteCategoryIcons={siteCategoryIcons}
                onCategoryIconChange={(category, config) => {
                  setSiteCategoryIcons((previous) => ({ ...previous, [category]: { ...config, colorIsCustom: true } }));
                  updateLegend('siteColor', category, config.color);
                }}
                onSiteIconChange={(config) => {
                  setSiteIcon({ type: config.type, url: config.url, name: config.name, opacity: config.opacity });
                  setDefaultSiteColor(config.color);
                  setGlobalIconScale(config.scale);
                }}
                opacity={opacity}
                setOpacity={setOpacity}
                mapping={mapping}
                setMapping={setMapping}
                headers={headers}
                beamMode={beamMode}
                setBeamMode={setBeamMode}
                radiusMode={radiusMode}
                setRadiusMode={setRadiusMode}
                legends={legends}
                updateLegend={updateLegend}
                colorMode={colorMode}
                setColorMode={setColorMode}
                colorRanges={colorRanges}
                setColorRanges={setColorRanges}
                visibility={visibility}
                setVisibility={setVisibility}
              />
            )}

            {activeTab === 'export' && (
              <FilterTab
                dataLength={loading ? 0 : data.length}
                isDrawing={isDrawing}
                drawProgress={drawProgress}
                hasDrawn={hasDrawn}
                originalMode={originalMode}
                hasOriginalGIS={hasOriginalGIS}
                onRestoreOriginal={() => { setOriginalMode(true); setHasDrawn(false); setDrawTimestamp(Date.now()); }}
                onCalculateAndDraw={() => {
                  if (isDrawing || data.length === 0) return;
                  if (!mapping.Latitude || !mapping.Longitude) {
                    alert(
                      'Please map Latitude and Longitude columns first (Fields tab) before calculating.'
                    );
                    setActiveTab('fields');
                    return;
                  }
                  setOriginalMode(false);
                  setIsDrawing(true);
                }}
                onExportKMZ={handleExportKMZ}
                exportProgress={exportProgress}
                exportError={exportError}
                onClearData={handleClearData}
              />
            )}
          </div>
        </aside>

        {/* Right Main Map Workspace */}
        <main className={`map-workspace${showPreview && data.length > 0 ? ' has-data-preview' : ''}`}>
          {/* Top Map Toolbar (Search & Filter) */}
          <MapToolbar
            baseMap={baseMap}
            setBaseMap={value => { setBaseMap(value); }}
            mapTool={mapTool}
            setMapTool={value => { setMapTool(value); }}
            onNavigate={action => { setNavigationCommand(previous => ({ action, sequence: (previous?.sequence || 0) + 1 })); }}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            headers={headers}
            filterColumn={filterColumn}
            setFilterColumn={setFilterColumn}
            filterValue={filterValue}
            setFilterValue={setFilterValue}
            uniqueFilterValues={uniqueFilterValues}
            data={data}
            filteredData={filteredData}
            mapping={mapping}
            onSelectSite={(item) => { setFocusedSite({ ...item, _ts: Date.now() }); }}
          />

          {/* Map Frame */}
          <div className="map-frame" id="workspace-map-panel" role="region" aria-label="Map">
            <MapView
              baseMap={baseMap}
              savedMeasurements={savedMeasurements}
              measurementFocus={measurementFocus}
              onSaveMeasurement={handleSaveMeasurement}
              mapTool={mapTool}
              setMapTool={setMapTool}
              navigationCommand={navigationCommand}
              data={filteredData}
              mapping={mapping}
              legends={legends}
              opacity={opacity}
              iconScale={globalIconScale}
              siteIcon={siteIcon}
              siteCategoryIcons={siteCategoryIcons}
              defaultBeamwidth={defaultBeamwidth}
              defaultRadius={defaultRadius}
              beamMode={beamMode}
              radiusMode={radiusMode}
              defaultSiteColor={defaultSiteColor}
              siteColorMode={siteColorMode}
              defaultSectorColor={defaultSectorColor}
              visibility={visibility}
              colorMode={colorMode}
              colorRanges={colorRanges}
              focusedSite={focusedSite}
              drawTimestamp={drawTimestamp}
              hasDrawn={hasDrawn}
              originalMode={originalMode}
              onOriginalRenderReady={finishOriginalImport}
            />
          </div>
          {showPreview && data.length > 0 && <div className="workspace-data-panel"><DataPreview data={data} headers={headers} onClose={() => setShowPreview(false)} /></div>}
        </main>
      </div>
    </div>
  );
};
