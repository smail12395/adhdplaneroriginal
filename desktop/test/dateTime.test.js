const test = require('node:test');
const assert = require('node:assert/strict');
test('wall times round trip in a selected time zone', async () => {
  const {toWallTime, fromWallTime} = await import('../renderer/src/dateTime.mjs');
  assert.equal(toWallTime('2026-01-01T12:00:00Z','America/New_York'),'2026-01-01T07:00');
  assert.equal(fromWallTime('2026-01-01T07:00','America/New_York'),'2026-01-01T12:00:00.000Z');
  assert.throws(()=>fromWallTime('2026-03-08T02:30','America/New_York'));
  assert.equal(fromWallTime('','UTC'),null);
});
