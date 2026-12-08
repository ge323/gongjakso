// 🪙 동전 끝에 세우기 — script v1
// 게임(3D·물리)은 아래 블록, 랭킹·서버 통신은 Rank
const SB_URL = 'https://mamunluhjcrmharnrqdz.supabase.co';
const SB_KEY = 'sb_publishable_eh0u-VyFBgXRSovoBPrgsQ_F2pYPjWU';

// 서버 함수 호출 → { data, error }
const db = {
  async rpc(fn, args = {}) {
    try {
      const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SB_KEY },
        body: JSON.stringify(args),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) return { data: null, error: new Error((j && (j.message || j.hint)) || `HTTP ${r.status}`) };
      return { data: j, error: null };
    } catch (e) {
      return { data: null, error: e };
    }
  },
};

// ---------- 기기 신원 ----------
function uuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 3 | 8)).toString(16);
  });
}
const PLAYER = (() => {
  try {
    let id = localStorage.getItem('coin-edge-player');
    if (!id) { id = uuid(); localStorage.setItem('coin-edge-player', id); }
    return id;
  } catch (e) { return uuid(); }
})();

// ---------- 랭킹 ----------
const Rank = {
  round: null,       // 미리 받아 둔 판 번호
  offline: false,
  onBest: null,

  async next() {
    const { data, error } = await db.rpc('coin_start_round', { p_player: PLAYER });
    Rank.round = error ? null : data;
    Rank.offline = !!error;
  },

  // 튕긴 순간 호출. 서버에는 힘(p)과 당긴 시간만 보냄
  async submit(power, pullMs) {
    if (!Rank.round) await Rank.next();
    const round = Rank.round; Rank.round = null;
    if (!round) return null;
    const { data, error } = await db.rpc('coin_submit', { p_player: PLAYER, p_round: round, p_power: power, p_pull_ms: pullMs });
    Rank.next();
    if (error) { console.warn('coin_submit', error.message); return null; }
    return data;
  },

  async board() {
    const { data, error } = await db.rpc('coin_board', { p_player: PLAYER });
    const list = document.getElementById('rankList'), my = document.getElementById('myRank');
    if (error || !data) { list.innerHTML = '<li class="empty">랭킹을 불러오지 못했어요</li>'; return; }
    list.textContent = '';
    if (!data.top.length) list.innerHTML = '<li class="empty">아직 기록이 없어요. 첫 주인공이 되어 보세요!</li>';
    data.top.forEach(row => {
      const li = document.createElement('li'); if (row.me) li.className = 'me';
      const no = document.createElement('span'); no.className = 'no'; no.textContent = row.rank;
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = row.name;
      const mm = document.createElement('span'); mm.className = 'mm'; mm.textContent = Number(row.gap).toFixed(1) + 'mm';
      if (row.pending) { const c = document.createElement('span'); c.className = 'chk'; c.textContent = '확인 중'; mm.append(c); }
      li.append(no, nm, mm); list.append(li);
    });
    if (data.me) {
      my.hidden = false;
      my.innerHTML = '';
      my.append('내 기록 ');
      const b = document.createElement('b'); b.textContent = `${Number(data.me.gap).toFixed(1)}mm · ${data.me.rank}위`; my.append(b);
      my.append(` / ${data.total}명`);
      if (Rank.onBest) Rank.onBest(Number(data.me.gap));
    } else my.hidden = true;
  },

  // TOP10에 들었는데 이름이 없으면
  askName(rank) {
    const sheet = document.getElementById('nameSheet');
    try { if (sessionStorage.getItem('coin-edge-name-skip')) return; } catch (e) {}
    document.getElementById('nameRank').textContent = rank;
    document.getElementById('nameErr').textContent = '';
    const input = document.getElementById('nameInput');
    try { input.value = localStorage.getItem('coin-edge-nickname') || ''; } catch (e) {}
    sheet.hidden = false;
    setTimeout(() => input.focus(), 50);
  },
};

