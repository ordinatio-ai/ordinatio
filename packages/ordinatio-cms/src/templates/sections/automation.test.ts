// ===========================================
// AUTOMATION CHECKS — sections tree
// ===========================================
// Three invariants for the sections tree. Each runs as a test so
// a violation fails `pnpm test` and CI, not just "sometime later
// when someone remembers to look."
//
//   1. No defer markers in source code (TODO, FIXME, DEFER, "for now",
//      "Phase N:" etc. — the signatures of problems kicked to a future
//      session). Comments like "Phase 3 (later): ..." DO fail here;
//      that's the point.
//   2. Every @keyframes declared inside sections/ is actually used by
//      an `animation:` shorthand somewhere in the same tree.
//   3. Every named export from sections/**/* (excluding *.test.ts) is
//      imported from at least one other file. Catches dead specs,
//      orphaned generators, etc.
//
// These are cheap — they read the filesystem synchronously once. No
// new dependencies; pure Node.
// ===========================================

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';

const SECTIONS_ROOT = join(__dirname);
// Package src/ root — walks include dep check beyond sections/
// (types.ts exports like getSection are consumed by src/index.ts).
const PKG_SRC_ROOT = join(__dirname, '..', '..');

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const s = statSync(full);
    if (s.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

const SECTION_FILES = walk(SECTIONS_ROOT).filter((f) => f.endsWith('.ts'));
const SECTION_SOURCE = SECTION_FILES.filter((f) => !f.endsWith('.test.ts'));
const PKG_FILES = walk(PKG_SRC_ROOT).filter((f) => f.endsWith('.ts'));

// ---------------------------------------------------------------
// Check 1: no defer markers
// ---------------------------------------------------------------

// Unambiguous defer signals. "Phase N:" alone is excluded because it
// legitimately appears in animation keyframes comments (Phase 1: slow
// browse, Phase 2: fast zip). Only parenthetical "(later)" and the
// word "deferred" are clear deferral talk.
const DEFER_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bTODO\b/, label: 'TODO' },
  { re: /\bFIXME\b/, label: 'FIXME' },
  { re: /\bXXX\b/, label: 'XXX' },
  { re: /\bHACK\b/, label: 'HACK' },
  { re: /\bDEFER\b/i, label: 'DEFER' },
  { re: /\bfor now\b/i, label: '"for now"' },
  { re: /\btemporar(ily|y)\b/i, label: '"temporarily/temporary"' },
  { re: /\(later\)/i, label: '"(later)"' },
  { re: /\bdeferred\b/i, label: '"deferred"' },
  { re: /\blater session\b/i, label: '"later session"' },
  { re: /\bnext session\b/i, label: '"next session"' },
  // Rationalization markers — "we simplified X of the source
  // design and here's why it's OK to drop it." The narrow regexes
  // catch the rationalization pattern, not legitimate description
  // (e.g. "simplified grid" is fine; "we simplify X to Y" is not).
  // Added after the awards-marquee incident where
  //   "we simplify to a static logo grid with the same header"
  // shipped without doing forensic work on the marquee.
  { re: /\bwe simplif(y|ied)\b/i, label: '"we simplify(ied)"' },
  { re: /\bsimplified from\b/i, label: '"simplified from"' },
  { re: /\bwe dropp?ed\b/i, label: '"we dropped"' },
  // Narrowed from a bare /\bomitted\b/i (WorldClass Architecture finding,
  // same class as the awards-marquee incident above — a false positive
  // was fixed by rewording the ONE call site it happened to catch
  // instead of fixing the pattern, per this file's own Rule 23a
  // precedent). Bare "omitted" over-triggers on ordinary factual prose
  // ("image1 omitted" = the caller didn't supply it, a normal runtime
  // state, not deferred work) — "for now"/"temporarily"/"deferred"
  // above already catch genuine temporary omissions. This pattern now
  // requires the actual deliberate-deferral phrasing ("intentionally/
  // deliberately omitted") rather than the bare word.
  { re: /\b(?:deliberately|intentionally)\s+omitted\b/i, label: '"deliberately/intentionally omitted"' },
  { re: /\bskip(ped|ping)?\s+(the|this)\b/i, label: '"skipped the/this"' },
];

describe('automation: no defer markers in source', () => {
  const violations: string[] = [];

  for (const file of SECTION_SOURCE) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const p of DEFER_PATTERNS) {
        if (p.re.test(line)) {
          const rel = file.replace(SECTIONS_ROOT, 'sections');
          violations.push(`${rel}:${i + 1}  [${p.label}]  ${line.trim().slice(0, 100)}`);
        }
      }
    });
  }

  it('no deferral markers in source files (fix problems; do not kick them to a future Claude)', () => {
    if (violations.length > 0) {
      throw new Error(
        `Found ${violations.length} defer marker(s) — resolve or remove:\n\n${violations.join('\n')}`,
      );
    }
    expect(violations).toEqual([]);
  });
});

// ---------------------------------------------------------------
// Check 2: every declared @keyframes is used
// ---------------------------------------------------------------

