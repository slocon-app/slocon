(function () {
'use strict';
var N = window.Native || null, $ = function (id) { return document.getElementById(id); };
var KEYS = ['grape', 'cherry', 'sBig', 'cBig', 'uBig', 'sReg', 'cReg', 'uReg'];
var PAD = KEYS.slice(2).concat(KEYS.slice(0, 2)); // 画面のボタンの並び。よく押すブドウとチェリーを一番下に置く
var LABEL = { grape: 'ブドウ', cherry: '非重複チェリー', sBig: '単独BIG', cBig: 'チェリーBIG', uBig: '不明BIG', sReg: '単独REG', cReg: 'チェリーREG', uReg: '不明REG' };
var DEF = { sec: 4.1, holdBig: 80, holdReg: 35, lend: 46, exch: 20, plend: 250, pexch: 4, vibrate: true, flash: true, cost: true };
var PK = [['初当り', 0], ['現金1,000円', 3], ['持ち玉', 5]]; // パチンコの稼働で数えるもの（名前と色）
function U(p) { return p ? '玉' : '枚'; }
// 名前, 画面の背景, 明るい背景か
var THEMES = { dark: ['ブラック', '#08080a', false], light: ['ホワイト', '#d5dae2', true], tiffany: ['ブルー', '#81d8d0', true] };
var WHY = ['イベント', '全台系', '据え置き狙い', '角台', 'データ・履歴', '朝一リセット', '天井狙い', 'ゾーン狙い', 'なんとなく']; // 狙った根拠
var UNITS = ['円', 'にゃん', 'ぺりか', 'pt']; // 収支の表示に使う単位。金額の計算と入力は円のまま
var MEMOPH = 'イベント名、傾向、全台系、推定設定など';
// カウンターの色（白い文字が読める濃さ）
var COLORS = [['赤', '#c93a4a'], ['オレンジ', '#a8480d'], ['黄', '#856500'], ['緑', '#1f7a45'], ['水色', '#0f7480'], ['青', '#245da5'], ['紫', '#6549bd'], ['ピンク', '#b13a86'], ['グレー', '#565d69'], ['黒', '#24262c'], ['濃い赤', '#b81420']], KMAX = 9;

/* ---------- 保存 ---------- */
function load(k, d) { try { var s = N ? N.load(k) : localStorage.getItem('jn.' + k); return s ? JSON.parse(s) : d; } catch (e) { return d; } }
function store(k, v) {
  var s = JSON.stringify(v), ok = true;
  try { if (N) ok = N.save(k, s); else localStorage.setItem('jn.' + k, s); } catch (e) { ok = false; }
  if (!ok) toast('保存できませんでした。端末の空き容量を確認してください');
}
function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
function int(v, d) { v = Logic.num(v); return v == null ? d : Math.max(0, Math.round(v)); }
function str(v) { return v == null ? '' : String(v).slice(0, 500); }
function hue(n) { // 名前から決める初めの色
  var strong = /強|中段|確定/.test(n);
  return /中(段?)?.*ハズレ|ハズレ|リーチ目|バラケ/.test(n) ? 7 : /BIG/.test(n) && !/中/.test(n) ? 10 : /ボーナス|AT|初当り|^B[CT]$/.test(n) && !/中/.test(n) ? 1 : /REG/.test(n) && !/中/.test(n) ? 9 : /CZ|ST/.test(n) && !/中/.test(n) ? 5 : /チェリー/.test(n) ? (strong ? 0 : 7) : /スイカ|氷/.test(n) ? (strong ? 4 : 3) : /チャンス目|巻物/.test(n) ? 6 : /ベル|風鈴|枚役|プラム|オレンジ|羽/.test(n) ? 2 : /リプレイ/.test(n) ? 4 : 8;
}
// ボタンの絵。[右下の絵, 左下の絵]。絵にしにくい項目は空のまま
var ART = { grape: ['grape'], cherry: ['cherry'], sBig: ['seven'], cBig: ['seven', 'cherry'], uBig: ['seven', 'q'], sReg: ['bar'], cReg: ['bar', 'cherry'], uReg: ['bar', 'q'] };
function artOf(n) {
  var x = /BIG(?!中)/.test(n) ? 'seven' : /REG(?!中)/.test(n) ? 'bar' : '', c = /チェリー/.test(n) ? 'cherry' : /不明/.test(n) ? 'q' : '';
  if (x) return c ? [x, c] : [x];
  x = /チェリー/.test(n) ? 'cherry' : /スイカ/.test(n) ? 'melon' : /チャンス目/.test(n) ? 'star' : /ベル/.test(n) ? 'bell' : /リプレイ/.test(n) ? 'replay' : /ブドウ|ぶどう/.test(n) ? 'grape' : '';
  return x ? [x] : [];
}
function pics(a) { return a.map(function (x, i) { return h('i', { class: 'pic p-' + x + (i ? ' l' : ''), 'aria-hidden': 'true' }); }); }
// 状態の切り替え（通常・CZ・AT中など）。項目の s=状態ごとの回数、u=使う状態（1/0）。記録の st={c:いまの状態, n:名前, g:ゲーム数}
var STMAX = 4, ST0 = ['通常', 'CZ', 'AT中'];
function stNames(a) { a = (Array.isArray(a) ? a : []).map(function (x) { return str(x).trim().slice(0, 8); }).filter(function (x, i, b) { return x && b.indexOf(x) === i; }).slice(0, STMAX); return a.length > 1 ? a : ST0.slice(); }
function stFix(r) { r.k.forEach(function (x) { if (r.st) x.s = Logic.stSplit(x.s, x.v, r.st.n.length); else delete x.s; }); }
function stInit(r) { var o = !r.p && !Logic.machine(r.machine) && Object.prototype.hasOwnProperty.call(set.states, r.machine) && set.states[r.machine]; r.st = o && o.on ? { c: 0, n: o.n.slice(), g: o.n.map(function () { return 0; }) } : null; stFix(r); }
function stG(r) { return Logic.stGames(own(r), r.st.g, r.st.c); }
function counterSet(k) { return k.map(function (x) { var y = { n: x.n, c: x.c }; if (x.u) y.u = x.u; return y; }); }
function paint(a) { // 項目の形をそろえ、色のない項目に重ならない色を付ける
  a = a.map(function (x) { var y = { n: str(x.n).trim().slice(0, 20), v: int(x.v, 0), c: typeof x.c === 'number' && COLORS[x.c] ? x.c : -1 }; if (Array.isArray(x.s)) y.s = x.s.slice(0, STMAX); if (Array.isArray(x.u)) y.u = x.u.slice(0, STMAX).map(function (z) { return z ? 1 : 0; }); return y; }).filter(function (x) { return x.n; }).slice(0, KMAX);
  var used = a.map(function (x) { return x.c; });
  a.forEach(function (x) { if (x.c >= 0) return; var c = hue(x.n), i; if (used.indexOf(c) >= 0) for (i = 0; i < COLORS.length; i++) if (used.indexOf(i) < 0) { c = i; break; } x.c = c; used.push(c); });
  return a;
}
// 貸出の種類。数は1枚・1玉の円（20=20スロ、4=4パチ）。はじめからある種類に、自分で作った種類（set.kinds）を足す
var LK = { s: [20, 5], p: [4, 1] };
function kindNum(v) { v = Logic.num(typeof v === 'string' ? v.normalize('NFKC') : v); return v != null && v >= .01 && v <= 1000 ? Math.round(v * 100) / 100 : null; }
function kindName(y, p) { return y + (p ? 'パチ' : 'スロ'); }
function normSet(s) {
  s = obj(s); var o = {}, pos = function (v, d) { v = Logic.num(v); return v != null && v > 0 ? v : d; };
  o.sec = pos(s.sec, DEF.sec); o.lend = pos(s.lend, DEF.lend); o.exch = pos(s.exch, DEF.exch); o.mode = s.mode === 'p' ? 'p' : 's'; o.plend = pos(s.plend, DEF.plend); o.pexch = pos(s.pexch, DEF.pexch);
  o.holdBig = int(s.holdBig, DEF.holdBig); o.holdReg = int(s.holdReg, DEF.holdReg); o.vibrate = s.vibrate !== false; o.flash = s.flash !== false; o.cost = s.cost !== false; o.all = s.all === true; o.group = s.group === true; o.oya = str(s.oya).trim().slice(0, 12) || '親'; o.members = []; (Array.isArray(s.members) ? s.members : []).map(obj).forEach(function (x) { var n = str(x.n).trim().slice(0, 12); if (n && /^[a-z0-9]{4,20}$/.test(str(x.id)) && o.members.length < 50 && !o.members.some(function (y) { return y.id === x.id; })) o.members.push({ id: x.id, n: n, off: x.off === true }); }); o.mini = s.mini === true; o.theme = Object.prototype.hasOwnProperty.call(THEMES, s.theme) ? s.theme : 'dark';
  o.favs = (Array.isArray(s.favs) ? s.favs : []).map(str).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 100);
  var ar = obj(s.area); o.area = HL.some(function (x) { return x.pref === ar.p && (!ar.c || x.city === ar.c || x.grp === ar.c); }) ? { p: ar.p, c: str(ar.c) } : null;
  o.whys = (Array.isArray(s.whys) ? s.whys : []).map(function (x) { return str(x).trim().slice(0, 20); }).filter(function (x, i, a) { return x && WHY.indexOf(x) < 0 && a.indexOf(x) === i; }).slice(0, 12);
  o.unit = str(s.unit).trim().slice(0, 6) || '円'; o.rates = []; (Array.isArray(s.rates) ? s.rates : []).forEach(function (x) { x = obj(x); var h = str(x.hall).trim(), l = Logic.num(x.lend), e = Logic.num(x.exch), q = Logic.num(x.fee); if (h && l > 0 && e != null && e >= 0 && o.rates.length < 500 && !o.rates.some(function (y) { return y.hall === h && !!y.p === (x.p === true) && Logic.sameLend(y.lend, l); })) o.rates.push({ hall: h, lend: l, exch: e, fee: q > 0 ? Math.min(q, 100) : 0, p: x.p === true }); });
  o.kinds = {}; ['s', 'p'].forEach(function (k) { var a = obj(s.kinds)[k]; o.kinds[k] = (Array.isArray(a) ? a : []).map(kindNum).filter(function (x, i, b) { return x && LK[k].indexOf(x) < 0 && b.indexOf(x) === i; }).slice(0, 30); });
  o.isles = {}; Object.keys(obj(s.isles)).slice(0, 300).forEach(function (k) { var a = s.isles[k]; if (/.\|\w+$/.test(k) && Array.isArray(a)) a = a.map(Number).filter(function (x, i, b) { return x > 0 && x < 1e6 && x % 1 === 0 && b.indexOf(x) === i; }).sort(function (x, y) { return x - y; }).slice(0, 60); else return; if (a.length) o.isles[k] = a; }); // 島の列（「ホール|機種」ごと、2列目からの最初の台番号）
  o.counters = {}; Object.keys(obj(s.counters)).slice(0, 600).forEach(function (k) { var a = s.counters[k]; if (okMachine(k) && Array.isArray(a)) a = paint(a.map(function (x) { return typeof x === 'string' ? { n: x } : obj(x); })); if (a.length) o.counters[k] = counterSet(a); });
  o.states = {}; Object.keys(obj(s.states)).slice(0, 600).forEach(function (k) { var a = obj(s.states[k]); if (okMachine(k)) o.states[k] = { on: a.on === true, a: a.a !== false, n: stNames(a.n) }; });
  return o;
}
/* ---------- 機種とホール ---------- */
var CATM = {}, HALLM = {}, HL = [];
CATALOG.forEach(function (a) { var j = Logic.machine(a[0]); CATM[a[0]] = { id: a[0], name: j ? j.name : a[1], maker: a[2], date: a[3], pay: a[4], n: a[5] || 0, halls: [], jug: j }; });
PACHI.forEach(function (a) { CATM[a[0]] = { id: a[0], name: a[1], maker: a[2], date: a[3], pay: '', n: 0, halls: [], jug: null, pachi: true, prob: a[4], sets: !!a[5] }; });
AREAS.forEach(function (P) { P[1].forEach(function (C) { C[1].forEach(function (a) {
  var o = { name: a[0], pref: P[0], city: C[0], grp: group(C[0]), addr: C[0] + a[1], lend: a[2], units: {} }, u = a[3] || [];
  for (var i = 0; i < u.length; i += 2) { var c = CATM[CATALOG[u[i]][0]]; o.units[c.id] = u[i + 1]; c.halls.push([o, u[i + 1]]); } HALLM[o.name] = o; HL.push(o);
}); }); });
var LIST = HL.length > 0; // ホール一覧があるか（ネットに置く版には入れない）
function group(c) { var m = /^(.{2,}?市).+区$/.exec(c); return m ? m[1] : c; } // 政令指定都市の区は市でまとめる
// 機種IDは、内蔵一覧のID（my6 / d1234、パチンコは p1234）か、手入力の「c:名前」
function okMachine(id) { return typeof id === 'string' && (Object.prototype.hasOwnProperty.call(CATM, id) || /^[dp]\d{1,6}$/.test(id) || /^c:.{1,60}$/.test(id)); }
var NAMES = {}; // 一覧にない機種の名前。記録に残っている名前を使う
function mach(id, name) { if (id && name && name !== '不明な機種') NAMES[id] = name; else name = Object.prototype.hasOwnProperty.call(NAMES, id) ? NAMES[id] : ''; return Object.prototype.hasOwnProperty.call(CATM, id) ? CATM[id] : { id: id, name: id && id.slice(0, 2) === 'c:' ? id.slice(2) : name || '不明な機種', custom: true, maker: '', date: '', pay: '', n: 0, halls: [], jug: null }; }
function hallOf(n) { return Object.prototype.hasOwnProperty.call(HALLM, n) ? HALLM[n] : null; }
function preset(id) { // 機種ごとの初期項目。d=設定差があるとされる
  var s = Object.prototype.hasOwnProperty.call(PRESET, id) ? PRESET[id] : PRESET_TYPE.filter(function (t) { return t[0].test(mach(id).name); })[0][1];
  return s.split(',').map(function (x) { return x[0] === '*' ? { n: x.slice(1), d: true } : { n: x }; });
}
function marks(id) { var o = {}; preset(id).forEach(function (x) { if (x.d) o[x.n] = 1; }); return o; }
function counters(id) { return paint(set.counters[id] || preset(id)); }
var WAITP = '写真を取り込み中です。少し待ってください', KINDS = ['データ機', '確定演出', 'ユニメモ', 'マイスロ', 'その他'], MAXP = 20;
function normPhotos(a) { return (Array.isArray(a) ? a : []).filter(function (p) { return p && /^[a-z0-9]{8,40}$/.test(p.id); }).slice(0, MAXP).map(function (p) { return { id: p.id, kind: KINDS.indexOf(p.kind) >= 0 ? p.kind : '' }; }); }
// 設定示唆。2=設定2以上濃厚 … 5=設定5以上濃厚、6=設定6濃厚、0=なし
var HINTS = [2, 3, 4, 5, 6];
function normHint(v) { return HINTS.indexOf(+v) >= 0 ? +v : 0; }
function hintName(v) { return v ? '設定' + v + (v < 6 ? '以上' : '') + '濃厚' : ''; }
function normNote(n) {
  n = obj(n); var x = n.text == null ? '' : String(n.text).slice(0, 5000), p = normPhotos(n.photos), hi = normHint(n.hint); if (!(x.trim() || p.length || hi) || !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) return null;
  var id = okMachine(n.machine) ? n.machine : ''; return { id: str(n.id) || uid(), date: n.date, time: str(n.time).slice(0, 5), hall: str(n.hall), machine: id, mn: id ? mach(id, str(n.mn)).name : '', text: x, photos: p, rid: str(n.rid), hint: hi };
}
function normRec(r) {
  r = obj(r); if (!okMachine(r.machine) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return null;
  var c = obj(r.c), ck = obj(r.clock), o = { id: str(r.id) || uid(), p: r.p === true || /^p\d/.test(r.machine), status: r.status === 'active' ? 'active' : 'done', date: r.date, hall: str(r.hall), machine: r.machine, mn: mach(r.machine, str(r.mn)).name, no: str(r.no),
    start: str(r.start), end: str(r.end), preGames: int(r.preGames, 0), preBig: int(r.preBig, null), preReg: int(r.preReg, null), games: int(r.games, 0), c: {}, memo: str(r.memo), photos: normPhotos(r.photos),
    useGrape: r.useGrape !== false, useCherry: r.useCherry !== false, best: Logic.num(r.best), high: Logic.num(r.high), hint: r.p === true || /^p\d/.test(r.machine) ? 0 : normHint(r.hint), why: str(r.why).trim().slice(0, 20), log: [] };
  KEYS.forEach(function (k) { o.c[k] = int(c[k], 0); });
  o.k = o.p ? PK.map(function (x) { var y = (Array.isArray(r.k) ? r.k.map(obj) : []).filter(function (z) { return z.n === x[0]; })[0]; return { n: x[0], v: int(y && y.v, 0), c: x[1] }; }) : Logic.machine(r.machine) ? [] : Array.isArray(r.k) ? paint(r.k.map(obj)) : counters(r.machine);
  ['invest', 'payout', 'diff', 'lend', 'exch', 'cin', 'cout', 'ev', 'si', 'so', 'fee', 'tc', 'oc'].forEach(function (k) { var v = Logic.num(r[k]); o[k] = v == null ? '' : v; }); o.ocn = str(r.ocn).trim().slice(0, 40); o.who = /^[a-z0-9]{4,20}$/.test(str(r.who)) ? r.who : ''; if (o.p) { if (!(o.lend > 0)) o.lend = DEF.plend; if (o.exch === '') o.exch = DEF.pexch; }
  var sx = obj(r.st); o.st = null; if (!o.p && !Logic.machine(o.machine) && Array.isArray(sx.n)) { var sn = stNames(sx.n); o.st = { n: sn, c: int(sx.c, 0) < sn.length ? int(sx.c, 0) : 0, g: sn.map(function (x, i) { return int((Array.isArray(sx.g) ? sx.g : [])[i], 0); }) }; } stFix(o);
  o.sk = str(r.sk); var sa = obj(r.sa); o.sa = sa.id && Logic.num(sa.n) != null && Logic.num(sa.q) != null ? { id: str(sa.id), n: +sa.n, q: +sa.q, l: Logic.num(sa.l) || Logic.num(o.lend) || (o.p ? DEF.plend : DEF.lend) } : null;
  o.brk = Math.max(0, int(r.brk, 0)); // 終了してから再開するまでの分。稼働時間に入れない
  if (o.status === 'active') { o.re = r.re === true; o.clock = { base: +ck.base || 0, since: +ck.since || Date.now(), running: !!ck.running }; o.log = Array.isArray(r.log) ? r.log.filter(function (l) { return l && (KEYS.indexOf(l.k) >= 0 || !!o.k[l.k]); }).slice(-300) : []; }
  return o;
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
var set = normSet(load('settings', {}));
var loaded = load('records', []), recs = (Array.isArray(loaded) ? loaded : []).map(normRec).filter(Boolean);
var loadedN = load('notes', []), notes = (Array.isArray(loadedN) ? loadedN : []).map(normNote).filter(Boolean);
// 貯玉: ホールごとの枚数の控え。記録で貯玉を使ったり貯めたりすると増減する（syncStock）
// y=種類（1枚・1玉の円）。種類がなかったころの控えは、補足（「5スロ」など）→ 最後に動かした記録の貸出 → 20スロ・4パチ の順に決める
function normStock(x, R) {
  x = obj(x); var n = Logic.num(x.n), hall = str(x.hall).trim(), p = x.p === true, note = str(x.note).trim(), y = kindNum(x.y); if (!hall || n == null || n < 0) return null;
  if (!y) {
    var w = note.normalize('NFKC'), m = w.match(p ? /(\d+(?:\.\d+)?)\s*円?\s*(?:パチンコ|パチ)/ : /(\d+(?:\.\d+)?)\s*円?\s*(?:スロット|スロ)/) || w.match(/^(\d+(?:\.\d+)?)\s*円$/); y = m && kindNum(m[1]); if (y && m[0] === w) note = '';
    if (!y) { var r = (R || []).filter(function (r) { return r.sa && r.sa.id === x.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0]; y = r ? kindOf(r.lend, p) : LK[p ? 'p' : 's'][0]; }
  }
  return { id: str(x.id) || uid(), hall: hall, n: Math.round(n), p: p, y: y, note: note, at: /^\d{4}-\d{2}-\d{2}$/.test(x.at) ? x.at : today() };
}
var loadedS = load('stock', []), stock = (Array.isArray(loadedS) ? loadedS : []).map(function (x) { return normStock(x, recs); }).filter(Boolean);
if (Array.isArray(loadedS) && loadedS.some(function (x) { return x && !x.y; })) saveStock(); // 決めた種類を残す
function kinds(p) { return LK[p ? 'p' : 's'].concat(set.kinds[p ? 'p' : 's'], (stock || []).filter(function (x) { return x.p === !!p; }).map(function (x) { return x.y; })).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return b - a; }); }
// 貸出（1,000円の数）に一番近い種類。46枚も50枚も20スロ。1.3倍以上離れていれば合わないとみなす
function nearKind(lend, L) { var g = function (y) { var a = 1000 / y / lend; return a < 1 ? 1 / a : a; }; return L.filter(function (y) { return g(y) < 1.3; }).sort(function (a, b) { return g(a) - g(b); })[0] || null; }
function kindOf(lend, p) { lend = Logic.num(lend) || (p ? DEF.plend : DEF.lend); return nearKind(lend, kinds(p)) || Math.max(.01, Math.round(10000 / lend) / 10); }
function saveStock() { store('stock', stock); }
function theme() { var t = THEMES[set.theme]; document.documentElement.setAttribute('data-theme', set.theme); document.querySelector('meta[name=theme-color]').content = t[1]; if (N && N.theme) N.theme(t[1], t[2]); }
theme();
var settles = {}; (function (s) { Object.keys(s).forEach(function (d) { var x = normSettle(d, s[d]); if (x) settles[d] = x; }); })(obj(load('settle', {})));
var loadedM = load('moves', []), moves = (Array.isArray(loadedM) ? loadedM : []).map(normMove).filter(Boolean); (function (s) { if (Object.keys(settles).filter(function (d) { return moveOld(d, s[d]); }).length) { saveMoves(); store('settle', settles); } })(obj(load('settle', {})));
var loadedU = load('units', []), units = (Array.isArray(loadedU) ? loadedU : []).map(normUnit).filter(Boolean);
function saveNotes() { store('notes', notes); }
function saveRecs() { store('records', recs); }
function active() { return recs.filter(function (r) { return r.status === 'active'; })[0] || null; }

/* ---------- 部品（文字は必ず textContent で入れる） ---------- */
function h(tag, a) {
  var e = document.createElement(tag); a = a || {};
  Object.keys(a).forEach(function (k) { if (a[k] == null || a[k] === false) return; if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), a[k]); else if (k === 'value') e.value = a[k]; else e.setAttribute(k, a[k] === true ? '' : a[k]); });
  for (var i = 2; i < arguments.length; i++) add(e, arguments[i]); return e;
}
function add(e, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(e, x); }); else e.appendChild(c.nodeType ? c : document.createTextNode(c)); }
function fmt(n) { return Math.round(n).toLocaleString('ja-JP'); }
function sign(n) { return n == null ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n)); }
function val(n, unit) { return h('span', { class: n < 0 ? 'neg num' : n > 0 ? 'pos num' : 'num' }, sign(n) + (n == null ? '' : unit)); }
function rate(G, n) { return n > 0 && G > 0 ? '1/' + (G / n).toFixed(G / n < 100 ? 2 : 0) : '—'; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function today() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function hm() { var d = new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
var tt; function toast(m) { var t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 2600); }
// 数えたボタンの色で画面全体を光らせる。続けて押したときは点滅させず、色をつけたままにする（激しい点滅を避けるため）
var fl = null, flT = 0, flAt = 0; function flash(c) {
  if (!set.flash || document.visibilityState === 'hidden') return;
  var now = Date.now(), hold = now - flAt < 400 ? 400 : 80; flAt = now;
  if (!fl && !(N && N.flash)) { fl = h('div', { id: 'flash', 'aria-hidden': 'true' }); document.body.appendChild(fl); }
  if (c === '#24262c' && set.theme === 'dark') c = '#aeb4c0'; // 黒い画面では黒が見えないので銀色にする
  if (!fl) return N.flash(c, hold);
  clearTimeout(flT);  fl.style.background = c; fl.className = 'on'; flT = setTimeout(function () { fl.className = ''; }, hold);
}
function buzz(ms) { if (!set.vibrate) return; if (N) N.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); }
function btn(t, fn, cls) { return h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: fn }, t); }
function field(o) {
  var i = o.options ? h('select', {}, o.options.map(function (x) { return h('option', { value: x[0] }, x[1]); })) : h(o.area ? 'textarea' : 'input', { type: o.area ? null : o.type || 'text', inputmode: o.mode || (o.type === 'number' && o.min != null ? 'numeric' : null), step: o.step || (o.type === 'number' ? '1' : null), min: o.min, placeholder: o.ph, list: o.list, maxlength: o.type ? null : 200 });
  if (o.value != null) i.value = o.value;
  if (o.on) i.addEventListener('input', o.on);
  var l = h('label', { class: 'f' + (o.full ? ' full' : '') }, o.label, i); l.input = i; return l;
}
function check(t, v) { var i = h('input', { type: 'checkbox' }); i.checked = v; var l = h('label', { class: 'c' }, i, t); l.input = i; return l; }
function num(f) { return Logic.num(f.input.value); }
var lastFocus, onShut = null;
function shut() { var f = onShut; onShut = null; if (f) f(); } // 開いていたシートの後始末（保存せずに閉じた写真の削除）
function sheet(title, body, foot) {
  shut();
  var s = $('sheet'); if (s.hidden) lastFocus = document.activeElement;
  s.textContent = ''; s.hidden = false;
  s.appendChild(h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, title, btn('閉じる', close)), h('div', { class: 'body' }, body), foot && h('footer', {}, foot)));
  s.querySelector('header button').focus({ preventScroll: true });
}
function close() { shut(); $('sheet').hidden = true; $('sheet').textContent = ''; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); }
$('sheet').addEventListener('click', function (e) { if (e.target === this) close(); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!$('viewer').hidden) viewer.shut(); else if (!$('picker').hidden) picker.shut(); else close(); } });
/* ---------- 選択画面（検索つき） ---------- */
function recent(key, extra) { var s = []; recs.concat(extra || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (r) { if (r[key] && s.indexOf(r[key]) < 0) s.push(r[key]); }); return s; }
// o: {title, tabs:[[key,label]], tab, items(key)->[{v,t,s}], all()->items, custom:{label,make}, none, on(v)}
function picker(o) {
  var p = $('picker'), tab = o.tab, q = '', back = document.activeElement, chips = h('div', { class: 'chips' }), list = h('div', { class: 'body' });
  function done(v) { shut(); o.on(v); }
  function shut() { p.hidden = true; p.textContent = ''; if (back && back.isConnected) back.focus({ preventScroll: true }); }
  var inp = h('input', { class: 'search', type: 'search', placeholder: o.ph || '名前で検索', 'aria-label': o.ph || '名前で検索', enterkeyhint: 'search' }); inp.addEventListener('input', function () { q = inp.value.trim(); draw(); });
  function move(t) { tab = t; draw(); list.scrollTop = 0; }
  function row(x) { // head=見出し、go=別の一覧へ、act=その場の操作、fav=お気に入りの切り替えつき
    if (x.head) return h('h3', {}, x.head);
    var b = h('button', { type: 'button', class: 'opt' + (x.go || x.act ? ' go' : ''), onclick: function () { if (x.go) move(x.go); else if (x.act) { x.act(); draw(); } else done(x.v); } }, x.t, x.s && h('small', {}, x.s));
    return x.fav ? h('div', { class: 'optrow' }, b, star(x.v)) : b;
  }
  function draw() {
    chips.hidden = !!q; chips.style.display = q ? 'none' : ''; chips.textContent = ''; o.tabs.forEach(function (x) { chips.appendChild(h('button', { type: 'button', 'aria-pressed': String(x[0] === tab.split(':')[0]), onclick: function () { move(x[0]); } }, x[1])); });
    var it = q ? o.all().filter(function (x) { return x.k ? Logic.hitKey(x.k(), q) : Logic.hit(x.t + ' ' + (x.s || ''), q); }) : o.items(tab), cap = 80; list.textContent = '';
    if (o.none && !q) list.appendChild(h('button', { type: 'button', class: 'opt', onclick: function () { done(''); } }, o.none));
    function more(from) { it.slice(from, from + cap).forEach(function (x) { list.appendChild(row(x)); }); if (it.length > from + cap) { var b = btn('さらに表示（残り' + (it.length - from - cap) + '件）', function () { b.remove(); more(from + cap); }, 'wide gap'); list.appendChild(b); } else list.appendChild(tail()); }
    function tail() { return h('div', { class: 'gap' }, !it.length && h('p', { class: 'sub' }, q ? '見つかりません。' : o.empty || '該当するものがありません。'), q ? btn('「' + q.slice(0, 40) + '」を入力して使う', function () { done(o.custom(q.slice(0, 60))); }, 'wide') : h('p', { class: 'note' }, o.hint)); }
    more(0);
  }
  p.textContent = ''; p.hidden = false; p.appendChild(h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title }, h('header', {}, o.title, btn('閉じる', shut)), h('div', { class: 'head' }, inp, chips), list));
  picker.shut = shut; draw(); p.querySelector('header button').focus({ preventScroll: true });
}
$('picker').addEventListener('click', function (e) { if (e.target === this) picker.shut(); });
/* ---------- ホール（全国）・地域・お気に入り ---------- */
function isFav(n) { return set.favs.indexOf(n) >= 0; }
function favSet(n, on) { set.favs = set.favs.filter(function (x) { return x !== n; }); if (on) set.favs.push(n); store('settings', set); }
function star(n) {
  var b = h('button', { type: 'button', class: 'star', onclick: function () { favSet(n, !isFav(n)); upd(); toast(isFav(n) ? 'お気に入りに入れました' : 'お気に入りから外しました'); } });
  function upd() { var f = isFav(n); b.textContent = f ? '★' : '☆'; b.setAttribute('aria-pressed', String(f)); b.setAttribute('aria-label', n + (f ? 'をお気に入りから外す' : 'をお気に入りに入れる')); } upd(); return b;
}
// 自分の地域。設定していなければ、最後に打った店の市区町村を使う
function area() { if (set.area) return set.area; var x = recent('hall', notes).map(hallOf).filter(Boolean)[0]; return x ? { p: x.pref, c: x.grp } : null; }
function inArea(x, a) { return !!a && x.pref === a.p && (!a.c || x.city === a.c || x.grp === a.c); }
function areaName(a) { return a.c || a.p; }
function setArea(a) { set.area = a; store('settings', set); }
function tally(L, key) { var g = {}, o = []; L.forEach(function (x) { if (!Object.prototype.hasOwnProperty.call(g, x[key])) { g[x[key]] = 0; o.push(x[key]); } g[x[key]]++; }); return o.map(function (k) { return [k, g[k]]; }); }
function pickHall(cur, none, on) {
  var rc = recent('hall', notes.concat(stock.map(function (x) { return { hall: x.hall, date: x.at }; }))), a = area(), hand = function (n) { return { v: n, t: n, s: '手入力した店', fav: true }; };
  var as = function (x) { return { v: x.name, t: x.name, s: x.pref + x.addr, fav: true, k: function () { return x.key || (x.key = Logic.norm(x.name + '|' + x.pref + x.addr)); } }; }, one = function (n) { return hallOf(n) ? as(hallOf(n)) : hand(n); };
  var top = function (L) { return L.slice().sort(function (x, y) { return isFav(y.name) - isFav(x.name); }); };
  var mine = function (p, c) { var t = c || p; if (set.area && set.area.p === p && set.area.c === c) return { head: t + 'は自分の地域に設定しています' }; return { t: '「' + t + '」を自分の地域にする', act: function () { a = { p: p, c: c }; setArea(a); toast('自分の地域を' + t + 'にしました'); } }; };
  picker({ title: 'ホールを選ぶ', ph: LIST ? '店名・地名で全国から検索' : '店名を入力', empty: '店名を上の欄に入れると使えます。', get tabs() { return [['m', 'マイホール']].concat(LIST ? (a ? [['p', a.p]] : []).concat([['a', '全国']]) : []); }, tab: !LIST || rc.length || a || set.favs.length ? 'm' : 'a', none: none, on: on, custom: function (q) { return q; },
    items: function (k) {
      var q = k.split(':'), r = [];
      if (q[0] === 'm') {
        var R = rc.filter(function (n) { return !isFav(n); }).slice(0, 5), L = HL.filter(function (x) { return inArea(x, a) && !isFav(x.name) && R.indexOf(x.name) < 0; });
        if (set.favs.length) r = r.concat({ head: '★ お気に入り' }, set.favs.map(one)); if (R.length) r = r.concat({ head: '最近の店' }, R.map(one));
        return r.concat(a ? [{ head: areaName(a) + 'の店' }].concat(L.map(as)) : LIST ? [{ t: '地域を選ぶ', s: '都道府県と市区町村から探せます', go: 'a' }] : []);
      }
      if (q[0] === 'p') q = ['p', a.p].concat(q.slice(1));
      if (!q[1]) return tally(HL, 'pref').map(function (x) { return { t: x[0], s: x[1] + '店', go: 'a:' + x[0] }; });
      var P = HL.filter(function (x) { return x.pref === q[1]; }), base = q[0] === 'p' ? 'p' : 'a:' + q[1];
      if (!q[2]) return (q[0] === 'a' ? [{ t: '← 都道府県を選び直す', go: 'a' }] : []).concat(mine(q[1], ''), { head: '市区町村' }, tally(P, 'grp').map(function (x) { return { t: x[0], s: x[1] + '店', go: base + ':' + x[0] }; }));
      return [{ t: '← 市区町村を選び直す', go: base }, mine(q[1], q[2]), { head: q[2] + 'の店' }].concat(top(P.filter(function (x) { return x.grp === q[2]; })).map(as));
    },
    all: function () { var rank = function (x) { return isFav(x.name) ? 0 : inArea(x, a) ? 1 : a && x.pref === a.p ? 2 : 3; }; return set.favs.concat(rc).filter(function (n, i, z) { return !hallOf(n) && z.indexOf(n) === i; }).map(hand).concat(HL.map(function (x) { return [rank(x), x]; }).sort(function (x, y) { return x[0] - y[0]; }).map(function (x) { return as(x[1]); })); },
    hint: !LIST ? '☆を押すとお気に入りに入り、一番上に出ます。店名を検索欄に入れると使えます。一度使った店は「最近の店」に出ます。' : '☆を押すとお気に入りに入り、一番上に出ます。一覧にない店は、名前を検索欄に入れるとそのまま使えます（' + CATALOG_ASOF.replace(/-/g, '/') + ' 時点の一覧）。' });
}
function hallPrefs() { // 設定画面の「ホール」
  var box = h('div', {}); draw(); return box;
  function draw() {
    box.textContent = ''; var a = area(), P = a ? HL.filter(function (x) { return x.pref === a.p; }) : [], cs = [['', '全域']];
    tally(P, 'grp').forEach(function (g) { cs.push([g[0], g[0]]); var w = tally(P.filter(function (x) { return x.grp === g[0]; }), 'city'); if (w.length > 1 || w[0][0] !== g[0]) w.forEach(function (x) { cs.push([x[0], '　' + x[0]]); }); });
    add(box, [LIST && h('div', { class: 'grid2' }, field({ label: '都道府県', options: [['', '未設定']].concat(tally(HL, 'pref').map(function (x) { return [x[0], x[0]]; })), value: a ? a.p : '', on: function (e) { setArea(e.target.value ? { p: e.target.value, c: '' } : null); draw(); } }), a && field({ label: '市区町村', options: cs, value: a.c, on: function (e) { setArea({ p: a.p, c: e.target.value }); draw(); } })),
      LIST && h('p', { class: 'note' }, set.area || !a ? 'ホールを選ぶときに、この地域の店が上に出ます。' : '未設定のため、最後に打った店の地域を使っています。'),
      h('h3', {}, 'お気に入りの店'), set.favs.map(function (n, i) { var x = hallOf(n); return h('div', { class: 'favrow' }, h('span', { class: 'grow' }, n, h('small', {}, x ? x.pref + x.city : '手入力した店')), i > 0 && h('button', { type: 'button', class: 'btn', 'aria-label': n + 'を上へ', onclick: function () { set.favs.splice(i, 1); set.favs.splice(i - 1, 0, n); store('settings', set); draw(); } }, '↑'), h('button', { type: 'button', class: 'btn', 'aria-label': n + 'をお気に入りから外す', onclick: function () { favSet(n, false); draw(); } }, '外す')); }),
      !set.favs.length && h('p', { class: 'note' }, 'まだありません。よく行く店を入れておくと、一番上に出ます。'), h('div', { class: 'gap' }, btn('お気に入りの店を追加', function () { pickHall('', null, function (v) { favSet(v, true); draw(); }); }, 'wide'))]);
  }
}
// スロットとパチンコの切り替え。選んだほうは覚えておき、「カウント」と「収支」で共通に使う
// all=収支の画面だけに出す「合計」。稼働などで使う set.mode は変えずに、set.all で覚える
function modes(fn, all) {
  var cur = all && set.all ? 't' : set.mode;
  return h('div', { class: 'modes' + (all ? ' m3' : ''), role: 'group', 'aria-label': all ? 'スロット、パチンコ、合計の切り替え' : 'スロットとパチンコの切り替え' }, [['s', 'スロット', 't-play'], ['p', 'パチンコ', 't-pachi']].concat(all ? [['t', '合計', 't-sum']] : []).map(function (x) {
    return h('button', { type: 'button', 'aria-pressed': String(cur === x[0]), onclick: function () { if (cur === x[0]) return; if (all) set.all = x[0] === 't'; if (x[0] === 't') store('settings', set); else setMode(x[0] === 'p'); (fn || render)(); } }, h('i', { class: 'ti ' + x[2], 'aria-hidden': 'true' }), h('span', {}, x[1]), h('i', { class: 'ti wm ' + x[2], 'aria-hidden': 'true' }));
  }));
}
function kindTag(p) { return h('span', { class: 'ktag' }, h('i', { class: 'ti ' + (p ? 't-pachi' : 't-play'), 'aria-hidden': 'true' }), p ? 'パチンコ' : 'スロット'); }
// 収支の画面で見ている記録。合計のときは両方
function shown() { return set.all ? bookRecs(false).concat(bookRecs(true)) : bookRecs(set.mode === 'p'); }
function yenSum(L) { var y = 0, c = 0; L.forEach(function (r) { var v = r.status === 'done' ? yenOf(r) : null; if (v != null) { y += v; c++; } }); return c ? y : null; }
function setMode(p) { set.mode = p ? 'p' : 's'; store('settings', set); }
function kindRecs(p) { return recs.filter(function (r) { return r.p === p; }); }
/* ---------- グループ管理 ---------- */
// 打ち手。記録の who が空なら自分（親）。外したメンバーは off にして、過去の記録に名前を残す
function whoName(id) { if (!id) return '自分'; var m = set.members.filter(function (x) { return x.id === id; })[0]; return m ? m.n : 'メンバー'; }
function whoTag(r) { return set.group || r.who ? whoName(r.who) : ''; }
function whoList(used) { return [''].concat(set.members.filter(function (x) { return !x.off || used && used(x.id); }).map(function (x) { return x.id; })); }
function whoField(v, on) { // グループ管理がOFFのときは出さず、元の打ち手をそのまま返す
  v = v || ''; var L = whoList(function (id) { return id === v; }); if (L.indexOf(v) < 0) L.push(v);
  if (!set.group && !v || L.length < 2) return { el: null, get: function () { return v; } };
  var f = field({ label: '打ち手', full: true, options: L.map(function (id) { return [id, whoName(id)]; }), value: v, on: function (e) { if (on) on(e.target.value); } }); return { el: f, get: function () { return f.input.value; } };
}
var bookWho = '*'; function bookRecs(p) { return kindRecs(p).filter(function (r) { return !set.group || bookWho === '*' || r.who === bookWho; }); }
function whoChips() {
  var L = whoList(function (id) { return recs.some(function (r) { return r.who === id; }); }); if (bookWho !== '*' && L.indexOf(bookWho) < 0) bookWho = '*'; if (!set.group || L.length < 2) return null;
  return h('div', { class: 'chips who', role: 'group', 'aria-label': '打ち手で絞り込む' }, ['*'].concat(L).map(function (id) { return h('button', { type: 'button', 'aria-pressed': String(bookWho === id), onclick: function (e) { var x = e.currentTarget.parentNode.scrollLeft; bookWho = id; render(); var c = document.querySelector('.chips.who'); if (c) c.scrollLeft = x; } }, id === '*' ? '全体' : whoName(id)); }));
}
function groupBox() { // 設定画面の「グループ管理」。押すとすぐ保存する
  var box = h('div', {}); draw(); return box;
  function put() { store('settings', set); draw(); }
  function clash(n, x) { return n === '自分' || set.members.some(function (y) { return y !== x && !y.off && y.n === n; }); }
  function draw() {
    box.textContent = ''; var c = check('グループ管理を使う', set.group); c.input.onchange = function () { set.group = c.input.checked; bookWho = '*'; put(); };
    add(box, [h('h2', {}, 'グループ管理'), c, h('p', { class: 'note' }, '複数人の稼働を、このスマホ1台でまとめて記録し、軍資金の預かりと精算を管理できます。OFFにしても、メンバーや記録は消えません。')]); if (!set.group) return;
    var f = field({ label: '追加するメンバーの名前', ph: '例：佐藤' }), o = field({ label: '精算の文章に出す自分の呼び名', value: set.oya }); f.input.maxLength = o.input.maxLength = 12; f.classList.add('grow');
    o.input.addEventListener('change', function () { set.oya = o.input.value.trim() || '親'; store('settings', set); });
    add(box, [set.members.filter(function (x) { return !x.off; }).map(function (x) { return h('div', { class: 'favrow' }, h('span', { class: 'grow' }, x.n), h('button', { type: 'button', class: 'btn', 'aria-label': x.n + 'の名前を変える', onclick: function () { rename(x); } }, '名前'), h('button', { type: 'button', class: 'btn', 'aria-label': x.n + 'を外す', onclick: function () { drop(x); } }, '外す')); }),
      h('div', { class: 'row gap', style: 'align-items:flex-end' }, f, btn('追加', function () {
        var n = f.input.value.trim(); if (!n) return toast('名前を入力してください'); if (clash(n)) return toast('同じ名前がすでにあります'); if (set.members.length >= 50) return toast('登録できるのは50人までです');
        var old = set.members.filter(function (x) { return x.off && x.n === n; })[0]; if (old) old.off = false; else set.members.push({ id: uid(), n: n, off: false }); put(); toast(n + 'を追加しました');
      }, 'main')), h('div', { class: 'gap' }, o)]);
  }
  function rename(x) { var f = field({ label: '名前', value: x.n }); f.input.maxLength = 12; sheet('名前を変える', f, btn('保存する', function () { var n = f.input.value.trim(); if (!n) return toast('名前を入力してください'); if (clash(n, x)) return toast('同じ名前がすでにあります'); x.n = n; close(); put(); }, 'main')); }
  function drop(x) {
    var n = recs.filter(function (r) { return r.who === x.id; }).length, st = Object.keys(settles).some(function (d) { var s = settles[d]; return x.id in s.ps || s.sv && x.id in s.sv; }) || moves.some(function (m) { return m.who === x.id; });
    sheet(x.n + 'を外しますか？', h('p', {}, n || st ? 'これからの記録では選べなくなります。過去の記録と精算は、名前と一緒に残ります。同じ名前で追加し直すと元に戻ります。' : 'メンバーの一覧から外します。'), [btn('やめる', close), btn('外す', function () { if (n || st) x.off = true; else set.members.splice(set.members.indexOf(x), 1); close(); put(); }, 'danger')]);
  }
}
function out(m) { return m.date <= today(); }
function msub(m, u) { return [m.maker, m.date && '導入 ' + m.date.slice(0, 7).replace('-', '/'), u].filter(Boolean).join('　'); }
// kind: 's'=スロットだけ、'p'=パチンコだけ、なし=両方（メモ）
function pickMachine(hall, none, on, kind) {
  var hl = kind === 'p' ? null : hallOf(hall), here = hl && Object.keys(hl.units).length ? hl : null, skip = {}, B = Object.keys(CATM).map(function (k) { return CATM[k]; }).filter(out), PA = B.filter(function (m) { return m.pachi; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }), A = kind === 'p' ? PA : B.filter(function (m) { return !m.pachi; });
  if (kind) { recs.forEach(function (r) { if (r.p !== (kind === 'p')) skip[r.machine] = 1; }); kindRecs(kind === 'p').forEach(function (r) { delete skip[r.machine]; }); }
  var rc = recent('machine', notes).filter(function (i) { return !skip[i] && i !== 'c:機種未入力' && (!kind || mach(i).custom || !!mach(i).pachi === (kind === 'p')); });
  var as = function (m) { var u = here && here.units[m.id]; return { v: m.id, t: m.name, s: msub(m, u ? 'この店 ' + u + '台' : m.n ? '全国 ' + fmt(m.n) + '店' : m.pachi ? (m.sets ? '設定付き　' : '') + m.prob : m.custom ? '手入力した機種' : '') }; };
  var by = function (f) { return function (a, b) { return f(b) - f(a) || (a.date < b.date ? 1 : -1); }; }, pop = by(function (m) { return m.n; }), inHere = by(function (m) { return (here ? here.units[m.id] * 1e5 || 0 : 0) + m.n; });
  picker({ title: '機種を選ぶ', tabs: (here ? [['h', 'この店の設置機種']] : []).concat(rc.length ? [['r', '最近']] : [], kind === 'p' ? [['s', '設定付き'], ['n', '新しい順']] : (LIST ? [['c', '設置店が多い順']] : []).concat([['j', 'ジャグラー'], ['n', '新しい順']], kind ? [] : [['p', 'パチンコ']])), tab: here ? 'h' : rc.length ? 'r' : kind === 'p' ? 's' : LIST ? 'c' : 'n', none: none, on: on, custom: function (q) { return 'c:' + q; },
    items: function (k) { return (k === 'h' ? A.filter(function (m) { return here.units[m.id]; }).sort(inHere) : k === 'r' ? rc.map(function (i) { return mach(i); }) : k === 'c' ? A.filter(function (m) { return m.n; }).sort(pop) : k === 'j' ? A.filter(function (m) { return m.jug; }) : k === 's' ? A.filter(function (m) { return m.sets; }) : k === 'p' ? PA : A).map(as); },
    all: function () { return (kind === 'p' ? A : A.slice().sort(inHere)).concat(kind ? [] : PA).map(as).concat(rc.map(function (i) { return mach(i); }).filter(function (m) { return m.custom; }).map(as)); }, hint: '一覧にない機種は、名前を検索欄に入れるとそのまま使えます。' + (kind === 'p' ? '一覧は ' + CATALOG_ASOF.replace(/-/g, '/') + ' 時点です。' : LIST ? '設置状況は ' + CATALOG_ASOF.replace(/-/g, '/') + ' 時点です。' : '一度使った機種は「最近」に出ます。') });
}
// input.value で読み書きできる選択欄
function pickField(o) {
  var val = o.value || '', s = h('span', {}), b = h('button', { type: 'button', class: 'pickbtn', onclick: function () { o.open(val, function (v) { i.value = v; if (o.on) o.on(v); }); } }, s), l = h('label', { class: 'f' + (o.full ? ' full' : '') }, o.label, b);
  var i = { get value() { return val; }, set value(v) { val = v; var x = v ? o.show(v) : ''; s.textContent = x || o.ph; b.classList.toggle('empty', !x); b.setAttribute('aria-label', o.label + ' ' + (x || o.ph)); } }; i.value = val; l.input = i; return l;
}
function hallField(o) { return pickField({ label: 'ホール', value: o.value, full: o.full, ph: o.none ? '指定なし' : '選択', show: function (v) { return v; }, open: function (v, cb) { pickHall(v, o.none && '指定しない', cb); }, on: o.on }); }
function machField(o) { return pickField({ label: '機種', value: o.value, full: true, ph: o.none ? '指定なし' : '選択してください', show: function (v) { return mach(v, o.mn).name; }, open: function (v, cb) { pickMachine(o.hall(), o.none && '指定しない', cb, o.kind); }, on: o.on }); }

