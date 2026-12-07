// 🐟 픽셀 어항 | 아이디어 공작소 #2

// ---------- 🔑 Supabase 설정 (딱 10초와 같은 프로젝트) ----------
// 공개용(Publishable) 키라 코드에 넣어도 됩니다. Secret 키는 절대 넣지 마세요!
const SUPABASE_URL = "https://mamunluhjcrmharnrqdz.supabase.co";
const SUPABASE_KEY = "sb_publishable_eh0u-VyFBgXRSovoBPrgsQ_F2pYPjWU";

// ---------- 설정 ----------
const SHOW_LIMIT = 100;         // 어항에 보여줄 최대 물고기 수 (최근 순, 내 물고기는 항상 포함)
const REFRESH_MS = 30000;       // 새 물고기 확인 주기 (30초)
const PLAYER_KEY = "pixel-fish-player";
const W = 360;                  // 어항 논리 크기 (캔버스는 2배로 그려서 선명하게)
const H = 270;
const SAND_Y = 250;
let FISH_P = 4;                  // 어항 속 물고기 픽셀 크기 (마릿수에 따라 자동 조절)

// 물고기가 많아질수록 작게
function fishPixelFor(count) {
  if (count <= 25) return 4;
  if (count <= 60) return 3;
  return 2;
}

// 업데이트 목표 (진행 막대)
// 기능을 실제로 공개하면 released를 true로 바꾸세요 → 다음 목표로 넘어가요
const MILESTONES = [
  { goal: 10, icon: "🍞", name: "밥 주기", released: true },
  { goal: 30, icon: "🎩", name: "꾸미기 아이템", released: false },
  { goal: 50, icon: "🦈", name: "새 물고기 종류", released: false },
];

// 🍞 밥 주기
const FEEDS_PER_DAY = 3;         // 기기당 하루 밥 주기 횟수 (서버에서도 똑같이 검사)
const PELLETS = 5;               // 한 번에 뿌리는 먹이 알갱이 수
// 먹은 횟수에 따라 자라는 단계 (단계마다 픽셀 1칸씩 커짐)
const GROW_STAGES = [0, 10, 30, 70];

function stageOf(meals) {
  let s = 0;
  GROW_STAGES.forEach((need, i) => { if ((meals || 0) >= need) s = i; });
  return s;
}

// 물고기마다 크기가 다름 (기본 크기 + 자란 단계)
function pOf(data) {
  return FISH_P + stageOf(data.meals);
}

// 색 팔레트 (DB에는 0~7 번호로 저장)
const COLORS = [
  "#F5B83D", // 노랑
  "#FF7A59", // 주황
  "#ED6A8F", // 분홍
  "#9D8CF0", // 보라
  "#5AA9F0", // 하늘
  "#3CC9A0", // 민트
  "#8FD14F", // 연두
  "#EDEBE6", // 하양
];

const SHAPE_NAMES = ["동글이", "날쌘이", "복어"];
const PATTERN_NAMES = ["없음", "줄무늬", "점박이", "배색"];

// 물고기 픽셀 모양 (오른쪽을 보는 기준)
// B: 몸, F: 지느러미, T: 꼬리, E: 눈, .: 빈칸
const SHAPES = [
  [
    "....FFF......",
    "...BBBBBB....",
    "T.BBBBBBBBB..",
    "TTBBBBBBBEBB.",
    "TTTBBBBBBBBBB",
    "TTBBBBBBBBBB.",
    "T.BBBBBBBBB..",
    "...BBBBBB....",
    ".....FF......",
  ],
  [
    ".....FFF.....",
    "T..BBBBBBB...",
    "TT.BBBBBBBEB.",
    "TTTBBBBBBBBBB",
    "TT.BBBBBBBBB.",
    "T..BBBBBBB...",
    "......FF.....",
  ],
  [
    "....F.F....",
    "...BBBBB...",
    "..BBBBBBB..",
    "T.BBBBBBEB.",
    "TTBBBBBBBBB",
    "TTBBBBBBBBB",
    "TTBBBBBBBBB",
    "T.BBBBBBBB.",
    "..BBBBBBB..",
    "...BBBBB...",
    "....F.F....",
  ],
];

// 사용하면 안 되는 단어 (DB에서도 똑같이 검사함)
const BANNED = [
  "시발", "씨발", "씨바", "ㅅㅂ", "ㅆㅂ", "병신", "ㅂㅅ", "좆", "존나", "개새", "새끼",
  "애미", "니미", "미친놈", "미친년", "fuck", "shit", "bitch",
];

// ---------- 요소 ----------
const $ = (id) => document.getElementById(id);
const tank = $("tank");
const tx = tank.getContext("2d");
const preview = $("preview");
const px = preview.getContext("2d");
const countEl = $("count");
const openBtn = $("openEditor");
const shareBtn = $("shareBtn");
const editorEl = $("editor");
const nameInput = $("fishName");
const msgInput = $("fishMsg");
const saveBtn = $("saveBtn");
const randomBtn = $("randomBtn");
const previewName = $("previewName");
const toastEl = $("toast");

tx.scale(2, 2);
px.scale(2, 2);
tx.imageSmoothingEnabled = false;
px.imageSmoothingEnabled = false;

