import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate';
import { getKMZNames } from './exportNames.js';
import { compileEarthBalloonBody, buildEarthBalloonStyle, EARTH_EMPTY_SNIPPET } from './earthBalloon.js';
import { siteMarkerKey } from './siteMarkers.js';
import { hexToKml, escapeXml, evaluateRangeMatch } from './geo.js';

export const createKMZBytes = ({
  inputFilename,
  filteredData,
  mapping,
  legends,
  globalIconScale,
  defaultBeamwidth,
  defaultRadius,
  beamMode = 'default',
  radiusMode = 'default',
  defaultSectorColor,
  siteColorMode = 'default',
  colorMode,
  colorRanges,
  opacity,
  visibility = { siteLabels: true, cellLabels: false },
  markerStyles,
  iconAssets = {},
  onProgress = () => {},
}) => {
  if (!filteredData || !filteredData.length) {
    throw new Error('No data rows available to export.');
  }

  const markerStylesByKey = new Map(markerStyles.map(style => [style.key, style]));
  const sitesProcessed = new Set();
  const sitesList = [];
  const sectorsList = [];

  // Build sites (Vector circle or selected Google Earth icon)
  filteredData.forEach((row) => {
    const site = row[mapping.SiteName];
    const lon = parseFloat(row[mapping.Longitude]);
    const lat = parseFloat(row[mapping.Latitude]);
    if (!site || isNaN(lon) || isNaN(lat)) return;

    if (!sitesProcessed.has(site)) {
      sitesProcessed.add(site);
      const marker = markerStylesByKey.get(siteMarkerKey(row, mapping, siteColorMode)) || markerStyles[0];
      const centered = marker.exportCentered;
      const iconUrl = marker.exportUrl;
      const iconColor = centered ? '#ffffff' : marker.color;
      const iconScale = (globalIconScale || 1) * (marker.scale ?? 1);

      sitesList.push({
        name: String(site),
        lat,
        lon,
        iconUrl,
        iconColor,
        centered,
        opacity: marker.type === 'none' ? 0 : (marker.opacity ?? 100),
        scale: iconScale,
        row,
      });
    }
  });

  if (sitesList.length === 0) {
    throw new Error('No valid rows found to export. Please verify Location and Site mappings.');
  }

  // Build sectors
  filteredData.forEach((row) => {
    const sec = row[mapping.SectorName];
    const lon = parseFloat(row[mapping.Longitude]);
    const lat = parseFloat(row[mapping.Latitude]);
    const az = parseFloat(row[mapping.Azimuth]);
    if (isNaN(lat) || isNaN(lon) || isNaN(az)) return;

    let bw = defaultBeamwidth;
    let rad = defaultRadius;
    let color = defaultSectorColor;

    // Beamwidth resolution: 'default', 'category', or 'custom'
    if (
      beamMode !== 'default' &&
      mapping.BeamCategory &&
      row[mapping.BeamCategory] !== undefined &&
      row[mapping.BeamCategory] !== null &&
      String(row[mapping.BeamCategory]).trim() !== ''
    ) {
      const rawVal = String(row[mapping.BeamCategory]).trim();
      const numVal = parseFloat(rawVal);

      if (legends.beam?.[rawVal] !== undefined) {
        const customBw = parseFloat(legends.beam[rawVal]);
        if (!isNaN(customBw) && customBw > 0) bw = customBw;
      } else if (!isNaN(numVal) && numVal > 0) {
        // direct / auto numeric
        bw = numVal;
      }
    }

    // Radius resolution: 'default', 'category', or 'custom'
    if (
      radiusMode !== 'default' &&
      mapping.RadiusCategory &&
      row[mapping.RadiusCategory] !== undefined &&
      row[mapping.RadiusCategory] !== null &&
      String(row[mapping.RadiusCategory]).trim() !== ''
    ) {
      const rawVal = String(row[mapping.RadiusCategory]).trim();
      const numVal = parseFloat(rawVal);

      if (legends.radius?.[rawVal] !== undefined) {
        const customRad = parseFloat(legends.radius[rawVal]);
        if (!isNaN(customRad) && customRad > 0) rad = customRad;
      } else if (!isNaN(numVal) && numVal > 0) {
        // direct / auto numeric
        rad = numVal;
      }
    }

    // Color evaluation: 'default', 'category', or 'range'
    if (colorMode !== 'default' && mapping.ColorCode) {
      if (colorMode === 'range') {
        const numVal = parseFloat(row[mapping.ColorCode]);
        if (!isNaN(numVal)) {
          for (const range of colorRanges) {
            if (evaluateRangeMatch(numVal, range)) {
              color = range.color;
              break;
            }
          }
        }
      } else if (legends.color?.[row[mapping.ColorCode]]) {
        color = legends.color[row[mapping.ColorCode]];
      }
    }


    sectorsList.push({
      name: String(sec || ''),
      siteName: String(row[mapping.SiteName] || ''),
      lat,
      lon,
      az,
      bw,
      rad,
      hexColor: color || '#0ea5e9',
      opacity: opacity ?? 50,
      row,
    });
  });

  // Draw large coverage first, matching the map's shorter-radius-on-top order.
  sectorsList.sort((a, b) => b.rad - a.rad);

  const names = getKMZNames(inputFilename);
  const chunks = [];
  let finished = false;
  const zip = new Zip((error, chunk, final) => {
    if (error) throw error;
    chunks.push(chunk);
    finished = final;
  });
  const document = new ZipDeflate('doc.kml', { level: 1 });
  zip.add(document);
  // Batch KML strings into ~256 KB chunks before UTF-8 encoding & deflate pushes.
  let outBuffer = '';
  const flush = () => {
    if (!outBuffer) return;
    document.push(strToU8(outBuffer));
    outBuffer = '';
  };
  const write = (text) => {
    outBuffer += text;
    if (outBuffer.length >= 262144) flush();
  };
  const total = sitesList.length + sectorsList.length;
  let completed = 0;
  const progress = () => {
    completed++;
    if (completed % 250 === 0 || completed === total) onProgress({ phase: 'Writing KMZ', percent: Math.round(completed / total * 95) });
  };
  const siteLabels = Boolean(visibility.siteLabels);
  const cellLabels = Boolean(visibility.cellLabels);
  const balloonStyle = buildEarthBalloonStyle();
  const renderSiteBody = compileEarthBalloonBody(mapping.sitePopupCols || []);
  const renderSectorBody = compileEarthBalloonBody(mapping.sectorPopupCols || []);
  const formatCoord = (value) => Number(value.toFixed(6));
  const DEG_TO_RAD = Math.PI / 180;
  const INV_LAT_DEGM = 1 / 111320;
  const buildSectorKmlGeometry = (sec) => {
    const bw = Number(sec.bw) || 65;
    const rad = Number(sec.rad) || 120;
    const segments = 12;
    const halfBw = bw * 0.5;
    const step = bw / segments;
    const startAng = sec.az - halfBw;
    const invLonDegm = 1 / ((111320 * Math.cos(sec.lat * DEG_TO_RAD)) || 111320);
    const originLon = formatCoord(sec.lon);
    const originLat = formatCoord(sec.lat);
    const origin = `${originLon},${originLat}`;
    let coords = origin;
    let midLon = sec.lon;
    let midLat = sec.lat;
    const midIdx = segments >> 1;
    for (let i = 0; i <= segments; i++) {
      const mathAng = (90 - (startAng + step * i)) * DEG_TO_RAD;
      const pLon = sec.lon + Math.cos(mathAng) * rad * invLonDegm;
      const pLat = sec.lat + Math.sin(mathAng) * rad * INV_LAT_DEGM;
      coords += ` ${formatCoord(pLon)},${formatCoord(pLat)}`;
      if (i === midIdx) { midLon = pLon; midLat = pLat; }
    }
    coords += ` ${origin}`;
    const polygon = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
    if (!cellLabels) return polygon;
    return `<MultiGeometry>${polygon}<Point><coordinates>${formatCoord(sec.lon + (midLon - sec.lon) * 0.6)},${formatCoord(sec.lat + (midLat - sec.lat) * 0.6)}</coordinates></Point></MultiGeometry>`;
  };

  // Deduplicate Site and Sector <Style> definitions so large exports do not
  // repeat thousands of identical style and BalloonStyle blocks in doc.kml.
  const siteStyleIds = new Map();
  const siteStyleXml = [];
  const getSiteStyleId = (site) => {
    const iconColor = hexToKml(site.iconColor || '#ffffff', site.opacity ?? 100);
    const scale = site.scale.toFixed(2);
    const key = `${iconColor}|${scale}|${site.iconUrl}|${site.centered ? 1 : 0}`;
    let id = siteStyleIds.get(key);
    if (!id) {
      id = `st_${siteStyleIds.size}`;
      siteStyleIds.set(key, id);
      siteStyleXml.push(`<Style id="${id}"><IconStyle><color>${iconColor}</color><scale>${scale}</scale><Icon><href>${escapeXml(site.iconUrl)}</href></Icon>${site.centered ? '<hotSpot x="0.5" y="0.5" xunits="fraction" yunits="fraction"/>' : ''}</IconStyle><LabelStyle><scale>${siteLabels ? '0.55' : '0'}</scale></LabelStyle>${balloonStyle}</Style>`);
    }
    return id;
  };
  const sectorStyleIds = new Map();
  const sectorStyleXml = [];
  const getSectorStyleId = (sec) => {
    const kmlColor = hexToKml(sec.hexColor, sec.opacity);
    let id = sectorStyleIds.get(kmlColor);
    if (!id) {
      id = `sc_${sectorStyleIds.size}`;
      sectorStyleIds.set(kmlColor, id);
      sectorStyleXml.push(`<Style id="${id}"><IconStyle><scale>0</scale></IconStyle><LabelStyle><scale>${cellLabels ? '0.8' : '0'}</scale></LabelStyle><LineStyle><width>0</width></LineStyle><PolyStyle><color>${kmlColor}</color><colorMode>normal</colorMode><fill>1</fill><outline>0</outline></PolyStyle>${balloonStyle}</Style>`);
    }
    return id;
  };

  sitesList.forEach(getSiteStyleId);
  sectorsList.forEach(getSectorStyleId);

  write(`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escapeXml(names.docName)}</name>`);
  for (const style of siteStyleXml) write(style);
  for (const style of sectorStyleXml) write(style);
  write(`<Folder><name>Sites</name>`);

  sitesList.forEach((site) => {
    const styleId = getSiteStyleId(site);
    write(`<Placemark><name>${escapeXml(site.name)}</name>${EARTH_EMPTY_SNIPPET}<description><![CDATA[${renderSiteBody(site.row)}]]></description><styleUrl>#${styleId}</styleUrl><Point><coordinates>${formatCoord(site.lon)},${formatCoord(site.lat)}</coordinates></Point></Placemark>`);
    progress();
  });
  write(`</Folder><Folder><name>Sectors</name>`);

  sectorsList.forEach((sec) => {
    const styleId = getSectorStyleId(sec);
    const geometry = buildSectorKmlGeometry(sec);
    write(`<Placemark><name>${escapeXml(sec.name || 'Sector')}</name>${EARTH_EMPTY_SNIPPET}<description><![CDATA[${renderSectorBody(sec.row)}]]></description><styleUrl>#${styleId}</styleUrl>${geometry}</Placemark>`);
    progress();
  });

  write(`</Folder></Document></kml>`);
  flush();

  document.push(new Uint8Array(), true);
  for (const [path, base64] of Object.entries(iconAssets)) {
    const asset = new ZipPassThrough(path);
    zip.add(asset);
    asset.push(Uint8Array.from(atob(base64), character => character.charCodeAt(0)), true);
  }
  zip.end();
  if (!finished) throw new Error('KMZ compression did not finish.');
  const bytes = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  onProgress({ phase: 'Ready', percent: 100 });
  return { bytes, filename: names.filename, sites: sitesList.length, sectors: sectorsList.length };
};
