// Bake a local runs file for the replay diorama (the same re-drive the `diorama` function does live), e.g. the offline demo.
//   node tools/bake_runs.mjs /path/to/Slideways runs.json replays/touge.json
// runs.json: { key: 'touge', title, measure: 'lap' | 'drift', runs: [{ name, car, value, ctrl (base64 recording), params (car_tunes), paint? }] }
// (the Slideways kernel must be built first: python3 -I tools/server/build_kernel.py in the game repo). Keep runs.json out of the repo.
import fs from 'node:fs'; import path from 'node:path';
const [SRC, IN, OUT] = process.argv.slice(2);
const job = JSON.parse(fs.readFileSync(IN, 'utf8')), drift = job.measure === 'drift';
const { dioramaOf } = await import(path.resolve(SRC, 'supabase/functions/_shared/check.js'));
const runs = [];
for (const R of job.runs) {
  const d = dioramaOf(R.ctrl.replace(/\s/g, ''), job.key, R.car, R.params, drift ? { drift: R.value } : { lapMs: R.value });
  console.log(R.name.padEnd(10), R.car.padEnd(6), d ? 'ok, ' + d.x.length + ' frames, ' + d.marks.length + ' mark strips' : 'LAP NOT FOUND');
  if (!d) { process.exitCode = 1; continue; }
  runs.push(Object.assign({ name: R.name, value: R.value, paint: R.paint }, d));
}
const out = { key: job.key, title: job.title, measure: drift ? 'drift' : 'lap', runs };
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote', OUT, Math.round(fs.statSync(OUT).size / 1024) + ' KB');
