"""sync_nazo_data.py가 nazo_data.json·검색어_맵핑.xlsx를 고쳐 쓰는 부분의 시험.

노션·네트워크·git은 부르지 않고, 실제 파일은 임시 폴더에 복사한 사본만 고친다.
실행 (저장소 루트에서): python3 -m unittest discover -s tests -v
"""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import sync_nazo_data as sync  # noqa: E402

try:
    import openpyxl
except ImportError:
    openpyxl = None

NEW_TITLE = "테스트 새 리뷰"
NEW_ENTRY = {"num": 9999, "date": "2026-10-30", "brand": "테스트", "rating": "추천",
             "quote": None, "beginner": False, "url": "/nazotoki-reviews/test"}


class SyncFileWriteTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.json_path = self.tmp / "nazo_data.json"
        shutil.copy(ROOT / "nazo_data.json", self.json_path)  # 실제 파일 형식 그대로, 사본에서만
        self.before = json.loads(self.json_path.read_text(encoding="utf-8"))

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def load(self):
        return json.loads(self.json_path.read_text(encoding="utf-8"))  # 파일이 깨지면 여기서 실패

    def add_new_entry(self):
        sort_data = self.load()["SORT_DATA"]
        sort_data[NEW_TITLE] = dict(NEW_ENTRY)
        sync.write_json_in_place(self.json_path, sort_data, updated_titles=[], new_titles=[NEW_TITLE])

    def test_update_and_add_keep_valid_json(self):
        sort_data = self.load()["SORT_DATA"]
        title = next(iter(sort_data))
        sort_data[title]["satisfaction"] = 1.5
        # 노션 한줄평에 들어갈 수 있는 따옴표·역슬래시·줄바꿈 (2026-10-30 이 시험으로 줄바꿈·역슬래시 깨짐 버그 발견)
        sort_data[title]["quote"] = '따옴표 "와 역슬래시 \\ 가 든\n두 줄 한줄평'
        sort_data[NEW_TITLE] = dict(NEW_ENTRY)

        sync.write_json_in_place(self.json_path, sort_data, updated_titles=[title], new_titles=[NEW_TITLE])

        after = self.load()
        self.assertEqual(after["SORT_DATA"][title]["satisfaction"], 1.5)
        self.assertEqual(after["SORT_DATA"][title]["quote"], sort_data[title]["quote"])
        self.assertEqual(after["SORT_DATA"][NEW_TITLE], NEW_ENTRY)
        self.assertEqual(len(after["SORT_DATA"]), len(self.before["SORT_DATA"]) + 1)
        others = {k: v for k, v in after["SORT_DATA"].items() if k not in (title, NEW_TITLE)}
        self.assertEqual(others, {k: v for k, v in self.before["SORT_DATA"].items() if k != title})
        self.assertEqual(after["PHONETIC_MAP"], self.before["PHONETIC_MAP"])
        self.assertEqual(after["COMPANY_MAP"], self.before["COMPANY_MAP"])

    @unittest.skipIf(openpyxl is None, "openpyxl 미설치")
    def test_xlsx_keywords_go_into_phonetic_map(self):
        self.add_new_entry()  # SORT_DATA에는 있고 PHONETIC_MAP에는 없는 리뷰
        xlsx = self.tmp / "검색어_맵핑.xlsx"
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["구분", "원본 이름 (키)", "검색 키워드들 (쉼표로 구분)"])
        ws.append(["나조 이름", NEW_TITLE, "테스트키워드, 테스트 두번째"])
        wb.save(xlsx)

        with mock.patch.object(sync, "XLSX_PATH", xlsx):
            result = sync.apply_xlsx_to_maps(self.json_path, self.load())

        after = self.load()
        self.assertEqual(after["PHONETIC_MAP"][NEW_TITLE.lower()], ["테스트키워드", "테스트 두번째"])
        self.assertEqual(len(result["phonetic"]), 1)
        self.assertEqual(after["COMPANY_MAP"], self.before["COMPANY_MAP"])

    @unittest.skipIf(openpyxl is None, "openpyxl 미설치")
    def test_update_xlsx_saves_only_when_rows_added(self):
        xlsx = self.tmp / "검색어_맵핑.xlsx"
        shutil.copy(ROOT / "검색어_맵핑.xlsx", xlsx)
        original = xlsx.read_bytes()

        with mock.patch.object(sync, "XLSX_PATH", xlsx):
            sync.update_xlsx([], [])
            self.assertEqual(xlsx.read_bytes(), original)  # 추가할 것 없으면 파일 그대로 (2026-10-30 수정)
            sync.update_xlsx([NEW_TITLE], [])

        names = [row[1] for row in openpyxl.load_workbook(xlsx).active.iter_rows(values_only=True)]
        self.assertIn(NEW_TITLE, names)

    def test_update_xlsx_with_all_titles_adds_only_missing(self):
        # main()이 매번 전체 제목을 넘긴다 — 이미 있는 행은 그대로, 빠진 행만 1번 생겨야 한다
        xlsx = self.tmp / "검색어_맵핑.xlsx"
        shutil.copy(ROOT / "검색어_맵핑.xlsx", xlsx)
        rows = lambda: [r[1] for r in openpyxl.load_workbook(xlsx).active.iter_rows(values_only=True)]
        before = rows()
        existing = [n for n in before[1:] if n][:5]

        with mock.patch.object(sync, "XLSX_PATH", xlsx):
            sync.update_xlsx(existing + [NEW_TITLE], [])
            sync.update_xlsx(existing + [NEW_TITLE], [])

        self.assertEqual(len(rows()), len(before) + 1)
        self.assertEqual(rows().count(NEW_TITLE), 1)

    def test_hidden_mark_and_unmark_round_trip(self):
        # 노션 공개 목록에서 빠진 항목은 hidden 표시, 다시 공개되면 표시가 빠져 원래 파일과 같아진다
        sort_data = self.load()["SORT_DATA"]
        titles = list(sort_data)
        gone = titles[0]
        changes = sync.diff_and_apply({t: {} for t in titles[1:]}, sort_data, {})
        self.assertEqual(changes["updated"], [(gone, [("hidden", False, True)])])
        sync.write_json_in_place(self.json_path, sort_data, [gone], [])
        after = self.load()["SORT_DATA"]
        self.assertIs(after[gone]["hidden"], True)
        self.assertEqual([t for t, e in after.items() if e.get("hidden")], [gone])
        # 같은 상태로 한 번 더 돌려도 바뀌는 것이 없다
        self.assertEqual(sync.diff_and_apply({t: {} for t in titles[1:]}, after, {})["updated"], [])

        changes = sync.diff_and_apply({t: {} for t in titles}, after, {})
        self.assertEqual(changes["updated"], [(gone, [("hidden", True, False)])])
        sync.write_json_in_place(self.json_path, after, [gone], [])
        self.assertEqual(self.load(), self.before)


