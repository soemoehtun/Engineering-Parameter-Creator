import JSZip from 'jszip';
import { GIS_FEATURE, buildKmlStyles, readKmlAppearance } from './gisAppearance.js';

// KMZ is a ZIP containing a KML document and optional assets.
export const readKmlText = async (file) => {
  if (!/\.kmz$/i.test(file.name)) return file.text();
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.values(zip.files).filter((entry) => !entry.dir && /\.kml$/i.test(entry.name) && !entry.name.startsWith('__MACOSX/'));
  const main = entries.find((entry) => /^doc\.kml$/i.test(entry.name)) || entries.find((entry) => !entry.name.includes('/')) || entries[0];
  if (!main) throw new Error('KMZ archive contains no KML document.');
  return main.async('string');
};

// Some KMZ archives keep their features in several embedded KML documents.
export const readKmlDocuments = async (file, { withAssets = false } = {}) => {
  if (!/\.kmz$/i.test(file.name)) {
    const text = await file.text();
    return [withAssets ? { text, assets: new Map() } : text];
  }
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.values(zip.files).filter((entry) => !entry.dir && /\.kml$/i.test(entry.name) && !entry.name.startsWith('__MACOSX/'));
  if (!entries.length) throw new Error('KMZ archive contains no KML document.');
  entries.sort((a, b) => Number(/^doc\.kml$/i.test(b.name)) - Number(/^doc\.kml$/i.test(a.name)));
  if (!withAssets) return Promise.all(entries.map((entry) => entry.async('string')));
  const images = new Map();
  for (const entry of Object.values(zip.files)) {
    const ext = entry.name.split('.').pop().toLowerCase();
    const type = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', webp: 'webp' }[ext];
    if (entry.dir || !type || entry.name.startsWith('__MACOSX/')) continue;
    const bytes = await entry.async('base64');
    if (bytes.length <= 2_800_000) images.set(entry.name, `data:image/${type};base64,${bytes}`);
  }
  return Promise.all(entries.map(async (entry) => {
    const folder = entry.name.slice(0, entry.name.lastIndexOf('/') + 1);
    const assets = new Map(images);
    for (const [path, image] of images) if (path.startsWith(folder)) assets.set(path.slice(folder.length), image);
    return { text: await entry.async('string'), assets };
  }));
};

export const collectFieldNames = (rows) => {
  const names = new Set();
  for (const row of rows) for (const key of Object.keys(row)) names.add(key);
  return [...names];
};

const elements = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
const firstText = (node, name) => elements(node, name)[0]?.textContent.trim() || '';
const normalizeField = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const indexFields = (fields) => {
  const entries = new Map();
  for (const [name, value] of Object.entries(fields)) {
    const key = normalizeField(name);
    if (!entries.has(key) && value != null && String(value).trim() !== '') entries.set(key, value);
  }
  return entries;
};
const getField = (entries, aliases) => {
  for (const alias of aliases) {
    if (entries.has(alias)) return entries.get(alias);
  }
  return undefined;
};

// The common Google Earth balloon format is a sequence of plain-text key/value lines.
export const parseDescriptionLines = (text) => String(text).split(/\r?\n/).flatMap((line) => {
  const value = line.trim();
  const match = value.match(/^([^=:]{1,120}?)\s*[=:]\s*(.*)$/);
  if (!match || !/[\p{L}\p{N}]/u.test(match[1]) || /^https?$/i.test(match[1].trim())) return [];
  return [[match[1].trim(), match[2].trim()]];
});

const blockTags = new Set(['BR', 'DIV', 'P', 'LI', 'TR', 'H1', 'H2', 'H3', 'H4', 'PRE', 'SECTION']);
const textWithLineBreaks = (node) => {
  if (node.nodeType === 3 || node.nodeType === 4) return node.textContent || '';
  if (node.nodeType !== 1 && node.nodeType !== 11) return '';
  if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(node.nodeName)) return '';
  const text = Array.from(node.childNodes).map(textWithLineBreaks).join('');
  return blockTags.has(node.nodeName) ? `\n${text}\n` : text;
};

