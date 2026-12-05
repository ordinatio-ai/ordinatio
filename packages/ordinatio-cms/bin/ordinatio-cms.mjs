#!/usr/bin/env node
// Entry point for `npx ordinatio-cms`. The logic lives in the package; this
// file only supplies the real console.

import { runCli } from '../dist/index.mjs';

// exitCode rather than exit(): the script is written to a pipe, and exiting
// at once can cut that write short on platforms where it is asynchronous.
process.exitCode = runCli(process.argv.slice(2), {
  out: line => console.log(line),
  err: line => console.error(line),
});
