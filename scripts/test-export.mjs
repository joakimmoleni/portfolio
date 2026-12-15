import assert from 'node:assert/strict';
import { test } from 'node:test';

// Fictional order. The warehouse stocks both IDs, so both lookups succeed.
const order = [
  { item: '0042', units: 2 },
  { item: '42', units: 5 }
];
const expected = new Map([['0042', 2], ['42', 5]]);

function pickList(rows) {
  const quantities = new Map();
  for (const { item, units } of rows) {
    quantities.set(item, (quantities.get(item) ?? 0) + units);
  }
  return quantities;
}

function exportOrder(encode) {
  return order.map(({ item, units }) => ({ item: encode(item), units }));
}

test('numeric IDs pass the row and unit checks but merge distinct items', () => {
  const rows = exportOrder(item => String(Number(item)));
  assert.equal(rows.length, 2);
  assert.equal(rows.reduce((sum, row) => sum + row.units, 0), 7);
  const picks = pickList(rows);
  assert.notDeepEqual(picks, expected);
  assert.deepEqual(picks, new Map([['42', 7]]));
});

test('text IDs preserve the quantity of each item on the pick list', () => {
  const rows = exportOrder(item => item);
  assert.deepEqual(pickList(rows), expected);
});
