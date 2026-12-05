// The master page: the locked showcase every section variation is forked
// from. It is a reference, not a real page, so editing it and saving it as
// a template are both refused. Pure data, safe to import in a browser.

export const MASTER_VIEW_ROUTE = '/_guide';

export const MASTER_LOCKED_MESSAGE = 'The master is locked — create a variation instead';

/**
 * True for the master page itself and for any page explicitly locked the
 * same way. Either signal alone locks, so a master whose lock column was
 * never set is still protected. Callers must apply this without any feature
 * switch around it: a switch that is off would otherwise unlock the master.
 */
export function isMasterView(view: { route?: string | null; isLocked?: boolean | null } | null | undefined): boolean {
  return !!view && (view.route === MASTER_VIEW_ROUTE || view.isLocked === true);
}
