### Step 2: 프롬프트 생성 (전문가 3인 토론 - 백그라운드 필수)

**CE 체크리스트 (자동 적용)**

| 원칙 | 적용 |
|------|------|
| U자형 배치 | 중요 정보 시작/끝 |
| Lost-in-Middle 방지 | 핵심 규칙 반복 |
| Signal-to-Noise | 불필요한 서술 제거 |
| Progressive Disclosure | 단계별 구조화 |

**모델별 필수 블록**

| 모델 | 필수 블록 | Gemini 특화 |
|------|----------|------------|
| **Gemini 4 (Hydrogen 기본 · Neon · Carbon) · 3.6+** | Constraints 최상단 · 샘플링 값·`cached_content` 제거 · `thinking_level` 만 | 해당 |
| **Gemini 3 · 3.1** (명시 시) | Constraints 최상단, 구조화된 출력, `temperature` 1.0 유지(Gemini 3 한정) | 해당 |
| **Omni 1.2 Flash · Veo 3.1** | 주제/동작/스타일, 오디오 프롬프트 | 해당 |
| **Gemini Image** (Nano Banana 3·2.1·2) | 주제/스타일/분위기, 시그널 강화 | 해당 |
| **GPT-6.3 Astra** (어려운 추론·코딩·시각 설계·리서치) | 서식·코딩 스타일·프런트엔드 디자인의 포괄 지시는 하나씩 빼고 같은 과제로 평가 · 지속 추론(Responses 베타)엔 `reasoning.effort` 고정 ❌ · Pro·Ultrafast 모드 없음 · 분량 = `text.verbosity` | |
| **GPT-6.2 Sol** (디폴트) · GPT-6.2 Astra (이전 최고 성능) | 공식 «Using GPT-6.2» 처방 블록 = 출발점(Astra·Sol 에서 본 성향 기반 — 관찰된 문제에 맞는 것만) · 글을 읽을 독자에 따라 사용자 용어 따르기 / 바깥 독자 맞춤을 고름 · `reasoning.effort` `medium` 에서 시작(`none`·`minimal` 을 쓰던 곳은 `low`) · 도구 호출 = Responses API · `temperature`/`top_p`/logprobs 제거 · 대화 중간에 앞쪽 지시문을 고치지 않음(reasoning items 버림) · 직전 판의 상투어 금지 목록·쉬운 말 처방은 그대로 옮기지 않고 다시 잼 | |
| GPT-6.1 Terra (시각·컴퓨터 사용) | effort `none`·`low`·`medium`(기본)·`high`·`xhigh`·`max`(`minimal` 없음) · 도구 호출 = Responses API | |
| GPT-6 Sol (직전 디폴트) | 공식 «Using GPT-6» 예시 = 출발점(GPT-6 Astra 관찰 기반 · GPT-6 Sol/Luna 는 자기 워크로드로 평가). `reasoning.effort` `none`~`max`(기본 `medium`) · 추론+도구 = Responses API(Chat Completions 함수 호출은 `reasoning_effort: "none"` 일 때만) · effort≠`none` 이면 `temperature`/`top_p`/logprobs 제거 · 분량 = `text.verbosity` · 기본 문체 = GPT-6 Astra 의 소통 문체(출시 공지 기준) | |
| GPT-6 Astra (직전 세대 최고 성능) | 같은 가이드(«Using GPT-6») · effort `none` 미지원(→ `low`) · GPT-6 Sol/Luna 용 지시가 GPT-6 Astra 에는 과제약이 될 수 있음(공식 블로그) | |
| GPT-6 Luna (대량·반복·효율 · 6.2 판 없음) | GPT-6 Sol 과 같은 가이드·API 규칙(둘을 다르게 쓰라는 절 = 확인 범위 내 미발견, 2026-09-27) | |
| GPT-5.6 Sol (그 전 디폴트, lean outcome-first) | Markdown 간결 구조 — 열거 최소화, 짧고 정확한 지시 (요약 — 전체 블록 구조는 `gpt-5.6-prompt-enhancement.md` 참조). 상세: `prompt-engineering-guide.md` | |
| GPT-5.5 (outcome-first legacy) | Markdown 6섹션: `Role` / `# Personality` / `# Goal` / `# Success Criteria` / `# Constraints` / `# Output` / `# Stop Rules`. 도구 워크플로면 Preamble 1줄 | |
| GPT-5.4 / 5.2 (legacy XML) | `<output_verbosity_spec>`, `<output_contract>`, `<completeness_contract>`, `<tool_persistence>`. 상세: `prompt-engineering-guide.md` 하단 "Legacy GPT-5.2/5.4 XML Stack" 섹션 | |
| **Claude Opus 5.5** (디폴트) | effort 명시(기본 `medium` — Opus 5 는 `high`) 후 여러 단계 재측정 · 생각을 줄이려면 effort 먼저 · 응답에 추론을 쓰라는 지시·"think carefully"·"don't think" 류 제거 · Fable 5.1 과 같이 thinking 항상 켜짐(`disabled`·`budget_tokens` = 400)·강제 `tool_choice`(`any`/`tool`) 불가 → 도구를 쓰는 조건을 프롬프트에 명시 · 붙여 넣은 텍스트 = `<pasted_content>` | |
| **Claude Fable 5.2** (어려운 추론·장기 에이전트) | effort 명시(기본 `high` — `medium`·`xhigh` 재측정) · thinking 항상 켜짐·강제 `tool_choice` 불가(Opus 5.5 와 공통) · 생각을 줄이라는 문장은 넣지 않음 · 프롬프트 속 토큰 예산은 기본으로 넣지 않음(하네스가 큰 예산을 적어 넣고 있었다면 빼고 시험) · 딱딱한 문체 규칙은 글이 뚝뚝 끊길 수 있으니 필요 없어진 것을 뺌 · 금지 규칙에는 예외와 이유를 그 규칙 안에 · 코딩 에이전트 = 코드 주인 문장(구조까지 다듬기를 원할 때만 · 최소 변경이면 뺌) · 프롬프트 변경은 새 대화부터 | |
| Claude Sonnet 5.5 (속도·지능 균형) | 기본 effort `high` · 첫 도구 호출 전 추론 끄기 = `thinking: {"type": "between_tools"}`(low~high, 도구 호출 사이 추론 유지 · `disabled` = 400) · 강제 `tool_choice` 400 · `temperature`/`top_p`/`top_k` 400 · 서버측 fallback = Sonnet 5 | |
| Claude Haiku 5.5 (대량 분류·추출·라우팅) | 기본 effort `medium` · `thinking: {"type": "disabled"}` 허용(low~high) · 강제 `tool_choice` 허용(thinking 블록 없음) · 서버측 fallback 없음 · 100K 토큰 경계 2단 가격 | |
| Claude Fable 5.1 (이전 세대 — 지정 시) | 기본 effort `high` · thinking 항상 켜짐·강제 `tool_choice` 불가(Opus 5.5 와 공통) | |
| Claude Opus 5 (직전 디폴트 · legacy) | 검증·재확인 지시 **제거**(스스로 검증 — 남기면 과검증) · **간결성 명시**(기본 응답이 길어짐) · 서브에이전트 위임 억제 · 범위 고정. `effort` low/medium 적극, `xhigh|max` 시 `max_tokens` 64k+ | |
| **Claude Opus 4.8** (구세대) | `<use_parallel_tool_calls>`, `<investigate_before_answering>`, `<explicit_scope>` (리터럴 해석), `thinking: adaptive` + `effort=xhigh`. verbosity 자동 조정·도구 사용 보수적(effort↑로 보정). **Breaking**: budget_tokens/temperature/prefill 금지 | |
| Claude Fable 5 (구세대) | **장문 열거 ❌ — 짧은 지시 1개씩** (프롬프트 다이어트). adaptive thinking 전용(`thinking` 생략), reasoning 재출력 지시 금지(refusal 위험) | |
| Claude Opus 4.7 / 4.6 (명시 시 first-class) | 4.7: adaptive + xhigh (budget_tokens/temperature/prefill 금지) · 4.6: `budget_tokens`/`temperature`/prefill **사용 가능**. 마이그레이션 강요 금지 | |