const readDescription = (pm, addField, template, sectorGroups) => {
  const desc = elements(pm, 'description')[0];
  if (!desc) return;
  // CDATA normally contains HTML; direct XML child elements must retain their markup.
  const markup = Array.from(desc.childNodes).map((node) => node.nodeType === 1 ? new XMLSerializer().serializeToString(node) : node.textContent || '').join('');
  if (!markup.trim()) return;
  // Plain-text balloons need no HTML parsing or DOM queries.
  if (!/[<&]/.test(markup)) {
    const lines = parseDescriptionLines(markup);
    for (const [key, value] of lines) addField(key, value, true);
    if (!lines.length) addField('Description', markup.trim(), true);
    return;
  }
  template.innerHTML = markup;
  // Extract grouped sector neighbor sections (e.g. "TEST_0086_A1/A2/A3 · 101° (3)" + neighbor table).
  for (const table of Array.from(template.content.querySelectorAll('table'))) {
    const trs = Array.from(table.querySelectorAll('tr'));
    if (!trs.length) continue;
    const parsedNeighbors = [];
    for (const tr of trs) {
      const txt = (tr.textContent || '').trim();
      const m = txt.match(/^(\d+)\.\s+(.+?)\s*[=:]\s*(.+)$/);
      if (m) parsedNeighbors.push({ rank: m[1], name: m[2].trim(), dist: m[3].trim() });
    }
    if (parsedNeighbors.length === trs.length && parsedNeighbors.length > 0) {
      const prevEl = table.previousElementSibling;
      const heading = (prevEl?.textContent || '').trim();
      if (heading && !/^nearest sites in\b/i.test(heading)) {
        sectorGroups.push({ title: heading, neighbors: parsedNeighbors });
        prevEl?.remove();
        table.remove();
      }
    }
  }
  let count = 0;
  const add = (key, value) => { addField(key, value, true); count++; };
  for (const line of template.content.querySelectorAll('[data-kmz-field]')) {
    const value = line.querySelector('[data-kmz-value]');
    if (value) add(line.getAttribute('data-kmz-field') || '', value.textContent.trim());
    line.remove();
  }
  const tableHeaders = new Map();
  for (const tr of template.content.querySelectorAll('tr')) {
    const cells = Array.from(tr.children).filter((cell) => ['TD', 'TH'].includes(cell.tagName));
    const table = tr.closest('table');
    if (cells.length > 1 && cells.every((cell) => cell.tagName === 'TH')) {
      const names = cells.map((cell) => cell.textContent.trim());
      if (names.length > 2 || !/^(field|name|attribute|parameter|property)$/i.test(names[0])) tableHeaders.set(table, names);
      tr.remove();
      continue;
    }
    const headers = tableHeaders.get(table);
    if (headers && headers.length === cells.length) {
      cells.forEach((cell, i) => add(headers[i], cell.textContent.trim()));
      tr.remove();
      continue;
    }
    if (cells.length >= 2) {
      add(cells[0].textContent.trim().replace(/\s*[:=]\s*$/, ''), cells[cells.length - 1].textContent.trim());
      tr.remove();
    }
  }
  const plain = textWithLineBreaks(template.content).replace(/\u00a0/g, ' ');
  for (const [key, value] of parseDescriptionLines(plain)) add(key, value);
  if (!count && !sectorGroups.length && plain.trim()) addField('Description', plain.trim(), true);
};

const validPosition = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const isDerivedNeighborKey = (key) => /^\d+\.\s+/.test(key.trim());

