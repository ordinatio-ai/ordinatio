// Reads the engine's source as a syntax tree and checks that every use of a
// CMS table goes through the storage contract. A text search would miss a
// destructured, aliased or bracket-accessed table; the tree does not.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { CMS_STORAGE_MODELS, CMS_STORAGE_OPERATIONS } from './manifest';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const TABLE_NAME = /^cms[A-Z]/;

// A parameter may carry a storage handle only if its type is the contract
// itself or one the compiler is made to check against the contract in
// conformance.ts. Any other type could list tables the contract does not have.
function conformanceCheckedTypes(): string[] {
  const path = join(SRC, 'storage', 'conformance.ts');
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const names: string[] = [];
  // Only a real `(storage: CmsStorage): T => storage` counts; text in a
  // comment or a string must not be able to add a trusted type.
  const visit = (node: ts.Node): void => {
    if (
      ts.isArrowFunction(node) &&
      node.parameters.length === 1 &&
      node.parameters[0].type?.getText() === 'CmsStorage' &&
      node.type &&
      ts.isIdentifier(node.body) &&
      node.body.text === node.parameters[0].name.getText()
    ) {
      names.push(node.type.getText());
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

const CONFORMANCE_TYPES = conformanceCheckedTypes();
const CONTRACT_TYPES = new Set(['CmsStorage', 'CmsStorageTables', ...CONFORMANCE_TYPES]);

function engineFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return relative(SRC, path) === 'storage' ? [] : engineFiles(path);
    return /\.tsx?$/.test(name) && !/\.test(-d)?\.tsx?$/.test(name) ? [path] : [];
  });
}

interface Findings {
  calls: Array<{ file: string; model: string; operation: string }>;
  problems: string[];
}

type FunctionNode = ts.FunctionLikeDeclaration;

function enclosingFunctions(node: ts.Node): FunctionNode[] {
  const chain: FunctionNode[] = [];
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isFunctionLike(current) && 'body' in current) chain.push(current as FunctionNode);
  }
  return chain;
}

function isContractCall(node: ts.Node): boolean {
  return ts.isCallExpression(node) && node.expression.getText() === 'asCmsStorage';
}

// A transaction's `tx` is only as trustworthy as the handle the transaction
// was started on.
function isTransactionCallback(fn: FunctionNode): boolean {
  const call = fn.parent;
  if (
    !ts.isCallExpression(call) ||
    call.arguments[0] !== fn ||
    !ts.isPropertyAccessExpression(call.expression) ||
    call.expression.name.text !== '$transaction'
  ) {
    return false;
  }
  const handle = call.expression.expression;
  return isContractCall(handle) || (ts.isIdentifier(handle) && receiverOrigin(handle) === null);
}

// Where a table-call's receiver comes from decides whether the compiler has
// checked it against the contract.
function receiverOrigin(receiver: ts.Identifier): string | null {
  for (const fn of enclosingFunctions(receiver)) {
    const parameter = fn.parameters.find(p => ts.isIdentifier(p.name) && p.name.text === receiver.text);
    if (parameter) {
      if (isTransactionCallback(fn)) {
        // An annotation here could widen `tx` beyond what the transaction
        // offers; only none, or a named type, keeps the compiler's check.
        return !parameter.type || isNamedType(parameter.type)
          ? null
          : `transaction parameter "${receiver.text}" is given a type that discards the contract`;
      }
      const type = parameter.type?.getText();
      if (type && CONTRACT_TYPES.has(type)) return null;
      return type && type !== 'unknown' && type !== 'any'
        ? `parameter "${receiver.text}" has type ${type}, which is not checked against the storage contract`
        : `untyped parameter "${receiver.text}"`;
    }
    let declaration: ts.VariableDeclaration | undefined;
    const visit = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === receiver.text) declaration = node;
      else if (node === fn || !ts.isFunctionLike(node)) ts.forEachChild(node, visit);
    };
    visit(fn);
    if (declaration) {
      const init = declaration.initializer;
      const fromContract = init !== undefined && isContractCall(init);
      return fromContract ? null : `"${receiver.text}" is not obtained from asCmsStorage()`;
    }
  }
  return `cannot find where "${receiver.text}" comes from`;
}

const RAW_SQL = /^\$(queryRaw|executeRaw)/;

type TypeAssertion = ts.AsExpression | ts.TypeAssertion | ts.NonNullExpression | ts.SatisfiesExpression;

function isTypeAssertion(node: ts.Node): node is TypeAssertion {
  return ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node);
}

function skipParentheses(node: ts.Node): ts.Node {
  let current = node;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  return current;
}

// Anything the scan accepts as a way to reach a table: the contract call, a
// variable holding it, a transaction's `tx`, or a contract-typed parameter.
function isContractHandle(node: ts.Node): boolean {
  const target = skipParentheses(node);
  return isContractCall(target) || (ts.isIdentifier(target) && receiverOrigin(target) === null);
}