(() => {
  const sheet = document.getElementById('nameSheet');
  const form = document.getElementById('nameForm');
  const input = document.getElementById('nameInput');
  const err = document.getElementById('nameErr');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = input.value.trim().slice(0, 10);
    if (!name) { err.textContent = '이름을 적어 주세요'; return; }
    const { error } = await db.rpc('coin_set_name', { p_player: PLAYER, p_name: name });
    if (error) { err.textContent = /bad name/.test(error.message) ? '쓸 수 없는 이름이에요' : '저장하지 못했어요. 다시 눌러 주세요'; return; }
    try { localStorage.setItem('coin-edge-nickname', name); } catch (e) {}
    sheet.hidden = true;
    Rank.board();
  });
  document.getElementById('nameSkip').addEventListener('click', () => {
    try { sessionStorage.setItem('coin-edge-name-skip', '1'); } catch (e) {}
    sheet.hidden = true;
  });
  Rank.next();
  Rank.board();
})();


{
const stage = document.getElementById('stage');
const $msg = document.getElementById('msg');
if (!window.THREE) { $msg.textContent = '3D를 불러오지 못했어요. 새로고침해 주세요.'; }
else start();

function start() {
const L = 420, R = 13, TH = 2.2;   // 출발~끝(mm), 동전 반지름, 두께
const A = 700, K = 0.35;           // 마찰 감속, 튕긴 속도→거리
const $big = document.getElementById('big'), $grade = document.getElementById('grade');
const $pwFill = document.getElementById('pwFill'), $pwTxt = document.getElementById('pwTxt');
const PW_MAX = 1.3;   // 막대 꼭대기 = 끝까지 거리의 130%
function setPower(p) {
  const k = Math.max(0, Math.min(p, PW_MAX)) / PW_MAX;
  $pwFill.style.height = (k * 100) + '%';
  $pwFill.className = p > 1 ? 'over' : p > .9 ? 'near' : '';
  $pwTxt.textContent = '힘 ' + Math.round(p * 100) + '%';
}
/* 지난 3판의 힘 자리 + 결과 → 다음 판 세기 가늠 */
const ghosts = [];
function addGhost(p, label, fail) {
  ghosts.unshift({ p, label, fail }); ghosts.length = Math.min(ghosts.length, 3);
  const box = document.getElementById('pwGhost'); box.textContent = '';
  ghosts.forEach((g, i) => {
    const d = document.createElement('div');
    d.className = 'gh' + (g.fail ? ' f' : '') + (i ? ' old' : '');
    d.style.bottom = (Math.min(g.p, PW_MAX) / PW_MAX * 100) + '%';
    d.textContent = g.label;   // 숫자만, textContent
    box.appendChild(d);
  });
}
const $rankLine = document.getElementById('rankLine');
const $hint = document.getElementById('hint'), $tries = document.getElementById('tries'), $best = document.getElementById('best');

/* ---------- 렌더러 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);
$msg.remove();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07080b);
scene.fog = new THREE.Fog(0x07080b, 900, 3200);
const cam = new THREE.PerspectiveCamera(45, 1, 2, 6000);
let VW = 1, VH = 1;

function canvasTex(w, h, paint, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* 반사용 주변 환경: 따뜻한 스탠드 + 차가운 창문 빛 */
const envTex = canvasTex(512, 256, (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#1b1f2a'); bg.addColorStop(1, '#0a0b0e');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const lamp = g.createRadialGradient(150, 50, 2, 150, 50, 70);
  lamp.addColorStop(0, '#fff2d8'); lamp.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = lamp; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(150,180,230,.35)'; g.fillRect(360, 40, 70, 90);
  g.fillStyle = 'rgba(120,80,45,.6)'; g.fillRect(0, 150, w, 106);
});
envTex.mapping = THREE.EquirectangularReflectionMapping;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(envTex).texture;

/* ---------- 조명 ---------- */
scene.add(new THREE.HemisphereLight(0x7d8cb0, 0x1a1008, 0.35));
const lamp = new THREE.SpotLight(0xffd3a0, 2.2, 0, 0.62, 0.7, 1);
lamp.position.set(-260, 620, -230); lamp.target.position.set(0, 0, -330);
lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0004;
lamp.shadow.camera.near = 200; lamp.shadow.camera.far = 1400;
scene.add(lamp, lamp.target);
const rim = new THREE.DirectionalLight(0x9fb6ff, 0.35); rim.position.set(300, 200, -900); scene.add(rim);

/* ---------- 책상 (나뭇결은 진행 방향) ---------- */
const wood = canvasTex(1024, 2048, (g, w, h) => {
  const base = g.createLinearGradient(0, 0, w, 0);
  base.addColorStop(0, '#6e4224'); base.addColorStop(.5, '#84522d'); base.addColorStop(1, '#6a3f22');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x0 = rnd() * w, amp = 4 + rnd() * 14, f = .002 + rnd() * .004, ph = rnd() * 6;
    g.strokeStyle = rnd() < .7 ? `rgba(45,22,8,${.08 + rnd() * .2})` : `rgba(255,214,160,${.04 + rnd() * .08})`;
    g.lineWidth = .6 + rnd() * 2.4; g.beginPath();
    for (let y = 0; y <= h; y += 16) { const x = x0 + Math.sin(y * f + ph) * amp + Math.sin(y * f * 3.1) * amp * .3; y ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 3; i++) {   // 옹이
    const cx = rnd() * w, cy = rnd() * h;
    for (let k = 10; k > 0; k--) { g.strokeStyle = `rgba(50,25,10,${.05 + k * .015})`; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, k * 5, k * 14, 0, 0, 7); g.stroke(); }
  }
});
const TZ0 = 360, TW = 900, TD = L + TZ0;
const tableMat = new THREE.MeshStandardMaterial({ map: wood, roughness: .55, metalness: 0 });
const table = new THREE.Mesh(new THREE.BoxGeometry(TW, 34, TD), tableMat);
table.position.set(0, -17, (TZ0 - L) / 2); table.receiveShadow = true; scene.add(table);
const lip = new THREE.Mesh(new THREE.BoxGeometry(TW, 2, 2), new THREE.MeshStandardMaterial({ color: 0xc8936a, roughness: .4 }));
lip.position.set(0, -.6, -L + 1); scene.add(lip);   // 모서리 하이라이트

const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: .9 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -760; floor.receiveShadow = true; scene.add(floor);

/* 멀리 흐릿한 방 불빛 */
const bokeh = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.55, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
[[-700, 260, 0xffb66b, 260], [-380, 120, 0xffd9a0, 160], [520, 340, 0x8fb4ff, 220], [880, 60, 0xffc07a, 180], [150, 480, 0xffe2b8, 120], [-1000, 520, 0x9ec0ff, 200]]
  .forEach(([x, y, c, s]) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokeh, color: c, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.position.set(x, y, -2400); sp.scale.set(s, s, 1); scene.add(sp);
  });

