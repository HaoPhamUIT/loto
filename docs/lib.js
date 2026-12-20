(function (root) {
  const REGIONS = {
    mn: { name: 'Miền Nam', feed: 'mien-nam-xsmn', multi: true, nums: 18 },
    mt: { name: 'Miền Trung', feed: 'mien-trung-xsmt', multi: true, nums: 18 },
    mb: { name: 'Miền Bắc', feed: 'mien-bac-xsmb', multi: false, nums: 27 },
  };

  const PRIZE_ORDER = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
  const PRIZE_LABEL = { DB: 'Đặc biệt', G1: 'Giải nhất', G2: 'Giải nhì', G3: 'Giải ba', G4: 'Giải tư', G5: 'Giải năm', G6: 'Giải sáu', G7: 'Giải bảy', G8: 'Giải tám' };

  const TYPES = ['A', 'B', 'C', 'XIU_CHU', 'DAU'];

  function getPrize(region, type) {
    const prizes = {
      A: { name: 'Đầu', hit: 600000, cost: 600000 },
      B: { name: 'Đuôi', hit: 70000, cost: 70000 },
      C: { name: 'Lô', hit: 80000, cost: 80000, mult: region === 'mb' ? 21.6 : 14.4 },
      XIU_CHU: { name: 'Xỉu chủ', hit: 600000, cost: 600000 },
      DAU: { name: 'Lô 3 con', hit: 600000, cost: 600000 },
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

  function parseBets(text) {
    const bets = [];
    const errors = [];
    const regionPattern = /^(MN|MT|MB)\s*/i;

    const normalize = text
      .replace(/\.\.|—|–/g, ' ')
      .replace(/_/g, ' ')
      .replace(/(\d)\s*\.\s*(\d)/g, '$1 $2')
      .replace(/,+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const tokens = normalize.split(/\s+/);
    let currentRegion = null;

    for (let i = 0; i < tokens.length; i++) {
      let tok = tokens[i];

      const rm = tok.match(regionPattern);
      if (rm) {
        currentRegion = rm[1].toUpperCase();
        tok = tok.slice(rm[0].length);
        if (!tok) continue;
      }

      const parsed = parseToken(tok, tokens, i, currentRegion);
      if (parsed.bet) {
        bets.push(parsed.bet);
        i = parsed.nextIdx;
      } else if (parsed.error) {
        errors.push(parsed.error);
      }
    }

    return { bets, errors };
  }

  function parseToken(tok, tokens, idx, region) {
    const typeMap = { A: 'A', B: 'B', C: 'C', XC: 'XIU_CHU', C3: 'DAU' };
    const TYPE_PATTERN = /^(A|B|C|XC|C3)$/i;

    const m = tok.match(/^(\d+)([AaBbCcXx]{1,3})?(\d+)?$/);
    if (m) {
      const num = m[1];
      let typeRaw = m[2] ? m[2].toUpperCase() : null;
      const qtyStr = m[3];

      if (typeRaw === 'A') {
        typeRaw = 'A';
      } else if (typeRaw === 'B') {
        typeRaw = 'B';
      } else if (typeRaw === 'C') {
        typeRaw = 'C';
      } else if (typeRaw === 'XC') {
        typeRaw = 'XIU_CHU';
      } else if (typeRaw === 'C3') {
        typeRaw = 'DAU';
      }

      const qty = qtyStr ? Math.max(1, Math.min(999, +qtyStr)) : 1;

      let type = typeRaw || 'B';
      if (!TYPES.includes(type)) type = 'B';

      const numLen = num.length;
      if ((type === 'A' || type === 'B') && numLen !== 2) {
        if (numLen === 3) type = 'C';
        else return { error: tok + ': A/B cần 2 chữ số' };
      }
      if ((type === 'C' || type === 'XIU_CHU' || type === 'DAU') && numLen !== 3) {
        return { error: tok + ': ' + type + ' cần 3 chữ số' };
      }

      return { bet: { number: num, qty, type, region }, nextIdx: idx };
    }

    const simple = tok.match(/^(\d{2,3})$/);
    if (simple) {
      const num = simple[1];
      let type = 'B';
      if (num.length === 3) type = 'C';

      const next = tokens[idx + 1];
      if (next && next.match(TYPE_PATTERN)) {
        let t = next.toUpperCase();
        if (t === 'A') t = 'A';
        else if (t === 'B') t = 'B';
        else if (t === 'C') t = 'C';
        else if (t === 'XC') t = 'XIU_CHU';
        else if (t === 'C3') t = 'DAU';
        if (TYPES.includes(t)) {
          type = t;
          if ((type === 'A' || type === 'B') && num.length !== 2) {
            return { error: num + ' ' + next + ': cần 2 chữ số' };
          }
          if ((type === 'C' || type === 'XIU_CHU' || type === 'DAU') && num.length !== 3) {
            return { error: num + ' ' + next + ': cần 3 chữ số' };
          }
          return { bet: { number: num, qty: 1, type, region }, nextIdx: idx + 1 };
        }
      }

      const qtyMatch = next && next.match(/^(\d+)$/);
      if (qtyMatch) {
        const qty = Math.max(1, Math.min(999, +qtyMatch));
        return { bet: { number: num, qty, type, region }, nextIdx: idx + 1 };
      }

      return { bet: { number: num, qty: 1, type, region }, nextIdx: idx };
    }

    if (tok.match(TYPE_PATTERN)) {
      return { error: null };
    }

    if (tok.match(/^\d+$/)) {
      return { error: tok + ': số không hợp lệ' };
    }

    return { error: tok + ': không đọc được' };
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

    if (bet.type === 'B') {
      const tail = bet.number;
      for (const item of all) {
        if (item.num.length >= 2 && item.num.slice(-2) === tail) {
          wins.push({ key: item.key, hit: item.num, amount: prize.hit });
        }
      }
    } else if (bet.type === 'A') {
      const head = bet.number;
      const db = (board.DB || [])[0];
      if (db && db.length >= 2 && db.slice(0, 2) === head) {
        wins.push({ key: 'DB', hit: db, amount: prize.hit });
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
      const prize = getPrize(region, bet.type);
      const betCost = prize.cost * bet.qty;
      const betResult = { bet, stationWins: [], win: 0, cost: betCost, total: -betCost };

      for (const si of stationList) {
        const st = stations[si];
        if (!st) continue;
        const wins = checkBet(bet, st.board, region);
        if (wins.length > 0) {
          betResult.stationWins.push({ station: st.name, wins });
          const winAmount = wins.reduce((s, w) => s + w.amount, 0) * bet.qty;
          betResult.win += winAmount;
          betResult.total += winAmount;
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
  else root.Xode = api;
})(typeof window !== 'undefined' ? window : globalThis);
