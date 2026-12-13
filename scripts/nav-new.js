#!/usr/bin/env node
/**
 * 메뉴 NEW 표시용 날짜 갱신 스크립트
 *
 * 사이트의 다락방 노트 목록(노션 표)에서 공개된 노트의 최신 '게시일'을 읽어
 *   - data/nav-new.json  ({"note":"YYYY-MM-DD"})
 * 에 기록한다. 화면 JS는 이 날짜로부터 4일 이내면 메뉴 '다락방 노트'에 NEW를 붙인다.
 *
 * 공개 페이지를 읽으므로 토큰이 필요 없다. fetch-to-review.js가 끝에서 부른다.
 * 실행: node scripts/nav-new.js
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

/** 최신 게시일이 바뀌었을 때만 data/nav-new.json을 쓴다. 실패해도 throw하지 않는다 (경고만) */
async function updateNavNew() {
  try {
    const res = await fetch(NOTE_LIST_URL, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; nazoblog-sync)' },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const note = latestNoteDate(await res.text());
    if (!note) {
      console.error('  경고: 다락방 노트 게시일을 못 찾음 — data/nav-new.json 그대로 둠');
      return;
    }
    const next = JSON.stringify({ note }) + '\n';
    let prev = '';
    try { prev = fs.readFileSync(JSON_PATH, 'utf8'); } catch (_) {}
    if (prev === next) {
      console.log(`data/nav-new.json 변경 없음 (note ${note})`);
      return;
    }
    fs.writeFileSync(JSON_PATH, next);
    console.log(`완료: data/nav-new.json (note ${note})`);
  } catch (err) {
    console.error(`  경고: 메뉴 NEW 날짜 갱신 실패 — ${err.message} (data/nav-new.json 그대로 둠)`);
  }
}

if (require.main === module) updateNavNew();

module.exports = { latestNoteDate, updateNavNew };
