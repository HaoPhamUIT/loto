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

    const normalize = text
      .replace(/\.\.|—|–/g, ' ')
      .replace(/_/g, ' ')
      .replace(/,/g, ' ')
      .replace(/\s*\.\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const tokens = normalize.split(/\s+/);
    let currentRegion = null;
    let lastNumber = null;

    for (let i = 0; i < tokens.length; i++) {
      let tok = tokens[i];

      const rm = tok.match(/^(MN|MT|MB)$/i);
      if (rm) {
        currentRegion = rm[1].toUpperCase();
        continue;
      }

      const parsed = parseToken(tok, tokens, i, currentRegion, lastNumber);
      if (parsed.bets) {
        for (const b of parsed.bets) {
          bets.push(b);
          lastNumber = b.number;
        }
        i = parsed.nextIdx;
      } else if (parsed.error) {
        errors.push(parsed.error);
      }
    }

    return { bets, errors };
  }

  function parseToken(tok, tokens, idx, region, lastNumber) {
    tok = tok.trim();
    if (!tok) return { error: null };

    const regionMatch = tok.match(/^(MN|MT|MB)$/i);
    if (regionMatch) return { error: null };

    const typeOnly = tok.match(/^(A|B|C|XC|C3)$/i);
    if (typeOnly) {
      let type = typeOnly[1].toUpperCase();
      if (type === 'XC') type = 'XIU_CHU';
      if (type === 'C3') type = 'DAU';

      const next = tokens[idx + 1];
      if (next && next.match(/^\d+$/)) {
        const qty = Math.max(1, Math.min(999, +next));
        if (lastNumber) {
          const numLen = lastNumber.length;
          if ((type === 'A' || type === 'B') && numLen !== 2) {
            return { error: tok + ': A/B cần 2 chữ số' };
          }
          if ((type === 'C' || type === 'XIU_CHU' || type === 'DAU') && numLen !== 3) {
            return { error: tok + ': cần 3 chữ số' };
          }
          return { bets: [{ number: lastNumber, qty, type, region }], nextIdx: idx + 1 };
        }
        return { error: tok + ': thiếu số trước loại' };
      }

      if (lastNumber) {
        const numLen = lastNumber.length;
        if ((type === 'A' || type === 'B') && numLen !== 2) {
          return { error: tok + ': A/B cần 2 chữ số' };
        }
        if ((type === 'C' || type === 'XIU_CHU' || type === 'DAU') && numLen !== 3) {
          return { error: tok + ': cần 3 chữ số' };
        }
        return { bets: [{ number: lastNumber, qty: 1, type, region }], nextIdx: idx };
      }
      return { error: tok + ': thiếu số trước loại' };
    }

    const mC3 = tok.match(/^(\d{2,3})C3$/i);
    if (mC3) {
      const num = mC3[1];
      if (num.length === 2) {
        return { bets: [{ number: num, qty: 1, type: 'B', region }], nextIdx: idx };
      }
      return { bets: [{ number: num, qty: 1, type: 'DAU', region }], nextIdx: idx };
    }

    const mXC = tok.match(/^(\d{3})XC$/i);
    if (mXC) {
      return { bets: [{ number: mXC[1], qty: 1, type: 'XIU_CHU', region }], nextIdx: idx };
    }

    const mNumTypeQty = tok.match(/^(\d{2,3})([AaBbCc])(\d+)$/);
    if (mNumTypeQty) {
      const num = mNumTypeQty[1];
      let typeRaw = mNumTypeQty[2].toUpperCase();
      const qty = Math.max(1, Math.min(999, +mNumTypeQty[3]));

      if (typeRaw === 'C' && num.length === 2) {
        return { bets: [{ number: num, qty: 1, type: 'B', region }, { number: lastNumber || '000', qty, type: 'C', region }], nextIdx: idx };
      }

      let type = typeRaw;
      if (type === 'A') type = 'A';
      else if (type === 'B') type = 'B';
      else if (type === 'C') type = 'C';

      if (num.length === 3 && type === 'B') type = 'C';

      return { bets: [{ number: num, qty, type, region }], nextIdx: idx };
    }

    const mCQty = tok.match(/^C(\d+)$/i);
    if (mCQty) {
      const qty = Math.max(1, Math.min(999, +mCQty[1]));
      if (lastNumber) {
        if (lastNumber.length === 3) {
          return { bets: [{ number: lastNumber, qty, type: 'C', region }], nextIdx: idx };
        }
        return { bets: [{ number: lastNumber, qty, type: 'C', region }], nextIdx: idx };
      }
      return { error: tok + ': thiếu số trước loại C' };
    }

    const mTypeQty = tok.match(/^(A|B|XC)(\d+)$/i);
    if (mTypeQty) {
      const qty = Math.max(1, Math.min(999, +mTypeQty[2]));
      let type = mTypeQty[1].toUpperCase();
      if (type === 'XC') type = 'XIU_CHU';
      if (lastNumber) {
        return { bets: [{ number: lastNumber, qty, type, region }], nextIdx: idx };
      }
      return { error: tok + ': thiếu số trước loại' };
    }

    const simple = tok.match(/^(\d{2,3})$/);
    if (simple) {
      const num = simple[1];
      let type = 'B';
      if (num.length === 3) type = 'C';
      return { bets: [{ number: num, qty: 1, type, region }], nextIdx: idx };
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
