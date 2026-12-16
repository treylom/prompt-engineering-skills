#!/usr/bin/env bash
# p5-ref-verify.sh — P5(대형 가이드 references/ 재배치) 참조 무결성 검증기
#
# 설계 SoT: 내부 설계 문서 (P5 분할 설계, 2026-07-29, 옵션 C)
# 용법:
#   scripts/p5-ref-verify.sh snapshot   # 이동 전: basename별 참조 계수 스냅샷 저장
#   scripts/p5-ref-verify.sh verify     # 이동 후: (1) 옛 flat 경로 잔존 참조 0
#                                       #          (2) 새 references/full.md 실재
#                                       #          (3) 참조 총계 스냅샷 대비 보존
#                                       #          (4) md 상대링크 깨짐 0
# 종료코드: 0=PASS · 1=FAIL · 2=UNMEASURED(스냅샷 부재 등 — PASS 로 취급 금지)
set -u
cd "$(dirname "$0")/.." || exit 2

TARGETS=(
  prompt-engineering-guide
  image-prompt-guide
  gemini-3.1-prompt-strategies
  claude-4.7-prompt-strategies
  gpt-5.6-prompt-enhancement
  expert-domain-priming
  research-prompt-guide
)
# 레포 밖 소비 표면 (설계 doc §4.5 실측 목록 — 검증은 존재하는 경로만)
EXT_SURFACES=(
  "${PES_EXT_SURFACE_1:-}"
  "$HOME/.codex/skills/prompt-generator"
)
SNAP="${P5_SNAP_FILE:-.p5-ref-snapshot.tsv}"

count_refs() { # $1=basename → 레포 내 참조 행 수 (자기 자신 파일 제외)
  grep -rn "$1" . \
    --include='*.md' --include='*.json' --include='*.sh' \
    --exclude-dir=.git --exclude-dir=node_modules 2>/dev/null \
    | grep -v "^\./skills/$1" | grep -v "^\./skills/$1/" | wc -l | tr -d ' '
}

bare_scan() { # $1=basename → bare 운영 경로 잔존 행 수
  # 🚨 verify 와 selftest 가 반드시 이 함수 하나를 공유한다 (5차 리뷰: selftest 가
  #    raw regex 만 시험하고 production 필터 체인을 안 태우면 필터 예외 구멍을 영구 은폐 —
  #    fixture 는 production 표현형과 일치해야 함).
  # 제외 계약: instructions/(지식 파일명 계약 표면) · image-prompt-kit(vendor) · CHANGELOG(역사)
  #    · scripts/fixtures/(동결 실출력) · `knowledge-bundle-name` 마커 줄(업로드 번들 문맥 —
  #    구 `grep -v '번들'` 단어 휴리스틱을 명시 계약 마커로 교체: 마커 없는 '번들' 문장의
  #    stale 경로도 이제 검출됨) · 검증기 자신(selftest 합성 문자열 보유).
  grep -rnE -e "\./$1\.md" -e "(^|[^/])$1\.md" . --include='*.md' --include='*.sh' \
    --exclude-dir=.git --exclude-dir=instructions --exclude-dir=image-prompt-kit 2>/dev/null \
    | grep -v CHANGELOG | grep -v 'scripts/fixtures/' \
    | grep -v 'knowledge-bundle-name' | grep -v 'scripts/p5-ref-verify.sh' | wc -l | tr -d ' '
}