// ---------- DB 연결 ----------
const keyOk = /^[\x21-\x7e]+$/.test(SUPABASE_KEY); // 한글 안내 문구가 남아 있으면 연결 안 함
const db =
  SUPABASE_URL && keyOk && window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

// ---------- 상태 ----------
let frame = 0;
let swimmers = [];       // 어항 속 물고기들
let myFishId = null;
let myFish = null;       // 내 물고기 데이터 (수정할 때 사용)
let selected = null;     // 눌러서 말풍선이 뜬 물고기
let selectedUntil = 0;
let selectedAt = 0;      // 말풍선이 튀어나온 시각 (애니메이션용)
const draft = { shape: 0, body: 0, fin: 1, pattern: 0 };

// 카메라 (내 물고기 찾기 줌인)
const cam = { z: 1, left: 0, top: 0, target: null, start: 0 };
const ZOOM = 2.5;
const ZOOM_IN = 24, ZOOM_HOLD = 150, ZOOM_OUT = 24; // 프레임 수 (60fps 기준 약 0.4초 / 2.5초 / 0.4초)

const bubbles = Array.from({ length: 14 }, () => ({
  x: Math.random() * W,
  y: Math.random() * SAND_Y,
  s: Math.random() * 0.35 + 0.15,
}));

// ---------- 색 도우미 ----------
function shade(hex, amt) {
  // amt > 0 밝게, amt < 0 어둡게
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt > 0 ? 255 : 0, p = Math.abs(amt);
  r = Math.round(r + (t - r) * p);
  g = Math.round(g + (t - g) * p);
  b = Math.round(b + (t - b) * p);
  return `rgb(${r},${g},${b})`;
}

// ---------- 물고기 그리기 ----------
function fishSize(shape, P) {
  const rows = SHAPES[shape];
  return { w: rows[0].length * P, h: rows.length * P };
}

function cellColor(f, ch, r, k, rows) {
  const body = COLORS[f.body_color];
  const fin = COLORS[f.fin_color];
  if (ch === "E") return "#1b1b1b";
  if (ch === "F" || ch === "T") return fin;
  const cols = rows[0].length;
  const mid = Math.floor(rows.length / 2);
  if (f.pattern === 1 && k % 3 === 1 && k >= 3 && k <= cols - 4) return shade(body, -0.28);
  if (f.pattern === 2 && (r * 5 + k * 3) % 7 === 0) return shade(body, 0.5);
  if (f.pattern === 3 && r > mid) return shade(body, 0.45);
  return body;
}

function drawFish(ctx, f, x, y, P, dir, wiggle) {
  const rows = SHAPES[f.shape];
  const cols = rows[0].length;
  const cells = [];
  for (let r = 0; r < rows.length; r++) {
    for (let k = 0; k < cols; k++) {
      const ch = rows[r][k];
      if (ch === ".") continue;
      if (wiggle && ch === "T" && k === 0) continue; // 꼬리 흔들기
      const cx = dir > 0 ? k : cols - 1 - k;
      cells.push([Math.round(x + cx * P), Math.round(y + r * P), ch, r, k]);
    }
  }
  // 테두리 (픽셀 아트 느낌)
  ctx.fillStyle = "rgba(10, 20, 35, 0.55)";
  const o = Math.max(1, P / 3);
  for (const [cx, cy] of cells) ctx.fillRect(cx - o, cy - o, P + o * 2, P + o * 2);
  // 몸
  for (const [cx, cy, ch, r, k] of cells) {
    ctx.fillStyle = cellColor(f, ch, r, k, rows);
    ctx.fillRect(cx, cy, P, P);
  }
}

