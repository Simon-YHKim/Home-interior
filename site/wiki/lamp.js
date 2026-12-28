(() => {
  'use strict';

  const ROOMS = {
    living: ['거실', 'main down cove curtain wall fan'],
    kitchen: ['주방·식탁', 'main down cove task pendant'],
    bedroom: ['침실', 'main down cove curtain wall sensor fan'],
    bath: ['욕실', 'main down mirror sensor'],
    entrance: ['현관', 'main down wall sensor'],
    study: ['서재', 'main down cove curtain wall fan']
  };
  const TONES = ['흰 벽과 나무 바닥', '따뜻한 베이지', '회색과 무채색'];
  const GROUPS = {
    main: ['큰 등', '출입구에서 따로 켭니다.', '등과 조절기 호환을 확인합니다.', '덮개와 전원장치 교체 방법을 확인합니다.'],
    down: ['매입등', '창 쪽과 안쪽을 나눌지 정합니다.', '같은 회로의 등과 전원장치를 함께 확인합니다.', '타공 구멍으로 전원장치를 꺼낼 수 있는지 봅니다.'],
    cove: ['천장 간접등', '큰 등과 따로 켭니다.', '전원장치의 밝기 조절 방식을 확인합니다.', '천장 안 전원장치에 닿는 점검구를 마련합니다.'],
    curtain: ['커튼박스 간접등', '창 쪽만 따로 켭니다.', '낮은 밝기에서 떨림이 없는지 봅니다.', '커튼을 걷고 전원장치를 꺼낼 수 있게 합니다.'],
    task: ['상부장 아래 작업등', '조리대 가까이에서 켭니다.', '등과 가구 안 전원장치의 호환을 봅니다.', '상부장 안에서 전원장치를 교체할 수 있게 합니다.'],
    pendant: ['식탁 펜던트', '식탁만 따로 켭니다.', '전구나 일체형 등의 조절 여부를 봅니다.', '줄 길이와 천장 고정부를 확인합니다.'],
    wall: ['벽등', '손이 닿는 자리에서 따로 켭니다.', '전구와 조절기 호환을 확인합니다.', '벽 안 전원장치를 꺼낼 방법을 정합니다.'],
    mirror: ['거울등', '세면대에서 따로 켭니다.', '방습형 등과 전원장치의 호환을 봅니다.', '물에 닿지 않는 점검 위치를 정합니다.'],
    sensor: ['센서등', '자동 감지와 수동 켜기를 나눕니다.', '센서가 밝기 조절을 지원하는지 봅니다.', '센서 교체와 감지 범위 조절 방법을 봅니다.'],
    fan: ['실링팬 조명', '팬 회전과 조명을 따로 조절합니다.', '제품 전용 조절기와 조명 사양을 확인합니다.', '천장 보강과 수신기 점검 방법을 확인합니다.']
  };
  const SCENES = {
    cook: ['요리', 'kitchen', {main: [75, 4000], down: [70, 4000], task: [100, 4000]}],
    meal: ['식사', 'kitchen', {pendant: [75, 3000], cove: [35, 3000]}],
    rest: ['쉬기', null, {cove: [35, 3000], curtain: [25, 3000], wall: [35, 3000], mirror: [30, 3000]}],
    clean: ['청소', null, {main: [100, 4500], down: [100, 4500], task: [100, 4500], mirror: [100, 4500]}],
    tv: ['TV', 'living', {curtain: [20, 3000], cove: [25, 3000]}],
    night: ['밤에 화장실 가기', 'bath', {sensor: [15, 2700]}]
  };
  const keys = room => ROOMS[room][1].split(' ');
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const integer = (v, lo, hi, step = 1) => Number.isInteger(v) && v >= lo && v <= hi && (v - lo) % step === 0;
  const copy = value => JSON.parse(JSON.stringify(value));
  const active = (s, id) => !!s.lights[id]?.on && s.lights[id].pct > 0;
  const lit = s => keys(s.room).filter(id => active(s, id));

  function initial(room = 'living') {
    const lights = {};
    for (const id of keys(room)) {
      lights[id] = {on: id === 'main', pct: 75, k: id === 'main' ? 4000 : 3500};
    }
    return {room, day: false, tone: 0, count: 4, gap: 1000, beam: 'wide', height: 1500, lights};
  }

  function fresh() {
    const rooms = {};
    for (const room of Object.keys(ROOMS)) rooms[room] = initial(room);
    return {v: 1, now: 'living', rooms};
  }

  function validRoom(s, room) {
    if (!object(s) || !own(ROOMS, room) || s.room !== room || typeof s.day !== 'boolean' ||
        !integer(s.tone, 0, 2) || !integer(s.count, 1, 8) || !integer(s.gap, 400, 1200, 100) ||
        !['wide', 'narrow'].includes(s.beam) || !integer(s.height, 1000, 2000, 50) || !object(s.lights)) return false;
    const ids = keys(room);
    return Object.keys(s.lights).length === ids.length && ids.every(id => {
      const g = s.lights[id];
      return object(g) && typeof g.on === 'boolean' && integer(g.pct, 0, 100) && integer(g.k, 2700, 5700, 100);
    });
  }

  function valid(data) {
    return object(data) && data.v === 1 && typeof data.now === 'string' && own(ROOMS, data.now) &&
      object(data.rooms) && Object.keys(data.rooms).length === Object.keys(ROOMS).length &&
      Object.keys(ROOMS).every(room => validRoom(data.rooms[room], room));
  }

  function scene(data, id) {
    const next = copy(data);
    const [, target, settings] = SCENES[id];
    next.now = target || next.now;
    const s = next.rooms[next.now];
    s.day = id === 'clean';
    for (const key of keys(s.room)) {
      const g = s.lights[key];
      g.on = own(settings, key);
      if (g.on) [g.pct, g.k] = settings[key];
    }
    if (!lit(s).length) s.lights.main = {on: true, pct: 30, k: 3000};
    return next;
  }

  function temperature(k) {
    if (k <= 3000) return '전구색';
    if (k === 3500) return '온백색';
    if (k >= 4000 && k <= 5000) return '주백색';
    if (k === 5700) return '주광색';
    return k < 3500 ? '전구색과 온백색 사이' : k < 4000 ? '온백색과 주백색 사이' : '주백색과 주광색 사이';
  }

  // 화면 표시용 근사식입니다. 실제 등기구의 분광 특성을 나타내지 않습니다.
  function kelvin(k) {
    const t = Math.max(1000, Math.min(40000, k)) / 100;
    const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
    const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    return [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))));
  }

  function mix(surface, light) {
    return surface.map((v, i) => Math.round(v * light[i] / 255));
  }

  // 뒤쪽 벽 가운데를 기준으로 가로 위치와 깊이를 mm로 나타냅니다.
  function downlights(s) {
    const rows = Math.ceil(s.count / 2);
    return Array.from({length: s.count}, (_, i) => {
      const single = i === s.count - 1 && s.count % 2 === 1;
      const x = single ? 0 : (i % 2 ? 1 : -1) * s.gap / 2;
      return [x, 2000 + (Math.floor(i / 2) - (rows - 1) / 2) * s.gap];
    });
  }

  function conditions(s) {
    const points = active(s, 'down') ? downlights(s) : [];
    const head = s.room === 'living' ? [-700, 1200] : s.room === 'bedroom' ? [-750, 900] : null;
    const behind = active(s, 'main') || active(s, 'pendant') || points.some(([, z]) => z > 800);
    const front = points.some(([x, z]) => x <= 0 && z <= 800);
    return {
      shadow: s.room === 'kitchen' && behind && !front && !active(s, 'task'),
      fan: !!s.lights.fan?.on && points.some(([x, z]) => Math.hypot(x, z - 2000) <= 680),
      glare: !!head && points.some(([x, z]) => Math.hypot(x - head[0], z - head[1]) <= 450),
      pendant: active(s, 'pendant') && s.height <= 1250
    };
  }

  function warn(s) {
    const a = [], c = conditions(s);
    const temps = lit(s).map(id => s.lights[id].k);
    if (c.shadow) a.push('조리대에서 등 뒤의 빛을 몸이 가립니다. 손 앞의 그림자를 줄이려면 상부장 아래 작업등을 켭니다.');
    if (c.fan) a.push('실링팬 날개가 매입등 빛을 가립니다. 날개 그림자가 지나가며 깜빡여 보일 수 있습니다. 등 위치나 간격을 바꿔 봅니다.');
    if (c.glare) a.push('누웠을 때 눈 위에 매입등이 있습니다. 소파나 침대에서 광원이 바로 보이는지 확인합니다.');
    if (temps.length > 1 && Math.max(...temps) - Math.min(...temps) > 700) a.push('켜진 등 사이의 색온도 차이가 700K를 넘습니다. 색온도를 맞추거나 회로를 나눠 봅니다. 700K는 이 그림의 비교 기준입니다.');
    if (s.tone === 2) a.push('어두운 마감은 같은 빛에서도 더 어둡게 보입니다. 실제 마감 견본에 빛을 비춰 봅니다.');
    if (s.room === 'bath') a.push('물이 닿는 자리의 등은 설치 위치에 맞는 방수와 방습 등급을 확인합니다.');
    if (c.pendant) a.push('펜던트가 맞은편 얼굴을 가릴 수 있습니다. 식탁에 앉아 등 아래쪽 높이를 확인합니다.');
    if (!temps.length && !s.day) a.push('밤에 켜진 빛이 없습니다. 이동할 때 쓸 등을 골라 봅니다.');
    return a;
  }

  function circuits(s) {
    return keys(s.room).filter(id => s.lights[id].on).map(id => {
      const g = s.lights[id];
      let text = `${GROUPS[id][0]} ${g.pct}% ${g.k}K`;
      if (id === 'down') text += ` ${s.count}개 간격 ${s.gap}mm ${s.beam === 'wide' ? '넓은 빔' : '좁은 빔'}`;
      if (id === 'pendant') text += ` 바닥에서 ${s.height}mm`;
      return [text, ...GROUPS[id].slice(1)];
    });
  }

  function summary(s) {
    return `${ROOMS[s.room][0]} · ${s.day ? '낮' : '밤'} · ${TONES[s.tone]}`;
  }

  const HEAD = ['조명과 설정', '스위치 나누기', '밝기 조절 확인', '교체와 점검'];
  function exportRows(s) {
    return [[summary(s)], ['조명 배치와 스위치 구성 예시'], HEAD, ...circuits(s),
      ...warn(s).map(text => ['확인할 점', text]),
      ['실제 치수와 설치 위치, 제품 호환 여부를 현장에서 확인합니다.']];
  }

  function csv(s) {
    const quote = v => '"' + String(v).replace(/"/g, '""') + '"';
    return '\uFEFF' + exportRows(s).map(row => Array.from({length: 4}, (_, i) => quote(row[i] || '')).join(',')).join('\r\n');
  }

  const api = {initial, fresh, valid, validRoom, scene, temperature, kelvin, rgb: kelvin, mix, downlights, conditions, warn, circuits, summary, exportRows, csv};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;
  const IW = window.IW = window.IW || {};
  IW.lamp = api;
  const $ = id => document.getElementById('lp-' + id);
  if (!$('app')) return;

  const style = getComputedStyle($('view'));
  const palette = {};
  for (const name of ['white', 'black', 'sky', 'night', 'glass', 'metal', 'screen', 'leaf', 'wood', 'wall0', 'wall1', 'wall2', 'floor0', 'floor1', 'floor2', 'fabric0', 'fabric1', 'fabric2']) {
    palette[name] = style.getPropertyValue('--lp-' + name).trim().split(/\s+/).map(Number);
  }
  const color = (a, opacity = 1) => `rgba(${a.join(',')},${opacity})`;
  const shade = (a, factor) => a.map(v => Math.min(255, Math.round(v * factor)));
  const W = 800, H = 520;
  const HALF = 2000, CEILING = 2600, TABLE = 740;
  // 제품별 배광 자료가 없는 경우에 쓰는 예시 각도입니다.
  const ANGLES = {
    wide: 90, narrow: 36, pendant: 60, cove: 120, curtain: 110,
    wall: 90, main: 120, task: 100, mirror: 110, sensor: 90, fan: 120
  };
  const project = ([x, y, z]) => {
    const scale = 0.11 / (1 - 0.45 * z / 4000);
    return [400 + x * scale, 280 + (1200 - y) * scale];
  };

  function context(canvas) {
    const c = canvas.getContext('2d');
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    return c;
  }

  function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function glow(c, x, y, rx, ry, rgb, strength) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color(rgb, strength));
    g.addColorStop(0.45, color(rgb, strength * 0.55));
    g.addColorStop(1, color(rgb, 0));
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  function ellipse(c, x, y, rx, ry, fill) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }

  function paint(canvas, s) {
    const c = context(canvas), p = palette;
    const wall = p['wall' + s.tone], floor = p['floor' + s.tone], fabric = p['fabric' + s.tone];
    const wood = p.wood, white = p.white, black = p.black;
    const room = s.room;
    const flags = conditions(s);
    const mask = surface(canvas.width, canvas.height), light = context(mask);
    const sources = [];
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = color(wall);
    c.fillRect(0, 0, W, H);

    function polygon(points, fill, stroke) {
      c.beginPath();
      points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = 1;
        c.stroke();
      }
    }
    const face = (pts, rgb, edge = true) => polygon(pts.map(project), color(rgb), edge ? color(black, 0.12) : null);
    function line(a, b, rgb, width = 1, alpha = 1) {
      c.beginPath();
      c.moveTo(...project(a));
      c.lineTo(...project(b));
      c.strokeStyle = color(rgb, alpha);
      c.lineWidth = width;
      c.stroke();
    }
    function panel(x1, x2, y1, y2, z, rgb) {
      face([[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]], rgb);
    }
    function box(x1, x2, y1, y2, z1, z2, rgb) {
      if (x1 > 0 || x2 < 0) {
        const x = x1 > 0 ? x1 : x2;
        face([[x,y1,z1],[x,y1,z2],[x,y2,z2],[x,y2,z1]], shade(rgb, 0.76));
      }
      if (y2 < 1200 || y1 > 1200) {
        const y = y2 < 1200 ? y2 : y1;
        face([[x1,y,z1],[x2,y,z1],[x2,y,z2],[x1,y,z2]], shade(rgb, y2 < 1200 ? 1.08 : 0.68));
      }
      panel(x1, x2, y1, y2, z2, rgb);
    }
    function rug(x1, x2, z1, z2) {
      face([[x1,2,z1],[x2,2,z1],[x2,2,z2],[x1,2,z2]], shade(fabric, 1.18));
    }
    function shadow(x, z, rx, ry) {
      const [u, v] = project([x, 0, z]);
      glow(c, u, v, rx, ry, black, 0.36);
    }
    function table(x, z, width, depth, height) {
      const a = x - width / 2, b = x + width / 2, d = z - depth / 2, e = z + depth / 2;
      shadow(x, z, width * 0.105, depth * 0.045);
      for (const xx of [a + 55, b - 105]) for (const zz of [d + 40, e - 90]) box(xx, xx + 50, 0, height - 60, zz, zz + 50, shade(wood, 0.7));
      box(a, b, height - 60, height, d, e, wood);
    }
    function chair(x, z) {
      box(x - 215, x + 215, 0, 430, z - 160, z + 160, shade(fabric, 0.8));
      box(x - 235, x + 235, 410, 480, z - 230, z + 230, fabric);
      box(x - 235, x + 235, 480, 870, z + 140, z + 225, fabric);
    }

    // 투시선은 모두 같은 소실점을 향합니다.
    panel(-HALF, HALF, 0, CEILING, 0, wall);
    for (const side of [-1, 1]) {
      const x = side * HALF;
      face([[x,0,0],[x,CEILING,0],[x,CEILING,4000],[x,0,4000]], shade(wall, side < 0 ? 0.93 : 0.86));
    }
    face([[-HALF,CEILING,0],[HALF,CEILING,0],[HALF,CEILING,4000],[-HALF,CEILING,4000]], shade(wall, 1.04));
    face([[-HALF,0,0],[HALF,0,0],[HALF,0,4000],[-HALF,0,4000]], floor);
    for (let x = -1600; x < 2000; x += 400) line([x,0,0],[x,0,4000],black,1,0.10);
    for (let z = 600; z < 4000; z += 700) line([-2000,0,z],[2000,0,z],black,1,0.08);
    panel(-2000, 2000, 0, 70, 0, shade(wall, 0.8));
    const sill = room === 'bath' || room === 'entrance' ? 1550 : 750;
    const windowFace = [[-1995,sill,500],[-1995,2250,500],[-1995,2250,2650],[-1995,sill,2650]];
    face(windowFace, s.day ? p.sky : p.night);
    for (let i = 0; i < 4; i++) line(windowFace[i], windowFace[(i + 1) % 4], white, 5);
    line([-1995,sill,1575],[-1995,2250,1575],white,4);
    if (s.lights.curtain) {
      for (const z of [450, 2670]) {
        face([[-1950,100,z],[-1950,2450,z],[-1950,2450,z+200],[-1950,100,z+200]], shade(wall, 0.83));
      }
    }

    if (room === 'living') {
      rug(-1550, 1500, 1500, 3450);
      shadow(-700, 1300, 170, 40);
      box(-1650, 250, 80, 420, 450, 1550, fabric);
      box(-1650, 250, 420, 930, 420, 770, shade(fabric, 0.92));
      for (const x of [-1650, 40]) box(x, x + 210, 420, 680, 750, 1550, fabric);
      for (const x of [-1420, -700]) box(x, x + 690, 420, 530, 790, 1490, shade(fabric, 1.1));
      box(-1280, -860, 530, 850, 820, 1120, shade(wall, 0.93));
      box(500, 1730, 120, 470, 100, 550, wood);
      panel(460, 1770, 780, 1580, 80, p.screen);
      panel(510, 1720, 830, 1530, 81, shade(p.screen, 1.22));
      table(-300, 2480, 1180, 610, 400);
    } else if (room === 'kitchen') {
      box(-1810, 470, 0, 850, 0, 600, shade(wall, 0.88));
      box(-1850, 500, 850, 910, 0, 650, shade(white, 0.94));
      for (let x = -1250; x < 470; x += 560) line([x,60,602],[x,830,602],black,1,0.28);
      box(-1800, 470, 1500, 2260, 0, 340, wall);
      for (let x = -1240; x < 470; x += 560) line([x,1500,342],[x,2260,342],black,1,0.24);
      face([[-1500,915,160],[-850,915,160],[-850,915,510],[-1500,915,510]], p.metal);
      box(650, 1750, 0, 2200, 0, 660, shade(p.glass, 1.07));
      line([1200,0,662],[1200,2200,662],black,2,0.3);
      line([650,900,662],[1750,900,662],black,2,0.3);
      chair(900, 1580);
      table(900, 2190, 1480, 800, TABLE);
      chair(900, 2840);
    } else if (room === 'bedroom') {
      rug(-1750, 1150, 700, 3300);
      shadow(-450, 1850, 205, 45);
      box(-1480, 550, 0, 1050, 180, 400, wood);
      box(-1450, 520, 100, 420, 400, 2480, wood);
      box(-1430, 500, 420, 610, 400, 2480, shade(wall, 1.03));
      for (const x of [-1280, -380]) box(x, x + 740, 610, 760, 490, 1050, white);
      box(-1440, 510, 600, 700, 1120, 2490, fabric);
      box(760, 1500, 0, 520, 150, 710, wood);
      panel(820, 1440, 230, 470, 712, shade(wood, 1.14));
    } else if (room === 'bath') {
      for (let x = -1500; x < 2000; x += 500) line([x,0,0],[x,2600,0],black,1,0.10);
      for (let y = 500; y < 2600; y += 500) line([-2000,y,0],[2000,y,0],black,1,0.10);
      box(-1580, 100, 180, 820, 0, 610, fabric);
      box(-1630, 150, 820, 900, 0, 680, white);
      panel(-1500, 20, 1100, 2150, 45, p.glass);
      const [u, v] = project([-730,910,340]);
      ellipse(c, u, v, 54, 9, color(shade(white, 0.85)));
      ellipse(c, u, v, 44, 6, color(p.glass));
      box(720, 1430, 0, 430, 200, 1000, white);
      box(720, 1430, 430, 880, 100, 360, white);
      face([[1550,0,200],[1550,2250,200],[1550,2250,2600],[1550,0,2600]], shade(p.glass, 0.94));
    } else if (room === 'entrance') {
      panel(-730, 720, 0, 2220, 25, shade(wood, 0.82));
      panel(-620, 610, 100, 2110, 28, wood);
      line([370,970,32],[540,970,32],p.metal,5);
      box(850, 1910, 220, 2430, 60, 900, wall);
      line([1380,220,902],[1380,2430,902],black,1,0.25);
      rug(-850, 800, 650, 2100);
      box(-1730, -910, 0, 450, 350, 980, wood);
    } else {
      box(680, 1770, 0, 2180, 0, 380, wood);
      for (let y = 200; y < 2100; y += 440) {
        panel(730, 1720, y, y + 380, 385, shade(wood, 0.65));
        for (let i = 0; i < 7; i++) panel(750+i*130, 860+i*130, y, y+240+(i%3)*40, 390, i%2 ? fabric : wall);
      }
      table(-620, 920, 1740, 760, 740);
      box(-1030, -170, 920, 1460, 550, 650, p.screen);
      box(-680, -520, 740, 930, 520, 680, p.metal);
      chair(-620, 1790);
    }

    // 밝기 지도를 따로 만든 뒤 마감 색과 채널별로 곱합니다.
    light.fillStyle = color(shade(white, 0.045));
    light.fillRect(0, 0, W, H);
    light.globalCompositeOperation = 'lighter';
    if (s.day) {
      glow(light, 85, 210, 850, 560, p.sky, 0.85);
      glow(light, 245, 425, 500, 190, white, 0.52);
    }
    function lamp(id, point, target, rx, ry, power, size = 6) {
      if (!active(s, id)) return;
      const g = s.lights[id], rgb = kelvin(g.k), amount = g.pct / 100;
      const [x, y] = project(point), [u, v] = project(target);
      glow(light, u, v, rx, ry, rgb, Math.min(1, power * amount));
      glow(light, x, y, rx * 0.65, ry * 0.7, rgb, Math.min(1, power * amount * 0.6));
      sources.push({id, point, x, y, rgb, amount, size, aim: Math.atan2(v - y, u - x)});
    }
    if (s.lights.main.on) {
      const z = s.lights.fan?.on ? 900 : 2000;
      face([[-390,2580,z-235],[390,2580,z-235],[390,2580,z+235],[-390,2580,z+235]], shade(white, 0.9));
      lamp('main', [0,2570,z], [0,850,1800], 640, 450, 0.96, 34);
    }
    if (s.lights.down.on) {
      for (const [x, z] of downlights(s)) {
        const [u, v] = project([x, 2590, z]);
        ellipse(c, u, v, 9, 3.5, color(p.metal));
        const wide = s.beam === 'wide';
        lamp('down', [x,2580,z], [x,350,z], wide ? 230 : 95, wide ? 245 : 165, wide ? 0.43 : 0.68);
      }
    }
    if (active(s, 'cove')) {
      for (const x of [-1350, 0, 1350]) lamp('cove', [x,2490,80], [x,2240,0], 315, 205, 0.54, 1);
      glow(light, 400, 260, 610, 400, kelvin(s.lights.cove.k), 0.34 * s.lights.cove.pct / 100);
    }
    if (active(s, 'curtain')) {
      for (const z of [650, 1550, 2450]) lamp('curtain', [-1880,2450,z], [-1850,1400,z], 190, 255, 0.46, 1);
    }
    if (active(s, 'task')) {
      for (const x of [-1380, -680, 20]) lamp('task', [x,1490,340], [x,910,470], 125, 95, 0.66, 3);
    }
    if (s.lights.pendant?.on) {
      const h = s.height;
      line([900,CEILING,2190],[900,h+230,2190],p.metal,2);
      face([[820,h+230,2190],[980,h+230,2190],[1170,h,2190],[630,h,2190]], shade(wood, 0.78));
      lamp('pendant', [900,h,2190], [900,TABLE,2190], 200, 165, 0.96, 18);
    }
    if (s.lights.wall?.on) {
      const x = room === 'bedroom' ? 1100 : -1400;
      box(x-95, x+95, 1440, 1730, 40, 140, white);
      lamp('wall', [x,1580,140], [x,1570,80], 180, 245, 0.85, 8);
    }
    if (s.lights.mirror?.on) {
      for (const x of [-1560, 80]) {
        line([x,1150,70],[x,2100,70],white,7);
        lamp('mirror', [x,1600,80], [x,1350,440], 170, 225, 0.82, 4);
      }
    }
    if (s.lights.sensor?.on) lamp('sensor', [1050,220,600], [700,0,1600], 270, 135, 0.92, 4);
    if (s.lights.fan?.on) {
      line([0,2600,2000],[0,2360,2000],p.metal,4);
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + 0.3;
        const blade = (r, w) => [r*Math.cos(a)-w*Math.sin(a),2360,2000+r*Math.sin(a)+w*Math.cos(a)];
        face([blade(60,-60),blade(680,-100),blade(680,100),blade(60,60)], shade(wood, 0.82));
      }
      const [x, y] = project([0,2340,2000]);
      ellipse(c, x, y, 17, 8, color(p.metal));
      lamp('fan', [0,2300,2000], [0,750,2000], 475, 350, 0.85, 13);
    }

    c.globalCompositeOperation = 'multiply';
    c.drawImage(mask, 0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    if (s.day) {
      polygon(windowFace.map(project), color(mix(p.sky, white), 0.68));
    }
    if (flags.shadow) {
      const pts = [[-990,916,130],[-580,916,130],[-290,916,640],[-1320,916,640]];
      polygon(pts.map(project), color(black, 0.52));
      const [x, y] = project([-800,915,330]);
      glow(c, x, y, 74, 19, black, 0.34);
    }
    c.globalCompositeOperation = 'screen';
    for (const {x,y,rgb,amount,size} of sources) {
      glow(c, x, y, 28 + size * 2, 22 + size, rgb, amount * 0.55);
      if (size > 1) ellipse(c, x, y, size, Math.max(2, size * 0.28), color(rgb, amount));
    }
    c.globalCompositeOperation = 'source-over';
    return sources;
  }

  function dimensions(s, sources) {
    const order = ['pendant', 'down', 'cove', 'curtain', 'wall', 'main'];
    const lamp = order.map(id => sources.find(g => g.id === id)).find(Boolean) || sources[0];
    const right = lamp && lamp.x > W / 2;
    const [left, bottom] = project([-HALF, 0, 2000]);
    const roomX = right ? left : W - left, lightX = W - roomX;
    let path = '', labels = '';
    const line = (a, b) => { path += `M${a}L${b}`; };
    function measure(a, b) {
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const dx = 8 * Math.sin(angle), dy = 8 * Math.cos(angle);
      line(a, b);
      for (const [x, y] of [a, b]) line([x - dx, y + dy], [x + dx, y - dy]);
    }
    function label(x, y, text) {
      labels += `<span style='left:${100 * x / W}%;top:${100 * y / H}%'>${text}</span>`;
    }
    measure([left, bottom], [W - left, bottom]);
    label(400, 483, `방 가로 ${HALF * 2}mm`);
    measure([roomX, project([0, CEILING, 2000])[1]], [roomX, bottom]);
    label(roomX, 265, `천장 높이<br>${CEILING}mm`);

    if (lamp) {
      const {id, point: [x, h, z], x: u, y: v, aim} = lamp;
      const floor = project([x, 0, z])[1];
      const heightY = Math.min(340, (v + floor) / 2);
      line([u, v], [lightX, v]);
      line([u, floor], [lightX, floor]);
      measure([lightX, v], [lightX, floor]);
      if (heightY < v) line([lightX, heightY], [lightX, v]);
      label(lightX, heightY, `바닥에서<br>${h}mm`);

      const curtain = id === 'curtain', wallX = right ? 600 : 200;
      const wall = project(curtain ? [-HALF, h, z] : [x, h, 0]);
      measure([u, v], wall);
      line([wallX, 36], [(u + wall[0]) / 2, (v + wall[1]) / 2]);
      label(wallX, 36, curtain ? `왼쪽 벽에서 ${HALF + x}mm` : `뒷벽에서 ${z}mm`);

      const pendant = id === 'pendant';
      if (pendant || id === 'cove' || curtain) {
        const gy = project([x, pendant ? TABLE : CEILING, z])[1];
        const gx = pendant ? 265 : u + 95;
        line([u, v], [gx, v]);
        line([u, gy], [gx, gy]);
        measure([gx, v], [gx, gy]);
        line([W - wallX, 36], [gx, Math.min(v, gy)]);
        label(W - wallX, 36, pendant ? `식탁 위 ${h - TABLE}mm` : `천장에서 ${CEILING - h}mm`);
      }

      const degrees = ANGLES[id === 'down' ? s.beam : id];
      const half = degrees * Math.PI / 360;
      const ray = (a, r) => [u + r * Math.cos(a), v + r * Math.sin(a)];
      for (const a of [aim - half, aim + half]) line([u, v], ray(a, 56));
      path += `M${ray(aim - half, 36)}A36 36 0 0 1 ${ray(aim + half, 36)}`;
      const textY = pendant ? 155 : v > 300 ? v - 110 : v + 113;
      line(ray(aim + (right ? half : -half), 56), [400, textY]);
      label(400, textY, `${GROUPS[id][0]}<br>빛의 각도 ${degrees}°`);
    }
    $('marks').innerHTML = `<svg viewBox='0 0 ${W} ${H}' aria-hidden='true' fill='none'>
      <path d='${path}' stroke='rgb(var(--lp-black))' stroke-width='3' vector-effect='non-scaling-stroke'/>
      <path d='${path}' stroke='rgb(var(--lp-white))' vector-effect='non-scaling-stroke'/>
    </svg>${labels}`;
  }

  function fanShadow(canvas, angle) {
    const c = context(canvas);
    c.save();
    c.translate(400, 448);
    c.scale(1, 0.29);
    c.rotate(angle);
    for (let i = 0; i < 3; i++) {
      glow(c, 100, 0, 108, 30, palette.black, 0.35);
      c.rotate(Math.PI * 2 / 3);
    }
    c.restore();
  }

  const motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let frame = 0;
  function draw(s, animate = true) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    const canvas = $('canvas');
    dimensions(s, paint(canvas, s));
    const moving = conditions(s).fan;
    if (moving && animate && !motion?.matches && typeof requestAnimationFrame === 'function') {
      const still = surface(canvas.width, canvas.height);
      still.getContext('2d').drawImage(canvas, 0, 0);
      const c = context(canvas);
      let start, last = -100;
      function tick(time) {
        if (start === undefined) start = time;
        const elapsed = Math.min(4000, time - start);
        if (time - last >= 50 || elapsed === 4000) {
          c.drawImage(still, 0, 0, W, H);
          fanShadow(canvas, elapsed / 4000 * Math.PI * 2 / 3);
          last = time;
        }
        frame = elapsed < 4000 ? requestAnimationFrame(tick) : 0;
      }
      frame = requestAnimationFrame(tick);
    } else if (moving) fanShadow(canvas, 0);
    if (!$('compare').hidden) {
      $('compare').querySelectorAll('canvas').forEach((item, tone) => {
        paint(item, {...s, tone});
        if (moving) fanShadow(item, 0);
      });
    }
  }

  const KEY = 'iw-lamp';
  let data = fresh(), locked = false, history = [], editing = null;
  const current = () => data.rooms[data.now];
  let last;
  function stored() {
    try {
      const raw = IW.keep.get(KEY);
      return raw == null ? null : typeof raw === 'string' ? raw : JSON.stringify(raw);
    } catch (_) {
      $('storage').textContent = '저장 기록을 읽을 수 없습니다. 이번 변경은 이 화면에서만 유지됩니다.';
    }
  }
  function read(raw) {
    last = raw;
    if (raw === null || raw === undefined) return;
    try {
      const saved = JSON.parse(raw);
      if (!valid(saved)) throw new Error();
      data = saved;
    } catch (_) {
      locked = true;
      $('storage').textContent = '저장 기록의 모양이 맞지 않습니다. 기존 기록을 그대로 두고 예시를 표시합니다. 이번 변경은 저장하지 않습니다.';
    }
  }
  function sync(raw, conflict = false) {
    if (raw === undefined || raw === last) return false;
    $('storage').textContent = conflict || editing
      ? '다른 창의 변경을 반영했습니다. 이 창의 변경은 저장하지 않았습니다.'
      : '다른 창의 변경을 반영했습니다.';
    data = fresh();
    locked = false;
    history = [];
    editing = null;
    read(raw);
    controls();
    render();
    return true;
  }
  const refresh = () => sync(stored());
  // 다른 창의 기록으로 화면을 다시 그렸을 때만 true를 반환합니다.
  function store() {
    try {
      const text = JSON.stringify(data);
      const raw = stored();
      if (sync(raw, true)) return true;
      if (raw === undefined || locked) return;
      if (IW.keep.set(KEY, text) === false) throw new Error();
      const saved = stored();
      if (saved !== text) {
        if (sync(saved, true)) return true;
        throw new Error();
      }
      last = text;
      $('storage').textContent = '';
    } catch (_) {
      $('storage').textContent = '이 기기에 저장하지 못했습니다. 창을 닫기 전에 회로 표를 내려받습니다.';
    }
  }
  function remember(before) {
    if (JSON.stringify(before) === JSON.stringify(data)) {
      $('undo').disabled = !history.length;
      return;
    }
    history.push(before);
    if (history.length > 40) history.shift();
    $('undo').disabled = false;
    return store();
  }
  function finish(next) {
    if (!editing || editing.input === next) return;
    const {before} = editing;
    editing = null;
    return remember(before);
  }
  function change(fn, rebuild = true) {
    if (finish()) return;
    const before = copy(data);
    fn();
    if (remember(before)) return;
    if (rebuild) controls();
    render();
    return true;
  }
  function buttons(node, items) {
    node.replaceChildren();
    for (const [id, label] of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.key = id;
      b.textContent = label;
      node.append(b);
    }
  }
  function pressed(node, value) {
    for (const b of node.children) b.setAttribute('aria-pressed', String(b.dataset.key === value));
  }
  function field(id, prop, label, value, lo, hi, step, unit) {
    const name = `lp-${id}-${prop}`;
    const attr = `min='${lo}' max='${hi}' step='${step}' value='${value}' data-id='${id}' data-prop='${prop}'`;
    const title = `${GROUPS[id][0]} ${label} ${unit}`;
    return `<div class='lp-control'>
      <label for='${name}'>${label} (${unit}) <output id='${name}-out'>${prop === 'k' ? temperature(value) : ''}</output></label>
      <input type='range' id='${name}' ${attr} aria-label='${title}'>
      <input type='number' id='${name}-num' ${attr} inputmode='numeric' aria-label='${title} 숫자 입력'>
    </div>`;
  }
  function group(id, s) {
    const g = s.lights[id];
    let more = '';
    if (id === 'down') {
      more = field(id, 'count', '개수', s.count, 1, 8, 1, '개') + field(id, 'gap', '간격', s.gap, 400, 1200, 100, 'mm') +
        `<label class='fd'>빛이 퍼지는 범위<select id='lp-beam'><option value='wide'>넓게</option><option value='narrow'>좁게</option></select></label>
        <p class='lp-note'>두 줄로 나눠 배치합니다. 한 개만 남는 줄은 가운데에 둡니다.</p>`;
    }
    if (id === 'pendant') more = field(id, 'height', '바닥에서 등 아래까지', s.height, 1000, 2000, 50, 'mm');
    if (id === 'fan') more = `<p class='lp-note'>팬이 도는 상황을 가정합니다. 밝기를 0%로 두면 조명만 꺼집니다. 날개 길이는 그림에서 680mm로 잡은 예시입니다.</p>`;
    return `<div class='lp-group'>
      <label class='lp-check'><input type='checkbox' data-group='${id}' aria-controls='lp-settings-${id}' ${g.on ? 'checked' : ''}>${GROUPS[id][0]}</label>
      <div id='lp-settings-${id}' ${g.on ? '' : 'hidden'}>
        ${field(id, 'pct', '밝기', g.pct, 0, 100, 1, '%')}
        ${field(id, 'k', '색온도', g.k, 2700, 5700, 100, 'K')}
        ${more}
      </div></div>`;
  }
  function controls() {
    const s = current();
    pressed($('rooms'), data.now);
    pressed($('time'), s.day ? 'day' : 'night');
    $('tone').value = String(s.tone);
    $('groups').innerHTML = keys(s.room).map(id => group(id, s)).join('');
    $('beam').value = s.beam;
    $('undo').disabled = !history.length;
    $('input-note').textContent = '';
    $('scene-note').textContent = '요리와 식사는 주방·식탁, TV는 거실, 밤에 화장실 가기는 욕실에 적용합니다. 쉬기와 청소는 지금 공간에 적용합니다.';
  }
  function render(animate = true) {
    const s = current(), rows = circuits(s);
    $('title').textContent = `${ROOMS[s.room][0]}의 ${s.day ? '낮' : '밤'}`;
    const names = lit(s).map(id => GROUPS[id][0]);
    $('description').textContent = `${TONES[s.tone]}. ${names.length ? names.join(', ') + '을 켠 모습입니다.' : '켜진 조명이 없습니다.'}`;
    $('canvas').setAttribute('aria-label', `${summary(s)}. ${$('description').textContent}`);
    $('warnings').replaceChildren(...warn(s).map(text => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    $('summary').textContent = summary(s);
    $('caption').textContent = rows.length ? `켜 둔 조명 ${rows.length}묶음` : '켜 둔 조명이 없습니다.';
    $('rows').replaceChildren();
    for (const row of rows) {
      const tr = document.createElement('tr');
      row.forEach((text, i) => {
        const td = document.createElement('td');
        td.dataset.l = HEAD[i];
        td.textContent = text;
        tr.append(td);
      });
      $('rows').append(tr);
    }
    $('manual').hidden = true;
    $('status').textContent = '';
    draw(s, animate);
  }

  buttons($('rooms'), Object.entries(ROOMS).map(([id, row]) => [id, row[0]]));
  buttons($('time'), [['day', '낮'], ['night', '밤']]);
  buttons($('scenes'), Object.entries(SCENES).map(([id, row]) => [id, row[0]]));
  TONES.forEach((name, i) => {
    $('tone').add(new Option(name, String(i)));
    const fig = document.createElement('figure');
    const canvas = surface(480, 312);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', name + ' 마감 예시');
    const caption = document.createElement('figcaption');
    caption.textContent = name;
    fig.append(canvas, caption);
    $('compare').append(fig);
  });

  $('rooms').addEventListener('click', e => {
    const id = e.target.dataset.key;
    if (id && id !== data.now) change(() => { data.now = id; });
  });
  $('time').addEventListener('click', e => {
    const id = e.target.dataset.key;
    if (id && current().day !== (id === 'day')) change(() => { current().day = id === 'day'; });
  });
  $('tone').addEventListener('change', e => change(() => { current().tone = Number(e.target.value); }, false));
  $('scenes').addEventListener('click', e => {
    const id = e.target.dataset.key;
    if (!id) return;
    if (!change(() => { data = scene(data, id); })) return;
    $('scene-note').textContent = `${ROOMS[data.now][0]}에 ${SCENES[id][0]} 장면을 적용했습니다.`;
  });
  $('dimensions').addEventListener('click', e => {
    const button = e.currentTarget;
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
  });
  $('toggle').addEventListener('click', () => {
    const open = $('compare').hidden;
    $('compare').hidden = !open;
    $('toggle').setAttribute('aria-expanded', String(open));
    $('toggle').textContent = open ? '마감 비교 접기' : '같은 빛으로 마감 세 가지 비교하기';
    if (open) draw(current(), false);
  });
  $('undo').addEventListener('click', () => {
    if (finish() || !history.length) return;
    data = history.pop();
    if (store()) return;
    controls();
    render();
  });

  function setNumber(input) {
    const {id, prop} = input.dataset;
    const s = current();
    const target = prop === 'pct' || prop === 'k' ? s.lights[id] : s;
    const v = input.valueAsNumber;
    const name = `lp-${id}-${prop}`;
    if (!integer(v, Number(input.min), Number(input.max), Number(input.step))) {
      input.value = String(target[prop]);
      $('input-note').textContent = `${input.min}부터 ${input.max}까지 ${input.step} 단위로 입력합니다. 이전 값을 유지했습니다.`;
      return false;
    }
    $('input-note').textContent = '';
    if (target[prop] === v) return false;
    target[prop] = v;
    document.getElementById(name).value = String(v);
    document.getElementById(name + '-num').value = String(v);
    if (prop === 'k') document.getElementById(name + '-out').textContent = temperature(v);
    return true;
  }
  $('groups').addEventListener('input', e => {
    const el = e.target;
    if (el.type !== 'range' || finish(el)) return;
    if (!editing) editing = {input: el, before: copy(data)};
    if (setNumber(el)) {
      $('undo').disabled = false;
      render(false);
    }
  });
  function endRange(e) {
    if (editing?.input === e.target) finish();
  }
  for (const type of ['pointercancel', 'touchcancel', 'blur']) {
    $('groups').addEventListener(type, endRange, true);
  }
  $('groups').addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.group) {
      const id = el.dataset.group;
      change(() => {
        current().lights[id].on = el.checked;
        $('settings-' + id).hidden = !el.checked;
      }, false);
    } else if (el.id === 'lp-beam') {
      change(() => { current().beam = el.value; }, false);
    } else if (el.type === 'number' || el.type === 'range') {
      if (finish(el)) return;
      const before = editing?.before || copy(data);
      editing = null;
      const changed = setNumber(el);
      if (remember(before)) return;
      if (changed || el.type === 'range') render();
    }
  });
  $('copy').addEventListener('click', async () => {
    const text = exportRows(current()).map(row => row.join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      $('manual').hidden = true;
      $('status').textContent = '회로 표를 복사했습니다.';
    } catch (_) {
      $('manual').hidden = false;
      $('text').value = text;
      $('text').focus();
      $('text').select();
      $('status').textContent = '자동으로 복사할 수 없어 내용을 선택했습니다. 기기의 복사 기능을 사용합니다.';
    }
  });
  $('save').addEventListener('click', () => {
    try {
      const result = IW.save(`조명_회로표_${ROOMS[data.now][0]}.csv`, csv(current()), 'text/csv;charset=utf-8');
      if (result === false) throw new Error();
      $('status').textContent = 'CSV 파일 내려받기를 요청했습니다.';
    } catch (_) {
      $('status').textContent = '파일을 내려받지 못했습니다. 표 복사나 인쇄를 이용합니다.';
    }
  });
  $('print').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', () => draw(current(), false));
  if (motion) {
    const stopMotion = () => draw(current(), false);
    if (motion.addEventListener) motion.addEventListener('change', stopMotion);
    else if (motion.addListener) motion.addListener(stopMotion);
  }
  read(stored());
  window.addEventListener('storage', e => {
    if (e.key === KEY || e.key === null) refresh();
  });
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  $('app').hidden = false;
  $('result').hidden = false;
  document.getElementById('tool').classList.add('lp-ready');
  controls();
  render();
})();
