export const SAMPLE_COLUMNS = ['SiteName', 'CellName', 'Latitude', 'Longitude', 'Azimuth', 'PCI', 'Township', 'Band'];

// Deterministic, fictional data for testing; no real network records are used.
export const createSampleData = () => {
  const bands = ['L900', 'L1800', 'L2100'];
  const rows = [];
  let seed = 73149;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 1; i <= 100; i++) {
    const site = `TEST_${String(i).padStart(4, '0')}`;
    const lat = Number((16.72 + random() * 0.48).toFixed(6));
    const lon = Number((95.83 + random() * 0.57).toFixed(6));
    const baseAzimuth = Math.floor(random() * 120);
    const zone = `Test_Zone_${String(Math.ceil(i / 10)).padStart(2, '0')}`;
    for (let sector = 0; sector < 3; sector++) {
      for (let band = 0; band < bands.length; band++) {
        rows.push({
          SiteName: site,
          CellName: `${site}_${'ABC'[sector]}${band + 1}`,
          Latitude: lat,
          Longitude: lon,
          Azimuth: baseAzimuth + sector * 120,
          PCI: Math.floor(random() * 504),
          Township: zone,
          Band: bands[band],
        });
      }
    }
  }
  return rows;
};