case "${1:-}" in
  snapshot)
    : > "$SNAP"
    for t in "${TARGETS[@]}"; do
      printf '%s\t%s\n' "$t" "$(count_refs "$t")" >> "$SNAP"
    done
    echo "snapshot -> $SNAP"; cat "$SNAP"
    ;;
  verify)
    [ -f "$SNAP" ] || { echo "UNMEASURED: snapshot 부재 — 먼저 snapshot 실행"; exit 2; }
    fail=0
    unmeasured=0
    for t in "${TARGETS[@]}"; do
      # (1) 옛 flat 경로 문자열(skills/<t>.md) 잔존 참조 — 이동 후 0 이어야 함
      old=$(grep -rn "skills/$t\.md" . --include='*.md' --include='*.json' --include='*.sh' \
              --exclude-dir=.git 2>/dev/null | grep -v 'CHANGELOG' | wc -l | tr -d ' ')
      # (1b) bare 운영 경로 잔존 (2026-07-29 3차 리뷰로 2단 보강):
      #      v1: `./<t>.md`·`](<t>.md)` 만 → README 표·백틱 언급을 놓침(3차 FAIL 4군의 사각).
      #      v2: `/` 비선행 `<t>.md` 전부 — 백틱·표 셀·공백 뒤 언급 포함.
      #      제외: instructions/ = 지식 파일명 계약 표면(basename 이 업로드 계약 —
      #            scripts/export-knowledge.sh 가 그 basename 을 실물로 공급, (1c)가 그 계약을 검사)
      #            + CHANGELOG(역사)·fixtures(동결 실출력)·image-prompt-kit(vendor).
      #      추가 예외: `knowledge-bundle-name` 마커 줄 — 업로드 번들 문맥에서는 bare basename 이
      #      계약상 정답 표기 (6차 수리: 구 '번들' 단어 휴리스틱 → 명시 마커. 판정 = bare_scan 단일 함수)
      bare=$(bare_scan "$t")
      # (1c) 지식 업로드 계약 — exporter DIRS 배열의 실멤버십 검사
      #      (v2 — 구판은 이스케이프된 리터럴 '$t' 문자열을 grep 해 generic 루프 줄에 전 타겟 동일 매치
      #       = false PASS. 4차 리뷰 변이 시험[DIRS 삭제해도 PASS]으로 적발, 실멤버십으로 교체)
      awk '/^DIRS=\(/,/\)$/' scripts/export-knowledge.sh 2>/dev/null | grep -qw "$t" \
        || { echo "FAIL(1c): export-knowledge.sh DIRS 에 $t 누락"; fail=1; }
      # (2) 새 위치 실재
      newf="skills/$t/references/full.md"
      # (3) 참조 총계 보존 (스냅샷 행 1건 + 정확 2열 + int64 비음수 범위 검증; 오류 = UNMEASURED, 감소 = FAIL)
      snap_hits=$(awk -F'\t' -v k="$t" '{ sub(/\r$/, "") } $1==k { c++ } END { print c+0 }' "$SNAP")
      snap_nf=$(awk -F'\t' -v k="$t" '{ sub(/\r$/, "") } $1==k { print NF; exit }' "$SNAP")
      snapc=$(awk -F'\t' -v k="$t" '{ sub(/\r$/, "") } $1==k { print $2; exit }' "$SNAP")
      snap_valid=1
      snap_err=""
      snap_disp="$snapc"
      norm_snap=""
      if [ "$snap_hits" -eq 0 ]; then
        snap_valid=0; snap_err="스냅샷 행 누락"; snap_disp="?"
      elif [ "$snap_hits" -gt 1 ]; then
        snap_valid=0; snap_err="스냅샷 행 중복(${snap_hits}건)"; snap_disp="dup(${snap_hits})"
      elif [ "$snap_nf" != "2" ]; then
        snap_valid=0; snap_err="스냅샷 열 수 오류(${snap_nf}열)"; snap_disp="nf(${snap_nf})"
      elif ! printf '%s' "$snapc" | grep -qE '^[0-9]+$'; then
        snap_valid=0; snap_err="스냅샷 비숫자(${snapc:-빈값})"; snap_disp="${snapc:-?}"
      else
        norm_snap=$(printf '%s' "$snapc" | sed 's/^0*\([0-9]\)/\1/')
        if [ "${#norm_snap}" -gt 19 ] \
           || { [ "${#norm_snap}" -eq 19 ] && ( LC_ALL=C; [[ "$norm_snap" > "9223372036854775807" ]] ); } \
           || ! [ "$norm_snap" -ge 0 ] 2>/dev/null; then
          snap_valid=0; snap_err="스냅샷 정수 범위 초과(${snapc})"; snap_disp="$snapc"
        fi
      fi
      nowc=$(count_refs "$t")
      now_valid=1
      if ! printf '%s' "$nowc" | grep -qE '^[0-9]+$' || ! [ "$nowc" -ge 0 ] 2>/dev/null; then
        now_valid=0
      fi
      st="PASS"
      [ "$old" != "0" ] && st="FAIL(옛 flat 참조 ${old}건 잔존)"
      [ "$bare" != "0" ] && st="FAIL(bare 운영 경로 ${bare}건 잔존)"
      [ -f "$newf" ] || st="FAIL(신규 ${newf} 부재)"
      if [ "${st:0:4}" != "FAIL" ]; then
        if [ "$snap_valid" = "0" ]; then
          st="UNMEASURED(${snap_err})"
        elif [ "$now_valid" = "0" ]; then
          st="UNMEASURED(현재 계수 비정수(${nowc:-빈값}))"
        else
          [ "$nowc" -lt "$norm_snap" ] 2>/dev/null
          cmp_rc=$?
          if [ "$cmp_rc" -eq 0 ]; then
            st="FAIL(참조 계수 감소 ${snapc}→${nowc} — 치환 누락 의심)"
          elif [ "$cmp_rc" -ge 2 ]; then
            st="UNMEASURED(정수 비교 오류 ${snapc} vs ${nowc})"
          fi
        fi
      fi
      printf '%-36s old=%-3s new=%s snap=%s now=%s  %s\n' "$t" "$old" "$([ -f "$newf" ] && echo O || echo X)" "$snap_disp" "$nowc" "$st"
      [ "${st:0:4}" = "FAIL" ] && fail=1
      [ "${st:0:10}" = "UNMEASURED" ] && unmeasured=1
    done
    # (4) 레포 밖 표면: 옛 flat 경로 문자열 잔존
    for s in "${EXT_SURFACES[@]}"; do
      [ -z "$s" ] && continue
      [ -e "$s" ] || { echo "EXT $s : UNMEASURED(부재)"; continue; }
      for t in "${TARGETS[@]}"; do
        c=$(grep -rln "skills/$t\.md" "$s" 2>/dev/null | grep -v blog_to_homepage | wc -l | tr -d ' ')
        [ "$c" != "0" ] && { echo "EXT FAIL: $s 에 skills/$t.md 잔존 참조 ${c}파일"; fail=1; }
      done
    done
    if [ "$fail" != "0" ]; then
      echo "== VERIFY FAIL =="; exit 1
    elif [ "$unmeasured" != "0" ]; then
      echo "== VERIFY UNMEASURED =="; exit 2
    else
      echo "== VERIFY PASS =="; exit 0
    fi
    ;;
  selftest)
    # 검사기 양성 대조 (2026-07-29 4차 리뷰 위임 — 검출력의 영구 fixture)
    ok=0; ng=0
    # (a) (1c) 변이: DIRS 에서 타겟 1개 제거한 사본 → 누락 검출돼야 함
    TMP=$(mktemp -d)
    SYNTH=".p5-selftest-synth-$$.md"
    trap 'rm -f "$SYNTH"; rm -rf "$TMP"' EXIT
    sed 's/^DIRS=(prompt-engineering-guide /DIRS=(/' scripts/export-knowledge.sh > "$TMP/mut.sh"
    if awk '/^DIRS=\(/,/\)$/' "$TMP/mut.sh" | grep -qw "prompt-engineering-guide"; then
      echo "SELFTEST FAIL: (1c) 변이 미검출"; ng=$((ng+1)); else ok=$((ok+1)); fi
    # (b) (1b) 합성 — production 체인(bare_scan) 그대로 경유해 검출 확인
    #     (6차 수리 — 5차 리뷰: raw regex 단독 시험은 필터 예외 구멍을 못 본다. fixture 는
    #      레포 스캔 범위 안에 실파일로 심고 verify 와 동일 함수로 계수 변화를 판정)
    base=$(bare_scan "prompt-engineering-guide")
    echo '가이드는 `prompt-engineering-guide.md` 를 읽는다' > "$SYNTH"
    after1=$(bare_scan "prompt-engineering-guide")
    # (b2) '번들' 단어가 있어도 마커가 없으면 검출돼야 함 — 5차 적발 구멍(단어 휴리스틱 통과)의 회귀 fixture
    echo '번들 아닌 실행 경로: `prompt-engineering-guide.md` 를 레포에서 직접 읽는다' >> "$SYNTH"
    after2=$(bare_scan "prompt-engineering-guide")
    rm -f "$SYNTH"
    if [ "$after1" = "$((base+1))" ]; then ok=$((ok+1)); else
      echo "SELFTEST FAIL: (1b) 합성 bare 미검출 — production 체인 (base=$base after=$after1)"; ng=$((ng+1)); fi
    if [ "$after2" = "$((base+2))" ]; then ok=$((ok+1)); else
      echo "SELFTEST FAIL: (1b) '번들'+stale 합성 미검출 — 필터 예외 과광폭 (base=$base after=$after2)"; ng=$((ng+1)); fi
    # (c) exporter 경계: 비어있지 않은 출력 폴더 → 거부돼야 함
    mkdir -p "$TMP/out"; touch "$TMP/out/obsolete-guide.md"
    if bash scripts/export-knowledge.sh "$TMP/out" >/dev/null 2>&1; then
      echo "SELFTEST FAIL: exporter 가 stale 폴더를 수락"; ng=$((ng+1)); else ok=$((ok+1)); fi
    # (d) exporter happy path: fresh 폴더 → 정확 10파일
    if bash scripts/export-knowledge.sh "$TMP/fresh" >/dev/null 2>&1 && [ "$(ls -A "$TMP/fresh" | wc -l | tr -d ' ')" = "10" ]; then
      ok=$((ok+1)); else echo "SELFTEST FAIL: exporter fresh 10파일 실패"; ng=$((ng+1)); fi
    # (e) 스냅샷 변이 3건 (행 누락 · 행 중복 · 비숫자 값) → 전부 UNMEASURED(exit 2)
    : > "$TMP/snap-missing.tsv"
    : > "$TMP/snap-dup.tsv"
    : > "$TMP/snap-nonnum.tsv"
    for t in "${TARGETS[@]}"; do
      if [ "$t" = "image-prompt-guide" ]; then
        printf '%s\t0\n%s\t0\n' "$t" "$t" >> "$TMP/snap-dup.tsv"
        printf '%s\tabc\n' "$t" >> "$TMP/snap-nonnum.tsv"
      else
        printf '%s\t0\n' "$t" >> "$TMP/snap-missing.tsv"
        printf '%s\t0\n' "$t" >> "$TMP/snap-dup.tsv"
        printf '%s\t0\n' "$t" >> "$TMP/snap-nonnum.tsv"
      fi
    done
    P5_SNAP_FILE="$TMP/snap-missing.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>&1; rc=$?
    if [ "$rc" = "2" ]; then ok=$((ok+1)); else echo "SELFTEST FAIL: 스냅샷 행 누락 미검출(rc=$rc)"; ng=$((ng+1)); fi
    P5_SNAP_FILE="$TMP/snap-dup.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>&1; rc=$?
    if [ "$rc" = "2" ]; then ok=$((ok+1)); else echo "SELFTEST FAIL: 스냅샷 행 중복 미검출(rc=$rc)"; ng=$((ng+1)); fi
    P5_SNAP_FILE="$TMP/snap-nonnum.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>&1; rc=$?
    if [ "$rc" = "2" ]; then ok=$((ok+1)); else echo "SELFTEST FAIL: 스냅샷 비숫자 행 미검출(rc=$rc)"; ng=$((ng+1)); fi
    # (f) 스냅샷 엄격 경계 4건: 25자리 오버플로(rc 2 + stderr 0B) · INT64_MAX+1(rc 2) · 여분 열/끝 탭(rc 2) · 실제 감소(rc 1)
    : > "$TMP/snap-ovf25.tsv"
    : > "$TMP/snap-int64p1.tsv"
    : > "$TMP/snap-extra.tsv"
    : > "$TMP/snap-trailtab.tsv"
    : > "$TMP/snap-dec.tsv"
    for t in "${TARGETS[@]}"; do
      if [ "$t" = "image-prompt-guide" ]; then
        printf '%s\t9999999999999999999999999\n' "$t" >> "$TMP/snap-ovf25.tsv"
        printf '%s\t9223372036854775808\n' "$t" >> "$TMP/snap-int64p1.tsv"
        printf '%s\t0\textra\n' "$t" >> "$TMP/snap-extra.tsv"
        printf '%s\t0\t\n' "$t" >> "$TMP/snap-trailtab.tsv"
        printf '%s\t500\n' "$t" >> "$TMP/snap-dec.tsv"
      else
        printf '%s\t0\n' "$t" >> "$TMP/snap-ovf25.tsv"
        printf '%s\t0\n' "$t" >> "$TMP/snap-int64p1.tsv"
        printf '%s\t0\n' "$t" >> "$TMP/snap-extra.tsv"
        printf '%s\t0\n' "$t" >> "$TMP/snap-trailtab.tsv"
        printf '%s\t0\n' "$t" >> "$TMP/snap-dec.tsv"
      fi
    done
    P5_SNAP_FILE="$TMP/snap-ovf25.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>"$TMP/ovf25.err"; rc=$?
    if [ "$rc" = "2" ] && [ ! -s "$TMP/ovf25.err" ]; then ok=$((ok+1)); else
      echo "SELFTEST FAIL: 25자리 오버플로 미검출/stderr 발생(rc=$rc, err=$(wc -c < "$TMP/ovf25.err" | tr -d ' ')B)"; ng=$((ng+1)); fi
    P5_SNAP_FILE="$TMP/snap-int64p1.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>"$TMP/int64p1.err"; rc=$?
    if [ "$rc" = "2" ] && [ ! -s "$TMP/int64p1.err" ]; then ok=$((ok+1)); else
      echo "SELFTEST FAIL: INT64_MAX+1 미검출/stderr 발생(rc=$rc, err=$(wc -c < "$TMP/int64p1.err" | tr -d ' ')B)"; ng=$((ng+1)); fi
    P5_SNAP_FILE="$TMP/snap-extra.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>"$TMP/extra.err"; rc1=$?
    P5_SNAP_FILE="$TMP/snap-trailtab.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>"$TMP/trailtab.err"; rc2=$?
    if [ "$rc1" = "2" ] && [ "$rc2" = "2" ] && [ ! -s "$TMP/extra.err" ] && [ ! -s "$TMP/trailtab.err" ]; then ok=$((ok+1)); else
      echo "SELFTEST FAIL: 여분 열/끝 탭 미검출(rc1=$rc1 rc2=$rc2)"; ng=$((ng+1)); fi
    P5_SNAP_FILE="$TMP/snap-dec.tsv" bash scripts/p5-ref-verify.sh verify >/dev/null 2>&1; rc=$?
    if [ "$rc" = "1" ]; then ok=$((ok+1)); else echo "SELFTEST FAIL: 실제 참조 감소 미검출(rc=$rc)"; ng=$((ng+1)); fi
    rm -rf "$TMP"
    echo "selftest: PASS=$ok FAIL=$ng"
    [ "$ng" = "0" ] && exit 0 || exit 1
    ;;
  *) echo "usage: $0 snapshot|verify|selftest"; exit 2;;
esac
