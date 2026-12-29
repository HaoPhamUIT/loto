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

test('parseBets validates and parses bet lines', () => {
  const r = X.parseBets('12\n45 x2\n123 C\n789 XC\nabc');
  assert.deepStrictEqual(r.bets[0], { number: '12', qty: 1, type: 'AB' });
  assert.deepStrictEqual(r.bets[1], { number: '45', qty: 2, type: 'AB' });
  assert.deepStrictEqual(r.bets[2], { number: '123', qty: 1, type: 'C' });
  assert.deepStrictEqual(r.bets[3], { number: '789', qty: 1, type: 'XIU_CHU' });
  assert.ok(r.errors.length > 0);
});

test('AB bet matches 2-digit tail', () => {
  const board = { DB: ['788406'], G1: ['56544'], G8: ['45'] };
  const wins = X.checkBet({ number: '06', qty: 1, type: 'AB' }, board, 'mn');
  assert.ok(wins.some((w) => w.key === 'DB'));
  const wins2 = X.checkBet({ number: '45', qty: 1, type: 'AB' }, board, 'mn');
  assert.ok(wins2.some((w) => w.key === 'G8'));
  const wins3 = X.checkBet({ number: '99', qty: 1, type: 'AB' }, board, 'mn');
  assert.strictEqual(wins3.length, 0);
});

test('C bet matches 3-digit tail', () => {
  const board = { DB: ['788406'], G1: ['56544'] };
  const wins = X.checkBet({ number: '406', qty: 1, type: 'C' }, board, 'mn');
  assert.ok(wins.some((w) => w.key === 'DB'));
  const wins2 = X.checkBet({ number: '544', qty: 1, type: 'C' }, board, 'mn');
  assert.ok(wins2.some((w) => w.key === 'G1'));
});

test('XIU_CHU bet matches 3-digit tail of DB only', () => {
  const board = { DB: ['788406'], G1: ['56544'] };
  const wins = X.checkBet({ number: '406', qty: 1, type: 'XIU_CHU' }, board, 'mn');
  assert.strictEqual(wins.length, 1);
  assert.strictEqual(wins[0].key, 'DB');
  const wins2 = X.checkBet({ number: '544', qty: 1, type: 'XIU_CHU' }, board, 'mn');
  assert.strictEqual(wins2.length, 0);
});

test('DAU bet matches 3-digit head of DB only', () => {
  const board = { DB: ['788406'], G1: ['56544'] };
  const wins = X.checkBet({ number: '788', qty: 1, type: 'DAU' }, board, 'mn');
  assert.strictEqual(wins.length, 1);
  assert.strictEqual(wins[0].key, 'DB');
  const wins2 = X.checkBet({ number: '406', qty: 1, type: 'DAU' }, board, 'mn');
  assert.strictEqual(wins2.length, 0);
});

test('checkBets aggregates across stations', () => {
  const stations = [
    { name: 'AG', board: { DB: ['788406'], G8: ['45'] } },
    { name: 'BT', board: { DB: ['123406'], G8: ['99'] } },
  ];
  const bets = [{ number: '06', qty: 1, type: 'AB' }];
  const results = X.checkBets(bets, stations, 'mn', true, 0);
  assert.strictEqual(results[0].stationWins.length, 2);
  assert.strictEqual(results[0].total, 140000);
});

test('getPrize has correct values for each region', () => {
  assert.strictEqual(X.getPrize('mn', 'AB').hit, 70000);
  assert.strictEqual(X.getPrize('mn', 'C').hit, 80000);
  assert.strictEqual(X.getPrize('mn', 'XIU_CHU').hit, 600000);
  assert.strictEqual(X.getPrize('mb', 'C').mult, 21.6);
  assert.strictEqual(X.getPrize('mn', 'C').mult, 14.4);
});

test('parseBets reads c17,5k as 17.5 nghìn, comma elsewhere stays a separator', () => {
  const r = require('../docs/lib.js').parseBets('BL 06.16 c17,5k\nBL 48,84,C20\nBL 10 ab10,52 ab10');
  assert.deepStrictEqual(r.errors, []);
  const got = r.bets.map((b) => b.number + b.type + b.amount);
  assert.deepStrictEqual(got, ['06C17.5', '16C17.5', '48C20', '84C20', '10AB10', '52AB10']);
});

test('đá D: cả 2 số phải ra 2 số cuối, xác MN × 22, MB × 36, trúng × 620', () => {
  const L = require('../docs/lib.js');
  const days = {
    mb: { date: { d: 1, m: 1, y: 2026 }, stations: [{ name: 'Miền Bắc', board: { DB: ['11122'], G1: ['00034'] } }] },
    mn: { date: { d: 5, m: 1, y: 2026 }, stations: [{ name: 'A', board: { G8: ['12'], DB: ['000023'] } }, { name: 'B', board: { G8: ['12'], DB: ['111112'] } }] },
  };
  const run = (text) => L.checkBets(L.planBets(L.parseBets(text).bets, days).plans);
  const [mb] = run('mb 22.34 d10k');
  assert.strictEqual(mb.cost, 360000);
  assert.strictEqual(mb.win, 6200000);
  const [mn] = run('mn 2d 12 23 d10');
  assert.strictEqual(mn.cost, 440000);
  assert.strictEqual(mn.win, 6200000);
  assert.strictEqual(run('mb 22 99 d10')[0].win, 0);
});

test('khoảng số: 20k29 và "20 đến 29" liệt kê đủ số', () => {
  const L = require('../docs/lib.js');
  const a = L.parseBets('mb 20k29 c20');
  assert.deepStrictEqual(a.bets.map((b) => b.number), ['20', '21', '22', '23', '24', '25', '26', '27', '28', '29']);
  assert.strictEqual(a.bets[0].amount, 20);
  assert.strictEqual(L.parseBets('mb 20 đến 50 ab100').bets.length, 31);
  assert.strictEqual(L.parseBets('mb 05k08 c5').bets[0].number, '05');
  assert.strictEqual(L.parseBets('mb 17 ab100k 30 c5').bets.length, 2);
  assert.ok(L.parseBets('mb 29k20 c5').errors.length > 0);
});
