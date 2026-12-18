// 提示词工具站：纯 Node，无外部依赖。提示词增强是规则式的，不调用任何付费 AI API。
// 可跑在 Cloady 免费档（0.5 vCPU / 1GB / 5GB）：常驻内存约 20-30MB。
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

// ---- 规则式提示词增强 ----
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

const SCENES = [
  { keys: ['菜市场', '菜场', '市场', '买菜'], wide: '大远景，菜市场全景航拍，摊位一排排铺开', fore: '前景是沾着水珠的青菜和竹筐', mid: '中景是挑菜的摊主和来往的买菜人', far: '远景是市场顶棚透进来的晨光和烟火气', detail: ['青菜叶上的水珠', '竹筐的编织纹理', '摊主手上的皱纹和围裙', '热气从早点摊上缓缓升起'], light: '清晨暖金色侧光，空气里有淡淡雾气' },
  { keys: ['火车', '列车', '绿皮'], wide: '超广角大远景，雪原航拍，铁轨从画面底部一直伸向远方', fore: '前景是挂着积雪的松枝和蓬松的雪面', mid: '中景是绿皮火车卷着雪雾疾驰而过', far: '远景是雪山和初升的日出', detail: ['车窗上结的霜花', '车轮卷起的雪雾', '松枝上的积雪簌簌落下', '铁轨旁的积雪反光'], light: '日出暖金色逆光，雪面泛着淡蓝' },
  { keys: ['渔港', '渔船', '海边', '大海'], wide: '大远景航拍，清晨渔港全景，海面辽阔', fore: '前景是缠绕的绳网和木桶', mid: '中景是收网的渔民和停靠的渔船', far: '远景是日出和海天相接的地平线', detail: ['绳网的纹理', '渔民沾着水珠的雨衣', '渔船船身的锈迹和油漆', '海面上的粼粼波光'], light: '日出暖金色，雾气未散' },
  { keys: ['雪山', '雪景', '雪原', '日出'], wide: '超广角大远景，雪山全景航拍，群峰连绵', fore: '前景是雪地上的脚印和松枝', mid: '中景是一个人影迎着日出走去', far: '远景是雪山之巅升起的太阳', detail: ['雪粒在阳光下的闪光', '脚印边缘的碎雪', '呼出的白气', '山脊上的云雾'], light: '日出暖金色逆光，雪面泛着粉蓝' },
  { keys: ['雨', '雨夜', '霓虹'], wide: '大远景，雨夜城市街景，霓虹倒映在湿漉漉的地面', fore: '前景是雨滴打在积水上的涟漪', mid: '中景是撑伞走过的人影', far: '远景是霓虹灯牌和雨幕中的楼群', detail: ['伞面上的雨滴', '地面霓虹的倒影', '雨丝在灯光下的反光', '行人溅起的水花'], light: '霓虹冷暖交错，雨夜氛围浓郁' },
  { keys: ['梯田', '黄昏', '田野'], wide: '大远景航拍，黄昏梯田层层叠叠', fore: '前景是稻穗和田埂', mid: '中景是田间劳作的人影', far: '远景是落日和远山', detail: ['稻穗的颗粒', '水田里的落日倒影', '田埂上的野草', '劳作人手里的农具'], light: '黄昏暖金色，霞光铺满天边' },
];

function enhance(raw) {
  const input = (raw || '').trim();
  if (!input) return { error: '请先写一句话或一个画面' };
  const scene = SCENES.find(s => s.keys.some(k => input.includes(k))) || null;
  const wide = scene ? scene.wide : '大远景航拍，画面开阔有纵深';
  const fore = scene ? scene.fore : '前景是画面里最靠近镜头的细节';
  const mid = scene ? scene.mid : '中景是画面的主体动作';
  const far = scene ? scene.far : '远景是开阔的背景和氛围';
  const details = scene ? scene.detail : ['主体表面的质感纹理', '空气中的光影和尘埃', '环境里真实的生活气息'];
  const light = scene ? scene.light : '自然光，冷暖交错，氛围真实';
  const added = [
    '加了大远景/航拍/超广角开场，画面先大气起来',
    '加了三层画面：前景 / 中景 / 远景，有纵深',
    '点名了具体细节：' + details.slice(0, 2).join('、'),
    '加了氛围光线：' + light,
    '加了负面词：视频里不加字、不出乱码、不带水印',
  ];
  const prompt = [
    `画面：一句话，${input}。`,
    `镜头：${wide}，摄影机缓慢推进，真实摄影质感，不是图片轮播。`,
    `层次：${fore}；${mid}；${far}。`,
    `细节：${details.join('；')}。`,
    `光线氛围：${light}，电影级真实质感。`,
    `时长：10秒，一镜到底，动作从第一帧就开始。`,
    `负面词：视频里不加文字、不出乱码、不带水印、不加廉价特效。`,
  ].join('\n');
  return { input, prompt, added, scene: scene ? scene.keys[0] : '通用' };
}

