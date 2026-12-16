# 프롬프트 엔지니어링 통합 스킬

Claude Code, ChatGPT GPTs, Gemini Gems에서 함께 쓰는 프롬프트 엔지니어링 스킬 저장소입니다. 모델별 전략, 이미지/동영상, 리서치/팩트체크, 슬라이드, 전문가 도메인 프라이밍, Context Engineering 원칙을 모두 다룹니다.

> **운영 구조**: 단일 권원 통합본(`skills/prompt-engineering-guide/references/full.md`) + 영역별 분할 가이드(`skills/*.md`) + Skills 2.0 분할 모듈(`skills/<name>/`) + 플랫폼별 헬퍼 커맨드를 모두 동봉합니다. 사용자 환경에 맞춰 필요한 자산만 선택해 설치하세요.

## 바로 사용하기

| 플랫폼 | 링크 |
|--------|------|
| ChatGPT GPTs | [두부경 종합 프롬프트 생성기](https://chatgpt.com/g/g-694feb6bf18481918acd876e3c3eed37-tofukyung-jonghab-peurompeuteu-saengseonggi) |
| Gemini Gems | [프롬프트 생성기 Gem](https://gemini.google.com/gem/1ZV9S3vNOwExi4_yLHRJKFtpNpATPDI5d?usp=sharing) |

### Claude Code / ChatGPT (Codex CLI) 플러그인 설치

스킬이 [Agent Skills 오픈 표준](https://agentskills.io)을 따르므로 두 플랫폼에서 같은 저장소를 그대로 씁니다.

```bash
# Claude Code
/plugin marketplace add https://github.com/treylom/tofukyung-plugins.git
/plugin install prompt-engineering-skills

# ChatGPT (Codex CLI)
codex plugin marketplace add treylom/tofukyung-plugins
codex plugin add prompt-engineering-skills@tofukyung-plugins
```

## 커버리지

| 영역 | 통합본 위치 | 분할본 파일 |
|------|------------|-----------|
| GPT 5.x~6.3 (**GPT-6.2 Sol = 기본** · **GPT-6.3 Astra = 어려운 작업** · 6.1 Terra · 6 Luna 포함) | `skills/prompt-engineering-guide/references/full.md` 모델별 섹션 | `skills/gpt-5.6-prompt-enhancement/references/full.md` (GPT-6.3 절 + GPT-6.2 절 + GPT-6.1 Terra + GPT-6 절 + GPT-5.6 본문, 5.5/5.4 legacy 포함, 구 `gpt-5.5-…`는 stub) |
| **Claude Opus 5.5 (디폴트) / Fable 5.2 (어려운 추론·장기 에이전트) / Sonnet 5.5 / Haiku 5.5 / Fable 5.1 / Opus 5 / Fable 5 / Opus 4.8** | `skills/prompt-engineering-guide/references/full.md` 모델별 섹션 | `skills/claude-fable-5-prompt-strategies.md` |
| Claude 4.x (구세대) | `skills/prompt-engineering-guide/references/full.md` 모델별 섹션 | `skills/claude-4.7-prompt-strategies/references/full.md` |
| Gemini 4 / Gemini 3.x / Omni·Veo / Nano Banana | `skills/prompt-engineering-guide/references/full.md` 통합 부록 | `skills/gemini-3.1-prompt-strategies/references/full.md` |
| 이미지 프롬프트 | `skills/prompt-engineering-guide/references/full.md` 이미지 부록 | `skills/image-prompt-guide/references/full.md` |
| 리서치 / 팩트체크 | `skills/prompt-engineering-guide/references/full.md` 리서치 부록 | `skills/research-prompt-guide/references/full.md` |
| 슬라이드 / PPT | `skills/prompt-engineering-guide/references/full.md` 슬라이드 부록 | `skills/slide-prompt-guide.md` |
| 전문가 프라이밍 | `skills/prompt-engineering-guide/references/full.md` Expert Domain Priming | `skills/expert-domain-priming/references/full.md` |
| Context Engineering | `skills/prompt-engineering-guide/references/full.md` CE 부록 | `skills/context-engineering-collection.md` |
| 프롬프트 변형 | — | `skills/prompt-variation-guide/` (Skills 2.0 분할) |

## 저장소 구조

```text
prompt-engineering-skills/
|-- README.md
|-- LICENSE
|
|-- skills/
|   |-- prompt-engineering-guide/             # 단일 권원 통합본 (P5 분할 2026-07-29)
|   |   |-- SKILL.md                          #   SKILL.md = 얇은 라우팅 인덱스(섹션 맵·grep 앵커)
|   |   `-- references/full.md                #   full.md = 본문 기준 파일 (Claude Code 기본 설치 대상)
|   |
|   |-- claude-4.7-prompt-strategies/         # 구세대 Claude first-class      } 대형 가이드 공통 구조:
|   |-- gpt-5.6-prompt-enhancement/           # GPT 5.x~6.3 통합 (6.2 Sol 기본·6.3 Astra) } SKILL.md 인덱스
|   |-- gemini-3.1-prompt-strategies/         # Gemini 4·3.x·Omni·Veo·NB3/2.1/2           } + references/full.md
|   |-- image-prompt-guide/                   # 이미지 원본 = 공냥 킷 v4 계약 + §M 2.6    }
|   |-- expert-domain-priming/                # 전문가 DB 12도메인                        }
|   |-- research-prompt-guide/                # IFCN 팩트체크·리서치                      }
|   |
|   |-- prompt/                               # Codex /prompt 래퍼 (SKILL.md + references/prompt-command.md)
|   |-- image-prompt-kit/                     # 공냥 프롬프트 킷 v4 동봉 (무수정 vendor, 변경 금지)
|   |
|   |-- claude-fable-5-prompt-strategies.md   # Opus 5.5·Fable 5.2·Sonnet/Haiku 5.5·Opus 5·4.8 전략 (flat, 2026-12-15)
|   |-- gpt-5.5-prompt-enhancement.md         # → stub (5.6로 이관)
|   |-- slide-prompt-guide.md
|   |-- context-engineering-collection.md
|   |
|   `-- prompt-variation-guide/               # 프롬프트 변형/A/B 전략 분할 모듈
|       |-- SKILL.md
|       `-- references/
|           |-- techniques.md
|           `-- examples.md
|
|-- commands/
|   |-- prompt.md                             # /prompt 메인 커맨드
|   |-- prompt-sync.md                        # /prompt-sync 동기화 허브
|   |-- auto-prompt.md                        # /auto-prompt 자동 생성기
|   |-- prompt-update.md                      # /prompt-update 통합 업데이트
|   `-- sync/                                 # 플랫폼별 sync 헬퍼
|       |-- prompt-sync-skills.md
|       |-- prompt-sync-gems.md
|       |-- prompt-sync-gpts.md
|       `-- prompt-sync-obsidian.md
|
|-- instructions/
|   |-- GPTs-Prompt-Generator.md              # GPTs Instructions (원본)
|   |-- GPTs-INSTRUCTIONS-PASTE.md            # GPTs Instructions 붙여넣기 압축본 (정책 상한 7,850자)
|   |-- Gems-Prompt-Generator.md              # Gems Instructions (단일 파일)
|   `-- Gems-Prompt-Generator/                # Gems Instructions 분할 8개 모듈
|       |-- SKILL.md
|       |-- 01-mindset-constraints.md
|       |-- 02-role-model-rankings.md
|       |-- 03-element-expansion-expert-priming.md
|       |-- 04-workflow-detection-structuring.md
|       |-- 05-workflow-generation-output.md
|       |-- 06-gemini-guide-json-structures.md
|       |-- 07-references-final-reminder.md
|       `-- 08-changelog.md
|
|-- scripts/
|   |-- export-knowledge.sh                   # 웹 UI 지식 업로드 번들 10파일 생성기
|   |-- p5-ref-verify.sh                      # P5 참조 무결성 검증기
|   |-- prompt-output-gate.mjs                # /prompt 산출·버전·거울·GPTs 길이 코드 게이트
|   `-- star-prompt.sh                        # 설치 뒤 첫 결과 GitHub 별 묻기 헬퍼
|
`-- examples/
    |-- claude-4.5-examples.md
    |-- gpt-5.4-examples.md
    |-- image-generation-examples.md
    `-- hooks/block-text-overlay.sh   # 글자 후처리 차단 훅 (공냥 킷 연동, §9)
```

## 설치

### Claude Code — 통합본만 (간단)

```bash
git clone https://github.com/treylom/prompt-engineering-skills.git /tmp/pes
mkdir -p ~/.claude/skills ~/.claude/commands
cp -r /tmp/pes/skills/prompt-engineering-guide ~/.claude/skills/
cp /tmp/pes/commands/*.md ~/.claude/commands/
rm -rf /tmp/pes
```

### Claude Code — 전체 (통합본 + 분할 가이드 + 분할 모듈)

```bash
git clone https://github.com/treylom/prompt-engineering-skills.git /tmp/pes
mkdir -p ~/.claude/skills ~/.claude/commands

# 1) skills/: 통합본 + 분할 가이드 + 분할 모듈 디렉토리
cp -r /tmp/pes/skills/* ~/.claude/skills/

# 2) commands/: 메인 + sync 헬퍼
cp /tmp/pes/commands/*.md ~/.claude/commands/
cp -r /tmp/pes/commands/sync ~/.claude/commands/

# 3) instructions/: GPTs/Gems Instructions
mkdir -p ~/.claude/instructions
cp -r /tmp/pes/instructions/* ~/.claude/instructions/

rm -rf /tmp/pes
```

### Windows PowerShell — 통합본만

```powershell
git clone https://github.com/treylom/prompt-engineering-skills.git $env:TEMP\pes
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.claude\skills", "$env:USERPROFILE\.claude\commands" | Out-Null
Copy-Item -Recurse "$env:TEMP\pes\skills\prompt-engineering-guide" "$env:USERPROFILE\.claude\skills\prompt-engineering-guide"
Copy-Item "$env:TEMP\pes\commands\*.md" "$env:USERPROFILE\.claude\commands"
Remove-Item -Recurse -Force "$env:TEMP\pes"
```

### GPTs / Gems

| 운영 모드 | 업로드할 Knowledge 파일 | Instructions |
|----------|---------------------|-------------|
| **단일 파일 모드** (간단) | export 번들의 `prompt-engineering-guide.md` 1개 (`bash scripts/export-knowledge.sh` 로 생성 — raw `full.md` 직접 업로드 ❌: basename 이 Instructions 참조명과 어긋남) | `instructions/GPTs-Prompt-Generator.md` 또는 `instructions/Gems-Prompt-Generator.md` <!-- knowledge-bundle-name --> |
| **분할 파일 모드** (영역별 분리) | `bash scripts/export-knowledge.sh` 산출 번들(기본 `/tmp/pes-knowledge/`)에서 필요한 가이드 선택 | 동일 (Instructions가 번들 파일명을 참조) |

공식 GPT 지식 파일 첨부 한도는 **20개**이며, `export-knowledge.sh`가 생성하는 export 번들은 **10개 파일**입니다. 운영 방식에 따라 통합본 1개만 올리거나 필요한 분할 가이드를 선택해 업로드하세요.

> **업로드 번들이 왜 필요한가** — 웹 UI 지식 파일은 **파일명이 참조 계약**입니다(Instructions 가 `prompt-engineering-guide.md` 같은 번들 파일명으로 참조, 기존 배포 GPTs/Gems 와 호환). 저장소 원본은 P5 분할(2026-07-29) 이후 `skills/<이름>/references/full.md` 이므로, 업로드 직전 `bash scripts/export-knowledge.sh` 로 업로드 계약 basename 번들을 생성해 그 파일들을 업로드합니다. <!-- knowledge-bundle-name -->

### 웹 UI 상태

- **Custom GPTs**: 표준 종료 **2026-12-11**(승인된 Enterprise · FedRAMP는 **2027-02-28**). `instructions/GPTs-*.md`는 호환·이전용으로 유지합니다.
- **Gemini 앱 Gems → Skills**: 개인(18세 이상) **2026-12-17** Gems 접근 종료(2026-11-17 읽기 전용 전환) · Workspace **2027-03** · Education **2027-06** · Skill 1개 최대 **100MB**. `instructions/Gems-*.md`는 Skill 이전용 원본으로 유지합니다.

## 사용 시나리오별 선택 가이드

| 상황 | 권장 자산 |
|------|----------|
| Claude Code 신규 사용자, 빠른 설치 | 통합본 1개 (`skills/prompt-engineering-guide/references/full.md`) + commands |
| Claude Code 고급 사용자, 영역별 전용 가이드 활용 | 통합본 + 전용 가이드(`skills/<가이드>/references/full.md`) |
| GPTs Knowledge 한도 빡빡함 | export 번들의 통합본(`prompt-engineering-guide.md`) 1개만 업로드 <!-- knowledge-bundle-name --> |
| GPTs에서 이미지·리서치만 별도 운영 | export 번들의 `image-prompt-guide.md` + `research-prompt-guide.md` 만 업로드 <!-- knowledge-bundle-name --> |
| Gems / Skills 에 풍부한 분할 자산 모두 활용 | export 번들 10개 파일 + Instructions 분할 모듈 |

## 운영 규칙

- 통합본(`skills/prompt-engineering-guide/references/full.md`)을 권원으로 유지하고, 영역별 분할 가이드는 각 영역의 깊이 있는 참조용으로 동봉합니다.
- 모델별·영역별 업데이트는 통합본과 해당 분할 가이드를 함께 갱신합니다.
- `/prompt-sync` 및 `commands/sync/` 헬퍼는 권원 파일을 미러 경로와 배포 저장소로 동기화하는 용도로 사용합니다.

## English Summary

This repository ships both a canonical merged skill (`skills/prompt-engineering-guide/references/full.md`) and per-area split guides (`skills/*.md`) plus Skills 2.0 split-module directories. Pick the assets matching your environment: Claude Code installs prefer the merged file, GPTs Knowledge can use either the merged file or a curated subset of split guides, Gems can carry the full split set.

## License

MIT License. See [LICENSE](./LICENSE).