def notion_page(**props):
    """extract_props가 읽는 노션 속성 모양으로 감싼다."""
    wrap = {
        "이름": lambda v: {"title": [{"plain_text": v}]},
        "공개여부": lambda v: {"select": {"name": v}},
        "듣기 필요": lambda v: {"select": v and {"name": v}},
        "재활용가능여부": lambda v: {"select": v and {"name": v}},
        "구입처": lambda v: {"select": v and {"name": v}},
        "실제 소요시간 초": lambda v: {"number": v},
        "정가": lambda v: {"number": v},
        "N번째 나조": lambda v: {"number": v},
        "구하기 어려움": lambda v: {"checkbox": v},
    }
    return {"properties": {k: wrap[k](v) for k, v in props.items()}}


class PickFieldsTest(unittest.TestCase):
    """오늘의 나조 뽑기용 새 칸 (2026-12-03)."""

    def test_extract_new_fields(self):
        p = sync.extract_props(notion_page(**{"이름": "A", "공개여부": "공개", "듣기 필요": "O", "재활용가능여부": "X",
                                             "구입처": "중고 장터", "실제 소요시간 초": 3600.0, "정가": 1500.0, "N번째 나조": 7}))
        self.assertEqual((p["sec"], p["listen"], p["reuse"], p["shop"], p["price"]), (3600, True, False, "중고 장터", 1500))
        self.assertIsInstance(p["price"], int)
        self.assertEqual(sync.extract_props(notion_page(**{"정가": 0}))["price"], 0)  # 0 = 무료 (빈칸과 다르다)
        empty = sync.extract_props(notion_page(**{"이름": "B"}))
        self.assertEqual((empty["price"], empty["sec"], empty["listen"], empty["reuse"], empty["shop"]), (None, None, False, False, None))
        self.assertIs(empty["hard"], False)  # 빈칸 = 살 수 있음
        self.assertIs(sync.extract_props(notion_page(**{"구하기 어려움": True}))["hard"], True)

    def test_hard_check_and_uncheck_reach_json(self):
        # 체크를 풀면(재입고) JSON도 False로 바뀌어야 한다. False를 "값 없음"으로 건너뛰면 감점이 영영 남는다
        data = {"A": {"num": 1, "url": "/nazotoki-reviews/a", "hard": True}}
        props = sync.extract_props(notion_page(**{"이름": "A", "공개여부": "공개", "N번째 나조": 1}))
        sync.diff_and_apply({"A": props}, data, {})
        self.assertIs(data["A"]["hard"], False)
        new = sync.diff_and_apply({"B": sync.extract_props(notion_page(**{"이름": "B", "공개여부": "공개", "구하기 어려움": True}))}, data, {"B": "/nazotoki-reviews/b"})
        self.assertIs(new["new"][0][1]["hard"], True)

    def test_new_entry_leaves_out_unknown_price(self):
        props = sync.extract_props(notion_page(**{"이름": "새것", "공개여부": "공개", "실제 소요시간 초": 4000, "N번째 나조": 200}))
        changes = sync.diff_and_apply({"새것": props}, {}, {"새것": "/nazotoki-reviews/new"})
        entry = changes["new"][0][1]
        self.assertNotIn("price", entry)  # 빈칸 = 가격 미확인 → 칸 자체를 넣지 않는다
        self.assertEqual((entry["sec"], entry["listen"]), (4000, False))

    def test_fill_covers_reads_og_image_once(self):
        html = b'<head><meta property="og:image" content="https://assets.super.so/x/images/y/c.webp"/></head>'
        resp = mock.MagicMock()
        resp.__enter__.return_value.read.return_value = html
        data = {"A": {"url": "/nazotoki-reviews/a"},
                "B": {"url": "/nazotoki-reviews/b", "cover": "https://old"},
                "C": {"url": "/nazotoki-reviews/c", "hidden": True}}
        with mock.patch.object(sync.urllib.request, "urlopen", return_value=resp) as op:
            self.assertEqual(sync.fill_covers(data), ["A"])
            self.assertEqual(sync.fill_covers(data), [])  # 이미 채운 항목은 다시 열지 않는다
        self.assertEqual(op.call_count, 1)  # 커버 있는 B, 비공개 C는 열지 않는다
        self.assertEqual(data["A"]["cover"], "https://assets.super.so/x/images/y/c.webp")
        self.assertEqual(data["B"]["cover"], "https://old")


