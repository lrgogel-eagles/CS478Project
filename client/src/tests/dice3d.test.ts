import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { facesFor, UP_VECTORS } from '../dice/faces';
import { restingQuaternion, TOWARD_CAMERA } from '../dice/render';

const FACE_VALUES: Record<string, number[]> = {
  D4: [1, 2, 3, 4],
  D6: [1, 2, 3, 4, 5, 6],
  D8: [1, 2, 3, 4, 5, 6, 7, 8],
  D10_Ones: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  D10_Percentile: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90],
  D12: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  D20: Array.from({ length: 20 }, (_, index) => index + 1),
};

describe('dice face map', () => {
  it.each(Object.entries(FACE_VALUES))('has one unit direction for every face of %s', (model, values) => {
    const map = UP_VECTORS[model];
    expect(Object.keys(map).map(Number).sort((a, b) => a - b)).toEqual(values);
    for (const value of values) expect(new THREE.Vector3(...map[value]).length()).toBeCloseTo(1, 3);
  });

  it.each(Object.entries(FACE_VALUES))('turns each face of %s toward the camera', (model, values) => {
    for (const value of values) {
      const face = new THREE.Vector3(...UP_VECTORS[model][value]).normalize().applyQuaternion(restingQuaternion({ model, value }));
      expect(face.dot(TOWARD_CAMERA)).toBeCloseTo(1, 4);
    }
  });
});

describe('facesFor', () => {
  it('uses the matching model for a normal die', () => {
    expect(facesFor(20, 17)).toEqual([{ model: 'D20', value: 17 }]);
    expect(facesFor(6, 3)).toEqual([{ model: 'D6', value: 3 }]);
  });

  it('shows a d10 roll of 10 as the 0 face', () => {
    expect(facesFor(10, 10)).toEqual([{ model: 'D10_Ones', value: 0 }]);
    expect(facesFor(10, 4)).toEqual([{ model: 'D10_Ones', value: 4 }]);
  });

  it.each([
    [100, 0, 0],
    [7, 0, 7],
    [10, 10, 0],
    [99, 90, 9],
  ])('splits a d100 roll of %i into the tens die %i and the ones die %i', (result, tens, ones) => {
    expect(facesFor(100, result)).toEqual([
      { model: 'D10_Percentile', value: tens },
      { model: 'D10_Ones', value: ones },
    ]);
  });

  it('skips dice it has no model for', () => {
    expect(facesFor(7, 3)).toEqual([]);
  });
});
