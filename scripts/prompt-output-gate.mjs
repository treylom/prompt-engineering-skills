#!/usr/bin/env node
/**
 * prompt-output-gate.mjs — /prompt 산출물 코드 게이트
 *
 * 의존성 0 (node 표준 모듈만). 공냥 킷 `check_prompt.mjs` 패턴 참조 — 킷 자체는 무수정.
 *
 * 사용법
 *   node scripts/prompt-output-gate.mjs <파일>                 # 산출 텍스트 판정
 *   cat out.md | node scripts/prompt-output-gate.mjs -         # stdin 판정
 *   node scripts/prompt-output-gate.mjs --check-versions       # 리포 버전(A5)·거울(A7)·GPTs 길이(A8) 정합
 *   node scripts/prompt-output-gate.mjs --test                 # fixture 셀프테스트
 *
 * 플래그
 *   --mode interactive|auto|batch     기본 interactive
 *   --purpose text|image|video|research  미지정 시 본문에서 추정
 *   --json                            결과를 JSON 으로 출력
 *
 * 종료코드
 *   0 = PASS       모든 판정 축 통과
 *   1 = FAIL       하나 이상 축 위반 (축별 사유 stdout)
 *   2 = UNMEASURED 잴 수 없었음 (빈 입력·파일 부재·목적 판별 실패 등)
 *                  ⚠️ 2 를 통과로 취급하지 말 것. 안 잰 것은 통과가 아니다.
 *
 * 판정 축
 *   A1 five_options   5가지 옵션 전건 (interactive 전용 — auto/batch 는 구조적 면제)
 *   A2 expert_anchor  전문가 지명 (대원칙 §1) — 목적별 판정
 *   A3 target_line    "타겟: <모델>" 같은 줄 1줄 또는 파싱된 JSON `target_model` (대원칙 §2 — 빈값·충돌·비JSON 차단)
 *   A4 kit_ar         image + 킷 타겟(gpt-image-2/$imagegen)일 때 끝 `AR x:y` (레거시 웹 UI §L JSON 4조건만 면제 · 타겟 미확정 시 UNMEASURED)
 *   A5 version_sync   9개 표면(plugin.json ×2 · marketplace · 명령+거울 · GPTs · Gems ×3)  (--check-versions · --test)
 *   A6 dollar_digit   호출 본문 파일(commands 의 md · 각 스킬의 SKILL.md · prompt-command.md 거울)에 달러 기호+숫자 0곳  (--test 전용)
 *   A7 mirror_sync    commands/prompt.md ≡ skills/prompt/references/prompt-command.md 원시 바이트 동일  (--check-versions · --test)
 *   A8 gpts_paste_len GPTs 붙여넣기 본문 코드 포인트·UTF-16 ≤ 7,850  (--check-versions · --test)
 *
 * ⚠️ 이 게이트가 재는 것은 **구조**다. "그 이름이 실존 인물인가", "그 어휘가 충분히
 *    구체적인가" 같은 의미 판정은 정규식의 사정거리 밖이라 note 로만 고지한다.
 *    음성 결과는 "없다" 가 아니라 "이 도구로는 안 보인다" 로 적는다.
 */

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");

/* ── 판정 결과 3값 ───────────────────────────────────────── */
const PASS = "pass", FAIL = "fail", UNMEASURED = "unmeasured";

const axis = (id, name, status, msg, note) => ({ id, name, status, msg, ...(note ? { note } : {}) });

/* ── A1: 5가지 옵션 ──────────────────────────────────────────
   번호가 아니라 라벨로 잡는다. 실제 결함(에이전트 모드 누락)은 5번 라벨의
   부재로 나타나고, 번호만 세면 "16:9" 의 1·9 같은 숫자에 오염된다. */
const OPTION_LABELS = [
  { n: 1, name: "바로 실행", re: /바로\s*실행|즉시\s*실행/ },
  { n: 2, name: "자동 개선", re: /자동\s*개선/ },
  { n: 3, name: "직접 개선", re: /직접\s*(?:개선|수정)/ },
  { n: 4, name: "기타", re: /기타/ },
  { n: 5, name: "에이전트 모드", re: /에이전트\s*모드/ },
];

function checkFiveOptions(text, mode) {
  if (mode !== "interactive") {
    return axis("A1", "five_options", PASS,
      `면제 — ${mode} 모드는 5옵션 제시가 구조적으로 배제됨(사용자 대기 없음)`);
  }
  const missing = OPTION_LABELS.filter((o) => !o.re.test(text));
  if (missing.length === 0) return axis("A1", "five_options", PASS, "5가지 옵션 전건 존재");
  return axis("A1", "five_options", FAIL,
    `옵션 ${missing.length}개 누락: ${missing.map((m) => `${m.n}번 "${m.name}"`).join(" · ")}`);
}

/* ── A2: 전문가 지명 (대원칙 §1) ───────────────────────────── */
const ROLE_RE = /<role>\s*당신은\s*([^<\n]+?)\s*입니다/;
// 지명이 아니라 자리표시자·빈 수사인 경우
const PLACEHOLDER_RE = /^(?:\[?[^\]]*전문가[^\]]*\]?|최고의?\s*\S*|뛰어난\s*\S*|훌륭한\s*\S*|숙련된\s*\S*|해당\s*분야\s*\S*|X|OOO|___+)$/;
const EMPTY_RHETORIC_RE = /전문가처럼|최고급|프로처럼|고퀄리티/;

const IMG_SLOT_RE = /(?:Director\s+signature|Lens\s+character)\s*[:：]\s*\S/i;
const IMG_SECTION_RE = [/Camera\s*[:：]\s*\S/i, /Lighting\s*[:：]\s*\S/i, /Colou?r\s+grading\s*[:：]\s*\S/i];
const VIDEO_NAME_RE = /(?:"?cinematographer"?\s*[:：]\s*"?([^",\n}]+)|시네마토그래퍼\s*[:：]?\s*([^\n,]+)|촬영감독\s*[:：]?\s*([^\n,]+))/i;

function checkExpertAnchor(text, purpose) {
  const semanticNote =
    "구조만 판정함 — 지명된 이름이 실존 인물인지, 시각 어휘가 충분히 구체적인지는 이 도구로는 안 보임";

  if (purpose === "image") {
    const slot = IMG_SLOT_RE.test(text);
    const sections = IMG_SECTION_RE.filter((re) => re.test(text)).length;
    const hasRoleName = ROLE_RE.test(text);
    if (slot || sections >= 2) {
      return axis("A2", "expert_anchor", PASS,
        slot ? "시각 언어 앵커 슬롯 존재(Director signature / Lens character)"
             : `시각 어휘 섹션 ${sections}/3 존재(Camera·Lighting·Color grading)`,
        semanticNote);
    }
    if (hasRoleName) {
      return axis("A2", "expert_anchor", FAIL,
        "이름 지명만 있고 시각 언어 앵커가 없음 — 이미지는 `Director signature:`·`Lens character:` 슬롯 또는 Camera·Lighting·Color grading 구체 어휘가 있어야 충족(대원칙 §1)");
    }
    return axis("A2", "expert_anchor", FAIL, "전문가 앵커 부재 — 시각 언어 앵커도 role 지명도 없음");
  }

  if (purpose === "video") {
    const m = text.match(VIDEO_NAME_RE);
    const name = m ? (m[1] || m[2] || m[3] || "").trim() : "";
    if (name && !PLACEHOLDER_RE.test(name)) {
      return axis("A2", "expert_anchor", PASS, `시네마토그래퍼 지명 존재: "${name}"`, semanticNote);
    }
    if (m) {
      return axis("A2", "expert_anchor", FAIL,
        `시네마토그래퍼 칸은 있으나 지명이 자리표시자/빈 값: "${name}"`);
    }
    return axis("A2", "expert_anchor", FAIL, "시네마토그래퍼 지명 부재(대원칙 §1)");
  }

  // text / research
  const m = text.match(ROLE_RE);
  if (!m) {
    return axis("A2", "expert_anchor", FAIL,
      "`<role>당신은 [전문가명]입니다` 정규 패턴 부재(대원칙 §1)");
  }
  const name = m[1].trim();
  if (PLACEHOLDER_RE.test(name)) {
    return axis("A2", "expert_anchor", FAIL,
      `role 은 있으나 실존 인물 지명이 아니라 자리표시자: "${name}" — 전문가는 *지명*해야 함`);
  }
  const rhetoric = text.match(EMPTY_RHETORIC_RE);
  return axis("A2", "expert_anchor", PASS, `role 지명 존재: "${name}"`,
    rhetoric ? `${semanticNote} · 빈 수사 감지("${rhetoric[0]}") — 구체 어휘로 환원 권장` : semanticNote);
}

