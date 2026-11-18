const HP_ACTIONS = ['damage', 'heal', 'temp', 'set'];
const MAX_HIT_POINTS = 9999;

function applyHitPointAction({ current, max, temp }, action, amount) {
  const cap = max > 0 ? max : MAX_HIT_POINTS;
  if (action === 'damage') {
    const absorbed = Math.min(temp, amount);
    return { current: Math.max(0, current - (amount - absorbed)), temp: temp - absorbed };
  }
  if (action === 'heal') {
    return { current: Math.min(cap, Math.max(0, current) + amount), temp };
  }
  if (action === 'temp') {
    return { current, temp: amount };
  }
  if (action === 'set') {
    return { current: Math.min(cap, amount), temp };
  }
  throw new Error(`Unknown hit point action "${action}". Use ${HP_ACTIONS.join(', ')}.`);
}

module.exports = { HP_ACTIONS, MAX_HIT_POINTS, applyHitPointAction };
