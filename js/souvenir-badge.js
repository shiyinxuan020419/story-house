const swatches = {
  hat: ['#ceaa5c', '#795426'], hoe: ['#c7b486', '#5d5644'],
  ears: ['#dfa586', '#8e513f'], stump: ['#c59664', '#77564c'],
  rice: ['#d9b24e', '#705327'],
  boat: ['#7fc5b3', '#294d52'], fish: ['#ec986c', '#763e2b'],
  mark: ['#d8a05f', '#703e26'], river: ['#8dcacb', '#275559'], guest: ['#da9e75', '#653c31'],
  butterfly: ['#eb8e79', '#754038'], jar: ['#a7c493', '#345346'], kid: ['#f3bf76', '#603627'],
  stone: ['#a2afc9', '#404866'], water: ['#81cbd1', '#235365'],
  rabbit: ['#f1a791', '#773e39'], start: ['#eeb758', '#844628'], tree: ['#9ec683', '#345837'],
  turtle: ['#73b99c', '#254e42'], finish: ['#ef957a', '#663c32'],
  sun: ['#ffbd55', '#9b501d'], bottle: ['#99caba', '#244e51'], beak: ['#eca474', '#413343'],
  pebble: ['#beacc8', '#554159'], crow: ['#8ebccd', '#302f49'],
};