/* ---------- 画面切替 ---------- */
var tab = 'play', live = null, ctl = null; // ctl=稼働中の操作（小窓から使う）
var TABS = [['play', 'カウント'], ['book', '収支'], ['memo', 'メモ'], ['data', '機種'], ['set', '設定']];
function go(t) { tab = t; if (t === 'book') bookView = 'cal'; render(); }
function render() {
  live = ctl = hintLine = null; var v = $('view'), n = $('nav'); v.textContent = ''; n.textContent = '';
  TABS.forEach(function (t) { n.appendChild(h('button', { type: 'button', 'aria-current': t[0] === tab ? 'page' : null, onclick: function () { go(t[0]); } }, h('i', { class: 'ti t-' + t[0] }), t[1])); });
  ({ play: active() ? viewPlay : viewStart, data: viewData, book: viewBook, memo: viewMemo, set: viewSet })[tab](v);
  keepOn(); layout();
}
// 横向きの稼働画面だけ、ボタン中心の表示にする。画面自体の向きも見るのは、縦向きでキーボードが出ただけのときに切り替えないため
var wide = false; function layout() {
  var t = innerWidth > innerHeight && (N && N.turned ? N.turned() : screen.width > screen.height), w = t && tab === 'play' && !!active(), um = t && innerHeight < 520 && tab === 'memo' && memoTab === 'unit' && ud.v === 'map'; // um=色の表だけを大きく出す
  document.body.classList.toggle('umap', um); document.body.classList.toggle('land', w); document.body.classList.toggle('mini', !w && set.mini && tab === 'play' && !!active()); w = w || um; if (w !== wide) { wide = w; if (N && N.fullscreen) N.fullscreen(w); }
}
window.addEventListener('resize', layout); if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', layout);

var lock; function keepOn() {
  var a = active(), on = tab === 'play' && !!a && a.clock.running;
  if (N) N.keepOn(on);
  else if (navigator.wakeLock) { if (on && !lock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }, function () {}); else if (!on && lock) lock.release(); }
}

/* ---------- ブドウ逆算 ---------- */
var gr = { id: '', g: '', b: '', r: '', d: '', minus: false, aim: false };
function grapeBox() { // 入力と結果。入力はアプリを閉じるまで覚えておく
  if (!Logic.machine(gr.id)) { var l = recs.filter(function (r) { return Logic.machine(r.machine); }).pop(); gr.id = l ? l.machine : 'my5'; }
  var res = h('div', { 'aria-live': 'polite' }), f = {
    id: field({ label: '機種', full: true, options: MACHINES.map(function (m) { return [m.id, m.name]; }), value: gr.id, on: read }),
    g: field({ label: '総回転数', type: 'number', min: 0, value: gr.g, on: read, ph: '例 6000' }), d: field({ label: '差枚（台全体）', type: 'number', min: 0, value: gr.d, on: read, ph: '例 500' }),
    b: field({ label: 'BIG回数', type: 'number', min: 0, value: gr.b, on: read }), r: field({ label: 'REG回数', type: 'number', min: 0, value: gr.r, on: read })
  };
  function read() { Object.keys(f).forEach(function (k) { gr[k] = f[k].input.value; }); draw(); }
  function two(label, key, a) { var s = h('div', { class: 'seg', role: 'group', 'aria-label': label }, a.map(function (x) { return h('button', { type: 'button', 'aria-pressed': String(gr[key] === x[0]), onclick: function () { gr[key] = x[0]; Array.prototype.forEach.call(s.children, function (b, i) { b.setAttribute('aria-pressed', String(a[i][0] === x[0])); }); draw(); } }, x[1]); })); return s; }
  function draw() {
    res.textContent = ''; var m = Logic.machine(gr.id), G = Logic.num(gr.g), B = Logic.num(gr.b), R = Logic.num(gr.r), D = Logic.num(gr.d), say = function (t) { add(res, h('p', { class: 'sub gap' }, t)); };
    if (G == null || B == null || R == null || D == null) return say('総回転数・差枚・BIG・REGをすべて入れると、結果が出ます。');
    if (!(G > 0) || B < 0 || R < 0 || B + R > G) return say('回転数とボーナス回数を確認してください。');
    if (gr.minus) D = -Math.abs(D);
    var calc = function (dd, aim) { return Logic.reverse(gr.id, { games: G, big: B, reg: R, diff: D + dd, aim: aim }); }, one = function (x) { return x ? '1/' + x.den.toFixed(2) : '—'; }, e = calc(0, gr.aim), near = function (x) { return x ? '設定' + Logic.nearest(m.grape, x.den) : '—'; };
    if (!e || e.den < 4.5 || e.den > 9) return say('ふつうは出ない値になりました。差枚のプラス・マイナスと、回転数・ボーナス回数を確認してください。');
    add(res, [h('div', { class: 'tiles' }, [['ブドウ確率', one(e)], ['ブドウの回数', '約' + fmt(e.n) + '回'], ['一番近い設定', near(e)]].map(function (t) { return h('div', { class: 'tile' }, h('small', {}, t[0]), h('b', {}, t[1])); })),
      h('p', { class: 'note' }, '同じ設定でも、' + fmt(G) + '回転では偶然で ±' + e.sd.toFixed(2) + ' ほどぶれます（3回に2回はこの幅に収まります）。' + (G < 3000 ? '回転数が少ないので、設定の目安にはなりません。' : '')),
      h('h2', {}, '差枚を読み違えていたら'), table(['差枚', 'チェリー狙い', '適当押し'], [-200, -100, 0, 100, 200].map(function (x) { return [sign(D + x) + '枚', one(calc(x, true)), one(calc(x, false))]; })),
      h('h2', {}, m.short + 'の設定別ブドウ確率'), table(S6, [m.grape.map(function (x) { return '1/' + x.toFixed(2); })]),
      REVERSE_NOTE[gr.id] && h('p', { class: 'note' }, REVERSE_NOTE[gr.id])]);
  }
  draw();
  return [h('div', { class: 'grid2' }, f.id, f.g, f.d, f.b, f.r), h('div', { class: 'gap' }, two('差枚のプラス・マイナス', 'minus', [[false, '差枚はプラス'], [true, '差枚はマイナス']]), two('打ち方', 'aim', [[false, '適当押し'], [true, 'チェリー狙い']])), res,
    h('p', { class: 'note' }, '差枚は、その日の打ち始めからの台全体の数字を入れてください（自分だけの差枚ではありません）。グラフから読んだおおよその枚数でも計算できます。'),
    h('p', { class: 'note' }, 'ベル・ピエロの取りこぼしなど打ち手の差で結果がずれるため、台選びの目安です。稼働中の設定推測には使いません。計算の条件は、ガリぞうさんのブドウシミュレータの答えに合わせています（本人が作成・監修したものではありません）。'),
    btn('入力を消す', function () { gr.g = gr.b = gr.r = gr.d = ''; gr.minus = false; ['g', 'b', 'r', 'd'].forEach(function (k) { f[k].input.value = ''; }); f.g.input.focus(); if ($('sheet').hidden) render(); else sheet('ブドウ逆算', grapeBox()); }, 'gap')];
}
function grapeSheet(n) { // 開始画面・機種の詳細から。前と違う台なら、前の差枚は使わない
  if (['id', 'g', 'b', 'r'].some(function (k) { return n[k] != null && String(n[k]) !== String(gr[k]); })) { gr.d = ''; gr.minus = false; Object.keys(n).forEach(function (k) { gr[k] = n[k]; }); }
  sheet('ブドウ逆算', grapeBox());
}

/* ---------- 稼働開始 ---------- */
function viewStart(v) {
  var P = set.mode === 'p', last = kindRecs(P).pop() || {}, f = {
    date: field({ label: '日付', type: 'date', value: today() }), hall: hallField({ value: last.hall || set.favs[0], on: function (v) { m.hall(v); } }),
    machine: machField({ value: last.machine === 'c:機種未入力' ? '' : last.machine, mn: last.mn, hall: function () { return f.hall.input.value; }, on: kind, kind: set.mode }),
    no: field({ label: '台番号', mode: 'numeric', ph: '任意' }), pre: field({ label: '現在の回転数', type: 'number', min: 0, ph: '0' }),
    pb: field({ label: '現在のBIG回数', type: 'number', min: 0, ph: '任意' }), pr: field({ label: '現在のREG回数', type: 'number', min: 0, ph: '任意' })
  };
  var why = whyBox(''), m = moneyFields({ status: 'active', p: P }, { hall: f.hall.input.value, fresh: true }), bonus = h('div', { class: 'grid2 gap' }, f.pb, f.pr), bn = h('p', { class: 'note' }), gb = h('div', { class: 'gap' }, btn('この台のブドウを逆算', function () { grapeSheet({ id: f.machine.input.value, g: f.pre.input.value, b: f.pb.input.value, r: f.pr.input.value }); }, 'wide'));
  var wf = whoField('', function (v) { m.who(v); });
  function kind() { var j = Logic.machine(f.machine.input.value); gb.style.display = bonus.style.display = j ? '' : 'none'; f.pre.style.display = P ? 'none' : ''; bn.textContent = P ? '' : '回転数はデータカウンターの数字です。' + (j ? 'BIG・REG回数も入れると、着席前のデータも推定に使います。' : ''); }
  kind();
  function start() {
    if (!f.machine.input.value) return toast('機種を選んでください');
    if (!f.date.input.value) return toast('日付を入力してください');
    var jug = Logic.machine(f.machine.input.value), pre = int(f.pre.input.value, 0), pb = jug ? int(f.pb.input.value, null) : null, pr = jug ? int(f.pr.input.value, null) : null;
    if ((pb == null) !== (pr == null)) return toast('BIG回数とREG回数は両方入力してください');
    if ((pb || 0) + (pr || 0) > pre) return toast('ボーナス回数が回転数より多くなっています');
    if (m.bad()) return toast(m.bad());
    var r = normRec(Object.assign({ status: 'active', p: P, date: f.date.input.value, who: wf.get(), hall: f.hall.input.value, machine: f.machine.input.value, mn: last.mn, no: f.no.input.value.trim(), why: why.get(), start: hm(), preGames: pre, preBig: pb, preReg: pr, clock: { base: 0, since: Date.now(), running: !P } }, m.get())); stInit(r);
    recs.push(r); saveRecs(); buzz(30); render();
  }
  v.appendChild(h('div', { class: 'scroll' }, modes(), h('h1', {}, '稼働を始める'),
    h('div', { class: 'grid2' }, wf.el, f.date, f.hall, f.machine, f.no, f.pre), bonus, bn, gb, why.el,
    !P && [h('h2', {}, '収支（後でも入力できます）'), m.el],
    h('div', { class: 'gap' }, btn('稼働開始', start, 'main wide')), h('p', { class: 'note' }, P ? '稼働中は「初当り」と「1,000円」を押して数えます。回転数は、当たったときや席を立つときに足してください。' : '開始すると' + set.sec + '秒ごとに1回転進み、収支に自動で記録されます。')));
}

