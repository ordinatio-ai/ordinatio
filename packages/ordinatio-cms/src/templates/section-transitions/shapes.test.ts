import { describe, expect, it } from 'vitest';
import { bump, drip, polygonPointCount, scallops, teeth, teethDown, toothLine } from './shapes';

const SHAPES = { bump, scallops, teeth, teethDown, drip };

describe('shaped edges', () => {
  it('counts the points of a polygon', () => {
    expect(polygonPointCount('polygon(0% 0%, 100% 0%, 50% 100%)')).toBe(3);
    expect(polygonPointCount('circle(50%)')).toBe(0);
  });

  it.each(Object.entries(SHAPES))('%s: the flat and the full outline have the same number of points, so the browser can move between them', (_name, shape) => {
    const flat = polygonPointCount(shape(0));
    expect(flat).toBeGreaterThan(10);
    expect(polygonPointCount(shape(1))).toBe(flat);
    expect(polygonPointCount(shape(0.37))).toBe(flat);
  });

  it.each(Object.entries(SHAPES))('%s: is a polygon of percentages only, with no number that failed to compute', (_name, shape) => {
    for (const height of [0, 0.5, 1]) {
      const value = shape(height);
      expect(value).toMatch(/^polygon\((-?\d+(\.\d+)?% -?\d+(\.\d+)?%(, )?)+\)$/);
      expect(value).not.toContain('NaN');
    }
  });

  it('a flat top edge lies along the top of the strip\'s bottom line, a flat bottom edge along its top line', () => {
    // Top-edge shapes are drawn upward from the strip's bottom (y = 100%): flat means every edge point is at 100%.
    for (const shape of [bump, scallops, teeth]) {
      const ys = shape(0).slice('polygon('.length, -1).split(', ').map(point => point.split(' ')[1]);
      expect(new Set(ys)).toEqual(new Set(['100.00%', '100%']));
    }
    // Bottom-edge shapes hang down from the strip's top (y = 0%).
    for (const shape of [teethDown, drip]) {
      const ys = shape(0).slice('polygon('.length, -1).split(', ').map(point => point.split(' ')[1]);
      expect(new Set(ys)).toEqual(new Set(['0.00%', '0%']));
    }
  });

  it('the full bump reaches the top of its strip in the middle, the full drip the bottom', () => {
    expect(bump(1)).toContain('50.0% 0.00%');
    expect(drip(1)).toContain('50.0% 100.00%');
  });

  it('the tooth line has 24 teeth of 16 points each, reaching from 0 to 1', () => {
    const line = toothLine();
    expect(line).toHaveLength(24 * 16 + 1);
    const reach = line.map(([, y]) => y);
    expect(Math.min(...reach)).toBeCloseTo(0, 5);
    expect(Math.max(...reach)).toBeCloseTo(1, 5);
  });
});