/* ---------- 소품: 줄자 · 머그컵 · 연필 ---------- */
const TAPE = 170;
const tapeTex = canvasTex(160, 2176, (g, w, h) => {
  g.fillStyle = '#f1c232'; g.fillRect(0, 0, w, h);
  const pxmm = h / TAPE; g.fillStyle = '#16120a'; g.font = 'bold 34px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  for (let m = 0; m <= TAPE; m++) {
    const y = m * pxmm, len = m % 10 === 0 ? 62 : m % 5 === 0 ? 42 : 24;
    g.fillRect(0, y - 1.5, len, 3);
    if (m % 10 === 0 && m > 0) g.fillText(String(m / 10), 70, y);
  }
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(w - 6, 0, 6, h);
});
const tape = new THREE.Mesh(new THREE.PlaneGeometry(30, TAPE), new THREE.MeshStandardMaterial({ map: tapeTex, roughness: .45 }));
tape.rotation.x = -Math.PI / 2; tape.position.set(38, .25, -L + TAPE / 2); tape.receiveShadow = true; scene.add(tape);
const hook = new THREE.Mesh(new THREE.BoxGeometry(30, 10, 1.4), new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: .3 }));
hook.position.set(38, -4.5, -L - .8); scene.add(hook);

const ceramic = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: .35 });
const mug = new THREE.Mesh(new THREE.CylinderGeometry(42, 39, 100, 48, 1, true), ceramic);
mug.position.set(-210, 50, -120); mug.castShadow = true; scene.add(mug);
const coffee = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0x2a160a, roughness: .15 }));
coffee.rotation.x = -Math.PI / 2; coffee.position.set(-210, 86, -120); scene.add(coffee);
const handle = new THREE.Mesh(new THREE.TorusGeometry(22, 6, 16, 32), ceramic);
handle.position.set(-252, 52, -120); handle.rotation.y = Math.PI / 2; handle.castShadow = true; scene.add(handle);