/* ---------- 稼働中 ---------- */
function data(r, G) { return { games: G, grape: r.c.grape, cherry: r.c.cherry, sBig: r.c.sBig, cBig: r.c.cBig, uBig: r.c.uBig, sReg: r.c.sReg, cReg: r.c.cReg, uReg: r.c.uReg, preGames: r.preGames, preBig: r.preBig, preReg: r.preReg, useGrape: r.useGrape, useCherry: r.useCherry }; }
function bigs(r) { return r.c.sBig + r.c.cBig + r.c.uBig; }
function regs(r) { return r.c.sReg + r.c.cReg + r.c.uReg; }
function own(r) { return r.status === 'active' ? Math.floor(Logic.ownGames(r.clock, Date.now(), set.sec) + 1e-9) : r.games; }
function reclock(r, hold) { r.clock = Logic.anchor(r.clock, Date.now(), set.sec, hold || 0); }
// 6列の格子で、最後の段に余りが出ても隙間なく並べる
function span(i, n) { if (n === 4) return 3; var m = n % 3; return m && i >= n - m ? 6 / m : 2; }
function viewPlay(v) {
  var r = active(), m = Logic.machine(r.machine), ui = {}, shown = -1, any = !m;
  function press(k) {
    var bonus = !any && k !== 'grape' && k !== 'cherry', before = null;
    if (bonus) { var hold = /Big/.test(k) ? set.holdBig : set.holdReg; if (hold && r.clock.running) { before = r.clock; reclock(r, hold); } }
    else if (r.clock.running && r.clock.since > Date.now()) resume(); // 小役を数えた＝通常時に戻っている
    var S = any && r.st, e = { k: k, clock: before }, to = -1;
    if (S) { if (!Logic.stUse(r.k[k].n, r.k[k].u, S.n, S.c)) return; S.g = stG(r); e.s = S.c; e.g = S.g[S.c]; r.k[k].s[S.c]++; if (stAuto(r)) to = Logic.stNext(r.k[k].n, S.n, S.c); if (to >= 0) { e.a = to; e.t = own(r); S.c = to; toast('「' + S.n[to] + '」に切り替えました'); } }
    if (any) r.k[k].v++; else r.c[k]++; r.log.push(e); if (r.log.length > 300) r.log.shift(); buzz(bonus ? 45 : 18); saveRecs(); draw(true);
    flash(any ? COLORS[r.k[k].c][1] : getComputedStyle(document.documentElement).getPropertyValue('--' + (bonus ? /Big/.test(k) ? 'kbig' : 'kreg' : k)).trim());
  }
  function undo() {
    var l = r.log.pop(); if (!l) return toast('取り消せる操作がありません');
    var S = any && r.st, x = any && r.k[l.k];
    if (S && x) { var q = l.s || 0; if (x.s[q]) x.s[q]--; if (l.a != null && S.c === l.a) { S.g = stG(r); var d = Math.min(Math.max(0, own(r) - l.t), S.g[l.a]); S.g[l.a] -= d; S.g[q] += d; S.c = q; } }
    if (any) { if (x) x.v = Math.max(0, x.v - 1); if (S) stFix(r); } else r.c[l.k] = Math.max(0, r.c[l.k] - 1);
    if (l.clock && r.clock.running && l.clock.running) r.clock = l.clock;
    saveRecs(); draw(true); toast((S ? S.n[l.s || 0] + 'の' : '') + (any ? (r.k[l.k] || {}).n : LABEL[l.k]) + 'を1回取り消しました');
  }
  function resume() { r.clock = { base: Logic.ownGames(r.clock, Date.now(), set.sec), since: Date.now(), running: true }; saveRecs(); draw(true); }
  function toggle() {
    if (r.p) return addSpin(r);
    if (r.clock.running) r.clock = { base: Logic.ownGames(r.clock, Date.now(), set.sec), since: Date.now(), running: false };
    else r.clock = { base: r.clock.base, since: Date.now(), running: true };
    saveRecs(); draw(true); keepOn();
  }
  function state(i) { // 状態のボタン。いまの状態をもう一度押すと、その状態の数字を直せる
    var S = r.st; if (!S || !S.n[i]) return; if (S.c === i) return stEdit(r); S.g = stG(r); S.c = i; buzz(18); saveRecs(); draw(true);
  }
  ctl = { r: r, any: any, state: function (i) { if (r.st && r.st.c !== i) state(i); }, press: press, undo: undo, run: function () { if (r.clock.running && r.clock.since > Date.now()) resume(); else toggle(); } };
  v.appendChild(h('div', { class: 'vid' }, h('p', {}, '動画の小さな画面を、ここに重ねて置けます')));
  ui.name = h('b', {}, r.mn);
  v.appendChild(h('div', { class: 'top' }, h('div', { class: 'grow' }, ui.name, h('div', { class: 'sub' }, [r.who && whoName(r.who), r.hall, r.no && r.no + '番台', r.start + '〜'].filter(Boolean).join('　'))), btn('入力・修正', function () { editSheet(r); }), btn('終了', function () { endSheet(r); }, 'main')));
  ui.spin = h('strong', {}); ui.own = h('small', {}); ui.play = h('button', { type: 'button', class: 'play', onclick: toggle });
  var spinRow = h('div', { class: 'spin' }, h('button', { type: 'button', class: 'edit', 'aria-label': '回転数を修正', onclick: function () { spinSheet(r); } }, ui.spin, ui.own), btn('1つ戻す', undo), ui.play);
  // 横向き用の1行バー（縦向きでは隠れている）
  ui.lspin = h('strong', {}); ui.l1 = h('b', {}, r.mn); ui.l2 = h('span', {}, r.hall || ''); ui.lplay = h('button', { type: 'button', class: 'btn', onclick: toggle }); ui.lres = btn('再開', resume, 'main'); ui.lres.style.display = 'none';
  v.appendChild(h('div', { class: 'strip' }, h('button', { type: 'button', class: 'lspin', 'aria-label': '回転数を修正', onclick: function () { spinSheet(r); } }, ui.lspin, h('small', {}, '回転')), h('div', { class: 'info' }, ui.l1, ui.l2), ui.lres, btn('1つ戻す', undo), ui.lplay, btn('元の表示', function () { setMini(false); }, 'unmini'), btn('入力・修正', function () { editSheet(r); }, 'opt2'), btn('終了', function () { endSheet(r); }, 'main fin')));
  if (any && r.st) { ui.tab = h('div', { class: 'tw tight stt' }); spinRow = [spinRow, h('div', { class: 'grid2 gap' }, btn('切り替え忘れを直す', function () { stMove(r); }, 'low'), btn('動画を見ながら数える', videoSheet, 'low')), h('div', { class: 'gap' }, ui.tab)]; }
  else spinRow = [spinRow, h('div', { class: 'gap' }, btn('動画を見ながら数える', videoSheet, 'wide'))];
  if (any) {
    ui.keys = []; var mk = r.p ? {} : marks(r.machine);
    if (r.p) { ui.pr = h('b', {}); ui.ph = h('b', {}); }
    v.appendChild(h('div', { class: 'scroll' }, spinRow, r.p ? [h('div', { class: 'tiles two' }, h('div', { class: 'tile' }, h('small', {}, '1,000円あたり'), ui.pr), h('div', { class: 'tile' }, h('small', {}, '初当り確率'), ui.ph)), h('p', { class: 'note' }, (mach(r.machine).prob ? 'この機種の大当り確率は ' + mach(r.machine).prob + (mach(r.machine).sets ? '（設定1〜6）。1日の回転数では、初当りの回数から設定はほとんど見分けられません。' : '。') : '') + '1,000円ぶん打つたびに「現金」か「持ち玉」（' + fmt(r.lend) + '玉）を1回押すと、よく回る台かがわかります。')] : h('div', { class: 'gap' }, btn('カウンターの項目と色を変える', function () { keySheet(r.machine); }, 'wide'), h('div', { class: 'gap' }, btn(r.st ? '状態の分け方を変える' : '状態（CZ・AT中など）を分けて数える', function () { stSheet(r.machine); }, 'wide'))), r.k.some(function (x) { return mk[x.n]; }) && h('p', { class: 'note' }, '★は設定差があるとされる項目です。'), noteBox(r)));
    if (r.st) { ui.st = r.st.n.map(function (x, i) { var g = h('small', {}); return { g: g, b: h('button', { type: 'button', class: 's' + i, onclick: function () { state(i); } }, h('b', {}, x), g) }; }); ui.stw = h('div', { class: 'stw' }, h('div', { class: 'sts', role: 'group', 'aria-label': 'いまの状態', style: '--n:' + r.st.n.length }, ui.st.map(function (x) { return x.b; }))); v.appendChild(ui.stw); }
    v.appendChild(h('div', { class: 'pad any' + (r.k.length > 6 ? ' r3' : '') }, r.k.map(function (x, i) { var n = h('b', {}), s = h('small', {}); var kb = h('button', { type: 'button', class: 'key any' + (/BIG(?!中)/.test(x.n) ? ' gold' : ''), style: 'grid-column:span ' + span(i, r.k.length) + ';--kc:' + COLORS[x.c][1], 'aria-label': x.n + 'を1回数える', onclick: function () { press(i); } }, r.p ? null : pics(artOf(x.n)), h('span', {}, (mk[x.n] ? '★' : '') + x.n), n, s); ui.keys.push([n, s, kb]); return kb; })));
    live = drawAny; drawAny(true); return;
  }
  ui.holdT = h('span', { class: 'num' }); ui.hold = h('div', { class: 'hold' }, ui.holdT, btn('再開', resume));
  ui.best = h('strong', {}); ui.high = h('span', {}); ui.bars = [];
  var bars = h('div', { class: 'bars', role: 'img' }); ui.barBox = bars;
  for (var i = 0; i < 6; i++) { var em = h('em', {}), b = h('i', {}); ui.bars.push([em, b]); bars.appendChild(h('div', { class: i > 2 ? 'hi' : '' }, em, b, h('small', {}, '設定' + (i + 1)))); }
  ui.note = h('p', { class: 'note' }); ui.tiles = {}; var tiles = h('div', { class: 'tiles' });
  [['pay', '推定機械割'], ['exp', '期待差枚'], ['k', '今後1,000回転'], ['bt', 'BIG合計'], ['rt', 'REG合計'], ['tt', 'ボーナス合算']].forEach(function (t) { ui.tiles[t[0]] = h('b', {}); tiles.appendChild(h('div', { class: 'tile' }, h('small', {}, t[1]), ui.tiles[t[0]])); });
  ui.tb = h('tbody', {});
  v.appendChild(h('div', { class: 'scroll' }, spinRow, ui.hold,
    h('div', { class: 'verdict' }, ui.best, ui.high), bars, ui.note, tiles, h('p', { class: 'note' }, '機械割と期待差枚は、低い設定ほど多いとみなして控えめに見積もっています。'),
    h('h2', {}, '実測値と設定ごとの確率'), h('div', { class: 'tw tight' }, h('table', {}, h('thead', {}, h('tr', {}, ['項目', '実測', '設定1', '設定6', '近い設定'].map(function (x) { return h('th', {}, x); }))), ui.tb)), ui.un = h('p', { class: 'note' }), noteBox(r)));
  ui.keys = {}; v.appendChild(h('div', { class: 'pad' }, PAD.map(function (k) {
    var n = h('b', {}), s = h('small', {}); ui.keys[k] = [n, s];
    return h('button', { type: 'button', class: 'key ' + k, 'aria-label': LABEL[k] + 'を1回数える', onclick: function () { press(k); } }, pics(ART[k]), h('span', {}, LABEL[k]), n, s);
  })));
  function drawSpin(G) {
    if (r.p) { ui.spin.textContent = ui.lspin.textContent = fmt(G); ui.own.textContent = '通常時の回転数'; ui.play.textContent = ui.lplay.textContent = '回転を足す'; ui.play.className = 'play'; ui.lplay.className = 'btn'; return; }
    ui.spin.textContent = fmt(r.preGames + G); ui.own.textContent = r.preGames ? '回転（自分 ' + fmt(G) + '）' : '回転・タップで修正';
    ui.play.textContent = r.clock.running ? '一時停止' : '再開'; ui.play.className = 'play' + (r.clock.running ? '' : ' off');
    ui.lspin.textContent = ui.spin.textContent; ui.lplay.textContent = ui.play.textContent; ui.lplay.className = 'btn' + (r.clock.running ? '' : ' main');
  }
  function drawAny(force) { var G = own(r); if (force !== true && G === shown) return; shown = G; drawSpin(G); if (hintLine) hintLine();
    if (r.st) { var S = r.st, sg = stG(r); ui.stw.className = 'stw c' + S.c; ui.tab.className = 'tw tight stt c' + S.c; ui.tab.textContent = ''; ui.tab.appendChild(stTable(r)); ui.st.forEach(function (x, i) { x.g.textContent = fmt(sg[i]) + 'G'; x.b.setAttribute('aria-pressed', String(i === S.c)); });
      return r.k.forEach(function (x, i) { var on = Logic.stUse(x.n, x.u, S.n, S.c), y = ui.keys[i]; y[2].disabled = !on; y[2].classList.toggle('offk', !on); y[0].textContent = on ? x.s[S.c] : '使わない'; y[1].textContent = on ? rate(sg[S.c], x.s[S.c]) : ''; }); }
    r.k.forEach(function (x, i) { ui.keys[i][0].textContent = x.v; ui.keys[i][1].textContent = !r.p || !i ? rate(G, x.v) : i === 1 ? fmt(x.v * 1000) + '円' : fmt(x.v * r.lend) + '玉'; }); if (r.p) { var t = r.k[1].v + r.k[2].v; ui.pr.textContent = t && G ? (G / t).toFixed(1) + '回転' : '—'; ui.ph.textContent = rate(G, r.k[0].v); } }
  function draw(force) {
    if (any) return drawAny(force);
    var now = Date.now(), G = own(r), wait = r.clock.running ? Math.ceil((r.clock.since - now) / 1000) : 0;
    ui.hold.hidden = wait <= 0; ui.hold.style.display = wait > 0 ? '' : 'none'; if (wait > 0) ui.holdT.textContent = 'ボーナス中：あと' + wait + '秒で再開';
    ui.lres.style.display = wait > 0 ? '' : 'none'; ui.lplay.style.display = wait > 0 && set.mini && !wide ? 'none' : ''; // ボタンが2段になって押す位置がずれないように
    if (wait > 0) ui.l1.textContent = 'ボーナス中 あと' + wait + '秒'; else if (ui.best.textContent) ui.l1.textContent = ui.best.textContent;
    if (!force && G === shown) return; shown = G;
    drawSpin(G);
    var hi = hintOf(r), e = Logic.estimate(m, data(r, G), Logic.mask([1, 1, 1, 1, 1, 1], hi)), c = r.c, pre = r.preBig != null, T = G + (pre ? r.preGames : 0), B = bigs(r) + (r.preBig || 0), R = regs(r) + (r.preReg || 0);
    ui.best.textContent = T < 200 || hi === 6 ? hintName(hi) || '計測中' : '設定' + e.best + 'が最有力'; ui.high.textContent = '設定4以上 ' + (e.high * 100).toFixed(1) + '%';
    ui.l2.textContent = ui.high.textContent; if (wait <= 0) ui.l1.textContent = ui.best.textContent;
    var top = Math.max.apply(null, e.post); e.post.forEach(function (p, i) { ui.bars[i][0].textContent = (p * 100).toFixed(p < .0995 ? 1 : 0) + '%'; ui.bars[i][1].style.height = Math.max(2, p / top * 60) + 'px'; });
    ui.barBox.setAttribute('aria-label', '設定の確率 ' + e.post.map(function (p, i) { return '設定' + (i + 1) + ' ' + (p * 100).toFixed(1) + '%'; }).join('、'));
    var ns = []; if (hi) ns.push('「' + hintName(hi) + '」を反映しています。'); if (T < 2000 && hi !== 6) ns.push('回転数が少なく、まだ大きくぶれます。'); if (!e.usedGrape) ns.push(r.useGrape ? 'ブドウは数え始めると推定に入ります。' : 'ブドウは推定に使っていません。');
    if (!m.cherry) ns.push('この機種のチェリーは設定差が不明または無いため、推定には使いません。'); if (!m.sBig || !m.sReg) ns.push('この機種の' + (m.sBig ? 'REG' : m.sReg ? 'BIG' : 'BIG・REG') + 'は内訳の設定差が不明なため、単独・チェリー・不明のどれで数えても推定は同じです。'); ui.note.textContent = ns.join('');
    var two = function (el, n) { el.textContent = ''; add(el, [rate(T, n), h('small', {}, n + '回')]); };
    var pay = Logic.estimate(m, data(r, G), Logic.mask(Logic.CAUTIOUS, hi)).pay; ui.tiles.pay.textContent = pay.toFixed(1) + '%'; ui.tiles.exp.textContent = sign(Math.round(Logic.expectedDiff(pay, G))) + '枚'; ui.tiles.k.textContent = sign(Math.round(Logic.expectedDiff(pay, 1000))) + '枚';
    two(ui.tiles.bt, B); two(ui.tiles.rt, R); two(ui.tiles.tt, B + R);
    KEYS.forEach(function (k) { ui.keys[k][0].textContent = c[k]; ui.keys[k][1].textContent = rate(G, c[k]); });
    var ub = m.sBig && c.uBig, ur = m.sReg && c.uReg; ui.un.textContent = ub || ur ? '不明の' + (c.uBig + c.uReg) + '回は、BIG・REGの合計として推定に入れています。その分、単独とチェリーの実測は実際より低く出ます。' : '';
    ui.tb.textContent = ''; var cr = function (t, s) { return t.map(function (x, i) { return Logic.rest(x, s[i]); }); };
    var tot = m.big.map(function (x, i) { return 1 / (1 / x + 1 / m.reg[i]); });
    [['ブドウ', c.grape, G, m.grape, 2], ['非重複チェリー', c.cherry, G, m.cherry, 2], ['単独BIG', c.sBig, G, m.sBig, 0, ub], ['チェリーBIG', c.cBig, G, m.sBig && cr(m.big, m.sBig), 0, ub], ['単独REG', c.sReg, G, m.sReg, 0, ur], ['チェリーREG', c.cReg, G, m.sReg && cr(m.reg, m.sReg), 0, ur], ['BIG合計', B, T, m.big, 0], ['REG合計', R, T, m.reg, 0], ['ボーナス合算', B + R, T, tot, 0]].forEach(function (x) {
      var d = x[4], one = function (i) { return x[3] ? '1/' + x[3][i].toFixed(d) : '不明'; };
      ui.tb.appendChild(h('tr', {}, h('td', {}, x[0]), h('td', {}, rate(x[2], x[1])), h('td', { class: 'dim' }, x[3] ? one(0) : '—'), h('td', { class: 'dim' }, x[3] ? one(5) : '—'), h('td', {}, x[1] && !x[5] ? Logic.nearest(x[3], x[2] / x[1]) || '—' : '—')));
    });
  }
  live = draw; draw(true);
}
/* ---------- 状態の切り替え（通常・CZ・AT中など） ---------- */
function stAuto(r) { var o = set.states[r.machine]; return !o || o.a; }
function stTable(r) { // 状態ごとの一覧。いまの状態の列に色を付ける
  var S = r.st, g = stG(r), T = own(r), act = r.status === 'active', two = function (n, G) { return [String(n), h('small', {}, rate(G, n))]; };
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '項目'), S.n.map(function (x, i) { return h('th', { class: act && i === S.c ? 'cur' : null }, x); }), h('th', {}, '合計'))), h('tbody', {},
    r.k.map(function (x) { return h('tr', {}, h('td', {}, x.n), S.n.map(function (y, i) { return h('td', { class: act && i === S.c ? 'cur' : null }, x.s[i] || Logic.stUse(x.n, x.u, S.n, i) ? two(x.s[i], g[i]) : '・'); }), h('td', {}, two(x.v, T))); }),
    h('tr', {}, h('td', {}, 'ゲーム数'), S.n.map(function (y, i) { return h('td', { class: act && i === S.c ? 'cur' : null }, fmt(g[i])); }), h('td', {}, fmt(T)))));
}
function stEdit(r) { // いまの状態のゲーム数と回数を直す
  var S = r.st, c = S.c, g0 = stG(r)[c], g = field({ label: 'ゲーム数', type: 'number', min: 0, value: g0, full: true }), L = r.k.filter(function (x) { return x.s[c] || Logic.stUse(x.n, x.u, S.n, c); }).map(function (x) { var f = field({ label: x.n, type: 'number', min: 0, value: x.s[c] }); f.x = x; return f; });
  sheet('「' + S.n[c] + '」の数字を直す', [h('div', { class: 'grid2' }, g, L), h('p', { class: 'note' }, 'ゲーム数を変えると、全体の回転数も同じ分だけ変わります。')], btn('この数字にする', function () {
    var n = int(g.input.value, 0), all = own(r), now = stG(r); S.g = now; if (n !== g0) r.clock = { base: all - now[c] + n, since: Math.max(Date.now(), r.clock.running ? r.clock.since : 0), running: r.clock.running };
    L.forEach(function (f) { var v = int(f.input.value, 0); f.x.v += v - f.x.s[c]; f.x.s[c] = v; }); r.log = []; saveRecs(); close(); stay(); toast('直しました');
  }, 'main'));
}
function stMove(r, n, to, gv) { // 直前に数えた分を、別の状態へ移す。最後に数えた状態の続きだけが対象
  var S = r.st, from = r.log.length ? r.log[r.log.length - 1].s || 0 : S.c, a = [], i; for (i = r.log.length - 1; i >= 0 && (r.log[i].s || 0) === from && r.k[r.log[i].k]; i--) a.unshift(r.log[i]);
  n = n || 3; if (to == null || to === from) to = S.c !== from ? S.c : from === S.n.length - 1 ? 0 : S.n.length - 1;
  var q = a.slice(-n), G = stG(r), bad = q.filter(function (l) { return !Logic.stUse(r.k[l.k].n, r.k[l.k].u, S.n, to); })[0], g = field({ label: '一緒に移すゲーム数', type: 'number', min: 0, value: gv != null ? gv : q.length && q[0].g != null ? Math.min(G[from], Math.max(0, G[from] - q[0].g)) : 0, full: true }), cnt = {};
  q.forEach(function (l) { var x = r.k[l.k].n; cnt[x] = (cnt[x] || 0) + 1; });
  sheet('切り替え忘れを直す', !q.length ? h('p', {}, 'まだ数えた分がありません。数えたあとに、直前の分を別の状態へ移せます。') : [h('p', { class: 'sub' }, '「' + S.n[from] + '」で数えた分を、正しい状態に移します。'),
    h('h3', {}, '直前の何回を移しますか'), segBtnsOf([1, 3, 5, 10], n, function (x) { return x + '回'; }, function (x) { stMove(r, x, to); }),
    h('h3', {}, 'どこに移しますか'), segBtnsOf(S.n.map(function (x, i) { return i; }).filter(function (i) { return i !== from; }), to, function (i) { return S.n[i]; }, function (i) { stMove(r, n, i, g.input.value); }),
    h('p', { class: 'gap' }, bad ? '「' + r.k[bad.k].n + '」は「' + S.n[to] + '」では使わない項目なので移せません。' : ['移す分：', h('b', {}, Object.keys(cnt).map(function (x) { return x + ' ' + cnt[x] + '回'; }).join('、'))], q.length < n && !bad ? '（続けて数えたのは' + q.length + '回です）' : ''), g, h('p', { class: 'note' }, '最初の1回を数えてからのゲーム数が入っています。違うときは直してください。')], q.length && !bad ? btn('「' + S.n[to] + '」に移す', function () {
    var G = stG(r), d = Math.min(G[from], int(g.input.value, 0)), b = q[0].g; q.forEach(function (l) { var x = r.k[l.k]; if (x.s[from]) { x.s[from]--; x.s[to]++; } l.s = to; l.g = G[to] + (b != null && l.g != null ? Math.min(d, Math.max(0, l.g - b)) : 0); delete l.a; });
    G[from] -= d; G[to] += d; S.g = G; if (S.c === from) S.c = to; saveRecs(); close(); stay(); toast(q.length + '回と' + fmt(d) + 'Gを「' + S.n[to] + '」に移しました');
  }, 'main') : btn('閉じる', close));
}
function segBtnsOf(L, cur, name, fn) { return h('div', { class: 'pks', style: '--n:' + L.length }, L.map(function (x) { return h('button', { type: 'button', 'aria-pressed': String(x === cur), onclick: function () { fn(x); } }, name(x)); })); }
function stSheet(id) { // 機種ごとの、状態の名前と使う項目
  var a = active(), r = a && a.machine === id ? a : null, o = set.states[id] || { on: false, a: true, n: ST0.slice() }, names = r && r.st ? r.st.n : o.n, K = (r ? r.k : counters(id)).map(function (x) { return { n: x.n, u: [0, 1, 2, 3].map(function (i) { return i < names.length ? Logic.stUse(x.n, x.u, names, i) ? 1 : 0 : 1; }), t: !!x.u }; });
  var F = [0, 1, 2, 3].map(function (i) { var f = field({ label: (i + 1) + 'つ目' + (i > 1 ? '（空欄なら使わない）' : ''), ph: i === 3 ? '高確など' : '', value: names[i] || '' }); f.input.maxLength = 8; f.input.addEventListener('input', show); return f; }), auto = check('CZ・初当りを数えたら、状態も自動で切り替える', o.a), box = h('div', { class: 'sum' });
  function show() { box.textContent = ''; K.forEach(function (x) { box.appendChild(h('div', { class: 'stu' }, h('span', {}, x.n), F.map(function (f, i) { var t = f.input.value.trim(); return t && h('button', { type: 'button', 'aria-pressed': String(!!x.u[i]), 'aria-label': x.n + 'を' + t + 'で使う', onclick: function () { x.u[i] = x.u[i] ? 0 : 1; x.t = true; show(); } }, t); }))); }); }
  show();
  function save(on) {
    var keep = [], n = []; F.forEach(function (f, i) { var t = f.input.value.trim(); if (t) { keep.push(i); n.push(t); } });
    if (on) { if (!F[0].input.value.trim() || n.length < 2) return toast('1つ目と、ほかに1つ以上の名前を入れてください'); if (n.some(function (x, i) { return n.indexOf(x) !== i; })) return toast('同じ名前の状態があります'); if (K.some(function (x) { return keep.every(function (i) { return !x.u[i]; }); })) return toast('どの状態でも使わない項目があります。1つ以上選んでください'); }
    else n = o.n;
    var useOf = function (x) { var y = K.filter(function (z) { return z.n === x.n; })[0]; if (on && y && y.t) x.u = keep.map(function (i) { return y.u[i]; }); };
    set.states[id] = { on: on, a: auto.input.checked, n: n }; var c = counters(id); c.forEach(useOf); if (on) set.counters[id] = counterSet(c); store('settings', set);
    if (r) {
      if (!on) { r.st = null; stFix(r); } else if (!r.st) { stInit(r); r.k.forEach(useOf); }
      else { var G = stG(r), S = r.st, mv = function (v) { var w = keep.map(function (i) { return v[i] || 0; }); v.forEach(function (x, i) { if (keep.indexOf(i) < 0) w[0] += x || 0; }); return w; }; r.k.forEach(function (x) { x.s = mv(x.s); useOf(x); }); S.g = mv(G); S.c = Math.max(0, keep.indexOf(S.c)); S.n = n; stFix(r); }
      r.log = []; saveRecs();
    }
    close(); stay(); toast(on ? '状態を分けて数えます' : '状態を分けずに数えます');
  }
  sheet('状態を分けて数える', [h('p', { class: 'note' }, mach(id, r && r.mn).name + ' の設定として覚えます。カウンターの上に切り替えボタンが出て、回数と確率を状態ごとに数えます。'), h('h3', {}, '状態の名前'), h('div', { class: 'grid2' }, F), auto, h('h3', {}, '状態ごとに使う項目'), box, r && !r.st && h('p', { class: 'note' }, 'ここまでに数えた分は「' + names[0] + '」に入ります。'), r && r.st && h('p', { class: 'note' }, '名前を消した状態の分は、1つ目の状態に足します。「分けない」にすると、内訳は消えて合計だけが残ります。')], [o.on && btn('分けない', function () { save(false); }), btn('この形で数える', function () { save(true); }, 'main')]);
}
/* ---------- 動画を見ながら数える ---------- */
function setMini(on) { set.mini = on; store('settings', set); render(); }
function videoSheet() {
  var fl = N && N.floatPad;
  sheet('動画を見ながら数える', [
    fl && [h('h3', {}, '小窓'), h('p', { class: 'note' }, 'YouTubeなどの上に、小さなカウンターを出します。上の回転数を指で持つと動かせます。数えた分は、この稼働にそのまま入ります。'), !N.canFloat() && h('p', { class: 'note' }, '最初の1回だけ、次の画面で「' + document.title + '」の「他のアプリの上に重ねて表示」をオンにして、この画面に戻ってください。'), btn('小窓を出す', function () { close(); N.floatPad(); }, 'main wide'), !N.canFloat() && h('div', { class: 'gap' }, btn('オンにできないとき', floatHelp, 'wide'))],
    h('h3', {}, 'コンパクト表示'), h('p', { class: 'note' }, 'ボタンを下に寄せて、画面の上を空けます。動画アプリの小さな画面（ピクチャーインピクチャー）を、空いた所に置けます。' + (fl ? '' : '小さな画面にできるかは、動画アプリや契約（YouTube Premiumなど）によります。')), btn('コンパクト表示にする', function () { close(); setMini(true); }, fl ? 'wide' : 'main wide')]);
}
// 小窓（FloatPad.java）から呼ばれる。a=操作、i=ボタンの番号。今の状態を返す
window.floatDo = function (a, i) {
  if (!ctl || active() !== ctl.r) return null;
  if (a === 'press') { var k = ctl.any ? i : KEYS[i]; if (ctl.any ? ctl.r.k[k] : k) ctl.press(k); } else if (a === 'state') ctl.state(i); else if (a === 'undo') ctl.undo(); else if (a === 'run' && !ctl.r.p) ctl.run();
  var r = ctl.r, cs = getComputedStyle(document.documentElement), c = function (n) { var v = cs.getPropertyValue('--' + n).trim(); return v.length === 4 ? '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v; }, w = r.clock.running ? Math.ceil((r.clock.since - Date.now()) / 1000) : 0;
  var S = ctl.any && r.st, sg = S && stG(r);
  return { cur: S ? S.c : 0, states: S ? S.n.map(function (x, i) { return { n: x, g: fmt(sg[i]) + 'G', c: i ? c('st' + i) : c('inv'), f: i ? c('sf' + i) : c('oninv') }; }) : [], spin: fmt(r.p ? own(r) : r.preGames + own(r)), run: r.clock.running, wait: Math.max(0, w), timer: !r.p, bg: c('bg'), ink: c('ink'), btn: c('btn'),
    keys: ctl.any ? r.k.map(function (x) { return { n: x.n, v: S ? x.s[S.c] : x.v, off: !!S && !Logic.stUse(x.n, x.u, S.n, S.c), c: COLORS[x.c][1], m: false, g: /BIG(?!中)/.test(x.n), d: false }; }) : KEYS.map(function (k) { var g = k === 'grape' || k === 'cherry'; return { n: k === 'cherry' ? 'チェリー' : LABEL[k], v: r.c[k], c: c(g ? k : /Big/.test(k) ? 'kbig' : 'kreg'), m: g, g: /Big/.test(k), d: k[0] === 'u' }; }) };
};
// 許可がオンにならないまま戻ったときの案内。ストア以外から入れたアプリは、Android が最初に止めることがある
function floatHelp() {
  var ol = function (a) { return h('ol', { class: 'steps' }, a.map(function (x) { return h('li', {}, x); })); };
  sheet('小窓の許可がオンになっていません', [
    h('p', {}, '「アプリはアクセスを拒否されました」と出てオンにできないときは、次の手順で直せます。アプリの故障ではなく、ストア以外から入れたアプリをAndroidが最初に止めているためです。'),
    h('h3', {}, '1. 制限を外す'), ol(['下の「アプリ情報を開く」を押します。', '右上の「︙」から「制限付き設定を許可」を選びます。', '暗証番号や指紋を求められたら入力し、この画面に戻ります。']), btn('アプリ情報を開く', function () { N.appInfo(); }, 'main wide'),
    h('h3', {}, '2. もう一度オンにする'), ol(['下の「許可の画面を開く」を押します。', '「' + document.title + '」の「他のアプリの上に重ねて表示」をオンにして、この画面に戻ります。', '小窓が出れば完了です。次からこの操作はいりません。']), btn('許可の画面を開く', function () { N.floatPad(); }, 'main wide'),
    h('h3', {}, '「制限付き設定を許可」が見つからないとき'), ol(['先に2を行い、「拒否されました」の表示を出してから、1をやり直してください。', '「︙」が画面の下にある機種もあります。']),
    h('p', { class: 'note' }, '制限が外れるのは、このアプリだけです。記録が消えてしまうので、アプリは削除しないでください。許可しない場合も「コンパクト表示」は使えます。')], btn('コンパクト表示を使う', function () { close(); setMini(true); }));
}
window.onFloat = function (ok) { if (!ok) floatHelp(); else if (document.querySelector('#sheet .steps')) close(); }; // 出せたら案内を閉じておく
window.onNoInfo = function () { toast('開けませんでした。ホーム画面でアイコンを長押しして「アプリ情報」を開いてください'); };
setInterval(function () { if (live && document.visibilityState !== 'hidden') live(false); }, 250);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { if (live) live(true); keepOn(); } });

