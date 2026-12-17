(function (root) {
  const REGIONS = {
    mn: { name: 'Miền Nam', feed: 'mien-nam-xsmn', digits: 6, multi: true },
    mt: { name: 'Miền Trung', feed: 'mien-trung-xsmt', digits: 6, multi: true },
    mb: { name: 'Miền Bắc', feed: 'mien-bac-xsmb', digits: 5, multi: false },
  };

  const PRIZE_ORDER = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
  const PRIZE_LABEL = { DB: 'Đặc biệt', G1: 'Giải nhất', G2: 'Giải nhì', G3: 'Giải ba', G4: 'Giải tư', G5: 'Giải năm', G6: 'Giải sáu', G7: 'Giải bảy', G8: 'Giải tám' };

  const PRIZES = {
    south: [
      { key: 'DB', label: 'Đặc biệt', match: 6, amount: 2000000000, rule: 'Trùng cả 6 số giải đặc biệt' },
      { key: 'PDB', label: 'Phụ đặc biệt', amount: 50000000, rule: 'Trùng 5 số cuối giải đặc biệt, sai số đầu' },
      { key: 'KK', label: 'Khuyến khích', amount: 6000000, rule: 'Trùng số đầu giải đặc biệt, sai đúng 1 trong 5 số còn lại' },
      { key: 'G1', label: 'Giải nhất', match: 5, amount: 30000000, rule: 'Trùng 5 số cuối' },
      { key: 'G2', label: 'Giải nhì', match: 5, amount: 15000000, rule: 'Trùng 5 số cuối' },
      { key: 'G3', label: 'Giải ba', match: 5, amount: 10000000, rule: 'Trùng 5 số cuối' },
      { key: 'G4', label: 'Giải tư', match: 5, amount: 3000000, rule: 'Trùng 5 số cuối' },
      { key: 'G5', label: 'Giải năm', match: 4, amount: 1000000, rule: 'Trùng 4 số cuối' },
      { key: 'G6', label: 'Giải sáu', match: 4, amount: 400000, rule: 'Trùng 4 số cuối' },
      { key: 'G7', label: 'Giải bảy', match: 3, amount: 200000, rule: 'Trùng 3 số cuối' },
      { key: 'G8', label: 'Giải tám', match: 2, amount: 100000, rule: 'Trùng 2 số cuối' },
    ],
    north: [
      { key: 'DB', label: 'Đặc biệt', match: 5, amount: 1000000000, rule: 'Trùng 5 số giải đặc biệt và ký hiệu vé trùng ký hiệu trúng đặc biệt' },
      { key: 'PDB', label: 'Phụ đặc biệt', amount: 25000000, rule: 'Trùng 5 số giải đặc biệt, ký hiệu không trúng' },
      { key: 'G1', label: 'Giải nhất', match: 5, amount: 10000000, rule: 'Trùng 5 số' },
      { key: 'G2', label: 'Giải nhì', match: 5, amount: 5000000, rule: 'Trùng 5 số' },
      { key: 'G3', label: 'Giải ba', match: 5, amount: 1000000, rule: 'Trùng 5 số' },
      { key: 'G4', label: 'Giải tư', match: 4, amount: 400000, rule: 'Trùng 4 số cuối' },
      { key: 'G5', label: 'Giải năm', match: 4, amount: 200000, rule: 'Trùng 4 số cuối' },
      { key: 'G6', label: 'Giải sáu', match: 3, amount: 100000, rule: 'Trùng 3 số cuối' },
      { key: 'G7', label: 'Giải bảy', match: 2, amount: 40000, rule: 'Trùng 2 số cuối' },
      { key: 'KK', label: 'Khuyến khích', amount: 40000, rule: 'Trùng 2 số cuối giải đặc biệt' },
    ],
  };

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

  function parseTickets(text, digits) {
    const tickets = [];
    const errors = [];
    for (const raw of text.split(/\n|,|;/)) {
      const line = raw.trim();
      if (!line) continue;
      const m = line.replace(/\s+/g, ' ').match(/^(\d+)(?:\s*[x×*]\s*(\d+))?$/i);
      if (!m) { errors.push(line + ': không đọc được'); continue; }
      if (m[1].length !== digits) { errors.push(line + ': vé cần đúng ' + digits + ' chữ số'); continue; }
      const qty = m[2] ? Math.max(1, Math.min(999, +m[2])) : 1;
      tickets.push({ number: m[1], qty });
    }
    return { tickets, errors };
  }

  function checkTicket(number, board, region) {
    const north = region === 'mb';
    const table = north ? PRIZES.north : PRIZES.south;
    const byKey = Object.fromEntries(table.map((p) => [p.key, p]));
    const wins = [];
    const db = (board.DB || [])[0];
    for (const p of table) {
      if (!p.match) continue;
      for (const n of board[p.key] || []) {
        if (p.key === 'DB' && north) continue;
        if (n.length >= p.match && number.slice(-p.match) === n.slice(-p.match)) {
          wins.push({ key: p.key, label: p.label, amount: p.amount, hit: n });
        }
      }
    }
    if (db && db.length === number.length) {
      if (north) {
        if (number === db) {
          wins.push({ key: 'PDB', label: 'Đặc biệt / phụ đặc biệt', amount: byKey.PDB.amount, maybe: byKey.DB.amount, hit: db });
        }
        if (number !== db && number.slice(-2) === db.slice(-2)) {
          wins.push({ key: 'KK', label: byKey.KK.label, amount: byKey.KK.amount, hit: db });
        }
      } else if (number !== db) {
        if (number.slice(1) === db.slice(1)) {
          wins.push({ key: 'PDB', label: byKey.PDB.label, amount: byKey.PDB.amount, hit: db });
        } else if (number[0] === db[0]) {
          let diff = 0;
          for (let i = 1; i < db.length; i++) if (number[i] !== db[i]) diff++;
          if (diff === 1) wins.push({ key: 'KK', label: byKey.KK.label, amount: byKey.KK.amount, hit: db });
        }
      }
    }
    return wins;
  }

  function formatVnd(n) {
    return n.toLocaleString('vi-VN') + ' đ';
  }

  const api = { REGIONS, PRIZES, PRIZE_ORDER, PRIZE_LABEL, parseFeed, parseBoard, parseTickets, checkTicket, formatVnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Xode = api;
})(typeof window !== 'undefined' ? window : globalThis);
