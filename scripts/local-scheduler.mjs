const BASE_URL = process.env.LOCAL_APP_URL || 'http://127.0.0.1:3000';
const SECRET = process.env.CRON_SECRET;
const TZ = 'Asia/Ho_Chi_Minh';

if (!SECRET || SECRET.length < 24) {
  console.error('[Scheduler] CRON_SECRET missing or shorter than 24 characters. Check Desktop .env.local.');
  process.exit(1);
}

function vietnamParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date());
  const get = (key) => parts.find((p) => p.type === key)?.value || '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')), minute: Number(get('minute')) };
}

async function callApi(path) {
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRET}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15 * 60 * 1000)
    });
    const body = await response.text();
    console.log(`[${new Date().toISOString()}] ${path} -> ${response.status} ${body.slice(0, 1600)}`);
    if (!response.ok) return false;
    try {
      const parsed = JSON.parse(body);
      return parsed.ok !== false && !parsed.error;
    } catch {
      return true;
    }
  } catch (error) {
    console.error(`[Scheduler] Gọi ${path} thất bại (${error.message}); sẽ thử lại.`);
    return false;
  }
}

let lastGenerateAt = 0;
let lastPublishMinute = '';
let lastLearningSyncKey = '';
let tickRunning = false;

console.log(`[Scheduler] Autonomous Mode hoạt động. API: ${BASE_URL}; múi giờ ${TZ}; lịch 10:30 và 17:30.`);
console.log('[Scheduler] Tự duy trì hàng đợi 7 ngày; kiểm tra đăng mỗi phút. Giữ Desktop chạy trong khay hệ thống.');

async function tick() {
  if (tickRunning) return;
  tickRunning = true;
  try {
    const now = vietnamParts();
    const minuteKey = `${now.date}-${String(now.hour).padStart(2, '0')}:${String(now.minute).padStart(2, '0')}`;
    const elapsed = Date.now() - lastGenerateAt;
    // Fill/repair the rolling 7-day queue at startup, then every 10 minutes.
    // The endpoint is idempotent by brand + slot key, so retries cannot create duplicate slots.
    if (!lastGenerateAt || elapsed >= 10 * 60 * 1000) {
      const ok = await callApi('/api/cron/generate');
      if (ok) lastGenerateAt = Date.now();
      else lastGenerateAt = Date.now() - 5 * 60 * 1000; // retry in about five minutes
    }

    if (lastPublishMinute !== minuteKey) {
      await callApi('/api/cron/publish');
      lastPublishMinute = minuteKey;
    }

    const learningDue = now.hour === 6 && now.minute >= 15 && now.minute <= 19;
    if (learningDue && lastLearningSyncKey !== now.date) {
      if (await callApi('/api/brain/sync-performance')) lastLearningSyncKey = now.date;
    }
  } finally {
    tickRunning = false;
  }
}

await tick();
setInterval(() => { void tick(); }, 15000);