var IDEAS = ['チェリー', '強チェリー', 'スイカ', '強スイカ', 'チャンス目', '共通ベル', 'リーチ目', 'CZ', 'AT初当り', 'BIG', 'REG'];
function keySheet(id) { // 機種のカウンター項目。この機種を稼働中なら、今の回数も引き継ぐ
  var a = active(), r = a && a.machine === id ? a : null, mk = marks(id), rows = [], list = h('div', { class: 'krows' }), more = h('div', { class: 'chips wrap' });
  function row(x) {
    var o = { c: x.c, v: x.v || 0, s: x.s, u: x.u }, dots = h('div', { class: 'kdots', role: 'group', 'aria-label': '色' }), sw = h('button', { type: 'button', class: 'ksw', 'aria-expanded': 'false', onclick: function () { var on = dots.hidden; rows.forEach(function (y) { y.fold(); }); if (on) { dots.hidden = false; sw.setAttribute('aria-expanded', 'true'); } } });
    o.i = h('input', { type: 'text', maxlength: 20, 'aria-label': '項目の名前', placeholder: '項目の名前' }); o.i.value = x.n; o.i.addEventListener('input', ideas);
    o.fold = function () { dots.hidden = true; sw.setAttribute('aria-expanded', 'false'); };
    function show() { sw.style.background = COLORS[o.c][1]; sw.setAttribute('aria-label', '色を変える（今は' + COLORS[o.c][0] + '）'); [].forEach.call(dots.children, function (d, i) { d.setAttribute('aria-pressed', String(i === o.c)); }); }
    COLORS.forEach(function (c, i) { dots.appendChild(h('button', { type: 'button', style: 'background:' + c[1], 'aria-label': c[0], onclick: function () { o.c = i; show(); o.fold(); } })); }); dots.hidden = true; show();
    o.el = h('div', { class: 'krow' }, h('div', {}, sw, o.i, h('small', { class: 'num' }, r ? o.v + '回' : ''), h('button', { type: 'button', class: 'kdel', 'aria-label': 'この項目を削除', onclick: function () { rows.splice(rows.indexOf(o), 1); o.el.remove(); ideas(); } }, '×')), dots);
    rows.push(o); list.appendChild(o.el); return o;
  }
  function put(n) { var x = paint(rows.map(function (y) { return { n: '-', c: y.c }; }).concat([{ n: n || '-' }])).pop(), o = row({ n: n, c: x.c }); ideas(); if (!n) o.i.focus(); }
  function ideas() { var have = rows.map(function (y) { return y.i.value.trim(); }); more.textContent = ''; if (rows.length >= KMAX) return add(more, h('p', { class: 'note' }, '項目は9個までです。')); add(more, [h('button', { type: 'button', onclick: function () { put(''); } }, '＋ 項目を追加')].concat(preset(id).map(function (x) { return x.n; }).concat(IDEAS).filter(function (n, i, z) { return z.indexOf(n) === i && have.indexOf(n) < 0; }).map(function (n) { return h('button', { type: 'button', onclick: function () { put(n); } }, (mk[n] ? '★' : '') + n); }))); }
  function fill(L) { rows = []; list.textContent = ''; L.forEach(row); ideas(); }
  fill(r ? r.k : counters(id));
  sheet('カウンターの項目と色', [h('p', { class: 'note' }, mach(id, r && r.mn).name + ' の項目として覚え、次の稼働からも使います。左の色を押すと変えられます。'), list, more, h('div', { class: 'gap' }, btn('初期の項目に戻す', function () { var old = {}; rows.forEach(function (o) { old[o.i.value.trim()] = o; }); fill(paint(preset(id).map(function (x) { var y = old[x.n] || {}; return { n: x.n, v: y.v, s: y.s, u: y.u }; }))); }, 'wide'))], btn('この項目にする', function () {
    var k = rows.map(function (o) { return { n: o.i.value.trim(), v: o.v, c: o.c, s: o.s, u: o.u }; }).filter(function (x) { return x.n; });
    if (!k.length) return toast('項目を1つ以上入れてください'); if (k.some(function (x, i) { return k.some(function (y, j) { return j < i && y.n === x.n; }); })) return toast('同じ名前の項目があります');
    k = paint(k); if (r) { r.k = k; stFix(r); r.log = []; saveRecs(); } set.counters[id] = counterSet(k); store('settings', set); close(); render(); toast('カウンターの項目を保存しました');
  }, 'main'));
}
function addSpin(r) { // パチンコ: 前に足してからの回転数を足していく
  var f = field({ label: '前に足してから回した回転数', type: 'number', min: 0 });
  sheet('回転を足す', [f, h('p', { class: 'note' }, '今の合計は' + fmt(own(r)) + '回転です。時短や右打ち中の回転は入れません。合計を直すときは、画面の回転数を押してください。')], btn('足す', function () {
    var n = num(f); if (!(n > 0)) return toast('回転数を入力してください'); r.clock.base = own(r) + Math.round(n); saveRecs(); close(); render();
  }, 'main')); f.input.focus();
}
function spinSheet(r) {
  var f = field({ label: r.p ? '通常時の合計回転数' : 'データカウンターの現在の回転数', type: 'number', min: 0, value: r.preGames + own(r) });
  sheet('回転数を修正', [f, !r.p && h('p', { class: 'note' }, '着席時は' + fmt(r.preGames) + '回転でした。')], btn('この回転数にする', function () {
    var n = num(f); if (n == null || n < r.preGames) return toast('着席時の' + fmt(r.preGames) + '回転以上で入力してください');
    r.clock = { base: Math.round(n) - r.preGames, since: Math.max(Date.now(), r.clock.running ? r.clock.since : 0), running: r.clock.running }; saveRecs(); close(); render();
  }, 'main')); f.input.select();
}
/* ---------- 店ごとの交換率 ---------- */
function round4(n) { return Math.round(n * 1e4) / 1e4; }
function round2(n) { return Math.round(n * 100) / 100; }
function exText(ex, p) { return '1' + U(p) + round2(ex) + '円' + (ex > 0 ? '（' + round2(100 / ex) + U(p) + '交換）' : ''); }
function rateText(o) { return round2(o.lend) + U(o.p) + '貸し　' + exText(o.exch, o.p) + '　' + (o.fee ? '手数料' + round2(o.fee) + '%' : '手数料なし'); }
function ratesOf(hall, p) { return hall ? set.rates.filter(function (x) { return x.hall === hall && !!x.p === !!p; }) : []; }
// その店で選べる率。登録した率 → 店の一覧にある貸出 の順
function rateList(hall, p) {
  var L = ratesOf(hall, p), x = p ? null : hallOf(hall), l = L.length ? null : lastRate(hall, p); L = L.concat(l || []);
  if (x) x.lend.forEach(function (n) { if (!L.some(function (y) { return Logic.sameLend(y.lend, n); })) L.push({ hall: hall, lend: n, exch: Math.min(set.exch, Math.floor(1000 / n)), fee: 0 }); });
  if (!L.length) L = [{ hall: hall, lend: p ? set.plend : set.lend, exch: p ? set.pexch : set.exch, fee: 0, p: !!p }];
  var dl = p ? set.plend : set.lend, dx = p ? set.pexch : set.exch; kinds(p).forEach(function (y) { var l = Logic.sameLend(dl, 1000 / y) ? dl : round4(1000 / y); if (!L.some(function (z) { return Logic.sameLend(z.lend, l); })) L.push({ hall: hall, lend: l, exch: Math.min(dx, y), fee: 0, p: !!p }); }); // 店の率にない種類も選べる
  return L;
}
function lastRate(hall, p) { // 登録していない店は、その店の一番新しい記録の率を使う
  var r = hall && recs.filter(function (x) { return x.hall === hall && x.p === !!p && x.lend !== '' && x.exch !== ''; }).sort(function (a, b) { return a.date + a.start < b.date + b.start ? 1 : -1; })[0];
  return r ? { hall: hall, lend: r.lend, exch: r.exch, fee: r.fee || 0, p: !!p } : null;
}
function oddRate(o) { return o.lend * o.exch > 1500; }
function putRate(o, old) { set.rates = set.rates.filter(function (x) { return x !== old && !(x.hall === o.hall && !!x.p === !!o.p && Logic.sameLend(x.lend, o.lend)); }).concat(o); store('settings', set); }
function sameRate(a, b) { return Math.abs(a.lend - b.lend) < 1e-3 && Math.abs(a.exch - b.exch) < 1e-3 && Math.abs((a.fee || 0) - (b.fee || 0)) < 1e-3; }
// 貸出・交換・手数料の入力欄。交換は「1枚の円」と「100円の枚数」のどちらでも入れられる
function rateFields(o, on, p) {
  var u = U(p), ex = Logic.num(o.exch), f = { lend: field({ label: '貸出（1,000円の' + u + '数）', type: 'number', mode: 'decimal', step: 'any', min: 1 }), fee: field({ label: '再プレイ手数料（%）', type: 'number', mode: 'decimal', step: 'any', min: 0, ph: '0' }), n: field({ label: '交換（100円の' + u + '数）', type: 'number', mode: 'decimal', step: 'any', min: 0, ph: p ? '28玉交換なら28' : '5.6枚交換なら5.6' }), y: field({ label: '交換（1' + u + 'の円）', type: 'number', mode: 'decimal', step: 'any', min: 0 }) }, w = h('p', { class: 'note' });
  function warn() { var l = num(f.lend) || (p ? 250 : 46); w.textContent = p ? (ex != null && ex * l < 500 ? '交換の円が貸出の半分より低くなっています。' : ex * l > 1050 ? '交換の円が貸出より高くなっています。' : '') + '「28玉交換」の店は、左の欄に 28 と入れてください。1円パチンコの貸出は 1000 です。' : ex != null && ex * l < 500 ? '交換の円が貸出の半分より低くなっています。「56枚交換」の店は 5.6 と入れてください。' : ex * l > 1050 ? '交換の円が貸出より高くなっています。数字を確認してください。' : '「5.6枚交換」の店は、左の欄に 5.6 と入れてください。手数料は、100枚使って5枚余分に引かれるなら 5 です。'; }
  function put(k) { if (k !== 'n') f.n.input.value = ex > 0 ? round2(100 / ex) : ''; if (k !== 'y') f.y.input.value = ex == null ? '' : ex; }
  function ch() { warn(); if (on) on(); }
  f.n.input.addEventListener('input', function () { var v = num(f.n); ex = v > 0 ? round4(100 / v) : null; put('n'); ch(); }); f.y.input.addEventListener('input', function () { ex = num(f.y); put('y'); ch(); }); [f.lend, f.fee].forEach(function (x) { x.input.addEventListener('input', ch); });
  function setv(o) { ex = Logic.num(o.exch); f.lend.input.value = o.lend; f.fee.input.value = o.fee || ''; put(); warn(); } setv(o);
  return { el: h('div', {}, h('div', { class: 'grid2' }, f.lend, f.fee, f.n, f.y), w), set: setv, get: function () { var l = num(f.lend), e = num(f.fee); return { lend: l > 0 ? l : '', exch: ex == null || ex < 0 ? '' : ex, fee: e > 0 ? Math.min(e, 100) : '' }; } };
}
function stay() { var e = document.querySelector('#view .scroll'), y = e ? e.scrollTop : 0; render(); e = document.querySelector('#view .scroll'); if (e) e.scrollTop = y; }
function rateSheet(x, hall) { // x=直す率。なければ新規
  var p = x ? !!x.p : set.mode === 'p';
  var hf = hallField({ value: x ? x.hall : hall || '', full: true, on: function (v) { rf.set(rateList(v, p)[0]); } }), rf = rateFields(x || rateList(hall, p)[0], null, p);
  sheet(x ? '店の率を直す' : '店の率を登録', [x ? h('p', { class: 'sub' }, p ? 'パチンコの率' : 'スロットの率') : modes(function () { rateSheet(null, hf.input.value); }), hf, h('div', { class: 'gap' }, rf.el), h('p', { class: 'note' }, (p ? '1円パチンコ' : '5円スロット') + 'など貸出が大きく違うものは、同じ店で別に登録できます。'), x && h('div', { class: 'gap' }, btn('この登録を削除', function () { set.rates = set.rates.filter(function (y) { return y !== x; }); store('settings', set); close(); stay(); toast('登録を削除しました。記録はそのままです'); }, 'danger wide'))], btn('保存する', function () {
    var o = Object.assign({ hall: hf.input.value, p: p }, rf.get()); if (!o.hall) return toast('ホールを選んでください'); if (o.lend === '') return toast('貸出の数を入力してください'); if (o.exch === '') return toast('交換率を入力してください'); if (oddRate(o)) return toast('交換率が貸出より大幅に高くなっています。数字を確認してください'); o.fee = o.fee || 0;
    if (set.rates.some(function (y) { return y !== x && y.hall === o.hall && !!y.p === p && Logic.sameLend(y.lend, o.lend); })) return toast('この店の率は登録済みです。設定の一覧から直してください');
    putRate(o, x); close(); stay(); pastRate(o);
  }, 'main'));
}
// 登録した率を、その店の過去の記録にも入れるか確かめる
function pastRate(o) {
  var L = recs.filter(function (r) { return r.status === 'done' && r.hall === o.hall && r.p === !!o.p && Logic.sameLend(r.lend, o.lend) && !sameRate({ lend: r.lend === '' ? 46 : r.lend, exch: r.exch === '' ? 20 : r.exch, fee: r.fee }, o); }); if (!L.length) return toast('店の率を保存しました');
  var a = 0, b = 0, n = 0, q = { lend: o.lend, exch: o.exch, fee: o.fee }; L.forEach(function (r) { var y = Logic.money(r).yen, z = Logic.money(Object.assign({}, r, q)).yen; if (y !== z) n++; a += y || 0; b += z || 0; });
  sheet('過去の記録にも反映しますか？', [h('p', {}, o.hall + ' の過去の記録 ' + L.length + '件は、今の登録と違う率で計算しています。'), h('div', { class: 'tiles two' }, [['今の合計', a], ['反映後の合計', b]].map(function (t) { return h('div', { class: 'tile' }, h('small', {}, t[0]), h('b', {}, val(t[1], set.unit))); })),
    h('p', { class: 'note' }, (n ? '収支が変わるのは' + n + '件です。' : '収支は変わりません。') + '現金を円で入れた分は、入力した金額のままです。反映すると、記録ごとに入れていた率は上書きされ、元に戻せません。')], [btn('反映しない', function () { close(); toast('店の率を保存しました'); }), btn('反映する', function () { L.forEach(function (r) { Object.assign(r, q); if (r.sa) syncStock(r); }); saveRecs(); close(); stay(); toast(L.length + '件に反映しました'); }, 'main')]);
}
function rateBox() { // 設定画面の一覧
  var L = set.rates.slice().sort(function (a, b) { return isFav(b.hall) - isFav(a.hall) || (a.hall < b.hall ? -1 : a.hall > b.hall ? 1 : a.lend - b.lend); });
  return h('div', {}, h('p', { class: 'note' }, '登録した店を選ぶと、貸出・交換・手数料が自動で入ります。'), L.length > 0 && h('div', { class: 'days' }, L.map(function (x) { return h('button', { type: 'button', class: 'day stk', onclick: function () { rateSheet(x); } }, h('span', { class: 'dm' }, h('b', {}, (isFav(x.hall) ? '★ ' : '') + x.hall), h('small', {}, (x.p ? 'パチンコ　' : '') + rateText(x)))); })), h('div', { class: 'gap' }, btn('店の率を登録', function () { rateSheet(null); }, 'wide')));
}
/* ---------- 貯玉の控えの増減 ---------- */
function stockId(id) { return id && stock.filter(function (x) { return x.id === id; })[0] || null; }
// 記録 r の増減を n 枚にしたときの控えの動き。lend=その記録の貸出で、同じ種類（20スロ、5スロなど）の控えだけを動かす。r.sa は、この記録がすでに動かした分 {id, n, q:足りない分を切る前の枚数}
function stockPlan(r, hall, n, sk, lend) {
  lend = Logic.num(lend) || (r.p ? DEF.plend : DEF.lend);
  var old = r.sa && stockId(r.sa.id), L = stock.filter(function (x) { return x.hall === hall && x.p === !!r.p; }), t = !n || sk === 'off' || !hall ? null : L.filter(function (x) { return x.id === sk; })[0] || (old && old.hall === hall && (Logic.sameLend(r.sa.l, lend) || nearKind(lend, [old.y])) ? old : (function (k) { return L.filter(function (x) { return x.y === k; })[0]; })(nearKind(lend, L.map(function (x) { return x.y; })))) || null;
  var p = { old: old, t: t, make: !t && n > 0 && !!hall && sk !== 'off', y: t ? t.y : kindOf(lend, r.p) }; p.same = !!old && old === t && r.sa.q === n || !old && !t && !p.make;
  if (t || p.make) { p.from = t ? t.n : 0; var v = p.same ? p.from : p.from + n - (t && old === t ? r.sa.n : 0); p.to = Math.max(0, v); p.lack = p.to - v; } return p;
}
function syncStock(r, drop) { // 記録を保存・削除したあとに呼ぶ。drop=この記録の分を取り消す
  var n = drop || r.status !== 'done' ? 0 : Logic.saved(r), p = stockPlan(r, r.hall, n, r.sk, r.lend); if (p.same) return;
  if (p.old && p.old !== p.t) { p.old.n = Math.max(0, p.old.n - r.sa.n); p.old.at = today(); }
  r.sa = null; if (p.make) stock.push(p.t = normStock({ hall: r.hall, n: 0, p: r.p, y: p.y }));
  if (p.t) { p.t.n = p.to; p.t.at = today(); r.sa = { id: p.t.id, n: n + p.lack, q: n, l: Logic.num(r.lend) || (r.p ? DEF.plend : DEF.lend) }; } saveStock();
}
// 円と枚数のどちらでも入力できる。両方あれば円を収支とする。o: {yen:円の入力を先に出す, hall, fresh:新しい記録}
function moneyFields(r, o) {
  var p = !!r.p, u = U(p), K = ['cin', 'cout', 'invest', 'payout', 'diff', 'si', 'so'], has = function (k) { return r[k] !== '' && r[k] != null; }, yen = !!(has('cin') || has('cout') || o.yen && !has('invest') && !has('payout') && !has('diff')), hall = o.hall || '', act = r.status === 'active', open = false, subs = [], who = r.who || '';
  var N2 = function (label, k, ph) { return field({ label: label, type: 'number', min: k === 'diff' ? null : 0, value: r[k], ph: ph }); };
  var f = { cin: N2('現金の投資（円）', 'cin'), cout: N2('現金の回収（円）', 'cout'), invest: N2('現金の投資' + u + '数', 'invest'), payout: N2(p ? '出玉' : '獲得枚数', 'payout'), diff: N2('差' + u + '数', 'diff', '自動'), si: N2('使った貯玉（' + u + '）', 'si', '再プレイ分'), so: N2('貯玉にした' + u + '数', 'so') };
  var tc = N2('交通費（円）', 'tc', '任意'), oc = N2('その他経費（円）', 'oc', '任意'), on = field({ label: '経費の内容', ph: '例：駐車場、食事', value: r.ocn, full: true }), cb = h('div', { class: 'grid2 gap' }, tc, oc, on); on.input.maxLength = 40;
  var first = o.fresh && !has('lend') ? rateList(hall, p)[0] : { lend: has('lend') ? r.lend : p ? set.plend : set.lend, exch: has('exch') ? r.exch : p ? set.pexch : set.exch, fee: r.fee || 0 }, rf = rateFields(first, function () { moved(); rline(); upd(); }, p);
  var out = h('p', { class: 'result' }), box = h('div', {}), sg = h('div', { class: 'seg' }), rt = h('span', { class: 'grow sub' }), rb = btn('率を変える', function () { open = !open; rdraw(); }), rx = h('div', {}), sb = h('div', {});
  // 控えに反映するか。前に反映していない記録は、二重に動かさないよう外しておく
  var use = check('貯玉の控えにも反映する', who || o.fresh || act ? who || r.sk !== 'off' : r.sk !== 'off' && (!!(r.sa && stockId(r.sa.id)) || !Logic.saved(r))), pickS = r.sk && r.sk !== 'off' ? r.sk : r.sa ? r.sa.id : ''; use.input.addEventListener('change', upd);
  var kl = rates().lend; function moved() { var l = rates().lend; if (!Logic.sameLend(kl, l)) { kl = l; pickS = ''; } } // 種類が変わったら、選んであった控えから離す
  function rates() { var q = rf.get(); return { lend: q.lend === '' ? p ? 250 : 46 : q.lend, exch: q.exch === '' ? p ? 4 : 20 : q.exch, fee: q.fee || 0, p: p }; }
  function rline() { var q = rates(), g = ratesOf(hall, p).some(function (x) { return sameRate(x, q); }); rt.textContent = (g ? '店の率：' : 'この記録の率：') + kindName(kindOf(q.lend, p), p) + '　' + rateText(q); subs.forEach(function (fn) { fn(); }); reg(); }
  var rg = h('div', {}), ch = h('div', { class: 'chips wrap' });
  function reg() {
    rg.textContent = ''; ch.textContent = ''; if (!open) return; var q = rates(), L = rateList(hall, p), c = L.filter(function (x) { return x.hall && Logic.sameLend(x.lend, q.lend) && sameRate(x, q) && ratesOf(hall, p).indexOf(x) >= 0; }).length;
    if (L.length > 1) L.forEach(function (x) { ch.appendChild(h('button', { type: 'button', 'aria-pressed': String(sameRate(x, q)), onclick: function () { rf.set(x); moved(); rline(); upd(); } }, kindName(kindOf(x.lend, p), p) + '（' + round2(x.lend) + u + '）')); });
    if (hall) add(rg, c ? h('p', { class: 'note' }, 'この率は ' + hall + ' に登録済みです。') : btn('この率を ' + hall + ' に登録', function () { var v = rf.get(); if (v.lend === '' || v.exch === '') return toast('貸出と交換を入力してください'); if (oddRate(v)) return toast('交換率が貸出より大幅に高くなっています。数字を確認してください'); putRate({ hall: hall, lend: v.lend, exch: v.exch, fee: v.fee || 0, p: p }); rline(); toast('登録しました。過去の記録への反映は「設定」の店の率からできます'); }, 'wide'));
  }
  function rdraw() { rb.textContent = open ? '率をしまう' : '率を変える'; rb.setAttribute('aria-expanded', String(open)); rx.textContent = ''; if (open) add(rx, [ch, h('div', { class: 'gap' }, rf.el), rg]); reg(); }
  function get() { var q = rf.get(); if (p) { var z = rates(); q.lend = z.lend; q.exch = z.exch; } K.forEach(function (k) { var v = num(f[k]); q[k] = v == null ? '' : v; }); q.sk = !who && use.input.checked ? pickS : 'off'; [['tc', tc], ['oc', oc]].forEach(function (x) { var v = num(x[1]); q[x[0]] = v == null ? '' : Math.max(0, v); }); q.ocn = q.oc ? on.input.value.trim() : ''; return q; }
  function upd() {
    var q = get(), m = Logic.money(q), n = Logic.saved(q), c = Logic.cost(q); on.style.display = q.oc ? '' : 'none'; out.textContent = ''; if (m.yen == null) add(out, h('span', { class: 'sub' }, '金額か' + u + '数を入れると収支を計算します。')); else add(out, ['収支 ', val(m.yen, set.unit), m.diff != null && h('small', {}, '差' + u + ' ' + sign(m.diff) + u), (q.cin !== '' || q.cout !== '') && m.diff != null && h('small', {}, '円の入力を優先')]); if (c) add(out, h('small', { class: 'cost' }, '経費 ' + fmt(c) + set.unit + (m.yen == null ? '' : ' を引くと ' + sign(m.yen - c) + set.unit)));
    sb.textContent = ''; if (who) return n ? add(sb, h('p', { class: 'note' }, whoName(who) + 'の貯玉として収支に入れます。貯玉の控えは自分用なので、数は変えません。')) : null; if (!n && !(r.sa && stockId(r.sa.id))) return; var t = '', L = stock.filter(function (x) { return x.hall === hall && x.p === p; }), pl = stockPlan(r, hall, n, q.sk, q.lend), kn = kindName(pl.y, p);
    if (act) t = '貯玉 ' + sign(n) + u + '。控えには、稼働を終了したときに反映します。';
    else if (!use.input.checked) t = pl.old ? 'この記録で動かした分を、控えから取り消します。' : '控えの数は変えません。'; else if (!hall) t = 'ホールを選ぶと、その店の貯玉の控えに反映します。';
    else if (pl.same && pl.t) t = kn + 'の貯玉の控えに反映済みです（今の控えは' + fmt(pl.to) + u + '）。'; else if (pl.t || pl.make) t = kn + 'の貯玉の控え ' + fmt(pl.from) + u + ' → ' + fmt(pl.to) + u + '' + (pl.make ? '（新しく作ります）' : '') + (pl.lack > 0 ? '。控えが' + fmt(pl.lack) + u + '足りないため0にします。' : ''); else if (n < 0) t = 'この店に' + kn + 'の貯玉の控えがないため、控えからは引けません。収支の計算には入ります。';
    add(sb, [use, !act && use.input.checked && (L.length > 1 || L.length && !pl.t) && field({ label: '反映する控え', options: (pl.t ? [] : [['', pl.make ? kn + '　新しく作る' : '選んでください']]).concat(L.map(function (x) { return [x.id, kindName(x.y, p) + '　' + (x.note ? x.note + '　' : '') + fmt(x.n) + u + '']; })), value: pl.t ? pl.t.id : '', on: function (e) { pickS = e.target.value; upd(); } }), h('p', { class: 'note' }, t + (Logic.drawn(q) > (q.si || 0) ? '　手数料を入れて' + fmt(Logic.drawn(q)) + u + '引かれます。' : ''))]);
  }
  function draw() {
    sg.textContent = ''; [[true, '円で入力'], [false, u + '数で入力']].forEach(function (x) { sg.appendChild(h('button', { type: 'button', 'aria-pressed': String(x[0] === yen), onclick: function () { yen = x[0]; draw(); } }, x[1])); });
    f.so.firstChild.nodeValue = (yen ? '' : 'うち') + '貯玉にした' + u + '数'; box.textContent = ''; add(box, [yen ? h('div', { class: 'grid2' }, f.cin, f.cout, f.si, f.so) : [h('div', { class: 'grid3' }, f.invest, f.payout, f.diff), h('div', { class: 'grid2 gap' }, f.si, f.so)],
      h('p', { class: 'note' }, yen ? '換金した金額は「現金の回収」に、換金せずに貯玉にした分は' + u + '数で入れます。結果だけなら、負けた金額を投資に、勝った金額を回収に入れます。' : (p ? '出玉' : '獲得枚数') + 'は、貯玉にした分も含めた数です。差' + u + '数は空欄なら「' + (p ? '出玉' : '獲得') + '−投資−使った貯玉」で計算し、入力した場合はその数字を優先します。'), h('div', { class: 'row gap' }, rt, rb), rx]);
  }
  K.forEach(function (k) { f[k].input.addEventListener('input', upd); }); tc.input.addEventListener('input', upd); oc.input.addEventListener('input', upd); draw(); rdraw(); rline(); upd();
  return { p: p, el: [sg, box, sb, cb, out], get: get, who: function (v) { who = v; upd(); }, hall: function (v) { if (v === hall) return; hall = v; pickS = ''; rf.set(rateList(v, p)[0]); kl = rates().lend; rline(); upd(); }, ex: function () { return rates().exch; }, onRate: function (fn) { subs.push(fn); },
    bad: function () { var q = get(); return q.cin === '' && q.cout === '' && q.payout !== '' && q.so > q.payout ? '貯玉にした数が、獲得した数より多くなっています' : ''; } };
}
// 狙った根拠。もう一度押すと外れる
function whyBox(v) {
  var chips = h('div', { class: 'chips wrap', role: 'group', 'aria-label': '狙った根拠' }), edit = h('div', {}), open = false;
  function draw() {
    chips.textContent = ''; edit.textContent = '';
    var L = WHY.concat(set.whys); if (v && L.indexOf(v) < 0) L.push(v);
    L.forEach(function (x) { chips.appendChild(h('button', { type: 'button', 'aria-pressed': String(x === v), onclick: function () { v = x === v ? '' : x; draw(); } }, x)); });
    chips.appendChild(h('button', { type: 'button', 'aria-expanded': String(open), onclick: function () { open = !open; draw(); if (open) edit.querySelector('input').focus(); } }, '＋ 自分で追加')); if (!open) return;
    var f = field({ label: '追加する根拠', ph: '例：末尾7' }); f.input.maxLength = 20; f.classList.add('grow');
    add(edit, [h('div', { class: 'row gap', style: 'align-items:flex-end' }, f, btn('追加', function () { var t = f.input.value.trim(); if (!t) return toast('根拠を入力してください'); if (WHY.concat(set.whys).indexOf(t) < 0) { if (set.whys.length >= 12) return toast('自分の根拠は12個までです'); set.whys.push(t); store('settings', set); } v = t; open = false; draw(); }, 'main')),
      set.whys.map(function (x) { return h('div', { class: 'favrow' }, h('span', { class: 'grow' }, x), h('button', { type: 'button', class: 'btn', 'aria-label': x + 'を候補から外す', onclick: function () { set.whys.splice(set.whys.indexOf(x), 1); store('settings', set); draw(); } }, '外す')); }), set.whys.length > 0 && h('p', { class: 'note' }, '候補から外しても、付けた記録には残ります。')]);
  }
  draw(); return { el: h('div', {}, h('h2', {}, '狙った根拠'), chips, edit), get: function () { return v; } };
}
// 期待値。円と枚数は、その記録の交換率で連動する。m=収支の入力欄
// 設定示唆を選ぶ欄。もう一度押すと外れる。on=選び直したときに呼ぶ
function hintBox(v, on, tch) {
  v = normHint(v); var chips = h('div', { class: 'chips wrap', role: 'group', 'aria-label': '設定示唆' }), t = !!tch;
  function draw() { chips.textContent = ''; HINTS.forEach(function (x) { chips.appendChild(h('button', { type: 'button', 'aria-pressed': String(x === v), 'aria-label': hintName(x), onclick: function () { v = x === v ? 0 : x; t = true; draw(); if (on) on(v); } }, hintName(x).slice(2))); }); }
  draw(); return { el: h('div', { class: 'hintb' }, h('h2', {}, '設定示唆'), h('p', { class: 'note' }, '示唆演出やトロフィーなどで、設定がはっきりした場合の入力がおすすめです。'), chips), get: function () { return v; }, touched: function () { return t; } };
}
// その記録の設定示唆。記録と、結びついたメモのうち、いちばん絞れているもの
function hintOf(r) { return r.p ? 0 : notes.reduce(function (a, n) { return n.hint > a && recOf(n) === r ? n.hint : a; }, r.hint || 0); }
// 設定示唆は記録のほうに持たせ、結びついたメモからは外す（消したのに残る、を防ぐ）
function setHint(r, v) {
  if (r.p) return; notes.forEach(function (n) { if (n.hint && recOf(n) === r) n.hint = 0; }); notes = notes.filter(function (n) { return n.text.trim() || n.photos.length || n.hint; });
  r.hint = normHint(v); saveNotes(); if (r.status === 'done') snapshot(r);
}
function noCount(r) { return r.preBig == null && KEYS.every(function (k) { return !r.c[k]; }); }
function payTable(id) { return Logic.payTable(Object.prototype.hasOwnProperty.call(PAYS, id) ? PAYS[id] : null, mach(id).pay); }
// 自動で計算する期待差枚。ジャグラーは数えた回数から、ほかの機種は設定示唆があるときに機械割から出す
function autoEv(r, G, hi) {
  if (r.p || !(G > 0)) return null; var m = Logic.machine(r.machine);
  if (m) { var no = r.status !== 'active' && noCount(r); return no && !hi ? null : Logic.expectedDiff(Logic.estimate(m, data(r, no ? 0 : G), Logic.mask(Logic.CAUTIOUS, hi)).pay, G); }
  var t = hi && payTable(r.machine), p = t && Logic.hintPay(t.v, hi); return p ? Logic.expectedDiff(p, G) : null;
}
function evWhy(r, G, hi) { // 自動計算できないときに、足りないもの
  if (r.p) return ''; var j = Logic.machine(r.machine);
  if (!j && !payTable(r.machine)) return !r.machine || r.machine === 'c:機種未入力' ? '機種・回転数・設定示唆を入れると、自動で計算します。' : 'この機種は機械割がわからないため、自動では計算できません。';
  return !(G > 0) ? '回転数' + (hi || j ? '' : 'と設定示唆') + 'を入れると、自動で計算します。' : '設定示唆' + (j ? 'か、ブドウやボーナスの回数' : '') + 'を入れると、自動で計算します。';
}
function estNote(r) { var t = !Logic.machine(r.machine) && payTable(r.machine); return t && t.est ? '設定ごとの機械割が不明な機種のため、設定1と6の公表値から推定した目安です。' : ''; }
// auto=[計算に使う記録, 回転数, 設定示唆] を返す関数
function evBox(v, m, auto) {
  var ev = Logic.num(v), yen = null, y = field({ label: '期待値（円）', type: 'number', ph: '任意' }), n = field({ label: '期待差' + U(m.p) + '（' + U(m.p) + '）', type: 'number', ph: '任意' }), t = h('p', { class: 'note' }), au = h('p', { class: 'evauto' });
  function upd() {
    var a = auto(), d = autoEv(a[0], a[1], a[2]); au.style.display = m.p ? 'none' : ''; au.textContent = '';
    if (d == null) return ev == null ? add(au, evWhy(a[0], a[1], a[2])) : null;
    add(au, ['自動計算 ', h('b', { class: 'num' }, sign(Math.round(d)) + '枚（' + sign(Math.round(d * ex())) + '円）'), h('small', {}, ev == null ? '下が空欄なら、この値を使います。' + estNote(a[0]) : '下に入力した値を優先しています。')]);
  }
  function ex() { return m.ex() > 0 ? m.ex() : m.p ? 4 : 20; }
  function put(i, x) { i.input.value = x == null ? '' : Math.round(x); }
  function rate() { if (yen != null) { ev = yen / ex(); put(n, ev); } else put(y, ev == null ? null : ev * ex()); t.textContent = m.p ? '狙い目の期待値がわかるときだけ入れてください。答え合わせに使います。円はこの記録の交換率（' + exText(ex(), true) + '）で換算します。' : '天井狙いなど、期待値が別にわかるときだけ入れてください。円はこの記録の交換率（1枚' + round2(ex()) + '円）で換算します。等価で計算された期待値は、枚数のほうに入れてください。'; }
  put(n, ev); rate(); m.onRate(function () { rate(); upd(); });
  y.input.addEventListener('input', function () { yen = num(y); ev = yen == null ? null : yen / ex(); put(n, ev); upd(); }); n.input.addEventListener('input', function () { yen = null; ev = num(n); put(y, ev == null ? null : ev * ex()); upd(); });
  return { upd: upd, el: h('div', {}, h('h2', {}, '期待値'), au, h('div', { class: 'grid2' }, y, n), t), get: function () { return ev == null ? '' : ev; } };
}
function evOf(r) { return r.ev !== '' && r.ev != null ? r.ev : autoEv(r, own(r), hintOf(r)); } // 期待差枚。手入力があれば優先する
function snapshot(r) { var hi = hintOf(r), no = noCount(r); if (!Logic.machine(r.machine) || no && !hi) { r.best = r.high = null; return; } var e = Logic.estimate(Logic.machine(r.machine), data(r, no ? 0 : r.games), Logic.mask([1, 1, 1, 1, 1, 1], hi)); r.best = r.games + r.preGames > 0 ? e.best : null; r.high = r.games + r.preGames > 0 ? +(e.high * 100).toFixed(1) : null; }
function editSheet(r, isNew, d) { // 稼働中・記録後・手入力の追加で使う。d=書きかけの内容
  var act = r.status === 'active', s = d ? Object.assign({}, r, d.v) : r, f = {
    date: field({ label: '日付', type: 'date', value: s.date }), hall: hallField({ value: s.hall, on: function (v) { m.hall(v); } }), machine: machField({ value: s.machine, mn: s.mn, hall: function () { return f.hall.input.value; }, on: kind, kind: r.p ? 'p' : 's' }), no: field({ label: '台番号', value: s.no }),
    pre: field({ label: '着席時の回転数', type: 'number', min: 0, value: s.preGames }), pb: field({ label: '着席時のBIG', type: 'number', min: 0, value: s.preBig }), pr: field({ label: '着席時のREG', type: 'number', min: 0, value: s.preReg }), games: field({ label: r.p ? '通常時の回転数' : '自分の回転数', type: 'number', min: 0, value: d ? s.own : own(r), full: !act }), memo: field({ label: 'メモ', area: true, ph: MEMOPH, value: s.memo }) }, tb = tieBox(act || isNew ? [] : tied(r), s.nt); if (tb.el) f.memo.firstChild.textContent = s.memo ? '収支の記録のメモ' : 'メモを追加';
  var g0 = d ? null : f.games.input.value, k = {}; KEYS.forEach(function (x) { k[x] = field({ label: LABEL[x], type: 'number', min: 0, value: s.c[x] }); });
  var kb = h('div', {}), kf, kid = s.machine;
  function kind(id) { kid = id; kb.textContent = ''; if (Logic.machine(id)) { kf = null; add(kb, [h('div', { class: 'grid2' }, k.grape, k.cherry), h('div', { class: 'grid3 gap' }, KEYS.slice(2).map(function (x) { return k[x]; })), h('p', { class: 'note' }, '「不明」は、単独かチェリー重複かわからなかった回数です。'), ug, uc]); } else { kf = (r.p || id === s.machine ? s.k : counters(id)).map(function (x) { var y = field({ label: x.n, type: 'number', min: 0, value: x.v }); y.n = x.n; y.c = x.c; return y; }); add(kb, h('div', { class: 'grid2' }, kf)); if (r.st && id === r.machine) add(kb, [h('h3', {}, '状態ごとの内訳'), h('div', { class: 'tw tight stt' }, stTable(r)), h('p', { class: 'note' }, '上の合計を直すと、差は「' + r.st.n[0] + '」に入ります。' + (act ? '状態ごとに直すときは、カウント画面でいまの状態のボタンをもう一度押します。' : ''))]); } if (eb) eb.upd(); }
  function auto() { var c = {}; KEYS.forEach(function (x) { c[x] = int(k[x].input.value, 0); }); return [{ p: r.p, status: 'done', machine: kid, c: c, preGames: int(f.pre.input.value, 0), preBig: int(f.pb.input.value, null), preReg: int(f.pr.input.value, null), useGrape: ug.input.checked, useCherry: uc.input.checked }, int(f.games.input.value, 0), hb.get()]; }
  var m = moneyFields(s, { hall: s.hall, fresh: isNew, yen: r.p }), ug = check('ブドウを推定に使う', s.useGrape), uc = check('チェリーを推定に使う', s.useCherry), wb = whyBox(str(s.why)), hb = hintBox(d ? s.hint : hintOf(r), function () { eb.upd(); }), eb = evBox(s.ev, m, auto), wf = whoField(s.who, function (v) { m.who(v); }); kind(s.machine);
  [f.games, f.pre, f.pb, f.pr, ug, uc].concat(KEYS.map(function (x) { return k[x]; })).forEach(function (x) { x.input.addEventListener('input', eb.upd); });
  var pb = photoBox(r.photos, d && d.photos, function () {
    var c = {}; KEYS.forEach(function (x) { c[x] = int(k[x].input.value, 0); });
    return { form: 'edit', id: r.id, date: r.date, v: Object.assign({ who: wf.get(), date: f.date.input.value, hall: f.hall.input.value, machine: kid, mn: mach(kid, r.mn).name, no: f.no.input.value, why: wb.get(), hint: hb.get(), ev: eb.get(), preGames: f.pre.input.value, preBig: f.pb.input.value, preReg: f.pr.input.value, own: f.games.input.value, memo: f.memo.input.value, nt: tb.get(), useGrape: ug.input.checked, useCherry: uc.input.checked, c: c, k: kf ? kf.map(function (x) { return { n: x.n, v: int(x.input.value, 0), c: x.c }; }) : [] }, m.get()) };
  });
  var body = [!act && !isNew && canReopen(r) && h('div', { class: 'gap' }, btn('この稼働を再開する', function () { reopenSheet(r); }, 'wide')), wf.el, h('h2', {}, '収支'), m.el, wb.el, !r.p && hb.el, eb.el, h('h2', {}, 'カウント'), kb, h('h2', {}, '台の情報'), h('div', { class: 'grid2' }, f.date, f.hall, f.machine, f.no, !r.p && [f.pre, f.pb, f.pr], f.games), h('h2', { id: 'memoAt' }, 'メモと写真'), tb.el, f.memo, pb.el,
    !isNew && h('div', { class: 'gap' }, btn(act ? 'この稼働を記録せずに削除' : 'この記録を削除', function () { sheet('削除しますか？', h('p', {}, r.date + '　' + r.mn + ' の記録を削除します。元に戻せません。' + (r.sa && stockId(r.sa.id) ? 'この記録で動かした貯玉の控えも、元の数に戻します。' : '')), [btn('やめる', close), btn('削除する', function () { syncStock(r, true); recs = recs.filter(function (x) { return x !== r; }); delPhotos(r.photos.map(function (p) { return p.id; })); saveRecs(); close(); render(); }, 'danger')]); }, 'danger wide'))];
  sheet(act ? '入力・修正' : isNew ? '記録を追加' : '記録を編集', body, btn('保存する', function () {
    if (!f.date.input.value) return toast('日付を入力してください'); if (m.bad()) return toast(m.bad()); if (pb.busy()) return toast(WAITP);
    var b0 = int(f.pb.input.value, null), pr = int(f.pr.input.value, null), pre = int(f.pre.input.value, 0);
    if ((b0 == null) !== (pr == null)) return toast('着席時のBIGとREGは両方入力してください');
    if ((b0 || 0) + (pr || 0) > pre) return toast('着席時のボーナス回数が回転数より多くなっています');
    var mc = r.machine !== kid; r.date = f.date.input.value; r.hall = f.hall.input.value; r.machine = kid; r.mn = mach(kid, r.mn).name; if (kf) { var nk = kf.map(function (x) { return { n: x.n, v: int(x.input.value, 0), c: x.c }; }); if (mc || JSON.stringify(nk) !== JSON.stringify(r.k.map(function (x) { return { n: x.n, v: x.v, c: x.c }; }))) { var ok0 = mc ? counters(kid) : r.k; nk.forEach(function (x) { var y = ok0.filter(function (z) { return z.n === x.n; })[0]; if (y && y.s) x.s = y.s; if (y && y.u) x.u = y.u; }); r.k = nk; r.log = []; } } else if (r.k.length) { r.k = []; r.log = []; } if (mc && act) stInit(r); else { if (mc) r.st = null; stFix(r); } r.no = f.no.input.value.trim(); r.why = wb.get(); r.ev = eb.get(); r.preGames = pre; r.preBig = b0; r.preReg = pr; r.photos = normPhotos(pb.list()); r.memo = f.memo.input.value; r.useGrape = ug.input.checked; r.useCherry = uc.input.checked;
    var changed = false; KEYS.forEach(function (x) { var n = int(k[x].input.value, 0); if (n !== r.c[x]) changed = true; r.c[x] = n; }); if (changed) r.log = [];
    r.who = wf.get(); Object.assign(r, m.get());
    setHint(r, hb.get());
    if (act) { if (f.games.input.value !== g0) r.clock = { base: int(f.games.input.value, 0), since: Math.max(Date.now(), r.clock.running ? r.clock.since : 0), running: r.clock.running }; }
    else { r.games = int(f.games.input.value, 0); snapshot(r); syncStock(r); }
    if (isNew) recs.push(r);
    tb.save(r); saveRecs(); pb.keep(); close(); if (bookView === 'settle') stay(); else render(); toast('保存しました');
  }, 'main'));
  onShut = pb.cancel; return pb;
}
// 終了した稼働の再開。今日か前日（日付をまたいだとき）の記録だけ
function canReopen(r) { var y = new Date(); y.setDate(y.getDate() - 1); return r.machine !== 'c:機種未入力' && r.date <= today() && r.date >= y.getFullYear() + '-' + pad2(y.getMonth() + 1) + '-' + pad2(y.getDate()); }
function reopenSheet(r) {
  var a = active(); if (a) return toast('「' + a.mn + '」が稼働中です。終了してから再開してください');
  sheet('稼働を再開しますか？', [h('p', {}, r.mn + (r.no ? '　' + r.no + '番台' : '') + '　' + fmt(r.games) + '回転'), h('p', {}, '回転数と回数、投資・回収、メモを引き継いで、続きから数えます。もう一度終了するまで、収支の合計には入りません。'), h('p', { class: 'note' }, '間にほかの人が打っていた場合は、再開せずに、新しく稼働を始めてください。直しかけの内容は保存されません。')],
    [btn('やめる', function () { editSheet(r); }), btn('再開する', function () { reopen(r); }, 'main')]);
}
function reopen(r) {
  var a = /^(\d+):(\d+)$/.exec(r.end), b = /^(\d+):(\d+)$/.exec(hm()); if (r.date === today() && a && b) r.brk = (r.brk || 0) + Math.max(0, b[1] * 60 + +b[2] - a[1] * 60 - a[2]);
  // 貯玉の控えはいったん元に戻し、次に終了したときに動かす。控えに反映していなかった記録は、反映しないままにする
  if (r.sa && stockId(r.sa.id)) r.sk = r.sa.id; else if (Logic.saved(r)) r.sk = 'off';
  if (r.p && r.k[1].v && r.invest === '' && r.cin === r.k[1].v * 1000) r.cin = ''; // 数えた現金は、終了のときに合計を入れ直す
  r.status = 'active'; r.re = true; r.best = r.high = null; r.log = []; r.clock = { base: r.games, since: Date.now(), running: !r.p };
  syncStock(r); saveRecs(); close(); setMode(r.p); buzz(30); go('play'); toast('稼働を再開しました');
}
function endSheet(r, d) {
  var s = d ? Object.assign({}, r, d.v) : r, yn = !d && r.p && r.cin === '' && r.invest === '' ? r.k[1].v * 1000 : 0, g = field({ label: r.p ? '通常時の合計回転数' : '最終の回転数（データカウンター）', type: 'number', min: 0, value: d ? s.last : r.preGames + own(r) }), m = moneyFields(Object.assign({}, s, { status: 'done' }, yn ? { cin: yn } : null), { hall: r.hall, fresh: true, yen: r.p }), wb = whyBox(str(s.why)), hb = hintBox(d ? s.hint : hintOf(r), function () { eb.upd(); }), eb = evBox(s.ev, m, function () { return [Object.assign({}, r, { status: 'done' }), (num(g) || 0) - r.preGames, hb.get()]; }), memo = field({ label: 'メモ', area: true, ph: MEMOPH, value: s.memo }); eb.upd(); g.input.addEventListener('input', eb.upd);
  var pb = photoBox(r.photos, d && d.photos, function () { return { form: 'end', id: r.id, date: r.date, v: Object.assign({ last: g.input.value, memo: memo.input.value, why: wb.get(), hint: hb.get(), ev: eb.get() }, m.get()) }; });
  sheet('稼働を終了' + (r.who ? '（' + whoName(r.who) + '）' : ''), [g, h('h2', {}, '収支'), r.re && h('p', { class: 'note' }, '再開した稼働です。前に入れた投資・回収が残っているので、増えた分を足してください。' + (r.p && !yn && r.k[1].v ? '数えた現金は、前の分と合わせて ' + fmt(r.k[1].v * 1000) + '円です。' : '')), yn > 0 && h('p', { class: 'note' }, '数えた現金 ' + fmt(yn) + '円を、投資に入れてあります。'), m.el, memo, pb.el, !r.p && hb.el, wb.el, eb.el], btn('終了して収支に記録', function () {
    var n = num(g); if (n == null || n < r.preGames) return toast('着席時の' + fmt(r.preGames) + '回転以上で入力してください'); if (m.bad()) return toast(m.bad()); if (pb.busy()) return toast(WAITP);
    r.photos = normPhotos(pb.list()); r.games = Math.round(n) - r.preGames; if (!r.re || !r.end || r.date === today()) r.end = hm(); delete r.re; r.memo = memo.input.value; r.why = wb.get(); r.ev = eb.get(); Object.assign(r, m.get()); r.status = 'done'; delete r.clock; r.log = []; setHint(r, hb.get()); snapshot(r); syncStock(r); saveRecs(); pb.keep(); if (jot && jot.r === r) jotSave(); close(); setMode(r.p); bookMonth = r.date.slice(0, 7); go('book'); toast('収支に記録しました');
  }, 'main'));
  onShut = pb.cancel; return pb;
}

