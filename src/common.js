const icons = {
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  wifi: '<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1"/>',
  light: '<path d="M9 18h6m-5 4h4M8 14a6 6 0 1 1 8 0l-1 2H9z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8-1m-4 9v2"/>',
  curtains: '<path d="M3 4h18M4 5v15h6V5m10 0v15h-6V5M7 6v11m10-11v11"/>',
  camera: '<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3"/><path d="m7 6 2-3h6l2 3"/>',
  scene: '<path d="M20 15a8 8 0 0 1-11-11 9 9 0 1 0 11 11Z"/><path d="M17 3v6m-3-3h6"/>',
  music: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',
  climate: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z"/><path d="M12 11v7"/>',
  humidity: '<path d="M12 3C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-12Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',
  sunlight: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  blinds: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18"/>',
  rooms: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h9"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.6l6.2-.9z"/>',
  arrow: '<path d="M6 18 18 6M8 6h10v10"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  power: '<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>',
  fountain: '<path d="M3 17h18l-3 5H6zM12 17V7m0 4C6 2 3 8 4 11m8 0c6-9 9-3 8 0M12 7c-4-6-5-3-5-1m5 1c4-6 5-3 5-1"/>',
  av: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4m-2-14 5 3-5 3z"/>',
  zones: '<rect x="2" y="3" width="14" height="12" rx="3"/><path d="M7 19h11a3 3 0 0 0 3-3V8M7 7h5m-5 4h3"/><circle cx="18" cy="20" r="1"/>',
  dartboard: '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="6"/><circle cx="11" cy="13" r="2.5"/><path d="m11 13 9-9m-3 0 3-3v4l3 1-3 2-3-1z"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.home}</svg>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const safeLink = value => {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};

function controlArtwork(item,state) {
    const attrs=state?.attributes || {};
    const on=state?.state==='on';
    const position=Math.max(0,Math.min(100,attrs.current_position ?? (state?.state==='closed'?0:100)));
    let drawing;
    if(item.type==='light') drawing=`<g class="bulb-rays" opacity="${on?1:0}"><path d="M40 6V1M15 16l-4-4m58 4 4-4M8 40H2m76 0h-6"/></g><path class="bulb-glass" d="M27 57c0-11-10-12-10-27a23 23 0 0 1 46 0c0 15-10 16-10 27z"/><path d="M28 64h24m-23 6h22m-18 6h14M33 55l-5-20 12 7 12-7-5 20"/>`;
    else if(item.type==='lock') drawing=`<rect class="lock-body" x="17" y="35" width="46" height="39" rx="9"/><path class="lock-shackle" d="${state?.state==='locked'?'M25 35V22a15 15 0 0 1 30 0v13':'M25 35V22a15 15 0 0 1 30-3'}"/><circle cx="40" cy="52" r="3"/><path d="M40 55v6"/>`;
    else if(/curtain/i.test(item.label)) {
      const width=9+(100-position)*.23;
      drawing=`<path d="M6 10h68M9 15v58m62-58v58"/><path class="curtain-fabric" d="M10 15h${width}v55H10zM${70-width} 15h${width}v55H${70-width}z"/><path opacity=".45" d="M15 18v48m50-48v48"/>`;
    } else drawing=`<rect class="window-glass" x="12" y="8" width="56" height="65" rx="4"/><path opacity=".35" d="M40 9v63M13 43h54"/><svg x="13" y="10" width="54" height="${Math.max(4,(100-position)*.6)}" viewBox="0 0 54 ${Math.max(4,(100-position)*.6)}" overflow="hidden"><path class="blind-shade" d="M0 0h54v65H0z"/>${Array.from({length:11},(_,i)=>`<path d="M0 ${i*6}h54" opacity=".35"/>`).join('')}</svg><path d="M10 8h60M73 12v37m-2 0h4"/>`;
    const rgb=(Array.isArray(attrs.rgb_color)?attrs.rgb_color:[255,213,148]).slice(0,3).map(n=>Math.max(0,Math.min(255,Number(n)||0)));
    return `<span class="control-art ${item.type==='light' && on?'illuminated':''}" style="--bulb-colour:rgb(${rgb.join(',')})" aria-hidden="true"><svg viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg></span>`;
  }
function sourceArtwork(source) {
    const apple=/Apple/i.test(source), sky=/Sky/i.test(source), ps=/PS5|Playstation/i.test(source), xbox=/Xbox/i.test(source);
    return `<svg class="source-artwork" viewBox="0 0 180 90" role="img" aria-label="${escapeHtml(source)} device">${apple ? '<rect x="37" y="17" width="106" height="61" rx="15" fill="#111a1b" stroke="#89928d"/><text x="90" y="55" fill="#e4e7df" font-size="22" font-family="sans-serif" text-anchor="middle">tv</text><circle cx="132" cy="66" r="2" fill="#9dd5ab"/>' : sky ? '<rect x="26" y="52" width="128" height="25" rx="8" fill="#bfc9cd"/><path d="M40 62h60" stroke="#65777c"/><text x="90" y="42" fill="#b4d1ff" font-size="40" font-family="sans-serif" font-style="italic" text-anchor="middle">sky</text>' : ps ? '<path d="M74 10 96 12 102 77H64z" fill="#e3e8e5"/><path d="M82 13h8l5 64H76z" fill="#18252c"/><path d="M109 52q10-15 23 0l13 23q2 8-6 8l-10-8h-17l-8 8q-10 0-6-10z" fill="#cfd8d5"/><path d="M111 62v12m-6-6h12" stroke="#394c51"/><circle cx="132" cy="66" r="3" fill="#537a91"/>' : xbox ? '<rect x="51" y="9" width="51" height="70" rx="4" fill="#17201b" stroke="#6d8271"/><ellipse cx="77" cy="12" rx="22" ry="5" fill="#5d9c53"/><circle cx="125" cy="53" r="26" fill="#569d61"/><path d="m107 33 36 40m0-40-36 40" stroke="#d5e6d5" stroke-width="5"/>' : '<rect x="30" y="10" width="120" height="65" rx="7" fill="#30424a" stroke="#a1b4b7"/><path d="M72 83h36m-18-9v9" stroke="#a1b4b7" stroke-width="4"/><path d="m80 29 23 15-23 15z" fill="#b5d0b2"/>'}</svg>`;
  }
