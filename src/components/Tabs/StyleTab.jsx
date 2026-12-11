import React, { useState } from 'react';
import { Plus, Trash2, Search } from 'lucide-react';
import { IconPicker } from '../Modal/IconPicker';
import { MarkerIconPreview } from '../MarkerIconPreview';



const FILL_COLORS = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#0ea5e9', '#22c55e', '#f43f5e', '#a855f7'];

const ColorPalette = ({ label, value, onChange }) => (
  <div className="fill-color-picker">
    <div className="fill-color-label">{label}</div>
    <div className="fill-color-palette" role="group" aria-label={label}>
      {FILL_COLORS.map(color => (
        <button key={color} type="button" className="fill-color-swatch"
          style={{ backgroundColor: color }}
          aria-label={`Select ${label.toLowerCase()} ${color}`}
          aria-pressed={value?.toLowerCase() === color}
          title={color.toUpperCase()} onClick={() => onChange(color)} />
      ))}
      <label className="fill-color-custom" title={`Choose a custom ${label.toLowerCase()}`}>
        <span style={{ backgroundColor: value }} aria-hidden="true" />
        <input type="color" aria-label={`Custom ${label.toLowerCase()}`} value={value || '#ffffff'} onChange={event => onChange(event.target.value)} />
      </label>
    </div>
  </div>
);