/* ---------- メモ ---------- */
var mq = { q: '', by: 'date', date: '', hall: '', machine: '', photo: '' };
// メモがどの稼働のものか。rid（稼働中に書いたメモの印）が優先で、なければ日付・機種・ホールが合う稼働。1つに決まらなければ結びつけない
function recOf(n) {
  var r = n.rid && recs.filter(function (x) { return x.id === n.rid; })[0]; if (r) return r; if (!n.machine) return null;
  var L = recs.filter(function (x) { return x.date === n.date && x.machine === n.machine && (!n.hall || !x.hall || x.hall === n.hall); });
  if (L.length > 1) L = L.filter(function (x) { return x.start && n.time >= x.start && (!x.end || x.status === 'active' || n.time <= x.end); }); return L.length === 1 ? L[0] : null;
}
// 一覧に出すメモ。同じ台のメモ・写真・収支の記録のメモを1つにまとめる。parts=元のメモ（古い順）、r=結びついた稼働
function allNotes() {
  var G = [], ix = {};
  function put(key, p, r) { var g = Object.prototype.hasOwnProperty.call(ix, key) ? ix[key] : null; if (!g) { g = ix[key] = { parts: [], r: r, date: (r || p).date, hall: r && r.hall || p.hall, machine: (r || p).machine, mn: (r || p).mn }; G.push(g); } g.parts.push(p); }
  notes.forEach(function (n) { var r = recOf(n); put(r ? 'r' + r.id : n.machine ? 'k' + JSON.stringify([n.date, n.hall, n.machine]) : 'n' + n.id, n, r); });
  recs.forEach(function (r) { if (r.memo.trim() || r.photos.length || r.hint && r.status === 'done' && !Object.prototype.hasOwnProperty.call(ix, 'r' + r.id)) put('r' + r.id, { rec: r, date: r.date, time: r.end || r.start, hall: r.hall, machine: r.machine, mn: r.mn, text: r.memo, photos: r.photos }, r); });
  G.forEach(function (g) { g.parts.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; }); g.time = g.parts[g.parts.length - 1].time; g.hint = g.r ? hintOf(g.r) : g.parts.reduce(function (a, p) { return Math.max(a, p.hint || 0); }, 0); g.hintName = hintName(g.hint); g.text = g.parts.map(function (p) { return p.text.trim(); }).filter(Boolean).join('\n'); g.photos = [].concat.apply([], g.parts.map(function (p) { return p.photos; })); });
  return G.sort(function (a, b) { return a.date + a.time < b.date + b.time ? 1 : -1; });
}
// 収支の記録と結びついたメモを、記録の画面の中で直す欄。メモ画面と同じメモなので、直すと両方に反映される。L=対象のメモ、nt=書きかけの内容
function tieBox(L, nt) {
  nt = obj(nt); var F = L.slice().sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; }).map(function (n) {
    var x = h('textarea', { class: 'notein', maxlength: 5000, 'aria-label': 'メモ ' + n.time }), t = Object.prototype.hasOwnProperty.call(nt, n.id) ? str(nt[n.id]) : n.text; x.value = t;
    x.rows = Math.min(10, Math.max(2, t.split('\n').reduce(function (a, l) { return a + 1 + Math.floor(l.length / 21); }, 0))); return { n: n, x: x };
  });
  return { el: F.length > 0 && h('div', { class: 'ties' }, F.map(function (a) { return h('div', {}, h('small', { class: 'sub num' }, 'メモ　' + a.n.time), a.x, a.n.photos.length > 0 && h('div', { class: 'strip4', style: 'padding:8px 0 0' }, a.n.photos.slice(0, 4).map(function (p, i) { return thumb(a.n.photos, i, i === 3 && a.n.photos.length > 4 ? '+' + (a.n.photos.length - 4) : ''); }))); })),
    get: function () { var o = {}; F.forEach(function (a) { o[a.n.id] = a.x.value; }); return o; },
    save: function (r) { if (!F.length) return; F.forEach(function (a) { var y = normNote({ id: a.n.id, rid: r.id, date: r.date, time: a.n.time, hall: r.hall, machine: r.machine, mn: r.mn, text: a.x.value, photos: a.n.photos }); if (y) Object.assign(a.n, y); else notes = notes.filter(function (n) { return n !== a.n; }); }); saveNotes(); } };
}
function tied(r) { return notes.filter(function (n) { return recOf(n) === r; }); }
function noteCard(g, hide) { // まとまったメモは、それぞれの文を押すと、そのメモを直せる
  var one = g.parts.length === 1, ph = g.photos, no = g.r && g.r.no && g.r.no + '番台';
  var head = [hide !== 'date' && g.date.replace(/-/g, '/'), one && g.time, hide !== 'hall' && g.hall, hide !== 'machine' && g.mn, no, one && g.parts[0].rec && '収支の記録'].filter(Boolean).join('　');
  return h('div', { class: 'nt' }, h('div', { class: 'nth' }, h('span', { class: 'sub num grow' }, head), (g.r ? g.r.status === 'done' : g.date <= today()) && h('button', { type: 'button', class: 'nta', onclick: function () { if (g.r) editSheet(g.r); else quickSheet(g.date, { v: { p: /^p\d/.test(g.machine), who: '', date: g.date, hall: g.hall, machine: g.machine, tie: g.parts.map(function (n) { return n.id; }) } }); } }, g.r ? '収支を開く' : '収支を付ける'), g.machine && h('button', { type: 'button', class: 'nta', 'aria-label': g.mn + 'のメモに追記', onclick: function () { noteSheet({ date: g.date, hall: g.hall, machine: g.machine, mn: g.mn, rid: g.r ? g.r.id : '' }, true); } }, '追記')), g.hint > 0 && h('p', { class: 'hin' }, h('b', {}, g.hintName)),
    g.parts.map(function (n) { return h('button', { type: 'button', class: 'ntb', onclick: function () { if (n.rec) { editSheet(n.rec); $('memoAt').scrollIntoView(); } else noteSheet(n); } }, !one && h('small', { class: 'sub num' }, [n.time, n.rec && '収支の記録'].filter(Boolean).join('　')), n.text.trim() ? h('p', {}, n.text) : h('p', { class: 'sub' }, n.photos.length ? '写真' + n.photos.length + '枚' : n.rec ? '収支の記録' : '設定示唆のみ')); }),
    ph.length > 0 && h('div', { class: 'strip4' }, ph.slice(0, 4).map(function (p, i) { return thumb(ph, i, i === 3 && ph.length > 4 ? '+' + (ph.length - 4) : ''); })));
}
/* ---------- 写真 ---------- */
function thumb(L, i, more) {
  var p = L[i], im = h('img', { src: 'photo/' + p.id + '.t.jpg', alt: '', loading: 'lazy', decoding: 'async' }), b = h('button', { type: 'button', class: 'th', 'aria-label': (p.kind || '') + '写真' + (i + 1) + 'を拡大', onclick: function () { viewer.open(L, i); } }, im, more && h('i', {}, more), p.kind && !more && h('small', {}, p.kind));
  im.onerror = function () { im.remove(); b.classList.add('none'); }; return b;
}
function delPhotos(ids) { if (N && ids.length) N.deletePhotos(JSON.stringify(ids)); }
var waiting = null; // 写真の受け取り先
window.onPhotos = function () { var r = JSON.parse(N.pullPhotos()), f = waiting; waiting = null; store('draft', null); if (f) f(r.ids); else delPhotos(r.ids); if (r.failed) toast(r.ids.length ? r.failed + '枚は取り込めませんでした' : '写真を取り込めませんでした'); };
// 写真の追加欄。init=保存済み、cur=編集中の一覧、draft()=撮影中にアプリが終了したときに書き戻す内容
function photoBox(init, cur, draft) {
  var L = normPhotos(cur || init), had = init.map(function (p) { return p.id; }), dead = false, busy = false, row = h('div', { class: 'phs' }), msg = h('p', { class: 'note' });
  var el = h('div', { class: 'gap' }, row, h('div', { class: 'grid2' }, btn('写真を選ぶ', function () { ask(false); }), btn('カメラで撮る', function () { ask(true); })), msg);
  function drop(p) { L.splice(L.indexOf(p), 1); if (had.indexOf(p.id) < 0) delPhotos([p.id]); draw(); }
  function draw() {
    row.textContent = ''; msg.textContent = busy ? '写真を取り込んでいます…' : L.length ? L.length + '枚（最大' + MAXP + '枚）。写真を押すと拡大します。' : 'データ機、確定演出、ユニメモ、マイスロなどの画像を付けられます。';
    L.forEach(function (p, i) {
      var s = h('select', { 'aria-label': '写真' + (i + 1) + 'の種類' }, [''].concat(KINDS).map(function (k) { return h('option', { value: k }, k || '種類なし'); })); s.value = p.kind; s.addEventListener('change', function () { p.kind = s.value; });
      row.appendChild(h('div', { class: 'ph' }, thumb(L.map(function (x) { return { id: x.id, kind: '' }; }), i), s, h('button', { type: 'button', class: 'x', 'aria-label': '写真' + (i + 1) + 'を外す', onclick: function () { drop(p); } }, '外す')));
    });
  }
  function take(ids) { busy = false; if (dead) return delPhotos(ids); ids.forEach(function (id) { if (L.length < MAXP) L.push({ id: id, kind: '' }); else delPhotos([id]); }); draw(); }
  function ask(cam) {
    if (busy || waiting) return toast('写真を取り込み中です'); if (L.length >= MAXP) return toast('写真は1つのメモに' + MAXP + '枚までです');
    if (!N) return toast('写真はアプリ版で使えます');
    var d = draft(); d.photos = L; store('draft', d); waiting = take; busy = true; draw(); if (cam) N.takePhoto(); else N.pickPhotos(MAXP - L.length);
  }
  draw();
  return { el: el, take: take, wait: function () { waiting = take; }, busy: function () { return busy; }, list: function () { return L; },
    keep: function () { dead = true; var now = L.map(function (p) { return p.id; }); delPhotos(had.filter(function (id) { return now.indexOf(id) < 0; })); return normPhotos(L); },
    cancel: function () { if (dead) return; dead = true; delPhotos(L.map(function (p) { return p.id; }).filter(function (id) { return had.indexOf(id) < 0; })); } };
}
// 拡大表示。2本指で拡大縮小、軽く押すと切り替え、拡大中は指でなぞって移動
var viewer = (function () {
  var L, i, z, im, box, cap;
  function fit() { var r = Math.min(box.clientWidth / im.naturalWidth, box.clientHeight / im.naturalHeight); return im.naturalWidth * r; }
  function zoom(n, x, y) { // (x,y)=画面上で動かさない点
    n = Math.max(1, Math.min(8, n)); if (!im.naturalWidth) return; var a = im.getBoundingClientRect(), fx = (x - a.left) / a.width, fy = (y - a.top) / a.height; z = n; im.style.width = fit() * z + 'px';
    var b = im.getBoundingClientRect(); box.scrollLeft += b.left + fx * b.width - x; box.scrollTop += b.top + fy * b.height - y;
  }
  function show() {
    var p = L[i]; z = 1; box.textContent = ''; cap.textContent = [L.length > 1 && (i + 1) + ' / ' + L.length, p.kind].filter(Boolean).join('　') || '写真';
    im = h('img', { alt: p.kind || '写真', draggable: 'false' }); var me = im; im.onload = function () { if (im === me) { im.style.width = fit() + 'px'; } }; im.onerror = function () { box.textContent = ''; add(box, h('p', { class: 'sub' }, '画像が見つかりません。写真つきのバックアップから復元すると戻ります。')); };
    im.src = 'photo/' + p.id + '.jpg'; box.appendChild(im);
  }
  function open(list, n) {
    L = list; i = n; var v = $('viewer'), d0 = 0, z0 = 1, moved = false; v.textContent = ''; v.hidden = false; cap = h('b', {}); box = h('div', { class: 'vb' });
    var mid = function (t) { return [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)]; };
    box.addEventListener('touchstart', function (e) { if (e.touches.length === 2) { d0 = mid(e.touches)[2]; z0 = z; moved = true; } else if (e.touches.length === 1) moved = false; }, { passive: true });
    box.addEventListener('touchmove', function (e) { if (e.touches.length === 2 && d0) { e.preventDefault(); var m = mid(e.touches); zoom(z0 * m[2] / d0, m[0], m[1]); } }, { passive: false });
    box.addEventListener('click', function (e) { if (moved) { moved = false; return; } if (im) zoom(z > 1.05 ? 1 : 3, e.clientX, e.clientY); });
    var step = function (k) { i = (i + k + L.length) % L.length; show(); };
    add(v, [h('header', {}, cap, btn('閉じる', shutv)), box, L.length > 1 && h('footer', {}, btn('前の写真', function () { step(-1); }), btn('次の写真', function () { step(1); }))]); show(); v.querySelector('header button').focus({ preventScroll: true });
  }
  function shutv() { $('viewer').hidden = true; $('viewer').textContent = ''; im = null; }
  window.addEventListener('resize', function () { if (!$('viewer').hidden && im && im.naturalWidth) { z = 1; im.style.width = fit() + 'px'; } });
  return { open: open, shut: shutv };
})();
function noteSheet(n, isNew, d) { // d=書きかけの内容
  var o = n; n = Object.assign({}, n, d);
  var f = { date: field({ label: '日付', type: 'date', value: n.date }), hall: hallField({ value: n.hall, none: true }), machine: machField({ value: n.machine, mn: n.mn, none: true, hall: function () { return f.hall.input.value; }, on: function (v) { pachi(v); } }) };
  var rec0 = recOf(Object.assign({ time: hm() }, n)), hb = hintBox(d ? d.hint : rec0 ? hintOf(rec0) : n.hint, null, d && d.ht), pachi = function (v) { hb.el.style.display = /^p\d/.test(v) || rec0 && rec0.p ? 'none' : ''; }; pachi(n.machine || ''); hb.el.appendChild(h('p', { class: 'note' }, 'この台の収支の記録に回転数があれば、期待値を自動で計算します。'));
  var x = h('textarea', { class: 'notein', style: 'min-height:120px', maxlength: 5000, 'aria-label': 'メモの内容', placeholder: '設定示唆、店のクセ、狙い目、打ち方など' }); x.value = n.text || '';
  function rid() { return f.date.input.value === n.date && f.hall.input.value === (n.hall || '') && f.machine.input.value === (n.machine || '') ? n.rid : ''; } // 台を変えたら、元の稼働から離す
  var pb = photoBox(o.photos || [], d && d.photos, function () { return { id: isNew ? '' : o.id, rid: rid(), date: f.date.input.value || n.date, time: n.time, hall: f.hall.input.value, machine: f.machine.input.value, mn: n.mn, text: x.value, hint: hb.get(), ht: hb.touched() }; });
  sheet(isNew ? 'メモを書く' : 'メモを編集', [h('div', { class: 'grid2' }, f.date, f.hall, f.machine), h('div', { class: 'gap' }, x), hb.el, pb.el, !isNew && h('div', { class: 'gap' }, btn('このメモを削除', function () { sheet('削除しますか？', h('p', {}, 'このメモを削除します。元に戻せません。'), [btn('やめる', close), btn('削除する', function () { notes = notes.filter(function (y) { return y !== o; }); delPhotos((o.photos || []).map(function (p) { return p.id; })); saveNotes(); close(); render(); }, 'danger')]); }, 'danger wide'))], btn('保存する', function () {
    if (!f.date.input.value) return toast('日付を入力してください'); if (pb.busy()) return toast('写真を取り込み中です。少し待ってください'); var hi = hb.el.style.display ? 0 : hb.get(); if (!x.value.trim() && !pb.list().length && !hi) return toast('メモ、写真、設定示唆のどれかを入れてください');
    var y = normNote({ id: n.id, rid: rid(), date: f.date.input.value, time: n.time || hm(), hall: f.hall.input.value, machine: f.machine.input.value, mn: n.mn, text: x.value, photos: pb.list(), hint: hi }), rc = recOf(y);
    if (rc && !rc.p) y.hint = 0; // 記録と結びつくメモでは、記録のほうに持たせる
    if (!isNew) Object.assign(o, y); else if (y.text.trim() || y.photos.length || y.hint) notes.push(y);
    if (rc && !rc.p && (hb.touched() || hi > hintOf(rc))) { setHint(rc, hi); saveRecs(); } else notes = notes.filter(function (n) { return n.text.trim() || n.photos.length || n.hint; }); saveNotes(); pb.keep(); close(); render(); toast('メモを保存しました');
  }, 'main'));
  onShut = pb.cancel; if (isNew && !d) x.focus({ preventScroll: true }); return pb;
}
// 稼働中の書きかけ。ほかの画面へ移っても残し、保存しないまま稼働を終えたらメモとして残す
var jot = null, hintLine = null; // hintLine=稼働中の「設定示唆」の下に出す期待差枚を書き直す
function jotSave() { var j = jot; if (!j || j.pb.busy() || !(j.x.value.trim() || j.pb.list().length)) return false; var r = j.r; notes.push(normNote({ rid: r.id, date: r.date, time: hm(), hall: r.hall, machine: r.machine, mn: r.mn, text: j.x.value, photos: j.pb.list() })); saveNotes(); j.pb.keep(); jot = null; return true; }
function jotNew(r) {
  var x = h('textarea', { class: 'notein', maxlength: 5000, 'aria-label': '稼働中のメモ', placeholder: '示唆演出、周期、店の様子など' });
  return { r: r, x: x, pb: photoBox([], null, function () { return { id: '', rid: r.id, date: r.date, time: hm(), hall: r.hall, machine: r.machine, mn: r.mn, text: x.value }; }) };
}
function noteBox(r) { // 稼働中のメモ欄。同じ機種・同じ店の過去メモも出す
  if (!jot || jot.r !== r) { if (jot) jot.pb.cancel(); jot = jotNew(r); }
  var top = h('div', {}), box = h('div', {});
  function list() { box.textContent = ''; var al = allNotes(), me = al.filter(function (n) { return n.r === r; }), a = al.filter(function (n) { return n.r !== r; }), m = a.filter(function (n) { return n.machine === r.machine; }), hs = r.hall ? a.filter(function (n) { return n.hall === r.hall && n.machine !== r.machine; }) : [];
    if (me.length) add(box, [h('h3', {}, 'この台のメモ'), me.map(function (n) { return noteCard(n, 'machine'); })]);
    if (m.length) add(box, [h('h3', {}, 'この機種のメモ'), m.slice(0, 5).map(function (n) { return noteCard(n, 'machine'); })]); if (hs.length) add(box, [h('h3', {}, 'この店のメモ'), hs.slice(0, 5).map(function (n) { return noteCard(n, 'hall'); })]); }
  list();
  function put() { top.textContent = ''; add(top, [jot.x, jot.pb.el]); } put();
  hintLine = null; var hb = !r.p && hintBox(hintOf(r), function (v) { setHint(r, v); saveRecs(); list(); if (live) live(true); }), ln = h('p', { class: 'evauto' });
  if (hb && !Logic.machine(r.machine)) { hb.el.appendChild(ln); hintLine = function () {
    var G = own(r), hi = hintOf(r), e = autoEv(r, G, hi); ln.textContent = ''; if (!hi) return;
    add(ln, e == null ? evWhy(r, G, hi) : ['期待差枚 ', h('b', { class: 'num' }, sign(Math.round(e)) + '枚'), h('small', {}, fmt(G) + '回転と「' + hintName(hi) + '」から計算しています。' + estNote(r))]);
  }; }
  return h('div', {}, hb && hb.el, h('h2', {}, 'メモ'), top, h('div', { class: 'gap' }, btn('メモを追加', function () { if (jot.pb.busy()) return toast('写真を取り込み中です。少し待ってください'); if (!jotSave()) return toast('メモか写真を入れてください'); jot = jotNew(r); put(); list(); toast('メモを保存しました'); }, 'wide')), box);
}
var memoTab = 'note';
// 貯玉の種類。スロットとパチンコを選び、その中の種類（20スロ、5スロなど）を選ぶ。ない種類は1枚・1玉の円を入れて作る
function kindBox(p, y) {
  p = !!p; y = y || LK[p ? 'p' : 's'][0]; var sg = h('div', { class: 'seg gap' }), ch = h('div', { class: 'chips wrap', role: 'group', 'aria-label': '貸出の種類' }), ed = h('div', {}), open = false, last = {};
  function draw() {
    var k = p ? 'p' : 's', w = p ? 'パチ' : 'スロ'; sg.textContent = ch.textContent = ed.textContent = '';
    [[false, 'スロット（枚）'], [true, 'パチンコ（玉）']].forEach(function (a) { sg.appendChild(h('button', { type: 'button', 'aria-pressed': String(a[0] === p), onclick: function () { if (p === a[0]) return; last[k] = y; p = a[0]; y = last[p ? 'p' : 's'] || LK[p ? 'p' : 's'][0]; open = false; draw(); } }, a[1])); });
    kinds(p).concat(y).filter(function (n, i, a) { return a.indexOf(n) === i; }).forEach(function (n) { ch.appendChild(h('button', { type: 'button', 'aria-pressed': String(n === y), onclick: function () { y = n; open = false; draw(); } }, kindName(n, p))); });
    ch.appendChild(h('button', { type: 'button', 'aria-expanded': String(open), onclick: function () { open = !open; draw(); if (open) ed.querySelector('input').focus(); } }, '＋ 種類を追加'));
    if (open) {
      var i = field({ label: '何' + w + 'ですか（1' + U(p) + 'の貸出の円）', type: 'number', mode: 'decimal', step: 'any', min: 0, ph: p ? '例：2 → 2パチ' : '例：10 → 10スロ' }), go2 = function () { var v = kindNum(i.input.value); if (!v) return toast('0.01〜1000の数字を入れてください'); if (kinds(p).indexOf(v) < 0) { if (set.kinds[k].length >= 30) return toast('追加できる種類は30までです'); set.kinds[k].push(v); store('settings', set); } y = v; open = false; draw(); };
      i.input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go2(); } }); add(ed, h('div', { class: 'row gap' }, h('div', { class: 'grow' }, i), btn('追加', go2)));
    } else if (set.kinds[k].indexOf(y) >= 0 && !stock.some(function (s) { return s.p === p && s.y === y; })) add(ed, h('div', { class: 'gap' }, btn('「' + kindName(y, p) + '」を選択肢から消す', function () { set.kinds[k].splice(set.kinds[k].indexOf(y), 1); store('settings', set); y = LK[k][0]; draw(); }, 'wide')));
  }
  draw(); return { el: h('div', {}, sg, ch, ed), get: function () { return { p: p, y: y }; } };
}
function stockSheet(x) { // x=直す控え。なければ新規
  var kb = kindBox(x ? x.p : set.mode === 'p', x && x.y), f = { hall: hallField({ value: x ? x.hall : '', full: true }), n: field({ label: '貯玉の数', type: 'number', min: 0, value: x ? x.n : null, full: true }), note: field({ label: '補足', ph: '任意（有効期限など）', value: x ? x.note : '', full: true }) };
  sheet(x ? '貯玉を直す' : '貯玉を追加', [f.hall, kb.el, h('div', { class: 'grid2 gap' }, f.n, f.note), x && h('div', { class: 'gap' }, btn('この控えを削除', function () { sheet('削除しますか？', h('p', {}, x.hall + ' の貯玉（' + kindName(x.y, x.p) + '）' + fmt(x.n) + U(x.p) + 'の控えを削除します。元に戻せません。'), [btn('やめる', close), btn('削除する', function () { stock = stock.filter(function (y) { return y !== x; }); saveStock(); close(); render(); }, 'danger')]); }, 'danger wide'))], btn('保存する', function () {
    var n = num(f.n), y; if (!f.hall.input.value) return toast('ホールを選んでください'); if (n == null || n < 0) return toast('貯玉の数を0以上で入力してください');
    y = normStock({ id: x && x.id, hall: f.hall.input.value, n: n, p: kb.get().p, y: kb.get().y, note: f.note.input.value });
    if (stock.some(function (z) { return z !== x && z.hall === y.hall && z.p === y.p && z.y === y.y && z.note === y.note; })) return toast('この店の' + kindName(y.y, y.p) + 'は登録済みです。一覧から直してください');
    if (x) Object.assign(x, y); else stock.push(y); saveStock(); close(); render(); toast('貯玉を保存しました');
  }, 'main'));
}
function viewStock(box) {
  var L = stock.slice().sort(function (a, b) { return isFav(b.hall) - isFav(a.hall) || (a.at < b.at ? 1 : a.at > b.at ? -1 : a.hall < b.hall ? -1 : 1); });
  add(box, [btn('貯玉を追加', function () { stockSheet(null); }, 'main wide'), L.length ? h('div', { class: 'days gap' }, L.map(function (x) {
    return h('button', { type: 'button', class: 'day stk', onclick: function () { stockSheet(x); } }, h('span', { class: 'dm' }, h('b', {}, (isFav(x.hall) ? '★ ' : '') + x.hall), h('small', {}, [kindName(x.y, x.p), x.note].filter(Boolean).join('　')), h('small', {}, x.at.replace(/-/g, '/') + ' 更新')), h('span', { class: 'dv num' }, fmt(x.n) + U(x.p)));
  })) : h('p', { class: 'sub gap' }, 'まだありません。ホールごとの貯玉の数を控えておけます。'),
    h('p', { class: 'note gap' }, (L.length ? '店を押すと数を直せます。' : '') + '記録で「使った貯玉」「貯玉にした枚数（玉数）」を入れると、自動で増減します。ここで直した数は、収支には入りません。')]);
}
function viewMemo(v) {
  var box = h('div', { class: 'scroll' }), res = h('div', {}), A = allNotes(); v.appendChild(box);
  add(box, segBtns('mt', [['note', '稼働メモ'], ['stock', '貯玉'], ['unit', '台データ']], memoTab, function (x) { memoTab = x; })); if (memoTab === 'unit') return viewUnits(box); if (memoTab === 'stock') return viewStock(box);
  var q = h('input', { class: 'search', type: 'search', placeholder: 'メモを検索', 'aria-label': 'メモを検索' }); q.value = mq.q; q.addEventListener('input', function () { mq.q = q.value.trim(); draw(); });
  var uniq = function (k) { return A.map(function (n) { return n[k]; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }); };
  var sel = function (k, label, opts) { if (mq[k] && !opts.some(function (x) { return x[0] === mq[k]; })) mq[k] = ''; return field({ label: label, options: [['', 'すべて']].concat(opts), value: mq[k], on: function (e) { mq[k] = e.target.value; draw(); } }); };
  var fd = field({ label: '日付', type: 'date', value: mq.date, on: function (e) { mq.date = e.target.value; dz(); draw(); } }), dz = function () { fd.input.classList.toggle('all', !mq.date); }, fh = sel('hall', 'ホール', uniq('hall').map(function (x) { return [x, x]; })), fm = sel('machine', '機種', uniq('machine').map(function (x) { return [x, mach(x, (A.filter(function (n) { return n.machine === x; })[0] || {}).mn).name]; }));
  var fp = sel('photo', '写真', [['*', '写真あり']].concat(KINDS.map(function (k) { return [k, k]; })));
  var seg = h('div', { class: 'seg gap' });
  function segs() { seg.textContent = ''; [['date', '日付別'], ['hall', 'ホール別'], ['machine', '機種別']].forEach(function (x) { seg.appendChild(h('button', { type: 'button', 'aria-pressed': String(mq.by === x[0]), onclick: function () { mq.by = x[0]; segs(); draw(); } }, x[1])); }); }
  function draw() {
    res.textContent = ''; var L = A.filter(function (n) { return (!mq.date || n.date === mq.date) && (!mq.hall || n.hall === mq.hall) && (!mq.machine || n.machine === mq.machine) && (!mq.photo || n.photos.some(function (p) { return mq.photo === '*' || p.kind === mq.photo; })) && (!mq.q || Logic.hit([n.text, n.hall, n.mn, n.hintName].concat(n.photos.map(function (p) { return p.kind; })).join(' '), mq.q)); }), g = {}, order = [];
    L.forEach(function (n) { var k = mq.by === 'date' ? n.date.replace(/-/g, '/') : mq.by === 'hall' ? n.hall || 'ホール指定なし' : n.mn || '機種指定なし'; if (!Object.prototype.hasOwnProperty.call(g, k)) { g[k] = []; order.push(k); } g[k].push(n); });
    if (!L.length) add(res, h('p', { class: 'sub gap' }, A.length ? '条件に合うメモはありません。' : 'メモはまだありません。日付・ホール・機種をつけて残せます。'));
    order.forEach(function (k) { add(res, [h('h3', {}, k + '（' + g[k].length + '）'), g[k].map(function (n) { return noteCard(n, mq.by); })]); });
  }
  dz(); segs(); draw();
  add(box, [btn('メモを書く', function () { noteSheet({ date: today(), hall: mq.hall, machine: mq.machine }, true); }, 'main wide'), A.length > 0 && [h('div', { class: 'gap' }, q), h('div', { class: 'grid2 gap' }, fd, fh, fm, fp), seg], res,
    A.length > 0 && h('div', { class: 'gap' }, btn('メモをCSVで書き出す', function () { saveFile('slot-memo-' + today() + '.csv', 'text/csv', Logic.notesCsv(A.slice().reverse())); }, 'wide'))]);
}

