// Bundle the library locally so only tile images are fetched at runtime.
const fs = require('node:fs');
const path = require('node:path');
const root = path.dirname(require.resolve('leaflet'));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const assets = {
  css: read('leaflet.css'),
  js: '/*' + read('../LICENSE') + '*/\n' + read('leaflet.js').split('//# sourceMappingURL')[0],
};
fs.writeFileSync(
  path.join(__dirname, '../src/components/leaflet.generated.js'),
  'module.exports = ' + JSON.stringify(assets) + ';\n',
);