// A handle may be narrowed to a named interface, which the compiler checks
// against the contract. `any`, an index signature or Record<…> checks nothing.
function isNamedType(type: ts.TypeNode): boolean {
  return ts.isTypeReferenceNode(type) && type.typeArguments === undefined;
}

// An identifier that reads a value, as opposed to naming a declaration, a
// property (`x.db`) or an object key.
function isReference(node: ts.Identifier): boolean {
  const parent = node.parent;
  if (ts.isParameter(parent) || ts.isVariableDeclaration(parent)) return parent.name !== node;
  if (ts.isPropertyAccessExpression(parent)) return parent.name !== node;
  if (ts.isPropertyAssignment(parent)) return parent.name !== node;
  if (ts.isPropertySignature(parent)) return false;
  // In `const { a = b } = x`, b is read; a is only named.
  if (ts.isBindingElement(parent)) return parent.initializer === node;
  return true;
}

// Engine functions receive the database as a parameter named db, typed
// unknown (or, wrongly, any). Other unknown parameters are ordinary values,
// such as a caught error, and are none of this scan's business.
function isUntypedHandleParameter(identifier: ts.Identifier): boolean {
  if (identifier.text !== 'db') return false;
  for (const fn of enclosingFunctions(identifier)) {
    const parameter = fn.parameters.find(p => ts.isIdentifier(p.name) && p.name.text === identifier.text);
    if (parameter) {
      const type = parameter.type?.getText();
      return type === undefined || type === 'unknown' || type === 'any';
    }
  }
  return false;
}

