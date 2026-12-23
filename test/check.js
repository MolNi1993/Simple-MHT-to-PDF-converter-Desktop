'use strict';
const assert = require('assert');
let count = 0;
module.exports = {
  ok(value, label) { count++; assert.ok(value, label); },
  equal(actual, expected, label) { count++; assert.deepStrictEqual(actual, expected, label); },
  done(name) { console.log(`${name}: ${count} checks passed`); }
};
