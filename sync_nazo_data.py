#!/usr/bin/env python3
"""
나조토키 리뷰 데이터 동기화 스크립트

노션 DB에서 모든 리뷰 행을 가져와 nazo_data.json의 SORT_DATA와 비교하고,
신규 리뷰 추가/점수 변경 감지/PHONETIC_MAP·COMPANY_MAP 누락 보고/검색어_맵핑.xlsx
업데이트까지 한 번에 처리한다.

사용법:
    python3 sync_nazo_data.py              # 실제 실행 (파일 저장)
    python3 sync_nazo_data.py --dry-run    # 변경사항 미리보기만 (파일 저장 X, 노션에 쓰지 않음)
    python3 sync_nazo_data.py --no-related # 관련 리뷰 연결 단계 건너뛰기
"""
import json
import re
import subprocess
import sys
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")


def utc_iso_to_kst_date(iso_str: str) -> str:
    """노션의 UTC ISO 문자열(예: 2026-03-07T15:30:00.000Z)을
    한국시간 기준 날짜(2026-03-08)로 변환."""
    if not iso_str:
        return ""
    dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
    return dt.astimezone(KST).date().isoformat()

# ─── 설정 ───────────────────────────────────────────────────────────
DATA_SOURCE_ID = "327d25cb-2dd4-804d-97eb-000b2dd5e5c8"

# ── 관련 리뷰 자동 연결 (구글 색인용 서버사이드 내부 링크) ──
# 노션 리뷰 DB의 자기참조 관계 속성. Super가 이 속성을 리뷰 페이지 서버 HTML의 <a href> 로 내보내므로
# 검색엔진이 JS 없이도 리뷰→리뷰 링크를 발견한다. 화면에는 보이지 않음(리뷰 레이아웃이 속성 블록을 숨김).
# 이 속성은 '대칭'이라 A에 B를 넣으면 B에도 A가 자동으로 생긴다. 관계가 비어 있는 공개 리뷰만 채운다.
# 규칙: 같은 브랜드 추천도 상위 2 + 같은 브랜드 중 링크 적게 받은 3 (부족하면 다른 브랜드에서 링크 적게 받은 순).
# 토큰에 "콘텐츠 업데이트" 권한이 필요하다. --no-related 로 건너뛸 수 있음.
RELATION_PROP = "관계된 나조토키 리뷰모음"
RELATED_COUNT = 5
RELATED_TOP = 2
REC_RANK = {"인생나조": 4, "강력추천": 3, "추천": 2, "괜찮음": 1, "음..": 0}
TOKEN_PATH = Path.home() / ".notion_nazo_token"
PROJECT_DIR = Path(__file__).parent
JSON_PATH = PROJECT_DIR / "nazo_data.json"
XLSX_PATH = PROJECT_DIR / "검색어_맵핑.xlsx"
SITEMAP_URL = "https://nazo.monbbang.me/sitemap.xml"
NOTION_API_VERSION = "2025-09-03"

DIFF_MAP = {"아주 쉬움": 1, "쉬움": 2, "보통": 3, "어려움": 4, "아주 어려움": 5}

# 비교 대상 필드 (노션 → SORT_DATA)
COMPARE_FIELDS = ["diff", "satisfaction", "puzzle", "gimmick", "design", "language", "brand", "date", "rating", "quote", "beginner", "num",
                  "sec", "listen", "shop", "reuse", "price", "hard"]  # 뒤 6칸: 오늘의 나조 뽑기용 (2026-12-03, hard는 12-04)

REVIEW_URL_PREFIX = "/nazotoki-reviews/"
PAGE_TITLE_SUFFIX = " 리뷰 | 몬빵의 나조토키 다락방"


# ─── 유틸 ───────────────────────────────────────────────────────────
def load_token() -> str:
    if not TOKEN_PATH.exists():
        sys.exit(f"❌ 토큰 파일이 없습니다: {TOKEN_PATH}")
    return TOKEN_PATH.read_text().strip()


def notion_query_all(token: str) -> list:
    """노션 데이터베이스의 모든 행을 페이지네이션으로 가져온다."""
    url = f"https://api.notion.com/v1/data_sources/{DATA_SOURCE_ID}/query"
    headers = {
        "Authorization": f"Bearer {token}",
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json",
    }
    results = []
    next_cursor = None
    while True:
        body = {"page_size": 100}
        if next_cursor:
            body["start_cursor"] = next_cursor
        req = urllib.request.Request(
            url,
            data=json.dumps(body).encode(),
            headers=headers,
            method="POST",
        )
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read())
        results.extend(data.get("results", []))
        if not data.get("has_more"):
            break
        next_cursor = data.get("next_cursor")
    return results