class ResolveNewUrlsTest(unittest.TestCase):
    """새 리뷰 제목 ↔ Super 페이지 제목 대조 (실제 사례로)."""
    PAGES = {
        "/nazotoki-reviews/controller": "컨트롤러 CONTROLLER",
        "/nazotoki-reviews/game-continues": "게임은 계속된다 참가자 한정 나조 ゲームは続く",
        "/nazotoki-reviews/korean": "무비무드 디저트 퍼즐 팩",
        "/nazotoki-reviews/q": "큐 Q",
        "/nazotoki-reviews/tumbleweed-allstar-the-last": "텀블위드 올스타 더 라스트 TUMBLEWEED ALLSTAR THE LAST",
    }

    def fake_urlopen(self, req, timeout=None):
        path = req.full_url.replace("https://nazo.monbbang.me", "")
        html = f"<title>{self.PAGES[path]}{sync.PAGE_TITLE_SUFFIX}</title>".encode("utf-8")
        resp = mock.MagicMock()
        resp.__enter__.return_value.read.return_value = html
        return resp

    def resolve(self, titles):
        with mock.patch.object(sync.urllib.request, "urlopen", self.fake_urlopen):
            return sync.resolve_new_urls(titles, {}, list(self.PAGES))

    def test_matches_abbreviated_original_title(self):
        got = self.resolve(["CONTROLLER", "ゲームは続く 公演参加者限定の持ち帰りナゾ", "무비무드 디저트 퍼즐 팩"])
        self.assertEqual(got, {
            "CONTROLLER": "/nazotoki-reviews/controller",
            "ゲームは続く 公演参加者限定の持ち帰りナゾ": "/nazotoki-reviews/game-continues",
            "무비무드 디저트 퍼즐 팩": "/nazotoki-reviews/korean",
        })

    def test_matches_title_in_corner_brackets(self):
        # 노션 제목의 『』 때문에 #99·#100이 3주간 빠졌던 사례 (2026-12-03 수정)
        self.assertEqual(self.resolve(["『Q』", "『TUMBLEWEED ALLSTAR THE LAST』"]), {
            "『Q』": "/nazotoki-reviews/q",
            "『TUMBLEWEED ALLSTAR THE LAST』": "/nazotoki-reviews/tumbleweed-allstar-the-last",
        })

    def test_unrelated_title_stays_unmatched(self):
        self.assertEqual(self.resolve(["ゲーム 全く別の作品"]), {})


if __name__ == "__main__":
    unittest.main()