// ---- 规则式短视频文案生成（/api/wenan）----
// 输入一句话/主题，出：3 条开场钩子 + 1 段 10 秒口播文案 + 1 个标题 + 拍摄提示。
// 纯规则，不调任何付费 API。
const TOPIC_KINDS = [
  { keys: ['菜市场', '菜场', '市场', '买菜', '做饭', '美食', '吃', '小吃', '早餐'], kind: '美食日常',
    scenes: ['热气从早点摊上缓缓升起', '摊主手起刀落，案板上的菜还沾着水珠', '人声和叫卖声混在一起，烟火气扑面而来'],
    feeling: '烟火气', close: '你家楼下的菜市场，也是这个味儿吗？' },
  { keys: ['雪山', '雪景', '雪原', '雪', '冬天', '滑雪'], kind: '雪景风光',
    scenes: ['雪粒在阳光下闪闪发亮', '脚印从近处一直伸向远山', '呼出的白气在冷空气里散开'],
    feeling: '辽阔', close: '这样的雪景，你想和谁一起去看？' },
  { keys: ['海', '海边', '渔港', '渔船', '沙滩', '日出', '日落'], kind: '海边风光',
    scenes: ['海浪一层层推上沙滩', '渔船在晨光里慢慢靠岸', '海天相接的地方，太阳正升起来'],
    feeling: '治愈', close: '下次去海边，你最想带谁？' },
  { keys: ['火车', '列车', '绿皮', '高铁', '旅行', '自驾', '公路'], kind: '旅行在路上',
    scenes: ['窗外的风景一帧帧往后退', '铁轨伸向远方，看不到尽头', '车厢里有人睡着了，有人在看风景'],
    feeling: '自由', close: '你最想坐着火车去哪儿？' },
  { keys: ['猫', '狗', '宠物', '小狗', '小猫', '动物'], kind: '萌宠动物',
    scenes: ['它歪着头看你，眼睛亮亮的', '尾巴摇得飞快，藏不住的高兴', '一口吃的就能换来它的全部信任'],
    feeling: '治愈', close: '你家也有这么一只吗？评论晒出来。' },
  { keys: ['孩子', '儿子', '女儿', '宝宝', '幼儿园', '上学'], kind: '亲子日常',
    scenes: ['他踮着脚够桌上的东西，够不着也不放弃', '书包比人还大，走路一晃一晃的', '一句童言无忌，让全家人都笑了'],
    feeling: '温暖', close: '你家孩子也说过这种话吗？' },
  { keys: ['赚钱', '副业', '创业', '生意', '摆摊', '开店'], kind: '赚钱搞钱',
    scenes: ['第一单来的时候，手都在抖', '账本上多了一笔，心里踏实了一点', '天没亮就出门了，回来时街灯都亮了'],
    feeling: '真实', close: '你也在搞副业吗？现在做到哪一步了？' },
  { keys: ['雨', '雨夜', '下雨', '霓虹', '夜', '城市', '街头'], kind: '城市夜色',
    scenes: ['霓虹倒映在湿漉漉的地面上', '雨丝在灯光下反光', '撑伞的人影走过，溅起一小片水花'],
    feeling: '迷人', close: '雨夜的城市，你最想去哪条街？' },
];

function detectKind(topic) {
  return TOPIC_KINDS.find(k => k.keys.some(key => topic.includes(key))) || null;
}

