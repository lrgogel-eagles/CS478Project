const { applyHitPointAction } = require('../src/hit-points');

test('damage comes out of temporary hit points first', () => {
  expect(applyHitPointAction({ current: 20, max: 30, temp: 5 }, 'damage', 8)).toEqual({ current: 17, temp: 0 });
  expect(applyHitPointAction({ current: 20, max: 30, temp: 10 }, 'damage', 4)).toEqual({ current: 20, temp: 6 });
});

test('damage stops at zero', () => {
  expect(applyHitPointAction({ current: 3, max: 30, temp: 0 }, 'damage', 50)).toEqual({ current: 0, temp: 0 });
});

test('healing stops at max hit points', () => {
  expect(applyHitPointAction({ current: 25, max: 30, temp: 2 }, 'heal', 10)).toEqual({ current: 30, temp: 2 });
});

test('healing from below zero starts counting at zero', () => {
  expect(applyHitPointAction({ current: -4, max: 30, temp: 0 }, 'heal', 5)).toEqual({ current: 5, temp: 0 });
});

test('without a max, healing and setting are only capped by the 9999 limit', () => {
  expect(applyHitPointAction({ current: 9990, max: 0, temp: 0 }, 'heal', 50)).toEqual({ current: 9999, temp: 0 });
  expect(applyHitPointAction({ current: 1, max: 0, temp: 0 }, 'set', 40)).toEqual({ current: 40, temp: 0 });
});

test('temporary hit points replace the old amount instead of stacking', () => {
  expect(applyHitPointAction({ current: 10, max: 30, temp: 8 }, 'temp', 5)).toEqual({ current: 10, temp: 5 });
});

test('set is capped at max hit points', () => {
  expect(applyHitPointAction({ current: 10, max: 30, temp: 0 }, 'set', 45)).toEqual({ current: 30, temp: 0 });
});
