// A local, bounded reference for the supplied quota fixtures. This is not a
// Rholang runtime or a general-purpose compiler.
const dot = (weights, resources, values) =>
  resources.reduce((sum, name, i) => sum + (weights[name] ?? 0) * values[i], 0);
const holds = (condition, resources, values) => {
  const value = dot(condition.weights, resources, values);
  switch (condition.op) {
    case 'eq': return value === condition.rhs;
    case 'le': return value <= condition.rhs;
    case 'ge': return value >= condition.rhs;
    default: throw new RangeError('Unsupported predicate');
  }
};
const all = (conditions, resources, values) =>
  conditions.every(condition => holds(condition, resources, values));

export function initial(fixture) {
  return { values: [...fixture.symbolic.initial], version: 0 };
}
export function step(fixture, state, role, operation, expected) {
  const { resources, capacities, max_version: maxVersion } = fixture.symbolic;
  const { spec } = fixture;
  const { values, version } = state;
  const bounded = point => point.length === capacities.length &&
    point.every((value, i) => Number.isSafeInteger(value) && value >= 0 && value <= capacities[i]);
  if (!bounded(values) || !Number.isSafeInteger(version) || version < 0 || version > maxVersion ||
    !all(spec.invariants, resources, values) || !spec.roles.includes(role)) {
    throw new RangeError('Unsupported state or role');
  }
  const reply = (status, point = values, revision = version) => ({
    status, values: [...point], version: revision
  });
  if (operation === 'inspect') return reply('STATE');
  if (!Number.isSafeInteger(expected) || expected !== version) return reply('STALE');
  if (version === maxVersion) return reply('EXHAUSTED');
  let action = spec.actions.find(a => a.name === operation);
  let count = 1;
  const goal = spec.goals.find(g => g.name === operation);
  if (goal) {
    if (goal.role !== role || goal.actions.length !== 1) return reply('DENIED');
    action = spec.actions.find(a => a.name === goal.actions[0]);
    if (!action) return reply('DENIED');
    const delta = resources.map(name => action.delta[name] ?? 0);
    const pivot = goal.predicates.find(p => p.op === 'eq' &&
      Math.abs(dot(p.weights, resources, delta)) === 1);
    if (!pivot) return reply('DENIED');
    count = (pivot.rhs - dot(pivot.weights, resources, values)) /
      dot(pivot.weights, resources, delta);
    if (!Number.isSafeInteger(count) || count < 1) return reply('DENIED');
  }
  if (!action || !action.roles.includes(role)) return reply('DENIED');
  const shift = n => values.map((value, i) => value + (action.delta[resources[i]] ?? 0) * n);
  const target = shift(count);
  if (!bounded(target) || !all(action.guards, resources, values) ||
      !all(action.guards, resources, shift(count - 1)) ||
      (goal && !all(goal.predicates, resources, target))) return reply('DENIED');
  // Fail closed if an unexpected fixture would contradict its invariant.
  if (!all(spec.invariants, resources, target)) throw new RangeError('Fixture invariant violation');
  return reply('OK', target, version + 1);
}
