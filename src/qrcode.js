// Zero-dependency ISO/IEC 18004 QR Code Generator (Byte mode UTF-8, Versions 1..14, EC Level L)

const QR_VERSIONS_L = [
  null,
  { total: 26, blocks: [[1, 19, 7]], align: [] },
  { total: 44, blocks: [[1, 34, 10]], align: [6, 18] },
  { total: 70, blocks: [[1, 55, 15]], align: [6, 22] },
  { total: 100, blocks: [[1, 80, 20]], align: [6, 26] },
  { total: 134, blocks: [[1, 108, 26]], align: [6, 30] },
  { total: 172, blocks: [[2, 68, 18]], align: [6, 34] },
  { total: 196, blocks: [[2, 78, 20]], align: [6, 22, 38] },
  { total: 242, blocks: [[2, 97, 24]], align: [6, 24, 42] },
  { total: 292, blocks: [[2, 116, 30]], align: [6, 26, 46] },
  { total: 346, blocks: [[2, 68, 18], [2, 69, 18]], align: [6, 28, 50] },
  { total: 404, blocks: [[4, 81, 20]], align: [6, 30, 54] },
  { total: 466, blocks: [[2, 92, 24], [2, 93, 24]], align: [6, 32, 58] },
  { total: 532, blocks: [[4, 107, 26]], align: [6, 34, 62] },
  { total: 581, blocks: [[3, 115, 30], [1, 116, 30]], align: [6, 26, 46, 66] },
];

const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
(function initQrGf() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
})();

function qrGfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function qrRsGeneratorPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = QR_GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= qrGfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function qrComputeEc(data, ecLen) {
  const gen = qrRsGeneratorPoly(ecLen);
  const res = new Uint8Array(data.length + ecLen);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= qrGfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function qrUtf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(str));
  }
  const out = [];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 128) out.push(c);
    else if (c < 2048) out.push(192 | (c >> 6), 128 | (c & 63));
    else out.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
  }
  return out;
}

function qrBchDigit(data) {
  let d = 0;
  while (data !== 0) { d++; data >>>= 1; }
  return d;
}

function qrFormatBits(maskPattern) {
  // EC Level L = 01 (bits: 01xxx)
  const data = (1 << 3) | maskPattern;
  let d = data << 10;
  const g15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;
  while (qrBchDigit(d) - qrBchDigit(g15) >= 0) {
    d ^= (g15 << (qrBchDigit(d) - qrBchDigit(g15)));
  }
  return ((data << 10) | d) ^ 0x5412;
}

function qrVersionBits(ver) {
  let d = ver << 12;
  const g18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1;
  while (qrBchDigit(d) - qrBchDigit(g18) >= 0) {
    d ^= (g18 << (qrBchDigit(d) - qrBchDigit(g18)));
  }
  return (ver << 12) | d;
}

function qrMaskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
    case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
    default: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
  }
}

