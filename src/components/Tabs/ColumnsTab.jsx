import React from 'react';

export const ColumnsTab = ({
  headers,
  mapping,
  setMapping,
  popupHeaders,
}) => {
  const mandatoryFields = [
    { key: 'SiteName', label: 'Site Name Column', desc: 'Unique site identifier' },
    { key: 'SectorName', label: 'Sector Name Column', desc: 'Cell / sector ID' },
    { key: 'Longitude', label: 'Longitude Column', desc: 'Site longitude in decimal degrees' },
    { key: 'Latitude', label: 'Latitude Column', desc: 'Site latitude in decimal degrees' },
    { key: 'Azimuth', label: 'Azimuth Column', desc: 'Antenna azimuth / bearing (0° - 360°)' },
  ];

  const handleFieldChange = (key, value) => {
    setMapping((prev) => ({ ...prev, [key]: value }));
  };

  const togglePopupCol = (type, col) => {
    setMapping((prev) => {
      const currentList = prev[type] || [];
      const exists = currentList.includes(col);
      const updated = exists ? currentList.filter((c) => c !== col) : [...currentList, col];
      return { ...prev, [type]: updated };
    });
  };

  const selectAllPopupCols = (type) => {
    setMapping((prev) => ({
      ...prev,
      [type]: [...popupHeaders],
    }));
  };

  const deselectAllPopupCols = (type) => {
    setMapping((prev) => ({
      ...prev,
      [type]: [],
    }));
  };

  return (
    <div className="panel-enter coordinate-panel">
      <div className="sidebar-section intro-section">
        <div className="section-kicker intro-step">STEP 02</div>
        <h1>Configure coordinate fields.</h1>
        <p>Map your columns to identify site names, cell IDs, and geographic coordinates.</p>
      </div>


      {/* Mandatory Mappings */}
      <div className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '12px' }}>
          MANDATORY COLUMNS
        </div>

        <div className="field-list" style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: 0 }}>
          {mandatoryFields.map((field) => (
            <div key={field.key} className="form-group">
              <div className="mapping-label">
                <label htmlFor={`mapping-${field.key}`} className="field-label" style={{ margin: 0 }}>
                  {field.label} <b>*</b>
                </label>
                <span style={{ fontSize: '8px', color: 'var(--theme-muted, #849692)' }}>{field.desc}</span>
              </div>
              <select
                id={`mapping-${field.key}`}
                className={`field-control ${!mapping[field.key] ? 'unmapped' : ''}`}
                value={mapping[field.key] || ''}
                onChange={(e) => handleFieldChange(field.key, e.target.value)}
              >
                <option value="">Select column...</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Popup Data Fields */}
      <div className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '8px' }}>
          MAP POPUP DATA FIELDS
        </div>

        {/* Site Popup Fields */}
        <div style={{ marginBottom: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="field-label" style={{ margin: 0 }}>Site Popup Info</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => selectAllPopupCols('sitePopupCols')}
                className="cat-reset"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => deselectAllPopupCols('sitePopupCols')}
                className="cat-reset"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="check-list-wrap">
            {!popupHeaders.length && <div className="popup-fields-empty">Import a file to select fields.</div>}
            {popupHeaders.map((col) => {
              const checked = (mapping.sitePopupCols || []).includes(col);
              return (
                <label key={`site-${col}`} className="check-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePopupCol('sitePopupCols', col)}
                  />
                  <span>{col}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Sector Popup Fields */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span className="field-label" style={{ margin: 0 }}>Sector Popup Info</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => selectAllPopupCols('sectorPopupCols')}
                className="cat-reset"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => deselectAllPopupCols('sectorPopupCols')}
                className="cat-reset"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="check-list-wrap">
            {!popupHeaders.length && <div className="popup-fields-empty">Import a file to select fields.</div>}
            {popupHeaders.map((col) => {
              const checked = (mapping.sectorPopupCols || []).includes(col);
              return (
                <label key={`sec-${col}`} className="check-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePopupCol('sectorPopupCols', col)}
                  />
                  <span>{col}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
