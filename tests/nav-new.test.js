// scripts/nav-new.js 자가 검사 (의존성 없음). 실행: node tests/nav-new.test.js
const assert = require('node:assert');
const { latestNoteDate, kstDate, mergeNavNew } = require('../scripts/nav-new');

const HEAD = ['이름', '카테고리', '게시일', '공개 여부', '한줄평 최초 기입일'];
const table = (heads, rows) => '<html><body><table class="notion-collection-table"><thead><tr>'
  + heads.map((h) => `<th class="x"><div><svg><path d="M0"></path></svg></div>${h}</th>`).join('')
  + '</tr></thead><tbody>'
  + rows.map(([slug, date, pub, firstLine]) => `<tr><td class="title"><a href="/darakbang-note/${slug}">${slug}</a></td>`
    + `<td><span class="notion-pill">특집</span></td><td class="date"><span class="date">${date}</span></td>`
    + `<td><span class="notion-pill">${pub}</span></td><td class="date">${firstLine || ''}</td></tr>`).join('')
  + '</tbody></table></body></html>';

// 공개 행 2개 중 늦은 날짜
assert.strictEqual(latestNoteDate(table(HEAD, [
  ['a', 'October 29, 2026', '공개'],
  ['b', 'December 5, 2026', '공개'],
])), '2026-12-05');

// 비공개 행 무시
assert.strictEqual(latestNoteDate(table(HEAD, [
  ['a', 'October 29, 2026', '공개'],
  ['secret', 'December 20, 2026', '비공개'],
])), '2026-10-29');

// /test 행 무시
assert.strictEqual(latestNoteDate(table(HEAD, [
  ['a', 'October 29, 2026', '공개'],
  ['test', 'December 20, 2026', '공개'],
])), '2026-10-29');

// '한줄평 최초 기입일' 칸이 더 늦어도 게시일만 본다
assert.strictEqual(latestNoteDate(table(HEAD, [
  ['a', 'December 5, 2026', '공개', 'December 25, 2026'],
])), '2026-12-05');

// 머리글에 게시일이 없으면 null
assert.strictEqual(latestNoteDate(table(['이름', '카테고리', '날짜', '공개 여부'], [
  ['a', 'December 5, 2026', '공개'],
])), null);

// kstDate: 한국 시각 날짜 (UTC 15시부터 다음 날), 실행 기기 시간대와 무관
assert.strictEqual(kstDate('2026-12-14T09:37:34.264Z'), '2026-12-14');
assert.strictEqual(kstDate('2026-12-14T14:59:59.000Z'), '2026-12-14');
assert.strictEqual(kstDate('2026-12-14T15:00:00.000Z'), '2026-12-15');
assert.strictEqual(kstDate(''), null);
assert.strictEqual(kstDate(undefined), null);
assert.strictEqual(kstDate('abc'), null);

// mergeNavNew: toReview를 보태도 note와 키 순서 유지
const PREV = '{"note":"2026-12-05"}\n';
assert.strictEqual(mergeNavNew(PREV, { toReview: '2026-12-14', note: '2026-12-05' }),
  '{"note":"2026-12-05","toReview":"2026-12-14"}\n');

// 같은 값이면 같은 글자 (다시 쓰지 않음)
const FULL = '{"note":"2026-12-05","toReview":"2026-12-14"}\n';
assert.strictEqual(mergeNavNew(FULL, { toReview: '2026-12-14', note: '2026-12-05' }), FULL);

// 값이 없는 키(null/undefined)는 기존 값 유지
assert.strictEqual(mergeNavNew(FULL, { toReview: null, note: undefined }), FULL);

// 이전 파일이 깨졌거나 비었어도 patch 키로 올바른 한 줄 JSON
assert.strictEqual(mergeNavNew('{oops', { note: '2026-12-05' }), '{"note":"2026-12-05"}\n');
assert.strictEqual(mergeNavNew('', { toReview: '2026-12-14' }), '{"toReview":"2026-12-14"}\n');

console.log('nav-new: 10개 검사 통과');
