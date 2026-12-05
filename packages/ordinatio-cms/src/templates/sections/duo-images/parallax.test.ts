import { describe, it, expect } from 'vitest';
import type { DuoParallaxSpec } from './parallax';
import { DUO_PARALLAX } from './parallax';
import { generateDuoCSS } from './css';

function assertValid(spec: DuoParallaxSpec): void {
  expect([0, 1]).toContain(spec.imageIndex);
  expect(spec.amplitude).not.toBe(0);
}

describe('DuoParallaxSpec invariants', () => {
  it('the shipped spec is structurally valid', () => {
    assertValid(DUO_PARALLAX);
  });

  it('rejects amplitude of 0 (no animation)', () => {
    expect(() => assertValid({ ...DUO_PARALLAX, amplitude: 0 })).toThrow();
  });
});

describe('generateDuoCSS', () => {
  it('targets first-child when imageIndex is 0', () => {
    const css = generateDuoCSS({ imageIndex: 0, amplitude: 100 });
    expect(css).toContain('.ocms-duo__img:first-child');
    expect(css).not.toContain('.ocms-duo__img:last-child');
  });

  it('targets last-child when imageIndex is 1', () => {
    const css = generateDuoCSS({ imageIndex: 1, amplitude: 100 });
    expect(css).toContain('.ocms-duo__img:last-child');
    expect(css).not.toMatch(/:first-child(?! .)/);
  });

  it('amplitude appears in the keyframe endpoint', () => {
    const css = generateDuoCSS({ imageIndex: 0, amplitude: 250 });
    expect(css).toContain('translateY(250px)');
  });

  it('always includes @supports fallback', () => {
    const css = generateDuoCSS(DUO_PARALLAX);
    expect(css).toContain('@supports not (animation-timeline: view())');
  });
});
