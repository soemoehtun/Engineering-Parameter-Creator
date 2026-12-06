import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { createKMZBytes } from './kmzCore.js';

const options = () => ({
  inputFilename: 'network.csv',
  filteredData: [
    {site:'TEST',cell:'medium',lat:16.8,lon:96.1,az:65,radius:200,color:'blue',zero:0},
    {site:'TEST',cell:'short',lat:16.8,lon:96.1,az:65,radius:100,color:'green',zero:0},
    {site:'TEST',cell:'large',lat:16.8,lon:96.1,az:65,radius:300,color:'orange',zero:0},
  ],
  mapping:{SiteName:'site',SectorName:'cell',Latitude:'lat',Longitude:'lon',Azimuth:'az',RadiusCategory:'radius',ColorCode:'color',sitePopupCols:['site','zero'],sectorPopupCols:['cell','zero']},
  legends:{radius:{},color:{blue:'#0ea5e9',green:'#10b981',orange:'#f59e0b'}},
  defaultBeamwidth:35,defaultRadius:120,radiusMode:'category',colorMode:'category',opacity:100,
  markerStyles:[{key:'default',type:'ge_icon',color:'#fff',scale:1,exportCentered:true,exportUrl:'icons/custom.png'}],
  iconAssets:{'icons/custom.png':btoa('test icon')},visibility:{siteLabels:true,cellLabels:false},
});

test('streamed KMZ preserves attributes, colors, ordering, labels and icon assets',()=>{
  const updates=[];
  const result=createKMZBytes({...options(),onProgress:p=>updates.push(p.percent)});
  const zip=unzipSync(result.bytes);
  const xml=strFromU8(zip['doc.kml']);
  assert.equal(result.sites,1); assert.equal(result.sectors,3);
  assert.equal(strFromU8(zip['icons/custom.png']),'test icon');
  assert.equal((xml.match(/<tr><td>zero = 0<\/td><\/tr>/g)||[]).length,4);
  const styles=xml.split('<Folder><name>Sites</name>')[0];
  assert.deepEqual([...styles.matchAll(/<PolyStyle><color>(.*?)<\/color>/g)].map(m=>m[1].toUpperCase()),['FF0B9EF5','FFE9A50E','FF81B910']);
  assert.equal((styles.match(/<outline>0<\/outline>/g)||[]).length,3);
  assert.match(styles,/<hotSpot x="0.5"/); assert.match(styles,/<scale>0.55<\/scale>/);
  const sectors=xml.split('<Folder><name>Sectors</name>')[1];
  assert.deepEqual([...sectors.matchAll(/<Placemark><name>(.*?)<\/name>/g)].map(m=>m[1]),['large','medium','short']);
  assert.deepEqual([...sectors.matchAll(/<styleUrl>(.*?)<\/styleUrl>/g)].map(m=>m[1]),['#sc_0','#sc_1','#sc_2']);
  assert.equal(updates.at(-1),100);
  assert.ok(xml.endsWith('</Document></kml>'));
});

test('progress is incremental, source data is not reordered, and styles are deduplicated',()=>{
  const input=options(); const row=input.filteredData[0];
  input.filteredData=Array.from({length:1000},(_,i)=>({...row,cell:`cell-${i}`}));
  const updates=[];
  const result=createKMZBytes({...input,onProgress:p=>updates.push(p.percent)});
  const xml=strFromU8(unzipSync(result.bytes)['doc.kml']);
  assert.equal(result.sectors,1000);
  assert.ok(updates.length>=5); assert.ok(updates.every((v,i)=>!i||v>=updates[i-1]));
  assert.equal(input.filteredData[0].cell,'cell-0');
  // 1 shared Site style + 1 shared Sector style instead of 1001 duplicated blocks.
  assert.equal((xml.match(/<Style id="/g)||[]).length,2);
  assert.ok(xml.length < 700_000, `Expected compact doc.kml under 700KB, got ${xml.length} bytes`);
});

test('missing coordinates are rejected without a corrupt download',()=>{
  assert.throws(()=>createKMZBytes({...options(),filteredData:[{site:'bad'}]}),/No valid rows/);
});
