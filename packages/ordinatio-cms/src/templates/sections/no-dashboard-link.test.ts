// Section templates render into anonymous public pages, so none of them may
// hardcode a link to the auth-gated /dashboard. The scan reads each section
// file's string and template literals with the TypeScript parser, so comments
// and prose are never mistaken for code. It folds constant `+` chains and
// all-constant template literals; a link built from a runtime value cannot be
// seen. Allow an exception with `no-dashboard-link: ok — <reason>` on the same
// line or the line above.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ANNOTATION = 'no-dashboard-link: ok';

// `/dashboard` must end a path segment, so `/dashboardish` is not a match.
const DASHBOARD_BOUNDARY = /\/dashboard(?:[^A-Za-z0-9_-]|$)/;

function resolveConstant(exprIn: ts.Expression): string | undefined {
  const expr = ts.isParenthesizedExpression(exprIn) ? exprIn.expression : exprIn;
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text;
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = resolveConstant(expr.left);
    const right = resolveConstant(expr.right);
    if (left !== undefined && right !== undefined) return left + right;
  }
  if (ts.isTemplateExpression(expr)) {
    let result = expr.head.text;
    for (const span of expr.templateSpans) {
      const value = resolveConstant(span.expression);
      if (value === undefined) return undefined;
      result += value + span.literal.text;
    }
    return result;
  }
  return undefined;
}

interface Piece {
  text: string;
  node: ts.Node;
}

function collectPieces(sf: ts.SourceFile): Piece[] {
  const out: Piece[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      out.push({ text: n.text, node: n });
    } else if (ts.isTemplateExpression(n)) {
      out.push({ text: n.head.text, node: n.head });
      for (const span of n.templateSpans) out.push({ text: span.literal.text, node: span.literal });
      const folded = resolveConstant(n);
      if (folded !== undefined) out.push({ text: folded, node: n });
    } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const parentIsPlus =
        n.parent && ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind === ts.SyntaxKind.PlusToken;
      const folded = parentIsPlus ? undefined : resolveConstant(n);
      if (folded !== undefined) out.push({ text: folded, node: n });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

function hasAnnotation(lines: string[], line1Based: number): boolean {
  const start = line1Based > 1 ? line1Based - 1 : 1;
  for (let l = start; l <= line1Based; l++) {
    if (lines[l - 1]?.includes(ANNOTATION)) return true;
  }
  return false;
}

/** Returns "line N" for every /dashboard link in the source that is not annotated. */
export function findDashboardLinks(source: string): string[] {
  const sf = ts.createSourceFile('section.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const lines = source.split('\n');
  const found: string[] = [];
  for (const piece of collectPieces(sf)) {
    if (!DASHBOARD_BOUNDARY.test(piece.text)) continue;
    const line = sf.getLineAndCharacterOfPosition(piece.node.getStart()).line + 1;
    if (!hasAnnotation(lines, line)) found.push(`line ${line}`);
  }
  return found;
}

describe('no section hardcodes a /dashboard link', () => {
  it('every section file is clean', () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    // A scan that reads nothing would pass vacuously.
    expect(files.length).toBeGreaterThan(20);
    const offences = files.flatMap((f) =>
      findDashboardLinks(readFileSync(join(dir, f), 'utf8')).map((where) => `${f}: ${where}`),
    );
    expect(offences).toEqual([]);
  });

  describe('the scan', () => {
    it('catches a plain link', () => {
      expect(findDashboardLinks('const a = `<a href="/dashboard/website/pages">x</a>`;')).toEqual(['line 1']);
    });

    it('catches a link with a query string or an interpolation after it', () => {
      expect(findDashboardLinks('const a = "/dashboard?tab=billing";')).toHaveLength(1);
      expect(findDashboardLinks('const a = `/dashboard${suffix}`;')).toHaveLength(1);
    });

    it('catches a link built from constant parts', () => {
      expect(findDashboardLinks("const a = '/dash' + 'board';")).toHaveLength(1);
      expect(findDashboardLinks("const a = `/${'dash'}board/pages`;")).toHaveLength(1);
    });

    it('does not flag a word that only starts with /dashboard', () => {
      expect(findDashboardLinks('const a = "/dashboardish-other-thing";')).toEqual([]);
    });

    it('does not flag a dynamic template', () => {
      expect(findDashboardLinks('const a = `/${segment}board`;')).toEqual([]);
    });

    it('is not confused by // or /* inside a string', () => {
      expect(findDashboardLinks('const a = `<p>see docs//more</p><a href="/dashboard">x</a>`;')).toHaveLength(1);
      expect(findDashboardLinks('const a = "/* x */"; const b = `/dashboard/pages`;')).toHaveLength(1);
    });

    it('allows an annotated exception on the line or the line above, and no further', () => {
      expect(findDashboardLinks('const a = "/dashboard"; // no-dashboard-link: ok — public login page')).toEqual([]);
      expect(findDashboardLinks('// no-dashboard-link: ok — public login page\nconst a = "/dashboard";')).toEqual([]);
      expect(findDashboardLinks('// no-dashboard-link: ok — x\n\nconst a = "/dashboard";')).toHaveLength(1);
    });
  });
});