// ---------- 어항 그리기 ----------
function drawTankBackground() {
  tx.fillStyle = "#123a5c";
  tx.fillRect(0, 0, W, H);

  // 깊이감 (아래로 갈수록 진하게)
  tx.fillStyle = "#0f3150";
  tx.fillRect(0, 150, W, SAND_Y - 150);
  tx.fillStyle = "#0c2945";
  tx.fillRect(0, 205, W, SAND_Y - 205);

  // 수면 물결
  tx.fillStyle = "#1d5582";
  for (let i = 0; i < W; i += 8) {
    tx.fillRect(i, Math.round(10 + Math.sin((frame + i) / 22) * 2), 8, 3);
  }

  // 모래
  tx.fillStyle = "#c9a96b";
  tx.fillRect(0, SAND_Y, W, H - SAND_Y);
  tx.fillStyle = "#b08e52";
  for (let i = 0; i < W; i += 14) tx.fillRect(i + ((i / 14) % 2) * 5, SAND_Y + 6, 5, 3);

  // 돌
  tx.fillStyle = "#5f6b78";
  tx.fillRect(250, SAND_Y - 12, 28, 12);
  tx.fillRect(256, SAND_Y - 18, 16, 6);
  tx.fillStyle = "#74818f";
  tx.fillRect(258, SAND_Y - 16, 6, 3);

  // 해초
  const weeds = [[24, 7], [32, 5], [300, 8], [308, 6], [316, 4], [160, 4]];
  tx.fillStyle = "#3B8A2E";
  weeds.forEach(([wx, len], i) => {
    for (let h = 0; h < len; h++) {
      const sway = Math.round(Math.sin((frame + h * 10 + i * 20) / 35) * 2);
      tx.fillRect(wx + sway, SAND_Y - (h + 1) * 6, 4, 6);
    }
  });

  // 물방울
  tx.fillStyle = "rgba(255, 255, 255, 0.45)";
  bubbles.forEach((b) => {
    b.y -= b.s;
    if (b.y < 14) {
      b.y = SAND_Y - 4;
      b.x = Math.random() * W;
    }
    tx.fillRect(Math.round(b.x), Math.round(b.y), 2, 2);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLabel(text, cx, top, mine) {
  tx.font = "bold 10px -apple-system, 'Noto Sans KR', sans-serif";
  const w = tx.measureText(text).width + 10;
  const x = Math.min(Math.max(cx - w / 2, 2), W - w - 2);
  const y = Math.max(top - 17, 2);
  tx.fillStyle = mine ? "#4ade80" : "rgba(15, 17, 21, 0.75)";
  roundRect(tx, x, y, w, 15, 7);
  tx.fill();
  tx.fillStyle = mine ? "#0b1a10" : "#ffffff";
  tx.textAlign = "left";
  tx.textBaseline = "middle";
  tx.fillText(text, x + 5, y + 8);
}

// 말풍선: 이름 + 한마디, 물고기를 따라다님
function drawBubble(s) {
  const { w, h } = fishSize(s.data.shape, pOf(s.data));
  const mine = s.data.id === myFishId;
  const name = (mine ? "⭐ " : "") + s.data.name + (s.data.meals > 0 ? ` · 🍞${s.data.meals}` : "");
  const msg = s.data.message || "…(말없이 헤엄치는 중)";

  tx.textAlign = "left";
  tx.textBaseline = "middle";
  tx.font = "bold 11px -apple-system, 'Noto Sans KR', sans-serif";
  const nameW = tx.measureText(name).width;
  tx.font = "10.5px -apple-system, 'Noto Sans KR', sans-serif";
  const msgW = tx.measureText(msg).width;

  const bw = Math.max(nameW, msgW) + 16;
  const bh = 36;
  const fishCx = s.x + w / 2;
  let bx = Math.min(Math.max(fishCx - bw / 2, 3), W - bw - 3);
  let by = s.y - bh - 8;
  const below = by < 3; // 위쪽 공간이 없으면 물고기 아래에
  if (below) by = s.y + h + 8;

  // 톡 튀어나오는 효과 (시작 전에는 그리지 않고, 0~1 범위로 제한)
  if (frame < selectedAt) return;
  const t = Math.min(Math.max((frame - selectedAt) / 8, 0), 1);
  // 줌인 중에도 말풍선은 적당한 크기로 (화면 확대만큼 다시 줄이되 조금 크게)
  const zoomFix = cam.z > 1 ? Math.min(1, 1.6 / cam.z) : 1;
  const scale = (0.6 + 0.4 * (1 - Math.pow(1 - t, 3))) * zoomFix;
  tx.save();
  tx.translate(fishCx, below ? by : by + bh);
  tx.scale(scale, scale);
  tx.translate(-fishCx, -(below ? by : by + bh));

  // 몸통 + 꼬리
  tx.fillStyle = "#ffffff";
  roundRect(tx, bx, by, bw, bh, 8);
  tx.fill();
  const tailX = Math.min(Math.max(fishCx, bx + 10), bx + bw - 10);
  tx.beginPath();
  if (below) {
    tx.moveTo(tailX - 5, by);
    tx.lineTo(tailX, by - 6);
    tx.lineTo(tailX + 5, by);
  } else {
    tx.moveTo(tailX - 5, by + bh);
    tx.lineTo(tailX, by + bh + 6);
    tx.lineTo(tailX + 5, by + bh);
  }
  tx.closePath();
  tx.fill();

  // 글자
  tx.font = "bold 11px -apple-system, 'Noto Sans KR', sans-serif";
  tx.fillStyle = mine ? "#16a34a" : "#1d4ed8";
  tx.fillText(name, bx + 8, by + 11);
  tx.font = "10.5px -apple-system, 'Noto Sans KR', sans-serif";
  tx.fillStyle = "#1f2937";
  tx.fillText(msg, bx + 8, by + 25);
  tx.restore();
}

function updateSwimmer(s) {
  const { w, h } = fishSize(s.data.shape, pOf(s.data));
  if (s.entering) {
    s.y += 2.2;
    if (s.y >= s.baseY) {
      s.y = s.baseY;
      s.entering = false;
      for (let i = 0; i < 8; i++) {
        bubbles.push({ x: s.x + Math.random() * w, y: s.y + h, s: Math.random() * 0.6 + 0.4 });
      }
      if (bubbles.length > 40) bubbles.splice(0, bubbles.length - 40);
    }
    return;
  }
  s.baseY = Math.min(s.baseY, SAND_Y - h - 8);
  const chasing = chasePellet(s, w, h);
  if (!chasing && s.returnY != null) {
    s.baseY += (s.returnY - s.baseY) * 0.01;
    if (Math.abs(s.returnY - s.baseY) < 1) s.returnY = null;
  }
  s.x += s.vx;
  if (s.x < 6) { s.x = 6; s.vx = Math.abs(s.vx); }
  if (s.x > W - w - 6) { s.x = W - w - 6; s.vx = -Math.abs(s.vx); }
  if (!chasing && Math.random() < 0.002) s.vx = -s.vx;
  s.y = s.baseY + Math.sin(frame / 40 + s.phase) * (chasing ? 1 : 4);
}

// ---------- 🍞 먹이 ----------
let pellets = [];          // 떨어지는 먹이 알갱이
let feedEaten = [];        // 이번에 먹은 물고기 id (알갱이마다 하나)
let feeding = false;       // 뿌린 먹이를 먹는 중
let feedsLeft = null;      // 오늘 남은 밥 주기 횟수 (null = 아직 모름)
let feedTimer = null;
let feedGrewName = null;   // 이번 밥으로 한 단계 자란 물고기 이름

// 가까운 먹이가 있으면 쫓아가기. 쫓는 중이면 true
function chasePellet(s, w, h) {
  if (!pellets.length) {
    if (s.chase) { // 먹이가 없어지면 원래 속도로, 원래 깊이로 천천히 흩어지기
      s.chase = false;
      s.vx = Math.sign(s.vx || 1) * (Math.random() * 0.45 + 0.25);
      s.returnY = 24 + Math.random() * (SAND_Y - h - 16 - 24);
    }
    return false;
  }
  const mouthY = s.y + h / 2;
  // 내 물고기는 먼저 알아채고, 멀리서도, 더 빨리 쫓아감
  const mine = s.data.id === myFishId;
  let best = null, bestD = mine ? 999 : 150;
  for (const p of pellets) {
    if (p.eaten || p.gone || frame - p.born < (mine ? 20 : 60)) continue;
    if (p.reserved && !mine) continue; // 내 물고기 몫은 다른 물고기가 못 먹음
    const d = Math.hypot(p.x - (s.x + w / 2), p.y - mouthY);
    if (d < bestD) { best = p; bestD = d; }
  }
  if (!best) return false;
  s.chase = true;

  // 냠!
  // 먹이가 물고기 몸에 닿으면 냠 (모래 위 먹이는 바닥 쪽으로 입을 내밀어 먹기)
  const reachY = best.landed ? h / 2 + 12 : h / 2 + 2;
  if (best.x > s.x - 3 && best.x < s.x + w + 3 && Math.abs(best.y - mouthY) < reachY) {
    best.eaten = true;
    eatPellet(s, best);
    return true;
  }
  const dx = best.x - (s.x + w / 2);
  const dy = best.y - mouthY;
  s.vx = Math.abs(dx) < 2 ? s.vx * 0.9 : Math.sign(dx) * Math.min(mine ? 1.3 : 1, 0.35 + Math.abs(dx) / 60);
  const climb = mine ? 1.1 : 0.7;
  s.baseY += Math.max(-climb, Math.min(climb, dy * 0.05));
  s.baseY = Math.max(16, Math.min(s.baseY, SAND_Y - h - 8));
  return true;
}

function eatPellet(s, p) {
  const before = stageOf(s.data.meals);
  s.data.meals = (s.data.meals || 0) + 1; // 화면에서 먼저 키우기 (서버가 나중에 확정)
  feedEaten.push(s.data.id);
  for (let i = 0; i < 3; i++) {
    bubbles.push({ x: p.x + (Math.random() - 0.5) * 6, y: p.y, s: Math.random() * 0.5 + 0.4 });
  }
  if (bubbles.length > 40) bubbles.splice(0, bubbles.length - 40);
  if (stageOf(s.data.meals) > before) {
    s.grewAt = frame;
    feedGrewName = s.data.name;
    showToast(`🎉 '${s.data.name}'가 한 단계 자랐어요!`);
  }
  if (s.data.id === myFishId && myFish) myFish.meals = s.data.meals;
}

function updatePellets() {
  for (const p of pellets) {
    if (p.eaten || p.gone) continue;
    if (p.y < SAND_Y - 3) {
      p.y += p.vy;
      p.x += Math.sin((frame + p.phase) / 18) * 0.15;
    } else if (!p.landed) {
      p.landed = frame;
    } else if (frame - p.landed > 240) {
      p.gone = true; // 모래 위에서 4초 지나면 녹아 없어짐
    }
  }
  if (feeding && pellets.every((p) => p.eaten || p.gone)) finishFeed();
}

function drawPellets() {
  for (const p of pellets) {
    if (p.eaten || p.gone) continue;
    const x = Math.round(p.x), y = Math.round(p.y);
    tx.fillStyle = "#5c3518";
    tx.fillRect(x - 3, y - 3, 6, 6);
    tx.fillStyle = "#d39a5a";
    tx.fillRect(x - 2, y - 2, 4, 4);
    tx.fillStyle = "#f3cf98";
    tx.fillRect(x - 2, y - 2, 2, 2);
  }
}

function dropPellets() {
  // 내 물고기가 있으면 내 물고기 바로 위에, 없으면 아무 물고기 쪽에 뿌리기
  const live = swimmers.filter((s) => !s.entering);
  const mine = live.find((s) => s.data.id === myFishId);
  const target = mine || (live.length ? live[Math.floor(Math.random() * live.length)] : null);
  const cx = target
    ? Math.max(40, Math.min(W - 40, target.x + fishSize(target.data.shape, pOf(target.data)).w / 2))
    : W / 2;
  pellets = Array.from({ length: PELLETS }, (_, i) => ({
    x: cx + (i - (PELLETS - 1) / 2) * (mine ? 6 : 9) + (Math.random() - 0.5) * 4,
    y: 12 - Math.random() * 10,
    vy: Math.random() * 0.12 + 0.28,
    phase: Math.random() * 100,
    born: frame,
    reserved: !!mine && i >= 1 && i <= 3, // 가운데 3개는 내 물고기 몫, 양 끝 2개는 아무나
  }));
}

function updateCamera() {
  if (!cam.target || !swimmers.includes(cam.target)) {
    cam.z = 1; cam.left = 0; cam.top = 0; cam.target = null;
    return;
  }
  const t = frame - cam.start;
  const ease = (v) => 1 - Math.pow(1 - v, 3);
  let k;
  if (t < ZOOM_IN) k = ease(t / ZOOM_IN);
  else if (t < ZOOM_IN + ZOOM_HOLD) k = 1;
  else if (t < ZOOM_IN + ZOOM_HOLD + ZOOM_OUT) k = 1 - ease((t - ZOOM_IN - ZOOM_HOLD) / ZOOM_OUT);
  else { cam.target = null; cam.z = 1; cam.left = 0; cam.top = 0; return; }

  const { w, h } = fishSize(cam.target.data.shape, pOf(cam.target.data));
  const z = 1 + (ZOOM - 1) * k;
  const vw = W / z, vh = H / z;
  const cx = cam.target.x + w / 2, cy = cam.target.y + h / 2 - 10;
  cam.z = z;
  // 화면 픽셀 단위로 맞춰서 픽셀 사이 틈(격자무늬)이 생기지 않게
  const px = 2 * z;
  cam.left = Math.round(Math.min(Math.max(cx - vw / 2, 0), W - vw) * px) / px;
  cam.top = Math.round(Math.min(Math.max(cy - vh / 2, 0), H - vh) * px) / px;
}

// 한 단계 자랐을 때 반짝반짝
function drawSparkle(s) {
  const { w, h } = fishSize(s.data.shape, pOf(s.data));
  const t = frame - s.grewAt;
  tx.fillStyle = t % 20 < 10 ? "#facc15" : "#fff7c2";
  [[-6, -4], [w + 3, 2], [w / 2, -9], [-3, h + 2], [w + 1, h - 2]].forEach(([dx, dy], i) => {
    if ((t + i * 7) % 30 < 18) {
      const x = Math.round(s.x + dx), y = Math.round(s.y + dy);
      tx.fillRect(x, y - 2, 2, 6);
      tx.fillRect(x - 2, y, 6, 2);
    }
  });
}

function drawTank() {
  updateCamera();
  tx.save();
  tx.scale(cam.z, cam.z);
  tx.translate(-cam.left, -cam.top);
  drawTankBackground();
  updatePellets();

  // 내 물고기는 다른 물고기에 가려지지 않게 맨 나중에(맨 앞에) 그리기
  const order = [...swimmers].sort((p, q) => (p.data.id === myFishId) - (q.data.id === myFishId));
  for (const s of order) {
    updateSwimmer(s);
    const dir = s.vx > 0 ? 1 : -1;
    const wiggle = Math.floor((frame + s.phase * 10) / 12) % 2 === 0;
    drawFish(tx, s.data, s.x, s.y, pOf(s.data), dir, wiggle);
    if (s.grewAt && frame - s.grewAt < 90) drawSparkle(s);
  }
  drawPellets(); // 먹이는 물고기 앞에 보이게

  // 이름표: 내 물고기는 항상 (말풍선이 떠 있을 때는 말풍선이 대신)
  const bubbleOn = selected && frame < selectedUntil && swimmers.includes(selected);
  for (const s of swimmers) {
    const { w } = fishSize(s.data.shape, pOf(s.data));
    if (s.data.id === myFishId && !(bubbleOn && s === selected && frame >= selectedAt)) {
      drawLabel(`⭐ ${s.data.name}`, s.x + w / 2, s.y, true);
    }
  }
  // 말풍선은 다른 물고기에 가려지지 않게 맨 마지막에
  if (bubbleOn) drawBubble(selected);
  tx.restore();

  if (swimmers.length === 0) {
    tx.fillStyle = "rgba(255,255,255,0.7)";
    tx.font = "bold 12px -apple-system, 'Noto Sans KR', sans-serif";
    tx.textAlign = "center";
    tx.textBaseline = "middle";
    tx.fillText("어항이 비어 있어요. 첫 물고기가 되어주세요!", W / 2, H / 2 - 10);
  }
}

// ---------- 미리보기 그리기 ----------
function drawPreview() {
  const PW = 240, PH = 150, P = 8;
  px.fillStyle = "#123a5c";
  px.fillRect(0, 0, PW, PH);
  const { w, h } = fishSize(draft.shape, P);
  const bob = Math.sin(frame / 25) * 3;
  const wiggle = Math.floor(frame / 12) % 2 === 0;
  drawFish(px, { ...draftAsFish() }, (PW - w) / 2, (PH - h) / 2 + bob, P, 1, wiggle);
}

function draftAsFish() {
  return { shape: draft.shape, body_color: draft.body, fin_color: draft.fin, pattern: draft.pattern };
}

// ---------- 애니메이션 ----------
function loop() {
  frame++;
  drawTank();
  if (!editorEl.hidden) drawPreview();
  requestAnimationFrame(loop);
}

// ---------- 어항에 물고기 넣기 ----------
function makeSwimmer(data, entering) {
  const { w, h } = fishSize(data.shape, pOf(data));
  const baseY = 24 + Math.random() * (SAND_Y - h - 16 - 24); // 수면 아래 ~ 모래 위 사이 어디든
  const speed = (Math.random() * 0.45 + 0.25) * (Math.random() < 0.5 ? -1 : 1);
  return {
    data,
    x: 6 + Math.random() * (W - w - 12),
    y: entering ? -h - 4 : baseY,
    baseY,
    vx: speed,
    phase: Math.random() * 10,
    entering,
  };
}

function mergeFish(list) {
  const byId = new Map(swimmers.map((s) => [s.data.id, s]));
  const next = [];
  for (const data of list) {
    const old = byId.get(data.id);
    if (old) {
      old.data = data; // 모습이 바뀌었으면 반영
      next.push(old);
    } else {
      next.push(makeSwimmer(data, swimmers.length > 0)); // 처음 로딩 이후 새로 온 물고기는 위에서 퐁당
    }
  }
  swimmers = next;
  FISH_P = fishPixelFor(swimmers.length);
}

// ---------- 기기 고유번호 ----------
let memoryPlayerId = null;

function makeId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function getPlayerId() {
  try {
    let id = localStorage.getItem(PLAYER_KEY);
    if (!id) {
      id = makeId();
      localStorage.setItem(PLAYER_KEY, id);
    }
    return id;
  } catch (e) {
    if (!memoryPlayerId) memoryPlayerId = makeId();
    return memoryPlayerId;
  }
}

// ---------- DB 불러오기 ----------
async function loadFish() {
  if (!db) {
    countEl.textContent = "어항 준비 중 🛠️";
    return;
  }

  if (feeding) return; // 먹는 중에는 새로 불러오지 않기 (화면에서 먼저 키운 크기가 되돌아가지 않게)

  const listQuery = (cols) =>
    db.from("fish").select(cols).order("updated_at", { ascending: false }).limit(SHOW_LIMIT);
  const BASE_COLS = "id, name, message, shape, body_color, fin_color, pattern, updated_at";

  let [listRes, countRes] = await Promise.all([
    listQuery(BASE_COLS + ", meals"),
    db.from("fish").select("id", { count: "exact", head: true }),
  ]);
  // 밥 주기 SQL을 아직 실행하지 않았으면 meals 없이 불러오기
  if (listRes.error) listRes = await listQuery(BASE_COLS);

  if (listRes.error) {
    console.error(listRes.error);
    countEl.textContent = "어항을 불러오지 못했어요 😢";
    return;
  }

  const list = listRes.data;
  // 내 물고기가 최근 50마리에 없으면 따로 넣어주기
  if (myFish && !list.some((f) => f.id === myFish.id)) list.push(myFish);
  mergeFish(list);

  const total = typeof countRes.count === "number" ? countRes.count : list.length;
  countEl.textContent = `지금 어항에 🐟 ${total}마리`;
  updateFindButton();
  updateGoal(total);
}

async function loadMyFish() {
  if (!db) return;
  const { data, error } = await db.rpc("get_my_fish", { p_player_id: getPlayerId() }).maybeSingle();
  if (error || !data) return;

  myFishId = data.fish_id;
  myFish = {
    id: data.fish_id,
    name: data.name,
    message: data.message,
    shape: data.shape,
    body_color: data.body_color,
    fin_color: data.fin_color,
    pattern: data.pattern,
  };
  Object.assign(draft, {
    shape: data.shape,
    body: data.body_color,
    fin: data.fin_color,
    pattern: data.pattern,
  });
  nameInput.value = data.name;
  msgInput.value = data.message;
  openBtn.textContent = "🎨 내 물고기 다시 꾸미기";
  shareBtn.hidden = false;
  renderOptions();
}

// ---------- 물고기 누르기 ----------
tank.addEventListener("click", (e) => {
  const rect = tank.getBoundingClientRect();
  const mx = cam.left + (((e.clientX - rect.left) / rect.width) * W) / cam.z;
  const my = cam.top + (((e.clientY - rect.top) / rect.height) * H) / cam.z;

  for (let i = swimmers.length - 1; i >= 0; i--) {
    const s = swimmers[i];
    const { w, h } = fishSize(s.data.shape, pOf(s.data));
    if (mx > s.x - 6 && mx < s.x + w + 6 && my > s.y - 6 && my < s.y + h + 6) {
      selected = s;
      selectedAt = frame;
      selectedUntil = frame + 300; // 약 5초
      return;
    }
  }
  selected = null; // 빈 곳을 누르면 말풍선 닫기
});

// ---------- 업데이트 목표 진행 막대 ----------
function updateGoal(total) {
  const box = $("goal");
  const next = MILESTONES.find((m) => !m.released);
  if (!next) {
    box.hidden = true;
    return;
  }

  const prevGoal = MILESTONES.filter((m) => m.released).reduce((g, m) => Math.max(g, m.goal), 0);
  const reached = total >= next.goal;
  const ratio = reached ? 1 : Math.max(0, (total - prevGoal) / (next.goal - prevGoal));

  $("goalTitle").textContent = reached
    ? `🎉 ${next.icon} ${next.name} 목표 달성!`
    : `${next.icon} ${next.name} 오픈까지`;
  $("goalCount").textContent = reached ? "곧 열려요 🛠️" : `${total} / ${next.goal}마리`;
  $("goalFill").style.width = `${Math.round(ratio * 100)}%`;
  box.classList.toggle("is-done", reached);

  const later = MILESTONES.filter((m) => !m.released && m !== next);
  $("goalNext").textContent = later.length
    ? "다음 목표: " + later.map((m) => `${m.icon} ${m.goal}마리`).join(" · ")
    : "";
  $("goalNext").hidden = later.length === 0;
  box.hidden = false;
}

// ---------- 🍞 밥 주기 ----------
const feedBtn = $("feedBtn");
const feedLeftEl = $("feedLeft");

function updateFeedButton() {
  const row = $("feedRow");
  if (feedsLeft === null) { row.hidden = true; return; }
  row.hidden = false;
  feedBtn.disabled = feeding || feedsLeft <= 0;
  feedBtn.textContent = feeding ? "🍞 냠냠 먹는 중…" : feedsLeft > 0 ? "🍞 밥 뿌리기" : "🍞 오늘 밥은 다 줬어요";
  feedLeftEl.textContent = feedsLeft > 0 ? `오늘 ${feedsLeft}번 남음` : "내일 또 줄 수 있어요";
}

async function loadFeedsLeft() {
  if (!db) return;
  const { data, error } = await db.rpc("fish_feed_left", { p_player_id: getPlayerId() });
  if (error) { console.error(error); return; } // SQL 실행 전이면 버튼 숨김
  feedsLeft = typeof data === "number" ? data : FEEDS_PER_DAY;
  updateFeedButton();
}

feedBtn.addEventListener("click", () => {
  if (feeding || !(feedsLeft > 0) || !swimmers.length) return;
  feeding = true;
  feedEaten = [];
  feedGrewName = null;
  dropPellets();
  updateFeedButton();
  clearTimeout(feedTimer);
  feedTimer = setTimeout(finishFeed, 20000); // 혹시 모를 경우를 대비한 안전장치
  document.querySelector(".tank-wrap").scrollIntoView({ behavior: "smooth", block: "center" });
});

async function finishFeed() {
  if (!feeding) return;
  clearTimeout(feedTimer);
  const eaten = feedEaten.slice(0, PELLETS);
  pellets = [];
  feedEaten = [];

  const { data, error } = await db.rpc("feed_fish", {
    p_player_id: getPlayerId(),
    p_fish_ids: eaten.map(String),
  });
  feeding = false;

  if (error) {
    console.error(error);
    const msg = /[가-힣]/.test(error.message || "") ? error.message : "밥을 주지 못했어요. 다시 시도해주세요 😢";
    showToast(msg);
    await loadFeedsLeft();
    await loadFish();
    return;
  }

  // 서버에 저장된 먹은 횟수로 맞추기
  const rows = Array.isArray(data) ? data : [];
  if (rows.length) feedsLeft = rows[0].left_today;
  for (const r of rows) {
    if (r.fish_id == null) continue;
    const s = swimmers.find((x) => String(x.data.id) === r.fish_id);
    if (s) s.data.meals = r.meals;
    if (myFish && String(myFish.id) === r.fish_id) myFish.meals = r.meals;
  }
  updateFeedButton();

  const ate = new Set(eaten).size;
  const myAte = eaten.filter((id) => id === myFishId).length;
  if (feedGrewName) showToast(`🎉 '${feedGrewName}'가 한 단계 자랐어요!`);
  else if (ate === 0) showToast("아무도 못 먹었어요… 다음엔 꼭! 🫧");
  else if (myFishId === null) showToast(`🐟 ${ate}마리가 냠냠! 내 물고기를 만들면 내 물고기에게 줄 수 있어요`, 3800);
  else if (myAte === eaten.length) showToast(`⭐ 내 물고기가 ${myAte}개 다 먹었어요!`);
  else if (myAte > 0) showToast(`⭐ 내 물고기 ${myAte}개 · 친구들도 냠냠`);
  else if (myFishId !== null) showToast("앗, 다른 물고기들이 먼저 먹었어요 🫧");
  else showToast(`🐟 ${ate}마리가 냠냠 먹었어요`);
}

// ---------- 내 물고기 찾기 ----------
const findBtn = $("findBtn");
const tipEl = $("tip");

function updateFindButton() {
  const hasMine = myFishId !== null && swimmers.some((s) => s.data.id === myFishId);
  findBtn.hidden = !hasMine;
  tipEl.hidden = hasMine;
}

findBtn.addEventListener("click", () => {
  const mine = swimmers.find((s) => s.data.id === myFishId);
  if (!mine) return;
  cam.target = mine;
  cam.start = frame;
  // 줌인하면서 말풍선도 같이
  selected = mine;
  selectedAt = frame + ZOOM_IN;
  selectedUntil = frame + ZOOM_IN + ZOOM_HOLD;
  document.querySelector(".tank-wrap").scrollIntoView({ behavior: "smooth", block: "center" });
});

// ---------- 꾸미기 화면 ----------
function makeChip(label, on, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "chip" + (on ? " is-on" : "");
  b.textContent = label;
  b.setAttribute("aria-pressed", on);
  b.addEventListener("click", onClick);
  return b;
}

function makeSwatch(color, on, label, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "swatch" + (on ? " is-on" : "");
  b.style.background = color;
  b.setAttribute("aria-label", label);
  b.setAttribute("aria-pressed", on);
  b.addEventListener("click", onClick);
  return b;
}

const COLOR_NAMES = ["노랑", "주황", "분홍", "보라", "하늘", "민트", "연두", "하양"];

function renderOptions() {
  const shapes = $("shapes"), bodies = $("bodyColors"), fins = $("finColors"), patterns = $("patterns");
  shapes.innerHTML = bodies.innerHTML = fins.innerHTML = patterns.innerHTML = "";

  SHAPE_NAMES.forEach((n, i) =>
    shapes.append(makeChip(n, draft.shape === i, () => { draft.shape = i; renderOptions(); })));
  COLORS.forEach((c, i) =>
    bodies.append(makeSwatch(c, draft.body === i, `몸 색 ${COLOR_NAMES[i]}`, () => { draft.body = i; renderOptions(); })));
  COLORS.forEach((c, i) =>
    fins.append(makeSwatch(c, draft.fin === i, `지느러미 색 ${COLOR_NAMES[i]}`, () => { draft.fin = i; renderOptions(); })));
  PATTERN_NAMES.forEach((n, i) =>
    patterns.append(makeChip(n, draft.pattern === i, () => { draft.pattern = i; renderOptions(); })));
}

function updatePreviewName() {
  const name = nameInput.value.trim();
  const msg = msgInput.value.trim();
  previewName.textContent = (name || "이름 없는 물고기") + (msg ? ` : ${msg}` : "");
}

function hasBanned(text) {
  const t = text.toLowerCase().replace(/[\s._\-]/g, "");
  return BANNED.some((w) => t.includes(w));
}

openBtn.addEventListener("click", () => {
  editorEl.hidden = !editorEl.hidden;
  if (!editorEl.hidden) {
    renderOptions();
    updatePreviewName();
    editorEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

randomBtn.addEventListener("click", () => {
  draft.shape = Math.floor(Math.random() * SHAPES.length);
  draft.body = Math.floor(Math.random() * COLORS.length);
  draft.fin = Math.floor(Math.random() * COLORS.length);
  draft.pattern = Math.floor(Math.random() * PATTERN_NAMES.length);
  renderOptions();
});

nameInput.addEventListener("input", updatePreviewName);
msgInput.addEventListener("input", updatePreviewName);

saveBtn.addEventListener("click", async () => {
  const name = nameInput.value.trim();
  const message = msgInput.value.trim();

  if (!name) {
    showToast("물고기 이름을 입력해주세요");
    nameInput.focus();
    return;
  }
  if (hasBanned(name) || hasBanned(message)) {
    showToast("사용할 수 없는 단어가 있어요");
    return;
  }
  if (!db) {
    showToast("어항 준비 중이에요 🛠️");
    return;
  }

  saveBtn.disabled = true;
  saveBtn.textContent = "넣는 중…";

  const { data, error } = await db
    .rpc("save_fish", {
      p_player_id: getPlayerId(),
      p_name: name,
      p_message: message,
      p_shape: draft.shape,
      p_body: draft.body,
      p_fin: draft.fin,
      p_pattern: draft.pattern,
    })
    .single();

  saveBtn.disabled = false;
  saveBtn.textContent = "🫧 어항에 넣기";

  if (error) {
    console.error(error);
    const msg = /[가-힣]/.test(error.message || "") ? error.message : "넣지 못했어요. 다시 시도해주세요 😢";
    showToast(msg);
    return;
  }

  myFishId = data.fish_id;
  myFish = {
    id: data.fish_id, name, message,
    shape: draft.shape, body_color: draft.body, fin_color: draft.fin, pattern: draft.pattern,
  };

  // 내 물고기는 새로 퐁당 들어오게
  swimmers = swimmers.filter((s) => s.data.id !== myFishId);
  swimmers.push(makeSwimmer(myFish, true));
  await loadFish();

  editorEl.hidden = true;
  $("lostHint").hidden = true;
  openBtn.textContent = "🎨 내 물고기 다시 꾸미기";
  shareBtn.hidden = false;
  document.querySelector(".tank-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
  showToast(data.result === "new" ? "퐁당! 어항에 들어갔어요 🫧" : "내 물고기를 새로 꾸몄어요 🎨");
});

// ---------- 공유 ----------
shareBtn.addEventListener("click", async () => {
  const url = "https://ge323.github.io/gongjakso/pixel-fish/";
  const name = myFish ? myFish.name : "내 물고기";
  const text = `🐟 픽셀 어항에 '${name}'가 살고 있어요!\n찾아와서 같이 헤엄쳐요 🫧\n\n👉 ${url}`;

  if (navigator.share) {
    try {
      await navigator.share({ title: "픽셀 어항", text });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast("복사했어요! 친구에게 보내보세요 💌");
  } catch (e) {
    showToast("복사에 실패했어요 😢");
  }
});

function showToast(message, ms = 2200) {
  toastEl.textContent = message;
  toastEl.classList.add("is-show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toastEl.classList.remove("is-show"), ms);
}

// ---------- 시작 ----------
(async function start() {
  renderOptions();
  requestAnimationFrame(loop);
  await loadMyFish();
  $("lostHint").hidden = !db || myFishId !== null; // 내 물고기가 없을 때만 안내
  await loadFish();
  await loadFeedsLeft();
  if (db) setInterval(loadFish, REFRESH_MS);
})();
