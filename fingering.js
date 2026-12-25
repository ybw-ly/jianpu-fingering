/* 简谱指法核心：解析简谱 → MIDI 音高 → 钢琴指法（动态规划）
 * 浏览器：全局 window.JianpuFingering；Node：module.exports
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JianpuFingering = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEGREE_SEMI = [0, 2, 4, 5, 7, 9, 11]; // 1..7 相对主音的半音数
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];

  // 键盘几何：WHITE_POS[midi] = 白键序号（黑键取下方白键的序号）
  const WHITE_POS = new Float64Array(128);
  const WHITE_MIDIS = [];
  {
    let n = 0;
    for (let m = 0; m < 128; m++) {
      if (WHITE_PCS.indexOf(m % 12) >= 0) { WHITE_POS[m] = n; WHITE_MIDIS.push(m); n++; }
      else WHITE_POS[m] = n - 1;
    }
  }

  // 手位坐标：按调内音级数（1..7 每级 1 步）。这样任何调的唱名音阶都是等距的，
  // 调号里的升降号不会造成坐标畸变；调外音落在大二度中间（+0.5）
  const DIATONIC_STEP = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
  function diatonicPos(midi, keyPc) {
    const rel = (((midi - keyPc) % 12) + 12) % 12;
    const oct = Math.floor((midi - keyPc - rel) / 12);
    return oct * 7 + DIATONIC_STEP[rel];
  }

  const midiToName = (m) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const isWhite = (m) => WHITE_PCS.indexOf(((m % 12) + 12) % 12) >= 0;

  // ---------- 解析 ----------
  function parseLine(src, opts) {
    const s = String(src == null ? '' : src);
    const keyPc = opts && opts.keyPc != null ? opts.keyPc : 0;
    const keyOctave = opts && opts.keyOctave != null ? opts.keyOctave : 4;
    const base = 12 * (keyOctave + 1) + keyPc;
    const events = [];
    const errors = [];
    let last = null;
    let i = 0;
    const n = s.length;

    const isUp = (ch) => ch === "'" || ch === '’' || ch === '′' || ch === '＇' || ch === '´';
    const isDown = (ch) => ch === ',' || ch === '，';

    function makeNote(degree, acc, accText, oct) {
      const midi = base + DEGREE_SEMI[degree - 1] + acc + 12 * oct;
      return {
        degree, acc, accText, oct, midi,
        w: diatonicPos(midi, keyPc),
        name: midiToName(midi),
        freq: midiToFreq(midi),
      };
    }

    // j 指向数字或升降号前缀；返回 {note, next} 或 null
    function readNote(j) {
      let acc = 0, accText = '';
      while (j < n) {
        const ch = s[j];
        if (ch === '#' || ch === '♯') { acc += 1; accText += '#'; j++; }
        else if (ch === 'b' || ch === '♭') { acc -= 1; accText += 'b'; j++; }
        else break;
      }
      if (j >= n || !(s[j] >= '1' && s[j] <= '7')) return null;
      const degree = s.charCodeAt(j) - 48;
      j++;
      let oct = 0;
      while (j < n) {
        if (isUp(s[j])) { oct += 1; j++; }
        else if (isDown(s[j])) { oct -= 1; j++; }
        else break;
      }
      return { note: makeNote(degree, acc, accText, oct), next: j };
    }

    while (i < n) {
      const ch = s[i];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '|' || ch === '｜' || ch === ';' || ch === '；') { i++; continue; }
      if (ch === '-') {
        if (last) last.dur += 1;
        i++; continue;
      }
      if (ch === '0') {
        const ev = { kind: 'rest', notes: [], dur: 1 };
        events.push(ev); last = ev; i++; continue;
      }
      if (ch === '(' || ch === '[' || ch === '（') {
        const close = ch === '(' ? ')' : ch === '[' ? ']' : '）';
        let j = i + 1;
        const notes = [];
        while (j < n && s[j] !== close) {
          if (s[j] === ' ' || s[j] === '|') { j++; continue; }
          const r = readNote(j);
          if (r) { notes.push(r.note); j = r.next; }
          else j++;
        }
        if (notes.length === 0) errors.push('空括号 @' + i);
        else {
          const ev = { kind: notes.length === 1 ? 'note' : 'chord', notes, dur: 1 };
          events.push(ev); last = ev;
        }
        i = j < n ? j + 1 : j;
        continue;
      }
      const r = readNote(i);
      if (r) {
        const ev = { kind: 'note', notes: [r.note], dur: 1 };
        events.push(ev); last = ev; i = r.next; continue;
      }
      errors.push('跳过无法识别的字符「' + ch + '」 @' + i);
      i++;
    }

    let cursor = 0;
    for (const ev of events) { ev.beat = cursor; cursor += ev.dur; }
    return { events, errors, endBeat: cursor };
  }

  // ---------- 指法（动态规划） ----------
  const W = {
    SHIFT: 1.0,        // 手掌平移：每移一个白键
    LIFT: 1.5,         // 非穿指的大幅移把（手整体提起换位置）附加代价
    SAME_FINGER: 0.75, // 相邻音同指
    CROSS: 0.3,        // 穿指 / 跨指（拇指穿过或别的指越过拇指）
    CROSS_HARD: 1.5,   // 非拇指的逆行交叉（别扭指法）
    PRIOR: 0.03,       // 优先低号码手指的微小偏置（破平局用）
  };

  // 相邻两音、两个手指之间的代价；hand: 'R' | 'L'
  // 返回 { cost, cross }，cross 表示这是合法的穿指/跨指
  function crossingCost(prevMidi, curMidi, prevF, curF, hand) {
    const dir = curMidi > prevMidi ? 1 : curMidi < prevMidi ? -1 : 0;
    if (dir === 0) return { cost: 0, cross: false };
    if (hand === 'R') {
      if (dir > 0) {
        if (prevF > 1 && curF === 1) return { cost: W.CROSS, cross: true };   // 拇指下穿
        if (curF < prevF) return { cost: W.CROSS_HARD, cross: false };
      } else {
        if (prevF === 1 && curF > 1) return { cost: W.CROSS, cross: true };   // 跨指
        if (curF > prevF) return { cost: W.CROSS_HARD, cross: false };
      }
    } else {
      if (dir > 0) {
        if (prevF === 1 && curF > 1) return { cost: W.CROSS, cross: true };   // 左手跨指（上跨拇指）
        if (curF >= prevF) return { cost: W.CROSS_HARD, cross: false };
      } else {
        if (curF === 1 && prevF > 1) return { cost: W.CROSS, cross: true };   // 左手拇指下穿
        if (curF <= prevF) return { cost: W.CROSS_HARD, cross: false };
      }
    }
    return { cost: 0, cross: false };
  }

  function candidatesFor(ev, hand) {
    const sign = hand === 'L' ? 1 : -1; // 右手 t = w-(f-1)；左手 t = w+(f-1)
    if (ev.kind === 'note') {
      const w = ev.notes[0].w;
      const out = [];
      for (let f = 1; f <= 5; f++) {
        out.push({ fingers: [f], t: w + sign * (f - 1), cost: W.PRIOR * (f - 1) });
      }
      return out;
    }
    // 和弦：按音高升序分配手指
    const order = ev.notes.map((_, k) => k).sort((a, b) => ev.notes[a].midi - ev.notes[b].midi);
    const k = order.length;
    let rh;
    if (k === 2) {
      const span = ev.notes[order[1]].w - ev.notes[order[0]].w;
      rh = span <= 2.05 ? [1, 3] : span <= 3.55 ? [1, 4] : [1, 5];
    } else if (k === 3) rh = [1, 3, 5];
    else if (k === 4) rh = [1, 2, 4, 5];
    else rh = [1, 2, 3, 4, 5];
    const sorted = hand === 'L' ? rh.slice().reverse() : rh;
    const fingers = new Array(k);
    let t = hand === 'L' ? -Infinity : Infinity;
    for (let j = 0; j < k; j++) {
      const w = ev.notes[order[j]].w;
      const f = sorted[j] != null ? sorted[j] : 5;
      fingers[order[j]] = f;
      const tj = w + sign * (f - 1);
      t = hand === 'L' ? Math.max(t, tj) : Math.min(t, tj);
    }
    return [{ fingers, t, cost: W.PRIOR * fingers.reduce((a, f) => a + f - 1, 0) }];
  }

  function assignFingering(events, hand) {
    const playable = events.filter((e) => e.kind !== 'rest');
    if (!playable.length) return;
    const cands = playable.map((e) => candidatesFor(e, hand));
    let prev = cands[0].map((c) => c.cost);
    const back = cands.map((cs) => new Array(cs.length).fill(-1));
    for (let i = 1; i < cands.length; i++) {
      const cur = new Array(cands[i].length).fill(Infinity);
      for (let c = 0; c < cands[i].length; c++) {
        const cc = cands[i][c];
        for (let p = 0; p < cands[i - 1].length; p++) {
          if (!isFinite(prev[p])) continue;
          const pc = cands[i - 1][p];
          const d = Math.abs(cc.t - pc.t);
          let tc = d * W.SHIFT;
          if (pc.fingers.length === 1 && cc.fingers.length === 1) {
            if (pc.fingers[0] === cc.fingers[0]) {
              tc += W.SAME_FINGER;
            } else {
              const cr = crossingCost(playable[i - 1].notes[0].midi, playable[i].notes[0].midi, pc.fingers[0], cc.fingers[0], hand);
              tc += cr.cost;
              if (!cr.cross && d >= 2.5) tc += W.LIFT;
            }
          }
          const total = prev[p] + tc + cc.cost;
          if (total < cur[c]) { cur[c] = total; back[i][c] = p; }
        }
      }
      prev = cur;
    }
    let best = 0, bestCost = Infinity;
    for (let c = 0; c < prev.length; c++) if (prev[c] < bestCost) { bestCost = prev[c]; best = c; }
    const chosen = new Array(cands.length);
    let c = best;
    for (let i = cands.length - 1; i >= 0; i--) { chosen[i] = c; c = back[i][c]; }
    for (let i = 0; i < playable.length; i++) {
      const fs = cands[i][chosen[i]].fingers;
      playable[i].notes.forEach((note, j) => { note.finger = fs[j] != null ? fs[j] : 5; });
    }
  }

  // ---------- 总入口 ----------
  function analyze(opts) {
    const o = opts || {};
    const keyPc = o.keyPc != null ? o.keyPc : 0;
    const keyOctave = o.keyOctave != null ? o.keyOctave : 4;
    const R = parseLine(o.right || '', { keyPc, keyOctave });
    const L = parseLine(o.left || '', { keyPc, keyOctave });
    assignFingering(R.events, 'R');
    assignFingering(L.events, 'L');

    const endBeat = Math.max(R.endBeat, L.endBeat);
    const beatSet = new Set();
    R.events.forEach((e) => beatSet.add(e.beat));
    L.events.forEach((e) => beatSet.add(e.beat));
    const beats = Array.from(beatSet).sort((a, b) => a - b);
    const steps = beats.map((b, i) => {
      const nextBeat = i + 1 < beats.length ? beats[i + 1] : endBeat;
      const items = [];
      R.events.filter((e) => e.beat === b).forEach((e) => items.push({ hand: 'R', event: e }));
      L.events.filter((e) => e.beat === b).forEach((e) => items.push({ hand: 'L', event: e }));
      return { beat: b, dur: Math.max(0.25, nextBeat - b), items };
    });
    return { right: R, left: L, steps, endBeat, keyPc, keyOctave };
  }

  return {
    analyze, parseLine, assignFingering, weights: W,
    midiToName, midiToFreq, isWhite, diatonicPos,
    whiteIndexOf: (m) => WHITE_POS[Math.max(0, Math.min(127, m))],
    WHITE_MIDIS, NOTE_NAMES,
  };
});
