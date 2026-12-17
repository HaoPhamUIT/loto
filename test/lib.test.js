const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const X = require('../public/lib.js');

const fixture = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');

test('south feed splits stations and the joined G7/G8 line', () => {
  const days = X.parseFeed(fixture('mien-nam-xsmn.xml'), 'mn');
  assert.ok(days.length >= 1);
  const ag = days[0].stations[0];
  assert.strictEqual(days[0].id, '2026-12-17');
  assert.strictEqual(ag.name, 'An Giang');
  assert.deepStrictEqual(ag.board.DB, ['788406']);
  assert.deepStrictEqual(ag.board.G4.length, 7);
  assert.deepStrictEqual(ag.board.G7, ['002']);
  assert.deepStrictEqual(ag.board.G8, ['45']);
  assert.strictEqual(days[0].stations.length, 3);
});

test('north feed is one board with 27 numbers', () => {
  const days = X.parseFeed(fixture('mien-bac-xsmb.xml'), 'mb');
  const b = days[0].stations[0].board;
  const count = Object.values(b).reduce((s, a) => s + a.length, 0);
  assert.strictEqual(count, 27);
  assert.deepStrictEqual(b.DB, ['92737']);
  assert.strictEqual(b.G8, undefined);
});

const south = { DB: ['788406'], G1: ['56544'], G2: ['75844'], G3: ['14157', '77931'], G4: ['17051'], G5: ['2739'], G6: ['1970', '0999', '2972'], G7: ['002'], G8: ['45'] };

test('south prizes', () => {
  const sum = (n) => X.checkTicket(n, south, 'mn').map((w) => w.key).sort().join(',');
  assert.strictEqual(sum('788406'), 'DB');
  assert.strictEqual(sum('188406'), 'PDB');
  assert.strictEqual(sum('788416'), 'KK');
  assert.strictEqual(sum('788411'), '');
  assert.strictEqual(sum('156544'), 'G1');
  assert.strictEqual(sum('112739'), 'G5');
  assert.strictEqual(sum('123002'), 'G7');
  assert.strictEqual(sum('123445'), 'G8');
  assert.strictEqual(sum('900000'), '');
});

test('north prizes', () => {
  const north = { DB: ['92737'], G1: ['56687'], G4: ['9669'], G6: ['648'], G7: ['87', '64'] };
  const keys = (n) => X.checkTicket(n, north, 'mb').map((w) => w.key).sort().join(',');
  assert.strictEqual(keys('92737'), 'PDB');
  assert.strictEqual(X.checkTicket('92737', north, 'mb')[0].maybe, 1000000000);
  assert.strictEqual(keys('11137'), 'KK');
  assert.strictEqual(keys('56687'), 'G1,G7');
  assert.strictEqual(keys('19669'), 'G4');
  assert.strictEqual(keys('00648'), 'G6');
  assert.strictEqual(keys('00064'), 'G7');
});

test('ticket parsing', () => {
  const r = X.parseTickets('123456\n654321 x3\n12345\nabc', 6);
  assert.deepStrictEqual(r.tickets, [{ number: '123456', qty: 1 }, { number: '654321', qty: 3 }]);
  assert.strictEqual(r.errors.length, 2);
});
