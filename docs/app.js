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

  const CORS_PROXY = 'https://corsproxy.io/?key=f0816d11&url=';
  const RSS_BASE = 'https://xskt.com.vn/rss-feed/';

  async function load(region, quiet) {
    if (state.loading[region]) return;
    state.loading[region] = true;
    $('refresh').classList.add('spin');
    if (!quiet) setStatus('Đang tải kết quả…');
    try {
      const feedUrl = RSS_BASE + X.REGIONS[region].feed + '.rss';
      const res = await fetch(CORS_PROXY + encodeURIComponent(feedUrl), { cache: 'no-store' });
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
    const types = ['A', 'B', 'C', 'XIU_CHU', 'DAU'];
    const labels = { A: 'Đầu (2 số đầu ĐB)', B: 'Đuôi (2 số cuối)', C: 'Lô (2 số cuối tất cả)', XIU_CHU: 'Xỉu chủ (3 số cuối ĐB)', DAU: 'Lô 3 con (3 số đầu ĐB)' };
    const rows = types.map((t) => {
      const p = X.getPrize(state.region, t);
      return { label: labels[t], amount: p.hit };
    });
    $('prizes').innerHTML = '<tbody>' + rows.map((p) => '<tr><td>' + esc(p.label) + '</td><td class="amt">' + X.formatVnd(p.amount) + '</td></tr>').join('') + '</tbody>';
  }

  function renderAll() {
    renderSelectors();
    renderPrizes();
    runCheck(false);
    renderBoard();
  }

  function displayTypeName(t) {
    if (t === 'A') return 'Đầu (A)';
    if (t === 'B') return 'Đuôi (B)';
    if (t === 'C') return 'Lô (C)';
    if (t === 'XIU_CHU') return 'Xỉu chủ (XC)';
    if (t === 'DAU') return 'Lô 3 con (C3)';
    return t;
  }

  function runCheck(userAction) {
    const day = currentDay();
    const text = $('bets').value;
    localStorage.setItem('xode.bets.' + state.region, text);
    state.hits = new Set();
    const out = $('result');
    if (!text.trim() || !day) { out.innerHTML = ''; return; }

    const { bets, errors } = X.parseBets(text);
    const multi = X.REGIONS[state.region].multi;
    const checkAll = $('all-stations').checked;
    const stationIdx = state.station;

    const results = X.checkBets(bets, day.stations, state.region, checkAll, stationIdx);

    let totalWin = 0;
    let totalCost = 0;
    let totalPoints = 0;
    const typeStats = {};

    for (const r of results) {
      totalWin += r.total;
      totalCost += r.cost;
      totalPoints += r.bet.qty;
      
      const t = r.bet.type;
      if (!typeStats[t]) typeStats[t] = { count: 0, points: 0, cost: 0, win: 0 };
      typeStats[t].count++;
      typeStats[t].points += r.bet.qty;
      typeStats[t].cost += r.cost;
      typeStats[t].win += r.win;
    }

    let html = '';

    for (const r of results) {
      html += '<div class="ticket"><div class="ticket-head"><span class="ticket-no">' + esc(r.bet.number) + ' <small>' + displayTypeName(r.bet.type) + '</small>' +
        (r.bet.qty > 1 ? ' <small>× ' + r.bet.qty + '</small>' : '') + '</span>' +
        '<span class="ticket-sum' + (r.total > 0 ? ' win' : r.total < 0 ? ' lose' : ' zero') + '">' + (r.total > 0 ? '+' + X.formatVnd(r.total) : r.total < 0 ? '−' + X.formatVnd(Math.abs(r.total)) : '0 đ') + '</span></div>';

      if (r.stationWins.length) {
        html += '<ul>';
        for (const sw of r.stationWins) {
          for (const w of sw.wins) {
            html += '<li><b>' + esc(w.key) + '</b> ' + X.formatVnd(w.amount) +
              (r.bet.qty > 1 ? ' × ' + r.bet.qty : '') +
              ' <span>(' + (multi ? esc(sw.station) + ', ' : '') + 'số ' + esc(w.hit) + ')</span></li>';

            const list = day.stations.find((s) => s.name === sw.station);
            if (list) {
              const nums = list.board[w.key] || [];
              const si = day.stations.indexOf(list);
              nums.forEach((n, ni) => { if (n === w.hit) state.hits.add(si + ':' + w.key + ':' + ni); });
            }
          }
        }
        html += '</ul>';
      }
      html += '</div>';
    }

    const net = totalWin;
    const where = multi ? (checkAll ? 'tất cả ' + day.stations.length + ' đài' : 'đài ' + (day.stations[stationIdx] || {}).name) : 'Miền Bắc';

    let summaryHtml = '';
    if (bets.length) {
      const breakdown = Object.entries(typeStats).map(([t, s]) => {
        const typeName = displayTypeName(t).split(' ')[0];
        return typeName + ': ' + s.points + ' điểm (' + X.formatVnd(s.cost) + ')';
      }).join(' · ');

      summaryHtml = '<div class="total' + (net > 0 ? ' win' : net < 0 ? ' lose' : ' none') + '">' +
        '<div class="total-main"><span>' + totalPoints + ' điểm · ' + esc(where) + '</span><strong>' + (net > 0 ? '+' + X.formatVnd(net) : net < 0 ? '−' + X.formatVnd(Math.abs(net)) : X.formatVnd(0)) + '</strong></div>' +
        '<div class="total-detail">Tổng cược: ' + X.formatVnd(totalCost) + ' · Trúng: ' + X.formatVnd(totalWin + totalCost) + '</div>' +
        '<div class="total-breakdown">' + esc(breakdown) + '</div>' +
        '</div>';
    }

    out.innerHTML = summaryHtml + html + (errors.length ? '<div class="errors">' + errors.map(esc).join('<br>') + '</div>' : '');
    if (userAction) renderBoard();
  }

  function switchRegion(region) {
    state.region = region;
    state.station = 0;
    document.querySelectorAll('.regions button').forEach((b) => b.classList.toggle('on', b.dataset.region === region));
    $('bets').value = localStorage.getItem('xode.bets.' + region) || '';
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
  $('clear').addEventListener('click', () => { $('bets').value = ''; runCheck(true); $('bets').focus(); });
  $('bets').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) runCheck(true); });
  $('refresh').addEventListener('click', () => load(state.region));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && inDrawWindow(state.region)) load(state.region, true); });

  const saved = localStorage.getItem('xode.region');
  const initial = X.REGIONS[saved] ? saved : (vnMinutes() >= 18 * 60 ? 'mb' : vnMinutes() >= 17 * 60 ? 'mt' : 'mn');
  schedule();
  switchRegion(initial);
})();