def extract_props(page: dict) -> dict:
    """노션 페이지에서 동기화에 필요한 속성만 뽑아낸다."""
    p = page.get("properties", {})

    title_arr = p.get("이름", {}).get("title", [])
    title = "".join(t.get("plain_text", "") for t in title_arr)

    diff_text = (p.get("체감 난이도", {}).get("select") or {}).get("name")
    diff = DIFF_MAP.get(diff_text)

    brand_list = p.get("제작사", {}).get("multi_select", [])
    brand = brand_list[0]["name"] if brand_list else None

    visibility = (p.get("공개여부", {}).get("select") or {}).get("name")

    # date는 노션의 "클리어 날짜"(date 프로퍼티) — 실제 플레이 날짜.
    # 노션의 "작성일"(created_time)은 페이지를 만든 시각이라 의미가 다르다.
    clear_date = ((p.get("클리어 날짜", {}).get("date") or {}).get("start") or "")[:10]

    rating = (p.get("추천여부", {}).get("select") or {}).get("name")

    # 한줄평: 비어 있으면 None (미작성 상태를 갱신으로 오인하지 않도록)
    quote = "".join(t.get("plain_text", "") for t in p.get("한줄평", {}).get("rich_text", [])).strip()
    quote = quote or None

    beginner = bool(p.get("입문추천", {}).get("checkbox"))

    # 리뷰 순번은 노션 "N번째 나조"가 진실의 원천 (1~48 결번 없음 검증됨)
    num = p.get("N번째 나조", {}).get("number")
    if num is not None:
        num = int(num)

    sec = p.get("실제 소요시간 초", {}).get("number")
    price = p.get("정가", {}).get("number")  # 엔. 0 = 무료, 빈칸 = 가격 미확인
    select = lambda name: (p.get(name, {}).get("select") or {}).get("name")

    return {
        "title": title,
        "date": clear_date,
        "diff": diff,
        "satisfaction": p.get("개인 만족도", {}).get("number"),
        "puzzle": p.get("문제", {}).get("number"),
        "gimmick": p.get("기믹", {}).get("number"),
        "design": p.get("연출/디자인", {}).get("number"),
        "language": p.get("언어접근성", {}).get("number"),
        "brand": brand,
        "rating": rating,
        "quote": quote,
        "beginner": beginner,
        "num": num,
        "sec": int(sec) if sec is not None else None,
        "listen": select("듣기 필요") == "O",
        "shop": select("구입처"),
        "reuse": select("재활용가능여부") == "O",
        "hard": bool(p.get("구하기 어려움", {}).get("checkbox")),  # 지금 새 상품으로 사기 어려움 → 뽑기 추천순 감점
        "price": int(price) if price is not None else None,
        "visibility": visibility,
    }


def fetch_sitemap_slugs() -> list:
    """사이트맵에서 /nazotoki-reviews/ 하위 슬러그 목록을 가져온다."""
    req = urllib.request.Request(SITEMAP_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req) as resp:
        text = resp.read().decode()
    locs = re.findall(r"<loc>(https?://[^<]*?/nazotoki-reviews/[^<]+)</loc>", text)
    return [loc.split("/nazotoki-reviews/", 1)[1].rstrip("/") for loc in locs]


