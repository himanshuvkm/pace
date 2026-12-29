const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const html = require('../src/components/map-document');

const chrome = process.env.CHROME_BIN || 'google-chrome-stable';
const available = spawnSync(chrome, ['--version']).status === 0;

test('Android map renders offline overlays and reports selections to the app', {
  skip: available ? false : 'Set CHROME_BIN to a Chromium executable',
}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pace-map-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'test.html');
  const run = `<script>
    const events = [];
    window.ReactNativeWebView = {postMessage: s => events.push(JSON.parse(s))};
    const center = [28, 77];
    renderMap({center, radius: 2, mode: 'nearby', points: [[null, 0, 0], [28.01, 77, 92]]});
    const pins = layer.getLayers().filter(item => item instanceof L.Marker);
    pins[1].fire('click');
    pins[0].setLatLng([29,78]).fire('dragend');
    renderMap({center, mode:'meeting'});
    map.fire('click', {latlng: L.latLng(center)});
    renderMap({center, mode:'route', points:[center,[28.1,77]]});
    map.fire('click', {latlng: L.latLng([30,76])});
    document.title = JSON.stringify({events, layers:layer.getLayers().length});
  </script>`;
  fs.writeFileSync(file, html.replace('</body>', run + '</body>'));
  const dom = execFileSync(chrome, [
    '--headless', '--disable-gpu', '--user-data-dir=' + dir,
    '--host-resolver-rules=MAP tile.openstreetmap.org ~NOTFOUND',
    '--dump-dom', 'file://' + file,
  ], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] });
  const title = dom.match(/<title>([^<]+)<\/title>/);
  assert.ok(title, 'Map failed to initialize');
  assert.deepEqual(JSON.parse(title[1]), {
    events: [{ index: 1 }, { point: [29,78] }, { point: [28,77] }, { point: [30,76] }],
    layers: 3,
  });
});
