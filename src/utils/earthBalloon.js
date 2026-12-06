import { escapeXml } from './geo.js';

const BALLOON_CSS = [
  '.kb{width:360px;max-width:100%;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.35;color:#000000;background-color:#ffffff}',
  '.kt{margin:0 0 14px;font-size:14px;font-weight:bold;word-wrap:break-word}',
  '.kmz-attributes{width:100%;border-collapse:collapse;color:#000000;background-color:#ffffff;font-size:12px;line-height:1.35}',
  '.kmz-attributes td{padding:0;text-align:left;vertical-align:top;overflow-wrap:break-word;word-wrap:break-word}',
].join('');

const formatFieldLabel = (column) => (
  column === 'SiteName' ? 'Site Name' : column === 'CellName' ? 'Cell Name' : column
);

// Shared BalloonStyle template keeps CSS and wrapper markup out of every Placemark
// so large KMZ exports stay well within Google Earth Pro's XML parser memory.
export const buildEarthBalloonStyle = () => (
  `<BalloonStyle><bgColor>ffffffff</bgColor><textColor>ff000000</textColor><text><![CDATA[<style>${BALLOON_CSS}</style><div class="kb"><div class="kt">$[name]</div>$[description]</div>]]></text></BalloonStyle>`
);

// Backwards-compatible default BalloonStyle for standalone full-HTML descriptions.
export const EARTH_BALLOON_STYLE = '<BalloonStyle><bgColor>ffffffff</bgColor><textColor>ff000000</textColor><text><![CDATA[$[description]]]></text></BalloonStyle>';
export const EARTH_EMPTY_SNIPPET = '<Snippet maxLines="0"/>';

// Pre-compile column list and escaped label prefixes once per export so large
// datasets avoid repeated Set allocations and label escaping on every row.
export const compileEarthBalloonBody = (columns = []) => {
  const fields = [...new Set(columns)].filter(Boolean);
  if (!fields.length) return () => '<div>No additional information.</div>';
  const prefixes = fields.map((column) => `<tr><td>${escapeXml(formatFieldLabel(column))} = `);
  return (row = {}) => {
    let html = '<table class="kmz-attributes" cellpadding="0" cellspacing="0">';
    for (let i = 0; i < fields.length; i++) {
      html += `${prefixes[i]}${escapeXml(row[fields[i]] ?? '')}</td></tr>`;
    }
    return `${html}</table>`;
  };
};

// Compact inner HTML stored in each Placemark <description> when paired with
// buildEarthBalloonStyle() on a shared <Style>.
export const buildEarthBalloonBody = ({ row = {}, columns = [] }) => (
  compileEarthBalloonBody(columns)(row)
);

// Full standalone HTML balloon matching the GSM single-column Field = Value layout.
export const buildEarthBalloon = ({ title, row = {}, columns = [] }) => (
  `<style>${BALLOON_CSS}</style><div class="kb"><div class="kt">${escapeXml(title || '')}</div>${buildEarthBalloonBody({ row, columns })}</div>`
);