function generateWenan(raw) {
  const input = (raw || '').trim();
  if (!input) return { error: '请先写一句话 / 一个主题' };
  const kind = detectKind(input);
  const scenes = kind ? kind.scenes : ['画面里最动人的细节出现了', '镜头慢慢推近，故事开始了', '一个小小的瞬间，让人停了下来'];
  const feeling = kind ? kind.feeling : '真实';
  const close = kind ? kind.close : '这样的画面，你想看什么样的？我做出来。';
  const hooks = [
    '别划走，' + input + '，第3秒我看呆了。',
    '你有没有见过，' + input + '？',
    input + '，看完这10秒你就明白了。',
  ];
  const script = [
    '（开场）' + hooks[1],
    '（画面）' + scenes[0] + '，' + scenes[1] + '。',
    '（情绪）这一刻，' + feeling + '得不像话。',
    '（收尾）' + close,
  ].join('\n');
  const title = input + '，看完这10秒我沉默了';
  const tips = [
    '第一帧就放钩子画面：人、动作、反差，先留住人再讲故事。',
    '口播控制在10秒、60字以内，语速放慢半拍，留白比填满更高级。',
    '结尾一定要留一句互动，评论区有人接话，流量才会接着涨。',
  ];
  return { input, kind: kind ? kind.kind : '通用', hooks, script, title, tips };
}

// ---- 规则式抖音标题生成（/api/biaoti）----
// 输入一个主题，出 5 条标题，类型固定：悬念、数字、提问、对比、情绪共鸣。
// 纯规则，不调任何付费 API。
const TITLE_TYPES = [
  { type: '悬念', templates: [
    '{t}，最后1秒我看呆了',
    '关于{t}，没人告诉你的那一点',
    '{t}，看到最后才明白',
  ] },
  { type: '数字', templates: [
    '{t}，3个真相，第2个最扎心',
    '{t}，我总结了5条，条条有用',
    '只用10秒，讲清楚{t}',
  ] },
  { type: '提问', templates: [
    '{t}到底值不值得？你看完再决定',
    '为什么人人都爱{t}？答案在这条里',
    '{t}，你做对了吗？',
  ] },
  { type: '对比', templates: [
    '同样是{t}，为什么他的能火？',
    '别人拍{t}随手就是爆款，差距在哪',
    '{t}，新手和老手的区别一眼就能看出来',
  ] },
  { type: '情绪共鸣', templates: [
    '看完{t}，我沉默了',
    '{t}，看完想起了小时候',
    '这条{t}，看哭了多少人',
  ] },
];

function generateBiaoti(raw) {
  const input = (raw || '').trim();
  if (!input) return { error: '请先写一个主题' };
  const titles = TITLE_TYPES.map(g => ({ type: g.type, text: pick(g.templates).replaceAll('{t}', input) }));
  return { input, titles };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 200000) req.destroy(); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

// ---- GPT-6.3 Astra 中转（/api/chat）----
// Key 只从环境变量 OPENAI_API_KEY 读取，绝不写进代码、绝不打进日志。
// 上游地址默认 https://api.openai.com/v1，可用 OPENAI_BASE_URL 换成代充/第三方中转。
const RELAY_MODEL = 'gpt-6.3-astra';
const MAX_MESSAGES = 50;      // 单次请求最多带 50 条上下文
const MAX_CONTENT_CHARS = 8000; // 单条消息最多 8000 字
const DAILY_CAP = 100;        // 每个 IP 每天最多 100 次请求（内存计数，重启清零）

const dailyCount = new Map(); // ip -> { day: 'YYYY-MM-DD', count: n }

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function checkDailyCap(ip) {
  const day = todayStr();
  let rec = dailyCount.get(ip);
  if (!rec || rec.day !== day) { rec = { day, count: 0 }; dailyCount.set(ip, rec); }
  if (rec.count >= DAILY_CAP) return false;
  rec.count += 1;
  return true;
}

function getClientIp(req) {
  // Uppcoder / 反向代理后可能带 X-Forwarded-For，取第一段；没有则用直连地址
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : 'unknown';
}

