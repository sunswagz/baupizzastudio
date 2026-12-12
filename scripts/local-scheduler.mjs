const BASE_URL = process.env.LOCAL_APP_URL || 'http://localhost:3000';
const SECRET = process.env.CRON_SECRET;
const TZ = 'Asia/Ho_Chi_Minh';

if (!SECRET || SECRET.length < 24) {
  console.error('[Scheduler] CRON_SECRET missing or shorter than 24 characters. Check .env.local.');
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
      cache: 'no-store'
    });
    const body = await response.text();
    console.log(`[${new Date().toISOString()}] ${path} -> ${response.status} ${body.slice(0, 1200)}`);
  } catch (error) {
    console.log(`[Scheduler] Chưa kết nối được app (${error.message}). Sẽ thử lại.`);
  }
}

let lastGenerateKey = '';
let lastPublishMinute = '';
let lastLearningSyncKey = '';

console.log(`[Scheduler] Đang chạy. Múi giờ ${TZ}; tạo bài 10:30 và 17:30; kiểm tra đăng mỗi phút; đồng bộ Learning Brain mỗi ngày lúc 06:15.`);
console.log('[Scheduler] Giữ ứng dụng Desktop luôn mở để lịch chạy.');

async function tick() {
  const now = vietnamParts();
  const minuteKey = `${now.date}-${String(now.hour).padStart(2, '0')}:${String(now.minute).padStart(2, '0')}`;

  const startupKey = `${now.date}-startup`;
  const dueSlot = (now.hour === 10 && now.minute >= 30 && now.minute <= 34) ||
                  (now.hour === 17 && now.minute >= 30 && now.minute <= 34);
  if (!lastGenerateKey || (dueSlot && lastGenerateKey !== minuteKey)) {
    await callApi('/api/cron/generate');
    lastGenerateKey = dueSlot ? minuteKey : startupKey;
  }

  if (lastPublishMinute !== minuteKey) {
    await callApi('/api/cron/publish');
    lastPublishMinute = minuteKey;
  }

  const learningDue = now.hour === 6 && now.minute >= 15 && now.minute <= 19;
  if (learningDue && lastLearningSyncKey !== now.date) {
    await callApi('/api/brain/sync-performance');
    lastLearningSyncKey = now.date;
  }
}

await tick();
setInterval(() => { void tick(); }, 15000);
