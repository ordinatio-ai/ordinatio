import { describe, expect, it } from 'vitest';
import { MASTER_LOCKED_MESSAGE, MASTER_VIEW_ROUTE, isMasterView } from './master-view';
import * as clientSafe from './client';
import * as root from '../index';

describe('isMasterView', () => {
  it('recognises the master by its route or by an explicit lock, either alone', () => {
    expect(isMasterView({ route: MASTER_VIEW_ROUTE, isLocked: false })).toBe(true);
    expect(isMasterView({ route: '/about', isLocked: true })).toBe(true);
    expect(isMasterView({ route: MASTER_VIEW_ROUTE })).toBe(true);
    expect(isMasterView({ isLocked: true })).toBe(true);
  });

  it('treats an ordinary page, a missing page and empty fields as not the master', () => {
    expect(isMasterView({ route: '/about', isLocked: false })).toBe(false);
    expect(isMasterView({ route: '/_guide/child', isLocked: null })).toBe(false);
    expect(isMasterView({})).toBe(false);
    expect(isMasterView(null)).toBe(false);
    expect(isMasterView(undefined)).toBe(false);
  });

  it('is the same function from the package root and from the browser-safe entry', () => {
    expect(clientSafe.isMasterView).toBe(isMasterView);
    expect(root.isMasterView).toBe(isMasterView);
    expect(clientSafe.MASTER_VIEW_ROUTE).toBe('/_guide');
    expect(root.MASTER_LOCKED_MESSAGE).toBe(MASTER_LOCKED_MESSAGE);
  });
});
