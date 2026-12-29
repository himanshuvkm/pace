const leaflet = require('./leaflet.generated');

// All coordinates arrive via the bridge after the document loads. Never insert
// runner names, locations or other user content into the HTML.
module.exports = `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org data:">
<style>${leaflet.css}
body,#map {margin:0;height:100vh;background:#eceee8}
.pin {background:#183c31;color:white;font:bold 12px system-ui;text-align:center;line-height:30px;border:2px solid white;border-radius:20px;box-shadow:0 1px 5px #0005}
#notice {position:absolute;top:44%;left:10%;right:10%;z-index:1000;padding:10px;background:#fff;border-radius:12px;font:14px system-ui;text-align:center}
</style></head><body><div id="map"></div><div hidden id="notice">Map tiles unavailable. Check your connection.</div>
<script>${leaflet.js}
</script><script>
const send = value => window.ReactNativeWebView.postMessage(JSON.stringify(value));
const map = L.map('map',{zoomControl:false,attributionControl:false,maxZoom:19});
L.control.attribution({position:'topright',prefix:false}).addTo(map);
const notice = document.querySelector('#notice');
let loaded = false;
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
  attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
  maxZoom:19
}).on('loading',()=> loaded=false).on('tileload',()=>{loaded=true;notice.hidden=true})
.on('load',()=>notice.hidden=loaded).addTo(map);
const layer = L.layerGroup().addTo(map);
const valid = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0])<=90 && Math.abs(p[1])<=180;
const move = p => send({point:[p.lat,p.wrap().lng]});
function pin(p,label,draggable=false) {
  const icon=L.divIcon({className:'pin',html:String(label),iconSize:[42,30]});
  return L.marker(p,{icon,draggable}).addTo(layer);
}
let camera;
window.renderMap = ({center,radius,mode,points})=>{
  if(!valid(center))return;
  layer.clearLayers();
  map.off('click');
  const key=JSON.stringify([center,radius,mode]);
  if(key!==camera){
    camera=key;
    if(radius)map.fitBounds(L.latLng(center).toBounds(radius*2300));
    else map.setView(center,14);
  }
  if(mode==='route'){
    const path=points.filter(valid);
    L.polyline(path,{color:'#a6331b',weight:4}).addTo(layer);
    path.forEach((p,i)=>pin(p,i+1));
  }else{
    pin(center,mode==='nearby'?'YOU':'●',true).on('dragend',e=>move(e.target.getLatLng()));
    if(mode==='nearby'){
      L.circle(center,{radius:radius*1000,color:'#1b4332',weight:2,interactive:false}).addTo(layer);
      points.forEach((p,i)=>{
        if(valid(p))pin(p,Math.round(p[2])+'%').on('click',()=>send({index:i}));
      });
    }
  }
  if(mode!=='nearby')map.on('click',e=>move(e.latlng));
};
</script></body></html>`;