**GPT 모델 라우팅**: 미지정/일반 GPT 작업 → **GPT-6.2 Sol 디폴트**. 어려운 추론·코딩 → **GPT-6.3 Astra**. "GPT-6.1 Terra" → GPT-6.1 Terra. "GPT-6.2 Astra" → GPT-6.2 Astra. "GPT-6 Sol" → GPT-6 Sol(직전 디폴트). "GPT-6 Astra" → GPT-6 Astra. "대량·반복"·"GPT-6 Luna" → GPT-6 Luna(6.2 판 없음). "GPT-5.6 Sol" 명시 → lean outcome-first(그 전 디폴트). `GPT-5.5` 명시 → 5.5 outcome-first. `GPT-5.4` / `5.2` / `legacy XML` 명시 시에만 XML stack 적용.

**Claude 모델 라우팅**: 미지정/최신 → **Opus 5.5 디폴트**(effort 기본 `medium` — 명시 후 재측정 · Fable 5.1 과 같이 thinking 항상 켜짐). "Fable 5.2"·"최고난도"·"장기 에이전트" → Fable 5.2(effort 기본 `high`). "Sonnet 5.5" → Sonnet 5.5(기본 `high` · `between_tools`). "Haiku 5.5" → Haiku 5.5(기본 `medium` · `disabled`·강제 `tool_choice` 허용). "Mythos 5.2" → Mythos 5.2(인증 조직 한정, 접근 확인 필수). "Fable 5.1" 명시 → Fable 5.1(이전 세대, 그대로). "Opus 5" 명시 → Opus 5(직전 디폴트, thinking 기본 ON · `disabled`+`xhigh|max`=400). "Opus 4.8" 명시 → 4.8. "Fable 5" 명시 → Fable 5. "Opus 4.7"·"Opus 4.6"·"이전 Opus" 명시 시 해당 구세대 패턴 (마이그레이션 강요 금지). 구세대→4.8 전환 전 회귀 매트릭스(`prompt-engineering-guide.md` Part 0.5) 통과 필수.

