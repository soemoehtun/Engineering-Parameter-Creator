import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Bundle the MapLibre worker with Vite and point MapLibre at it explicitly.
// Without this, MapLibre resolves the worker as
// new URL('./maplibre-gl-worker.mjs', import.meta.url), which 404s in both
// `vite dev` (optimizer dir) and `vite build` (file never emitted to dist).
// A dead worker means GeoJSON setData() never takes effect -> no beams/markers.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { X } from 'lucide-react';
import { SpaceBackground } from './SpaceBackground';
import { MapTools } from './MapTools';
import { MapNavigation } from './MapNavigation';
import { getMapMarkerStyles, siteMarkerKey, DEFAULT_SITE_ICON } from '../../utils/siteMarkers';
import { calculateSectorGeoJsonRing, evaluateRangeMatch } from '../../utils/geo';
import { GIS_FEATURE, prepareOriginalRenderData, visibleOriginalFeatures } from '../../utils/gisAppearance';

if (typeof maplibregl.setWorkerUrl === 'function' && !maplibregl.getWorkerUrl()) {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}

const SATELLITE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const TERRAIN_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
const MAP_LABEL_SIZE = ['interpolate', ['linear'], ['zoom'], 10, 11, 16, 14];
const MAP_LABEL_PAINT = {
  'text-color': '#ffffff',
  'text-halo-color': '#000000',
  'text-halo-width': 1.25,
  'text-halo-blur': 0.25,
};

const matchMarkerStyle = (styles, value, fallback) => styles?.length
  ? ['match', ['get', 'markerCategory'], ...styles.flatMap((style) => [style.key, value(style)]), fallback]
  : fallback;

const applyMapAppearance = (map, { opacity, iconScale, visibility, markerStyles }, iconsReady = false) => {
  if (!map.getLayer('ep-sites-circle')) return;
  const size = matchMarkerStyle(markerStyles, (style) => style.scale ?? 1, 1);
  const alpha = matchMarkerStyle(markerStyles, (style) => (style.type === 'none' ? 0 : (style.opacity ?? 100) / 100), 1);
  const type = matchMarkerStyle(markerStyles, (style) => style.type === 'ge_icon' && !iconsReady ? 'vector' : style.type || 'vector', 'vector');
  map.setPaintProperty('ep-beams-fill', 'fill-opacity', Math.max(0, Math.min(1, opacity / 100)));
  map.setPaintProperty('ep-sites-circle', 'circle-radius', ['*', Math.max(4, 7 * (iconScale || 1)), size]);
  map.setPaintProperty('ep-sites-circle', 'circle-opacity', alpha);
  map.setPaintProperty('ep-sites-circle', 'circle-color', matchMarkerStyle(markerStyles, (style) => style.color || '#ffffff', '#ffffff'));
  map.setPaintProperty('ep-sites-circle', 'circle-stroke-opacity', alpha);
  map.setFilter('ep-sites-circle', ['==', type, 'vector']);
  if (map.getLayer('ep-sites-icons')) {
    map.setPaintProperty('ep-sites-icons', 'icon-opacity', alpha);
    map.setLayoutProperty('ep-sites-icons', 'icon-size', ['*', .5 * (iconScale || 1), size]);
    map.setFilter('ep-sites-icons', ['==', type, 'ge_icon']);
  }
  const display = (enabled) => enabled !== false ? 'visible' : 'none';
  map.setLayoutProperty('ep-beams-fill', 'visibility', display(visibility?.beams));
  map.setLayoutProperty('ep-sites-circle', 'visibility', display(visibility?.siteMarkers));
  if (map.getLayer('ep-sites-icons')) map.setLayoutProperty('ep-sites-icons', 'visibility', iconsReady ? display(visibility?.siteMarkers) : 'none');
  map.setLayoutProperty('ep-sites-labels', 'visibility', visibility?.siteLabels ? 'visible' : 'none');
  map.setLayoutProperty('ep-cell-labels', 'visibility', visibility?.cellLabels ? 'visible' : 'none');
};