/* ---------- 台データ ---------- */
// 自分で見た台の1日分（ジャグラーだけ）。{id, date, hall, machine, no, g=総回転数, b=BIG, r=REG}
// 自分の稼働は写しを持たず、記録から毎回拾う（ownUnits）。同じ日・同じ台を入力していれば、入力した数字を優先する
function normUnit(x) {
  x = obj(x); var no = Logic.unitNo(x.no), hall = str(x.hall).trim(), g = int(x.g, 0), b = int(x.b, 0), r = int(x.r, 0);
  if (!Logic.machine(x.machine) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date) || !hall || !no || !(g > 0) || b + r > g) return null;
  return { id: str(x.id) || uid(), date: x.date, hall: hall, machine: x.machine, no: no, g: g, b: b, r: r };
}
function saveUnits() { store('units', units); }
function ukey(x) { return x.date + '|' + x.no; }
function ownUnits(hall, id) {
  var o = {}; recs.forEach(function (r) {
    if (r.status !== 'done' || r.hall !== hall || r.machine !== id) return; var no = Logic.unitNo(r.no), hi = hintOf(r), nc = noCount(r), pre = r.preBig != null, g = r.games + (pre ? r.preGames : 0); if (!no || !(g > 0) || nc && !hi) return;
    var x = { rec: r, date: r.date, hall: hall, machine: id, no: no, g: g, b: bigs(r) + (r.preBig || 0), r: regs(r) + (r.preReg || 0), nc: nc, hint: hi }, k = ukey(x), y = o[k]; // 同じ日に打ち直した台は、回転数の多いほう
    if (y) x.hint = y.hint = Math.max(x.hint, y.hint); if (!y || x.g > y.g) o[k] = x;
  }); return o;
}
function unitList(hall, id) { // 入力した台と自分の稼働を合わせた一覧。near・high つき
  var m = Logic.machine(id), o = ownUnits(hall, id), L = []; if (!m || !hall) return L;
  units.forEach(function (u) { if (u.hall !== hall || u.machine !== id) return; var w = o[ukey(u)]; delete o[ukey(u)]; L.push({ u: u, date: u.date, hall: hall, machine: id, no: u.no, g: u.g, b: u.b, r: u.r, hint: w ? w.hint : 0 }); });
  Object.keys(o).forEach(function (k) { L.push(o[k]); });
  L.forEach(function (x) { var e = Logic.unitEst(m, x.rec ? data(x.rec, x.nc ? 0 : x.rec.games) : { games: x.g, grape: 0, cherry: 0, sBig: 0, cBig: 0, uBig: x.b, sReg: 0, cReg: 0, uReg: x.r }, x.hint); x.near = e.near; x.high = e.high; });
  return L.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : unoSort(a.no, b.no); });
}
function unoSort(a, b) { return (+a || 1e9) - (+b || 1e9) || (a < b ? -1 : a > b ? 1 : 0); }
var ud = { v: 'day', hall: null, m: '', date: '', by: 'no', cols: 40 }, UBY = [['no', '台番号'], ['tail', '末尾'], ['wd', '曜日'], ['day', '日付']];
function udInit() {
  if (ud.hall != null) return; var l = units[units.length - 1], r = recs.filter(function (r) { return Logic.machine(r.machine) && r.hall; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
  ud.hall = l ? l.hall : r ? r.hall : set.favs[0] || ''; ud.m = l ? l.machine : r ? r.machine : 'my5'; ud.date = today();
}
function md(d) { return +d.slice(5, 7) + '/' + +d.slice(8); }
function dayName(d) { return +d.slice(5, 7) + '月' + +d.slice(8) + '日（' + WD[wday(d)] + '）'; }
function r0(g, n) { return n > 0 && g > 0 ? '1/' + Math.round(g / n) : '—'; }
function pct(p) { return Math.round(p * 100) + '%'; }
function hiBar(p) { return h('span', { class: 'upc' }, '設定4以上 ', h('b', {}, pct(p)), h('span', { class: 'utr' }, h('i', { style: 'width:' + (p * 100).toFixed(1) + '%' }))); }
function uRow(a, t, s, p, fn, few) { return h('button', { type: 'button', class: 'uit' + (few ? ' few' : ''), onclick: fn }, h('span', { class: 'uno' + (a.length > 4 ? ' s' : '') }, a), h('span', { class: 'umid' }, t, h('small', {}, s)), hiBar(p)); }
function uMark(x) { return x.near > 3 ? 'k' + x.near + (x.g < 3000 && !x.hint ? ' kl' : '') : 'k0'; }
function uBR(x) { return x.nc ? 'BIG・REGの記録なし' : 'BIG ' + x.b + '　REG ' + x.r; }
function viewUnits(box) {
  udInit(); var res = h('div', {}), fh = hallField({ value: ud.hall, on: function (v) { ud.hall = v; draw(); } }), fm = field({ label: '機種', options: MACHINES.map(function (m) { return [m.id, m.name]; }), value: ud.m, on: function (e) { ud.m = e.target.value; draw(); } }), fd = ud.v === 'day' && field({ label: '日付', type: 'date', value: ud.date, on: function (e) { if (e.target.value) { ud.date = e.target.value; draw(); } } });
  add(box, [h('div', { class: 'uhide' }, segBtns('', [['day', '1日の台'], ['trend', '傾向'], ['map', '色の表']], ud.v, function (x) { ud.v = x; }), h('div', { class: 'grid2' }, fh, fd || fm), fd && h('div', { class: 'gap' }, fm)), res]);
  function draw() {
    res.textContent = ''; var L = unitList(ud.hall, ud.m);
    if (!ud.hall) return add(res, h('p', { class: 'sub gap' }, 'ホールを選ぶと、台データを入れられます。'));
    if (ud.v === 'day') return drawDay(L); if (!L.length) return add(res, [h('p', { class: 'sub gap' }, 'この店・この機種の台データはまだありません。「1日の台」から入れてください。'), h('p', { class: 'note' }, '台番号を入れた自分の稼働は、自動でここに入ります。')]);
    if (ud.v === 'trend') drawTrend(L); else drawMap(L);
  }
  function drawDay(all) {
    var L = all.filter(function (x) { return x.date === ud.date; }), c = L.filter(function (x) { return !x.nc; }), s = function (k) { return c.reduce(function (a, x) { return a + x[k]; }, 0); };
    add(res, [h('div', { class: 'gap' }, btn('台を追加', function () { unitSheet({ date: ud.date, hall: ud.hall, machine: ud.m }); }, 'main wide')), L.length ? [h('div', { class: 'usum' }, h('b', {}, L.length + '台'), c.length > 0 && h('span', {}, '合算 ' + r0(s('g'), s('b') + s('r')) + '　平均 ' + fmt(s('g') / c.length) + '回転')),
      h('div', { class: 'ulist' }, L.map(function (x) { return uRow(x.no, fmt(x.g) + '回転' + (x.nc ? '' : '　' + r0(x.g, x.b + x.r)), uBR(x) + (x.rec ? '　自分' : ''), x.high, function () { cellSheet(x); }); })), h('p', { class: 'note gap' }, 'BIG・REGからの目安です。低い設定のほうが多いものとして、控えめに計算しています。')]
      : [h('p', { class: 'sub gap' }, 'この日の台はまだありません。'), h('p', { class: 'note' }, 'ホールのデータカウンターで見た数字を入れてください。台番号を入れた自分の稼働は、自動でここに入ります。')]]);
  }
  function drawTrend(L) {
    var K = { no: function (x) { return x.no; }, tail: function (x) { return /^\d+$/.test(x.no) ? '末尾' + x.no.slice(-1) : ''; }, wd: function (x) { return WD[wday(x.date)] + '曜'; }, day: function (x) { return x.date.slice(-1) + 'のつく日'; } }, lim = ud.by === 'no' || ud.by === 'tail' ? 5 : 3, T = Logic.trend(L, K[ud.by], lim), D = {}; L.forEach(function (x) { D[x.date] = 1; }); D = Object.keys(D).sort();
    add(res, [h('div', { class: 'gap' }, segBtns('', UBY, ud.by, function (x) { ud.by = x; })), h('div', { class: 'usum' }, h('b', {}, '強い順'), h('span', {}, (D.length > 1 ? md(D[0]) + '〜' : '') + md(D[D.length - 1]) + '　' + D.length + '日・' + L.length + '件')),
      h('div', { class: 'ulist' }, T.map(function (t) { return uRow(t.k, 'REG ' + r0(t.g, t.r), '合算 ' + r0(t.g, t.b + t.r) + '　' + t.days + '日分', t.high, function () { trendSheet(ud.by, t, ud.hall, ud.m); }, t.few); })),
      h('p', { class: 'note gap' }, '％は1日ごとの可能性の平均です（回転数の多い日ほど重くみます）。' + (T.some(function (t) { return t.few; }) ? '薄い行は' + lim + '日分より少ないため、下に並べています。' : ''))]);
  }
  function drawMap(L) {
    var D = {}, U = {}, M = {}; L.forEach(function (x) { D[x.date] = 1; U[x.no] = 1; M[ukey(x)] = x; }); D = Object.keys(D).sort(); U = Object.keys(U).sort(unoSort); var all = D.length; D = D.slice(-ud.cols);
    var ik = ud.hall + '|' + ud.m, st = set.isles[ik] || [], ni = isleCount(U, st), FR = {}, any = false; // 3台以上の並びの枠。薄い色（3,000回転未満）の台は数えない
    D.forEach(function (d) { Logic.runs(U, st, function (n) { var x = M[d + '|' + n]; return x && x.near > 3 && !/kl/.test(uMark(x)); }).forEach(function (r) { any = true; for (var i = r.a; i <= r.b; i++) FR[d + '|' + U[i]] = 'fr' + (r.all ? ' fa' : '') + (i === r.a ? ' ft' : '') + (i === r.b ? ' fb' : ''); }); });
    var leg = function (k, t, s) { return h('span', {}, h('i', { class: k, 'aria-hidden': 'true' }, t), s); }, w = h('div', { class: 'uct', tabindex: 0, 'aria-label': '台番号と日付の表' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '台番号'), D.map(function (d) { return h('th', { scope: 'col' }, md(d), h('br'), WD[wday(d)]); }))),
      h('tbody', {}, U.map(function (n, i) { return h('tr', { class: i && st.length && Logic.isle(n, st) !== Logic.isle(U[i - 1], st) ? 'sep' : null }, h('th', { scope: 'row' }, n), D.map(function (d) { var x = M[d + '|' + n], f = FR[d + '|' + n]; return h('td', { class: f }, h('button', { type: 'button', class: x ? uMark(x) : 'kx', 'data-k': d + '|' + n, 'aria-label': n + '番台 ' + md(d) + ' ' + (x ? x.near > 3 ? '設定' + x.near + 'に近い' : '設定1から3に近い' : '記録なし') + (f ? /fa/.test(f) ? ' 列の全台' : ' 並び' : '') }, x ? x.near > 3 ? String(x.near) : '・' : '—')); })); }))));
    w.addEventListener('click', function (e) { var b = e.target.closest('button'), k = b && b.getAttribute('data-k'); if (!k) return; if (M[k]) cellSheet(M[k]); else unitSheet({ date: k.slice(0, 10), hall: ud.hall, machine: ud.m, no: k.slice(11) }); });
    add(res, [h('div', { class: 'uttl' }, ud.hall + '　' + mach(ud.m).name), h('div', { class: 'uleg' }, leg('k4', '4', '設定4に近い'), leg('k5', '5', '5に近い'), leg('k6', '6', '6に近い'), leg('k0', '・', '1〜3'), leg('k6 kl', '6', '薄い色は3,000回転未満'), any && leg('lf', '', '3台以上の並び'), st.length > 0 && leg('lf fa', '', '列の全台')), w,
      h('div', { class: 'uhide' }, all > D.length && h('div', { class: 'gap' }, btn('前の日付も表示（残り' + (all - D.length) + '日）', function () { ud.cols += 40; draw(); }, 'wide')), U.length > 1 && h('div', { class: 'gap' }, btn(ni > 1 ? '列の区切りを直す（' + ni + '列）' : '島の列の区切りを決める', function () { isleSheet(ik, U); }, 'wide')), h('p', { class: 'note gap' }, '記録のある日だけを並べています。色は「その設定に近い出方だった」という意味で、設定が決まったわけではありません。スマホを横にすると、表だけを大きく見られます。'))]);
    w.scrollLeft = 1e6;
  }
  draw();
}
// 島の列の区切り。列の先頭の台を押すと、そこで分かれる
function isleCount(U, st) { return U.filter(function (n, i) { return +n > 0 && (!i || Logic.isle(n, st) !== Logic.isle(U[i - 1], st)); }).length; }
function isleSheet(k, U) {
  var st = (set.isles[k] || []).slice(), box = h('div', {}), L = U.filter(function (n) { return +n > 0; });
  function draw() {
    box.textContent = ''; var G = []; L.forEach(function (n) { var c = Logic.isle(n, st), g = G[G.length - 1]; if (!g || g.c !== c) G.push(g = { c: c, l: [] }); g.l.push(n); });
    add(box, G.map(function (g, i) { return h('div', { class: 'isl' }, h('b', {}, (i + 1) + '列目'), h('span', { class: 'sub' }, '　' + g.l[0] + (g.l.length > 1 ? '〜' + g.l[g.l.length - 1] : '') + '（' + g.l.length + '台）'), h('div', { class: 'chips wrap' }, g.l.map(function (n, j) { var head = i > 0 && !j; return h('button', { type: 'button', 'data-n': n, 'aria-pressed': String(head), disabled: !i && !j, 'aria-label': n + (head ? ' ここの区切りをなくす' : ' ここから新しい列にする'), onclick: function () { var had = st.filter(function (x) { return Logic.isle(n, [x]) && !Logic.isle(L[L.indexOf(n) - 1], [x]); }); st = had.length ? st.filter(function (x) { return had.indexOf(x) < 0; }) : st.concat(+n).sort(function (a, b) { return a - b; }); draw(); var b = box.querySelector('[data-n="' + n + '"]'); if (b) b.focus({ preventScroll: true }); } }, n); }))); }));
  }
  draw(); sheet('島の列の区切り', [h('p', { class: 'note' }, '2列目から、列の先頭になる台番号を押してください。そこで列が分かれます。もう一度押すと元に戻ります。'), box], btn('決定', function () { var n = isleCount(L, st); if (n > 1) set.isles[k] = st; else delete set.isles[k]; set = normSet(set); store('settings', set); close(); render(); toast(n > 1 ? n + '列に分けました' : '列の区切りをなくしました'); }, 'main wide'));
}
// 1台の1日分
function cellSheet(x) {
  var gr = x.rec && !x.nc && (x.rec.useGrape && x.rec.c.grape || x.rec.useCherry && x.rec.c.cherry);
  sheet(x.no + '番台　' + dayName(x.date), [h('div', { class: 'uleg one' }, h('span', {}, h('i', { class: uMark(x) }, x.near > 3 ? String(x.near) : '・'), x.near > 3 ? '設定' + x.near + 'に近い出方' : '設定1〜3に近い出方')),
    h('div', { class: 'ures' }, h('b', {}, fmt(x.g) + '回転'), h('div', { class: 'sub' }, x.nc ? 'BIG・REGの記録なし' : ['BIG ' + x.b + '（' + r0(x.g, x.b) + '）　REG ' + x.r + '（' + r0(x.g, x.r) + '）', h('br'), '合算 ' + r0(x.g, x.b + x.r)], h('br'), '設定4以上 ' + pct(x.high) + (x.hint ? '　' + hintName(x.hint) : ''))),
    x.rec && h('p', { class: 'note gap' }, '自分の稼働の記録です。' + (gr || x.hint ? [gr && '数えた小役', x.hint && '設定示唆'].filter(Boolean).join('と') + 'も計算に入れています。' : '')), h('p', { class: 'note gap' }, '設定が決まったという意味ではありません。何日分も並べて見てください。')],
    x.rec ? btn('収支の記録を開く', function () { editSheet(x.rec); }, 'wide') : btn('数字を直す', function () { unitSheet(x.u, true); }, 'wide'));
}
// 傾向の行を押したとき。台番号は曜日ごとの強さ、ほかは台番号ごとの強さも出す
function trendSheet(by, t, hall, id) {
  var W = [1, 2, 3, 4, 5, 6, 0].map(function (k) { var y = Logic.trend(t.list.filter(function (x) { return wday(x.date) === k; }), function () { return 'a'; }, 0)[0]; return { k: k, v: y ? y.high : null, n: y ? y.days : 0 }; }), mx = Math.max.apply(null, W.map(function (x) { return x.v == null ? -1 : x.v; })), ns = W.filter(function (x) { return x.n; }).map(function (x) { return x.n; }), lo = Math.min.apply(null, ns), hi = Math.max.apply(null, ns), cap = 40, R = t.list.slice().reverse(), box = h('div', { class: 'ulist in' });
  var sub = by === 'no' ? [] : Logic.trend(t.list, function (x) { return x.no; }, 0).slice(0, 10);
  (function more(i) { R.slice(i, i + cap).forEach(function (x) { box.appendChild(uRow(by === 'no' ? md(x.date) + '（' + WD[wday(x.date)] + '）' : x.no, fmt(x.g) + '回転', (by === 'no' ? '' : md(x.date) + '（' + WD[wday(x.date)] + '）　') + uBR(x), x.high, function () { cellSheet(x); })); }); if (R.length > i + cap) { var b = btn('さらに表示（残り' + (R.length - i - cap) + '件）', function () { b.remove(); more(i + cap); }, 'wide'); box.appendChild(b); } })(0);
  sheet(by === 'no' ? t.k + '番台' : t.k, [h('p', { class: 'sub' }, hall + '　' + mach(id).name + '　' + t.days + '日分'), h('div', { class: 'ures' }, h('span', { class: 'sub' }, '設定4以上（平均）'), h('br'), h('b', {}, pct(t.high)), h('span', { class: 'sub' }, '　合算 ' + r0(t.g, t.b + t.r) + '　REG ' + r0(t.g, t.r))),
    by !== 'wd' && [h('h3', {}, '曜日ごと'), h('div', { class: 'ucols' }, W.map(function (x) { return h('div', { class: x.v != null && x.v === mx ? 'hi' : null }, x.v == null ? '—' : pct(x.v), h('i', { style: 'height:' + (x.v == null ? 0 : Math.max(3, Math.round(x.v * 90))) + 'px' }), WD[x.k]); })), h('p', { class: 'note' }, '1つの曜日は' + (lo === hi ? lo : lo + '〜' + hi) + '日分です。' + (hi < 4 ? 'まだ少ないので、参考までに。' : ''))],
    sub.length > 1 && [h('h3', {}, '強い台'), h('div', { class: 'ulist in' }, sub.map(function (y) { return uRow(y.k, 'REG ' + r0(y.g, y.r), '合算 ' + r0(y.g, y.b + y.r) + '　' + y.days + '日分', y.high, function () { trendSheet('no', Logic.trend(unitList(hall, id).filter(function (x) { return x.no === y.k; }), function (x) { return x.no; }, 0)[0], hall, id); }); }))], h('h3', {}, 'これまでの記録'), box]);
}
// 台の入力。続けて入れるときは、保存すると台番号が1つ進む
function unitSheet(s, isEdit) {
  var I = function (l, v) { var f = field({ label: l, type: 'number', min: 0, value: v }); f.classList.add('ubig'); f.input.addEventListener('input', upd); return f; }, f = { no: field({ label: '台番号', value: s.no || '', mode: 'numeric', on: function () { upd(); } }), g: I('総回転数', s.g), b: I('BIG', s.b), r: I('REG', s.r) }, res = h('div', { class: 'ures', 'aria-live': 'polite' }), inf = h('div', {}), foot = btn('', save, 'main wide'), fd = isEdit && field({ label: '日付', type: 'date', value: s.date }); f.no.classList.add('ubig'); f.no.input.maxLength = 10;
  function get() { return { id: isEdit ? s.id : '', date: isEdit ? fd.input.value : s.date, hall: s.hall, machine: s.machine, no: f.no.input.value, g: num(f.g), b: num(f.b), r: num(f.r) }; }
  function next() { var n = Logic.unitNo(f.no.input.value); return /^\d+$/.test(n) ? String(+n + 1) : ''; }
  function upd() {
    var x = get(), no = Logic.unitNo(x.no), ok = x.g > 0 && x.b != null && x.r != null && x.b + x.r <= x.g, L = unitList(s.hall, s.machine).filter(function (y) { return y.date === x.date; }), same = L.filter(function (y) { return y.no === no && !(isEdit && y.u === s); })[0]; res.textContent = inf.textContent = '';
    add(res, [h('span', { class: 'sub' }, '設定4以上の可能性'), h('br'), h('b', {}, ok ? pct(Logic.unitEst(Logic.machine(s.machine), { games: x.g, grape: 0, cherry: 0, sBig: 0, cBig: 0, uBig: x.b, sReg: 0, cReg: 0, uReg: x.r }, 0).high) : '—'), ok && h('span', { class: 'sub' }, '　合算 ' + r0(x.g, x.b + x.r) + '　BIG ' + r0(x.g, x.b) + '　REG ' + r0(x.g, x.r))]);
    if (same) add(inf, h('p', { class: 'note warn gap' }, no + '番台は' + (same.rec ? '自分の稼働から入っています。保存すると、ここで入れた数字を優先します。' : '入力済みです。保存すると、この数字に置き換えます。')));
    if (!isEdit && L.length) add(inf, h('p', { class: 'note gap' }, 'この日の台：' + L.map(function (y) { return y.no; }).join('　')));
    foot.textContent = isEdit ? '保存する' : '保存して次の台へ' + (next() ? '（' + next() + '）' : '');
  }
  function save() {
    var x = get(); if (!Logic.unitNo(x.no)) return toast('台番号を入力してください'); if (!x.date) return toast('日付を入力してください'); if (!(x.g > 0)) return toast('総回転数を入力してください'); if (x.g > 20000) return toast('総回転数が多すぎます。数字を確認してください'); if (x.b == null || x.r == null) return toast('BIGとREGを入力してください（ないときは0）');
    var n = normUnit(x); if (!n) return toast('BIG・REGの回数が回転数より多くなっています');
    units = units.filter(function (y) { return !(y.id === n.id || y.hall === n.hall && y.machine === n.machine && ukey(y) === ukey(n)); }).concat(n); saveUnits(); toast(n.no + '番台を保存しました');
    if (isEdit) { close(); return render(); }
    var q = next(); [f.g, f.b, f.r].forEach(function (y) { y.input.value = ''; }); f.no.input.value = q; render(); upd(); (q ? f.g : f.no).input.focus();
  }
  upd();
  sheet(isEdit ? '台データを直す' : '台を追加', [h('p', { class: 'sub' }, s.hall + '　' + mach(s.machine).name + (isEdit ? '' : '　' + dayName(s.date))), h('div', { class: 'grid2' }, f.no, f.g, f.b, f.r), fd && h('div', { class: 'gap' }, fd), res, inf, h('p', { class: 'note gap' }, 'BIG・REGだけの計算なので、1日分は目安です。'),
    isEdit && h('div', { class: 'gap' }, btn('この台データを削除', function () { sheet('削除しますか？', h('p', {}, s.no + '番台　' + dayName(s.date) + 'の台データを削除します。元に戻せません。'), [btn('やめる', close), btn('削除する', function () { units = units.filter(function (y) { return y !== s; }); saveUnits(); close(); render(); }, 'danger')]); }, 'danger wide'))], foot);
}

/* ---------- 機種 ---------- */
var pick = null, dataTab = 'find', dq = '', dscope = 'c';
function table(head, rows, wrap) { return h('div', { class: wrap ? 'tw tight cmp' : 'tw tight' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(function (x) { return h('th', {}, x); }))), h('tbody', {}, rows.map(function (r) { return h('tr', {}, r.map(function (c, i) { return h('td', { class: wrap && !i ? 'wrap' : null }, c); })); })))); }
var S6 = ['設定1', '設定2', '設定3', '設定4', '設定5', '設定6'], cmp = 'pay';
function viewData(v) {
  var box = h('div', { class: 'scroll' }); v.appendChild(box);
  if (pick) {
    var M = mach(pick), pp = M.pachi || M.custom && recs.some(function (r) { return r.machine === pick && r.p; }) && !recs.some(function (r) { return r.machine === pick && !r.p; }), mine = recs.filter(function (r) { return r.machine === pick && r.status === 'done'; }), mm = mine.map(Logic.money).filter(function (x) { return x.diff != null; }), nn = allNotes().filter(function (n) { return n.machine === pick; });
    add(box, [btn('← 機種一覧', function () { pick = null; render(); }), h('h1', { class: 'gap' }, M.name), h('p', { class: 'sub' }, [M.maker, M.date && '導入 ' + M.date.replace(/-/g, '/'), M.pay && '機械割 ' + M.pay].filter(Boolean).join('　')), M.prob && h('p', { class: 'sub' }, '大当り確率 ' + M.prob + (M.sets ? '（設定1〜6）' : '')),
      h('div', { class: LIST && !pp ? 'tiles' : 'tiles two' }, [['自分の稼働', mine.length + '回'], ['差' + U(pp), val(mm.length ? mm.reduce(function (a, x) { return a + x.diff; }, 0) : null, U(pp))], ['全国の設置', M.n ? fmt(M.n) + '店' : '—']].slice(0, LIST && !pp ? 3 : 2).map(function (t) { return h('div', { class: 'tile' }, h('small', {}, t[0]), h('b', {}, t[1])); })),
      h('h2', {}, 'メモ'), nn.map(function (n) { return noteCard(n, 'machine'); }), btn('この機種のメモを書く', function () { noteSheet({ date: today(), hall: '', machine: pick }, true); }, 'wide')]);
    if (M.jug) jugDetail(box, M.jug); else if (!pp) { var pk = marks(pick), kl = counters(pick); add(box, [h('h2', {}, '稼働中のカウンター'), h('div', { class: 'ktags' }, kl.map(function (x) { return h('span', { style: 'background:' + COLORS[x.c][1] }, (pk[x.n] ? '★' : '') + x.n); })), h('p', { class: 'note' }, Object.keys(pk).length ? '★は設定差があるとされる項目です（' + CATALOG_ASOF.replace(/-/g, '/') + ' 時点の解析情報）。' : 'この機種の設定差は確認できていないため、標準の項目です。自由に変えられます。'), btn('項目と色を変える', function () { keySheet(pick); }, 'wide'), h('div', { class: 'gap' }, btn('状態（CZ・AT中など）の分け方', function () { stSheet(pick); }, 'wide'))]); }
    if (M.halls.length && (area() || {}).p === '北海道') add(box, [h('h2', {}, '札幌の設置店（' + M.halls.length + '店）'), table(['ホール', '区', '台数'], M.halls.slice().sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return [x[0].name, x[0].city.replace('札幌市', ''), x[1] + '台']; }), true), h('p', { class: 'note' }, CATALOG_ASOF.replace(/-/g, '/') + ' 時点の掲載情報です。')]);
    return;
  }
  add(box, h('div', { class: 'seg' }, [['find', '機種をさがす'], ['jug', 'ジャグ設定差'], ['rev', 'ブドウ逆算']].map(function (x) { return h('button', { type: 'button', 'aria-pressed': String(dataTab === x[0]), onclick: function () { dataTab = x[0]; render(); } }, x[1]); })));
  if (dataTab === 'find') {
    var q = h('input', { class: 'search', type: 'search', placeholder: '機種名・メーカーで検索', 'aria-label': '機種名・メーカーで検索' }), res = h('div', { class: 'mlist' }), sg = h('div', { class: 'chips' }); q.value = dq; q.addEventListener('input', function () { dq = q.value.trim(); draw(); });
    var draw = function () {
      if (!LIST && dscope === 'c') dscope = 'n'; sg.textContent = ''; (LIST ? [['c', '設置店が多い順']] : []).concat([['n', '新しい順（全機種）'], ['p', 'パチンコ'], ['me', '打った機種']]).forEach(function (x) { sg.appendChild(h('button', { type: 'button', 'aria-pressed': String(dscope === x[0]), onclick: function () { dscope = x[0]; draw(); } }, x[1])); });
      var L = dscope === 'me' ? recent('machine', notes).map(function (i) { return mach(i); }) : Object.keys(CATM).map(function (k) { return CATM[k]; }).filter(function (m) { return out(m) && (dscope === 'p' ? m.pachi : !m.pachi && (dscope === 'n' || m.n)); }); if (dscope === 'p') L.sort(function (a, b) { return b.sets - a.sets || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0); }); if (dscope === 'c') L.sort(function (a, b) { return b.n - a.n; }); if (dq) L = L.filter(function (m) { return Logic.hit(m.name + ' ' + m.maker, dq); });
      res.textContent = ''; add(res, h('p', { class: 'note' }, L.length + '機種' + (dscope === 'p' ? '（設定付きを上に並べています）' : ''))); (function more(i) { L.slice(i, i + 60).forEach(function (m) { add(res, h('button', { type: 'button', class: 'opt', onclick: function () { pick = m.id; render(); } }, m.name, h('small', {}, msub(m, [m.sets && '設定付き', m.prob, m.pay && '機械割\u00a0' + m.pay, m.n && '全国\u00a0' + fmt(m.n) + '店'].filter(Boolean).join('　'))))); }); if (L.length > i + 60) { var b = btn('さらに表示（残り' + (L.length - i - 60) + '件）', function () { b.remove(); more(i + 60); }, 'wide gap'); add(res, b); } })(0);
    }; draw(); add(box, [q, sg, res]); return;
  }
  if (dataTab === 'rev') return add(box, [h('h1', {}, 'ブドウ逆算'), h('p', { class: 'sub' }, '自分で数えていない台のブドウ確率を、差枚から見積もります。')].concat(grapeBox()));
  jugTable(box);
}
function jugDetail(box, m) {
    var gk = m.big.map(function (x, i) { return 1 / (1 / x + 1 / m.reg[i]); }), one = function (a, d) { return function (x, i) { return a ? '1/' + a[i].toFixed(d) : '不明'; }; };
    var ds = m.pay.map(function (p) { return sign(Math.round(Logic.expectedDiff(p, 8000))) + '枚'; });
    add(box, [h('h2', {}, 'ボーナス確率と機械割'), table(['設定', 'BIG', 'REG', '合算', '機械割'], S6.map(function (s, i) { return [s.slice(2), one(m.big, 1)(0, i), one(m.reg, 1)(0, i), one(gk, 1)(0, i), m.pay[i].toFixed(1) + '%']; })),
      h('h2', {}, '小役確率'), table(['設定', 'ブドウ', '非重複チェリー', '8,000回転の差枚'], S6.map(function (s, i) { return [s.slice(2), one(m.grape, 2)(0, i), one(m.cherry, 2)(0, i), ds[i]]; })), m.cherryRef && h('p', { class: 'note' }, '非重複チェリー：' + m.cherryRef),
      btn('この機種でブドウ逆算', function () { grapeSheet({ id: m.id }); }, 'wide gap'),
      h('h2', {}, 'ボーナスの内訳')]);
    if (m.sBig || m.sReg) add(box, table(['設定', '単独BIG', 'チェリーBIG', '単独REG', 'チェリーREG'], S6.map(function (s, i) { return [s.slice(2), one(m.sBig, 1)(0, i), m.sBig ? '1/' + Logic.rest(m.big[i], m.sBig[i]).toFixed(0) : '不明', one(m.sReg, 1)(0, i), m.sReg ? '1/' + Logic.rest(m.reg[i], m.sReg[i]).toFixed(0) : '不明']; })));
    else add(box, h('p', { class: 'sub' }, '単独とチェリー重複の設定別確率は、確認できる値がありません。'));
    add(box, h('p', { class: 'note' }, 'BIG・REG・機械割はメーカー公表値。' + m.src + (m.sBig ? ' チェリーBIGは合計から単独を引いた値です。' : '')));
}
function jugTable(box) {
  var C = { pay: ['機械割', function (m, i) { return m.pay[i].toFixed(1); }], big: ['BIG', function (m, i) { return m.big[i].toFixed(1); }], reg: ['REG', function (m, i) { return m.reg[i].toFixed(1); }], tot: ['合算', function (m, i) { return (1 / (1 / m.big[i] + 1 / m.reg[i])).toFixed(1); }], grape: ['ブドウ', function (m, i) { return m.grape[i].toFixed(2); }], cherry: ['チェリー', function (m, i) { return m.cherry ? m.cherry[i].toFixed(1) : '—'; }], sReg: ['単独REG', function (m, i) { return m.sReg ? m.sReg[i].toFixed(0) : '—'; }] };
  add(box, [h('h1', {}, '現行ジャグラー 全' + MACHINES.length + '機種'), h('div', { class: 'seg many' }, Object.keys(C).map(function (k) { return h('button', { type: 'button', 'aria-pressed': k === cmp ? 'true' : 'false', onclick: function (e) { var x = e.currentTarget.parentNode.scrollLeft; cmp = k; render(); document.querySelector('.seg.many').scrollLeft = x; } }, C[k][0]); })),
    h('p', { class: 'sub' }, cmp === 'pay' ? '機械割（%）' : C[cmp][0] + '確率（1/x の x）'),
    table(['機種'].concat(S6), MACHINES.map(function (m) { return [h('button', { type: 'button', class: 'link', onclick: function () { pick = m.id; render(); } }, m.short)].concat(S6.map(function (_, i) { return C[cmp][1](m, i); })); }), true),
    h('p', { class: 'note' }, '機種名をタップすると詳細を表示します。「—」は設定差が不明または無い項目です。BIG・REG・機械割はメーカー公表値、小役と内訳は調査値です（' + DATA_ASOF.replace(/-/g, '/') + ' 時点）。')]);
}

