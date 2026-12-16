#!/usr/bin/env node
/**
 * 메뉴 NEW 표시용 날짜 갱신 스크립트
 *
 * data/nav-new.json ({"note":"YYYY-MM-DD","toReview":"YYYY-MM-DD"})에 날짜 둘을 기록한다.
 *   - note: 사이트의 다락방 노트 목록(노션 표)에서 공개된 노트의 최신 '게시일' (이 스크립트가 읽음)
 *   - toReview: 리뷰 예정 목록에 새 작품이 추가된 최근 날짜 (fetch-to-review.js가 넘겨 줌)
 * 화면 JS는 각 날짜로부터 4일 이내면 메뉴 '다락방 노트' / '리뷰 예정 목록'에 N을 붙인다.
 *
 * 공개 페이지를 읽으므로 토큰이 필요 없다. fetch-to-review.js가 끝에서 부른다.
 * 실행: node scripts/nav-new.js (toReview는 파일에 있던 값을 그대로 둔다)
 */

const fs = require('fs');
const path = require('path');

const NOTE_LIST_URL = 'https://nazo.monbbang.me/darakbang-note';
const JSON_PATH = path.join(__dirname, '..', 'data', 'nav-new.json');

/** html 안의 <tag>...</tag> 칸들의 글자만 뽑는다 */
function cellTexts(html, tag) {
  const re = new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, 'g');
  return (html.match(re) || []).map((c) => c.replace(/<[^>]*>/g, '').trim());
}

/** 노트 목록 HTML → 공개 노트 중 가장 늦은 게시일 'YYYY-MM-DD' (없으면 null) */
function latestNoteDate(html) {
  const start = html.indexOf('<table class="notion-collection-table"');
  if (start < 0) return null;
  const table = html.slice(start, html.indexOf('</table>', start));
  // 날짜 칸이 둘(게시일, 한줄평 최초 기입일)이라 머리글 이름으로 칸을 고른다
  const heads = cellTexts(table, 'th');
  const dateCol = heads.indexOf('게시일');
  const publicCol = heads.indexOf('공개 여부');
  if (dateCol < 0) return null;

  let latest = null;
  for (const row of table.match(/<tr[\s>][\s\S]*?<\/tr>/g) || []) {
    const link = row.match(/href="[^"]*(\/darakbang-note\/[^"]+)"/);
    if (!link || /\/test$/.test(link[1])) continue; // 테스트 글 제외
    const cells = cellTexts(row, 'td');
    if (cells[publicCol] !== '공개') continue;
    // "December 5, 2026"은 로컬 자정으로 읽힌다 → toISOString 대신 로컬 값으로 만들어야 하루가 안 밀림
    const d = new Date(cells[dateCol]);
    if (isNaN(d)) continue;
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!latest || ymd > latest) latest = ymd;
  }
  return latest;
}

/** ISO 시각 → 한국 날짜 'YYYY-MM-DD' (봇은 UTC, 맥은 KST라 기기 시간대 대신 +9시간 고정). 비었거나 이상하면 null */
function kstDate(iso) {
  const t = Date.parse(iso);
  return isNaN(t) ? null : new Date(t + 9 * 3600000).toISOString().slice(0, 10);
}

/** 이전 파일 글자 + patch(값 있는 키만) → 새 파일 글자. 이전 파일이 없거나 깨졌으면 빈 객체에서 시작 */
function mergeNavNew(prevText, patch) {
  let obj = {};
  try { obj = JSON.parse(prevText); } catch (_) {}
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
  for (const [k, v] of Object.entries(patch || {})) if (v) obj[k] = v;
  return JSON.stringify(obj) + '\n';
}

/** 날짜가 바뀌었을 때만 data/nav-new.json을 쓴다. extra 예: { toReview: '2026-12-14' }. 실패해도 throw하지 않는다 (경고만) */
async function updateNavNew(extra) {
  try {
    // 노트 목록을 못 읽어도(깃허브 서버가 사이트에 막힐 수 있음) toReview는 써야 하므로 여기서 멈추지 않는다
    let note = null;
    try {
      const res = await fetch(NOTE_LIST_URL, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; nazoblog-sync)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      note = latestNoteDate(await res.text());
      if (!note) console.error('  경고: 다락방 노트 게시일을 못 찾음 — note 그대로 둠');
    } catch (err) {
      console.error(`  경고: 메뉴 NEW 날짜 갱신 실패 — ${err.message} (note 그대로 둠)`);
    }
    let prev = '';
    try { prev = fs.readFileSync(JSON_PATH, 'utf8'); } catch (_) {}
    const next = mergeNavNew(prev, { ...extra, note });
    const d = JSON.parse(next);
    const vals = `(note ${d.note || '없음'}, toReview ${d.toReview || '없음'})`;
    if (prev === next) {
      console.log(`data/nav-new.json 변경 없음 ${vals}`);
      return;
    }
    fs.writeFileSync(JSON_PATH, next);
    console.log(`완료: data/nav-new.json ${vals}`);
  } catch (err) {
    console.error(`  경고: data/nav-new.json 쓰기 실패 — ${err.message}`);
  }
}

if (require.main === module) updateNavNew();

module.exports = { latestNoteDate, kstDate, mergeNavNew, updateNavNew };
