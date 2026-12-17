// 執行方式：node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS, TOPICS_VERSION } from './topics.js';
import { pickTopic, parseRound, serializeDraft, parseDraft } from './game.js';

test('題庫沒有重複或空白的題目', () => {
  assert.equal(new Set(TOPICS).size, TOPICS.length);
  assert.ok(TOPICS.every((topic) => topic && topic === topic.trim()));
  assert.ok(Number.isInteger(TOPICS_VERSION));
});

test('依題庫順序出題，超過題數後循環', () => {
  assert.equal(pickTopic(TOPICS, 1), TOPICS[0]);
  assert.equal(pickTopic(TOPICS, 16), TOPICS[15]);
  assert.equal(pickTopic(TOPICS, TOPICS.length), TOPICS.at(-1));
  assert.equal(pickTopic(TOPICS, TOPICS.length + 1), TOPICS[0]);
});

test('起始題號必須是 1 以上的整數', () => {
  assert.equal(parseRound('1'), 1);
  assert.equal(parseRound('12'), 12);
  assert.equal(parseRound(' １２ '), 12);
  for (const text of ['', ' ', '0', '-1', '1.5', 'abc', '99999999999999999999']) {
    assert.equal(parseRound(text), null);
  }
});

test('暫存資料可以完整還原', () => {
  const draft = {
    round: 3,
    drawings: { 1: [{ color: '#d92d20', size: 20, points: [10, 20, 30, 40] }], 3: [] },
  };
  assert.deepEqual(parseDraft(serializeDraft(draft)), draft);
  assert.deepEqual(parseDraft(serializeDraft({ ...draft, drawings: {} })), { ...draft, drawings: {} });
});

test('損壞或格式錯誤的暫存視為沒有暫存', () => {
  const stroke = { color: '#000000', size: 8, points: [1, 2] };
  const valid = { round: 1, drawings: { 1: [stroke] } };
  assert.ok(parseDraft(JSON.stringify(valid)));

  for (const text of [null, '', '{壞掉', 'null', '[]', '{}']) assert.equal(parseDraft(text), null);
  for (const broken of [
    { ...valid, round: 0 },
    { ...valid, drawings: undefined },
    { ...valid, drawings: null },
    { ...valid, drawings: [] },
    { ...valid, drawings: { x: [stroke] } },
    { ...valid, drawings: { 1: 'x' } },
    { ...valid, drawings: { 1: [null] } },
    { ...valid, drawings: { 1: [{ ...stroke, color: 'red' }] } },
    { ...valid, drawings: { 1: [{ ...stroke, size: 0 }] } },
    { ...valid, drawings: { 1: [{ ...stroke, points: [1, 2, 3] }] } },
    { ...valid, drawings: { 1: [{ ...stroke, points: [1, null] }] } },
  ]) {
    assert.equal(parseDraft(JSON.stringify(broken)), null);
  }
});
