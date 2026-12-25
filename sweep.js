const J = require('./fingering.js');
function f(txt, pc, hand, oct) {
  const r = J.parseLine(txt, { keyPc: pc || 0, keyOctave: oct || 4 });
  J.assignFingering(r.events, hand || 'R');
  return r.events.map((e) => e.notes.map((n) => n.finger).join('')).join('');
}
const cases = [
  ['RH C 1oct up', '1 2 3 4 5 6 7 1\'', 0, 'R', '12312345'],
  ['RH C 2oct up', '1 2 3 4 5 6 7 1\' 2\' 3\' 4\' 5\' 6\' 7\' 1\'\'', 0, 'R', '123123451231234'],
  ['RH C 1oct dn', '1\' 7 6 5 4 3 2 1', 0, 'R', '54321321'],
  ['RH C 2oct dn', '1\'\' 7\' 6\' 5\' 4\' 3\' 2\' 1\' 7 6 5 4 3 2 1', 0, 'R', '5432154321321'],
  ['LH C 1oct up', '1, 2, 3, 4, 5, 6, 7, 1', 0, 'L', '54321321'],
  ['LH C 1oct dn', '1\' 7 6 5 4 3 2 1', 0, 'L', '12312345'],
  ['RH D 1oct up', '1 2 3 4 5 6 7 1\'', 2, 'R', '12312345'],
  ['RH F 1oct up', '1 2 3 4 5 6 7 1\'', 5, 'R', '12312345'],
  ['RH G 1oct up', '1 2 3 4 5 6 7 1\'', 7, 'R', '12312345'],
  ['RH Bb 1oct up', '1 2 3 4 5 6 7 1\'', 10, 'R', '12312345'],
  ['LH F 1oct up', '1, 2, 3, 4, 5, 6, 7, 1', 5, 'L', '54321321'],
];
const weights = [
  { PRIOR: 0.03, CROSS: 0.3, LIFT: 1.5 },
  { PRIOR: 0.05, CROSS: 0.3, LIFT: 1.5 },
  { PRIOR: 0.03, CROSS: 0.9, LIFT: 1.5 },
  { PRIOR: 0.05, CROSS: 0.9, LIFT: 2.0 },
];
for (const w of weights) {
  Object.assign(J.weights, w);
  console.log('---', JSON.stringify(w));
  for (const c of cases) {
    const got = f(c[1], c[2], c[3]);
    console.log((got === c[4] ? 'ok   ' : 'DIFF ') + c[0] + ': ' + got + (got === c[4] ? '' : '   (want ' + c[4] + ')'));
  }
  console.log('twinkle:', f('1 1 5 5 6 6 5 - 4 4 3 3 2 2 1 -', 0, 'R'));
  console.log('ode    :', f('3 3 4 5 5 4 3 2 1 1 2 3 3 2 2 -', 0, 'R'));
}
