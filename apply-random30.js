// Run inside the project folder:  node apply-random30.js
// Makes each team get a random subset of the question bank (see Dashboard: "Questions per team").
const fs = require('fs');
function patch(file, find, repl, done) {
  if (!fs.existsSync(file)) { console.log('MISSING FILE   ' + file); process.exitCode = 1; return; }
  const s = fs.readFileSync(file, 'utf8');
  if (s.includes(done)) { console.log('already done   ' + file); return; }
  if (!s.includes(find)) { console.log('NOT FOUND      ' + file + '  (send me this file)'); process.exitCode = 1; return; }
  fs.writeFileSync(file, s.replace(find, repl));
  console.log('patched        ' + file);
}
patch('app/api/team/start/route.js',
  'const order = shuffle(qs).map((q) => {',
  'const take = s.questions_per_team > 0 ? Math.min(s.questions_per_team, qs.length) : qs.length;\n  const order = shuffle(qs).slice(0, take).map((q) => {',
  'slice(0, take)');
patch('app/api/team/state/route.js',
  'duration: s.duration_seconds, total: c[0].n });',
  'duration: s.duration_seconds, total: s.questions_per_team > 0 ? Math.min(s.questions_per_team, c[0].n) : c[0].n });',
  'Math.min(s.questions_per_team, c[0].n)');
