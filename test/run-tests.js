'use strict';
/* npm test            all checks
 * npm test -- unit    without the checks that start the program (no display needed) */
const { spawnSync } = require('child_process');
const path = require('path');
const suites = process.argv[2] === 'unit' ? ['unit', 'pdf'] : ['unit', 'pdf', 'app'];
for (const suite of suites) {
  const r = spawnSync(process.execPath, [path.join(__dirname, `${suite}.test.js`)], { stdio: 'inherit' });
  if (r.status !== 0) { console.error(`${suite}: failed`); process.exit(1); }
}
