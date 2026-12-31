// ── Umami 추적 제외 스위치 (독립 모듈: 다른 기능과 상호작용 없음) ──
// 사용법: 주소 끝에 ?disable-umami=1 (내 방문 통계 제외) / ?enable-umami=1 (다시 집계)
// Umami 공식 트래커는 localStorage의 'umami.disabled' 값이 있으면 전송을 건너뛰므로,
// 이 스위치는 Umami 스크립트가 로드됐는지 여부와 무관하게 항상 동작한다.
// (파일 맨 앞에 두어 Umami의 첫 페이지뷰 전송보다 먼저 실행되게 한다)
(function () {
  'use strict';

  var KEY = 'umami.disabled';

  function readParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (e) {
      // URLSearchParams 미지원 구형 브라우저 대비
      var m = window.location.search.match(new RegExp('[?&]' + name + '=([^&]*)'));
      return m ? decodeURIComponent(m[1]) : null;
    }
  }

  var wantDisable = readParam('disable-umami') === '1';
  var wantEnable = readParam('enable-umami') === '1';
  if (!wantDisable && !wantEnable) return; // 평소 방문에는 아무 일도 하지 않음

  var message;
  try {
    if (wantDisable) {
      localStorage.setItem(KEY, '1');
      message = '추적 제외 완료 — 이 브라우저의 방문은 통계에 잡히지 않습니다.';
    } else {
      localStorage.removeItem(KEY);
      message = '추적 재개 — 이 브라우저의 방문이 다시 통계에 집계됩니다.';
    }
  } catch (e) {
    // 시크릿 모드·저장소 차단 등으로 localStorage를 못 쓰는 경우
    message = '설정을 바꾸지 못했습니다. 브라우저 저장소가 차단된 상태입니다.';
  }

  // 주소창에서 스위치용 쿼리스트링만 지우고 나머지 파라미터는 보존
  function cleanUrl() {
    if (!window.history || !history.replaceState) return;
    try {
      var url = new URL(window.location.href);
      url.searchParams.delete('disable-umami');
      url.searchParams.delete('enable-umami');
      var qs = url.searchParams.toString();
      history.replaceState(null, '', url.pathname + (qs ? '?' + qs : '') + url.hash);
    } catch (e) {}
  }

  // 화면 하단 토스트로 알림 (body가 없으면 alert로 대체)
  function notify(text) {
    function paint() {
      if (!document.body) { alert(text); return; }
      var box = document.createElement('div');
      box.setAttribute('role', 'status');
      box.style.cssText = [
        'position:fixed',
        'left:16px',
        'right:16px',
        'bottom:20px',
        'margin:0 auto',
        'max-width:420px',
        'padding:14px 18px',
        'border-radius:12px',
        'background:rgba(28,28,30,0.94)',
        'color:#fff',
        'font-size:14px',
        'line-height:1.5',
        'text-align:center',
        'box-shadow:0 6px 24px rgba(0,0,0,0.28)',
        'opacity:1',
        'transition:opacity 0.4s ease',
        'z-index:2147483647'
      ].join(';');
      box.textContent = text;
      document.body.appendChild(box);
      setTimeout(function () { box.style.opacity = '0'; }, 3500);
      setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 4000);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', paint);
    } else {
      paint();
    }
  }

  notify(message);
  cleanUrl();
})();

// ── 메인 히어로 카피 (문구 수정은 여기서) ──
var NZ_HERO_COPY = {
  tagline: '한국인의 시선으로 기록하는 일본 나조토키',
  tagline_count: '지금까지 {N}작품을 풀었어요',   // {N} 자리에 리뷰 수가 들어감
  cta_before: '나조토키가 처음이라면',
  cta_link: '나조토키란?',
  cta_url: '/what-is-nazo',
  cta2_before: '나조 추천과 가이드 글은',   // 둘째 줄 (다락방 노트 진입, 2026-10-28)
  cta2_link: '다락방 노트',
  cta2_url: '/darakbang-note'
};

// ── 다락방 노트 공개 스위치 (5단계 완료 시 true로 바꾸면 칩·박스·사이드바 노출) ──
var NZ_NOTES_READY = true; // 2026-07-23 다락방 노트 오픈 (사용자 승인)

// ── 에셋 베이스 (로컬 프리뷰에서는 window.NZ_ASSET_BASE로 덮어씀) ──
var NZ_ASSET_BASE = window.NZ_ASSET_BASE || 'https://delve6127.github.io/Nazoblog/';

// ── 외부 JSON에서 데이터 로드 (전역) ──
var NAZO_DATA_URL = NZ_ASSET_BASE + 'nazo_data.json';
var PHONETIC_MAP = {};
var COMPANY_MAP = {};
var SORT_DATA = {};
var _nazoDataLoaded = false;
var _nazoDataCallbacks = [];

function loadNazoData(callback) {
  if (_nazoDataLoaded) { callback(); return; }
  _nazoDataCallbacks.push(callback);
  if (_nazoDataCallbacks.length > 1) return; // 이미 로딩 중
  fetch(NAZO_DATA_URL)
    .then(function (res) { return res.json(); })
    .then(function (data) {
      PHONETIC_MAP = data.PHONETIC_MAP || {};
      COMPANY_MAP = data.COMPANY_MAP || {};
      SORT_DATA = data.SORT_DATA || {};
      // 비공개로 바뀐 리뷰(hidden, 동기화가 붙임)는 받자마자 뺀다 → 이전/다음·같은 제작사·홈 정렬·뽑기 어디에도 안 나온다
      Object.keys(SORT_DATA).forEach(function (k) { if (SORT_DATA[k] && SORT_DATA[k].hidden) delete SORT_DATA[k]; });
      _nazoDataLoaded = true;
      console.log('[나조토키] 외부 데이터 로드 완료 (' + Object.keys(SORT_DATA).length + '개 리뷰)');
      _nazoDataCallbacks.forEach(function (cb) { cb(); });
      _nazoDataCallbacks = [];
    })
    .catch(function (err) {
      console.warn('[나조토키] 데이터 로드 실패, 기능 제한 모드:', err);
      _nazoDataLoaded = true;
      _nazoDataCallbacks.forEach(function (cb) { cb(); });
      _nazoDataCallbacks = [];
    });
}

// ── CSS 미러: 본 CSS 전문을 브라우저 저장소에 복사해두고, 다음 방문부터
// JS 실행 즉시 적용한다. 하이드레이션이 <link>를 재부착하며 재다운로드하는 동안에도
// 미러가 살아 있어 원본 노출 공백이 사라진다 (첫 방문만 기존 방어로 커버).
// 파일명에 날짜를 붙여 배포한다: 구글 렌더러(WRS)는 JS/CSS를 최대 30일 캐시하고 HTTP 캐시 헤더를 무시하므로
// 수정본을 바로 보게 하려면 파일명 자체가 바뀌어야 한다 (nazoblog-seo-handoff.md A-4). Super Head의 주소와 짝을 맞출 것.
var NZ_CSS_FILE = 'superso_inject.2026-12-28.css';
var NZ_CSS_URL = NZ_ASSET_BASE + NZ_CSS_FILE;
function nzInjectCssMirror() {
  if (document.getElementById('nz-css-mirror')) return;
  var txt = null;
  try { txt = localStorage.getItem('nz_css_mirror_v1'); } catch (e) {}
  if (!txt) return;
  var s = document.createElement('style');
  s.id = 'nz-css-mirror';
  s.textContent = txt;
  var head = document.head || document.documentElement;
  // 링크보다 앞에 둬서, 새로 배포된 CSS(링크)가 항상 우선하게 한다
  head.insertBefore(s, head.firstChild);
}

// 늦게 도착한 JS: CSS 안전장치(4.5초 자동 표시)가 이미 본문을 보여 준 뒤라면 다시 가리지 않는다.
// 그 애니메이션은 CSS 적용 시점부터 세므로 시간만으론 부족 → 실제로 보이는지(불투명도)까지 확인한다.
var nzLateStart = false;
try {
  var nzLateRoot = document.querySelector('.super-root');
  nzLateStart = performance.now() > 4500 && !!document.body && !!nzLateRoot &&
    getComputedStyle(nzLateRoot).opacity === '1';
} catch (e) {}
if (nzLateStart) {
  // 미러·크리티컬 스타일의 선가림 규칙이 걸리지 않게 nz-ready를 먼저 붙인다
  window.__nzReadyOnce = true;
  document.body.classList.add('nz-ready');
}
nzInjectCssMirror();

// 미러 갱신: 페이지 로드가 끝나고 한가할 때 최신 CSS를 받아 저장
window.addEventListener('load', function () {
  setTimeout(function () {
    fetch(NZ_CSS_URL)
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (txt) {
        if (txt && txt.indexOf('nz-loader') > -1) {
          try { localStorage.setItem('nz_css_mirror_v1', txt); } catch (e) {}
        }
      })
      .catch(function () {});
  }, 1500);
});

// ── 크리티컬 스타일 (인라인 주입) ──
// 하이드레이션이 head의 CSS <link>를 뽑았다 다시 꽂는 동안(재다운로드 ~수백ms)
// 가림막·로더 규칙이 함께 죽어 노션 원본이 노출된다.
// 생존에 필요한 최소 규칙을 JS가 직접 <style>로 심어 네트워크와 무관하게 유지한다.
var NZ_CRITICAL_CSS = ''
  + 'html { background: #FAF7F2; }'
  + 'body:not(.nz-ready) .super-root { opacity: 0 !important; }'
  + 'body.nz-loading .super-root, body.nz-loading #__next > *:not(#nz-loader) { opacity: 0 !important; }'
  + '#nz-loader { position: fixed; inset: 0; z-index: 99999; background: #FAF7F2;'
  +   ' display: flex; flex-direction: column; align-items: center; justify-content: center;'
  +   ' gap: 16px; transition: opacity 0.4s ease; }'
  + '#nz-loader.nz-loader-hide { opacity: 0; pointer-events: none; }'
  + '#nz-loader-lemon { width: 48px; height: 48px; animation: nz-c-bounce 1s ease-in-out infinite; }'
  + '#nz-loader-lemon img { width: 100%; height: 100%; object-fit: contain; }'
  + '#nz-loader-spinner { width: 24px; height: 24px; border: 3px solid #E8E0D5;'
  +   ' border-top-color: #C8B888; border-radius: 50%; animation: nz-c-spin 0.7s linear infinite; }'
  + '@keyframes nz-c-bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }'
  + '@keyframes nz-c-spin { to { transform: rotate(360deg); } }';

function nzInjectCriticalStyle() {
  if (document.getElementById('nz-critical')) return;
  var s = document.createElement('style');
  s.id = 'nz-critical';
  s.textContent = NZ_CRITICAL_CSS;
  (document.head || document.documentElement).appendChild(s);
}
nzInjectCriticalStyle();

// 본 CSS(<link>)가 실제 적용 중인지 — 하이드레이션 재부착 중엔 목록에서 사라진다
function nzMainCssActive() {
  var mirror = document.getElementById('nz-css-mirror');
  if (mirror && mirror.textContent) return true; // 미러가 전체 스타일을 대신 유지 중
  try {
    for (var i = 0; i < document.styleSheets.length; i++) {
      var href = document.styleSheets[i].href || '';
      if (href.indexOf(NZ_CSS_FILE) > -1) return true;
    }
  } catch (e) {}
  return false;
}

// ── 로딩 스크린 ──
function showLoader() {
  if (document.getElementById('nz-loader')) return;
  if (document.body) document.body.classList.add('nz-loading');
  var loader = document.createElement('div');
  loader.id = 'nz-loader';
  loader.innerHTML = '<div id="nz-loader-lemon"><img src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="lemon" /></div><div id="nz-loader-spinner"></div>';
  // 하이드레이션이 body를 갈아끼우는 찰나에는 html에 붙인다 (position:fixed라 위치 동일)
  (document.body || document.documentElement).appendChild(loader);
}

// 하이드레이션이 로더를 지우는 즉시 되살리는 감시자 (공개 전까지만)
var nzLoaderGuard = null;
function startLoaderGuard() {
  if (nzLoaderGuard || typeof MutationObserver === 'undefined') return;
  nzLoaderGuard = new MutationObserver(function () {
    nzInjectCriticalStyle(); // 크리티컬 스타일이 지워지면 즉시 재주입
    nzInjectCssMirror();     // CSS 미러도 지워지면 즉시 재주입
    if (!window.__nzReadyOnce && !document.getElementById('nz-loader')) showLoader();
  });
  nzLoaderGuard.observe(document.documentElement, { childList: true, subtree: true });
}

function hideLoader() {
  window.__nzReadyOnce = true;
  if (nzLoaderGuard) { nzLoaderGuard.disconnect(); nzLoaderGuard = null; }
  document.body.classList.add('nz-ready');  // CSS 선가림 해제
  var loader = document.getElementById('nz-loader');
  if (!loader) {
    document.body.classList.remove('nz-loading');
    return;
  }
  document.body.classList.remove('nz-loading');
  loader.classList.add('nz-loader-hide');
  setTimeout(function() {
    if (loader.parentNode) loader.parentNode.removeChild(loader);
  }, 500);
}

function nzPageTitleText() {
  var el = document.querySelector('.notion-header__title');
  return el ? el.textContent.trim() : '';
}

function waitAndHideLoader(prevTitle) {
  // SPA 전환이면 이전 페이지 제목을 받아, 내용이 실제로 교체된 뒤에만 연다
  var needTitleChange = typeof prevTitle === 'string';
  // 페일세이프: 4.5초 내 준비가 안 되면 폴링까지 완전히 멈추고 화면을 연다
  // (멈추지 않으면 로더 재생성 폴링이 계속 돌아 화면이 영영 가려짐)
  var maxWait = setTimeout(function () {
    opened = true;
    clearInterval(checkReady);
    hideLoader();
  }, 4500);
  var path = window.location.pathname;
  var isHome = path === '/' || path === '';
  var isReview = path.indexOf('/nazotoki-reviews/') === 0;
  var isGuide = path.indexOf('/what-is-nazo') === 0;
  var isNoteDetail = /^\/darakbang-note\/.+/.test(path);
  var isToReview = path.replace(/\/$/, '') === '/to-review';
  var isNoteList = path.replace(/\/$/, '') === '/darakbang-note';
  var isAbout = path.indexOf('/lemonbread') === 0;
  var isShop = path.indexOf('/how-to-buy-nazotokis') === 0;
  var isGuestbook = path.replace(/\/$/, '') === '/guestbook';
  var isPick = path.replace(/\/$/, '') === '/nazo-pick';
  var opened = false;
  function openScreen() {
    if (opened) return;
    opened = true;
    // 머리글 꾸밈이 실패해도 화면은 반드시 열고, 안전 타이머는 실제로 연 다음에 끈다
    try { replaceMainTitle(); }
    finally {
      hideLoader();
      clearTimeout(maxWait);
    }
  }
  var checkReady = setInterval(function() {
    if (opened) { clearInterval(checkReady); return; }
    // 하이드레이션이 로더를 지워버리는 경우가 있어, 공개 전까지는 다시 그려 넣는다
    if (!document.getElementById('nz-loader')) showLoader();
    var ready;
    if (isHome) {
      ready = document.getElementById('nz2-layout') && document.querySelector('.nz-card-custom');
    } else if (isReview) {
      ready = document.querySelector('.nz-review-wrap');
    } else if (isGuide) {
      // 리뷰 페이지와 동일 원칙: JS 장식 결과물이 실제로 존재해야 준비로 판정
      // (nz-wn 장식 모듈이 콜아웃 전부에 클래스를 붙이고 ending까지 만든 상태)
      var art = document.querySelector('article.notion-root');
      ready = art && art.querySelector('.nz-wn-ending') &&
              !art.querySelector('.notion-callout:not(.nz-wn-callout)');
    } else if (isNoteDetail) {
      // 노트 상세: 머리글+본문 장식 결과물 존재로 판정
      ready = document.querySelector('.nz-dn-head') && document.querySelector('.nz-dn-article');
      // 맨 아래 잘 읽었어요까지 붙은 뒤 공개 (늦게 끼어들며 돌아가기 링크가 밀려 내려가는 것 방지)
      if (ready) ready = document.querySelector('.nz-like-wrap');
      // 용어집은 nz-gl 재구성까지 끝나야 공개 (원본 문단이 잠깐 보이는 것 방지)
      if (ready && path.replace(/\/$/, '') === '/darakbang-note/nazo-glossary') ready = document.querySelector('.nz-gl-root');
      // 연말결산은 nz-rc 장식까지 끝나야 공개
      if (ready && path.replace(/\/$/, '') === '/darakbang-note/recap-2026') ready = document.querySelector('.nz-rc-done');
      // 100작 지도는 데이터를 받아 차트를 그린 뒤(실패 안내 포함) 공개
      if (ready && path.replace(/\/$/, '') === '/darakbang-note/100nazo-chart') ready = document.querySelector('.nz-map-root[data-ready]');
    } else if (isAbout) {
      // 레몬빵?도 동일: 소개 카드(커스텀 DOM) 존재로 판정
      ready = document.querySelector('.nz-about-card');
    } else if (isNoteList) {
      ready = document.querySelector('.nz-dl-card') || document.querySelector('.nz-dl-empty');
    } else if (isToReview) {
      // 커스텀 목록(행 또는 빈 상태)이 실제로 그려진 뒤에만 공개
      ready = document.querySelector('.nz-tr-wrap .nz-tr-row') || document.querySelector('.nz-tr-empty');
    } else if (isShop) {
      ready = document.querySelector('.nz-shop-header');
    } else if (isGuestbook) {
      // 첫 목록 응답(성공·실패)으로 이벤트 기간이 정해진 뒤 공개 — 이벤트 문구가 뒤늦게 튀어나오지 않게
      ready = document.querySelector('.nz-gb-root[data-phase]');
    } else if (isPick) {
      // 데이터를 받아 리뷰 수가 정해진 뒤(실패 안내 포함) 공개
      ready = document.querySelector('.nz-pk-root[data-ready]');
    } else {
      ready = document.querySelector('.super-content');
    }
    // SPA 전환 중에는 옛 페이지 내용이 남아 있으므로, 제목이 바뀌기 전엔 준비로 치지 않는다
    if (ready && needTitleChange && nzPageTitleText() === prevTitle) ready = false;
    // 본 CSS가 (재부착 등으로) 빠져 있는 동안엔 열지 않는다
    if (ready && !nzMainCssActive()) ready = false;
    // 커스텀은 하이드레이션 게이트 뒤에만 그려지므로 React가 갈아엎는 일이 없다.
    // 예전의 "준비 상태 400ms 연속 유지" 대기는 순수 지연이 되어 제거 (A-2 6단계).
    if (ready) {
      clearInterval(checkReady);
      // 폰트가 아직이면 시스템 글씨로 떴다가 확 바뀌므로, 완료를 기다린다 (최대 2.5초)
      if (document.fonts && document.fonts.status === 'loading') {
        var fontCap = setTimeout(openScreen, 2500);
        document.fonts.ready.then(function () { clearTimeout(fontCap); openScreen(); });
      } else {
        openScreen();
      }
    }
  }, 100);
}

// 최초 로드 시 로딩 표시 (늦은 시작이면 이미 보이는 본문을 그대로 둔다)
if (!nzLateStart) {
  showLoader();
  startLoaderGuard();
  waitAndHideLoader();
}

// ── 하이드레이션 게이트 (A-2) ──
// Super(Next.js App Router)의 React가 서버 HTML 대조(하이드레이션)를 끝낸 뒤에만
// DOM을 바꾸는 모듈을 실행한다. 끝나기 전에 요소를 끼워 넣거나 내용을 바꾸면
// React가 불일치(#418)를 내고 문서를 통째로 다시 그려, 우리 결과물이 지워지고
// 감시자가 다시 붙이는 "싸움"이 반복된다 (구글 렌더러에서 특히 길어짐).
// 판정: 푸터(.super-footer__footnote)에 React 내부 키(__reactFiber…)가 생기면 완료.
//   하이드레이션은 위→아래로 진행되므로 맨 아래 푸터가 끝났으면 위는 전부 끝난 상태.
//   측정상 DOMContentLoaded 후 20~180ms, load 이벤트보다 먼저 도달한다.
// 페일세이프: 8초가 지나면 무조건 통과 (Super 구조·React 버전 변경 대비).
// 설계·측정 근거: nazoblog-hydration-gate-design.md
var NZ_GATE_ANCHORS = ['.super-footer__footnote', '.super-root'];
var NZ_GATE_TIMEOUT = 8000;
var _nzGateOpen = false;
var _nzGateCbs = [];
var _nzGatePolling = false;

function nzIsHydrated(el) {
  if (!el) return false;
  var keys = Object.keys(el);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].indexOf('__reactFiber') === 0) return true;
  }
  return false;
}

function nzHydrationAnchor() {
  for (var i = 0; i < NZ_GATE_ANCHORS.length; i++) {
    var el = document.querySelector(NZ_GATE_ANCHORS[i]);
    if (el) return el;
  }
  return null;
}

// cb는 게이트가 열린 뒤 정확히 한 번 호출된다. 이미 열려 있으면 즉시 호출.
function nzWhenHydrated(cb) {
  if (_nzGateOpen) {
    // 대기열 경로와 같게: 한 모듈의 오류가 파일의 나머지 모듈을 멈추지 않게 막고, 콘솔에는 남긴다
    try { cb(); } catch (e) { console.error('[나조토키] 게이트 콜백 오류', e); }
    return;
  }
  _nzGateCbs.push(cb);
  if (_nzGatePolling) return;
  _nzGatePolling = true;
  var started = Date.now();

  function open(reason) {
    if (_nzGateOpen) return;
    _nzGateOpen = true;
    window.__nzGateOpened = true;
    if (reason !== 'fiber') console.warn('[나조토키] 하이드레이션 게이트 페일세이프 통과: ' + reason);
    else console.log('[나조토키] 하이드레이션 완료 감지 (' + (Date.now() - started) + 'ms 대기)');
    // React가 커밋을 마무리하도록 한 프레임 양보한 뒤 실행
    var run = function () {
      var cbs = _nzGateCbs; _nzGateCbs = [];
      cbs.forEach(function (fn) {
        try { fn(); } catch (e) { console.error('[나조토키] 게이트 콜백 오류', e); }
      });
    };
    if (window.requestAnimationFrame) requestAnimationFrame(run); else setTimeout(run, 16);
  }

  function poll() {
    if (_nzGateOpen) return;
    if (nzIsHydrated(nzHydrationAnchor())) { open('fiber'); return; }
    if (Date.now() - started > NZ_GATE_TIMEOUT) { open('timeout'); return; }
    setTimeout(poll, 50);
  }

  // 파싱이 끝나기 전엔 fiber가 생길 수 없으므로 DOMContentLoaded 이후부터 본다
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', poll);
  } else {
    poll();
  }
}

// ── 본 CSS 이탈 감시: 하이드레이션이 <link>를 재부착하는 동안 화면을 닫아 원본 노출 차단 ──
// 폴링이 아니라 DOM 변경 즉시(페인트 전 microtask) 반응해야 원본이 한 프레임도 안 보인다
(function () {
  var seenActive = false;
  var lostMode = false;
  var recoverPoll = null;

  function closeForCssLoss() {
    if (lostMode) return;
    lostMode = true;
    var wasOpen = !!window.__nzReadyOnce; // 열려 있던 화면을 닫는 경우에만 아래 3초 상한이 직접 연다
    nzInjectCssMirror();     // 미러가 있으면 스타일을 즉시 대체 유지
    nzInjectCriticalStyle(); // 가림막·로더 규칙 생존 보장
    window.__nzReadyOnce = false;
    if (document.body) document.body.classList.remove('nz-ready');
    showLoader();
    startLoaderGuard();
    // CSS가 돌아오면 준비 조건 재확인 후 재공개
    if (recoverPoll) clearInterval(recoverPoll);
    var lostAt = Date.now();
    recoverPoll = setInterval(function () {
      if (nzMainCssActive()) {
        clearInterval(recoverPoll);
        recoverPoll = null;
        lostMode = false;
        waitAndHideLoader();
      } else if (Date.now() - lostAt > 3000) {
        // 3초 안에 안 돌아오면 스타일 없이라도 연다 (무한 로더 방지). 감시는 CSS를 다시 본 뒤에 재개.
        // 아직 한 번도 안 열린 화면이면 대기 중인 4.5초 안전 타이머에 맡긴다 (여기서 열면 준비 폴링이 로더를 되살림)
        clearInterval(recoverPoll);
        recoverPoll = null;
        lostMode = false;
        seenActive = false;
        if (wasOpen) hideLoader();
      }
    }, 100);
  }

  function checkNow() {
    var active = nzMainCssActive();
    if (!seenActive) { if (active) seenActive = true; return; }
    if (!active) closeForCssLoss();
  }

  // head/문서 변경 즉시 확인 — mutation microtask는 페인트보다 먼저 실행된다
  // (예전의 300ms 영구 폴링 보험은 제거: DOM 변경은 감시자가 놓치지 않는다 — A-2 6단계)
  var mo = new MutationObserver(checkNow);
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();

// ── 날짜 변환 ──
function convertDates() {
  document.querySelectorAll(".notion-property__date .date").forEach(function(el) {
    const text = el.innerText.trim();
    const date = new Date(text);
    if (!isNaN(date)) {
      // 한글로 덮어쓰기 전 원본 값을 보관 → NEW 뱃지·마스트헤드가 nzParseDateEl()로 읽음
      if (!el.hasAttribute('data-nz-iso')) el.setAttribute('data-nz-iso', date.toISOString());
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const day = date.getDate();
      el.innerText = year + "년 " + month + "월 " + day + "일";
    }
  });
}

// ── 카드 기준 날짜 읽기 (NEW 뱃지 · 마스트헤드 "마지막 업데이트" 공용) ──
// 아래 셀렉터는 Super.so가 노션 속성의 내부 ID로 만드는 해시 클래스다.
// 노션에서 속성 "이름"을 바꿔도 깨지지 않지만, 속성을 삭제하고 다시 만들면 해시가 바뀌므로
// 그때는 여기와 superso_inject.css의 같은 클래스를 함께 갱신할 것.
var NZ_FIRST_LINE_DATE_SEL = '.property-3e40515e'; // 노션 "한줄평 최초 기입일" (date) — 1순위
var NZ_CREATED_DATE_SEL    = '.property-57636b4d'; // 노션 "작성일" (created_time) — 폴백

// Super.so 날짜 텍스트 파싱: "Sep 12, 2026 7:41 AM" / "September 12, 2026 7:41 AM (UTC)" 둘 다 처리.
// 괄호 안 시간대 표기는 무시하고, 브라우저별 Date 파서 차이를 피하려고 직접 조립한다.
function nzParseDateText(text) {
  var t = (text || '').replace(/\([^)]*\)/g, '').trim();
  if (!t) return null;
  // convertDates()가 이미 한글로 바꾼 뒤("2026년 8월 9일")에도 읽을 수 있게 (A-2: 날짜 변환이 게이트 뒤 1회로 옮겨지며 실행 순서가 바뀜)
  var k = t.match(/^(\d{4})년 (\d{1,2})월 (\d{1,2})일/);
  if (k) {
    var kd = new Date(parseInt(k[1], 10), parseInt(k[2], 10) - 1, parseInt(k[3], 10));
    return isNaN(kd.getTime()) ? null : kd;
  }
  var m = t.match(/^([A-Za-z]{3})[A-Za-z]*\.? (\d{1,2}), (\d{4})(?: (\d{1,2}):(\d{2}) ?(AM|PM)?)?/i);
  if (m) {
    var months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
    var mo = months[m[1].toLowerCase()];
    if (mo === undefined) return null;
    var h = m[4] ? parseInt(m[4], 10) : 0;
    var ap = (m[6] || '').toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    var d = new Date(parseInt(m[3], 10), mo, parseInt(m[2], 10), h, m[5] ? parseInt(m[5], 10) : 0);
    return isNaN(d.getTime()) ? null : d;
  }
  var f = new Date(t);
  return isNaN(f.getTime()) ? null : f;
}

// 날짜 속성 요소 → Date (없거나 비어 있거나 파싱 실패면 null)
function nzParseDateEl(el) {
  if (!el) return null;
  var stash = el.hasAttribute('data-nz-iso') ? el : el.querySelector('[data-nz-iso]');
  if (stash) {
    var d = new Date(stash.getAttribute('data-nz-iso'));
    if (!isNaN(d.getTime())) return d;
  }
  return nzParseDateText(el.textContent);
}

// 카드의 기준 날짜: 한줄평 최초 기입일 → 비어 있거나 파싱 실패 시 작성일 폴백
function nzCardDate(card) {
  return nzParseDateEl(card.querySelector(NZ_FIRST_LINE_DATE_SEL))
      || nzParseDateEl(card.querySelector(NZ_CREATED_DATE_SEL));
}

// 홈의 노트 상자나 노트 목록이 읽은 최신 게시일을 메뉴 N에도 바로 알린다.
// 봇(data/nav-new.json)은 6시간마다라 그 전에 올린 글은 메뉴 N이 늦게 켜졌다 (2026-12-31)
function nzNoteSeen(ts) {
  if (!(ts > 0)) return;
  try {
    if (ts > (+sessionStorage.getItem('nz_note_ts') || 0)) sessionStorage.setItem('nz_note_ts', String(ts));
  } catch (e) {}
  if (window.nzNavNoteSeen) window.nzNavNoteSeen(ts);
}

// 'YYYY-MM-DD'(봇이 적는 한국 날짜) → 보는 기기의 그날 자정(ms). new Date('2026-12-14')는 UTC 자정으로 읽혀 9시간 밀리므로 직접 조립. 없거나 형식이 틀리면 0
function nzYmdTs(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(+m[1], m[2] - 1, +m[3]).getTime() : 0;
}

// ── 메인 페이지 마스트헤드 (v2): 타이틀 이미지 → 오뮤 태그라인 → 업데이트 → 담백 CTA ──
var nzMastheadCountText = null;   // 마지막으로 계산한 카운트 문구 (재생성 시 즉시 사용)
var nzMastheadUpdatedText = null; // 마지막 업데이트 문구
function replaceMainTitle() {
  if (window.location.pathname !== '/' && window.location.pathname !== '') return;

  // 이미 정상 마스트헤드가 있으면 재생성하지 않는다 (깜빡임 방지)
  if (document.querySelector('.nz-masthead')) {
    var dupTitle = document.querySelector('.notion-header__title');
    if (dupTitle) dupTitle.style.display = 'none'; // 하이드레이션이 원제목을 되살렸을 때만 재숨김
    return;
  }

  // 이전 잔재 제거 (구버전 클래스 포함)
  ['.nz-masthead', '.nz-title-img-wrap', '.nz-hero-copy', '#nz-review-counter'].forEach(function (sel) {
    var old = document.querySelector(sel);
    if (old) old.parentNode.removeChild(old);
  });

  var titleEl = document.querySelector('.notion-header__title');
  if (!titleEl) return;

  titleEl.dataset.nzReplaced = 'true';
  titleEl.style.display = 'none';

  // 100나조 방명록 이벤트 안내 줄: 응모 마감일(2026-12-13, 한국 시간)까지만 그린다
  var eventLine = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) <= '2026-12-13'
    ? '<a class="nz-masthead__event" href="/guestbook"><span class="nz-masthead__event-badge">100나조 이벤트</span>' +
      '<span>방명록 남기고 선물 받아 가세요 <span class="nz-masthead__cta-arrow">→</span></span></a>'
    : '';

  var wrap = document.createElement('div');
  wrap.className = 'nz-masthead';
  wrap.innerHTML =
    '<img class="nz-masthead__title-img" src="' + NZ_ASSET_BASE + 'assets/masthead-title.png" alt="몬빵의 나조토키 다락방" draggable="false">' +
    '<p class="nz-masthead__tagline">' + NZ_HERO_COPY.tagline +
      '<span class="nz-masthead__dot"> · </span><br class="nz-masthead__br">' +
      '<span id="nz-masthead-count">' + (nzMastheadCountText || NZ_HERO_COPY.tagline_count.replace('{N}', '…')) + '</span></p>' +
    '<p class="nz-masthead__updated" id="nz-masthead-updated">' + (nzMastheadUpdatedText || '') + '</p>' +
    eventLine +
    '<div class="nz-masthead__ctas">' +
      '<p class="nz-masthead__cta">' + NZ_HERO_COPY.cta_before +
        ' <span class="nz-masthead__cta-arrow">→</span> ' +
        '<a class="nz-masthead__cta-link" href="' + NZ_HERO_COPY.cta_url + '">' + NZ_HERO_COPY.cta_link + '</a></p>' +
      '<p class="nz-masthead__cta">' + NZ_HERO_COPY.cta2_before +
        ' <span class="nz-masthead__cta-arrow">→</span> ' +
        '<a class="nz-masthead__cta-link" href="' + NZ_HERO_COPY.cta2_url + '">' + NZ_HERO_COPY.cta2_link + '</a></p>' +
    '</div>';

  titleEl.parentNode.insertBefore(wrap, titleEl);

  wrap.querySelector('.nz-masthead__title-img').addEventListener('click', function () {
    window.location.href = '/';
  });

  // 리뷰 수 + 마지막 업데이트 채우기 (카드 DOM에서 집계 — 기존 로직 유지)
  var counterTry = 0;
  var counterInterval = setInterval(function () {
    counterTry++;
    if (counterTry > 30) { clearInterval(counterInterval); return; }
    var countEl = document.getElementById('nz-masthead-count');
    if (!countEl) { clearInterval(counterInterval); return; }
    var cards = document.querySelectorAll('.notion-collection-card');
    if (!cards.length) return;
    clearInterval(counterInterval);
    var publishSel = '.property-54495c70';
    var visibleCount = 0;
    var latestDate = null;
    cards.forEach(function (card) {
      var pubEl = card.querySelector(publishSel);
      if (pubEl && pubEl.textContent.trim() === '비공개') return;
      visibleCount++;
      // 한줄평 최초 기입일 우선, 없으면 작성일 (셀렉터·폴백 규칙은 nzCardDate 참고)
      var parsed = nzCardDate(card);
      if (parsed && (!latestDate || parsed > latestDate)) latestDate = parsed;
    });
    nzMastheadCountText = NZ_HERO_COPY.tagline_count.replace('{N}', visibleCount);
    countEl.textContent = nzMastheadCountText;
    if (latestDate) {
      var y = latestDate.getFullYear();
      var m = ('0' + (latestDate.getMonth() + 1)).slice(-2);
      var d = ('0' + latestDate.getDate()).slice(-2);
      nzMastheadUpdatedText = '마지막 업데이트 ' + y + '.' + m + '.' + d;
      var updEl = document.getElementById('nz-masthead-updated');
      if (updEl) updEl.textContent = nzMastheadUpdatedText;
    }
  }, 200);
}

// ── SPA 네비게이션 감지 ──
(function() {
  var lastUrl = location.href;

  // 해시(#)·쿼리(?)만 바뀐 같은 페이지 내 변화(목차 앵커, 홈 ?search= 정리 등)는 페이지 전환이 아니다
  function pagePart(u) {
    try { var a = document.createElement('a'); a.href = u; return a.pathname; }
    catch (e) { return u; }
  }
  function isRealNavigation() {
    return pagePart(location.href) !== pagePart(lastUrl);
  }

  function articleId() {
    var a = document.querySelector('article.notion-root');
    return a ? (a.id || '') : '';
  }

  // 새 페이지 내용이 실제로 들어왔는지 판정: article 요소의 id(노션 페이지 id)나 제목이 바뀌고,
  // 그 요소가 React가 그린 것(fiber 키 보유)이면 완료. SPA 전환은 클라이언트 렌더라 하이드레이션 대조가 없다.
  function whenPageSwapped(prevId, prevTitle, cb) {
    var started = Date.now();
    (function poll() {
      var a = document.querySelector('article.notion-root');
      var swapped = !!a && ((a.id && a.id !== prevId) || nzPageTitleText() !== prevTitle);
      if (swapped && nzIsHydrated(a)) { cb(); return; }
      if (Date.now() - started > 5000) {
        console.warn('[나조토키] SPA 전환 감지 페일세이프 통과');
        cb();
        return;
      }
      setTimeout(poll, 50);
    })();
  }

  function onNavigate() {
    // SPA 전환: 이전 페이지에서 켜둔 '화면 열림' 상태를 되돌려
    // 새 내용이 꾸며지기 전까지 CSS 선가림이 다시 작동하게 한다
    window.__nzReadyOnce = false;
    if (document.body) document.body.classList.remove('nz-ready');
    var prevTitle = nzPageTitleText(); // 아직 옛 페이지 제목 — 교체 감지 기준
    var prevId = articleId();
    showLoader();
    startLoaderGuard(); // 첫 공개 때 해제된 로더 감시자 재가동
    waitAndHideLoader(prevTitle);
    // 새 내용이 들어온 뒤에 공용 작업 1회 + 각 모듈에 알림 (A-2 5단계)
    // 예전의 0.5/1.5초 날짜 변환 재예약, 150ms 마스트헤드 루프, 모듈별 0.3초 지연 재실행을 이것 하나로 대체
    whenPageSwapped(prevId, prevTitle, function () {
      convertDates();
      replaceMainTitle();
      try { document.dispatchEvent(new CustomEvent('nz:navigate')); } catch (e) {}
    });
  }

  // popstate (뒤로/앞으로 가기)
  window.addEventListener('popstate', function() {
    if (location.href !== lastUrl) {
      var real = isRealNavigation();
      lastUrl = location.href;
      if (real) onNavigate();
    }
  });

  // pushState/replaceState 가로채기 (SPA 링크 클릭)
  var origPush = history.pushState;
  var origReplace = history.replaceState;
  history.pushState = function() {
    origPush.apply(this, arguments);
    if (location.href !== lastUrl) {
      var real = isRealNavigation();
      lastUrl = location.href;
      if (real) onNavigate();
    }
  };
  history.replaceState = function() {
    origReplace.apply(this, arguments);
    if (location.href !== lastUrl) {
      var real = isRealNavigation();
      lastUrl = location.href;
      if (real) onNavigate();
    }
  };
})();

// ── 홈 리뷰 갤러리: Super의 "Load more" 자동 펼치기 ──
// Super는 데이터베이스 카드를 100장까지만 그리고 나머지는 "Load more" 버튼 뒤에 둔다
// (대시보드 Options의 Load limits를 꺼도 100장이 상한 — 2026-12-02, 리뷰 101개째에 확인).
// 페이지 번호·검색·필터·"지금까지 N작품" 집계는 전부 화면에 실린 카드만 보므로,
// 버튼이 사라질 때까지 대신 눌러 전체를 싣는다.
//  · 누르기만 한다: 카드는 React가 직접 그리고(데이터는 이미 페이지 안에 있어 통신 없음),
//    늦게 실린 카드는 갤러리 v2의 galleryObserver가 꾸미고 정렬·페이지 재계산한다
//  · 눌러도 카드가 안 늘면 버튼을 그대로 둔다 → 방문자가 직접 누르는 기존 동작으로 남는다
//  · 반드시 아래 "최초 로드" 등록보다 앞에 둘 것: 마스트헤드 리뷰 수 집계(0.2초 뒤 1회)가
//    전체 카드를 세려면 이 클릭이 게이트 콜백 중 가장 먼저 나가야 한다
(function () {
  var MAX_PRESSES = 30;  // 안전 상한 (한 번에 100장씩이면 3,000장 분량)
  var handled = null;    // 이미 맡은 갤러리 요소 — 두 번 불려도 한 번만 (멱등)

  function expandLoadMore() {
    if (window.location.pathname !== '/' && window.location.pathname !== '') return;
    var gallery = document.querySelector('.notion-collection-gallery');
    if (!gallery || gallery === handled) return;
    if (!gallery.querySelector('.notion-collection-load-more')) return;
    handled = gallery;

    var presses = 0;
    // 다음 묶음이 실릴 때마다 버튼이 남았는지 다시 본다 (갤러리 요소만 감시, 끝나면 해제)
    var watcher = new MutationObserver(press);
    var giveUp = setTimeout(stop, 5000);
    function stop() { watcher.disconnect(); clearTimeout(giveUp); }
    function press() {
      var btn = gallery.querySelector('.notion-collection-load-more');
      if (!btn || presses >= MAX_PRESSES) { stop(); return; }
      presses++;
      btn.click();
    }
    watcher.observe(gallery, { childList: true });
    press();
  }

  nzWhenHydrated(expandLoadMore);
  document.addEventListener('nz:navigate', expandLoadMore);
})();

// 최초 로드: 하이드레이션 게이트 뒤 1회 (A-2 2단계)
// 예전의 0.5/1/2/3초 4회 예약과 150ms 마스트헤드 루프는 React 재렌더를 뒤따라가던 방식.
nzWhenHydrated(function () {
  convertDates();
  replaceMainTitle();
});

// ── 공용 라이트박스 ────────────────────────────────────────
function nzLightboxInit() {
  if (document.getElementById('nz-lightbox')) return;
  var lb = document.createElement('div');
  lb.id = 'nz-lightbox';
  lb.innerHTML = '<div id="nz-lightbox-backdrop"></div>'
    + '<div id="nz-lightbox-content">'
    +   '<button id="nz-lightbox-close">✕</button>'
    +   '<img id="nz-lightbox-img" src="" alt="사진">'
    + '</div>';
  document.body.appendChild(lb);

  document.getElementById('nz-lightbox-backdrop').addEventListener('click', nzLightboxClose);
  document.getElementById('nz-lightbox-close').addEventListener('click', nzLightboxClose);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') nzLightboxClose();
  });
}

function nzLightboxOpen(url) {
  nzLightboxInit();
  var lb = document.getElementById('nz-lightbox');
  var img = document.getElementById('nz-lightbox-img');
  if (!lb || !img) return;

  function showLightbox() {
    var content = document.getElementById('nz-lightbox-content');
    lb.classList.add('nz-lightbox-active');
    document.body.style.overflow = 'hidden';
    if (!content) return;

    var start = null;
    var duration = 300;
    content.style.opacity = '0';
    content.style.transform = 'translateY(20px) scale(0.95)';

    function animate(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / duration, 1);
      var e = 1 - Math.pow(1 - p, 3);
      content.style.opacity = e;
      content.style.transform = 'translateY(' + (20 * (1 - e)) + 'px) scale(' + (0.95 + 0.05 * e) + ')';
      if (p < 1) requestAnimationFrame(animate);
      else { content.style.opacity = '1'; content.style.transform = ''; }
    }
    requestAnimationFrame(animate);
  }

  img.onload = showLightbox;
  img.onerror = showLightbox;
  img.src = url;
  if (img.complete) { img.onload = null; img.onerror = null; showLightbox(); }
}

function nzLightboxClose() {
  var lb = document.getElementById('nz-lightbox');
  if (!lb) return;
  lb.classList.remove('nz-lightbox-active');
  document.body.style.overflow = '';
}

// ── 리뷰 상세 페이지 레이아웃 ──
(function () {
  'use strict';

  // ── 속성 ID 설정 ─────────────────────────────────────
  var ID = {
    mNumber:      'property-59577577',
    company:      'property-5667463f',
    playDate:     'property-74554066',
    officialDiff: 'property-6d44666a',
    personalDiff: 'property-47784163',
    recommend:    'property-646a6749',
    officialTime: 'property-5e45624a',
    actualTime:   'property-63606553',
    line:         'property-7e6a4060',
    web:          'property-514d6d57',
    recycle:      'property-453a7b3d',
    audio:        'property-42724e77',
    players:      'property-6d6b5440',
    satisfaction: 'property-4f404375',
    puzzle:       'property-67634243',
    gimmick:      'property-5874536e',
    language:     'property-4c61545a',
    design:       'property-5f3d7a66',
    photo:        'property-3e44474d',
    purchase:     'property-48527e3b',
    pad:          'property-46464855',
    mfyRelease:   'property-517d3b40',
    quote:        'property-447d5a43',
    beginner:     'property-7058676a'
  };

  // ── 값 읽기 헬퍼 ─────────────────────────────────────
  function getEl(id) {
    return document.querySelector('.' + id);
  }

  // 날짜 → "2026년 3월 22일" 형식 변환
  var MONTHS = { Jan:1, Feb:2, Mar:3, Apr:4, May:5, Jun:6,
                 Jul:7, Aug:8, Sep:9, Oct:10, Nov:11, Dec:12 };

  function getDateVal(id) {
    var el = getEl(id);
    if (!el) return '';
    var timeEl = el.querySelector('time');
    var raw = timeEl
      ? (timeEl.getAttribute('datetime') || timeEl.textContent.trim())
      : (el.querySelector('span') || el).textContent.trim();
    var isoMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return isoMatch[1] + '년 ' + parseInt(isoMatch[2]) + '월 ' + parseInt(isoMatch[3]) + '일';
    }
    var engMatch = raw.match(/([A-Za-z]+)\s+(\d+),\s*(\d{4})/);
    if (engMatch && MONTHS[engMatch[1]]) {
      return engMatch[3] + '년 ' + MONTHS[engMatch[1]] + '월 ' + parseInt(engMatch[2]) + '일';
    }
    return raw;
  }

  function getSelectVal(id) {
    var el = getEl(id);
    if (!el) return { text: '', cls: '' };
    var pill = el.querySelector('.notion-pill');
    if (!pill) return { text: '', cls: '' };
    return { text: pill.textContent.trim(), cls: pill.className };
  }

  function getMultiSelectVals(id) {
    var el = getEl(id);
    if (!el) return [];
    return Array.from(el.querySelectorAll('.notion-pill')).map(function (pill) {
      return { text: pill.textContent.trim(), cls: pill.className };
    });
  }

  function getNumVal(id) {
    var el = document.querySelector('.' + id + ' .notion-property__number__progress-value');
    return el ? (parseFloat(el.textContent.trim()) || 0) : 0;
  }

  // 텍스트 속성 값 읽기 (라벨 제외) — 한줄평 라이브 반영용
  function getTextVal(id) {
    var el = getEl(id);
    if (!el) return '';
    var v = el.querySelector('.notion-property__text, p.notion-property, p');
    if (v) return v.textContent.trim();
    var clone = el.cloneNode(true);
    var label = clone.querySelector('.notion-page__property-name');
    if (label) label.remove();
    return clone.textContent.trim();
  }

  // ── 체감 난이도 단계별 색상 (v2: 그라데이션 솔리드) ──
  var DIFF_STEP_COLORS = {
    '아주 쉬움':  '#8FB05E',
    '쉬움':       '#6E9E52',
    '보통':       '#D9A13B',
    '어려움':     '#CD7A45',
    '아주 어려움': '#B85742'
  };

  // ── 체감 난이도 5단계 인디케이터 ────────────────────
  var DIFF_STEPS = ['아주 쉬움', '쉬움', '보통', '어려움', '아주 어려움'];

  function buildDiffSteps(selected) {
    return DIFF_STEPS.map(function (s) {
      var isActive = s === selected;
      var c = DIFF_STEP_COLORS[s];
      var flex = (s === '아주 쉬움' || s === '아주 어려움') ? '1.35' : '1';
      var style = isActive
        ? 'flex:' + flex + ';background:' + c + ';color:#FFFFFF;font-weight:700;box-shadow:0 2px 5px ' + c + '66;'
        : 'flex:' + flex + ';background:#F1EADA;color:#B5AC94;font-weight:600;';
      return '<div class="nz4-step" style="' + style + '">' + s + '</div>';
    }).join('');
  }

  // ── 레이더 차트 SVG (시안 리뷰 페이지.dc.html 구조 그대로) ──
  function buildRadar(s) {
    // 중심 (100,100), 최대 반지름 70. 위에서 시계방향: 만족도→문제→기믹→연출→언어접근성
    var AXES = [
      { ux: 0,       uy: -1      },
      { ux: 0.9511,  uy: -0.309  },
      { ux: 0.5878,  uy: 0.809   },
      { ux: -0.5878, uy: 0.809   },
      { ux: -0.9511, uy: -0.309  }
    ];
    var vals = [s.satisfaction, s.puzzle, s.gimmick, s.design, s.language];
    var CX = 100, CY = 100, R = 70;

    function ringPts(r) {
      return AXES.map(function (a) {
        return (CX + a.ux * r).toFixed(1) + ',' + (CY + a.uy * r).toFixed(1);
      }).join(' ');
    }

    // 그리드: 외곽 + 중간 + 안쪽 3겹만 (시안과 동일)
    var grids =
        '<polygon points="' + ringPts(70) + '" fill="none" stroke="#D9CFB6" stroke-width="1"/>'
      + '<polygon points="' + ringPts(42) + '" fill="none" stroke="#E5DCC6" stroke-width="1"/>'
      + '<polygon points="' + ringPts(14) + '" fill="none" stroke="#E5DCC6" stroke-width="1"/>';

    // 축선
    var lines = AXES.map(function (a) {
      return '<line x1="' + CX + '" y1="' + CY + '" x2="' + (CX + a.ux * R).toFixed(1) + '" y2="' + (CY + a.uy * R).toFixed(1) + '" stroke="#E5DCC6" stroke-width="1"/>';
    }).join('');

    // 데이터
    var pts = AXES.map(function (a, i) {
      var r = Math.max(0, Math.min(5, vals[i])) / 5 * R;
      return { x: CX + a.ux * r, y: CY + a.uy * r };
    });
    var polygon = '<polygon points="' + pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ')
      + '" fill="#FFD953" fill-opacity="0.45" stroke="#D9A13B" stroke-width="2" stroke-linejoin="round"/>';
    var dots = pts.map(function (p) {
      return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3" fill="#D9A13B"/>';
    }).join('');

    // 레이블 + 점수 (축 바깥, 시안 좌표)
    function fmt(v) { return (Math.round(v * 10) / 10).toFixed(1); }
    var FONT = "'IBM Plex Sans KR',sans-serif";
    var labels =
        '<text x="100" y="12" text-anchor="middle" font-size="12" font-weight="700" fill="#5C554A" font-family="' + FONT + '">만족도 <tspan fill="#B08900">' + fmt(vals[0]) + '</tspan></text>'
      + '<text x="174" y="70" text-anchor="start" font-size="12" font-weight="700" fill="#5C554A" font-family="' + FONT + '">문제</text>'
      + '<text x="174" y="86" text-anchor="start" font-size="12" font-weight="700" fill="#B08900" font-family="' + FONT + '">' + fmt(vals[1]) + '</text>'
      + '<text x="146" y="166" text-anchor="start" font-size="12" font-weight="700" fill="#5C554A" font-family="' + FONT + '">기믹</text>'
      + '<text x="146" y="182" text-anchor="start" font-size="12" font-weight="700" fill="#B08900" font-family="' + FONT + '">' + fmt(vals[2]) + '</text>'
      + '<text x="54" y="166" text-anchor="end" font-size="12" font-weight="700" fill="#5C554A" font-family="' + FONT + '">연출/디자인</text>'
      + '<text x="54" y="182" text-anchor="end" font-size="12" font-weight="700" fill="#B08900" font-family="' + FONT + '">' + fmt(vals[3]) + '</text>'
      + '<text x="26" y="70" text-anchor="end" font-size="12" font-weight="700" fill="#5C554A" font-family="' + FONT + '">언어접근성</text>'
      + '<text x="26" y="86" text-anchor="end" font-size="12" font-weight="700" fill="#B08900" font-family="' + FONT + '">' + fmt(vals[4]) + '</text>';

    return '<svg width="100%" height="223" viewBox="-42 -14 284 234" xmlns="http://www.w3.org/2000/svg">'
      + grids + lines + polygon + dots + labels
      + '</svg>';
  }

  // ── 메인 렌더링 ───────────────────────────────────────
  function render() {
    // 리뷰 페이지 여부 판별 (개인 만족도 속성 존재 확인)
    if (!getEl(ID.satisfaction)) return;

    // 값 읽기
    var mNum         = getTextVal(ID.mNumber);
    var companies    = getMultiSelectVals(ID.company); // 제작사가 여러 곳일 수 있음 (예: NazoLock + Tumbleweed)
    if (!companies.length) companies = [{ text: getTextVal(ID.company), cls: '' }];
    var playDate     = getDateVal(ID.playDate);
    var officialDiffs = getMultiSelectVals(ID.officialDiff);
    var personalDiff = getSelectVal(ID.personalDiff);
    var recommend    = getSelectVal(ID.recommend);
    var officialTime = getTextVal(ID.officialTime);
    var actualTime   = getTextVal(ID.actualTime);
    var players      = getTextVal(ID.players);
    var line         = getSelectVal(ID.line);
    var web          = getSelectVal(ID.web);
    var recycle      = getSelectVal(ID.recycle);
    var audio        = getSelectVal(ID.audio);
    var pad          = getSelectVal(ID.pad);
    var purchase     = getSelectVal(ID.purchase);
    if (!purchase.text) purchase = { text: getTextVal(ID.purchase), cls: '' };
    var mfyRelease   = getTextVal(ID.mfyRelease);
    var scores = {
      satisfaction: getNumVal(ID.satisfaction),
      puzzle:       getNumVal(ID.puzzle),
      gimmick:      getNumVal(ID.gimmick),
      design:       getNumVal(ID.design),
      language:     getNumVal(ID.language)
    };

    // 페이지 타이틀 읽기 (나조 이름)
    var titleEl = document.querySelector(
      '.notion-page__title, h1[class*="title"], [class*="page-title"] h1, [class*="notion-title"]'
    );
    var nazoTitle = titleEl ? titleEl.textContent.trim() : '';

    // ── v2 (4단계): 시안 리뷰 페이지.dc.html 구조 ──
    var data = (typeof SORT_DATA !== 'undefined' && SORT_DATA[nazoTitle]) ? SORT_DATA[nazoTitle] : {};
    var quote = getTextVal(ID.quote) || data.quote || ''; // 노션 라이브 값 우선, 동기화 파일은 보조
    var reviewNum = data.num || null;
    var brandChips = companies.map(function (c) {
      return c.text ? '<span class="nz4-chip-brand">' + c.text.replace(/ - /g, ' · ') + '</span>' : '';
    }).join('');

    // 공식 난이도: 노션 지정 색 → 다락방 톤의 짙은 색으로 변환 (표기 없음 = 회색)
    var NOTION_DEEP = {
      'pill-pink':   '#B0616E',  // 花の謎 계열
      'pill-purple': '#8171A8',  // 月の謎 계열
      'pill-blue':   '#5F8CA3',  // 雪の謎 계열
      'pill-red':    '#B25E5E',
      'pill-orange': '#C07A48',
      'pill-yellow': '#B08900',
      'pill-green':  '#6E9E52',
      'pill-brown':  '#96705A',
      'pill-gray':   '#8A8272'
    };
    var MOTIF_FIXED = { '花の謎': '#B0616E', '月の謎': '#8171A8', '雪の謎': '#5F8CA3' };
    function officialPill(d) {
      if (d.text === '표기 없음') return '<span class="nz4-opill nz4-opill--none">표기 없음</span>';
      var bg = '#8A8272';
      for (var key in NOTION_DEEP) {
        if ((d.cls || '').indexOf(key) > -1) { bg = NOTION_DEEP[key]; break; }
      }
      var base = d.text.replace('(추정)', '').trim();
      if (MOTIF_FIXED[base]) bg = MOTIF_FIXED[base];
      return '<span class="nz4-opill" style="background:' + bg + '">' + d.text + '</span>';
    }
    var officialHtml = officialDiffs.length
      ? officialDiffs.map(officialPill).join('')
      : officialPill({ text: '표기 없음', cls: '' });

    // 추천도 뱃지 (메인 카드와 동일 클래스 재사용)
    var REC_CLASS_V2 = { '인생나조': 'nz2-rec--life', '강력추천': 'nz2-rec--strong', '추천': 'nz2-rec--rec', '괜찮음': 'nz2-rec--ok', '음..': 'nz2-rec--meh' };
    var recHtml = recommend.text
      ? '<span class="nz4-rec nz2-rec ' + (REC_CLASS_V2[recommend.text] || 'nz2-rec--meh') + '">' + recommend.text + '</span>'
      : '';

    // 추가 정보 파스텔 칩 (해당되는 것만)
    var infoChips = [];
    if (web.text.trim() === 'O')     infoChips.push('<span class="nz4-info" style="background:#EDF2F9;border-color:#D5DFEC;color:#5A78A0">WEB 사용</span>');
    if (line.text.trim() === 'O')    infoChips.push('<span class="nz4-info" style="background:#F3F0F9;border-color:#DED6EC;color:#7A6B9D">LINE 사용 필요</span>');
    if (audio.text.trim() === 'O')   infoChips.push('<span class="nz4-info" style="background:#FBF3E7;border-color:#EEDFC5;color:#A8834A">듣기 필요</span>');
    if (recycle.text.trim() === 'O') infoChips.push('<span class="nz4-info" style="background:#E9F4EF;border-color:#CBE3D6;color:#4E8A66">재활용 가능</span>');
    if (recycle.text.trim() === 'X') infoChips.push('<span class="nz4-info" style="background:#F8F0EA;border-color:#EBD9CF;color:#A0705C">재활용 불가</span>');
    if (pad.text.trim() === 'O')     infoChips.push('<span class="nz4-info" style="background:#EEF4EF;border-color:#D7E3DA;color:#5E7F6A">패드 사용 권장</span>');
    if (purchase.text)               infoChips.push('<span class="nz4-info nz4-info--buy">&#128722; ' + purchase.text + '</span>');

    // 배너: 노션 커버 이미지를 종이 시트 상단으로
    var bannerHtml = '';
    var coverImg = document.querySelector('.notion-header__cover img, img.notion-header__cover');
    if (coverImg && coverImg.src) {
      bannerHtml = '<img class="nz4-banner" src="' + coverImg.src + '" alt="">';
      var coverBox = document.querySelector('.notion-header__cover');
      if (coverBox) coverBox.style.display = 'none';
    }

    // 입문추천 스티커: 페이지 속성의 체크박스 우선, 없으면 동기화 파일 값 (홈 필터 cardMatches와 같은 규칙)
    var beginnerEl = document.querySelector('.notion-page__properties .' + ID.beginner);
    var isBeginner = beginnerEl ? !!beginnerEl.querySelector('.notion-checkbox.checked') : data.beginner === true;
    var stickerHtml = isBeginner
      ? '<div class="nz4-sticker' + (bannerHtml ? '' : ' nz4-sticker--nocover') + '" role="img" aria-label="입문추천 작품">'
        + '<span class="nz4-sticker__disc"><span class="nz4-sticker__ring"><span>입문</span><span>추천</span></span></span>'
        + '<svg class="nz4-sticker__leaf" viewBox="0 0 20 14" aria-hidden="true"><path d="M1 12C3 4 10 0 19 2C17 10 9 14 1 12Z" fill="#5A8A50"/><path d="M4.5 10.5C8 8 12 5 16.5 3.2" stroke="#FFFDF7" stroke-width="1" fill="none" stroke-linecap="round"/></svg>'
        + '</div>'
      : '';

    var html = ''
      + '<div class="nz-review-wrap nz4">'
      + '<div class="nz4-sheet">'
      + bannerHtml
      + '<div class="nz4-body">'
      + stickerHtml

      // 제목 블록
      + '<div class="nz4-head' + (isBeginner && !bannerHtml ? ' nz4-head--sticker-inset' : '') + '">'
      +   '<div class="nz4-title-row">'
      +     '<span class="nz4-title">' + nazoTitle + '</span>'
      +     (reviewNum ? '<span class="nz4-num">#' + reviewNum + '</span>' : (mNum ? '<span class="nz4-num">' + mNum + '</span>' : ''))
      +   '</div>'
      +   '<div class="nz4-badges">'
      +     brandChips
      +     recHtml
      +     (mfyRelease ? '<span class="nz4-chip-mfy"><svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg> ' + mfyRelease + '</span>' : '')
      +   '</div>'
      + '</div>'

      // 2단: 난이도+기록 / 레이더
      + '<div class="nz4-cols">'
      + '<div class="nz4-left">'

      + '<div class="nz4-sec">'
      +   '<p class="nz4-label">난이도</p>'
      +   '<div class="nz4-diffbox">'
      +     '<div class="nz4-diffrow">'
      +       '<span class="nz4-difflabel">공식 난이도</span>'
      +       '<div class="nz4-opills">' + officialHtml + '</div>'
      +     '</div>'
      +     '<div class="nz4-diffsep"></div>'
      +     '<div class="nz4-diffrow">'
      +       '<span class="nz4-difflabel">체감 난이도</span>'
      +       '<div class="nz4-steps">' + buildDiffSteps(personalDiff.text) + '</div>'
      +     '</div>'
      +   '</div>'
      + '</div>'

      + '<div class="nz4-sec">'
      +   '<p class="nz4-label">플레이 기록</p>'
      +   '<div class="nz4-table">'
      +     '<div class="nz4-td"><p class="nz4-td-label">클리어 날짜</p><p class="nz4-td-value">' + (playDate || '표기 없음') + '</p></div>'
      +     '<div class="nz4-td"><p class="nz4-td-label">참여 인원</p><p class="nz4-td-value">' + (players ? players + (/명|인/.test(players) ? '' : '명') : '표기 없음') + '</p></div>'
      +     '<div class="nz4-td"><p class="nz4-td-label">공식 소요시간</p><p class="nz4-td-value' + (officialTime ? '' : ' nz4-td-value--none') + '">' + (officialTime || '표기 없음') + '</p></div>'
      +     '<div class="nz4-td"><p class="nz4-td-label">실제 소요시간</p><p class="nz4-td-value">' + (actualTime || '표기 없음') + '</p></div>'
      +   '</div>'
      + '</div>'

      + '</div>'
      + '<div class="nz4-right">'
      + '<div class="nz4-sec nz4-sec--radar">'
      +   '<p class="nz4-label">점수 분석</p>'
      +   '<div class="nz4-radarbox">'
      +     buildRadar(scores)
      +     (quote ? '<div class="nz4-quote">&ldquo;' + quote + '&rdquo;</div>' : '')
      +   '</div>'
      + '</div>'
      + '</div>'
      + '</div>'

      // 추가 정보 · 구입처
      + (infoChips.length
          ? '<div class="nz4-sec"><p class="nz4-label">추가 정보 · 구입처</p><div class="nz4-chips">' + infoChips.join('') + '</div></div>'
          : '')

      + '</div>'  // nz4-body
      + '</div>'; // nz4-sheet

    var propsContainer = document.querySelector(
      '.notion-page__properties, [class*="notion-page__properties"]'
    );
    if (!propsContainer) {
      console.warn('[나조토키] 속성 컨테이너를 찾을 수 없습니다.');
      return;
    }

    var wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    propsContainer.parentNode.insertBefore(wrapper, propsContainer);
    propsContainer.style.display = 'none';
    if (titleEl) titleEl.style.display = 'none';

    var calloutEl = document.querySelector('.notion-callout');
    if (calloutEl) {
      var contentEl = calloutEl.querySelector('.notion-callout__content');
      if (contentEl) {
        var section = document.createElement('div');
        section.className = 'nz4-sec nz4-sec--desc';
        section.innerHTML = '<p class="nz4-label">나조 설명</p>';
        var descDiv = document.createElement('div');
        descDiv.className = 'nz-desc';
        descDiv.innerHTML = contentEl.innerHTML;
        // 일본어 원문 문단 표시 (가나가 한글보다 많으면) → CSS가 흐리게. 원문이 여러 문단이라 :first-child로는 못 잡음
        descDiv.querySelectorAll('p').forEach(function (p) {
          var t = p.textContent;
          if ((t.match(/[぀-ヿ]/g) || []).length > (t.match(/[가-힣]/g) || []).length) p.classList.add('nz-desc-ja');
        });
        section.appendChild(descDiv);
        document.querySelector('.nz4-body').appendChild(section);
      }
      calloutEl.style.display = 'none';
    }

    var photoEl = document.querySelector('.' + ID.photo);
    if (photoEl) {
      var photoLinks = photoEl.querySelectorAll('a[href]');
      if (photoLinks.length > 0) {
        var photoSection = document.createElement('div');
        photoSection.className = 'nz4-sec nz4-sec--photos';
        photoSection.innerHTML = '<p class="nz4-label">플레이 사진</p>';
        var grid = document.createElement('div');
        grid.className = 'nz-photos-grid';
        photoLinks.forEach(function (a) {
          var url = a.getAttribute('href');
          var img = document.createElement('img');
          img.src = url;
          img.alt = '플레이 사진';
          img.loading = 'lazy';
          img.style.cursor = 'pointer';
          img.addEventListener('click', function () { nzLightboxOpen(url); });
          grid.appendChild(img);
        });
        photoSection.appendChild(grid);
        document.querySelector('.nz4-body').appendChild(photoSection);
      }
    }

    nzLightboxInit();

    buildPrevNext(reviewNum);

    console.log('[나조토키] 리뷰 레이아웃 적용 완료');
  }

  // ── 이전/다음 리뷰 내비 + 메인으로 돌아가기 ──
  function buildPrevNext(currentNum) {
    var wrap = document.querySelector('.nz-review-wrap.nz4');
    if (!wrap || wrap.querySelector('.nz4-nav')) return;

    var prev = null, next = null;
    if (currentNum && typeof SORT_DATA !== 'undefined') {
      for (var key in SORT_DATA) {
        var d = SORT_DATA[key];
        if (d.num === currentNum - 1) prev = { title: key, url: d.url };
        if (d.num === currentNum + 1) next = { title: key, url: d.url };
      }
    }

    var nav = document.createElement('div');
    nav.className = 'nz4-nav';
    nav.innerHTML =
      (prev
        ? '<a class="nz4-nav-card" href="' + prev.url + '"><span class="nz4-nav-dir">&larr; 이전 리뷰 #' + (currentNum - 1) + '</span><span class="nz4-nav-name">' + prev.title + '</span></a>'
        : '<div class="nz4-nav-card nz4-nav-card--empty"><span class="nz4-nav-dir">&larr; 이전 리뷰</span><span class="nz4-nav-name nz4-nav-name--none">아직 없어요</span></div>')
      + (next
        ? '<a class="nz4-nav-card nz4-nav-card--next" href="' + next.url + '"><span class="nz4-nav-dir">다음 리뷰 &rarr;</span><span class="nz4-nav-name">' + next.title + '</span></a>'
        : '<div class="nz4-nav-card nz4-nav-card--next nz4-nav-card--empty"><span class="nz4-nav-dir">다음 리뷰 &rarr;</span><span class="nz4-nav-name nz4-nav-name--none">아직 없어요</span></div>');
    wrap.appendChild(nav);

    var back = document.createElement('a');
    back.className = 'nz4-back';
    back.href = '/';
    back.textContent = '← 메인으로 돌아가기';
    wrap.appendChild(back);
  }

  // ── 플레이 일기 박스 감싸기 ──────────────────────────────
  function wrapDiary() {
    if (document.querySelector('.nz-diary-box')) return;
    var propsEl = document.querySelector('.notion-page__properties');
    if (!propsEl) return;

    var elements = [];
    var sibling = propsEl.nextElementSibling;
    while (sibling) {
      if (sibling.style.display !== 'none'
          && !sibling.classList.contains('nz-like-wrap')
          && !sibling.classList.contains('nz-brand-reviews')
          && !sibling.querySelector('.nz-like-wrap')) {
        elements.push(sibling);
      }
      sibling = sibling.nextElementSibling;
    }
    if (elements.length === 0) return;

    var box = document.createElement('div');
    box.className = 'nz-diary-box';

    var title = document.createElement('p');
    title.className = 'nz-diary-title';
    title.textContent = '플레이 일기';
    box.appendChild(title);

    var content = document.createElement('div');
    content.className = 'nz-diary-content';
    elements.forEach(function (el) { content.appendChild(el); });
    box.appendChild(content);

    var body4 = document.querySelector('.nz4-body');
    if (body4) body4.appendChild(box);
    else propsEl.parentNode.appendChild(box);

    // 이미 만들어진 좋아요 버튼이 있으면 일기 뒤로 (시안 위치)
    var likeWrap = document.querySelector('.nz-like-wrap');
    if (likeWrap && body4) body4.appendChild(likeWrap);
  }

  // ── 좋아요 버튼 (별도 파이프라인) ───────────────────────

  // ── 브랜드 다른 리뷰 표시 ──────────────────────────────
  function renderBrandReviews() {
    if (document.querySelector('.nz-brand-reviews')) return;

    // 현재 페이지 타이틀로 SORT_DATA에서 현재 리뷰 찾기
    var currentTitle = null;
    var currentData = null;
    var pageTitle = document.querySelector('.nz4-title') || document.querySelector('.nz-title-main');
    if (!pageTitle) return;
    var pageTitleText = pageTitle.textContent.trim();

    // SORT_DATA에서 매칭 (정확 매칭 우선)
    if (SORT_DATA[pageTitleText]) {
      currentTitle = pageTitleText;
      currentData = SORT_DATA[pageTitleText];
    } else {
      var keys = Object.keys(SORT_DATA).sort(function (a, b) { return b.length - a.length; });
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (pageTitleText.indexOf(key) > -1 || key.indexOf(pageTitleText) > -1) {
          currentTitle = key;
          currentData = SORT_DATA[key];
          break;
        }
      }
    }

    // DOM에서 제작사 읽기 (fallback)
    var brand = currentData ? currentData.brand : null;
    if (!brand) {
      var companyEl = document.querySelector('.nz4-chip-brand');
      if (companyEl) brand = companyEl.textContent.trim();
    }
    if (!brand) return;

    // 같은 브랜드의 다른 리뷰 수집 (현재 리뷰 제외)
    var others = [];
    var currentDiff = currentData ? currentData.diff : 3;
    for (var key in SORT_DATA) {
      if (key === currentTitle) continue;
      var d = SORT_DATA[key];
      if (d.brand === brand && d.url) {
        others.push({ title: key, data: d });
      }
    }

    if (others.length === 0) return;

    // 정렬: 추천도 높은 순 → 체감 난이도 비슷한 순
    others.sort(function (a, b) {
      var satDiff = b.data.satisfaction - a.data.satisfaction;
      if (satDiff !== 0) return satDiff;
      return Math.abs(a.data.diff - currentDiff) - Math.abs(b.data.diff - currentDiff);
    });

    var totalCount = others.length;
    var maxShow = 5;
    var shown = others.slice(0, maxShow);
    var overflow = totalCount - shown.length;

    // HTML 생성
    var box = document.createElement('div');
    box.className = 'nz-brand-reviews';

    var title = document.createElement('div');
    title.className = 'nz-br-title';
    title.innerHTML = brand.replace(/ - /g, ' · ') + '의 다른 리뷰 <span class="nz-br-count">(' + totalCount + ')</span>';
    box.appendChild(title);

    var pills = document.createElement('div');
    pills.className = 'nz-br-pills';
    shown.forEach(function (item) {
      var a = document.createElement('a');
      a.href = item.data.url;
      a.textContent = item.title;
      pills.appendChild(a);
    });
    box.appendChild(pills);

    if (overflow > 0) {
      var more = document.createElement('a');
      more.className = 'nz-br-more';
      more.href = '/?search=' + encodeURIComponent(brand);
      more.textContent = '외 ' + overflow + '개 더보기 →';
      box.appendChild(more);
    }

    // 삽입 위치: 종이 시트 안 맨 아래 (일기 뒤)
    var body4 = document.querySelector('.nz4-body');
    var diaryBox = document.querySelector('.nz-diary-box');
    if (body4) {
      body4.appendChild(box);
    } else if (diaryBox) {
      diaryBox.parentNode.insertBefore(box, diaryBox.nextSibling);
    } else {
      // 플레이 일기가 없으면 페이지 마지막에 추가
      var propsEl = document.querySelector('.notion-page__properties');
      if (propsEl && propsEl.parentNode) {
        propsEl.parentNode.appendChild(box);
      }
    }

    console.log('[나조토키] 브랜드 다른 리뷰 표시: ' + brand + ' (' + totalCount + '개)');
  }

  // ── 초기 실행 (A-2 3단계) ──────────────────────────────
  // 예전엔 body 전체 감시자가 ".nz-review-wrap이 사라지면 0.2초 뒤 다시 그리기"를 반복했다.
  // 데이터가 하이드레이션보다 먼저 오면 React 영역을 먼저 바꿔 #418을 내고, React가 지운 뒤
  // 감시자가 다시 그렸다 (로그에 "리뷰 레이아웃 적용 완료"가 두 번 찍히던 원인).
  // 이제는 데이터 도착 AND 하이드레이션 완료 후 1회만 그린다.
  function tryRender(attempt) {
    attempt = attempt || 0;
    if (document.querySelector('.nz-review-wrap')) return; // 이미 적용됨
    if (document.querySelector('.' + ID.satisfaction)) {
      render();
      wrapDiary();
      renderBrandReviews();
    } else if (attempt < 30) {
      setTimeout(function () { tryRender(attempt + 1); }, 300);
    }
  }

  loadNazoData(function () {
    nzWhenHydrated(function () { tryRender(); });
  });

  // SPA 이동 뒤 재적용 (새 내용이 들어온 시점에 공용 훅이 발신)
  document.addEventListener('nz:navigate', function () {
    if (location.pathname.indexOf('/nazotoki-reviews/') === 0) tryRender();
  });

})();

// ── 갤러리 v2: 필터 칩 / 상시 검색 / 카드 레이아웃 / 페이지네이션 / 다락방 노트 박스 ──
(function () {
  'use strict';

  // 메인 페이지에서만 동작 (노트 페이지 등 다른 갤러리/표는 건드리지 않음)
  if (window.location.pathname !== '/' && window.location.pathname !== '') return;

  document.body.classList.add('nz-home');

  // 데이터 도착 AND 하이드레이션 완료 둘 다 만족할 때 1회 (A-2 2단계)
  // 예전엔 데이터가 하이드레이션보다 먼저 오면 React 영역을 먼저 바꿔 #418을 냈다 (타이밍 범인)
  loadNazoData(function () { nzWhenHydrated(initGallery); });

  function initGallery() {
  var GALLERY_SEL   = '.notion-collection-gallery';
  var CARD_SEL      = '.notion-collection-card.gallery';
  var TITLE_SEL     = '.notion-property__title';
  var COMPANY_SEL   = '.property-5667463f';
  var DIFF_SEL      = '.property-47784163';
  var RECOMMEND_SEL = '.property-646a6749';
  var OFFICIAL_SEL  = '.property-6d44666a';
  var PUBLISH_SEL   = '.property-54495c70';
  var MFY_REL_SEL   = '.property-517d3b40';

  // 체감 난이도 색 (핸드오프 그라데이션 스케일)
  var DIFF_COLORS = {
    '아주 쉬움':   '#8FB05E',
    '쉬움':       '#6E9E52',
    '보통':       '#D9A13B',
    '어려움':     '#CD7A45',
    '아주 어려움': '#B85742'
  };
  var REC_CLASS = {
    '인생나조': 'nz2-rec--life',
    '강력추천': 'nz2-rec--strong',
    '추천':    'nz2-rec--rec',
    '괜찮음':  'nz2-rec--ok',
    '음..':    'nz2-rec--meh'
  };
  var CAL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>';

  var state = { searchQ: '', filter: 'all', diff: '전체', brand: '전체', page: 1 };

  function isMobile() { return window.innerWidth <= 768; }
  function perPage() { return isMobile() ? 11 : 10; }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function getText(card, sel) {
    var el = card.querySelector(sel);
    return el ? el.textContent.trim() : '';
  }
  function pillTexts(card, sel) {
    var el = card.querySelector(sel);
    if (!el) return [];
    var pills = el.querySelectorAll('.notion-pill');
    if (pills.length) return Array.from(pills).map(function (p) { return p.textContent.trim(); });
    var t = el.textContent.trim();
    return t ? [t] : [];
  }

  // ── 카드 커스텀 렌더 ──
  function renderMfyChip(val) {
    return '<span class="nz2-mfy">' + CAL_SVG + esc(val) + '</span>';
  }

  function customizeCards() {
    document.querySelectorAll(CARD_SEL).forEach(function (card) {
      if (card.classList.contains('nz-card-custom')) return;

      var publishEl = card.querySelector(PUBLISH_SEL);
      if (publishEl) {
        if (publishEl.textContent.trim() === '비공개') {
          card.classList.add('nz-card-hidden');
          card.classList.add('nz-card-custom');
          return;
        }
        publishEl.style.display = 'none';
      }

      var title = getText(card, TITLE_SEL);
      var data = SORT_DATA[title] || {};
      var brands = pillTexts(card, COMPANY_SEL);
      // 표기용: "SCRAP - Mystery For You" → "SCRAP · Mystery For You" (시안 표기)
      var brand = brands.join(' · ').replace(/ - /g, ' · ');
      var rating = pillTexts(card, RECOMMEND_SEL)[0] || data.rating || '';
      var diff = pillTexts(card, DIFF_SEL)[0] || '';
      var mfyEl = card.querySelector(MFY_REL_SEL);
      var mfy = mfyEl ? mfyEl.textContent.trim() : '';
      if (mfyEl) mfyEl.style.display = 'none';

      var dColor = DIFF_COLORS[diff] || '#8A8272';
      var html = '<div class="nz2-badges">'
        + '<span class="nz2-brand-chip">' + esc(brand) + '</span>'
        + (rating ? '<span class="nz2-rec ' + (REC_CLASS[rating] || 'nz2-rec--meh') + '">' + esc(rating) + '</span>' : '')
        + (diff ? '<span class="nz2-diff"><span class="nz2-diff-dot" style="background:' + dColor + '"></span>' + esc(diff) + '</span>' : '')
        + '<span class="nz2-mfy-slot">' + (mfy ? renderMfyChip(mfy) : '') + '</span>'
        + '</div>'
        + '<div class="nz2-brand-line">' + esc(brand) + '</div>';
      // 한줄평: 카드에 실려온 노션 라이브 값 우선, 동기화 파일은 보조
      var liveQuoteEl = card.querySelector('.property-447d5a43');
      var cardQuote = (liveQuoteEl ? liveQuoteEl.textContent.trim() : '') || data.quote || '';
      html += (cardQuote ? '<div class="nz2-quote">&ldquo;' + esc(cardQuote) + '&rdquo;</div>' : '');

      var div = document.createElement('div');
      div.className = 'nz-card-props nz2-card-props';
      div.innerHTML = html;
      card.appendChild(div);
      card.classList.add('nz-card-custom');

      // MFY 발매년월이 늦게 로드되는 경우 폴링 (발매년월이 있는 미포유 카드만 — 나머지 카드까지 20회씩 헛돌지 않게)
      if (!mfy && /mystery for you/i.test(brand)) {
        (function pollMfy(c, tries) {
          if (tries <= 0) return;
          setTimeout(function () {
            var el = c.querySelector(MFY_REL_SEL);
            if (el) {
              var val = el.textContent.trim();
              if (val) {
                el.style.display = 'none';
                var slot = c.querySelector('.nz2-mfy-slot');
                if (slot && !slot.querySelector('.nz2-mfy')) slot.innerHTML = renderMfyChip(val);
              }
            } else {
              pollMfy(c, tries - 1);
            }
          }, 300);
        })(card, 20);
      }
    });
  }

  // ── 정렬: 최근에 푼 순서(리뷰 순번 내림차순) 고정 ──
  function sortCardsByRecent() {
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;
    var cards = Array.from(gallery.querySelectorAll(CARD_SEL));
    if (cards.length < 2) return;
    var sorted = cards.slice().sort(function (a, b) {
      var da = SORT_DATA[getText(a, TITLE_SEL)] || {};
      var db = SORT_DATA[getText(b, TITLE_SEL)] || {};
      // 순번을 모르는 카드(방금 공개된 신규 리뷰)는 최신으로 간주 → 맨 앞
      var na = (da.num != null) ? da.num : 999999;
      var nb = (db.num != null) ? db.num : 999999;
      return nb - na;
    });
    var changed = sorted.some(function (c, i) { return c !== cards[i]; });
    if (changed) sorted.forEach(function (c) { gallery.appendChild(c); });
  }

  // ── 필터 + 검색 매칭 → 표시/숨김 + 페이지네이션 ──
  function cardMatches(card) {
    var title = getText(card, TITLE_SEL);
    var titleLower = title.toLowerCase();
    var data = SORT_DATA[title] || {};
    var brands = pillTexts(card, COMPANY_SEL);
    var brandsLower = brands.map(function (c) { return c.toLowerCase(); });
    var diff = pillTexts(card, DIFF_SEL)[0] || '';
    var rating = pillTexts(card, RECOMMEND_SEL)[0] || data.rating || '';
    // 입문추천: 카드에 실려온 노션 체크박스 우선, 없으면 동기화 파일 값
    var beginnerEl = card.querySelector('.property-7058676a');
    var beginner = beginnerEl ? !!beginnerEl.querySelector('.notion-checkbox.checked') : data.beginner === true;

    var q = state.searchQ;
    var phonetics = PHONETIC_MAP[titleLower] || [];
    var companyPhonetics = [];
    brandsLower.forEach(function (c) {
      companyPhonetics = companyPhonetics.concat(COMPANY_MAP[c.trim()] || []);
    });
    var searchMatch = !q
      || titleLower.indexOf(q) > -1
      || brandsLower.join(' ').indexOf(q) > -1
      || phonetics.some(function (p) { return p.indexOf(q) > -1; })
      || companyPhonetics.some(function (p) { return p.indexOf(q) > -1; });

    var filterMatch = state.filter === 'all'
      || (state.filter === 'strong' && (rating === '인생나조' || rating === '강력추천'))
      || (state.filter === 'beginner' && beginner);
    var diffMatch = state.diff === '전체' || diff === state.diff;
    var brandMatch = state.brand === '전체' || brands.indexOf(state.brand) > -1;

    return searchMatch && filterMatch && diffMatch && brandMatch;
  }

  function isFiltered() {
    return !!state.searchQ || state.filter !== 'all' || state.diff !== '전체' || state.brand !== '전체';
  }

  function applyVisibility(scrollToTop) {
    var cards = document.querySelectorAll(CARD_SEL);
    var matched = [];
    cards.forEach(function (card) {
      if (card.classList.contains('nz-card-hidden')) { card.style.display = 'none'; return; }
      if (cardMatches(card)) matched.push(card);
      card.style.display = 'none';
      card.classList.remove('nz2-card--big');
    });

    var pp = perPage();
    var bigCount = isMobile() ? 1 : 2;
    var totalPages = Math.max(1, Math.ceil(matched.length / pp));
    if (state.page > totalPages) state.page = totalPages;
    var startIdx = (state.page - 1) * pp;
    for (var i = startIdx; i < Math.min(matched.length, startIdx + pp); i++) {
      matched[i].style.display = '';
      if (i - startIdx < bigCount) matched[i].classList.add('nz2-card--big');
    }

    // 결과 코멘트
    var comment = document.getElementById('nz2-result-comment');
    if (comment) {
      comment.textContent = isFiltered()
        ? '조건에 맞는 기록 ' + matched.length + '개'
        : '최근에 푼 순서대로 보여드려요';
    }

    // 빈 결과
    var empty = document.getElementById('nz2-empty');
    if (empty) empty.style.display = matched.length === 0 ? '' : 'none';

    renderPagination(totalPages);

    if (scrollToTop) {
      var controls = document.getElementById('nz2-controls');
      if (controls) controls.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ── 페이지네이션 (숫자 + 다음 →) ──
  function renderPagination(totalPages) {
    var existing = document.getElementById('nz-pagination');
    if (existing) existing.remove();
    if (totalPages <= 1) return;
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;

    var wrap = document.createElement('div');
    wrap.id = 'nz-pagination';

    var startPage = Math.max(1, state.page - 2);
    var endPage = Math.min(totalPages, startPage + 4);
    if (endPage - startPage < 4) startPage = Math.max(1, endPage - 4);

    for (var i = startPage; i <= endPage; i++) {
      (function (n) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nz2-page-btn' + (n === state.page ? ' nz2-page-btn--active' : '');
        btn.textContent = n;
        btn.addEventListener('click', function () {
          if (n === state.page) return;
          state.page = n;
          applyVisibility(true);
        });
        wrap.appendChild(btn);
      })(i);
    }

    if (state.page < totalPages) {
      var next = document.createElement('button');
      next.type = 'button';
      next.className = 'nz2-page-next';
      next.textContent = '다음 →';
      next.addEventListener('click', function () {
        state.page++;
        applyVisibility(true);
      });
      wrap.appendChild(next);
    }

    gallery.parentNode.insertBefore(wrap, gallery.nextSibling);
  }

  // ── 필터 칩 + 검색 바 + 결과 코멘트 ──
  function setChipActive() {
    document.querySelectorAll('#nz2-chips .nz2-chip[data-f]').forEach(function (chip) {
      chip.classList.toggle('nz2-chip--active', chip.getAttribute('data-f') === state.filter);
    });
    var diffChip = document.getElementById('nz2-chip-diff');
    var diffLabel = document.getElementById('nz2-diff-label');
    if (diffChip && diffLabel) {
      var active = state.diff !== '전체';
      diffChip.classList.toggle('nz2-chip--active', active);
      diffLabel.textContent = active ? state.diff : '난이도 ▾';
    }
  }

  function resetFilters() {
    state.filter = 'all';
    state.diff = '전체';
    state.brand = '전체';
    state.searchQ = '';
    state.page = 1;
    var input = document.getElementById('nz2-search');
    if (input) input.value = '';
    ['nz2-diff-select', 'nz2-diff-select-pc', 'nz2-brand-select'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '전체';
    });
    var clearBtn = document.getElementById('nz2-search-clear');
    if (clearBtn) clearBtn.style.display = 'none';
    setChipActive();
    applyVisibility();
  }

  function buildControls() {
    if (document.getElementById('nz2-controls')) return;
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;

    // 브랜드 select 옵션 (SORT_DATA 기준, 가나다순)
    var brandSet = {};
    Object.keys(SORT_DATA).forEach(function (k) {
      var b = SORT_DATA[k].brand;
      if (b) brandSet[b] = true;
    });
    var brandOptions = Object.keys(brandSet).sort().map(function (b) {
      return '<option value="' + esc(b) + '">' + esc(b) + '</option>';
    }).join('');

    var DIFF_OPTIONS =
        '<option value="전체">난이도 · 전체</option>'
      + '<option value="아주 쉬움">아주 쉬움</option>'
      + '<option value="쉬움">쉬움</option>'
      + '<option value="보통">보통</option>'
      + '<option value="어려움">어려움</option>'
      + '<option value="아주 어려움">아주 어려움</option>';

    var wrap = document.createElement('div');
    wrap.id = 'nz2-controls';
    wrap.innerHTML =
      '<div id="nz2-bar">'
      + '<div id="nz2-chips">'
      + '<button type="button" class="nz2-chip" data-f="all">전체 리뷰</button>'
      + (NZ_NOTES_READY ? '<a class="nz2-chip nz2-chip--link" href="/darakbang-note">다락방 노트</a>' : '')
      + '<button type="button" class="nz2-chip" data-f="strong">몬빵픽</button>'
      + '<button type="button" class="nz2-chip" data-f="beginner">입문픽</button>'
      + '<div class="nz2-chip nz2-chip--diff" id="nz2-chip-diff">'
      +   '<span id="nz2-diff-label">난이도 ▾</span>'
      +   '<select id="nz2-diff-select" aria-label="체감 난이도 필터">'
      +     '<option value="전체">난이도 ▾</option>'
      +     '<option value="아주 쉬움">아주 쉬움</option>'
      +     '<option value="쉬움">쉬움</option>'
      +     '<option value="보통">보통</option>'
      +     '<option value="어려움">어려움</option>'
      +     '<option value="아주 어려움">아주 어려움</option>'
      +   '</select>'
      + '</div>'
      + '<select id="nz2-brand-select" class="nz2-pc-select" aria-label="브랜드 필터">'
      +   '<option value="전체">브랜드별 · 전체</option>' + brandOptions
      + '</select>'
      + '<select id="nz2-diff-select-pc" class="nz2-pc-select" aria-label="체감 난이도 필터">' + DIFF_OPTIONS + '</select>'
      + '</div>'
      + '<div id="nz2-searchbar">'
      +   '<span id="nz2-search-icon">⌕</span>'
      +   '<input id="nz2-search" type="text" placeholder="나조 이름 또는 브랜드 검색" autocomplete="off">'
      +   '<span id="nz2-search-clear" style="display:none">✕</span>'
      + '</div>'
      + '</div>';

    var anchor = document.getElementById('nz2-layout') || gallery;
    anchor.parentNode.insertBefore(wrap, anchor);

    // 결과 코멘트는 구분선 아래, 본문 컬럼 안 (갤러리 바로 위)
    var comment = document.createElement('div');
    comment.id = 'nz2-result-comment';
    gallery.parentNode.insertBefore(comment, gallery);

    // 칩 클릭
    wrap.querySelectorAll('.nz2-chip[data-f]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.filter = this.getAttribute('data-f');
        state.page = 1;
        setChipActive();
        applyVisibility();
      });
    });

    // 난이도 select (모바일 투명 오버레이 + PC 알약, 상태 동기화)
    function onDiffChange(val) {
      state.diff = val;
      state.page = 1;
      var m = document.getElementById('nz2-diff-select');
      var pc = document.getElementById('nz2-diff-select-pc');
      if (m && m.value !== val) m.value = val;
      if (pc && pc.value !== val) pc.value = val;
      setChipActive();
      applyVisibility();
    }
    document.getElementById('nz2-diff-select').addEventListener('change', function () { onDiffChange(this.value); });
    document.getElementById('nz2-diff-select-pc').addEventListener('change', function () { onDiffChange(this.value); });
    document.getElementById('nz2-brand-select').addEventListener('change', function () {
      state.brand = this.value;
      state.page = 1;
      applyVisibility();
    });

    // 검색 (입력 즉시, 디바운스)
    var input = document.getElementById('nz2-search');
    var clearBtn = document.getElementById('nz2-search-clear');
    var debounce = null;
    input.addEventListener('input', function () {
      var v = this.value;
      clearBtn.style.display = v ? '' : 'none';
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(function () {
        state.searchQ = v.trim().toLowerCase();
        state.page = 1;
        applyVisibility();
      }, 150);
    });
    clearBtn.addEventListener('click', function () {
      input.value = '';
      clearBtn.style.display = 'none';
      state.searchQ = '';
      state.page = 1;
      applyVisibility();
      input.focus();
    });

    setChipActive();
  }

  // Esc = 검색어 지우기
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var input = document.getElementById('nz2-search');
    if (input && input.value) {
      input.value = '';
      var clearBtn = document.getElementById('nz2-search-clear');
      if (clearBtn) clearBtn.style.display = 'none';
      state.searchQ = '';
      state.page = 1;
      applyVisibility();
    }
  });

  // ── 빈 결과 상태 ──
  function buildEmptyState() {
    if (document.getElementById('nz2-empty')) return;
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;
    var div = document.createElement('div');
    div.id = 'nz2-empty';
    div.style.display = 'none';
    div.innerHTML =
      '<img src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="레몬" onerror="this.style.display=\'none\'">'
      + '<div class="nz2-empty-msg">조건에 맞는 나조가 아직 다락방에 없어요</div>'
      + '<button type="button" id="nz2-empty-reset">필터 초기화</button>';
    gallery.parentNode.insertBefore(div, gallery.nextSibling);
    document.getElementById('nz2-empty-reset').addEventListener('click', resetFilters);
  }

  // ── PC 2단 레이아웃 + 사이드바 ──
  var upcomingItems = null;
  var notesItems = null;

  function buildLayout() {
    if (document.getElementById('nz2-layout')) return;
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;

    var layout = document.createElement('div');
    layout.id = 'nz2-layout';
    var left = document.createElement('div');
    left.id = 'nz2-left';
    var sidebar = document.createElement('div');
    sidebar.id = 'nz2-sidebar';
    sidebar.innerHTML =
      '<div class="nz-profile-card">'
      +   '<div class="nz-profile-card__head">'
      +     '<div class="nz-profile-card__avatar"><img src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt=""></div>'
      +     '<div class="nz-profile-card__id">'
      +       '<div class="nz-profile-card__name">레몬빵</div>'
      +       '<div class="nz-profile-card__tag">나조토키에 빠진 한국인</div>'
      +     '</div>'
      +   '</div>'
      +   '<p class="nz-profile-card__bio">방탈출을 천 번 넘게 하다가 일본의 나조토키를 만나 푹 빠진 방탈러(+나조러)입니다. 직접 풀어본 나조토키를 하나씩 기록하고 있어요. 레몬빵이 조금 더 궁금하다면? 우상단 <a class="nz-profile-card__lemon" href="/lemonbread">레몬빵?</a> 페이지로!</p>'
      +   '<div class="nz-profile-card__sns">'
      +     '<a class="nz-profile-card__btn" href="https://instagram.com/seohyun_pika" target="_blank" rel="noopener"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5C554A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.5" cy="6.5" r="0.5" fill="#5C554A"></circle></svg>Instagram</a>'
      +     '<a class="nz-profile-card__btn" href="https://x.com/Monbbread" target="_blank" rel="noopener"><svg width="12" height="12" viewBox="0 0 24 24" fill="#5C554A"><path d="M18.9 1.2h3.7l-8.1 9.3L24 23.2h-7.5l-5.9-7.7-6.7 7.7H.2l8.7-9.9L-.2 1.2h7.7l5.3 7 6.1-7z"></path></svg>X</a>'
      +   '</div>'
      + '</div>'
      + (NZ_NOTES_READY
        ? '<div class="nz2-sb-header">다락방 노트</div>'
          + '<div class="nz2-notes-target nz2-sb-notes"></div>'
          + '<a class="nz2-notes-more" href="/darakbang-note">특집 전체 보기 →</a>'
        : '')
      + '<div class="nz2-upcoming">'
      +   '<div class="nz2-up-head"><span>리뷰 예정</span><a href="/to-review">전체 →</a></div>'
      +   '<div id="nz2-upcoming-list"></div>'
      + '</div>';

    gallery.parentNode.insertBefore(layout, gallery);
    left.appendChild(gallery);
    layout.appendChild(left);
    layout.appendChild(sidebar);

    if (notesItems !== null) renderNotes(notesItems);
    if (upcomingItems !== null) renderUpcoming();
    fetchUpcoming();
  }

  // ── 리뷰 예정 티저: 동기화 JSON 사용 (표시는 /to-review와 동일: 임박 순 + 등록 오래된 순) ──
  var upcomingFetched = false;
  var UP_PRIORITY = ['리뷰 작성 중', '플레이 완료', '플레이중', '보유중', '구입 완료', '해보고 싶다', '해보고싶다'];
  var UP_STATUS_COLOR = {
    '리뷰 작성 중': '#B0616E', '플레이 완료': '#8171A8', '플레이중': '#C0883A', '보유중': '#6E9E52',
    '구입 완료': '#5F8CA3', '해보고 싶다': '#B25E5E', '해보고싶다': '#B25E5E'
  };
  function fetchUpcoming() {
    if (upcomingFetched) return;
    upcomingFetched = true;
    fetch(NZ_ASSET_BASE + 'data/to-review.json')
      .then(function (r) {
        if (!r.ok) throw new Error('to-review.json HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        var items = [];
        (json.items || []).forEach(function (it, i) {
          var status = it.status || '';
          var prio = UP_PRIORITY.indexOf(status);
          if (prio === -1) return; // 리뷰 완료 등 5그룹 외 제외
          items.push({
            title: it.name || '', status: status, prio: prio,
            created: i, // JSON은 등록순(생성일 오름차순) 정렬
            color: UP_STATUS_COLOR[status] || '#FFD953'
          });
        });
        items.sort(function (a, b) { return (a.prio - b.prio) || (a.created - b.created); });
        upcomingItems = items.slice(0, 8);
        renderUpcoming();
      })
      .catch(function () { upcomingItems = []; renderUpcoming(); });
  }
  function renderUpcoming() {
    var list = document.getElementById('nz2-upcoming-list');
    if (!list || upcomingItems === null) return;
    if (!upcomingItems.length) {
      var box = document.querySelector('.nz2-upcoming');
      if (box) box.style.display = 'none';
      return;
    }
    list.innerHTML = upcomingItems.map(function (it) {
      var dot = it.color || '#FFD953';
      return '<div class="nz2-up-item">'
        + '<span class="nz2-up-dot" style="background:' + dot + '"></span>'
        + '<span class="nz2-up-name">' + esc(it.title) + '</span>'
        + '<span class="nz2-up-status">' + esc(it.status) + '</span>'
        + '</div>';
    }).join('');
  }

  // ── 다락방 노트 박스 ──
  var notesFetched = false;
  function buildNotesBox() {
    if (!NZ_NOTES_READY) return;
    if (document.getElementById('nz2-notes')) return;
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;

    var box = document.createElement('div');
    box.id = 'nz2-notes';
    box.innerHTML =
      '<div class="nz2-notes-title">다락방 노트</div>'
      + '<div id="nz2-notes-list" class="nz2-notes-target"></div>'
      + '<a class="nz2-notes-more" href="/darakbang-note">특집 전체 보기 →</a>';
    gallery.parentNode.appendChild(box);

    if (notesFetched) return;
    notesFetched = true;
    // 노트 목록 페이지 HTML(약 200KB)을 홈마다 받지 않도록 세션 동안 결과만 보관 (노트 목록 썸네일과 같은 방식)
    var NOTES_KEY = 'nz_home_notes_v2'; // v2: 날짜까지 보고 정렬 (2026-12-31)
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(NOTES_KEY)); } catch (e) {}
    if (Array.isArray(cached)) { renderNotes(cached); return; }
    fetch('/darakbang-note')
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var items = [];
        doc.querySelectorAll('.notion-collection-table tbody tr, .notion-collection-table tr').forEach(function (tr) {
          var link = tr.querySelector('a[href*="darakbang-note/"]');
          if (!link) return;
          var rowText = tr.textContent;
          if (rowText.indexOf('비공개') > -1) return;
          var title = '';
          var titleCell = tr.querySelector('.title, td:first-child');
          if (titleCell) title = titleCell.textContent.trim();
          if (!title) title = link.textContent.trim();
          if (!title) return;
          var category = '';
          var pill = tr.querySelector('.notion-pill');
          if (pill) category = pill.textContent.trim();
          if (category === '공개') category = '';
          var dateText = '';
          var isNew = false;
          var ts = 0;
          var dateCell = tr.querySelector('td.date, .date');
          if (dateCell) {
            var parsed = new Date(dateCell.textContent.trim());
            if (!isNaN(parsed.getTime())) {
              ts = parsed.getTime();
              dateText = parsed.getFullYear() + '.' + ('0' + (parsed.getMonth() + 1)).slice(-2);
              isNew = (Date.now() - parsed.getTime()) / 86400000 <= 4; // 리뷰와 동일 기준
            }
          }
          items.push({
            title: title,
            href: link.getAttribute('href'),
            meta: [dateText, category].filter(Boolean).join(' · '),
            ts: ts,
            isNew: isNew
          });
        });
        // 최신순 상위 3개 (화면엔 연·월만 나오지만 정렬은 날짜까지: 같은 달 글끼리 순서가 뒤집혔었다)
        items.sort(function (a, b) { return b.ts - a.ts; });
        items = items.slice(0, 3);
        try { sessionStorage.setItem(NOTES_KEY, JSON.stringify(items)); } catch (e) {}
        renderNotes(items);
      })
      .catch(function () { renderNotes([]); });
  }

  function renderNotes(items) {
    notesItems = items;
    if (items[0]) nzNoteSeen(items[0].ts);
    var targets = document.querySelectorAll('.nz2-notes-target');
    if (!targets.length) return;
    var emptyHtml =
      '<div class="nz2-notes-empty">'
      + '<img src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="레몬" onerror="this.style.display=\'none\'">'
      + '<span>아직 쓰는 중이에요. 첫 노트를 기대해 주세요!</span>'
      + '</div>';
    var cardsHtml = items.map(function (it) {
      return '<a class="nz2-note-card" href="' + esc(it.href) + '">'
        + '<div class="nz2-note-card-title">' + esc(it.title)
        + (it.isNew ? ' <span class="nz-new-badge nz2-note-new">NEW</span>' : '') + '</div>'
        + (it.meta ? '<div class="nz2-note-card-meta">' + esc(it.meta) + '</div>' : '')
        + '</a>';
    }).join('');
    targets.forEach(function (list) {
      list.innerHTML = items.length ? cardsHtml : emptyHtml;
    });
    document.querySelectorAll('.nz2-notes-more').forEach(function (more) {
      more.style.display = items.length ? '' : 'none';
    });
  }

  // ── URL 검색 파라미터 ──
  function applyUrlSearch() {
    var params = new URLSearchParams(window.location.search);
    var q = params.get('search');
    if (!q) return;
    var input = document.getElementById('nz2-search');
    if (input) {
      input.value = q;
      var clearBtn = document.getElementById('nz2-search-clear');
      if (clearBtn) clearBtn.style.display = '';
      state.searchQ = q.trim().toLowerCase();
      state.page = 1;
    }
    history.replaceState(null, '', window.location.pathname);
  }

  // ── 조립 + SPA/lazy 대응 ──
  // 한줄평 뒤늦은 도착 보정: 카드 장식(1회) 시점엔 노션 라이브 값이
  // 아직 하이드레이션 전이라 비어 있을 수 있다 → 도착하면 채워 넣는다
  function fillLiveQuotes() {
    document.querySelectorAll('.nz-card-custom').forEach(function (card) {
      if (card.querySelector('.nz2-quote')) return; // 이미 표시됨
      var props = card.querySelector('.nz2-card-props');
      if (!props) return;
      var el = card.querySelector('.property-447d5a43');
      var q = el ? el.textContent.trim() : '';
      if (!q) return;
      var div = document.createElement('div');
      div.className = 'nz2-quote';
      div.innerHTML = '&ldquo;' + esc(q) + '&rdquo;';
      props.appendChild(div);
    });
  }

  function buildAll() {
    buildLayout();
    buildControls();
    customizeCards();
    sortCardsByRecent();
    buildEmptyState();
    applyUrlSearch();
    applyVisibility();
    buildNotesBox();
    [800, 2000, 4500].forEach(function (ms) { setTimeout(fillLiveQuotes, ms); });
  }

  // 화면 폭이 모바일↔PC 경계를 넘으면 페이지 크기 재계산
  var lastMobile = isMobile();
  window.addEventListener('resize', function () {
    if (isMobile() !== lastMobile) {
      lastMobile = isMobile();
      state.page = 1;
      applyVisibility();
    }
  });

  // 카드 지연 렌더 대응: 갤러리 요소만 감시 (A-2 2단계)
  // 예전의 문서 전체 감시 + "컨트롤이 사라지면 destroyAll→buildAll" 재구축 분기는
  // 하이드레이션 복구용이었으므로 제거. 게이트 뒤에 그리면 React가 지우지 않는다.
  var galleryDebounce = null;
  var galleryObserver = new MutationObserver(function () {
    var gallery = document.querySelector(GALLERY_SEL);
    if (!gallery) return;
    fillLiveQuotes(); // 하이드레이션으로 한줄평이 뒤늦게 실려오면 보정
    var uncustomized = gallery.querySelector(CARD_SEL + ':not(.nz-card-custom)');
    if (uncustomized) {
      customizeCards();
      if (window.nzAddNewBadges) window.nzAddNewBadges(); // NEW 뱃지도 같은 감시자에서 (별도 감시자 제거)
      if (galleryDebounce) clearTimeout(galleryDebounce);
      galleryDebounce = setTimeout(function () {
        sortCardsByRecent();
        applyVisibility();
      }, 150);
    }
  });

  function startGallery(attempt) {
    var gallery = document.querySelector(GALLERY_SEL);
    if (gallery) {
      buildAll();
      galleryObserver.observe(gallery, { childList: true, subtree: true });
      return;
    }
    // 갤러리가 아직 없으면 잠시 기다린다 (최대 3초)
    if (attempt < 20) setTimeout(function () { startGallery(attempt + 1); }, 150);
  }
  startGallery(0);
  } // initGallery 끝
})();

// ── 구매처 정보 페이지 커스터마이징 ────────────────────────
(function () {
  'use strict';

  var PURCHASE_PATH = '%ea%b5%ac%eb%a7%a4%ec%b2%98';
  var LINK_ICON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3H3v10h10v-3M9 1h6v6M15 1L7 9"/></svg>';

  // 태그 자동 분류 키워드
  var TAG_KEYWORDS = {
    ship:  ['배송', '배대지'],
    merit: ['가격', '종류', '많음', '갠춘', '갠찮'],
    warn:  ['비싸', '미엄', '보통', '주의']
  };

  // 예외 태그 오버라이드
  var TAG_OVERRIDE = {
    '#배송비보통': 'warn',
    '#나조종류적음': 'warn',
    '#단종나조발견가능': 'merit'
  };

  function isPurchasePage() {
    return location.pathname.indexOf('how-to-buy-nazotokis') !== -1;
  }

  function classifyTag(text) {
    text = text.trim();
    if (TAG_OVERRIDE[text]) return TAG_OVERRIDE[text];
    for (var cat in TAG_KEYWORDS) {
      var keywords = TAG_KEYWORDS[cat];
      for (var i = 0; i < keywords.length; i++) {
        if (text.indexOf(keywords[i]) !== -1) return cat;
      }
    }
    return 'brand';
  }

  function extractDomain(url) {
    try {
      var a = document.createElement('a');
      a.href = url;
      return a.hostname.replace(/^www\./, '');
    } catch (e) { return url; }
  }

  function customizeCallout(callout, sectionNum) {
    if (callout.dataset.nzDone) return;
    callout.dataset.nzDone = '1';

    var content = callout.querySelector('.notion-callout__content');
    if (!content) return;

    // H3 (샵 이름) 추출
    var h3 = content.querySelector('h3');
    var shopName = h3 ? h3.textContent.trim() : '';

    // URL 및 태그가 있는 P 찾기
    var paragraphs = content.querySelectorAll('p.notion-text');
    var urlParagraph = null;
    var shopUrl = '';
    var tags = [];

    for (var i = 0; i < paragraphs.length; i++) {
      var p = paragraphs[i];
      var link = p.querySelector('a.notion-link');
      var codes = p.querySelectorAll('code.code');
      if (link && codes.length > 0) {
        urlParagraph = p;
        shopUrl = link.href;
        codes.forEach(function (c) {
          var t = c.textContent.trim();
          if (t.charAt(0) === '#') tags.push(t);
        });
        break;
      }
      if (link && p.textContent.indexOf('URL') !== -1) {
        urlParagraph = p;
        shopUrl = link.href;
      }
      if (!link && codes && codes.length > 0) {
        codes.forEach(function (c) {
          var t = c.textContent.trim();
          if (t.charAt(0) === '#') tags.push(t);
        });
        if (!urlParagraph) urlParagraph = p;
      }
    }

    // 헤더 구성 (이름 + 링크 버튼)
    if (h3 && shopUrl) {
      var header = document.createElement('div');
      header.className = 'nz-shop-header';
      h3.parentNode.insertBefore(header, h3);
      header.appendChild(h3);

      var domain = extractDomain(shopUrl);
      var linkBtn = document.createElement('a');
      linkBtn.href = shopUrl;
      linkBtn.target = '_blank';
      linkBtn.rel = 'noopener noreferrer';
      linkBtn.className = 'nz-shop-link';
      linkBtn.innerHTML = LINK_ICON_SVG + '<span class="nz-shop-link-text">' + domain + '</span>';
      header.appendChild(linkBtn);
    }

    // 태그 행 구성
    if (tags.length > 0) {
      var tagsDiv = document.createElement('div');
      tagsDiv.className = 'nz-shop-tags';
      tags.forEach(function (t) {
        var cat = classifyTag(t);
        var span = document.createElement('span');
        span.className = 'nz-shop-tag nz-shop-tag--' + cat;
        span.textContent = t;
        tagsDiv.appendChild(span);
      });
      var insertAfter = content.querySelector('.nz-shop-header') || h3;
      if (insertAfter && insertAfter.nextSibling) {
        insertAfter.parentNode.insertBefore(tagsDiv, insertAfter.nextSibling);
      } else {
        content.appendChild(tagsDiv);
      }
    }

    // 원본 URL+태그 행 숨김
    if (urlParagraph) {
      urlParagraph.classList.add('nz-shop-url-row');
    }
  }

  function customizeSectionHeadings() {
    if (document.querySelector('.nz-section-heading')) return;
    var headings = document.querySelectorAll('h2.notion-heading');
    headings.forEach(function (h2) {
      var text = h2.textContent.trim();
      var match = text.match(/^(\d+)\.\s*(.+)/);
      if (match) {
        var num = match[1];
        var title = match[2];
        h2.className += ' nz-section-heading';
        h2.innerHTML = '<span class="nz-section-num">' + num + '</span>' + title;
      }
    });
  }

  function run() {
    if (!isPurchasePage()) {
      document.body.classList.remove('nz-purchase-page');
      return;
    }
    document.body.classList.add('nz-purchase-page');

    // 서브타이틀 삽입
    if (!document.querySelector('.nz-purchase-subtitle')) {
      var title = document.querySelector('h1.notion-header__title');
      if (title) {
        var subtitle = document.createElement('p');
        subtitle.className = 'nz-purchase-subtitle';
        subtitle.textContent = '어디서 나조토키를 살 수 있을까?';
        title.parentNode.insertBefore(subtitle, title.nextSibling);
      }
    }

    customizeSectionHeadings();

    var currentSection = '1';

    // 각 callout에 해당 섹션 번호 매핑
    var allElements = document.querySelectorAll('h2.notion-heading, .notion-callout');
    allElements.forEach(function (el) {
      if (el.tagName === 'H2') {
        var match = el.textContent.trim().match(/^(\d+)/);
        if (match) currentSection = match[1];
      } else {
        customizeCallout(el, currentSection);
      }
    });
  }

  function tryRun(attempt) {
    attempt = attempt || 0;
    if (!isPurchasePage()) return;
    if (document.querySelector('.notion-callout')) {
      run();
    } else if (attempt < 20) {
      setTimeout(function () { tryRun(attempt + 1); }, 300);
    }
  }

  // 게이트 뒤 1회 + SPA 이동 뒤 재적용 (A-2 4단계; 예전 즉시 실행 + body 감시는 구매 페이지 #418 확정 범인)
  nzWhenHydrated(function () { tryRun(); });
  document.addEventListener('nz:navigate', function () { tryRun(); });
})();

// ── 갤러리 카드 NEW 뱃지 (한줄평 최초 기입일 4일 이내 · 없으면 작성일 폴백) ──
(function () {
  'use strict';
  var CARD_SEL = '.notion-collection-card';
  var NEW_DAYS = 4;
  var MARKER  = 'data-nz-new';

  function addNewBadges() {
    var cards = document.querySelectorAll(CARD_SEL);
    if (!cards.length) return;
    var now = new Date();
    cards.forEach(function (card) {
      if (card.hasAttribute(MARKER)) return;
      card.setAttribute(MARKER, '');
      // 셀렉터·폴백 규칙은 nzCardDate 참고 (속성 내부 ID 해시 기반)
      var parsed = nzCardDate(card);
      if (!parsed) return;
      var diff = (now - parsed) / (1000 * 60 * 60 * 24);
      if (diff <= NEW_DAYS) {
        var coverImg = card.querySelector('img.notion-collection-card__cover');
        var container = coverImg ? coverImg.parentElement : card;
        container.style.position = 'relative';
        var badge = document.createElement('span');
        badge.className = 'nz-new-badge';
        badge.textContent = 'NEW';
        container.appendChild(badge);
      }
    });
  }

  // 게이트 뒤 1회 (A-2 2단계; 예전 즉시 실행은 홈 #418 확정 범인)
  // 늦게 그려지는 카드는 홈 갤러리 감시자(galleryObserver)가 이 함수를 다시 부른다 — 같은 갤러리에 감시자 둘을 두지 않음
  window.nzAddNewBadges = addNewBadges;
  nzWhenHydrated(addNewBadges);
})();

// ── 좋아요 버튼 (독립 모듈) ──────────────────────────────
(function () {
  'use strict';

  var SUPABASE_URL = 'https://llwdqogseeddnffradej.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_8cOoT2cGQ0x7Is57k-VT5A_fqgVKr6f';
  var LIKE_COLORS = ['#FFD953', '#FFCF33', '#FFDE59', '#F0C93D', '#D9A13B', '#FFE98A'];

  function readCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function getSessionId() {
    var id = null;
    try { id = localStorage.getItem('nz_session_id'); } catch (e) {}
    if (!id) id = readCookie('nz_session_id'); // localStorage가 지워지는 브라우저 대비
    if (!id) id = 'nz_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);
    try { localStorage.setItem('nz_session_id', id); } catch (e) {}
    try {
      document.cookie = 'nz_session_id=' + encodeURIComponent(id) +
        '; max-age=' + (60 * 60 * 24 * 400) + '; path=/; SameSite=Lax; Secure';
    } catch (e) {}
    return id;
  }

  function getPageSlug() {
    return location.pathname.replace(/\/$/, '') || '/';
  }

  // Umami 커스텀 이벤트 전송 — 실패해도 좋아요 기능에는 영향 없음
  function nzTrack(event, props) {
    try {
      if (typeof umami !== 'undefined' && umami.track) umami.track(event, props);
    } catch (e) {}
  }

  function supabaseRequest(method, endpoint, body) {
    var opts = {
      method: method,
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json',
        'Prefer': method === 'GET' ? 'count=exact' : ''
      }
    };
    if (body) opts.body = JSON.stringify(body);
    return fetch(SUPABASE_URL + '/rest/v1/' + endpoint.replace(/^likes/, 'Likes'), opts);
  }

  // 보이는 DOM에서 삽입 지점 찾기
  function findVisibleAnchor() {
    // 브랜드 다른 리뷰 앞 (시안: 일기 다음, 브랜드 앞)
    var brands = document.querySelectorAll('.nz-brand-reviews');
    for (var i = 0; i < brands.length; i++) {
      if (brands[i].offsetWidth > 0) return { el: brands[i], position: 'before' };
    }
    // 브랜드 박스가 아직 없으면 일기 박스 안 맨 아래
    var diaries = document.querySelectorAll('.nz-diary-box');
    for (var i = 0; i < diaries.length; i++) {
      if (diaries[i].offsetWidth > 0) return { el: diaries[i], position: 'inside' };
    }
    // 노트 상세: 본문 맨 끝(맺음 박스 뒤)에 부착
    if (isNoteDetailPage()) {
      var arts = document.querySelectorAll('article.notion-root');
      for (var i = 0; i < arts.length; i++) {
        if (arts[i].offsetWidth > 0) return { el: arts[i], position: 'inside' };
      }
      return null;
    }
    // 둘 다 없으면 보이는 notion-page__properties 뒤에
    var props = document.querySelectorAll('.notion-page__properties');
    for (var i = 0; i < props.length; i++) {
      if (props[i].offsetWidth > 0) return { el: props[i], position: 'after-last-sibling' };
    }
    return null;
  }

  function isNoteDetailPage() {
    return /^\/darakbang-note\/.+/.test(location.pathname);
  }

  function hasVisibleLikeButton() {
    var wraps = document.querySelectorAll('.nz-like-wrap');
    for (var i = 0; i < wraps.length; i++) {
      if (wraps[i].offsetWidth > 0) return true;
    }
    return false;
  }

  function renderLikeButton() {
    if (hasVisibleLikeButton()) return;
    if (location.pathname.indexOf('/nazotoki-reviews/') === -1 && !isNoteDetailPage()) return;

    var anchor = findVisibleAnchor();
    if (!anchor) return;

    var slug = getPageSlug();
    var sessionId = getSessionId();

    var wrap = document.createElement('div');
    wrap.className = 'nz-like-wrap';

    var pill = document.createElement('div');
    pill.className = 'nz-like-pill';

    pill.innerHTML =
      '<div class="nz-like-particles"></div>' +
      '<div class="nz-like-icon">' +
        '<img class="nz-like-lemon" src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="">' +
      '</div>' +
      '<span class="nz-like-text">잘 읽었어요</span>' +
      '<span class="nz-like-count">…</span>';

    wrap.appendChild(pill);

    // 삽입
    if (anchor.position === 'inside') {
      // 노트 상세: 돌아가기 링크가 먼저 붙어 있으면 그 위에 (처음부터 맺음 → 잘 읽었어요 → 돌아가기)
      var back = anchor.el.querySelector(':scope > .nz-dn-back-wrap');
      anchor.el.insertBefore(wrap, back);
    } else if (anchor.position === 'before') {
      anchor.el.parentNode.insertBefore(wrap, anchor.el);
    } else if (anchor.position === 'after-last-sibling') {
      var lastChild = anchor.el.parentNode.lastElementChild;
      anchor.el.parentNode.insertBefore(wrap, lastChild ? lastChild.nextSibling : null);
    }

    var countEl = pill.querySelector('.nz-like-count');

    // 서버 진실로 표시를 맞춘다: 총 개수 + 내 눌림 상태 (처음 그릴 때와 클릭 뒤 공용)
    // 표 직접 접근 대신 서버 함수만 쓴다 (supabase/likes-rpc.sql — 남의 session_id는 받지도 지우지도 못함)
    function syncFromServer() {
      supabaseRequest('POST', 'rpc/nz_like_status', { p_slug: slug, p_sid: sessionId })
        .then(function (res) { return res.json(); })
        .then(function (s) {
          countEl.textContent = (s && s.count) || 0;
          pill.classList.toggle('active', !!(s && s.mine));
        })
        .catch(function () { if (countEl.textContent === '…') countEl.textContent = 0; });
    }
    syncFromServer();
    var resyncTimer = null;

    // 클릭 이벤트
    pill.addEventListener('click', function () {
      var isActive = pill.classList.contains('active');
      var currentCount = parseInt(countEl.textContent) || 0;
      var req;

      if (isActive) {
        pill.classList.remove('active');
        countEl.textContent = Math.max(0, currentCount - 1);
      } else {
        pill.classList.add('active');
        countEl.textContent = currentCount + 1;
        nzBurstParticles(pill.querySelector('.nz-like-particles'));
      }
      req = supabaseRequest('POST', 'rpc/nz_like_set', { p_slug: slug, p_sid: sessionId, p_on: !isActive });

      // Supabase 기록이 성공했을 때만 Umami 이벤트 전송
      req.then(function (res) {
        if (res && res.ok) nzTrack(isActive ? 'unlike' : 'like', { page: slug });
      }).catch(function () {});

      // 요청이 끝나면(성공/실패 모두) 서버 진실로 표시를 맞춘다
      req.catch(function () {}).then(function () {
        if (resyncTimer) clearTimeout(resyncTimer);
        resyncTimer = setTimeout(syncFromServer, 800);
      });
    });

    console.log('[나조토키] 좋아요 버튼 렌더링 완료');
  }

  function nzBurstParticles(container) {
    container.innerHTML = '';
    for (var i = 0; i < 8; i++) {
      var particle = document.createElement('div');
      particle.className = 'nz-like-particle';
      var angle = (360 / 8) * i;
      var distance = 18 + Math.random() * 14;
      var rad = angle * Math.PI / 180;
      var tx = Math.cos(rad) * distance;
      var ty = Math.sin(rad) * distance;
      var size = 4 + Math.random() * 3;

      particle.style.width = size + 'px';
      particle.style.height = size + 'px';
      particle.style.background = LIKE_COLORS[Math.floor(Math.random() * LIKE_COLORS.length)];

      container.appendChild(particle);
      // 브라우저 기본 애니메이션 사용: 예전엔 클릭마다 <style> 8개를 head에 만들고 지우지 않았다
      particle.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(0)', opacity: 0 }
      ], { duration: 450, easing: 'ease-out', fill: 'forwards' });
    }
    setTimeout(function () { container.innerHTML = ''; }, 600);
  }

  // 게이트 뒤, 부착 지점(리뷰 레이아웃·노트 본문)이 생길 때까지 0.3초 간격 재시도 (최대 10초) — A-2 3단계
  // 예전의 body 전체 감시 + 1/3/5초 재시도 + 0.5초 URL 폴링은 제거.
  var likeTimer = null;
  function startLikeRender() {
    if (likeTimer) clearInterval(likeTimer);
    if (location.pathname.indexOf('/nazotoki-reviews/') === -1 && !isNoteDetailPage()) return;
    var started = Date.now();
    likeTimer = setInterval(function () {
      renderLikeButton();
      if (hasVisibleLikeButton() || Date.now() - started > 10000) { clearInterval(likeTimer); likeTimer = null; }
    }, 300);
  }
  nzWhenHydrated(startLikeRender);
  document.addEventListener('nz:navigate', startLikeRender);
})();

// ── 다락방 노트 목록 (nz-dl): 노트목록_핸드오프.md 스펙 ────────
// 노션 표(제목·카테고리·날짜·공개)를 카드 목록으로 재조립.
// 대표 이미지는 각 글 본문의 첫 이미지를 자동 추출 (세션 캐시).
(function () {
  'use strict';

  function isDlPage() {
    return location.pathname.replace(/\/$/, '') === '/darakbang-note';
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var DL_LEMON = NZ_ASSET_BASE + 'assets/lemon.png';

  // ── 노션 표 파싱 ──
  function parseNotes() {
    var table = document.querySelector('.notion-collection-table');
    if (!table) return null;
    var items = [];
    table.querySelectorAll('tbody tr').forEach(function (tr) {
      var link = tr.querySelector('a[href*="/darakbang-note/"]');
      if (!link) return;
      var href = link.getAttribute('data-link-uri') || link.getAttribute('href') || '';
      if (/^https?:/.test(href)) {
        try { href = new URL(href).pathname; } catch (e) { return; }
      }
      if (href.indexOf('/darakbang-note/') !== 0) return;
      if (/\/test$/.test(href)) return; // 테스트 글 제외
      var title = '';
      var cats = [];
      var dateText = '';
      var dateEl = null;
      var isPublic = false;
      var cells = tr.children;
      for (var i = 0; i < cells.length; i++) {
        var cell = cells[i];
        var pills = cell.querySelectorAll('.notion-pill');
        var text = cell.textContent.trim();
        if (cell.querySelector('a[href*="/darakbang-note/"]')) {
          title = text;
        } else if (pills.length && text.indexOf('공개') === -1) {
          pills.forEach(function (p) {
            var t = p.textContent.trim();
            if (t) cats.push(t);
          });
        } else if (text === '공개') {
          isPublic = true;
        } else if (/\d{4}/.test(text)) {
          dateText = text;
          dateEl = cell;
        }
      }
      if (!title || !isPublic) return;
      // 날짜 변환(convertDates)이 먼저 지나가 한글이 됐어도 읽히도록 공용 파서 사용 (data-nz-iso 우선)
      var parsed = (dateEl && nzParseDateEl(dateEl)) || new Date(dateText);
      var ts = isNaN(parsed.getTime()) ? 0 : parsed.getTime();
      var dateFmt = ts
        ? parsed.getFullYear() + '.' + ('0' + (parsed.getMonth() + 1)).slice(-2) + '.' + ('0' + parsed.getDate()).slice(-2)
        : '';
      items.push({ title: title, cats: cats, date: dateFmt, ts: ts, href: href });
    });
    items.sort(function (a, b) { return b.ts - a.ts; }); // 최신 글 위
    return items;
  }

  // ── 본문 첫 이미지 자동 추출 (세션 캐시) ──
  function fillCover(card, href) {
    var key = 'nz_dl_img_' + href;
    var cached = null;
    try { cached = sessionStorage.getItem(key); } catch (e) {}
    if (cached === 'none') return;
    if (cached) { setCover(card, cached); return; }
    fetch(href)
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var img = doc.querySelector('article .notion-image img, article img.notion-image');
        var src = img ? (img.getAttribute('src') || '') : '';
        try { sessionStorage.setItem(key, src || 'none'); } catch (e) {}
        if (src) setCover(card, src);
      })
      .catch(function () {});
  }
  function setCover(card, src) {
    var box = card.querySelector('.nz-dl-card__img');
    if (!box || box.querySelector('img:not(.nz-dl-card__ph)')) return; // 자리표시자 레몬은 무시
    var img = document.createElement('img');
    img.src = src;
    img.alt = '';
    img.loading = 'lazy';
    box.appendChild(img);
    box.classList.add('nz-dl-card__img--loaded');
  }

  // ── 렌더 ──
  function buildWrap(items) {
    var wrap = document.createElement('div');
    wrap.className = 'nz-dl-wrap';
    if (!items.length) {
      wrap.innerHTML = '<div class="nz-dl-empty">'
        + '<img src="' + DL_LEMON + '" alt="">'
        + '<p>첫 번째 노트를 열심히 쓰고 있어요.<br>조금만 기다려 주세요!</p>'
        + '<a class="nz-dl-empty__btn" href="/">리뷰 구경하기</a>'
        + '</div>';
      return wrap;
    }
    wrap.innerHTML = items.map(function (it) {
      var isNew = it.ts && (Date.now() - it.ts) / 86400000 <= 4; // 리뷰와 동일: 4일 이내 NEW
      return '<a class="nz-dl-card" href="' + esc(it.href) + '">'
        + (isNew ? '<span class="nz-new-badge nz-dl-new">NEW</span>' : '')
        + '<div class="nz-dl-card__img"><img class="nz-dl-card__ph" src="' + DL_LEMON + '" alt=""></div>'
        + '<div class="nz-dl-card__body">'
        + '<div class="nz-dl-card__badges">' + it.cats.map(function (c) {
            return '<span class="nz-dl-badge">' + esc(c) + '</span>';
          }).join('') + '</div>'
        + '<div class="nz-dl-card__title">' + esc(it.title) + '</div>'
        + (it.date ? '<div class="nz-dl-card__date">' + esc(it.date) + '</div>' : '')
        + '</div></a>';
    }).join('');
    return wrap;
  }

  function render() {
    if (!isDlPage()) return;
    if (document.querySelector('.nz-dl-wrap')) return;
    var items = parseNotes();
    if (items === null) return;
    var article = document.querySelector('article.notion-root');
    if (!article) return;
    if (items[0]) nzNoteSeen(items[0].ts);
    var wrap = buildWrap(items);
    article.insertBefore(wrap, article.firstChild);
    wrap.querySelectorAll('.nz-dl-card').forEach(function (card) {
      fillCover(card, card.getAttribute('href'));
    });
  }

  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isDlPage()) return;
    if (document.querySelector('.notion-collection-table tbody tr') || attempt >= 25) {
      render();
    } else if (attempt < 40) {
      setTimeout(function () { tryRender(attempt + 1); }, 200);
    }
  }

  // 게이트 뒤 1회 + SPA 이동 뒤 재적용 (A-2 4단계; body 감시·0.3초 URL 폴링 제거. 예전 즉시 실행은 노트 목록 #418 확정 범인)
  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();

// ── 리뷰 예정 목록 v2 (nz-tr): 상태 그룹 재조립 + 기대돼요 ────
// 노션 표(제목·제작사·상태·사진·생성일시)를 읽어 시안 3a 레이아웃으로 재조립.
// 기대돼요는 기존 ReviewRequests 테이블(nazo_slug/session_id)을 그대로 이어받는다.
(function () {
  'use strict';

  var SUPABASE_URL = 'https://llwdqogseeddnffradej.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_8cOoT2cGQ0x7Is57k-VT5A_fqgVKr6f';

  function isTrPage() {
    return location.pathname.replace(/\/$/, '') === '/to-review';
  }

  // ── 세션 ID (좋아요 모듈과 공유) ──
  function readCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function getSessionId() {
    var id = null;
    try { id = localStorage.getItem('nz_session_id'); } catch (e) {}
    if (!id) id = readCookie('nz_session_id');
    if (!id) id = 'nz_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);
    try { localStorage.setItem('nz_session_id', id); } catch (e) {}
    try {
      document.cookie = 'nz_session_id=' + encodeURIComponent(id) +
        '; max-age=' + (60 * 60 * 24 * 400) + '; path=/; SameSite=Lax; Secure';
    } catch (e) {}
    return id;
  }

  function supaReq(method, endpoint, body) {
    var opts = {
      method: method,
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json'
      }
    };
    if (body) opts.body = JSON.stringify(body);
    return fetch(SUPABASE_URL + '/rest/v1/' + endpoint, opts);
  }

  // ── 상태 정의 (표시 순서 = 리뷰 임박 순, 표기 = 노션 값 그대로) ──
  var STATUS = [
    { key: '리뷰 작성 중', comment: '며칠 내 리뷰 업로드 예정이에요', shortLabel: '작성 중', fallback: '#B08900', featured: true },
    { key: '플레이 완료', comment: '플레이 완료 되어 리뷰 대기 중인 작품이에요', shortLabel: '플레이', fallback: '#A0705C' },
    { key: '플레이중', comment: '지금 플레이하고 있는 나조예요', shortLabel: '플레이중', fallback: '#C0883A' },
    { key: '보유중', comment: '나조 책장에 보관 중인 나조예요', shortLabel: '보유', fallback: '#7AA85C' },
    { key: '구입 완료', comment: '배송 중인 나조예요', shortLabel: '구매', fallback: '#5A78A0' },
    { key: '해보고 싶다', comment: '언젠가 꼭 해보고 싶은 나조예요', shortLabel: '위시', fallback: '#A79E8A' }
  ];
  // 상태별 표시색 — 기존 노션 지정색(핑크·퍼플·그린·블루·레드)의 다락방 딥톤 고정값
  var TR_STATUS_COLOR = {
    '리뷰 작성 중': '#B0616E', '플레이 완료': '#8171A8', '플레이중': '#C0883A', '보유중': '#6E9E52',
    '구입 완료': '#5F8CA3', '해보고 싶다': '#B25E5E'
  };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── 데이터 로드 (노션 표 파싱 대신 동기화 JSON 사용) ──
  var trDataCache = null;
  function fetchData() {
    if (trDataCache) return Promise.resolve(trDataCache);
    return fetch(NZ_ASSET_BASE + 'data/to-review.json')
      .then(function (res) {
        if (!res.ok) throw new Error('to-review.json HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        var items = (json.items || []).map(function (it, i) {
          return {
            title: it.name || '',
            brand: (it.maker || '').split(', ').join(' · '),
            status: it.status || '',
            img: it.image ? NZ_ASSET_BASE + it.image : '',
            created: i, // JSON은 생성일 오름차순 정렬이라 인덱스가 곧 들어온 순서
            slug: it.slug || it.id || null,
            added: nzYmdTs(it.added) // 봇이 아직 날짜를 안 적었으면 0 → NEW 없음
          };
        });
        trDataCache = { items: items, statusColor: TR_STATUS_COLOR };
        return trDataCache;
      });
  }

  // ── 렌더 ──
  var LEMON_SRC = NZ_ASSET_BASE + 'assets/lemon.png';

  function makeExpectBtnHtml(slug) {
    return '<button type="button" class="nz-tr-expect" data-slug="' + esc(slug || '') + '" aria-label="기대돼요">'
      + '<img src="' + LEMON_SRC + '" alt="">기대돼요 <span class="nz-tr-expect__count nz-tr-expect__count--loading"></span>'
      + '</button>';
  }

  // 추가된 지 4일 이내인가 (메뉴 N·다른 NEW와 같은 기준). 카드 NEW와 묶음 제목 N이 같이 씀
  // '해보고 싶다'는 제외: 메뉴 N(scripts/fetch-to-review.js의 NEW_STATUSES)이 안 켜지는데 목록에만 NEW가 붙으면 안 되므로
  function isNewItem(item) {
    return item.status !== '해보고 싶다' && !!item.added && (Date.now() - item.added) / 86400000 <= 4;
  }

  function rowHtml(item) {
    var isNew = isNewItem(item);
    var newCls = isNew ? ' nz-tr-thumb--new' : '';
    var newBadge = isNew ? '<span class="nz-new-badge nz-tr-new">NEW</span>' : '';
    var thumb = item.img
      ? '<div class="nz-tr-thumb' + newCls + '"><img src="' + esc(item.img) + '" alt="" loading="lazy">' + newBadge + '</div>'
      : '<div class="nz-tr-thumb nz-tr-thumb--empty' + newCls + '"><img src="' + LEMON_SRC + '" alt="">' + newBadge + '</div>';
    return '<div class="nz-tr-row">'
      + thumb
      + '<div class="nz-tr-row__body"><div class="nz-tr-row__title">' + esc(item.title) + '</div>'
      + (item.brand ? '<div class="nz-tr-row__brand">' + esc(item.brand) + '</div>' : '')
      + '</div>'
      + (item.slug ? makeExpectBtnHtml(item.slug) : '')
      + '</div>';
  }

  function buildWrap(parsed) {
    var groups = STATUS.map(function (st) {
      var arr = parsed.items.filter(function (it) { return it.status === st.key; });
      arr.sort(function (a, b) { return a.created - b.created; }); // 들어온 순서 (오래된 것부터)
      return { st: st, items: arr, color: parsed.statusColor[st.key] || st.fallback };
    });

    var wrap = document.createElement('div');
    wrap.className = 'nz-tr-wrap';

    var html = ''
      + '<p class="nz-tr-lead">다음 순서를 기다리는 나조들이에요. 궁금한 작품에 기대돼요를 눌러주시면 플레이 우선 순위가 올라갑니다.</p>'
      + '<p class="nz-tr-sortnote">모든 목록은 들어온 순서(오래된 것부터)로 정렬돼요</p>';

    // 파이프라인 칩 바 (여정 순 = 표시 역순) + 리뷰!
    var chipHtml = '';
    for (var i = groups.length - 1; i >= 0; i--) {
      var g = groups[i];
      if (!g.items.length) continue;
      chipHtml += '<button type="button" class="nz-tr-chip" data-status="' + esc(g.st.key) + '">'
        + '<span class="nz-tr-chip__dot" style="background:' + g.color + '"></span>'
        + '<span class="nz-tr-chip__label">' + esc(g.st.key) + '</span>'
        + '<span class="nz-tr-chip__n">' + g.items.length + '</span></button>'
        + '<span class="nz-tr-chip-arrow">→</span>';
    }
    chipHtml += '<span class="nz-tr-chip nz-tr-chip--goal"><img src="' + LEMON_SRC + '" alt="">리뷰!</span>';
    html += '<div class="nz-tr-chipbar"><div class="nz-tr-chipbar__inner">' + chipHtml + '</div></div>'
      + '<div class="nz-tr-rule"></div>';

    // 상태 그룹
    var any = false;
    groups.forEach(function (g) {
      if (!g.items.length) return;
      any = true;
      var total = g.items.length;
      var rowsHtml = g.items.map(rowHtml).join('');
      var moreHtml = '';
      if (total > 3) {
        var pcExtra = total - 5;
        var moExtra = total - 3;
        moreHtml = '<button type="button" class="nz-tr-more' + (pcExtra <= 0 ? ' nz-tr-more--mo-only' : '') + '">'
          + (pcExtra > 0 ? '<span class="nz-tr-more__pc">' + esc(g.st.key) + ' ' + pcExtra + '개 더 보기 ▾</span>' : '')
          + '<span class="nz-tr-more__mo">' + esc(g.st.key) + ' ' + moExtra + '개 더 보기 ▾</span>'
          + '<span class="nz-tr-more__close">접기 ▴</span>'
          + '</button>';
      }
      html += '<section class="nz-tr-group" data-status="' + esc(g.st.key) + '">'
        + '<div class="nz-tr-ghead">'
        + '<span class="nz-tr-ghead__dot" style="background:' + g.color + '"></span>'
        + '<span class="nz-tr-ghead__name">' + esc(g.st.key) + '</span>'
        + '<span class="nz-tr-ghead__n">' + total + '</span>'
        // 새 작품은 묶음 맨 끝("더 보기" 안)에 있어 접힌 상태로는 안 보이므로 제목에서 알려 준다
        + (g.items.some(isNewItem) ? '<span class="nz-tr-ghead__new" title="새로 추가된 작품이 있어요">N</span>' : '')
        + '<span class="nz-tr-ghead__comment">' + esc(g.st.comment) + '</span>'
        + '</div>'
        + '<div class="nz-tr-card collapsed' + (g.st.featured ? ' nz-tr-card--featured' : '') + '">'
        + rowsHtml + moreHtml
        + '</div></section>';
    });

    if (!any) {
      html += '<div class="nz-tr-empty"><img src="' + LEMON_SRC + '" alt="">'
        + '<p>지금은 기다리는 나조가 없어요</p></div>';
    }

    // 최근 리뷰 박스
    html += '<div class="nz-tr-recent"><div class="nz-tr-recent__title">최근 리뷰로 올라간 나조들</div>'
      + '<div class="nz-tr-recent__chips"></div></div>';

    wrap.innerHTML = html;
    return wrap;
  }

  // ── 최근 리뷰 3건 (nazo_data) ──
  function fillRecent(wrap) {
    if (typeof loadNazoData !== 'function') return;
    loadNazoData(function () {
      var box = wrap.querySelector('.nz-tr-recent__chips');
      if (!box || box.children.length) return;
      var entries = [];
      try {
        Object.keys(SORT_DATA).forEach(function (t) {
          var d = SORT_DATA[t];
          if (d && d.num && d.url) entries.push({ title: t, num: d.num, url: d.url });
        });
      } catch (e) { return; }
      entries.sort(function (a, b) { return b.num - a.num; });
      var html = entries.slice(0, 3).map(function (e) {
        return '<a class="nz-tr-recent__chip" href="' + esc(e.url) + '">'
          + '<img src="' + LEMON_SRC + '" alt="">' + esc(e.title) + '</a>';
      }).join('');
      html += '<a class="nz-tr-recent__chip nz-tr-recent__chip--all" href="/">리뷰 전체 보기 →</a>';
      box.innerHTML = html;
    });
  }

  // ── 기대돼요 데이터 ──
  function loadExpects(wrap) {
    var btns = wrap.querySelectorAll('.nz-tr-expect[data-slug]');
    var slugs = [];
    btns.forEach(function (b) { if (b.dataset.slug) slugs.push(b.dataset.slug); });
    if (!slugs.length) return;
    var sessionId = getSessionId();
    // 작품별 개수 + 내가 누른 작품 (서버 함수, supabase/likes-rpc.sql — 다른 방문자의 session_id는 받지 않음)
    supaReq('POST', 'rpc/nz_expect_status', { p_slugs: slugs, p_sid: sessionId })
      .then(function (res) { return res.json(); })
      .then(function (s) {
        var counts = (s && s.counts) || {}, mine = {};
        ((s && s.mine) || []).forEach(function (sl) { mine[sl] = true; });
        btns.forEach(function (b) {
          applyExpect(b, !!mine[b.dataset.slug], counts[b.dataset.slug] || 0);
        });
      })
      .catch(function () {
        btns.forEach(function (b) { applyExpect(b, false, 0); });
      });
  }

  function applyExpect(btn, on, count) {
    btn.classList.toggle('on', on);
    btn.dataset.count = count;
    var c = btn.querySelector('.nz-tr-expect__count');
    if (c) {
      c.classList.remove('nz-tr-expect__count--loading');
      c.textContent = count;
    }
  }

  var expectBusy = {};
  function onExpectClick(btn) {
    var slug = btn.dataset.slug;
    if (!slug || expectBusy[slug]) return;
    expectBusy[slug] = true;
    var wasOn = btn.classList.contains('on');
    var count = parseInt(btn.dataset.count || '0', 10) || 0;
    var next = wasOn ? Math.max(0, count - 1) : count + 1;
    applyExpect(btn, !wasOn, next); // 낙관적 업데이트
    if (!wasOn) {
      btn.classList.remove('pop');
      void btn.offsetWidth;
      btn.classList.add('pop');
    }
    var sessionId = getSessionId();
    var req = supaReq('POST', 'rpc/nz_expect_set', { p_slug: slug, p_sid: sessionId, p_on: !wasOn });
    req.then(function (res) {
      if (!res.ok) applyExpect(btn, wasOn, count); // 롤백
    }).catch(function () {
      applyExpect(btn, wasOn, count);
    }).then(function () {
      expectBusy[slug] = false;
    });
  }

  // ── 상호작용 (위임) ──
  function bindEvents(wrap) {
    wrap.addEventListener('click', function (e) {
      var expect = e.target.closest('.nz-tr-expect');
      if (expect) { onExpectClick(expect); return; }
      var more = e.target.closest('.nz-tr-more');
      if (more) {
        var card = more.closest('.nz-tr-card');
        card.classList.toggle('collapsed');
        card.classList.toggle('expanded');
        return;
      }
      var chip = e.target.closest('.nz-tr-chip[data-status]');
      if (chip) {
        var target = wrap.querySelector('.nz-tr-group[data-status="' + chip.dataset.status + '"]');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    // 스크롤 스파이: 현재 섹션 칩 하이라이트
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        if (!document.body.contains(wrap)) return;
        var groups = wrap.querySelectorAll('.nz-tr-group');
        var current = null;
        groups.forEach(function (g) {
          if (g.getBoundingClientRect().top <= 120) current = g.dataset.status;
        });
        wrap.querySelectorAll('.nz-tr-chip[data-status]').forEach(function (c) {
          c.classList.toggle('active', c.dataset.status === current);
        });
      });
    }, { passive: true });
  }

  // ── 조립 ──
  function render() {
    if (!isTrPage()) return;
    if (document.querySelector('.nz-tr-wrap')) return;
    fetchData().then(function (parsed) {
      if (!isTrPage()) return;
      if (document.querySelector('.nz-tr-wrap')) return;
      var article = document.querySelector('article.notion-root');
      if (!article) return;
      var wrap = buildWrap(parsed);
      article.insertBefore(wrap, article.firstChild);
      bindEvents(wrap);
      loadExpects(wrap);
      fillRecent(wrap);
    }).catch(function (e) {
      if (window.console && console.warn) console.warn('[nz-tr] 데이터 로드 실패', e);
    });
  }

  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isTrPage()) return;
    if (document.querySelector('article.notion-root')) {
      render();
    } else if (attempt < 40) {
      setTimeout(function () { tryRender(attempt + 1); }, 200);
    }
  }

  // 게이트 뒤 1회 + SPA 이동 뒤 재적용 (A-2 4단계; body 감시·0.3초 URL 폴링 제거)
  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();


/* ============================================================
 *  what-is-nazo 페이지 전용 리디자인 (Task 2)
 *  팔레트: Cream + Ink Blue  |  아이콘: Lucide 인라인 SVG
 * ============================================================ */
(function () {
  'use strict';

  function isWhatIsNazoPage() {
    return location.pathname.indexOf('/what-is-nazo') !== -1;
  }

  // (전용 가림막은 제거: 메인 로더가 장식 완료(.nz-wn-ending)까지 가리고 4.5초 페일세이프도 갖고 있음)

  // ── Lucide 인라인 SVG (필요한 8개만) ──
  var LUCIDE = {
    'message-circle-question': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>',
    'git-compare-arrows': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="6" r="3"/><path d="M12 6h5a2 2 0 0 1 2 2v7"/><path d="m15 9-3-3 3-3"/><circle cx="19" cy="18" r="3"/><path d="M12 18H7a2 2 0 0 1-2-2V9"/><path d="m9 15 3 3-3 3"/></svg>',
    'square-scissors': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m19.5 8.5-8 8"/><circle cx="8" cy="16" r="2"/><path d="m8.5 9.5 7 7"/></svg>',
    'crown': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/></svg>',
    'recycle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5"/><path d="M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.784 1.784 0 0 0 0-1.775l-1.226-2.12"/><path d="m14 16-3 3 3 3"/><path d="M8.293 13.596 7.196 9.5 3.1 10.598"/><path d="m9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843"/><path d="m13.378 9.633 4.096 1.098 1.097-4.096"/></svg>',
    'book-open-check': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V7"/><path d="m16 12 2 2 4-4"/><path d="M22 6V4a1 1 0 0 0-1-1h-5a4 4 0 0 0-4 4 4 4 0 0 0-4-4H3a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h6a3 3 0 0 1 3 3 3 3 0 0 1 3-3h6a1 1 0 0 0 1-1v-1.3"/></svg>',
    'package-plus': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16h6"/><path d="M19 13v6"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="M16.5 9.4 7.55 4.24"/><path d="M3.29 7 12 12l8.71-5"/><path d="M12 22V12"/></svg>',
    'list-checks': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></svg>',
    'link': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    'tablet': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>'
  };

  // 이모지 → 타입/아이콘 매핑 (variation selector FE0F 처리)
  var EMOJI_MAP = [
    { emoji: '💬',  type: 'info1', icon: null },
    { emoji: '🔀',  type: 'info2', icon: null },
    { emoji: '✂️', type: 'term1', icon: 'lemon' },
    { emoji: '✂',  type: 'term1', icon: 'lemon' },
    { emoji: '👑',  type: 'term2', icon: 'lemon' },
    { emoji: '♻️', type: 'term3', icon: 'lemon' },
    { emoji: '♻',  type: 'term3', icon: 'lemon' },
    { emoji: '🗺️', type: 'guide', icon: null },
    { emoji: '🗺',  type: 'guide', icon: null },
    { emoji: '📊',  type: 'sub',   icon: null },
    { emoji: '🏷️', type: 'tags',  icon: null },
    { emoji: '🏷',  type: 'tags',  icon: null }
  ];

  function matchEmoji(text) {
    if (!text) return null;
    for (var i = 0; i < EMOJI_MAP.length; i++) {
      if (text.indexOf(EMOJI_MAP[i].emoji) !== -1) return EMOJI_MAP[i];
    }
    return null;
  }

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // "제목 : 설명" 또는 "제목: 설명" 형식의 p를 b.title + span.desc로 변환
  function splitTitleDesc(p) {
    var bold = p.querySelector('strong, b');
    if (!bold) return null;
    var title = bold.textContent.trim();
    if (!title) return null;
    var fullText = p.textContent;
    var idx = fullText.indexOf(title);
    if (idx === -1) return null;
    var rest = fullText.slice(idx + title.length);
    var desc = rest.replace(/^\s*[::]\s*/, '').trim();
    return { title: title, desc: desc };
  }

  // ── 🏷️ "추가 정보" 콜아웃 파서 ──
  function tagsLucide(name) {
    if (!LUCIDE[name]) return '';
    return LUCIDE[name].replace(/^<svg /, '<svg class="ico" ');
  }
  function replaceContentEmojis(html) {
    // 시안 2a: 태그 박스 안 이모지는 표기하지 않음
    return html
      .replace(/📲\uFE0F?\s*/g, '')
      .replace(/📱\uFE0F?\s*/g, '')
      .replace(/♻\uFE0F?\s*/g, '');
  }
  function tagChipClass(label) {
    if (label.indexOf('LINE') !== -1) return 'nz-wn-tag--line';
    if (label.indexOf('WEB') !== -1) return 'nz-wn-tag--web';
    if (label.indexOf('패드') !== -1) return 'nz-wn-tag--pad';
    if (label.indexOf('재활용') !== -1) return 'nz-wn-tag--recycle';
    return '';
  }
  function replaceContentCodes(html) {
    // 노션 인라인 코드 <code>X</code> → 파스텔 태그 칩 (시안 2a 색)
    return html.replace(/<code[^>]*>([\s\S]*?)<\/code>/g, function (_, label) {
      return '<span class="nz-wn-tag ' + tagChipClass(label) + '">' + label + '</span>';
    });
  }
  function isTagsHeader(p) {
    var text = p.textContent || '';
    var hasEmoji = /📲|📱|♻/.test(text);
    var hasStrong = !!p.querySelector('strong, b');
    return hasEmoji && hasStrong;
  }
  function decorateTagsCallout(callout) {
    var content = callout.querySelector('.notion-callout__content');
    if (!content) return;
    var ps = Array.prototype.slice.call(content.querySelectorAll('p.notion-text'));
    if (ps.length === 0) return;

    // 이모지+볼드 헤더 기준으로 그룹핑: 헤더 → 이어지는 본문들
    var groups = [];
    var current = null;
    ps.forEach(function (p) {
      if (isTagsHeader(p)) {
        if (current) groups.push(current);
        current = { header: p, bodies: [] };
      } else if (current) {
        current.bodies.push(p);
      }
    });
    if (current) groups.push(current);
    if (groups.length === 0) return;

    // DOM 재조립
    var anchor = groups[0].header;
    groups.forEach(function (g) {
      var item = document.createElement('div');
      item.className = 'nz-wn-info-item';

      var head = document.createElement('div');
      head.className = 'nz-wn-info-item__head';
      head.innerHTML = replaceContentEmojis(g.header.innerHTML);
      item.appendChild(head);

      g.bodies.forEach(function (b) {
        var body = document.createElement('div');
        body.className = 'nz-wn-info-item__body';
        body.innerHTML = replaceContentCodes(b.innerHTML);
        item.appendChild(body);
      });

      anchor.parentNode.insertBefore(item, anchor);
    });
    // 원본 p 제거
    groups.forEach(function (g) {
      g.header.remove();
      g.bodies.forEach(function (b) { b.remove(); });
    });
  }

  function decorateCallout(callout) {
    if (callout.dataset.nzWnDone) return;
    var iconBox = callout.querySelector('.notion-callout__icon');
    if (!iconBox) return;
    var iconText = iconBox.textContent.trim();
    var m = matchEmoji(iconText);
    if (!m) return;

    callout.classList.add('nz-wn-callout', 'nz-wn-' + m.type);
    callout.dataset.nzWnDone = '1';

    // 노션 이모지 아이콘 교체: 매력 불릿 = 레몬 이미지 (시안 2a)
    if (m.icon === 'lemon') {
      iconBox.textContent = '';
      iconBox.innerHTML = '<img class="nz-wn-bullet-lemon" src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="">';
    } else if (m.icon && LUCIDE[m.icon]) {
      iconBox.textContent = '';
      iconBox.innerHTML = LUCIDE[m.icon];
    }

    // 용어 카드 본문 파싱
    if (m.type.indexOf('term') === 0) {
      var content = callout.querySelector('.notion-callout__content');
      if (content) {
        var p = content.querySelector('p.notion-text');
        if (p) {
          var parsed = splitTitleDesc(p);
          if (parsed) {
            p.classList.add('nz-wn-term__row');
            p.innerHTML =
              '<b class="nz-wn-term__title">' + escHtml(parsed.title) + '</b>' +
              '<span class="nz-wn-term__desc">' + escHtml(parsed.desc) + '</span>';
          }
        }
      }
    }

    // sub-callout metric 파싱
    if (m.type === 'sub') {
      var subContent = callout.querySelector('.notion-callout__content');
      if (subContent) {
        var ps = subContent.querySelectorAll('p.notion-text');
        ps.forEach(function (p) {
          var hasMotif = p.textContent.indexOf('달의 나조') !== -1;
          var parsed = splitTitleDesc(p);
          if (parsed) {
            // '대체로 달의 나조가...' 꼬리 문장은 알약 줄로 대체하므로 설명에서 제거 (시안 2a)
            var desc = hasMotif ? parsed.desc.replace(/대체로[\s\S]*$/, '').trim() : parsed.desc;
            p.classList.add('nz-wn-metric');
            p.innerHTML =
              '<b>' + escHtml(parsed.title) + '</b>' +
              '<span>' + escHtml(desc) + '</span>';
          }
          if (hasMotif && !subContent.querySelector('.nz-wn-motif-row')) {
            var row = document.createElement('p');
            row.className = 'notion-text nz-wn-motif-row';
            row.innerHTML =
              '<span class="nz-wn-motif"><span class="nz-wn-opill" style="background:#8171A8">月の謎</span><span class="nz-wn-motif__cap">고난이도 퍼즐</span></span>' +
              '<span class="nz-wn-motif"><span class="nz-wn-opill" style="background:#B0616E">花の謎</span><span class="nz-wn-motif__cap">기믹 위주</span></span>' +
              '<span class="nz-wn-motif"><span class="nz-wn-opill" style="background:#5F8CA3">雪の謎</span><span class="nz-wn-motif__cap">스토리 나조</span></span>';
            p.parentNode.insertBefore(row, p.nextSibling);
          }
        });
      }
    }

    // 🏷️ 추가 정보 콜아웃 파싱
    if (m.type === 'tags') {
      decorateTagsCallout(callout);
    }
  }

  function markSubtitle(article) {
    var children = article.children;
    for (var i = 0; i < children.length; i++) {
      var el = children[i];
      if (el.tagName === 'P' && (el.innerText || '').trim()) {
        el.classList.add('nz-wn-subtitle');
        return;
      }
    }
  }

  function injectEnding(article) {
    if (article.querySelector('.nz-wn-ending')) return;

    var ending = document.createElement('div');
    ending.className = 'nz-wn-ending';

    // '어떤 작품부터'가 나오는 문단부터 문서 끝까지를 맺음 박스로 이동 (시안 2a)
    // (해당 문단은 '둘러보는 법' 콜아웃 안에 있으므로 article 전체를 문서 순서로 검색)
    var allPs = Array.prototype.slice.call(article.querySelectorAll('p.notion-text'));
    var startIdx = -1;
    for (var i = 0; i < allPs.length; i++) {
      if (allPs[i].textContent.indexOf('어떤 작품부터') !== -1) { startIdx = i; break; }
    }
    if (startIdx !== -1) {
      for (var j = startIdx; j < allPs.length; j++) {
        if (!(allPs[j].innerText || '').trim()) continue;
        if (allPs[j].closest('.nz-wn-ending')) continue;
        var lead = document.createElement('p');
        lead.className = 'nz-wn-ending__lead';
        lead.innerHTML = allPs[j].innerHTML;
        ending.appendChild(lead);
        allPs[j].remove();
      }
    } else {
      var fallback = document.createElement('p');
      fallback.className = 'nz-wn-ending__lead';
      fallback.textContent = '그럼 즐거운 나조토키 여행 되시길 바랍니다!';
      ending.appendChild(fallback);
    }

    var cta = document.createElement('a');
    cta.className = 'nz-wn-go';
    cta.href = '/';
    cta.textContent = '리뷰 구경하러 가기 →';
    ending.appendChild(cta);
    article.appendChild(ending);
  }

  function decorateAll() {
    if (!isWhatIsNazoPage()) return;
    var article = document.querySelector('article.notion-root');
    if (!article) return;

    // 노션 빈 문단은 공백만 차지하므로 숨김 표시
    article.querySelectorAll('p.notion-text').forEach(function (el) {
      if (!el.textContent.trim() && !el.querySelector('img')) el.classList.add('nz-wn-blank');
    });

    markSubtitle(article);

    var callouts = article.querySelectorAll('.notion-callout');
    for (var i = 0; i < callouts.length; i++) {
      decorateCallout(callouts[i]);
    }

    injectEnding(article);
  }

  function tryDecorate(attempt) {
    attempt = attempt || 0;
    if (!isWhatIsNazoPage()) return;
    if (document.querySelector('article.notion-root .notion-callout')) {
      decorateAll();
    } else if (attempt < 30) {
      setTimeout(function () { tryDecorate(attempt + 1); }, 200);
    }
  }

  // 우리가 장식한 DOM을 React가 리렌더링으로 덮어쓰는 경우 대비해 재적용
  var wnReapplyObserver = null;
  function startReapplyGuard() {
    if (wnReapplyObserver) return;
    var article = document.querySelector('article.notion-root');
    if (!article) return;
    wnReapplyObserver = new MutationObserver(function () {
      if (!isWhatIsNazoPage()) return;
      // 장식 안 된 콜아웃이 다시 생기거나 ending이 사라지면 재실행
      var pending = article.querySelectorAll('.notion-callout:not(.nz-wn-callout)');
      var endingGone = !article.querySelector('.nz-wn-ending');
      if (pending.length > 0 || endingGone) {
        // 콜아웃들에 nzWnDone 플래그 리셋
        Array.prototype.forEach.call(article.querySelectorAll('.notion-callout'), function (c) {
          if (!c.classList.contains('nz-wn-callout')) delete c.dataset.nzWnDone;
        });
        tryDecorate();
      }
    });
    wnReapplyObserver.observe(article, { childList: true, subtree: false });
  }

  // SPA 이동 대응: 공용 훅(nz:navigate)이 새 내용이 들어온 뒤 알려준다 (A-2 5단계; 자체 History 훅 제거)
  document.addEventListener('nz:navigate', function () {
    if (wnReapplyObserver) { wnReapplyObserver.disconnect(); wnReapplyObserver = null; }
    if (isWhatIsNazoPage()) tryDecorate();
  });

  // 최초 진입: 하이드레이션 게이트 뒤 장식 (A-2 4단계; 예전 고정 1.2초 대기 대체)
  nzWhenHydrated(function () { if (isWhatIsNazoPage()) tryDecorate(); });
  // decorateAll 종료 후 재적용 감시 켜기
  var _origDecorate = decorateAll;
  decorateAll = function () {
    _origDecorate();
    startReapplyGuard();
  };
})();


/* ============================================================
 *  다락방 노트 상세 (5단계)
 *  스펙: 핸드오프 §6 + 리스트형(N선) 변형 — 입문작 5선.dc.html
 *  스킨 규칙: 카테고리에 '나조 추천' 포함 → 리스트형(.nz-dn-list)
 * ============================================================ */
(function () {
  'use strict';

  var PROP_DATE = 'property-4b763f5c';
  var PROP_CATEGORY = 'property-59627443';

  function isNotePage() {
    return /^\/darakbang-note\/.+/.test(location.pathname);
  }

  // 속성 셀에서 개별 값들(멀티 셀렉트 알약) 추출
  function leafTexts(root) {
    if (!root) return [];
    var out = [];
    root.querySelectorAll('*').forEach(function (el) {
      if (!el.children.length) {
        var txt = el.textContent.trim();
        if (txt) out.push(txt);
      }
    });
    if (!out.length && root.textContent.trim()) out.push(root.textContent.trim());
    // 중복 제거 (라벨 '카테고리' 텍스트 등 소음 제거는 값 사용처에서)
    return out.filter(function (v, i) { return out.indexOf(v) === i; });
  }

  function readNoteProps() {
    var catCell = document.querySelector('.notion-page__properties .' + PROP_CATEGORY);
    var dateCell = document.querySelector('.notion-page__properties .' + PROP_DATE);
    var cats = leafTexts(catCell).filter(function (v) { return v !== '카테고리'; });
    var dateText = '';
    if (dateCell) {
      // 날짜 변환(convertDates)이 먼저 지나가 한글이 됐어도 읽히도록 공용 파서 우선 (data-nz-iso → 텍스트)
      var parsed = nzParseDateEl(dateCell) || new Date(dateCell.textContent.trim().replace(/^[^A-Z가-힣0-9]*/, ''));
      // 셀 텍스트에 라벨이 섞여도 날짜 부분만 파싱 시도
      if (isNaN(parsed.getTime())) {
        var m = dateCell.textContent.match(/[A-Z][a-z]+ \d{1,2}, \d{4}/);
        if (m) parsed = new Date(m[0]);
      }
      if (!isNaN(parsed.getTime())) {
        dateText = parsed.getFullYear() + '.' + ('0' + (parsed.getMonth() + 1)).slice(-2)
          + '.' + ('0' + parsed.getDate()).slice(-2);
      }
    }
    return { categories: cats, date: dateText };
  }

  function isRecommendNote(cats) {
    return cats.some(function (c) { return c.indexOf('나조 추천') !== -1; });
  }

  // ── 머리글: 뱃지 + 날짜 (제목 위에 삽입) ──
  function buildHead(props) {
    if (document.querySelector('.nz-dn-head')) return;
    var headerContent = document.querySelector('.notion-header__content');
    if (!headerContent) return;
    var row = document.createElement('div');
    row.className = 'nz-dn-head';
    props.categories.slice(0, 2).forEach(function (c) {
      var b = document.createElement('span');
      b.className = 'nz-dn-badge';
      b.textContent = c;
      row.appendChild(b);
    });
    if (props.date) {
      var d = document.createElement('span');
      d.className = 'nz-dn-date';
      d.textContent = props.date;
      row.appendChild(d);
    }
    // 우측 끝: [레몬 + 노트 목록으로] 알약 버튼 (노트목록버튼_핸드오프)
    var listBtn = document.createElement('a');
    listBtn.className = 'nz-dn-listbtn';
    listBtn.href = '/darakbang-note';
    listBtn.innerHTML = '<img src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="">노트 목록으로';
    row.appendChild(listBtn);
    headerContent.insertBefore(row, headerContent.firstChild);
  }

  // ── 본문 장식 ──
  function decorateArticle(article, listSkin) {
    if (listSkin) article.classList.add('nz-dn-list');
    article.classList.add('nz-dn-article');

    // 빈 문단 숨김
    article.querySelectorAll('p.notion-text').forEach(function (el) {
      if (!el.textContent.trim() && !el.querySelector('img')) el.classList.add('nz-dn-blank');
    });

    // 리드문: 첫 콜아웃 전의 첫 실문단 → 오뮤 리드 + 실선. 그 주변 구분선은 숨김
    var lead = null;
    var kids = Array.prototype.slice.call(article.children);
    var firstCalloutIdx = kids.findIndex(function (el) { return el.classList.contains('notion-callout'); });
    for (var i = 0; i < kids.length; i++) {
      if (firstCalloutIdx !== -1 && i >= firstCalloutIdx) break;
      var el = kids[i];
      if (!lead && el.tagName === 'P' && el.textContent.trim()) {
        lead = el;
        el.classList.add('nz-dn-lead');
      }
      if (el.classList.contains('notion-divider') && !lead) el.classList.add('nz-dn-hide');
      if (el.classList.contains('notion-divider') && lead) {
        el.classList.add('nz-dn-hide'); // 리드 아래 구분선도 숨김 (실선은 리드의 border로)
        break;
      }
    }

    // 콜아웃 분류 (색 기반 규칙 + 제목 유무 보조):
    //   노랑 = 맺음 박스 · 제목 있는 콜아웃 = 작품 카드 · 그 외 = 번외 항목
    //   (하위 호환: 제목 없는 갈색도 맺음으로 취급)
    article.querySelectorAll(':scope > .notion-callout').forEach(function (callout) {
      var content = callout.querySelector('.notion-callout__content');
      if (!content) return;
      var heading = content.querySelector('h2, h3');
      var isYellow = /bg-yellow/.test(callout.className);
      var isBrown = /bg-brown/.test(callout.className);
      var isGray = /bg-gray/.test(callout.className);
      // 색 우선 규칙: 노랑=맺음 · 갈색=작품 카드 · 회색=번외 (제목 유무는 색 없을 때만 참고)
      if (isYellow) {
        callout.classList.add('nz-dn-close');
      } else if (isGray) {
        callout.classList.add('nz-dn-extra');
        decorateExtra(callout, content);
      } else if (isBrown && heading) {
        callout.classList.add('nz-dn-card');
        decorateCard(callout, content, heading);
      } else if (isBrown) {
        callout.classList.add('nz-dn-close'); // 갈색인데 제목 없음 = 구버전 맺음 호환
      } else if (heading) {
        callout.classList.add('nz-dn-card');
        decorateCard(callout, content, heading);
      } else {
        callout.classList.add('nz-dn-extra');
        decorateExtra(callout, content);
      }
    });

    // 인용 = 번외 항목 (CSS 처리) / 이후 구분선은 얇은 룰 (CSS 기본)
  }

  function decorateCard(callout, content, heading) {
    // 제목 "작품명 - 부제" → 부제를 흐린 서브 스팬으로
    // (innerHTML 기준 분리 — 노션에서 지정한 글자색 스팬을 보존해야 함)
    if (!heading.querySelector('.nz-dn-card__sub')) {
      var html = heading.innerHTML;
      var sep = html.match(/\s[-—–]\s(?![^<]*>)/); // 태그 내부가 아닌 구분자만
      if (sep) {
        heading.innerHTML = html.slice(0, sep.index) +
          ' <span class="nz-dn-card__sub">— ' + html.slice(sep.index + sep[0].length) + '</span>';
      }
    }

    var ps = Array.prototype.slice.call(content.querySelectorAll('p.notion-text'))
      .filter(function (p) { return p.textContent.trim(); });

    // 메타 줄: 제목 다음 첫 문단
    if (ps[0] && !ps[0].classList.contains('nz-dn-card__meta')) {
      ps[0].classList.add('nz-dn-card__meta');
    }

    // 링크 줄: '리뷰 전문 보기' 문단
    ps.forEach(function (p) {
      if (p.textContent.indexOf('리뷰 전문 보기') !== -1) p.classList.add('nz-dn-card__go');
    });

    // 사진: 본문 첫 문단 앞으로 이동해 우측 플로트
    var img = content.querySelector('.notion-image');
    if (img && !img.classList.contains('nz-dn-card__img')) {
      img.classList.add('nz-dn-card__img');
      var bodyStart = ps[1] || null; // 메타 다음 문단
      if (bodyStart) content.insertBefore(img, bodyStart);
    }
  }

  // 번외 항목: 썸네일 왼쪽 플로트 + 제작사·링크 줄을 제목 우측에 인라인 (시안)
  function decorateExtra(callout, content) {
    var img = content.querySelector('.notion-image');
    if (img && !img.classList.contains('nz-dn-extra__img')) {
      img.classList.add('nz-dn-extra__img');
      content.insertBefore(img, content.firstChild);
    }
    var heading = content.querySelector('h2, h3');
    if (heading && !heading.querySelector('.nz-dn-extra__meta')) {
      var ps = content.querySelectorAll('p.notion-text');
      for (var i = 0; i < ps.length; i++) {
        if (ps[i].textContent.indexOf('리뷰 전문 보기') !== -1) {
          var meta = document.createElement('span');
          meta.className = 'nz-dn-extra__meta';
          meta.innerHTML = ps[i].innerHTML;
          heading.appendChild(meta);
          ps[i].remove();
          break;
        }
      }
    }
  }

  // ── 돌아가기 링크 (노트 목록 + 메인) ──
  function injectBack(article) {
    if (article.querySelector('.nz-dn-back-wrap')) return;
    var old = article.querySelector('.nz-dn-back');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.className = 'nz-dn-back-wrap';
    wrap.innerHTML =
      '<a class="nz-dn-back" href="/darakbang-note">← 다락방 노트 목록으로</a>' +
      '<a class="nz-dn-back nz-dn-back--sub" href="/">← 메인으로 돌아가기</a>';
    article.appendChild(wrap);
  }

  function ensureOrder(article) {
    // 시안 순서: 맺음 → 잘 읽었어요 → 돌아가기 (좋아요 버튼이 늦게 붙어도 유지)
    var back = article.querySelector('.nz-dn-back-wrap');
    var like = article.querySelector('.nz-like-wrap');
    if (back && like && (back.compareDocumentPosition(like) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      article.appendChild(back);
    }
  }

  function renderAll() {
    if (!isNotePage()) return;
    var article = document.querySelector('article.notion-root');
    if (!article) return;
    var props = readNoteProps();
    buildHead(props);
    decorateArticle(article, isRecommendNote(props.categories));
    injectBack(article);
    ensureOrder(article);
    // 좋아요 버튼은 1~5초 지연 부착이라 뒤늦게라도 순서 보정
    [1500, 3500, 5500].forEach(function (ms) {
      setTimeout(function () {
        var a = document.querySelector('article.notion-root');
        if (a) ensureOrder(a);
      }, ms);
    });
  }

  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isNotePage()) return;
    if (document.querySelector('article.notion-root') && document.querySelector('.notion-header__content')) {
      renderAll();
    } else if (attempt < 40) {
      setTimeout(function () { tryRender(attempt + 1); }, 200);
    }
  }

  // 게이트 뒤 1회 + SPA 이동 뒤 재적용 (A-2 4단계; body 감시·0.3초 URL 폴링 제거. 예전 즉시 실행은 노트 상세 #418 확정 범인)
  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();

/* ============================================================
 *  nz-mfy — 미포유 구독 가이드 전용 장식 (slug: /darakbang-note/mfy-guide)
 *  nz-dn(공통 노트 장식)이 먼저 돈 뒤 그 위에 얹는다.
 *  시안: 미포유 구독 가이드 디자인/design_handoff_mifoyu_guide/README.md
 * ============================================================ */
(function () {
  'use strict';

  function isMfyPage() {
    return location.pathname.replace(/\/$/, '') === '/darakbang-note/mfy-guide';
  }

  var COURSE_COLORS = { '雪の謎': '#4d79b8', '花の謎': '#c25b8a', '月の謎': '#8a63b8' };

  // Lucide 아이콘 (stroke #b48a1e, stroke-width 2.75 — 시안 규칙)
  var LUCIDE_ATTR = 'fill="none" stroke="#b48a1e" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"';
  var ICON_CALENDAR = '<svg class="nz-mfy-lucide" ' + LUCIDE_ATTR + '><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/></svg>';
  var ICON_CLIPBOARD = '<svg class="nz-mfy-lucide" ' + LUCIDE_ATTR + '><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></svg>';
  var ICON_PACKAGE = '<svg class="nz-mfy-lucide" ' + LUCIDE_ATTR + '><path d="M16 16h6"/><path d="M19 13v6"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/></svg>';

  // ── 1) 정보 콜아웃 3종: 갈색 → nz-dn 맺음 분류 해제 + 아이콘 타이틀 ──
  function decorateNotes(art) {
    art.querySelectorAll(':scope > .notion-callout[class*="bg-brown"]').forEach(function (co) {
      co.classList.remove('nz-dn-close');
      co.classList.add('nz-mfy-note');
      if (co.querySelector('.nz-mfy-note__title')) return;
      var content = co.querySelector('.notion-callout__content');
      if (!content) return;
      var firstP = content.querySelector('p');
      var strong = firstP && firstP.querySelector('strong');
      if (!strong) return;
      var title = strong.textContent.trim();
      var icon;
      if (title.indexOf('날짜') !== -1) icon = ICON_CALENDAR;
      else if (title.indexOf('요약') !== -1 || title.indexOf('정리') !== -1) icon = ICON_CLIPBOARD;
      else icon = '<img class="nz-mfy-note__lemon" src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="">';
      var row = document.createElement('div');
      row.className = 'nz-mfy-note__title';
      row.innerHTML = icon + '<strong>' + title + '</strong>';
      firstP.remove();
      content.insertBefore(row, content.firstChild);
    });
  }

  // ── 2) 목차: h2 9개 기반 자동 생성, 첫 h2 앞 삽입 ──
  function buildToc(art) {
    if (art.querySelector('.nz-mfy-toc')) return;
    var h2s = Array.prototype.slice.call(art.querySelectorAll(':scope > h2.notion-heading'));
    if (h2s.length < 2) return;
    var rows = Math.ceil(h2s.length / 2);
    var links = h2s.map(function (h, i) {
      return '<a href="#' + h.id + '">'
        + '<span class="nz-mfy-toc__num">' + ('0' + (i + 1)).slice(-2) + '</span>'
        + '<span class="nz-mfy-toc__label">' + h.textContent.trim() + '</span>'
        + '<span class="nz-mfy-toc__dots"></span></a>';
    }).join('');
    var toc = document.createElement('div');
    toc.className = 'nz-mfy-toc';
    toc.innerHTML = '<div class="nz-mfy-toc__head"><span>목차</span></div>'
      + '<div class="nz-mfy-toc__grid" style="grid-template-rows:repeat(' + rows + ',auto)">' + links + '</div>';
    art.insertBefore(toc, h2s[0]);
  }

  // ── 3) 코스 3단 카드 ──
  function decorateCourses(art) {
    var colList = art.querySelector(':scope > .notion-column-list');
    if (!colList) return;
    colList.classList.add('nz-mfy-courses');
    colList.querySelectorAll('.notion-column').forEach(function (col) {
      if (col.querySelector('.nz-mfy-course__head')) return;
      var firstP = col.querySelector('p');
      if (!firstP) return;
      var m = firstP.textContent.trim().match(/^(.+?)\((.+?)\)\s*:?\s*(.*)$/);
      if (!m) return;
      var name = m[1].trim();
      var head = document.createElement('div');
      head.className = 'nz-mfy-course__head';
      head.innerHTML = '<span class="nz-mfy-course__name" style="color:' + (COURSE_COLORS[name] || '#4a4130') + '">' + name + '</span>'
        + '<span class="nz-mfy-course__alias">' + m[2].trim() + '</span>';
      var feat = document.createElement('div');
      feat.className = 'nz-mfy-course__feat';
      feat.textContent = m[3].trim();
      firstP.remove();
      col.insertBefore(feat, col.firstChild);
      col.insertBefore(head, col.firstChild);
    });
  }

  // ── 4) 가입 절차: 낱개 ol들에 연속 스텝 번호 부여 ──
  function decorateSteps(art) {
    var n = 0;
    art.querySelectorAll(':scope > ol.notion-numbered-list').forEach(function (ol) {
      n++;
      ol.classList.add('nz-mfy-step');
      var li = ol.querySelector('li');
      if (li) li.setAttribute('data-nzstep', n);
    });
  }

  // ── 5) 타임라인: 글머리 목록 → 세로 타임라인 (마지막 = 노랑 점 + 택배 아이콘) ──
  function buildTimeline(art) {
    if (art.querySelector('.nz-mfy-tl')) return;
    var ul = art.querySelector(':scope > ul.notion-bulleted-list');
    if (!ul) return;
    var items = Array.prototype.slice.call(ul.querySelectorAll(':scope > li'));
    if (!items.length) return;
    var tl = document.createElement('div');
    tl.className = 'nz-mfy-tl';
    items.forEach(function (li, i) {
      var txt = li.textContent.trim();
      var pos = txt.indexOf(':');
      var label = pos > -1 ? txt.slice(0, pos).trim() : '';
      var desc = pos > -1 ? txt.slice(pos + 1).trim() : txt;
      var last = i === items.length - 1;
      var row = document.createElement('div');
      row.className = 'nz-mfy-tl__row' + (last ? ' nz-mfy-tl__row--last' : '');
      var bodyHtml;
      if (label) {
        bodyHtml = '<div class="nz-mfy-tl__label">' + label + (last ? ICON_PACKAGE : '') + '</div>'
          + '<p class="nz-mfy-tl__desc">' + desc + '</p>';
      } else {
        // 라벨 없는 항목(마무리 코멘트): 아이콘을 문장 앞에 인라인으로
        bodyHtml = '<p class="nz-mfy-tl__desc nz-mfy-tl__desc--solo">' + (last ? ICON_PACKAGE : '') + desc + '</p>';
      }
      row.innerHTML =
        '<div class="nz-mfy-tl__rail"><span class="nz-mfy-tl__dot"></span><span class="nz-mfy-tl__line"></span></div>'
        + '<div class="nz-mfy-tl__body">' + bodyHtml + '</div>';
      tl.appendChild(row);
    });
    ul.parentNode.insertBefore(tl, ul);
    ul.classList.add('nz-mfy-hide');
  }

  // ── 6·7) 표 2개 → 요금 비교 카드 / 통계 칩 ──
  function tableCells(tbl) {
    return Array.prototype.slice.call(tbl.querySelectorAll('tr')).map(function (tr) {
      return Array.prototype.slice.call(tr.querySelectorAll('td, th')).map(function (c) { return c.innerText.trim(); });
    });
  }

  function buildPriceCards(art) {
    if (art.querySelector('.nz-mfy-price')) return;
    var tables = Array.prototype.slice.call(art.querySelectorAll(':scope > .notion-table__wrapper'));
    var tbl = tables.filter(function (t) { return t.innerText.indexOf('플랜') !== -1; })[0];
    if (!tbl) return;
    var rows = tableCells(tbl.querySelector('table') || tbl);
    if (rows.length < 2) return;
    var wrap = document.createElement('div');
    wrap.className = 'nz-mfy-price';
    for (var c = 0; c < (rows[0] || []).length; c++) {
      var name = rows[0][c] || '';
      var price = (rows[1] || [])[c] || '';
      var comment = (rows[2] || [])[c] || '';
      var hot = name.indexOf('3개') !== -1;
      var card = document.createElement('div');
      card.className = 'nz-mfy-price__card' + (hot ? ' nz-mfy-price__card--hot' : '');
      var priceHtml = price.replace(/(\+\s*배송비[^,]*)/, '<span class="nz-mfy-price__ship">$1</span>');
      card.innerHTML = (hot ? '<span class="nz-mfy-price__badge">추천</span>' : '')
        + '<div class="nz-mfy-price__name">' + name + '</div>'
        + '<div class="nz-mfy-price__amount">' + priceHtml + '</div>'
        + (comment ? '<p class="nz-mfy-price__comment">' + comment + '</p>' : '');
      wrap.appendChild(card);
    }
    tbl.parentNode.insertBefore(wrap, tbl);
    tbl.classList.add('nz-mfy-hide');
  }

  function buildStatChips(art) {
    if (art.querySelector('.nz-mfy-stats')) return;
    var tables = Array.prototype.slice.call(art.querySelectorAll(':scope > .notion-table__wrapper'));
    var tbl = tables.filter(function (t) { return t.innerText.indexOf('시간') !== -1 && t.innerText.indexOf('플랜') === -1; })[0];
    if (!tbl) return;
    var rows = tableCells(tbl.querySelector('table') || tbl);
    if (rows.length < 2) return;
    var wrap = document.createElement('div');
    wrap.className = 'nz-mfy-stats';
    for (var c = 0; c < (rows[0] || []).length; c++) {
      var label = rows[0][c] || '';
      var big = (rows[1] || [])[c] || '';
      var sub = (rows[2] || [])[c] || '';
      var bm = big.match(/^(.*?)\s*(\/\s*.+)$/); // "평균 517엔 /시간" → 본체 + 단위
      var bigHtml = bm ? bm[1] + '<span class="nz-mfy-stats__unit">' + bm[2].replace(/\s+/g, '') + '</span>' : big;
      var chip = document.createElement('div');
      chip.className = 'nz-mfy-stats__chip';
      chip.innerHTML = '<div class="nz-mfy-stats__label">' + label + '</div>'
        + '<div class="nz-mfy-stats__big">' + bigHtml + '</div>'
        + (sub ? '<div class="nz-mfy-stats__sub">' + sub + '</div>' : '');
      wrap.appendChild(chip);
    }
    tbl.parentNode.insertBefore(wrap, tbl);
    tbl.classList.add('nz-mfy-hide');
  }

  // ── 8) FAQ: "Q." 문단 + 이어지는 답변 문단들 → 카드 ──
  function buildFaq(art) {
    if (art.querySelector('.nz-mfy-faq')) return;
    var kids = Array.prototype.slice.call(art.children);
    var qs = kids.filter(function (el) {
      return el.tagName === 'P' && /^Q[.．]/.test(el.textContent.trim());
    });
    qs.forEach(function (qp) {
      var card = document.createElement('div');
      card.className = 'nz-mfy-faq';
      qp.parentNode.insertBefore(card, qp);
      // 질문 행
      var qText = qp.textContent.trim().replace(/^Q[.．]\s*/, '');
      var qRow = document.createElement('div');
      qRow.className = 'nz-mfy-faq__q';
      qRow.innerHTML = '<span class="nz-mfy-faq__marker">Q.</span><span>' + qText + '</span>';
      card.appendChild(qRow);
      qp.remove();
      // 답변 문단들: 다음 Q/비문단 블록 전까지
      var next = card.nextElementSibling;
      while (next && next.tagName === 'P' && !/^Q[.．]/.test(next.textContent.trim())
             && next.textContent.trim() && !next.querySelector('a[href*="scrapticket"]')) {
        var move = next;
        next = next.nextElementSibling;
        move.classList.add('nz-mfy-faq__a');
        move.innerHTML = move.innerHTML.replace(/^(\s*)(→|&rarr;)\s*/, '$1');
        card.appendChild(move);
      }
    });
  }

  // ── 9) CTA 버튼 ──
  function decorateCta(art) {
    var link = art.querySelector('p a[href*="mystery-for-you.scrapticket.jp"]');
    if (!link) return;
    var p = link.closest('p');
    if (!p || p.classList.contains('nz-mfy-cta')) return;
    if (link.textContent.indexOf('구독하러') === -1) return; // 가입 절차 속 링크는 제외
    p.classList.add('nz-mfy-cta');
    if (!link.querySelector('.nz-mfy-cta__lemon')) {
      link.innerHTML = '<img class="nz-mfy-cta__lemon" src="' + NZ_ASSET_BASE + 'assets/lemon.png" alt="">'
        + link.textContent.trim() + ' →';
    }
    // 주 버튼 뒤의 링크 전용 문단들 → 보조 알약 버튼 줄로 묶기
    if (!p.parentNode.querySelector('.nz-mfy-cta-sub')) {
      // 링크로만 이루어진 문단들 수집 (한 문단에 링크 여러 개여도 허용)
      var squash = function (s) { return s.replace(/\s+/g, ''); };
      var linkPs = [];
      var next = p.nextElementSibling;
      while (next && linkPs.length < 3 && next.tagName === 'P') {
        if (!next.textContent.trim()) { next = next.nextElementSibling; continue; } // 빈 문단 건너뜀
        var as = Array.prototype.slice.call(next.querySelectorAll('a'));
        var joined = as.map(function (a) { return a.textContent; }).join('');
        var isLinkOnly = as.length && squash(next.textContent) === squash(joined);
        if (!isLinkOnly) break;
        linkPs.push(next);
        next = next.nextElementSibling;
      }
      if (linkPs.length) {
        var row = document.createElement('div');
        row.className = 'nz-mfy-cta-sub';
        linkPs.forEach(function (sp) {
          sp.querySelectorAll('a').forEach(function (sa) {
            sa.classList.add('nz-mfy-cta-sub__btn');
            row.appendChild(sa);
          });
          sp.remove();
        });
        p.parentNode.insertBefore(row, p.nextElementSibling);
      }
    }
  }

  // ── 10) 리드: 시안은 일반 문단 + 2px 구분선 (nz-dn 오뮤 리드 해제) ──
  function fixLead(art) {
    var lead = art.querySelector('.nz-dn-lead');
    if (lead) lead.classList.remove('nz-dn-lead');
    // 첫 h2 이전의 숨김 처리된 구분선 복원 (시안의 2px 골드 실선)
    var kids = Array.prototype.slice.call(art.children);
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].tagName === 'H2') break;
      if (kids[i].classList.contains('notion-divider')) {
        kids[i].classList.remove('nz-dn-hide');
        kids[i].classList.add('nz-mfy-rule');
      }
    }
  }

  function decorate() {
    if (!isMfyPage()) return;
    var art = document.querySelector('article.notion-root');
    if (!art) return;
    // nz-dn(공통 장식)이 먼저 완료되어야 함
    if (!document.querySelector('.nz-dn-head') || !art.classList.contains('nz-dn-article')) return;
    if (art.classList.contains('nz-mfy-done')) return;
    art.classList.add('nz-mfy-done');
    art.classList.add('nz-mfy');
    document.body.classList.add('nz-mfy-page');
    fixLead(art);
    decorateNotes(art);
    buildToc(art);
    decorateCourses(art);
    decorateSteps(art);
    buildTimeline(art);
    buildPriceCards(art);
    buildStatChips(art);
    buildFaq(art);
    decorateCta(art);
  }

  // 게이트 뒤, 공통 노트 장식(nz-dn)이 끝날 때까지 0.2초 간격 재시도 (최대 10초) — A-2 4단계
  // 예전의 body 감시 + 0.4초 영구 폴링은 제거.
  var mfyTimer = null;
  function startMfy() {
    if (mfyTimer) clearInterval(mfyTimer);
    if (!isMfyPage()) { document.body.classList.remove('nz-mfy-page'); return; }
    var started = Date.now();
    mfyTimer = setInterval(function () {
      decorate();
      var art = document.querySelector('article.notion-root');
      if ((art && art.classList.contains('nz-mfy-done')) || Date.now() - started > 10000) {
        clearInterval(mfyTimer); mfyTimer = null;
      }
    }, 200);
  }
  nzWhenHydrated(startMfy);
  document.addEventListener('nz:navigate', startMfy);
})();

/* ============================================================
 *  nz-gl — 용어집 전용 레이아웃 (slug: /darakbang-note/nazo-glossary)
 *  설계: nazoblog-glossary-design.md / 시안: design_handoff_glossary/README.md
 *  노션 원본 블록을 읽어 .nz-gl-root를 새로 그리고, 읽은 원본은 nz-gl-src 클래스로 숨긴다(제거·교체 없음).
 *  작성 규칙: 용어 문단은 "표제어 (원어) - 뜻풀이" — 처음 45자 안에 " - "가 있어야 용어로 인식
 * ============================================================ */
(function () {
  'use strict';

  var NZ_GL_LINK_PILLS = true; // 뜻풀이 끝에 몰린 링크를 문장에서 빼고 항목 아래 알약으로 보여줄지

  // 해시태그(인라인 코드) → 사이트 공통 뱃지. bg = 공식 난이도 색(리뷰 페이지 MOTIF_FIXED와 동일), cls = 추천 등급 클래스 재사용
  // WEB/LINE 사용은 리뷰 페이지 추가 정보 칩(nz4-info)과 같은 파스텔. 키는 대문자로 찾는다(#Web 사용 = #WEB 사용)
  var NZ_GL_BADGES = {
    '花の謎': { bg: '#B0616E' }, '月の謎': { bg: '#8171A8' }, '雪の謎': { bg: '#5F8CA3' },
    '인생나조': { cls: 'nz2-rec nz2-rec--life' }, '강력추천': { cls: 'nz2-rec nz2-rec--strong' },
    'WEB 사용': { bg: '#EDF2F9', color: '#5A78A0', border: '#D5DFEC' },
    'LINE 사용': { bg: '#F3F0F9', color: '#7A6B9D', border: '#DED6EC' }
  };

  // 복사본 안의 인라인 코드(code.code)만 뱃지로 바꾼다. Super 원본은 nz-gl-src로 숨겨진 채 그대로 남음
  function badgeCodes(clone) {
    clone.querySelectorAll('code.code').forEach(function (c) {
      var t = c.textContent.trim().replace(/^#/, '');
      if (!t) return;
      var d = NZ_GL_BADGES[t.toUpperCase()];
      var s = document.createElement('span');
      s.className = 'nz-gl-badge' + (d && d.cls ? ' ' + d.cls : '') + (d ? '' : ' nz-gl-badge--plain');
      if (d && d.bg) s.style.background = d.bg;
      if (d && d.color) s.style.color = d.color;
      if (d && d.border) s.style.borderColor = d.border;
      s.textContent = t;
      c.parentNode.replaceChild(s, c);
    });
  }

  function isGlPage() {
    var p = location.pathname;
    try { p = decodeURIComponent(p); } catch (e) {}
    return p.replace(/\/$/, '') === '/darakbang-note/nazo-glossary';
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function plainText(el) {
    return el.textContent.replace(/\u00a0/g, ' ');
  }

  function termCut(text) {
    var i = text.indexOf(' - ');
    return i > 0 && i < 45 ? i : -1;
  }

  // 목차 칩·공유 링크용 앵커: 첫 표기만 (예: "나조 / 나조토키" → term-나조)
  function slug(term) {
    var s = term.split(/\s*[\/·>›]\s*/)[0].trim().replace(/\s+/g, '-')
      .replace(/[^0-9A-Za-z가-힣ㄱ-ㅎ\u3040-\u30ff\u4e00-\u9fff-]/g, '');
    return s || 'item';
  }

  // 뜻풀이 맨 끝에 몰린 링크(쉼표·공백으로만 이어진 꼬리)를 문장에서 떼어 돌려준다.
  // 문장 중간 링크(예: "자세한 내용은 [링크] 참조.")는 문장이 깨지므로 그대로 둔다.
  function takeTailLinks(box) {
    var links = [], tail = [], node = box.lastChild;
    while (node) {
      if (node.nodeType === 8 || (node.nodeType === 3 && /^[\s,、]*$/.test(node.data))) {
        tail.push(node);
      } else if (node.nodeType === 1) {
        var as = node.matches('a[href]') ? [node] : Array.prototype.slice.call(node.querySelectorAll('a[href]'));
        var linkText = as.map(function (a) { return a.textContent; }).join('').replace(/\s+/g, '');
        if (!as.length || node.textContent.replace(/\s+/g, '') !== linkText) break; // 링크 말고 다른 글자가 섞임
        tail.push(node);
        links = as.concat(links);
      } else {
        break;
      }
      node = node.previousSibling;
    }
    if (!links.length) return [];
    tail.forEach(function (n) { box.removeChild(n); });
    return links;
  }

  // 용어 문단 → { term, orig, desc(innerHTML), links }. " - " 앞까지를 복제본에서 잘라내 뒤쪽 서식·링크를 보존
  function parseTerm(p, text, cut) {
    var head = text.slice(0, cut).trim();
    var clone = p.cloneNode(true);
    var walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT, null);
    var end = cut + 3, pos = 0, node;
    while ((node = walker.nextNode())) {
      if (pos + node.data.length >= end) break;
      pos += node.data.length;
    }
    var range = document.createRange();
    range.setStart(clone, 0);
    range.setEnd(node, end - pos);
    range.deleteContents();
    // 잘린 뒤 남은 빈 서식 태그 정리 (예: <strong></strong>)
    while (clone.firstChild && (clone.firstChild.nodeType !== 1
        ? !clone.firstChild.textContent.trim()
        : !clone.firstChild.textContent.trim() && !clone.firstChild.querySelector('img'))) {
      clone.removeChild(clone.firstChild);
    }
    var links = NZ_GL_LINK_PILLS ? takeTailLinks(clone) : [];
    badgeCodes(clone);
    var m = head.match(/^(.*?)\s*[(（]([^()（）]*)[)）]\s*$/);
    return {
      term: m ? m[1] : head,
      orig: m ? m[2].trim().replace(/\s*;\s*/g, ' · ') : '',
      desc: clone.innerHTML.replace(/\s+$/, ''),
      links: links
    };
  }

  function linkPills(links) {
    var html = '';
    links.forEach(function (a) {
      var href = a.getAttribute('href');
      var label = a.textContent.trim().replace(/\s*(리뷰|링크)$/, '');
      if (!label) return;
      var kind = href.indexOf('/nazotoki-reviews/') !== -1 ? '리뷰' : '가이드';
      html += '<a class="nz-gl-link" href="' + esc(href) + '">'
        + '<span class="nz-gl-link__kind">' + kind + '</span>'
        + '<span class="nz-gl-link__label">' + esc(label) + ' →</span></a>';
    });
    return html ? '<div class="nz-gl-links">' + html + '</div>' : '';
  }

  // 제목 끝 "ver.261016" → 뗀 제목을 옆에 새로 그리고 원본은 숨김. 버전 문자열 반환
  function swapTitle() {
    var t = document.querySelector('.notion-header__title:not(.nz-gl-title)');
    if (!t) return '';
    var m = t.textContent.trim().match(/^(.*?)\s*ver\.(\d{6})$/);
    if (!m) return '';
    if (!t.parentNode.querySelector('.nz-gl-title')) {
      var nt = document.createElement('h1');
      nt.className = 'notion-header__title nz-gl-title';
      nt.textContent = m[1];
      t.parentNode.insertBefore(nt, t.nextSibling);
      t.classList.add('nz-gl-src');
    }
    return m[2];
  }

  function paras(list) {
    return list.map(function (el) {
      var c = el.cloneNode(true);
      badgeCodes(c);
      return '<p class="notion-text">' + c.innerHTML + '</p>';
    }).join('');
  }

  function render(art) {
    if (art.querySelector('.nz-gl-root')) return true;
    var kids = Array.prototype.slice.call(art.children);
    var intro = [], sections = [], cur = null, consumed = [], used = {};
    kids.forEach(function (el) {
      var isHeading = /^H[1-3]$/.test(el.tagName);
      var isText = el.classList.contains('notion-text') && (el.tagName === 'P' || el.tagName === 'DIV');
      if (!isHeading && !isText) return; // 콜아웃·좋아요·돌아가기 등은 그대로
      consumed.push(el);
      if (isHeading) {
        cur = { title: el.textContent.trim(), intro: [], items: [], outro: [] };
        sections.push(cur);
        return;
      }
      var text = plainText(el);
      if (!text.trim() && !el.querySelector('img')) return; // 빈 문단은 숨기기만
      var cut = termCut(text);
      if (cur && cut !== -1) {
        var it = parseTerm(el, text, cut);
        var id = 'term-' + slug(it.term), n = 2;
        while (used[id]) id = 'term-' + slug(it.term) + '-' + (n++);
        used[id] = true;
        it.id = id;
        cur.items.push(it);
        return;
      }
      (cur ? (cur.items.length ? cur.outro : cur.intro) : intro).push(el);
    });
    if (!sections.some(function (s) { return s.items.length; })) return false; // 본문 아직

    var ver = swapTitle();
    var toc = '', body = '', secNo = 0;
    sections.forEach(function (s) {
      if (!s.items.length) {
        body += '<section class="nz-gl-sec"><h2 class="nz-gl-h2 nz-gl-h2--plain">' + esc(s.title) + '</h2>'
          + paras(s.intro) + '</section>';
        return;
      }
      var sid = 'sec-' + (++secNo);
      toc += '<div class="nz-gl-toc__row"><a class="nz-gl-toc__sec" href="#' + sid + '"><span>' + esc(s.title)
        + '</span><span class="nz-gl-toc__count">' + s.items.length + '</span></a>'
        + s.items.map(function (it) {
          return '<a class="nz-gl-toc__term" href="#' + it.id + '">' + esc(it.term) + '</a>';
        }).join('') + '</div>';
      body += '<section class="nz-gl-sec"><h2 class="nz-gl-h2" id="' + sid + '">' + esc(s.title) + '</h2>'
        + paras(s.intro)
        + '<dl class="nz-gl-list">' + s.items.map(function (it) {
          return '<div class="nz-gl-item" id="' + it.id + '">'
            + '<dt class="nz-gl-item__head"><div class="nz-gl-item__term">' + esc(it.term) + '</div>'
            + (it.orig ? '<div class="nz-gl-item__orig">' + esc(it.orig) + '</div>' : '') + '</dt>'
            + '<dd class="nz-gl-item__body"><p class="nz-gl-item__desc">' + it.desc + '</p>'
            + linkPills(it.links) + '</dd></div>';
        }).join('') + '</dl>'
        + paras(s.outro) + '</section>';
    });

    var root = document.createElement('div');
    root.className = 'nz-gl-root';
    root.innerHTML = (ver ? '<div class="nz-gl-ver"><span class="nz-gl-ver__pill">ver.' + ver + '</span></div>' : '')
      + paras(intro)
      + (toc ? '<nav class="nz-gl-toc" aria-label="용어 목차">' + toc + '</nav>' : '')
      + body;
    art.insertBefore(root, consumed[0]);
    consumed.forEach(function (el) { el.classList.add('nz-gl-src'); });

    // 공유 링크(#term-…)로 들어온 경우: 앵커가 방금 생겼으므로 직접 이동
    if (location.hash) {
      var h = location.hash.slice(1);
      try { h = decodeURIComponent(h); } catch (e) {}
      var target = document.getElementById(h);
      if (target && root.contains(target)) target.scrollIntoView();
    }
    return true;
  }

  // 다른 페이지로 SPA 이동했을 때 남은 흔적 정리 (Super가 노드를 재사용해도 원본이 숨은 채 남지 않게)
  function cleanup() {
    document.querySelectorAll('.nz-gl-root, .nz-gl-title').forEach(function (el) {
      el.parentNode.removeChild(el);
    });
    document.querySelectorAll('.nz-gl-src').forEach(function (el) { el.classList.remove('nz-gl-src'); });
  }

  // nz-dn(공통 노트 장식)이 끝난 뒤 그린다. 0.2초 간격 최대 40회 — 2초가 지나면 nz-dn 없이도 그림
  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isGlPage()) { cleanup(); return; }
    var art = document.querySelector('article.notion-root');
    if (art && (art.classList.contains('nz-dn-article') || attempt >= 10) && render(art)) return;
    if (attempt < 40) setTimeout(function () { tryRender(attempt + 1); }, 200);
  }

  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();

/* ============================================================
 *  nz-rc — 연말결산 전용 장식 (slug: /darakbang-note/recap-2026)
 *  nz-dn(공통 노트 장식)이 먼저 돈 뒤 그 위에 얹는다. 글은 고치지 않고 모양만 바꾼다.
 *  노션의 "(목차)", "(… 버튼)" 자리 표시는 숨기고 그 자리에 진짜 목차와 버튼을 그린다.
 * ============================================================ */
(function () {
  'use strict';

  var LEMON = NZ_ASSET_BASE + 'assets/lemon.png';

  function isRecapPage() {
    return location.pathname.replace(/\/$/, '') === '/darakbang-note/recap-2026';
  }
  function txt(el) { return el.textContent.trim(); }
  function make(cls, html) {
    var d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    return d;
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  // 이동 표적: 원래 id가 없으면 하나 붙인다
  function anchorId(el, name) {
    if (!el.id) el.id = name;
    el.setAttribute('data-rc-anchor', '');
    return el.id;
  }
  // 이어진 문단을 한 상자로 보이게 처음·끝 표시
  function markRun(list, kind) {
    list.forEach(function (p, i) {
      p.setAttribute('data-rc', kind);
      if (i === 0) p.setAttribute('data-rc-first', '');
      if (i === list.length - 1) p.setAttribute('data-rc-last', '');
    });
  }

  // ── 목차 ──
  function buildToc(art, kids) {
    var heads = [];
    kids.forEach(function (el) {
      if (el.matches('h2.notion-heading')) heads.push([el, txt(el)]);
      else if (el.matches('.notion-toggle')) {
        var h = el.querySelector('.notion-toggle__summary h2');
        if (h) heads.push([el, txt(h)]);
      }
    });
    if (heads.length < 2) return;
    var toc = make('nz-rc-toc', '<div class="nz-rc-toc__head"><span>목차</span></div>' + heads.map(function (h, i) {
      return '<a href="#' + anchorId(h[0], 'rc-sec-' + (i + 1)) + '"><span class="nz-rc-toc__num">' + ('0' + (i + 1)).slice(-2) +
        '</span><span>' + esc(h[1]) + '</span><span class="nz-rc-toc__dots"></span></a>';
    }).join(''));
    var spot = kids.filter(function (el) { return el.tagName === 'P' && /^\(\s*목차\s*\)$/.test(txt(el)); })[0];
    if (spot) spot.classList.add('nz-rc-hide');
    art.insertBefore(toc, spot || heads[0][0]);
  }

  // ── 버튼 ──
  function cta(art, before, href, label) {
    art.insertBefore(make('nz-rc-cta', '<a href="' + href + '"><img src="' + LEMON + '" alt="">' + label + '</a>'), before);
  }
  function buildCtas(art, kids) {
    kids.forEach(function (el) {
      if (el.tagName !== 'P' || el.querySelector('a')) return;
      var t = txt(el);
      if (/^\(.*입문작.*버튼\s*\)$/.test(t)) {
        el.classList.add('nz-rc-hide');
        cta(art, el, '/darakbang-note/entrybest5', '입문작 5선 글 보러 가기');
      } else if (t.indexOf('100작 차트 페이지') !== -1) {
        cta(art, el.nextSibling, '/darakbang-note/100nazo-chart', '나조 100작 차트 보러 가기');
      }
    });
  }

  // ── 숫자 카드: 숫자는 크게, 단위는 작게 ──
  function buildNumbers(art) {
    art.querySelectorAll(':scope > .notion-column-list .notion-callout__content').forEach(function (c) {
      var h = c.querySelector('h3');
      var p = c.querySelector('p.notion-text');
      if (h && !h.children.length) h.innerHTML = esc(h.textContent).replace(/\d[\d,.]*\d|\d/g, function (n) { return '<span class="nz-rc-num">' + n + '</span>'; });
      if (p) p.setAttribute('data-rc', 'label');
    });
  }

  // ── 수상작 카드 (토글 안 콜아웃) ──
  function decorateWinner(callout, badge) {
    if (callout.getAttribute('data-rc-badge')) return;
    var content = callout.querySelector('.notion-callout__content');
    var h = content && content.querySelector('h2, h3');
    if (!h) return;
    callout.setAttribute('data-rc-badge', badge);
    callout.classList.add('nz-dn-card');
    var sep = h.innerHTML.match(/\s[-—–]\s(?![^<]*>)/);
    if (sep) {
      h.innerHTML = h.innerHTML.slice(0, sep.index) + ' <span class="nz-dn-card__sub">' +
        h.innerHTML.slice(sep.index + sep[0].length) + '</span>';
    }
    var ps = Array.prototype.filter.call(content.querySelectorAll('p.notion-text'), txt);
    if (ps[0]) ps[0].classList.add('nz-dn-card__meta');
    ps.forEach(function (p) {
      if (txt(p).indexOf('리뷰 전문 보기') !== -1) p.classList.add('nz-dn-card__go');
      else if (txt(p).indexOf('이런 분께') === 0) p.setAttribute('data-rc', 'for');
    });
    var img = content.querySelector('.notion-image');
    if (img && ps[1]) {
      img.classList.add('nz-dn-card__img');
      content.insertBefore(img, ps[1]);
    }
  }

  // ── 어워즈: 부문 번호, 기준·후보 상자, 공개 버튼 ──
  function buildAwards(art, kids) {
    var h3 = null, info = [], awards = [];
    kids.forEach(function (el) {
      if (el.matches('h2.notion-heading')) h3 = null;
      else if (el.matches('h3.notion-heading')) { h3 = el; info = []; }
      else if (h3 && el.tagName === 'P' && /^(기준|후보)\s/.test(txt(el)) && el.querySelector('strong')) info.push(el);
      else if (h3 && el.matches('.notion-toggle') && !el.querySelector('.notion-toggle__summary h2')) {
        awards.push({ h: h3, toggle: el, name: txt(h3) });
        markRun(info, 'info');
        h3 = null;
      }
    });
    awards.forEach(function (a, i) {
      a.h.setAttribute('data-rc-n', i + 1);
      a.toggle.setAttribute('data-rc', 'award');
      if (i === awards.length - 1) a.toggle.setAttribute('data-rc-grand', '');
      var c = a.toggle.querySelector('.notion-callout');
      if (c) decorateWinner(c, a.name);
      a.toggle.setAttribute('data-rc-name', a.name);
    });
    if (awards.length < 2) return;
    var before = awards[0].h;
    if (before.previousElementSibling && before.previousElementSibling.matches('.notion-heading__anchor')) before = before.previousElementSibling;
    art.insertBefore(make('nz-rc-jump', awards.map(function (a, i) {
      return '<a href="#' + anchorId(a.h, 'rc-award-' + (i + 1)) + '"><b>' + (i + 1) + '</b>' + esc(a.name) + '</a>';
    }).join('')), before);
  }

  // ── 표 ──
  function buildTables(art) {
    art.querySelectorAll('table').forEach(function (t) {
      if (t.getAttribute('data-rc-table') || !t.rows.length) return;
      var head = Array.prototype.map.call(t.rows[0].cells, txt);
      var kind = head[0] === '부문' ? 'awards' : head[0] === '순위' ? 'mate' : 'stat';
      t.setAttribute('data-rc-table', kind);
      Array.prototype.slice.call(t.rows, 1).forEach(function (r) {
        if (kind === 'mate') {
          var n = txt(r.cells[0]);
          if (/^\d+$/.test(n)) r.cells[0].innerHTML = '<span class="nz-rc-rank">' + n + '</span>';
        }
        if (kind !== 'stat') return;
        head.forEach(function (name, i) {
          // 막대의 끝: 만족도는 5점, 상관계수는 1, "27편 중"은 그 편수
          var of = name.match(/(\d+)편 중/);
          var max = /평균 만족도/.test(name) ? 5 : /상관계수/.test(name) ? 1 : of ? +of[1] : 0;
          var v = r.cells[i] && parseFloat(txt(r.cells[i]));
          if (!max || !(v >= 0)) return;
          r.cells[i].setAttribute('data-rc-bar', '');
          r.cells[i].style.setProperty('--rc-v', Math.min(100, v / max * 100) + '%');
        });
      });
    });
  }

  // ── 수상작 표: 부문 이름이 같은 수상작 카드의 사진을 작게 가져와 붙인다 ──
  function buildThumbs(art) {
    var cards = {};
    art.querySelectorAll('.notion-toggle[data-rc-name]').forEach(function (t) { cards[t.getAttribute('data-rc-name')] = t; });
    art.querySelectorAll('table[data-rc-table="awards"]').forEach(function (t) {
      Array.prototype.slice.call(t.rows, 1).forEach(function (r) {
        var card = r.cells.length > 1 && cards[txt(r.cells[0])];
        var img = card && card.querySelector('.notion-callout .notion-image img');
        if (!img || r.hasAttribute('data-rc-thumb')) return;
        var pic = img.cloneNode(false);
        ['id', 'class', 'style', 'width', 'height', 'loading'].forEach(function (a) { pic.removeAttribute(a); });
        pic.setAttribute('sizes', '160px');
        pic.alt = '';
        var link = r.querySelector('a[href]');
        var box = document.createElement(link ? 'a' : 'span');
        box.className = 'nz-rc-thumb';
        if (link) { box.href = link.getAttribute('href'); box.setAttribute('aria-hidden', 'true'); box.tabIndex = -1; }
        box.appendChild(pic);
        r.cells[1].insertBefore(box, r.cells[1].firstChild);
        r.setAttribute('data-rc-thumb', '');
      });
    });
  }

  // ── 나조 메이트 순위: 줄에 걸린 리뷰 링크로 그 리뷰의 커버(nazo_data.json)를 찾아 순위 칸에 붙인다 ──
  function slugOf(u) { return (u || '').split(/[?#]/)[0].replace(/\/$/, '').split('/').pop(); }
  function buildMatePics(root) {
    var tables = root.querySelectorAll('table[data-rc-table="mate"]');
    if (!tables.length) return;
    loadNazoData(function () {
      var covers = {};
      Object.keys(SORT_DATA).forEach(function (k) { if (SORT_DATA[k] && SORT_DATA[k].cover) covers[slugOf(SORT_DATA[k].url)] = SORT_DATA[k].cover; });
      tables.forEach(function (t) {
        Array.prototype.slice.call(t.rows, 1).forEach(function (r) {
          var link = r.querySelector('td a[href]:not(.nz-rc-mate)');
          var src = link && covers[slugOf(link.getAttribute('href'))];
          if (!src || r.hasAttribute('data-rc-pic')) return;
          var box = document.createElement('a'), pic = document.createElement('img');
          box.className = 'nz-rc-mate';
          box.href = link.getAttribute('href');
          box.setAttribute('aria-hidden', 'true');
          box.tabIndex = -1;
          pic.alt = '';
          pic.onerror = function () { box.remove(); r.removeAttribute('data-rc-pic'); };
          pic.src = src + '?width=256';
          box.appendChild(pic);
          r.cells[0].appendChild(box);
          r.setAttribute('data-rc-pic', '');
        });
      });
    });
  }

  // ── 숫자 표 → 그림. 원래 표는 숨기기만 하고 숫자는 표에서 읽는다 ──
  function statTable(el) {
    var t = el.matches('table') ? el : el.querySelector('table[data-rc-table="stat"]');
    return !t || el.matches('.notion-toggle') || !t.rows.length ? null : t;
  }
  // "27편 중 …" 표: 네모를 그 편수만큼 한 줄로 깔고 해당하는 만큼 노랗게 칠한다
  function buildWaffle(art, kids) {
    kids.forEach(function (el) {
      var t = statTable(el);
      if (!t) return;
      var head = Array.prototype.map.call(t.rows[0].cells, txt);
      var col = -1, total = 0;
      head.forEach(function (name, i) {
        var m = name.match(/(\d+)편 중/);
        if (m && col < 0) { col = i; total = +m[1]; }
      });
      if (col < 1 || !total || total > 60) return;
      var items = Array.prototype.slice.call(t.rows, 1).map(function (r) {
        var v = Array.prototype.map.call(r.cells, txt), n = parseInt(v[col], 10);
        if (!(n >= 0)) return '';
        var cells = '';
        for (var i = 0; i < total; i++) cells += i < n ? '<i class="on"></i>' : '<i></i>';
        var sub = v.map(function (x, i) { return i && i !== col ? esc(head[i]) + ' <b>' + esc(x) + '</b>' : ''; }).filter(Boolean).join(' · ');
        return '<div><div class="nz-rc-waffle__head"><span>' + esc(v[0]) + '</span><b>' + esc(v[col]) + '</b></div>' +
          '<div class="nz-rc-waffle__grid" aria-hidden="true">' + cells + '</div>' +
          (sub ? '<div class="nz-rc-waffle__sub">' + sub + '</div>' : '') + '</div>';
      });
      if (items.indexOf('') !== -1) return;
      art.insertBefore(make('nz-rc-waffle', '<div class="nz-rc-waffle__title">' + esc(head[col]) + '</div><div class="nz-rc-waffle__list">' + items.join('') + '</div>'), el);
      el.classList.add('nz-rc-hide');
    });
  }
  // "평균 만족도" 칸이 있는 표: 5점 만점 높이의 세로 막대로 세운다 (0점부터 시작)
  function buildColumns(art, kids) {
    kids.forEach(function (el) {
      var t = statTable(el);
      if (!t) return;
      var head = Array.prototype.map.call(t.rows[0].cells, txt);
      var col = head.indexOf('평균 만족도');
      if (col < 1 || t.rows.length < 3 || t.rows.length > 7) return;
      var items = Array.prototype.slice.call(t.rows, 1).map(function (r) {
        var v = Array.prototype.map.call(r.cells, txt), n = parseFloat(v[col]);
        if (!(n >= 0 && n <= 5)) return '';
        var sub = v.map(function (x, i) { return i && i !== col ? '<div class="nz-rc-cols__sub">' + esc(head[i]) + ' <b>' + esc(x) + '</b></div>' : ''; }).join('');
        return '<div><div class="nz-rc-cols__plot"><b>' + esc(v[col]) + '</b><i style="--rc-v:' + (n * 20) + '"></i></div>' +
          '<div class="nz-rc-cols__name">' + esc(v[0]) + '</div>' + sub + '</div>';
      });
      if (items.indexOf('') !== -1) return;
      art.insertBefore(make('nz-rc-cols', '<div class="nz-rc-cols__title">' + esc(head[col]) + '</div><div class="nz-rc-cols__list">' + items.join('') + '</div>'), el);
      el.classList.add('nz-rc-hide');
    });
  }

  // ── "노힌트 클리어 비율: 앞 절반(…) 63% → 뒤 절반(…) 85%" → 막대 두 줄 ──
  function buildGrowth(art, kids) {
    kids.forEach(function (p) {
      if (p.tagName !== 'P') return;
      var m = txt(p).match(/^(.*비율)\s*:\s*(.+?)\s*(\d+)%\s*→\s*(.+?)\s*(\d+)%$/);
      if (!m) return;
      var row = function (label, v) {
        return '<div class="nz-rc-grow__row"><span>' + esc(label) + '</span><span class="nz-rc-grow__bar" style="--rc-v:' + v + '%"></span><b>' + v + '%</b></div>';
      };
      art.insertBefore(make('nz-rc-grow', '<div class="nz-rc-grow__title">' + esc(m[1]) + '</div>' + row(m[2], m[3]) + row(m[4], m[5])), p);
      p.classList.add('nz-rc-hide');
    });
  }

  function buildLetter(kids) {
    var on = false, run = [];
    kids.forEach(function (p) {
      if (p.tagName !== 'P' || !txt(p)) return;
      if (txt(p).indexOf('독자 분들께') === 0) on = true;
      if (on) run.push(p);
    });
    markRun(run, 'letter');
  }

  // ── 꽃종이: 마지막 부문을 펼칠 때 ──
  function confetti() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (document.querySelector('.nz-rc-confetti')) return;
    var colors = ['#FFD953', '#F2B632', '#9CC06B', '#E98A6D', '#FFF0B0'], html = '';
    for (var i = 0; i < 46; i++) {
      html += '<i style="left:' + (Math.random() * 100) + '%;background:' + colors[i % 5] + ';animation-delay:' + (Math.random() * .7).toFixed(2) +
        's;--dx:' + Math.round(Math.random() * 160 - 80) + 'px;--r:' + Math.round(Math.random() * 1080 - 540) + 'deg"></i>';
    }
    var layer = make('nz-rc-confetti', html);
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 3400);
  }

  // 펼칠 때 안쪽이 새로 그려져도 다시 꾸민다
  document.addEventListener('click', function (e) {
    var sum = e.target.closest && e.target.closest('.nz-rc .notion-toggle__summary');
    if (!sum) return;
    var tg = sum.parentElement;
    setTimeout(function () {
      var c = tg.querySelector('.notion-callout');
      if (c && tg.getAttribute('data-rc-name')) decorateWinner(c, tg.getAttribute('data-rc-name'));
      buildTables(tg);
      buildMatePics(tg);
      if (tg.hasAttribute('data-rc-grand') && tg.classList.contains('open')) confetti();
    }, 40);
  });

  function decorate() {
    var art = document.querySelector('article.notion-root');
    // nz-dn(공통 장식)이 먼저 완료되어야 함
    if (!art || !document.querySelector('.nz-dn-head') || !art.classList.contains('nz-dn-article')) return false;
    if (art.classList.contains('nz-rc-done')) return true;
    art.classList.add('nz-rc', 'nz-rc-done');
    document.body.classList.add('nz-rc-page');
    var kids = Array.prototype.slice.call(art.children);
    kids.forEach(function (el) {
      if (el.matches('.notion-toggle') && el.querySelector('.notion-toggle__summary h2')) el.setAttribute('data-rc', 'extra');
    });
    [buildToc, buildCtas, buildNumbers, buildAwards, buildTables, buildThumbs, buildMatePics, buildWaffle, buildColumns, buildGrowth].forEach(function (f) {
      // 한 부품이 실패해도 나머지는 그린다
      try { f(art, kids); } catch (e) { console.error('[나조토키] 연말결산 장식 오류', e); }
    });
    buildLetter(kids);
    return true;
  }

  var timer = null;
  function start() {
    clearInterval(timer);
    if (!isRecapPage()) { document.body.classList.remove('nz-rc-page'); return; }
    var began = Date.now();
    timer = setInterval(function () {
      if (!isRecapPage() || decorate() || Date.now() - began > 10000) clearInterval(timer);
    }, 100);
  }
  nzWhenHydrated(start);
  document.addEventListener('nz:navigate', start);
})();

/* ============================================================
 *  nz-gb — 다락방 방명록 (slug: /guestbook)
 *  규칙·문구: 방명록_핸드오프/방명록_핸드오프.md · 서버: supabase/guestbook.sql (창구 함수 4개만 부른다)
 *  노션 본문은 비워 두고 article 끝에 .nz-gb-root를 덧붙인다(원본 노드 제거·교체 없음).
 *  비밀번호·링크·1분 제한·시도 횟수는 서버가 판정한다. 여기 검사는 빠른 안내용일 뿐.
 *  방문자가 쓴 닉네임·내용과 운영자 답글은 반드시 textContent로 그린다(innerHTML 금지).
 * ============================================================ */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://llwdqogseeddnffradej.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_8cOoT2cGQ0x7Is57k-VT5A_fqgVKr6f';
  var TICKET_IMG = NZ_ASSET_BASE + 'assets/guestbook-ticket.png';
  var PAGE_SIZE = 20;

  // 화면 문구 속 날짜 글자. 화면이 바뀌는 시점은 서버 설정(nz_gb_settings)을 따르지만 이 글자는 따라 바뀌지 않는다
  var LEAD = {
    event: ['100나조 리뷰 기념 방명록 이벤트 진행 중!',
      '방명록에 자유롭게 축하 메시지나, 나조에 대한 이야기를 남기고, 나온 응모권을 캡처해 레몬빵의 인스타/X DM으로 보내주세요!',
      '추첨을 통해 당첨되신 다섯 분께 새 나조토키 선물을 드려요! (응모는 한 분당 한 번이에요.)'],
    closed: ['100나조 리뷰 기념 방명록 이벤트 응모 마감',
      '이벤트에 참여해주셔서 감사합니다!',
      '방명록은 계속 열려있으니 편하게 글 남겨주세요!']
  };
  var LEAD_NORMAL = '다녀간 흔적을 편하게 남겨주세요.';
  var LI_ANNOUNCE = '<li><span><b>당첨자 발표</b> : 26.12.20(일) 인스타/X 공지 및 당첨자 개별 연락 예정</span></li>';
  var INFO = {
    event: '<ul>'
      + '<li><span><b>3등(3명)</b> : 국기나조 (일본판)</span></li>'
      + '<li><span><b>2등(1명)</b> : 텀블다이스/나나나조 세트</span></li>'
      + '<li><span><b>1등(1명)</b> : Twelve Trick Tiles</span></li></ul><ul>'
      + '<li><span><b>방명록 작성 이벤트 기간(DM 마감 포함)</b> : 26.11.29(일) ~ 26.12.13(일)</span></li>'
      + '<li><span><b>DM 보내주실 곳</b> : 인스타(<a class="notion-link" href="https://www.instagram.com/seohyun_pika/" target="_blank" rel="noopener noreferrer">@seohyun_pika</a>)'
      + ' 혹은 X(<a class="notion-link" href="https://x.com/Monbbread" target="_blank" rel="noopener noreferrer">@Monbbread</a>)</span></li>'
      + LI_ANNOUNCE + '</ul>',
    closed: '<ul>' + LI_ANNOUNCE + '</ul>'
  };
  var TICKET_UNTIL = '26.12.13(일)까지';

  var MSG = {
    nick: '닉네임을 입력해 주세요.',
    pw: '비밀번호는 숫자 4자리로 입력해 주세요.',
    content: '내용을 입력해 주세요.',
    link: '링크는 넣을 수 없어요. 주소를 지우고 다시 등록해 주세요.',
    cooldown: '방금 글을 남기셨어요. 1분 뒤에 다시 남겨 주세요.',
    locked: '5번 틀려서 잠시 막아 두었어요. 10분 뒤에 다시 시도해 주세요.',
    net: '연결 상태를 확인하고 다시 시도해 주세요.'
  };
  function msgTooLong(over) { return '500자까지 쓸 수 있어요. ' + over + '자를 줄여 주세요.'; }
  function msgWrong(left) { return '비밀번호가 맞지 않아요. ' + left + '번 더 시도할 수 있어요.'; }

  var IC_ERR = '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#E4573D" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5v.01"/></svg>';
  var IC_OK = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A6D00" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var IC_DOTS = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#6B6353"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
  var IC_TICKET = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A6D00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6z"/><path d="M14 5v14" stroke-dasharray="2 3"/></svg>';
  var IC_TRASH = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#E4573D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5"/><path d="M14 11v5"/></svg>';

  // 서버(guestbook.sql)와 같은 빈 칸 판정: 공백·제로폭·한글 채움 문자만으로 채운 입력은 빈 칸
  var BLANK = /[\s​-‍⁠﻿ㅤ　]/g;

  function isGbPage() {
    var p = location.pathname;
    try { p = decodeURIComponent(p); } catch (e) {}
    return p.replace(/\/$/, '') === '/guestbook';
  }

  function rpc(name, args) {
    return fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args)
    }).then(function (r) {
      if (!r.ok) throw new Error('nz-gb ' + name + ' ' + r.status);
      return r.json();
    });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function chars(s) { return Array.from(s).length; } // 이모지도 1자 (서버 char_length와 같은 셈)
  function pad3(n) { return String(n).padStart(3, '0'); }
  function setErr(box, text) {
    box.hidden = !text;
    box.innerHTML = text ? IC_ERR : '';
    if (text) box.appendChild(document.createTextNode(text));
  }

  // ── 창(비밀번호 확인·응모권): body 직속. 한 번에 하나만 ──
  var dlg = null;
  function closeDialog() {
    if (!dlg) return;
    var d = dlg; dlg = null;
    if (d.overlay.parentNode) d.overlay.parentNode.removeChild(d.overlay);
    document.documentElement.classList.remove('nz-gb-lock');
    if (d.trigger && d.trigger.isConnected) d.trigger.focus();
  }
  function openDialog(box, trigger, focusEl) {
    closeDialog();
    var ov = el('div', 'nz-gb-overlay');
    ov.appendChild(box);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeDialog(); });
    document.body.appendChild(ov);
    document.documentElement.classList.add('nz-gb-lock');
    dlg = { overlay: ov, box: box, trigger: trigger };
    (focusEl || box).focus();
  }
  function dialogBox(cls, titleId) {
    var box = el('div', 'nz-gb-dialog' + (cls ? ' ' + cls : ''));
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', titleId);
    box.tabIndex = -1;
    box.style.outline = 'none';
    return box;
  }

  function openTicket(nick, entryNo, trigger) {
    var box = dialogBox('nz-gb-dialog--ticket', 'nz-gb-tk-title');
    box.innerHTML = '<div class="nz-gb-tk__top"><h2 class="nz-gb-tk__title" id="nz-gb-tk-title">응모권</h2>'
      + '<span class="nz-gb-tk__badge">100나조 기념 이벤트</span></div>'
      + '<div class="nz-gb-tk__meta"><div><span class="nz-gb-tk__lab">닉네임</span><span class="nz-gb-tk__nick"></span></div>'
      + '<div><span class="nz-gb-tk__lab">응모 No.</span><span class="nz-gb-tk__no"></span></div></div>'
      + '<img class="nz-gb-tk__art" src="' + TICKET_IMG + '" width="240" height="240" alt="레몬 그림과 응모 감사합니다! 문구">'
      + '<div class="nz-gb-tk__guide">이 화면을 캡처해 레몬빵의 인스타/X DM으로 보내주세요<small>' + TICKET_UNTIL + '</small></div>'
      + '<button type="button" class="nz-gb-pill">닫기</button>';
    box.querySelector('.nz-gb-tk__nick').textContent = nick;
    box.querySelector('.nz-gb-tk__no').textContent = pad3(entryNo);
    box.querySelector('.nz-gb-pill').addEventListener('click', closeDialog);
    // 캡처 화면에 포커스 테두리가 찍히지 않게 창 자체에 포커스
    openDialog(box, trigger, box);
  }

  // kind: 'ticket'(응모권 다시 보기) / 'delete'(글 삭제). onDone(result)은 비밀번호가 맞았을 때만
  function openPassword(kind, post, trigger, onDone, onGone) {
    var isTicket = kind === 'ticket';
    var box = dialogBox('', 'nz-gb-pw-title');
    box.innerHTML = '<h2 class="nz-gb-dialog__title" id="nz-gb-pw-title"></h2>'
      + '<p class="nz-gb-dialog__desc"></p>'
      + '<div class="nz-gb-group"><label class="nz-gb-label" for="nz-gb-pw-in">비밀번호</label>'
      + '<input class="nz-gb-in" id="nz-gb-pw-in" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="숫자 4자리" aria-describedby="nz-gb-pw-err">'
      + '<div class="nz-gb-err" id="nz-gb-pw-err" role="alert" hidden></div></div>'
      + '<div class="nz-gb-dialog__note">비밀번호를 잊으셨다면 DM으로 알려주세요.</div>'
      + '<div class="nz-gb-dialog__btns"><button type="button" class="nz-gb-pill">취소</button>'
      + '<button type="button" class="nz-gb-btn' + (isTicket ? '' : ' nz-gb-btn--dark') + '"></button></div>';
    box.querySelector('.nz-gb-dialog__title').textContent = isTicket ? '응모권 다시 보기' : '글 삭제';
    box.querySelector('.nz-gb-dialog__desc').textContent = isTicket
      ? '글을 쓸 때 정한 비밀번호 숫자 4자리를 입력해 주세요.'
      : '삭제한 글은 되돌릴 수 없어요. 응모권이 있다면 응모도 함께 취소돼요.';
    var input = box.querySelector('.nz-gb-in');
    var err = box.querySelector('.nz-gb-err');
    var ok = box.querySelector('.nz-gb-btn');
    ok.textContent = isTicket ? '응모권 보기' : '삭제하기';
    var busy = false, locked = false;

    function fail(text, lock) {
      setErr(err, text);
      input.setAttribute('aria-invalid', 'true');
      input.value = '';
      if (lock) { locked = true; input.disabled = true; ok.disabled = true; }
      else input.focus();
    }
    function submit() {
      if (busy || locked) return;
      var pw = input.value;
      if (!/^[0-9]{4}$/.test(pw)) { fail(MSG.pw); return; }
      busy = true; ok.disabled = true;
      rpc(isTicket ? 'nz_gb_ticket' : 'nz_gb_delete', { p_id: post.id, p_pw: pw }).then(function (res) {
        busy = false; ok.disabled = locked;
        if (res.ok) { closeDialog(); onDone(res); return; }
        if (res.error === 'wrong') fail(msgWrong(res.left));
        else if (res.error === 'locked') fail(MSG.locked, true);
        else if (res.error === 'pw') fail(MSG.pw);
        else { closeDialog(); onGone(res.error); } // gone(지워졌거나 숨김) · no_ticket(발표일 지남)
      }).catch(function () {
        busy = false; ok.disabled = false;
        setErr(err, MSG.net);
      });
    }
    ok.addEventListener('click', submit);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    input.addEventListener('input', function () {
      if (!locked) { setErr(err, ''); input.removeAttribute('aria-invalid'); }
    });
    box.querySelector('.nz-gb-pill').addEventListener('click', closeDialog);
    openDialog(box, trigger, input);
  }

  // ── 글 메뉴 (점 세 개) ──
  var menu = null;
  function closeMenu(focusBtn) {
    if (!menu) return;
    var m = menu; menu = null;
    if (m.box.parentNode) m.box.parentNode.removeChild(m.box);
    m.btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) m.btn.focus();
  }

  // 문서 전체 클릭·키 입력은 한 번만 등록 (열린 메뉴·창이 있을 때만 동작)
  document.addEventListener('click', function (e) {
    if (menu && !menu.box.contains(e.target) && !menu.btn.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (dlg) closeDialog(); else if (menu) closeMenu(true);
      return;
    }
    if (e.key !== 'Tab' || !dlg) return;
    // 창 안에서만 Tab이 돌게
    var f = Array.prototype.filter.call(dlg.box.querySelectorAll('button, input, a[href]'), function (n) { return !n.disabled; });
    if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg.box)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // ── 화면 ──
  function render(art) {
    var root = el('div', 'nz-gb-root');
    root.innerHTML = '<div class="nz-gb-head"></div>'
      + '<div class="nz-gb-done" role="status" hidden></div>'
      + '<form class="nz-gb-form" novalidate>'
      +   '<div class="nz-gb-form__title">글 남기기</div>'
      +   '<div class="nz-gb-group"><div class="nz-gb-row">'
      +     '<div class="nz-gb-group"><div class="nz-gb-labelrow"><label class="nz-gb-label" for="nz-gb-nick">닉네임</label><span class="nz-gb-help">최대 20자</span></div>'
      +       '<input class="nz-gb-in" id="nz-gb-nick" type="text" maxlength="20" autocomplete="off" placeholder="다락방에서 쓸 이름" aria-describedby="nz-gb-nick-err"></div>'
      +     '<div class="nz-gb-group"><label class="nz-gb-label" for="nz-gb-pw">비밀번호</label>'
      +       '<input class="nz-gb-in" id="nz-gb-pw" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="숫자 4자리" aria-describedby="nz-gb-pwf-err nz-gb-pw-help"></div>'
      +   '</div>'
      +   '<div class="nz-gb-err" id="nz-gb-nick-err" hidden></div>'
      +   '<div class="nz-gb-err" id="nz-gb-pwf-err" hidden></div>'
      +   '<div class="nz-gb-help" id="nz-gb-pw-help">비밀번호는 글을 지우거나 응모권을 다시 볼 때 써요.</div></div>'
      +   '<div class="nz-gb-group"><label class="nz-gb-label" for="nz-gb-body">내용</label>'
      +     '<textarea class="nz-gb-in" id="nz-gb-body" rows="5" placeholder="자유롭게 한마디 남겨 주세요" aria-describedby="nz-gb-body-err"></textarea>'
      +     '<div class="nz-gb-under"><div class="nz-gb-err" id="nz-gb-body-err" hidden></div><span class="nz-gb-count">0 / 500</span></div></div>'
      // 함정 칸: 사람 눈·화면 낭독기·Tab에는 안 보이고, 칸을 다 채우는 로봇만 채운다
      +   '<div class="nz-gb-trap" aria-hidden="true"><label>비워 두세요<input type="text" name="nz_gb_note" tabindex="-1" autocomplete="off"></label></div>'
      +   '<div class="nz-gb-err" role="alert" hidden></div>'
      +   '<div class="nz-gb-actions"><button type="submit" class="nz-gb-btn">등록하기</button></div>'
      + '</form>'
      + '<h2 class="nz-gb-h2">남겨진 글 <span class="nz-gb-h2__count"></span></h2>'
      + '<div class="nz-gb-list"></div>'
      + '<div class="nz-gb-state"></div>'
      + '<div class="nz-gb-morewrap" hidden><button type="button" class="nz-gb-pill">글 더 보기</button></div>';
    art.appendChild(root);

    var q = function (s) { return root.querySelector(s); };
    var form = q('.nz-gb-form'), nick = q('#nz-gb-nick'), pw = q('#nz-gb-pw'), body = q('#nz-gb-body');
    var trap = q('.nz-gb-trap input'), submitBtn = q('.nz-gb-actions .nz-gb-btn');
    var errNick = q('#nz-gb-nick-err'), errPw = q('#nz-gb-pwf-err'), errBody = q('#nz-gb-body-err');
    var errForm = q('.nz-gb-form > .nz-gb-err[role="alert"]');
    var count = q('.nz-gb-count'), done = q('.nz-gb-done');
    var list = q('.nz-gb-list'), stateBox = q('.nz-gb-state'), moreWrap = q('.nz-gb-morewrap');
    var countEl = q('.nz-gb-h2__count');
    var posts = {}, before = null, total = 0, loading = false, busy = false;

    // ── 맨 위: 뱃지 + 리드문 + 이벤트 정보 (서버가 알려준 기간에 맞춰) ──
    function applyPhase(phase) {
      root.setAttribute('data-phase', phase || 'unknown');
      var lead = LEAD[phase];
      q('.nz-gb-head').innerHTML = lead
        ? '<p class="notion-text nz-dn-lead"><span class="highlight-yellow">' + lead[0] + '</span><br>' + lead.slice(1).join('<br>') + '</p>'
          + '<div class="nz-gb-info">' + INFO[phase] + '</div>'
        : '<p class="notion-text nz-dn-lead">' + LEAD_NORMAL + '</p>'; // pre(시작 전)·post(발표 후)·응답 실패
      var hc = document.querySelector('.notion-header__content');
      var row = document.querySelector('.nz-gb-badgerow');
      if (lead && hc && !row) {
        row = el('div', 'nz-dn-head nz-gb-badgerow');
        row.appendChild(el('span', 'nz-dn-badge', '100나조 이벤트'));
        hc.insertBefore(row, hc.firstChild);
      } else if (!lead && row) {
        row.parentNode.removeChild(row);
      }
      if (phase === 'event') new Image().src = TICKET_IMG; // 등록 직후 응모권 창이 그림 없이 뜨지 않게 미리 받아 둔다
    }

    function showCount() { countEl.textContent = total > 0 ? String(total) : ''; }

    function itemEl(p) {
      var it = el('div', 'nz-gb-item');
      it.setAttribute('data-id', p.id);
      var head = el('div', 'nz-gb-item__head');
      head.appendChild(el('span', 'nz-gb-item__nick', p.nickname));
      head.appendChild(el('span', 'nz-gb-item__date', p.date));
      var more = el('button', 'nz-gb-more');
      more.type = 'button';
      more.setAttribute('aria-label', '글 메뉴');
      more.setAttribute('aria-haspopup', 'menu');
      more.setAttribute('aria-expanded', 'false');
      more.innerHTML = IC_DOTS;
      head.appendChild(more);
      it.appendChild(head);
      it.appendChild(el('div', 'nz-gb-item__body', p.content));
      if (p.reply) {
        // 운영자 답글 = 노트 번외 항목(왼쪽 기둥) 문법
        var ex = el('div', 'nz-dn-extra');
        var c = el('div', 'notion-callout__content');
        var h = el('h3', null, '몬빵');
        h.appendChild(el('span', 'nz-dn-extra__meta', '운영자' + (p.reply_date ? ' · ' + p.reply_date : '')));
        c.appendChild(h);
        c.appendChild(el('p', 'notion-text', p.reply));
        ex.appendChild(c);
        it.appendChild(ex);
      }
      posts[p.id] = p;
      return it;
    }

    function setState(kind) {
      stateBox.innerHTML = '';
      if (kind === 'loading') {
        stateBox.innerHTML = '<div class="nz-gb-skels" role="status" aria-label="글을 불러오는 중">'
          + [72, 46, 88].map(function (w) {
            return '<div class="nz-gb-skel"><span><i style="width:84px"></i><i style="width:64px"></i></span><i></i><i style="width:' + w + '%"></i></div>';
          }).join('') + '</div><div class="nz-gb-loading">글을 불러오는 중…</div>';
      } else if (kind === 'empty') {
        stateBox.innerHTML = '<div class="nz-gb-empty"><div class="nz-gb-empty__t">아직 남겨진 글이 없어요.</div>'
          + '<div class="nz-gb-empty__s">첫 글의 주인공이 되어 주세요.</div></div>';
      } else if (kind === 'fail') {
        stateBox.innerHTML = '<div class="nz-gb-fail" role="alert"><div class="nz-gb-fail__t">' + IC_ERR + '글을 불러오지 못했어요.</div>'
          + '<div class="nz-gb-fail__s">연결 상태를 확인하고 다시 시도해 주세요.</div>'
          + '<button type="button" class="nz-gb-pill">다시 불러오기</button></div>';
        stateBox.querySelector('.nz-gb-pill').addEventListener('click', load);
      }
    }

    // 목록 한 묶음 불러오기. 처음(before 없음)이면 기간 판정도 함께 받는다
    function load() {
      if (loading) return;
      loading = true;
      var first = before === null;
      moreWrap.hidden = true;
      setState('loading');
      rpc('nz_gb_list', { p_before: before, p_limit: PAGE_SIZE }).then(function (res) {
        loading = false;
        if (!root.isConnected) return;
        if (first) applyPhase(res.phase);
        total = res.total || 0;
        showCount();
        (res.posts || []).forEach(function (p) {
          if (!posts[p.id]) list.appendChild(itemEl(p));
          before = p.id;
        });
        moreWrap.hidden = !res.has_more;
        setState(list.children.length ? '' : 'empty');
      }).catch(function (e) {
        loading = false;
        console.warn('[나조토키] 방명록 목록 실패', e);
        if (!root.isConnected) return;
        if (first && !root.hasAttribute('data-phase')) applyPhase(null);
        setState('fail');
      });
    }
    moreWrap.querySelector('button').addEventListener('click', load);

    function removeItem(id) {
      var it = list.querySelector('.nz-gb-item[data-id="' + id + '"]');
      if (it) list.removeChild(it);
      delete posts[id];
      total = Math.max(0, total - 1);
      showCount();
      if (!list.children.length) { if (moreWrap.hidden) setState('empty'); else load(); }
    }

    // ── 글 메뉴 ──
    root.addEventListener('click', function (e) {
      var btn = e.target.closest('.nz-gb-more');
      if (!btn) return;
      var was = menu && menu.btn === btn;
      closeMenu();
      if (was) return;
      var p = posts[btn.closest('.nz-gb-item').getAttribute('data-id')];
      if (!p) return;
      var box = el('div', 'nz-gb-menu');
      box.setAttribute('role', 'menu');
      function add(icon, label, fn) {
        var b = el('button');
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        b.innerHTML = icon;
        b.appendChild(document.createTextNode(label));
        b.addEventListener('click', function () { closeMenu(); fn(); });
        box.appendChild(b);
      }
      if (p.has_ticket) add(IC_TICKET, '응모권 보기', function () {
        openPassword('ticket', p, btn, function (res) { openTicket(res.nickname, res.entry_no, btn); },
          function (why) { if (why === 'no_ticket') p.has_ticket = false; else removeItem(p.id); });
      });
      add(IC_TRASH, '삭제', function () {
        openPassword('delete', p, btn, function () { removeItem(p.id); }, function () { removeItem(p.id); });
      });
      btn.closest('.nz-gb-item').appendChild(box);
      btn.setAttribute('aria-expanded', 'true');
      menu = { box: box, btn: btn };
      box.firstChild.focus();
    });

    // ── 글쓰기 ──
    function showCounter() {
      var n = chars(body.value);
      count.textContent = n + ' / 500';
      count.classList.toggle('is-over', n > 500);
    }
    function fieldErr(input, box, text) {
      setErr(box, text);
      if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    [[nick, errNick], [pw, errPw], [body, errBody]].forEach(function (pair) {
      pair[0].addEventListener('input', function () { fieldErr(pair[0], pair[1], ''); setErr(errForm, ''); });
    });
    body.addEventListener('input', showCounter);

    function setBusy(on) {
      busy = on;
      nick.readOnly = pw.readOnly = body.readOnly = on;
      submitBtn.disabled = on;
      submitBtn.innerHTML = on ? '<span class="nz-gb-spin" aria-hidden="true"></span>등록 중…' : '등록하기';
    }

    // 서버 오류 코드 → 칸별 문구
    function showServerErr(res) {
      var e = res.error;
      if (e === 'nick') { fieldErr(nick, errNick, MSG.nick); nick.focus(); }
      else if (e === 'pw') { fieldErr(pw, errPw, MSG.pw); pw.focus(); }
      else if (e === 'content') { fieldErr(body, errBody, MSG.content); body.focus(); }
      else if (e === 'too_long') { fieldErr(body, errBody, msgTooLong(res.over)); body.focus(); }
      else if (e === 'link') { fieldErr(body, errBody, MSG.link); body.focus(); }
      else if (e === 'cooldown') setErr(errForm, MSG.cooldown);
      else setErr(errForm, MSG.net);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      done.hidden = true;
      setErr(errForm, '');
      // 빠른 안내용 검사 (서버와 같은 기준). 링크·1분 제한은 서버 응답으로만 안내
      var n = nick.value.replace(/[\x01-\x1F\x7F]/g, ' ').trim();
      var c = body.value.replace(/\r\n?/g, '\n').replace(/[\x01-\x09\x0B-\x1F\x7F]/g, ' ').replace(/^[ \n]+|[ \n]+$/g, '');
      var bad = [];
      if (!n.replace(BLANK, '') || chars(n) > 20) { fieldErr(nick, errNick, MSG.nick); bad.push(nick); }
      if (!/^[0-9]{4}$/.test(pw.value)) { fieldErr(pw, errPw, MSG.pw); bad.push(pw); }
      if (!c.replace(BLANK, '')) { fieldErr(body, errBody, MSG.content); bad.push(body); }
      else if (chars(c) > 500) { fieldErr(body, errBody, msgTooLong(chars(c) - 500)); bad.push(body); }
      if (bad.length) { bad[0].focus(); return; }

      setBusy(true);
      rpc('nz_gb_post', { p_nick: nick.value, p_pw: pw.value, p_content: body.value, p_trap: trap.value }).then(function (res) {
        setBusy(false);
        if (!root.isConnected) return;
        if (!res.ok) { showServerErr(res); return; }
        nick.value = pw.value = body.value = '';
        showCounter();
        if (res.id != null) { // 함정 칸이 채워진 요청은 id 없이 성공한 척만 한다
          list.insertBefore(itemEl(res), list.firstChild);
          total += 1;
          showCount();
          if (stateBox.querySelector('.nz-gb-empty')) setState('');
        }
        done.innerHTML = '<div class="nz-gb-done__msg">' + IC_OK + '글이 등록됐어요. 남겨주셔서 고마워요!</div>';
        if (res.entry_no != null) {
          var tk = el('button', 'nz-gb-btn', '응모권 보기');
          tk.type = 'button';
          tk.addEventListener('click', function () { openTicket(res.nickname, res.entry_no, tk); });
          done.appendChild(tk);
        }
        done.hidden = false;
        if (res.entry_no != null) openTicket(res.nickname, res.entry_no, done.querySelector('.nz-gb-btn'));
        else done.scrollIntoView({ block: 'center' });
      }).catch(function (e) {
        setBusy(false);
        console.warn('[나조토키] 방명록 등록 실패', e);
        setErr(errForm, MSG.net);
      });
    });

    load();
  }

  // 다른 페이지로 SPA 이동했을 때 남은 흔적 정리
  function cleanup() {
    closeMenu();
    closeDialog();
    document.querySelectorAll('.nz-gb-root, .nz-gb-badgerow').forEach(function (n) {
      n.parentNode.removeChild(n);
    });
  }

  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isGbPage()) { cleanup(); return; }
    var art = document.querySelector('article.notion-root');
    if (art && document.querySelector('.notion-header__content')) {
      if (!art.querySelector('.nz-gb-root')) render(art);
      return;
    }
    if (attempt < 40) setTimeout(function () { tryRender(attempt + 1); }, 200);
  }

  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();

/* ============================================================
 *  nz-pk — 오늘의 나조 뽑기 (slug: /nazo-pick)
 *  설계·시안: nazo-pick-prototype/ (저장소 밖 참고용. 구현계획-2026-12-03.md, src/template.html)
 *  아래 추천 규칙 블록(시작·끝 표식 사이)은 시안에서 글자 그대로 옮겼다. 숫자·식·순서는 몬빵과 하나씩 맞춘 값 → 바꾸기 전에 먼저 물을 것.
 *  검사: node nazo-pick-prototype/src/check.js superso_inject.<날짜>.js <뽑기 형식 데이터.json>
 *  노션 본문은 비워 두고 article 끝에 .nz-pk-root를 덧붙인다(원본 노드 제거·교체 없음). 데이터는 전부 textContent로 그린다.
 * ============================================================ */
(function () {
  'use strict';

  /* ENGINE-START : 질문과 추천 규칙. 화면과 무관한 순수 계산이라 따로 떼어 검사할 수 있다 */
  var YEN_TO_WON = 8.7; // 100엔 ≈ 870원 (나조 100작 지도와 같은 환율)
  var DIFF_LEVEL = { '아주 쉬움': 0, '쉬움': 1, '보통': 2, '어려움': 3, '아주 어려움': 4 };
  // 답별 언어접근성 하한. 리뷰의 점수 설명에 맞췄다: 4점대 "규칙만 번역하면 된다", 3.5 "아주 모르는 정도만 아니면", 2.8~3 "번역기와 함께라면"
  var LANG_MIN = { none: 3.8, little: 3.5, tool: 2.8, read: 0 };
  // 취향으로 기믹·문제·연출을 골랐으면 그 점수가 이 값 이상인 작품만 후보로 둔다. "골고루"는 거르지 않는다 (2026-12-04 몬빵 결정)
  var TASTE_MIN = 3.5;
  // 초 단위. 경계에 걸친 작품이 억울하게 빠지지 않도록 구간을 조금씩 겹쳐 둔다 (~85분 / 70분~3시간 40분 / 3시간 20분~)
  var TIME_RANGE = { short: [0, 5100], mid: [4200, 13200], long: [12000, Infinity] };
  // "많이 벗어남"의 기준. 시간은 구간 끝의 2.5배 밖, 예산은 상한의 2배 초과, 난이도는 두 단계 이상
  var FAR = { time: 2.5, budget: 2, diff: 2 };
  var FAR_PENALTY = 2;
  var DIFF_TARGET = { mild: [0, 1], mid: [2, 2], hot: [3, 4] };
  var BUDGET_CAP = { y1500: 1500, y3000: 3000 };
  var FREE_NEAR = 1000; // "무료"를 골라도 이 값 이하 유료 작품은 "무료는 아니에요"를 붙여 함께 보여 준다. 더 비싸면 "많이 벗어남" (2026-12-04 몬빵 결정)
  var WEIGHT = { time: 2, diff: 2, taste: 1.2, budget: 1.6 };
  var REC_BONUS = { '인생나조': 0.5, '강력추천': 0.35, '추천': 0, '괜찮음': -0.8, '음..': -1.6 };
  var ENTRY_BONUS = { none: 0.7, little: 0.7, tool: 0.35, read: 0 };   // 일본어 난이도를 낮게 고를수록 입문추천 표시를 더 쳐 준다
  var MISS_PENALTY = 0.8;   // 조건 하나를 벗어날 때마다 깎는 점수. 조건에 다 맞는 작품이 먼저 오게 한다
  // 같은 시리즈가 추천 3칸을 다 차지하지 않게, 시리즈마다 가장 점수 높은 한 작품만 남긴다
  var SERIES = [[/^sQuare mAze/, 'sqm'], [/HIRAMEKI TRUMP/, 'ht'], [/パズバコ/, 'pzb'], [/^カナロス/, 'kana'],
    [/^Premium One/, 'p1'], [/SCRAPPIES/, 'scr'], [/^謎の/, 'drink'], [/参加者限定/, 'limited']];

  var QUESTIONS = [
    { id: 'lang', cap: '일본어', title: '일본어 난이도는 어디까지 괜찮나요?', guide: '번역기를 쓴다고 보고, 번역에 품이 드는 정도로 나눴어요.', opts: [
      { id: 'none', label: '번역이 거의 필요 없는 정도', sub: '한국어 나조와, 규칙만 번역하면 되는 작품', chip: '번역 최소' },
      { id: 'little', label: '가끔 번역하면 되는 정도', sub: '히라가나와 쉬운 단어가 나오는 작품까지', chip: '번역 조금' },
      { id: 'tool', label: '번역할 게 많아도 괜찮아요', sub: '긴 지문도 하나하나 번역해 가며 푸는 작품까지', chip: '번역 많이' },
      { id: 'read', label: '일본어 실력이 필요해도 괜찮아요', sub: '번역기로는 버거운 작품, 듣기가 필요한 작품까지', chip: '제한 없음' }] },
    { id: 'time', cap: '시간', title: '시간은 얼마나 낼 수 있나요?', guide: '저와 나조메이트가 둘이 풀었을 때 기준 시간이에요. 혼자시거나 처음 플레이라면 이 시간보다 더 걸릴 수 있어요.', opts: [
      { id: 'short', label: '1시간 안팎', sub: '퇴근하고 가볍게', chip: '1시간' },
      { id: 'mid', label: '2~3시간', sub: '주말 오후에 느긋하게', chip: '2~3시간' },
      { id: 'long', label: '4시간 이상', sub: '작정하고 붙잡는 큰 작품', chip: '4시간+' },
      { id: 'any', label: '상관없어요', sub: '', chip: '무관' }] },
    { id: 'diff', cap: '난이도', title: '난이도는 어느 쪽이 좋나요?', guide: '공식 난이도가 아니라, 직접 풀어 보고 적은 체감 난이도예요.', opts: [
      { id: 'mild', label: '술술 풀리는 순한맛', sub: '막힘 없이 기분 좋게', chip: '순한맛' },
      { id: 'mid', label: '적당히 막히는 보통맛', sub: '가끔 멈춰서 고민하는 정도', chip: '보통맛' },
      { id: 'hot', label: '머리 싸매는 매운맛', sub: '오래 붙잡고 씨름하고 싶어요', chip: '매운맛' },
      { id: 'any', label: '상관없어요', sub: '', chip: '무관' }] },
    { id: 'taste', cap: '취향', title: '어떤 요소가 제일 끌리나요?', guide: '고른 항목의 리뷰 점수가 3.5 이상인 작품만 골라요.', opts: [
      { id: 'gim', label: '손으로 만지는 기믹', sub: '접고, 겹치고, 끼워 보는 장치', chip: '기믹' },
      { id: 'puz', label: '문제 푸는 맛', sub: '번뜩이는 문제가 줄줄이', chip: '문제' },
      { id: 'dir', label: '보는 맛', sub: '연출과 디자인, 분위기', chip: '연출' },
      { id: 'any', label: '골고루 좋아요', sub: '', chip: '골고루' }] },
    { id: 'budget', cap: '예산', title: '키트 값은 얼마까지 괜찮나요?', guide: '배송비를 뺀 키트 정가 기준이에요.', opts: [
      { id: 'free', label: '무료로 맛만 볼래요', sub: '무료 나조와 1,000엔 이하 작품', chip: '무료' },
      { id: 'y1500', label: '1,500엔까지', sub: '약 13,000원', chip: '1,500엔' },
      { id: 'y3000', label: '3,000엔까지', sub: '약 26,000원', chip: '3,000엔' },
      { id: 'any', label: '상관없어요', sub: '', chip: '무관' }] }
  ];

  function isHard(d) { return !!d.hard; }                            // 지금 새 상품으로 구하기 어려운 작품 (노션 「구하기 어려움」 체크, 2026-12-04)
  function isM4u(d) { return d.shop === '스크랩 미스터리 포유'; }       // 구독해야 살 수 있는 작품
  function norm(v) { return Math.max(0, Math.min(1, (v - 3) / 2)); } // 점수 3.0 → 0, 5.0 → 1
  function seriesOf(d) {
    for (var i = 0; i < SERIES.length; i++) if (SERIES[i][0].test(d.t)) return SERIES[i][1];
    return 'n' + d.n;
  }
  function log2(x) { return Math.log(x) / Math.LN2; }
  function fitTime(d, a) {
    var r = TIME_RANGE[a];
    if (!r) return { fit: 1, miss: null, far: false };
    var ratio = d.sec > r[1] ? d.sec / r[1] : d.sec < r[0] ? r[0] / d.sec : 1;
    if (ratio === 1) return { fit: 1, miss: null, far: false };
    return { fit: Math.max(0, 1 - log2(ratio) / 1.2), miss: d.sec > r[1] ? 'long' : 'short', far: ratio > FAR.time };
  }
  function fitDiff(d, a) {
    var t = DIFF_TARGET[a];
    if (!t) return { fit: 1, miss: null, far: false };
    var lv = DIFF_LEVEL[d.diff], gap = lv > t[1] ? lv - t[1] : lv < t[0] ? t[0] - lv : 0;
    if (!gap) return { fit: 1, miss: null, far: false };
    return { fit: [1, 0.45, 0.1, 0, 0][gap], miss: lv > t[1] ? 'harder' : 'easier', far: gap >= FAR.diff };
  }
  function fitTaste(d, a) {
    if (a === 'gim' || a === 'puz' || a === 'dir') return norm(d[a]);
    return (norm(d.gim) + norm(d.puz) + norm(d.dir)) / 3;
  }
  function fitBudget(d, a) {
    if (a === 'free') return d.free ? { fit: 1, miss: null, far: false } : { fit: 0, miss: 'notfree', far: !(d.price <= FREE_NEAR) };
    var cap = BUDGET_CAP[a];
    if (!cap || d.free) return { fit: 1, miss: null, far: false };
    if (d.price == null) return { fit: 0.5, miss: null, far: false };            // 가격 미확인
    if (d.price <= cap) return { fit: 1, miss: null, far: false };
    return { fit: Math.max(0, 1 - (d.price - cap) / cap), miss: 'over', far: d.price > cap * FAR.budget };
  }
  // ans = { lang, time, diff, taste, budget }. 공개된 리뷰 전부가 후보다.
  // 1) 일본어 답으로 거른다 (읽기 어려운 작품, 듣기 필수 작품 제외). 취향을 골랐으면 그 점수가 TASTE_MIN 미만인 작품도 뺀다
  // 2) 난이도·시간·예산에서 "많이 벗어난" 작품을 뺀다. 순한맛을 골랐는데 아주 어려운 작품이 나오는 일을 막는다
  // 3) 남은 작품을 점수로 줄 세운다. 3편이 안 남으면 예산 → 시간 순으로 2)를 풀어 준다. 난이도는 풀지 않고, 그래도 모자라면 남은 만큼만 보여 준다
  function recommend(all, ans) {
    var min = LANG_MIN[ans.lang] || 0;
    var tk = ans.taste === 'gim' || ans.taste === 'puz' || ans.taste === 'dir' ? ans.taste : null;
    var cand = all.filter(function (d) {
      return d.lang >= min && (!d.listen || ans.lang === 'read') && (!tk || d[tk] >= TASTE_MIN);
    }).map(function (d) {
      var t = fitTime(d, ans.time), f = fitDiff(d, ans.diff), b = fitBudget(d, ans.budget);
      var misses = (t.miss ? 1 : 0) + (f.miss ? 1 : 0) + (b.miss ? 1 : 0);
      var fars = (t.far ? 1 : 0) + (f.far ? 1 : 0) + (b.far ? 1 : 0);
      var s = WEIGHT.time * t.fit + WEIGHT.diff * f.fit + WEIGHT.taste * fitTaste(d, ans.taste) + WEIGHT.budget * b.fit
        - MISS_PENALTY * misses - FAR_PENALTY * fars
        + (d.sat - 3.5) * 0.6 + (REC_BONUS[d.rec] || 0)      // 만족도와 추천 등급
        + (d.entry ? ENTRY_BONUS[ans.lang] || 0 : 0)          // 입문추천 체크
        - (isHard(d) ? 1.2 : 0) - (isM4u(d) ? 0.25 : 0)       // 구하기 어려움, 구독 필요
        + (ans.lang === 'tool' ? (Math.min(d.lang, 4) - 2.8) * 0.4 : ans.lang === 'little' ? (Math.min(d.lang, 4) - 3.5) * 0.6 : 0); // 같은 값이면 읽기 쉬운 쪽
      return {
        d: d, score: s, misses: misses,
        miss: { time: t.miss && t.miss + (t.far ? '2' : ''), diff: f.miss && f.miss + (f.far ? '2' : ''), budget: b.miss && b.miss + (b.far ? '2' : '') },
        far: { time: t.far, diff: f.far, budget: b.far }
      };
    });
    cand.sort(function (a, b) { return b.score - a.score || b.d.sat - a.d.sat || a.d.n - b.d.n; });
    var steps = [['diff', 'time', 'budget'], ['diff', 'time'], ['diff']], scored, picks, i;
    for (i = 0; i < steps.length; i++) {
      scored = cand.filter(function (x) { return steps[i].every(function (k) { return !x.far[k]; }); });
      var seen = {};
      picks = [];
      scored.forEach(function (x) {
        var k = seriesOf(x.d);
        if (seen[k]) return;
        seen[k] = 1; picks.push(x);
      });
      if (picks.length >= 3) break;
    }
    return { picks: picks, scored: scored, kept: steps[Math.min(i, steps.length - 1)] };
  }
  // 랜덤순 후보. 추천 이상인 작품만 넣는다.
  // 조건에 다 맞는 작품이 6편 이상이면 그 안에서, 모자라면 조건 하나까지 벗어난 작품을 더하고, 그래도 모자라면 추천순 상위 6편 중 추천 이상인 것만
  function drawPool(res) {
    var good = res.scored.filter(function (x) { return x.d.rec !== '괜찮음' && x.d.rec !== '음..'; });
    var exact = good.filter(function (x) { return !x.misses; });
    if (exact.length >= 6) return { list: exact, kind: 'exact' };
    var near = good.filter(function (x) { return x.misses <= 1; });
    if (near.length >= 4) return { list: near, kind: 'near' };
    var top = res.picks.filter(function (x) { return good.indexOf(x) >= 0; }).slice(0, 6);
    return { list: top.length ? top : res.picks.slice(0, 6), kind: 'top' }; // 추천 이상이 3편 미만이면 그만큼만 (2026-12-04)
  }
  // 후보에서 3편을 무작위로 뽑는다. 방금 뽑혔던 작품(avoid)은 되도록 피하고, 같은 시리즈가 겹치지 않게 한다
  function drawThree(list, avoid, rnd) {
    var fresh = list.filter(function (x) { return avoid.indexOf(x.d.n) < 0; });
    var src = (fresh.length >= 3 ? fresh : list).slice(), i, j, t;
    for (i = src.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = src[i]; src[i] = src[j]; src[j] = t; }
    var out = [], seen = {};
    src.forEach(function (x) { var k = seriesOf(x.d); if (out.length < 3 && !seen[k]) { seen[k] = 1; out.push(x); } });
    src.forEach(function (x) { if (out.length < 3 && out.indexOf(x) < 0) out.push(x); });
    return out;
  }
  /* ENGINE-END */

  /* PK-DATA-START : SORT_DATA(nazo_data.json) → 시안의 데이터 형식. 화면과 무관한 순수 함수 */
  var PK_DIFF_NAME = [null, '아주 쉬움', '쉬움', '보통', '어려움', '아주 어려움'];
  function pickData(sd) {
    var out = [];
    Object.keys(sd || {}).forEach(function (t) {
      var e = sd[t];
      // 비공개(hidden)는 데이터를 받을 때 이미 뺐지만 여기서 한 번 더 거른다(이중 잠금).
      // 계산에 쓰는 칸이 빈 항목도 뺀다(나눗셈·정렬이 깨지지 않게)
      if (!e || e.hidden || !(e.sec > 0) || !PK_DIFF_NAME[e.diff] || e.language == null || e.satisfaction == null
        || !e.rating || e.gimmick == null || e.puzzle == null || e.design == null || !e.url) return;
      out.push({
        n: e.num, t: t, m: e.brand === 'SCRAP - Mystery For You' ? 'SCRAP 미포유' : (e.brand || ''),
        sec: e.sec, sat: e.satisfaction, rec: e.rating, line: e.quote || '', entry: e.beginner ? 1 : 0,
        diff: PK_DIFF_NAME[e.diff], slug: e.url.split('/').pop(),
        price: e.price == null ? null : e.price, free: e.price === 0 ? 1 : 0,   // 0 = 무료, 없음 = 가격 미확인
        lang: e.language, listen: e.listen ? 1 : 0, gim: e.gimmick, puz: e.puzzle, dir: e.design,
        shop: e.shop || '', reuse: e.reuse ? 1 : 0, hard: e.hard ? 1 : 0, cover: e.cover || ''
      });
    });
    return out.sort(function (a, b) { return a.n - b.n; });
  }
  /* PK-DATA-END */

  /* ---------- 표기 (시안 그대로) ---------- */
  function num(v) { return Math.round(v).toLocaleString('ko-KR'); }
  function dur(sec) {
    var m = Math.floor(sec / 60), h = Math.floor(m / 60), mm = m % 60;
    if (!h) return mm + '분';
    return h + '시간' + (mm ? ' ' + mm + '분' : '');
  }
  function won(yen) { return '약 ' + num(Math.round(yen * YEN_TO_WON / 1000) * 1000) + '원'; }
  var REC_CLASS = { '인생나조': 'life', '강력추천': 'strong', '추천': 'rec', '괜찮음': 'ok', '음..': 'meh' };
  var TASTE_LABEL = { gim: '기믹', puz: '문제', dir: '연출 · 디자인' };
  var MISS_TEXT = {
    long: '더 오래 걸려요', short: '더 금방 끝나요', long2: '훨씬 오래 걸려요', short2: '훨씬 금방 끝나요',
    harder: '조금 더 어려워요', easier: '조금 더 쉬워요', harder2: '훨씬 더 어려워요', easier2: '훨씬 더 쉬워요',
    notfree: '무료는 아니에요', notfree2: '1,000엔도 넘어요', over: '예산을 넘어요', over2: '예산을 크게 넘어요' // notfree2 = FREE_NEAR 초과("무료" 선택지가 약속한 "1,000엔 이하" 밖)
  };

  /* ---------- 화면 (시안 template.html의 구성을 옮김. 클래스는 nz-pk- 접두어, 데이터는 전부 textContent) ---------- */
  var SITE = '/nazotoki-reviews/';
  var LEMON = NZ_ASSET_BASE + 'assets/lemon.png';
  var HEAD = 3, MORE = 5;     // 처음 3편, "더 보기"를 누를 때마다 5편씩 (2026-12-23 몬빵 결정)
  var RANK_MIN = 6;           // 조건에 맞는 작품이 적어도 가까운 순서로 이만큼은 보여 준다
  // 조건을 하나까지만, 크게는 아니게 벗어난 작품 = "거의 맞는" 작품
  function isNear(x) { return x.misses <= 1 && !x.far.time && !x.far.budget; }
  // 추천순 목록: 앞 6편은 시리즈마다 한 편씩, 그 뒤에 나머지 "거의 맞는" 작품을 같은 시리즈까지 전부 점수 순으로 잇는다
  function rankList(res) {
    var head = res.picks.slice(0, RANK_MIN);
    return head.concat(res.scored.filter(function (x) { return isNear(x) && head.indexOf(x) < 0; }));
  }
  // 가안(몬빵 확인 전): 데이터를 못 받았을 때의 안내
  var FAIL_TEXT = '리뷰 데이터를 불러오지 못했어요. 잠시 뒤에 새로 고침해 주세요.';
  var DICE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5.2" cy="5.2" r="1.15" fill="currentColor"/><circle cx="8" cy="8" r="1.15" fill="currentColor"/><circle cx="10.8" cy="10.8" r="1.15" fill="currentColor"/></svg>';
  // 정적 뼈대만 innerHTML로 만든다 (데이터 없음)
  var SKELETON = '<p class="notion-text nz-dn-lead nz-pk-lead"><span class="nz-pk-lead__text">질문 다섯 개에 답하면<br><span class="nz-pk-n"></span>편의 다락방 리뷰 중 나조를 골라 드려요.</span></p>'
    + '<p class="nz-pk-fail" hidden></p>'
    + '<section class="nz-pk-quiz" aria-labelledby="nz-pk-q-title" hidden>'
    +   '<div class="nz-pk-prog"><ol class="nz-pk-dots" aria-hidden="true"><li></li><li></li><li></li><li></li><li></li></ol><p class="nz-pk-count"></p></div>'
    +   '<div class="nz-pk-qbox"><h2 class="nz-pk-h2" id="nz-pk-q-title" tabindex="-1"></h2><p class="nz-pk-guide"></p>'
    +     '<div class="nz-pk-opts" role="group" aria-labelledby="nz-pk-q-title"></div></div>'
    +   '<div class="nz-pk-nav"><button class="nz-pk-ghost nz-pk-back" type="button"></button></div>'
    + '</section>'
    + '<p class="nz-pk-shuffle" hidden><img src="' + LEMON + '" alt="" width="26" height="26"><span>다락방 리뷰 <span class="nz-pk-n"></span>편을 뒤적이는 중…</span></p>'
    + '<section class="nz-pk-result" aria-labelledby="nz-pk-r-title" hidden>'
    +   '<h2 class="nz-pk-sr" id="nz-pk-r-title" tabindex="-1">이 나조를 추천해요</h2>'
    +   '<div class="nz-pk-answers" role="group" aria-label="내가 고른 답"></div>'
    +   '<div class="nz-pk-modes" role="group" aria-label="보는 순서">'
    +     '<button class="nz-pk-tab" type="button" data-mode="rank" aria-pressed="true">추천순</button>'
    +     '<button class="nz-pk-tab" type="button" data-mode="draw" aria-pressed="false">' + DICE + '랜덤순</button></div>'
    +   '<div class="nz-pk-tools"><p class="nz-pk-note" aria-live="polite"></p>'
    +     '<button class="nz-pk-pick nz-pk-pick--sm nz-pk-redraw-top" type="button">' + DICE + '다시 뽑기</button></div>'
    +   '<ol class="nz-pk-picks"></ol>'
    +   '<button class="nz-pk-pick nz-pk-redraw" type="button">' + DICE + '다시 뽑기</button>'
    +   '<button class="nz-pk-more" type="button"><span class="nz-pk-more__label"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></button>'
    // ⓘ의 width·fill 속성은 CSS가 늦게 올 때(Pages 캐시가 JS와 엇갈릴 때) 그림이 커지거나 검게 칠해지지 않게 하는 안전값
    +   '<p class="nz-pk-foot"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="8" cy="8" r="6.3"/><path d="M8 7.2v3.6M8 5.1v.1"/></svg>플레이타임은 저와 나조메이트가 둘이서 푼 실측값이고, 점수와 추천도는 제 개인 의견을 반영했어요.</p>'
    +   '<div class="nz-pk-againrow"><button class="nz-pk-again" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5M4.6 1.6v3h3"/></svg>처음부터 다시 고르기</button></div>'
    +   '<a class="nz-pk-buy" href="/how-to-buy-nazotokis" target="_blank" rel="noopener"><span class="nz-pk-buy__text">'
    +     '<span class="nz-pk-buy__q">고른 나조를 어떻게 구할지 궁금하다면?</span>'
    +     '<span class="nz-pk-buy__go"><mark>나조 구매처 정보 글 읽기</mark><span class="nz-pk-buy__arrow" aria-hidden="true">→</span></span></span>'
    +     '<img class="nz-pk-buy__lemon" src="' + LEMON + '" alt="" width="46" height="46"></a>'
    + '</section>';

  var shuffleTimer = null;

  function isPickPage() {
    var p = location.pathname;
    try { p = decodeURIComponent(p); } catch (e) {}
    return p.replace(/\/$/, '') === '/nazo-pick';
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function replay(node, cls) { node.classList.remove(cls); void node.getBoundingClientRect(); node.classList.add(cls); }
  function optOf(q, id) { for (var i = 0; i < q.opts.length; i++) if (q.opts[i].id === id) return q.opts[i]; return null; }
  function navOffset() { // Super 상단 고정 메뉴에 가리지 않게, 보이는 만큼만 덜 올린다
    var nav = document.querySelector('.super-navbar');
    return nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
  }
  function pencil() { // "고쳐 쓰기"를 뜻하는 작은 연필 아이콘
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', 'M11.3 2.2l2.5 2.5-8.2 8.2-3.2.7.7-3.2z M9.7 3.8l2.5 2.5');
    svg.appendChild(path);
    return svg;
  }
  function numOf(x) { return x.d.n; }
  function track(ev, props) { try { if (window.umami && umami.track) umami.track(ev, props); } catch (e) {} } // 우마미 이벤트, 실패해도 화면엔 영향 없음

  function start(root, D) {
    var q = function (s) { return root.querySelector(s); };
    var state = { step: 0, ans: {}, editing: false, more: 0, mode: 'rank', drawn: [] };
    var last = null; // 마지막으로 계산한 추천 결과
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var quizEl = q('.nz-pk-quiz'), resultEl = q('.nz-pk-result'), shuffleEl = q('.nz-pk-shuffle');
    var dotsEl = q('.nz-pk-dots'), countEl = q('.nz-pk-count');
    var qBox = q('.nz-pk-qbox'), qTitle = q('#nz-pk-q-title'), qGuide = q('.nz-pk-guide');
    var optsEl = q('.nz-pk-opts'), backBtn = q('.nz-pk-back');
    var answersEl = q('.nz-pk-answers'), picksEl = q('.nz-pk-picks'), moreBtn = q('.nz-pk-more');
    var modesEl = q('.nz-pk-modes'), noteEl = q('.nz-pk-note'), redrawBtn = q('.nz-pk-redraw'), redrawTop = q('.nz-pk-redraw-top');
    var rTitle = q('#nz-pk-r-title');

    function toTop() {
      var top = root.getBoundingClientRect().top - navOffset();
      if (top < 0) window.scrollTo(0, window.pageYOffset + top);
    }

    /* ---------- 질문 화면 ---------- */
    function showQuestion() {
      var qq = QUESTIONS[state.step];
      quizEl.hidden = false; resultEl.hidden = true; shuffleEl.hidden = true;
      // 첫 답을 고른 뒤엔 소개 글자를 접고 밑줄만 남긴다(결과 화면까지 유지, "처음부터 다시"에서 되돌아옴): 폰에서 넷째 선택지·첫 카드가 그만큼 올라온다
      q('.nz-pk-lead').classList.toggle('nz-pk-lead--min', Object.keys(state.ans).length > 0);
      Array.prototype.forEach.call(dotsEl.children, function (li, i) {
        li.className = i === state.step ? 'is-now' : state.ans[QUESTIONS[i].id] ? 'is-done' : '';
      });
      countEl.textContent = '질문 ' + (state.step + 1) + ' / ' + QUESTIONS.length;
      qTitle.textContent = qq.title;
      qGuide.textContent = qq.guide;
      clear(optsEl);
      qq.opts.forEach(function (o) {
        var b = make('button', 'nz-pk-opt');
        b.type = 'button'; b.id = 'nz-pk-opt-' + qq.id + '-' + o.id;
        b.setAttribute('aria-pressed', state.ans[qq.id] === o.id ? 'true' : 'false');
        var text = make('span');
        text.appendChild(make('span', 'nz-pk-opt__label', o.label));
        if (o.sub) text.appendChild(make('span', 'nz-pk-opt__sub', o.sub));
        var go = make('span', 'nz-pk-opt__go', '→'); go.setAttribute('aria-hidden', 'true');
        b.appendChild(text); b.appendChild(go);
        b.addEventListener('click', function () { choose(qq.id, o.id); });
        optsEl.appendChild(b);
      });
      backBtn.hidden = !state.editing && state.step === 0;
      backBtn.textContent = state.editing ? '← 결과로 돌아가기' : '← 이전 질문';
      if (!reduce) replay(qBox, 'is-in');
      toTop();
    }
    function choose(qid, oid) {
      state.ans[qid] = oid;
      if (state.editing) { state.editing = false; showResult(false); return; }
      if (state.step < QUESTIONS.length - 1) { state.step += 1; showQuestion(); qTitle.focus({ preventScroll: true }); return; }
      showResult(true);
    }
    backBtn.addEventListener('click', function () {
      if (state.editing) { state.editing = false; showResult(false); return; }
      if (state.step > 0) { state.step -= 1; showQuestion(); }
    });

    /* ---------- 결과 화면 ---------- */
    function metaItem(dl, label, value, small, mark) {
      var w = make('div'), dd = make('dd');
      w.appendChild(make('dt', null, label));
      dd.appendChild(document.createTextNode(value));
      if (small) { dd.appendChild(document.createTextNode(' ')); dd.appendChild(make('small', null, small)); }
      if (mark) {
        var m = make('span', 'nz-pk-mark nz-pk-mark--' + mark, mark === 'ok' ? '✓' : '△');
        m.setAttribute('role', 'img');
        m.setAttribute('aria-label', mark === 'ok' ? '고른 조건에 맞음' : '고른 조건에서 벗어남');
        dd.appendChild(m);
      }
      w.appendChild(dd); dl.appendChild(w);
    }
    function markOf(answer, miss) { return answer === 'any' ? null : miss ? 'off' : 'ok'; }
    function priceText(d) {
      if (d.free) return ['무료', ''];
      if (d.price == null) return ['가격 미확인', ''];
      return [num(d.price) + '엔', isM4u(d) ? '구독 한 달 값' : won(d.price)];
    }
    function langBand(v) { // 언어접근성 숫자 옆에 붙이는 말. 일본어 질문과 같은 기준선·같은 이름이고, 맨 아래 단계만 따로 지은 이름("제한 없음"은 작품을 설명하는 말이 아니라서)
      var o = QUESTIONS[0].opts;
      return v >= LANG_MIN.none ? o[0].chip : v >= LANG_MIN.little ? o[1].chip : v >= LANG_MIN.tool ? o[2].chip : '실력 필요';
    }
    function cover(d) { // 커버 사진(작은 썸네일). 없거나 깨지면 레몬 자리표시
      var box = make('span', 'nz-pk-cover'), img = make('img');
      img.alt = '';
      function placeholder() { img.onerror = null; img.className = 'nz-pk-cover__ph'; img.width = 24; img.height = 24; img.src = LEMON; }
      if (d.cover) {
        img.className = 'nz-pk-cover__photo'; img.loading = 'lazy'; img.decoding = 'async'; img.width = 96; img.height = 96;
        img.onerror = placeholder;
        img.src = d.cover + '?width=192';
      } else placeholder();
      box.appendChild(img);
      return box;
    }
    function card(x, rank) { // rank: 추천순에서의 순서(0부터). 랜덤으로 뽑힌 카드는 null
      var top = rank === 0, drawn = rank == null;
      var d = x.d, a = state.ans, li = make('li', 'nz-pk-card' + (top ? ' nz-pk-card--top' : ''));
      if (!drawn) {
        var r = make('div', 'nz-pk-card__rank');
        if (top) r.appendChild(make('span', 'nz-pk-badge', x.misses ? '가장 가까워요' : '가장 잘 맞아요'));
        else r.appendChild(document.createTextNode((rank + 1) + '번째 후보'));
        li.appendChild(r);
      }

      var body = make('div', 'nz-pk-card__body');
      var text = make('div', 'nz-pk-card__text');
      text.appendChild(make('h3', 'nz-pk-card__title', d.t));
      if (d.line) text.appendChild(make('p', 'nz-pk-card__line', '“' + d.line.replace(/[“”]/g, '') + '”'));
      body.appendChild(cover(d)); body.appendChild(text); li.appendChild(body);

      var tagrow = make('div', 'nz-pk-card__tagrow');
      tagrow.appendChild(make('span', 'nz-pk-card__num', '#' + d.n));
      tagrow.appendChild(make('span', null, d.m));
      var tags = make('div', 'nz-pk-card__tags');
      tags.appendChild(make('span', 'nz-pk-rec nz2-rec--' + REC_CLASS[d.rec], d.rec)); // 색은 블로그 기존 평가 색
      [d.entry && '입문추천', d.listen && '듣기 필수', isM4u(d) && '미포유 구독', d.reuse && '재활용 가능']
        .forEach(function (label) { if (label) tags.appendChild(make('span', 'nz-pk-tag', label)); });
      tagrow.appendChild(tags); li.appendChild(tagrow);

      var dl = make('dl', 'nz-pk-card__meta'), p = priceText(d);
      metaItem(dl, '플레이타임', dur(d.sec), '', markOf(a.time, x.miss.time));
      metaItem(dl, '체감 난이도', d.diff, '', markOf(a.diff, x.miss.diff));
      metaItem(dl, '언어접근성', d.lang.toFixed(1) + ' / 5', langBand(d.lang), null);
      metaItem(dl, '키트 값', p[0], p[1], markOf(a.budget, x.miss.budget));
      if (TASTE_LABEL[a.taste]) metaItem(dl, TASTE_LABEL[a.taste] + ' 점수', '★' + d[a.taste].toFixed(1), '', null);
      if (d.shop) metaItem(dl, '구입처', d.shop, '', null);
      li.appendChild(dl);

      var misses = [x.miss.time, x.miss.diff, x.miss.budget].filter(Boolean).map(function (k) { return MISS_TEXT[k]; });
      li.appendChild(misses.length
        ? make('p', 'nz-pk-card__fit nz-pk-card__fit--off', '△ ' + misses.join(' · '))
        : make('p', 'nz-pk-card__fit nz-pk-card__fit--ok', '✓ 고른 조건에 모두 맞아요'));

      var link = make('a', 'nz-pk-cta' + (drawn || top ? '' : ' nz-pk-cta--quiet'), '리뷰 보기 →');
      link.href = SITE + d.slug; link.target = '_blank'; link.rel = 'noopener';
      link.setAttribute('aria-label', d.t + ' 리뷰 보기');
      link.addEventListener('click', function () { track('pick-review', { mode: drawn ? '랜덤순' : '추천순', rank: drawn ? 0 : rank + 1, nazo: '#' + d.n }); });
      li.appendChild(link);
      return li;
    }
    function renderAnswers() {
      clear(answersEl);
      QUESTIONS.forEach(function (qq, i) {
        var o = optOf(qq, state.ans[qq.id]);
        var b = make('button', 'nz-pk-ans');
        b.type = 'button'; b.id = 'nz-pk-ans-' + qq.id;
        b.setAttribute('aria-label', qq.title + ' ' + o.label + ' (다시 고르기)');
        var cap = make('span', 'nz-pk-ans__cap', qq.cap);
        cap.appendChild(pencil());
        b.appendChild(cap);
        b.appendChild(make('span', 'nz-pk-ans__val', o.chip));
        b.addEventListener('click', function () { state.editing = true; state.step = i; showQuestion(); qTitle.focus({ preventScroll: true }); });
        answersEl.appendChild(b);
      });
    }
    // 두 가지 순서: 추천순(조건에 잘 맞고 평가가 높은 순서, 기본) / 랜덤순(조건에 맞는 작품 중 무작위 3편)
    function renderResult(animate) {
      var draw = state.mode === 'draw';
      Array.prototype.forEach.call(modesEl.children, function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-mode') === state.mode ? 'true' : 'false');
      });
      rTitle.textContent = draw ? '이 나조가 뽑혔어요' : '이 나조를 추천해요';
      clear(picksEl);
      if (draw) {
        var pool = drawPool(last), byN = {};
        if (!state.drawn.length) state.drawn = drawThree(pool.list, [], Math.random).map(numOf);
        last.scored.forEach(function (x) { byN[x.d.n] = x; });
        state.drawn.forEach(function (n) { picksEl.appendChild(card(byN[n], null)); });
        // "추천작": 랜덤순 후보는 추천 등급 이상만이라 추천순 안내의 편수보다 적다. 같은 말에 다른 숫자가 붙지 않게 이유를 문장에 드러낸다.
        // "조건에"를 뺀 건 폭 때문: 옆에 다시 뽑기 버튼이 있어 360px에서 "3편이에 / 요."로 끊긴다. 빼면 예전 문장과 폭이 같다
        noteEl.textContent = (pool.kind === 'exact' ? '다 맞는 추천작 ' : pool.kind === 'near' ? '거의 맞는 추천작 ' : '가장 가까운 ')
          + pool.list.length + '편 중 ' + state.drawn.length + '편이에요.';
        redrawBtn.hidden = redrawTop.hidden = false;
        redrawBtn.disabled = redrawTop.disabled = pool.list.length <= 3;
        moreBtn.hidden = true;
      } else {
        var list = rankList(last), shown = HEAD + state.more * MORE;
        list.slice(0, shown).forEach(function (x, i) { picksEl.appendChild(card(x, i)); });
        // 편수는 조건을 하나까지만, 크게는 아니게 벗어난 작품만 센다(랜덤순의 "거의 맞는"과 같은 기준). 둘 이상 벗어난 작품까지 세면 "거의 맞는"이 과장이 된다
        // 순서는 조건 맞춤 + 평가라서 "평가가 높은 순서"라고만 쓰면 등급 딱지가 뒤집혀 보이는 카드와 어긋난다 → "잘 맞고 평가가 높은 순서"
        var exact = function (x) { return !x.misses; };
        var near = last.scored.filter(isNear).length;
        noteEl.textContent = !last.picks.some(exact) ? '조건에 다 맞는 작품이 없어서, 가장 가까운 순서로 보여 드려요.'
          : near < 3 ? '조건에 맞는 작품이 적어서, 가장 가까운 순서로 보여 드려요.'
          : '조건에 ' + (last.scored.every(exact) ? '다' : '거의') + ' 맞는 ' + near + '편 중 잘 맞고 평가가 높은 순서예요.';
        var left = list.length - shown, next = Math.min(MORE, left);
        moreBtn.hidden = left <= 0;
        q('.nz-pk-more__label').textContent = '다른 후보 ' + next + '개 더 보기' + (left > next ? ' (' + left + '편 남음)' : '');
        redrawBtn.hidden = redrawTop.hidden = true;
      }
      if (animate && !reduce) Array.prototype.forEach.call(picksEl.children, function (c, i) {
        c.style.animationDelay = (i * 70) + 'ms'; replay(c, 'is-in');
      });
    }
    function showResult(first) {
      state.more = 0; state.drawn = [];
      quizEl.hidden = true;
      function reveal() {
        shuffleTimer = null;
        shuffleEl.hidden = true; resultEl.hidden = false;
        last = recommend(D, state.ans);
        renderAnswers(); renderResult(true);
        if (first) { var ev = {}; QUESTIONS.forEach(function (qq) { ev[qq.id] = optOf(qq, state.ans[qq.id]).chip; }); track('pick-result', ev); }
        toTop();
        rTitle.focus({ preventScroll: true });
      }
      if (first && !reduce) { resultEl.hidden = true; shuffleEl.hidden = false; toTop(); shuffleTimer = setTimeout(reveal, 750); }
      else reveal();
    }
    Array.prototype.forEach.call(modesEl.children, function (b) {
      b.addEventListener('click', function () {
        var mode = b.getAttribute('data-mode');
        if (state.mode === mode) return;
        state.mode = mode; state.more = 0; renderResult(true);
      });
    });
    function redraw(btn) {
      state.drawn = drawThree(drawPool(last).list, state.drawn, Math.random).map(numOf); // 방금 뽑힌 3편은 되도록 빼고
      renderResult(true);
      if (!reduce) replay(btn, 'is-roll'); // 주사위가 반 바퀴 구른다
    }
    // 위쪽 작은 버튼: 새 카드가 바로 아래에 나오니 그 자리에서 계속 누를 수 있다
    redrawTop.addEventListener('click', function () { redraw(redrawTop); });
    // 아래쪽 버튼: 카드 3장을 다 읽고 누르는 자리라, 새 카드가 보이게 위로 올려 준다
    redrawBtn.addEventListener('click', function () {
      redraw(redrawBtn);
      var top = modesEl.getBoundingClientRect().top - navOffset();
      if (top < 0) window.scrollTo(0, window.pageYOffset + top - 12);
    });
    moreBtn.addEventListener('click', function () { state.more += 1; renderResult(false); });
    q('.nz-pk-buy').addEventListener('click', function () { track('pick-buy'); });
    q('.nz-pk-again').addEventListener('click', function () {
      state = { step: 0, ans: {}, editing: false, more: 0, mode: 'rank', drawn: [] };
      showQuestion(); qTitle.focus({ preventScroll: true });
    });

    showQuestion();
  }

  function render(art) {
    var root = make('div', 'nz-pk-root');
    root.innerHTML = SKELETON;
    art.appendChild(root);
    // 갤럭시는 손가락 기기인데도 "마우스 있음"으로 알려 탭한 선택지가 노랗게 남는다 → 실제 터치가 오면 hover 색을 끈다(CSS .nz-touch, 지도와 같은 방식)
    root.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') root.classList.add('nz-touch'); }, { passive: true });
    // 머리글: Super가 그린 제목 위에 뱃지 줄만 덧붙인다 (방명록과 같은 방식)
    var hc = document.querySelector('.notion-header__content');
    if (hc && !document.querySelector('.nz-pk-badgerow')) {
      var row = make('div', 'nz-dn-head nz-pk-badgerow');
      // "리뷰 목록" 버튼은 두지 않는다. 리뷰 모음 페이지(/nazotoki-reviews)로 보내고 싶지 않아서(몬빵 결정)
      row.innerHTML = '<span class="nz-dn-badge">다락방 리뷰 <span class="nz-pk-n"></span>편</span>';
      hc.insertBefore(row, hc.firstChild);
    }
    loadNazoData(function () {
      if (!root.isConnected) return; // 데이터를 기다리는 사이 다른 페이지로 갔다
      var D = pickData(SORT_DATA);   // 리뷰 수 n은 데이터에서 센다
      document.querySelectorAll('.nz-pk-n').forEach(function (e) { e.textContent = D.length; });
      root.setAttribute('data-ready', '');
      if (D.length) { start(root, D); return; }
      // 데이터를 못 받았을 때: 짧은 안내만
      var fail = root.querySelector('.nz-pk-fail'), badge = document.querySelector('.nz-pk-badgerow .nz-dn-badge');
      root.querySelector('.nz-pk-lead').hidden = root.querySelector('.nz-pk-foot').hidden = true;
      if (badge) badge.hidden = true;
      fail.textContent = FAIL_TEXT;
      fail.hidden = false;
    });
  }

  // 다른 페이지로 SPA 이동했을 때 남은 흔적 정리
  function cleanup() {
    clearTimeout(shuffleTimer); shuffleTimer = null;
    document.querySelectorAll('.nz-pk-root, .nz-pk-badgerow').forEach(function (n) {
      n.parentNode.removeChild(n);
    });
  }

  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isPickPage()) { cleanup(); return; }
    var art = document.querySelector('article.notion-root');
    if (art && document.querySelector('.notion-header__content')) {
      if (!art.querySelector('.nz-pk-root')) render(art);
      return;
    }
    if (attempt < 40) setTimeout(function () { tryRender(attempt + 1); }, 200);
  }

  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();

/* ============================================================
 *  nz-map — 나조 100작 지도 (slug: /darakbang-note/100nazo-chart)
 *  명세·시안: nazo100-map-prototype/ (나조100작지도-명세-2026-12-02.md, src/template_b.html = 치수·색·동작의 기준)
 *  종이 시트·머리글(뱃지·날짜·제목)·리드는 nz-dn(공통 노트 장식)이 그린 것을 그대로 쓰고, 리드 바로 뒤에 .nz-map-root를 덧붙인다
 *  (원본 노드 제거·교체 없음). 데이터는 data/nazo100-map.json(100작 고정 스냅샷)이고 화면에는 전부 textContent로 넣는다.
 *  데이터 한 줄: [N번째, 이름, 제작사[], 실제 소요시간(초), 만족도, 클리어 날짜, 추천여부, 한줄평, 입문추천(0/1),
 *                 체감 난이도, 참여 인원, 리뷰 슬러그, 정가(엔, 0=무료), 언어접근성, 듣기 필요(0/1), 커버 주소(assets.super.so)]
 * ============================================================ */
(function () {
  'use strict';

  var DATA_URL = NZ_ASSET_BASE + 'data/nazo100-map.json';
  var SITE = '/nazotoki-reviews/';
  var LEMON = NZ_ASSET_BASE + 'assets/lemon.png';
  var EVENT_END = Date.parse('2026-12-13T23:59:59+09:00'); // 100나조 방명록 이벤트 마감(한국 시간). 지나면 안내 박스를 그리지 않고 자리를 비운다
  var ESCAPE_WON = 24000;                                  // 방탈출 1시간 값: 70분 28,000원을 60분으로 환산
  var ESCAPE_YEN = Math.round(ESCAPE_WON / 8.7 / 10) * 10; // 100엔≈870원으로 환산하면 약 2,760엔
  var LANG_EASY = 3.5;                                     // 언어접근성이 이 값 이상이면 "언어 장벽 낮음"
  var COLOR = { entry: 'var(--series-entry)', etc: 'var(--series-etc)' };
  // 독자 기준 조건. 여러 개를 켜면 모두 만족하는 작품만 남는다
  var FILTERS = [
    { id: 'entry', label: '입문추천', color: COLOR.entry, test: function (d) { return d.entry; } },
    { id: 'strong', label: '강력추천 이상', test: function (d) { return d.rec === '인생나조' || d.rec === '강력추천'; } },
    { id: 'lang', label: '언어 장벽 낮음', test: function (d) { return d.lang >= LANG_EASY; } }
  ];
  var MAKER_KO = { 'SCRAP - Mystery For You': 'SCRAP 미포유' };
  var REC_CLASS = { '인생나조': 'life', '강력추천': 'strong', '추천': 'rec', '괜찮음': 'ok', '음..': 'meh' }; // 색은 블로그 기존 평가 색(.nz2-rec--*)
  var WINDOW = 20;    // 여정 탭: 최근 20작 평균선
  var LIST_HEAD = 10; // 목록은 처음 10줄, 나머지는 펼치기
  var SAT_MIN = 2.3, SAT_MAX = 5.2;
  var M = { l: 30, r: 12, t: 28, b: 46 };
  var NS = 'http://www.w3.org/2000/svg';
  var DICE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5.2" cy="5.2" r="1.15" fill="currentColor"/><circle cx="8" cy="8" r="1.15" fill="currentColor"/><circle cx="10.8" cy="10.8" r="1.15" fill="currentColor"/></svg>';

  // 정적 뼈대만 innerHTML로 만든다 (데이터 없음)
  var SKELETON = '<p class="nz-map-fail" hidden>지도 데이터를 불러오지 못했어요. 잠시 뒤에 새로 고침해 주세요.</p>'
    + '<div class="nz-map-body" hidden>'
    + '<section aria-label="나조 100작 지도">'
    +   '<div class="nz-map-tabs" role="group" aria-label="보는 방식">'
    +     '<button class="nz-map-tab" type="button" data-view="volume" aria-pressed="true">플레이타임</button>'
    +     '<button class="nz-map-tab" type="button" data-view="cost" aria-pressed="false">가성비</button>'
    +     '<button class="nz-map-tab" type="button" data-view="lang" aria-pressed="false">언어 장벽</button>'
    +     '<button class="nz-map-tab" type="button" data-view="journey" aria-pressed="false">여정</button>'
    +   '</div>'
    +   '<h2 class="nz-map-h2" id="nz-map-view-title"></h2>'
    +   '<p class="nz-map-guide"></p>'
    +   '<div class="nz-map-chips" role="group" aria-label="조건으로 좁혀 보기"></div>'
    +   '<div class="nz-map-chart" tabindex="0" role="group" aria-label="나조 100작 산점도. 좌우 화살표 키로 점을 옮겨 가며 볼 수 있고, 같은 내용이 아래 목록에 있습니다.">'
    +     '<svg class="nz-map-svg" role="img" aria-labelledby="nz-map-view-title"></svg>'
    +     '<div class="nz-map-tip" hidden><strong></strong><span></span></div>'
    +   '</div>'
    +   '<ul class="nz-map-keys"></ul>'
    +   '<p class="nz-map-note" hidden></p>'
    +   '<div class="nz-map-pick-row"><button class="nz-map-pick" type="button">' + DICE + '랜덤 뽑기</button></div>'
    +   '<div class="nz-map-card" aria-live="polite">'
    +     '<div class="nz-map-card__body">'
    +       '<a class="nz-map-card__cover" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">'
    +         '<img class="nz-map-card__cover-img" alt="" width="256" height="256" hidden>'
    +         '<img class="nz-map-card__cover-none" src="' + LEMON + '" alt="" width="28" height="28">'
    +       '</a>'
    +       '<div class="nz-map-card__text"><h3 class="nz-map-card__title"></h3><p class="nz-map-card__line"></p></div>'
    +     '</div>'
    +     '<div class="nz-map-card__tagrow"><span class="nz-map-card__num"></span><span class="nz-map-card__maker"></span>'
    +       '<div class="nz-map-card__tags"></div><span class="nz-map-card__date"></span></div>'
    +     '<dl class="nz-map-card__meta"></dl>'
    +     '<div class="nz-map-card__actions">'
    +       '<button class="nz-map-step" type="button" data-step="-1" aria-label="왼쪽 점으로">← 이전</button>'
    +       '<a class="nz-map-cta nz-map-card__go" target="_blank" rel="noopener">리뷰 보기 →</a>'
    +       '<button class="nz-map-step" type="button" data-step="1" aria-label="오른쪽 점으로">다음 →</button>'
    +     '</div>'
    +   '</div>'
    + '</section>'
    + '<section class="nz-map-list" aria-labelledby="nz-map-list-title">'
    +   '<h2 class="nz-map-h2" id="nz-map-list-title"></h2>'
    +   '<p class="nz-map-text"></p>'
    +   '<ol class="nz-map-rows"></ol>'
    +   '<button class="nz-map-more" type="button" aria-expanded="false"></button>'
    + '</section>'
    + '</div>';
  var EVENT_BOX = '<aside class="nz-map-event" aria-label="100나조 기념 이벤트">'
    + '<span class="nz-map-badge">100나조 이벤트</span>'
    + '<p class="nz-map-event__title"><mark>방명록에 한마디 남기면 추첨으로 나조를 선물해요</mark></p>'
    + '<p class="nz-map-event__meta">12월 13일(일)까지 · 5명 추첨<br>응모 방법은 방명록 안내에 있어요</p>'
    + '<a class="nz-map-cta" href="/guestbook" target="_blank" rel="noopener">방명록 가기 →</a>'
    + '</aside>';

  var loading = null; // 데이터 요청은 한 번만 (SPA로 다시 들어와도 재사용)
  var current = null; // 지금 그려진 지도 { setView, stop }

  function isMapPage() {
    var p = location.pathname;
    try { p = decodeURIComponent(p); } catch (e) {}
    return p.replace(/\/$/, '') === '/darakbang-note/100nazo-chart';
  }
  function track(ev, props) { try { if (window.umami && umami.track) umami.track(ev, props); } catch (e) {} } // 우마미 이벤트, 실패해도 화면엔 영향 없음
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svgEl(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function move(node, x, y) { node.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
  function replay(node, cls) { node.classList.remove(cls); void node.getBoundingClientRect(); node.classList.add(cls); } // 같은 애니메이션을 다시 튼다
  function starPath(R, r) {
    var p = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R;
      p += (i ? 'L' : 'M') + (rad * Math.cos(a)).toFixed(2) + ',' + (rad * Math.sin(a)).toFixed(2);
    }
    return p + 'Z';
  }

  /* ---------- 숫자 계산·표기 ---------- */
  function mean(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
  function median(a) {
    var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function num(v) { return Math.round(v).toLocaleString('ko-KR'); }
  function star(v) { return '★' + v.toFixed(1); }
  function dur(sec) {
    var m = Math.floor(sec / 60), h = Math.floor(m / 60), mm = m % 60;
    if (!h) return mm + '분';
    return h + '시간' + (mm ? ' ' + mm + '분' : '');
  }
  function hoursPhrase(h) { var r = Math.round(h * 2) / 2, f = Math.floor(r); return f + '시간' + (r > f ? ' 반' : ''); }
  function dateLong(s) { var p = s.split('-'); return p[0] + '. ' + (+p[1]) + '. ' + (+p[2]); }
  function dateShort(s) { var p = s.split('-'); return (+p[1]) + '월 ' + (+p[2]) + '일'; }

  function start(root, rows) {
    var q = function (s) { return root.querySelector(s); };
    // 갤럭시는 손가락 기기인데도 "마우스 있음(hover: hover)"으로 알려 탭한 버튼이 노랗게 남는다 → 실제 터치가 오면 hover 색을 끈다(CSS .nz-touch)
    root.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') root.classList.add('nz-touch'); }, { passive: true });
    var D = rows.map(function (r) {
      var hours = r[3] / 3600;
      return {
        n: r[0], title: r[1],
        maker: r[2].map(function (m) { return MAKER_KO[m] || m; }).join(' × '),
        g: r[8] ? 'entry' : 'etc', sec: r[3], hours: hours, sat: r[4], date: r[5], rec: r[6], line: r[7],
        entry: !!r[8], diff: r[9], url: SITE + r[11], price: r[12], lang: r[13], listen: !!r[14], cover: r[15] || '',
        // 키트 1개 값 ÷ 실제로 걸린 시간. 키트는 혼자 사서 푸는 게 기본이라 인원수로 나누지 않는다. 무료(0)는 차트에서 뺀다
        cph: r[12] ? r[12] / hours : null
      };
    });
    var BY_N = {};
    D.forEach(function (d) { BY_N[d.n] = d; });
    var LAST = D.length; // 100번째 나조 (별 모양)
    var sats = D.map(function (d) { return d.sat; });
    var MEDIAN_SAT = median(sats);
    var priced = D.filter(function (d) { return d.cph != null; });
    var medianCost = median(priced.map(function (d) { return d.cph; }));
    var freeCount = D.filter(function (d) { return d.price === 0; }).length;
    // 최근 20작 이동 평균 (20작이 다 찬 #20부터 그린다). D는 N번째 순서
    var AVG = D.map(function (d, i) { return i < WINDOW - 1 ? null : mean(sats.slice(i - WINDOW + 1, i + 1)); });
    function noPrice(d) { return d.price === 0 ? '무료' : '가격 미확인'; }

    /* ---------- 뷰 정의 ---------- */
    var VIEWS = {
      journey: {
        label: '여정',
        title: '첫 나조부터 100번째까지',
        guide: '세로축은 만족도, 가로축은 플레이한 순서예요.',
        axis: '플레이한 순서',
        x: function (d) { return d.n; }, log: false, dom: [-1, 102],
        ticks: [1, 25, 50, 75, 100],
        tick: function (v) { return '#' + v; },
        sub: function (v) { return (+BY_N[v].date.split('-')[1]) + '월'; },
        order: function (a, b) { return a.n - b.n; },
        listOrder: function (a, b) { return b.n - a.n; },
        listDesc: '최근에 푼 순서예요. 줄을 누르면 리뷰가 열려요.',
        rank: function (d) { return '#' + d.n; },
        val: function (d) { return dateShort(d.date); },
        tip: function (d) { return star(d.sat) + ' · ' + dur(d.sec); }
      },
      cost: {
        label: '가성비',
        title: '방탈출 1시간 값이면 나조는 ' + hoursPhrase(ESCAPE_YEN / medianCost), // 숫자는 데이터에서 계산한다
        guide: '세로축은 만족도, 가로축은 키트별 시간당 금액이에요.',
        axis: '키트 1개 기준 시간당 비용 (엔 · 로그 눈금)',
        x: function (d) { return d.cph; }, log: true, dom: [90, 6500],
        ticks: [100, 200, 500, 1000, 2000, 5000],
        tick: function (v) { return num(v); },
        order: function (a, b) { return a.cph - b.cph; },
        listOrder: function (a, b) {
          if (a.cph == null || b.cph == null) return (a.cph == null) - (b.cph == null) || b.n - a.n;
          return a.cph - b.cph;
        },
        listDesc: '시간당 비용이 낮은 순서예요. 무료 작품은 맨 아래에 모았어요.',
        rank: function (d, i) { return d.cph == null ? '–' : String(i + 1); },
        val: function (d) { return d.cph == null ? noPrice(d) : num(d.cph) + '엔'; },
        tip: function (d) { return star(d.sat) + ' · 시간당 ' + num(d.cph) + '엔'; }
      },
      volume: {
        label: '플레이타임',
        title: '오래 걸리는 나조가 더 재밌을까?',
        guide: '세로축은 만족도, 가로축은 실측 플레이타임이에요.',
        axis: '실측 플레이타임 (시간 · 로그 눈금)',
        x: function (d) { return d.hours; }, log: true, dom: [0.42, 46],
        ticks: [0.5, 1, 2, 4, 8, 16, 32],
        tick: function (v) { return String(v); },
        order: function (a, b) { return a.sec - b.sec; },
        listOrder: function (a, b) { return b.sec - a.sec; },
        listDesc: '플레이타임이 긴 순서예요. 줄을 누르면 리뷰가 열려요.',
        rank: function (d, i) { return String(i + 1); },
        val: function (d) { return dur(d.sec); },
        tip: function (d) { return star(d.sat) + ' · ' + dur(d.sec); }
      },
      lang: {
        label: '언어 장벽',
        title: '일본어가 어려워도 재밌을까?',
        guide: '세로축은 만족도, 가로축은 언어접근성이에요.',
        axis: '언어접근성 (5점 만점)',
        ends: ['← 장벽 높음', '장벽 낮음 →'],
        x: function (d) { return d.lang; }, log: false, dom: [1.25, 5.25],
        ticks: [2, 3, 4, 5],
        tick: function (v) { return String(v); },
        spread: true, // 점수가 0.1 단위라 같은 자리에 포개지는 점이 있다
        order: function (a, b) { return a.lang - b.lang || a.sat - b.sat || a.n - b.n; },
        listOrder: function (a, b) { return b.lang - a.lang || b.sat - a.sat || b.n - a.n; },
        listDesc: '언어 장벽이 낮은 순서예요. 줄을 누르면 리뷰가 열려요.',
        rank: function (d, i) { return String(i + 1); },
        val: function (d) { return '언어 ' + d.lang.toFixed(1); },
        tip: function (d) { return star(d.sat) + ' · 언어접근성 ' + d.lang.toFixed(1); }
      }
    };

    var state = { view: 'volume', on: {}, sel: LAST, expanded: false };
    function visible(d) { return state.view !== 'cost' || d.cph != null; }
    function matches(d) { return FILTERS.every(function (f) { return !state.on[f.id] || f.test(d); }); }
    function anyFilter() { return FILTERS.some(function (f) { return state.on[f.id]; }); }
    function active(d) { return visible(d) && matches(d); }
    function reviewClick(n, from) { track('map-review', { nazo: '#' + n, from: from, view: VIEWS[state.view].label }); }

    /* ---------- 조건 칩 (입문추천 칩은 점 색 범례를 겸한다) ---------- */
    var chipsEl = q('.nz-map-chips');
    FILTERS.forEach(function (f) {
      var b = make('button', 'nz-map-chip');
      b.type = 'button'; b.dataset.filter = f.id; b.setAttribute('aria-pressed', 'false');
      if (f.color) { var i = make('i'); i.style.background = f.color; b.appendChild(i); }
      b.appendChild(document.createTextNode(f.label));
      b.appendChild(make('b', null, String(D.filter(f.test).length)));
      b.addEventListener('click', function () { state.on[f.id] = !state.on[f.id]; renderAll(true); });
      chipsEl.appendChild(b);
    });

    /* ---------- 차트 ---------- */
    var chartEl = q('.nz-map-chart'), svg = q('.nz-map-svg'), tip = q('.nz-map-tip');
    var gGrid = svgEl('g', { 'class': 'nz-map-grid' }, svg);
    var gAxis = svgEl('g', {}, svg);
    var gRef = svgEl('g', {}, svg);
    var gDots = svgEl('g', {}, svg);
    var avgHalo = svgEl('path', { 'class': 'nz-map-avg nz-map-avg--halo' }, svg);
    var avgLine = svgEl('path', { 'class': 'nz-map-avg nz-map-avg--line' }, svg);
    var cursor = svgEl('circle', { 'class': 'nz-map-cursor', r: 10 }, svg);
    var lblFirst = svgEl('text', { 'class': 'nz-map-lbl', x: 9, y: -9 }, svg);
    lblFirst.textContent = '#1';
    var lblLast = svgEl('text', { 'class': 'nz-map-lbl', x: -11, y: -9, 'text-anchor': 'end' }, svg);
    lblLast.textContent = '#' + LAST;
    D.forEach(function (d) {
      var g = svgEl('g', { 'class': 'nz-map-dot' }, gDots);
      if (d.n === LAST) svgEl('path', { 'class': 'nz-map-mark', d: starPath(9.5, 4.4), fill: COLOR[d.g] }, g);
      else svgEl('circle', { 'class': 'nz-map-mark', r: 5, fill: COLOR[d.g] }, g);
      d.el = g; d.px = 0; d.py = 0;
    });

    var W = 0, H = 0;
    function Y(s) { return M.t + (SAT_MAX - s) / (SAT_MAX - SAT_MIN) * (H - M.t - M.b); }
    function scaleX(v) {
      var a = v.dom[0], b = v.dom[1], pw = W - M.l - M.r;
      return function (x) {
        var t = v.log ? (Math.log(x) - Math.log(a)) / (Math.log(b) - Math.log(a)) : (x - a) / (b - a);
        return M.l + t * pw;
      };
    }

    // 포개진 점을 가까운 빈자리로 조금 옮긴다. 만족도가 높은 점부터 제자리에 놓고,
    // 뒤에 오는 점은 제자리에서 가까운 순서로 빈자리를 찾는다 (옮기는 거리는 reach 이내)
    function spread() {
      var gap = W < 560 ? 6.5 : 10.5, reach = W < 560 ? 9 : 12, cand = [];
      for (var dx = -reach; dx <= reach; dx += 1.5) {
        for (var dy = -reach; dy <= reach; dy += 1.5) {
          var qq = dx * dx + dy * dy;
          if (qq <= reach * reach) cand.push([dx, dy, qq]);
        }
      }
      cand.sort(function (a, b) { return a[2] - b[2]; });
      var placed = [];
      D.filter(visible).sort(function (a, b) { return b.sat - a.sat || a.n - b.n; }).forEach(function (d) {
        var best = null, bestNear = -1;
        for (var i = 0; i < cand.length; i++) {
          var x = d.px + cand[i][0], y = d.py + cand[i][1], near = Infinity;
          for (var j = 0; j < placed.length; j++) {
            var ex = placed[j][0] - x, ey = placed[j][1] - y, e = ex * ex + ey * ey;
            if (e < near) near = e;
          }
          if (near >= gap * gap) { best = [x, y]; break; }
          if (near > bestNear) { bestNear = near; best = [x, y]; }
        }
        d.px = best[0]; d.py = best[1]; placed.push(best);
      });
    }

    function layout(animate) {
      var v = VIEWS[state.view];
      W = Math.max(280, Math.round(chartEl.clientWidth));
      H = W < 560 ? 400 : 460;
      svg.classList.toggle('nz-map-no-anim', !animate);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      var X = scaleX(v), base = H - M.b;

      // 가로 눈금선과 세로축 숫자
      clear(gGrid);
      for (var s = 2.5; s <= 5.01; s += 0.5) {
        svgEl('line', { x1: M.l, x2: W - M.r, y1: Y(s), y2: Y(s) }, gGrid);
        svgEl('text', { 'class': 'nz-map-tick', x: M.l - 7, y: Y(s) + 4, 'text-anchor': 'end' }, gGrid).textContent = s.toFixed(1);
      }
      svgEl('text', { 'class': 'nz-map-axis', x: 0, y: 12 }, gGrid).textContent = '만족도';

      // 가로축
      clear(gAxis);
      svgEl('line', { 'class': 'nz-map-base', x1: M.l, x2: W - M.r, y1: base, y2: base }, gAxis);
      v.ticks.forEach(function (t) {
        var x = X(t);
        svgEl('line', { 'class': 'nz-map-base', x1: x, x2: x, y1: base, y2: base + 4 }, gAxis);
        svgEl('text', { 'class': 'nz-map-tick', x: x, y: base + 17, 'text-anchor': 'middle' }, gAxis).textContent = v.tick(t);
        if (v.sub) svgEl('text', { 'class': 'nz-map-tick nz-map-tick--sub', x: x, y: base + 30, 'text-anchor': 'middle' }, gAxis).textContent = v.sub(t);
      });
      if (v.ends) {
        svgEl('text', { 'class': 'nz-map-tick nz-map-tick--sub', x: M.l, y: base + 31, 'text-anchor': 'start' }, gAxis).textContent = v.ends[0];
        svgEl('text', { 'class': 'nz-map-tick nz-map-tick--sub', x: W - M.r, y: base + 31, 'text-anchor': 'end' }, gAxis).textContent = v.ends[1];
      }
      svgEl('text', { 'class': 'nz-map-axis', x: M.l + (W - M.l - M.r) / 2, y: H - 2, 'text-anchor': 'middle' }, gAxis).textContent = v.axis;

      // 기준선: 만족도 중앙값, 가성비 뷰에서는 방탈출 값
      clear(gRef);
      svgEl('line', { 'class': 'nz-map-ref', x1: M.l, x2: W - M.r, y1: Y(MEDIAN_SAT), y2: Y(MEDIAN_SAT) }, gRef);
      if (state.view === 'cost') {
        var ex = X(ESCAPE_YEN);
        svgEl('line', { 'class': 'nz-map-ref', x1: ex, x2: ex, y1: M.t - 6, y2: base }, gRef);
        svgEl('text', { 'class': 'nz-map-ref-label', x: ex - 6, y: 12, 'text-anchor': 'end' }, gRef).textContent =
          '방탈출 1시간 ≈ ' + num(ESCAPE_WON) + '원 (' + num(ESCAPE_YEN) + '엔)';
      }

      // 최근 20작 평균선 (여정 뷰에서만)
      var path = '';
      if (state.view === 'journey') {
        D.forEach(function (d, i) {
          if (AVG[i] != null) path += (path ? 'L' : 'M') + X(d.n).toFixed(1) + ',' + Y(AVG[i]).toFixed(1);
        });
        avgHalo.setAttribute('d', path); avgLine.setAttribute('d', path);
      }
      avgHalo.style.opacity = avgLine.style.opacity = state.view === 'journey' ? (anyFilter() ? .25 : 1) : 0;

      // 점
      D.forEach(function (d) {
        if (visible(d)) d.px = X(v.x(d));
        else if (!d.px) d.px = X(v.dom[1]);
        d.py = Y(d.sat);
      });
      if (v.spread) spread();
      D.forEach(function (d) {
        var vis = visible(d);
        move(d.el, d.px, d.py);
        d.el.classList.toggle('is-hidden', !vis);
        d.el.classList.toggle('is-dim', vis && !matches(d));
      });

      // 선택 표시와 이름표
      var sel = BY_N[state.sel];
      move(cursor, sel.px, sel.py);
      cursor.style.opacity = active(sel) ? 1 : 0;
      var first = BY_N[1], last = BY_N[LAST];
      move(lblFirst, first.px, first.py);
      lblFirst.style.opacity = state.view === 'journey' && matches(first) ? 1 : 0;
      move(lblLast, last.px, last.py);
      lblLast.style.opacity = active(last) ? 1 : 0;
    }

    function nearest(evt, limit) {
      var r = svg.getBoundingClientRect();
      var k = r.width ? W / r.width : 1;
      var mx = (evt.clientX - r.left) * k, my = (evt.clientY - r.top) * k;
      var best = null, bd = limit * limit;
      D.forEach(function (d) {
        if (!active(d)) return;
        var dx = d.px - mx, dy = d.py - my, qq = dx * dx + dy * dy;
        if (qq < bd) { bd = qq; best = d; }
      });
      return best;
    }
    function showTip(d) {
      tip.querySelector('strong').textContent = VIEWS[state.view].tip(d);
      tip.querySelector('span').textContent = '#' + d.n + ' ' + d.title;
      tip.hidden = false;
      var tw = tip.offsetWidth, th = tip.offsetHeight;
      var x = Math.min(Math.max(0, d.px - tw / 2), chartEl.clientWidth - tw);
      var y = d.py - th - 14;
      if (y < 0) y = d.py + 16;
      tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    }
    svg.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var d = nearest(e, 28);
      if (d) showTip(d); else tip.hidden = true;
    });
    svg.addEventListener('pointerleave', function () { tip.hidden = true; });
    svg.addEventListener('click', function (e) {
      var d = nearest(e, 34);
      if (d) select(d.n);
    });
    chartEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    });

    /* ---------- 범례 줄 ---------- */
    var keysEl = q('.nz-map-keys'), noteEl = q('.nz-map-note');
    function key(draw, label) {
      var li = make('li');
      var s = svgEl('svg', { width: 22, height: 12, viewBox: '0 0 22 12', 'aria-hidden': 'true' });
      draw(s); li.appendChild(s);
      li.appendChild(document.createTextNode(label));
      keysEl.appendChild(li);
    }
    function renderKeys() {
      clear(keysEl);
      key(function (s) { svgEl('circle', { cx: 11, cy: 6, r: 4.5, fill: COLOR.entry }, s); }, '입문추천');
      key(function (s) { svgEl('circle', { cx: 11, cy: 6, r: 4.5, fill: COLOR.etc }, s); }, '그 외');
      key(function (s) { svgEl('line', { 'class': 'nz-map-ref', x1: 1, x2: 21, y1: 6, y2: 6 }, s); }, '만족도 중앙값 ' + star(MEDIAN_SAT));
      if (state.view === 'journey') {
        key(function (s) { svgEl('line', { x1: 1, x2: 21, y1: 6, y2: 6, stroke: 'var(--nz-ink)', 'stroke-width': 2, 'stroke-linecap': 'round' }, s); }, '최근 ' + WINDOW + '작 평균');
      }
      if (visible(BY_N[LAST])) {
        key(function (s) { svgEl('path', { d: starPath(6, 2.8), transform: 'translate(11,6.5)', fill: COLOR[BY_N[LAST].g] }, s); }, '100번째 나조');
      }
      noteEl.hidden = state.view !== 'cost';
      // 가격 없는 작품은 무료 3작뿐이다 (#1·#86·#87 정가는 2026-12-04 몬빵 확인값으로 채움)
      noteEl.textContent = '가격을 확인한 ' + priced.length + '작을 그렸어요. 무료 ' + freeCount + '작은 빠져 있어요.';
    }

    /* ---------- 선택한 작품 카드 ---------- */
    var cardEl = q('.nz-map-card');
    var cNum = q('.nz-map-card__num'), cMaker = q('.nz-map-card__maker'), cDate = q('.nz-map-card__date'),
      cTitle = q('.nz-map-card__title'), cLine = q('.nz-map-card__line'),
      cTags = q('.nz-map-card__tags'), cMeta = q('.nz-map-card__meta'),
      cLink = q('.nz-map-card__go'), cCover = q('.nz-map-card__cover'),
      cImg = q('.nz-map-card__cover-img'), cNone = q('.nz-map-card__cover-none'),
      prevBtn = q('.nz-map-step[data-step="-1"]'), nextBtn = q('.nz-map-step[data-step="1"]');
    cImg.addEventListener('error', function () { cImg.hidden = true; cNone.hidden = false; }); // 사진을 못 받으면 레몬 자리표시
    function metaItem(label, value) {
      var w = make('div');
      w.appendChild(make('dt', null, label)); w.appendChild(make('dd', null, value));
      cMeta.appendChild(w);
    }
    function renderCard() {
      var d = BY_N[state.sel];
      cNum.textContent = '#' + d.n;
      cMaker.textContent = d.maker;
      cDate.textContent = dateLong(d.date);
      cTitle.textContent = d.title;
      cLine.textContent = '“' + d.line.replace(/[“”]/g, '') + '”';
      clear(cTags);
      cTags.appendChild(make('span', 'nz-map-rec nz2-rec--' + REC_CLASS[d.rec], d.rec));
      [d.entry && '입문추천', d.listen && '듣기 필수'].forEach(function (label) {
        if (label) cTags.appendChild(make('span', 'nz-map-tag', label));
      });
      clear(cMeta);
      metaItem('만족도', star(d.sat));
      metaItem('플레이타임', dur(d.sec));
      metaItem('언어접근성', d.lang.toFixed(1) + ' / 5');
      if (state.view === 'cost') metaItem('시간당 비용', d.cph == null ? noPrice(d) : num(d.cph) + '엔/시간');
      else metaItem('체감 난이도', d.diff);
      cCover.href = d.url;
      if (d.cover) { cImg.src = d.cover + '?width=256'; cImg.hidden = false; cNone.hidden = true; }
      else { cImg.hidden = true; cImg.removeAttribute('src'); cNone.hidden = false; }
      cLink.href = d.url;
      cLink.setAttribute('aria-label', d.title + ' 리뷰 보기');
      var seq = sequence(), i = seq.indexOf(d);
      prevBtn.disabled = i <= 0;
      nextBtn.disabled = i < 0 || i >= seq.length - 1;
    }
    function sequence() { return D.filter(active).sort(VIEWS[state.view].order); }
    function step(dir) {
      var seq = sequence(), i = seq.indexOf(BY_N[state.sel]);
      var to = seq[i + dir];
      if (to) select(to.n);
    }
    prevBtn.addEventListener('click', function () { step(-1); });
    nextBtn.addEventListener('click', function () { step(1); });
    cLink.addEventListener('click', function () { reviewClick(state.sel, '카드'); });
    cCover.addEventListener('click', function () { reviewClick(state.sel, '커버'); });

    /* ---------- 목록 (차트와 같은 내용의 표) ---------- */
    var rowsEl = q('.nz-map-rows'), moreBtn = q('.nz-map-more'), listDesc = q('.nz-map-text'), listTitle = q('#nz-map-list-title');
    function lemonThumb(img) { img.onerror = null; img.className = 'nz-map-row__thumb-none'; img.width = 16; img.height = 16; img.src = LEMON; }
    function renderList() {
      var v = VIEWS[state.view];
      var items = D.filter(matches).sort(v.listOrder);
      clear(rowsEl);
      items.forEach(function (d, i) {
        var li = make('li');
        if (!state.expanded && i >= LIST_HEAD) li.hidden = true;
        var a = make('a', 'nz-map-row');
        a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; a.dataset.n = d.n;
        var thumb = make('span', 'nz-map-row__thumb');
        var img = make('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; // 제목이 옆에 있으니 장식용 이미지로 둔다
        if (d.cover) { img.width = 44; img.height = 44; img.onerror = function () { lemonThumb(img); }; img.src = d.cover + '?width=256'; } // 카드와 같은 파일 → 미리 받은 사진을 그대로 쓴다
        else lemonThumb(img);
        thumb.appendChild(img);
        var main = make('span', 'nz-map-row__main');
        main.appendChild(make('span', 'nz-map-row__title', d.title));
        var sub = make('span', 'nz-map-row__sub');
        var sw = make('i'); sw.style.background = COLOR[d.g];
        sub.appendChild(sw);
        sub.appendChild(make('span', null, (state.view === 'journey' ? '' : '#' + d.n + ' · ') + d.maker));
        main.appendChild(sub);
        var val = make('span', 'nz-map-row__val');
        val.appendChild(make('b', null, star(d.sat)));
        val.appendChild(make('span', null, v.val(d)));
        a.appendChild(make('span', 'nz-map-row__rank', v.rank(d, i)));
        a.appendChild(thumb); a.appendChild(main); a.appendChild(val);
        li.appendChild(a); rowsEl.appendChild(li);
      });
      if (!items.length) rowsEl.appendChild(make('li', 'nz-map-empty', '세 조건을 모두 만족하는 작품이 없어요. 칩을 하나 꺼 보세요.'));
      listDesc.textContent = v.listDesc;
      listTitle.textContent = anyFilter() ? '조건에 맞는 ' + items.length + '작' : D.length + '작 한눈에';
      moreBtn.hidden = items.length <= LIST_HEAD;
      moreBtn.textContent = state.expanded ? '접기' : '나머지 ' + (items.length - LIST_HEAD) + '작 펼치기';
      moreBtn.setAttribute('aria-expanded', state.expanded ? 'true' : 'false');
    }
    moreBtn.addEventListener('click', function () { state.expanded = !state.expanded; renderList(); });
    rowsEl.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a.nz-map-row');
      if (a) reviewClick(a.dataset.n, '목록');
    });

    /* ---------- 상태 바꾸기 ---------- */
    var tabs = root.querySelectorAll('.nz-map-tab');
    function fallbackSelection() {
      if (active(BY_N[state.sel])) return;
      var pool = D.filter(active);
      if (!pool.length) return;
      // 가성비 뷰에서는 가장 저렴한 작품, 나머지는 가장 최근 작품으로 옮긴다
      pool.sort(state.view === 'cost' ? VIEWS.cost.order : function (a, b) { return b.n - a.n; });
      state.sel = pool[0].n;
    }
    function renderAll(animate) {
      var v = VIEWS[state.view];
      q('#nz-map-view-title').textContent = v.title;
      q('.nz-map-guide').textContent = v.guide;
      Array.prototype.forEach.call(tabs, function (b) {
        b.setAttribute('aria-pressed', b.dataset.view === state.view ? 'true' : 'false');
      });
      Array.prototype.forEach.call(chipsEl.children, function (b) {
        b.setAttribute('aria-pressed', state.on[b.dataset.filter] ? 'true' : 'false');
      });
      fallbackSelection();
      layout(animate);
      renderKeys(); renderCard(); renderList();
      tip.hidden = true;
      pickBtn.disabled = D.filter(active).length < 2; // 고를 게 하나뿐이면 뽑기를 끈다
    }
    function select(n) {
      state.sel = n;
      var d = BY_N[n];
      gDots.appendChild(d.el); // 겹친 점 위로 올린다
      move(cursor, d.px, d.py); cursor.style.opacity = 1;
      renderCard();
    }

    /* ---------- 랜덤 뽑기 ---------- */
    var pickBtn = q('.nz-map-pick'), tipTimer = 0;
    pickBtn.addEventListener('click', function () {
      var pool = D.filter(function (d) { return active(d) && d.n !== state.sel; }); // 켜 둔 칩과 지금 탭에 보이는 점들 중에서, 지금 고른 것은 빼고
      if (!pool.length) return;
      var d = pool[Math.floor(Math.random() * pool.length)];
      select(d.n);
      replay(cardEl, 'is-picked'); replay(cursor, 'is-picked');
      showTip(d); // 어느 점이 뽑혔는지 차트에서도 잠깐 알려 준다
      clearTimeout(tipTimer); tipTimer = setTimeout(function () { tip.hidden = true; }, 1800);
    });

    function setView(id, animate) { if (!VIEWS[id]) id = 'volume'; state.view = id; renderAll(animate); }
    Array.prototype.forEach.call(tabs, function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.view;
        if (id !== state.view) setView(id, true);
        // 주소에 #cost처럼 남겨 그 탭으로 바로 열 수 있게 하되, 뒤로 가기 기록은 쌓지 않는다.
        // history.state는 Super(Next.js)가 이 페이지를 되살릴 때 쓰는 값이라 그대로 넘긴다. 해시만 바뀌므로 페이지 이동으로 잡히지 않는다(pagePart)
        try { history.replaceState(history.state, '', '#' + id); } catch (e) {}
      });
    });

    // 폭이 바뀌면(회전·창 크기) 다시 배치. 감시는 차트 요소 하나만, 떠날 때 끊는다
    var lastW = 0;
    function onResize() {
      var w = Math.round(chartEl.clientWidth);
      if (w === lastW) return;
      lastW = w; layout(false);
    }
    var ro = window.ResizeObserver ? new ResizeObserver(onResize) : null;

    setView(location.hash.slice(1) || 'volume', false);
    lastW = Math.round(chartEl.clientWidth);
    if (ro) ro.observe(chartEl);
    return {
      setView: function (id) { setView(id, true); },
      stop: function () { if (ro) ro.disconnect(); clearTimeout(tipTimer); }
    };
  }

  function loadData(cb) {
    if (!loading) {
      loading = fetch(DATA_URL).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
    }
    loading.then(cb, function (e) {
      loading = null; // 다음 방문 때 다시 시도
      console.warn('[나조토키] 100작 지도 데이터 로드 실패', e);
      cb(null);
    });
  }

  // 점을 누르자마자 카드 사진이 뜨게, 지도를 다 그린 뒤 커버 100장(약 2MB)을 뒤에서 미리 받아 둔다. 데이터 절약 모드면 건너뜀
  var preloaded = false;
  function preloadCovers(rows) {
    if (preloaded) return;
    preloaded = true;
    try { if (navigator.connection && navigator.connection.saveData) return; } catch (e) {}
    var later = window.requestIdleCallback || function (f) { setTimeout(f, 300); };
    later(function () {
      rows.forEach(function (r) {
        if (!r[15]) return;
        var im = new Image(); im.decoding = 'async'; im.src = r[15] + '?width=256';
      });
    }, { timeout: 2000 });
  }

  function render(art) {
    var root = make('div', 'nz-map-root');
    root.innerHTML = SKELETON + (Date.now() <= EVENT_END ? EVENT_BOX : '');
    var lead = art.querySelector('.nz-dn-lead');
    art.insertBefore(root, lead ? lead.nextSibling : art.firstChild);
    var gb = root.querySelector('.nz-map-event .nz-map-cta');
    if (gb) gb.addEventListener('click', function () { track('map-guestbook'); });
    loadData(function (rows) {
      if (!root.isConnected) return; // 데이터를 기다리는 사이 다른 페이지로 갔다
      if (rows && rows.length) {
        root.querySelector('.nz-map-body').hidden = false; // 폭을 재야 하므로 보이게 한 뒤 그린다
        if (current) current.stop(); // Super가 지난 지도를 통째로 걷어 간 경우: 남은 감시자부터 끊는다
        current = start(root, rows);
        preloadCovers(rows);
      } else {
        root.querySelector('.nz-map-fail').hidden = false;
      }
      root.setAttribute('data-ready', ''); // 로딩 화면이 이걸 보고 연다
    });
  }

  // 다른 페이지로 SPA 이동했을 때 남은 흔적 정리 (Super가 article 노드를 재사용해도 지도가 남지 않게)
  function cleanup() {
    if (current) { current.stop(); current = null; }
    document.querySelectorAll('.nz-map-root').forEach(function (n) { n.parentNode.removeChild(n); });
  }

  // nz-dn(공통 노트 장식)이 리드를 정한 뒤 그 아래에 그린다. 0.2초 간격 최대 40회 — 2초가 지나면 nz-dn 없이도 그림 (용어집과 같은 방식)
  function tryRender(attempt) {
    attempt = attempt || 0;
    if (!isMapPage()) { cleanup(); return; }
    var art = document.querySelector('article.notion-root');
    if (art && art.querySelector('.nz-map-root')) return; // 이미 그림 (두 번 그리지 않기)
    if (art && (art.classList.contains('nz-dn-article') || attempt >= 10)) { render(art); return; }
    if (attempt < 40) setTimeout(function () { tryRender(attempt + 1); }, 200);
  }

  // 주소의 #cost 등을 손으로 바꿨을 때. 리스너는 한 번만 등록하고, 지도가 그려져 있을 때만 움직인다
  window.addEventListener('hashchange', function () {
    if (current && isMapPage()) current.setView(location.hash.slice(1));
  });
  nzWhenHydrated(function () { tryRender(); });
  document.addEventListener('nz:navigate', function () { tryRender(); });
})();

// ── 전역 크롬 v2: 네비 레몬 홈버튼 + 모바일 ☰ 드롭다운 + 푸터 문구 ──
(function () {
  var LEMON_URL = NZ_ASSET_BASE + 'assets/lemon.png';
  var NAV_LINKS = [
    { label: '나조토키란?', href: '/what-is-nazo' },
    { label: '다락방 노트', href: '/darakbang-note' },
    { label: '리뷰 예정 목록', href: '/to-review' },
    { label: '나조 구매 정보', href: '/how-to-buy-nazotokis' },
    { label: '나조 뽑기', href: '/nazo-pick' },
    { label: '레몬빵?', href: '/lemonbread' },
    { label: '방명록', href: '/guestbook' }
  ];
  // 메뉴 NEW (CSS는 body.nz-new-pick / body.nz-new-note / body.nz-new-toreview에 걸림): 뽑기는 2026-12-31까지(보는 기기 시각 기준),
  // 다락방 노트는 최신 공개 노트 게시일(data/nav-new.json, 봇이 6시간마다 갱신)로부터 4일 이내 — 노트 카드 NEW와 같은 기준,
  // 봇보다 먼저 홈·노트 목록에서 새 글을 보면 그때 바로 켜진다(nzNoteSeen),
  // 리뷰 예정 목록은 같은 파일의 toReview(리뷰 예정 목록 최근 추가일)로부터 4일 이내
  var NAV_NEW_PICK_END = new Date(2027, 0, 1).getTime();
  var navNoteTs = 0;
  try { navNoteTs = +sessionStorage.getItem('nz_note_ts') || 0; } catch (e) {} // 이번 방문에서 이미 본 최신 노트 날짜
  window.nzNavNoteSeen = function (ts) {
    if (ts > navNoteTs) { navNoteTs = ts; if (document.body) ensureHomeClass(); }
  };
  var navToReviewTs = 0;

  // 네비 로고 → 레몬 아이콘 (hydration으로 노드가 갈려도 재적용)
  function swapLogo() {
    var img = document.querySelector('.super-navbar__logo-image img');
    if (!img || img.dataset.nzLemon === '1') return;
    img.dataset.nzLemon = '1';
    img.removeAttribute('srcset');
    img.src = LEMON_URL;
    img.alt = '홈으로';
    img.title = '홈으로';
  }

  // 모바일 ☰ 버튼 + 드롭다운
  var menuOpen = false;

  function closeMenu() {
    menuOpen = false;
    var dd = document.querySelector('.nz-mobile-dropdown');
    if (dd) dd.parentNode.removeChild(dd);
    var bd = document.querySelector('.nz-mobile-menu-backdrop');
    if (bd) bd.parentNode.removeChild(bd);
    var btn = document.querySelector('.nz-mobile-menu-btn');
    if (btn) btn.textContent = '☰';
  }

  function openMenu() {
    var nav = document.querySelector('.super-navbar');
    if (!nav) return;
    menuOpen = true;

    var backdrop = document.createElement('div');
    backdrop.className = 'nz-mobile-menu-backdrop';
    backdrop.addEventListener('click', closeMenu);
    document.body.appendChild(backdrop);

    var dd = document.createElement('div');
    dd.className = 'nz-mobile-dropdown';
    NAV_LINKS.forEach(function (link) {
      var a = document.createElement('a');
      a.href = link.href;
      a.textContent = link.label;
      dd.appendChild(a);
    });
    // 네비바 스태킹 컨텍스트(z-index 40) 밖으로 — 백드롭(150)에 덮이지 않도록 body 직속 + fixed
    dd.style.top = (nav.getBoundingClientRect().bottom + 6) + 'px';
    document.body.appendChild(dd);

    var btn = document.querySelector('.nz-mobile-menu-btn');
    if (btn) btn.textContent = '✕';
  }

  function ensureMobileMenuBtn() {
    var navContent = document.querySelector('.super-navbar__content');
    if (!navContent || navContent.querySelector('.nz-mobile-menu-btn')) return;
    var btn = document.createElement('div');
    btn.className = 'nz-mobile-menu-btn';
    btn.textContent = '☰';
    btn.setAttribute('role', 'button');
    btn.setAttribute('aria-label', '메뉴');
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (menuOpen) closeMenu(); else openMenu();
    });
    navContent.appendChild(btn);
  }

  // 푸터: 전 페이지 SNS 푸터 — 단, 메인 데스크톱은 CSS로 SNS 줄을 숨겨 저작권 한 줄만 (SNS팔로우_핸드오프)
  var SNSF_IG = '<svg class="nz-snsf__ig" viewBox="0 0 24 24" fill="none" stroke="#5C554A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.5" cy="6.5" r="0.5" fill="#5C554A"></circle></svg>';
  var SNSF_X = '<svg class="nz-snsf__x" viewBox="0 0 24 24" fill="#5C554A"><path d="M18.9 1.2h3.7l-8.1 9.3L24 23.2h-7.5l-5.9-7.7-6.7 7.7H.2l8.7-9.9L-.2 1.2h7.7l5.3 7 6.1-7z"></path></svg>';
  function fixFooter() {
    var fn = document.querySelector('.super-footer__footnote');
    if (!fn) return;
    var isHome = location.pathname === '/' || location.pathname === '';
    var mode = isHome ? 'home' : 'sns';
    if (fn.dataset.nzDone === mode) return;
    fn.dataset.nzDone = mode;
    fn.innerHTML =
      '<div class="nz-snsf' + (isHome ? ' nz-snsf--home' : '') + '">'
      + '<div class="nz-snsf__row">'
      +   '<span class="nz-snsf__msg">새 다락방 소식은 여기에 먼저 올라와요</span>'
      +   '<span class="nz-snsf__icons">'
      +     '<a class="nz-snsf__btn" href="https://instagram.com/seohyun_pika" target="_blank" rel="noopener" title="Instagram" aria-label="Instagram">' + SNSF_IG + '</a>'
      +     '<a class="nz-snsf__btn" href="https://x.com/Monbbread" target="_blank" rel="noopener" title="X" aria-label="X">' + SNSF_X + '</a>'
      +   '</span>'
      + '</div>'
      + '<div class="nz-snsf__copy">저의 작은 기록들이 도움이 되길 바라며 · © 2026 Monbbang</div>'
      + '</div>';
  }

  function ensureHomeClass() {
    // React 하이드레이션이 body class를 리셋하므로 계속 재적용 (페이지별 마커)
    if (window.__nzReadyOnce && !document.body.classList.contains('nz-ready')) {
      document.body.classList.add('nz-ready');
    }
    var path = window.location.pathname;
    document.body.classList.toggle('nz-home', path === '/' || path === '');
    document.body.classList.toggle('nz-review', path.indexOf('/nazotoki-reviews/') === 0);
    document.body.classList.toggle('nz-about', path.indexOf('/lemonbread') === 0);
    document.body.classList.toggle('nz-guide', path.indexOf('/what-is-nazo') === 0);
    // toggle(이름, 조건)이어야 상태가 같을 때 속성이 안 바뀌어 아래 body 감시자와 무한 루프가 안 생김
    document.body.classList.toggle('nz-new-pick', Date.now() < NAV_NEW_PICK_END);
    document.body.classList.toggle('nz-new-note', !!navNoteTs && (Date.now() - navNoteTs) / 86400000 <= 4);
    document.body.classList.toggle('nz-new-toreview', !!navToReviewTs && (Date.now() - navToReviewTs) / 86400000 <= 4);
  }

  // 메뉴 NEW용 최신 노트 게시일·리뷰 예정 추가일: 페이지 로드당 1회. 실패하면 그 NEW만 안 켜진다
  function loadNavNew() {
    fetch(NZ_ASSET_BASE + 'data/nav-new.json')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        navNoteTs = Math.max(navNoteTs, nzYmdTs(d && d.note) || 0);
        navToReviewTs = nzYmdTs(d && d.toReview);
        ensureHomeClass();
      })
      .catch(function () {});
  }

  // 홈으로 가는 내부 링크는 항상 전체 로드 (SPA 복원 시 갤러리 커스텀이 누락되는 문제 방지)
  var homeNavInstalled = false;
  function installHomeNav() {
    if (homeNavInstalled) return;
    homeNavInstalled = true;
    document.addEventListener('click', function (e) {
      var link = e.target.closest('a');
      if (!link) return;
      if (link.href === window.location.origin + '/' || link.href === window.location.origin) {
        e.preventDefault();
        e.stopPropagation();
        if (window.location.pathname === '/' || window.location.pathname === '') {
          window.location.reload();
        } else {
          window.location.assign('/');
        }
      }
    }, true);
    // 뒤로가기로 홈에 SPA 복원됐는데 커스텀 UI가 없으면 새로고침
    window.addEventListener('popstate', function () {
      setTimeout(function () {
        if ((window.location.pathname === '/' || window.location.pathname === '')
            && !document.getElementById('nz2-controls')) {
          window.location.reload();
        }
      }, 400);
    });
  }

  function runAll() {
    ensureHomeClass();
    installHomeNav();
    swapLogo();
    ensureMobileMenuBtn();
    fixFooter();
  }

  // body 클래스 감시: React가 className을 초기화하면 페인트 전에 즉시 되붙인다
  // (나조토키란?/레몬빵? 페이지는 디자인 전체가 body 클래스에 걸려 있어 이 공백이 원본 노출로 보임)
  var watchedBody = null;
  function watchBodyClass() {
    if (!document.body || document.body === watchedBody) return;
    watchedBody = document.body;
    new MutationObserver(function () { ensureHomeClass(); })
      .observe(watchedBody, { attributes: true, attributeFilter: ['class'] });
  }

  // 하이드레이션 게이트 통과 후 1회 실행 (A-2 1단계)
  // 예전엔 즉시 실행 + 0.8/2/4.5초 재실행 + 문서 전체 감시로 React 재렌더를 뒤따라갔으나,
  // 그 "즉시 실행"이 전 페이지 공통으로 #418을 일으키는 원인이었다 (nazoblog-hydration-gate-design.md).
  nzWhenHydrated(function () {
    runAll();
    watchBodyClass();
    loadNavNew();
  });
  // SPA 이동 뒤 재적용 (새 내용이 들어온 시점에 공용 훅이 발신)
  document.addEventListener('nz:navigate', function () { runAll(); watchBodyClass(); });

  // 페이지 이동 시 열린 메뉴 정리
  window.addEventListener('popstate', closeMenu);
})();


// ── 레몬빵? 페이지: 시안 마스킹테이프 소개 카드 ──
(function () {
  'use strict';

  function isAboutPage() {
    return window.location.pathname.indexOf('/lemonbread') === 0;
  }

  function run() {
    if (!isAboutPage()) return;
    if (document.querySelector('.nz-about-card')) return;
    var root = document.querySelector('.notion-root');
    if (!root) return;

    var blocks = Array.from(root.children).filter(function (el) {
      return !el.classList.contains('nz-about-card')
        && !el.classList.contains('notion-header')
        && el.tagName !== 'SCRIPT';
    });
    if (!blocks.length) return;

    var card = document.createElement('div');
    card.className = 'nz-about-card';
    root.appendChild(card);
    blocks.forEach(function (el) { card.appendChild(el); });
  }

  // 게이트 뒤 1회 + SPA 이동 뒤 재적용 (A-2 4단계; body 감시·1.2/3.5초 재실행 제거. 예전 즉시 실행은 레몬빵 #418 확정 범인)
  nzWhenHydrated(run);
  document.addEventListener('nz:navigate', run);
})();


// ── 리뷰 상세: 일본어 시놉시스 콜아웃을 검색 스니펫에서 제외 (data-nosnippet) ──
(function () {
  'use strict';

  function isReviewDetailPage() {
    return /^\/nazotoki-reviews\/.+/.test(window.location.pathname);
  }

  function applyNosnippet() {
    if (!isReviewDetailPage()) return;
    var callouts = document.querySelectorAll('.notion-callout:not([data-nosnippet])');
    for (var i = 0; i < callouts.length; i++) {
      var text = callouts[i].textContent || '';
      // 시놉시스 콜아웃엔 일본어 원문+한국어 번역문이 함께 들어있어
      // 가나(히라가나+가타카나)가 한글의 30% 이상이면 시놉시스로 판별
      var kana = (text.match(/[぀-ヿ]/g) || []).length;
      var hangul = (text.match(/[가-힣]/g) || []).length;
      if (kana > 0 && kana >= hangul * 0.3) callouts[i].setAttribute('data-nosnippet', '');
    }
  }

  // 게이트 뒤 1회 + SPA 이동 뒤 재적용 (A-2 3단계; 예전 body 전체 감시 제거)
  nzWhenHydrated(applyNosnippet);
  document.addEventListener('nz:navigate', applyNosnippet);
})();


// ── 외부 링크 클릭 추적 (독립 모듈: 다른 기능과 상호작용 없음) ──
// 구매처·SNS 등 바깥 사이트로 나가는 링크 클릭을 Umami 커스텀 이벤트로 남긴다.
//   outbound … 구매처 등 일반 외부 링크   props: { site, from, text }
//   social   … 인스타·X 등 SNS 링크
// 문서 전체에 감지기 하나만 두는 '이벤트 위임' 방식이라
// SPA 전환·나중에 그려지는 링크도 자동으로 잡히고 중복 부착이 생기지 않는다.
(function () {
  'use strict';

  // 내 사이트로 취급할 도메인 — 여기 걸리면 아무 이벤트도 보내지 않는다
  var INTERNAL = [
    'monbbang.me',        // nazo.monbbang.me 포함
    'super.so',           // assets.super.so 등
    'github.io',
    'notion.so',          // 노션 이미지·링크
    'notion-static.com',
    'amazonaws.com',      // 노션이 쓰는 이미지 저장소
    'supabase.co'         // 좋아요 기능이 쓰는 서버
  ];

  // SNS는 outbound가 아니라 social 이벤트로 따로 집계
  var SOCIAL = [
    'instagram.com',
    'x.com',
    'twitter.com',
    'threads.net',
    'threads.com',
    'facebook.com',
    'tiktok.com'
  ];

  // host가 목록 중 하나이거나 그 하위 도메인이면 true
  // (예: 'buyee.jp' 목록에 대해 'shop.buyee.jp'도 true)
  function hostMatches(host, list) {
    for (var i = 0; i < list.length; i++) {
      if (host === list[i] || host.slice(-(list[i].length + 1)) === '.' + list[i]) return true;
    }
    return false;
  }

  // ?disable-umami=1 로 꺼둔 브라우저인지 확인
  function isTrackingDisabled() {
    try { return localStorage.getItem('umami.disabled') === '1'; } catch (e) { return false; }
  }

  // 링크 텍스트 앞 30자 (글자가 없으면 이미지 alt·aria-label로 대체)
  function linkText(a) {
    var t = (a.textContent || '').replace(/\s+/g, ' ').trim();
    if (!t) {
      var img = a.querySelector('img');
      t = (a.getAttribute('aria-label') || a.getAttribute('title') ||
           (img && img.getAttribute('alt')) || '').replace(/\s+/g, ' ').trim();
    }
    return t.slice(0, 30);
  }

  function handleClick(e) {
    try {
      // auxclick은 중간버튼(새 탭 열기)만 취급 — 오른쪽 클릭은 제외
      if (e.type === 'auxclick' && e.button !== 1) return;

      var t = e.target;
      var a = (t && typeof t.closest === 'function') ? t.closest('a[href]') : null;
      if (!a) return;

      var url;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return; // mailto:·tel: 제외

      var host = url.hostname.replace(/^www\./, '');
      if (host === location.hostname.replace(/^www\./, '')) return; // 지금 보고 있는 사이트
      if (hostMatches(host, INTERNAL)) return;

      if (isTrackingDisabled()) return;
      if (typeof umami === 'undefined' || !umami.track) return; // 아직 안 실렸으면 조용히 넘어감

      umami.track(hostMatches(host, SOCIAL) ? 'social' : 'outbound', {
        site: host,
        from: location.pathname.replace(/\/$/, '') || '/',
        text: linkText(a)
      });
    } catch (err) {
      // 추적이 실패해도 링크 이동에는 절대 영향 없음
    }
  }

  // capture 단계(true)로 달아, 중간에 클릭을 가로채는 코드가 있어도 놓치지 않는다
  document.addEventListener('click', handleClick, true);
  document.addEventListener('auxclick', handleClick, true);   // 중간버튼 새 탭
})();
