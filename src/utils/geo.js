export const calculateSectorPolygon = (lat, lon, az, bw = 65, radMeters = 120, segments = 20) => {
  const coords = [];
  const bwNum = Number(bw) || 65;
  const halfBw = bwNum / 2;
  const latNum = Number(lat) || 0;
  const lonNum = Number(lon) || 0;
  const azNum = Number(az) || 0;
  const radNum = Number(radMeters) || 120;
  const latDegm = 111320;
  const lonDegm = 111320 * Math.cos(latNum * (Math.PI / 180));

  coords.push([latNum, lonNum]);
  for (let i = 0; i <= segments; i++) {
    const ang = (azNum - halfBw) + (bwNum * (i / segments));
    const mathAng = (90 - ang) * (Math.PI / 180);
    const dLon = (Math.cos(mathAng) * radNum) / (lonDegm || 111320);
    const dLat = (Math.sin(mathAng) * radNum) / latDegm;
    coords.push([latNum + dLat, lonNum + dLon]);
  }
  coords.push([latNum, lonNum]);
  return coords;
};

// Direct [lon, lat] closed GeoJSON ring without intermediate array remapping.
export const calculateSectorGeoJsonRing = (lat, lon, az, bw = 65, radMeters = 120, segments = 12) => {
  const bwNum = Number(bw) || 65;
  const halfBw = bwNum * 0.5;
  const radNum = Number(radMeters) || 120;
  const invLatDegm = 1 / 111320;
  const lonDegm = 111320 * Math.cos(lat * 0.017453292519943295);
  const invLonDegm = 1 / (lonDegm || 111320);
  const step = bwNum / segments;
  const startAng = az - halfBw;
  const ring = new Array(segments + 3);
  ring[0] = [lon, lat];
  for (let i = 0; i <= segments; i++) {
    const mathAng = (90 - (startAng + step * i)) * 0.017453292519943295;
    ring[i + 1] = [lon + Math.cos(mathAng) * radNum * invLonDegm, lat + Math.sin(mathAng) * radNum * invLatDegm];
  }
  ring[segments + 2] = [lon, lat];
  return ring;
};

export const evaluateRangeMatch = (numVal, range) => {
  if (isNaN(numVal)) return false;
  const rMin = range.min !== '' && range.min !== undefined ? parseFloat(range.min) : null;
  const rMax = range.max !== '' && range.max !== undefined ? parseFloat(range.max) : null;
  const opMin = range.opMin || '>=';
  const opMax = range.opMax || '<=';

  let minPass = true;
  if (rMin !== null && !isNaN(rMin)) {
    if (opMin === '>=') minPass = numVal >= rMin;
    else if (opMin === '>') minPass = numVal > rMin;
    else if (opMin === '=') minPass = numVal === rMin;
  }

  let maxPass = true;
  if (rMax !== null && !isNaN(rMax)) {
    if (opMax === '<=') maxPass = numVal <= rMax;
    else if (opMax === '<') maxPass = numVal < rMax;
    else if (opMax === '=') maxPass = numVal === rMax;
  }

  return minPass && maxPass;
};

export const hexToKml = (hex, op = 100) => {
  hex = (hex || '#0ea5e9').replace('#', '');
  const a = Math.round((op / 100) * 255).toString(16).padStart(2, '0');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  if (hex.length !== 6) hex = '0EA5E9';
  return (a + hex.substr(4, 2) + hex.substr(2, 2) + hex.substr(0, 2)).toUpperCase();
};

export const escapeXml = (value) => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};
