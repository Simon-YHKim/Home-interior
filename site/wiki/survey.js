(() => {
  'use strict';

  const STEPS = [
    'who', 'family', 'home', 'place', 'sick', 'fixed',
    'money', 'value', 'visit', 'pick', 'way'
  ];
  const CORE = ['when', 'site', 'lead', 'fix'];
  const grades = ['must', 'good', 'skip'];
  const answers = ['self', 'turn', 'unsure'];
  const singles = ['stay', 'size', 'expand', 'budget', 'way', 'floor', 'type', 'ladder'];
  const multiples = ['has', 'spot', 'value', 'sick'];
  const oldFields = [
    'way', 'stay', 'size', 'expand', 'has', 'spot',
    'value', 'people', 'built', 'budget', 'last'
  ];
  const secondFields = [...oldFields, 'family', 'pick', 'start', 'move'];
  const choices = {
    type: ['apt', 'mixed', 'villa', 'officetel', 'house'],
    plan: ['flat', 'tower', 'mix', 'unsure'],
    size: ['10', '20', '30', '40', '50'],
    floor: ['low', 'mid', 'high'],
    spot: ['top', 'piloti', 'end'],
    expand: ['yes', 'no', 'plan'],
    ladder: ['yes', 'no', 'check'],
    sick: ['mold', 'dew', 'leak', 'rust', 'crack', 'draft', 'power', 'noise', 'none'],
    fixed: ['all', 'part', 'none', 'unsure'],
    value: ['store', 'move', 'warm', 'quiet', 'clean', 'look', 'cost'],
    way: ['turn', 'self']
  };
  const reasons = {
    turn: [
      '이사일이 빠듯함',
      '현장 방문 어려움',
      '날짜를 맞출 사람 필요',
      '하자 보수를 챙기기 어려움'
    ],
    self: [
      '이사일까지 여유 있음',
      '현장에 갈 수 있음',
      '작업 날짜 직접 조율',
      '하자 보수 직접 연락'
    ]
  };

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const integer = v => Number.isSafeInteger(v) && v >= 0;
  const known = v => v !== null && v !== undefined && v !== '';
  const list = v => Array.isArray(v) ? v : [v];
  const exact = (o, keys) => object(o) && Object.keys(o).length === keys.length &&
    keys.every(k => own(o, k));
  const unique = (values, accept) => Array.isArray(values) &&
    new Set(values).size === values.length && Array.from(values).every(accept);
  const validSum = sum => exact(sum, grades) && grades.every(k => integer(sum[k]));
  const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !v.startsWith('0000') && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;

  function empty() {
    return {
      mbti: '',
      people: null,
      family: [],
      has: [],
      stay: '',
      type: '',
      plan: '',
      area: null,
      size: '',
      built: null,
      date: '',
      floor: '',
      spot: [],
      expand: '',
      ladder: '',
      sick: [],
      fixed: '',
      last: {},
      budget: null,
      spare: null,
      money: {},
      value: [],
      visit: {},
      start: '',
      move: '',
      way: '',
      pick: {},
      kind: {}
    };
  }

  const fields = Object.keys(empty());

  function bucket(area) {
    if (!integer(area) || area < 1 || area > 300) return '';
    return String(Math.max(10, Math.min(50, Math.floor(area / 10) * 10)));
  }

  function answered(a, step) {
    switch (step) {
      case 'who':
        return a.mbti !== '';
      case 'family':
        return a.people !== null || a.family.length > 0 || a.has.length > 0 || a.stay !== '';
      case 'home':
        return a.type !== '' || a.plan !== '' || a.area !== null ||
          a.size !== '' || a.built !== null || a.date !== '';
      case 'place':
        return a.floor !== '' || a.spot.length > 0 || a.expand !== '' || a.ladder !== '';
      case 'sick':
        return a.sick.length > 0;
      case 'fixed':
        return a.fixed !== '' || Object.keys(a.last).length > 0;
      case 'money':
        return a.budget !== null || a.spare !== null || Object.keys(a.money).length > 0;
      case 'value':
        return a.value.length > 0;
      case 'visit':
        return Object.keys(a.visit).length > 0 || a.start !== '' || a.move !== '';
      case 'pick':
        return Object.keys(a.pick).length > 0 || Object.keys(a.kind).length > 0;
      case 'way':
        return a.way !== '';
      default:
        return false;
    }
  }

  function upgrade(saved, ask) {
    if (!object(saved) || !validSum(saved.sum)) return null;
    if (saved.v === 3) {
      if (!exact(saved, ['v', 'a', 'sum', 'on', 'seen']) ||
          !exact(saved.a, fields) || !Array.isArray(saved.on) ||
          !Array.isArray(saved.seen)) return null;
      return structuredClone(saved);
    }
    if (saved.v !== 1 && saved.v !== 2) return null;
    const keys = saved.v === 1 ? oldFields : secondFields;
    if (!exact(saved, ['v', 'a', 'sum']) || !exact(saved.a, keys)) return null;

    const old = saved.a;
    if (!Array.isArray(old.has) || !Array.isArray(old.spot) ||
        !Array.isArray(old.value) || !object(old.last)) return null;
    if (saved.v === 2 && (!Array.isArray(old.family) || !object(old.pick))) return null;

    const a = {...empty(), ...structuredClone(old)};
    if (a.spot.includes('low')) {
      a.floor = 'low';
      a.spot = a.spot.filter(v => v !== 'low');
    }

    const history = Object.values(a.last);
    if (history.some(v => v === null || Number.isSafeInteger(v))) {
      a.fixed = 'part';
    } else if (history.length && history.every(v => v === false)) {
      a.fixed = 'none';
    }

    if (object(ask) && ask.v === 1 && object(ask.a)) {
      for (const k of CORE) {
        if (own(ask.a, k) && answers.includes(ask.a[k])) a.visit[k] = ask.a[k];
      }
    }

    return {
      v: 3,
      a,
      sum: {...saved.sum},
      on: [],
      seen: STEPS.filter(step => answered(a, step))
    };
  }

  function valid(saved, data, year) {
    if (!exact(saved, ['v', 'a', 'sum', 'on', 'seen']) ||
        saved.v !== 3 || !validSum(saved.sum) || !exact(saved.a, fields)) return false;

    const a = saved.a;
    const works = new Map(data.works.map(w => [w.k, w]));
    const validYear = n => integer(n) && n > 0 && n <= year;
    const option = (k, v) => typeof v === 'string' && (v === '' ||
      (own(choices, k) ? choices[k].includes(v) : own(data.options[k], v)));
    const group = k => unique(a[k], v => v !== '' && option(k, v));

    if (!unique(saved.on, k => typeof k === 'string' && works.has(k)) ||
        !unique(saved.seen, k => STEPS.includes(k))) return false;

    if (typeof a.mbti !== 'string' || (a.mbti !== '' &&
        (a.mbti === '----' || !/^[EI-][SN-][TF-][JP-]$/.test(a.mbti)))) return false;

    if (!['stay', 'type', 'plan', 'size', 'floor', 'expand', 'ladder', 'fixed', 'way']
      .every(k => option(k, a[k]))) return false;
    if (!multiples.every(group)) return false;
    if (a.plan !== '' && !['apt', 'mixed'].includes(a.type)) return false;
    if (a.sick.includes('none') && a.sick.length !== 1) return false;

    if (a.people !== null && (!integer(a.people) || a.people < 1)) return false;
    if (!Array.isArray(a.family) || a.family.length > 8 ||
        (a.family.length > 0 && a.people !== a.family.length)) return false;
    const ids = new Set();
    for (const p of a.family) {
      if (!exact(p, ['id', 'sex', 'age', 'h', 'main']) ||
          !(integer(p.id) || (typeof p.id === 'string' && p.id.trim().length > 0)) ||
          ids.has(String(p.id)) || !option('sex', p.sex) || !option('age', p.age) ||
          (p.h !== null && (!integer(p.h) || p.h < 50 || p.h > 220)) ||
          typeof p.main !== 'boolean') return false;
      ids.add(String(p.id));
    }

    if (a.area !== null && (!integer(a.area) || a.area < 1 ||
        a.area > 300 || a.size !== bucket(a.area))) return false;
    if (a.built !== null && !validYear(a.built)) return false;
    if (typeof a.date !== 'string') return false;
    if (a.date !== '') {
      if (!/^(0[1-9]|1[0-2])(-\d{2})?$/.test(a.date)) return false;
      // 준공 연도를 모르면 윤년의 2월 29일도 허용한다.
      const y = String(a.built ?? 2000).padStart(4, '0');
      if (a.date.length === 5 && !date(`${y}-${a.date}`)) return false;
    }

    if (!object(a.last) || !Object.entries(a.last).every(([k, v]) =>
      own(data.last, k) && (v === false || v === null ||
        (validYear(v) && (a.built === null || v >= a.built))))) return false;

    if (![a.budget, a.spare].every(v => v === null || integer(v))) return false;
    if (!object(a.money) || !Object.entries(a.money).every(([k, v]) =>
      own(data.money, k) && integer(v))) return false;

    if (!object(a.visit) || !Object.entries(a.visit).every(([k, v]) =>
      CORE.includes(k) && answers.includes(v))) return false;
    if (![a.start, a.move].every(v => v === '' || date(v))) return false;

    if (!object(a.pick) || !Object.entries(a.pick).every(([k, v]) =>
      works.has(k) && typeof v === 'boolean')) return false;
    if (!object(a.kind) || !Object.entries(a.kind).every(([k, v]) => {
      const w = works.get(k);
      return w && typeof v === 'string' && Array.isArray(w.kinds) && w.kinds.includes(v);
    })) return false;

    return true;
  }

  function grade(a, works, year) {
    const missing = new Set();
    const sum = {must: 0, good: 0, skip: 0};
    const last = a.last || {};
    const built = known(a.built) ? Number(a.built) : null;

    function test(key, want) {
      const [kind, part] = key.split('.');
      const field = part ? 'last.' + part : key;
      const unknown = (...keys) => ({ok: false, fields: keys});
      const fixed = ok => ({ok, fields: []});
      const previous = part && own(last, part) ? last[part] : null;
      const repaired = integer(previous) && previous > 0;

      if (kind === 'done') {
        if (!repaired && previous !== false) return unknown(field);
        return fixed(repaired === want);
      }

      if (kind === 'age' || kind === 'old') {
        const start = kind === 'old' && repaired ? previous : built;
        const fallback = kind === 'old' && !repaired && previous !== false;
        if (start === null || !Number.isInteger(start) || start > year) {
          return fallback ? unknown('built', field) : unknown('built');
        }
        const age = year - start;
        const [min, max] = want;
        const ok = (min === null || age >= min) && (max === null || age <= max);
        // 수리 연도를 모르면 준공 연도로 판정하되 결과가 달라질 여지를 남긴다.
        if (fallback && (min === null || age >= min) &&
            (!ok || (min !== null && min > 0))) return {ok, fields: [field]};
        return fixed(ok);
      }

      if (multiples.includes(key)) {
        const values = a[key];
        if (!Array.isArray(values) || !values.length) return unknown(key);
        return fixed(values.some(v => list(want).includes(v)));
      }
      if (!singles.includes(key)) return fixed(false);
      if (!known(a[key])) return unknown(key);
      return fixed(list(want).some(v => String(v) === String(a[key])));
    }

    const rows = (Array.isArray(works) ? works : works.works).map(w => {
      let result = w.base;
      let why = w.why;
      let hit = false;
      const pending = [];

      for (const rule of w.rules || []) {
        const tests = Object.entries(rule.if).map(([k, v]) => test(k, v));
        if (tests.some(t => !t.ok && !t.fields.length)) continue;
        const fields = tests.flatMap(t => t.fields);
        if (fields.length) pending.push({to: rule.to, fields});
        if (tests.every(t => t.ok)) {
          result = rule.to;
          why = rule.why;
          hit = true;
          fields.forEach(k => missing.add(k));
          break;
        }
      }

      for (const p of pending) {
        if (p.to !== result) p.fields.forEach(k => missing.add(k));
      }
      sum[result]++;
      return {...w, grade: result, why, hit, changed: result !== w.base};
    });

    return {rows, sum, missing: [...missing]};
  }

  const recommended = row => row.grade === 'must' || (row.grade === 'good' && row.hit === true);
  const picked = (a, row) => own(a.pick, row.k) ? a.pick[row.k] : recommended(row);
  const chosen = (a, rows) => rows.filter(row => picked(a, row)).map(row => row.k);

  function move(a, row, on) {
    const pick = {...a.pick};
    if (on === recommended(row)) {
      delete pick[row.k];
    } else {
      pick[row.k] = on;
    }
    return {...a, pick};
  }

  function way(a, rows) {
    const heavy = rows.filter(row => row.heavy && picked(a, row)).map(row => row.k);
    const check = CORE.filter(k => !['turn', 'self'].includes(a.visit[k]));
    let result = '';
    if (CORE.some(k => a.visit[k] === 'turn')) {
      result = 'turn';
    } else if (check.length < (heavy.length ? 1 : 2)) {
      result = 'self';
    }

    const why = [];
    if (result) {
      CORE.forEach((k, i) => {
        if (a.visit[k] === result) why.push({k, t: reasons[result][i]});
      });
    }

    const care = [];
    if (a.sick.some(v => ['leak', 'rust', 'noise'].includes(v))) {
      care.push({k: 'leak', t: '누수·배관 점검 필요'});
    }
    if (a.sick.some(v => ['mold', 'dew', 'draft'].includes(v))) {
      care.push({k: 'mold', t: '결로·단열 점검 필요'});
    }
    if (a.sick.includes('power')) care.push({k: 'power', t: '전기 점검 필요'});
    if (a.sick.includes('crack')) care.push({k: 'crack', t: '균열 점검 필요'});
    if (a.budget !== null && a.spare !== null && a.spare < a.budget / 10) {
      care.push({k: 'spare', t: '예비비 여유 낮음'});
    }
    if (a.ladder === 'no') care.push({k: 'ladder', t: '사다리차 없이 자재 운반'});
    if (heavy.length) care.push({k: 'heavy', t: `바탕부터 고치는 공사 ${heavy.length}개`});

    return {way: result, why, care, check, heavy};
  }

  function money(a) {
    const total = a.budget;
    const spare = a.spare;
    const entries = Object.entries(a.money);
    const used = entries.reduce((sum, [, v]) => sum + v, 0);
    const basis = total ?? used;
    const items = entries.map(([k, v]) => ({
      k,
      v,
      pct: basis > 0 ? Math.round(v / basis * 100) : 0
    }));
    return {
      total,
      spare,
      used,
      left: total === null ? null : total - used,
      over: total !== null && used > total,
      items
    };
  }

  function won(n) {
    if (!integer(n)) return '';
    const hundredMillion = Math.floor(n / 10000);
    const rest = n % 10000;
    const small = `${rest.toLocaleString('ko-KR')}만 원`;
    if (!hundredMillion) return small;
    const big = `${hundredMillion.toLocaleString('ko-KR')}억`;
    return rest ? `${big} ${small}` : `${big} 원`;
  }

  function line(a, count = null) {
    const parts = [];
    if (a.way === 'turn') parts.push('턴키');
    if (a.way === 'self') parts.push('셀프·반셀프');
    if (a.area !== null) {
      parts.push(`${a.area}평`);
    } else if (a.size) {
      parts.push(a.size === '50' ? '50평대 이상' : `${a.size}평대`);
    }
    if (a.budget !== null) parts.push(`예산 ${won(a.budget)}`);
    if (count !== null) parts.push(`선택 공사 ${count}개`);
    return parts;
  }

  const survey = {
    STEPS, CORE, empty, upgrade, valid, grade, picked, chosen,
    move, bucket, way, money, line, won, answered
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = survey;
  } else {
    window.IW ??= {};
    window.IW.survey = survey;
  }
})();