const pencil = new THREE.Group();
const body = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 150, 6), new THREE.MeshStandardMaterial({ color: 0xe8b61d, roughness: .5 }));
const tip = new THREE.Mesh(new THREE.ConeGeometry(4, 18, 6), new THREE.MeshStandardMaterial({ color: 0xe6c79c, roughness: .8 }));
tip.position.y = 84;
const eraser = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 12, 12), new THREE.MeshStandardMaterial({ color: 0xd9827a, roughness: .9 }));
eraser.position.y = -81;
pencil.add(body, tip, eraser); pencil.rotation.set(0, .5, Math.PI / 2);
pencil.position.set(150, 4, -40); pencil.traverse(o => { o.castShadow = true; }); scene.add(pencil);

/* ---------- 동전 ---------- */
const faceTex = canvasTex(512, 512, (g, w) => {
  const c = w / 2, r = g.createRadialGradient(c * .7, c * .6, 10, c, c, c);
  r.addColorStop(0, '#f4f6f8'); r.addColorStop(1, '#a9b0b8'); g.fillStyle = r; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(60,66,74,.55)'; g.lineWidth = 10; g.beginPath(); g.arc(c, c, c * .86, 0, 7); g.stroke();
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; g.fillStyle = 'rgba(70,76,84,.45)'; g.beginPath(); g.arc(c + Math.cos(a) * c * .93, c + Math.sin(a) * c * .93, 4, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(60,66,74,.5)'; g.font = 'bold 150px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('100', c, c + 6);
});
faceTex.center.set(.5, .5); faceTex.rotation = Math.PI;   // 숫자가 보는 쪽으로 바로 서게
const sideTex = canvasTex(512, 16, (g, w, h) => { g.fillStyle = '#b9bfc6'; g.fillRect(0, 0, w, h); g.fillStyle = '#7d848c'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 2, h); });
const coinSide = new THREE.MeshStandardMaterial({ map: sideTex, metalness: .85, roughness: .32, envMapIntensity: 1.6 });
const coinFace = new THREE.MeshStandardMaterial({ map: faceTex, metalness: .8, roughness: .3, envMapIntensity: 1.6 });
const coin = new THREE.Mesh(new THREE.CylinderGeometry(R, R, TH, 64), [coinSide, coinFace, coinFace]);
coin.castShadow = true; coin.receiveShadow = true; scene.add(coin);
const ring = new THREE.Mesh(new THREE.RingGeometry(R + 4, R + 5.2, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = .3; scene.add(ring);

/* ---------- 블록형 오른손: 엄지로 검지를 걸고 있다가 튕기기 ---------- */
const skin = new THREE.MeshStandardMaterial({ color: 0xf2c29b, roughness: .75, emissive: 0x2a1006 });
const skinDark = new THREE.MeshStandardMaterial({ color: 0xe5ad85, roughness: .75, emissive: 0x200a04 });
// 모서리가 둥근 상자
function rbox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 5, 5, 5), P = g.attributes.position, N = g.attributes.normal;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    c.set(Math.max(-hw, Math.min(hw, v.x)), Math.max(-hh, Math.min(hh, v.y)), Math.max(-hd, Math.min(hd, v.z)));
    const n = v.clone().sub(c);
    if (n.lengthSq() > 1e-6) { n.normalize(); P.setXYZ(i, c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); N.setXYZ(i, n.x, n.y, n.z); }
  }
  return g;
}
function block(w, h, len, mat = skin) {   // 뒤끝이 원점, -z로 뻗는 마디
  const g = rbox(w, h, len + w * .35, Math.min(w, h) * .42); g.translate(0, 0, -len / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
const hand = new THREE.Group(); scene.add(hand);
const YAW = .42;   // 오른손이라 동전 오른쪽 뒤에서 비스듬히
function finger(base, segs, w, h) {
  const js = []; let par = new THREE.Group(); par.position.set(...base); hand.add(par);
  segs.forEach((len, i) => {
    const j = new THREE.Group(); par.add(j); js.push(j);
    j.add(block(w - i * 1.2, h - i * .8, len, i === 2 ? skinDark : skin));
    const next = new THREE.Group(); next.position.z = -len; j.add(next); par = next;
  });
  const tip = new THREE.Object3D(); tip.position.z = -w * .2; par.add(tip);
  return { js, tip };
}
const IDX = finger([0, 0, 0], [34, 22, 17], 16, 14);
const others = [
  finger([18, 0, -2], [38, 25], 16.5, 14.5),
  finger([35, -1, 1], [35, 23], 15.5, 14),
  finger([50, -3, 7], [28, 19], 13.5, 12.5),
];
const palm = new THREE.Mesh(rbox(66, 26, 62, 11), skin); palm.position.set(25, 3, 33); palm.castShadow = true; hand.add(palm);
const arm = block(50, 40, 230); arm.rotation.x = Math.PI - .3; arm.position.set(25, 6, 58); hand.add(arm);
hand.rotation.y = YAW;

const CURL = [-.55, -1.45, -1.2], TILT = [-.72, -.06, -.02];   // 손을 세워 위에서 아래로 튕김
function curl(c) { IDX.js.forEach((j, i) => { j.rotation.x = TILT[i] + CURL[i] * c; }); }
const LIFT = 8, COCK = .8;
// 1) 다 편 순간 검지 끝이 동전 뒤에 닿도록 손 위치
curl(0); hand.position.set(0, 0, 0); hand.updateMatrixWorld(true);
const tip0 = new THREE.Vector3(); IDX.tip.getWorldPosition(tip0);
const HAND_BASE = new THREE.Vector3(0, 7, R + 6).sub(tip0);
// 2) 나머지 세 손가락: 주먹 쥐듯 둥글게 말아 넣음
hand.position.copy(HAND_BASE); hand.position.y += COCK * LIFT; curl(COCK);
others.forEach((f, n) => { f.js[0].rotation.x = -1.25 - n * .05; f.js[1].rotation.x = -1.75; });
// 3) 엄지: 접힌 검지 끝을 받치도록 그쪽을 향해 뻗음
hand.updateMatrixWorld(true);
const cockTip = new THREE.Vector3(); IDX.tip.getWorldPosition(cockTip);
const thumb = new THREE.Group(); thumb.position.set(-8, -7, 40); hand.add(thumb);
hand.updateMatrixWorld(true);
const thumbW = new THREE.Vector3(); thumb.getWorldPosition(thumbW);
const tLen = thumbW.distanceTo(cockTip) - 4;
thumb.lookAt(cockTip);
const tA = block(19, 16, tLen * .55); tA.rotation.y = Math.PI; thumb.add(tA);
const tB = block(17, 15, tLen * .45, skinDark); tB.rotation.y = Math.PI; tB.position.z = tLen * .55; thumb.add(tB);

let handC = COCK, handBack = 4, handOut = 0, shake = 0;
const BACK = new THREE.Vector3(Math.sin(YAW), 0, Math.cos(YAW));
function poseHand() {
  curl(handC);
  const d = handBack + handOut * 80;
  hand.position.set(HAND_BASE.x + BACK.x * d, HAND_BASE.y + Math.max(0, handC) * LIFT + handOut * 25, HAND_BASE.z + BACK.z * d);
}

/* ---------- 상태 ---------- */
let state = 'ready', pos = 0, v0 = 0, t = 0, fallT = 0, fallV = 0, fellAt = 0;
let tries = 0, best = null, audio = null, lastP = 0, hang = 0, doneT = 0, clock = 0;
Rank.onBest = b => { best = b; showBest(); };
showBest(); $hint.hidden = false;

function fit() {
  const r = stage.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false); VW = r.width; VH = r.height;
  cam.aspect = r.width / r.height; cam.updateProjectionMatrix();
}
const ro = new ResizeObserver(fit); ro.observe(stage); fit();

/* ---------- 소리 ---------- */
function ac() {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audio && audio.state === 'suspended') audio.resume();
  return audio;
}
function slideSound(dur) {
  const a = ac(); if (!a) return;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .8;
  const g = a.createGain(); g.gain.setValueAtTime(.0001, a.currentTime);
  g.gain.exponentialRampToValueAtTime(.16, a.currentTime + .02);
  g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + dur);
  s.connect(f).connect(g).connect(a.destination); s.start();
}
function tak() {   // 손톱이 동전을 치는 '탁'
  const a = ac(); if (!a) return;
  const n = Math.ceil(a.sampleRate * .06), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
  const s = a.createBufferSource(); s.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
  const g = a.createGain(); g.gain.value = .5;
  s.connect(f).connect(g).connect(a.destination); s.start();
  ping([3100, 4700], .035, .25);
}
function ping(freqs, vol, dur, delay = 0) {
  const a = ac(); if (!a) return; const t0 = a.currentTime + delay;
  freqs.forEach(fr => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = fr; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur); });
}

