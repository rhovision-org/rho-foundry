import { DATA } from './data.86c7e28fa9119d8fc4548245264c07fb87284fc9563ef07d13ddaefc2bdc2c65.mjs';
import { initial, step } from './model.b749a333b93e9a730a0f860c2e2091ebc5c2cda2b06ebd9fe406f8d70ba97931.mjs';

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-US');
const fmt = value => number.format(value);
let fixture = DATA.fixtures.large;
let state = initial(fixture);
let history = [];

const descriptions = {
  OK: 'Accepted. Counters updated and the revision advanced once.',
  DENIED: 'Refused. The role, guard, goal or capacity does not allow this operation; state is unchanged.',
  STALE: 'Refused. Expected revision does not match the current revision; state is unchanged.',
  EXHAUSTED: 'Refused. Revision limit reached; state is unchanged.',
  STATE: 'Inspection only. State and revision are unchanged.'
};
function badge(status) {
  const item = document.createElement('span');
  item.className = 'status ' + status.toLowerCase();
  item.textContent = status;
  return item;
}
function render(result = null, message = '') {
  const { capacities, resources } = fixture.symbolic;
  const total = capacities[0];
  const limit = fixture.spec.invariants[1].rhs;
  $('total').textContent = fmt(total);
  $('total-check').textContent = fmt(total);
  $('revision').textContent = fmt(state.version);
  $('quota-limit').textContent = fmt(limit);
  for (const [i, name] of resources.entries()) {
    $(name + '-count').textContent = fmt(state.values[i]);
    $(name + '-segment').style.flexBasis = (state.values[i] / total * 100) + '%';
  }
  $('capacity-track').setAttribute('aria-label', resources.map((n,i)=>n + ' ' + fmt(state.values[i])).join(', '));
  const percent = 100 * state.values[resources.indexOf('held')] / limit;
  $('quota-meter').style.width = percent + '%';
  $('quota-used').textContent = Math.round(percent) + '%';
  const explanation = document.createElement('span');
  explanation.textContent = message || (result ? descriptions[result.status] : 'Initial allocation. Ready for a local reference call.');
  $('result').replaceChildren(badge(result?.status || 'STATE'), explanation);
  $('history').replaceChildren(...history.slice(0,12).map(item => {
    const li = document.createElement('li');
    const operation = document.createElement('span');
    operation.textContent = item.role + ' / ' + item.operation + ' @ ' + item.expected;
    const revision = document.createElement('span');
    revision.textContent = 'revision ' + item.version;
    li.append(badge(item.status),operation,revision);
    return li;
  }));
  if (!history.length) {
    const li = document.createElement('li');
    li.className = 'empty-history';
    li.textContent = 'No requests yet.';
    $('history').append(li);
  }
}
function reset() {
  fixture = DATA.fixtures[$('fixture').value];
  state = initial(fixture);
  history = [];
  $('expected').value = 0;
  render();
}
function submit(role, operation, expected, note = '') {
  const result = step(fixture,state,role,operation,expected);
  state = result;
  history.unshift({role,operation,expected,status:result.status,version:result.version});
  render(result,note);
  return result;
}
$('fixture').addEventListener('change',reset);
$('reset').addEventListener('click',reset);
$('use-current').addEventListener('click',()=> { $('expected').value = state.version; });
$('submit').addEventListener('click',()=>{
  const input = $('expected');
  if (!input.reportValidity()) return;
  submit($('role').value,$('operation').value,Number(input.value));
});
for (const button of document.querySelectorAll('[data-preset]')) {
  button.addEventListener('click',()=>{
    reset();
    const preset = button.dataset.preset;
    $('role').value = preset === 'deny' ? 'clerk' : 'manager';
    $('operation').value = 'fill_quota';
    if (preset === 'race') {
      const revision = state.version;
      submit('manager','fill_quota',revision);
      submit('manager','fill_quota',revision,'Two requests share revision 0 in this reference replay. One was accepted; the second is stale.');
    } else submit($('role').value,'fill_quota',0);
  });
}
const small = DATA.fixtures.small;
const cells = Array.from({length:small.enumerated.states},()=>document.createElement('i'));
$('state-grid').replaceChildren(...cells);
$('state-grid').setAttribute('aria-label',cells.length + ' cells: one per reachable state of the 32-seat fixture');
$('enum-bytes').textContent = fmt(small.enumerated.bytes);
$('symbolic-bytes').textContent = fmt(small.symbolicBytes);
$('reduction').textContent = (small.enumerated.bytes/small.symbolicBytes).toFixed(1) + '× smaller';
$('large-bytes').textContent = fmt(DATA.fixtures.large.symbolicBytes) + ' bytes';
const hash = DATA.fixtures.large.symbolic.source_sha256;
$('source-hash').textContent = hash;
$('verify-hash').addEventListener('click',async()=>{
  $('hash-result').textContent = 'Reading the static source artifact…';
  try {
    if (!globalThis.crypto?.subtle) throw new Error('A secure browser context is required for SHA-256.');
    const response = await fetch('./downloads/contract.6e6eec43f570b5a9eb6162f0cacc9b4f5737c31e757956f9ce95a93de421297a.rho',{cache:'no-store'});
    if (!response.ok) throw new Error('The static source could not be fetched.');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()));
    const actual = Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    $('hash-result').textContent = actual === hash ? 'MATCH — downloaded source bytes match the manifest. This checks artifact identity, not runtime correctness.' : 'MISMATCH — do not rely on this artifact as the recorded source.';
  } catch(error) {
    $('hash-result').textContent = 'Unable to check: ' + error.message;
  }
});
reset();
