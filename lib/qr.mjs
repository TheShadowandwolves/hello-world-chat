// Fixed QR Model 2, version 5, error correction L, byte mode, mask 0.
// 108 data + 26 Reed-Solomon codewords; no third-party service receives invites.
export function qrSvg(value) {
  const bytes = [...Buffer.from(value, 'utf8')];
  if (bytes.length > 106) throw new Error('Invitation URL is too long for this QR code. Use a shorter APP_ORIGIN.');
  const bits = [];
  const push = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  push(4, 4); push(bytes.length, 8); bytes.forEach(v => push(v, 8));
  push(0, Math.min(4, 864 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  for (let pad = 0; data.length < 108; pad++) data.push(pad % 2 ? 0x11 : 0xec);
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  const divisor = Array(26).fill(0); divisor[25] = 1;
  for (let i = 0, root = 1; i < 26; i++, root = mul(root, 2)) {
    for (let j = 0; j < 26; j++) { divisor[j] = mul(divisor[j], root); if (j + 1 < 26) divisor[j] ^= divisor[j + 1]; }
  }
  const ecc = Array(26).fill(0);
  for (const b of data) { const f = b ^ ecc.shift(); ecc.push(0); for (let i = 0; i < 26; i++) ecc[i] ^= mul(divisor[i], f); }
  const stream = []; [...data, ...ecc].forEach(v => { for (let i = 7; i >= 0; i--) stream.push((v >>> i) & 1); });
  const size = 37, grid = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = Boolean(v); fixed[y][x] = true; } };
  const finder = (cx, cy) => { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(30 + x, 30 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  const format = () => {
    const d = 8; let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((d << 10) | rem) ^ 0x5412, b = i => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, b(i));
    set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, b(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, b(i));
    set(8, size - 8, 1);
  };
  format(); let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
      if (!fixed[y][x]) grid[y][x] = Boolean((stream[index++] || 0) ^ ((x + y) % 2 === 0 ? 1 : 0));
    }
  }
  const cells = grid.flatMap((row, y) => row.flatMap((v, x) => v ? [`M${x + 4},${y + 4}h1v1h-1z`] : [])).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" shape-rendering="crispEdges"><rect width="45" height="45" fill="white"/><path d="${cells}" fill="#201b29"/></svg>`;
}