describe('automation: no orphaned @keyframes in sections CSS', () => {
  const declared = new Map<string, string[]>(); // name → files where declared
  const used = new Set<string>();

  // Declarations: only look in non-test source. Test files discuss
  // keyframes in error messages / fixtures; those aren't real decls.
  for (const file of SECTION_SOURCE) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)\b/g)) {
      const name = m[1];
      const list = declared.get(name) ?? [];
      list.push(file);
      declared.set(name, list);
    }
  }

  // Usages: check everywhere including test files (tests that verify
  // generators exercise the animation names, which counts as usage).
  for (const file of SECTION_FILES) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/animation(?:-name)?\s*:\s*([^;]*)/g)) {
      const body = m[1];
      for (const n of body.split(/[\s,]+/)) {
        const trimmed = n.replace(/["';]/g, '').trim();
        if (/^[a-zA-Z0-9_-]+$/.test(trimmed) && trimmed !== 'none' && trimmed !== 'both' && trimmed !== 'linear' && trimmed !== 'ease' && trimmed !== 'ease-in' && trimmed !== 'ease-out' && trimmed !== 'ease-in-out') {
          used.add(trimmed);
        }
      }
    }
    for (const m of text.matchAll(/animation:\s*([a-zA-Z][a-zA-Z0-9_-]*)\s/g)) {
      used.add(m[1]);
    }
    // Dynamically-composed animation shorthand: some sections build a
    // per-instance `animation:` value from an array of
    // `nameAnims.push('keyframe-name linear both')` calls (joined at
    // render time), rather than a static template-string shorthand. The
    // "animation:" prefix isn't statically adjacent to the name in that
    // case, so it needs its own pattern here.
    for (const m of text.matchAll(/\.push\(['"]([a-zA-Z][a-zA-Z0-9_-]*)\s+(?:linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|cubic-bezier\([^)]*\))\s+(?:both|none|forwards|backwards)['"]\)/g)) {
      used.add(m[1]);
    }
  }

  const orphans = [...declared.entries()]
    .filter(([name]) => !used.has(name))
    .map(([name, files]) => `  @keyframes ${name}  (declared in ${files.map((f) => f.replace(SECTIONS_ROOT, 'sections')).join(', ')})`);

  it('no @keyframes declared without a corresponding animation reference', () => {
    if (orphans.length > 0) {
      throw new Error(`Orphaned keyframes (delete or wire up):\n${orphans.join('\n')}`);
    }
    expect(orphans).toEqual([]);
  });
});

// ---------------------------------------------------------------
// Check 3: every named export is imported somewhere
// ---------------------------------------------------------------

describe('automation: no unreferenced exports in sections', () => {
  // Extract every `export const/function/type/interface NAME` from
  // non-test section source files.
  const declared: Array<{ name: string; file: string; line: number }> = [];
  for (const file of SECTION_SOURCE) {
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const m = line.match(/^export\s+(?:const|function|type|interface|class)\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (m) declared.push({ name: m[1], file, line: i + 1 });
    });
  }

  // Check for references across the ENTIRE package src/, not just
  // sections/. Public-API exports (e.g. `getSection`) are consumed by
  // src/index.ts and external users.
  const unused: string[] = [];
  for (const d of declared) {
    const namePattern = new RegExp(`\\b${d.name}\\b`);
    let seenElsewhere = false;
    for (const other of PKG_FILES) {
      if (other === d.file) continue;
      const otherText = readFileSync(other, 'utf8');
      if (namePattern.test(otherText)) {
        seenElsewhere = true;
        break;
      }
    }
    if (!seenElsewhere) {
      unused.push(`  export ${d.name}  (${d.file.replace(SECTIONS_ROOT, 'sections')}:${d.line})`);
    }
  }

  it('every export is imported by at least one other file in sections/', () => {
    if (unused.length > 0) {
      throw new Error(
        `Unreferenced exports (remove or import somewhere):\n${unused.join('\n')}`,
      );
    }
    expect(unused).toEqual([]);
  });
});

// ---------------------------------------------------------------
// Check 4: no unbalanced /* */ comments inside a registered CSS
// template literal
// ---------------------------------------------------------------
// A REAL live bug, found 2026-09-30: a CSS-embedded doc comment's prose
// used a wildcard-suffix notation like ".ocms-notes-chips*/.ocms-..."
// (an asterisk immediately followed by a slash) — which IS a valid CSS
// comment terminator, so it closed the comment early, right in the
// middle of a sentence. Everything after that point, including a real
// rule (".ocms-article-blog-shell { padding: 120px 0; ... }"), got
// silently swallowed by the browser's CSS parser as garbled leftover
// comment/recovery text — no build error, no test failure (string-only
// section tests can't see this; they check the generated HTML string,
// which still contained the CSS text verbatim), just a rule that
// silently never applied in a real browser. Found only by comparing a
// live page's getComputedStyle() against the source. This check makes
// that class of bug impossible to ship again: every `/*` in a
// registered CSS template literal must pair with exactly one `*/`, in
// order, with nothing left unmatched.
//
// REBUILT on the real TypeScript compiler API (2026-10-13), after a
// hand-rolled text/regex version went through 3 WorldClass remediation
// rounds and kept finding NEW ways to be fooled by ordinary English
// prose — a naming-convention-keyed literal detector that missed real,
// live CSS (`return \`...\`` in product-grid/css.ts and 4 siblings,
// never a `const`-bound "CSS"-named variable), then a hand-rolled
// backtick/quote scanner that got desynced by a plain apostrophe in
// comment prose ("it\'s"/"Joe\'s"), silently masking a REAL unbalanced
// comment for the rest of the literal — the exact "it looks like a
// problem" moment this repo's own CMS preset-write-gate saga already
// lived through once (`apps/web/scripts/lib/cms-preset-ast.ts`'s own
// header: "text/regex matching cannot reliably tell 'this looks like a
// comment/string' apart from 'this really is one' — a genuine
// non-convergence signal... rebuild as a real TypeScript AST checker").
// Same decision, same fix, applied here: `ts.createSourceFile` gives
// REAL template-literal boundaries (cooked text, escapes already
// resolved, nested backticks inside `${...}` correctly parsed as their
// own separate nodes) with zero hand-rolled lexing — comments, strings,
// regex literals, and template literals in the HOST TypeScript file can
// never be confused with each other again, because a real parser,
// unlike a regex, actually knows the difference.
//
// What a real TS parse does NOT solve: once a template literal's COOKED
// text is extracted, it's just an opaque string blob to TypeScript —
// whether THAT content (real CSS, with its own `/*`/`*/` comment syntax
// and its own `"`/`'` string syntax) is internally well-formed is still
// this file's own job, via `scanChunkForUnbalancedComments` below. That
// scanner's own quote-tracking has the identical "ordinary apostrophe"
// failure mode a hand-rolled TS-level scanner would — fixed here with a
// CSS-semantics-correct rule: a CSS string literal can never contain an
// unescaped newline, so hitting one while "inside a quote" means that
// quote was never real (almost certainly prose, not CSS) — reset rather
// than let it silently swallow everything that follows.
//
// KNOWN, DISCLOSED, ACCEPTED-AS-DEBT RESIDUAL GAP (6 WorldClass rounds,
// 2026-10-13, Max's explicit "ship now, disclose" decision — see
// `.autocode/modules/cms/debt.md` CMS-165-1/CMS-165-2 and this diff's own
// gate artifact for the full round-by-round record). The quote-tracking
// below distinguishes a real CSS string from leaked English prose using
// two grammar-adjacency heuristics: what character precedes a candidate
// quote-OPEN (`QUOTE_START_PRECEDING_CHARS`) and what character follows
// a candidate quote-CLOSE (`QUOTE_END_REJECTS_CONTINUATION`). Both are
// real, independently mutation-verified, and each closes a genuine,
// previously-silent swallow. Neither closes the WHOLE class, because the
// underlying problem is NOT a CSS-parsing problem — it's a natural-
// language disambiguation problem no CSS grammar can solve: an
// apostrophe that opens after a CSS-plausible character and later
// "closes" on an apostrophe shape this file's own heuristics don't
// anticipate (confirmed exploitable: a plural possessive like "dogs'" or
// "users'", followed by whitespace rather than a letter) can still
// silently swallow real content between the two, with zero signal. This
// was independently reproduced against `css-tree` (a real, well-
// established, spec-compliant external CSS tokenizer) exhibiting the
// IDENTICAL defect — proof this isn't a "write a better tokenizer"
// problem. Every concrete repro found across all 6 rounds is codified as
// a permanent regression test below; what's disclosed here is the
// residual shape of English apostrophe usage no finite round of
// adjacency heuristics can fully enumerate in advance. The real backstop
// for anything this layer misses remains the same one this file's
// header already names for its OTHER checks: a human (or a future round)
// finding a new repro and adding it here, the same way every one of the
// 6 rounds so far did.

describe('automation: no unbalanced CSS comments in registered section CSS', () => {
interface CommentScanState {
  inComment: boolean;
  quote: '"' | "'" | null;
  // The last non-whitespace character seen OUTSIDE a comment/quote —
  // null means "nothing yet" (start of scan). Used to gate quote-start
  // detection; see QUOTE_START_PRECEDING_CHARS below for why.
  lastSignificantChar: string | null;
}

// A real CSS string value only ever legitimately starts immediately
// after one of these: a declaration colon (`content: "x"`), an open
// paren (`url("x")`), a comma in a list (`"a", "b"`), an attribute
// selector's bracket (`[href="x"]`), or a CLOSE paren immediately
// preceding a second concatenated value in `content` (`content:
// attr(data-x) "x"`). It never legitimately starts right after an
// ordinary letter — which is exactly the shape of an English
// contraction's apostrophe ("it's", "Joe's"). Gating quote-start on
// this closes the root cause of a WorldClass-found live bug, not just
// one symptom of it: a bare apostrophe/quote-tracker with no grammar
// awareness at all got fooled by ordinary prose in TWO different
// reproduced ways — `findUnbalancedComments("/* see ./*/path.ts and
// it's done here */\n.real {...}")` (apostrophe + newline before the
// real violation) and the harder same-line variant
// `findUnbalancedComments("/* see ./*/path.ts and it's done here */
// .real {...}")` (no newline at all before the real violation) — both
// silently returned `[]` instead of flagging the genuine stray "*/".
// This gate rejects "it\'s"/"Joe\'s" outright (preceded by a letter,
// never in this set) in BOTH cases, closing the general class rather
// than one specific layout of it.
//
// DELIBERATELY NARROWER than an earlier version of this set, which also
// included `~ | ^ $ *` on the theory that an attribute-selector matcher
// like `[href$="x"]`/`[href^="x"]`/`[href*="x"]`/`[href~="x"]`/
// `[href|="x"]` needed them. A WorldClass review (round 4) verified
// directly that this was wrong: in every one of those forms, the
// character IMMEDIATELY preceding the quote is always `=` (the operator
// char itself sits one position earlier, never adjacent to the quote) —
// confirmed by removing all 5 and re-testing every cited form with zero
// false positives. Worse, their presence reopened the exact same-line
// bypass this gate exists to close: a review round found
// `findUnbalancedComments('.a { color: red; } *\'s still fine but now a
// real violation */ .b {...}')` returned `[]`, because the bare `*`
// (present for no justified reason) let a prose apostrophe after it
// open a quote that then silently swallowed the real "*/". Removing the
// 5 unjustified characters closes this without weakening any real CSS
// coverage — see the dedicated regression test below.
const QUOTE_START_PRECEDING_CHARS = new Set([':', '(', ',', '[', '=', ')']);

// A real CSS string token is NEVER immediately followed by a bare letter,
// digit, or underscore with zero separator (`"a"s` is not valid CSS — a
// string is always followed by whitespace or a delimiter like `;`/`)`/
// `,`/`}`/another quote). An English contraction's apostrophe ALWAYS is
// (`it's`, `don't`, `y's` — the letter continuing the word is the very
// next character). This is the asymmetric counterpart to
// QUOTE_START_PRECEDING_CHARS: that gate checks what's CSS-plausible
// before a candidate quote-OPEN; this one checks what's CSS-plausible
// after a candidate quote-CLOSE. See scanChunkForUnbalancedComments's
// own header comment for the concrete repro (confirmed against a real
// external CSS tokenizer, not just our own scanner) this closes.
const QUOTE_END_REJECTS_CONTINUATION = /[a-zA-Z0-9_]/;

function scanChunkForUnbalancedComments(text: string, state: CommentScanState, problems: string[]): void {
  // Matches real CSS comment semantics: comments do NOT nest. Once
  // inside a comment, the FIRST "*/" found closes it — a literal "/*"
  // encountered while already inside a comment is a complete no-op
  // (e.g. a glob-path reference like "./**/*.ts" in a doc comment is
  // fine and must NOT be flagged — an earlier draft that incremented a
  // "depth" counter instead of tracking a single in/out boolean produced
  // 40+ false positives on that exact pattern). The one genuinely
  // dangerous signal is a "*/" encountered while NOT inside a comment —
  // that's only possible if an EARLIER "*/" closed the real comment too
  // early, exactly the live bug this check exists to catch.
  //
  // Quote-tracking exists because a real CSS string value (e.g.
  // `content: "*/";` or an attribute selector like `[href$="*/x"]`) can
  // legitimately contain the literal 2-char sequence `*/` with no
  // comment-closing meaning — `/*`/`*/` are only ever comment delimiters
  // OUTSIDE a quoted CSS string. A quote only starts when the preceding
  // significant character is CSS-grammar-plausible (see
  // QUOTE_START_PRECEDING_CHARS); the newline-reset below is a second,
  // independent safety net (a CSS string can never contain an unescaped
  // newline, so hitting one while `quote` is still open means it was
  // never a real CSS string regardless of what preceded it) — belt and
  // suspenders, not redundant: the preceding-char gate protects against
  // same-line prose, the newline-reset protects against anything that
  // gate doesn't anticipate.
  //
  // WorldClass round 6 finding, empirically confirmed against a REAL,
  // spec-compliant external CSS tokenizer (css-tree) before writing this
  // fix — not just against our own hand-rolled scanner: a quote that
  // legitimately opens after an allowlisted character (e.g. ":") can
  // also legitimately "close" on a SECOND, unrelated apostrophe later on
  // the same unbroken line (an ordinary English contraction like "it's"/
  // "don't"/"y's") — swallowing everything between the two, including a
  // genuinely stray "*/", with ZERO signal: the quote isn't dangling (so
  // the EOF-dangling-quote check below never fires), it just closed on
  // the wrong character. Running the exact repro through css-tree's own
  // tokenizer (a well-established, spec-compliant implementation, not
  // hand-rolled) reproduced the IDENTICAL defect — proving this is not
  // something "being more spec-compliant" fixes: real CSS grammar has no
  // concept of an English contraction, so ANY quote character
  // unconditionally opens/closes a string, full stop. The fix has to be
  // a heuristic layered ON TOP of CSS grammar, the same way the opening
  // side already is: QUOTE_END_REJECTS_CONTINUATION below rejects a
  // candidate closing quote if the very next character continues what
  // looks like an English word (a letter/digit with zero separator) —
  // the exact shape of every contraction's second half ('s, 't, 're,
  // 've, 'll, 'd, 'm) — because a REAL CSS string token is never
  // followed by a bare identifier character with no whitespace or
  // delimiter between them (that's a tokenizer error in real CSS, not a
  // valid construct). Rejecting a close doesn't end the scan — it just
  // keeps looking for a later, more plausible close (or falls through to
  // the newline-reset / EOF-dangling-quote checks, converting an
  // unresolvable quote into a LOUD finding instead of a silent swallow).
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (state.quote) {
      if (ch === '\\') { i += 2; continue; }
      if (ch === '\n') { state.quote = null; continue; }
      if (ch === state.quote && !QUOTE_END_REJECTS_CONTINUATION.test(text[i + 1] ?? '')) {
        state.quote = null;
        i++;
        continue;
      }
      i++;
      continue;
    }
    if (
      !state.inComment &&
      (ch === '"' || ch === "'") &&
      (state.lastSignificantChar === null || QUOTE_START_PRECEDING_CHARS.has(state.lastSignificantChar))
    ) {
      state.quote = ch as '"' | "'";
      i++;
      continue;
    }
    if (!state.inComment && text.startsWith('/*', i)) { state.inComment = true; i += 2; continue; }
    if (text.startsWith('*/', i)) {
      if (!state.inComment) {
        problems.push(`stray "*/" with no open comment — an earlier "*/" likely closed the real comment too early, at offset ${i}`);
      }
      state.inComment = false;
      i += 2;
      continue;
    }
    if (!state.inComment && !/\s/.test(ch)) state.lastSignificantChar = ch;
    i++;
  }
}

function findUnbalancedComments(css: string): string[] {
  return findUnbalancedCommentsAcrossChunks([css]);
}

// A single template literal's quasi chunks (the literal text spans
// between `${...}` interpolations) are scanned IN ORDER with state
// carried across chunk boundaries — a real CSS comment or string value
// can legitimately span across an interpolation
// (`color: /* still a comment ${value} closes now */ red;`), and
// treating each chunk in isolation would wrongly report both "never
// closed" (in the head) and "stray */" (in the tail) for exactly that
// valid case.
function findUnbalancedCommentsAcrossChunks(chunks: string[]): string[] {
  const state: CommentScanState = { inComment: false, quote: null, lastSignificantChar: null };
  const problems: string[] = [];
  for (const chunk of chunks) scanChunkForUnbalancedComments(chunk, state, problems);
  if (state.inComment) problems.push('a comment opened with "/*" but never closed');
  // A real CSS string can never contain an unescaped newline, so the
  // newline-reset above already clears `state.quote` before EOF in the
  // common case. But a WorldClass review (round 4) found a quote that
  // opens and never finds a closing match, with NO newline anywhere
  // before the true end of this literal's content, reaches here still
  // open — silently, with zero signal, having potentially swallowed a
  // real comment-closer on the way. Flagging this converts that silent
  // swallow into the same kind of loud, named failure the unclosed-
  // comment check above already provides — this is specifically what
  // let `findUnbalancedComments('/* see ./*/path.ts here:\'s a dangling
  // quote-like token then */ .real {...}')` return `[]` before this
  // check existed (the apostrophe legitimately opens after `:`, then
  // never closes, no newline follows before EOF).
  if (state.quote) {
    problems.push(
      `a quote opened with ${state.quote === '"' ? '"' : "'"} was never closed before the end of this literal's content — likely a false-positive quote-start swallowing real CSS, including any comment-closer inside it`,
    );
  }
  return problems;
}

// WorldClass review (both Architecture and Vibes, independently, and
// the SAME finding both flagged): `ts.createSourceFile` never throws —
// on a syntax error it produces a RECOVERING AST that silently drops
// declarations after the error, turning a broken file into a vacuously
// SMALLER (greener) scan instead of a failure. This repo already has
// the documented fix for exactly this risk
// (`apps/web/scripts/lib/ts-parse.ts`, built for the CMS preset-write
// gate) — `parseDiagnostics` (internal-but-stable) reports real parse
// errors; a caller MUST check it before trusting any parse result.
// Correction (WorldClass round 4, Vibes lens): an earlier version of
// this comment claimed the pre-fix HEAD `feature-sections.ts` (with its
// old "./*/reveal.ts)" doc-comment text) had actually hit this exact
// parse failure live. Independently re-checked by parsing that real
// pre-fix file with this same `ts.createSourceFile` call: it had ZERO
// parse diagnostics, before or after the fix, and still produced all
// 168 real template-literal groups either way — the offending text sits
// INSIDE a backtick template literal's raw content, which TypeScript's
// tokenizer never lexes for `/* */` comment syntax at all (it's opaque
// string content to the host parser), so this specific incident
// structurally could never have produced a `parseDiagnostics` entry.
// That incident was, and remains, fully caught by this function's
// ordinary CSS-level scan alone (`scanChunkForUnbalancedComments`),
// with no need for this check. The `parseDiagnostics` guard below is
// still real and still load-bearing — it protects against a genuinely
// different, independently-reproduced scenario: an actual TOP-LEVEL TS
// syntax error (outside any template literal, e.g. the synthetic
// `broken.ts` fixture below), which DOES make `ts.createSourceFile`
// produce a recovering/incomplete AST that silently drops everything
// after the error. This mirrors `apps/web/scripts/lib/ts-parse.ts`'s
// own `verifyParseDiagnosticsAvailable()`/`parseFile()` pattern: a
// parse failure becomes a REAL, visible violation (the test fails,
// naming the file) rather than a silent under-scan.
class TemplateLiteralParseError extends Error {}

function collectTemplateLiteralChunkGroups(text: string, fileName: string): string[][] {
  const scriptKind = fileName.endsWith('.tsx') || fileName.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKind);
  const parseDiagnostics = (sourceFile as unknown as { parseDiagnostics?: ts.Diagnostic[] }).parseDiagnostics;
  if (!parseDiagnostics) {
    // The internal-but-stable property itself is gone (a future TS
    // upgrade) — fail closed rather than silently scanning a result we
    // can no longer verify is complete. See the dedicated self-check
    // test below, which pins this exact property's continued existence
    // independent of any real file ever hitting a parse error.
    throw new TemplateLiteralParseError(
      `${fileName}: ts.SourceFile.parseDiagnostics is unavailable — cannot verify this file parsed without errors. Refusing to scan (see collectTemplateLiteralChunkGroups's own header comment).`,
    );
  }
  if (parseDiagnostics.length > 0) {
    throw new TemplateLiteralParseError(
      `${fileName}: failed to parse (${parseDiagnostics.length} syntax error(s)) — refusing to scan a recovering/incomplete AST, which could silently under-report real violations. Fix this file's real syntax error first.`,
    );
  }
  const groups: string[][] = [];
  function visit(node: ts.Node): void {
    if (ts.isNoSubstitutionTemplateLiteral(node)) {
      groups.push([node.text]);
    } else if (ts.isTemplateExpression(node)) {
      const chunks = [node.head.text];
      for (const span of node.templateSpans) chunks.push(span.literal.text);
      groups.push(chunks);
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return groups;
}

const violations: string[] = [];
for (const file of SECTION_SOURCE) {
  const text = readFileSync(file, 'utf8');
  const relFile = file.replace(SECTIONS_ROOT, 'sections');
  let chunkGroups: string[][];
  try {
    chunkGroups = collectTemplateLiteralChunkGroups(text, file);
  } catch (err) {
    violations.push(`  ${err instanceof Error ? err.message : String(err)}`);
    continue;
  }
  for (const chunks of chunkGroups) {
    for (const p of findUnbalancedCommentsAcrossChunks(chunks)) {
      violations.push(`  ${relFile}: ${p}`);
    }
  }
}

it('every /* in a registered template literal has exactly one matching */', () => {
  if (violations.length > 0) {
    throw new Error(`Unbalanced CSS comments (fix the comment text so it can’t swallow real rules):\n${violations.join('\n')}`);
  }
  expect(violations).toEqual([]);
});

// Isolated, synthetic-fixture tests — pin each documented behavior
// directly, independent of whatever today's real section files happen
// to contain, so a future regression in either function can't hide
// behind "no current file happens to exercise the broken path."
describe('collectTemplateLiteralChunkGroups / findUnbalancedComments — isolated fixtures (not dependent on real section content)', () => {
  it('finds a template literal regardless of binding form — const, return, or a bare expression (the real product-grid/css.ts shape, not just a "CSS"-named const)', () => {
    const src = 'function generateLayoutCSS() {\n  return `.a { color: red; }`;\n}';
    expect(collectTemplateLiteralChunkGroups(src, 'x.ts')).toEqual([['.a { color: red; }']]);
  });

  it('does not require "CSS" in the binding name', () => {
    const src = 'const panelStyle = `.b { color: blue; }`;';
    expect(collectTemplateLiteralChunkGroups(src, 'x.ts')).toEqual([['.b { color: blue; }']]);
  });

  it('cooks an escaped backtick to a literal backtick character, for free, via the real parser', () => {
    const src = 'const x = `before \\` after`;';
    expect(collectTemplateLiteralChunkGroups(src, 'x.ts')).toEqual([['before ` after']]);
  });

  it('cooks an escaped "${" to literal dollar-brace text, not a real interpolation', () => {
    const src = 'const x = `price: \\${amount}`;';
    expect(collectTemplateLiteralChunkGroups(src, 'x.ts')).toEqual([['price: ${amount}']]);
  });

  it('does not start a false literal from a backtick inside a // comment, a regular quoted string, or a regex literal with an embedded quote char', () => {
    const src = [
      '// a comment mentioning a `backtick` must not start a literal',
      'const label = "also has a `backtick` in a plain string";',
      'const re = /[^\'"]+/;',
      'const real = `.c { color: green; }`;',
    ].join('\n');
    expect(collectTemplateLiteralChunkGroups(src, 'x.ts')).toEqual([['.c { color: green; }']]);
  });

  it('WorldClass Vibes regression: a NESTED template literal containing an ordinary apostrophe in static prose does not desync anything, and a REAL unbalanced comment elsewhere in the outer literal is still caught', () => {
    // The exact reproduced failure mode: the old hand-rolled scanner's
    // interpolation-quote-tracking saw the apostrophe in "Max's" as a
    // real JS string open, found nothing to close it, and silently
    // merged the rest of the file into one giant "literal" — masking a
    // genuinely broken comment later on. A real parser has no such
    // failure mode: the nested backtick is just another, independent
    // TemplateLiteral node.
    const src = [
      'function renderCard() {',
      "  return `<section>${heading ? `<h2>Max's heading</h2>` : ''}</section>`;",
      '}',
      'function generateCardCSS() {',
      '  return `',
      '.card { color: red; }',
      '/* this comment never closes, a real live bug',
      '.card2 { color: blue; }',
      '`;',
      '}',
    ].join('\n');
    const groups = collectTemplateLiteralChunkGroups(src, 'x.ts');
    // 3 independent literals: the outer <section> template, the nested
    // <h2> template, and the CSS-bearing one — none merged into one.
    expect(groups.length).toBe(3);
    const cssGroup = groups.find((g) => g.some((chunk) => chunk.includes('.card {')));
    expect(cssGroup).toBeDefined();
    expect(findUnbalancedCommentsAcrossChunks(cssGroup!)).toEqual(['a comment opened with "/*" but never closed']);
  });

  it('a comment spanning across an interpolation boundary is tracked correctly across quasi chunks, not reported as unclosed-then-stray', () => {
    const src = 'const x = `color: /* still a comment ${value} closes now */ red;`;';
    const groups = collectTemplateLiteralChunkGroups(src, 'x.ts');
    expect(groups.length).toBe(1);
    expect(findUnbalancedCommentsAcrossChunks(groups[0])).toEqual([]);
  });

  it('a CSS string value legitimately containing "*/" (e.g. content: "*/";) does not false-positive as an unbalanced comment', () => {
    expect(findUnbalancedComments('content: "*/";')).toEqual([]);
  });

  it('a CSS string value containing "*/" does not mask a REAL unterminated comment later in the same literal', () => {
    const problems = findUnbalancedComments('content: "*/"; /* real unterminated comment');
    expect(problems).toEqual(['a comment opened with "/*" but never closed']);
  });

  it('WorldClass Architecture regression: an ordinary apostrophe (a dangling, never-closed "quote") does not mask a REAL stray "*/" later in the same literal', () => {
    // The exact reproduced failure: the embedded "*/" inside
    // "./*/path.ts" correctly closes the real comment early (matching
    // real CSS semantics) — then the apostrophe in "it's" used to open
    // a dangling quote that was never closed, silently swallowing the
    // genuinely-stray "*/" that follows. The newline in this fixture is
    // what should reset that dangling quote per real CSS string syntax.
    const problems = findUnbalancedComments('/* see ./*/path.ts and it\'s done here\n*/ .real { color: red; }');
    expect(problems).toEqual([
      expect.stringContaining('stray "*/" with no open comment'),
    ]);
  });

  it('WorldClass Architecture regression round 2 (the harder case): the SAME apostrophe bug with NO newline at all between it and the real violation is still caught, via the preceding-char grammar gate — not just the newline-reset fallback', () => {
    // A second independent review round found the first fixture above
    // only pins the EASY case: the apostrophe and the real violation
    // happen to be separated by a newline, so the newline-reset alone
    // saves it. This fixture puts them on the SAME line — the
    // newline-reset never fires here, so this only passes because of
    // the preceding-char gate (QUOTE_START_PRECEDING_CHARS): "it's" is
    // preceded by the letter "d" (from "and"), never a CSS-grammar
    // character, so the apostrophe is correctly never treated as a
    // quote-start in the first place.
    const problems = findUnbalancedComments('/* see ./*/path.ts and it\'s done here */ .real { color: red; }');
    expect(problems).toEqual([
      expect.stringContaining('stray "*/" with no open comment'),
    ]);
  });

  it('a genuine CSS string immediately after : ( , [ = still opens real quote-tracking (the grammar gate does not over-reject real CSS)', () => {
    expect(findUnbalancedComments('content: "*/";')).toEqual([]);
    expect(findUnbalancedComments('background: url("*/x.png");')).toEqual([]);
    expect(findUnbalancedComments('font-family: "Georgia", "*/";')).toEqual([]);
    expect(findUnbalancedComments('[href$="*/x"] { color: red; }')).toEqual([]);
  });

  it('a genuine CSS string immediately after a close paren (content: attr(x) "literal";) still opens real quote-tracking, now that ) is in the allowlist', () => {
    expect(findUnbalancedComments('content: attr(data-x) "*/";')).toEqual([]);
    expect(findUnbalancedComments('content: var(--x) "*/";')).toEqual([]);
    expect(findUnbalancedComments('content: counter(x) "*/";')).toEqual([]);
  });

  it('WorldClass round 4 regression (Vibes): removing the 5 unjustified attribute-selector-operator characters (~ | ^ $ *) from the allowlist closes the exact same-line bypass they reopened — a prose apostrophe right after a bare "*" no longer falsely opens a quote', () => {
    // Before round 4: "*" was in QUOTE_START_PRECEDING_CHARS on the
    // (incorrect — see the allowlist's own header comment) theory that
    // it was needed for [href*="x"]. Its presence let an ordinary
    // English apostrophe immediately after a "*" open a quote that then
    // silently swallowed the genuine stray "*/" that followed, with no
    // newline anywhere before it to reset the false quote.
    const problems = findUnbalancedComments(
      ".a { color: red; } *'s still fine but now a real violation */ .b { color: blue; }",
    );
    expect(problems).toEqual([
      expect.stringContaining('stray "*/" with no open comment'),
    ]);
  });

  it('WorldClass round 4 regression (Architecture): a quote that legitimately opens after an allowlisted character (":") but never finds a closing match, with no newline before the end of the literal, is now caught as its own loud finding instead of silently swallowing the real violation', () => {
    // The gate correctly keeps ":" in the allowlist (a real CSS
    // declaration colon legitimately precedes a string) — so a prose
    // apostrophe right after a colon in leaked comment text still opens
    // quote-tracking. What round 4 adds is the EOF dangling-quote check:
    // since this fixture has no newline anywhere before the real "*/"
    // or the end of the string, the false quote would previously reach
    // true end-of-scan still open, having swallowed the real violation
    // with zero signal. Now the dangling-quote-at-EOF check itself fires.
    const problems = findUnbalancedComments(
      "/* see ./*/path.ts here:'s a dangling quote-like token then */ .real { color: red; }",
    );
    expect(problems).toEqual([
      expect.stringContaining('was never closed before the end'),
    ]);
  });

  it('a quote that opens legitimately and genuinely never closes anywhere in the content is flagged, not silently dropped', () => {
    const problems = findUnbalancedComments('content: "unterminated and no closing quote anywhere');
    expect(problems).toEqual([
      expect.stringContaining('was never closed before the end'),
    ]);
  });

  it('WorldClass round 6 regression: a quote that opens after an allowlisted character and then "closes" on a SECOND, unrelated contraction apostrophe on the same unbroken line is still caught — the close-side continuation gate rejects the false close, converting it into a loud EOF-dangling-quote finding instead of a silent swallow', () => {
    // The exact mechanism both round-5 reviewers found, independently
    // reproduced against css-tree's real tokenizer before this fix: ":"
    // legitimately opens quote-tracking for the apostrophe in "y's", and
    // without this gate that apostrophe would ALSO legitimately "close"
    // it — the real "*/" in between is swallowed with zero signal
    // because the quote isn't dangling, it just closed on the wrong
    // character. The gate rejects "y's" as a close (the very next
    // character, "s", continues a word) and keeps the quote open, so it
    // reaches EOF still open and the dangling-quote check fires.
    const problems = findUnbalancedComments(
      ": 'x /* real unclosed comment y's end",
    );
    expect(problems).toEqual([
      expect.stringContaining('was never closed before the end'),
    ]);
  });

  it('WorldClass round 6 regression: the harder case — a real stray "*/" sits INSIDE the false quote, with a SECOND contraction apostrophe later on the same line that would have silently closed it with zero signal before this gate existed', () => {
    // Before this gate: ":" opens quote-tracking on "'tis" (legitimate
    // per the existing open-side gate); the quote then runs straight
    // over the real "*/" (quote-mode never checks for comment syntax at
    // all); and without the close-side gate, the apostrophe in "it's"
    // later on the same line would cleanly close the quote — leaving
    // ZERO trace anywhere (no dangling quote at EOF, no stray-"*/"
    // finding, nothing) since nothing else in the string triggers a
    // check. This is the single worst failure mode found across all 6
    // rounds: a genuinely broken file reporting as perfectly clean.
    // With the gate: "it's" is rejected as a close (the "s" right after
    // continues a word), so the quote reaches EOF still open and the
    // dangling-quote check fires.
    const problems = findUnbalancedComments(
      "note:'tis a stray */ violation, it's still open",
    );
    expect(problems).toEqual([
      expect.stringContaining('was never closed before the end'),
    ]);
  });

  it('the close-side continuation gate does not over-reject genuine CSS — a real closing quote immediately followed by whitespace or a CSS delimiter still closes normally', () => {
    expect(findUnbalancedComments('content: "*/";')).toEqual([]);
    expect(findUnbalancedComments('font-family: "Georgia", "*/";')).toEqual([]);
    expect(findUnbalancedComments('[href$="*/x"] { color: red; }')).toEqual([]);
    expect(findUnbalancedComments('content: attr(data-x) "*/";')).toEqual([]);
    // A quote that closes at the very end of a chunk (nothing follows in
    // THIS chunk's raw text — the real next thing is a template-literal
    // interpolation boundary, never a bare letter) must still close.
    expect(findUnbalancedComments('content: "*/"')).toEqual([]);
  });

  it('a genuinely stray "*/" outside any quote or comment is still caught', () => {
    const problems = findUnbalancedComments('.d { color: red; } */ .e { color: blue; }');
    expect(problems).toEqual([
      expect.stringContaining('stray "*/" with no open comment'),
    ]);
  });

  it('WorldClass review (both Architecture and Vibes, independently): a file with a genuine syntax error fails LOUD (names the file, explains why) rather than silently under-scanning via TypeScript\'s recovering-AST behavior', () => {
    // This is a SYNTHETIC reproduction, not a replay of a real incident
    // (see the corrected comment above `collectTemplateLiteralChunkGroups`
    // for why the originally-claimed real-incident provenance was wrong)
    // — but the shape is real and exploitable regardless: a top-level
    // (not inside any template literal) unterminated comment swallows
    // the rest of the file's parse, including a real template literal
    // with a genuine unbalanced-comment violation inside it. The
    // recovering parser merges everything after the error into
    // unreachable/unvisited territory, and code with no parseDiagnostics
    // check would silently report zero violations for a file that
    // genuinely had one.
    const src = [
      '/* an unrelated, accidentally-unterminated top-level comment',
      'function generateBrokenCSS() {',
      '  return `.card { color: red; } /* this never closes`;',
      '}',
    ].join('\n');
    expect(() => collectTemplateLiteralChunkGroups(src, 'broken.ts')).toThrow(
      /failed to parse/,
    );
  });

  it('verifyParseDiagnosticsAvailable-equivalent self-check: ts.SourceFile.parseDiagnostics still exists and still reports a real syntax error, independent of any real section file ever hitting one', () => {
    // Pins the precondition collectTemplateLiteralChunkGroups's own
    // fail-closed guarantee rests on — if a future TypeScript upgrade
    // silently removes or renames this internal-but-stable property,
    // THIS test (not a real file happening to have a syntax error) is
    // what catches it, matching apps/web/scripts/lib/ts-parse.ts's own
    // verifyParseDiagnosticsAvailable() precedent exactly.
    const sourceFile = ts.createSourceFile('_selfcheck.ts', 'const x = {{{;', ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const diags = (sourceFile as unknown as { parseDiagnostics?: ts.Diagnostic[] }).parseDiagnostics;
    expect(diags).toBeDefined();
    expect(diags!.length).toBeGreaterThan(0);
  });
});
});
