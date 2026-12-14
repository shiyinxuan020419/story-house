// Small enamel illustrations stay sharp on high-density displays and offline.
const motifs = {
  music: '<path d="M13 22V7l14-3v15" fill="none" stroke-width="3"/><path d="M13 11l14-3v-4L13 7Z" fill="#8db89d"/><g fill="#4f8976"><ellipse cx="9" cy="23" rx="5" ry="4" transform="rotate(-20 9 23)"/><ellipse cx="23" cy="20" rx="5" ry="4" transform="rotate(-20 23 20)"/></g>',
  zoom: '<path d="m20 20 8 8" stroke-width="6"/><path d="m20 20 8 8" stroke="#c07d49" stroke-width="3"/><circle cx="13.5" cy="13.5" r="10" fill="#bcdfdf"/><path d="M7 13q1-5 6-6" stroke="white" stroke-width="2.5"/><path d="M10 14h8m-4 4v-8"/>',
  readers: '<path fill="#fff6dc" d="M10 14C1-2 12-2 14 13h4C19-2 30-2 22 14 34 33-2 33 10 14Z"/><path d="m11 7 1 4m10-4-2 4" stroke="#de8b78" stroke-width="2.6"/><path d="M11 18v1m10-1v1m-6 2 1 1 1-1m-4 2q2 2 3-1 1 3 3 1"/><path d="M8 21h1m14 0h1" stroke="#ec9c84" stroke-width="3"/><path d="m11 26 5 2 5-2v5l-5-2-5 2Z" fill="#b34935" stroke-width="1"/>',
  settings: '<path fill="#7c9fab" d="m13 3 1-1h4l1 1 1 3 2 1 3-1 3 3-1 4 3 1v5l-3 1-1 2 1 3-3 3-4-1-1 3h-6l-1-3-4 1-3-3 1-4-4-2v-5l4-2-1-4 3-3 4 1Z"/><circle cx="16" cy="16" r="6" fill="#fff3cd"/><path d="M6 15q1-5 5-6m5-4h1" stroke="#c2e2df" stroke-width="2"/>',
  book: '<path fill="#fff5da" d="M2 7q7-3 14 2 7-5 14-2v19q-7-3-14 1-7-4-14-1Z"/><path d="M16 10v17M5 12q4-1 8 1m-8 4q4-1 8 1m6-5q4-2 8-1m-8 6q4-2 8-1"/><path fill="#b65e49" d="M21 6v9l2-2 2 1V5Z"/>',
  words: '<rect x="3" y="5" width="22" height="23" rx="3" fill="#c36a46" transform="rotate(-8 14 17)"/><rect x="8" y="5" width="21" height="22" rx="3" fill="#f9e4a7" transform="rotate(8 18 16)"/><path d="m13 20 6-10 3 12m-7-5 7 1" stroke-width="2.5"/>',
  home: '<path fill="#f4ca82" d="M6 13h20v14H6Z"/><path fill="#c75c45" d="M2 14 16 3l14 11h-5l-9-7-9 7Z"/><path fill="#63937e" d="M13 27v-8q3-4 6 0v8Z"/>',
  arrow: '<path fill="#e3a642" stroke="#704a23" d="M4 12h12V6q0-3 3-1l10 9q2 2 0 4l-10 9q-3 2-3-1v-6H4Z"/><path stroke="#ffef9e" stroke-width="2" d="M7 14h11V8l9 8"/>',
  mark: '<path fill="#fdf1c9" d="M1 12q7-1 15 4 8-5 15-4v15q-7-2-15 3-8-5-15-3Z"/><path d="M16 16v13M4 17l9 3m6 0 9-3" stroke="#af7042"/><path fill="#edac44" d="m16 0 2 5 6 1-5 3 1 5-4-3-4 3 1-5-5-3 6-1Z"/>',
};
function icon(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('enamel', 'enamel-' + id);
  svg.innerHTML = '<g stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="#564536" stroke-width="1.6">' + motifs[id] + '</g>';
  return svg;
}
export function decorateRoom(root) {
  root.querySelector('.room-stamp').replaceChildren(icon('mark'));
  for (const id of ['music','zoom','readers','settings']) {
    root.querySelector('.room-tools [data-action="'+id+'"]').firstElementChild.replaceWith(icon(id));
  }
  for (const [action,id] of Object.entries({close:'home',chapters:'book',words:'words',open:'book'})) {
    const button = root.querySelector((action === 'open' ? '.room-intro ' : '.room-transport ')+'[data-action="'+action+'"]');
    const label = document.createElement('span');
    label.dataset.copy = button.dataset.copy;
    label.textContent = button.textContent;
    delete button.dataset.copy;
    button.replaceChildren(icon(id),label);
  }
  for (const button of root.querySelectorAll('.room-play-row .room-round')) button.replaceChildren(icon('arrow'));
  // Only paint while the mouse is actually travelling on the stage.
  const canvas = root.querySelector('canvas');
  const motes = Array.from({length: 12}, () => {
    const mote = document.createElement('i');
    mote.className = 'room-mote';
    mote.setAttribute('aria-hidden', 'true');
    root.append(mote);
    return mote;
  });
  let last = 0, x = 0, y = 0, index = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || event.buttons || reduce.matches || root.classList.contains('is-reduced')) return;
    if (event.timeStamp - last < 38 || Math.hypot(x - event.clientX, y - event.clientY) < 12) return;
    x = event.clientX;
    y = event.clientY;
    last = event.timeStamp;
    const spark = motes[index++ % motes.length];
    spark.style.left = x + 'px';
    spark.style.top = y + 'px';
    spark.animate([
      { transform: 'translate(-50%, -50%) scale(' + (index % 3 ? .58 : 1) + ')', opacity:.95 },
      { transform: 'translate(' + (-15 + (index % 5) * 5) + 'px, 21px) scale(.05) rotate(95deg)', opacity:0 },
    ], {duration:420, easing:'ease-out'});
  }, {passive:true});
}
