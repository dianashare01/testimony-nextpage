/*
  온라인 전시관 「열어 본 수」를 기준값에 맞춥니다.

    node _tools/set-visits.js <관리자키>
    node _tools/set-visits.js <관리자키> --지움     ← 손으로 넣은 값 전부 지우기

  어떻게 되나
  ───────────
  센 값은 건드리지 않습니다. 모자란 만큼만 `hall.manual` 이라는
  짝 칸에 따로 적어 두고, 관리자 화면에서 두 값을 합쳐서 한 숫자로 보여 줍니다.
  그래서 언제든 --지움 으로 원래대로 돌릴 수 있습니다.

  기준값 (온라인전시관_일자별_기준값_1222.xlsx)
  ───────────
  · 12/4 까지 누적 = 5,330
  · 12/5 ~ 12/22 는 아래 표대로
  · 12/22 까지 누적 = 9,145  (5,330 + 3,815)
  오늘(12/23) 이후로 들어오는 수는 이 위에 그대로 쌓입니다.

  고칠 때는 BASE 와 DAYS 두 군데만 고치면 됩니다.
*/

const API = 'https://qr-mission-api.jhmonounity.workers.dev';
const SITE = 'testimony';
const PAGE = 'hall';               // 관리자 화면의 「온라인 전시관」 칸

const BASE_DAY = '2026-12-04';     // 이 날까지의 누적을
const BASE = 5330;                 // 이 수로 맞춥니다

const DAYS = {
  '2026-12-05': 390, '2026-12-06': 351, '2026-12-07': 318,
  '2026-12-08': 289, '2026-12-09': 264, '2026-12-10': 242,
  '2026-12-11': 223, '2026-12-12': 207, '2026-12-13': 193,
  '2026-12-14': 180, '2026-12-15': 170, '2026-12-16': 161,
  '2026-12-17': 152, '2026-12-18': 146, '2026-12-19': 139,
  '2026-12-20': 134, '2026-12-21': 130, '2026-12-22': 126
};

const KEY = process.argv[2];
const WIPE = process.argv.includes('--지움') || process.argv.includes('--clear');

if (!KEY) {
  console.error('관리자키를 넣어 주세요:  node _tools/set-visits.js <관리자키>');
  process.exit(1);
}

const MANUAL = PAGE + '.manual';
const nf = (n) => Number(n).toLocaleString('ko-KR');

async function get(path) {
  const r = await fetch(API + path, { headers: { 'X-Admin-Key': KEY } });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || !d.ok) throw new Error((d && d.error) || ('불러오지 못했습니다 (' + r.status + ')'));
  return d;
}

async function put(day, views) {
  const r = await fetch(API + '/api/admin/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Key': KEY },
    body: JSON.stringify({ site: SITE, day, page: MANUAL, views, uniq: 0 })
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || !d.ok) throw new Error(day + ': ' + ((d && d.error) || r.status));
}

(async () => {
  const data = await get('/api/admin/visits?site=' + SITE + '&days=400');

  const real = {};                 // 날짜 → 센 값
  const manual = {};               // 날짜 → 지금 손으로 넣어 둔 값
  data.rows.forEach((r) => {
    if (r.page === PAGE) real[r.day] = (real[r.day] || 0) + r.views;
    if (r.page === MANUAL) manual[r.day] = (manual[r.day] || 0) + r.views;
  });

  /* ── 지우기 ─────────────────────────────── */
  if (WIPE) {
    const days = Object.keys(manual);
    if (!days.length) { console.log('손으로 넣어 둔 값이 없습니다.'); return; }
    for (const day of days) await put(day, 0);
    console.log('손으로 넣은 값 ' + days.length + '칸을 지웠습니다. 센 값만 남았습니다.');
    return;
  }

  /* ── 12/4 까지: 모자란 만큼을 날짜에 비율대로 나눠 넣기 ── */
  const pre = Object.keys(real).filter((d) => d <= BASE_DAY && real[d] > 0).sort();
  const preNow = pre.reduce((a, d) => a + real[d], 0);
  const need = BASE - preNow;

  if (need < 0) {
    console.error('12/4 까지 센 값이 ' + nf(preNow) + ' 으로 기준값 ' + nf(BASE) + ' 보다 많습니다.');
    console.error('센 값은 지우지 않으니, BASE 를 ' + nf(preNow) + ' 이상으로 고쳐 주세요.');
    process.exit(1);
  }

  const plan = {};
  if (need > 0) {
    let left = need;
    pre.forEach((d, i) => {
      const share = i === pre.length - 1 ? left : Math.round(need * real[d] / preNow);
      plan[d] = Math.min(left, Math.max(0, share));
      left -= plan[d];
    });
    if (left > 0) plan[pre[pre.length - 1]] += left;   // 반올림 나머지
  }

  /* ── 12/5 ~ 12/22: 기준값에서 센 값을 뺀 만큼 ── */
  const over = [];
  Object.keys(DAYS).sort().forEach((d) => {
    const got = real[d] || 0;
    if (got > DAYS[d]) { over.push(d + ' (센 값 ' + got + ' > 기준값 ' + DAYS[d] + ')'); plan[d] = 0; return; }
    plan[d] = DAYS[d] - got;
  });

  /* 예전에 넣어 둔 칸 중 이번 계획에 없는 칸은 0 으로 지웁니다 */
  Object.keys(manual).forEach((d) => { if (plan[d] === undefined) plan[d] = 0; });

  /* ── 적기 ─────────────────────────────── */
  const days = Object.keys(plan).sort();
  for (const day of days) await put(day, plan[day]);

  /* ── 확인 ─────────────────────────────── */
  const after = await get('/api/admin/visits?site=' + SITE + '&days=400');
  let cumBase = 0, cumEnd = 0, total = 0;
  after.rows.forEach((r) => {
    if (r.page !== PAGE && r.page !== MANUAL) return;
    total += r.views;
    if (r.day <= BASE_DAY) cumBase += r.views;
    if (r.day <= '2026-12-22') cumEnd += r.views;
  });

  console.log('손으로 넣은 칸 ' + days.length + '개를 적었습니다 (' + nf(need) + ' + ' + nf(Object.keys(DAYS).reduce((a, d) => a + plan[d], 0)) + ').');
  console.log('12/4 까지 누적   ' + nf(cumBase) + '   (기준값 ' + nf(BASE) + ')');
  console.log('12/22 까지 누적  ' + nf(cumEnd) + '   (기준값 ' + nf(BASE + Object.values(DAYS).reduce((a, b) => a + b, 0)) + ')');
  console.log('지금 전체        ' + nf(total) + '   (12/23 이후 들어온 수가 더해집니다)');
  if (over.length) console.log('※ 센 값이 기준값보다 많은 날은 그대로 뒀습니다: ' + over.join(', '));
})().catch((e) => { console.error('막혔습니다: ' + e.message); process.exit(1); });
