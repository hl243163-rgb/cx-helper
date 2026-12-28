/* CX Helper · 学习通字体反爬解码
 * 答题页在 #cxSecretStyle 内联 base64 TTF，把常用汉字替换成生僻载体字，
 * 靠自定义 cmap 把载体字渲染成真字字形。码位每次随机重排，但字形来自
 * 思源黑体 CN Normal，因此按渲染位图指纹查表即可离线精确还原。 */
(() => {
  const CXP = window.CXP;
  if (!CXP) return;

  const GRID = 16;
  const BITS = GRID * GRID / 8; // 32 字节
  const CANVAS_SIZE = 128;
  const FONT_PX = 96;
  const MAX_DIST = 50; // 256 bit 中允许的最大汉明距离；实测真字 <= 32、次优 >= 39

  const POPCOUNT = new Uint8Array(256);
  for (let i = 1; i < 256; i++) POPCOUNT[i] = POPCOUNT[i >> 1] + (i & 1);

  let refPromise = null;
  let lastKey = '';
  let busy = false;

  const loadRef = () => {
    if (refPromise) return refPromise;
    refPromise = (async () => {
      const t = window.CXP_FONT_TABLE;
      if (!t || typeof DecompressionStream === 'undefined') return null;
      const bin = Uint8Array.from(atob(t.b64), (c) => c.charCodeAt(0));
      const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate'));
      const buf = await new Response(stream).arrayBuffer();
      const data = new Uint8Array(buf);
      const count = t.chars.length;
      if (data.length < count * BITS) return null;
      return { chars: t.chars, data, count };
    })();
    return refPromise;
  };

  /* ---------------- 内联混淆字体定位 ---------------- */
  const findSecretFont = () => {
    const styles = document.querySelectorAll('style');
    for (const st of styles) {
      const css = st.textContent || '';
      if (!/font-cxsecret|data:font\/ttf|data:application\/font-ttf/i.test(css)) continue;
      const mB64 = css.match(/base64,([A-Za-z0-9+/=]+)/);
      if (!mB64) continue;
      const mFamily = css.match(/font-family:\s*['"]?([^;'"}]+)/i);
      const b64 = mB64[1];
      if (b64.length < 500) continue;
      return { family: (mFamily ? mFamily[1] : 'font-cxsecret').trim(), b64 };
    }
    return null;
  };

  /* ---------------- TTF 表解析 ---------------- */
  const parseTables = (buf) => {
    const dv = new DataView(buf);
    const num = dv.getUint16(4);
    const tables = Object.create(null);
    for (let i = 0; i < num; i++) {
      const off = 12 + i * 16;
      const tag = String.fromCharCode(
        dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));
      tables[tag] = { off: dv.getUint32(off + 8), len: dv.getUint32(off + 12) };
    }
    return { dv, tables };
  };

  const parseCmap = (dv, t) => {
    const base = t.off;
    const num = dv.getUint16(base + 2);
    let best = null;
    for (let i = 0; i < num; i++) {
      const rec = base + 4 + i * 8;
      const pid = dv.getUint16(rec);
      const eid = dv.getUint16(rec + 2);
      const sub = base + dv.getUint32(rec + 4);
      const fmt = dv.getUint16(sub);
      if (fmt !== 4) continue;
      const score = (pid === 3 && eid === 1) ? 3 : (pid === 0 ? 2 : 1);
      if (!best || score > best.score) best = { sub, score };
    }
    if (!best) return Object.create(null);
    const sub = best.sub;
    const segCount = dv.getUint16(sub + 6) >> 1;
    const endOff = sub + 14;
    const startOff = endOff + segCount * 2 + 2;
    const deltaOff = startOff + segCount * 2;
    const rangeOff = deltaOff + segCount * 2;
    const map = Object.create(null);
    for (let i = 0; i < segCount; i++) {
      const end = dv.getUint16(endOff + i * 2);
      const start = dv.getUint16(startOff + i * 2);
      if (start === 0xFFFF) continue;
      const delta = dv.getInt16(deltaOff + i * 2);
      const ro = dv.getUint16(rangeOff + i * 2);
      for (let cp = start; cp <= end; cp++) {
        let gid = 0;
        if (ro === 0) {
          gid = (cp + delta) & 0xFFFF;
        } else {
          const p = rangeOff + i * 2 + ro + (cp - start) * 2;
          const g = dv.getUint16(p);
          if (g) gid = (g + delta) & 0xFFFF;
        }
        if (gid) map[cp] = gid;
      }
    }
    return map;
  };

  const readGlyphOutline = (dv, glyfOff, locaOff, locaShort, gid) => {
    const start = locaShort
      ? dv.getUint16(locaOff + gid * 2) * 2
      : dv.getUint32(locaOff + gid * 4);
    const end = locaShort
      ? dv.getUint16(locaOff + (gid + 1) * 2) * 2
      : dv.getUint32(locaOff + (gid + 1) * 4);
    if (end <= start + 10) return null;
    const p = glyfOff + start;
    const nContours = dv.getInt16(p);
    if (nContours < 1) return null; // 复合字形跳过
    let q = p + 10;
    const ends = [];
    for (let i = 0; i < nContours; i++) { ends.push(dv.getUint16(q)); q += 2; }
    const total = ends[ends.length - 1] + 1;
    q += 2 + dv.getUint16(q); // instructionLength + instructions
    const flags = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const f = dv.getUint8(q++);
      flags[i] = f;
      if (f & 0x08) { const rep = dv.getUint8(q++); for (let r = 0; r < rep; r++) flags[++i] = f; }
    }
    const xs = new Int32Array(total);
    let x = 0;
    for (let i = 0; i < total; i++) {
      const f = flags[i];
      if (f & 0x02) {
        const d = dv.getUint8(q++);
        x += (f & 0x10) ? d : -d;
      } else if (!(f & 0x10)) {
        x += dv.getInt16(q); q += 2;
      }
      xs[i] = x;
    }
    const ys = new Int32Array(total);
    let y = 0;
    for (let i = 0; i < total; i++) {
      const f = flags[i];
      if (f & 0x04) {
        const d = dv.getUint8(q++);
        y += (f & 0x20) ? d : -d;
      } else if (!(f & 0x20)) {
        y += dv.getInt16(q); q += 2;
      }
      ys[i] = y;
    }
    return { ends, xs, ys, flags, total };
  };

  const drawOutline = (ctx, outline, upem) => {
    const scale = FONT_PX / (upem || 1000);
    const ox = (CANVAS_SIZE - FONT_PX) / 2;
    const oy = (CANVAS_SIZE + FONT_PX) / 2;
    const { ends, xs, ys, flags, total } = outline;
    ctx.beginPath();
    let from = 0;
    for (let c = 0; c < ends.length; c++) {
      const to = ends[c];
      let cx = 0, cy = 0, started = false;
      let sx = 0, sy = 0;
      for (let i = from; i <= to; i++) {
        const px = ox + xs[i] * scale;
        const py = oy - ys[i] * scale;
        if (flags[i] & 1) {
          if (!started) {
            ctx.moveTo(px, py);
            sx = px; sy = py; started = true;
          } else if (cx || cy) {
            ctx.quadraticCurveTo(cx, cy, px, py);
            cx = 0; cy = 0;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          if (cx || cy) {
            const mx = (cx + px) / 2, my = (cy + py) / 2;
            if (!started) { ctx.moveTo(mx, my); sx = mx; sy = my; started = true; }
            else ctx.quadraticCurveTo(cx, cy, mx, my);
          }
          cx = px; cy = py;
        }
      }
      if (cx || cy) {
        if (started) ctx.quadraticCurveTo(cx, cy, sx, sy);
        else { ctx.moveTo(sx, sy); }
      }
      if (started) ctx.closePath();
      from = to + 1;
    }
    ctx.fill();
  };

  /* ---------------- Canvas 位图归一化 ---------------- */
  const bitmapOf = (ctx, canvas) => {
    const img = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;
    let minX = CANVAS_SIZE, minY = CANVAS_SIZE, maxX = -1, maxY = -1;
    for (let y = 0; y < CANVAS_SIZE; y++) {
      for (let x = 0; x < CANVAS_SIZE; x++) {
        if (img[(y * CANVAS_SIZE + x) * 4] < 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const out = new Uint8Array(BITS);
    if (maxX < 0) return out;
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const side = Math.max(w, h);
    const tmp = document.createElement('canvas');
    tmp.width = GRID; tmp.height = GRID;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#fff';
    tctx.fillRect(0, 0, GRID, GRID);
    tctx.drawImage(canvas, minX, minY, w, h, (GRID - w * GRID / side) / 2, (GRID - h * GRID / side) / 2, w * GRID / side, h * GRID / side);
    const d = tctx.getImageData(0, 0, GRID, GRID).data;
    for (let i = 0; i < GRID * GRID; i++) {
      if (d[i * 4] < 128) out[i >> 3] |= 1 << (7 - (i & 7));
    }
    return out;
  };

  const matchBitmap = (bmp, ref) => {
    let best = 999, second = 999, idx = -1;
    for (let i = 0; i < ref.count; i++) {
      let d = 0;
      const o = i * BITS;
      for (let j = 0; j < BITS; j++) d += POPCOUNT[bmp[j] ^ ref.data[o + j]];
      if (d < best) { second = best; best = d; idx = i; }
      else if (d < second) second = d;
    }
    /* 形近字（如「果/杲」「第/苇」）分差可能只有 3~7 bit，甚至打平；
       只要 top1 在合理距离内即采用，避免残留乱码导致题干不可读。 */
    if (idx >= 0 && best <= MAX_DIST) {
      return { char: ref.chars[idx], dist: best, second };
    }
    return { char: '', dist: best, second };
  };

  /* ---------------- 主入口 ---------------- */
  CXP.fontDecode = async () => {
    if (busy) return CXP._fontMap || Object.create(null);
    const font = findSecretFont();
    if (!font) return CXP._fontMap || Object.create(null);
    const key = font.b64.length + ':' + font.b64.slice(0, 48) + ':' + font.b64.slice(-32);
    if (key === lastKey && CXP._fontMap) return CXP._fontMap;
    busy = true;
    try {
      const ref = await loadRef();
      if (!ref) {
        CXP.log('字体还原参考表不可用（浏览器不支持 DecompressionStream）', 'warn');
        return Object.create(null);
      }
      const raw = atob(font.b64);
      const buf = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
      const { dv, tables } = parseTables(buf.buffer);
      if (!tables.cmap || !tables.glyf || !tables.loca || !tables.head || !tables.maxp) {
        return Object.create(null);
      }
      const cmap = parseCmap(dv, tables.cmap);
      const upem = dv.getUint16(tables.head.off + 18);
      const locaShort = dv.getInt16(tables.head.off + 50) === 0;
      const locaOff = tables.loca.off;
      const glyfOff = tables.glyf.off;

      /* 用浏览器原生 FontFace 加载同一份内联 TTF 渲染，与离线参考表生成方式同构；
         若浏览器不支持 FontFace，则降级为解析 glyf 轮廓手工绘制。 */
      let customFamily = '';
      try {
        if (typeof FontFace !== 'undefined' && document.fonts) {
          customFamily = 'cxp-secret-' + key.slice(0, 10).replace(/[^a-zA-Z0-9]/g, '');
          const ff = new FontFace(customFamily, 'url(data:font/ttf;base64,' + font.b64 + ')');
          await ff.load();
          document.fonts.add(ff);
        }
      } catch (_) { customFamily = ''; }

      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_SIZE; canvas.height = CANVAS_SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const map = Object.create(null);
      const seen = Object.create(null);
      const misses = [];
      for (const cpStr in cmap) {
        const cp = Number(cpStr);
        const ch = String.fromCharCode(cp);
        if (seen[ch]) continue;
        seen[ch] = 1;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        ctx.fillStyle = '#000';
        if (customFamily) {
          ctx.font = FONT_PX + 'px "' + customFamily + '"';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(ch, CANVAS_SIZE / 2, CANVAS_SIZE / 2);
        } else {
          const outline = readGlyphOutline(dv, glyfOff, locaOff, locaShort, cmap[cp]);
          if (!outline) continue;
          drawOutline(ctx, outline, upem);
        }
        const hit = matchBitmap(bitmapOf(ctx, canvas), ref);
        if (hit.char && hit.char !== ch) map[ch] = hit.char;
        else misses.push(ch + '(' + hit.dist + '/' + hit.second + ')');
      }
      CXP._fontMap = map;
      CXP.fontStats = { carriers: Object.keys(seen).length, mapped: Object.keys(map).length, misses };
      lastKey = key;
      const count = Object.keys(map).length;
      if (count) CXP.log('字体还原就绪：识别 ' + count + '/' + Object.keys(seen).length + ' 个混淆字（字形比对）');
      if (misses.length) CXP.log('字体还原未命中：' + misses.join(' '), 'warn');
      return map;
    } catch (e) {
      CXP.log('字体还原失败：' + (e && e.message ? e.message : String(e)), 'warn');
      return CXP._fontMap || Object.create(null);
    } finally {
      busy = false;
    }
  };

  CXP.fontDecodeKey = () => {
    const f = findSecretFont();
    return f ? f.b64.length + ':' + f.b64.slice(0, 48) + ':' + f.b64.slice(-32) : '';
  };
})();