function inspect(rel: string, code: string, findings: Findings): void {
  const source = ts.createSourceFile(rel, code, ts.ScriptTarget.Latest, true);
  const at = (node: ts.Node): string => `${rel}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) && TABLE_NAME.test(node.name.text)) {
      const model = node.name.text;
      const access = node.parent;
      const call = access?.parent;
      const direct =
        ts.isPropertyAccessExpression(access) &&
        access.expression === node &&
        call !== undefined &&
        ts.isCallExpression(call) &&
        call.expression === access &&
        !node.questionDotToken &&
        !access.questionDotToken;
      // `typeof handle.cmsX?.op` only asks whether a table is there; it reads nothing.
      const presenceProbe = ts.isPropertyAccessExpression(access) && ts.isTypeOfExpression(access.parent);
      if (presenceProbe) {
        // nothing to record
      } else if (!direct) {
        findings.problems.push(`${at(node)}: ${model} is used other than as a direct ${model}.operation(...) call`);
      } else {
        findings.calls.push({ file: rel, model, operation: access.name.text });
        if (isContractCall(node.expression)) {
          // the handle is the contract itself
        } else if (!ts.isIdentifier(node.expression)) {
          findings.problems.push(`${at(node)}: ${model} is reached through an expression, not a storage handle`);
        } else {
          const problem = receiverOrigin(node.expression);
          if (problem) findings.problems.push(`${at(node)}: ${problem}`);
        }
      }
    } else if (
      (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && TABLE_NAME.test(node.argumentExpression.text)) ||
      (ts.isBindingElement(node) && TABLE_NAME.test((node.propertyName ?? node.name).getText()))
    ) {
      findings.problems.push(`${at(node)}: a CMS table is taken by bracket access or destructuring`);
    } else if (ts.isPropertyAccessExpression(node) && RAW_SQL.test(node.name.text)) {
      findings.problems.push(`${at(node)}: raw SQL (${node.name.text}) bypasses the storage contract`);
    } else if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && RAW_SQL.test(node.argumentExpression.text)) {
      findings.problems.push(`${at(node)}: raw SQL (${node.argumentExpression.text}) bypasses the storage contract`);
    } else if (ts.isIdentifier(node) && isReference(node) && isUntypedHandleParameter(node)) {
      // A database handle arrives as `unknown`. The only thing engine code
      // may do with it is pass it on as a call argument; casting it, reading
      // a member, or copying it into another variable would skip the contract.
      const passedOn = ts.isCallExpression(node.parent) && node.parent.arguments.includes(node);
      if (!passedOn) {
        findings.problems.push(`${at(node)}: untyped handle "${node.text}" is used directly instead of through asCmsStorage()`);
      }
    } else if (isTypeAssertion(node) && isContractHandle(node.expression)) {
      // Re-typing the contract is how a table it does not offer gets reached.
      findings.problems.push(`${at(node)}: a storage handle is cast to another type, which discards the contract`);
    } else if (ts.isVariableDeclaration(node) && node.initializer && isContractHandle(node.initializer)) {
      if (node.type && !isNamedType(node.type)) {
        findings.problems.push(`${at(node)}: a storage handle is given a type that discards the contract`);
      } else if (!isContractCall(skipParentheses(node.initializer))) {
        // A second name for the handle is one the cast rule would not follow.
        findings.problems.push(`${at(node)}: a storage handle is copied into another variable`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

function problemsIn(code: string): string[] {
  const findings: Findings = { calls: [], problems: [] };
  inspect('probe.ts', code, findings);
  return findings.problems.map(problem => problem.replace(/^probe\.ts:\d+: /, ''));
}

describe('conformance-checked types', () => {
  it('are read from real code in conformance.ts: the two publisher parameter types', () => {
    expect(CONFORMANCE_TYPES).toEqual(['PublisherEnginePrismaLike', 'PublisherQueryPrismaLike']);
  });
});

describe('storage manifest', () => {
  const findings: Findings = { calls: [], problems: [] };
  for (const file of engineFiles(SRC)) inspect(relative(SRC, file), readFileSync(file, 'utf8'), findings);

  it('finds the engine\'s storage calls — a scan that matched nothing would prove nothing', () => {
    expect(findings.calls.length).toBeGreaterThan(100);
  });

  it('every storage call in the engine is an operation the manifest declares', () => {
    const undeclared = findings.calls
      .filter(call => {
        const declared = (CMS_STORAGE_OPERATIONS as Record<string, readonly string[]>)[call.model];
        return !declared || !declared.includes(call.operation);
      })
      .map(call => `${call.file}: ${call.model}.${call.operation}`);

    expect(undeclared).toEqual([]);
  });

  it('no engine code reaches a CMS table, runs raw SQL, or uses its db handle around the storage contract', () => {
    expect(findings.problems).toEqual([]);
  });

  it('declares each table once, with its operations sorted and unique', () => {
    expect(CMS_STORAGE_MODELS).toEqual([...CMS_STORAGE_MODELS].sort());
    for (const model of CMS_STORAGE_MODELS) {
      const operations = [...CMS_STORAGE_OPERATIONS[model]];
      expect(operations, model).toEqual([...new Set(operations)].sort());
      expect(operations.length, model).toBeGreaterThan(0);
    }
  });
});

// The check above passing on today's code says little unless it also fails
// on each way of going around the contract, for the reason that applies.
describe('the storage scan recognises each way around the contract', () => {
  it('accepts every legitimate form', () => {
    expect(
      problemsIn(`
        export async function viaContract(db: unknown) {
          const prisma: Local = asCmsStorage(db);
          await prisma.cmsView.findMany({});
          return prisma.$transaction(async (tx) => tx.cmsViewSlot.update({}));
        }
        export async function inline(db: unknown) {
          return asCmsStorage(db).cmsView.findMany({});
        }
        export async function inlineTransaction(db: unknown) {
          return asCmsStorage(db).$transaction(async (tx) => tx.cmsView.count());
        }
        export async function typedTransaction(db: PublisherEnginePrismaLike) {
          return db.$transaction(async (tx) => tx.cmsPublisherPost.count());
        }
        export async function namedTransactionParameter(db: unknown) {
          const prisma: Local = asCmsStorage(db);
          return prisma.$transaction(async (tx: LocalTx) => tx.cmsView.count());
        }
        export async function passedOn(db: unknown) {
          return viaContract(db);
        }
        export async function viaConformingParameter(db: PublisherEnginePrismaLike) {
          return db.cmsPublisherPost.count();
        }
        export async function viaContractParameter(storage: CmsStorage) {
          return storage.cmsView.count();
        }
        export async function presenceProbe(db: unknown) {
          const prisma: Local = asCmsStorage(db);
          return typeof prisma.cmsGlobalSection?.findMany === 'function';
        }
        export function unrelatedUnknown(error: unknown) {
          return (error as Error).message;
        }
      `),
    ).toEqual([]);
  });

  it.each([
    [
      'a cast on the untyped handle',
      'export async function f(db: unknown) { const p = db as Host; return p.user.findMany(); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'a member read straight off the untyped handle',
      'export async function f(db: unknown) { return db.$transaction(run); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'a handle typed any',
      'export async function f(db: any) { return db.user.findMany(); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'an angle-bracket cast on the untyped handle',
      'export async function f(db: unknown) { return (<Host>db).user.findMany(); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'a non-null assertion on the untyped handle',
      'export async function f(db: unknown) { return db!; }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'a contract handle re-typed to reach a table the contract lacks',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); return (prisma as unknown as Host).organization.findFirst({}); }',
      'a storage handle is cast to another type, which discards the contract',
    ],
    [
      'the contract call itself re-typed',
      'export async function f(db: unknown) { const host = asCmsStorage(db) as unknown as Host; return host.user.findMany(); }',
      'a storage handle is cast to another type, which discards the contract',
    ],
    [
      'a transaction handle cast to reach a table the contract lacks',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); return prisma.$transaction(async (tx) => (tx as any).user.count()); }',
      'a storage handle is cast to another type, which discards the contract',
    ],
    [
      'a transaction handle annotated any',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); return prisma.$transaction(async (tx: any) => tx.cmsView.count()); }',
      'transaction parameter "tx" is given a type that discards the contract',
    ],
    [
      'a contract-typed parameter cast to another type',
      'export async function f(storage: CmsStorage) { return (storage as any).user.count(); }',
      'a storage handle is cast to another type, which discards the contract',
    ],
    [
      'a conformance-typed parameter cast to another type',
      'export async function f(db: PublisherEnginePrismaLike) { return (db as any).user.count(); }',
      'a storage handle is cast to another type, which discards the contract',
    ],
    [
      'a parenthesised contract handle cast to another type',
      'export async function f(db: unknown) { const p = asCmsStorage(db); return ((p) as any).user.count(); }',
      'a storage handle is cast to another type, which discards the contract',
    ],
    [
      'a destructured table',
      'export async function f(db: unknown) { const { cmsArtifact } = asCmsStorage(db); return cmsArtifact.count(); }',
      'a CMS table is taken by bracket access or destructuring',
    ],
    [
      'an aliased table',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); const t = prisma.cmsView; return t.findMany(); }',
      'cmsView is used other than as a direct cmsView.operation(...) call',
    ],
    [
      'bracket access',
      "export async function f(db: unknown) { const prisma = asCmsStorage(db); return prisma['cmsView'].findMany(); }",
      'a CMS table is taken by bracket access or destructuring',
    ],
    [
      'optional chaining',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); return prisma.cmsView?.findMany(); }',
      'cmsView is used other than as a direct cmsView.operation(...) call',
    ],
    [
      'raw SQL',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); return prisma.$queryRawUnsafe("select 1"); }',
      'raw SQL ($queryRawUnsafe) bypasses the storage contract',
    ],
    [
      'raw SQL by bracket access',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); return prisma["$executeRawUnsafe"]("delete"); }',
      'raw SQL ($executeRawUnsafe) bypasses the storage contract',
    ],
    [
      'an untyped parameter used as the handle',
      'export async function f(prisma: unknown) { return prisma.cmsView.findMany(); }',
      'untyped parameter "prisma"',
    ],
    [
      'a parameter typed with something the contract does not vouch for',
      'export async function f(prisma: PrismaClient) { return prisma.cmsView.findMany(); }',
      'parameter "prisma" has type PrismaClient, which is not checked against the storage contract',
    ],
    [
      'a contract handle annotated any',
      'export async function f(db: unknown) { const prisma: any = asCmsStorage(db); return prisma.cmsView.findMany(); }',
      'a storage handle is given a type that discards the contract',
    ],
    [
      'a contract handle annotated with an index-signature type',
      'export async function f(db: unknown) { const prisma: Record<string, any> = asCmsStorage(db); return prisma.organization.findFirst({}); }',
      'a storage handle is given a type that discards the contract',
    ],
    [
      'a contract handle copied into an any-typed variable',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); const host: any = prisma; return host.organization.findFirst({}); }',
      'a storage handle is given a type that discards the contract',
    ],
    [
      'the untyped handle copied into another variable',
      'export async function f(db: unknown) { const host: any = db; return host.organization.findFirst({}); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'a contract handle copied to a second name and cast there',
      'export async function f(db: unknown) { const prisma = asCmsStorage(db); const host = prisma; return (host as any).user.count(); }',
      'a storage handle is copied into another variable',
    ],
    [
      'the untyped handle used as a destructuring default',
      'export async function f(db: unknown) { const { host = db } = {} as { host?: any }; return host.user.findMany(); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'the untyped handle used as an array-destructuring default',
      'export async function f(db: unknown) { const [host = db] = [] as any[]; return host.user.findMany(); }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'the untyped handle returned to a caller',
      'export function f(db: unknown) { return db; }',
      'untyped handle "db" is used directly instead of through asCmsStorage()',
    ],
    [
      'a handle that did not come from asCmsStorage',
      'export async function f(db: unknown) { const prisma = makeClient(); return prisma.cmsView.findMany(); }',
      '"prisma" is not obtained from asCmsStorage()',
    ],
    [
      'a transaction started on a client that is not the contract',
      'export async function f() { return hostPrisma.$transaction(async (tx) => tx.cmsView.update({})); }',
      'untyped parameter "tx"',
    ],
    [
      'an untyped callback parameter outside a transaction',
      'export function f() { return items.map(async (tx) => tx.cmsView.findMany()); }',
      'untyped parameter "tx"',
    ],
  ])('flags %s', (_label, code, expected) => {
    expect(problemsIn(code)).toEqual([expected]);
  });
});
