#!/bin/zsh
# 🍋 노션 리뷰 데이터를 사이트에 반영 (더블클릭 + 매일 예약 작업 공용)
cd "$(dirname "$0")"
rc=0

echo "🍋 나조 데이터 동기화를 시작합니다..."
echo ""

python3 sync_nazo_data.py

if [[ -n "$(git status --porcelain nazo_data.json 검색어_맵핑.xlsx)" ]]; then
  echo ""
  # 깨진 데이터 파일이 사이트로 나가지 않게 커밋 전에 확인
  if python3 -c 'import json; json.load(open("nazo_data.json", encoding="utf-8"))'; then
    echo "📤 사이트에 배포 중..."
    git add nazo_data.json 검색어_맵핑.xlsx
    # 경로를 지정해 이 두 파일만 커밋 (다른 세션이 스테이징해 둔 파일이 딸려 가지 않게)
    git commit -m "리뷰 데이터 동기화 ($(date '+%Y-%m-%d %H:%M'))" -- nazo_data.json 검색어_맵핑.xlsx
    # 푸시가 거절되면(그 사이 봇이 커밋) 최신을 받아 한 번만 다시 시도
    if git push origin main || { git pull --rebase --autostash origin main && git push origin main; }; then
      echo ""
      echo "✅ 배포 완료! 몇 분 안에 사이트에 반영됩니다."
    else
      echo ""
      echo "❌ 푸시 실패 — 커밋은 이 Mac에 남아 있습니다. 위 메시지를 확인하세요."
      rc=1
    fi
  else
    echo "❌ nazo_data.json이 깨져 있어 커밋하지 않았습니다."
    rc=1
  fi
else
  echo ""
  echo "✅ 변경사항이 없습니다 — 이미 최신 상태예요."
fi

# 더블클릭으로 연 터미널 창에서만 대기 (예약 작업엔 터미널이 없어 여기서 멈추면 안 됨)
if [[ -t 0 ]]; then
  echo ""
  read -k 1 "?아무 키나 누르면 창이 닫힙니다."
fi
exit $rc
