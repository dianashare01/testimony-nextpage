/* 증언: 다음 페이지 — 홈페이지 관리자 화면
 *
 * 다녀간 수를 보고, 홈페이지 문구를 고칩니다.
 * 관리자 코드는 이 탭에만 잠깐 남고(sessionStorage), 주소에는 절대 넣지 않습니다.
 */

(function () {
  'use strict';

  // 내 컴퓨터에서 확인할 때는 가까이 있는 서버를 씁니다 (wrangler dev)
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = LOCAL ? 'http://127.0.0.1:8787' : 'https://qr-mission-api.jhmonounity.workers.dev';
  var SITE = 'testimony';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var code = '';
  var DATA = null;      // 다녀간 수
  var SAVED = {};       // 지금 저장돼 있는 문구
  var DEFAULTS = {};    // 홈페이지에 원래 적힌 문구

  /* 칸 이름. 없으면 키를 그대로 보여 줍니다. */
  var NAMES = {
    'guide.host': '주최 줄', 'guide.rec': '부제', 'guide.lead': '소개글',
    'venue.1.name': '첫 번째 전시장', 'venue.1.date': '첫 번째 기간',
    'venue.2.name': '두 번째 전시장', 'venue.2.date': '두 번째 기간',
    'notice.title': '관람 전 안내 제목', 'notice.body': '관람 전 안내 본문',
    'hall.host': '주최 줄', 'hall.title': '큰 제목', 'hall.rec': '부제', 'hall.lead': '소개글',
    'rooms.title': '전시실 고르기 제목',
    'soon.title': '준비 중 알림 제목', 'soon.body': '준비 중 알림 본문',
    'footer.copy': '맨 아래 저작권 줄'
  };

  var GROUPS = [
    { t: '전시 안내 화면', is: function (k) { return /^(guide|venue|notice)\./.test(k); } },
    { t: '온라인 전시관 화면', is: function (k) { return /^(hall|rooms)\./.test(k); } },
    { t: '전시실 이름', is: function (k) { return /^room\./.test(k); } },
    { t: '그 밖에', is: function () { return true; } }
  ];

  /* ── 서버 부르기 ─────────────────────────── */

  function api(path, opts) {
    var o = opts || {};
    o.headers = o.headers || {};
    o.headers['X-Admin-Key'] = code;
    return fetch(API + path, o).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok || !d.ok) throw new Error(d && d.error ? d.error : '불러오지 못했습니다');
        return d;
      });
    });
  }

  /* ── 다녀간 수 ───────────────────────────── */

  function sum(rows, page, from) {
    var n = { views: 0, uniq: 0 };
    rows.forEach(function (r) {
      if (page && r.page !== page) return;
      if (from && r.day < from) return;
      n.views += r.views; n.uniq += r.uniq;
    });
    return n;
  }

  function daysAgo(n) {
    return new Date(Date.now() + 9 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
  }

  function nf(n) { return Number(n || 0).toLocaleString('ko-KR'); }

  function drawStats() {
    var rows = DATA.rows;
    var all = {};
    DATA.byPage.forEach(function (r) { all[r.page] = r; });
    var g = function (p) { return all[p] || { views: 0, uniq: 0 }; };

    var today = sum(rows, 'home', DATA.today);
    var week = sum(rows, 'home', daysAgo(6));

    var list = [
      ['오늘 접속', nf(today.views), nf(today.uniq) + '명'],
      ['최근 7일', nf(week.views), nf(week.uniq) + '명'],
      ['홈페이지 전체', nf(g('home').views), nf(g('home').uniq) + '명'],
      ['온라인 전시관', nf(g('hall').views), nf(g('hall').uniq) + '명'],
      ['둘러보기 시작', nf(g('tour').views), nf(g('tour').uniq) + '명']
    ];

    /* 「N명 다녀감」 줄은 뺐습니다.
       전시관·둘러보기는 그날 첫 화면이 언제나 홈이라 이 값이 늘 0이어서,
       보시는 분이 「아무도 안 왔다」로 오해하기 쉬웠습니다.
       사람 수는 아래 「날짜별 다녀간 수」 표에 그대로 남아 있습니다. */
    var box = $('#stats');
    box.innerHTML = '';
    list.forEach(function (it) {
      var d = document.createElement('div');
      d.className = 'stat';
      d.innerHTML = '<div class="k"></div><div class="v"></div>';
      var p = d.children;
      p[0].textContent = it[0];
      p[1].textContent = it[1];
      box.appendChild(d);
    });

    $('#since').textContent = DATA.since
      ? (DATA.since + ' 부터 세고 있습니다')
      : '아직 기록이 없습니다. 홈페이지에 한 번 들어가 보세요.';
  }

  function drawBars() {
    var days = DATA.days;
    var by = {};
    DATA.rows.forEach(function (r) {
      var d = by[r.day] || (by[r.day] = { home: 0, hall: 0, tour: 0 });
      if (d[r.page] !== undefined) d[r.page] += r.views;
    });

    var list = [];
    for (var i = days - 1; i >= 0; i--) {
      var day = daysAgo(i);
      list.push({ day: day, v: (by[day] || {}).home || 0, t: (by[day] || {}).tour || 0 });
    }

    var max = Math.max.apply(null, list.map(function (d) { return d.v; }).concat([1]));
    var box = $('#bars');
    box.innerHTML = '';
    list.forEach(function (d) {
      var b = document.createElement('div');
      b.className = 'b' + (d.day === DATA.today ? ' on' : '');
      b.style.height = Math.max(2, Math.round(d.v / max * 100)) + '%';
      b.dataset.t = d.day.slice(5).replace('-', '/') + ' · 접속 ' + d.v + ' · 둘러보기 ' + d.t;
      box.appendChild(b);
    });

    $('#ax-from').textContent = list[0].day;
    $('#ax-to').textContent = list[list.length - 1].day;
  }

  function roomName(no) {
    return SAVED['room.' + no] || DEFAULTS['room.' + no] || ('전시실 ' + no);
  }

  function drawRooms() {
    var rows = DATA.byPage.filter(function (r) { return r.page.indexOf('room:') === 0; });
    rows.sort(function (a, b) { return a.page < b.page ? -1 : 1; });

    var t = $('#rooms');
    t.innerHTML = '';
    var head = t.insertRow();
    /* 「다녀간 사람」 칸은 뺐습니다 — 전시실에서는 언제나 0으로만 찍힙니다 */
    ['전시실', '열어 본 수'].forEach(function (h) {
      var th = document.createElement('th');
      th.textContent = h;
      head.appendChild(th);
    });

    if (!rows.length) {
      var r = t.insertRow();
      var c = r.insertCell();
      c.colSpan = 2;
      c.textContent = '아직 기록이 없습니다.';
      return;
    }

    rows.forEach(function (r) {
      var no = r.page.slice(5);
      var tr = t.insertRow();
      tr.insertCell().textContent = no + ' · ' + roomName(no);
      tr.insertCell().textContent = nf(r.views);
    });
  }

  /* ── 내려받기 ───────────────────────────────
     화면 위의 「최근 N일」 과 상관없이 언제나 첫날부터 오늘까지 전부 담습니다.
     한 날짜가 한 줄이고, 칸 이름은 화면에 보이는 말 그대로입니다.
     발주처 기준값 표와 나란히 놓고 보려고 누적 칸도 같이 넣었습니다. */

  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  function cell(v) {
    var s = String(v === undefined || v === null ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function weekday(day) {
    var p = day.split('-');
    return WEEK[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()];
  }

  /* 「홈페이지」·「온라인 전시관」·「둘러보기 시작」 칸은 화면 위 카드와 똑같이
     한국어 화면만 셉니다. 영어·일본어·중국어로 열어 본 수는 섞지 않고
     맨 뒤에 따로 두었습니다 — 안 그러면 화면 숫자와 파일 숫자가 달라집니다. */
  function csvText(rows) {
    var by = {};
    var rooms = {};
    var pick = function (day) {
      return by[day] || (by[day] = {
        people: 0, home: 0, hall: 0, tour: 0, homeF: 0, hallF: 0, room: {}
      });
    };

    rows.forEach(function (r) {
      var d = pick(r.day);
      var p = r.page;
      if (p.indexOf('room:') === 0) {
        var no = p.slice(5);
        rooms[no] = true;
        d.room[no] = (d.room[no] || 0) + r.views;
      } else if (p === 'home') { d.home += r.views; d.people += r.uniq; }
      else if (p === 'hall') { d.hall += r.views; }
      else if (p === 'tour') { d.tour += r.views; }
      else if (p.indexOf('home.') === 0) { d.homeF += r.views; }
      else if (p.indexOf('hall.') === 0) { d.hallF += r.views; }
    });

    var nos = Object.keys(rooms).sort();
    var head = ['날짜', '요일', '다녀간 사람', '홈페이지',
      '온라인 전시관', '온라인 전시관 누적', '둘러보기 시작', '전시실 합계'];
    nos.forEach(function (no) { head.push(no + ' · ' + roomName(no)); });
    head.push('외국어 홈페이지', '외국어 전시관');

    var lines = [head.map(cell).join(',')];
    var cum = 0;
    var tot = { people: 0, home: 0, hall: 0, tour: 0, homeF: 0, hallF: 0, rooms: 0, room: {} };

    Object.keys(by).sort().forEach(function (day) {
      var d = by[day];
      var sumRoom = nos.reduce(function (a, no) { return a + (d.room[no] || 0); }, 0);
      cum += d.hall;

      ['people', 'home', 'hall', 'tour', 'homeF', 'hallF'].forEach(function (k) { tot[k] += d[k]; });
      tot.rooms += sumRoom;
      nos.forEach(function (no) { tot.room[no] = (tot.room[no] || 0) + (d.room[no] || 0); });

      var line = [day, weekday(day), d.people, d.home, d.hall, cum, d.tour, sumRoom];
      nos.forEach(function (no) { line.push(d.room[no] || 0); });
      line.push(d.homeF, d.hallF);
      lines.push(line.map(cell).join(','));
    });

    var last = ['합계', '', tot.people, tot.home, tot.hall, '', tot.tour, tot.rooms];
    nos.forEach(function (no) { last.push(tot.room[no] || 0); });
    last.push(tot.homeF, tot.hallF);
    lines.push(last.map(cell).join(','));

    return lines.join('\r\n');
  }

  function csv() {
    var btn = $('#csv');
    var was = btn.textContent;
    btn.disabled = true;
    btn.textContent = '만드는 중…';

    /* 화면에 30일만 띄워 두었어도 파일에는 처음부터 다 넣습니다 */
    api('/api/admin/visits?site=' + SITE + '&days=365').then(function (d) {
      var text = csvText(fold(d).rows);
      var blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '다녀간수_' + DATA.today + '.csv';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }).catch(function (e) {
      alert('내려받지 못했습니다: ' + e.message);
    }).then(function () {
      btn.disabled = false;
      btn.textContent = was;
    });
  }

  /* ── 문구 고치기 ─────────────────────────── */

  function drawEdit() {
    var keys = Object.keys(DEFAULTS);
    Object.keys(SAVED).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });

    var box = $('#edit');
    box.innerHTML = '';

    var used = {};
    GROUPS.forEach(function (g) {
      var mine = keys.filter(function (k) { return !used[k] && g.is(k); });
      mine.forEach(function (k) { used[k] = true; });
      if (!mine.length) return;

      var h = document.createElement('h3');
      h.textContent = g.t;
      box.appendChild(h);

      mine.forEach(function (k) {
        var wrap = document.createElement('label');
        wrap.innerHTML = '<span class="n"></span><span class="k"></span><textarea></textarea>';
        $('.n', wrap).textContent = NAMES[k] || k;
        $('.k', wrap).textContent = k;
        var ta = $('textarea', wrap);
        ta.dataset.k = k;
        ta.value = SAVED[k] || '';
        ta.placeholder = DEFAULTS[k] || '';
        ta.rows = Math.min(6, Math.max(1, Math.ceil((DEFAULTS[k] || '').length / 46)));
        ta.addEventListener('input', function () {
          wrap.classList.toggle('changed', ta.value !== (SAVED[k] || ''));
        });
        box.appendChild(wrap);
      });
    });
  }

  function save() {
    var items = {};
    $$('#edit textarea').forEach(function (ta) {
      var v = ta.value.trim();
      // 원래 문구와 같으면 저장하지 않고 지웁니다 — 나중에 홈페이지를 고쳐도 따라갑니다
      items[ta.dataset.k] = (v === (DEFAULTS[ta.dataset.k] || '')) ? '' : v;
    });

    $('#saved').classList.add('hidden');
    $('#save-err').classList.add('hidden');
    $('#save').disabled = true;

    api('/api/admin/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ site: SITE, items: items })
    }).then(function () {
      SAVED = {};
      Object.keys(items).forEach(function (k) { if (items[k]) SAVED[k] = items[k]; });
      $$('#edit label').forEach(function (l) { l.classList.remove('changed'); });
      $('#saved').textContent = '저장했습니다. 홈페이지를 새로 고치면 보입니다.';
      $('#saved').classList.remove('hidden');
      drawRooms();
    }).catch(function (e) {
      $('#save-err').textContent = e.message;
      $('#save-err').classList.remove('hidden');
    }).then(function () {
      $('#save').disabled = false;
    });
  }

  /* ── 불러오기 ────────────────────────────── */

  function loadDefaults() {
    return fetch('index.html', { cache: 'no-cache' })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        $$('[data-cms]', doc).forEach(function (el) {
          DEFAULTS[el.getAttribute('data-cms')] = el.textContent.trim();
        });
      })
      .catch(function () { /* 못 읽으면 빈칸으로 보여 줍니다 */ });
  }

  /* 손으로 맞춰 둔 값(「…​.manual」)을 제 짝에 합쳐서 한 숫자로 만듭니다.
     화면에는 따로 표시하지 않고, 센 값과 더한 수만 보여 줍니다. */
  function fold(d) {
    if (!d) return d;
    var base = function (p) { return String(p).replace(/\.manual$/, ''); };

    var rows = {};
    (d.rows || []).forEach(function (r) {
      var k = r.day + '|' + base(r.page);
      var g = rows[k] || (rows[k] = { day: r.day, page: base(r.page), views: 0, uniq: 0 });
      g.views += r.views; g.uniq += r.uniq;
    });
    d.rows = Object.keys(rows).sort().map(function (k) { return rows[k]; });

    var pages = {};
    (d.byPage || []).forEach(function (r) {
      var g = pages[base(r.page)] || (pages[base(r.page)] = { page: base(r.page), views: 0, uniq: 0 });
      g.views += r.views; g.uniq += r.uniq;
    });
    d.byPage = Object.keys(pages).map(function (k) { return pages[k]; })
      .sort(function (a, b) { return b.views - a.views; });

    return d;
  }

  function loadAll() {
    var days = Number($('#range').value) || 30;
    return Promise.all([
      api('/api/admin/visits?site=' + SITE + '&days=' + days),
      fetch(API + '/api/content?site=' + SITE).then(function (r) { return r.json(); })
    ]).then(function (res) {
      DATA = fold(res[0]);
      SAVED = (res[1] && res[1].items) || {};
      $('#updated').textContent = new Date().toLocaleString('ko-KR') + ' 기준';
      drawStats();
      drawBars();
      drawRooms();
      drawEdit();
    });
  }

  /* ── 들어가기 ────────────────────────────── */

  function open() {
    $('#login').classList.add('hidden');
    $('#panel').classList.remove('hidden');
  }

  function tryCode(v) {
    code = String(v || '').trim();
    if (!code) return;
    $('#err').classList.add('hidden');
    $('#go').disabled = true;
    loadDefaults()
      .then(loadAll)
      .then(function () {
        try { sessionStorage.setItem('tnp:admin', code); } catch (e) { /* 안 되면 매번 칩니다 */ }
        open();
      })
      .catch(function (e) {
        $('#err').textContent = (e.message === '권한이 없습니다')
          ? '코드가 맞지 않습니다.' : e.message;
        $('#err').classList.remove('hidden');
      })
      .then(function () { $('#go').disabled = false; });
  }

  $('#go').addEventListener('click', function () { tryCode($('#code').value); });
  $('#code').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') tryCode($('#code').value);
  });

  $('#refresh').addEventListener('click', function () { loadAll().catch(function () {}); });
  $('#range').addEventListener('change', function () { loadAll().catch(function () {}); });
  $('#csv').addEventListener('click', csv);
  $('#save').addEventListener('click', save);

  $('#logout').addEventListener('click', function () {
    code = '';
    try { sessionStorage.removeItem('tnp:admin'); } catch (e) { /* 지울 게 없으면 그만 */ }
    location.reload();
  });

  try {
    var kept = sessionStorage.getItem('tnp:admin');
    if (kept) tryCode(kept);
  } catch (e) { /* 저장소를 못 쓰면 코드를 칩니다 */ }
})();