/* ---------- 입력: 아래로 당겼다 놓기 (새총처럼) ---------- */
let pull = null;   // { y0, p }
const PULL_FULL = .42;   // 화면 높이의 42%를 당기면 힘 최대(130%)
stage.addEventListener('pointerdown', e => {
  ac();
  if (state === 'moving' || state === 'falling' || state === 'flick') return;
  if (state === 'done') reset();
  pull = { y0: e.clientY, p: 0, t0: performance.now() };
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', e => {
  if (!pull) return;
  const h = stage.getBoundingClientRect().height;
  const k = Math.max(0, Math.min(1, (e.clientY - pull.y0) / (h * PULL_FULL)));
  pull.p = k * PW_MAX; setPower(pull.p);
});
let flickT = 0, flickC = 0, flickB = 0, pendingP = 0, pendingMs = 0, sent = null;
stage.addEventListener('pointerup', () => {
  if (!pull || state !== 'ready') { pull = null; return; }
  const p = pull.p, pullMs = Math.round(performance.now() - pull.t0); pull = null;
  if (p < .04) { setPower(0); return; }   // 거의 안 당겼으면 취소
  state = 'flick'; flickT = 0; flickC = handC; flickB = handBack; pendingP = p; pendingMs = pullMs;   // 손가락이 펴지는 순간 → 동전 출발
});
stage.addEventListener('pointercancel', () => { pull = null; setPower(0); });

