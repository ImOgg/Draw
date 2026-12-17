// 不碰 DOM 的遊戲邏輯，可直接用 Node 測試。

// 取得第 round 題；超過題數時從第 1 題循環。
export function pickTopic(topics, round) {
  return topics[(round - 1) % topics.length];
}

const isRound = (value) => Number.isSafeInteger(value) && value >= 1;

// 中文輸入法可能輸入全形數字，先轉成半形再檢查。
const normalize = (text) => text.normalize('NFKC').trim();

// 有效時回傳 1 以上的整數，無效時回傳 null。
export function parseRound(text) {
  const value = normalize(text);
  const round = Number(value);
  return /^[0-9]+$/.test(value) && isRound(round) ? round : null;
}

export function serializeDraft({ round, drawings }) {
  return JSON.stringify({ round, drawings });
}

const isStroke = (stroke) =>
  /^#[0-9a-f]{6}$/.test(stroke?.color) &&
  Number.isFinite(stroke.size) &&
  stroke.size > 0 &&
  Array.isArray(stroke.points) &&
  stroke.points.length >= 2 &&
  stroke.points.length % 2 === 0 &&
  stroke.points.every(Number.isFinite);

// drawings 以題號為 key，值為該題的所有筆畫。
const isDrawings = (drawings) =>
  drawings !== null &&
  typeof drawings === 'object' &&
  !Array.isArray(drawings) &&
  Object.entries(drawings).every(
    ([round, strokes]) =>
      parseRound(round) !== null && Array.isArray(strokes) && strokes.every(isStroke),
  );

// 還原暫存；內容不存在、損壞或格式不符時回傳 null。
export function parseDraft(text) {
  try {
    const { round, drawings } = JSON.parse(text);
    return isRound(round) && isDrawings(drawings) ? { round, drawings } : null;
  } catch {
    return null;
  }
}
