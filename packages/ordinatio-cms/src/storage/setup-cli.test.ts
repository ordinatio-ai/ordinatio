import { describe, expect, it } from 'vitest';
import { runCli, setupScript, type CliIo } from './setup-cli';
import { CMS_SETUP_STATEMENTS } from './setup-sql';

function run(args: string[]): { code: number; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = { out: line => out.push(line), err: line => err.push(line) };
  return { code: runCli(args, io), out, err };
}

describe('ordinatio-cms setup-sql', () => {
  it('prints one script for the public schema by default, wrapped in its own transaction', () => {
    const result = run(['setup-sql']);

    expect(result.code).toBe(0);
    expect(result.err).toEqual([]);
    expect(result.out).toEqual([['BEGIN;', 'SET LOCAL search_path TO "public";', ...CMS_SETUP_STATEMENTS, 'COMMIT;'].join('\n\n')]);
  });

  it('every statement in the script is terminated, so any SQL tool can run it as one stream', () => {
    expect(CMS_SETUP_STATEMENTS.filter(statement => !statement.trimEnd().endsWith(';'))).toEqual([]);
    const script = setupScript('public');
    expect(script.startsWith('BEGIN;\n\nSET LOCAL search_path TO "public";\n\n')).toBe(true);
    expect(script.endsWith(';\n\nCOMMIT;')).toBe(true);
  });

  it.each([
    ['--schema tenant_a', ['setup-sql', '--schema', 'tenant_a']],
    ['--schema=tenant_a', ['setup-sql', '--schema=tenant_a']],
  ])('points the script at the schema given as %s', (_label, args) => {
    const result = run(args);

    expect(result.code).toBe(0);
    expect(result.out[0].startsWith('BEGIN;\n\nSET LOCAL search_path TO "tenant_a";\n\n')).toBe(true);
    expect(result.out[0].endsWith('\n\nCOMMIT;')).toBe(true);
    expect(result.out[0]).not.toContain('"public"');
  });

  it.each(['a"; DROP SCHEMA public; --', 'two words', '1starts_with_digit', 'my-schema', ''])(
    'refuses the schema name %j with a reference and prints no SQL',
    schema => {
      const result = run(['setup-sql', `--schema=${schema}`]);

      expect(result.code).toBe(2);
      expect(result.out).toEqual([]);
      expect(result.err[0]).toMatch(/^\[CMS_362-\d{8}T\d{6}\] The schema name must be a plain name/);
    },
  );

  it.each([
    ['--schema with no value', ['setup-sql', '--schema']],
    ['--schema followed by another flag', ['setup-sql', '--schema', '--other']],
    ['--schema given twice', ['setup-sql', '--schema', 'a', '--schema', 'b']],
    ['an unknown flag', ['setup-sql', '--dry-run']],
    ['a database URL typed by mistake', ['setup-sql', 'postgresql://app:p@ss/w0rd@db.internal/prod']],
    ['a password-style short flag', ['setup-sql', '-pHunter2abc']],
    ['an unknown long flag with a value', ['setup-sql', '--password=hunter2']],
  ])('refuses %s, prints no SQL, and echoes nothing that was typed', (_label, args) => {
    const result = run(args);

    expect(result.code).toBe(2);
    expect(result.out).toEqual([]);
    const shown = result.err.join('\n');
    for (const secret of ['ss/w0rd', 'Hunter2abc', 'hunter2', 'db.internal', '--dry-run', '--other']) {
      expect(shown).not.toContain(secret);
    }
    expect(shown).toContain('Usage:');
  });
});

describe('ordinatio-cms with anything else', () => {
  it.each([[[]], [['--help']], [['-h']]])('prints usage and exits 0 for %j', args => {
    const result = run(args);

    expect(result.code).toBe(0);
    expect(result.out).toEqual([]);
    expect(result.err[0]).toContain('ordinatio-cms setup-sql');
  });

  it.each(['setup', 'drop-everything'])('exits 2 for the unknown command %s without echoing it', command => {
    const result = run([command, 'postgresql://app:secret@host/db']);

    expect(result.code).toBe(2);
    expect(result.out).toEqual([]);
    expect(result.err.join('\n')).not.toContain('secret');
  });
});