def resolve_new_urls(new_titles: list, sort_data: dict, sitemap_paths: list) -> dict:
    """새 리뷰의 제목 → 실제 페이지 URL 매핑을 만든다.

    사이트맵 슬러그를 순서대로 추측하면 여러 건이 밀렸을 때 짝이 어긋나므로,
    아직 SORT_DATA에 쓰이지 않은 슬러그의 실제 페이지를 열어 <title>
    ("{노션 제목} 리뷰 | 몬빵의 나조토키 다락방")을 읽고 정확히 대조한다.
    """
    import html as html_mod

    if not new_titles:
        return {}
    used = {entry["url"] for entry in sort_data.values()}
    unused = [p for p in sitemap_paths if p not in used]

    title_by_url = {}
    for path in unused:
        page_url = "https://nazo.monbbang.me" + path
        try:
            req = urllib.request.Request(page_url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                page = resp.read().decode("utf-8", errors="replace")
        except Exception as e:
            print(f"⚠️  페이지 조회 실패: {path} ({e})")
            continue
        m = re.search(r"<title>(.*?)</title>", page, re.DOTALL)
        if not m:
            continue
        t = html_mod.unescape(m.group(1)).strip()
        if t.endswith(PAGE_TITLE_SUFFIX):
            t = t[: -len(PAGE_TITLE_SUFFIX)].strip()
        title_by_url[path] = t

    url_by_title = {}
    # 1차: 정확 일치, 2차: 공백 무시 일치 (Super.so SEO 제목의 띄어쓰기 차이 흡수),
    # 3차: 접미 일치 — 페이지 제목이 "한글 독음 + 원제"(예: "컨트롤러 CONTROLLER")인 경우 흡수
    # 4차: 줄인 원제 — 한글 독음 뒤 원제가 노션 제목의 앞부분(예: "… ゲームは続く" ↔ "ゲームは続く 公演…")
    # 『』「」도 뗀다: 노션 제목 "『Q』" ↔ 페이지 제목 "큐 Q" (#99·#100이 이것 때문에 3주간 빠졌다)
    squash = lambda s: re.sub(r"[\s『』「」]+", "", s)
    orig_tail = lambda t: squash(re.sub(r"^.*[가-힣]", "", t))  # 마지막 한글 글자까지 떼어낸 원제
    for title in new_titles:
        exact = [u for u, t in title_by_url.items() if t == title]
        loose = [u for u, t in title_by_url.items() if squash(t) == squash(title)]
        suffix = [u for u, t in title_by_url.items() if squash(t).endswith(squash(title))]
        prefix = [u for u, t in title_by_url.items()
                  if len(orig_tail(t)) >= 3 and squash(title).startswith(orig_tail(t))]
        match = exact or loose or suffix or prefix
        if len(match) == 1:
            url_by_title[title] = match[0]
        elif len(match) > 1:
            print(f"⚠️  URL 후보가 여러 개: {title} → {match} (수동 확인 필요, 건너뜀)")
    return url_by_title


# ─── 핵심 로직 ──────────────────────────────────────────────────────
def diff_and_apply(notion_reviews: dict, sort_data: dict, url_by_title: dict) -> dict:
    """노션 데이터와 SORT_DATA를 비교해 변경사항을 sort_data에 반영하고,
    변경 내역을 dict로 반환한다.

    새 리뷰는 url_by_title(제목→실제 페이지 URL)에서 URL을 찾고,
    못 찾으면 데이터 오염을 막기 위해 추가하지 않고 보고만 한다.
    """
    changes = {"new": [], "updated": [], "skipped_new": []}
    max_num = max((entry.get("num", 0) for entry in sort_data.values()), default=0)

    for title, props in notion_reviews.items():
        if title in sort_data:
            entry = sort_data[title]
            updates = []
            for field in COMPARE_FIELDS:
                new_val = props.get(field)
                # shortcut: 노션에서 값을 지워도(예: 정가) JSON에는 옛 값이 남는다. 지울 일이 생기면 그 칸을 JSON에서 직접 지울 것
                if new_val is None:
                    continue
                old_val = entry.get(field)
                if old_val != new_val:
                    updates.append((field, old_val, new_val))
                    entry[field] = new_val
            if updates:
                changes["updated"].append((title, updates))
        else:
            url = url_by_title.get(title)
            if not url:
                changes["skipped_new"].append(title)
                continue
            num = props["num"] if props.get("num") is not None else max_num + 1
            max_num = max(max_num, num)
            entry = {
                "num": num,
                "date": props["date"],
                "diff": props["diff"],
                "satisfaction": props["satisfaction"],
                "puzzle": props["puzzle"],
                "gimmick": props["gimmick"],
                "design": props["design"],
                "language": props["language"],
                "brand": props["brand"],
                "rating": props["rating"],
                "quote": props["quote"],
                "beginner": props["beginner"],
                "url": url,
                **{k: props[k] for k in ("sec", "listen", "shop", "reuse", "price", "hard") if props.get(k) is not None},
            }
            sort_data[title] = entry
            changes["new"].append((title, entry))

    # 노션 공개 목록에 없는 항목(비공개 전환·제목 변경)은 지우지 않고 hidden 표시만 한다. 사이트 JS가 받자마자 걸러 낸다.
    # 다시 공개되면 표시를 뗀다 (되돌릴 수 있게 삭제하지 않음)
    for title, entry in sort_data.items():
        hide = title not in notion_reviews
        if hide != bool(entry.get("hidden")):
            if hide:
                entry["hidden"] = True
            else:
                del entry["hidden"]
            changes["updated"].append((title, [("hidden", not hide, hide)]))

    # 새 리뷰는 순번 순서로 정렬해 JSON에 깔끔하게 추가되도록
    changes["new"].sort(key=lambda x: x[1]["num"])
    return changes


def fill_covers(sort_data: dict) -> list:
    """cover가 없는 공개 항목만 리뷰 페이지의 og:image(커버 사진 주소)를 읽어 채운다. 반환: 채운 제목들.

    shortcut: 노션에서 커버를 바꾸면 옛 주소가 남는다. 그때는 그 항목의 cover를 지우고 다시 돌리면 채워진다.
    """
    done = []
    for title, entry in sort_data.items():
        if entry.get("cover") or entry.get("hidden"):
            continue
        try:
            req = urllib.request.Request("https://nazo.monbbang.me" + entry["url"], headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                page = resp.read().decode("utf-8", errors="replace")
        except Exception as e:
            print(f"⚠️  커버 조회 실패: {title} ({e})")
            continue
        m = re.search(r'<meta property="og:image" content="(https://[^"]+)"', page)
        if m:
            entry["cover"] = m.group(1)
            done.append(title)
    return done


def detect_missing(data: dict) -> tuple:
    sort_data = data["SORT_DATA"]
    phonetic_lower = {k.lower() for k in data["PHONETIC_MAP"]}
    company_lower = {k.lower() for k in data["COMPANY_MAP"]}
    missing_phonetic = [t for t in sort_data if t.lower() not in phonetic_lower]
    missing_company = sorted({
        e["brand"] for e in sort_data.values()
        if e.get("brand") and e["brand"].lower() not in company_lower
    })
    return missing_phonetic, missing_company


def _format_entry_value(entry: dict) -> str:
    """SORT_DATA 한 항목의 값(dict)을 원본 스타일에 가까운 한 줄 JSON으로."""
    body = json.dumps(entry, ensure_ascii=False, separators=(", ", ": "))
    # 중괄호 안쪽에 공백 추가: {"a":1} → { "a": 1 }
    return "{ " + body[1:-1] + " }"


def write_json_in_place(json_path: Path, sort_data: dict, updated_titles: list, new_titles: list) -> None:
    """원본 JSON 파일의 포맷을 보존한 채 SORT_DATA만 in-place 수정.

    PHONETIC_MAP과 COMPANY_MAP은 손대지 않는다. SORT_DATA의 각 항목은
    한 줄짜리 형태(`    "title": { ... }`)로 유지된다.
    """
    text = json_path.read_text(encoding="utf-8")

    # 1) 기존 엔트리 in-place 교체
    for title in updated_titles:
        title_json = json.dumps(title, ensure_ascii=False)
        new_value = _format_entry_value(sort_data[title])
        pattern = re.compile(re.escape(title_json) + r":\s*\{[^{}\n]*\}")
        # 함수형 replacement: 문자열로 넘기면 한줄평의 \n·\\ 같은 이스케이프를 re가 풀어 JSON이 깨진다
        text, n = pattern.subn(lambda m: title_json + ": " + new_value, text, count=1)
        if n != 1:
            raise RuntimeError(f"기존 엔트리 매칭 실패: {title}")

    # 2) 새 엔트리는 SORT_DATA 닫는 } 직전에 삽입 (앞 엔트리에 콤마 추가)
    for title in new_titles:
        title_json = json.dumps(title, ensure_ascii=False)
        new_value = _format_entry_value(sort_data[title])
        new_entry_line = f"    {title_json}: {new_value}"
        pattern = re.compile(r"(\n    \"[^\"\n]+\"\s*:\s*\{[^{}\n]*\})(\n\s*\}\s*\}\s*)$")
        # re.sub 백슬래시 충돌 방지를 위해 함수형 replacement 사용
        text, n = pattern.subn(lambda m: m.group(1) + ",\n" + new_entry_line + m.group(2), text, count=1)
        if n != 1:
            raise RuntimeError(f"새 엔트리 삽입 실패: {title}")

    json_path.write_text(text, encoding="utf-8")


def read_xlsx_keywords() -> tuple:
    """검색어_맵핑.xlsx에서 키워드 칸이 채워진 항목을 읽어
    (review_keywords, brand_keywords) 두 dict를 반환.
    각 dict는 {원본 키: [키워드 리스트]} 형태."""
    try:
        import openpyxl
    except ImportError:
        return {}, {}

    wb = openpyxl.load_workbook(XLSX_PATH)
    ws = wb.active

    sep_seen = False
    review_keywords = {}
    brand_keywords = {}
    for row in ws.iter_rows(values_only=True):
        if row == (None, None, None):
            sep_seen = True
            continue
        if not row[1] or row[0] == "구분":
            continue
        if not row[2]:  # 키워드 칸 비어있음
            continue
        # 쉼표로 분리하고 공백 정리, 빈 항목 제거
        kws = [k.strip() for k in row[2].split(",") if k.strip()]
        if not kws:
            continue
        # '구분' 열 값이 있으면 그것을 우선 사용 (행 위치와 무관하게 분류),
        # 비어 있으면 기존 방식대로 빈 행 구분선 기준으로 분류
        gubun = row[0].strip() if isinstance(row[0], str) else None
        if gubun == "브랜드" or (not gubun and sep_seen):
            brand_keywords[row[1]] = kws
        else:
            review_keywords[row[1]] = kws
    return review_keywords, brand_keywords


def apply_xlsx_to_maps(json_path: Path, data: dict) -> dict:
    """엑셀에서 채운 키워드 중 PHONETIC_MAP/COMPANY_MAP에 아직 없는 항목을
    JSON에 in-place 추가한다. 한 줄 포맷 유지.
    반환: 작업 결과 보고용 dict"""
    review_kw, brand_kw = read_xlsx_keywords()
    sort_lower = {k.lower(): k for k in data["SORT_DATA"]}
    phonetic_lower = {k.lower() for k in data["PHONETIC_MAP"]}
    company_lower = {k.lower() for k in data["COMPANY_MAP"]}
    brand_set_lower = {
        e["brand"].lower() for e in data["SORT_DATA"].values()
        if e.get("brand")
    }

    to_add_phonetic = []  # [(json_key, [keywords]), ...]
    to_add_company = []
    skipped_no_match = []  # [(원본 엑셀키, 사유)]

    for xl_key, kws in review_kw.items():
        xl_lower = xl_key.lower()
        if xl_lower in phonetic_lower:
            continue
        if xl_lower not in sort_lower:
            skipped_no_match.append((xl_key, "PHONETIC_MAP", "SORT_DATA에 매칭 키 없음"))
            continue
        json_key = sort_lower[xl_lower]  # SORT_DATA 키 기준 (lowercase 영문 등 보존)
        to_add_phonetic.append((json_key.lower(), kws))

    for xl_key, kws in brand_kw.items():
        xl_lower = xl_key.lower()
        if xl_lower in company_lower:
            continue
        if xl_lower not in brand_set_lower:
            skipped_no_match.append((xl_key, "COMPANY_MAP", "SORT_DATA의 brand에 매칭 없음"))
            continue
        to_add_company.append((xl_lower, kws))

    if not to_add_phonetic and not to_add_company:
        return {"phonetic": [], "company": [], "skipped": skipped_no_match}

    text = json_path.read_text(encoding="utf-8")

    # PHONETIC_MAP 닫는 } 직전에 추가
    if to_add_phonetic:
        new_lines = ",\n".join(
            f'    {json.dumps(k, ensure_ascii=False)}: '
            f'{json.dumps(v, ensure_ascii=False, separators=(", ", ": "))}'
            for k, v in to_add_phonetic
        )
        # PHONETIC_MAP 마지막 엔트리 뒤에 콤마 추가 + 새 라인 삽입
        # 패턴: PHONETIC_MAP 블록의 마지막 엔트리(]) 뒤 \n  },
        pattern = re.compile(
            r'("PHONETIC_MAP"\s*:\s*\{(?:[^{}]|\{[^{}]*\})*?\])(\s*\n\s*\},)',
            re.DOTALL
        )
        replaced = [False]
        def repl(m):
            replaced[0] = True
            return m.group(1) + ",\n" + new_lines + m.group(2)
        text = pattern.sub(repl, text, count=1)
        if not replaced[0]:
            raise RuntimeError("PHONETIC_MAP 삽입 위치 매칭 실패")

    # COMPANY_MAP 닫는 } 직전에 추가
    if to_add_company:
        new_lines = ",\n".join(
            f'    {json.dumps(k, ensure_ascii=False)}: '
            f'{json.dumps(v, ensure_ascii=False, separators=(", ", ": "))}'
            for k, v in to_add_company
        )
        pattern = re.compile(
            r'("COMPANY_MAP"\s*:\s*\{(?:[^{}]|\{[^{}]*\})*?\])(\s*\n\s*\},)',
            re.DOTALL
        )
        replaced = [False]
        def repl(m):
            replaced[0] = True
            return m.group(1) + ",\n" + new_lines + m.group(2)
        text = pattern.sub(repl, text, count=1)
        if not replaced[0]:
            raise RuntimeError("COMPANY_MAP 삽입 위치 매칭 실패")

    json_path.write_text(text, encoding="utf-8")

    return {
        "phonetic": to_add_phonetic,
        "company": to_add_company,
        "skipped": skipped_no_match,
    }


def update_xlsx(new_review_titles: list, new_brand_names: list) -> None:
    try:
        import openpyxl
    except ImportError:
        print("⚠️  openpyxl 미설치 — 엑셀 업데이트 건너뜀 (pip install openpyxl)")
        return

    wb = openpyxl.load_workbook(XLSX_PATH)
    ws = wb.active

    sep_row = None
    existing_review_keys = set()
    existing_brand_keys = set()
    for i, row in enumerate(ws.iter_rows(values_only=True), start=1):
        if row == (None, None, None) and sep_row is None:
            sep_row = i
            continue
        if not row[1]:
            continue
        # read_xlsx_keywords와 같은 분류: '구분' 열 우선, 비어 있으면 구분선 위치. 대소문자·공백 차이는 같은 행으로 본다
        key = str(row[1]).strip().lower()
        gubun = row[0].strip() if isinstance(row[0], str) else None
        if gubun == "브랜드" or (not gubun and sep_row is not None):
            existing_brand_keys.add(key)
        else:
            existing_review_keys.add(key)

    if sep_row is None:
        print("⚠️  엑셀 분리자(빈 행)를 못 찾음 — 엑셀 업데이트 건너뜀")
        return

    added = False
    for title in new_review_titles:
        if title.strip().lower() not in existing_review_keys:
            ws.insert_rows(sep_row)
            ws.cell(row=sep_row, column=1, value="나조 이름")
            ws.cell(row=sep_row, column=2, value=title)
            sep_row += 1
            added = True

    for brand in new_brand_names:
        if brand.strip().lower() not in existing_brand_keys:
            ws.append(["브랜드", brand, None])
            added = True

    # 추가할 행이 없으면 저장하지 않는다 (내용 그대로인 재저장이 git 변경으로 잡히는 것 방지)
    if added:
        wb.save(XLSX_PATH)


# ─── 출력 ───────────────────────────────────────────────────────────
def print_report(changes, missing_phonetic, missing_company, dry_run=False, map_result=None) -> None:
    print("\n" + "=" * 60)
    print("📋 동기화 결과" + (" (DRY RUN — 파일 저장 안 함)" if dry_run else ""))
    print("=" * 60)

    if changes["new"]:
        print(f"\n🆕 신규 리뷰 ({len(changes['new'])}건)")
        for title, entry in changes["new"]:
            print(f"  - {title} (#{entry['num']}, {entry['brand']}, {entry['date']})")
            print(f"      url: {entry['url']}")

    if changes["updated"]:
        print(f"\n✏️  점수 변경 ({len(changes['updated'])}건)")
        for title, fields in changes["updated"]:
            print(f"  - {title}")
            for field, old, new in fields:
                print(f"      {field}: {old} → {new}")

    if changes.get("skipped_new"):
        print(f"\n🚫 URL을 못 찾아 추가 보류 ({len(changes['skipped_new'])}건) — Super.so에서 페이지 발행/SEO 제목 확인 필요")
        for t in changes["skipped_new"]:
            print(f"  - {t}")

    if not changes["new"] and not changes["updated"]:
        print("\n✅ 변경사항 없음")

    if map_result and (map_result["phonetic"] or map_result["company"]):
        print(f"\n🔁 검색 맵에 자동 반영")
        if map_result["phonetic"]:
            print(f"  PHONETIC_MAP +{len(map_result['phonetic'])}건")
            for k, v in map_result["phonetic"]:
                print(f"    · {k}: {v}")
        if map_result["company"]:
            print(f"  COMPANY_MAP +{len(map_result['company'])}건")
            for k, v in map_result["company"]:
                print(f"    · {k}: {v}")

    if map_result and map_result["skipped"]:
        print(f"\n⚠️  엑셀 키 매칭 실패 — 수동 확인 필요 ({len(map_result['skipped'])}건)")
        for xl_key, target, reason in map_result["skipped"]:
            print(f"  · [{target}] {xl_key} — {reason}")

    if missing_phonetic:
        print(f"\n⚠️  PHONETIC_MAP 누락 ({len(missing_phonetic)}건) — 엑셀에 키워드 채우면 다음 sync에서 자동 반영")
        for t in missing_phonetic:
            print(f"  - {t}")

    if missing_company:
        print(f"\n⚠️  COMPANY_MAP 누락 ({len(missing_company)}건) — 엑셀에 키워드 채우면 다음 sync에서 자동 반영")
        for b in missing_company:
            print(f"  - {b}")

    if changes["new"]:
        print("\n📝 SEO 페이지 이름 (복붙용)")
        for title, _ in changes["new"]:
            print(f"  - {title} 리뷰 | 몬빵의 나조토키 다락방")

    print()


# ─── git 동기화 ─────────────────────────────────────────────────────
def fill_related_reviews(token: str, pages: list, dry_run: bool = False) -> list:
    """관계 속성이 비어 있는 공개 리뷰에 관련 리뷰 5개를 채운다. 반환: [(제목, [연결된 제목들]), ...]"""
    import time

    def rel_ids(page):
        return [r["id"] for r in page["properties"].get(RELATION_PROP, {}).get("relation", [])]

    def rec(page):
        return REC_RANK.get((page["properties"].get("추천여부", {}).get("select") or {}).get("name") or "", -1)

    def sat(page):
        return page["properties"].get("개인 만족도", {}).get("number") or 0

    def brand(page):
        b = page["properties"].get("제작사", {}).get("multi_select", [])
        return b[0]["name"] if b else None

    def title(page):
        return "".join(t.get("plain_text", "") for t in page["properties"].get("이름", {}).get("title", []))

    def first_date(page):
        d = (page["properties"].get("한줄평 최초 기입일", {}).get("date") or {}).get("start")
        return d or page.get("created_time", "")

    public = [pg for pg in pages
              if (pg["properties"].get("공개여부", {}).get("select") or {}).get("name") == "공개"
              and title(pg)]
    if RELATION_PROP not in (pages[0]["properties"] if pages else {}):
        print(f"⚠️ 관계 속성 '{RELATION_PROP}' 이 DB에 없어 관련 리뷰 연결을 건너뜁니다.")
        return []
    links = {pg["id"]: set(rel_ids(pg)) for pg in public}   # 현재 연결 상태 (대칭)
    by_id = {pg["id"]: pg for pg in public}
    # 대상: 연결이 RELATED_COUNT 미만인 공개 리뷰 (새 리뷰·비공개→공개 전환 리뷰). 기존 연결은 유지하고 모자란 만큼만 보탠다.
    # (대칭 관계라 다른 리뷰를 채우는 과정에서 이 리뷰의 연결이 바뀔 수 있으므로 매 리뷰마다 현재 상태를 다시 본다)
    targets = [pg for pg in public if len(links[pg["id"]]) < RELATED_COUNT]
    if not targets:
        return []

    headers = {
        "Authorization": f"Bearer {token}",
        "Notion-Version": NOTION_API_VERSION,
        "Content-Type": "application/json",
    }
    done = []
    failed = []
    for pg in targets:
        me = pg["id"]
        existing = set(links[me])
        need = RELATED_COUNT - len(existing)
        if need <= 0:
            continue
        others = [o for o in public if o["id"] != me and o["id"] not in existing]
        mates = [o for o in others if brand(o) and brand(o) == brand(pg)]
        top = sorted(mates, key=lambda o: (-rec(o), -sat(o)))[:RELATED_TOP]
        rest = sorted([o for o in mates if o not in top], key=lambda o: (len(links[o["id"]]), -rec(o)))
        picks = (top + rest)[:need]
        if len(picks) < need:
            pool = [o for o in others if o not in picks]
            pool.sort(key=lambda o: (len(links[o["id"]]), 0 if rec(o) == rec(pg) else 1))
            picks += pool[:need - len(picks)]
        names = [title(o) for o in picks]
        all_ids = list(existing) + [o["id"] for o in picks]
        if not dry_run:
            body = {"properties": {RELATION_PROP: {"relation": [{"id": i} for i in all_ids]}}}
            req = urllib.request.Request(
                f"https://api.notion.com/v1/pages/{me}",
                data=json.dumps(body).encode(), headers=headers, method="PATCH",
            )
            try:
                with urllib.request.urlopen(req) as resp:
                    resp.read()
            except urllib.error.HTTPError as e:
                try:
                    code = json.loads(e.read()).get("code", "")
                except Exception:
                    code = ""
                hint = " — 노션 연동의 '콘텐츠 업데이트' 권한이 꺼져 있습니다" if e.code == 403 else ""
                failed.append(f"{title(pg)} ({e.code} {code}){hint}")
                continue
            time.sleep(0.35)  # 노션 API 초당 3회 제한
        # 대칭 관계: 내 쪽과 상대 쪽을 모두 갱신해 다음 리뷰 배정 때 반영
        links[me] = set(all_ids)
        for o in picks:
            links[o["id"]].add(me)
        done.append((title(pg), names))
    fill_related_reviews.failed = failed
    return done


def git_pull_rebase() -> None:
    """origin/main과 먼저 동기화. 충돌하면 즉시 중단."""
    print("🔄 git pull --rebase 실행 중...")
    try:
        subprocess.run(
            ["git", "fetch", "origin", "main"],
            cwd=PROJECT_DIR, check=True, capture_output=True, text=True,
        )
        result = subprocess.run(
            # --autostash: 엑셀에 입력해 둔 키워드처럼 아직 커밋 안 한 변경을 지키며 받아온다
            ["git", "pull", "--rebase", "--autostash", "origin", "main"],
            cwd=PROJECT_DIR, check=True, capture_output=True, text=True,
        )
        if "Already up to date" in result.stdout or "up to date" in result.stdout.lower():
            print("   이미 최신 상태")
        else:
            print(f"   {result.stdout.strip().splitlines()[-1] if result.stdout.strip() else '동기화 완료'}")
    except subprocess.CalledProcessError as e:
        sys.exit(
            f"❌ git pull --rebase 실패 — 충돌 또는 미커밋 변경 가능성.\n"
            f"   stdout: {e.stdout}\n"
            f"   stderr: {e.stderr}\n"
            f"   수동으로 해결 후 다시 실행하세요."
        )


# ─── 메인 ───────────────────────────────────────────────────────────
def main() -> int:
    dry_run = "--dry-run" in sys.argv
    no_pull = "--no-pull" in sys.argv  # 로컬에 의도적 미커밋 변경이 있을 때 (원격과 동일함을 직접 확인한 경우만)

    if not dry_run and not no_pull:
        git_pull_rebase()

    token = load_token()

    print("📡 노션 데이터베이스 조회 중...")
    pages = notion_query_all(token)

    notion_reviews = {}
    for page in pages:
        props = extract_props(page)
        if props["visibility"] != "공개":
            continue
        if not props["title"]:
            continue
        notion_reviews[props["title"]] = props
    print(f"   공개 리뷰 {len(notion_reviews)}건 수신")
    if not notion_reviews:  # 0건이면 아래에서 전 항목에 hidden이 붙는다 → 조회 이상으로 보고 멈춘다
        sys.exit("❌ 노션 공개 리뷰가 0건 — 조회 이상으로 보고 중단합니다.")

    # 관계 속성이 비어 있는 공개 리뷰에 관련 리뷰 연결 (구글용 서버사이드 링크)
    related_done = []
    if "--no-related" not in sys.argv:
        related_done = fill_related_reviews(token, pages, dry_run=dry_run)

    print("📡 사이트맵 조회 중...")
    sitemap_paths = [f"/nazotoki-reviews/{s}" for s in fetch_sitemap_slugs()]

    with open(JSON_PATH, encoding="utf-8") as f:
        data = json.load(f)

    new_titles = [t for t in notion_reviews if t not in data["SORT_DATA"]]
    if new_titles:
        print(f"📡 새 리뷰 {len(new_titles)}건 — 실제 페이지 제목과 URL 대조 중...")
    url_by_title = resolve_new_urls(new_titles, data["SORT_DATA"], sitemap_paths)

    changes = diff_and_apply(notion_reviews, data["SORT_DATA"], url_by_title)
    missing_phonetic, missing_company = detect_missing(data)

    print("📡 커버 사진 주소가 없는 리뷰 확인 중...")
    covered = fill_covers(data["SORT_DATA"])
    new_set = {t for t, _ in changes["new"]}
    # 새 항목은 삽입 때 cover까지 함께 쓰이므로 교체 목록에서 뺀다 (교체는 파일에 이미 있는 줄만 찾는다)
    updated_titles = list(dict.fromkeys([t for t, _ in changes["updated"]] + [t for t in covered if t not in new_set]))

    if not dry_run and (changes["new"] or updated_titles):
        write_json_in_place(
            JSON_PATH,
            data["SORT_DATA"],
            updated_titles=updated_titles,
            new_titles=[t for t, _ in changes["new"]],
        )

    # 신규만 넣으면 한 번 놓친 리뷰가 엑셀에 영영 안 생긴다 (2026-11-15 8건 누락) → 매번 전체를 대조
    if not dry_run:
        update_xlsx(
            new_review_titles=list(data["SORT_DATA"]),
            new_brand_names=missing_company,
        )

    # 엑셀에 채워진 키워드를 PHONETIC_MAP/COMPANY_MAP으로 자동 반영
    map_result = {"phonetic": [], "company": [], "skipped": []}
    if not dry_run:
        # JSON이 수정됐을 수 있으니 다시 로드
        with open(JSON_PATH, encoding="utf-8") as f:
            data = json.load(f)
        map_result = apply_xlsx_to_maps(JSON_PATH, data)
        # 미반영 항목이 사라졌는지 다시 계산
        with open(JSON_PATH, encoding="utf-8") as f:
            data = json.load(f)
        missing_phonetic, missing_company = detect_missing(data)

    print_report(changes, missing_phonetic, missing_company, dry_run=dry_run, map_result=map_result)
    if covered:
        print(f"🖼  커버 사진 주소 {len(covered)}건 채움")

    # 노션 공개 리뷰에 없는 항목은 diff_and_apply가 hidden 표시를 붙여 사이트에서 감춘다. 제목 변경이면 정리가 필요해 알려 준다
    stale = sorted(t for t in data["SORT_DATA"] if t not in notion_reviews)
    if stale:
        print(f"⚠️  노션 공개 리뷰에 없는 데이터 {len(stale)}건 — hidden 표시로 사이트에서 감춤. 제목 변경이라면 nazo_data.json에서 정리 필요")
        for t in stale:
            print(f"  - {t}")

    if related_done:
        print()
        print("🔗 관련 리뷰 연결" + (" (DRY RUN — 노션에 쓰지 않음)" if dry_run else "") + f": {len(related_done)}건")
        for t, names in related_done:
            print(f"   {t} → " + ", ".join(names))
    failed = getattr(fill_related_reviews, "failed", [])
    if failed:
        print()
        print(f"⚠️  관련 리뷰 연결 실패: {len(failed)}건")
        for f_ in failed:
            print(f"   {f_}")
    elif not related_done and "--no-related" not in sys.argv:
        print()
        print("🔗 관련 리뷰 연결: 비어 있는 리뷰 없음")

    if changes["new"] or updated_titles or map_result["phonetic"] or map_result["company"]:
        return 1  # 변경 있음 → 호출자가 git commit 처리
    return 0


if __name__ == "__main__":
    sys.exit(main())
