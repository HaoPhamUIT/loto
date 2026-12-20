(function (root) {
  const REGIONS = {
    mn: { name: 'Miền Nam', feed: 'mien-nam-xsmn', multi: true, nums: 18 },
    mt: { name: 'Miền Trung', feed: 'mien-trung-xsmt', multi: true, nums: 18 },
    mb: { name: 'Miền Bắc', feed: 'mien-bac-xsmb', multi: false, nums: 27 },
  };

  const PRIZE_ORDER = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
  const PRIZE_LABEL = { DB: 'Đặc biệt', G1: 'Giải nhất', G2: 'Giải nhì', G3: 'Giải ba', G4: 'Giải tư', G5: 'Giải năm', G6: 'Giải sáu', G7: 'Giải bảy', G8: 'Giải tám' };

  const TYPES = ['A', 'B', 'AB', 'C', 'XC'];
  const UNIT = 1000;
  const RATE = 0.7;
  const LO_RATE = 14.4;
  const PAY = { A: 70, B: 70, C: 80, XC: 600 };

  function prizeCount(board) {
    return Object.values(board).reduce((s, a) => s + a.length, 0);
  }

  function getPrize(region, type) {
    const prizes = {
      A: { name: 'Đầu', rule: 'Trùng số giải 8', pay: PAY.A },
      B: { name: 'Đuôi', rule: 'Trùng 2 số cuối giải ĐB', pay: PAY.B },
      AB: { name: 'Đầu đuôi', rule: 'A và B, mỗi bên một lần tiền', pay: PAY.A },
      C: { name: 'Lô', rule: 'Trùng 2 số cuối mọi giải, mỗi lần ra tính một lần', pay: PAY.C },
      XC: { name: 'Xỉu chủ', rule: 'Trùng 3 số cuối giải ĐB', pay: PAY.XC },
    };
    return prizes[type];
  }

  function decodeXml(s) {
    return s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  }

  function tag(xml, name) {
    const m = xml.match(new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>'));
    return m ? decodeXml(m[1]).trim() : '';
  }

  function splitNumbers(s) {
    return s.split('-').map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
  }

  function parseBoard(lines) {
    const board = {};
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const g78 = line.match(/^7:\s*(\d{3})\s*8:\s*(\d{2})\s*$/);
      if (g78) {
        board.G7 = [g78[1]];
        board.G8 = [g78[2]];
        continue;
      }
      const m = line.match(/^(ĐB|DB|\d):\s*(.*)$/);
      if (!m) continue;
      const key = m[1] === 'ĐB' || m[1] === 'DB' ? 'DB' : 'G' + m[1];
      const nums = splitNumbers(m[2]);
      if (nums.length) board[key] = nums;
    }
    return board;
  }

  function parseDescription(desc, multi) {
    if (!multi) return [{ name: 'Miền Bắc', board: parseBoard(desc.split('\n')) }];
    const stations = [];
    const parts = desc.split(/\[([^\]]+)\]/);
    for (let i = 1; i < parts.length; i += 2) {
      stations.push({ name: parts[i].trim(), board: parseBoard(parts[i + 1].split('\n')) });
    }
    return stations;
  }

  function parseDate(item) {
    const link = tag(item, 'link');
    const m = link.match(/ngay-(\d{1,2})-(\d{1,2})-(\d{4})/);
    if (m) return { d: +m[1], m: +m[2], y: +m[3] };
    const t = tag(item, 'title').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/);
    if (t) return { d: +t[1], m: +t[2], y: t[3] ? +t[3] : new Date().getFullYear() };
    return null;
  }

  function parseFeed(xml, region) {
    const multi = REGIONS[region].multi;
    const days = [];
    const re = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = re.exec(xml))) {
      const item = m[1];
      const date = parseDate(item);
      if (!date) continue;
      const title = tag(item, 'title');
      const weekday = (title.match(/\(([^)]+)\)/) || [])[1] || '';
      days.push({
        date,
        id: date.y + '-' + String(date.m).padStart(2, '0') + '-' + String(date.d).padStart(2, '0'),
        weekday,
        link: tag(item, 'link'),
        stations: parseDescription(tag(item, 'description'), multi),
      });
    }
    return days;
  }

  function parseLine(line, lineNo, bets, errors) {
    let region = null;
    const body = line.replace(/\b(MN|MT|MB)\b/gi, (m) => { region = m.toUpperCase(); return ' '; });
    const tokens = body.match(/\d+|[a-zA-Z]+/g) || [];
    let pending = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (/^\d+$/.test(tok)) { pending.push(tok); continue; }
      const type = tok.toUpperCase();
      if (!TYPES.includes(type)) { errors.push('Dòng ' + lineNo + ': không hiểu "' + tok + '"'); pending = []; continue; }
      const amt = tokens[i + 1];
      if (!amt || !/^\d+$/.test(amt)) { errors.push('Dòng ' + lineNo + ': ' + tok + ' thiếu tiền'); pending = []; continue; }
      i++;
      if (!pending.length) { errors.push('Dòng ' + lineNo + ': ' + tok + amt + ' thiếu số'); continue; }
      for (const number of pending) {
        const need = type === 'XC' ? 3 : 2;
        if (number.length !== need) { errors.push('Dòng ' + lineNo + ': ' + number + ' ' + type + ' cần ' + need + ' chữ số'); continue; }
        bets.push({ number, type, amount: +amt, region, line: lineNo });
      }
      pending = [];
    }
    if (pending.length) errors.push('Dòng ' + lineNo + ': ' + pending.join(', ') + ' thiếu loại và tiền');
  }

  function parseBets(text) {
    const bets = [];
    const errors = [];
    text.split(/\n/).forEach((line, i) => { if (line.trim()) parseLine(line, i + 1, bets, errors); });
    return { bets, errors };
  }

  function getAllNumbers(board) {
    const all = [];
    for (const key of PRIZE_ORDER) {
      for (const n of board[key] || []) {
        all.push({ key, num: n });
      }
    }
    return all;
  }

  function headKey(board) {
    return board.G8 ? 'G8' : 'G7';
  }

  function headCount(board) {
    return (board[headKey(board)] || []).length || 1;
  }

  function checkBet(bet, board) {
    const money = bet.amount * UNIT;
    const db = (board.DB || [])[0] || '';
    const wins = [];
    const add = (kind, key, hit, pay) => wins.push({ kind, key, hit, amount: money * pay });
    if (bet.type === 'A' || bet.type === 'AB') {
      const key = headKey(board);
      for (const n of board[key] || []) if (n.slice(-2) === bet.number) add('A', key, n, PAY.A);
    }
    if (bet.type === 'B' || bet.type === 'AB') {
      if (db.slice(-2) === bet.number) add('B', 'DB', db, PAY.B);
    }
    if (bet.type === 'C') {
      for (const item of getAllNumbers(board)) if (item.num.slice(-2) === bet.number) add('C', item.key, item.num, PAY.C);
    }
    if (bet.type === 'XC') {
      if (db.slice(-3) === bet.number) add('XC', 'DB', db, PAY.XC);
    }
    return wins;
  }

  function betCost(bet, board) {
    const money = bet.amount * UNIT;
    const a = headCount(board);
    if (bet.type === 'C') return { cost: money * LO_RATE, how: bet.amount + 'k × ' + LO_RATE };
    if (bet.type === 'A') return { cost: money * a * RATE, how: a > 1 ? bet.amount + 'k × ' + a + ' số giải 7 × ' + RATE : bet.amount + 'k × ' + RATE };
    if (bet.type === 'AB') return { cost: money * (a + 1) * RATE, how: a > 1 ? bet.amount + 'k × (' + a + ' số giải 7 + 1 ĐB) × ' + RATE : bet.amount + 'k × 2 bên × ' + RATE };
    return { cost: money * RATE, how: bet.amount + 'k × ' + RATE };
  }

  function checkBets(bets, stations, region, checkAll, stationIdx) {
    const list = checkAll ? stations : [stations[stationIdx]].filter(Boolean);
    return bets.map((bet) => {
      const r = { bet, stationWins: [], win: 0, cost: 0, how: [] };
      for (const st of list) {
        const c = betCost(bet, st.board);
        r.cost += c.cost;
        r.how.push((list.length > 1 ? st.name + ': ' : '') + c.how);
        const wins = checkBet(bet, st.board);
        if (wins.length) {
          r.stationWins.push({ station: st.name, wins });
          r.win += wins.reduce((s, w) => s + w.amount, 0);
        }
      }
      r.total = r.win - r.cost;
      return r;
    });
  }

  function formatVnd(n) {
    return Math.round(n).toLocaleString('vi-VN') + ' đ';
  }

  const api = { REGIONS, getPrize, TYPES, RATE, PAY, betCost, PRIZE_ORDER, PRIZE_LABEL, parseFeed, parseBoard, parseBets, checkBet, checkBets, getAllNumbers, formatVnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Loto = api;
})(typeof window !== 'undefined' ? window : globalThis);
