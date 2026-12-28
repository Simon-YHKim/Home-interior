(function (root) {
  'use strict';
  const IW = root.IW = root.IW || {};
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const rad = a => a * Math.PI / 180;
  const point = (x, y, z) => [x, y, z];
  const plus = (a, b) => a.map((v, i) => v + b[i]);
  const mul = (a, n) => a.map(v => v * n);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const avg = a => a.reduce((s, n) => s + n, 0) / a.length;

  IW.closet3d = function (canvas, changed) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('canvas');
    let cabinet, plan, view, pointer = null, pending = 0;
    function schedule() {
      if (!pending && cabinet && canvas.clientWidth) pending = root.requestAnimationFrame(() => {
        pending = 0; paint();
      });
    }
    function draw(c, p, v) {
      cabinet = c; plan = p; view = {...v}; schedule();
    }
    function paint() {
      const c = cabinet, p = plan, v = view;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const density = root.devicePixelRatio || 1;
      const cw = Math.round(w * density), ch = Math.round(h * density);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const css = getComputedStyle(canvas);
      const color = key => css.getPropertyValue('--' + key).trim();
      const ink = color('ink'), paper = color('paper'), band = color('band') || paper;
      const line = color('line') || ink, bg = color('bg') || paper;
      const angle = rad(v.yaw), tilt = rad(v.pitch), opening = v.open / 100;
      const ca = Math.cos(angle), sa = Math.sin(angle), ct = Math.cos(tilt), st = Math.sin(tilt);
      const right = [ca, 0, sa], up = [sa * st, ct, -ca * st], eye = [-sa * ct, st, ca * ct];
      const front = c.D;
      const reach = Math.max(c.aisle, c.door === 'swing' ? p.doorReach : 0, p.drawer);
      const center = [c.W / 2, c.H / 2, (c.D + reach) / 2];
      const camera = Math.hypot(c.W, c.H, c.D + reach) * 2.7;
      function project(a) {
        const d = a.map((n, i) => n - center[i]);
        const z = dot(d, eye), ratio = camera / (camera - z);
        return [dot(d, right) * ratio, -dot(d, up) * ratio, z];
      }
      const size = [c.W, c.H, c.D], cameraAt = plus(center, mul(eye, camera));
      const outside = i => cameraAt[i] < 0 || cameraAt[i] > size[i];
      const dimensions = size.map((length, i) => {
        const j = (i + 1) % 3, k = (i + 2) % 3;
        const a = size.map((n, t) => cameraAt[t] >= n / 2 ? n : 0);
        a[i] = 0;
        // 두 면이 모두 보이면 외곽을 이루는 두 모서리 중 가까운 쪽을 고른다.
        if (outside(j) && outside(k)) {
          const t = size[j] * Math.abs(eye[j]) < size[k] * Math.abs(eye[k]) ? j : k;
          a[t] = size[t] - a[t];
        }
        const dj = Math.abs(cameraAt[j] - a[j]), dk = Math.abs(cameraAt[k] - a[k]);
        const offset = (t, n) => { a[t] += a[t] ? n : -n; };
        // 장의 실제 좌표에서 바깥쪽으로 100 mm 띄운다.
        if (!outside(j) && !outside(k)) offset(dj < dk ? j : k, 100);
        else {
          const f = 100 / Math.hypot(dj, dk);
          offset(j, dk * f); offset(k, dj * f);
        }
        const b = a.slice(); b[i] = length;
        return [a, b];
      });
      const corners = dimensions.flat().map(project);
      for (const x of [0, c.W]) for (const y of [0, c.H]) for (const z of [0, c.D + reach]) corners.push(project([x, y, z]));
      const xs = corners.map(a => a[0]), ys = corners.map(a => a[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const scale = Math.min((w - 32) / Math.max(1, maxX - minX), (h - 72) / Math.max(1, maxY - minY));
      const ox = w / 2 - scale * (minX + maxX) / 2, oy = (h - 24) / 2 - scale * (minY + maxY) / 2;
      function screen(a) {
        const q = project(a);
        return [ox + q[0] * scale, oy + q[1] * scale, q[2]];
      }
      function path(points, fill, stroke, closed = true, width = 1) {
        ctx.beginPath();
        points.forEach((a, i) => {
          const [x, y] = screen(a);
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        });
        if (closed) ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
      }
      const faces = [];
      function face(a, b, d, e, fill, stroke = ink, bias = 0, alpha = 1) {
        const vertices = [a, b, d, e];
        const z = avg(vertices.map(q => project(q)[2]));
        faces.push({vertices, fill, stroke, z: z + bias, alpha});
      }
      // A cuboid is defined by its near corner and three local edge vectors.
      function block(o, u, v1, z, fill, alpha = 1, bias = 0) {
        const axes = [u, v1, z];
        axes.forEach((axis, i) => {
          const dir = dot(axis, eye) > 0;
          const a = dir ? plus(o, axis) : o;
          const b = plus(a, axes[(i + 1) % 3]);
          const d = plus(b, axes[(i + 2) % 3]);
          const e = plus(a, axes[(i + 2) % 3]);
          const shade = i === 1 ? paper : i === 0 ? band : fill;
          face(a, b, d, e, shade, ink, bias, alpha);
        });
      }
      function box(x, y, z, width, height, depth, fill = paper, alpha = 1, bias = 0) {
        if (width <= 0 || height <= 0 || depth <= 0) return;
        block([x, y, z], [width, 0, 0], [0, height, 0], [0, 0, depth], fill, alpha, bias);
      }
      function floorRect(x, z, width, depth, fill, stroke) {
        path([[x, 0, z], [x + width, 0, z], [x + width, 0, z + depth], [x, 0, z + depth]], fill, stroke);
      }
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      floorRect(0, 0, c.W, front, band, line);
      floorRect(0, front, c.W, c.aisle, bg, ink);
      ctx.setLineDash([5, 4]);
      path([[0, 0, front + c.aisle], [c.W, 0, front + c.aisle]], null, ink, false);
      ctx.setLineDash([]);
      const panel = Math.max(1, Math.min(18, c.D / 12, c.W / 50, c.H / 50));
      const y0 = c.foot, height = p.H;
      const doorData = [], travel = p.drawer * opening;
      let drawerAt;
      if (c.door === 'swing') {
        p.cols.forEach(col => {
          const width = col.w / col.leaves;
          for (let i = 0; i < col.leaves; i++) {
            const dir = i % 2 === 0 ? 1 : -1;
            const x = col.x + width * (dir === 1 ? i : i + 1);
            const arc = [];
            for (let a = 0; a <= 90; a += 5) arc.push([x + dir * width * Math.cos(rad(a)), 0, front + width * Math.sin(rad(a))]);
            ctx.setLineDash([4, 4]); path(arc, null, ink, false); ctx.setLineDash([]);
            const a = Math.PI * opening / 2;
            const u = [dir * width * Math.cos(a), 0, width * Math.sin(a)];
            const z = [-dir * Math.sin(a) * panel, 0, Math.cos(a) * panel];
            doorData.push([[x, y0, front + panel], u, [0, height, 0], z]);
            path([[x, 0, front], plus([x, 0, front], u)], null, ink, false);
          }
        });
      }
      // The back is drawn first so it cannot cover the open compartments.
      path([[0, 0, 0], [c.W, 0, 0], [c.W, c.H, 0], [0, c.H, 0]], band, ink);
      if (c.foot) box(0, 0, 0, c.W, c.foot, front * .88, band);
      if (c.top) box(0, c.H - c.top, 0, c.W, c.top, front, band);
      const side = Math.max(panel, c.side);
      box(0, y0, 0, side, height, front, band);
      box(c.W - side, y0, 0, side, height, front, band);
      box(c.side, y0, 0, p.W, panel, front, paper);
      box(c.side, y0 + height - panel, 0, p.W, panel, front, paper);
      p.cols.forEach((col, i) => {
        if (i) box(col.x - panel / 2, y0, 0, panel, height, front, band);
        col.cells.forEach(a => {
          const x = a.x + panel, y = a.y + panel;
          const width = a.w - panel * 2, h = a.h - panel * 2;
          if (a.j) box(a.x, a.y, 0, a.w, panel, front, paper);
          if (width <= 0 || h <= 0) return;
          if (['drawer', 'rice'].includes(a.t)) {
            const depth = Math.max(panel, p.drawer), z = front - depth + travel;
            const high = a.t === 'rice' ? Math.min(h, panel * 2) : h;
            box(x, y, z, width, panel, depth, band);
            box(x, y, z + depth - panel, width, high, panel, paper, 1, panel);
            if (a.t === 'drawer') {
              if (!drawerAt && travel > 0) drawerAt = point(x + width / 2, y + h / 2, z + depth);
              box(x, y, z, panel, h * .75, depth, band);
              box(x + width - panel, y, z, panel, h * .75, depth, band);
              box(x + width * .35, y + h * .6, z + depth, width * .3, panel, panel, ink, 1, panel * 2);
            } else box(x + width * .2, y + high, z + depth * .25, width * .6, h * .55, depth * .6, band);
          } else if (['long', 'short', 'pants'].includes(a.t)) {
            const levels = a.t === 'short' ? 2 : 1;
            for (let level = 0; level < levels; level++) {
              const high = h / levels, bottom = y + high * level;
              box(x, bottom + high * .9, front * .49, width, panel, panel, ink);
              for (let k = 0; k < 3; k++) {
                const x1 = x + width * (.12 + k * .28);
                box(x1, bottom + high * .12, front * .2, width * .12, high * .73, front * .58, k % 2 ? paper : band);
              }
            }
          } else if (a.t === 'tv') {
            box(x + width * .07, y + h * .1, front * .35, width * .86, h * .8, panel * 2, ink);
          } else if (['gear', 'coffee', 'water', 'vacuum'].includes(a.t)) {
            box(x + width * .08, y, front * .12, width * .84, h * .9, front * .78, band);
          } else if (a.t !== 'open' && a.t !== 'seat' && a.t !== 'shelf') {
            const n = a.t === 'book' ? 5 : a.t === 'folded' ? 3 : 1;
            for (let k = 0; k < n; k++) {
              const stack = a.t === 'folded';
              const bw = stack ? width * .7 : width * .8 / n;
              const bh = stack ? h * .23 : h * .68;
              box(x + width * .1 + (stack ? 0 : k * bw), y + (stack ? k * bh : 0), front * .18, bw, bh, front * .7, k % 2 ? paper : band);
            }
          }
        });
      });
      doorData.forEach(a => block(...a, paper, .88, panel * 2));
      if (c.door === 'slide') {
        const parts = Math.max(2, p.cols.length), width = p.W / parts;
        for (let i = 0; i < parts; i++) {
          const dir = i % 2 === 0 ? (i + 1 < parts ? 1 : -1) : 0;
          box(c.side + width * (i + dir * opening), y0, front + panel * (1 + i % 2), width, height, panel, i % 2 ? paper : band, .9, panel);
        }
      }
      faces.sort((a, b) => a.z - b.z);
      for (const a of faces) {
        ctx.globalAlpha = a.alpha;
        path(a.vertices, a.fill, a.stroke);
      }
      ctx.globalAlpha = 1;
      const font = w < 480 ? 12 : 14, gap = font + 8;
      const mm = n => Math.round(n).toLocaleString('ko-KR') + ' mm';
      ctx.font = font + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = ink; ctx.lineWidth = 1;
      const used = [], labels = [];
      function segment([x, y], [u, v]) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.stroke();
      }
      const marks = dimensions.map(([a, b]) => {
        const start = screen(a), end = screen(b);
        const dx = end[0] - start[0], dy = end[1] - start[1];
        const f = 4 / (Math.hypot(dx, dy) || 1);
        segment(start, end);
        for (const [x, y] of [start, end]) {
          segment([x - dy * f, y + dx * f], [x + dy * f, y - dx * f]);
          used.push({x, y, r: 5});
        }
        return [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
      });
      // 앞서 놓은 글과 치수선 양 끝을 피해 가장 가까운 자리를 찾는다.
      function label(text, [x, y]) {
        const r = Math.ceil(ctx.measureText(text).width / 2) + 4;
        const left = clamp(x, r, w - r), top = clamp(y, gap / 2, h - 26 - gap / 2);
        const xs = [left], ys = [top];
        for (const b of used) {
          xs.push(b.x - b.r - r - 2, b.x + b.r + r + 2);
          ys.push(b.y - gap, b.y + gap);
        }
        let best = Infinity, pos = {x: left, y: top, r, text};
        for (const u of xs) for (const v of ys) {
          if (u < r || u > w - r || v < gap / 2 || v > h - 26 - gap / 2) continue;
          const d = Math.hypot(u - x, v - y);
          if (d >= best || used.some(b => Math.abs(u - b.x) < r + b.r + 1 && Math.abs(v - b.y) < gap - .1)) continue;
          best = d; pos = {x: u, y: v, r, text};
        }
        if (best > gap / 2) segment([x, y], [pos.x, pos.y]);
        used.push(pos); labels.push(pos);
      }
      label('폭 ' + mm(c.W), marks[0]);
      label('높이 ' + mm(c.H), marks[1]);
      if (opening > 0 && doorData.length) {
        const [origin, u] = doorData[0];
        const [x, y] = screen(plus([origin[0], 0, front], u));
        label(Number((opening * 90).toFixed(1)) + '°', [x, y + gap / 2 + 4]);
      }
      if (drawerAt) label('서랍 ' + mm(travel), screen(drawerAt));
      label('깊이 ' + mm(c.D), marks[2]);
      for (const {x, y, r, text} of labels) {
        ctx.fillStyle = paper;
        ctx.fillRect(x - r, y - gap / 2 + 1, r * 2, gap - 2);
        ctx.fillStyle = ink; ctx.fillText(text, x, y);
      }
      ctx.font = '14px sans-serif'; ctx.fillStyle = ink;
      ctx.fillText(`앞 통로 ${c.aisle} mm`, w / 2, h - 14);
    }
    canvas.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || !view) return;
      pointer = {id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, touch: e.pointerType === 'touch'};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!pointer || e.pointerId !== pointer.id) return;
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      if (pointer.touch && Math.abs(dy) > Math.abs(dx)) return;
      view.yaw = clamp(Math.round(pointer.yaw + dx * .4), -70, 70);
      view.pitch = clamp(Math.round(pointer.pitch + dy * .18), 0, 35);
      changed({yaw: view.yaw, pitch: view.pitch}); schedule();
    });
    function release(e) { if (pointer && pointer.id === e.pointerId) pointer = null; }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, release);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(schedule).observe(canvas);
    root.addEventListener('resize', schedule);
    new MutationObserver(schedule).observe(document.documentElement, {attributes: true, attributeFilter: ['data-look']});
    return {draw};
  };
})(window);
