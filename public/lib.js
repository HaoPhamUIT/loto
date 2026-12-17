(function (root) {
  const REGIONS = {
    mn: { name: 'Miền Nam', feed: 'mien-nam-xsmn', multi: true, nums: 18 },
    mt: { name: 'Miền Trung', feed: 'mien-trung-xsmt', multi: true, nums: 18 },
    mb: { name: 'Miền Bắc', feed: 'mien-bac-xsmb', multi: false, nums: 27 },
  };

  const PRIZE_ORDER = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
  const PRIZE_LABEL = { DB: 'Đặc biệt', G1: 'Giải nhất', G2: 'Giải nhì', G3: 'Giải ba', G4: 'Giải tư', G5: 'Giải năm', G6: 'Giải sáu', G7: 'Giải bảy', G8: 'Giải tám' };

  const TYPES = ['AB', 'C', 'XIU_CHU', 'DAU'];

  function getPrize(region, type) {
    const base = {
      AB: { name: '2 con', hit: 70000, mult: 0.7 },
      C: { name: '3 con', hit: 80000, mult: region === 'mb' ? (72 / 5) * 1.5 : (72 / 5) },
      XIU_CHU: { name: 'Xỉu chủ', hit: 600000, mult: 600 },
      DAU: { name: '3 con đầu', hit: 600000, mult: 600 },
    };
    return base[type];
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

  function parseBets(text) {
    const bets = [];
    const errors = [];
    const typeMap = { 'XIU_CHU': 'XIU_CHU', 'DAU': 'DAU' };
    for (const raw of text.split(/\n|,|;/)) {
      const line = raw.trim();
      if (!line) continue;
      const m = line.replace(/\s+/g, ' ').match(/^(\d+)(?:\s*[x×*]\s*(\d+))?\s*([a-zA-Z0-9_]+)?$/i);
      if (!m) { errors.push(line + ': không đọc được'); continue; }
      const number = m[1];
      const qty = m[2] ? Math.max(1, Math.min(999, +m[2])) : 1;
      let type = (m[3] || 'AB').toUpperCase();
      if (type === 'X' + 'C' || type === 'XIU') type = 'XIU_CHU';
      if (type === 'C' + '3' || type === 'DAU') type = 'DAU';
      if (!TYPES.includes(type)) { errors.push(line + ': loại không hợp lệ (AB, C, XC, C3)'); continue; }
      if (type === 'AB' && number.length !== 2) { errors.push(line + ': AB cần 2 chữ số'); continue; }
      if ((type === 'C' || type === 'XIU_CHU' || type === 'DAU') && number.length !== 3) { errors.push(line + ': ' + type + ' cần 3 chữ số'); continue; }
      bets.push({ number, qty, type });
    }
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

  function checkBet(bet, board, region) {
    const prize = getPrize(region, bet.type);
    const wins = [];
    const all = getAllNumbers(board);

    if (bet.type === 'AB') {
      const tail = bet.number;
      for (const item of all) {
        if (item.num.length >= 2 && item.num.slice(-2) === tail) {
          wins.push({ key: item.key, hit: item.num, amount: prize.hit });
        }
      }
    } else if (bet.type === 'C') {
      const tail = bet.number;
      for (const item of all) {
        if (item.num.length >= 3 && item.num.slice(-3) === tail) {
          wins.push({ key: item.key, hit: item.num, amount: prize.hit });
        }
      }
    } else if (bet.type === 'XIU_CHU') {
      const db = (board.DB || [])[0];
      if (db && db.length >= 3 && db.slice(-3) === bet.number) {
        wins.push({ key: 'DB', hit: db, amount: prize.hit });
      }
    } else if (bet.type === 'DAU') {
      const db = (board.DB || [])[0];
      if (db && db.length >= 3 && db.slice(0, 3) === bet.number) {
        wins.push({ key: 'DB', hit: db, amount: prize.hit });
      }
    }

    return wins;
  }

  function checkBets(bets, stations, region, checkAll, stationIdx) {
    const results = [];
    const stationList = checkAll ? stations.map((_, i) => i) : [stationIdx];

    for (const bet of bets) {
      const betResult = { bet, stationWins: [], total: 0 };
      for (const si of stationList) {
        const st = stations[si];
        if (!st) continue;
        const wins = checkBet(bet, st.board, region);
        if (wins.length > 0) {
          betResult.stationWins.push({ station: st.name, wins });
          betResult.total += wins.reduce((s, w) => s + w.amount, 0) * bet.qty;
        }
      }
      results.push(betResult);
    }

    return results;
  }

  function formatVnd(n) {
    return n.toLocaleString('vi-VN') + ' đ';
  }

  const api = { REGIONS, getPrize, TYPES, PRIZE_ORDER, PRIZE_LABEL, parseFeed, parseBoard, parseBets, checkBet, checkBets, getAllNumbers, formatVnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Loto = api;
})(typeof window !== 'undefined' ? window : globalThis);