function shoot(p) {
  const target = p * L; v0 = Math.sqrt(2 * A * target);
  lastP = p;
  sent = Rank.submit(p, pendingMs);   // 서버에 힘만 보냄 → 서버가 같은 공식으로 거리 계산
  $rankLine.textContent = '';
  t = 0; pos = 0; state = 'moving';
  $hint.hidden = true; $big.textContent = ''; $grade.textContent = '';
  tries++; $tries.textContent = tries; ring.visible = false;
  slideSound(Math.min(v0 / A, 3));
}
function reset() {
  state = 'ready'; pos = 0; fallT = 0;
  coin.rotation.set(0, 0, 0); coin.visible = true; ring.visible = true;
  $big.textContent = ''; $big.className = 'big'; $grade.textContent = ''; $hint.hidden = false; $rankLine.textContent = '';
  setPower(0); hang = 0;
}
function finish(fell) {
  state = 'done'; doneT = 0;
  if (fell) {
    $big.textContent = '떨어짐!'; $big.className = 'big fail'; $grade.textContent = '아깝다, 조금 셌어요';
    addGhost(lastP, '떨어짐', true); showRank(true); return;
  }
  const gap = Math.max(0, L - pos);
  addGhost(lastP, gap.toFixed(1) + 'mm', false);
  $big.textContent = gap.toFixed(1) + 'mm'; $big.className = 'big';
  hang = gap < R ? (R - gap) / (2 * R) : 0;   // 동전이 책상 밖으로 나간 비율
  $grade.textContent = hang > 0 ? `동전 ${Math.round(hang * 100)}%가 허공에!` : gap <= 20 ? '조금만 더 세게' : '더 세게!';
  if (gap <= .5) $grade.textContent = '신의 손가락 · ' + $grade.textContent;
  ping([2400], .05, .08);
  if (hang > 0) ping([1320, 1980], .04, .9, .25);
  showRank(false);
}
// 서버 결과: 전체 순위 · 바로 위와의 차이 · 랭킹 들면 이름 받기
async function showRank(fell) {
  const p = sent; sent = null;
  const r = p ? await p : null;
  if (!r) { if (Rank.offline) $rankLine.textContent = '서버 연결이 안 돼서 이번 판은 기록되지 않았어요'; return; }
  if (r.best != null) { best = Number(r.best); showBest(); }
  if (fell || r.rank == null) return;
  const pct = Math.max(1, Math.ceil(r.rank / r.total * 100));
  let line = r.new_best ? `🎉 내 최고 기록! 전체 ${r.rank}위` : `내 최고 ${Number(r.best).toFixed(1)}mm · 전체 ${r.rank}위`;
  if (r.total >= 10) line += ` · 상위 ${pct}%`;
  if (r.new_best && r.above_gap != null) line += ` · ${r.rank - 1}위까지 ${(Number(r.best) - Number(r.above_gap)).toFixed(1)}mm`;
  if (r.pending) line += ' · 확인 중';
  $rankLine.textContent = line;
  Rank.board();
  if (r.needs_name) Rank.askName(r.rank);
}
function showBest() { $best.textContent = best === null ? '-' : best.toFixed(1) + 'mm'; }