/* ---------- 収支 ---------- */
var bookView = 'cal', bookMonth = today().slice(0, 7), bookRange = 'm', bookBy = 'machine', bookChart = 'sum', bookUnit = 'yen';
function segBtns(cls, list, cur, fn) { return h('div', { class: 'seg ' + cls }, list.map(function (x) { return h('button', { type: 'button', 'aria-pressed': String(x[0] === cur), onclick: function () { fn(x[0]); render(); } }, x[1]); })); }
var WD = '日月火水木金土';
function wday(d) { var p = d.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).getDay(); }
function monthStep(d) { var p = bookMonth.split('-').map(Number), t = new Date(p[0], p[1] - 1 + d, 1); bookMonth = t.getFullYear() + '-' + pad2(t.getMonth() + 1); render(); }
function won(m) { return (m.yen != null ? m.yen : m.diff) > 0; } // 交換率で勝ち負けが変わるので円で決める
function calYen(n) { var a = Math.abs(n); return (n < 0 ? '−' : '') + (a >= 1000000 ? (a / 10000).toFixed(a >= 10000000 ? 0 : 1) + '万' : fmt(a)); }
// 画面に出す収支。設定がONなら、交通費と経費を差し引く
function yenOf(r) { return set.cost ? Logic.net(r) : Logic.money(r).yen; }
function costText(r) { var c = Logic.cost(r); return c ? '経費 ' + fmt(c) + set.unit : ''; }
// 期間の経費と、差し引くかの切り替え。経費のない期間には出さない
function costBox(L) {
  var t = 0, o = 0, g = 0, w = 0; L.forEach(function (r) { if (r.status !== 'done') return; t += Logic.cost({ tc: r.tc }); o += Logic.cost({ oc: r.oc }); g += Logic.money(r).yen || 0; w += Logic.net(r) || 0; }); if (!(t + o)) return null;
  var c = check('経費を差し引く', set.cost); c.input.onchange = function () { set.cost = c.input.checked; store('settings', set); stay(); };
  return h('div', { class: 'costs' }, c, h('p', { class: 'num' }, [t && '交通費 ' + fmt(t) + set.unit, o && 'その他 ' + fmt(o) + set.unit].filter(Boolean).join('　')), h('p', { class: 'num' }, set.cost ? '差し引く前の収支 ' + sign(g) + set.unit : '差し引くと ' + sign(w) + set.unit));
}
function dayRow(r, plain) { // 1件の収支。plain=日付を出さない
  var a = r.status === 'active', y = yenOf(r), d = r.date;
  return h('button', { type: 'button', class: 'day', onclick: function () { if (a) { close(); go('play'); } else editSheet(r); } }, !plain && h('span', { class: 'dd' }, h('small', {}, WD[wday(d)]), h('b', { class: 'num' }, String(+d.slice(8)))),
    h('span', { class: 'dm' }, h('b', {}, r.mn), h('small', {}, set.all && kindTag(r.p), (r.photos.length ? '写真' + r.photos.length + '枚　' : '') + (whoTag(r) && whoTag(r) + '　') + (r.hall || 'ホール未入力') + (r.no ? '　' + r.no + '番台' : '')), (hintOf(r) || costText(r)) && h('small', {}, [hintName(hintOf(r)), costText(r)].filter(Boolean).join('　'))), h('span', { class: 'dv' }, a ? '稼働中' : y == null ? h('span', { class: 'sub' }, '未入力') : val(y, set.unit)));
}
function viewCal(box) {
  var y = +bookMonth.slice(0, 4), mo = +bookMonth.slice(5), n = new Date(y, mo, 0).getDate(), first = new Date(y, mo - 1, 1).getDay(), T = today(), by = {}, sum = 0, cnt = 0, D = 0, dc = 0;
  var P = set.mode === 'p', L = shown().filter(function (r) { return r.date.slice(0, 7) === bookMonth; }).sort(function (a, b) { return a.date + a.start < b.date + b.start ? -1 : 1; });
  L.forEach(function (r) { var o = by[r.date] = by[r.date] || { n: 0, c: 0, y: 0 }, m = r.status === 'active' ? {} : Logic.money(r), yn = r.status === 'active' ? null : yenOf(r); o.n++; if (yn != null) { o.c++; o.y += yn; sum += yn; cnt++; } if (m.diff != null && r.status !== 'active') { D += m.diff; dc++; } });
  var days = Object.keys(by), pay = days.filter(function (d) { return by[d].c; }), up = pay.filter(function (d) { return by[d].y > 0; }).length;
  var nd = {}; calNotes().forEach(function (g) { nd[g.date] = 1; });
  var grid = h('div', { class: 'cg' }, WD.split('').map(function (x) { return h('span', { class: 'cw' }, x); })), i;
  for (i = 0; i < first; i++) grid.appendChild(h('span', {}));
  for (i = 1; i <= n; i++) (function (i) {
    var d = bookMonth + '-' + pad2(i), o = by[d], has = o && o.c, c = has ? o.y > 0 ? ' up' : o.y < 0 ? ' dn' : ' ev' : '';
    grid.appendChild(h('button', { type: 'button', class: 'cd' + c + (d === T ? ' td' : '') + (d > T ? ' ft' : '') + (nd[d] ? ' mm' : ''), 'aria-label': mo + '月' + i + '日 ' + (has ? sign(o.y) + set.unit : o ? '収支未入力' : '記録なし') + (nd[d] ? '、メモあり' : ''), onclick: function () { daySheet(d); } }, h('b', {}, String(i)), h('small', { class: has && calYen(o.y).length > 7 ? 'sm' : null }, has ? calYen(o.y) : o ? '未入力' : '')));
  })(i);
  var card = h('section', { class: 'cal' }, h('header', {}, h('button', { type: 'button', class: 'ar', 'aria-label': '前の月', onclick: function () { monthStep(-1); } }, '‹'), h('h1', {}, y + '年' + mo + '月'), h('button', { type: 'button', class: 'ar', 'aria-label': '次の月', onclick: function () { monthStep(1); } }, '›')),
    h('div', { class: 'tot' }, h('b', { class: 'num ' + (sum > 0 ? 'pos' : sum < 0 ? 'neg' : '') }, cnt ? sign(sum) : '0', h('small', {}, set.unit)), h('p', { class: 'num' }, ['稼働 ' + days.length + '日', pay.length && 'プラス ' + up + '日', !set.all && dc && '差' + U(P) + ' ' + sign(D) + U(P)].filter(Boolean).join('　'))), set.all && h('div', { class: 'br' }, [false, true].map(function (p) { return h('div', {}, kindTag(p), h('b', {}, val(yenSum(L.filter(function (r) { return r.p === p; })), set.unit))); })), costBox(L), grid, Object.keys(nd).some(function (d) { return d.slice(0, 7) === bookMonth; }) && h('p', { class: 'note mmk' }, 'メモのある日'));
  var x0 = null, y0; card.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  card.addEventListener('touchend', function (e) { if (x0 == null) return; var t = e.changedTouches[0], dx = t.clientX - x0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(t.clientY - y0) < 45) monthStep(dx < 0 ? 1 : -1); }, { passive: true });
  add(box, [card, L.length ? h('div', { class: 'days' }, L.map(function (r) { return dayRow(r); })) : h('p', { class: 'sub gap' }, '日付を押すと、その日の収支を入力できます。'),
    h('div', { class: 'row gap' }, bookMonth !== T.slice(0, 7) && h('span', { class: 'grow' }, btn('今月へ', function () { bookMonth = T.slice(0, 7); render(); }, 'wide')), h('span', { class: 'grow' }, btn('収支を追加', addManual, 'wide')))]);
}
function dayName(d) { return +d.slice(5, 7) + '月' + +d.slice(8) + '日（' + WD[wday(d)] + '）'; }
// カレンダーに出すメモ。スロットとパチンコ、打ち手の選択に合わせる。どちらか決まらないメモは両方に出す
function calNotes() {
  var P = set.mode === 'p', B = shown(); return allNotes().filter(function (g) { return g.r ? (g.text || g.photos.length) && B.indexOf(g.r) >= 0 : set.all || !g.machine || g.machine.slice(0, 2) === 'c:' || /^p\d/.test(g.machine) === P; });
}
function daySheet(d) {
  if (d > today()) return toast('まだ来ていない日付です');
  var L = shown().filter(function (r) { return r.date === d; }), M = calNotes().filter(function (g) { return g.date === d; }); if (!L.length && !M.length && !set.all) return quickSheet(d);
  sheet(dayName(d), [set.all && L.length > 0 && h('div', { class: 'dsum' }, h('span', {}, 'この日の合計'), h('b', {}, val(yenSum(L), set.unit))), L.length > 0 && h('div', { class: 'days' }, L.map(function (r) { return dayRow(r, true); })), M.length > 0 && [h('h2', {}, 'この日のメモ'), h('p', { class: 'note' }, '文を押すと、続きを書けます。メモ画面にも同じ内容が反映されます。'), M.map(function (g) { return noteCard(g, 'date'); })],
    h('div', { class: 'gap' }, btn('この日のメモを書く', function () { noteSheet({ date: d }, true); }, 'wide'))], set.all ? kindBtns(d) : btn('この日の収支を追加', function () { quickSheet(d); }, 'main'));
}
// 合計の画面から足すときは、先に種類を選んでもらう
function kindBtns(d) { return h('div', { class: 'kbs', role: 'group', 'aria-label': '収支を追加する種類' }, h('p', { class: 'note' }, 'この日の収支を追加'), h('div', { class: 'row' }, [false, true].map(function (p) { return btn(p ? 'パチンコ' : 'スロット', function () { quickSheet(d, null, null, p); }, 'main grow'); }))); }
function quickSheet(d, w, who, pk) { // 後日の入力用。機種と店は空欄でもよい。w=書きかけの内容、who・pk=精算画面から決めた打ち手と、パチンコか
  var s = w ? w.v : { who: who != null ? who : set.group && bookWho !== '*' ? bookWho : '' }, P = w ? s.p === true : pk != null ? pk : set.mode === 'p', wf = whoField(s.who, function (v) { m.who(v); });
  var l = kindRecs(P).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop() || {}, lh = w ? s.hall : l.hall || set.favs[0], f = { date: field({ label: '日付', type: 'date', value: w ? s.date : d }), no: field({ label: '台番号', mode: 'numeric', ph: '任意', value: s.no }), hall: hallField({ value: lh, none: true, on: function (v) { m.hall(v); } }), games: field({ label: P ? '通常時の回転数' : '自分の回転数', type: 'number', min: 0, ph: '任意', value: s.games }), machine: machField({ value: s.machine || '', none: true, kind: P ? 'p' : 's', hall: function () { return f.hall.input.value; }, on: function () { eb.upd(); } }) }, memo = field({ label: 'メモ', area: true, full: true, ph: MEMOPH, value: s.memo });
  var tie = w && Array.isArray(s.tie) ? s.tie : [], tb = tieBox(notes.filter(function (n) { return tie.indexOf(n.id) >= 0; }), s.nt); if (tb.el && !s.memo) memo.firstChild.textContent = 'メモを追加';
  var m = moneyFields(Object.assign({}, s, { p: P }), { yen: true, hall: lh, fresh: true }), wb = whyBox(str(s.why)), hb = hintBox(w && s.hint != null ? s.hint : notes.reduce(function (a, n) { return tie.indexOf(n.id) >= 0 ? Math.max(a, n.hint) : a; }, 0), function () { eb.upd(); }), eb = evBox(s.ev, m, function () { return [normRec({ status: 'done', p: P, date: d, machine: f.machine.input.value || 'c:機種未入力' }), int(f.games.input.value, 0), hb.get()]; }); eb.upd(); f.games.input.addEventListener('input', eb.upd);
  var pb = photoBox([], w && w.photos, function () { return { form: 'quick', id: '', date: d, v: Object.assign({ p: P, who: wf.get(), date: f.date.input.value, hall: f.hall.input.value, machine: f.machine.input.value, no: f.no.input.value, memo: memo.input.value, tie: tie, nt: tb.get(), why: wb.get(), hint: hb.get(), games: f.games.input.value, ev: eb.get() }, m.get()) }; });
  sheet(dayName(d) + (P ? 'のパチンコ' : 'の収支'), [wf.el && h('div', { style: 'margin-bottom:12px' }, wf.el), m.el, h('div', { class: 'grid2 gap' }, f.hall, f.date, f.machine, f.no, f.games), tb.el, h('div', { class: 'gap' }, memo), pb.el, !P && hb.el, wb.el, eb.el], btn('保存する', function () {
    var q = m.get(); if (Logic.net(q) == null) return toast('投資か回収、または経費を入力してください'); if (!f.date.input.value) return toast('日付を入力してください'); if (f.date.input.value > today()) return toast('まだ来ていない日付です'); if (m.bad()) return toast(m.bad()); if (pb.busy()) return toast(WAITP);
    var r = normRec(Object.assign({ status: 'done', p: P, who: wf.get(), date: f.date.input.value, hall: f.hall.input.value, machine: f.machine.input.value || 'c:機種未入力', no: f.no.input.value.trim(), memo: memo.input.value, why: wb.get(), games: int(f.games.input.value, 0), ev: eb.get(), photos: pb.list() }, q));
    recs.push(r); tb.save(r); setHint(r, hb.get()); snapshot(r); syncStock(r); saveRecs(); pb.keep(); bookMonth = r.date.slice(0, 7); close(); if (bookView === 'settle') stay(); else render(); toast('保存しました');
  }, 'main'));
  onShut = pb.cancel; return pb;
}
function viewBook(v) {
  var box = h('div', { class: 'scroll' }), Yr = bookMonth.slice(0, 4), key = bookRange === 'm' ? bookMonth : bookRange === 'y' ? Yr : ''; v.appendChild(box);
  if (!set.group && bookView === 'settle') bookView = 'cal'; if (set.all && bookView === 'truth') bookView = 'graph'; if (set.all && bookChart === 'machine') bookChart = 'sum'; if (!set.group && bookChart === 'who') bookChart = 'sum'; if (!set.group && bookBy === 'who') bookBy = 'machine';
  if (bookView === 'settle') { add(box, bookSeg()); return viewSettle(box); }
  var P = set.mode === 'p', all = set.all, bu = all ? 'yen' : bookUnit, u1 = U(P), wc = whoChips(), inR = shown().filter(function (r) { return r.date.indexOf(key) === 0; }).sort(function (a, b) { return (b.date + b.start) < (a.date + a.start) ? -1 : 1; });
  var done = inR.filter(function (r) { return r.status === 'done'; }), mv = done.map(function (r) { return Logic.money(r); }), ny = done.map(yenOf);
  function noCost() { return set.cost && done.some(Logic.cost) && h('p', { class: 'note' }, (all ? '' : '機種別の収支と') + '勝率は、台の成績がわかるように経費を差し引かずに計算しています。'); }
  var D = 0, Y = 0, yc = 0, win = 0, cnt = 0, dc = 0, G = 0; mv.forEach(function (m, i) { G += done[i].games; if (m.diff != null) { D += m.diff; dc++; } if (ny[i] != null) { Y += ny[i]; yc++; } if (m.yen != null) { cnt++; if (won(m)) win++; } });
  function step(d) { var p = bookMonth.split('-').map(Number), t = bookRange === 'y' ? new Date(p[0] + d, p[1] - 1, 1) : new Date(p[0], p[1] - 1 + d, 1); bookMonth = t.getFullYear() + '-' + pad2(t.getMonth() + 1); render(); }
  function bookSeg() { return segBtns('many', [['cal', 'カレンダー'], ['graph', 'グラフ・集計']].concat(set.all ? [] : [['truth', '答え合わせ']], set.group ? [['settle', '精算']] : []), bookView, function (x) { bookView = x; }); }
  add(box, [modes(null, true), bookSeg(), wc]); if (bookView === 'cal') return viewCal(box);
  var un = bookRange === 'y' ? '年' : '月';
  add(box, [segBtns('', [['m', '月'], ['y', '年'], ['a', '全期間']], bookRange, function (x) { bookRange = x; }),
    bookRange !== 'a' && h('div', { class: 'row', style: 'justify-content:space-between' }, btn('前' + (un === '年' ? '年' : '月'), function () { step(-1); }), h('b', {}, un === '年' ? Yr + '年' : Yr + '年' + +bookMonth.slice(5) + '月'), btn('翌' + un, function () { step(1); }))]);
  if (bookView === 'truth') return viewTruth(box, done);
  add(box, [h('div', { class: 'tiles two' }, [!all && ['差' + u1, val(dc ? D : null, u1)], [all ? '合計の収支' : '収支', val(yc ? Y : null, set.unit)], ['勝率', cnt ? Math.round(win / cnt * 100) + '%（' + win + '/' + cnt + '）' : '—'], !all && ['総回転数', fmt(G)]].filter(Boolean).map(function (t) { return h('div', { class: 'tile' }, h('small', {}, t[0]), h('b', {}, t[1])); })), costBox(done)]);
  var O = 0, oc = 0; if (!all) bookRecs(!P).forEach(function (r) { if (r.status !== 'done' || r.date.indexOf(key) !== 0) return; var y = yenOf(r); if (y != null) { O += y; oc++; } });
  if (oc && yc) add(box, h('p', { class: 'note' }, (P ? 'スロット' : 'パチンコ') + 'も合わせた収支は ' + sign(Y + O) + set.unit + ' です。'));
  // グラフ
  var pts = done.map(function (r, i) { return { r: r, v: bu === 'diff' ? mv[i].diff : bookChart === 'machine' ? mv[i].yen : ny[i] }; }).filter(function (p) { return p.v != null; }).reverse(), u = bu === 'diff' ? u1 : set.unit;
  add(box, [h('h2', {}, 'グラフ'), segBtns('many', [['sum', '累計'], ['time', bookRange === 'm' ? '日別' : '月別'], ['week', '曜日別']].concat(all ? [] : [['machine', '機種別']], [['hall', 'ホール別']], set.group ? [['who', '打ち手別']] : []), bookChart, function (x) { bookChart = x; }), !all && segBtns('', [['yen', '収支（' + set.unit + '）'], ['diff', '差' + u1]], bookUnit, function (x) { bookUnit = x; })]);
  if (!pts.length) add(box, h('div', { class: 'card sub' }, bu === 'diff' && cnt ? '差' + u1 + 'の記録がありません。「収支（' + set.unit + '）」に切り替えると表示できます。' : (all ? '投資・回収' : '投資・回収、または差' + u1 + '数') + 'を入れた記録があると、ここにグラフが出ます。'));
  else if (bookChart === 'sum' && all) { var c3 = { a: 0, s: 0, p: 0 }; add(box, sumLines(pts.map(function (p) { c3.a += p.v; c3[p.r.p ? 'p' : 's'] += p.v; return { l: p.r.date, a: c3.a, s: c3.s, p: c3.p, t: p.r.date.slice(5).replace('-', '/') + '　' + sign(p.v) + u + '　' + p.r.mn }; }), u)); }
  else if (bookChart === 'sum') { var s = 0; add(box, lineChart(pts.map(function (p) { s += p.v; return { l: p.r.date, v: s, t: p.r.date.slice(5).replace('-', '/') + '　' + sign(p.v) + u + '　' + p.r.mn }; }), u)); }
  else if (bookChart === 'time' || bookChart === 'week') {
    var sl = [], ix = {}, W = '日月火水木金土'; var slot = function (k, l, t) { ix[k] = sl.length; sl.push({ l: l, t: t, v: 0, n: 0 }); }, i;
    if (bookChart === 'week') for (i = 0; i < 7; i++) slot((i + 1) % 7, W[(i + 1) % 7], W[(i + 1) % 7] + '曜日');
    else if (bookRange === 'm') { var nd = new Date(+Yr, +bookMonth.slice(5), 0).getDate(); for (i = 1; i <= nd; i++) slot(bookMonth + '-' + pad2(i), i === 1 || i % 5 === 0 && i < nd - 1 ? String(i) : '', +bookMonth.slice(5) + '/' + i); }
    else { var a = bookRange === 'y' ? [+Yr, 1] : pts[0].r.date.split('-').map(Number), z = bookRange === 'y' ? [+Yr, 12] : pts[pts.length - 1].r.date.split('-').map(Number), n = (z[0] - a[0]) * 12 + z[1] - a[1] + 1, first = Math.max(0, n - 24), every = Math.ceil((n - first) / 8); for (i = first; i < n; i++) { var y = a[0] + Math.floor((a[1] - 1 + i) / 12), m = (a[1] - 1 + i) % 12 + 1; slot(y + '-' + pad2(m), (i - first) % (bookRange === 'y' ? 1 : every) ? '' : bookRange === 'y' ? m + '月' : String(y).slice(2) + '/' + m, y + '年' + m + '月'); } }
    pts.forEach(function (p) { var d = p.r.date.split('-').map(Number), k = bookChart === 'week' ? new Date(d[0], d[1] - 1, d[2]).getDay() : bookRange === 'm' ? p.r.date : p.r.date.slice(0, 7); if (ix[k] == null) return; sl[ix[k]].v += p.v; sl[ix[k]].n++; });
    add(box, [barChart(sl, u), bookRange === 'a' && bookChart === 'time' && n > 24 && h('p', { class: 'note' }, '直近24か月を表示しています。')]);
  } else {
    var gg = {}, keys = []; pts.forEach(function (p) { var k = bookChart === 'who' ? whoName(p.r.who) : bookChart === 'machine' ? p.r.mn : p.r.hall || '未入力'; if (!Object.prototype.hasOwnProperty.call(gg, k)) { gg[k] = 0; keys.push(k); } gg[k] += p.v; }); keys.sort(function (a, b) { return gg[b] - gg[a]; });
    add(box, hbars(keys, gg, u));
  }
  if (done.length && all) {
    var part = function (n, f) { var L = done.map(function (r, i) { return { r: r, m: mv[i], y: ny[i] }; }).filter(function (x) { return f(x.r); }), c = L.filter(function (x) { return x.m.yen != null; }), y = L.filter(function (x) { return x.y != null; }); return { y: y.reduce(function (a, x) { return a + x.y; }, 0), row: [n, L.length + '回', c.length ? Math.round(c.filter(function (x) { return won(x.m); }).length / c.length * 100) + '%' : '—', val(y.length ? y.reduce(function (a, x) { return a + x.y; }, 0) : null, '')] }; };
    var by = function (name) { var K = []; done.forEach(function (r) { var k = name(r); if (K.indexOf(k) < 0) K.push(k); }); return K.map(function (k) { return part(k, function (r) { return name(r) === k; }); }).sort(function (a, b) { return b.y - a.y; }).map(function (x) { return x.row; }); };
    var T3 = [part('スロット', function (r) { return !r.p; }).row, part('パチンコ', function (r) { return r.p; }).row, part(h('b', {}, '合計'), function () { return true; }).row];
    add(box, [h('h2', {}, '集計'), table(['種類', '稼働', '勝率', set.unit], T3, true), noCost(), h('h2', {}, 'ホール別（スロットとパチンコの合計）'), table(['ホール', '稼働', '勝率', set.unit], by(function (r) { return r.hall || '未入力'; }), true),
      set.group && [h('h2', {}, '打ち手別（スロットとパチンコの合計）'), table(['打ち手', '稼働', '勝率', set.unit], by(function (r) { return whoName(r.who); }), true)]]);
  } else if (done.length) {
    var g = {}, gk = []; done.forEach(function (r, i) { var k = bookBy === 'who' ? whoName(r.who) : bookBy === 'machine' ? r.mn : r.hall || '未入力'; if (!Object.prototype.hasOwnProperty.call(g, k)) { g[k] = { n: 0, d: 0, y: 0, w: 0, c: 0, dc: 0, yc: 0 }; gk.push(k); } var o = g[k]; o.n++; if (mv[i].diff != null) { o.dc++; o.d += mv[i].diff; } var y = bookBy === 'machine' ? mv[i].yen : ny[i]; if (y != null) { o.yc++; o.y += y; } if (mv[i].yen != null) { o.c++; if (won(mv[i])) o.w++; } });
    add(box, [h('h2', {}, '集計'), segBtns('', [['machine', '機種別'], ['hall', 'ホール別']].concat(set.group ? [['who', '打ち手別']] : []), bookBy, function (x) { bookBy = x; }),
      table([bookBy === 'who' ? '打ち手' : bookBy === 'machine' ? '機種' : 'ホール', '稼働', '勝率', '差' + u1, set.unit], gk.sort(function (a, b) { return g[b].y - g[a].y; }).map(function (k) { var o = g[k]; return [k, o.n + '回', o.c ? Math.round(o.w / o.c * 100) + '%' : '—', val(o.dc ? o.d : null, ''), val(o.yc ? o.y : null, '')]; }), true), noCost()]);
  }
  add(box, h('h2', {}, '記録'));
  if (!inR.length) add(box, h('p', { class: 'sub' }, 'この期間の記録はありません。「カウント」から始めると自動で追加されます。'));
  inR.forEach(function (r) {
    var m = Logic.money(r), a = r.status === 'active', jug = Logic.machine(r.machine), c = jug ? 'BIG ' + bigs(r) + '　REG ' + regs(r) : r.k.filter(function (x) { return x.v; }).map(function (x) { return x.n + ' ' + x.v; }).join('　');
    add(box, h('button', { type: 'button', class: 'rec', onclick: function () { if (a) go('play'); else editSheet(r); } }, h('div', { class: 'row' }, h('span', { class: 'sub num t' }, r.date.slice(bookRange === 'a' ? 2 : 5).replace(/-/g, '/') + '　' + (whoTag(r) && whoTag(r) + '　') + (r.hall || 'ホール未入力')), h('b', { class: 'v' }, a ? '稼働中' : yenOf(r) == null ? h('span', { class: 'sub' }, '収支未入力') : val(yenOf(r), set.unit))),
      h('div', { class: 'row' }, h('span', { class: 't' }, r.mn + (r.no ? '　' + r.no + '番台' : '')), !a && h('span', { class: 'sub', style: 'white-space:nowrap' }, m.diff == null ? '' : sign(m.diff) + U(r.p))),
      h('div', { class: 'sub num' }, all && kindTag(r.p), fmt(own(r)) + '回転' + (c ? '　' + c : '') + (r.high != null && !a ? '　設定4以上 ' + r.high + '%' : '') + (hintOf(r) ? '　' + hintName(hintOf(r)) : '') + (r.photos.length ? '　写真' + r.photos.length + '枚' : '') + (costText(r) && '　' + costText(r)))));
  });
  add(box, h('div', { class: 'row gap' }, h('span', { class: 'grow' }, btn('手入力で追加', addManual, 'wide')), done.length > 0 && h('span', { class: 'grow' }, btn('CSVを書き出す', function () { saveFile((all ? 'total-' : P ? 'pachinko-' : 'slot-') + (key || 'all') + '.csv', 'text/csv', Logic.csv(done.slice().reverse().map(function (r) { var e = evOf(r), a = Logic.actual(r); return Object.assign({}, r, { whoName: set.members.length ? whoName(r.who) : '', hintName: hintName(hintOf(r)), ev: e, luck: e != null && a != null ? Math.round(a - e) : '' }); }))); }, 'wide'))));
}
// 横棒。0を基準に、右がプラス、左がマイナス
function hbars(keys, gg, u) {
  var cut = keys.length > 12, sh = cut ? keys.slice(0, 6).concat(keys.slice(-6)) : keys, lo = Math.min.apply(null, sh.map(function (k) { return gg[k]; }).concat(0)), hi = Math.max.apply(null, sh.map(function (k) { return gg[k]; }).concat(0)), sp = hi - lo || 1, zero = -lo / sp * 100;
  return [h('div', { class: 'card' }, sh.map(function (k) { var w = Math.abs(gg[k]) / sp * 100, b = h('u', { class: gg[k] < 0 ? 'm' : '' }); b.style.width = w + '%'; b.style.left = (gg[k] < 0 ? zero - w : zero) + '%'; var i = h('i', {}, b); i.style.setProperty('--z', 'min(' + zero + '%, calc(100% - 1px))'); return h('div', { class: 'hb' }, h('span', {}, k), h('b', {}, sign(gg[k]) + u), i); })), cut && h('p', { class: 'note' }, '上位6件と下位6件です。すべての数字は下の集計にあります。')];
}
/* ---------- 答え合わせ（運と根拠） ---------- */
function luckText(n) { var u = U(set.mode === 'p'); return Math.abs(n) < .5 ? '期待どおり' : fmt(Math.abs(n)) + u + 'の' + (n > 0 ? '幸運' : '不運'); }
function viewTruth(box, done) { // done は新しい順
  var P = set.mode === 'p', u = U(P);
  var all = done.map(function (r) { return { r: r, a: Logic.actual(r), e: evOf(r), y: Logic.money(r).yen }; }), L = all.filter(function (x) { return x.a != null && x.e != null; }).reverse(), A = 0, E = 0;
  add(box, h('h2', {}, '運と実力'));
  if (!L.length) add(box, h('p', { class: 'card sub' }, P ? '記録に「期待値」と収支の両方を入れると、運と実力を比べられます。' : 'この期間には、期待差枚と実際の差枚がそろった記録がまだありません。ジャグラーは回転数と回数を数えて収支を入れると、自動で比べられます。ほかの機種は、回転数と「設定示唆」を入れるか、期待値を入れてください。'));
  else {
    var P = L.map(function (x) { A += x.a; E += x.e; return { l: x.r.date, e: E, a: A, t: x.r.date.slice(5).replace('-', '/') + '　' + x.r.mn }; }), k = A - E;
    add(box, [h('div', { class: 'tiles' }, [['期待差' + u, val(Math.round(E), u)], ['実際の差' + u, val(A, u)], [k < 0 ? '不運' : '幸運', val(Math.round(k), u)]].map(function (t) { return h('div', { class: 'tile' }, h('small', {}, t[0]), h('b', {}, t[1])); })),
      h('p', { class: 'gap' }, L.length < 10 ? (Math.abs(k) < .5 ? '期待どおりの結果です。' : '期待より' + fmt(Math.abs(k)) + u + (k > 0 ? '多い' : '少ない') + '結果です。') + 'まだ' + L.length + '回なので、良し悪しの判断には早いです。' : Math.round(E) > 0 ? (A >= 0 ? '期待値も結果もプラスです。今の選び方を続けられています。' : '期待値はプラスです。負けは運の影響が大きく、台選びは悪くありません。') : A > 0 ? '結果はプラスですが、期待値はプラスではありません。運に助けられた部分があります。' : '期待値がプラスになっていません。下の根拠別で、負けの多い狙い方を確認してください。'),
      twoLines(P), h('p', { class: 'note' }, '期待差' + u + 'がわかる' + L.length + '回を比べています（この期間の記録は' + done.length + '回）。' + (P ? '' : 'ボーナスが多い日は推定設定も上がるため、運の幅は小さめに出ます。') + '金額だけの記録は、記録の貸出と交換の率で' + u + '数に直しています。')]);
  }
  var g = {}, ks = [], none = 0; all.forEach(function (x) { if (x.a == null) return; if (!x.r.why) { none++; return; } var o = Object.prototype.hasOwnProperty.call(g, x.r.why) ? g[x.r.why] : (ks.push(x.r.why), g[x.r.why] = { n: 0, w: 0, a: 0, y: 0, e: 0, c: 0 }); o.n++; o.a += x.a; if (won({ yen: x.y, diff: x.a })) o.w++; o.y += x.y || 0; if (x.e != null) { o.e += x.e; o.c++; } });
  add(box, h('h2', {}, '根拠ごとの成績'));
  if (!ks.length) add(box, h('p', { class: 'card sub' }, '稼働を始めるときや記録の編集で「狙った根拠」を選び、収支を入れると、根拠ごとの勝ち負けがここに出ます。'));
  else {
    ks.sort(function (a, b) { return g[b].a - g[a].a; }); var gg = {}; ks.forEach(function (k) { gg[k] = g[k].a; });
    add(box, [hbars(ks, gg, u), h('div', { class: 'gap' }), table(['根拠', '回数', '勝率', '平均', '期待', set.unit], ks.map(function (k) { var o = g[k]; return [k, o.n + '回', Math.round(o.w / o.n * 100) + '%', val(Math.round(o.a / o.n), ''), val(o.c ? Math.round(o.e / o.c) : null, ''), val(o.y, '')]; }), true),
      h('p', { class: 'note' }, '「平均」と「期待」は1回あたりの' + u + '数です。「期待」は、期待差' + u + 'がわかる記録だけで計算しています。' + (ks.some(function (k) { return g[k].n < 10; }) ? '10回に満たない根拠は、偶然の影響が大きいので判断を急がないでください。' : '') + (none ? '根拠を選んでいない記録が' + none + '回あります。' : ''))]);
  }
  if (L.length) add(box, [h('h2', {}, '1回ごとの答え合わせ'), h('div', { class: 'days' }, L.slice().reverse().map(function (x) { var k = x.a - x.e; return h('button', { type: 'button', class: 'day', onclick: function () { editSheet(x.r); } }, h('span', { class: 'dm' }, h('b', {}, x.r.mn), h('small', {}, x.r.date.slice(5).replace('-', '/') + (x.r.why ? '　' + x.r.why : '')), h('small', {}, '期待 ' + sign(Math.round(x.e)) + u + ' → 実際 ' + sign(x.a) + u)), h('span', { class: 'dv num' }, h('span', { class: k < -.5 ? 'neg' : k > .5 ? 'pos' : '' }, luckText(k)))); }))]);
}
/* ---------- 精算 ---------- */
// 日ごとに決めた分け方。ps=参加する人の指定、w=割合、pay=日当など、sv=「この日を保存」したときの {id: {n:収支, s:取り分}}
// 預かり（メンバーの手元にあるお金）= 渡した軍資金 − 返してもらった額 + 保存した日の収支 − 精算で動いた額
var stDay = '', STM = [['even', '均等割り'], ['ratio', '割合で分ける'], ['wage', '日当・歩合']], MVN = { give: '軍資金を渡した', back: 'お金を受け取った', settle: 'まとめて精算' };
function normSettle(d, x) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; x = obj(x); var o = { m: ['even', 'ratio', 'wage'].indexOf(x.m) >= 0 ? x.m : 'even', cost: x.cost !== false, u: [1, 10, 100, 500, 1000].indexOf(+x.u) >= 0 ? +x.u : 1, ps: {}, w: {}, pay: {} }, ok = function (k) { return k === '' || /^[a-z0-9]{4,20}$/.test(k); };
  Object.keys(obj(x.ps)).filter(ok).forEach(function (k) { o.ps[k] = x.ps[k] === true; });
  Object.keys(obj(x.w)).filter(ok).forEach(function (k) { var v = Logic.num(x.w[k]); if (v != null && v >= 0) o.w[k] = v; });
  Object.keys(obj(x.pay)).filter(ok).forEach(function (k) { var p = {}; ['day', 'hour', 'hours', 'pct'].forEach(function (q) { var v = Logic.num(obj(x.pay[k])[q]); if (v != null && v >= 0) p[q] = v; }); o.pay[k] = p; });
  if (x.sv) { o.sv = {}; Object.keys(obj(x.sv)).filter(ok).forEach(function (k) { var v = obj(x.sv[k]); o.sv[k] = { n: Logic.num(v.n) || 0, s: Logic.num(v.s) || 0 }; }); }
  return o;
}
// お金の受け渡し。give=渡した、back=受け取った、settle=まとめて精算（n=受け取った額で、マイナスは払った額。s=清算した取り分、r=続けて預けた額、ds=対象の日）
function normMove(x) {
  x = obj(x); var n = Logic.num(x.n), w = str(x.who); if (['give', 'back', 'settle'].indexOf(x.k) < 0 || n == null || !/^[a-z0-9]{4,20}$/.test(w) || !/^\d{4}-\d{2}-\d{2}$/.test(x.d)) return null;
  var o = { id: str(x.id) || uid(), d: x.d, who: w, k: x.k, n: n }; if (x.k === 'settle') { o.s = Logic.num(x.s) || 0; o.r = Logic.num(x.r) || 0; o.ds = (Array.isArray(x.ds) ? x.ds : []).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }); } return o;
}
function saveMoves() { store('moves', moves); }
// 3.18 で日ごとに入れた軍資金と「精算済み」を、受け渡しの記録に移す
function moveOld(d, x) {
  x = obj(x); var f = obj(x.f), dn = obj(x.done), any = false, put = function (o) { o = normMove(Object.assign({ d: d }, o)); if (o) { moves.push(o); any = true; } };
  Object.keys(f).forEach(function (k) { if (k && Logic.num(f[k]) > 0) put({ who: k, k: 'give', n: f[k] }); });
  var D = Object.keys(dn).filter(function (k) { return k && Logic.num(dn[k]) != null; }); if (!D.length) return any;
  var s = settles[d]; if (!('' in s.ps)) s.ps[''] = recs.some(function (r) { return r.date === d && !r.who; }); if (!s.sv) s.sv = snapOf(stCalc(d, s)); D.forEach(function (k) { var v = s.sv[k]; if (v) put({ who: k, k: 'settle', n: dn[k], s: v.s, r: 0, ds: [d] }); }); return true;
}
function snapOf(c) { var o = {}; if (c.res) c.res.rows.forEach(function (r) { o[r.id] = { n: r.net, s: r.share }; }); return o; }
function stOf(d) { // まだ決めていない日は、直前の日の分け方を引き継ぐ（時間・参加者は引き継がない）
  if (settles[d]) return normSettle(d, settles[d]); var l = Object.keys(settles).filter(function (k) { return k < d; }).sort().pop(), s = normSettle(d, l ? settles[l] : {}); s.ps = {}; delete s.sv; Object.keys(s.pay).forEach(function (k) { delete s.pay[k].hours; }); return s;
}
function hoursOf(L) { var m = 0; L.forEach(function (r) { var a = /^(\d+):(\d+)$/.exec(r.start), b = /^(\d+):(\d+)$/.exec(r.end); if (a && b) m += Math.max(0, b[1] * 60 + +b[2] - a[1] * 60 - a[2] - (r.brk || 0)); }); return Math.round(m / 6) / 10; }
function stCalc(d, s) {
  var R = recs.filter(function (r) { return r.date === d; }), by = {}; R.forEach(function (r) { (by[r.who] = by[r.who] || []).push(r); });
  var all = whoList(function (id) { return by[id] || s.ps[id]; }); Object.keys(by).forEach(function (id) { if (all.indexOf(id) < 0) all.push(id); });
  var P = all.map(function (id) {
    var L = by[id] || [], D = L.filter(function (r) { return r.status === 'done'; }), p = s.pay[id] || {}, x = { id: id, recs: D, on: id === '' && s.m === 'wage' || (id in s.ps ? s.ps[id] : id ? L.length > 0 : R.length > 0), play: 0, cost: 0, miss: 0, act: L.length - D.length, w: id in s.w ? s.w[id] : 1, day: p.day, hour: p.hour, pct: p.pct, auto: hoursOf(D) }; x.hours = p.hours == null ? x.auto : p.hours;
    D.forEach(function (r) { var y = Logic.money(r).yen; if (y == null) { if (!Logic.cost(r)) x.miss++; } else x.play += y; x.cost += Logic.cost(r); }); return x;
  }), on = P.filter(function (x) { return x.on; });
  return { all: P, on: on, res: Logic.settle({ mode: s.m, unit: s.u, cost: s.cost, list: on }) };
}
function coveredBy(who) { var o = {}; moves.forEach(function (m) { if (m.who === who && m.k === 'settle') m.ds.forEach(function (d) { o[d] = 1; }); }); return o; }
// メンバーの預かり。hold=手元にあるお金、due=そのうち本人の取り分、days=まだ精算していない保存済みの日
function balOf(who) {
  var b = { hold: 0, due: 0, days: [] }, cv = coveredBy(who); Object.keys(settles).sort().forEach(function (d) { var v = settles[d].sv && settles[d].sv[who]; if (!v) return; b.hold += v.n; b.due += v.s; if (!cv[d]) b.days.push(d); });
  moves.forEach(function (m) { if (m.who !== who) return; if (m.k === 'give') b.hold += m.n; else b.hold -= m.n; if (m.k === 'settle') { b.hold -= m.s; b.due -= m.s; } }); return b;
}
// その日の状態
function dayState(d) {
  var s = stOf(d), c = stCalc(d, s), o = { d: d, c: c, k: 'new', t: '未保存' }; if (!s.sv) return o; var now = snapOf(c), a = Object.keys(s.sv), b = Object.keys(now);
  if (a.length !== b.length || a.some(function (k) { return !now[k] || now[k].n !== s.sv[k].n || now[k].s !== s.sv[k].s; })) { o.k = 'diff'; o.t = '保存後に変更あり'; return o; }
  var L = a.filter(function (k) { return k && (s.sv[k].n || s.sv[k].s); }), n = L.filter(function (k) { return !coveredBy(k)[d]; }).length; o.k = n ? 'ok' : 'done'; o.t = !L.length ? '保存済み' : n ? '保存済み・未精算' + (n < L.length ? ' ' + n + '人' : '') : '精算済み'; return o;
}
function stDays() { // 精算の一覧に出す日（新しい順）
  var days = {}; recs.forEach(function (r) { if (r.who) days[r.date] = 1; }); Object.keys(settles).forEach(function (k) { days[k] = 1; });
  return Object.keys(days).sort().reverse().map(dayState).filter(function (x) { return settles[x.d] && settles[x.d].sv || x.c.res && x.c.on.some(function (y) { return y.id; }); });
}
function yn(n) { return sign(n) + '円'; }
function holdText(n) { return n < 0 ? '立て替え ' + fmt(-n) + '円' : fmt(n) + '円'; }
function handText(n) { return n > 0 ? set.oya + 'に ' + fmt(n) + '円 渡す' : n < 0 ? set.oya + 'から ' + fmt(-n) + '円 受け取る' : '受け渡しなし'; }
// LINEなどに貼る文章。実際のお金なので、表示の単位にかかわらず円で書く
function dayText(d, s, c) {
  var q = c.res, T = 0, saved = dayState(d).k !== 'new'; c.on.forEach(function (x) { T += x.cost; });
  return ['【' + dayName(d) + 'の結果】', '分け方：' + STM.filter(function (x) { return x[0] === s.m; })[0][1] + '（' + c.on.length + '人）', '合計収支：' + yn(q.total) + (T ? s.cost ? '（経費 ' + fmt(T) + '円を引いたあと）' : '（経費 ' + fmt(T) + '円は各自の負担）' : '')].concat(q.rows.map(function (r) {
    return '\n■' + (r.id ? whoName(r.id) : set.oya) + '\n収支 ' + yn(r.net) + '／取り分 ' + yn(r.share) + (r.id && saved ? '\n今の預かり ' + holdText(balOf(r.id).hold) : '');
  })).join('\n');
}
function settleText(m) {
  var N1 = 0, S1 = 0, L = m.ds.map(function (d) { var v = settles[d] && settles[d].sv && settles[d].sv[m.who]; if (!v) return null; N1 += v.n; S1 += v.s; return dayName(d) + '　収支 ' + yn(v.n) + '／取り分 ' + yn(v.s); }).filter(Boolean);
  return ['【精算】' + whoName(m.who) + '　' + dayName(m.d)].concat(L.length ? ['対象：' + L.length + '日'] : [], L, L.length > 1 ? ['合計　収支 ' + yn(N1) + '／取り分 ' + yn(S1)] : [], ['', '預かり ' + holdText(m.n + m.s + m.r), '取り分 ' + yn(m.s), '→ ' + handText(m.n)], m.r ? ['（' + fmt(m.r) + '円は次の軍資金として、引き続き預かり）'] : []).join('\n');
}
function copyText(t) { var a = h('textarea', { readonly: true, style: 'position:fixed;top:0;left:0;opacity:0' }); a.value = t; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); toast(ok ? 'コピーしました' : 'コピーできませんでした'); }
window.onNoShare = function () { toast('送れるアプリがありません。「文章をコピー」を使ってください'); };
function shareText(t) { if (N && N.shareText) return N.shareText(t); if (navigator.share) return navigator.share({ text: t }).catch(function (e) { if (!e || e.name !== 'AbortError') copyText(t); }); copyText(t); }
function sendRow(fn) { return h('div', { class: 'row gap' }, h('span', { class: 'grow' }, btn('文章をコピー', function () { copyText(fn()); }, 'wide')), h('span', { class: 'grow' }, btn('LINEなどで送る', function () { shareText(fn()); }, 'wide'))); }
// メンバーの預かりの内訳と、受け渡しの入力
function holdSheet(who) {
  var b = balOf(who), n = whoName(who), E = [], un = stDays().filter(function (x) { return x.k !== 'ok' && x.k !== 'done' && x.c.on.some(function (y) { return y.id === who; }); }).length;
  moves.forEach(function (m, i) { if (m.who === who) E.push({ d: m.d, i: i + 1, m: m }); }); Object.keys(settles).forEach(function (d) { var v = settles[d].sv && settles[d].sv[who]; if (v) E.push({ d: d, i: 0, v: v }); }); E.sort(function (x, y) { return x.d < y.d ? 1 : x.d > y.d ? -1 : y.i - x.i; });
  sheet(n + 'の預かり', [h('div', { class: 'tiles two', style: 'margin-top:0' }, [[b.hold < 0 ? '立て替え中' : '預かり', fmt(Math.abs(b.hold)) + '円'], ['そのうち' + n + 'の取り分', yn(b.due)]].map(function (t) { return h('div', { class: 'tile' }, h('small', {}, t[0]), h('b', {}, t[1])); })),
    h('p', { class: 'note' }, b.hold < 0 ? n + 'が自分のお金で立て替えている額です。' : '軍資金の残りと勝ち負けを合わせた、' + n + 'の手元にある額です（貯玉は円に直して含みます）。'), un > 0 && h('p', { class: 'note neg' }, '保存していない日、または保存後に変わった日が' + un + '日あります。預かりには、最後に保存した内容だけが入っています。'),
    h('div', { class: 'grid2 gap' }, btn('軍資金を渡す', function () { moveSheet(who, 'give'); }), btn('お金を受け取る', function () { moveSheet(who, 'back'); })), h('h2', {}, '履歴'),
    E.length ? h('div', { class: 'days' }, E.slice(0, 200).map(function (e) {
      var m = e.m, t = m ? MVN[m.k] : 'この日の収支', v = m ? m.k === 'give' ? m.n : m.k === 'back' ? -m.n : -(m.n + m.s) : e.v.n;
      return h('button', { type: 'button', class: 'day', onclick: function () { if (m) moveView(m); else { close(); stDay = e.d; render(); } } }, h('span', { class: 'dm' }, h('b', {}, t), h('small', {}, dayName(e.d) + (m ? m.k === 'settle' ? '　' + m.ds.length + '日分' : '' : '　取り分 ' + yn(e.v.s)))), h('span', { class: 'dv num' }, val(v, '円')));
    })) : h('p', { class: 'sub' }, 'まだありません。')], btn('まとめて精算する', function () { if (!b.hold && !b.due && !b.days.length) return toast('精算するお金がありません'); settleSheet(who); }, 'main'));
}
function moveSheet(who, k, d) {
  var n = whoName(who), a = field({ label: '金額（円）', type: 'number', min: 0, full: true }), f = field({ label: '日付', type: 'date', value: d || today(), full: true }), o = h('p', { class: 'result' }); f.input.max = today();
  function upd() { var v = Math.round(num(a) || 0), b = balOf(who).hold; o.textContent = '預かり ' + holdText(b) + ' → ' + holdText(b + (k === 'give' ? v : -v)); } a.input.addEventListener('input', upd); upd();
  sheet(k === 'give' ? n + 'に軍資金を渡す' : n + 'からお金を受け取る', [h('div', { class: 'grid2' }, a, f), o, h('p', { class: 'note' }, k === 'give' ? '渡した額が、' + n + 'の預かりに増えます。何日か続けて使う場合も、渡したときに一度入れるだけです。' : '軍資金の一部を返してもらったときなどに使います。取り分も含めて終わらせるときは「まとめて精算する」を使ってください。')], btn('保存する', function () {
    var v = Math.round(num(a) || 0); if (!(v > 0)) return toast('金額を入力してください'); if (!f.input.value || f.input.value > today()) return toast('日付を確認してください');
    moves.push({ id: uid(), d: f.input.value, who: who, k: k, n: v }); saveMoves(); close(); stay(); toast('保存しました');
  }, 'main'));
}
function moveView(m) { // 過去の受け渡し
  var n = whoName(m.who), del = function () { sheet('取り消しますか？', h('p', {}, dayName(m.d) + '　' + MVN[m.k] + '（' + fmt(Math.abs(m.n)) + '円）を取り消し、預かりを元に戻します。'), [btn('やめる', close), btn('取り消す', function () { moves.splice(moves.indexOf(m), 1); saveMoves(); close(); stay(); toast('取り消しました'); }, 'danger')]); };
  sheet(n + '　' + MVN[m.k], m.k === 'settle' ? [h('pre', { class: 'stx' }, settleText(m)), sendRow(function () { return settleText(m); })] : h('p', {}, dayName(m.d) + '　' + fmt(m.n) + '円'), btn('この記録を取り消す', del, 'danger'));
}
function settleSheet(who) {
  var b = balOf(who), n = whoName(who), r = field({ label: '次の軍資金として、預けたままにする額（円）', type: 'number', min: 0, ph: '0', full: true }), f = field({ label: '精算した日', type: 'date', value: today(), full: true }), o = h('div', {}); f.input.max = today();
  var un = stDays().filter(function (x) { return (x.k === 'new' || x.k === 'diff') && x.c.on.some(function (y) { return y.id === who; }); }).length;
  function mk() { var k = Math.max(0, Math.round(num(r) || 0)); return { d: f.input.value || today(), who: who, k: 'settle', n: Math.round(b.hold - b.due - k), s: b.due, r: k, ds: b.days }; }
  function upd() { var m = mk(); o.textContent = ''; add(o, [h('div', { class: 'card gap' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, m.n > 0 ? n + ' → 自分' : m.n < 0 ? '自分 → ' + n : n), h('b', { class: 'num', style: 'font-size:21px' }, m.n ? fmt(Math.abs(m.n)) + '円' : '受け渡しなし')), h('p', { class: 'sub num', style: 'margin:4px 0 0' }, '預かり ' + holdText(b.hold) + '　−　取り分 ' + yn(b.due) + (m.r ? '　−　預けたまま ' + fmt(m.r) + '円' : ''))), h('h2', {}, '送る文章'), h('pre', { class: 'stx' }, settleText(m))]); }
  r.input.addEventListener('input', upd); f.input.addEventListener('input', upd); upd();
  sheet(n + 'をまとめて精算', [un > 0 && h('p', { class: 'note neg', style: 'margin-top:0' }, '保存していない日、または保存後に変わった日が' + un + '日あります。先に保存すると、その日の分も入ります。'), h('div', { class: 'grid2' }, r, f), o, sendRow(function () { return settleText(mk()); })], btn('精算済みにする', function () {
    if (!f.input.value || f.input.value > today()) return toast('日付を確認してください'); moves.push(normMove(mk())); saveMoves(); close(); stay(); toast(n + 'の精算を記録しました');
  }, 'main'));
}
function viewSettle(box) {
  if (!stDay) stDay = today(); var d = stDay, s = stOf(d), c = stCalc(d, s), out = h('div', {});
  function put(all) { settles[d] = s; store('settle', settles); if (all) stay(); else { c = stCalc(d, s); draw(); } }
  function move(n) { var p = d.split('-').map(Number), t = new Date(p[0], p[1] - 1, p[2] + n), x = t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()); if (x > today()) return toast('まだ来ていない日付です'); stDay = x; stay(); }
  if (c.all.length < 2 && !moves.length) return add(box, h('div', { class: 'card' }, h('p', {}, 'メンバーを登録すると、軍資金の管理と精算ができます。'), btn('設定でメンバーを登録', function () { go('set'); }, 'wide main')));
  // 預かり
  var dl = stDays(), H = whoList(function (id) { var b = balOf(id); return !!(b.hold || b.due); }).filter(Boolean).map(function (id) { return { id: id, b: balOf(id) }; }), sum = H.reduce(function (a, x) { return a + Math.max(0, x.b.hold); }, 0), un = dl.filter(function (x) { return x.k === 'new' || x.k === 'diff'; }).length;
  add(box, [h('div', { class: 'row', style: 'justify-content:space-between;align-items:baseline' }, h('h2', { style: 'margin-top:4px' }, '預かり'), h('span', { class: 'sub num' }, '合計 ' + fmt(sum) + '円')), h('div', { class: 'days', style: 'margin-top:0' }, H.map(function (x) {
    return h('button', { type: 'button', class: 'day', onclick: function () { holdSheet(x.id); } }, h('span', { class: 'dm' }, h('b', {}, whoName(x.id)), h('small', { class: 'num' }, x.b.due || x.b.days.length ? '取り分 ' + yn(x.b.due) + (x.b.days.length ? '　未精算 ' + x.b.days.length + '日' : '') : x.b.hold ? '軍資金' : '預かりなし')), h('span', { class: 'dv num' + (x.b.hold < 0 ? ' neg' : '') }, x.b.hold < 0 && h('small', { style: 'font-size:12px;font-weight:400' }, '立て替え '), fmt(Math.abs(x.b.hold)) + '円'), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'));
  })), h('p', { class: 'note' }, 'メンバーを押すと、軍資金の受け渡しと、何日か分のまとめて精算ができます。' + (un ? '保存していない日の分は、まだ入っていません。' : ''))]);
  // 1日分
  var df = h('input', { type: 'date', class: 'search', 'aria-label': '保存する日', max: today(), value: d }); df.addEventListener('change', function () { if (df.value && df.value <= today()) { stDay = df.value; stay(); } else df.value = d; });
  function nf(label, g, k, v, ph) { // 数字の欄。空欄にすると初めの値に戻る
    return field({ label: label, type: 'number', mode: 'decimal', step: 'any', min: 0, value: v, ph: ph, on: function (e) { var n = Logic.num(e.target.value), o = g === 'w' ? s.w : s.pay[k] = s.pay[k] || {}, i = g === 'w' ? k : g; if (n == null || n < 0) delete o[i]; else o[i] = n; put(); } });
  }
  add(box, [h('h2', {}, '日ごとの記録'), h('div', { class: 'row' }, btn('前日', function () { move(-1); }), h('div', { class: 'grow' }, df), btn('翌日', function () { move(1); })), h('p', { class: 'note' }, 'その日の分け方を決めて保存します。スロットとパチンコは合わせて計算します。記録のある人と自分は、最初から参加に入ります。'),
    h('h3', {}, '参加する人'), h('div', { class: 'chips wrap', style: 'margin-top:0', role: 'group', 'aria-label': '参加する人' }, c.all.map(function (x) { return h('button', { type: 'button', 'aria-pressed': String(x.on), onclick: function () { if (!x.id && s.m === 'wage') return toast('日当・歩合では、残りを受け取る自分は外せません'); s.ps[x.id] = !x.on; put(true); } }, whoName(x.id)); })),
    h('h3', {}, '分け方'), h('div', { class: 'seg' }, STM.map(function (x) { return h('button', { type: 'button', 'aria-pressed': String(x[0] === s.m), onclick: function () { s.m = x[0]; put(true); } }, x[1]); })),
    h('p', { class: 'note' }, s.m === 'even' ? '合計の収支を、参加する人数で割ります。負けも同じように分けます。' : s.m === 'ratio' ? '出資した割合などを比で入れます（例：50と30と20、2と1）。負けも同じ割合で分けます。' : 'メンバーに日当・時給と、その人がプラスの日の歩合を付け、残りは自分が受け取ります。負けも自分が持ちます。')]);
  c.on.forEach(function (x) {
    var n = whoName(x.id), F = s.m === 'ratio' ? [nf('割合', 'w', x.id, s.w[x.id], '1')] : [], p = s.pay[x.id] || {}; if (s.m === 'wage' && x.id) F = [nf('日当（円）', 'day', x.id, p.day, '0'), nf('歩合（％）', 'pct', x.id, p.pct, '0'), nf('時給（円）', 'hour', x.id, p.hour, '0'), nf('時間', 'hours', x.id, p.hours, String(x.auto))];
    add(box, h('section', { class: 'card stp' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, n), h('span', { class: 'num' }, x.recs.length ? [val(x.play, '円'), x.cost ? h('small', { class: 'sub' }, '　経費 ' + fmt(x.cost) + '円') : ''] : h('span', { class: 'sub' }, '記録なし'))),
      x.recs.map(function (r) { var y = Logic.money(r).yen; return h('button', { type: 'button', class: 'str', onclick: function () { editSheet(r); } }, h('span', { class: 'grow' }, r.mn + (r.no ? '　' + r.no + '番台' : '')), h('span', { class: 'num' }, y == null ? Logic.cost(r) ? '経費のみ' : '未入力' : yn(y))); }),
      (x.act > 0 || x.miss > 0) && h('p', { class: 'note neg' }, [x.act > 0 && '稼働中の台はまだ入っていません。', x.miss > 0 && '収支が未入力の記録が' + x.miss + '件あります。'].filter(Boolean).join('')), F.length > 0 && h('div', { class: 'grid2 gap' }, F),
      h('div', { class: 'row gap' }, [['＋スロット', false], ['＋パチンコ', true]].map(function (b) { return h('button', { type: 'button', class: 'btn grow', 'aria-label': n + 'の' + b[0].slice(1) + 'の収支を追加', onclick: function () { quickSheet(d, null, x.id, b[1]); } }, b[0]); }), x.id && h('button', { type: 'button', class: 'btn grow', 'aria-label': n + 'に軍資金を渡す', onclick: function () { moveSheet(x.id, 'give', d); } }, '軍資金'))));
  });
  var cc = check('経費を全体の収支から出す', s.cost), uf = field({ label: '端数の切り捨て（残りは自分）', options: [[1, '1円単位'], [10, '10円単位'], [100, '100円単位'], [500, '500円単位'], [1000, '1,000円単位']], value: s.u, on: function (e) { s.u = +e.target.value; put(); } }); cc.input.onchange = function () { s.cost = cc.input.checked; put(); };
  add(box, [cc, h('p', { class: 'note', style: 'margin-top:0' }, 'OFFにすると、交通費などは払った人の負担になります。'), uf, out]); draw();
  if (dl.length) add(box, [h('h2', {}, '日ごとの一覧'), h('div', { class: 'days' }, dl.slice(0, 60).map(function (x) { return h('button', { type: 'button', class: 'day', onclick: function () { stDay = x.d; stay(); var e = document.querySelector('#view input[type=date]'); if (e) e.scrollIntoView({ block: 'center' }); } }, h('span', { class: 'dm' }, h('b', {}, dayName(x.d)), h('small', {}, x.c.on.map(function (y) { return whoName(y.id); }).join('、'))), h('span', { class: 'dv', style: 'font-size:14px' }, h('span', { class: x.k === 'ok' || x.k === 'done' ? 'sub' : 'neg' }, x.t))); }))]);
  function draw() {
    out.textContent = ''; add(out, h('h2', {}, 'この日の結果')); var q = c.res, st = dayState(d);
    if (!q) add(out, h('p', { class: 'card sub' }, c.on.length ? '割合を入力してください。' : '参加する人を選んでください。'));
    else add(out, [h('div', { class: 'days', style: 'margin-top:0' }, h('div', { class: 'stl' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, '合計の収支'), h('b', { class: 'amt' }, val(q.total, '円')))), q.rows.map(function (r) {
      return h('div', { class: 'stl' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, whoName(r.id) + 'の取り分'), h('b', { class: 'amt' }, val(r.share, '円'))), h('p', { class: 'sub num' }, '収支 ' + yn(r.net)));
    })), !c.on.some(function (x) { return !x.id; }) && q.rest !== 0 && h('p', { class: 'note' }, '端数の ' + yn(q.rest) + ' は自分が持ちます。')]);
    if (st.k !== 'new') add(out, h('p', { class: 'note' + (st.k === 'diff' ? ' neg' : '') }, st.k === 'diff' ? '保存したあとに内容が変わっています。もう一度保存すると、差額が預かりに反映されます。' : 'この日は' + st.t + 'です。'));
    if (q && (st.k === 'new' || st.k === 'diff')) add(out, h('div', { class: 'gap' }, btn(st.k === 'diff' ? 'この日を保存し直す' : 'この日を保存する', function () { s.sv = snapOf(c); put(true); toast('保存しました。預かりに反映しました'); }, 'main wide')));
    if (q) add(out, sendRow(function () { return dayText(d, s, c); }));
    if (st.k !== 'new') add(out, h('div', { class: 'gap' }, btn('この日の保存を取り消す', function () { sheet('保存を取り消しますか？', h('p', {}, dayName(d) + 'の収支と取り分を、預かりから外します。稼働の記録は消えません。' + (st.k === 'done' ? 'この日は精算済みです。' : '')), [btn('やめる', close), btn('取り消す', function () { delete s.sv; close(); put(true); toast('保存を取り消しました'); }, 'danger')]); }, 'wide')));
  }
}
function addManual() { var d = bookMonth === today().slice(0, 7) ? today() : bookMonth + '-01'; if (set.all) daySheet(d); else quickSheet(d); }
/* ---------- グラフ部品 ---------- */
var CW = 340, CH = 190, CL = 46, CR = 12, CT = 12, CB = 24;
function tick(n) { return n === 0 ? '0' : Math.abs(n) >= 10000 ? (n > 0 ? '+' : '−') + (Math.abs(n) / 10000) + '万' : sign(n); }
function frame(vals, label) {
  var a = Logic.axis(vals), y = function (n) { return CT + (CH - CT - CB) * (a.hi - n) / (a.hi - a.lo); }, s = svg('svg', { viewBox: '0 0 ' + CW + ' ' + CH, role: 'img', 'aria-label': label });
  for (var i = 0, n = Math.round((a.hi - a.lo) / a.step); i <= n; i++) { var t = a.lo + a.step * i; if (Math.abs(t) < a.step / 2) t = 0; s.appendChild(svg('line', { x1: CL, x2: CW - CR, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--axis)' : 'var(--line)', 'stroke-width': 1 })); s.appendChild(svg('text', { x: CL - 6, y: y(t) + 4, 'text-anchor': 'end', fill: 'var(--sub)', 'font-size': 11 }, tick(t))); }
  return { s: s, y: y };
}
function xText(s, x, t, an) { s.appendChild(svg('text', { x: x, y: CH - 7, 'text-anchor': an || 'middle', fill: 'var(--sub)', 'font-size': 11 }, t)); }
function hover(s, n, at, show) { // 指やマウスに一番近い点・棒の値を出す
  var tip = h('div', { class: 'tip' }), box = h('div', { class: 'chart' }, s, tip); tip.style.display = 'none';
  function mv(e) { var q = s.getBoundingClientRect(), x = (e.clientX - q.left) / q.width * CW, b = 0; for (var i = 1; i < n; i++) if (Math.abs(at(i) - x) < Math.abs(at(b) - x)) b = i; tip.textContent = ''; add(tip, show(b)); tip.style.display = ''; var l = at(b) < CW / 2; tip.style.right = l ? '8px' : 'auto'; tip.style.left = l ? 'auto' : '8px'; }
  box.addEventListener('pointermove', mv); box.addEventListener('pointerdown', mv); return box;
}
function lineChart(p, u) {
  var last = p.length - 1, f = frame(p.map(function (x) { return x.v; }), '累計の推移。最終 ' + sign(p[last].v) + u), s = f.s, x = function (i) { return last ? CL + (CW - CL - CR) * i / last : (CL + CW - CR) / 2; };
  var lab = function (i) { return p[i].l.slice(bookRange === 'm' ? 5 : 2).replace(/-/g, '/'); }; if (last) { xText(s, x(0), lab(0), 'start'); xText(s, x(last), lab(last), 'end'); } else xText(s, x(0), lab(0));
  if (last) s.appendChild(svg('path', { d: p.map(function (q, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + f.y(q.v).toFixed(1); }).join(''), fill: 'none', stroke: 'var(--c1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  var hair = svg('line', { y1: CT, y2: CH - CB, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' }), dot = svg('circle', { r: 4.5, fill: 'var(--c1)', stroke: 'var(--card)', 'stroke-width': 2, cx: x(last), cy: f.y(p[last].v) }); s.appendChild(hair); s.appendChild(dot);
  return hover(s, p.length, x, function (i) { hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible'); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', f.y(p[i].v)); return [h('b', {}, '累計 ' + sign(p[i].v) + u), p[i].t]; });
}
function sumLines(p, u) { // 合計の画面。合計（太線）、スロット（細線）、パチンコ（点線）の累計
  var last = p.length - 1, K = [['p', 'パチンコ', 'var(--sub)', 1.8, '5 4'], ['s', 'スロット', 'var(--c1)', 1.8, null], ['a', '合計', 'var(--ink)', 3.2, null]], f = frame([].concat.apply([], K.map(function (k) { return p.map(function (q) { return q[k[0]]; }); })), '累計の推移。' + K.slice().reverse().map(function (k) { return k[1] + ' ' + sign(p[last][k[0]]) + u; }).join('、')), s = f.s, x = function (i) { return last ? CL + (CW - CL - CR) * i / last : (CL + CW - CR) / 2; };
  var lab = function (i) { return p[i].l.slice(bookRange === 'm' ? 5 : 2).replace(/-/g, '/'); }; xText(s, x(0), lab(0), last ? 'start' : 'middle'); if (last) xText(s, x(last), lab(last), 'end');
  var hair = svg('line', { y1: CT, y2: CH - CB, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' }); s.appendChild(hair);
  var dots = K.map(function (k) {
    if (last) { var o = { d: p.map(function (q, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + f.y(q[k[0]]).toFixed(1); }).join(''), fill: 'none', stroke: k[2], 'stroke-width': k[3], 'stroke-linejoin': 'round', 'stroke-linecap': k[4] ? 'butt' : 'round' }; if (k[4]) o['stroke-dasharray'] = k[4]; s.appendChild(svg('path', o)); }
    var d = svg('circle', { r: k[0] === 'a' ? 4.5 : 3.5, fill: k[2], stroke: 'var(--card)', 'stroke-width': 2, cx: x(last), cy: f.y(p[last][k[0]]) }); s.appendChild(d); return d;
  });
  return [h('div', { class: 'lgd' }, h('span', {}, h('i', { class: 't' }), '合計'), h('span', {}, h('i', {}), 'スロット'), h('span', {}, h('i', { class: 'e' }), 'パチンコ')), hover(s, p.length, x, function (i) { hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible'); K.forEach(function (k, j) { dots[j].setAttribute('cx', x(i)); dots[j].setAttribute('cy', f.y(p[i][k[0]])); }); return K.slice().reverse().map(function (k) { return h('b', {}, k[1] + ' ' + sign(p[i][k[0]]) + u); }).concat(p[i].t); })];
}
function twoLines(p) { // 期待（点線）と実際（実線）の累計
  var u = U(set.mode === 'p'), last = p.length - 1, f = frame(p.map(function (x) { return x.e; }).concat(p.map(function (x) { return x.a; })), '累計の推移。期待 ' + sign(p[last].e) + u + '、実際 ' + sign(p[last].a) + u), s = f.s, x = function (i) { return last ? CL + (CW - CL - CR) * i / last : (CL + CW - CR) / 2; }, K = [['e', 'var(--sub)', '5 4'], ['a', 'var(--c1)', null]];
  var lab = function (i) { return p[i].l.slice(bookRange === 'm' ? 5 : 2).replace(/-/g, '/'); }; xText(s, x(0), lab(0), last ? 'start' : 'middle'); if (last) xText(s, x(last), lab(last), 'end');
  var hair = svg('line', { y1: CT, y2: CH - CB, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' }); s.appendChild(hair);
  var dots = K.map(function (k) {
    if (last) { var o = { d: p.map(function (q, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + f.y(q[k[0]]).toFixed(1); }).join(''), fill: 'none', stroke: k[1], 'stroke-width': 2, 'stroke-linejoin': 'round' }; if (k[2]) o['stroke-dasharray'] = k[2]; s.appendChild(svg('path', o)); }
    var d = svg('circle', { r: 4.5, fill: k[1], stroke: 'var(--card)', 'stroke-width': 2, cx: x(last), cy: f.y(p[last][k[0]]) }); s.appendChild(d); return d;
  });
  return [h('div', { class: 'lgd' }, h('span', {}, h('i', {}), '実際'), h('span', {}, h('i', { class: 'e' }), '期待')), hover(s, p.length, x, function (i) { hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible'); K.forEach(function (k, j) { dots[j].setAttribute('cx', x(i)); dots[j].setAttribute('cy', f.y(p[i][k[0]])); }); return [h('b', {}, '実際 ' + sign(p[i].a) + u), h('b', {}, '期待 ' + sign(p[i].e) + u), p[i].t]; })];
}
function barChart(p, u) {
  var f = frame(p.map(function (x) { return x.v; }), p.filter(function (x) { return x.n; }).map(function (x) { return x.t + ' ' + sign(x.v) + u; }).join('、')), s = f.s, bw = (CW - CL - CR) / p.length, w = Math.min(24, bw - 2), x = function (i) { return CL + bw * (i + .5); }, bars = [];
  p.forEach(function (q, i) {
    if (q.l) xText(s, x(i), q.l); if (!q.n) return bars.push(null);
    var y0 = f.y(0), y1 = f.y(q.v), a = Math.abs(y1 - y0), r = Math.min(4, w / 2, a), d = q.v < 0 ? 1 : -1, l = x(i) - w / 2, e = l + w;
    if (a < 1.5) { y1 = y0 + d * 1.5; r = 0; }
    var b = svg('path', { d: 'M' + l + ' ' + y0 + 'V' + (y1 - d * r) + 'Q' + l + ' ' + y1 + ' ' + (l + r) + ' ' + y1 + 'H' + (e - r) + 'Q' + e + ' ' + y1 + ' ' + e + ' ' + (y1 - d * r) + 'V' + y0 + 'Z', fill: q.v < 0 ? 'var(--nb)' : 'var(--pos)' }); bars.push(b); s.appendChild(b);
  });
  return hover(s, p.length, x, function (i) { bars.forEach(function (b, j) { if (b) b.setAttribute('opacity', j === i ? 1 : .45); }); return [h('b', {}, p[i].n ? sign(p[i].v) + u : '稼働なし'), p[i].t + (p[i].n ? '　' + p[i].n + '回' : '')]; });
}
function svg(t, a) { var e = document.createElementNS('http://www.w3.org/2000/svg', t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); for (var i = 2; i < arguments.length; i++) add(e, arguments[i]); return e; }
/* ---------- ファイル ---------- */
function saveFile(name, mime, text) {
  if (N) return N.saveFile(name, mime, text);
  var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
}
function backup() {
  var now = Date.now(), ids = [], name = 'slot-backup-' + today(); notes.concat(recs).forEach(function (n) { n.photos.forEach(function (p) { ids.push(p.id); }); });
  var s = JSON.stringify({ app: 'slot-kanri', version: 14, states: set.states, units: units, isles: set.isles, moves: moves, group: set.group, oya: set.oya, members: set.members, settle: settles, kinds: set.kinds, unit: set.unit, stock: stock, rates: set.rates, counters: set.counters, whys: set.whys, favs: set.favs, area: set.area, notes: notes, records: recs.map(function (r) { if (r.status !== 'active') return r; var c = Object.assign({}, r); c.clock = Object.assign({}, r.clock, { base: Logic.ownGames(r.clock, now, set.sec), since: now }); return c; }) });
  if (N && ids.length) N.saveBackup(name + '.zip', s, JSON.stringify(ids)); else saveFile(name + '.json', 'application/json', s);
}
function restore(text, added) { // added=zip から取り出した写真
  var d; try { d = JSON.parse(text); } catch (e) { d = null; }
  if (!d || !Array.isArray(d.records)) { delPhotos(added || []); return toast('このアプリのバックアップではないか、読み込めませんでした'); }
  var have = {}; recs.forEach(function (r) { have[r.id] = 1; });
  var add2 = d.records.map(normRec).filter(function (r) { if (!r || have[r.id]) return false; have[r.id] = 1; if (r.status === 'active') { r.games = Math.floor(r.clock.base); r.status = 'done'; delete r.clock; r.log = []; snapshot(r); } return true; });
  var hn = {}; notes.forEach(function (n) { hn[n.id] = 1; }); var addN = (Array.isArray(d.notes) ? d.notes : []).map(normNote).filter(function (n) { if (!n || hn[n.id]) return false; hn[n.id] = 1; return true; });
  var addS = 0, newS = {}; (Array.isArray(d.stock) ? d.stock : []).map(function (x) { return normStock(x, add2); }).forEach(function (x) { if (x && !stock.some(function (y) { return y.id === x.id || y.hall === x.hall && y.p === x.p && y.y === x.y && y.note === x.note; })) { stock.push(x); newS[x.id] = 1; addS++; } }); saveStock();
  var addU = 0; (Array.isArray(d.units) ? d.units : []).map(normUnit).forEach(function (x) { if (x && !units.some(function (y) { return y.id === x.id || y.hall === x.hall && y.machine === x.machine && ukey(y) === ukey(x); })) { units.push(x); addU++; } }); if (addU) saveUnits();
  add2.forEach(function (r) { if (r.sa && !newS[r.sa.id]) r.sa = null; }); // 今ある控えには、復元した記録の分を反映しない
  var nI = Object.keys(set.isles).length; recs = recs.concat(add2); notes = notes.concat(addN); var ps = normSet(Object.assign({}, set, { group: set.group || d.group === true, oya: set.oya === '親' ? d.oya : set.oya, members: set.members.concat(Array.isArray(d.members) ? d.members : []), unit: set.unit === '円' ? d.unit : set.unit, favs: set.favs.concat(Array.isArray(d.favs) ? d.favs : []), area: set.area || d.area, whys: set.whys.concat(Array.isArray(d.whys) ? d.whys : []), kinds: { s: set.kinds.s.concat(obj(d.kinds).s || []), p: set.kinds.p.concat(obj(d.kinds).p || []) }, rates: set.rates.concat(Array.isArray(d.rates) ? d.rates : []), counters: Object.assign({}, obj(d.counters), set.counters), isles: Object.assign({}, obj(d.isles), set.isles), states: Object.assign({}, obj(d.states), set.states) })); nI = Object.keys(ps.isles).length - nI; set = ps; store('settings', set); Object.keys(obj(d.settle)).forEach(function (k) { var x = settles[k] ? null : normSettle(k, d.settle[k]); if (x) { settles[k] = x; moveOld(k, d.settle[k]); } }); (Array.isArray(d.moves) ? d.moves : []).map(normMove).forEach(function (m) { if (m && !moves.some(function (y) { return y.id === m.id; })) moves.push(m); }); saveMoves(); store('settle', settles); saveRecs(); saveNotes(); var use = {}; notes.concat(recs).forEach(function (n) { n.photos.forEach(function (p) { use[p.id] = 1; }); }); delPhotos((added || []).filter(function (id) { return !use[id]; })); render(); toast('稼働' + add2.length + '件、メモ' + addN.length + '件' + (addS ? '、貯玉' + addS + '件' : '') + (addU ? '、台データ' + addU + '件' : '') + (nI > 0 ? '、列の区切り' + nI + '件' : '') + 'を復元しました');
}
window.onFileText = restore; window.onFileSaved = function (ok) { toast(ok ? '保存しました' : '保存できませんでした'); };
window.onBack = function () { if (!$('viewer').hidden) { viewer.shut(); return true; } if (!$('picker').hidden) { picker.shut(); return true; } if (!$('sheet').hidden) { close(); return true; } if (document.body.classList.contains('mini')) { setMini(false); return true; } if (tab === 'data' && pick) { pick = null; render(); return true; } if (tab !== 'play') { go('play'); return true; } return false; };

/* ---------- 設定 ---------- */
function unitBox() { // 収支の単位。押すとすぐ変わる
  var box = h('div', {}), open = false; draw(); return box;
  function put(u) { set.unit = u; store('settings', set); open = false; draw(); }
  function draw() {
    box.textContent = ''; var f = field({ label: '好きな単位（6文字まで）', ph: '例：もふ' }); f.input.maxLength = 6; f.classList.add('grow');
    add(box, [h('h2', {}, '収支の単位'), h('div', { class: 'chips wrap', role: 'group', 'aria-label': '収支の単位' }, UNITS.concat(UNITS.indexOf(set.unit) < 0 ? [set.unit] : []).map(function (u) { return h('button', { type: 'button', 'aria-pressed': String(u === set.unit), onclick: function () { put(u); } }, u); }), h('button', { type: 'button', 'aria-expanded': String(open), onclick: function () { open = !open; draw(); if (open) box.querySelector('input').focus(); } }, '＋ 自分で決める')),
      open && h('div', { class: 'row gap', style: 'align-items:flex-end' }, f, btn('決定', function () { var t = f.input.value.trim(); if (!t) return toast('単位を入力してください'); put(t); }, 'main')),
      h('p', { class: 'note' }, '表示例：' + sign(12500) + set.unit + '。カレンダー・グラフ・集計・記録の表示が変わります。数字は円のままで、入力欄・交換率・CSVも円と表示します。')]);
  }
}
function viewSet(v) {
  var f = { sec: field({ label: '1回転の秒数', type: 'number', mode: 'decimal', step: 'any', min: 0.5, value: set.sec, full: true }), hb: field({ label: 'BIG中の停止（秒）', type: 'number', min: 0, value: set.holdBig }), hr: field({ label: 'REG中の停止（秒）', type: 'number', min: 0, value: set.holdReg }),
    lend: field({ label: 'スロットの貸出（1,000円の枚数）', type: 'number', mode: 'decimal', step: 'any', min: 1, value: set.lend }), exch: field({ label: 'スロットの交換（1枚の円）', type: 'number', mode: 'decimal', step: 'any', min: 0, value: set.exch }), pl: field({ label: 'パチンコの貸出（1,000円の玉数）', type: 'number', mode: 'decimal', step: 'any', min: 1, value: set.plend }), px: field({ label: 'パチンコの交換（1玉の円）', type: 'number', mode: 'decimal', step: 'any', min: 0, value: set.pexch }) };
  var vb = check('振動する', set.vibrate), fb = check('画面全体をボタンの色で光らせる', set.flash), cc = check('収支から交通費・経費を差し引く', set.cost); cc.input.onchange = function () { set.cost = cc.input.checked; store('settings', set); };
  vb.input.onchange = function () { set.vibrate = vb.input.checked; store('settings', set); buzz(30); }; fb.input.onchange = function () { set.flash = fb.input.checked; store('settings', set); flash('#6f4fcb'); }; if (N && N.web && !N.canVibrate) vb.style.display = 'none';
  function saveBtn() { // 自動カウントと、登録していない店の率のそれぞれの下に置く。どちらを押しても両方を保存する
    return h('div', { class: 'gap' }, btn('設定を保存', function () {
        if (!(num(f.sec) >= 0.5)) return toast('1回転の秒数は0.5以上で入力してください');
        var a = active(); if (a) { var g = Logic.ownGames(a.clock, Date.now(), set.sec); a.clock = { base: g, since: a.clock.running ? Math.max(a.clock.since, Date.now()) : Date.now(), running: a.clock.running }; saveRecs(); }
        set = normSet({ isles: set.isles, states: set.states, sec: num(f.sec), holdBig: num(f.hb), holdReg: num(f.hr), lend: num(f.lend), exch: num(f.exch), plend: num(f.pl), pexch: num(f.px), mode: set.mode, vibrate: set.vibrate, flash: set.flash, cost: set.cost, all: set.all, group: set.group, oya: set.oya, members: set.members, mini: set.mini, theme: set.theme, favs: set.favs, area: set.area, counters: set.counters, whys: set.whys, kinds: set.kinds, rates: set.rates, unit: set.unit }); store('settings', set); toast('保存しました');
      }, 'main wide'));
  }
  add(v, h('div', { class: 'scroll sets' }, h('h1', {}, '設定'), h('h2', {}, '画面の色'), h('div', { class: 'themes', role: 'group', 'aria-label': '画面の色' }, Object.keys(THEMES).map(function (k) { return h('button', { type: 'button', class: 'tm', 'data-theme': k, 'aria-pressed': String(set.theme === k), onclick: function () { set.theme = k; store('settings', set); theme(); [].forEach.call(document.querySelectorAll('.tm'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme') === k)); }); } }, h('i', {}, h('u', {}), h('u', {}), h('u', {})), THEMES[k][0]); })), h('h2', {}, 'カウントボタンを押したとき'), fb, vb, h('h2', {}, '自動カウント'), h('div', { class: 'grid2' }, f.sec, f.hb, f.hr), h('p', { class: 'note' }, 'ジャグラーでボーナスを押すと、消化中のぶんだけ回転数の加算を止めます。止めない場合は0にします。'), saveBtn(), h('h2', {}, LIST ? '自分の地域とホール' : '自分のホール'), hallPrefs(),
    h('h2', {}, '店ごとの交換率'), rateBox(), h('h2', {}, '登録していない店の率'), h('div', { class: 'grid2' }, f.lend, f.exch, f.pl, f.px),
    saveBtn(), unitBox(), h('h2', {}, '交通費・経費'), cc, h('p', { class: 'note' }, '収支の合計・カレンダー・グラフに反映します。OFFにしても、入力した経費は消えません。'), groupBox(),
    h('h2', {}, 'データの引き継ぎ'), h('div', { class: 'grid2' }, btn('バックアップを保存', function () { backup(); }), btn('データを復元', function () {
      if (N) return N.openFile(); var i = h('input', { type: 'file', accept: '.json,application/json', onchange: function () { if (i.files[0]) i.files[0].text().then(restore); } }); i.click(); })), h('p', { class: 'note' }, N && N.web ? '写真があるときは、写真も含めたzipファイルで保存します。ホーム画面からアプリを消すと記録も消えるので、ときどき保存してください。Android版で保存したファイルも復元できます。' : '写真があるときは、写真も含めたzipファイルで保存します。機種変更やアプリの削除の前に保存してください（写真はGoogleの自動バックアップには入りません）。'),
    h('p', { class: 'note' }, (LIST ? 'ホールと機種の一覧は ' + CATALOG_ASOF.replace(/-/g, '/') + ' 時点の内容です（出典：P-WORLD、DMMぱちタウン）。' : '機種の一覧は ' + CATALOG_ASOF.replace(/-/g, '/') + ' 時点の内容です。') + '記録はこの端末の中だけに保存され、外部には送信されません。推定は確率にもとづく目安で、実際の設定を保証するものではありません。'), h('p', { class: 'note' }, h('b', { style: 'display:block;font-size:14px;color:var(--ink)' }, 'スロコン（スロットコンプリート）'), 'パチスロに関するデータ管理をコンプリートする目的のアプリです。')));
}
render();
// 撮影や写真選びの間にアプリが終了していたら、書きかけのメモから続ける
(function () {
  var d = N && load('draft', null); if (!d) return; store('draft', null); d = obj(d); if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return;
  var o, pb, v = obj(d.v), rc = recs.filter(function (r) { return r.id === d.id; })[0];
  if (d.form === 'quick') { tab = 'book'; bookMonth = d.date.slice(0, 7); render(); pb = quickSheet(d.date, { v: v, photos: d.photos }); }
  else if (d.form && rc) { v.c = obj(v.c); v.k = Array.isArray(v.k) ? v.k : []; var w = { v: v, photos: d.photos }; tab = rc.status === 'active' ? 'play' : 'book'; bookMonth = rc.date.slice(0, 7); render(); pb = d.form === 'end' && rc.status === 'active' ? endSheet(rc, w) : editSheet(rc, false, w); }
  else if (d.form) { delPhotos(normPhotos(d.photos).concat(JSON.parse(N.pullPhotos()).ids.map(function (id) { return { id: id }; })).map(function (p) { return p.id; })); return; }
  else { o = notes.filter(function (n) { return n.id === d.id; })[0]; tab = 'memo'; render(); pb = noteSheet(o || { date: d.date }, !o, { rid: str(d.rid), date: d.date, time: str(d.time), hall: str(d.hall), machine: okMachine(d.machine) ? d.machine : '', mn: str(d.mn), text: String(d.text || ''), photos: d.photos, hint: d.hint, ht: d.ht }); }
  pb.wait(); var r = JSON.parse(N.pullPhotos()); if (r.ids.length || N.web) { waiting = null; pb.take(r.ids); }
})();
})();
