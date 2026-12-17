(function () {
  const X = window.Xode;
  const $ = (id) => document.getElementById(id);
  const DRAW_WINDOWS = { mn: [16 * 60 + 10, 16 * 60 + 45], mt: [17 * 60 + 10, 17 * 60 + 45], mb: [18 * 60 + 10, 18 * 60 + 40] };
  const ROWS_SOUTH = ['G8', 'G7', 'G6', 'G5', 'G4', 'G3', 'G2', 'G1', 'DB'];
  const ROWS_NORTH = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'];
  const SHORT = { DB: 'ĐB', G1: 'G.1', G2: 'G.2', G3: 'G.3', G4: 'G.4', G5: 'G.5', G6: 'G.6', G7: 'G.7', G8: 'G.8' };

  const state = { region: 'mn', days: {}, dayId: null, station: 0, hits: new Set(), timer: null, loading: {} };

  function setStatus(text, err) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('err', !!err);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function load(region, quiet) {
    if (state.loading[region]) return;
    state.loading[region] = true;
    $('refresh').classList.add('spin');
    if (!quiet) setStatus('Đang tải kết quả…');
    try {
      const res = await fetch('api/feed/' + X.REGIONS[region].feed + '.rss', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const days = X.parseFeed(await res.text(), region);
      if (!days.length) throw new Error('nguồn không có dữ liệu');
      state.days[region] = days;
      if (region === state.region) {
        if (!days.some((d) => d.id === state.dayId)) state.dayId = days[0].id;
        renderAll();
        const t = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        setStatus('Cập nhật lúc ' + t + (inDrawWindow(region) ? ' · đang quay, tự tải lại mỗi 30 giây' : ''));
      }
    } catch (e) {
      if (region === state.region) setStatus('Không tải được kết quả (' + e.message + '). Bấm ↻ để thử lại.', true);
    } finally {
      state.loading[region] = false;
      if (!Object.values(state.loading).some(Boolean)) $('refresh').classList.remove('spin');
    }
  }

  function vnMinutes() {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const h = +parts.find((p) => p.type === 'hour').value;
    const m = +parts.find((p) => p.type === 'minute').value;
    return h * 60 + m;
  }

  function inDrawWindow(region) {
    const [a, b] = DRAW_WINDOWS[region];
    const now = vnMinutes();
    return now >= a && now <= b;
  }

  function schedule() {
    clearInterval(state.timer);
    state.timer = setInterval(() => {
      if (inDrawWindow(state.region) && !document.hidden) load(state.region, true);
    }, 30000);
  }

  function currentDay() {
    return (state.days[state.region] || []).find((d) => d.id === state.dayId);
  }

  function renderSelectors() {
    const days = state.days[state.region] || [];
    $('day').innerHTML = days.map((d) => {
      const label = d.weekday + ', ' + String(d.date.d).padStart(2, '0') + '/' + String(d.date.m).padStart(2, '0') + '/' + d.date.y;
      return '<option value="' + d.id + '"' + (d.id === state.dayId ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
    const day = currentDay();
    const multi = X.REGIONS[state.region].multi;
    $('station-wrap').hidden = !multi;
    $('day').closest('.row').classList.toggle('single', !multi);
    $('all-stations').closest('.check').hidden = !multi;
    if (day && multi) {
      if (state.station >= day.stations.length) state.station = 0;
      $('station').innerHTML = day.stations.map((s, i) => '<option value="' + i + '"' + (i === state.station ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
    }
  }

  function renderBoard() {
    const day = currentDay();
    const table = $('board');
    if (!day) { table.innerHTML = ''; return; }
    const south = X.REGIONS[state.region].multi;
    table.classList.toggle('north', !south);
    const rows = south ? ROWS_SOUTH : ROWS_NORTH;
    $('board-title').textContent = 'Kết quả ' + X.REGIONS[state.region].name + ' ' + String(day.date.d).padStart(2, '0') + '/' + String(day.date.m).padStart(2, '0');
    $('source').href = day.link || '#';
    let html = '';
    if (south) html += '<thead><tr><th></th>' + day.stations.map((s) => '<th>' + esc(s.name) + '</th>').join('') + '</tr></thead>';
    html += '<tbody>';
    for (const key of rows) {
      html += '<tr class="' + key.toLowerCase() + '"><th>' + SHORT[key] + '</th>';
      day.stations.forEach((s, si) => {
        const nums = s.board[key];
        const cell = nums && nums.length
          ? nums.map((n, ni) => '<span class="n' + (state.hits.has(si + ':' + key + ':' + ni) ? ' hit' : '') + '">' + n + '</span>').join('')
          : '<span class="wait">chờ</span>';
        html += '<td>' + cell + '</td>';
      });
      html += '</tr>';
    }
    table.innerHTML = html + '</tbody>';
  }

  function renderPrizes() {
    const table = state.region === 'mb' ? X.PRIZES.north : X.PRIZES.south;
    $('prizes').innerHTML = '<tbody>' + table.map((p) => '<tr><td>' + esc(p.label) + '<br><span class="rule">' + esc(p.rule) + '</span></td><td class="amt">' + X.formatVnd(p.amount) + '</td></tr>').join('') + '</tbody>';
  }

  function renderHint() {
    const digits = X.REGIONS[state.region].digits;
    const sample = digits === 6 ? '123456' : '12345';
    $('ticket-hint').innerHTML = 'Mỗi dòng một vé ' + digits + ' chữ số. Thêm <b>x2</b> nếu có nhiều tờ cùng số, ví dụ <code>' + sample + ' x2</code>.';
    $('tickets').placeholder = sample + '\n' + sample.split('').reverse().join('') + ' x2';
  }

  function renderAll() {
    renderSelectors();
    renderHint();
    renderPrizes();
    runCheck(false);
    renderBoard();
  }

  function highlightTail(number, wins) {
    const len = wins.reduce((m, w) => Math.max(m, w.key === 'KK' || w.key === 'PDB' ? 0 : Math.min(number.length, w.hit.length)), 0);
    if (!len) return esc(number);
    return esc(number.slice(0, number.length - len)) + '<span class="tail">' + esc(number.slice(-len)) + '</span>';
  }

  function runCheck(userAction) {
    const day = currentDay();
    const text = $('tickets').value;
    localStorage.setItem('xode.tickets.' + state.region, text);
    state.hits = new Set();
    const out = $('result');
    if (!text.trim() || !day) { out.innerHTML = ''; return; }
    const digits = X.REGIONS[state.region].digits;
    const { tickets, errors } = X.parseTickets(text, digits);
    const multi = X.REGIONS[state.region].multi;
    const stationIdx = multi && !$('all-stations').checked ? [state.station] : day.stations.map((_, i) => i);
    let total = 0;
    let maybeTotal = 0;
    let html = '';
    for (const t of tickets) {
      let sum = 0;
      const items = [];
      for (const si of stationIdx) {
        const st = day.stations[si];
        if (!st) continue;
        const wins = X.checkTicket(t.number, st.board, state.region);
        for (const w of wins) {
          sum += w.amount * t.qty;
          if (w.maybe) maybeTotal += (w.maybe - w.amount) * t.qty;
          const list = st.board[w.key === 'PDB' || w.key === 'KK' ? 'DB' : w.key] || [];
          list.forEach((n, ni) => { if (n === w.hit) state.hits.add(si + ':' + (w.key === 'PDB' || w.key === 'KK' ? 'DB' : w.key) + ':' + ni); });
          items.push({ station: st.name, w });
        }
      }
      total += sum;
      const allWins = items.map((i) => i.w);
      html += '<div class="ticket"><div class="ticket-head"><span class="ticket-no">' + highlightTail(t.number, allWins) + (t.qty > 1 ? ' <small>× ' + t.qty + ' tờ</small>' : '') + '</span>' +
        '<span class="ticket-sum' + (sum ? '' : ' zero') + '">' + (sum ? X.formatVnd(sum) : 'Không trúng') + '</span></div>';
      if (items.length) {
        html += '<ul>' + items.map((i) => '<li><b>' + esc(i.w.label) + '</b> ' + X.formatVnd(i.w.amount) + (t.qty > 1 ? ' × ' + t.qty : '') +
          ' <span>(' + (multi ? esc(i.station) + ', ' : '') + 'số ' + esc(i.w.hit) + ')</span>' +
          (i.w.maybe ? '<div class="note">Nếu ký hiệu vé trùng ký hiệu trúng đặc biệt: ' + X.formatVnd(i.w.maybe) + ' thay cho ' + X.formatVnd(i.w.amount) + '.</div>' : '') +
          '</li>').join('') + '</ul>';
      }
      html += '</div>';
    }
    const where = multi ? ($('all-stations').checked ? 'tất cả ' + day.stations.length + ' đài' : 'đài ' + (day.stations[state.station] || {}).name) : 'Miền Bắc';
    const head = tickets.length
      ? '<div class="total' + (total ? '' : ' none') + '"><span>' + tickets.reduce((s, t) => s + t.qty, 0) + ' tờ · ' + esc(where) + '</span><strong>' + (total ? X.formatVnd(total) : 'Chưa trúng') + '</strong></div>' +
        (maybeTotal ? '<div class="note">Có thể thêm ' + X.formatVnd(maybeTotal) + ' nếu ký hiệu vé trùng ký hiệu trúng đặc biệt.</div>' : '')
      : '';
    out.innerHTML = head + html + (errors.length ? '<div class="errors">' + errors.map(esc).join('<br>') + '</div>' : '');
    if (userAction) renderBoard();
  }

  function switchRegion(region) {
    state.region = region;
    state.station = 0;
    document.querySelectorAll('.regions button').forEach((b) => b.classList.toggle('on', b.dataset.region === region));
    $('tickets').value = localStorage.getItem('xode.tickets.' + region) || '';
    localStorage.setItem('xode.region', region);
    const days = state.days[region];
    state.dayId = days ? days[0].id : null;
    if (days) renderAll(); else { $('result').innerHTML = ''; $('board').innerHTML = ''; }
    load(region, !!days);
  }

  document.querySelectorAll('.regions button').forEach((b) => b.addEventListener('click', () => switchRegion(b.dataset.region)));
  $('day').addEventListener('change', (e) => { state.dayId = e.target.value; state.station = 0; renderAll(); });
  $('station').addEventListener('change', (e) => { state.station = +e.target.value; runCheck(true); });
  $('all-stations').addEventListener('change', () => runCheck(true));
  $('check').addEventListener('click', () => runCheck(true));
  $('clear').addEventListener('click', () => { $('tickets').value = ''; runCheck(true); $('tickets').focus(); });
  $('tickets').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) runCheck(true); });
  $('refresh').addEventListener('click', () => load(state.region));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && inDrawWindow(state.region)) load(state.region, true); });

  const saved = localStorage.getItem('xode.region');
  const initial = X.REGIONS[saved] ? saved : (vnMinutes() >= 18 * 60 ? 'mb' : vnMinutes() >= 17 * 60 ? 'mt' : 'mn');
  schedule();
  switchRegion(initial);
})();