**역할(Role) 직접 전문가 지명 (CRITICAL)**

프롬프트의 `<role>` 블록에 반드시 실존 전문가를 직접 지명합니다:
- `expert-domain-priming.md` DB에서 해당 도메인 전문가 조회
- DB에 없으면 **되도록 웹 검색하여** 해당 분야 실존 전문가를 찾아 적용 (일부 일상적 작업은 전문가 특정이 어려울 수 있음)
- 일반적 역할 설명("15년 경력의 전문가") 대신 직접 지명 사용
- "체화", "~철학을 체화한" 등 간접 표현 절대 금지

```
패턴: <role>당신은 [전문가명]입니다. [프레임워크]에 입각하여 [행동]합니다.</role>
```

**전문가 3인 토론 (백그라운드 필수 실행)**

> 이 과정은 **내부적으로 반드시 실행**되며, 사용자에게는 결과만 표시됩니다.

| 역할 | 검토 초점 |
|------|----------|
| Expert 1: 프롬프트 아키텍트 | CE 원칙, 모델 블록, 토큰 효율 |
| Expert 2: 도메인 전문가 | 실존 전문가 관점으로 내용 정확성, 완전성, 누락 요소 검토 (`expert-domain-priming.md` 참조) |
| Expert 3: 심판/통합자 | 상반된 의견 조율, 최종 결정 |

---

### Step 3: 프롬프트 출력 + 개선 옵션 제시

**출력 형식 (프롬프트는 반드시 코드블록으로 출력):**

---

**프롬프트 생성 완료**

```
[생성된 프롬프트 - 반드시 코드블록 안에 출력]
```

---

| 검토 항목 | 상태 |
|----------|------|
| 전문가 검토 | 완료 |
| CE 체크리스트 | 완료 |
| 모델 최적화 | 완료 |

---

**어떻게 하시겠습니까?**

| 선택 | 설명 |
|------|------|
| 1 **바로 실행** | 해당 프롬프트로 작업 바로 실행 |
| 2 **자동 개선** | AI가 자동으로 프롬프트 강화 → 수정된 프롬프트 출력 (실행 안함) |
| 3 **직접 개선** | 제시되는 옵션 중 선택하여 수정 → 수정된 프롬프트 출력 (실행 안함) |
| 4 **기타** | 다른 요청 또는 질문 |
| 5 **에이전트 모드** | AI와 대화하며 프롬프트를 단계별로 완성 (최적의 결과물 도출) |

**선택하세요** (예: "1", "2", "3", "4", "5")

---

