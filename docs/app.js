(function () {
  const X = window.Loto;
  const $ = (id) => document.getElementById(id);
  const DRAW_WINDOWS = { mn: [16 * 60 + 10, 16 * 60 + 45], mt: [17 * 60 + 10, 17 * 60 + 45], mb: [18 * 60 + 10, 18 * 60 + 40] };
  const ROWS_SOUTH = ['G8', 'G7', 'G6', 'G5', 'G4', 'G3', 'G2', 'G1', 'DB'];
  const ROWS_NORTH = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'];
  const SHORT = { DB: 'ĐB', G1: 'G.1', G2: 'G.2', G3: 'G.3', G4: 'G.4', G5: 'G.5', G6: 'G.6', G7: 'G.7', G8: 'G.8' };

  const REG = ['mn', 'mt', 'mb'];
  const LABEL = { mn: 'MN', mt: 'MT', mb: 'MB' };
  const state = { view: 'mn', days: {}, dayId: null, picked: false, lastLoad: 0, hits: {}, timer: null, loading: {}, failed: {} };

  function setStatus(text, err) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('err', !!err);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const PROXY = 'https://corsproxy.io/?key=f0816d11&url=';

  async function fetchFeed(url) {
    const res = await fetch(PROXY + encodeURIComponent(url), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (!/<item>/.test(text)) throw new Error('nguồn không có dữ liệu');
    return text;
  }

  const SOURCES = [
    { id: 'daiphat', url: (r) => 'https://xosodaiphat.com/ket-qua-xo-so-' + X.REGIONS[r].feed + '.rss', parse: X.parseFeedDaiPhat },
    { id: 'xskt', url: (r) => 'https://xskt.com.vn/rss-feed/' + X.REGIONS[r].feed + '.rss', parse: X.parseFeed },
  ];

  async function loadSource(src, region, bucket) {
    const url = src.url(region);
    const key = 'loto.feed.' + src.id + '.' + region;
    try {
      const text = await fetchFeed(url + '?t=' + bucket);
      localStorage.setItem(key, text);
      return { days: src.parse(text, region), fresh: true };
    } catch (e) {
      let text = null;
      try { text = await fetchFeed(url); } catch (e2) { text = localStorage.getItem(key); }
      if (!text) return { days: [], fresh: false, error: e.message };
      return { days: src.parse(text, region), fresh: false };
    }
  }

  async function load(region) {
    if (state.loading[region]) return;
    state.loading[region] = true;
    $('refresh').classList.add('spin');
    const bucket = Math.floor(Date.now() / (inDrawWindow(region) ? 30000 : 120000));
    try {
      const got = await Promise.all(SOURCES.map((src) => loadSource(src, region, bucket)));
      const days = X.mergeDays(got.map((g) => g.days));
      if (!days.length) throw new Error(got.map((g) => g.error).filter(Boolean)[0] || 'nguồn không có dữ liệu');
      state.days[region] = days;
      if (got.some((g) => g.fresh)) delete state.failed[region];
      else state.failed[region] = 'đang dùng bản cũ, sẽ tự thử lại';
    } catch (e) {
      state.failed[region] = e.message;
    } finally {
      state.loading[region] = false;
      if (!Object.values(state.loading).some(Boolean)) $('refresh').classList.remove('spin');
      afterLoad();
    }
  }

  function loadAll() {
    state.lastLoad = Date.now();
    setStatus('Đang tải kết quả…');
    REG.forEach((r) => load(r));
  }

  function afterLoad() {
    const ids = dayIds();
    if (ids.length && (!state.picked || !ids.includes(state.dayId))) { state.dayId = ids[0]; state.picked = false; }
    renderAll();
    const failed = Object.entries(state.failed);
    if (failed.length) {
      setStatus('Chưa lấy được bản mới ' + failed.map(([r, m]) => X.REGIONS[r].name + ' (' + m + ')').join(', ') + '. Trang tự thử lại sau 1 phút, hoặc bấm ↻.', true);
    } else if (!Object.values(state.loading).some(Boolean)) {
      const t = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const live = REG.filter(inDrawWindow).map((r) => X.REGIONS[r].name);
      setStatus('Cập nhật lúc ' + t + (live.length ? ' · ' + live.join(', ') + ' đang quay, tự tải lại mỗi 30 giây' : ''));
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
      if (document.hidden) return;
      if (Date.now() - state.lastLoad > 5 * 60000) loadAll();
      else REG.filter((r) => inDrawWindow(r) || (state.failed[r] && Date.now() - state.lastLoad > 60000)).forEach((r) => load(r));
    }, 30000);
  }

  function dayIds() {
    const ids = new Set();
    for (const r of REG) for (const d of state.days[r] || []) ids.add(d.id);
    return [...ids].sort().reverse();
  }

  function dayFor(region) {
    return (state.days[region] || []).find((d) => d.id === state.dayId);
  }

  function renderSelectors() {
    $('day').innerHTML = dayIds().map((id) => {
      const d = REG.map((r) => (state.days[r] || []).find((x) => x.id === id)).find(Boolean);
      const label = d.weekday + ', ' + String(d.date.d).padStart(2, '0') + '/' + String(d.date.m).padStart(2, '0') + '/' + d.date.y;
      return '<option value="' + id + '"' + (id === state.dayId ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
  }

  function renderBoard() {
    document.querySelectorAll('.regions button').forEach((b) => b.classList.toggle('on', b.dataset.region === state.view));
    const day = dayFor(state.view);
    const table = $('board');
    const name = X.REGIONS[state.view].name;
    if (!day) { table.innerHTML = '<tbody><tr><td class="wait">Chưa có kết quả ' + esc(name) + ' ngày này</td></tr></tbody>'; $('board-title').textContent = 'Kết quả ' + name; return; }
    const south = X.REGIONS[state.view].multi;
    const hits = state.hits[state.view] || new Set();
    table.classList.toggle('north', !south);
    const rows = south ? ROWS_SOUTH : ROWS_NORTH;
    $('board-title').textContent = 'Kết quả ' + name + ' ' + String(day.date.d).padStart(2, '0') + '/' + String(day.date.m).padStart(2, '0');
    $('source').href = day.link || '#';
    let html = '';
    if (south) html += '<thead><tr><th></th>' + day.stations.map((s) => '<th>' + esc(s.name) + '</th>').join('') + '</tr></thead>';
    html += '<tbody>';
    for (const key of rows) {
      html += '<tr class="' + key.toLowerCase() + '"><th>' + SHORT[key] + '</th>';
      day.stations.forEach((s, si) => {
        const nums = s.board[key];
        const cell = nums && nums.length
          ? nums.map((n, ni) => '<span class="n' + (hits.has(si + ':' + key + ':' + ni) ? ' hit' : '') + '">' + n + '</span>').join('')
          : '<span class="wait">chờ</span>';
        html += '<td>' + cell + '</td>';
      });
      html += '</tr>';
    }
    table.innerHTML = html + '</tbody>';
  }

  function renderPrizes() {
    const rows = ['A', 'B', 'AB', 'C', 'XC'].map((t) => {
      const p = X.getPrize('mn', t);
      return '<tr><td>' + t + ' · ' + esc(p.name) + '<br><span class="rule">' + esc(p.rule) + '</span></td><td class="amt">× ' + p.pay + '</td></tr>';
    });
    $('prizes').innerHTML = '<tbody>' + rows.join('') + '</tbody>';
  }

  function renderAll() {
    renderSelectors();
    renderPrizes();
    runCheck();
    renderBoard();
  }

  function signed(n) {
    return (n > 0 ? '+' : n < 0 ? '−' : '') + X.formatVnd(Math.abs(n));
  }

  function tone(n) {
    return n > 0 ? ' win' : n < 0 ? ' lose' : ' zero';
  }

  function runCheck() {
    const text = $('bets').value;
    localStorage.setItem('loto.bets', text);
    state.hits = {};
    const out = $('result');
    if (!text.trim() || !state.dayId) { out.innerHTML = ''; return; }

    const parsed = X.parseBets(text);
    const days = { mn: dayFor('mn'), mt: dayFor('mt'), mb: dayFor('mb') };
    const plan = X.planBets(parsed.bets, days);
    const results = X.checkBets(plan.plans);
    const errors = parsed.errors.concat(plan.errors);

    let win = 0;
    let cost = 0;
    const byRegion = {};
    let html = '';
    for (const r of results) {
      win += r.win;
      cost += r.cost;
      const g = byRegion[r.region] || (byRegion[r.region] = { n: 0, cost: 0, win: 0 });
      g.n++;
      g.cost += r.cost;
      g.win += r.win;
      const where = LABEL[r.region] + (r.region === 'mb' ? '' : ' · ' + r.stationNames.join(', '));
      html += '<div class="ticket"><div class="ticket-head"><span class="ticket-no">' + esc(r.bet.number) + ' <small>' + r.bet.type + ' ' + r.bet.amount + 'k · ' + esc(where) + '</small></span>' +
        '<span class="ticket-sum' + tone(-r.total) + '">' + signed(-r.total) + '</span></div>' +
        '<div class="ticket-how">Dòng ' + r.bet.line + ' · Xác ' + X.formatVnd(r.cost) + ' (' + esc(r.how.join('; ')) + ')' + (r.win ? ' · Trúng ' + X.formatVnd(r.win) : ' · Không trúng') + '</div>';
      if (r.stationWins.length) {
        const day = days[r.region];
        const set = state.hits[r.region] || (state.hits[r.region] = new Set());
        html += '<ul>';
        for (const sw of r.stationWins) {
          const si = day.stations.findIndex((s) => s.name === sw.station);
          for (const w of sw.wins) {
            const pay = w.amount / (r.bet.amount * 1000);
            html += '<li><b>' + w.kind + '</b> ' + r.bet.amount + 'k × ' + pay + ' = ' + X.formatVnd(w.amount) +
              ' <span>(' + (r.region === 'mb' ? '' : esc(sw.station) + ', ') + esc(w.key) + ' ' + esc(w.hit) + ')</span></li>';
            (day.stations[si].board[w.key] || []).forEach((n, ni) => { if (n === w.hit) set.add(si + ':' + w.key + ':' + ni); });
          }
        }
        html += '</ul>';
      }
      html += '</div>';
    }

    const net = cost - win;
    const verdict = (n) => (n > 0 ? 'Lời ' : n < 0 ? 'Lỗ ' : 'Hoà ') + X.formatVnd(Math.abs(n));
    const num = (n) => Math.round(n).toLocaleString('vi-VN');
    const row = (label, g) => { const d = g.cost - g.win; return '<tr><th>' + esc(label) + ' <small>' + g.n + ' con</small></th><td>' + num(g.cost) + '</td><td>' + num(g.win) + '</td><td class="v' + tone(d) + '"><small>' + (d > 0 ? 'Lời' : d < 0 ? 'Lỗ' : 'Hoà') + '</small>' + num(Math.abs(d)) + '</td></tr>'; };
    const anyDay = REG.map(dayFor).find(Boolean);
    const dayLabel = anyDay ? anyDay.weekday + ', ' + String(anyDay.date.d).padStart(2, '0') + '/' + String(anyDay.date.m).padStart(2, '0') + '/' + anyDay.date.y : '';
    const split = '<table class="summary"><thead><tr><th>Miền</th><th>Xác</th><th>Trúng</th><th>Lời / lỗ</th></tr></thead><tbody>' +
      REG.filter((r) => byRegion[r]).map((r) => row(X.REGIONS[r].name, byRegion[r])).join('') +
      '</tbody><tfoot>' + row('Tổng', { n: results.length, cost, win }) + '</tfoot></table>';
    const head = results.length
      ? '<div class="total' + (net > 0 ? ' win' : net < 0 ? ' lose' : ' none') + '">' +
        '<div class="total-main"><span>' + results.length + ' con · ' + esc(dayLabel) + '</span><strong>' + verdict(net) + '</strong></div>' +
        '<div class="total-detail">Xác ' + X.formatVnd(cost) + ' − Trúng ' + X.formatVnd(win) + ' = ' + signed(net) + '</div>' +
        split +
        '<div class="total-breakdown">Xác: A, B = cược × 0,7; lô × 14,4 (MB × 21,6); lô 3 con × 11,5. Tổng = xác − trúng. Dương: mình lời; âm: mình lỗ.</div>' +
        '</div>'
      : '';
    out.innerHTML = head + (errors.length ? '<div class="errors">' + errors.map(esc).join('<br>') + '</div>' : '') + html;
    renderBoard();
  }

  document.querySelectorAll('.regions button').forEach((b) => b.addEventListener('click', () => { state.view = b.dataset.region; localStorage.setItem('loto.view', state.view); renderBoard(); }));
  $('day').addEventListener('change', (e) => { state.dayId = e.target.value; state.picked = e.target.selectedIndex > 0; renderAll(); });
  $('check').addEventListener('click', () => runCheck());
  $('clear').addEventListener('click', () => { $('bets').value = ''; runCheck(); $('bets').focus(); });
  $('bets').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) runCheck(); });
  $('refresh').addEventListener('click', loadAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (Date.now() - state.lastLoad > 60000) loadAll();
    else REG.filter(inDrawWindow).forEach((r) => load(r));
  });

  $('bets').value = localStorage.getItem('loto.bets') || localStorage.getItem('xode.bets.mn') || '';
  const savedView = localStorage.getItem('loto.view');
  state.view = X.REGIONS[savedView] ? savedView : (vnMinutes() >= 18 * 60 ? 'mb' : vnMinutes() >= 17 * 60 ? 'mt' : 'mn');
  schedule();
  loadAll();
})();
