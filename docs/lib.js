(function (root) {
  const REGIONS = {
    mn: { name: 'Miền Nam', feed: 'mien-nam-xsmn', multi: true, nums: 18 },
    mt: { name: 'Miền Trung', feed: 'mien-trung-xsmt', multi: true, nums: 18 },
    mb: { name: 'Miền Bắc', feed: 'mien-bac-xsmb', multi: false, nums: 27 },
  };

  const PRIZE_ORDER = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
  const PRIZE_LABEL = { DB: 'Đặc biệt', G1: 'Giải nhất', G2: 'Giải nhì', G3: 'Giải ba', G4: 'Giải tư', G5: 'Giải năm', G6: 'Giải sáu', G7: 'Giải bảy', G8: 'Giải tám' };

  const TYPES = ['A', 'B', 'AB', 'C', 'XC', 'D'];
  const UNIT = 1000;
  const RATE = 0.7;
  const LO_RATE = 14.4;
  const LO_RATE_MB = 21.6;
  const LO3_RATE = 11.5;
  const PAY_LO3 = 620;
  const DA_RATE = 22;
  const DA_RATE_MB = 36;
  const PAY_DA = 620;
  const PAY = { A: 70, B: 70, C: 80, XC: 600 };

  function prizeCount(board) {
    return Object.values(board).reduce((s, a) => s + a.length, 0);
  }

  function getPrize(region, type) {
    const prizes = {
      A: { name: 'Đầu', rule: 'Trùng số giải 8 (MB: 4 số giải 7). 3 con: giải 7 (MB: 3 số giải 6), trúng × 600', pay: PAY.A },
      B: { name: 'Đuôi', rule: 'Trùng 2 số cuối giải ĐB. 3 con: 3 số cuối ĐB, trúng × 600', pay: PAY.B },
      AB: { name: 'Đầu đuôi', rule: 'A và B, mỗi bên một lần tiền', pay: PAY.A },
      C: { name: 'Lô', rule: 'Trùng 2 số cuối mọi giải, mỗi lần ra tính một lần', pay: PAY.C },
      D: { name: 'Đá', rule: 'Cặp 2 số, cả 2 cùng ra 2 số cuối ở các giải mới trúng, trúng × 620 (xác MN/MT × 22, MB × 36)', pay: PAY_DA },
      XC: { name: 'Xỉu chủ', rule: 'Như AB 3 con: giải 7 và 3 số cuối ĐB, trúng × 600', pay: PAY.XC },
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

  const WEEKDAY = { 'chu nhat': 'Chủ Nhật', 'cn': 'Chủ Nhật', 'thu 2': 'Thứ Hai', 'thu 3': 'Thứ Ba', 'thu 4': 'Thứ Tư', 'thu 5': 'Thứ Năm', 'thu 6': 'Thứ Sáu', 'thu 7': 'Thứ Bảy' };

  function parseBoardInline(text) {
    const board = {};
    const re = /(G\.?\s*(\d)|ĐB\d?|DB\d?)\s*:\s*([\d\s-]*)/g;
    let m;
    while ((m = re.exec(text))) {
      const key = m[2] ? 'G' + m[2] : 'DB';
      const nums = m[3].split('-').map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
      if (nums.length) board[key] = nums;
    }
    return board;
  }

  function parseFeedDaiPhat(xml, region) {
    const multi = REGIONS[region].multi;
    const days = [];
    const re = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = re.exec(xml))) {
      const item = m[1];
      const dm = (tag(item, 'pubDate') + ' ' + tag(item, 'link')).match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
      if (!dm) continue;
      const date = { d: +dm[1], m: +dm[2], y: +dm[3] };
      const wd = (tag(item, 'title').match(/\(([^)]+)\)/) || [])[1] || '';
      const desc = tag(item, 'description');
      const stations = [];
      if (multi) {
        const parts = desc.split(/\[([^\]]+)\]/);
        for (let i = 1; i < parts.length; i += 2) stations.push({ name: parts[i].trim(), board: parseBoardInline(parts[i + 1]) });
      } else {
        stations.push({ name: 'Miền Bắc', board: parseBoardInline(desc) });
      }
      days.push({
        date,
        id: date.y + '-' + String(date.m).padStart(2, '0') + '-' + String(date.d).padStart(2, '0'),
        weekday: WEEKDAY[norm(wd).trim()] || wd,
        link: tag(item, 'link'),
        stations,
      });
    }
    return days;
  }

  function dayFill(day) {
    return day.stations.reduce((s, st) => s + prizeCount(st.board), 0);
  }

  function mergeDays(lists) {
    const by = {};
    for (const list of lists) for (const d of list || []) if (!by[d.id] || dayFill(d) > dayFill(by[d.id])) by[d.id] = d;
    return Object.values(by).sort((a, b) => (a.id < b.id ? 1 : -1));
  }

  const TYPE_WORDS = { a: 'A', b: 'B', ab: 'AB', c: 'C', lo: 'C', xc: 'XC', d: 'D' };
  const ALIAS = {
    tp: ['hochiminh', 'tphcm'], hcm: ['hochiminh', 'tphcm'], sg: ['hochiminh', 'tphcm'],
    dl: ['dalat', 'lamdong'], dalat: ['dalat', 'lamdong'], ld: ['lamdong', 'dalat'],
    hue: ['thuathienhue', 'hue', 'thanhphohue'], tth: ['thuathienhue', 'thanhphohue', 'hue'],
    dng: ['danang'], dno: ['daknong'], dlk: ['daklak'], bdi: ['binhdinh'], bth: ['binhthuan'],
    qng: ['quangngai'], qna: ['quangnam'], qnm: ['quangnam'],
  };
  const MAIN = {
    mn: ['tg', 'hcm', 'bt', 'dn', 'tn', 'vl', 'hcm'],
    mt: ['kh', 'tth', 'dlk', 'dng', 'bdi', 'gl', 'dng'],
  };

  function norm(s) {
    return String(s).replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function compact(name) {
    return norm(name).replace(/[^a-z]/g, '');
  }

  function initials(name) {
    return norm(name).split(/[^a-z]+/).filter(Boolean).map((w) => w[0]).join('');
  }

  function stationMatches(tok, name) {
    const c = compact(name);
    return initials(name) === tok || c === tok || (tok.length >= 4 && c.startsWith(tok)) || (ALIAS[tok] || []).includes(c);
  }

  function parseLine(raw, lineNo, bets, errors) {
    const range = (all, pre, x, y) => {
      const n1 = +x;
      const n2 = +y;
      if (x.length !== y.length || n1 > n2) { errors.push('Dòng ' + lineNo + ': ' + x + ' đến ' + y + ' không hợp lệ'); return pre + ' '; }
      const list = [];
      for (let n = n1; n <= n2; n++) list.push(String(n).padStart(x.length, '0'));
      return pre + ' ' + list.join(' ') + ' ';
    };
    const s = norm(raw)
      .replace(/(^|[^a-z\d])(\d{2,3})(?:k|\s+(?:den|toi)\s+)(\d{2,3})(?!\d)(?![a-z])/g, (m, pre, x, y) => range(m, pre, x, y))
      .replace(/(^|[^a-z])((?:ab|xc|lo|a|b|c|d)\s*\d+),(\d)(?!\d)/g, '$1$2_$3')
      .replace(/(^|[^\d])(\d)\s*(?:dai|d)(?![a-z])/g, '$1 @all$2 ')
      .replace(/(^|[^\d])(\d)\s*phu(?![a-z])/g, '$1 @phu$2 ')
      .replace(/(\d)\s*(?:k|n|ngan|nghin)(?![a-z])/g, '$1 ');
    const tokens = s.match(/@[a-z]+\d|\d+(?:_\d)?|[a-z]+/g) || [];
    const regions = [];
    for (const t of tokens) if (/^(mn|mt|mb)$/.test(t) && !regions.includes(t.toUpperCase())) regions.push(t.toUpperCase());
    const region = regions[0] || null;
    const err = (m) => errors.push('Dòng ' + lineNo + ': ' + m);
    let scope = null;
    let collecting = false;
    let pending = [];
    let group = [];
    let afterAmount = false;
    const flush = () => {
      if (pending.length) err(pending.join(', ') + ' thiếu loại và tiền');
      pending = [];
    };
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (/^(mn|mt|mb)$/.test(tok)) continue;
      if (/^\d+$/.test(tok)) {
        if (afterAmount) { group = []; afterAmount = false; }
        collecting = false;
        pending.push(tok);
        continue;
      }
      const type = TYPE_WORDS[tok];
      if (type) {
        collecting = false;
        const amt = tokens[i + 1];
        if (!amt || !/^\d+(_\d)?$/.test(amt)) { err(tok.toUpperCase() + ' thiếu tiền'); pending = []; afterAmount = false; continue; }
        i++;
        let nums;
        if (pending.length) { nums = pending; pending = []; }
        else if (afterAmount && group.length) nums = group;
        else { err(tok.toUpperCase() + amt + ' thiếu số'); continue; }
        if (type === 'D') {
          if (nums.length !== 2 || nums.some((n) => n.length !== 2)) { err('Đá cần đúng 2 số 2 chữ số: ' + nums.join(' ')); group = []; afterAmount = false; continue; }
          bets.push({ number: nums.join('-'), numbers: nums, type, amount: +amt.replace('_', '.'), region, regions, stations: scope, line: lineNo });
          group = [];
          afterAmount = false;
          continue;
        }
        group = nums;
        afterAmount = true;
        for (const number of nums) {
          const ok = type === 'XC' ? number.length === 3 : number.length === 2 || number.length === 3;
          if (!ok) { err(number + ' ' + type + ' cần ' + (type === 'XC' ? '3' : '2 hoặc 3') + ' chữ số'); continue; }
          bets.push({ number, type, amount: +amt.replace('_', '.'), region, regions, stations: scope, line: lineNo });
        }
        continue;
      }
      flush();
      afterAmount = false;
      group = [];
      if (!collecting) { scope = []; collecting = true; }
      scope.push(tok);
    }
    flush();
  }

  function matchNames(named, stations) {
    const idx = [];
    const missing = [];
    const ambiguous = [];
    for (let i = 0; i < named.length; i++) {
      let done = false;
      for (let j = Math.min(named.length - 1, i + 3); j > i && !done; j--) {
        const joined = named.slice(i, j + 1).join('');
        const hit = stations.findIndex((st) => compact(st.name) === joined || (ALIAS[joined] || []).includes(compact(st.name)));
        if (hit >= 0) { idx.push(hit); i = j; done = true; }
      }
      if (done) continue;
      const found = stations.map((st, k) => (stationMatches(named[i], st.name) ? k : -1)).filter((k) => k >= 0);
      if (found.length === 1) idx.push(found[0]);
      else if (found.length > 1) ambiguous.push(named[i]);
      else missing.push(named[i]);
    }
    return { idx, missing, ambiguous };
  }

  function resolveStations(selectors, stations, date, region) {
    const idx = new Set();
    const missing = [];
    const errors = [];
    const dow = date ? new Date(date.y, date.m - 1, date.d).getDay() : -1;
    for (const sel of selectors) {
      const all = sel.match(/^@all(\d)$/);
      const phu = sel.match(/^@phu(\d)$/);
      if (all) {
        if (+all[1] !== stations.length) errors.push(all[1] + ' đài nhưng ngày này có ' + stations.length + ' đài');
        else stations.forEach((_, i) => idx.add(i));
      } else if (phu) {
        const code = (MAIN[region] || [])[dow];
        const main = code ? stations.findIndex((st) => stationMatches(code, st.name)) : -1;
        const others = stations.map((_, i) => i).filter((i) => i !== main);
        if (main < 0) errors.push(phu[1] + ' phụ: không xác định được đài chính');
        else if (others.length !== +phu[1]) errors.push(phu[1] + ' phụ nhưng ngày này có ' + others.length + ' đài phụ');
        else others.forEach((i) => idx.add(i));
      }
    }
    const m = matchNames(selectors.filter((x) => x[0] !== '@'), stations);
    m.idx.forEach((i) => idx.add(i));
    missing.push(...m.missing);
    for (const t of m.ambiguous) errors.push('"' + t + '" trùng nhiều đài');
    return { idx: [...idx].sort((a, b) => a - b), missing, errors };
  }

  function guessRegion(named, days) {
    const score = (r) => (days[r] ? matchNames(named, days[r].stations) : { idx: [], missing: named });
    return ['mn', 'mt'].find((r) => days[r] && !score(r).missing.length) || ['mn', 'mt'].find((r) => score(r).idx.length) || null;
  }

  function planBets(bets, days) {
    const plans = [];
    const errors = [];
    for (const bet of bets) {
      const where = 'Dòng ' + bet.line + ': ';
      const named = (bet.stations || []).filter((x) => x[0] !== '@');
      let region = bet.region ? bet.region.toLowerCase() : null;
      if (!region && named.length) {
        region = guessRegion(named, days);
        if (!region) { errors.push(where + 'không có đài ' + named.join(', ') + ' trong ngày này'); continue; }
      }
      if (!bet.stations && bet.regions && bet.regions.length) {
        for (const rg of bet.regions.map((x) => x.toLowerCase())) {
          const d = days[rg];
          if (!d) errors.push(where + 'chưa có kết quả ' + REGIONS[rg].name + ' ngày này');
          else if (rg === 'mb' && bet.type === 'C' && bet.number.length === 3) errors.push(where + bet.number + ': Miền Bắc không nhận lô 3 con');
          else plans.push({ bet, region: rg, stations: d.stations });
        }
        continue;
      }
      if (!region && bet.stations) region = 'mn';
      if (!region) { errors.push(where + 'chưa ghi đài hoặc miền'); continue; }
      const day = days[region];
      if (!day) { errors.push(where + 'chưa có kết quả ' + REGIONS[region].name + ' ngày này'); continue; }
      if (region === 'mb' && bet.type === 'C' && bet.number.length === 3) { errors.push(where + bet.number + ': Miền Bắc không nhận lô 3 con'); continue; }
      if (region === 'mb') { plans.push({ bet, region, stations: day.stations }); continue; }
      if (!bet.stations) { errors.push(where + 'chưa ghi đài ' + REGIONS[region].name); continue; }
      const r = resolveStations(bet.stations, day.stations, day.date, region);
      for (const e of r.errors) errors.push(where + e);
      if (r.missing.length) errors.push(where + 'không có đài ' + r.missing.join(', ') + ' ở ' + REGIONS[region].name + ' ngày này');
      if (r.idx.length) plans.push({ bet, region, stations: r.idx.map((i) => day.stations[i]) });
    }
    return { plans, errors: [...new Set(errors)] };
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

  function headKey(board, len) {
    if (len === 3) return board.G8 ? 'G7' : 'G6';
    return board.G8 ? 'G8' : 'G7';
  }

  function headCount(board, len) {
    return (board[headKey(board, len)] || []).length || 1;
  }

  function headPay(len) {
    return len === 3 ? PAY.XC : PAY.A;
  }

  function checkBet(bet, board) {
    const money = bet.amount * UNIT;
    if (bet.type === 'D') {
      const all = getAllNumbers(board).map((x) => x.num.slice(-2));
      const [x, y] = bet.numbers;
      const times = Math.min(all.filter((n) => n === x).length, all.filter((n) => n === y).length);
      return times ? [{ kind: 'D', key: 'Lô', hit: bet.number, amount: money * PAY_DA * times }] : [];
    }
    const db = (board.DB || [])[0] || '';
    const wins = [];
    const add = (kind, key, hit, pay) => wins.push({ kind, key, hit, amount: money * pay });
    if (bet.type === 'A' || bet.type === 'AB' || bet.type === 'XC') {
      const len = bet.number.length;
      const key = headKey(board, len);
      for (const n of board[key] || []) if (n.slice(-len) === bet.number) add('A', key, n, headPay(len));
    }
    if (bet.type === 'B' || bet.type === 'AB' || bet.type === 'XC') {
      const len = bet.number.length;
      if (db.slice(-len) === bet.number) add('B', 'DB', db, len === 3 ? PAY.XC : PAY.B);
    }
    if (bet.type === 'C') {
      const len = bet.number.length;
      for (const item of getAllNumbers(board)) {
        if (item.num.length < len) continue;
        if (item.num.slice(-len) === bet.number) add(len === 3 ? 'C3' : 'C', item.key, item.num, len === 3 ? PAY_LO3 : PAY.C);
      }
    }
    return wins;
  }

  function betCost(bet, board) {
    const money = bet.amount * UNIT;
    const len = bet.number.length;
    const a = headCount(board, len);
    const g = 'giải ' + headKey(board, len).slice(1);
    const lo = board.G8 ? LO_RATE : LO_RATE_MB;
    const k = RATE;
    if (bet.type === 'D') {
      const r = board.G8 ? DA_RATE : DA_RATE_MB;
      return { cost: money * r, how: bet.amount + 'k × ' + r + ' (đá)' };
    }
    if (bet.type === 'C' && len === 3) return { cost: money * LO3_RATE, how: bet.amount + 'k × ' + LO3_RATE + ' (lô 3 con)' };
    if (bet.type === 'C') return { cost: money * lo, how: bet.amount + 'k × ' + lo };
    if (bet.type === 'A') return { cost: money * a * k, how: a > 1 ? bet.amount + 'k × ' + a + ' số ' + g + ' × ' + k : bet.amount + 'k × ' + k };
    if (bet.type === 'AB' || bet.type === 'XC') return { cost: money * (a + 1) * k, how: a > 1 ? bet.amount + 'k × (' + a + ' số ' + g + ' + 1 ĐB) × ' + k : bet.amount + 'k × 2 bên × ' + k };
    return { cost: money * k, how: bet.amount + 'k × ' + k };
  }


  function checkBets(plans) {
    return plans.map(({ bet, region, stations: list }) => {
      const r = { bet, region, stationNames: list.map((st) => st.name), stationWins: [], win: 0, cost: 0, how: [] };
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

  const api = { parseFeedDaiPhat, mergeDays, planBets, resolveStations, REGIONS, getPrize, TYPES, RATE, PAY, betCost, PRIZE_ORDER, PRIZE_LABEL, parseFeed, parseBoard, parseBets, checkBet, checkBets, getAllNumbers, formatVnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Loto = api;
})(typeof window !== 'undefined' ? window : globalThis);