export const MapView = ({
  baseMap = 'satellite',
  savedMeasurements,
  measurementFocus,
  onSaveMeasurement,
  mapTool,
  setMapTool,
  navigationCommand,
  data = [],
  mapping = {},
  legends = {},
  opacity = 50,
  iconScale = 1.0,
  siteIcon = DEFAULT_SITE_ICON,
  siteCategoryIcons = {},
  defaultBeamwidth = 65,
  defaultRadius = 120,
  beamMode = 'default',
  radiusMode = 'default',
  defaultSiteColor = '#ffffff',
  siteColorMode = 'default',
  defaultSectorColor = '#0ea5e9',
  visibility = { siteMarkers: true, beams: true, siteLabels: true, cellLabels: false },
  colorMode = 'default',
  colorRanges = [],
  focusedSite = null,
  drawTimestamp = 0,
  hasDrawn = false,
  originalMode = false,
  onOriginalRenderReady,
}) => {
  const containerRef = useRef(null);
  const mapInst = useRef(null);
  const [selectedFeature, setSelectedFeature] = useState(null);
  const selectedFeatureRef = useRef(null);
  selectedFeatureRef.current = selectedFeature;
  const [mapReady, setMapReady] = useState(false);
  const boundsRef = useRef(null);
  const hasFittedRef = useRef(false);
  const prevDataLenRef = useRef(0);
  const lastDrawnTimestampRef = useRef(0);
  const styleLoadedRef = useRef(false);
  const rowsRef = useRef([]);
  const iconReadyRef = useRef(false);
  const iconCacheRef = useRef(new Map());
  const spriteIdsRef = useRef([]);
  const originalSpritesRef = useRef(new Map());
  const [iconError, setIconError] = useState('');
  // Always-fresh mapping for popup content (init effect closures would go stale)
  const mappingRef = useRef(mapping);
  mappingRef.current = mapping;
  const markerStyles = useMemo(() => getMapMarkerStyles({ siteIcon, siteCategoryIcons, siteColorMode, legends, defaultSiteColor }),
    [siteIcon, siteCategoryIcons, siteColorMode, legends.siteColor, defaultSiteColor]);
  const appearanceRef = useRef({ opacity, iconScale, visibility, markerStyles });
  appearanceRef.current = { opacity, iconScale, visibility, markerStyles };


  const selectFeature = (title, rowData, kind, coordinates) => {
    const currentMapping = mappingRef.current || {};
    const longitude = Number(rowData?.[currentMapping.Longitude]);
    const latitude = Number(rowData?.[currentMapping.Latitude]);
    setSelectedFeature({ title: title || kind, rowData, kind,
      coordinates: Number.isFinite(latitude) && Number.isFinite(longitude)
        ? [longitude, latitude] : coordinates });
  };

  useEffect(() => { setSelectedFeature(null); }, [data, drawTimestamp, hasDrawn, originalMode]);

  const activeBaseMap = useRef('satellite');
  useEffect(() => {
    const map = mapInst.current;
    if (!mapReady || !map || !navigationCommand) return;
    switch (navigationCommand.action) {
      case 'zoom-in': map.zoomIn({ duration: 250 }); break;
      case 'zoom-out': map.zoomOut({ duration: 250 }); break;
      case 'north': map.easeTo({ bearing: 0, pitch: 0, duration: 350 }); break;
      case 'center': {
        const bounds = new maplibregl.LngLatBounds();
        if (boundsRef.current) bounds.extend(boundsRef.current);
        for (const feature of savedMeasurements || []) {
          if (feature.visible !== false) for (const coordinate of feature.coordinates) bounds.extend(coordinate);
        }
        if (bounds.isEmpty()) map.easeTo({ center: [96.1951, 16.8661], zoom: 11, bearing: 0, pitch: 0, duration: 400 });
        else map.fitBounds(bounds, { padding: 50, maxZoom: 16, duration: 400 });
        break;
      }
    }
  }, [mapReady, navigationCommand]);
  // Dim the light raster basemaps only; telecom geometry and satellite imagery
  // retain their original colors. Respond to the persisted UI theme instantly.
  useEffect(() => {
    if (!mapReady) return;
    const map = mapInst.current;
    const applyTheme = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      for (const id of ['osm-layer', 'terrain-layer']) {
        if (!map?.getLayer(id)) continue;
        map.setPaintProperty(id, 'raster-brightness-min', dark ? .08 : 0);
        map.setPaintProperty(id, 'raster-brightness-max', dark ? .46 : 1);
        map.setPaintProperty(id, 'raster-saturation', dark ? -.7 : 0);
      }
    };
    applyTheme();
    const observer = new MutationObserver(applyTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, [mapReady]);
  useEffect(() => {
    if (!mapReady) return;
    const map = mapInst.current;
    const styles = ['satellite', 'osm', 'terrain'];
    styles.forEach((style) => {
      map.setLayoutProperty(`${style}-layer`, 'visibility', style === activeBaseMap.current || style === baseMap ? 'visible' : 'none');
      map.setPaintProperty(`${style}-layer`, 'raster-opacity', style === activeBaseMap.current ? 1 : 0);
    });
    const finish = () => {
      if (!map.isSourceLoaded(`${baseMap}-tiles`)) return;
      styles.forEach((style) => {
        map.setPaintProperty(`${style}-layer`, 'raster-opacity', 1);
        map.setLayoutProperty(`${style}-layer`, 'visibility', style === baseMap ? 'visible' : 'none');
      });
      activeBaseMap.current = baseMap;
      map.off('sourcedata', finish);
    };
    map.on('sourcedata', finish);
    finish();
    return () => map.off('sourcedata', finish);
  }, [baseMap, mapReady]);

  // Initialize base layers once so switching preserves measurements and sectors.
  useEffect(() => {
    if (!containerRef.current || mapInst.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      center: [96.1951, 16.8661],
      zoom: 11,
      minZoom: 0,
      maxZoom: 20,
      maxPitch: 60,
      renderWorldCopies: false,
      attributionControl: false,
      style: {
        version: 8,
        projection: { type: 'globe' },
        sky: {
          'sky-color': '#050811', 'horizon-color': '#75b6f3', 'fog-color': '#b4d3e8',
          'sky-horizon-blend': .5, 'horizon-fog-blend': .6, 'fog-ground-blend': .1,
          'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0],
        },
        glyphs: 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf',
        sources: {
          'osm-tiles': {
            type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256, maxzoom: 19,
            attribution: '&copy; OpenStreetMap contributors',
          },
          'terrain-tiles': {
            type: 'raster',
            tiles: [TERRAIN_URL],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Tiles &copy; Esri',
          },
          'satellite-tiles': {
            type: 'raster',
            tiles: [SATELLITE_URL],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Tiles &copy; Esri',
          },
        },
        layers: [
          { id: 'osm-layer', type: 'raster', source: 'osm-tiles', layout: { visibility: 'none' } },
          { id: 'terrain-layer', type: 'raster', source: 'terrain-tiles', layout: { visibility: 'none' } },
          {
            id: 'satellite-layer',
            type: 'raster',
            source: 'satellite-tiles',
          },
        ],
      },
    });

    map.on('load', () => {
      styleLoadedRef.current = true;
      setMapReady(true);
      // 1. Telecom Sector Beams Source & Layers
      map.addSource('ep-beams-source', {
        type: 'geojson',
        tolerance: 0.5,
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'ep-beams-fill',
        type: 'fill',
        source: 'ep-beams-source',
        // Larger sectors render first so shorter radii stay visible on top.
        layout: { 'fill-sort-key': ['-', ['get', 'radius']] },
        paint: {
          // Suppress automatic edge strokes that show through overlapping fills.
          'fill-antialias': false,
          'fill-color': ['get', 'color'],
          'fill-opacity': Math.max(0.08, Math.min(1.0, (opacity || 50) / 100)),
        },
      });

      map.addLayer({
        id: 'ep-cell-labels',
        type: 'symbol',
        source: 'ep-beams-source',
        layout: {
          'text-field': ['get', 'sector'],
          'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
          'text-size': MAP_LABEL_SIZE,
          'text-anchor': 'center',
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          visibility: visibility?.cellLabels ? 'visible' : 'none',
        },
        paint: { ...MAP_LABEL_PAINT },
      });

      // 2. Site Markers Source & Layers
      map.addSource('ep-sites-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      const baseRadius = Math.max(3, 5 * (iconScale || 1.0));

      map.addLayer({
        id: 'ep-sites-circle',
        type: 'circle',
        source: 'ep-sites-source',
        paint: {
          'circle-radius': baseRadius,
          'circle-color': ['get', 'color'],
          'circle-opacity': 1.0,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': 1,
        },
      });

      map.addLayer({
        id: 'ep-sites-icons', type: 'symbol', source: 'ep-sites-source',
        layout: {
          'icon-image': '', 'icon-size': .5, 'icon-anchor': 'bottom',
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
          visibility: 'none',
        },
      });

      // Site Labels Symbol Layer
      map.addLayer({
        id: 'ep-sites-labels',
        type: 'symbol',
        source: 'ep-sites-source',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
          'text-size': MAP_LABEL_SIZE,
          'text-anchor': 'left',
          'text-offset': [0.55, 0],
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          visibility: visibility?.siteLabels ? 'visible' : 'none',
        },
        paint: { ...MAP_LABEL_PAINT },
      });

      // Original imported geometry is rendered independently of recalculated sectors.
      map.addSource('ep-original-gis', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ep-original-overview-source', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'ep-original-fill', type: 'fill', source: 'ep-original-gis', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['get', 'fillColor'], 'fill-opacity': ['get', 'fillOpacity'] } });
      map.addLayer({ id: 'ep-original-line', type: 'line', source: 'ep-original-gis', filter: ['in', ['geometry-type'], ['literal', ['LineString', 'Polygon']]], paint: { 'line-color': ['get', 'lineColor'], 'line-opacity': ['get', 'lineOpacity'], 'line-width': ['get', 'lineWidth'] } });
      map.addLayer({ id: 'ep-original-point', type: 'circle', source: 'ep-original-gis', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'iconId'], '']], paint: { 'circle-color': ['get', 'markerColor'], 'circle-opacity': ['get', 'markerOpacity'], 'circle-radius': ['*', 5, ['get', 'markerScale']] } });
      map.addLayer({ id: 'ep-original-icon', type: 'symbol', source: 'ep-original-gis', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'iconId'], '']], layout: { 'icon-image': ['get', 'iconId'], 'icon-size': ['*', .5, ['get', 'markerScale']], 'icon-allow-overlap': true, 'icon-anchor': 'center' }, paint: { 'icon-opacity': ['get', 'markerOpacity'] } });
      map.addLayer({ id: 'ep-original-label', type: 'symbol', source: 'ep-original-gis', layout: { 'text-field': ['get', 'label'], 'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'], 'text-size': ['*', 11, ['get', 'labelScale']], 'text-anchor': 'bottom', 'text-offset': [0, -0.5] }, paint: { 'text-color': ['get', 'labelColor'], 'text-opacity': ['get', 'labelOpacity'], 'text-halo-color': '#333333', 'text-halo-width': 1 } });
      map.addLayer({ id: 'ep-original-overview', type: 'circle', source: 'ep-original-overview-source', maxzoom: 13, paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2, 8, 3, 12, 3], 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 0, .85, 11, .85, 13, 0], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': .7, 'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 0, .8, 11, .8, 13, 0] } });

      // Resolve attributes only when selected; keep full rows out of map tiles.
      map.on('click', (event) => {
        const features = map.queryRenderedFeatures(event.point, {
          layers: ['ep-original-icon', 'ep-original-point', 'ep-original-overview', 'ep-original-fill', 'ep-original-line', 'ep-sites-icons', 'ep-sites-circle', 'ep-beams-fill'],
        });
        const origHits = features.filter((item) => item.layer.id.startsWith('ep-original-'));
        if (origHits.length > 0 && !features.some((item) => item.layer.id === 'ep-sites-icons' || item.layer.id === 'ep-sites-circle')) {
          // Prefer direct point hits over polygons/lines and cycle overlapping features.
          const pointHits = origHits.filter((item) => item.layer.id === 'ep-original-icon' || item.layer.id === 'ep-original-point');
          const pool = pointHits.length > 0 ? pointHits : origHits;
          const unique = [];
          const seenRow = new Set();
          for (const item of pool) {
            const p = item.properties || {};
            const rowIndex = Number(p.rowIndex);
            if (!Number.isFinite(rowIndex) || seenRow.has(rowIndex)) continue;
            const rowData = rowsRef.current[rowIndex];
            if (!rowData) continue;
            seenRow.add(rowIndex);
            const isPoint = item.layer.id === 'ep-original-icon' || item.layer.id === 'ep-original-point';
            const color = isPoint
              ? (p.markerColor || '#6366f1')
              : (p.color || p.fillColor || p.lineColor || '#0ea5e9');
            unique.push({
              title: String(p.name || rowData.SiteName || `Feature ${rowIndex + 1}`),
              kind: String(p.kind || 'Feature'),
              color: String(color),
              rowIndex,
              rowData,
            });
          }
          if (unique.length > 0) {
            const curRow = selectedFeatureRef.current?.isOriginalGis ? selectedFeatureRef.current.rowIndex : undefined;
            const curIdx = curRow !== undefined ? unique.findIndex((u) => u.rowIndex === curRow) : -1;
            const pick = curIdx >= 0 && unique.length > 1 ? unique[(curIdx + 1) % unique.length] : unique[0];
            const original = pick.rowData[GIS_FEATURE];
            let entries = Array.isArray(original?.ownEntries) ? original.ownEntries : [];
            const sectorGroups = Array.isArray(original?.sectorGroups) ? original.sectorGroups : [];
            if (!entries.length && !sectorGroups.length) {
              entries = Object.entries(pick.rowData)
                .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
                .map(([k, v]) => [k, String(v)]);
            }
            setSelectedFeature({
              title: pick.title,
              kind: pick.kind,
              color: pick.color,
              rowIndex: pick.rowIndex,
              rowData: pick.rowData,
              isOriginalGis: true,
              entries,
              sectorGroups,
              coordinates: [event.lngLat.lng, event.lngLat.lat],
            });
            return;
          }
        }
        const feature = features.find((item) => item.layer.id === 'ep-sites-icons' || item.layer.id === 'ep-sites-circle') || features[0];
        if (!feature) return;
        const properties = feature.properties || {};
        const rowData = rowsRef.current[properties.rowIndex];
        if (!rowData) return;
        const isSite = feature.layer.id === 'ep-sites-circle' || feature.layer.id === 'ep-sites-icons';
        selectFeature(isSite ? properties.name : properties.sector || properties.name,
          rowData, isSite ? 'Site' : 'Sector',
          isSite ? feature.geometry.coordinates.slice() : [event.lngLat.lng, event.lngLat.lat]);
      });
      applyMapAppearance(map, appearanceRef.current);

      // Hover Pointer Cursors
      map.on('mouseenter', 'ep-sites-icons', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'ep-sites-icons', () => { map.getCanvas().style.cursor = ''; });
      map.on('mouseenter', 'ep-sites-circle', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'ep-sites-circle', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('mouseenter', 'ep-beams-fill', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'ep-beams-fill', () => {
        map.getCanvas().style.cursor = '';
      });
    });

    mapInst.current = map;

    // ResizeObserver for reliable responsive canvas sizing
    const observer = new ResizeObserver(() => {
      map.resize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapInst.current = null;
      styleLoadedRef.current = false;
      hasFittedRef.current = false;
    };
  }, []);

  // Update Data Sources & Geometry Layers
  // Gated by `hasDrawn`: nothing is rendered until the user clicks
  // "Calculate & Draw" (which bumps `drawTimestamp`).
  useEffect(() => {
    const map = mapInst.current;
    if (!map) return;

    const clearSources = (clearOriginal = true) => {
      try {
        const beamsSource = map.getSource('ep-beams-source');
        const sitesSource = map.getSource('ep-sites-source');
        if (beamsSource) beamsSource.setData({ type: 'FeatureCollection', features: [] });
        if (sitesSource) sitesSource.setData({ type: 'FeatureCollection', features: [] });
        if (clearOriginal) {
          map.getSource('ep-original-gis')?.setData({ type: 'FeatureCollection', features: [] });
          map.getSource('ep-original-overview-source')?.setData({ type: 'FeatureCollection', features: [] });
        }
      } catch {}
      rowsRef.current = [];
      boundsRef.current = null;
    };

    // Large imports use a lightweight overview first. Exact geometry is loaded
    // for the buffered viewport when zoomed in, instead of tiling the whole file.
    if (originalMode) {
      let cancelled = false;
      let frame = 0;
      let initialFrame = 0;
      let awaitSource = null;
      let revision = 0;
      let currentFeatures = null;
      let prepared = null;
      const finishInitial = (sourceId, work) => {
        Promise.resolve(work).then(() => {
          if (cancelled || mapInst.current !== map) return;
          const check = () => {
            if (!map.isSourceLoaded(sourceId)) return;
            map.off('sourcedata', check);
            awaitSource = null;
            onOriginalRenderReady?.();
          };
          awaitSource = check;
          map.on('sourcedata', check);
          check();
        }).catch(() => {
          if (cancelled || mapInst.current !== map) return;
          setIconError('GIS rendering could not finish. Try importing the file again.');
          onOriginalRenderReady?.();
        });
      };
      const overviewVisible = (visible) => {
        map.setLayoutProperty('ep-original-overview', 'visibility', visible ? 'visible' : 'none');
      };

      const setDetails = (features) => {
        if (currentFeatures && currentFeatures.length === features.length &&
          features.every((feature, i) => feature === currentFeatures[i])) return;
        currentFeatures = features;
        const currentRevision = ++revision;
        const iconGroups = new Map();
        const collection = { type: 'FeatureCollection', features: features.map((feature) => {
          const { markerImage: image, markerHref, ...properties } = feature.properties;
          properties.iconId = '';
          if (image && ['Point', 'MultiPoint'].includes(feature.geometry.type) && properties.markerScale > 0 && properties.markerOpacity > 0) {
            const signature = `${image}|${properties.markerColor}`;
            const cached = originalSpritesRef.current.get(signature);
            if (cached && map.hasImage(cached)) properties.iconId = cached;
            else {
              let group = iconGroups.get(signature);
              if (!group) { group = { image, color: properties.markerColor, features: [] }; iconGroups.set(signature, group); }
              group.features.push(properties);
            }
          }
          return { ...feature, properties };
        }) };
        const dataReady = map.getSource('ep-original-gis')?.setData(collection);
        if (!iconGroups.size) return dataReady;
        Promise.all([...iconGroups].map(async ([key, group]) => {
          try {
            let id = originalSpritesRef.current.get(key);
            if (!id || !map.hasImage(id)) {
              const { data: image } = await map.loadImage(group.image);
              if (cancelled || mapInst.current !== map || currentRevision !== revision) return false;
              // Another request may have populated the same sprite while loading.
              id = originalSpritesRef.current.get(key);
              if (!id || !map.hasImage(id)) {
                const canvas = document.createElement('canvas');
                canvas.width = image.width; canvas.height = image.height;
                const context = canvas.getContext('2d', { willReadFrequently: true });
                context.drawImage(image, 0, 0);
                const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
                const rgb = [1, 3, 5].map((start) => parseInt(group.color.slice(start, start + 2), 16) / 255);
                for (let i = 0; i < pixels.data.length; i += 4) for (let c = 0; c < 3; c++) pixels.data[i + c] *= rgb[c];
                id = `original-gis-icon-${originalSpritesRef.current.size}`;
                map.addImage(id, pixels);
                originalSpritesRef.current.set(key, id);
              }
            }
            group.features.forEach((properties) => { properties.iconId = id; });
            return true;
          } catch { return false; }
        })).then((loaded) => {
          if (loaded.some(Boolean) && !cancelled && currentRevision === revision && mapInst.current === map) {
            map.getSource('ep-original-gis')?.setData(collection);
          }
        });
        return dataReady;
      };

      const refreshViewport = () => {
        if (cancelled || !prepared?.large) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (cancelled || mapInst.current !== map) return;
          const b = map.getBounds();
          const zoom = map.getZoom();
          const visible = visibleOriginalFeatures(prepared.entries, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
          // Keep the overview for very dense views; exact shapes appear as the
          // user zooms in or limits the viewport to a manageable feature count.
          if (visible.length > 6000 && zoom < 13) {
            overviewVisible(true);
            setDetails([]);
          } else {
            setDetails(visible);
            overviewVisible(false);
          }
        });
      };

      const showOriginal = () => {
        clearSources();
        currentFeatures = [];
        rowsRef.current = data;
        prepared = prepareOriginalRenderData(data);
        map.setLayerZoomRange('ep-original-overview', 0, prepared.large ? 24 : 13);
        map.setPaintProperty('ep-original-overview', 'circle-opacity', prepared.large ? .85 : ['interpolate', ['linear'], ['zoom'], 0, .85, 11, .85, 13, 0]);
        map.setPaintProperty('ep-original-overview', 'circle-stroke-opacity', prepared.large ? .65 : ['interpolate', ['linear'], ['zoom'], 0, .8, 11, .8, 13, 0]);
        overviewVisible(true);
        const overviewReady = map.getSource('ep-original-overview-source')?.setData(prepared.overview);
        if (prepared.large) finishInitial('ep-original-overview-source', overviewReady);
        else finishInitial('ep-original-gis', setDetails(prepared.collection.features));

        if (prepared.bounds) {
          const [west, south, east, north] = prepared.bounds;
          boundsRef.current = [[west, south], [east, north]];
          if (!hasFittedRef.current || data.length !== prevDataLenRef.current || drawTimestamp !== lastDrawnTimestampRef.current) {
            if (west === east && south === north) map.flyTo({ center: [west, south], zoom: 15, duration: 0 });
            else map.fitBounds(boundsRef.current, { padding: 60, maxZoom: 16, duration: 0 });
            hasFittedRef.current = true;
          }
        }
        prevDataLenRef.current = data.length;
        lastDrawnTimestampRef.current = drawTimestamp;
        if (prepared.large) {
          map.on('moveend', refreshViewport);
          refreshViewport();
        }
      };
      const scheduleOriginal = () => {
        initialFrame = requestAnimationFrame(() => {
          try { if (!cancelled) showOriginal(); }
          catch { if (!cancelled) { setIconError('GIS rendering could not finish. Try importing the file again.'); onOriginalRenderReady?.(); } }
        });
      };
      if (styleLoadedRef.current) scheduleOriginal(); else map.once('load', scheduleOriginal);
      return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
        cancelAnimationFrame(initialFrame);
        if (awaitSource) map.off('sourcedata', awaitSource);
        map.off('load', scheduleOriginal);
        map.off('moveend', refreshViewport);
      };
    }
    if (!hasDrawn) {
      if (styleLoadedRef.current) {
        clearSources();
      } else {
        map.once('load', clearSources);
      }
      hasFittedRef.current = false;
      prevDataLenRef.current = 0;
      lastDrawnTimestampRef.current = drawTimestamp;
      return () => map.off('load', clearSources);
    }

    const updateMapData = () => {
      map.getSource('ep-original-gis')?.setData({ type: 'FeatureCollection', features: [] });
      map.getSource('ep-original-overview-source')?.setData({ type: 'FeatureCollection', features: [] });
      const beamsSource = map.getSource('ep-beams-source');
      const sitesSource = map.getSource('ep-sites-source');
      if (!beamsSource || !sitesSource) return;

      if (!data || !data.length) {
        beamsSource.setData({ type: 'FeatureCollection', features: [] });
        sitesSource.setData({ type: 'FeatureCollection', features: [] });
        rowsRef.current = [];
        boundsRef.current = null;
        hasFittedRef.current = false;
        prevDataLenRef.current = 0;
        return;
      }

      const beamFeatures = [];
      const siteFeatures = [];
      const sitesProcessed = new Set();
      // Resolve column keys once per dataset instead of per row.
      const normalizedColumns = new Map();
      for (const key of Object.keys(data[0] || {})) {
        const normalized = String(key).trim().toLowerCase();
        if (!normalizedColumns.has(normalized)) normalizedColumns.set(normalized, key);
      }
      const resolveCol = (...candidates) => {
        for (const name of candidates) {
          if (!name) continue;
          if (Object.prototype.hasOwnProperty.call(data[0] || {}, name)) return name;
          const found = normalizedColumns.get(String(name).trim().toLowerCase());
          if (found !== undefined) return found;
        }
        return null;
      };
      const latCol = resolveCol(mapping?.Latitude, 'Latitude', 'lat');
      const lonCol = resolveCol(mapping?.Longitude, 'Longitude', 'lon', 'lng', 'long');
      const azCol = resolveCol(mapping?.Azimuth, 'Azimuth', 'azim', 'dir', 'heading');
      const siteCol = resolveCol(mapping?.SiteName, 'SiteName', 'site');
      const sectorCol = resolveCol(mapping?.SectorName, 'CellName', 'SectorName', 'cell');
      const beamCatCol = beamMode !== 'default' ? resolveCol(mapping?.BeamCategory) : null;
      const radCatCol = radiusMode !== 'default' ? resolveCol(mapping?.RadiusCategory) : null;
      const colorCodeCol = colorMode !== 'default' ? resolveCol(mapping?.ColorCode) : null;
      const siteColorCol = siteColorMode !== 'default' ? resolveCol(mapping?.SiteColorColumn) : null;
      const toNum = (value) => {
        if (typeof value === 'number') return value;
        if (value === undefined || value === null || value === '') return NaN;
        const s = String(value).trim();
        return parseFloat(s.indexOf(',') !== -1 ? s.replace(',', '.') : s);
      };
      const baseBw = Number(defaultBeamwidth) || 65;
      const baseRad = Number(defaultRadius) || 120;
      const baseSectorColor = defaultSectorColor || '#0ea5e9';
      const baseSiteColor = defaultSiteColor || '#ffffff';
      const beamLegend = legends?.beam;
      const radLegend = legends?.radius;
      const colorLegend = legends?.color;
      const siteColorLegend = legends?.siteColor;
      let minLon = Infinity;
      let minLat = Infinity;
      let maxLon = -Infinity;
      let maxLat = -Infinity;

      for (let rowIndex = 0; rowIndex < data.length; rowIndex++) {
        const row = data[rowIndex];
        const lat = latCol ? toNum(row[latCol]) : NaN;
        const lon = lonCol ? toNum(row[lonCol]) : NaN;
        if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          continue;
        }
        const az = azCol ? toNum(row[azCol]) : NaN;
        const rawSite = siteCol ? row[siteCol] : undefined;
        const site = rawSite !== undefined && rawSite !== null && rawSite !== '' ? String(rawSite).trim() : `Site-${rowIndex + 1}`;
        const rawSector = sectorCol ? row[sectorCol] : undefined;
        const sector = rawSector !== undefined && rawSector !== null && rawSector !== '' ? String(rawSector).trim() : site;

        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;

        // 1. Beamwidth calculation
        let bw = baseBw;
        if (beamCatCol && row[beamCatCol] !== undefined) {
          const rawVal = String(row[beamCatCol]).trim();
          const legendVal = beamLegend?.[rawVal];
          if (legendVal !== undefined) {
            const customBw = parseFloat(legendVal);
            if (customBw > 0) bw = customBw;
          } else {
            const numVal = parseFloat(rawVal);
            if (numVal > 0) bw = numVal;
          }
        }

        // 2. Radius calculation
        let rad = baseRad;
        if (radCatCol && row[radCatCol] !== undefined) {
          const rawVal = String(row[radCatCol]).trim();
          const legendVal = radLegend?.[rawVal];
          if (legendVal !== undefined) {
            const customRad = parseFloat(legendVal);
            if (customRad > 0) rad = customRad;
          } else {
            const numVal = parseFloat(rawVal);
            if (numVal > 0) rad = numVal;
          }
        }

        // 3. Sector Color calculation
        let color = baseSectorColor;
        if (colorCodeCol) {
          const rawColorVal = row[colorCodeCol];
          if (colorMode === 'range') {
            const numVal = toNum(rawColorVal);
            if (!isNaN(numVal)) {
              for (let r = 0; r < colorRanges.length; r++) {
                if (evaluateRangeMatch(numVal, colorRanges[r])) {
                  color = colorRanges[r].color;
                  break;
                }
              }
            }
          } else if (rawColorVal !== undefined && colorLegend) {
            const mapped = colorLegend[String(rawColorVal).trim()];
            if (mapped) color = mapped;
          }
        }

        // 4. Sector Beam Polygon
        if (!isNaN(az)) {
          beamFeatures.push({
            type: 'Feature',
            properties: {
              id: `beam-${rowIndex}`,
              name: site,
              sector,
              color,
              azimuth: az,
              beamwidth: bw,
              radius: rad,
              rowIndex,
            },
            geometry: {
              type: 'Polygon',
              coordinates: [calculateSectorGeoJsonRing(lat, lon, az, bw, rad, 12)],
            },
          });
        }

        // Unique sites are rendered together in the GPU circle layer.
        const siteKey = site.length > 0
          ? `site:${site.toLowerCase()}`
          : `coord:${lat.toFixed(6)},${lon.toFixed(6)}`;

        if (!sitesProcessed.has(siteKey)) {
          sitesProcessed.add(siteKey);

          let markerColor = baseSiteColor;
          if (siteColorCol) {
            const rawSiteVal = row[siteColorCol];
            if (rawSiteVal !== undefined && siteColorLegend) {
              const mapped = siteColorLegend[String(rawSiteVal).trim()];
              if (mapped) markerColor = mapped;
            }
          }

          siteFeatures.push({
            type: 'Feature',
            properties: {
              id: siteKey,
              name: site,
              markerCategory: siteMarkerKey(row, mapping, siteColorMode),
              color: markerColor,
              rowIndex,
            },
            geometry: {
              type: 'Point',
              coordinates: [lon, lat],
            },
          });
        }
      }

      rowsRef.current = data;
      beamsSource.setData({ type: 'FeatureCollection', features: beamFeatures });
      sitesSource.setData({ type: 'FeatureCollection', features: siteFeatures });

      if (minLon !== Infinity && minLat !== Infinity) {
        boundsRef.current = [
          [minLon, minLat],
          [maxLon, maxLat],
        ];

        const dataChanged = data.length !== prevDataLenRef.current;
        const recalculated = drawTimestamp !== lastDrawnTimestampRef.current;
        prevDataLenRef.current = data.length;
        lastDrawnTimestampRef.current = drawTimestamp;

        // Always (re)fit on explicit Calculate, not just when row count changes.
        // Previously Recalculate with the same row count never moved the camera,
        // making it look like nothing was drawn.
        if (!hasFittedRef.current || dataChanged || recalculated) {
          if (minLon === maxLon && minLat === maxLat) {
            map.flyTo({ center: [minLon, minLat], zoom: 15, duration: 500 });
          } else {
            map.fitBounds(boundsRef.current, {
              padding: 60,
              maxZoom: 16,
              duration: hasFittedRef.current && !recalculated ? 500 : 0,
            });
          }
          hasFittedRef.current = true;
        }
      } else {
        // No valid coordinates — keep previous camera, but ensure empty layers.
        boundsRef.current = null;
      }
    };

    if (styleLoadedRef.current) updateMapData();
    else map.once('load', updateMapData);
    return () => map.off('load', updateMapData);
  }, [
    data,
    originalMode ? null : mapping,
    originalMode ? null : legends,
    originalMode ? null : defaultBeamwidth,
    originalMode ? null : defaultRadius,
    originalMode ? null : beamMode,
    originalMode ? null : radiusMode,
    originalMode ? null : defaultSiteColor,
    originalMode ? null : siteColorMode,
    originalMode ? null : defaultSectorColor,
    originalMode ? null : colorMode,
    originalMode ? null : colorRanges,
    drawTimestamp,
    hasDrawn,
    originalMode,
  ]);

  // Appearance changes use GPU paint/layout updates without rebuilding geometry.
  useEffect(() => {
    const map = mapInst.current;
    if (map && styleLoadedRef.current) applyMapAppearance(map, appearanceRef.current, iconReadyRef.current);
  }, [opacity, iconScale, visibility]);

  // Share a GPU sprite for each unique icon/tint, including category overrides.
  useEffect(() => {
    const map = mapInst.current;
    if (!map) return;
    let cancelled = false;
    const updateIcons = async () => {
      if (cancelled) return;
      const iconStyles = markerStyles.filter((style) => style.type === 'ge_icon' && style.url);
      if (!iconStyles.length) {
        iconReadyRef.current = false;
        setIconError('');
        applyMapAppearance(map, appearanceRef.current, false);
        return;
      }
      const addedIds = [];
      try {
        const sprites = new Map();
        const choices = [];
        const generation = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const loaded = await Promise.all(iconStyles.map(async (style) => {
          let image = iconCacheRef.current.get(style.url);
          if (!image) {
            image = map.loadImage(style.url).then((response) => response.data);
            iconCacheRef.current.set(style.url, image);
            image.catch(() => iconCacheRef.current.delete(style.url));
          }
          return { style, image: await image };
        }));
        if (cancelled || mapInst.current !== map) return;
        for (const { style, image } of loaded) {
          const signature = `${style.url}|${style.color}`;
          let id = sprites.get(signature);
          if (!id) {
            id = `site-icon-${generation}-${sprites.size}`;
            const canvas = document.createElement('canvas');
            canvas.width = image.width; canvas.height = image.height;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(image, 0, 0);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            const hex = style.color.replace('#', '');
            const channels = [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
            for (let offset = 0; offset < pixels.data.length; offset += 4) {
              pixels.data[offset] *= channels[0]; pixels.data[offset + 1] *= channels[1]; pixels.data[offset + 2] *= channels[2];
            }
            map.addImage(id, pixels); addedIds.push(id); sprites.set(signature, id);
          }
          choices.push(style.key, id);
        }
        map.setLayoutProperty('ep-sites-icons', 'icon-image', ['match', ['get', 'markerCategory'], ...choices, addedIds[0]]);
        iconReadyRef.current = true;
        applyMapAppearance(map, appearanceRef.current, true);
        for (const id of spriteIdsRef.current) if (map.hasImage(id)) map.removeImage(id);
        spriteIdsRef.current = addedIds;
        setIconError('');
      } catch {
        for (const id of addedIds) if (map.hasImage(id)) map.removeImage(id);
        if (cancelled || mapInst.current !== map) return;
        iconReadyRef.current = false;
        applyMapAppearance(map, appearanceRef.current, false);
        setIconError('An icon could not be loaded. Circle markers are shown. Choose another icon to retry.');
      }
    };
    if (styleLoadedRef.current) updateIcons();
    else map.once('load', updateIcons);
    return () => { cancelled = true; map.off('load', updateIcons); };
  }, [markerStyles]);

  // Focused Site Navigation
  useEffect(() => {
    const map = mapInst.current;
    if (!map || !focusedSite) return;

    if (
      focusedSite.lon !== null &&
      focusedSite.lon !== undefined &&
      focusedSite.lat !== null &&
      focusedSite.lat !== undefined
    ) {
      map.flyTo({
        center: [focusedSite.lon, focusedSite.lat],
        zoom: Math.max(map.getZoom(), 15),
        duration: 500,
      });
    }
  }, [focusedSite]);

  return (
    <div className={`map-detail-layout${selectedFeature ? ' has-details' : ''}`}>
      <div className="map-canvas-pane">
      <SpaceBackground />
      {/* Map DOM Container */}
      <div
        id="map"
        ref={containerRef}
        style={{
          position: 'absolute',
          zIndex: 1,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100%',
          height: '100%',
        }}
      />

      {iconError && <div className="map-icon-error" role="status">{iconError}</div>}
      <MapNavigation map={mapReady ? mapInst.current : null} />
      <MapTools map={mapReady ? mapInst.current : null} mode={mapTool} onModeChange={setMapTool} savedMeasurements={savedMeasurements} measurementFocus={measurementFocus} onSave={onSaveMeasurement} />
      </div>
      {selectedFeature && (
        <aside className="map-information-panel" aria-labelledby="map-information-title" onKeyDown={(event) => { if (event.key === 'Escape') setSelectedFeature(null); }}>
          <header className="map-information-header">
            <span
              className="map-information-dot"
              style={selectedFeature.color ? { background: selectedFeature.color } : undefined}
              aria-hidden="true"
            />
            <div className="map-information-identity">
              <h2 id="map-information-title">{selectedFeature.title}</h2>
            </div>
            <button type="button" aria-label="Close information panel" onClick={() => setSelectedFeature(null)}><X size={16} strokeWidth={2.2} /></button>
          </header>
          <div className="map-information-content">
            {selectedFeature.isOriginalGis ? (() => {
              const allEntries = selectedFeature.entries || [];
              const attrEntries = allEntries.filter(([k]) => !/^\d+\.\s+/.test(String(k).trim()));
              const neighborEntries = allEntries.filter(([k]) => /^\d+\.\s+/.test(String(k).trim()));
              const sectorGroups = selectedFeature.sectorGroups || [];
              return (
                <>
                  {attrEntries.length > 0 && (
                    <div className="map-info-section">
                      <h3>{selectedFeature.kind} attributes</h3>
                      <dl className="map-attribute-grid">
                        {attrEntries.map(([col, val], idx) => (
                          <div className="map-attribute" key={`${col}-${idx}`}>
                            <dt>{col}</dt><dd>{val}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                  {sectorGroups.length > 0 && (
                    <div className="map-info-section">
                      <h3>Sectors &amp; Nearest Sites ({sectorGroups.length})</h3>
                      <div className="map-sector-groups">
                        {sectorGroups.map((group, gIdx) => {
                          const cleanTitle = String(group.title || '').replace(/\s*\(\d+\)\s*$/, '');
                          return (
                            <div className="map-sector-group" key={`${group.title}-${gIdx}`}>
                              <div className="map-sector-header">
                                <span className="map-sector-header-name">{cleanTitle}</span>
                                <span className="map-sector-header-meta">{group.neighbors.length}</span>
                              </div>
                              <div className="map-neighbor-list">
                                {group.neighbors.map((n, nIdx) => (
                                  <div className="map-neighbor-row" key={`${n.name}-${nIdx}`}>
                                    <span className="map-neighbor-name">
                                      <span className="map-neighbor-rank">{n.rank}</span>
                                      <strong className="map-neighbor-id">{n.name}</strong>
                                    </span>
                                    <span className="map-neighbor-dist">{n.dist}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {neighborEntries.length > 0 && (
                    <div className="map-info-section">
                      <h3>Nearest Sites ({neighborEntries.length})</h3>
                      <div className="map-neighbor-list">
                        {neighborEntries.map(([col, val], idx) => {
                          const m = String(col).match(/^(\d+)\.\s+(.+)$/);
                          return (
                            <div className="map-neighbor-row" key={`${col}-${idx}`}>
                              <span className="map-neighbor-name">
                                {m && <span className="map-neighbor-rank">{m[1]}</span>}
                                <strong className="map-neighbor-id">{m ? m[2] : col}</strong>
                              </span>
                              <span className="map-neighbor-dist">{val}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              );
            })() : (
              <>
                <h3>{selectedFeature.kind} attributes</h3>
                <dl className="map-attribute-grid">
                  {(() => {
                    const columns = selectedFeature.kind === 'Site' ? mapping.sitePopupCols : mapping.sectorPopupCols;
                    return (columns?.length ? columns : Object.keys(selectedFeature.rowData || {})).filter((column) => {
                      const value = selectedFeature.rowData?.[column];
                      return value !== undefined && value !== null && String(value).trim() !== '';
                    }).map((column) => (
                      <div className="map-attribute" key={column}>
                        <dt>{column}</dt><dd>{String(selectedFeature.rowData[column])}</dd>
                      </div>
                    ));
                  })()}
                </dl>
              </>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
