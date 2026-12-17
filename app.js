import { TOPICS, TOPICS_VERSION } from './topics.js';
import { pickTopic, parseRound, serializeDraft, parseDraft } from './game.js';

// GitHub Pages 同帳號的網站共用 localStorage，因此 key 要有專案前綴。
// v1 含有代碼且題目順序不同，因此改用 v2，避免舊圖對應到錯誤的題目。
const STORAGE_KEY = 'draw-guess:v2';

// 筆畫座標與線寬都以這個邏輯畫布為準，顯示時再等比例縮放。
const WIDTH = 900;
const HEIGHT = 1200;

const COLORS = [
  ['黑色', '#22252b'],
  ['紅色', '#d92d20'],
  ['橘色', '#f28c28'],
  ['黃色', '#f7cf3c'],
  ['綠色', '#2e9e5b'],
  ['藍色', '#2970d6'],
  ['咖啡色', '#8a5a36'],
  ['白色（橡皮擦）', '#ffffff'],
];
const SIZES = [['細', 8], ['中', 20], ['粗', 48]];

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const stage = $('stage');
const topicButton = $('topic');

let game = { round: 1, drawings: {} }; // drawings 以題號為 key，保留每一題的筆畫
let color = COLORS[0][1];
let size = SIZES[1][1];
let activePointer = null; // 正在作畫的手指，null 代表沒有在畫

// 目前這一題的筆畫
const currentStrokes = () => (game.drawings[game.round] ??= []);

// ---- 暫存 ----

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, serializeDraft(game));
    $('storage-warning').hidden = true;
  } catch {
    $('storage-warning').hidden = false; // 空間不足或被停用時仍可繼續畫
  }
}

function loadDraft() {
  try {
    return parseDraft(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage 被停用時，本來就沒有暫存可清除
  }
}

// ---- 畫布 ----

function drawStroke({ color, size, points }) {
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (points.length === 2) {
    ctx.arc(points[0], points[1], size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.stroke();
}

function redraw() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  currentStrokes().forEach(drawStroke);
  $('undo').disabled = currentStrokes().length === 0;
}

// 依可用空間等比例縮放畫布；改變 canvas 尺寸會清空內容，所以要重畫。
function fitCanvas() {
  const width = Math.min(stage.clientWidth, (stage.clientHeight * WIDTH) / HEIGHT);
  if (width <= 0) return;
  const pixelWidth = Math.round(width * devicePixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${(width * HEIGHT) / WIDTH}px`;
  canvas.width = pixelWidth;
  canvas.height = Math.round((pixelWidth * HEIGHT) / WIDTH);
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  redraw();
}

function toPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return [
    Math.round(((event.clientX - rect.left) / rect.width) * WIDTH),
    Math.round(((event.clientY - rect.top) / rect.height) * HEIGHT),
  ];
}

canvas.addEventListener('pointerdown', (event) => {
  const canDraw = document.body.dataset.screen === 'draw' && activePointer === null;
  if (!canDraw || event.button !== 0) return;
  activePointer = event.pointerId;
  canvas.setPointerCapture(activePointer);
  const stroke = { color, size, points: toPoint(event) };
  currentStrokes().push(stroke);
  drawStroke(stroke);
});

canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId !== activePointer) return;
  const { color, size, points } = currentStrokes().at(-1);
  const [x, y] = toPoint(event);
  const [lastX, lastY] = points.slice(-2);
  if (x === lastX && y === lastY) return;
  points.push(x, y);
  drawStroke({ color, size, points: [lastX, lastY, x, y] });
});

// 觸控被系統中斷（例如來電）時，也保留已經畫好的部分。
function endStroke(event) {
  if (event.pointerId !== activePointer) return;
  activePointer = null;
  $('undo').disabled = false;
  save();
}
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);

// ---- 題目 ----

function showTopic() {
  topicButton.textContent = pickTopic(TOPICS, game.round);
}

function hideTopic() {
  topicButton.textContent = '按住看題目';
}

topicButton.addEventListener('pointerdown', (event) => {
  topicButton.setPointerCapture(event.pointerId);
  showTopic();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) {
  topicButton.addEventListener(type, hideTopic);
}
topicButton.addEventListener('keydown', (event) => {
  if (event.key === ' ' || event.key === 'Enter') showTopic();
});
topicButton.addEventListener('contextmenu', (event) => event.preventDefault());
document.addEventListener('visibilitychange', hideTopic);

// ---- 畫面流程 ----

function setScreen(screen) {
  hideTopic();
  document.body.dataset.screen = screen;
  fitCanvas();
}

function play(nextGame) {
  game = nextGame;
  $('progress').textContent = `第 ${game.round} 題`;
  $('previous').disabled = game.round === 1;
  setScreen('draw');
  save();
}

$('start-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const round = parseRound($('round').value);
  $('start-error').textContent = round ? '' : '題號需為 1 以上的整數。';
  if (round) play({ round, drawings: {} });
  else $('round').focus();
});

// 作畫途中忽略按鈕，避免另一根手指誤觸而弄亂正在畫的筆畫。
function onClick(id, action) {
  $(id).addEventListener('click', () => {
    if (activePointer === null) action();
  });
}

onClick('undo', () => {
  currentStrokes().pop();
  redraw();
  save();
});

onClick('clear', () => {
  if (!currentStrokes().length || !confirm('要清空這一題的圖嗎？')) return;
  game.drawings[game.round] = [];
  redraw();
  save();
});

onClick('next', () => {
  play({ ...game, round: game.round + 1 });
});

onClick('previous', () => {
  play({ ...game, round: game.round - 1 });
});

onClick('restart', () => {
  if (confirm('要從第 1 題重頭開始嗎？所有題目的圖都會清除。')) {
    play({ round: 1, drawings: {} });
  }
});

onClick('leave', () => {
  if (!confirm('要離開嗎？所有題目的圖都會清除。')) return;
  clearDraft();
  setScreen('start');
});

onClick('show', () => setScreen('show'));
onClick('back', () => setScreen('draw'));

// ---- 初始化 ----

// 建立一組單選按鈕，並標示目前選取的項目。
function createPicker(container, options, selected, decorate, onPick) {
  const buttons = options.map(([label, value]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.ariaLabel = label;
    button.ariaPressed = String(value === selected);
    decorate(button, value);
    button.addEventListener('click', () => {
      for (const other of buttons) other.ariaPressed = String(other === button);
      onPick(value);
    });
    return button;
  });
  container.append(...buttons);
}

createPicker($('colors'), COLORS, color,
  (button, value) => button.style.setProperty('--swatch', value),
  (value) => { color = value; });
createPicker($('sizes'), SIZES, size,
  (button, value) => button.style.setProperty('--dot', `${4 + value / 2.4}px`),
  (value) => { size = value; });

$('version').textContent = `題庫版本 ${TOPICS_VERSION}，共 ${TOPICS.length} 題。三支手機的版本要相同。`;
new ResizeObserver(fitCanvas).observe(stage);

const draft = loadDraft();
if (draft) play(draft);
