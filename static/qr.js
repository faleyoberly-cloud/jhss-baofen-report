/**
 * Pure zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level M, Versions 1–10).
 * Supports URLs up to ~210 UTF-8 bytes cleanly for offline & China WeChat scanning.
 */
const QrCode = (() => {
  // Version 1..10 ECC Level M parameters: [totalCodewords, ecPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksGroup2, dataPerBlockG2]
  const VER = [
    null,
    [26, 10, 1, 16, 0, 0],
    [44, 16, 1, 28, 0, 0],
    [70, 26, 1, 44, 0, 0],
    [100, 18, 2, 32, 0, 0],
    [134, 24, 2, 43, 0, 0],
    [172, 16, 4, 27, 0, 0],
    [196, 18, 4, 31, 0, 0],
    [242, 22, 2, 38, 2, 39],
    [292, 22, 3, 36, 2, 37],
    [346, 26, 4, 43, 1, 44],
  ];
  const ALIGN = [
    [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
  ];

  // GF(256) with primitive polynomial 0x11D
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    EXP[i + 255] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function rsGenPoly(deg) {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(p.length + 1).fill(0);
      const r = EXP[i];
      for (let j = 0; j < p.length; j++) {
        next[j] ^= p[j];
        next[j + 1] ^= gfMul(p[j], r);
      }
      p = next;
    }
    return p;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (const b of data) {
      const factor = b ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
    }
    return rem;
  }

  function bchFormat(ecBits, mask) {
    const data = (ecBits << 3) | mask;
    let d = data << 10;
    for (let i = 4; i >= 0; i--) if ((d >> (i + 10)) & 1) d ^= 0x537 << i;
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersion(ver) {
    let d = ver << 12;
    for (let i = 5; i >= 0; i--) if ((d >> (i + 12)) & 1) d ^= 0x1f25 << i;
    return (ver << 12) | d;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
    const enc = unescape(encodeURIComponent(str));
    return Uint8Array.from(enc, (c) => c.charCodeAt(0));
  }

  function encode(text) {
    const bytes = utf8Bytes(String(text || ""));
    let ver = 1;
    while (ver < VER.length) {
      const [, , b1, d1, b2, d2] = VER[ver];
      const capBytes = b1 * d1 + b2 * d2;
      const lenBits = ver <= 9 ? 8 : 16;
      if (4 + lenBits + bytes.length * 8 <= capBytes * 8) break;
      ver++;
    }
    if (ver >= VER.length) return null;

    const [, ecPerBlock, b1, d1, b2, d2] = VER[ver];
    const dataCap = b1 * d1 + b2 * d2;
    const bits = [];
    const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    const term = Math.min(4, dataCap * 8 - bits.length);
    pushBits(0, term);
    while (bits.length % 8) bits.push(0);
    const dataCW = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCW.push(b);
    }
    for (let i = 0; dataCW.length < dataCap; i++) dataCW.push(i % 2 === 0 ? 0xec : 0x11);

    // Split into RS blocks & interleave
    const dataBlocks = [], ecBlocks = [];
    let pos = 0;
    for (let i = 0; i < b1 + b2; i++) {
      const sz = i < b1 ? d1 : d2;
      const blk = dataCW.slice(pos, pos + sz);
      pos += sz;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    const finalCW = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) for (const blk of dataBlocks) if (i < blk.length) finalCW.push(blk[i]);
    for (let i = 0; i < ecPerBlock; i++) for (const blk of ecBlocks) finalCW.push(blk[i]);

    const size = ver * 4 + 17;
    const grid = Array.from({ length: size }, () => new Uint8Array(size));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));
    const setMod = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark ? 1 : 0;
      fixed[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark = inBox && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(r0 + r, c0 + c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0);
      setMod(i, 6, i % 2 === 0);
    }
    setMod(size - 8, 8, true);

    const ap = ALIGN[ver];
    for (const r0 of ap) {
      for (const c0 of ap) {
        if (fixed[r0][c0]) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            setMod(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
          }
        }
      }
    }

    // Reserve format areas
    for (let i = 0; i < 9; i++) { if (!fixed[8][i]) fixed[8][i] = 1; if (!fixed[i][8]) fixed[i][8] = 1; }
    for (let i = 0; i < 8; i++) { fixed[8][size - 1 - i] = 1; fixed[size - 1 - i][8] = 1; }
    if (ver >= 7) {
      const vb = bchVersion(ver);
      for (let i = 0; i < 18; i++) {
        const bit = (vb >> i) & 1;
        setMod(Math.floor(i / 3), size - 11 + (i % 3), bit);
        setMod(size - 11 + (i % 3), Math.floor(i / 3), bit);
      }
    }

    // Place data bits in upward/downward zig-zag
    let bitIdx = 0;
    const totalBits = finalCW.length * 8;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      const upward = ((size - 1 - col) >> 1) % 2 === 0;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (fixed[r][c]) continue;
          const b = bitIdx < totalBits ? (finalCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1 : 0;
          grid[r][c] = b;
          bitIdx++;
        }
      }
    }

    // Evaluate masks 0..7 and pick lowest penalty
    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2 + (r * c) % 3) === 0,
      (r, c) => (((r * c) % 2 + (r * c) % 3) % 2) === 0,
      (r, c) => (((r + c) % 2 + (r * c) % 3) % 2) === 0,
    ];

    function applyFormat(mGrid, mask) {
      const fmt = bchFormat(0b00, mask); // ECC Level M = 00
      for (let i = 0; i <= 5; i++) mGrid[8][i] = (fmt >> (14 - i)) & 1;
      mGrid[8][7] = (fmt >> 8) & 1;
      mGrid[8][8] = (fmt >> 7) & 1;
      mGrid[7][8] = (fmt >> 6) & 1;
      for (let i = 0; i <= 5; i++) mGrid[5 - i][8] = (fmt >> (5 - i)) & 1;
      for (let i = 0; i < 8; i++) mGrid[8][size - 1 - i] = (fmt >> i) & 1;
      for (let i = 0; i < 7; i++) mGrid[size - 1 - i][8] = (fmt >> (14 - i)) & 1;
    }

    function penalty(g) {
      let score = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (g[r][c] === g[r][c - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
          else run = 1;
        }
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (g[r][c] === g[r - 1][c]) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
          else run = 1;
        }
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const v = g[r][c];
          if (v === g[r][c + 1] && v === g[r + 1][c] && v === g[r + 1][c + 1]) score += 3;
        }
      }
      return score;
    }

    let bestGrid = null, bestPen = Infinity;
    for (let m = 0; m < 8; m++) {
      const cand = grid.map((row, r) => row.map((v, c) => (fixed[r][c] ? v : v ^ (maskFn[m](r, c) ? 1 : 0))));
      applyFormat(cand, m);
      const p = penalty(cand);
      if (p < bestPen) { bestPen = p; bestGrid = cand; }
    }
    return bestGrid;
  }

  function toSVG(text, px = 192) {
    const matrix = encode(text);
    if (!matrix) return "";
    const n = matrix.length, pad = 4, total = n + pad * 2;
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) d += `M${c + pad},${r + pad}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" role="img" aria-label="家长手机扫码查看保分报告"><rect width="${total}" height="${total}" fill="#fff" rx="2"/><path d="${d}" fill="#23123a"/></svg>`;
  }

  return { encode, toSVG };
})();