/* ── A3/A4 공용: 타겟 선언 파서 · 모델 분류 ───────────────── */
// gpt-image / gpt-image-2 / gpt-image-2-2026-04-21 / $imagegen 만 킷 대상.
// gpt-image-2.6(Sunburst·Flare) · gpt-image-1.5 등 타 세대는 킷 계약 밖이라 면제한다.
const GPT_IMAGE_RE = /\bgpt-image(?:(?=-2(?:\b|-)(?!\.\d))-2|(?![-\d]))|\$imagegen\b/i;
const NON_KIT_IMAGE_RE = /\bgpt-image-2\.6(?:[\s-]+(?:sunburst|flare|[a-z0-9.-]+))?|\bgpt-image-1(?:\.\d+)?(?:-[a-z0-9.-]+)?|\bgemini-nano-banana-[a-z0-9.-]+|\bgemini-[a-z0-9.-]+-image(?:-[a-z0-9.-]+)?|\bgemini[\s-]+[0-9.]+[\s-]+(?:flash|pro)(?:[\s-]+lite)?[\s-]+image(?:[\s-]+preview)?|\b(?:Nano\s*Banana(?:\s*(?:Pro|[0-9]+(?:\.[0-9]+)?))?|NB[23](?:\.1)?|Gemini[-\s]+Image|Seedream(?:[\s-]*[0-9]+(?:\.[0-9]+)?)?|Midjourney(?:[\s-]*v?[0-9]+(?:\.[0-9]+)?)?|Flux(?:\.?[0-9]+(?:\.[0-9]+)?)?|Imagen(?:[\s-]*[0-9]+(?:\.[0-9]+)?)?|DALL-?E(?:[\s-]*[0-9]+)?)\b/i;
const PURE_KIT_MODEL_RE = /^(?:gpt-image(?:(?=-2(?:\b|-)(?!\.\d))-2(?:-[a-z0-9]+)*)?|\$imagegen)$/i;
const PURE_NON_KIT_MODEL_RE = /^(?:gpt-image-2\.6(?:[\s-]+(?:sunburst|flare|[a-z0-9.-]+))?|gpt-image-1(?:\.\d+)?(?:-[a-z0-9.-]+)?|gemini-nano-banana-[a-z0-9.-]+|gemini-[a-z0-9.-]+-image(?:-[a-z0-9.-]+)?|gemini[\s-]+[0-9.]+[\s-]+(?:flash|pro)(?:[\s-]+lite)?[\s-]+image(?:[\s-]+preview)?|Nano\s*Banana(?:\s*(?:Pro|[0-9]+(?:\.[0-9]+)?))?|NB[23](?:\.1)?|Gemini[-\s]+Image|Seedream(?:[\s-]*[0-9]+(?:\.[0-9]+)?)?|Midjourney(?:[\s-]*v?[0-9]+(?:\.[0-9]+)?)?|Flux(?:\.?[0-9]+(?:\.[0-9]+)?(?:\s+(?:Pro|Dev|Schnell|Ultra))?)?|Imagen(?:[\s-]*[0-9]+(?:\.[0-9]+)?)?|DALL-?E(?:[\s-]*[0-9]+)?)$/i;
const GENERIC_MODEL_SLUG_RE = /^[a-z][a-z0-9._-]*-[a-z0-9._-]+$/i;
const PAREN_NOTE_WORD_RE = /비교|대비|대신|후속|이전|기존|구세대|차세대|대체|참고|전용|제외|아님|종료|은퇴|호환|경로|자동|추천|기본|웹\s*UI|web[\s_-]?ui|legacy|§L|\b(?:vs\.?|versus|instead|replaces?|replacing|compare[ds]?|comparison|formerly|deprecated|legacy|not|without|except|from|than|like|for|note|fallback|default|auto)\b/i;
// 같은 줄 한정 — 수평 공백 [ \t]* 만 허용해 줄바꿈 너머 헤딩 등을 타겟 값으로 삼키지 않는다.
const TARGET_LINE_PATTERNS = [
  /^[ \t]*\*\*타겟\*\*[ \t]*[:：][ \t]*(.*)$/,
  /^[ \t]*\*\*타겟[ \t]*[:：]\*\*[ \t]*(.*)$/,
  /^[ \t]*\*\*타겟[ \t]*[:：][ \t]*(.*?)\*\*[ \t]*$/,
  /^[ \t]*타겟[ \t]*[:：][ \t]*(.*)$/,
];
const INVALID_TARGET_TOKEN_RE = /^(?:<[^>\n]*>|\[[^\]\n]*\]|[-—–/|·]+|N\/A|TBD|미정|없음|none|null)$/i;

const NON_WEB_UI_RE = /\b(?:API|Codex|CLI|batch|jsonl)\b|\$imagegen|킷\s*포맷|포맷\s*[AB]/i;
const WEB_UI_MARKER_RE = /웹\s*UI|web[\s_-]?ui|ChatGPT|GPTs|legacy|§L/i;
const WEB_UI_PHRASE_RE = /웹\s*UI\s*(?:간이\s*)?경로|gpt-image\s*자동\s*생성\s*\(1번\s*선택\)|legacy\s*부록|§L/i;
const AR_VALUE_RE = /^\d{1,2}\s*:\s*\d{1,2}$/;
// 줄 시작 앵커 ❌ — 킷 포맷 B(화보 콤마형)는 한 문단 끝에 `AR x:y` 가 이어 붙는다.
const AR_TAIL_RE = /\bAR\s+\d{1,2}\s*:\s*\d{1,2}\s*$/;

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function stripOuterWrappers(s) {
  let v = String(s ?? "").trim();
  for (let i = 0; i < 4; i++) {
    const prev = v;
    if (v.length >= 4 && v.startsWith("**") && v.endsWith("**") && !v.slice(2, -2).includes("**")) {
      v = v.slice(2, -2).trim();
    } else if (v.length >= 2 && v.startsWith("`") && v.endsWith("`") && !v.slice(1, -1).includes("`")) {
      v = v.slice(1, -1).trim();
    }
    if (v === prev) break;
  }
  return v;
}

function canonId(s) {
  return String(s ?? "").toLowerCase().replace(/[\s_-]+/g, " ").trim();
}

