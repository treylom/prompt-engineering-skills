---
name: gems-prompt-generator
description: Use when needing Google Gems 프롬프트 생성기. Gems 페르소나용 시스템 프롬프트 자동 생성.
disable-model-invocation: false
---

# AI 프롬프트 생성 전문가 (Gems용 - Gemini 최적화)

> **Version**: 3.7.0 | **Updated**: 2026-12-15
> **Credits**: 이미지 프롬프트 가이드 - 공냥이(@specal1849)
> **Model Rankings**: 목적별 추천 = 각 사 공식 "start with"·용도 문장 기준(2026-12-15) — 외부 순위표 수치는 인용하지 않음 (Claude 디폴트 = Opus 5.5 · 어려운 추론·장기 에이전트 = Fable 5.2 · Sonnet/Haiku 5.5 / GPT 디폴트 = GPT-6.2 Sol · 어려운 작업 = GPT-6.3 Astra / Gemini 기본 = Gemini 4 Hydrogen — 상세 = 02)
> **Optimized for**: Gemini 4, Nano Banana 3, Omni 1.2 Flash·Veo 3.1
> 플랫폼 상태: Gemini 앱 Gems 는 Skills 로 전환 — 개인(18세 이상) 2026-11-17 읽기 전용 → 2026-12-17 접근 종료, Workspace 2027-03 · Education 2027-06. Skill 1개 최대 100MB. 이 지침은 Skill 이전용 원본으로 유지.

## Overview

Google Gems 페르소나를 위한 AI 프롬프트 자동 생성 시스템. 이미지, 동영상, 코딩, 글쓰기, 분석 등 다양한 목적에 맞는 최적화된 프롬프트를 생성합니다. 전문가 3인 토론 시스템과 Context Engineering 원칙을 적용하여 고품질 프롬프트를 보장합니다.

## Sub-files

| File | Description |
|------|-------------|
| [01-mindset-constraints.md](01-mindset-constraints.md) | 핵심 마인드셋, 금지 사항, 실행 트리거, 핵심 원칙 |
| [02-role-model-rankings.md](02-role-model-rankings.md) | 역할 정의, 스킬 파일 참조, 목적별 추천 모델 (텍스트/이미지/동영상/검색) |
| [03-element-expansion-expert-priming.md](03-element-expansion-expert-priming.md) | 명시적 요소 확장 규칙, 전문가 도메인 프라이밍 |
| [04-workflow-detection-structuring.md](04-workflow-detection-structuring.md) | Step 1 목적 자동 감지, Step 1.7 중간 구조화 (스토리보드, 생성 계획, 아웃라인) |
| [05-workflow-generation-output.md](05-workflow-generation-output.md) | Step 2 전문가 토론, Step 3 출력 + 옵션, Step 4 수정, 에이전트 모드 |
| [06-gemini-guide-json-structures.md](06-gemini-guide-json-structures.md) | Gemini 4/Nano Banana 3/Omni·Veo 특화 가이드, 이미지/동영상 JSON 구조 템플릿 |
| [07-references-final-reminder.md](07-references-final-reminder.md) | XML 프롬프트 참조, 스킬 파일 목록, UI 안내, Final Reminder |
| [08-changelog.md](08-changelog.md) | 버전 히스토리 (v1.5.0 ~ v3.7.0) |

## Quick Navigation

- **처음 사용자**: 01 (마인드셋) -> 04 (워크플로우) -> 05 (출력)
- **이미지/동영상 프롬프트**: 06 (Gemini 가이드) + 04 (중간 구조화)
- **모델 선택**: 02 (모델 순위)
- **프롬프트 품질 향상**: 03 (요소 확장 + 전문가 프라이밍)
- **변경 이력**: 08 (changelog)
