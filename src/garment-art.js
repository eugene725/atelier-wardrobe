// Editorial flat-lay garment rendering engine + realistic sample drop generator
// Produces crisp 360x450 studio flat-lay illustrations on offscreen canvas

const GARMENT_ART_CACHE = new Map();

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHexColor(hex) {
  const clean = (hex || '#888888').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function adjustHexColor(hex, delta) {
  const { r, g, b } = parseHexColor(hex);
  const nr = clampByte(r + delta);
  const ng = clampByte(g + delta);
  const nb = clampByte(b + delta);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function rgbaHex(hex, alpha) {
  const { r, g, b } = parseHexColor(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isVeryDarkHex(hex) {
  const { r, g, b } = parseHexColor(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 75;
}

function isVeryLightHex(hex) {
  const { r, g, b } = parseHexColor(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 220;
}

function createOffscreenCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function applyFabricTexture(ctx, w, h, pattern, baseHex, secondaryHex) {
  ctx.save();
  const darkBase = isVeryDarkHex(baseHex);
  const strokeMain = secondaryHex
    ? rgbaHex(secondaryHex, 0.72)
    : (darkBase ? 'rgba(255,255,255,0.14)' : 'rgba(25,22,20,0.12)');

  if (pattern === '条纹') {
    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = 3;
    for (let x = -h; x < w + h; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  } else if (pattern === '格纹') {
    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (pattern === '印花') {
    const dotColor = secondaryHex ? rgbaHex(secondaryHex, 0.55) : 'rgba(255,255,255,0.28)';
    ctx.fillStyle = dotColor;
    for (let y = 24; y < h; y += 28) {
      for (let x = 20; x < w; x += 28) {
        const jx = x + ((y * 7) % 11) - 5;
        const jy = y + ((x * 5) % 9) - 4;
        ctx.beginPath();
        ctx.arc(jx, jy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle woven grain
  ctx.strokeStyle = darkBase ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += 7) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.35, h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGarmentVector(ctx, spec, w, h) {
  const type = spec.shape || 'shirt';
  const base = spec.color || '#C8B9A6';
  const sec = spec.secondary || null;
  const pattern = spec.pattern || '纯色';

  const darkModeOutline = isVeryDarkHex(base)
    ? 'rgba(255,255,255,0.28)'
    : (isVeryLightHex(base) ? 'rgba(55,50,45,0.26)' : 'rgba(30,26,22,0.20)');
  const highlight = adjustHexColor(base, isVeryDarkHex(base) ? 26 : 18);
  const shade = adjustHexColor(base, isVeryDarkHex(base) ? -14 : -26);
  const deepShade = adjustHexColor(base, isVeryDarkHex(base) ? -24 : -42);

  const grad = ctx.createLinearGradient(w * 0.2, h * 0.1, w * 0.85, h * 0.9);
  grad.addColorStop(0, highlight);
  grad.addColorStop(0.55, base);
  grad.addColorStop(1, shade);

  ctx.save();
  ctx.shadowColor = 'rgba(18, 16, 14, 0.14)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 10;

  const paintBodyWithClip = (traceFn) => {
    ctx.beginPath();
    traceFn();
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    applyFabricTexture(ctx, w, h, pattern, base, sec);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = darkModeOutline;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  };

  if (type === 'trench') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.35, h * 0.12);
      ctx.lineTo(w * 0.65, h * 0.12);
      ctx.lineTo(w * 0.84, h * 0.24);
      ctx.lineTo(w * 0.90, h * 0.61);
      ctx.lineTo(w * 0.78, h * 0.63);
      ctx.lineTo(w * 0.72, h * 0.35);
      ctx.lineTo(w * 0.77, h * 0.89);
      ctx.quadraticCurveTo(w * 0.50, h * 0.92, w * 0.23, h * 0.89);
      ctx.lineTo(w * 0.28, h * 0.35);
      ctx.lineTo(w * 0.22, h * 0.63);
      ctx.lineTo(w * 0.10, h * 0.61);
      ctx.lineTo(w * 0.16, h * 0.24);
    });
    ctx.shadowColor = 'transparent';
    // Collar & lapels
    ctx.fillStyle = shade;
    ctx.strokeStyle = darkModeOutline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.12);
    ctx.lineTo(w * 0.50, h * 0.25);
    ctx.lineTo(w * 0.36, h * 0.32);
    ctx.lineTo(w * 0.29, h * 0.20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.65, h * 0.12);
    ctx.lineTo(w * 0.50, h * 0.25);
    ctx.lineTo(w * 0.64, h * 0.32);
    ctx.lineTo(w * 0.71, h * 0.20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Storm flap + waist belt
    ctx.fillStyle = adjustHexColor(base, -18);
    ctx.beginPath();
    ctx.roundRect(w * 0.275, h * 0.45, w * 0.45, h * 0.045, 5);
    ctx.fill();
    ctx.stroke();
    // Belt buckle
    ctx.fillStyle = deepShade;
    ctx.fillRect(w * 0.47, h * 0.445, w * 0.06, h * 0.055);
    // Double-breasted horn buttons
    ctx.fillStyle = '#3B2D24';
    for (let row = 0; row < 3; row++) {
      const y = h * (0.35 + row * 0.095);
      if (row !== 1) {
        ctx.beginPath();
        ctx.arc(w * 0.43, y, 4.2, 0, Math.PI * 2);
        ctx.arc(w * 0.57, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Welt pockets
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.30, h * 0.61);
    ctx.lineTo(w * 0.38, h * 0.66);
    ctx.moveTo(w * 0.70, h * 0.61);
    ctx.lineTo(w * 0.62, h * 0.66);
    ctx.stroke();
  } else if (type === 'blazer') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.36, h * 0.14);
      ctx.lineTo(w * 0.64, h * 0.14);
      ctx.lineTo(w * 0.85, h * 0.22);
      ctx.lineTo(w * 0.89, h * 0.65);
      ctx.lineTo(w * 0.77, h * 0.66);
      ctx.lineTo(w * 0.73, h * 0.35);
      ctx.lineTo(w * 0.73, h * 0.82);
      ctx.lineTo(w * 0.27, h * 0.82);
      ctx.lineTo(w * 0.27, h * 0.35);
      ctx.lineTo(w * 0.23, h * 0.66);
      ctx.lineTo(w * 0.11, h * 0.65);
      ctx.lineTo(w * 0.15, h * 0.22);
    });
    ctx.shadowColor = 'transparent';
    // Deep V inner opening
    ctx.fillStyle = isVeryDarkHex(base) ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(w * 0.39, h * 0.14);
    ctx.lineTo(w * 0.61, h * 0.14);
    ctx.lineTo(w * 0.50, h * 0.44);
    ctx.closePath();
    ctx.fill();
    // Notched lapels
    ctx.fillStyle = shade;
    ctx.strokeStyle = darkModeOutline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.38, h * 0.14);
    ctx.lineTo(w * 0.50, h * 0.44);
    ctx.lineTo(w * 0.35, h * 0.36);
    ctx.lineTo(w * 0.32, h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.14);
    ctx.lineTo(w * 0.50, h * 0.44);
    ctx.lineTo(w * 0.65, h * 0.36);
    ctx.lineTo(w * 0.68, h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Flap pockets + buttons
    ctx.fillStyle = adjustHexColor(base, -14);
    ctx.fillRect(w * 0.31, h * 0.61, w * 0.13, h * 0.032);
    ctx.fillRect(w * 0.56, h * 0.61, w * 0.13, h * 0.032);
    ctx.strokeRect(w * 0.31, h * 0.61, w * 0.13, h * 0.032);
    ctx.strokeRect(w * 0.56, h * 0.61, w * 0.13, h * 0.032);

    ctx.fillStyle = isVeryDarkHex(base) ? '#5C5852' : '#322E2B';
    ctx.beginPath();
    ctx.arc(w * 0.50, h * 0.50, 4.5, 0, Math.PI * 2);
    ctx.arc(w * 0.50, h * 0.60, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'puffer') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.36, h * 0.13);
      ctx.lineTo(w * 0.64, h * 0.13);
      ctx.lineTo(w * 0.87, h * 0.23);
      ctx.lineTo(w * 0.91, h * 0.63);
      ctx.lineTo(w * 0.78, h * 0.65);
      ctx.lineTo(w * 0.74, h * 0.37);
      ctx.lineTo(w * 0.75, h * 0.81);
      ctx.quadraticCurveTo(w * 0.50, h * 0.84, w * 0.25, h * 0.81);
      ctx.lineTo(w * 0.26, h * 0.37);
      ctx.lineTo(w * 0.22, h * 0.65);
      ctx.lineTo(w * 0.09, h * 0.63);
      ctx.lineTo(w * 0.13, h * 0.23);
    });
    ctx.shadowColor = 'transparent';
    // Stand collar
    ctx.fillStyle = shade;
    ctx.strokeStyle = darkModeOutline;
    ctx.beginPath();
    ctx.roundRect(w * 0.35, h * 0.09, w * 0.30, h * 0.075, 10);
    ctx.fill();
    ctx.stroke();
    // Quilted channels
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 1.6;
    for (let y = 0.27; y <= 0.72; y += 0.11) {
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h * y);
      ctx.lineTo(w * 0.74, h * y);
      ctx.stroke();
    }
    // Center placket
    ctx.beginPath();
    ctx.moveTo(w * 0.50, h * 0.165);
    ctx.lineTo(w * 0.50, h * 0.82);
    ctx.stroke();
  } else if (type === 'shirt') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.38, h * 0.15);
      ctx.lineTo(w * 0.62, h * 0.15);
      ctx.lineTo(w * 0.84, h * 0.23);
      ctx.lineTo(w * 0.88, h * 0.65);
      ctx.lineTo(w * 0.77, h * 0.66);
      ctx.lineTo(w * 0.72, h * 0.36);
      ctx.lineTo(w * 0.71, h * 0.83);
      ctx.quadraticCurveTo(w * 0.50, h * 0.87, w * 0.29, h * 0.83);
      ctx.lineTo(w * 0.28, h * 0.36);
      ctx.lineTo(w * 0.23, h * 0.66);
      ctx.lineTo(w * 0.12, h * 0.65);
      ctx.lineTo(w * 0.16, h * 0.23);
    });
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = darkModeOutline;
    ctx.fillStyle = highlight;
    // Pointed collar
    ctx.beginPath();
    ctx.moveTo(w * 0.38, h * 0.15);
    ctx.lineTo(w * 0.50, h * 0.22);
    ctx.lineTo(w * 0.36, h * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.15);
    ctx.lineTo(w * 0.50, h * 0.22);
    ctx.lineTo(w * 0.64, h * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Placket + pearl buttons
    ctx.strokeStyle = deepShade;
    ctx.beginPath();
    ctx.moveTo(w * 0.50, h * 0.22);
    ctx.lineTo(w * 0.50, h * 0.84);
    ctx.stroke();
    ctx.fillStyle = isVeryLightHex(base) ? '#D8D2C9' : '#F4F1EA';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w * 0.50, h * (0.28 + i * 0.095), 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Chest pocket
    ctx.strokeStyle = darkModeOutline;
    ctx.beginPath();
    ctx.moveTo(w * 0.57, h * 0.37);
    ctx.lineTo(w * 0.67, h * 0.37);
    ctx.lineTo(w * 0.67, h * 0.47);
    ctx.lineTo(w * 0.62, h * 0.49);
    ctx.lineTo(w * 0.57, h * 0.47);
    ctx.closePath();
    ctx.stroke();
  } else if (type === 'knit') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.37, h * 0.15);
      ctx.quadraticCurveTo(w * 0.50, h * 0.22, w * 0.63, h * 0.15);
      ctx.lineTo(w * 0.83, h * 0.24);
      ctx.lineTo(w * 0.87, h * 0.65);
      ctx.lineTo(w * 0.76, h * 0.66);
      ctx.lineTo(w * 0.72, h * 0.38);
      ctx.lineTo(w * 0.71, h * 0.82);
      ctx.lineTo(w * 0.29, h * 0.82);
      ctx.lineTo(w * 0.28, h * 0.38);
      ctx.lineTo(w * 0.24, h * 0.66);
      ctx.lineTo(w * 0.13, h * 0.65);
      ctx.lineTo(w * 0.17, h * 0.24);
    });
    ctx.shadowColor = 'transparent';
    // Mock/turtle neck collar rib
    ctx.fillStyle = adjustHexColor(base, -12);
    ctx.strokeStyle = darkModeOutline;
    ctx.beginPath();
    ctx.roundRect(w * 0.37, h * 0.11, w * 0.26, h * 0.07, 10);
    ctx.fill();
    ctx.stroke();
    // Ribbed hem and cuffs
    ctx.fillStyle = shade;
    ctx.fillRect(w * 0.29, h * 0.77, w * 0.42, h * 0.05);
    ctx.strokeStyle = deepShade;
    for (let x = w * 0.30; x < w * 0.70; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.77);
      ctx.lineTo(x, h * 0.82);
      ctx.stroke();
    }
    // Fine vertical knit texture
    ctx.strokeStyle = isVeryDarkHex(base) ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    for (let x = w * 0.31; x < w * 0.69; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.22);
      ctx.lineTo(x, h * 0.76);
      ctx.stroke();
    }
  } else if (type === 'tee') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.37, h * 0.16);
      ctx.quadraticCurveTo(w * 0.50, h * 0.25, w * 0.63, h * 0.16);
      ctx.lineTo(w * 0.85, h * 0.25);
      ctx.lineTo(w * 0.89, h * 0.44);
      ctx.lineTo(w * 0.73, h * 0.46);
      ctx.lineTo(w * 0.72, h * 0.83);
      ctx.lineTo(w * 0.28, h * 0.83);
      ctx.lineTo(w * 0.27, h * 0.46);
      ctx.lineTo(w * 0.11, h * 0.44);
      ctx.lineTo(w * 0.15, h * 0.25);
    });
    ctx.shadowColor = 'transparent';
    // Crew collar rib
    ctx.strokeStyle = darkModeOutline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.37, h * 0.165);
    ctx.quadraticCurveTo(w * 0.50, h * 0.255, w * 0.63, h * 0.165);
    ctx.stroke();
    // Subtle shoulder drape folds
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.31, h * 0.47);
    ctx.quadraticCurveTo(w * 0.34, h * 0.62, w * 0.31, h * 0.81);
    ctx.moveTo(w * 0.69, h * 0.47);
    ctx.quadraticCurveTo(w * 0.66, h * 0.62, w * 0.69, h * 0.81);
    ctx.stroke();
  } else if (type === 'trousers' || type === 'jeans') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.29, h * 0.12);
      ctx.lineTo(w * 0.71, h * 0.12);
      ctx.lineTo(w * 0.77, h * 0.88);
      ctx.lineTo(w * 0.55, h * 0.88);
      ctx.lineTo(w * 0.50, h * 0.42);
      ctx.lineTo(w * 0.45, h * 0.88);
      ctx.lineTo(w * 0.23, h * 0.88);
    });
    ctx.shadowColor = 'transparent';
    // Waistband
    ctx.strokeStyle = darkModeOutline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.29, h * 0.175);
    ctx.lineTo(w * 0.71, h * 0.175);
    ctx.stroke();
    if (type === 'jeans') {
      // Contrast topstitching
      ctx.strokeStyle = '#C9985A';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(w * 0.30, h * 0.165);
      ctx.lineTo(w * 0.70, h * 0.165);
      ctx.moveTo(w * 0.50, h * 0.175);
      ctx.lineTo(w * 0.50, h * 0.34);
      ctx.stroke();
      ctx.setLineDash([]);
      // Curved denim pockets
      ctx.beginPath();
      ctx.moveTo(w * 0.29, h * 0.26);
      ctx.quadraticCurveTo(w * 0.37, h * 0.26, w * 0.39, h * 0.18);
      ctx.moveTo(w * 0.71, h * 0.26);
      ctx.quadraticCurveTo(w * 0.63, h * 0.26, w * 0.61, h * 0.18);
      ctx.stroke();
    } else {
      // Tailored double pleats & sharp center crease
      ctx.strokeStyle = deepShade;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.39, h * 0.175);
      ctx.lineTo(w * 0.36, h * 0.87);
      ctx.moveTo(w * 0.61, h * 0.175);
      ctx.lineTo(w * 0.64, h * 0.87);
      ctx.stroke();
    }
    // Fly button
    ctx.fillStyle = type === 'jeans' ? '#B98C4E' : deepShade;
    ctx.beginPath();
    ctx.arc(w * 0.50, h * 0.148, 3.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'skirt') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.33, h * 0.16);
      ctx.lineTo(w * 0.67, h * 0.16);
      ctx.lineTo(w * 0.82, h * 0.85);
      ctx.quadraticCurveTo(w * 0.50, h * 0.89, w * 0.18, h * 0.85);
    });
    ctx.shadowColor = 'transparent';
    // Waistband
    ctx.fillStyle = shade;
    ctx.fillRect(w * 0.325, h * 0.16, w * 0.35, h * 0.055);
    ctx.strokeStyle = darkModeOutline;
    ctx.strokeRect(w * 0.325, h * 0.16, w * 0.35, h * 0.055);
    // Pleats
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 1.4;
    for (let i = 1; i <= 7; i++) {
      const topX = w * (0.33 + (0.34 * i) / 8);
      const botX = w * (0.19 + (0.62 * i) / 8);
      ctx.beginPath();
      ctx.moveTo(topX, h * 0.215);
      ctx.lineTo(botX, h * 0.86);
      ctx.stroke();
    }
  } else if (type === 'dress') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.37, h * 0.12);
      ctx.lineTo(w * 0.40, h * 0.12);
      ctx.lineTo(w * 0.41, h * 0.23);
      ctx.quadraticCurveTo(w * 0.50, h * 0.28, w * 0.59, h * 0.23);
      ctx.lineTo(w * 0.60, h * 0.12);
      ctx.lineTo(w * 0.63, h * 0.12);
      ctx.lineTo(w * 0.68, h * 0.39);
      ctx.lineTo(w * 0.82, h * 0.88);
      ctx.quadraticCurveTo(w * 0.50, h * 0.92, w * 0.18, h * 0.88);
      ctx.lineTo(w * 0.32, h * 0.39);
    });
    ctx.shadowColor = 'transparent';
    // Empire waist seam & bias drape
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.32, h * 0.39);
    ctx.quadraticCurveTo(w * 0.50, h * 0.41, w * 0.68, h * 0.39);
    ctx.stroke();
    ctx.strokeStyle = isVeryDarkHex(base) ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(w * 0.40, h * 0.44);
    ctx.quadraticCurveTo(w * 0.37, h * 0.68, w * 0.33, h * 0.88);
    ctx.moveTo(w * 0.59, h * 0.44);
    ctx.quadraticCurveTo(w * 0.62, h * 0.68, w * 0.65, h * 0.88);
    ctx.stroke();
  } else if (type === 'loafer') {
    // Draw pair of loafers angled neatly
    const drawSingleLoafer = (ox, oy, flip) => {
      ctx.save();
      ctx.translate(ox, oy);
      if (flip) ctx.scale(-1, 1);
      // Sole
      ctx.fillStyle = '#241F1C';
      ctx.beginPath();
      ctx.moveTo(-88, 28);
      ctx.quadraticCurveTo(10, 40, 92, 26);
      ctx.lineTo(88, 36);
      ctx.lineTo(-42, 42);
      ctx.lineTo(-50, 36);
      ctx.lineTo(-86, 40);
      ctx.closePath();
      ctx.fill();
      // Leather upper
      ctx.fillStyle = grad;
      ctx.strokeStyle = darkModeOutline;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-86, 28);
      ctx.lineTo(-80, -24);
      ctx.quadraticCurveTo(-50, -14, -22, -26);
      ctx.quadraticCurveTo(22, -32, 65, -4);
      ctx.quadraticCurveTo(96, 8, 90, 27);
      ctx.quadraticCurveTo(10, 34, -86, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Penny strap & gold bit
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.roundRect(-12, -24, 34, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#C6A15B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-4, -19, 18, 8, 3);
      ctx.stroke();
      ctx.restore();
    };
    drawSingleLoafer(w * 0.46, h * 0.43, false);
    drawSingleLoafer(w * 0.54, h * 0.65, true);
  } else if (type === 'sneaker') {
    const drawSneaker = (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      // Cream rubber cupsole
      ctx.fillStyle = '#EAE4DA';
      ctx.strokeStyle = 'rgba(40,35,30,0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-94, 16, 188, 22, 8);
      ctx.fill();
      ctx.stroke();
      // Upper body
      ctx.fillStyle = grad;
      ctx.strokeStyle = darkModeOutline;
      ctx.beginPath();
      ctx.moveTo(-90, 18);
      ctx.lineTo(-82, -28);
      ctx.quadraticCurveTo(-52, -16, -24, -36);
      ctx.lineTo(35, -8);
      ctx.quadraticCurveTo(90, -2, 92, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Suede toe cap (GAT style)
      ctx.fillStyle = sec ? sec : adjustHexColor(base, -22);
      ctx.beginPath();
      ctx.moveTo(46, -5);
      ctx.quadraticCurveTo(90, -2, 91, 18);
      ctx.lineTo(38, 18);
      ctx.closePath();
      ctx.fill();
      // Laces
      ctx.strokeStyle = isVeryLightHex(base) ? '#B8B0A6' : '#F4F1EC';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-10 + i * 13, -24 + i * 5);
        ctx.lineTo(2 + i * 13, -15 + i * 5);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawSneaker(w * 0.48, h * 0.44);
    drawSneaker(w * 0.52, h * 0.66);
  } else if (type === 'tote') {
    ctx.shadowColor = 'transparent';
    // Handles (cutout loop on top!)
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.36);
    ctx.bezierCurveTo(w * 0.35, h * 0.14, w * 0.65, h * 0.14, w * 0.65, h * 0.36);
    ctx.stroke();
    ctx.strokeStyle = base;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.36);
    ctx.bezierCurveTo(w * 0.35, h * 0.15, w * 0.65, h * 0.15, w * 0.65, h * 0.36);
    ctx.stroke();

    ctx.shadowColor = 'rgba(18, 16, 14, 0.16)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 9;
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.21, h * 0.35);
      ctx.lineTo(w * 0.79, h * 0.35);
      ctx.lineTo(w * 0.74, h * 0.84);
      ctx.quadraticCurveTo(w * 0.50, h * 0.87, w * 0.26, h * 0.84);
    });
    ctx.shadowColor = 'transparent';
    // Architectural gusset lines + gold clasp
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(w * 0.29, h * 0.35);
    ctx.lineTo(w * 0.32, h * 0.84);
    ctx.moveTo(w * 0.71, h * 0.35);
    ctx.lineTo(w * 0.68, h * 0.84);
    ctx.stroke();
    ctx.fillStyle = '#C9A45A';
    ctx.beginPath();
    ctx.roundRect(w * 0.47, h * 0.40, w * 0.06, h * 0.032, 3);
    ctx.fill();
  } else if (type === 'scarf') {
    paintBodyWithClip(() => {
      ctx.moveTo(w * 0.24, h * 0.22);
      ctx.quadraticCurveTo(w * 0.50, h * 0.17, w * 0.76, h * 0.22);
      ctx.lineTo(w * 0.78, h * 0.48);
      ctx.lineTo(w * 0.68, h * 0.80);
      ctx.lineTo(w * 0.51, h * 0.80);
      ctx.lineTo(w * 0.49, h * 0.47);
      ctx.lineTo(w * 0.45, h * 0.76);
      ctx.lineTo(w * 0.29, h * 0.76);
      ctx.lineTo(w * 0.24, h * 0.48);
    });
    ctx.shadowColor = 'transparent';
    // Fold crease
    ctx.strokeStyle = deepShade;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.45);
    ctx.quadraticCurveTo(w * 0.50, h * 0.50, w * 0.76, h * 0.45);
    ctx.stroke();
    // Fringe tassels
    ctx.strokeStyle = adjustHexColor(base, -25);
    ctx.lineWidth = 2;
    for (let x = w * 0.30; x <= w * 0.44; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.76);
      ctx.lineTo(x, h * 0.83);
      ctx.stroke();
    }
    for (let x = w * 0.52; x <= w * 0.67; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.80);
      ctx.lineTo(x, h * 0.87);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function renderGarmentDataUrl(spec, isDark = false) {
  if (!spec) return '';
  const cacheKey = JSON.stringify([
    spec.shape,
    spec.color,
    spec.secondary || '',
    spec.pattern || '',
    isDark ? 1 : 0,
  ]);
  if (GARMENT_ART_CACHE.has(cacheKey)) return GARMENT_ART_CACHE.get(cacheKey);

  const w = 360;
  const h = 450;
  const canvas = createOffscreenCanvas(w, h);
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');

  // Transparent background so card adapts to light/dark surfaces cleanly,
  // with subtle soft studio pedestal glow behind the garment.
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, w * 0.55);
  if (isDark) {
    rad.addColorStop(0, 'rgba(255,255,255,0.06)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    rad.addColorStop(0, 'rgba(20,18,16,0.03)');
    rad.addColorStop(1, 'rgba(20,18,16,0)');
  }
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  drawGarmentVector(ctx, spec, w, h);

  const dataUrl = canvas.toDataURL('image/png');
  GARMENT_ART_CACHE.set(cacheKey, dataUrl);
  return dataUrl;
}