// 用内置 http/https 把请求转发到上游，返回 { status, json }
function callUpstream(baseUrl, apiKey, payload) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(baseUrl.replace(/\/$/, '') + '/chat/completions'); }
    catch (e) { return reject(new Error('OPENAI_BASE_URL 配置不正确')); }
    const lib = u.protocol === 'http:' ? require('http') : require('https');
    const body = JSON.stringify(payload);
    const req = lib.request(u, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey,
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 60000,
    }, (upRes) => {
      let data = '';
      upRes.on('data', c => { data += c; if (data.length > 2000000) upRes.destroy(); });
      upRes.on('end', () => {
        let json = null;
        try { json = JSON.parse(data || '{}'); } catch (e) { json = null; }
        resolve({ status: upRes.statusCode, json, raw: data });
      });
    });
    req.on('timeout', () => req.destroy(new Error('上游接口超时（60 秒）')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function handleChatRelay(req, res) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    // 服务器还没配 key：诚实报错，不崩溃
    return sendJson(res, 503, { error: '服务器还没配 key：请先在服务器环境变量里设置 OPENAI_API_KEY，再回来聊天。' });
  }
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  const ip = getClientIp(req);
  if (!checkDailyCap(ip)) {
    return sendJson(res, 429, { error: '今天这个 IP 的请求已达上限（每天 ' + DAILY_CAP + ' 次），明天再来。' });
  }
  let body;
  try { body = JSON.parse(await readBody(req) || '{}'); }
  catch (e) { return sendJson(res, 400, { error: '请求格式不对，请刷新页面重试。' }); }
  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    return sendJson(res, 400, { error: '消息不能为空，请先写一句话再发送。' });
  }
  if (messages.length > MAX_MESSAGES) {
    return sendJson(res, 400, { error: '一次最多带 ' + MAX_MESSAGES + ' 条上下文，请刷新页面重新开始。' });
  }
  for (const m of messages) {
    if (!m || typeof m.content !== 'string' || !m.content.trim()) {
      return sendJson(res, 400, { error: '消息不能为空，请检查后再发送。' });
    }
    if (m.content.length > MAX_CONTENT_CHARS) {
      return sendJson(res, 400, { error: '单条消息太长（最多 ' + MAX_CONTENT_CHARS + ' 字），请缩短后重试。' });
    }
    if (m.role !== 'user' && m.role !== 'assistant' && m.role !== 'system') {
      return sendJson(res, 400, { error: '消息格式不对，请刷新页面重试。' });
    }
  }
  let upstream;
  try {
    upstream = await callUpstream(baseUrl, apiKey, { model: RELAY_MODEL, messages });
  } catch (e) {
    console.error('relay upstream error:', e && e.message ? e.message : e);
    return sendJson(res, 502, { error: '上游接口连不上：' + (e && e.message ? e.message : '网络错误') + '，请稍后再试。' });
  }
  if (!upstream.json || upstream.status < 200 || upstream.status >= 300) {
    // 上游报错原样透传（只透传错误信息，不透传 key）
    const msg = upstream.json && upstream.json.error && upstream.json.error.message
      ? upstream.json.error.message
      : '上游接口返回了 HTTP ' + upstream.status + '，没有可用信息';
    return sendJson(res, upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, { error: '上游接口出错：' + msg });
  }
  const reply = (upstream.json.choices && upstream.json.choices[0] && upstream.json.choices[0].message && upstream.json.choices[0].message.content) || '';
  return sendJson(res, 200, {
    reply,
    model: RELAY_MODEL,
    usage: upstream.json.usage || null,
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/api/health') return sendJson(res, 200, { ok: true, service: 'prompt-tool-site', relay: !!(process.env.OPENAI_API_KEY || '').trim() });
    if (req.method === 'POST' && url.pathname === '/api/chat') return handleChatRelay(req, res);
    if (req.method === 'POST' && url.pathname === '/api/enhance') {
      const body = JSON.parse(await readBody(req) || '{}');
      const result = enhance(body.input || body.text || '');
      return result.error ? sendJson(res, 400, result) : sendJson(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/wenan') {
      const body = JSON.parse(await readBody(req) || '{}');
      const result = generateWenan(body.input || body.text || '');
      return result.error ? sendJson(res, 400, result) : sendJson(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/biaoti') {
      const body = JSON.parse(await readBody(req) || '{}');
      const result = generateBiaoti(body.input || body.text || '');
      return result.error ? sendJson(res, 400, result) : sendJson(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/order') {
      return sendJson(res, 200, { ok: true, message: '本站为单纯提示词工具，不接单，请到抖音搜索：我是muse' });
    }
    if (req.method === 'GET' && url.pathname === '/api/orders') return sendJson(res, 200, { count: 0 });
    // 静态文件
    let file = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\//, '');
    file = path.normalize(file).replace(/^(\.\.[\/\\])+/, '');
    const filePath = path.join(PUBLIC, file);
    if (!filePath.startsWith(PUBLIC) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (e) {
    console.error(e);
    sendJson(res, 500, { error: '服务器出错，请稍后再试' });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`prompt-tool-site listening on ${PORT}`));
