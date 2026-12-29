(function () {
  'use strict';
  const K = window.KANJI;
  const S = window.SOUND;
  const N = K.N;
  const $ = (id) => document.getElementById(id);
  const INK = '#1b1815';
  const RED = '#b8321f';

  /* ---- 調整する数字はここに集める ---- */
  const ROUND = 60; // 秒
  const KG_PER_STROKE = 10; // 線1画の重さ
  const TYPES = {
    uma: { strokes: 10 },
    hitsuji: { strokes: 6, size: 1.0, line: 7.6 },
    you: { strokes: 9, size: 1.0, line: 6.4, decoy: true },
    han: { strokes: 5, size: 1.0, line: 7.6, decoy: true },
    yen: { strokes: 5, size: 1.0, line: 7.6, decoy: true },
    yamaguchi: { strokes: 6, size: 0.74, line: 6.8, enemy: true },
    kameda: { strokes: 16, size: 0.92, line: 4.1, enemy: true },
  };
  // p は [羊, 山口, 亀田] の出やすさ
  const PHASES = [
    { until: 20, max: 5, every: 0.7, form: 1.4, free: 20, swap: 0.0, p: [0.55, 0.45, 0] },
    { until: 45, max: 8, every: 0.42, form: 1.15, free: 28, swap: 0.22, p: [0.42, 0.34, 0.24] },
    { until: 99, max: 11, every: 0.2, form: 0.95, free: 34, swap: 0.3, p: [0.38, 0.34, 0.28] },
  ];
  const WAIT_FIRST = 7; // だれにも追いつかれない羊が、線にほどけるまでの秒数（序盤）
  const WAIT_LAST = 5; // 同（終盤）
  const HUNT_FIRST = 95; // 山口と亀田が羊を追う速さ（序盤）
  const HUNT_LAST = 215; // 同（終盤）
  const STROLL = 20; // 羊がゆっくり歩く速さ
  const ZOOM = 0.6; // 取った羊が手前に飛んでくる秒数
  const SAFE = 0.8; // 羊ができてから、取り込まれるようになるまでの秒数
  const DECOY_FROM = 9; // 偽物（洋・半・￥）が出始める秒数
  const DECOY_RATE = 0.16; // 字ができるとき、偽物になる割合
  const DECOY_MAX = 2; // 同時に出る偽物の数
  const DECOY_STAY = 2; // さわられない偽物が、自分から壊れるまでの秒数
  const ALERT = 1.15; // 赤い警告の秒数
  const BLINKS = 3; // その間に点滅する回数。光過敏を避けるため、1秒に3回未満を守る
  const SEA = 8; // 「洋」で海になっている秒数
  const SEA_KAMEDA = 2.4; // 海での亀田の速さ（倍）
  const MONEY = 5; // 「￥」でお金がふる秒数
  const RICH = 5; // 「￥」でふえる山口の数
  const RICH_LOAD = 2; // その山口の引っぱりにくさ（倍）
  const MAX_EATEN = 2; // 羊をこの数だけ吸うと最大になり、顔に変わる
  const FACE_EASY = 25; // この秒数を過ぎたら、1頭吸うだけで顔に変わる（うまい人の画面にも出るように）
  const FREE_LINE = 6.4; // 字になっていない線の太さ
  const SAY_EVERY = 0.8; // 顔が「靴欲しい」と言う間隔（秒）
  const SAY_SPEED = 230; // その文字が飛ぶ速さ
  const SAY_SIZE = 42; // その文字の高さ
  const TAP_MOVE = 12; // 指がこれ以上動いたら、敵へのタップとみなさない
  const TAP_TIME = 0.35; // これ以上さわり続けたら、敵へのタップとみなさない（羊は、この時点でつかまる）
  const SPLIT = { yamaguchi: 2, kameda: 3 }; // さわると、山口がこの数にふえる
  const ENEMY_MAX = 20; // 割れてふえる上限
  const POINT_SHEEP = 10; // 羊1頭
  const POINT_KG = [500, 5]; // 500kgごとに5点
  const POINT_LOST = -5; // まちがえて追い払った羊1頭
  const BASE_AREA = 390 * 780; // ゲームの中の広さ。どの画面でもこの広さに縮めて遊ぶので、混み具合がそろう
  let EDGE = 24; // 画面端の「戻る」操作とぶつからないための余白

  /* ---- 状態 ---- */
  const cv = $('cv');
  let g2 = cv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let zoom = 1; // ゲームの中の1が、画面の何pxか
  const uma = { x: 0, y: 0, size: 100 }; // 題名の「馬」の置き場所
  let W = 0, H = 0, unit = 90, top = 80, bottom = 60;
  let state = 'title'; // title / play / freeze / result
  let clock = 0; // 演出用の時計
  let time = 0; // 遊んだ秒数
  let worms = []; // 字に入っていない線
  let glyphs = []; // 字になりかけ、または完成した字
  let marks = []; // 朱印や「60kg」の表示
  let mating = false; // 線が引き合ってよいとき
  let spawnIn = 0, tearIn = 0, dryFor = 0, shake = 0, freezeFor = 0;
  let score;
  let alert = null; // { type, age }
  let sea = 0, seaMix = 0; // 残り秒数と、画面の染まり具合
  let money = 0, coins = [];
  let richQueue = []; // これから落ちてくる山口（残り秒数）
  let forced = []; // 次に必ずできる字
  let ink = INK;
  let words = []; // 顔の口から飛んでいく「靴欲しい」
  const drags = new Map();

  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isGiant = (g) => g.eaten >= (time >= FACE_EASY ? 1 : MAX_EATEN);
  const phase = () => PHASES.find((p) => time < p.until);

  function resize() {
    const stage = $('stage');
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const oldW = W, oldH = H;
    zoom = Math.sqrt((w * h) / BASE_AREA);
    W = w / zoom; H = h / zoom;
    // 大きな画面でも重くならないよう、描く点の数に上限をつける
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5e6 / (w * h)));
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    g2.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    // 文字やボタン。小さい画面でも読める大きさを残す
    const ui = clamp(zoom, 0.88, 2.4);
    document.documentElement.style.fontSize = `${16 * ui}px`;
    stage.classList.toggle('wide', w > h * 1.2);
    stage.style.backgroundSize = `${320 * Math.max(1, zoom)}px`;
    const safe = getComputedStyle($('safe'));
    const inset = (side) => parseFloat(safe[`padding${side}`]) || 0;
    top = (64 * ui + inset('Top')) / zoom + 14;
    bottom = Math.min(60, H * 0.09) + inset('Bottom') / zoom;
    EDGE = 24 + Math.max(inset('Left'), inset('Right')) / zoom;
    unit = clamp(Math.min(W * 0.235, (H - top - bottom) * 0.3), 60, 100);
    fitUma();
    for (const g of glyphs) {
      if (g.type === 'uma') { placeUma(g); continue; }
      if (oldW) move(g, g.x * (W / oldW - 1), g.y * (H / oldH - 1));
      if (g.mode !== 'fly') keepIn(g);
    }
    if (oldW) for (const w of worms) shift(w, w.pts[0][0] * (W / oldW - 1), w.pts[0][1] * (H / oldH - 1));
  }
  // 画面の形が変わったとき（スマホを横にしたとき等）、線を形のまま動かす
  function shift(w, dx, dy) { for (const p of w.pts) { p[0] += dx; p[1] += dy; } }
  function move(g, dx, dy) { g.x += dx; g.y += dy; for (const w of g.list) shift(w, dx, dy); }

  // 「馬」を、題名と説明にかからない広さいっぱいに置く
  function fitUma() {
    const title = $('title');
    const hidden = title.hidden;
    title.hidden = false;
    const box = $('stage').getBoundingClientRect();
    const head = title.querySelector('h1').getBoundingClientRect();
    const how = title.querySelector('.how').getBoundingClientRect();
    title.hidden = hidden;
    const wide = $('stage').classList.contains('wide');
    const x0 = EDGE, x1 = wide ? (how.left - box.left) / zoom : W - EDGE;
    const y0 = wide ? H * 0.08 : (head.bottom - box.top) / zoom + 12;
    const y1 = wide ? H * 0.92 : (how.top - box.top) / zoom - 12;
    uma.x = (x0 + x1) / 2;
    uma.y = (y0 + y1) / 2;
    uma.size = Math.min((x1 - x0) * 0.85, (y1 - y0) * 0.86, 330);
  }

  // 和紙：細かいむらと繊維を1回だけ描いて背景にする
  function paintPaper() {
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    const x = c.getContext('2d');
    x.fillStyle = '#f1eadb';
    x.fillRect(0, 0, 320, 320);
    for (let i = 0; i < 1500; i++) {
      x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.28)' : 'rgba(120,95,55,.06)';
      x.fillRect(Math.random() * 320, Math.random() * 320, 1.5, 1.5);
    }
    x.lineWidth = 0.7;
    for (let i = 0; i < 46; i++) {
      const a = 20 + Math.random() * 280, b = 20 + Math.random() * 280;
      x.strokeStyle = Math.random() < 0.6 ? 'rgba(255,255,255,.55)' : 'rgba(130,105,65,.16)';
      x.beginPath();
      x.moveTo(a, b);
      x.quadraticCurveTo(a + rnd(-14, 14), b + rnd(-14, 14), a + rnd(-20, 20), b + rnd(-20, 20));
      x.stroke();
    }
    $('stage').style.backgroundImage = `url(${c.toDataURL()})`;
  }

  /* ---- 筆づかい ---- */
  // 1画の「太さの変わり方」と「かすれ方」を、点ごとの数で持つ。画の向きと長さから決める
  function brush(kind, weight, dryness) {
    const wide = [], dry = [];
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      const press = 0.5 * Math.exp(-((s / 0.11) ** 2)); // 起筆：筆を置いたところが太い
      let v;
      if (kind === 'dot') v = 0.45 + 0.95 * Math.sin(Math.PI * Math.min(1, s * 0.62)); // 点：細く入って、太く止める
      else if (kind === 'sweep') v = 1.08 * (1 - s ** 2.4 * 0.9) + press; // 払い：先が細く抜ける
      else if (kind === 'flare') v = 0.6 + 0.85 * Math.exp(-(((s - 0.76) / 0.2) ** 2)) - 0.45 * s ** 9 + press * 0.3; // 右払い
      else if (kind === 'sketch') v = 1.05 - 0.5 * s ** 3 + press * 0.4; // 絵の線
      else v = 0.8 + press + 0.5 * Math.exp(-(((s - 0.97) / 0.09) ** 2)); // 止め：中ほどが細く、終わりで押さえる
      wide.push(v * weight);
      dry.push(dryness * clamp((s - 0.38) / 0.3, 0, 1) * (kind === 'stop' ? clamp((1 - s) / 0.1, 0, 1) : 1));
    }
    return { wide, dry };
  }
  const FREE = brush('sweep', 1, 0.9);
  const brushes = new Map();
  function brushOf(st, sketch) {
    let b = brushes.get(st);
    if (b) return b;
    let len = 0;
    for (let i = 1; i < N; i++) len += Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]);
    const dx = st[N - 1][0] - st[0][0], dy = st[N - 1][1] - st[0][1];
    const ex = st[N - 1][0] - st[N - 3][0], ey = st[N - 1][1] - st[N - 3][1]; // 終わりぎわの向き
    const dryness = clamp((len - 0.3) / 0.5, 0, 1);
    if (sketch) b = brush('sketch', 1, dryness * 0.6);
    else if (len < 0.27 && dx > 0) b = brush('dot', 1.1, 0);
    else if (ey < -0.02 || (ex < -0.02 && ey > 0)) b = brush('sweep', 1.05, dryness); // はね・左払い
    else if (dx > 0.15 && dy > 0.3 && ex > 0.02 && ey > 0.02) b = brush('flare', 1.1, dryness);
    else if (Math.abs(dx) < 0.05 && len > 0.6) b = brush('sweep', 1.2, dryness); // 縦の長い線は、下へ抜く
    else b = brush('stop', Math.abs(dy) < 0.05 ? 0.9 : 1.12, dryness); // 横は細め、縦は太め
    brushes.set(st, b);
    return b;
  }
  function wield(w, b, flip, f) {
    for (let i = 0; i < N; i++) {
      const at = flip ? N - 1 - i : i;
      w.wide[i] += (b.wide[at] - w.wide[i]) * f;
      w.dry[i] += (b.dry[at] - w.dry[i]) * f;
    }
  }

  /* ---- 線（ミミズ） ---- */
  function makeWorm(x, y, dir, len) {
    const pts = [];
    for (let i = 0; i < N; i++) {
      const d = (len * i) / (N - 1);
      pts.push([x - Math.cos(dir) * d, y - Math.sin(dir) * d]);
    }
    return newWorm(pts, dir, len);
  }
  function newWorm(pts, dir, len) {
    return {
      pts, dir, len, rest: rnd(46, 76), seed: Math.random() * 100,
      line: FREE_LINE, boost: 0, tearing: false, flip: false,
      wide: FREE.wide.slice(), dry: FREE.dry.slice(),
      fresh: 0.5, // ちぎれた直後は、すぐ隣の線とぶつかったことにしない
    };
  }

  function lengthOf(w) {
    let s = 0;
    for (let i = 1; i < N; i++) s += Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1]);
    return s;
  }

  function crawl(w, dt, goal) {
    const h = w.pts[0];
    let turn = Math.sin(clock * 5.6 + w.seed * 7) * 5.2 + Math.sin(clock * 0.9 + w.seed * 3) * 1.8;
    if (goal) {
      const want = Math.atan2(goal[1] - h[1], goal[0] - h[0]);
      turn = goal[3] // 引き合うときは、くねりを残したまま寄る
        ? turn + clamp(angle(want - w.dir) * 3.2, -4, 4)
        : clamp(angle(want - w.dir) * 7, -9, 9) + Math.sin(clock * 11 + w.seed) * 2.5;
    } else {
      const out = h[0] < 26 || h[0] > W - 26 || h[1] < top - 6 || h[1] > H - 34;
      if (out) turn = clamp(angle(Math.atan2(H / 2 - h[1], W / 2 - h[0]) - w.dir) * 5, -6, 6);
    }
    w.dir += turn * dt;
    // ぐっと伸びて、ぐっと縮む。進む速さも合わせて脈打つ
    const pulse = 0.5 + 0.5 * Math.sin(clock * 6.2 + w.seed * 5);
    const busy = state === 'play' ? 1 + (time / ROUND) * 0.9 : 1;
    const speed = goal && !goal[3] ? goal[2] * (0.6 + 0.8 * pulse) : (46 + 78 * pulse) * busy + w.boost;
    w.boost *= Math.exp(-3.2 * dt);
    h[0] += Math.cos(w.dir) * speed * dt;
    h[1] += Math.sin(w.dir) * speed * dt;
    w.len += ((w.tearing ? 150 : w.rest) - w.len) * (1 - Math.exp(-(w.tearing ? 6 : 1.6) * dt));
    const seg = (w.len * (0.82 + 0.3 * pulse)) / (N - 1);
    for (let i = 1; i < N; i++) {
      const a = w.pts[i - 1], b = w.pts[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 0.001;
      b[0] = a[0] + (dx / d) * seg;
      b[1] = a[1] + (dy / d) * seg;
    }
  }
  function angle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // 1本を2本にちぎる
  function tear(w) {
    const at = (a, b, t) => {
      const f = lerp(a, b, t), i = Math.min(N - 2, Math.floor(f)), u = f - i;
      return [lerp(w.pts[i][0], w.pts[i + 1][0], u), lerp(w.pts[i][1], w.pts[i + 1][1], u)];
    };
    const half = (a, b) => Array.from({ length: N }, (_, i) => at(a, b, i / (N - 1)));
    const m = (N - 1) / 2;
    const len = lengthOf(w) / 2;
    const p1 = half(0, m), p2 = half(N - 1, m);
    const other = newWorm(p2, Math.atan2(p2[0][1] - p2[1][1], p2[0][0] - p2[1][0]), len);
    other.boost = 130;
    other.line = w.line;
    other.wide = w.wide.slice();
    other.dry = w.dry.slice();
    w.pts = p1;
    w.len = len;
    w.tearing = false;
    w.fresh = 0.5;
    w.boost = 130;
    S.play('pluck');
    return other;
  }

  function nearestWorm(w) {
    const h = w.pts[0];
    let best = null, bd = 260;
    for (const v of worms) {
      if (v === w || v.fresh > 0) continue;
      const m = v.pts[N >> 1];
      const d = Math.hypot(m[0] - h[0], m[1] - h[1]);
      if (d < bd) { bd = d; best = [m[0], m[1], 0, true]; }
    }
    return best;
  }

  /* ---- 字 ---- */
  // いまの姿：ふだんは字。海の亀田は亀、最大まで育った敵は顔
  function shapeOf(g) {
    if (g.type === 'kameda' && sea > 0) return 'turtle';
    if (TYPES[g.type].enemy && isGiant(g)) return g.type === 'kameda' ? 'faceKameda' : 'faceYamaguchi';
    return g.type;
  }
  const artOf = (g) => K[g.shape || g.type];

  // 姿が変わるとき：線の数を合わせてから、組み変える
  function reshape(g, shape) {
    const becameFace = shape.startsWith('face');
    g.shape = shape;
    const need = K[shape].strokes.length;
    for (let i = 0; g.list.length < need; i++) g.list.push(tear(g.list[i]));
    for (const w of g.list.splice(need)) if (worms.length < 40) { w.fresh = 0.7; w.len = 50; worms.push(w); }
    assign(g);
    g.morph = 1;
    g.pop = 1;
    if (becameFace && state === 'play') { shake = 1; S.play('drum', 60, 0.7); }
  }

  const alphaOf = (g) => (g.alpha === undefined ? 1 : g.alpha);
  function sizeOf(g) {
    const a = artOf(g);
    let s = g.type === 'uma' ? uma.size : unit * (a.size || TYPES[g.type].size);
    if (!a.fixed) s *= g.scale;
    return Math.min(s, (W - EDGE * 2) / a.width);
  }
  const halfW = (g) => (sizeOf(g) * artOf(g).width) / 2;
  const halfH = (g) => sizeOf(g) / 2;
  const kgOf = (g) => (TYPES[g.type].strokes + g.eaten * TYPES.hitsuji.strokes) * KG_PER_STROKE;

  const loadOf = (g) => (1 + 0.3 * g.eaten) * (g.rich ? RICH_LOAD : 1); // 引っぱりにくさ

  function placeUma(g) { g.x = uma.x; g.y = uma.y; }

  function makeGlyph(type, x, y, list) {
    return {
      type, list, x, y, vx: 0,
      mode: 'form', p: 0, form: 1, age: 0, wait: 0,
      scale: 1, grow: 1, eaten: 0, pop: 0, seed: Math.random() * 100, swapAt: 0, into: null, shape: type, morph: 0, face: 1, dir: rnd(0, 6.28),
    };
  }

  // ぶつかっている2本の線を探す。返すのは、ぶつかった場所
  function findCrash() {
    const reach = 9;
    const n = worms.length;
    const from = (Math.random() * n) | 0; // いつも同じ線から調べない
    for (let a = 0; a < n; a++) {
      const u = worms[(a + from) % n];
      if (u.fresh > 0) continue;
      for (let b = a + 1; b < n; b++) {
        const v = worms[(b + from) % n];
        if (v.fresh > 0) continue;
        if (Math.hypot(u.pts[N >> 1][0] - v.pts[N >> 1][0], u.pts[N >> 1][1] - v.pts[N >> 1][1]) > 130) continue;
        for (let i = 0; i < N; i += 2) {
          for (let j = 0; j < N; j += 2) {
            const p = u.pts[i], q = v.pts[j];
            if (Math.abs(p[0] - q[0]) < reach && Math.abs(p[1] - q[1]) < reach) return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          }
        }
      }
    }
    return null;
  }

  // ぶつかった場所を画面内に収める。ほかの字と重なりすぎるなら、そこでは作らない
  function roomAt(type, at, squeeze) {
    const probe = { type, scale: 1 };
    const hw = halfW(probe), hh = halfH(probe);
    const x = clamp(at[0], EDGE + hw, W - EDGE - hw), y = clamp(at[1], top + hh, H - bottom - hh);
    if (squeeze) return { x, y };
    for (const g of glyphs) {
      if (g.mode === 'fly' || g.mode === 'caught') continue;
      const ox = hw + halfW(g) - Math.abs(g.x - x), oy = hh + halfH(g) - Math.abs(g.y - y);
      if (ox > hw * 0.5 && oy > hh * 0.5) return null;
    }
    return { x, y };
  }

  function spawn(type, at, squeeze) {
    const spot = roomAt(type, at || [rnd(0, W), rnd(0, H)], squeeze);
    if (!spot) return false;
    if (worms.length < 4) return false;
    const need = TYPES[type].strokes;
    worms.sort((a, b) =>
      Math.hypot(a.pts[0][0] - spot.x, a.pts[0][1] - spot.y) - Math.hypot(b.pts[0][0] - spot.x, b.pts[0][1] - spot.y));
    // 線を全部は使わない。足りない分は、集まりながらちぎれて増える
    const take = Math.min(need, Math.ceil(worms.length * 0.45));
    const list = worms.splice(0, take);
    if (!list.length) return false;
    for (let i = 0; list.length < need; i++) list.push(tear(list[i % take]));
    const ph = phase();
    const g = makeGlyph(type, spot.x, spot.y, list);
    g.form = ph.form * (type === 'kameda' ? 1.25 : 1);
    if ((type === 'hitsuji' || type === 'yamaguchi') && Math.random() < ph.swap) g.swapAt = 0.72;
    assign(g);
    glyphs.push(g);
    return true;
  }

  // どの線がどの画になるかを決める（向きは近いほう）
  function assign(g) {
    const size = sizeOf(g);
    const left = artOf(g).strokes.map((_, i) => i);
    for (const w of g.list) {
      const mid = w.pts[N >> 1];
      let bi = 0, bd = Infinity;
      left.forEach((si, i) => {
        const t = artOf(g).strokes[si][N >> 1];
        const d = Math.hypot(g.x + t[0] * size - mid[0], g.y + t[1] * size - mid[1]);
        if (d < bd) { bd = d; bi = i; }
      });
      w.slot = left.splice(bi, 1)[0];
      const st = artOf(g).strokes[w.slot];
      const d0 = Math.hypot(g.x + st[0][0] * size - w.pts[0][0], g.y + st[0][1] * size - w.pts[0][1]);
      const d1 = Math.hypot(g.x + st[N - 1][0] * size - w.pts[0][0], g.y + st[N - 1][1] * size - w.pts[0][1]);
      w.flip = d1 < d0;
    }
  }

  function release(g, boost) {
    for (const w of g.list) {
      w.len = clamp(lengthOf(w), 30, 110);
      const m = w.pts[N >> 1];
      w.dir = Math.atan2(m[1] - g.y, m[0] - g.x) + rnd(-0.5, 0.5);
      // 進む向きに頭がくるように並べ替える
      const e = w.pts[N - 1], h = w.pts[0];
      if ((e[0] - h[0]) * Math.cos(w.dir) + (e[1] - h[1]) * Math.sin(w.dir) > 0) w.pts.reverse();
      w.boost = boost * rnd(0.6, 1.2);
      w.tearing = false;
      w.fresh = 0.7;
      if (worms.length < 40) worms.push(w);
    }
    g.list = [];
    g.dead = true;
  }

  function pullToShape(g, dt, k, amp) {
    const size = sizeOf(g) * g.grow * (1 + 0.16 * g.pop);
    const look = artOf(g);
    const st = look.strokes;
    // 絵は進む向きに体を向ける。くるりと回るように見せる
    const goal = look.turns && (g.mode === 'fly' ? g.vx : Math.cos(g.dir)) < 0 ? -1 : 1;
    g.face += (goal - g.face) * (1 - Math.exp(-9 * dt));
    if (look.move) amp *= 0.55;
    const f = 1 - Math.exp(-k * dt);
    const want = look.line ? look.line * (unit / 90) * (g.rich ? 1.3 : 1) : TYPES[g.type].line ? (g.rich ? 1.4 : 1) * TYPES[g.type].line * (1 + 0.42 * Math.min(g.eaten, MAX_EATEN)) * (unit / 90) * Math.max(1, g.grow) : size * 0.066;
    for (const w of g.list) {
      const s = st[w.slot];
      w.line += (want - w.line) * f;
      wield(w, brushOf(s, !!look.line), w.flip, f);
      // 点のような短い線は、同じ揺れ幅だと潰れるので、長さに合わせて弱める
      const span = Math.hypot(s[N - 1][0] - s[0][0], s[N - 1][1] - s[0][1]) * size;
      const sway = amp * clamp(span / 55, 0.12, 1);
      for (let i = 0; i < N; i++) {
        const at = w.flip ? N - 1 - i : i;
        let t = s[at];
        if (look.move) {
          t = [t[0], t[1]];
          look.move(w.slot, at / (N - 1), t, clock + g.seed);
          t[0] *= g.face;
        }
        const a = clock * 5.2 + w.seed * 9 - i * 0.62;
        const tx = g.x + t[0] * size + Math.cos(a) * sway;
        const ty = g.y + t[1] * size + Math.sin(a * 1.13) * sway;
        w.pts[i][0] += (tx - w.pts[i][0]) * f;
        w.pts[i][1] += (ty - w.pts[i][1]) * f;
      }
    }
  }

  function keepIn(g) {
    const hw = halfW(g), hh = halfH(g);
    g.x = clamp(g.x, Math.min(W / 2, EDGE + hw), Math.max(W / 2, W - EDGE - hw));
    g.y = clamp(g.y, top + hh, H - bottom - hh);
  }

  // いちばん近い羊へ向かう。羊がいなければ、うろつく
  function hunt(g, dt) {
    let prey = null, bd = Infinity;
    for (const h of glyphs) {
      if (h.type !== 'hitsuji' || h.mode !== 'done' || h.held) continue;
      const d = Math.hypot(h.x - g.x, h.y - g.y);
      if (d < bd) { bd = d; prey = h; }
    }
    let v = lerp(HUNT_FIRST, HUNT_LAST, clamp(time / ROUND, 0, 1));
    let want;
    if (prey) {
      want = Math.atan2(prey.y - g.y, prey.x - g.x);
    } else {
      v *= 0.6;
      want = g.dir + Math.sin(clock * 0.8 + g.seed) * 1.4;
      if (g.x < EDGE + halfW(g) + 8 || g.x > W - EDGE - halfW(g) - 8 || g.y < top + halfH(g) + 8 || g.y > H - bottom - halfH(g) - 8) {
        want = Math.atan2(H / 2 - g.y, W / 2 - g.x) + Math.sin(g.seed) * 0.7;
      }
    }
    if (g.type === 'kameda') v *= sea > 0 ? SEA_KAMEDA : 0.8; // 亀なので陸では少し遅く、海ではとても速い
    // 尺取り虫のように、ぐっ、ぐっと進む
    v *= 0.35 + 1.3 * Math.max(0, Math.sin(clock * 5 + g.seed)) ** 2;
    g.dir += clamp(angle(want - g.dir) * 4, -5, 5) * (sea > 0 ? 2.2 : 1) * dt;
    g.x += Math.cos(g.dir) * v * dt;
    g.y += Math.sin(g.dir) * v * dt;
    keepIn(g);
    if (!prey || prey.age < SAFE) return;
    const near = Math.abs(prey.x - g.x) < (halfW(g) + halfW(prey)) * 0.8 && Math.abs(prey.y - g.y) < (halfH(g) + halfH(prey)) * 0.8;
    if (near) { prey.mode = 'sucked'; prey.into = g; prey.age = 0; }
  }

  function nearestEnemy(g) {
    let best = null, bd = 340;
    for (const e of glyphs) {
      if (!TYPES[e.type].enemy || e.mode !== 'done' || e.held) continue;
      const d = Math.hypot(e.x - g.x, e.y - g.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function stepGlyph(g, dt) {
    g.age += dt;
    g.pop = Math.max(0, g.pop - dt * 5);
    const wantScale = 1 + Math.min(g.eaten, MAX_EATEN) * 0.5;
    g.scale += (wantScale - g.scale) * (1 - Math.exp(-8 * dt));

    if (g.type === 'uma') {
      pullToShape(g, dt, 12, calm ? 1 : 3.2 + 1.6 * Math.sin(clock * 1.3));
      return;
    }

    if (g.mode === 'form') {
      g.p += dt / g.form;
      if (g.swapAt && g.p > g.swapAt) {
        // 途中で気が変わる：羊と山口は同じ6本なので入れ替われる
        g.swapAt = 0;
        g.type = g.shape = g.type === 'hitsuji' ? 'yamaguchi' : 'hitsuji';
        g.p = 0.5;
        g.x = clamp(g.x, EDGE + halfW(g), W - EDGE - halfW(g));
        assign(g);
      }
      if (g.p < 0.5) {
        const size = sizeOf(g);
        const left = Math.max(0.12, (0.62 - g.p) * g.form);
        for (const w of g.list) {
          const s = artOf(g).strokes[w.slot][w.flip ? N - 1 : 0];
          const tx = g.x + s[0] * size, ty = g.y + s[1] * size;
          const d = Math.hypot(tx - w.pts[0][0], ty - w.pts[0][1]);
          crawl(w, dt, [tx, ty, clamp(d / left, 20, 620)]);
        }
      } else {
        const q = (g.p - 0.5) * 2;
        pullToShape(g, dt, 3 + 15 * q * q, lerp(7, 1.5, q));
      }
      if (g.p >= 1) {
        g.mode = 'done';
        g.pop = 1;
        g.age = 0;
        g.wait = TYPES[g.type].decoy ? DECOY_STAY : lerp(WAIT_FIRST, WAIT_LAST, clamp(time / ROUND, 0, 1));
      }
      return;
    }

    if (g.mode === 'done') {
      const shape = shapeOf(g);
      if (shape !== g.shape) reshape(g, shape);
      g.morph = Math.max(0, g.morph - dt * 1.8);
      let amp = calm ? 0.8 : 1.5;
      if (TYPES[g.type].enemy) {
        if (!g.held) hunt(g, dt);
        amp += 1.4;
      } else if (!g.held) {
        // 羊はのんびり歩く。追われるとふるえながら逃げるが、敵より遅い
        g.dir += Math.sin(clock * 0.7 + g.seed) * 0.9 * dt;
        if (g.x < EDGE + halfW(g) + 6 || g.x > W - EDGE - halfW(g) - 6 || g.y < top + halfH(g) + 6 || g.y > H - bottom - halfH(g) - 6) {
          g.dir += clamp(angle(Math.atan2(H / 2 - g.y, W / 2 - g.x) - g.dir) * 3, -3, 3) * dt;
        }
        const pace = STROLL * (0.5 + Math.abs(Math.sin(clock * 2.6 + g.seed)));
        g.x += Math.cos(g.dir) * pace * dt;
        g.y += Math.sin(g.dir) * pace * dt;
        const e = TYPES[g.type].decoy ? null : nearestEnemy(g);
        const d = e ? Math.hypot(e.x - g.x, e.y - g.y) || 1 : 999;
        if (d < 190) {
          const v = lerp(16, 34, time / ROUND) * (1 - d / 260);
          g.x += ((g.x - e.x) / d) * v * dt;
          g.y += ((g.y - e.y) / d) * v * dt;
          amp += 1.8 * (1 - d / 190);
        }
        keepIn(g);
        // だれにも追いつかれないまま時間がたつと、また線にほどける
        if (g.age > g.wait) {
          if (TYPES[g.type].decoy) { // 偽物は、はじけて壊れる
            marks.push({ kind: 'crash', x: g.x, y: g.y, age: 0, rot: rnd(0, 6), big: true });
            S.play('crack');
            release(g, 420);
          } else release(g, 120);
          return;
        }
      }
      pullToShape(g, dt, lerp(g.held ? 26 : 20, 5, g.morph), amp + g.morph * 5);
      return;
    }

    if (g.mode === 'sucked') {
      const e = g.into;
      if (e.dead || e.mode !== 'done') { g.grow = 1; release(g, 160); return; }
      const f = 1 - Math.exp(-9 * dt);
      g.x += (e.x - g.x) * f;
      g.y += (e.y - g.y) * f;
      g.grow = Math.max(0.1, 1 - g.age / 0.42);
      pullToShape(g, dt, 24, 4);
      if (g.age > 0.42) {
        g.dead = true;
        e.eaten++;
        e.pop = 1;
        S.play('gulp');
      }
      return;
    }

    if (g.mode === 'caught') {
      // こちらに向かって飛んでくる：大きくなるほど速く、うすくなる
      const t = Math.min(1, g.age / ZOOM);
      g.grow = 1 + 7 * t * t;
      g.alpha = 1 - t ** 1.8;
      g.x += (W / 2 - g.x) * (1 - Math.exp(-1.6 * dt));
      g.y += (H / 2 - g.y) * (1 - Math.exp(-1.6 * dt));
      pullToShape(g, dt, 60, 0);
      if (t >= 1) g.dead = true;
      return;
    }

    if (g.mode === 'drop') { // お金といっしょに落ちてくる山口
      g.vx += 900 * dt;
      g.y = Math.min(g.land, g.y + g.vx * dt);
      pullToShape(g, dt, 16, 3);
      if (g.y >= g.land) { g.mode = 'done'; g.vx = 0; g.pop = 1; g.age = 0; }
      return;
    }

    if (g.mode === 'fly') {
      g.vx *= 1 + 1.6 * dt;
      g.x += g.vx * dt;
      pullToShape(g, dt, 13, 6); // 遅れてついてくるので、びよんと伸びる
      if (g.x < -halfW(g) - 160 || g.x > W + halfW(g) + 160) g.dead = true;
    }
  }

  // 顔は「靴欲しい」と言い続ける。文字は口から出て、まっすぐ画面の外へ飛んでいく
  function speak(g, dt) {
    if (!g.shape.startsWith('face') || (g.mode !== 'done' && g.mode !== 'fly')) return;
    g.say = (g.say === undefined ? 0.25 : g.say) - dt;
    if (g.say > 0) return;
    g.say += SAY_EVERY;
    // 左右交互に、ななめの角度を変えながら
    g.side = -(g.side || (g.x < W / 2 ? -1 : 1));
    const a = rnd(-0.95, 0.95);
    words.push({ x: g.x, y: g.y + K.MOUTH * sizeOf(g), vx: Math.cos(a) * g.side * SAY_SPEED, vy: Math.sin(a) * SAY_SPEED, age: 0 });
  }
  function stepWords(dt) {
    for (const s of words) { s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    const hw = (SAY_SIZE * K.kutsu.width) / 2 + 6, hh = SAY_SIZE / 2 + 6;
    words = words.filter((s) => s.x > -hw && s.x < W + hw && s.y > -hh && s.y < H + hh);
  }

  // 重なった字どうしを、ゆっくり押し離す
  function separate(dt) {
    const f = 1 - Math.exp(-5 * dt);
    for (let i = 0; i < glyphs.length; i++) {
      for (let j = i + 1; j < glyphs.length; j++) {
        const a = glyphs[i], b = glyphs[j];
        if (a.mode !== 'done' || b.mode !== 'done' || a.held || b.held) continue;
        if (!TYPES[a.type].enemy || !TYPES[b.type].enemy) continue; // 羊と敵は、ぶつかってよい
        const ox = halfW(a) + halfW(b) + 6 - Math.abs(a.x - b.x);
        const oy = halfH(a) + halfH(b) + 6 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        const key = ox < oy ? 'x' : 'y';
        const push = (Math.min(ox, oy) / 2) * f * (a[key] < b[key] ? 1 : -1);
        a[key] -= push;
        b[key] += push;
      }
    }
  }

  /* ---- 出す順番と量 ---- */
  function direct(dt) {
    const ph = phase();
    const live = glyphs.filter((g) => g.mode === 'form' || g.mode === 'done');
    const sheep = live.some((g) => g.type === 'hitsuji');
    dryFor = sheep ? 0 : dryFor + dt;

    spawnIn -= dt;
    const starving = dryFor > 1.2; // 敵で画面が埋まっても、羊だけは必ずまた出てくる
    mating = spawnIn <= 0 && (live.length < ph.max || (starving && live.length < 18) || forced.length > 0);
    if (mating) {
      const at = findCrash();
      if (at) {
        const r = Math.random();
        const fakes = live.filter((g) => TYPES[g.type].decoy).length;
        const fake = time > DECOY_FROM && fakes < DECOY_MAX && Math.random() < DECOY_RATE;
        const type = forced.length ? forced[0] : starving ? 'hitsuji' : fake ? ['you', 'han', 'yen'][(Math.random() * 3) | 0] : r < ph.p[0] ? 'hitsuji' : r < ph.p[0] + ph.p[1] ? 'yamaguchi' : 'kameda';
        if (spawn(type, at, starving || forced.length > 0)) {
          if (forced.length) forced.shift();
          spawnIn = ph.every * rnd(0.75, 1.25);
          marks.push({ kind: 'crash', x: at[0], y: at[1], age: 0, rot: rnd(0, 6) });
          S.play('pluck');
        }
      }
    }

    tearIn -= dt;
    if (tearIn <= 0) {
      const calmOnes = worms.filter((w) => !w.tearing);
      const lack = ph.free - worms.length - (worms.length - calmOnes.length);
      if (lack > 0 && calmOnes.length) calmOnes[(Math.random() * calmOnes.length) | 0].tearing = true;
      // 線が減っているほど、次々にちぎれて増える
      tearIn = lack > ph.free * 0.25 ? 0.035 : rnd(0.12, 0.3);
    }
  }

  /* ---- 進行 ---- */
  function resetTraps() {
    alert = null; sea = 0; seaMix = 0; money = 0; coins = []; richQueue = []; forced = []; words = [];
    $('hud').classList.remove('sea', 'halved');
  }

  function toTitle() {
    resetTraps();
    state = 'title';
    time = 0;
    worms = []; marks = []; drags.clear();
    const list = [];
    for (let i = 0; i < 10; i++) list.push(makeWorm(rnd(0, W), rnd(H * 0.2, H * 0.7), rnd(0, 6.28), 60));
    const g = makeGlyph('uma', 0, 0, list);
    placeUma(g);
    assign(g);
    glyphs = [g];
    $('title').hidden = false;
    $('result').hidden = true;
    $('hud').hidden = true;
    S.bgm(null);
  }

  function start() {
    S.unlock();
    S.play('drum');
    S.bgm('play');
    release(glyphs[0], 620);
    glyphs = [];
    score = { sheep: 0, kg: 0, yamaguchi: 0, kameda: 0, giant: 0, traps: 0, lost: 0 };
    resetTraps();
    time = 0; spawnIn = 0.9; tearIn = 0.5; dryFor = 0;
    state = 'play';
    $('title').hidden = true;
    $('rules').hidden = true;
    $('hud').hidden = false;
    hud();
  }

  function hud() {
    $('h-count').textContent = score.sheep;
    $('h-kg').textContent = score.kg.toLocaleString('ja-JP');
    const left = Math.ceil(ROUND - time);
    $('h-time').textContent = Math.max(0, left);
    $('h-time').classList.toggle('late', left <= 15);
  }

  function finish() {
    alert = null;
    state = 'freeze';
    freezeFor = 1.1;
    drags.clear();
    S.play('drum', 70, 0.9);
  }

  function points() {
    const sheep = score.sheep * POINT_SHEEP;
    const kg = Math.floor(score.kg / POINT_KG[0]) * POINT_KG[1];
    const lost = score.lost ? score.lost * POINT_LOST : 0; // 0頭のとき「−0」にしない
    return { sheep, kg, lost, total: sheep + kg + lost };
  }

  function showResult() {
    state = 'result';
    $('hud').hidden = true;
    const pt = points();
    const num = (v) => v.toLocaleString('ja-JP').replace('-', '−');
    $('r-total').textContent = num(pt.total);
    $('r-seals').replaceChildren(...Array.from({ length: Math.min(score.sheep, 60) }, () => {
      const s = document.createElement('span');
      s.className = 'seal';
      s.textContent = '羊';
      s.style.transform = `rotate(${rnd(-7, 7)}deg)`;
      return s;
    }));
    const rows = [
      ['つかまえた羊', `${score.sheep}頭`, pt.sheep],
      ['追い払った体重', `${num(score.kg)}kg`, pt.kg],
      ['追い払った羊', `${score.lost}頭`, pt.lost],
    ];
    $('r-list').replaceChildren(...rows.map(([name, amount, p]) => {
      const li = document.createElement('li');
      for (const text of [name, amount, `${num(p)}点`]) {
        const s = document.createElement('span');
        s.textContent = text;
        li.append(s);
      }
      li.classList.toggle('minus', p < 0);
      return li;
    }));
    $('r-more').textContent = `山口${score.yamaguchi}体・亀田${score.kameda}体（うち巨大化${score.giant}体）\nひっかかった偽物 ${score.traps}回`;
    $('r-msg').textContent = '';
    $('result').hidden = false;
    $('result').scrollTop = 0;
    S.bgm('result');
  }

  function catchSheep(g) {
    g.mode = 'caught';
    g.age = 0;
    score.sheep++;
    marks.push({ kind: 'seal', x: g.x, y: g.y, age: 0, rot: rnd(-0.16, 0.16) });
    shake = 1;
    S.play('bleat');
    if (navigator.vibrate) navigator.vibrate(15);
    hud();
  }

  // 偽物をさわった：赤い警告と、字ごとの罰
  function punish(g) {
    const type = g.type;
    release(g, 420);
    alert = { type, age: 0 };
    score.traps++;
    shake = 1.6;
    S.play('alarm');
    if (navigator.vibrate) navigator.vibrate([90, 60, 90, 60, 90]);
    if (type === 'you') {
      sea = SEA;
      const have = glyphs.filter((x) => x.type === 'kameda' && x.mode !== 'fly' && !x.dead).length;
      for (let i = have + forced.length; i < 2; i++) forced.push('kameda'); // 亀田がいないと海の意味がない
      S.play('wave');
    } else if (type === 'han') {
      score.sheep = Math.floor(score.sheep / 2);
      score.kg = Math.floor(score.kg / 2);
      const el = $('hud');
      el.classList.remove('halved');
      void el.offsetWidth; // 続けて受けたときも、数字の動きを最初からやり直す
      el.classList.add('halved');
      setTimeout(() => el.classList.remove('halved'), 1200);
    } else {
      money = MONEY;
      for (let i = 0; i < RICH; i++) richQueue.push(0.5 + i * 0.4);
      S.play('coins');
    }
    hud();
  }

  function dropRich() {
    const probe = { type: 'yamaguchi', scale: 1 };
    const x = rnd(EDGE + halfW(probe), W - EDGE - halfW(probe));
    const list = Array.from({ length: TYPES.yamaguchi.strokes }, () => makeWorm(x + rnd(-40, 40), -60, Math.PI / 2, 40));
    const g = makeGlyph('yamaguchi', x, -60, list);
    g.mode = 'drop';
    g.rich = true;
    g.land = rnd(top + 60, H - bottom - 60);
    g.vx = 260;
    assign(g);
    glyphs.push(g);
  }

  // 罰の時間を進める
  function stepTraps(dt) {
    if (alert && (alert.age += dt) > ALERT) alert = null;
    sea = Math.max(0, sea - dt);
    // 赤い警告を見せてから、海に変える
    const wet = sea > 0 && !(alert && alert.type === 'you' && alert.age < ALERT * 0.65 && seaMix < 0.5);
    seaMix += ((wet ? 1 : 0) - seaMix) * (1 - Math.exp(-5 * dt));
    if (seaMix < 0.005) seaMix = 0;
    $('hud').classList.toggle('sea', wet);
    richQueue = richQueue.map((t) => t - dt);
    while (richQueue.length && richQueue[0] <= 0) { richQueue.shift(); dropRich(); }
    if (money > 0) {
      money -= dt;
      if (Math.random() < 26 * dt) {
        coins.push({ bill: Math.random() < 0.35, x: rnd(0, W), y: -30, v: rnd(230, 420), a: rnd(0, 6), s: rnd(0.8, 1.25) });
      }
    }
    for (const c of coins) { c.y += c.v * (c.bill ? 0.6 : 1) * dt; c.a += 5 * dt; if (c.bill) c.x += Math.sin(c.a) * 60 * dt; }
    coins = coins.filter((c) => c.y < H + 40);
  }

  // 敵をさわってしまった：割れて山口がふえる。吸った羊のぶんは、割れた山口で分け合う
  function split(g) {
    const crowd = glyphs.filter((x) => TYPES[x.type].enemy && x.mode !== 'fly' && !x.dead).length;
    const n = Math.min(SPLIT[g.type], ENEMY_MAX - crowd + 1);
    g.pop = 1;
    if (n < 2) return;
    const need = TYPES.yamaguchi.strokes;
    const list = g.list.slice();
    for (let i = 0; list.length < need * n; i++) list.push(tear(list[i]));
    list.sort((a, b) => a.pts[N >> 1][0] - b.pts[N >> 1][0]); // 左の線は左の山口へ
    for (let i = 0; i < n; i++) {
      const side = i - (n - 1) / 2;
      const c = makeGlyph('yamaguchi', g.x + side * unit * 1.5, g.y + (i % 2 ? 1 : -1) * unit * 0.45, list.slice(i * need, (i + 1) * need));
      c.eaten = Math.floor(g.eaten / n) + (i < g.eaten % n ? 1 : 0);
      c.rich = g.rich;
      c.numb = true;
      c.p = 0.5;
      c.form = 0.6;
      c.dir = side < 0 ? Math.PI : 0;
      keepIn(c);
      assign(c);
      glyphs.push(c);
    }
    for (const w of list.slice(need * n)) if (worms.length < 40) { w.fresh = 0.7; w.len = 50; worms.push(w); }
    g.list = [];
    g.dead = true;
    marks.push({ kind: 'text', x: g.x, y: g.y - unit * 0.7, age: 0, text: `山口×${n}`, big: true, red: true });
    shake = 0.8;
    S.play('crack');
  }

  function sweep(g, dir, speed) {
    g.mode = 'fly';
    g.held = false;
    g.vx = dir * clamp(speed, 750, 1900);
    if (g.type === 'hitsuji') { // まちがえて羊を追い払った
      score.lost++;
      marks.push({ kind: 'text', x: dir > 0 ? W - 70 : 70, y: g.y, age: 0, text: `−${Math.abs(POINT_LOST)}点`, big: true, red: true });
      S.play('lost');
      return;
    }
    const kg = kgOf(g);
    score.kg += kg;
    score[g.type]++;
    if (isGiant(g)) score.giant++; // 顔になったものだけを巨大化と数える
    marks.push({ kind: 'kg', x: dir > 0 ? W - 62 : 62, y: g.y, age: 0, text: `${kg}kg`, big: g.eaten > 0 });
    S.play('sweep', g.eaten > 0);
    hud();
  }

  /* ---- 指の操作 ---- */
  function hit(x, y) {
    let best = null, bd = Infinity;
    for (const g of glyphs) {
      if (g.type !== 'uma' && g.mode !== 'done') continue;
      if (g.held || (g.numb && g.age < 0.3)) continue;
      const dx = Math.abs(x - g.x) / (halfW(g) + 14), dy = Math.abs(y - g.y) / (halfH(g) + 14);
      // 敵と重なっていたら羊を優先する
      // 偽物は、ほかの字と重なっているときは選ばない（うっかり罰を受けないように）
      const d = Math.max(dx, dy) + (g.type === 'hitsuji' ? -1 : TYPES[g.type].decoy ? 1 : 0);
      if (dx < 1 && dy < 1 && d < bd) { bd = d; best = g; }
    }
    return best;
  }
  function local(e) {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
  }

  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const [x, y] = local(e);
    const g = hit(x, y);
    if (!g) return;
    if (state === 'title') { start(); return; }
    if (state !== 'play') return;
    if (TYPES[g.type].decoy) { punish(g); return; }
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 指が離れた直後 */ }
    g.held = true;
    drags.set(e.pointerId, { g, x0: x, y0: y, gx: g.x, gy: g.y, x, y, trail: [[e.timeStamp, x]], held: 0, far: 0 });
  });
  cv.addEventListener('pointermove', (e) => {
    const d = drags.get(e.pointerId);
    if (!d) return;
    [d.x, d.y] = local(e);
    d.far = Math.max(d.far, Math.hypot(d.x - d.x0, d.y - d.y0) * zoom);
    d.trail.push([e.timeStamp, d.x]);
    while (d.trail.length > 2 && e.timeStamp - d.trail[0][0] > 110) d.trail.shift();
    const heavy = 1 / loadOf(d.g); // 巨大なほど指についてこない
    d.g.x = d.gx + (d.x - d.x0) * heavy;
    d.g.y = d.gy + (d.y - d.y0) * heavy * 0.6;
    // 引っ張ったまま画面の端に着いたら、指を離さなくても追い出せる
    if (d.g.x < 8 || d.g.x > W - 8) {
      drags.delete(e.pointerId);
      sweep(d.g, d.g.x < 8 ? -1 : 1, 900);
    }
  });
  // さわり続けている羊は、指を離すのを待たずにつかまえる
  function stepDrags(dt) {
    for (const [id, d] of drags) {
      d.held += dt;
      if (d.g.type === 'hitsuji' && d.held > TAP_TIME && d.far < 24) {
        drags.delete(id);
        d.g.held = false;
        catchSheep(d.g);
      }
    }
  }
  function drop(e) {
    const d = drags.get(e.pointerId);
    if (!d) return;
    drags.delete(e.pointerId);
    d.g.held = false;
    if (state !== 'play' || e.type === 'pointercancel') return;
    // 指の動きは、画面の大きさによらず同じ感覚になるよう、画面上のpxで見る
    const dx = (d.x - d.x0) * zoom, dy = (d.y - d.y0) * zoom;
    const [t0, px] = d.trail[0];
    const v = (((d.x - px) * zoom) / Math.max(16, e.timeStamp - t0)) * 1000;
    const load = loadOf(d.g);
    const sideways = Math.abs(dx) > Math.abs(dy) * 0.8;
    const fast = Math.abs(v) > Math.min(380 * load, 1300) && Math.abs(dx) > Math.min(26 * load, 80) && v * dx > 0;
    const far = Math.abs(dx) > Math.min(W * zoom, 420) * Math.min(0.3 * load, 0.45);
    const sheep = d.g.type === 'hitsuji';
    // 羊は、はっきり横に払ったときだけ追い払ったことにする。指が少しずれたタップは、つかまえたとみなす
    if (sideways && (fast || far) && !(sheep && Math.abs(dx) < 36)) sweep(d.g, Math.sign(dx), Math.abs(v) * 1.2);
    else if (sheep) catchSheep(d.g);
    else if (d.far < TAP_MOVE && d.held < TAP_TIME) split(d.g);
  }
  cv.addEventListener('pointerup', drop);
  cv.addEventListener('pointercancel', drop);
  // iPhone の拡大やスクロールを止める
  $('stage').addEventListener('touchmove', (e) => { if (state !== 'result' && $('rules').hidden) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---- 描く ---- */
  // 筆の1本の線を、左右の輪郭をつないだ1つの面として塗る。かすれは、面に細い切れ目を入れて紙を見せる
  const L = Array.from({ length: N }, () => [0, 0]);
  const R = Array.from({ length: N }, () => [0, 0]);
  const V = Array.from({ length: N }, () => [0, 0]); // 線に直角な向き×太さ
  const HAIRS = [-0.52, -0.08, 0.4]; // 切れ目の位置（-1が左のふち、1が右のふち）
  // 筆先の形。丸くせず、片側へかたむける
  function tip(from, to, dx, dy) {
    g2.bezierCurveTo(from[0] + dx * 1.7, from[1] + dy * 1.7, to[0] + dx * 0.5, to[1] + dy * 0.5, to[0], to[1]);
  }
  function drawWorm(w) {
    const p = w.pts;
    const thin = w.tearing ? clamp((w.len - w.rest) / (150 - w.rest), 0, 1) : 0;
    const span = Math.hypot(p[N - 1][0] - p[0][0], p[N - 1][1] - p[0][1]) + Math.hypot(p[N >> 1][0] - p[0][0], p[N >> 1][1] - p[0][1]);
    const line = Math.min(w.line, span * 0.27); // 点のような短い線を、だんごにしない
    const rough = 0.13 * clamp(span / (line * 12), 0, 1);
    for (let i = 0; i < N; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(N - 1, i + 1)];
      const s = i / (N - 1);
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const neck = 1 - thin * 0.75 * Math.exp(-((s - 0.5) ** 2) / 0.015);
      const beat = w.still ? 1 : 1 + 0.12 * Math.sin(s * 8 - clock * 6 + w.seed * 7);
      const r = Math.max(0.35, (line / 2) * w.wide[i] * beat * neck);
      const nx = (-(b[1] - a[1]) / d) * r, ny = ((b[0] - a[0]) / d) * r;
      V[i][0] = nx; V[i][1] = ny;
      // ふちの小さな乱れ。左右で変えて、毛筆らしくする
      const e = 1 + rough * Math.sin(i * 2.4 + w.seed * 11), f = 1 + rough * Math.sin(i * 1.9 + w.seed * 17);
      L[i][0] = p[i][0] + nx * e; L[i][1] = p[i][1] + ny * e;
      R[i][0] = p[i][0] - nx * f; R[i][1] = p[i][1] - ny * f;
    }
    const z = N - 1;
    g2.beginPath();
    g2.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < z; i++) g2.quadraticCurveTo(L[i][0], L[i][1], (L[i][0] + L[i + 1][0]) / 2, (L[i][1] + L[i + 1][1]) / 2);
    g2.lineTo(L[z][0], L[z][1]);
    tip(L[z], R[z], V[z][1], -V[z][0]);
    for (let i = z - 1; i > 0; i--) g2.quadraticCurveTo(R[i][0], R[i][1], (R[i][0] + R[i - 1][0]) / 2, (R[i][1] + R[i - 1][1]) / 2);
    g2.lineTo(R[0][0], R[0][1]);
    tip(R[0], L[0], -V[0][1], V[0][0]);
    for (let h = 0; h < HAIRS.length; h++) hair(w, h);
    if (w.halo) g2.stroke();
    g2.fill();
  }
  function hair(w, h) {
    const p = w.pts, at = HAIRS[h];
    // 切れ目ごとに、太いところと消えるところを変える
    const gap = (i) => w.dry[i] * Math.max(0, 0.13 + 0.15 * Math.sin(i * (1.1 + h * 0.37) + w.seed * (5 + h * 3)));
    const bend = (j, k, mid, side) => { // 角ばらないよう、次の点との中ほどまで曲線でつなぐ
      const g = mid + side * gap(j), x = p[j][0] + V[j][0] * g, y = p[j][1] + V[j][1] * g;
      const m = clamp(k, 0, N - 1), q = mid + side * gap(m);
      g2.quadraticCurveTo(x, y, (x + p[m][0] + V[m][0] * q) / 2, (y + p[m][1] + V[m][1] * q) / 2);
    };
    let from = -1;
    for (let i = 0; i <= N; i++) {
      const open = i < N && gap(i) > 0.015;
      if (open && from < 0) from = i;
      if (open || from < 0) continue;
      const a = Math.max(0, from - 1), b = Math.min(N - 1, i); // 両端は細く閉じる。輪郭と逆まわりに描くと穴になる
      g2.moveTo(p[a][0] + V[a][0] * at, p[a][1] + V[a][1] * at);
      for (let j = from; j < i; j++) bend(j, j + 1, at, -1);
      g2.lineTo(p[b][0] + V[b][0] * at, p[b][1] + V[b][1] * at);
      for (let j = i - 1; j >= from; j--) bend(j, j - 1, at, 1);
      g2.closePath();
      from = -1;
    }
  }

  function strokeWord(type, s, line, halo) {
    K[type].strokes.forEach((st, i) => {
      const w = typeof line === 'function' ? line(i) : line;
      const b = brushOf(st, false);
      drawWorm({ pts: st.map(([x, y]) => [x * s, y * s]), line: w, wide: b.wide, dry: b.dry, seed: i * 1.7, still: true, halo });
    });
  }

  // 「靴欲しい」は同じ絵を何度も使うので、墨と白の2枚だけ先に描いておく
  const sayings = {};
  function saying(color, edge) {
    if (sayings[color]) return sayings[color];
    const c = document.createElement('canvas');
    const h = SAY_SIZE * 4;
    c.width = Math.ceil(h * (K.kutsu.width + 0.16));
    c.height = Math.ceil(h * 1.16);
    const main = g2;
    g2 = c.getContext('2d');
    g2.translate(c.width / 2, c.height / 2);
    g2.fillStyle = color;
    // まわりを紙の色でふちどり、ほかの線と重なっても読めるようにする
    const line = (i) => h * (i < 13 ? 0.066 : i < 24 ? 0.074 : 0.125); // 画の多い字は細く、かなは太く
    g2.strokeStyle = edge;
    g2.lineWidth = h * 0.17;
    g2.lineJoin = 'round';
    strokeWord('kutsu', h, line, true);
    strokeWord('kutsu', h, line);
    g2 = main;
    return (sayings[color] = c);
  }
  function drawWords() {
    if (!words.length) return;
    const img = saying(...(seaMix > 0.5 ? ['#fff', '#0c4a70'] : [INK, '#f1eadb']));
    for (const s of words) {
      const k = (0.25 + 0.75 * Math.min(1, s.age / 0.3)) / 4; // 口から出るときは小さい
      g2.drawImage(img, s.x - (img.width * k) / 2, s.y - (img.height * k) / 2, img.width * k, img.height * k);
    }
  }

  function drawSea() {
    if (!seaMix) return;
    g2.globalAlpha = seaMix;
    const b = g2.createLinearGradient(0, 0, 0, H);
    b.addColorStop(0, '#1a7fa8');
    b.addColorStop(0.35, '#0f5a82');
    b.addColorStop(1, '#062a47');
    g2.fillStyle = b;
    g2.fillRect(-10, -10, W + 20, H + 20);
    g2.strokeStyle = '#fff';
    g2.lineWidth = 2;
    for (let row = 0; row < 9; row++) {
      g2.globalAlpha = seaMix * (0.2 - row * 0.015);
      g2.beginPath();
      const y0 = top + (row * (H - top)) / 9;
      for (let x = -10; x <= W + 10; x += 14) {
        const y = y0 + Math.sin(x * 0.028 + clock * (1.6 + row * 0.12) + row * 1.7) * 9;
        if (x < 0) g2.moveTo(x, y); else g2.lineTo(x, y);
      }
      g2.stroke();
    }
    g2.globalAlpha = 1;
  }

  function drawCoins() {
    for (const c of coins) {
      g2.save();
      g2.globalAlpha = c.y < top - 6 ? 0.18 : 1; // 上の数字を隠さない
      g2.translate(c.x, c.y);
      g2.scale(c.s, c.s);
      g2.lineWidth = 2;
      if (c.bill) {
        g2.rotate(Math.sin(c.a) * 0.5);
        g2.fillStyle = '#d9cfa4';
        g2.strokeStyle = '#6f6335';
        g2.fillRect(-23, -11, 46, 22);
        g2.strokeRect(-23, -11, 46, 22);
        g2.beginPath(); g2.arc(0, 0, 6, 0, 7); g2.stroke();
      } else { // 穴のあいた五円玉。くるくる回る
        g2.scale(Math.max(0.12, Math.abs(Math.cos(c.a))), 1);
        g2.fillStyle = '#d3a336';
        g2.strokeStyle = '#7d5a12';
        g2.beginPath(); g2.arc(0, 0, 12, 0, Math.PI * 2); g2.moveTo(4, 0); g2.arc(0, 0, 4, 0, Math.PI * 2, true); g2.fill();
        g2.beginPath(); g2.arc(0, 0, 12, 0, 7); g2.stroke();
      }
      g2.restore();
    }
  }

  function drawAlert() {
    if (!alert) return;
    const t = alert.age / ALERT;
    const blink = calm ? 0.6 : 0.5 - 0.5 * Math.cos(t * BLINKS * Math.PI * 2);
    g2.fillStyle = `rgba(196, 24, 12, ${0.2 + 0.62 * blink})`;
    g2.fillRect(-10, -10, W + 20, H + 20);
    const s = Math.min(W * 0.84, H * 0.62) * (calm ? 1 : 0.55 + 0.45 * Math.min(1, t / 0.14) + 0.12 * t);
    g2.save();
    g2.globalAlpha = Math.min(1, (1 - t) / 0.18);
    g2.translate(W / 2, H / 2);
    g2.fillStyle = '#fff';
    strokeWord(alert.type, s, s * 0.1);
    g2.restore();
  }

  function drawSeal(m) {
    if (m.age < 0.36) return;
    const inn = clamp((m.age - 0.36) / 0.09, 0, 1);
    const s = unit * 0.92 * lerp(1.45, 1, inn);
    g2.save();
    g2.globalAlpha = inn * clamp((1.1 - m.age) / 0.3, 0, 1);
    g2.translate(m.x, m.y);
    g2.rotate(m.rot);
    g2.fillStyle = RED;
    g2.beginPath();
    const r = s * 0.12, h = s / 2;
    g2.moveTo(-h + r, -h);
    g2.arcTo(h, -h, h, h, r); g2.arcTo(h, h, -h, h, r); g2.arcTo(-h, h, -h, -h, r); g2.arcTo(-h, -h, h, -h, r);
    g2.fill();
    g2.fillStyle = '#fff';
    strokeWord('hitsuji', s * 0.72, s * 0.085);
    g2.restore();
  }

  function draw() {
    g2.clearRect(0, 0, W, H);
    g2.save();
    if (shake > 0 && !calm) g2.translate(Math.sin(clock * 90) * 3 * shake, Math.cos(clock * 77) * 2 * shake);
    const mix = (a, b) => Math.round(lerp(a, b, seaMix));
    ink = `rgb(${mix(27, 255)},${mix(24, 255)},${mix(21, 255)})`;
    drawSea();
    g2.fillStyle = ink;
    for (const w of worms) drawWorm(w);
    for (const g of glyphs) if (g.mode !== 'caught') for (const w of g.list) drawWorm(w);
    for (const m of marks) {
      if (m.kind === 'seal') { drawSeal(m); continue; }
      if (m.kind === 'crash') { // ぶつかった瞬間の、墨のしぶき
        const t = m.age / 0.3;
        if (t >= 1) continue;
        g2.fillStyle = ink;
        for (let i = 0; i < 7; i++) {
          const a = m.rot + i * 0.9 + (i % 3) * 0.2, d = 8 + (m.big ? 80 : 30) * Math.sqrt(t) * (0.7 + (i % 3) * 0.25);
          g2.beginPath();
          g2.arc(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, (m.big ? 6 : 3.4) * (1 - t), 0, 7);
          g2.fill();
        }
        continue;
      }
      g2.globalAlpha = clamp((1.1 - m.age) / 0.4, 0, 1);
      g2.fillStyle = m.red && sea <= 0 ? RED : ink;
      g2.font = `700 ${m.big ? 32 : 24}px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif`;
      g2.textAlign = 'center';
      g2.fillText(m.text, m.x, m.y - m.age * 34);
      g2.globalAlpha = 1;
    }
    drawWords();
    // 飛んでくる羊は、いちばん手前に描く
    drawFlying();
    drawCoins();
    drawAlert();
    g2.restore();
  }

  // 線の重なりが濃く出ないよう、別の紙に描いてから全体をまとめて透かす
  const veil = document.createElement('canvas');
  const v2 = veil.getContext('2d');
  function drawFlying() {
    for (const g of glyphs) {
      if (g.mode !== 'caught') continue;
      if (veil.width !== cv.width || veil.height !== cv.height) { veil.width = cv.width; veil.height = cv.height; }
      v2.setTransform(1, 0, 0, 1, 0, 0);
      v2.clearRect(0, 0, veil.width, veil.height);
      v2.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      v2.fillStyle = ink;
      const main = g2;
      g2 = v2;
      for (const w of g.list) drawWorm(w);
      g2 = main;
      g2.globalAlpha = alphaOf(g);
      g2.drawImage(veil, 0, 0, W, H);
      g2.globalAlpha = 1;
    }
  }

  function step(dt) {
    clock += dt;
    if (state === 'freeze') {
      freezeFor -= dt;
      if (freezeFor <= 0) showResult();
    } else {
      if (state === 'play') {
        const before = Math.ceil(ROUND - time);
        time += dt;
        if (time >= ROUND) { time = ROUND; hud(); finish(); return; }
        if (Math.ceil(ROUND - time) !== before) hud();
        direct(dt);
        stepTraps(dt);
        stepDrags(dt);
      }
      for (let i = worms.length - 1; i >= 0; i--) {
        const w = worms[i];
        w.fresh -= dt;
        crawl(w, dt, state === 'play' && mating && w.fresh <= 0 ? nearestWorm(w) : null);
        w.line += (FREE_LINE * (unit / 90) - w.line) * (1 - Math.exp(-4 * dt));
        wield(w, FREE, false, 1 - Math.exp(-4 * dt));
        if (w.tearing && w.len > 138) worms.push(tear(w));
      }
      for (const g of glyphs) { stepGlyph(g, dt); speak(g, dt); }
      stepWords(dt);
      glyphs = glyphs.filter((g) => !g.dead);
      separate(dt);
    }
    shake = Math.max(0, shake - dt * 6);
    for (const m of marks) m.age += dt;
    marks = marks.filter((m) => m.age < 1.1);
  }

  let last = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    // 重い端末でも動きが飛ばないよう、細かく分けて進める
    const n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
    requestAnimationFrame(frame);
  }

  /* ---- ボタン ---- */
  function shareText() {
    const lost = score.lost ? `まちがえて羊を${score.lost}頭、追い払いました。` : '';
    return `「馬から羊へ」${points().total}点！ 羊を${score.sheep}頭つかまえ、山口と亀田を${score.kg.toLocaleString('ja-JP')}kg追い払いました。${lost}`;
  }
  $('b-share').addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    const text = shareText();
    if (navigator.share) {
      try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      $('r-msg').textContent = 'コピーしました。貼り付けて送れます。';
    } catch (e) {
      $('r-msg').textContent = `${text} ${url}`;
    }
  });
  $('b-again').addEventListener('click', toTitle);
  $('b-rules').addEventListener('click', () => { $('rules').hidden = false; $('rules').scrollTop = 0; });
  $('b-back').addEventListener('click', () => { $('rules').hidden = true; });
  $('b-start').addEventListener('click', start);

  function muteIcon() {
    const m = S.isMuted();
    $('b-mute').setAttribute('aria-label', m ? '音を出す' : '音を消す');
    $('b-mute').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${m ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>'}</svg>`;
  }
  $('b-mute').addEventListener('click', () => { S.toggle(); muteIcon(); });

  new ResizeObserver(resize).observe($('stage'));
  window.addEventListener('resize', resize);
  muteIcon();
  paintPaper();
  resize();
  toTitle();
  for (let i = 0; i < 40; i++) step(0.03); // 最初から「馬」の形で見せる
  requestAnimationFrame(frame);

  // 手元での検査用。公開先では使えない
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.__game = {
      get s() { return { state, time, worms, glyphs, marks, score, words, W, H, zoom, unit, top, bottom, uma }; },
      run(sec) { for (let t = 0; t < sec; t += 1 / 60) step(1 / 60); draw(); },
      start,
      catchSheep,
      sweep,
      punish,
      split,
      points,
      shareText,
      get traps() { return { alert, sea, money, coins: coins.length }; },
      spawn,
      draw,
    };
  }
})();