/* ---------- 물리 + 카메라 ---------- */
// 카메라는 사람 눈 위치에 고정 (돌지 않음). 확대는 화면 일부를 당겨 보는 방식(줌)만 사용
const CAM_P = new THREE.Vector3(0, 300, 330), CAM_L = new THREE.Vector3(0, 0, -47);
let zoomZ = 1, fx = .5, fy = .5;
const tmpV = new THREE.Vector3();
function step(dt) {
  if (state === 'moving') {
    const left = L - pos, v = v0 - A * t;
    t += dt * ((left < 28 && v < 260) ? .3 : 1);          // 끝 근처 슬로모션
    const tStop = v0 / A; if (t > tStop) t = tStop;
    pos = v0 * t - A * t * t / 2;
    if (pos > L) { state = 'falling'; fallT = 0; fallV = Math.max(v0 - A * t, 50); fellAt = pos; ping([2900, 4100], .06, .5, .45); }
    else if (t >= tStop) finish(false);
  } else if (state === 'falling') {
    fallT += dt;
    if (fallT > 1.1) { coin.visible = false; finish(true); }
  }

  // 동전 위치·기울기
  let y = TH / 2, z = -pos, rx = 0;
  if (state === 'falling' || (state === 'done' && !coin.visible)) {
    const k = Math.min(1, fallT / .35);
    z = -(fellAt + fallV * fallT * .5 + k * R * .6);
    rx = -k * 1.25 - Math.max(0, fallT - .35) * 4;
    y = TH / 2 - k * 4 - Math.max(0, fallT - .25) ** 2 * 4200;
  }
  clock += dt; if (state === 'done') doneT += dt;
  // 손: 대기 = 검지를 접고 대기 / 당기는 동안 = 더 접고 뒤로 / 놓으면 = 탁 펴며 동전을 침 / 그 뒤 = 물러남
  if (state === 'ready') {
    const k = pull ? pull.p / PW_MAX : 0;
    handC += ((COCK + .25 * k) - handC) * Math.min(1, dt * 20);   // 당길수록 검지를 더 세게 걸어 둠
    handBack += ((4 + 10 * k) - handBack) * Math.min(1, dt * 20);
    handOut += (0 - handOut) * Math.min(1, dt * 5);
  } else if (state === 'flick') {
    flickT += dt; const k = Math.min(1, flickT / .07), e = k * k;
    handC = flickC * (1 - e); handBack = flickB * (1 - e);
    if (k >= 1) { handC = -.14; shake = 1; tak(); shoot(pendingP); }   // 탕! 살짝 젖혀지며 화면 흔들림
  } else {
    handC += (.2 - handC) * Math.min(1, dt * 4);
    handOut += (1 - handOut) * Math.min(1, dt * 1.6);
  }
  poseHand();
  if (state === 'done' && hang > 0) {                          // 걸쳐 있으면 잠깐 까딱까딱
    rx = Math.sin(doneT * 14) * .05 * hang * Math.exp(-doneT * 1.6);
  }
  coin.position.set(0, y, z); coin.rotation.x = rx;

  // 줌: 평소·날아갈 때 = 전체 길이 / 당기는 동안 = 손끝과 동전 / 끝 근처에 멈추면 = 동전 / 허공에 걸치면 = 더 가까이
  const gap = L - pos;
  let wantZ = 1, target = null;
  if ((state === 'ready' && pull) || state === 'flick') { wantZ = 1.7; target = tmpV.set(10, 15, 45); }
  else if (state === 'done' && coin.visible && gap < 60) { wantZ = hang > 0 ? 3.6 + Math.min(doneT, 4) * .12 : 2.6; target = tmpV.set(0, 2, -pos); }
  cam.position.copy(CAM_P); cam.lookAt(CAM_L); cam.clearViewOffset(); cam.updateMatrixWorld();
  if (target) { target.project(cam); const k = Math.min(1, dt * 6); fx += ((target.x + 1) / 2 - fx) * k; fy += ((1 - target.y) / 2 - fy) * k; }
  zoomZ += (wantZ - zoomZ) * Math.min(1, dt * (wantZ > zoomZ ? 4 : 3));
  shake = Math.max(0, shake - dt * 7);
  const w = VW / zoomZ, h = VH / zoomZ;
  let ox = Math.max(0, Math.min(VW - w, fx * VW - w / 2)), oy = Math.max(0, Math.min(VH - h, fy * VH - h / 2));
  if (shake > 0) { ox += (Math.random() - .5) * shake * 6; oy += (Math.random() - .5) * shake * 6; }
  if (zoomZ > 1.005 || shake > 0) cam.setViewOffset(VW, VH, ox, oy, w, h);
}

let prev = performance.now();
function loop(now) {
  const dt = Math.min(.05, (now - prev) / 1000); prev = now;
  step(dt); renderer.render(scene, cam);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
}
}