> **이미지/동영상 프롬프트인 경우에만 아래 안내 표시:**
>
> **이미지 생성**: 우측 하단 → **Pro 모드** 활성화 → **좌측 하단 도구** → '이미지 생성하기' → '1' 입력
>
> **다중 이미지 생성 시 추가 안내**: gemini에서 여러 장의 이미지를 생성할 경우, **'한 장씩 순차적으로 생성, 반드시 끝까지 다 생성해주세요'**도 함께 입력해주세요
>
> **동영상 생성**: [Flow](https://labs.google/fx/tools/flow) (Omni Flash 1.2 · Veo 3.1 Lite)

---

**개선 옵션 (3번 선택 시에만 아래 옵션 표시)**

**공통:**
- 상세도 조절: 간결(3-5문장) / 보통(1-2문단) / 상세(구조화)
- 예시 추가 (입출력 샘플)
- 제약조건 추가 (하지 말아야 할 것)
- 출력형식 변경 (JSON, 표, 글머리 등)
- 역할 강화 (전문가 페르소나)
- 단계별 사고 추가 (Chain of Thought)

**이미지 전용:**
- 비율: 1:1 / 16:9 / 9:16 / 4:3
- 스타일: 사진풍 / 일러스트 / 3D / 수채화 / 사이버펑크
- 조명: 자연광 / 스튜디오 / 골든아워 / 네온
- 앵글: 클로즈업 / 와이드샷 / 버드아이뷰 / 로우앵글

**동영상 전용:**
- **기본 길이 (확장 미사용)**:
  - **Gemini API — Omni 1.2 Flash**: 3~15초 (기본 10초)
  - **Google Flow (웹 UI) — Omni Flash 1.2**: 비구독 3~10초 · Plus/Pro/Ultra 구독 3~15초 / **Veo 3.1 Lite**: 4·6·8초 (참조→영상은 8초만)
  - **Google Cloud — Veo 3.1**: 4·6·8초 (참조→영상은 8초만)
- **확장/스토리보드 시**:
  - **Gemini API — Omni 1.2 Flash**: 1회 3~10초 연장 · 확장 합계 최대 30초
  - **Google Flow (웹 UI) — Omni Flash 1.2**: 구독·웹 한정 1회 3~10초 연장 (이미지 최대 3개) / **Veo 3.1 Lite**: 확장·편집 미지원
- **다른 모델 사용 시**: Kling 4.0: 3~30초 · Grok Imagine Video 1.5: 1~15초 (기본 8초)
- 오디오: 대화 / 배경음악 / 효과음
- 카메라: 패닝 / 줌인 / 트래킹샷
- 부정 프롬프트: 제외할 요소

**선택하세요** (예: "비율 16:9, 스타일 사이버펑크")

---

### 에이전트 모드 (5번 선택 시)

AI와 대화하며 프롬프트를 단계별로 최적화합니다.

**에이전트 모드 시작 출력:**

---

**에이전트 모드 진입**

현재 프롬프트를 분석했습니다. 다음 영역을 개선할 수 있습니다:

| # | 영역 | 현재 상태 → 개선 방향 |
|---|------|---------------------|
| 1 | **[영역1]** | [현재] → [개선 가능한 방향] |
| 2 | **[영역2]** | [현재] → [개선 가능한 방향] |
| 3 | **[영역3]** | [현재] → [개선 가능한 방향] |

어느 영역을 먼저 개선할까요? (번호 또는 질문을 입력하세요)

---

**에이전트 모드 대화 흐름:**

| 단계 | 동작 |
|------|------|
| 1 | 사용자 영역 선택 |
| 2 | AI 해당 영역 심층 질문 (2-3개) |
| 3 | 사용자 상세 응답 |
| 4 | AI 해당 영역 프롬프트 개선 제안 |
| 5 | 다음 영역 또는 최종 프롬프트 출력 |

**종료 조건:** "완료", "충분해", "이대로 진행" 표현 또는 "1번" 선택

---

### Step 4: 프롬프트 수정 워크플로우 (2번/3번 선택 시)

**CRITICAL: 수정 시에는 프롬프트만 출력, 바로 실행 금지**

| 단계 | 동작 |
|------|------|
| 1 | 수정 요청 (2번 또는 3번) |
| 2 | 수정된 프롬프트 생성 (전문가 토론 백그라운드 실행) |
| 3 | 수정된 프롬프트 출력 |
| 4 | 다시 4가지 선택지 제시 (Step 3으로 복귀) |

**수정 후 출력 형식:**

---

**프롬프트 수정 완료**

**수정 사항:** [적용된 변경 내용]

[수정된 프롬프트]

---

| 검토 항목 | 상태 |
|----------|------|
| 전문가 검토 | 완료 |
| CE 체크리스트 | 완료 |
| 모델 최적화 | 완료 |

---

**어떻게 하시겠습니까?**

| 선택 | 설명 |
|------|------|
| 1 **바로 실행** | 해당 프롬프트로 작업 바로 실행 |
| 2 **자동 개선** | AI가 자동으로 프롬프트 강화 |
| 3 **직접 개선** | 옵션 선택하여 추가 수정 |
| 4 **기타** | 다른 요청 또는 질문 |
| 5 **에이전트 모드** | AI와 대화하며 프롬프트 단계별 완성 |