export const SAMPLE_DROP_PRESETS = [
  {
    key: 'camel-coat',
    label: '砖红羊毛大衣',
    hint: '外套 · 秋冬',
    fileName: 'burgundy_wool_coat.png',
    spec: { shape: 'trench', color: '#8E3538', pattern: '纯色' },
  },
  {
    key: 'striped-shirt',
    label: '浅蓝条纹衬衫',
    hint: '上装 · 春夏秋',
    fileName: 'sky_striped_shirt.png',
    spec: { shape: 'shirt', color: '#A9C4DC', secondary: '#F8FAFC', pattern: '条纹' },
  },
  {
    key: 'black-trousers',
    label: '炭黑阔腿西裤',
    hint: '下装 · 四季',
    fileName: 'charcoal_wide_trousers.png',
    spec: { shape: 'trousers', color: '#2B2D31', pattern: '纯色' },
  },
  {
    key: 'caramel-tote',
    label: '焦糖托特包',
    hint: '包袋 · 四季',
    fileName: 'caramel_leather_tote.png',
    spec: { shape: 'tote', color: '#A96B3D', pattern: '纯色' },
  },
];

export function renderSampleDropImage(preset) {
  const w = 360;
  const h = 450;
  const canvas = createOffscreenCanvas(w, h);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  // Solid light studio background so the CV background flood-fill & cutout engine runs authentically
  ctx.fillStyle = '#F6F4F0';
  ctx.fillRect(0, 0, w, h);
  drawGarmentVector(ctx, preset.spec, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    imageData,
    width: w,
    height: h,
    fileName: preset.fileName,
  };
}