export const StyleTab = ({
  baseMap = 'satellite',
  setBaseMap,
  defaultBeamwidth,
  setDefaultBeamwidth,
  defaultRadius,
  setDefaultRadius,
  defaultSectorColor,
  setDefaultSectorColor,
  defaultSiteColor = '#ffffff',
  setDefaultSiteColor,
  siteColorMode = 'default',
  setSiteColorMode,
  globalIconScale,
  setGlobalIconScale,
  siteIcon,
  onSiteIconChange,
  siteCategoryIcons = {},
  onCategoryIconChange,
  opacity,
  setOpacity,
  mapping,
  setMapping,
  headers = [],
  beamMode = 'default',
  setBeamMode,
  radiusMode = 'default',
  setRadiusMode,
  legends,
  updateLegend,
  colorMode = 'default',
  setColorMode,
  colorRanges = [],
  setColorRanges,
  visibility,
  setVisibility,
}) => {
  const [iconPickerTarget, setIconPickerTarget] = useState(null);
  // Category search filters for high-cardinality columns
  const [beamSearch, setBeamSearch] = useState('');
  const [radiusSearch, setRadiusSearch] = useState('');
  const [colorSearch, setColorSearch] = useState('');
  const [siteColorSearch, setSiteColorSearch] = useState('');

  // Color Range handlers
  const addColorRange = () => {
    setColorRanges((prev) => [
      ...prev,
      { opMin: '>=', min: '', opMax: '<=', max: '', color: '#3b82f6' },
    ]);
  };

  const removeColorRange = (index) => {
    setColorRanges((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateColorRange = (index, field, value) => {
    setColorRanges((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  // Filtered categories
  const filteredBeamCats = Object.keys(legends.beam || {}).filter((k) =>
    k.toLowerCase().includes(beamSearch.toLowerCase())
  );
  const filteredRadiusCats = Object.keys(legends.radius || {}).filter((k) =>
    k.toLowerCase().includes(radiusSearch.toLowerCase())
  );
  const filteredColorCats = Object.keys(legends.color || {}).filter((k) =>
    k.toLowerCase().includes(colorSearch.toLowerCase())
  );
  const filteredSiteColorCats = Object.keys(legends.siteColor || {}).filter((k) =>
    k.toLowerCase().includes(siteColorSearch.toLowerCase())
  );

  return (
    <div className="panel-enter style-panel">
      <section className="sidebar-section intro-section compact">
        <div className="section-kicker intro-step">STEP 03</div>
        <h1>Customize sector styling.</h1>
        <p>Configure antenna spread angles, coverage distance, sector colors and tower pins.</p>
      </section>


      {/* 1. ANTENNA BEAMWIDTH */}
      <section className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '10px' }}>
          ANTENNA BEAMWIDTH
        </div>

        {/* 2-Way Mode Toggle */}
        <div className="analysis-box" style={{ marginBottom: '14px' }}>
          <div className="analysis-tablist" role="tablist" aria-label="Antenna beamwidth mode">
            <button
              type="button"
              role="tab"
              aria-selected={beamMode === 'default'}
              className={`analysis-tab ${beamMode === 'default' ? 'active' : ''}`}
              onClick={() => setBeamMode('default')}
            >
              <span>Default</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={beamMode === 'category' || beamMode === 'custom'}
              className={`analysis-tab ${beamMode === 'category' || beamMode === 'custom' ? 'active' : ''}`}
              onClick={() => setBeamMode('category')}
            >
              <span>By Category</span>
            </button>
          </div>
        </div>

        {/* DEFAULT MODE */}
        {beamMode === 'default' && (
          <div className="setting-pair">
            <label>
              Default Beamwidth
              <span>Horizontal antenna spread angle</span>
            </label>
            <div className="setting-number">
              <input
                type="number"
                className="field-control"
                value={defaultBeamwidth}
                min="1"
                max="360"
                onChange={(e) => setDefaultBeamwidth(parseFloat(e.target.value) || 35)}
              />
              <span aria-hidden="true">°</span>
            </div>
          </div>
        )}

        {/* BY CATEGORY MODE */}
        {(beamMode === 'category' || beamMode === 'custom') && (
          <div>
            <div className="setting-pair">
              <label>
                Beamwidth Column
                <span>Read spread angle from column</span>
              </label>
              <select
                className="field-control"
                aria-label="Beamwidth column"
                title={mapping?.BeamCategory || 'Select column…'}
                value={mapping?.BeamCategory || ''}
                onChange={(e) => { setBeamSearch(''); setMapping((prev) => ({ ...prev, BeamCategory: e.target.value })); }}
              >
                <option value="">Select column…</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            {mapping?.BeamCategory ? (
              <div style={{ marginTop: '10px' }}>
                {Object.keys(legends.beam || {}).length > 5 && (
                  <div style={{ position: 'relative', marginBottom: '6px' }}>
                    <input
                      type="text"
                      className="field-control"
                      placeholder="Search categories..."
                      value={beamSearch}
                      onChange={(e) => setBeamSearch(e.target.value)}
                      style={{ height: '26px', fontSize: '9px', paddingLeft: '22px' }}
                    />
                    <Search
                      size={11}
                      style={{ position: 'absolute', left: '7px', top: '7px', color: 'var(--theme-muted, #82938f)' }}
                    />
                  </div>
                )}
                <div style={{ maxHeight: '160px', overflowY: 'auto' }}>
                  {filteredBeamCats.length === 0 ? (
                    <div style={{ fontSize: '9px', color: 'var(--theme-muted, #888)', fontStyle: 'italic', padding: '6px' }}>
                      No categories found in column
                    </div>
                  ) : (
                    filteredBeamCats.map((val) => (
                      <div key={val} className="cat-row">
                        <span className="cat-name" title={val}>
                          {val}
                        </span>
                        <div className="setting-number cat-number">
                          <input
                            type="number"
                            className="field-control"
                            value={legends.beam[val] ?? defaultBeamwidth}
                            min="1"
                            max="360"
                            onChange={(e) => updateLegend('beam', val, e.target.value)}
                          />
                          <span aria-hidden="true">°</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}

      </section>

      {/* 2. COVERAGE RADIUS */}
      <section className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '10px' }}>
          COVERAGE RADIUS
        </div>

        {/* 2-Way Mode Toggle */}
        <div className="analysis-box" style={{ marginBottom: '14px' }}>
          <div className="analysis-tablist" role="tablist" aria-label="Coverage radius mode">
            <button
              type="button"
              role="tab"
              aria-selected={radiusMode === 'default'}
              className={`analysis-tab ${radiusMode === 'default' ? 'active' : ''}`}
              onClick={() => setRadiusMode('default')}
            >
              <span>Default</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={radiusMode === 'category' || radiusMode === 'custom'}
              className={`analysis-tab ${radiusMode === 'category' || radiusMode === 'custom' ? 'active' : ''}`}
              onClick={() => setRadiusMode('category')}
            >
              <span>By Category</span>
            </button>
          </div>
        </div>

        {/* DEFAULT MODE */}
        {radiusMode === 'default' && (
          <div className="setting-pair">
            <label>
              Default Radius
              <span>Coverage reach in meters</span>
            </label>
            <div className="setting-number">
              <input
                type="number"
                className="field-control"
                value={defaultRadius}
                min="5"
                max="50000"
                onChange={(e) => setDefaultRadius(parseFloat(e.target.value) || 120)}
              />
              <span aria-hidden="true">m</span>
            </div>
          </div>
        )}

        {/* BY CATEGORY MODE */}
        {(radiusMode === 'category' || radiusMode === 'custom') && (
          <div>
            <div className="setting-pair">
              <label>
                Radius Column
                <span>Read distance category from column</span>
              </label>
              <select
                className="field-control"
                aria-label="Radius column"
                title={mapping?.RadiusCategory || 'Select column…'}
                value={mapping?.RadiusCategory || ''}
                onChange={(e) => { setRadiusSearch(''); setMapping((prev) => ({ ...prev, RadiusCategory: e.target.value })); }}
              >
                <option value="">Select column…</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            {mapping?.RadiusCategory ? (
              <div style={{ marginTop: '10px' }}>
                {Object.keys(legends.radius || {}).length > 5 && (
                  <div style={{ position: 'relative', marginBottom: '6px' }}>
                    <input
                      type="text"
                      className="field-control"
                      placeholder="Search categories..."
                      value={radiusSearch}
                      onChange={(e) => setRadiusSearch(e.target.value)}
                      style={{ height: '26px', fontSize: '9px', paddingLeft: '22px' }}
                    />
                    <Search
                      size={11}
                      style={{ position: 'absolute', left: '7px', top: '7px', color: 'var(--theme-muted, #82938f)' }}
                    />
                  </div>
                )}
                <div style={{ maxHeight: '160px', overflowY: 'auto' }}>
                  {filteredRadiusCats.length === 0 ? (
                    <div style={{ fontSize: '9px', color: 'var(--theme-muted, #888)', fontStyle: 'italic', padding: '6px' }}>
                      No categories found in column
                    </div>
                  ) : (
                    filteredRadiusCats.map((val) => (
                      <div key={val} className="cat-row">
                        <span className="cat-name" title={val}>
                          {val}
                        </span>
                        <div className="setting-number cat-number">
                          <input
                            type="number"
                            className="field-control"
                            value={legends.radius[val] ?? defaultRadius}
                            min="1"
                            max="50000"
                            onChange={(e) => updateLegend('radius', val, e.target.value)}
                          />
                          <span aria-hidden="true">m</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}

      </section>

      {/* 3. SECTOR COLOR */}
      <section className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '10px' }}>
          SECTOR COLOR
        </div>

        {/* 3-Way Mode Toggle */}
        <div className="analysis-box" style={{ marginBottom: '14px' }}>
          <div className="analysis-tablist" role="tablist" aria-label="Sector color mode">
            <button
              type="button"
              role="tab"
              aria-selected={colorMode === 'default'}
              className={`analysis-tab ${colorMode === 'default' ? 'active' : ''}`}
              onClick={() => setColorMode('default')}
            >
              <span>Single Color</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={colorMode === 'category'}
              className={`analysis-tab ${colorMode === 'category' ? 'active' : ''}`}
              onClick={() => setColorMode('category')}
            >
              <span>Categorized</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={colorMode === 'range'}
              className={`analysis-tab ${colorMode === 'range' ? 'active' : ''}`}
              onClick={() => setColorMode('range')}
            >
              <span>Numeric Range</span>
            </button>
          </div>
        </div>

        {colorMode === 'default' && <ColorPalette label="Fill Color" value={defaultSectorColor} onChange={setDefaultSectorColor} />}

        {/* BY CATEGORY MODE */}
        {colorMode === 'category' && (
          <div>
            <div className="setting-pair">
              <label>
                Color Column
                <span>Determine color by column category</span>
              </label>
              <select
                className="field-control"
                aria-label="Color column"
                title={mapping?.ColorCode || 'Select column…'}
                value={mapping?.ColorCode || ''}
                onChange={(e) => { setColorSearch(''); setMapping((prev) => ({ ...prev, ColorCode: e.target.value })); }}
              >
                <option value="">Select column…</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            {mapping?.ColorCode ? (
              <div style={{ marginTop: '10px' }}>
                {Object.keys(legends.color || {}).length > 5 && (
                  <div style={{ position: 'relative', marginBottom: '6px' }}>
                    <input
                      type="text"
                      className="field-control"
                      placeholder="Search categories..."
                      value={colorSearch}
                      onChange={(e) => setColorSearch(e.target.value)}
                      style={{ height: '26px', fontSize: '9px', paddingLeft: '22px' }}
                    />
                    <Search
                      size={11}
                      style={{ position: 'absolute', left: '7px', top: '7px', color: 'var(--theme-muted, #82938f)' }}
                    />
                  </div>
                )}
                <div style={{ maxHeight: '160px', overflowY: 'auto' }}>
                  {filteredColorCats.length === 0 ? (
                    <div style={{ fontSize: '9px', color: 'var(--theme-muted, #888)', fontStyle: 'italic', padding: '6px' }}>
                      No categories found in column
                    </div>
                  ) : (
                    filteredColorCats.map((val) => (
                      <div key={val} className="cat-row">
                        <span className="cat-name" title={val}>
                          {val}
                        </span>
                        <input
                          type="color"
                          value={legends.color[val] || '#0ea5e9'}
                          onChange={(e) => updateLegend('color', val, e.target.value)}
                          style={{
                            width: '24px',
                            height: '24px',
                            padding: 0,
                            border: '1px solid #cfdad7',
                            cursor: 'pointer',
                            borderRadius: '2px',
                          }}
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* NUMERIC RANGE MODE */}
        {colorMode === 'range' && (
          <div>
            <div className="setting-pair">
              <label>
                Numeric Column
                <span>Read numeric value to evaluate</span>
              </label>
              <select
                className="field-control"
                aria-label="Color column"
                title={mapping?.ColorCode || 'Select column…'}
                value={mapping?.ColorCode || ''}
                onChange={(e) => setMapping((prev) => ({ ...prev, ColorCode: e.target.value }))}
              >
                <option value="">-- Select Numeric Column --</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {colorRanges.map((r, idx) => (
                <div key={idx} className="range-rule-box">
                  <select
                    value={r.opMin}
                    onChange={(e) => updateColorRange(idx, 'opMin', e.target.value)}
                    className="field-control"
                    style={{ width: '46px', height: '26px', padding: '0 2px', fontSize: '9px' }}
                  >
                    <option value=">=">&gt;=</option>
                    <option value=">">&gt;</option>
                    <option value="=">=</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Min"
                    value={r.min}
                    onChange={(e) => updateColorRange(idx, 'min', e.target.value)}
                    className="field-control"
                    style={{ flex: 1, height: '26px', fontSize: '9px', padding: '0 4px' }}
                  />
                  <select
                    value={r.opMax}
                    onChange={(e) => updateColorRange(idx, 'opMax', e.target.value)}
                    className="field-control"
                    style={{ width: '46px', height: '26px', padding: '0 2px', fontSize: '9px' }}
                  >
                    <option value="<=">&lt;=</option>
                    <option value="<">&lt;</option>
                    <option value="=">=</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Max"
                    value={r.max}
                    onChange={(e) => updateColorRange(idx, 'max', e.target.value)}
                    className="field-control"
                    style={{ flex: 1, height: '26px', fontSize: '9px', padding: '0 4px' }}
                  />
                  <input
                    type="color"
                    value={r.color}
                    onChange={(e) => updateColorRange(idx, 'color', e.target.value)}
                    style={{
                      width: '24px',
                      height: '24px',
                      border: '1px solid #cfdad7',
                      padding: 0,
                      cursor: 'pointer',
                      borderRadius: '2px',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => removeColorRange(idx)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--theme-danger, #b0392c)',
                      cursor: 'pointer',
                      padding: '2px',
                    }}
                    title="Remove range rule"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={addColorRange}
                className="btn-dashed-add"
              >
                <Plus size={11} /> Add Color Range
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. SITE TOWER MARKER */}
      <section className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '10px' }}>
          SITE TOWER MARKER
        </div>

        <IconPicker
          isOpen={iconPickerTarget !== null}
          onClose={() => setIconPickerTarget(null)}
          currentIcon={iconPickerTarget?.category !== undefined
            ? { ...siteIcon, ...siteCategoryIcons[iconPickerTarget.category], color: siteCategoryIcons[iconPickerTarget.category]?.color || legends.siteColor?.[iconPickerTarget.category] || '#ffffff', scale: siteCategoryIcons[iconPickerTarget.category]?.scale ?? 1 }
            : { ...siteIcon, color: defaultSiteColor, scale: globalIconScale }}
          onSelect={(config) => {
            if (iconPickerTarget?.category !== undefined) onCategoryIconChange(iconPickerTarget.category, config);
            else onSiteIconChange(config);
          }}
        />

        {/* 2-Way Mode Toggle */}
        <div className="analysis-box" style={{ marginBottom: '14px' }}>
          <div className="analysis-tablist" role="tablist" aria-label="Site marker mode">
            <button
              type="button"
              role="tab"
              aria-selected={siteColorMode === 'default'}
              className={`analysis-tab ${siteColorMode === 'default' ? 'active' : ''}`}
              onClick={() => setSiteColorMode('default')}
            >
              <span>Single Color</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={siteColorMode === 'category'}
              className={`analysis-tab ${siteColorMode === 'category' ? 'active' : ''}`}
              onClick={() => setSiteColorMode('category')}
            >
              <span>Categorized</span>
            </button>
          </div>
        </div>

        {siteColorMode === 'default' && (
          <>
            <button type="button" className="site-icon-selector marker-icon-control" aria-label="Choose site marker icon" onClick={() => setIconPickerTarget({})}>
              {siteIcon?.type === 'ge_icon'
                ? <MarkerIconPreview url={siteIcon.url} color={defaultSiteColor} label={siteIcon.name || 'Selected marker'} />
                : <span className="site-icon-circle" style={{ background: siteIcon?.type === 'none' ? 'transparent' : defaultSiteColor, borderStyle: siteIcon?.type === 'none' ? 'dashed' : 'solid' }} />}
              <span><strong>{siteIcon?.type === 'none' ? 'No Icon' : siteIcon?.name || 'Site Marker'}</strong><small>{siteIcon?.type === 'none' ? 'Site marker hidden' : 'Choose marker icon'}</small></span>
              <span className="site-icon-change">Change…</span>
            </button>
          </>
        )}

        {/* BY CATEGORY MODE */}
        {siteColorMode === 'category' && (
          <div>
            <div className="setting-pair">
              <label>
                Marker Icon Column
                <span>Customize marker icons and colors by category</span>
              </label>
              <select
                className="field-control"
                aria-label="Marker icon column"
                title={mapping?.SiteColorColumn || 'Select column…'}
                value={mapping?.SiteColorColumn || ''}
                onChange={(e) => { setSiteColorSearch(''); setMapping((prev) => ({ ...prev, SiteColorColumn: e.target.value })); }}
              >
                <option value="">Select column…</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            {mapping?.SiteColorColumn ? (
              <div style={{ marginTop: '10px' }}>
                {Object.keys(legends.siteColor || {}).length > 5 && (
                  <div style={{ position: 'relative', marginBottom: '6px' }}>
                    <input
                      type="text"
                      className="field-control"
                      placeholder="Search categories..."
                      value={siteColorSearch}
                      onChange={(e) => setSiteColorSearch(e.target.value)}
                      style={{ height: '26px', fontSize: '9px', paddingLeft: '22px' }}
                    />
                    <Search
                      size={11}
                      style={{ position: 'absolute', left: '7px', top: '7px', color: 'var(--theme-muted, #82938f)' }}
                    />
                  </div>
                )}
                <div style={{ maxHeight: '160px', overflowY: 'auto' }}>
                  {filteredSiteColorCats.length === 0 ? (
                    <div style={{ fontSize: '9px', color: 'var(--theme-muted, #888)', fontStyle: 'italic', padding: '6px' }}>
                      No categories found in column
                    </div>
                  ) : (
                    filteredSiteColorCats.map((val) => (
                      <div key={val} className="cat-row">
                        <span className="cat-name" title={val}>
                          {val}
                        </span>
                        <button
                          type="button"
                          className="category-marker-picker"
                          aria-label={`Choose icon for ${val}`}
                          title={`Choose icon for ${val}`}
                          onClick={() => setIconPickerTarget({ category: val })}
                        >
                          {(siteCategoryIcons[val] || siteIcon)?.type === 'ge_icon'
                            ? <MarkerIconPreview url={(siteCategoryIcons[val] || siteIcon).url} color={siteCategoryIcons[val]?.color || legends.siteColor?.[val] || '#ffffff'} size={22} />
                            : <span className="category-marker-dot" style={{ background: legends.siteColor[val] || defaultSiteColor }} />}
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16 4l4 4L8 20H4v-4z" /></svg>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* 5. MAP DISPLAY & VISIBILITY */}
      <section className="sidebar-section border-top">
        <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '12px' }}>
          MAP DISPLAY &amp; VISIBILITY
        </div>

        {/* Global Marker Scale Slider */}
        <div className="range-setting" style={{ marginTop: '4px' }}>
          <div>
            <label htmlFor="style-marker-scale">Marker scale</label>
            <span>{globalIconScale.toFixed(1)}×</span>
          </div>
          <input
            id="style-marker-scale"
            type="range"
            min="0.5"
            max="2.5"
            step="0.1"
            value={globalIconScale}
            onChange={(e) => setGlobalIconScale(parseFloat(e.target.value))}
          />
        </div>

        {/* Sector Fill Opacity Slider */}
        <div className="range-setting" style={{ marginTop: '14px', marginBottom: '18px' }}>
          <div>
            <label htmlFor="style-sector-opacity">Sector fill opacity</label>
            <span>{opacity}%</span>
          </div>
          <input
            id="style-sector-opacity"
            type="range"
            min="10"
            max="100"
            step="5"
            value={opacity}
            onChange={(e) => setOpacity(parseInt(e.target.value, 10))}
          />
        </div>

        {/* Layer Visibility Toggles */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            borderTop: '1px solid var(--theme-field-border, #eef3f1)',
            paddingTop: '14px',
          }}
        >
          {[
            { id: 'beams', label: 'Sector Beams', desc: 'Render antenna wedge polygons on map' },
            {id: 'siteMarkers', label: 'Site Markers', desc: 'Show site tower markers' },
            { id: 'siteLabels', label: 'Site Labels', desc: 'Always show site names beside points' },
            { id: 'cellLabels', label: 'Cell Labels', desc: 'Always show cell / sector IDs on map' },
          ].map((opt) => (
            <label key={opt.id} className="check-row" style={{ marginTop: 0, padding: '2px 0' }}>
              <input
                type="checkbox"
                checked={visibility[opt.id]}
                onChange={(e) =>
                  setVisibility((prev) => ({ ...prev, [opt.id]: e.target.checked }))
                }
              />
              <span>
                <strong>{opt.label}</strong>
                <small>{opt.desc}</small>
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* BASE MAP SWITCHER */}
      {setBaseMap && (
        <section className="sidebar-section border-top">
          <div className="section-kicker" style={{ fontSize: '8.5px', marginBottom: '10px' }}>
            BASE MAP
          </div>
          <div className="analysis-box">
            <div className="analysis-tablist" role="tablist" aria-label="Base map style">
              {[
                { id: 'satellite', label: 'Sat' },
                { id: 'osm', label: 'OSM' },
                { id: 'terrain', label: 'Ter' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={baseMap === opt.id}
                  className={`analysis-tab ${baseMap === opt.id ? 'active' : ''}`}
                  onClick={() => setBaseMap(opt.id)}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
