// 画面に依存しない計算だけを置く
var Logic = (function () {
  function machine(id) { for (var i = 0; i < MACHINES.length; i++) if (MACHINES[i].id === id) return MACHINES[i]; return null; }
  // 合計から単独を引いた残り＝チェリー重複（1/x の x を返す）
  function rest(total, single) { return 1 / (1 / total - 1 / single); }
  function rates(m, s) {
    return {
      grape: m.grape ? 1 / m.grape[s] : null, cherry: m.cherry ? 1 / m.cherry[s] : null,
      big: 1 / m.big[s], reg: 1 / m.reg[s],
      sBig: m.sBig ? 1 / m.sBig[s] : null, cBig: m.sBig ? 1 / m.big[s] - 1 / m.sBig[s] : null,
      sReg: m.sReg ? 1 / m.sReg[s] : null, cReg: m.sReg ? 1 / m.reg[s] - 1 / m.sReg[s] : null
    };
  }
  // cats: [[回数, 確率, 他の項目に含まれる確率か], ...] を多項分布として対数尤度にする（設定に依らない定数項は省略）
  function multinomial(G, cats) {
    var ll = 0, n = 0, p = 0;
    cats.forEach(function (c) { ll += c[0] * Math.log(c[1]); n += c[0]; if (!c[2]) p += c[1]; });
    return ll + Math.max(0, G - n) * Math.log(1 - p);
  }
  // uBig・uReg は、単独か重複かわからなかった回数。合計の確率だけで評価する
  // d: {games, grape, cherry, sBig, cBig, uBig, sReg, cReg, uReg, preGames, preBig, preReg, useGrape, useCherry}
  function estimate(m, d, prior) {
    var pr = prior || [1, 1, 1, 1, 1, 1], ll = [], s;
    // 一度も数えていない項目は「0回だった」ではなく「数えていない」とみなす
    var useG = d.useGrape !== false && d.grape > 0 && !!m.grape;
    var useC = d.useCherry !== false && d.cherry > 0 && !!m.cherry;
    for (s = 0; s < 6; s++) {
      var r = rates(m, s), c = [];
      if (useG) c.push([d.grape, r.grape]);
      if (useC) c.push([d.cherry, r.cherry]);
      if (m.sBig) c.push([d.sBig, r.sBig], [d.cBig, r.cBig], [d.uBig || 0, r.big, true]); else c.push([d.sBig + d.cBig + (d.uBig || 0), r.big]);
      if (m.sReg) c.push([d.sReg, r.sReg], [d.cReg, r.cReg], [d.uReg || 0, r.reg, true]); else c.push([d.sReg + d.cReg + (d.uReg || 0), r.reg]);
      var v = multinomial(d.games, c);
      if (d.preGames > 0 && d.preBig != null && d.preReg != null) v += multinomial(d.preGames, [[d.preBig, r.big], [d.preReg, r.reg]]);
      ll.push(pr[s] > 0 ? v + Math.log(pr[s]) : -Infinity);
    }
    var mx = Math.max.apply(null, ll), w = ll.map(function (x) { return Math.exp(x - mx); });
    var sum = w.reduce(function (a, b) { return a + b; }, 0), post = w.map(function (x) { return x / sum; });
    var pay = post.reduce(function (a, p, i) { return a + p * m.pay[i]; }, 0);
    var best = 0; post.forEach(function (p, i) { if (p > post[best]) best = i; });
    return { post: post, pay: pay, best: best + 1, high: post[3] + post[4] + post[5], usedGrape: useG, usedCherry: useC };
  }
  // 期待差枚に使う設定の割合（1〜6）。均等だと高めに出るので、低い設定ほど多いとみなして控えめにする。実際のホールの配分ではなく仮の値
  var CAUTIOUS = [6, 4, 3, 2, 1, 1];
  // 実際の差枚。円だけの記録は、投資と回収をそれぞれ枚数に直す
  function actual(r) {
    var m = money(r); if (m.diff != null) return m.diff;
    var ci = num(r.cin), co = num(r.cout), lend = num(r.lend) || 46, ex = num(r.exch); if (ex == null) ex = 20;
    if (ci == null && co == null || co && !(ex > 0)) return null;
    return Math.round((co ? co / ex : 0) + (num(r.so) || 0) - (ci || 0) * lend / 1000 - (num(r.si) || 0));
  }
  // 設定示唆 h（h以上が濃厚）に合わない設定を、割合0にする。h が0なら何もしない
  function mask(w, h) { return w.map(function (x, i) { return i + 1 >= h ? x : 0; }); }
  // 設定1〜6の機械割。pays=わかっている値、range=「97.9%〜114.9%」。間がわからなければ推定し、est を付ける
  function payTable(pays, range) {
    if (pays) return { v: pays, est: false }; var a = String(range || '').match(/\d+(\.\d+)?(?=%)/g); if (!a || a.length !== 2 || !(+a[1] > +a[0])) return null;
    return { v: PAY_CURVE.map(function (c) { return +a[0] + (a[1] - a[0]) * c; }), est: true };
  }
  // 設定示唆だけから見積もる機械割。残った設定のうち、低い設定ほど多いとみなす
  function hintPay(v, h) {
    var s = 0, t = 0; mask(CAUTIOUS, h).forEach(function (w, i) { if (v[i] != null) { s += w; t += w * v[i]; } }); return s ? t / s : null;
  }
  function expectedDiff(pay, games) { return (pay / 100 - 1) * 3 * games; }
  // 実測値にもっとも近い設定
  function nearest(arr, obs) {
    if (!arr || !isFinite(obs) || obs <= 0) return null;
    var flat = arr.every(function (x) { return x === arr[0]; }); if (flat) return null;
    var hits = [], bd = Infinity;
    arr.forEach(function (x, i) {
      var e = Math.abs(1 / x - 1 / obs);
      if (e < bd - 1e-12) { bd = e; hits = [i + 1]; } else if (Math.abs(e - bd) <= 1e-12) hits.push(i + 1);
    });
    return hits.length > 1 ? hits[0] + '〜' + hits[hits.length - 1] : '' + hits[0];
  }
  // 差枚からブドウの回数と確率を逆算する。ブドウの払出 = 差枚 + 投入（3枚×回転数） − ボーナスの増加 − その他の払出
  // o: {games, big, reg, diff, aim=チェリー狙い}。den は 1/x の x、sd は同じ設定でも偶然でぶれる幅（標準偏差）
  function reverse(id, o) {
    var k = REVERSE[id]; if (!k || !(o.games > 0)) return null;
    var n = (o.diff + (3 - k[o.aim ? 0 : 1]) * o.games - k[2] * o.big - k[3] * o.reg) / 8;
    if (!(n > 0) || n >= o.games) return null;
    var p = n / o.games; return { n: n, den: 1 / p, sd: Math.sqrt((1 - p) / (p * p * p) / o.games) };
  }
  // 時計: base=確定済み回転数, since=加算の起点（未来ならそれまで停止）, running
  function ownGames(clock, now, sec) {
    return clock.base + (clock.running ? Math.max(0, now - clock.since) / (sec * 1000) : 0);
  }
  function anchor(clock, now, sec, holdSec) {
    var g = ownGames(clock, now, sec);
    // 加算待ち（ボーナス中）の残り時間は、短いほうに縮めない
    var until = Math.max(now + (holdSec || 0) * 1000, clock.running ? clock.since : now);
    return { base: g, since: until, running: clock.running };
  }
  // 状態（通常・CZ・AT中など）ごとの内訳。g=状態ごとのゲーム数。いまの状態（cur）の分は、合計から残りを引いて出す
  function stGames(total, g, cur) {
    var left = Math.max(0, total), o = g.map(function (x, i) { if (i === cur) return 0; x = Math.min(Math.max(0, x || 0), left); left -= x; return x; }); o[cur] = left; return o;
  }
  // 回数の内訳を合計 v にそろえる。足りない分は1つ目（通常）に足し、多い分は1つ目から引く
  function stSplit(s, v, n) {
    var o = [], t = 0, i; for (i = 0; i < n; i++) { o[i] = Math.max(0, Math.round(num(Array.isArray(s) ? s[i] : 0) || 0)); t += o[i]; }
    o[0] += Math.max(0, v - t); for (i = 0, t -= v; i < n && t > 0; i++) { var d = Math.min(o[i], t); o[i] -= d; t -= d; } return o;
  }
  var ST_AT = /AT|ART|RUSH|^ST/i;
  function stKind(x) { return /中/.test(x) ? null : /CZ/i.test(x) ? /CZ/i : /^(AT|ART|RUSH|ST)|初当り/i.test(x) ? ST_AT : /BIG|REG|ボーナス/i.test(x) ? /ボーナス/ : null; }
  // その項目を数えたら移る先の状態。なければ -1
  function stNext(x, names, cur) { var k = stKind(x), t = -1; if (k) names.some(function (n, i) { if (k.test(n)) t = i; return t >= 0; }); return t === cur ? -1 : t; }
  // その状態で使う項目か。u=選んだもの。なければ、CZはCZ・AT中、初当りはAT中では使わない
  function stUse(x, u, names, i) { if (Array.isArray(u)) return u[i] !== 0; var t = stNext(x, names, -1); return t < 0 || i !== t && !(/CZ/i.test(x) && ST_AT.test(names[i])); }
  function num(v) { return v === '' || v == null || !isFinite(+v) ? null : +v; }
  // 貯玉から引かれる枚数。手数料は100枚あたりの枚数で、端数は切り上げ
  function drawn(r) { var si = num(r.si) || 0; return Math.ceil(si * (1 + (num(r.fee) || 0) / 100) - 1e-6); }
  // 貯玉の増減（貯玉にした枚数 − 引かれた枚数）
  function saved(r) { return (num(r.so) || 0) - drawn(r); }
  // 差枚は手入力があれば優先、なければ 獲得−投資。si=使った貯玉、so=貯玉にした枚数、fee=再プレイ手数料
  // 枚数の入力では so は獲得枚数の内数。円の入力では cout が受け取った現金で、so はそれとは別の回収
  function money(r) {
    var inv = num(r.invest), pay = num(r.payout), man = num(r.diff), lend = num(r.lend) || 46, ex = num(r.exch), si = num(r.si), so = num(r.so), ci = num(r.cin), co = num(r.cout), cash = ci != null || co != null, st = !cash && (si != null || so != null);
    if (ex == null) ex = 20;
    if (pay == null && so != null && man == null && (st || inv != null)) pay = so;
    var any = inv != null || pay != null, u = si || 0, diff = man != null ? man : any || st ? (pay || 0) - (inv || 0) - u : null, yen = null;
    if (any || st) {
      var i = inv != null ? inv : 0, p = pay != null ? pay : 0;
      if (man != null) { if (pay == null) { p = i + u + man; if (inv == null && p < 0) { i = -p; p = 0; } } else if (inv == null) i = Math.max(0, p - man - u); }
      yen = Math.round(p * ex - i * 1000 / lend - drawn(r) * ex);
    } else if (man != null) yen = Math.round(man >= 0 ? man * ex : man * 1000 / lend);
    if (cash) yen = Math.round((co || 0) - (ci || 0) + saved(r) * ex); // 円の入力があれば、そちらを収支とする
    return { diff: diff, yen: yen };
  }
  // 交通費とその他経費の合計（円）。net は経費を差し引いた収支で、経費だけの記録はその分のマイナスになる
  function cost(r) { return Math.round(Math.max(0, num(r.tc) || 0) + Math.max(0, num(r.oc) || 0)); }
  function net(r) { var y = money(r).yen, c = cost(r); return y == null ? c ? -c : null : y - c; }
  // グループの精算。親（id が空）とのやりとりだけで済むように計算し、端数は親が持つ
  // o: {mode: even=均等 ratio=割合 wage=日当・歩合, unit=端数の単位, cost=経費を全体から出すか, list: [{id, play=台の収支, cost, float=渡した軍資金, w=割合, day=日当, hour=時給, hours, pct=歩合}]}
  // pay は、その人が親に渡す額（マイナスは親から受け取る額）
  function settle(o) {
    var u = o.unit > 0 ? o.unit : 1, L = o.list, pos = function (v) { return Math.max(0, num(v) || 0); }, sw = L.reduce(function (a, x) { return a + pos(x.w); }, 0), kid = 0, me = null, total = 0;
    if (!L.length || o.mode === 'ratio' && !(sw > 0)) return null;
    var rows = L.map(function (x) { var n = x.play - (o.cost ? x.cost : 0); total += n; return { id: x.id, net: n, float: pos(x.float) }; });
    rows.forEach(function (r, i) {
      var x = L[i]; if (r.id === '') { me = r; return; }
      var v = o.mode === 'even' ? total / L.length : o.mode === 'ratio' ? total * pos(x.w) / sw : pos(x.day) + pos(x.hour) * pos(x.hours) + Math.max(0, x.play) * Math.min(100, pos(x.pct)) / 100;
      r.share = Math.trunc(v / u + (v < 0 ? -1e-7 : 1e-7)) * u || 0; r.pay = r.float + r.net - r.share; kid += r.share;
    });
    if (me) { me.share = total - kid; me.pay = 0; }
    return { total: total, rest: total - kid, rows: rows };
  }
  // 貸出が近ければ同じ種類の台（20円スロットの46枚と50枚など）とみなす。5円スロットなどとは分ける
  function sameLend(a, b) { a = num(a) || 46; b = num(b) || 46; return Math.max(a, b) / Math.min(a, b) < 1.3; }
  function csvCell(v) {
    v = v == null ? '' : String(v);
    if (/^[=+@\t\r]/.test(v) || (/^-/.test(v) && !/^-\d+(\.\d+)?$/.test(v))) v = "'" + v;
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function csv(records) {
    var head = ['日付', 'ホール', '機種', '台番号', '開始', '終了', '開始時回転数', '最終回転数', '自分の回転数', 'ブドウ', '非重複チェリー', '単独BIG', 'チェリーBIG', '単独REG', 'チェリーREG', 'その他カウント', '投資枚数', '獲得枚数', '差枚数', '投資(円)', '回収(円)', '収支(円)', '推定設定', '設定4以上(%)', 'メモ', '狙った根拠', '期待差枚', '運の差枚', '貯玉投資(枚)', '貯玉にした枚数', '貸出(1000円の枚数)', '交換(1枚の円)', '再プレイ手数料(%)', '不明BIG', '不明REG', '打ち手', '交通費(円)', 'その他経費(円)', '経費の内容', '経費を引いた収支(円)', '種別', '設定示唆'];
    var rows = records.map(function (r) {
      var m = money(r), mc = machine(r.machine), c = mc ? r.c : {}, k = (r.k || []).filter(function (x) { return x.v > 0; }).map(function (x) { return x.n + ':' + x.v; }).join(' / ');
      return [r.date, r.hall, r.mn || (mc && mc.name) || r.machine, r.no, r.start, r.end, r.preGames, (r.preGames || 0) + (r.games || 0), r.games, c.grape, c.cherry, c.sBig, c.cBig, c.sReg, c.cReg, k, r.invest, r.payout, m.diff, r.cin, r.cout, m.yen, r.best, r.high, r.memo, r.why, r.ev == null || r.ev === '' ? '' : Math.round(r.ev), r.luck, r.si, r.so, r.lend, r.exch, r.fee, c.uBig, c.uReg, r.whoName, r.tc, r.oc, r.ocn, net(r), r.p ? 'パチンコ' : 'スロット', r.hintName].map(csvCell).join(',');
    });
    if (records.length && records.every(function (r) { return r.p; })) head = head.map(function (x) { return x.replace(/枚/g, '玉'); });
    else if (records.some(function (r) { return r.p; })) head = head.map(function (x) { return x.replace(/枚/g, '枚・玉'); });
    return '\ufeff' + [head.join(',')].concat(rows).join('\r\n') + '\r\n';
  }
  function notesCsv(notes) {
    return '\ufeff' + ['日付,時刻,ホール,機種,メモ,写真の枚数,設定示唆'].concat(notes.map(function (n) { return [n.date, n.time, n.hall, n.mn, n.text, (n.photos || []).length, n.hintName].map(csvCell).join(','); })).join('\r\n') + '\r\n';
  }
  // 検索用: 全角/半角、大文字/小文字、ひらがな/カタカナ、記号と長音の違いを無視する
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }).replace(/[\s・~〜～\-‐–—―ー!?.,、。:;'’"“”/\\_☆★♪()\[\]【】「」<>〈〉《》+＋]/g, '');
  }
  function hit(text, query) { var t = norm(text); return String(query).trim().split(/[\s　]+/).every(function (q) { return t.indexOf(norm(q)) >= 0; }); }
  // 目盛り: ゼロを含む切りのよい範囲
  function axis(vals) {
    var lo = Math.min.apply(null, vals.concat(0)), hi = Math.max.apply(null, vals.concat(0));
    if (lo === hi) hi = 100;
    var raw = (hi - lo) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 5, 10].map(function (x) { return x * mag; }).filter(function (x) { return x >= raw * .999; })[0];
    return { lo: Math.floor(lo / st) * st, hi: Math.ceil(hi / st) * st, step: st };
  }
  function hitKey(k, q) { return String(q).split(/[\s\u3000]+/).every(function (w) { return k.indexOf(norm(w)) >= 0; }); } // k は norm 済み
  // 台番号をそろえる。「205番台」「２０５」はどちらも 205
  function unitNo(s) { s = String(s == null ? '' : s).normalize('NFKC').trim(); var m = /^\D*(\d{1,6})\D*$/.exec(s); return m ? String(+m[1]) : s.slice(0, 10); }
  // 台データの1日分。near=出方が一番近い設定（どの設定も同じ割合とみなす）、high=設定4以上の可能性（低い設定ほど多いとみなす）
  function unitEst(m, d, hint) { return { near: estimate(m, d, mask([1, 1, 1, 1, 1, 1], hint)).best, high: estimate(m, d, mask(CAUTIOUS, hint)).high }; }
  // 島の列。starts=2列目からの最初の台番号（小さい順）。何列目か（0から）を返す
  function isle(no, starts) { var n = +no, c = 0; if (!(n >= 0)) return -1; (starts || []).forEach(function (s) { if (n >= s) c++; }); return c; }
  // 隣どうしの台か。4や9で終わる番号を飛ばす店もあるので、その1つ飛びは隣とみなす（飛ばした番号は一覧にないこと）
  function beside(a, b) { a = +a; b = +b; return b - a === 1 || b - a === 2 && /[49]$/.test(String(a + 1)); }
  // 台番号順の一覧 U の中で、hot(番号) の台が3台以上続くところ。[{a, b, all}]（a・b は U の位置、all=列の全台）
  function runs(U, starts, hot) {
    var o = [], i = 0, C = U.map(function (n) { return isle(n, starts); }), cut = function (j) { return C[j] !== C[j - 1] || !beside(U[j - 1], U[j]); };
    while (i < U.length) {
      if (C[i] < 0 || !hot(U[i])) { i++; continue; } var j = i + 1; while (j < U.length && !cut(j) && hot(U[j])) j++;
      if (j - i >= 3) o.push({ a: i, b: j - 1, all: !!(starts && starts.length) && C[i - 1] !== C[i] && C[j] !== C[i] }); i = j;
    }
    return o;
  }
  // まとめて強い順にする。key(x)=グループ名、few=この日数より少ないものは後ろへ。％は回転数の多い日ほど重くみる
  function trend(list, key, few) {
    var g = {}, o = []; list.forEach(function (x) { var k = key(x); if (k == null || k === '') return; if (!Object.prototype.hasOwnProperty.call(g, k)) { g[k] = { k: k, list: [], d: {}, w: 0, s: 0, g: 0, b: 0, r: 0 }; o.push(g[k]); } var y = g[k], w = Math.max(x.g, 1); y.list.push(x); y.d[x.date] = 1; y.w += w; y.s += w * x.high; if (!x.nc) { y.g += x.g; y.b += x.b; y.r += x.r; } });
    o.forEach(function (y) { y.high = y.s / y.w; y.days = Object.keys(y.d).length; y.few = y.days < few; });
    return o.sort(function (a, b) { return a.few - b.few || b.high - a.high; });
  }
  return { stGames: stGames, stSplit: stSplit, stNext: stNext, stUse: stUse, isle: isle, runs: runs, unitNo: unitNo, unitEst: unitEst, trend: trend, CAUTIOUS: CAUTIOUS, mask: mask, payTable: payTable, hintPay: hintPay, reverse: reverse, actual: actual, drawn: drawn, saved: saved, sameLend: sameLend, norm: norm, hit: hit, hitKey: hitKey, axis: axis, notesCsv: notesCsv, machine: machine, rest: rest, rates: rates, estimate: estimate, expectedDiff: expectedDiff, nearest: nearest, ownGames: ownGames, anchor: anchor, money: money, cost: cost, net: net, settle: settle, csv: csv, num: num };
})();
