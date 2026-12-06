import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEarthBalloon, buildEarthBalloonBody, buildEarthBalloonStyle, EARTH_BALLOON_STYLE } from './earthBalloon.js';

test('balloon matches the GSM single-column Field = Value layout in selection order', () => {
  const html = buildEarthBalloon({ title: 'TEST_0001', row: { SiteName: 'TEST_0001', CellName: 'TEST_0001_A1', FID: 0, hidden: 'omit' }, columns: ['SiteName', 'CellName', 'FID', 'SiteName'] });
  assert.match(html, /<table\b/);
  assert.equal((html.match(/<tr\b/g) || []).length, 3);
  assert.equal((html.match(/<td\b/g) || []).length, 3);
  assert.ok(!html.includes('<th'));
  assert.match(html, /<tr><td>Site Name = TEST_0001<\/td><\/tr>/);
  assert.match(html, /<tr><td>Cell Name = TEST_0001_A1<\/td><\/tr>/);
  assert.match(html, /<tr><td>FID = 0<\/td><\/tr>/);
  assert.ok(html.indexOf('Site Name =') < html.indexOf('Cell Name ='));
  assert.ok(!html.includes('omit'));
  assert.match(EARTH_BALLOON_STYLE, /<bgColor>ffffffff<\/bgColor><textColor>ff000000<\/textColor>/);
});

test('shared BalloonStyle template supplies CSS and title wrapper for compact descriptions', () => {
  const style = buildEarthBalloonStyle();
  assert.match(style, /<bgColor>ffffffff<\/bgColor><textColor>ff000000<\/textColor>/);
  assert.match(style, /font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1\.35;color:#000000;background-color:#ffffff/);
  assert.match(style, /font-size:14px;font-weight:bold/);
  assert.match(style, /\$\[name\]/);
  assert.match(style, /\$\[description\]/);
  const body = buildEarthBalloonBody({ row: { SiteName: 'TEST_0001', Band: 'L900' }, columns: ['SiteName', 'Band'] });
  assert.ok(!body.includes('<style>'));
  assert.ok(!body.includes('style="'));
  assert.match(body, /<tr><td>Site Name = TEST_0001<\/td><\/tr>/);
  assert.match(body, /<tr><td>Band = L900<\/td><\/tr>/);
});

test('balloon escapes titles, field names and values while preserving empty fields', () => {
  const html = buildEarthBalloon({ title: '<script>title</script>', row: { 'A"&': '<img onerror="alert(1)">', empty: null }, columns: ['A"&', 'empty'] });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img'));
  assert.match(html, /<tr><td>A&quot;&amp; = &lt;img/);
  assert.match(html, /<tr><td>empty = <\/td><\/tr>/);
});

test('balloon supports no selected fields', () => {
  const html = buildEarthBalloon({ title: 'Site', row: {} });
  assert.match(html, /No additional information/);
  assert.ok(!html.includes('<table'));
});
