const assert = require('assert');
const JF = require('./fingering.js');

function fingersOf(text, opts) {
  const r = JF.parseLine(text, opts || { keyPc: 0, keyOctave: 4 });
  JF.assignFingering(r.events, (opts && opts.hand) || 'R');
  return r.events.map((e) => e.notes.map((n) => n.finger).join('·'));
}
function lh(text, opts) {
  const o = Object.assign({}, opts, { hand: 'L' });
  return fingersOf(text, o);
}

let pass = 0;
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { console.log('FAIL ' + name + '\n  got  ' + g + '\n  want ' + w); process.exitCode = 1; }
  else pass++;
}

// 1. C 大调音阶 右手上行
eq('RH C scale up', fingersOf('1 2 3 4 5 6 7 1\''), ['1', '2', '3', '1', '2', '3', '4', '5']);
// 2. 左手上行
eq('LH C scale up', lh('1, 2, 3, 4, 5, 6, 7, 1'), ['5', '4', '3', '2', '1', '3', '2', '1']);
// 3. 右手下行
eq('RH C scale down', fingersOf('1\' 7 6 5 4 3 2 1'), ['5', '4', '3', '2', '1', '3', '2', '1']);
// 4. 左手下行
eq('LH C scale down', lh('1\' 7 6 5 4 3 2 1'), ['1', '2', '3', '1', '2', '3', '4', '5']);
// 5. D 大调右手上行
eq('RH D scale up', fingersOf('1 2 3 4 5 6 7 1\'', { keyPc: 2, keyOctave: 4 }), ['1', '2', '3', '1', '2', '3', '4', '5']);
// 6. F 大调右手上行（4 是 Bb）
eq('RH F scale up', fingersOf('1 2 3 4 5 6 7 1\'', { keyPc: 5, keyOctave: 4 }), ['1', '2', '3', '1', '2', '3', '4', '5']);

// 7. 解析：八度记号 / 升降 / 时值 / 和弦 / 休止
const p = JF.parseLine('1 2\' 3, #4 b6 (1 3 5) 0 - - | 7 -', { keyPc: 0, keyOctave: 4 });
eq('parse count', p.events.length, 8);
eq('midi 1', p.events[0].notes[0].midi, 60);
eq('midi 2\'', p.events[1].notes[0].midi, 74);
eq('midi 3,', p.events[2].notes[0].midi, 52);
eq('midi #4', p.events[3].notes[0].midi, 66);
eq('midi b6', p.events[4].notes[0].midi, 68);
eq('chord fingers', p.events[5].notes.map((n) => n.finger), [undefined, undefined, undefined]);
eq('durations', p.events.map((e) => e.dur), [1, 1, 1, 1, 1, 1, 3, 2]);
eq('beats', p.events.map((e) => e.beat), [0, 1, 2, 3, 4, 5, 6, 9]);
eq('errors', p.errors.length, 0);

// 8. 和弦指法 + 跨手合并
const a = JF.analyze({ right: '(1 3 5) - 1', left: '1, 5, 1' , keyPc: 0, keyOctave: 4 });
eq('chord RH fingers', a.right.events[0].notes.map((n) => n.finger), [1, 3, 5]);
eq('chord dur', a.right.events[0].dur, 2);
eq('steps', a.steps.length, 3);
eq('step0 items', a.steps[0].items.length, 2);
eq('step1 items', a.steps[1].items.length, 1);

// 9. 八分音值填充（模拟两只老虎片段）
eq('twinkle tail', fingersOf('5 6 5 4 3 1'), ['4', '5', '4', '3', '2', '1']);

console.log('passed ' + pass + (process.exitCode ? ' (with failures)' : ''));
