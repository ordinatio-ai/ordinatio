import { describe, expect, it } from 'vitest';
import { check, column, datesIn, failureOf, freshScope, same } from './kit';

const passes = (work: () => void) => expect(work).not.toThrow();
const fails = (work: () => void) => expect(work).toThrow(/^storage behaviour: /);

describe('the comparisons the behaviour cases rely on', () => {
  it('same() accepts equal data whatever the key order, and equal instants', () => {
    passes(() => same({ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1 }, 'objects'));
    passes(() => same(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T01:00:00+01:00'), 'dates'));
    passes(() => same(null, null, 'nulls'));
  });

  it('same() rejects anything a storage could get wrong', () => {
    fails(() => same(new Date('2026-01-01T00:00:00Z'), '2026-01-01T00:00:00.000Z', 'a date is not its text'));
    fails(() => same(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00.001Z'), 'a millisecond apart'));
    fails(() => same([1, 2], [2, 1], 'list order matters'));
    fails(() => same({ a: null }, {}, 'null is not missing'));
    fails(() => same(1, '1', 'a number is not text'));
    fails(() => same(null, undefined, 'null is not undefined'));
    fails(() => same({ a: 1, b: 2 }, { a: 1 }, 'an extra key'));
  });

  it('check() throws only on a false condition, with the message', () => {
    passes(() => check(1, 'truthy'));
    expect(() => check(0, 'the reason')).toThrow('storage behaviour: the reason');
  });

  it('failureOf() returns what was thrown, and fails when nothing was or when it is not an error object', async () => {
    const error = Object.assign(new Error('nope'), { code: 'P2002' });
    await expect(failureOf(() => Promise.reject(error), 'x')).resolves.toBe(error);
    await expect(failureOf(() => Promise.resolve('fine'), 'a write that should fail')).rejects.toThrow('a write that should fail: expected a failure');
    await expect(failureOf(() => Promise.reject('just text'), 'x')).rejects.toThrow(/not an error object/);
  });

  it('datesIn() accepts only real dates in the named columns', () => {
    const row = { createdAt: new Date(0), updatedAt: '1970-01-01T00:00:00.000Z', other: 'text' };
    passes(() => datesIn(row, ['createdAt'], 'row'));
    fails(() => datesIn(row, ['createdAt', 'updatedAt'], 'row'));
    fails(() => datesIn(row, ['missing'], 'row'));
    fails(() => datesIn(null, ['createdAt'], 'row'));
  });

  it('freshScope() never repeats, and column() reads one column', () => {
    expect(new Set(Array.from({ length: 200 }, freshScope)).size).toBe(200);
    expect(column([{ a: 1, b: 2 }, { a: 3 }], 'a')).toEqual([1, 3]);
  });
});
