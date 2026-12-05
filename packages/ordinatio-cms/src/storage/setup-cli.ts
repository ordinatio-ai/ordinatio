// The command-line face of setup. It prints the setup SQL and nothing more:
// the project's own tool (psql, or any SQL client) runs it, so this package
// never opens a database connection or handles a database URL.

import { cmsError } from '../errors';
import { CMS_SETUP_STATEMENTS } from './setup-sql';
import { isSchemaName, schemaStatement } from './setup';

export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
}

const USAGE = `Usage:
  ordinatio-cms setup-sql [--schema <name>]   print the SQL that creates the CMS tables (schema defaults to public)

Run it with your database tool, for example:
  npx ordinatio-cms setup-sql | psql -v ON_ERROR_STOP=1 "$DATABASE_URL"`;

type ParsedArgs = { ok: true; schema: string } | { ok: false; problem: string };

// Anything not understood is refused rather than ignored, and never echoed:
// a database URL typed here by mistake carries a password.
function parseArgs(args: string[]): ParsedArgs {
  let schema: string | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    let value: string | undefined;
    if (arg === '--schema') {
      value = args[index + 1];
      if (value === undefined || value.startsWith('-')) return { ok: false, problem: '--schema needs a value.' };
      index += 1;
    } else if (arg.startsWith('--schema=')) {
      value = arg.slice('--schema='.length);
    } else {
      return { ok: false, problem: 'Unexpected argument (not shown).' };
    }
    if (schema !== undefined) return { ok: false, problem: '--schema was given more than once.' };
    if (!isSchemaName(value)) {
      const ref = cmsError('CMS_362').ref;
      return { ok: false, problem: `[${ref}] The schema name must be a plain name: letters, digits and underscores, not starting with a digit.` };
    }
    schema = value;
  }
  return { ok: true, schema: schema ?? 'public' };
}

/**
 * The whole setup as one script. It carries its own transaction, so it is
 * all-or-nothing however it is run, and the schema choice ends with it
 * instead of staying on the connection.
 */
export function setupScript(schema: string): string {
  return ['BEGIN;', `${schemaStatement(schema)};`, ...CMS_SETUP_STATEMENTS, 'COMMIT;'].join('\n\n');
}

/** Runs one CLI invocation and returns the process exit code. */
export function runCli(args: string[], io: CliIo): number {
  const [command, ...rest] = args;

  if (command !== 'setup-sql') {
    io.err(USAGE);
    return command === undefined || command === '--help' || command === '-h' ? 0 : 2;
  }

  const parsed = parseArgs(rest);
  if (!parsed.ok) {
    io.err(parsed.problem);
    io.err(USAGE);
    return 2;
  }
  io.out(setupScript(parsed.schema));
  return 0;
}
