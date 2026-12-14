
import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const files = (await readdir('test'))
  .filter(file => file.endsWith('.test.js') && file !== 'page-renders.test.js')
  .map(file => `test/${file}`);

const result = spawnSync(
  process.execPath,
  ['--test', ...files],
  { stdio: 'inherit' }
);

process.exit(result.status ?? 1);
