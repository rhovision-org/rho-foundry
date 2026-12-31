import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const site = new URL('../site/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('asset-manifest.json', site)));
const asset = (prefix, suffix) => {
  const names = Object.keys(manifest.files).filter(n => n.startsWith(prefix + '.') && n.endsWith('.' + suffix));
  assert.equal(names.length, 1);
  const name = names[0], bytes = readFileSync(new URL(name, site));
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert.equal(digest, manifest.files[name].sha256);
  assert.equal(name, prefix + '.' + digest + '.' + suffix);
  return name;
};
const dataPath = asset('data', 'mjs'), modelPath = asset('model','mjs');
const appPath = asset('app','mjs'), stylePath = asset('style','css');
const quotaPath = asset('downloads/quota','json'), contractPath = asset('downloads/contract','rho');
const machinePath = asset('downloads/machine','json');
const { DATA } = await import(new URL(dataPath,site));
const { initial, step } = await import(new URL(modelPath,site));
const html = readFileSync(new URL('index.html',site),'utf8');
for (const name of [appPath,stylePath,quotaPath,contractPath,machinePath]) assert.ok(html.includes('./'+name));
const app = readFileSync(new URL(appPath,site),'utf8');
for (const name of [dataPath,modelPath,contractPath]) assert.ok(app.includes('./'+name));

const refs = JSON.parse(readFileSync(0, 'utf8'));
let comparisons = 0;
for (const [ref, key] of refs.map((r, i) => [r, i === 0 ? 'native' : 'small'])) {
  const fixture = DATA.fixtures[key];
  const m = ref.machine;
  assert.deepEqual(fixture.spec, ref.spec);
  const rules = new Map(m.rules.map(r => [JSON.stringify([r.role, r.state, r.operation]), r.target]));
  for (const [stateId, values] of m.states.entries()) {
    for (const role of m.roles) {
      for (const op of [...ref.spec.actions.map(a=>a.name), ...ref.spec.goals.map(g=>g.name), 'inspect', 'unknown']) {
        for (const [version, expected] of [[5,5],[5,4],[m.max_version,m.max_version],[5, true]]) {
          const target = rules.get(JSON.stringify([role,stateId,op]));
          const status = op === 'inspect' ? 'STATE' : expected !== version ? 'STALE' :
            version === m.max_version ? 'EXHAUSTED' : target === undefined ? 'DENIED' : 'OK';
          assert.deepEqual(step(fixture, {values,version}, role, op,expected), {
            status, values: status === 'OK' ? m.states[target] : values,
            version: status === 'OK' ? version + 1 : version
          });
          comparisons++;
        }
      }
    }
  }
}
const large = DATA.fixtures.large;
let state = initial(large);
const calls = [
 ['clerk','fill_quota',0,'DENIED',[1000000,0,0],0],
 ['manager','fill_quota',0,'OK',[750000,250000,0],1],
 ['manager','fill_quota',1,'DENIED',[750000,250000,0],1],
 ['clerk','reserve',1,'DENIED',[750000,250000,0],1],
 ['clerk','issue',0,'STALE',[750000,250000,0],1],
 ['clerk','issue',1,'OK',[750000,249999,1],2],
 ['manager','fill_quota',2,'OK',[749999,250000,1],3],
 ['clerk','inspect',0,'STATE',[749999,250000,1],3]
];
for (const [role,op,revision,status,values,version] of calls) {
  const actual = step(large,state,role,op,revision);
  assert.deepEqual(actual,{status,values,version});
  state = actual;
}
const hash = createHash('sha256').update(readFileSync(new URL(contractPath, site))).digest('hex');
assert.equal(hash, large.symbolic.source_sha256);
assert.equal(JSON.parse(readFileSync(new URL(machinePath,site))).source_sha256,hash);
console.log(`PASS ${comparisons} browser-reference comparisons, 8 million-seat steps, artifact hash`);