function* parseKmlRecords(text, assets = new Map()) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (elements(doc, 'parsererror').length) throw new Error('Invalid KML document.');
  const records = [];
  const styles = buildKmlStyles(doc);
  const template = document.createElement('template');
  const placemarks = elements(doc, 'Placemark');
  for (let index = 0; index < placemarks.length; index++) {
    const pm = placemarks[index];
    const point = elements(pm, 'Point')[0];
    const polygon = elements(pm, 'Polygon')[0];
    const geometry = polygon || point || pm;
    const coord = firstText(geometry, 'coordinates').split(/\s+/)[0].split(',');
    const lon = Number(coord[0]);
    const lat = Number(coord[1]);
    const hasGeometryPosition = Boolean(coord[0] && coord[1] && validPosition(lat, lon));
    const name = firstText(pm, 'name') || `KML-${index + 1}`;
    const fields = Object.create(null);
    const ownEntries = [];
    const ownSeen = new Set();
    const addField = (key, value, allowEmpty = false) => {
      key = key.trim();
      if (key && !['__proto__', 'prototype', 'constructor'].includes(key) && (allowEmpty || value !== '')) {
        fields[key] = value;
        const sig = `${key}\0${value}`;
        if (!ownSeen.has(sig)) {
          ownSeen.add(sig);
          ownEntries.push([key, value]);
        }
      }
    };
    const sectorGroups = [];
    // Recover fields from standard KML extended data and exported popup tables.
    readDescription(pm, addField, template, sectorGroups);
    // Structured KML attributes have precedence over presentation text.
    for (const data of elements(pm, 'Data')) addField(data.getAttribute('name') || '', firstText(data, 'value'), true);
    for (const data of elements(pm, 'SimpleData')) addField(data.getAttribute('name') || '', data.textContent.trim(), true);
    for (const data of elements(pm, 'SimpleArrayData')) addField(data.getAttribute('name') || '', elements(data, 'value').map((v) => v.textContent.trim()).join('; '), true);
    const indexed = indexFields(fields);
    const siteName = getField(indexed, ['sitename', 'siteid', 'site', 'btsname', 'enodebname', 'gnbname', 'enodeb', 'bts']);
    const cellName = getField(indexed, ['cellname', 'sectorname', 'cellid', 'sectorid', 'cell', 'sector']);
    const latitude = getField(indexed, ['latitude', 'lat']);
    const longitude = getField(indexed, ['longitude', 'long', 'lon', 'lng']);
    const appearance = readKmlAppearance(pm, name, styles, assets);
    appearance.ownEntries = ownEntries;
    appearance.sectorGroups = sectorGroups;
    records.push({ name, siteName, cellName, latitude, longitude, point: Boolean(point) && !polygon, polygon: Boolean(polygon), fields, ownEntries, sectorGroups, lat: hasGeometryPosition ? lat : '', lon: hasGeometryPosition ? lon : '', key: hasGeometryPosition ? `${lat.toFixed(6)},${lon.toFixed(6)}` : null, appearance });
    if ((index + 1) % 500 === 0) yield .8 * (index + 1) / placemarks.length;
  }
  const sitesByPosition = new Map();
  for (const record of records.filter((item) => item.point && item.key)) {
    const candidates = sitesByPosition.get(record.key) || [];
    candidates.push(record);
    sitesByPosition.set(record.key, candidates);
  }
  const matched = new Map();
  for (const record of records.filter((item) => item.polygon && item.key)) {
    const candidates = sitesByPosition.get(record.key) || [];
    const site = record.siteName ? candidates.find((item) => (item.siteName || item.name) === record.siteName) : candidates.length === 1 ? candidates[0] : null;
    if (site) matched.set(record, site);
  }
  // Preserve each placemark rather than discarding colocated features and their attributes.
  const rows = [];
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    const site = matched.get(record);
    // Keep only non-derived attributes from the site point when the polygon lacks its own fields.
    const siteAttrs = Object.create(null);
    if (site && Object.keys(record.fields).length === 0) {
      for (const [k, v] of Object.entries(site.fields)) {
        if (!isDerivedNeighborKey(k)) siteAttrs[k] = v;
      }
    }
    const merged = { ...siteAttrs, ...record.fields };
    const { SiteName, CellName, Latitude, Longitude, ...rawFields } = merged;
    const fields = Object.create(null);
    for (const [k, v] of Object.entries(rawFields)) {
      if (!isDerivedNeighborKey(k)) fields[k] = v;
    }
    const { latitude, longitude } = record;
    const fromAttributes = latitude !== undefined && longitude !== undefined && validPosition(Number(latitude), Number(longitude));
    const lat = fromAttributes ? Number(latitude) : record.lat;
    const lon = fromAttributes ? Number(longitude) : record.lon;
    rows.push({
      [GIS_FEATURE]: record.appearance,
      SiteName: record.siteName || SiteName || site?.siteName || site?.name || record.name,
      CellName: record.cellName || record.name,
      Latitude: lat,
      Longitude: lon,
      ...fields,
      ...(Latitude !== undefined && !fromAttributes ? { 'Source Latitude': Latitude } : {}),
      ...(Longitude !== undefined && !fromAttributes ? { 'Source Longitude': Longitude } : {}),
      ...(record.key && fromAttributes && (lat !== record.lat || lon !== record.lon) ? { GeometryLatitude: record.lat, GeometryLongitude: record.lon } : {}),
      ...(record.name !== (record.cellName || record.name) ? { PlacemarkName: record.name } : {}),
    });
    if ((index + 1) % 1000 === 0) yield .8 + .2 * (index + 1) / records.length;
  }
  return rows;
}

// Keep the synchronous API for callers that do not need progress reporting.
export const parseKmlPoints = (text, assets = new Map()) => {
  const parser = parseKmlRecords(text, assets);
  let step = parser.next();
  while (!step.done) step = parser.next();
  return step.value;
};

export const parseKmlPointsAsync = async (text, assets = new Map(), onProgress = () => {}) => {
  const parser = parseKmlRecords(text, assets);
  let step = parser.next();
  while (!step.done) {
    onProgress(step.value);
    // Yield between batches so the progress indicator and other UI can paint.
    await new Promise((resolve) => setTimeout(resolve, 0));
    step = parser.next();
  }
  onProgress(1);
  return step.value;
};