export function paintSouvenir(context, id, size) {
  const [base, ink] = swatches[id] ?? swatches.hat;
  context.save();
  context.scale(size / 100, size / 100);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const enamel = context.createRadialGradient(36, 22, 0, 50, 50, 50);
  enamel.addColorStop(0, '#ffedba');
  enamel.addColorStop(.75, base);
  enamel.addColorStop(1, ink);
  context.fillStyle = enamel;
  context.beginPath();
  context.arc(50, 50, 48, 0, Math.PI * 2);
  context.fill();
  context.lineWidth = 1.75;
  context.strokeStyle = '#fff5c5';
  context.beginPath();
  context.arc(50, 50, 43, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = ink;
  context.fillStyle = '#fff1c6';
  context.lineWidth = 3.1;
  function shape(draw, fill = false) {
    context.beginPath();
    draw(context);
    if (fill) context.fill();
    context.stroke();
  }
  // All artwork is drawn on the same 100-unit grid for the 3D token,
  // the shelf thumbnail, the pickup animation and the collection album.
  function emblem(path, color = '#fff1c6') {
    const outline = new Path2D(path);
    context.fillStyle = color;
    context.strokeStyle = ink;
    context.lineWidth = 3;
    context.fill(outline);
    context.stroke(outline);
  }
  function detail(path, width = 3, color = ink) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.stroke(new Path2D(path));
  }
  function dot(x, y, r, color = ink) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }
  switch (id) {
    case 'hat':
      shape(p => { p.moveTo(19, 61); p.quadraticCurveTo(33, 52, 50, 29); p.quadraticCurveTo(65, 51, 81, 61); p.quadraticCurveTo(67, 76, 49, 75); p.quadraticCurveTo(33, 76, 19, 61); }, true);
      shape(p => { p.moveTo(21, 62); p.quadraticCurveTo(48, 68, 78, 62); });
      shape(p => { p.moveTo(50, 33); p.lineTo(33, 59); p.moveTo(50, 33); p.lineTo(62, 60); });
      break;
    case 'hoe':
      shape(p => { p.moveTo(34, 69); p.lineTo(65, 27); });
      shape(p => { p.moveTo(35, 59); p.lineTo(52, 69); p.lineTo(34, 79); p.lineTo(23, 72); p.closePath(); }, true);
      break;
    case 'ears':
      shape(p => { p.moveTo(40, 75); p.bezierCurveTo(14, 49, 24, 22, 36, 26); p.bezierCurveTo(47, 28, 48, 59, 49, 69); p.moveTo(51, 69); p.bezierCurveTo(58, 40, 69, 20, 78, 26); p.bezierCurveTo(86, 35, 72, 64, 61, 75); p.quadraticCurveTo(51, 79, 40, 75); }, true);
      shape(p => { p.moveTo(39, 62); p.quadraticCurveTo(29, 47, 32, 36); p.moveTo(62, 63); p.quadraticCurveTo(68, 46, 74, 37); });
      break;
    case 'stump':
      shape(p => { p.moveTo(31, 47); p.lineTo(27, 69); p.lineTo(19, 76); p.lineTo(37, 73); p.lineTo(45, 81); p.lineTo(58, 76); p.lineTo(79, 79); p.lineTo(67, 67); p.lineTo(66, 43); p.closePath(); }, true);
      shape(p => { p.ellipse(49, 44, 20, 9, -.14, 0, Math.PI * 2); }, true);
      shape(p => { p.ellipse(50, 44, 12, 4.7, -.14, 0, Math.PI * 2); });
      break;
    case 'rice':
      shape(p => { p.moveTo(45, 79); p.quadraticCurveTo(48, 53, 64, 30); p.moveTo(53, 78); p.quadraticCurveTo(54, 52, 38, 35); });
      for (const [x, y, angle] of [[61, 33, -.63], [56, 43, -.62], [63, 48, .6], [49, 53, -.55], [37, 34, -.62], [38, 45, .70], [45, 50, -.5], [50, 61, .9]]) {
        shape(p => { p.ellipse(x, y, 3.4, 6.2, angle, 0, Math.PI * 2); }, true);
      }
      break;
    case 'boat':
      emblem('M48 20 L48 59 M47 23 Q39 40 25 51 L47 51 Z');
      emblem('M55 28 L55 51 L74 51 Q63 42 55 28Z', '#fcd378');
      emblem('M17 57 Q50 60 83 57 L68 72 Q46 75 31 71 Z');
      detail('M31 78 Q37 74 43 78 T55 78 T67 78');
      break;
    case 'fish':
      emblem('M66 45 L79 34 Q75 50 80 65 L66 56 Q47 80 19 51 Q40 21 66 45Z');
      detail('M39 39 Q46 51 39 62 M50 46 Q57 50 50 55 M58 47 Q63 50 58 54');
      dot(31, 49, 2.8);
      dot(27, 32, 2.3, '#fffcdf');
      dot(36, 25, 3.2, '#fffcdf');
      break;
    case 'mark':
      emblem('M21 40 L73 27 L80 61 L28 74 Z');
      detail('M36 43 L63 59 M57 36 L43 65', 5);
      detail('M30 54 L37 52 M34 60 L39 59 M64 42 L70 41 M62 47 L68 46', 2);
      break;
    case 'river':
      emblem('M19 51 L36 28 L47 40 L60 23 L82 51 Z', '#d5dfa0');
      emblem('M46 51 C10 63 65 64 27 73 Q51 87 72 73 C87 59 32 60 58 51Z');
      detail('M21 60 L28 60 M70 56 L78 56 M41 75 Q50 73 49 69');
      break;
    case 'guest':
      emblem('M25 73 Q27 60 49 59 Q72 59 75 73 Q53 87 25 73Z', '#f5bb67');
      detail('M38 61 L53 78 M63 61 L48 78');
      dot(50, 25, 10);
      detail('M38 29 H62');
      emblem('M29 45 Q30 27 50 28 Q71 27 71 45 Q70 65 50 65 Q30 65 29 45Z');
      emblem('M29 48 Q27 28 50 28 Q73 27 71 48 Q64 47 58 38 Q46 48 29 48Z', ink);
      dot(41, 51, 2.2);
      dot(59, 51, 2.2);
      detail('M44 60 Q51 57 56 60 M47 65 L51 72 L55 65');
      break;
    case 'butterfly':
      emblem('M49 48 C35 25 13 20 23 45 Q25 53 36 54 C16 67 39 88 49 61 C60 88 84 67 64 54 Q75 53 77 45 C87 20 64 25 49 48Z');
      detail('M49 43 Q47 33 41 29 M51 43 Q53 33 59 29 M34 43 L42 48 M66 43 L58 48');
      dot(36, 63, 3, '#df8551');
      dot(64, 63, 3, '#df8551');
      detail('M50 45 V63', 6);
      break;
    case 'jar':
      emblem('M30 33 Q16 55 36 75 Q50 79 64 75 Q84 55 70 33Z');
      emblem('M25 32 C25 22 75 22 75 32 C75 42 25 42 25 32Z', '#e4b05f');
      detail('M29 42 Q50 48 71 42 M30 65 Q50 70 70 65');
      detail('M28 50 L38 58 L49 51 L60 58 L72 50', 3.4);
      break;
    case 'kid':
      dot(32, 28, 10);
      dot(68, 28, 10);
      emblem('M25 50 C25 18 75 18 75 50 C85 49 81 63 73 61 Q68 75 50 75 Q32 75 27 61 C19 63 15 49 25 50Z');
      emblem('M25 47 C26 18 75 18 75 47 L61 41 L54 46 L45 39 Q37 46 25 47Z', ink);
      dot(39, 53, 2.6);
      dot(61, 53, 2.6);
      dot(32, 59, 3.4, '#ef966e');
      dot(68, 59, 3.4, '#ef966e');
      detail('M43 61 Q50 69 57 61');
      break;
    case 'stone':
      emblem('M19 61 L26 42 L44 29 L62 32 L80 58 L68 71 L32 71 Z');
      detail('M19 61 L39 54 L48 39 L62 32 M39 54 L58 59 L80 58 M58 59 L54 71 M26 42 L39 54');
      break;
    case 'water':
      emblem('M49 20 C43 32 27 47 29 59 C30 82 70 82 71 59 C73 46 57 31 49 20Z');
      detail('M37 55 Q36 64 46 67', 4);
      dot(72, 34, 4, '#fffae5');
      dot(27, 40, 3, '#fffae5');
      break;
    case 'rabbit':
      emblem('M36 47 C16 19 33 10 43 30 L49 43 L55 29 C66 7 83 21 64 47 C82 63 68 77 50 77 C31 77 18 63 36 47Z');
      detail('M34 28 L40 40 M66 28 L60 40', 3.2, '#d58065');
      dot(38, 58, 2.7);
      dot(62, 58, 2.7);
      detail('M46 61 L50 64 L54 61 M50 64 Q47 69 43 67 M50 64 Q53 69 57 67');
      break;
    case 'start':
      emblem('M29 25 Q42 18 54 27 Q67 35 76 28 L76 53 Q64 61 52 52 Q39 44 29 51Z');
      detail('M29 23 V75 M23 75 H44', 4);
      detail('M42 34 L61 41 L43 42 M54 35 L61 41 L54 45');
      break;
    case 'tree':
      emblem('M31 61 C12 58 16 40 28 38 C25 26 39 20 45 26 C52 11 72 24 69 37 C86 38 84 62 67 61 Q50 70 31 61Z', '#e5efb3');
      emblem('M45 51 L33 42 L47 47 L50 32 L53 48 L66 41 L55 54 L57 77 L43 77Z', '#ffd18a');
      detail('M30 77 H70');
      break;
    case 'turtle':
      emblem('M24 57 L17 50 L20 63 L27 64 Q24 72 33 72 L39 62 H51 L54 72 H62 L61 64 Q69 63 70 55 C86 59 88 36 74 36 Q62 36 61 48Z');
      emblem('M22 58 Q24 30 43 30 Q61 30 65 58Z', '#e8e997');
      detail('M30 37 L38 43 H49 L55 35 M38 43 L34 57 M49 43 L55 57');
      dot(75, 44, 2.4);
      break;
    case 'finish':
      emblem('M30 26 H72 V56 H30Z');
      detail('M30 24 V74 M24 74 H42', 4);
      context.fillStyle = ink;
      for (let i = 0; i < 12; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        if ((col + row) % 2 === 0) context.fillRect(30 + col * 10.5, 26 + row * 10, 10.5, 10);
      }
      break;
    case 'sun':
      for (let i = 0; i < 8; i++) {
        context.save();
        context.translate(50, 50);
        context.rotate(i * Math.PI / 4);
        detail('M0 -24 V-32', 4);
        context.restore();
      }
      dot(50, 50, 20);
      dot(50, 50, 17, '#fff1a4');
      dot(43, 47, 2.4);
      dot(57, 47, 2.4);
      detail('M44 55 Q50 61 56 55');
      break;
    case 'bottle':
      emblem('M41 25 H59 V40 C59 47 69 46 69 55 V73 Q69 78 50 78 Q31 78 31 73 V55 C31 46 41 47 41 40Z');
      emblem('M31 59 Q40 55 50 59 T69 59 V73 Q69 78 50 78 Q31 78 31 73Z', '#86cbd1');
      emblem('M38 22 H62 V29 H38Z');
      detail('M39 65 V70', 3, '#fff9d8');
      break;
    case 'beak':
      emblem('M22 59 Q17 26 44 26 Q61 26 65 44 L57 64 Q41 71 27 75Z', ink);
      emblem('M52 43 Q77 41 82 55 Q73 53 53 64 L48 54Z', '#ffd573');
      detail('M49 54 Q66 50 78 54');
      dot(40, 42, 6.2, '#fffbe9');
      dot(42, 42, 3);
      break;
    case 'pebble':
      emblem('M21 59 C26 46 48 40 57 55 C65 71 16 77 21 59Z');
      emblem('M47 42 C45 26 72 24 74 37 C77 52 47 53 47 42Z', '#f3cb98');
      emblem('M54 65 C52 52 73 45 78 58 C82 69 61 77 54 65Z', '#d8e8d2');
      detail('M30 58 Q33 54 40 54 M55 37 Q57 34 62 34');
      break;
    case 'crow':
      detail('M46 61 L45 75 M58 61 L59 75 M38 75 H46 M52 75 H60');
      emblem('M21 65 L33 50 C34 41 40 37 46 36 C45 16 72 15 73 33 Q73 40 68 44 C70 65 55 70 39 62 L23 70Z', ink);
      emblem('M72 30 L84 37 L70 39Z', '#ffcf63');
      detail('M33 57 Q56 59 57 44 Q46 40 38 47', 3, '#fff0be');
      dot(63, 31, 5, '#fffbea');
      dot(64, 31, 2.5);
      break;
  }
  context.restore();
}

export function souvenirCanvas(id, size = 96) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paintSouvenir(canvas.getContext('2d'), id, size);
  return canvas;
}