function aliasKeysFor(s) {
  const c = canonId(s);
  const keys = new Set();
  if (!c) return keys;
  keys.add(c);
  if (/^(?:nano\s*banana\s*3|nb3|gemini\s*nano\s*banana\s*3)$/.test(c)) keys.add("alias:nano-banana-3");
  else if (/^(?:nano\s*banana\s*2\.1|nb2\.1|gemini\s*nano\s*banana\s*2\.1)$/.test(c)) keys.add("alias:nano-banana-2.1");
  else if (/^(?:nano\s*banana\s*2|nb2|gemini\s*nano\s*banana\s*2|gemini\s*3\.1\s*flash\s*image(?:\s*preview)?)$/.test(c)) keys.add("alias:nano-banana-2");
  else if (/^(?:gpt\s*image\s*2(?:\s*2026\s*04\s*21)?|gpt\s*image)$/.test(c)) keys.add("alias:gpt-image-2");
  else if (/^gpt\s*image\s*2\.6\s*sunburst$/.test(c)) keys.add("alias:gpt-image-2.6-sunburst");
  else if (/^gpt\s*image\s*2\.6\s*flare$/.test(c)) keys.add("alias:gpt-image-2.6-flare");
  return keys;
}

function splitTargetValue(raw) {
  const cleaned = stripOuterWrappers(raw);
  const parens = [];
  const parenRe = /[(\uFF08]([^()\uFF08\uFF09]*)[)\uFF09]/g;
  let m;
  while ((m = parenRe.exec(cleaned)) !== null) {
    const inner = stripOuterWrappers(m[1]);
    if (inner) parens.push(inner);
  }
  const idxParen = cleaned.search(/[(\uFF08]/);
  const idxDash = cleaned.search(/[ \t]+(?:—|–|-)[ \t]+/);
  const sepIdx = idxParen < 0 ? idxDash : (idxDash < 0 ? idxParen : Math.min(idxParen, idxDash));
  const head = stripOuterWrappers(sepIdx >= 0 ? cleaned.slice(0, sepIdx) : cleaned);
  return { raw: cleaned, head, parens };
}

function analyzeTargetDeclaration(kind, rawValue, meta = {}) {
  if (typeof rawValue !== "string") {
    return {
      kind,
      ...meta,
      raw: String(rawValue),
      head: "",
      parens: [],
      invalid: true,
      invalidReason: `${kind === "json" ? "JSON target_model" : "타겟 줄"} 값이 문자열이 아님(${typeof rawValue})`,
      conflict: false,
      conflictReason: "",
      imageClass: "other",
      idSet: new Set(),
    };
  }
  const { raw, head, parens } = splitTargetValue(rawValue);
  if (!raw || PLACEHOLDER_RE.test(raw) || INVALID_TARGET_TOKEN_RE.test(raw)) {
    return {
      kind, ...meta, raw, head, parens,
      invalid: true,
      invalidReason: !raw ? "타겟 값이 비어 있음" : `타겟 값이 자리표시자/무효 토큰: "${raw}"`,
      conflict: false, conflictReason: "", imageClass: "other", idSet: new Set(),
    };
  }
  if (!head || PLACEHOLDER_RE.test(head) || INVALID_TARGET_TOKEN_RE.test(head)) {
    return {
      kind, ...meta, raw, head, parens,
      invalid: true,
      invalidReason: !head
        ? `본 모델 없이 괄호 주석/메모만 존재: "${raw}"`
        : `타겟 본 모델이 자리표시자/무효 토큰: "${head}"`,
      conflict: false, conflictReason: "", imageClass: "other", idSet: new Set(),
    };
  }

  const headKit = GPT_IMAGE_RE.test(head);
  const headNonKit = NON_KIT_IMAGE_RE.test(head);
  let conflict = false;
  let conflictReason = "";
  let imageClass = "other";
  const idSet = new Set();
  for (const k of aliasKeysFor(head)) idSet.add(k);

  if (headKit && headNonKit) {
    conflict = true;
    conflictReason = `단일 타겟("${raw}")에 킷·비킷 모델 혼재`;
  } else if (headKit) {
    imageClass = "kit";
  } else if (headNonKit) {
    imageClass = "non_kit";
  }

  const adoptedParenClasses = new Set();
  for (const p of parens) {
    if (PAREN_NOTE_WORD_RE.test(p)) continue;
    let pClass = null;
    if (PURE_KIT_MODEL_RE.test(p)) pClass = "kit";
    else if (PURE_NON_KIT_MODEL_RE.test(p)) pClass = "non_kit";
    else if (GENERIC_MODEL_SLUG_RE.test(p)) {
      for (const k of aliasKeysFor(p)) idSet.add(k);
      continue;
    } else {
      continue;
    }

    if (headKit || headNonKit) {
      if (pClass !== imageClass) {
        conflict = true;
        conflictReason = `타겟 본 모델("${head}")과 괄호 모델 ID("${p}")의 킷/비킷 클래스 충돌`;
      } else {
        for (const k of aliasKeysFor(p)) idSet.add(k);
      }
    } else {
      adoptedParenClasses.add(pClass);
      for (const k of aliasKeysFor(p)) idSet.add(k);
    }
  }

  if (!headKit && !headNonKit && adoptedParenClasses.size > 0) {
    if (adoptedParenClasses.size > 1) {
      conflict = true;
      conflictReason = `괄호 모델 ID 간 킷/비킷 클래스 충돌("${raw}")`;
    } else {
      imageClass = [...adoptedParenClasses][0];
    }
  }

  return {
    kind, ...meta, raw, head, parens,
    invalid: false, invalidReason: "",
    conflict, conflictReason,
    imageClass, idSet,
  };
}

function setsOverlap(a, b) {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

function scanDocumentStructure(text) {
  const norm = text.replace(/\r\n?/g, "\n");
  const lines = norm.split("\n");
  const fences = [];
  const outsideLines = [];
  let inFence = false;
  let fenceLen = 0;
  let fenceLang = "";
  let fenceBody = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inFence) {
      const open = line.match(/^[ \t]*(`{3,})([^`\n]*)$/);
      if (open) {
        inFence = true;
        fenceLen = open[1].length;
        fenceLang = open[2].trim();
        fenceBody = [];
        continue;
      }
      outsideLines.push({ lineNo: i + 1, text: line });
    } else {
      const closeRe = new RegExp(`^[ \\t]*\`{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        fences.push({ lang: fenceLang, body: fenceBody.join("\n"), parsedJson: null });
        inFence = false;
        fenceLen = 0;
        fenceLang = "";
        fenceBody = [];
      } else {
        fenceBody.push(line);
      }
    }
  }
  return { norm, fences, outsideLines };
}

function parseTargetDeclarations(text) {
  const { norm, fences, outsideLines } = scanDocumentStructure(text);
  const declarations = [];
  const parsedJsonObjects = [];

  for (const { lineNo, text: line } of outsideLines) {
    for (const re of TARGET_LINE_PATTERNS) {
      const m = line.match(re);
      if (m) {
        declarations.push(analyzeTargetDeclaration("line", m[1], { lineNo }));
        break;
      }
    }
  }

  for (const f of fences) {
    const trimmed = f.body.trim();
    const isJsonCandidate = /^json$/i.test(f.lang) || (f.lang === "" && trimmed.startsWith("{"));
    if (!isJsonCandidate || !trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (isPlainObject(obj)) {
        f.parsedJson = obj;
        parsedJsonObjects.push({ obj, source: "fence", lang: f.lang });
        if (Object.prototype.hasOwnProperty.call(obj, "target_model")) {
          declarations.push(analyzeTargetDeclaration("json", obj.target_model, { source: "fence" }));
        }
      }
    } catch {
      // 비-JSON 또는 문법 오류 블록은 JSON 객체로 인정하지 않음
    }
  }

  if (fences.length === 0) {
    const trimmed = norm.trim();
    if (trimmed.startsWith("{")) {
      try {
        const obj = JSON.parse(trimmed);
        if (isPlainObject(obj)) {
          parsedJsonObjects.push({ obj, source: "document", lang: "" });
          if (Object.prototype.hasOwnProperty.call(obj, "target_model")) {
            declarations.push(analyzeTargetDeclaration("json", obj.target_model, { source: "document" }));
          }
        }
      } catch {
        // 비-JSON 평문은 JSON 객체로 인정하지 않음
      }
    }
  }

  const outsideProse = outsideLines.map((l) => l.text).join("\n");
  const invalids = declarations.filter((d) => d.invalid);
  const selfConflicts = declarations.filter((d) => !d.invalid && d.conflict);

  let status = "valid";
  let reason = "";
  let imageClass = "other";

  if (declarations.length === 0) {
    status = "missing";
    reason = '타겟 모델 명시 부재 — 산출에 같은 줄 `타겟: <모델>`(또는 파싱된 JSON `target_model`)이 있어야 함(대원칙 §2)';
  } else if (invalids.length > 0) {
    status = "invalid";
    reason = invalids.map((d) => d.invalidReason).join(" · ");
  } else if (selfConflicts.length > 0) {
    status = "conflict";
    reason = selfConflicts.map((d) => d.conflictReason).join(" · ");
  } else {
    let pairConflict = "";
    for (let i = 0; i < declarations.length && !pairConflict; i++) {
      for (let j = i + 1; j < declarations.length; j++) {
        const a = declarations[i], b = declarations[j];
        if (a.imageClass !== b.imageClass) {
          pairConflict = `복수 타겟 선언 충돌("${a.raw}" [${a.imageClass}] ≠ "${b.raw}" [${b.imageClass}])`;
          break;
        }
        if (!setsOverlap(a.idSet, b.idSet)) {
          pairConflict = `복수 타겟 선언 불일치("${a.raw}" ≠ "${b.raw}")`;
          break;
        }
      }
    }
    if (pairConflict) {
      status = "conflict";
      reason = pairConflict;
    } else {
      imageClass = declarations[0].imageClass;
    }
  }

  return {
    status,
    reason,
    imageClass,
    declarations,
    fences,
    parsedJsonObjects,
    outsideProse,
    norm,
  };
}

/* ── A3: 타겟 모델 1줄 (대원칙 §2) ─────────────────────────── */
function checkTargetLine(text, parsed = parseTargetDeclarations(text)) {
  if (parsed.status !== "valid") {
    return axis("A3", "target_line", FAIL, parsed.reason);
  }
  const summary = parsed.declarations.length === 1
    ? `"${parsed.declarations[0].raw}"`
    : parsed.declarations.map((d) => `"${d.raw}"`).join(" ≡ ");
  return axis("A3", "target_line", PASS, `타겟 명시: ${summary}`);
}

/* ── A4: 킷 포맷 끝 AR (image + gpt-image-2/$imagegen 타겟) ── */
/**
 * 프롬프트 본문 블록 추출.
 *
 * A4 는 "산출 문서의 끝"이 아니라 "프롬프트 블록의 끝"을 봐야 한다.
 * interactive 모드는 프롬프트 뒤에 5옵션 메뉴가 **반드시** 오므로(A1 이 그걸 요구한다),
 * 문서 tail 을 보면 A1 과 A4 가 구조적으로 상충해 A4 가 영구 FAIL 이 된다.
 * (2026-07-29 실전 1호 오탐 — fixture 에 interactive+image 양성 케이스가 없어
 *  셀프테스트 전건 통과 상태로 실물에서 터졌다.)
 */
function extractPromptBlock(fences) {
  if (!fences.length) return null;
  const textFences = fences.filter((f) => /^\s*text\s*$/i.test(f.lang));
  const pool = textFences.length ? textFences : fences;
  return pool[pool.length - 1].body;
}

function isLegacyWebUiSchema(obj) {
  const singleOk = typeof obj.subject === "string" && obj.subject.trim().length > 0
    && typeof obj.aspect_ratio === "string" && AR_VALUE_RE.test(obj.aspect_ratio.trim());
  const multiOk = isPlainObject(obj.shared_style)
    && typeof obj.shared_style.aspect_ratio === "string" && AR_VALUE_RE.test(obj.shared_style.aspect_ratio.trim())
    && ((Array.isArray(obj.images) && obj.images.length > 0) || (Array.isArray(obj.slides) && obj.slides.length > 0));
  return singleOk || multiOk;
}

function checkLegacyWebUiJsonExemption(parsed) {
  // 조건 1: $imagegen 금지 + 타겟 선언·JSON 경로 메타에 API/Codex/CLI/batch/jsonl/킷 포맷 표기 없음
  for (const d of parsed.declarations) {
    if (NON_WEB_UI_RE.test(d.raw)) return { ok: false, reason: `비-웹 UI 경로 표기("${d.raw}")` };
  }
  const routeMetaKeys = ["platform", "channel", "route", "format", "mode", "target_model", "execution_mode"];
  for (const { obj } of parsed.parsedJsonObjects) {
    for (const k of routeMetaKeys) {
      if (typeof obj[k] === "string" && NON_WEB_UI_RE.test(obj[k])) {
        return { ok: false, reason: `JSON 경로 메타 ${k}="${obj[k]}"가 비-웹 UI 경로` };
      }
    }
  }

  // 조건 2: 실제 파싱된 JSON 객체 존재 + 별도 비-JSON text/prompt/jsonl 펜스 없음 + jsonl 킷 레코드(full_prompt) 아님
  if (parsed.parsedJsonObjects.length === 0) {
    return { ok: false, reason: "실제 파싱된 JSON 본문 없음" };
  }
  const hasNonJsonPromptFence = parsed.fences.some(
    (f) => !f.parsedJson && /^(?:|text|txt|prompt|markdown|md|json|jsonl|ndjson)$/i.test(f.lang)
  );
  if (hasNonJsonPromptFence) {
    return { ok: false, reason: "별도 비-JSON 텍스트/프롬프트 코드펜스 공존" };
  }
  if (parsed.parsedJsonObjects.some(({ obj }) => Object.prototype.hasOwnProperty.call(obj, "full_prompt"))) {
    return { ok: false, reason: "jsonl 킷 레코드(full_prompt 키)는 웹 UI 면제 대상 아님" };
  }

  // 조건 3: §L 레거시 웹 UI JSON 스키마 충족 (단일 subject+aspect_ratio 또는 다중/슬라이드 shared_style.aspect_ratio+images/slides)
  if (!parsed.parsedJsonObjects.some(({ obj }) => isLegacyWebUiSchema(obj))) {
    return { ok: false, reason: "§L 레거시 웹 UI JSON 스키마(subject+aspect_ratio 또는 shared_style.aspect_ratio+images/slides) 미충족" };
  }

  // 조건 4: 레거시 웹 UI 경로 명시 식별 (타겟 선언·JSON 메타 키·명시 웹 UI 경로 문구; 범용 CLI 푸터 불인정)
  const webMetaKeys = ["platform", "channel", "route", "format", "mode"];
  const hasDeclMarker = parsed.declarations.some((d) => WEB_UI_MARKER_RE.test(d.raw));
  const hasJsonMetaMarker = parsed.parsedJsonObjects.some(({ obj }) =>
    webMetaKeys.some((k) => typeof obj[k] === "string" && WEB_UI_MARKER_RE.test(obj[k]))
  );
  const hasProsePhrase = WEB_UI_PHRASE_RE.test(parsed.outsideProse);
  if (!hasDeclMarker && !hasJsonMetaMarker && !hasProsePhrase) {
    return { ok: false, reason: "레거시 웹 UI 경로 명시 식별 부재" };
  }

  return { ok: true, reason: "§L 레거시 웹 UI JSON 계약 4조건 충족" };
}

function checkKitAr(text, purpose, parsed = parseTargetDeclarations(text)) {
  if (purpose !== "image") {
    return axis("A4", "kit_ar", PASS, `면제 — purpose=${purpose} 는 킷 포맷 대상이 아님`);
  }
  if (parsed.status !== "valid") {
    return axis("A4", "kit_ar", UNMEASURED,
      `타겟 모델 미확정(${parsed.status}) — ${parsed.reason}`);
  }
  if (parsed.imageClass !== "kit") {
    return axis("A4", "kit_ar", PASS,
      `면제 — 타겟("${parsed.declarations[0].raw}")이 gpt-image-2/$imagegen 이 아님(Nano Banana·gpt-image-2.6·기타 비킷 경로는 킷 규격 강제 ❌)`);
  }
  const legacyExemption = checkLegacyWebUiJsonExemption(parsed);
  if (legacyExemption.ok) {
    return axis("A4", "kit_ar", PASS,
      `면제 — ${legacyExemption.reason} (타겟 "${parsed.declarations[0].raw}")`);
  }
  const block = extractPromptBlock(parsed.fences);
  const scope = (block === null ? parsed.norm : block).replace(/\s+$/, "");
  const where = block === null ? "문서 tail(코드펜스 없음 — fallback)" : "프롬프트 코드펜스 블록 tail";
  if (AR_TAIL_RE.test(scope)) {
    return axis("A4", "kit_ar", PASS, `킷 포맷 끝 \`AR x:y\` 토큰 존재 — 검사 범위: ${where}`);
  }
  return axis("A4", "kit_ar", FAIL,
    `gpt-image 타겟인데 \`AR x:y\` 토큰 부재 — 킷 포맷 A/B 는 프롬프트 본문 끝에 AR 이 와야 함 (검사 범위: ${where} · 웹 UI JSON 면제 미충족: ${legacyExemption.reason})`);
}

