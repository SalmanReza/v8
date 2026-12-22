/*
 * Instrument compositor. A high-resolution underlay carries the geometry.
 * Text, hover targets, moving bodies and the live readout remain native SVG.
 * Keep the SVG as an immediate fallback and publish only complete frames.
 */
const NS = 'http://www.w3.org/2000/svg';
function geometry(svg, sky, pixels) {
  const output = document.createElementNS(NS,'svg');
  output.setAttribute('viewBox',svg.getAttribute('viewBox'));
  for (const dimension of ['width','height']) output.setAttribute(dimension,pixels);
  output.setAttribute('shape-rendering','geometricPrecision');
  output.setAttribute('stroke-linecap','round');
  const layers = sky
    ? ['#skyPlateArt > defs','.sp-bezel','.sp-grid']
    : ['#clockDial','#clockPrayerRing','#clockRings'];
  for (const selector of layers) {
    const source = svg.querySelector(selector);
    if (!source) return null;
    output.append(source.cloneNode(true));
  }
  output.querySelectorAll('text,.fbpad').forEach(node=>node.remove());
  output.querySelectorAll('[data-tip]').forEach(node=>node.removeAttribute('data-tip'));
  return output;
}

export function dialSurface(svg,sky=false) {
  const canvas = document.createElement('canvas');
  const ready = sky ? 'has-sky-surface' : 'has-dial-surface';
  canvas.className = sky ? 'sky-surface' : 'dial-surface';
  canvas.setAttribute('aria-hidden','true');
  svg.before(canvas);
  let revision=0, timer, painted='';
  const sizeOf=()=>Math.ceil((svg.getBoundingClientRect().width || svg.clientWidth)*(window.devicePixelRatio||1)*1.5);
  const key=()=>revision+':'+sizeOf();
  const show=visible=>{
    svg.classList.toggle(ready,visible);
    canvas.style.visibility=visible?'visible':'hidden';
  };
  function request() {
    clearTimeout(timer);
    if (painted && painted===key()) {show(true);return;}
    if (!sizeOf()) {show(false);return;}
    timer=setTimeout(()=>paint(key()).catch(()=>show(false)),48);
  }
  async function paint(token) {
    const size=sizeOf();
    if (!size || size>4608 || !svg.querySelector(sky?'.sp-grid':'.rc-seg')) {show(false);return;}
    const highSize=Math.min(size*3,4096);
    const layer=geometry(svg,sky,highSize);
    if (!layer) {show(false);return;}
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+
      encodeURIComponent(new XMLSerializer().serializeToString(layer));
    try { await image.decode(); } catch {
      if (token===key()) show(false);
      return;
    }
    if (token!==key()) return;
    const scratch=document.createElement('canvas');
    scratch.width=scratch.height=highSize;
    const high=scratch.getContext('2d'), screen=canvas.getContext('2d');
    if (!high || !screen) {show(false);return;}
    high.drawImage(image,0,0,highSize,highSize);
    canvas.width=canvas.height=size;
    screen.imageSmoothingEnabled=true;
    screen.imageSmoothingQuality='high';
    screen.drawImage(scratch,0,0,size,size);
    scratch.width=scratch.height=0;
    painted=token;
    show(true);
  }
  if (typeof ResizeObserver==='function') new ResizeObserver(request).observe(svg);
  window.addEventListener('resize',request);
  function watchDensity(){
    const media=matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    media.addEventListener('change',()=>{request();watchDensity();},{once:true});
  }
  watchDensity();
  return function redraw(){
    revision++;
    // Keep the last complete frame until its replacement is decoded.
    request();
  };
}