function qrPenaltyScore(mat) {
  const n = mat.length;
  let score = 0;

  // Rule 1: adjacent runs >= 5
  for (let r = 0; r < n; r++) {
    let runColor = mat[r][0], runLen = 1;
    for (let c = 1; c < n; c++) {
      if (mat[r][c] === runColor) runLen++;
      else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = mat[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = mat[0][c], runLen = 1;
    for (let r = 1; r < n; r++) {
      if (mat[r][c] === runColor) runLen++;
      else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = mat[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (mat[r][c]) dark++;
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function encodeQrMatrix(text) {
  const bytes = qrUtf8Bytes(String(text || ''));
  let ver = 1;
  let spec = null;
  for (let v = 1; v < QR_VERSIONS_L.length; v++) {
    const s = QR_VERSIONS_L[v];
    const totalDataCw = s.blocks.reduce((acc, [cnt, dc]) => acc + cnt * dc, 0);
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    const maxBytes = Math.floor((totalDataCw * 8 - headerBits) / 8);
    if (bytes.length <= maxBytes) {
      ver = v;
      spec = s;
      break;
    }
  }
  if (!spec) {
    throw new Error('QR payload exceeds supported Version 14 capacity');
  }

  const totalDataCw = spec.blocks.reduce((acc, [cnt, dc]) => acc + cnt * dc, 0);
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalDataCw * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCws = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataCws.push(byte);
  }
  let padIdx = 0;
  while (dataCws.length < totalDataCw) {
    dataCws.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  // Split into RS blocks & interleave
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, dc, ec] of spec.blocks) {
    for (let b = 0; b < count; b++) {
      const slice = dataCws.slice(offset, offset + dc);
      offset += dc;
      dataBlocks.push(slice);
      ecBlocks.push(qrComputeEc(slice, ec));
    }
  }

  const codewords = [];
  const maxDc = Math.max(...dataBlocks.map(b => b.length));
  for (let i = 0; i < maxDc; i++) {
    for (const b of dataBlocks) if (i < b.length) codewords.push(b[i]);
  }
  const maxEc = Math.max(...ecBlocks.map(b => b.length));
  for (let i = 0; i < maxEc; i++) {
    for (const b of ecBlocks) if (i < b.length) codewords.push(b[i]);
  }

  const size = ver * 4 + 17;
  const makeGrid = (initVal) => Array.from({ length: size }, () => Array(size).fill(initVal));

  const placeFunctionModules = (mat, isFunc, mask) => {
    const setFn = (r, c, v) => {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      mat[r][c] = v ? 1 : 0;
      isFunc[r][c] = true;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const isOuter = dr === -1 || dr === 7 || dc === -1 || dc === 7;
          const isRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const isInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFn(r, c, !isOuter && (isRing || isInner));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const pos = spec.align;
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const cr = pos[i], cc = pos[j];
        if ((cr < 9 && cc < 9) || (cr < 9 && cc > size - 10) || (cr > size - 10 && cc < 9)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const onBorder = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setFn(cr + dr, cc + dc, onBorder);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!isFunc[6][i]) setFn(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setFn(i, 6, i % 2 === 0);
    }

    // Dark module
    setFn(4 * ver + 9, 8, 1);

    // Format information
    const fmt = qrFormatBits(mask);
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> i) & 1;
      if (i < 6) setFn(i, 8, bit);
      else if (i < 8) setFn(i + 1, 8, bit);
      else setFn(size - 15 + i, 8, bit);

      if (i < 8) setFn(8, size - 1 - i, bit);
      else if (i < 9) setFn(8, 15 - i, bit);
      else setFn(8, 14 - i, bit);
    }

    // Version info for >= 7
    if (ver >= 7) {
      const vb = qrVersionBits(ver);
      for (let i = 0; i < 18; i++) {
        const bit = (vb >>> i) & 1;
        const a = Math.floor(i / 3), b = i % 3;
        setFn(a, size - 11 + b, bit);
        setFn(size - 11 + b, a, bit);
      }
    }
  };

  let bestMat = null;
  let bestScore = Infinity;

  for (let mask = 0; mask < 8; mask++) {
    const mat = makeGrid(0);
    const isFunc = makeGrid(false);
    placeFunctionModules(mat, isFunc, mask);

    // Place data bits in zig-zag columns
    let cwIdx = 0;
    let bitIdx = 7;
    let dirUp = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--; // Skip timing column
      for (let step = 0; step < size; step++) {
        const r = dirUp ? (size - 1 - step) : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (isFunc[r][c]) continue;
          let bit = 0;
          if (cwIdx < codewords.length) {
            bit = (codewords[cwIdx] >>> bitIdx) & 1;
            bitIdx--;
            if (bitIdx < 0) {
              bitIdx = 7;
              cwIdx++;
            }
          }
          mat[r][c] = bit ^ (qrMaskBit(mask, r, c) ? 1 : 0);
        }
      }
      dirUp = !dirUp;
    }

    const pScore = qrPenaltyScore(mat);
    if (pScore < bestScore) {
      bestScore = pScore;
      bestMat = mat;
    }
  }

  return bestMat;
}

export function renderQrToCanvas(canvas, text, displaySize = 200) {
  if (!canvas) return false;
  const mat = encodeQrMatrix(text);
  const n = mat.length;
  const quiet = 4;
  const totalMods = n + quiet * 2;
  const scale = Math.max(2, Math.floor(displaySize / totalMods));
  const px = totalMods * scale;
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#181614';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
  return true;
}