/* ── A5: 버전 표기 정합 (--check-versions) ─────────────────── */
const VERSION_SOURCES = [
  { path: ".claude-plugin/plugin.json", re: /"version"\s*:\s*"([^"]+)"/, label: "plugin.json (Claude)" },
  { path: ".codex-plugin/plugin.json", re: /"version"\s*:\s*"([^"]+)"/, label: "plugin.json (Codex — Works가 버전 판단에 쓰는 매니페스트, 2026-07-29 5회 bump 방치 실증)" },
  { path: ".claude-plugin/marketplace.json", re: /\/prompt v([0-9][^\s"]*)/, label: "marketplace.json (설명 속 /prompt 버전)" },
  { path: "commands/prompt.md", re: /\*\*Version\*\*\s*[:：]\s*([0-9][^\s|]*)/, label: "/prompt 명령 헤더" },
  { path: "skills/prompt/references/prompt-command.md", re: /\*\*Version\*\*\s*[:：]\s*([0-9][^\s|]*)/, label: "/prompt 거울" },
  { path: "instructions/GPTs-Prompt-Generator.md", re: /\*\*Version\*\*\s*[:：]\s*([0-9][^\s|]*)/, label: "GPTs 지침" },
  { path: "instructions/Gems-Prompt-Generator.md", re: /\*\*Version\*\*\s*[:：]\s*([0-9][^\s|]*)/, label: "Gems 지침" },
  { path: "instructions/Gems-Prompt-Generator/SKILL.md", re: /\*\*Version\*\*\s*[:：]\s*([0-9][^\s|]*)/, label: "Gems 디렉터리판 SKILL" },
  { path: "instructions/Gems-Prompt-Generator/08-changelog.md", re: /\*\*Version\*\*\s*[:：]\s*([0-9][^\s|]*)/, label: "Gems 디렉터리판 changelog" },
];

function checkVersionSync(root) {
  const found = [], missing = [];
  for (const src of VERSION_SOURCES) {
    const p = join(root, src.path);
    if (!existsSync(p)) { missing.push(src); continue; }
    const m = readFileSync(p, "utf8").match(src.re);
    if (!m) { missing.push(src); continue; }
    found.push({ ...src, version: m[1].trim() });
  }
  if (found.length === 0) {
    return axis("A5", "version_sync", UNMEASURED,
      `버전 표기를 한 곳도 읽지 못함 — 리포 루트가 맞는지 확인 필요(${root})`);
  }
  const detail = found.map((f) => `${f.label}=${f.version}`).join(" · ");
  if (missing.length) {
    return axis("A5", "version_sync", UNMEASURED,
      `일부 파일에서 버전 표기를 못 읽음: ${missing.map((m) => m.label).join(" · ")} — 부분 결과로 정합 판정 불가`,
      `읽힌 것: ${detail}`);
  }
  const uniq = [...new Set(found.map((f) => f.version))];
  if (uniq.length === 1) return axis("A5", "version_sync", PASS, `버전 표기 ${found.length}곳 전부 ${uniq[0]}`);
  return axis("A5", "version_sync", FAIL, `버전 표기 불일치 (${uniq.join(" ≠ ")}) — ${detail}`);
}

/* ── A6: 호출 본문 파일의 달러 기호+숫자 (--test 전용) ─────── */
// 명령·스킬 본문은 호출될 때 「달러 기호 바로 뒤 숫자」 자리가 인자의 그 번째 낱말로 치환된다.
// 가격 표기가 그 꼴이면 호출 본문에서 깨지므로 「8달러」 꼴로 적는다 — 이 축은 그 재발을 막는다.
const DOLLAR_DIGIT_RE = /\$\d/g;
const MIRROR_FILE = "skills/prompt/references/prompt-command.md";

function listInvocationBodyFiles(root) {
  const files = [];
  const cmdDir = join(root, "commands");
  if (existsSync(cmdDir)) {
    // 하위 폴더의 명령(commands/sync 등)도 호출 본문이다 — 재귀로 모은다
    for (const f of readdirSync(cmdDir, { recursive: true }).map(String).sort()) {
      if (f.endsWith(".md")) files.push(`commands/${f.split("\\").join("/")}`);
    }
  }
  const skillsDir = join(root, "skills");
  if (existsSync(skillsDir)) {
    for (const d of readdirSync(skillsDir).sort()) {
      if (existsSync(join(skillsDir, d, "SKILL.md"))) files.push(`skills/${d}/SKILL.md`);
    }
  }
  if (existsSync(join(root, MIRROR_FILE))) files.push(MIRROR_FILE);
  return files;
}

function checkDollarDigits(root) {
  const files = listInvocationBodyFiles(root);
  if (files.length === 0) {
    return axis("A6", "dollar_digit", UNMEASURED,
      `호출 본문 파일을 한 개도 찾지 못함 — 리포 루트가 맞는지 확인 필요(${root})`);
  }
  const hits = [];
  let total = 0;
  for (const rel of files) {
    readFileSync(join(root, rel), "utf8").split("\n").forEach((line, i) => {
      const n = (line.match(DOLLAR_DIGIT_RE) ?? []).length;
      if (n) { hits.push(`${rel}:${i + 1}(${n})`); total += n; }
    });
  }
  if (total === 0) {
    return axis("A6", "dollar_digit", PASS, `호출 본문 파일 ${files.length}개에 달러 기호+숫자 0곳`);
  }
  return axis("A6", "dollar_digit", FAIL,
    `달러 기호+숫자 ${total}곳(${hits.length}줄) — 호출 때 인자 낱말로 치환됨: ${hits.join(" · ")}`,
    "가격은 「8달러」 꼴로 적는다");
}

/* ── A7: 명령 ↔ 거울 원시 바이트 동일 (--test · --check-versions) ─── */
function checkMirrorBuffers(bufA, bufB) {
  if (bufA.equals(bufB)) {
    return axis("A7", "mirror_sync", PASS,
      `commands/prompt.md ≡ prompt-command.md (원시 바이트 ${bufA.length} B 완전 동일)`);
  }
  const lfA = bufA.toString("utf8").replace(/\r\n/g, "\n");
  const lfB = bufB.toString("utf8").replace(/\r\n/g, "\n");
  if (lfA === lfB) {
    return axis("A7", "mirror_sync", FAIL,
      `거울 불일치 (${bufA.length} B ≠ ${bufB.length} B) — 줄 끝(CRLF/LF) 차이 포함 원시 바이트 불일치 · commands/prompt.md 를 통째 복사`);
  }
  return axis("A7", "mirror_sync", FAIL,
    `거울 불일치 (${bufA.length} B ≠ ${bufB.length} B) — 본문 원시 바이트 불일치 · commands/prompt.md 를 통째 복사`);
}
function checkMirror(root) {
  const a = join(root, "commands/prompt.md"), b = join(root, MIRROR_FILE);
  if (!existsSync(a) || !existsSync(b)) return axis("A7", "mirror_sync", UNMEASURED, "명령 또는 거울 파일 부재");
  return checkMirrorBuffers(readFileSync(a), readFileSync(b));
}

/* ── A8: GPTs 붙여넣기 본문 길이 (--test · --check-versions) ── */
const GPTS_PASTE = "instructions/GPTs-INSTRUCTIONS-PASTE.md";
const GPTS_LIMIT = 7850; // 정책 상한(호환 관례 8,000 − 안전폭)
function measureGptsBody(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const s = lines.findIndex((l) => l.startsWith("===== 여기부터"));
  const e = lines.findIndex((l) => l.startsWith("===== 여기까지"));
  if (s < 0 || e <= s) return null;
  const body = lines.slice(s + 1, e).join("\n") + "\n";
  return { cp: [...body].length, u16: body.length };
}
function checkGptsLenFromText(text, limit = GPTS_LIMIT) {
  const m = measureGptsBody(text);
  if (!m) return axis("A8", "gpts_paste_len", UNMEASURED, "복사 구분선을 찾지 못함");
  const worst = Math.max(m.cp, m.u16);
  const msg = `코드 포인트 ${m.cp} · UTF-16 ${m.u16} (상한 ${limit})`;
  return worst <= limit ? axis("A8", "gpts_paste_len", PASS, msg) : axis("A8", "gpts_paste_len", FAIL, msg);
}
function checkGptsLen(root, limit = GPTS_LIMIT) {
  const p = join(root, GPTS_PASTE);
  if (!existsSync(p)) return axis("A8", "gpts_paste_len", UNMEASURED, `${GPTS_PASTE} 부재`);
  return checkGptsLenFromText(readFileSync(p, "utf8"), limit);
}

/* ── 목적 추정 ────────────────────────────────────────────── */
function detectPurpose(text) {
  if (/"scenes"\s*:|스토리보드|cinematographer|시네마토그래퍼|Veo|Sora|Kling|Omni\s*(?:1\.2\s*)?Flash|gemini-omni/i.test(text)) return "video";
  if (/aspect_ratio|Director\s+signature|Lens\s+character|gpt-image|\$imagegen|Nano\s*Banana|NanoBanana|\bNB[23](?:\.1)?\b|Gemini[-\s]?Image|gemini-[0-9.]+-(?:flash-(?:lite-)?)?image|(?:^|\n)\s*AR\s+\d+\s*:/i.test(text)) return "image";
  if (/팩트체크|IFCN|StructuredResearch|리서치\s*개요/i.test(text)) return "research";
  if (/<role>|<task>|<constraints>/i.test(text)) return "text";
  return null;
}

/* ── 실행 ────────────────────────────────────────────────── */
function evaluate(text, { mode, purpose }) {
  const parsedTargets = parseTargetDeclarations(text);
  const axes = [
    checkFiveOptions(text, mode),
    checkExpertAnchor(text, purpose),
    checkTargetLine(text, parsedTargets),
    checkKitAr(text, purpose, parsedTargets),
  ];
  return axes;
}

function verdict(axes) {
  if (axes.some((a) => a.status === FAIL)) return { code: 1, label: "FAIL" };
  if (axes.some((a) => a.status === UNMEASURED)) return { code: 2, label: "UNMEASURED" };
  return { code: 0, label: "PASS" };
}

function report(axes, meta, asJson) {
  const v = verdict(axes);
  if (asJson) {
    console.log(JSON.stringify({ verdict: v.label, exit_code: v.code, ...meta, axes }, null, 2));
    return v.code;
  }
  const mark = { [PASS]: "PASS", [FAIL]: "FAIL", [UNMEASURED]: "UNMEASURED" };
  console.log(`prompt-output-gate — ${v.label}`);
  if (meta.mode || meta.purpose) console.log(`  mode=${meta.mode ?? "-"} purpose=${meta.purpose ?? "-"}${meta.source ? ` source=${meta.source}` : ""}`);
  console.log("");
  for (const a of axes) {
    console.log(`  [${mark[a.status].padEnd(10)}] ${a.id} ${a.name}`);
    console.log(`               ${a.msg}`);
    if (a.note) console.log(`               ↳ note: ${a.note}`);
  }
  console.log("");
  if (v.code === 2) console.log("  ⚠️ UNMEASURED 는 통과가 아닙니다. 안 잰 축을 통과로 기록하지 마세요.");
  return v.code;
}

function readStdin() {
  try { return readFileSync(0, "utf8"); } catch { return ""; }
}

/* ── fixture 셀프테스트 ───────────────────────────────────── */
function runTest() {
  const manifestPath = join(SCRIPT_DIR, "fixtures", "prompt-gate", "manifest.json");
  if (!existsSync(manifestPath)) {
    console.log(`UNMEASURED — fixture manifest 부재: ${manifestPath}`);
    return 2;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const base = dirname(manifestPath);
  let fails = 0, ran = 0;

  console.log("prompt-output-gate 셀프테스트");
  console.log("  (양성 대조 = PASS 케이스가 실제로 통과하는가 · 축 격리 = FAIL 케이스가 지정 축에서만 걸리는가)\n");

  for (const c of manifest.cases) {
    const p = join(base, c.file);
    if (!existsSync(p)) { console.log(`  [MISSING ] ${c.file}`); fails++; ran++; continue; }
    const text = readFileSync(p, "utf8");
    const purpose = c.purpose ?? detectPurpose(text);
    const axes = evaluate(text, { mode: c.mode ?? "interactive", purpose });
    const v = verdict(axes);
    const failed = axes.filter((a) => a.status === FAIL).map((a) => a.id).sort();
    const want = (c.expectFailAxes ?? []).slice().sort();

    const verdictOk = v.label === c.expect.toUpperCase();
    const axesOk = JSON.stringify(failed) === JSON.stringify(want);
    const ok = verdictOk && axesOk;
    if (!ok) fails++;
    ran++;

    console.log(`  [${ok ? "OK  " : "FAIL"}] ${c.file}`);
    console.log(`         기대 ${c.expect.toUpperCase()} / 축 [${want.join(",") || "-"}]  ←→  실제 ${v.label} / 축 [${failed.join(",") || "-"}]`);
    if (!ok && !axesOk) {
      const extra = failed.filter((x) => !want.includes(x));
      const short = want.filter((x) => !failed.includes(x));
      if (extra.length) console.log(`         ⚠️ 축 오염 — 의도치 않게 걸린 축: ${extra.join(",")}`);
      if (short.length) console.log(`         ⚠️ 미검출 — 걸려야 하는데 안 걸린 축: ${short.join(",")}`);
    }
  }

  // 리포 상태 의존 4축(A5·A6·A7·A8) — UNMEASURED 도 통과로 세지 않는다
  const repoAxes = [
    checkVersionSync(REPO_ROOT),
    checkDollarDigits(REPO_ROOT),
    checkMirror(REPO_ROOT),
    checkGptsLen(REPO_ROOT),
  ];
  for (const ax of repoAxes) {
    console.log(`\n  [${ax.status === PASS ? "OK  " : ax.status === FAIL ? "FAIL" : "UNM "}] ${ax.id} ${ax.name} (리포 실제 상태)`);
    console.log(`         ${ax.msg}`);
    if (ax.note) console.log(`         ↳ note: ${ax.note}`);
    if (ax.status !== PASS) fails++;
  }

  // 합성 경계 자체 시험 (리포 상태 무관 — A8 7,850/8,000 + UTF-16 이모지 · A3/A4 타겟 구문 분석·충돌·레거시 웹 UI JSON 4조건 · A7 원시 바이트)
  const wrapGpts = (body) => `===== 여기부터 복사 =====\n${body}\n===== 여기까지 복사 =====\n`;
  const pairA3A4 = (doc) => {
    const p = parseTargetDeclarations(doc);
    return `${checkTargetLine(doc, p).status}/${checkKitAr(doc, "image", p).status}`;
  };
  const synthetic = [
    { name: "A8 7,850 경계 PASS (CP 7850 · U16 7850)", got: checkGptsLenFromText(wrapGpts("가".repeat(7849)), 7850).status, want: PASS },
    { name: "A8 7,850 경계 FAIL (CP 7851 · U16 7851)", got: checkGptsLenFromText(wrapGpts("가".repeat(7850)), 7850).status, want: FAIL },
    { name: "A8 7,850 이모지 PASS (CP 7849 · U16 7850)", got: checkGptsLenFromText(wrapGpts("😀" + "가".repeat(7847)), 7850).status, want: PASS },
    { name: "A8 7,850 이모지 FAIL (CP 7850 · U16 7851)", got: checkGptsLenFromText(wrapGpts("😀" + "가".repeat(7848)), 7850).status, want: FAIL },
    { name: "A8 8,000 경계 PASS (7999)", got: checkGptsLenFromText(wrapGpts("가".repeat(7998)), 8000).status, want: PASS },
    { name: "A8 8,000 경계 PASS (8000)", got: checkGptsLenFromText(wrapGpts("가".repeat(7999)), 8000).status, want: PASS },
    { name: "A8 8,000 경계 FAIL (8001)", got: checkGptsLenFromText(wrapGpts("가".repeat(8000)), 8000).status, want: FAIL },
    { name: "A4 gpt-image AR 미포함 FAIL", got: checkKitAr("타겟: gpt-image\nSubject: test", "image").status, want: FAIL },
    { name: "A4 gpt-image-2 AR 미포함 FAIL", got: checkKitAr("타겟: gpt-image-2\nSubject: test", "image").status, want: FAIL },
    { name: "A4 gpt-image-2-2026-04-21 AR 미포함 FAIL", got: checkKitAr("타겟: gpt-image-2-2026-04-21\nSubject: test", "image").status, want: FAIL },
    { name: "A4 $imagegen AR 미포함 FAIL", got: checkKitAr("타겟: $imagegen\nSubject: test", "image").status, want: FAIL },
    { name: "A4 gpt-image-2.6 면제 PASS", got: checkKitAr("타겟: gpt-image-2.6\nSubject: test", "image").status, want: PASS },
    { name: "A4 gpt-image-2.6-sunburst 면제 PASS", got: checkKitAr("타겟: gpt-image-2.6-sunburst\nSubject: test", "image").status, want: PASS },
    { name: "A4 gpt-image-1.5 면제 PASS", got: checkKitAr("타겟: gpt-image-1.5\nSubject: test", "image").status, want: PASS },
    { name: "A4 Nano Banana 3 타겟 + 본문/푸터 gpt-image-2 언급 면제 PASS", got: checkKitAr("타겟: Nano Banana 3\nSubject: 참고 모델 gpt-image-2\n---\n🖼️ 플랫폼 안내 (ChatGPT: gpt-image 자동)", "image").status, want: PASS },
    { name: "A4 gpt-image-2.6-sunburst 타겟 + 본문 gpt-image-2 대비 언급 면제 PASS", got: checkKitAr("타겟: gpt-image-2.6-sunburst\nSubject: 기존 gpt-image-2 대비 선명한 디테일", "image").status, want: PASS },
    { name: "A4 JSON target_model 비킷(Gemini Image) + 본문 gpt-image-2 언급 면제 PASS", got: checkKitAr('{"target_model": "Gemini Image", "subject": "gpt-image-2 비교"}', "image").status, want: PASS },
    { name: "A4 타겟 줄·JSON 부재 image 출력 UNMEASURED", got: checkKitAr("Subject: 타겟 없는 이미지 프롬프트\nCamera: 50mm", "image").status, want: UNMEASURED },
    { name: "A3/A4 빈 `타겟:` + 다음 줄 헤딩 → FAIL/UNMEASURED", got: pairA3A4("타겟:\n## ✅ 프롬프트 생성 완료\n\n```text\nSubject: test AR 2:3\n```"), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 본 모델 없이 괄호 주석만 있는 `타겟:` → FAIL/UNMEASURED", got: pairA3A4("타겟: (gpt-image-2 대비)\nSubject: test"), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 복수 충돌 `타겟:` 2줄 → FAIL/UNMEASURED", got: pairA3A4("타겟: Nano Banana 3\n타겟: gpt-image-2\nSubject: test"), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 `타겟:` + JSON `target_model` 충돌 → FAIL/UNMEASURED", got: pairA3A4('타겟: Nano Banana 3\n\n```json\n{"target_model": "gpt-image-2", "subject": "cup", "aspect_ratio": "16:9"}\n```'), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 괄호 비교 주석 `Nano Banana 3 (gpt-image-2와 비교)` 면제 → PASS/PASS", got: pairA3A4("타겟: Nano Banana 3 (gpt-image-2와 비교)\nSubject: ceramic cup"), want: `${PASS}/${PASS}` },
    { name: "A3/A4 괄호 대비 주석 `Nano Banana 3 (gpt-image-2 대비)` 면제 → PASS/PASS", got: pairA3A4("타겟: Nano Banana 3 (gpt-image-2 대비)\nSubject: ceramic cup"), want: `${PASS}/${PASS}` },
    { name: "A3/A4 괄호 후속 주석 `gpt-image-2.6-sunburst (gpt-image-2 후속)` 면제 → PASS/PASS", got: pairA3A4("타겟: gpt-image-2.6-sunburst (gpt-image-2 후속)\nSubject: ceramic cup"), want: `${PASS}/${PASS}` },
    { name: "A3/A4 괄호 대비 주석 `gpt-image-2 (Nano Banana 3 대비)` 충돌 없음 · AR 없으면 FAIL → PASS/FAIL", got: pairA3A4("타겟: gpt-image-2 (Nano Banana 3 대비)\nSubject: ceramic cup"), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 괄호 대비 주석 `gpt-image-2 (Nano Banana 3 대비)` + AR 있으면 PASS → PASS/PASS", got: pairA3A4("타겟: gpt-image-2 (Nano Banana 3 대비)\nSubject: ceramic cup AR 2:3"), want: `${PASS}/${PASS}` },
    { name: "A3/A4 괄호 반대 클래스 순수 모델 ID `Nano Banana 3 (gpt-image-2)` 충돌 → FAIL/UNMEASURED", got: pairA3A4("타겟: Nano Banana 3 (gpt-image-2)\nSubject: ceramic cup"), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 단일줄 충돌 `Nano Banana 3 / gpt-image-2` → FAIL/UNMEASURED", got: pairA3A4("타겟: Nano Banana 3 / gpt-image-2\nSubject: ceramic cup"), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 `ChatGPT 이미지 (gpt-image-2)` 평문 AR 없음 → PASS/FAIL", got: pairA3A4("타겟: ChatGPT 이미지 (gpt-image-2)\nSubject: ceramic cup"), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 `ChatGPT 이미지 (gpt-image-2 대비)` 주석 괄호 킷 미추출 → PASS/PASS", got: pairA3A4("타겟: ChatGPT 이미지 (gpt-image-2 대비)\nSubject: ceramic cup"), want: `${PASS}/${PASS}` },
    { name: "A3/A4 원시 비-JSON `\"target_model\": \"gpt-image-2\"` → FAIL/UNMEASURED", got: pairA3A4('"target_model": "gpt-image-2"\nSubject: ceramic cup\nCamera: 50mm'), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 `aspect_ratio` 없는 `gpt-image-2` 웹 UI JSON → PASS/FAIL", got: pairA3A4('타겟: gpt-image-2 (웹 UI)\n\n```json\n{"target_model": "gpt-image-2", "subject": "ceramic cup"}\n```'), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 웹 UI 경로 미식별 일반 `gpt-image-2` JSON(+범용 CLI 푸터) → PASS/FAIL", got: pairA3A4('```json\n{"target_model": "gpt-image-2", "subject": "ceramic cup", "aspect_ratio": "16:9"}\n```\n---\n🖼️ **이미지 생성**: 플랫폼별 도구 사용 (ChatGPT: gpt-image 자동 / Gemini: 좌측 하단 도구 → 이미지 생성하기)'), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 `타겟: gpt-image-2 (웹 UI)` 평문(JSON 아님, AR 없음) → PASS/FAIL", got: pairA3A4("타겟: gpt-image-2 (웹 UI)\nSubject: ceramic cup\nCamera: 50mm"), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 4조건 충족 §L 웹 UI JSON `gpt-image-2` (단일) → PASS/PASS", got: pairA3A4('타겟: gpt-image-2 (웹 UI)\n\n```json\n{"target_model": "gpt-image-2", "subject": "ceramic cup", "aspect_ratio": "16:9"}\n```'), want: `${PASS}/${PASS}` },
    { name: "A3/A4 4조건 충족 §L 웹 UI JSON `gpt-image-2` (다중/슬라이드) → PASS/PASS", got: pairA3A4('타겟: gpt-image-2 (ChatGPT)\n\n```json\n{"shared_style": {"aspect_ratio": "16:9"}, "images": [{"sequence": 1, "prompt": "cup"}]}\n```'), want: `${PASS}/${PASS}` },
    { name: "A3/A4 `$imagegen` JSON(웹 UI 메타 포함해도 면제 금지) → PASS/FAIL", got: pairA3A4('```json\n{"target_model": "$imagegen", "platform": "ChatGPT Web UI", "subject": "ceramic cup", "aspect_ratio": "16:9"}\n```'), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 `gpt-image-2 (API)` + §L JSON 면제 금지 → PASS/FAIL", got: pairA3A4('타겟: gpt-image-2 (API)\n\n```json\n{"target_model": "gpt-image-2", "platform": "web_ui", "subject": "ceramic cup", "aspect_ratio": "16:9"}\n```'), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 `full_prompt` 포함 jsonl 킷 JSON 면제 금지 → PASS/FAIL", got: pairA3A4('타겟: gpt-image-2 (웹 UI)\n\n```json\n{"target_model": "gpt-image-2", "subject": "cup", "aspect_ratio": "16:9", "full_prompt": "cup"}\n```'), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 §L JSON + 비-JSON `text` 펜스 공존 시 면제 금지 → PASS/FAIL", got: pairA3A4('타겟: gpt-image-2 (웹 UI)\n\n```json\n{"target_model": "gpt-image-2", "subject": "cup", "aspect_ratio": "16:9"}\n```\n\n```text\nSubject: ceramic cup\n```'), want: `${PASS}/${FAIL}` },
    { name: "A3/A4 일치·별칭 합의 선언 (`Nano Banana 3 (gemini-nano-banana-3)` + JSON) → PASS/PASS", got: pairA3A4('타겟: Nano Banana 3 (gemini-nano-banana-3)\n\n```json\n{"target_model": "gemini-nano-banana-3", "subject": "ceramic cup", "aspect_ratio": "4:5"}\n```'), want: `${PASS}/${PASS}` },
    { name: "A3/A4 빈 JSON `\"target_model\": \"\"` → FAIL/UNMEASURED", got: pairA3A4('```json\n{"target_model": "", "subject": "ceramic cup", "aspect_ratio": "16:9"}\n```'), want: `${FAIL}/${UNMEASURED}` },
    { name: "A3/A4 비문자열 JSON `\"target_model\": 123` → FAIL/UNMEASURED", got: pairA3A4('```json\n{"target_model": 123, "subject": "ceramic cup", "aspect_ratio": "16:9"}\n```'), want: `${FAIL}/${UNMEASURED}` },
    { name: "A7 원시 바이트 동일 PASS", got: checkMirrorBuffers(Buffer.from("line1\r\nline2\r\n"), Buffer.from("line1\r\nline2\r\n")).status, want: PASS },
    { name: "A7 CRLF vs LF 줄 끝 불일치 FAIL", got: checkMirrorBuffers(Buffer.from("line1\r\nline2\r\n"), Buffer.from("line1\nline2\n")).status, want: FAIL },
    { name: "A7 본문 내용 불일치 FAIL", got: checkMirrorBuffers(Buffer.from("line1\r\nline2\r\n"), Buffer.from("line1\r\nline3\r\n")).status, want: FAIL },
  ];
  console.log("\n  [합성 경계 자체 시험]");
  for (const s of synthetic) {
    const ok = s.got === s.want;
    if (!ok) fails++;
    console.log(`  [${ok ? "OK  " : "FAIL"}] ${s.name} (기대 ${s.want.toUpperCase()} ←→ 실제 ${s.got.toUpperCase()})`);
  }

  console.log(`\n  fixture ${ran}건 + 리포 ${repoAxes.length}축 + 합성 경계 ${synthetic.length}건 = 총 ${ran + repoAxes.length + synthetic.length}건 실행 · 실패 ${fails}건`);
  return fails ? 1 : 0;
}

/* ── CLI ─────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : dflt;
};
const has = (name) => argv.includes(`--${name}`);

if (has("help") || argv.length === 0) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0].replace(/^\/\*\*?/, "").replace(/^ \* ?/gm, ""));
  process.exit(0);
}

if (has("test")) process.exit(runTest());

if (has("check-versions")) {
  const root = flag("repo-root", REPO_ROOT);
  process.exit(report([checkVersionSync(root), checkMirror(root), checkGptsLen(root)], { source: root }, has("json")));
}

const target = argv.find((a) => !a.startsWith("--") && argv[argv.indexOf(a) - 1] !== "--mode" && argv[argv.indexOf(a) - 1] !== "--purpose" && argv[argv.indexOf(a) - 1] !== "--repo-root");
let text = "", source = "";
if (target === "-" || (!target && !process.stdin.isTTY)) { text = readStdin(); source = "stdin"; }
else if (target) {
  if (!existsSync(target)) {
    console.log(`prompt-output-gate — UNMEASURED\n  입력 파일 없음: ${target}`);
    process.exit(2);
  }
  text = readFileSync(target, "utf8"); source = target;
} else {
  console.log("prompt-output-gate — UNMEASURED\n  입력 없음 (파일 인자 또는 stdin 필요)");
  process.exit(2);
}

if (!text.trim()) {
  console.log(`prompt-output-gate — UNMEASURED\n  입력이 비어 있음: ${source}`);
  process.exit(2);
}

const mode = flag("mode", "interactive");
let purpose = flag("purpose", null) ?? detectPurpose(text);
if (!purpose) {
  console.log(`prompt-output-gate — UNMEASURED\n  목적(purpose)을 판별하지 못했습니다 — --purpose text|image|video|research 로 명시하세요.\n  source=${source}`);
  process.exit(2);
}

process.exit(report(evaluate(text, { mode, purpose }), { mode, purpose, source }, has("json")));
