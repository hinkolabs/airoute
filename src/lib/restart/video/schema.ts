/**
 * 스토리보드 스키마 — 블로그 변주(restart_content_variants) 1건에서 파생된
 * 45초 숏폼 영상의 "설계도". 이 zod 스키마 하나를 세 군데에서 공유한다:
 *   1) LLM 출력 검증 (storyboard.ts)
 *   2) API 요청/응답 타입 (storyboards/* 라우트)
 *   3) Remotion 컴포지션 props 타입 (src/remotion/compositions/*)
 *
 * 권고안 4-1절의 StoryboardProps 설계를 그대로 따르되, 장면 수를 6~10개로
 * 제한하고(권고안 9-(c)절) 모든 텍스트 필드에 길이 상한을 둔다 — Remotion
 * 템플릿이 고정 레이아웃이라 과도하게 긴 텍스트가 들어오면 깨지기 때문.
 */
import { z } from "zod";

export const STORYBOARD_KINDS = ["info", "review"] as const;
export type StoryboardKind = (typeof STORYBOARD_KINDS)[number];

export const storyboardSceneSchema = z.object({
  id: z.string(),
  /** 내레이션 — TTS에 그대로 들어간다. 45초 영상 기준 장면당 2~4초 분량. */
  narration: z.string().min(1).max(80),
  /** 화면에 크게 보이는 자막 문구(내레이션의 핵심만, 모바일 가독성 때문에 짧게). */
  onScreenText: z.string().min(1).max(16),
  visual: z.object({
    /** 사용자가 선택/업로드한 실제 자산이 있으면 우선 사용. */
    assetUrl: z.string().url().nullable().default(null),
    /** assetUrl이 없을 때 쓸 검색 키워드(Pexels/네이버 이미지 폴백). */
    searchQuery: z.string().max(60).nullable().default(null),
    /** Pexels 등 출처 표기가 필요한 경우의 크레딧 문구. */
    attribution: z.string().max(80).nullable().default(null),
  }),
  /** 이 장면의 목표 길이(초) — TTS 실제 길이에 맞춰 워커가 보정한다. */
  durationHintSec: z.number().min(1.5).max(8).default(3),
  /**
   * 장면 내레이션 음성 파일 URL — LLM/스토리보드 생성 단계에는 없고(null),
   * 워커가 TTS를 생성한 뒤 renderMedia() 호출 직전에 채워 넣는다. Remotion
   * Player 미리보기는 이 값이 없어도 동작해야 하므로 optional + nullable.
   */
  audioUrl: z.string().url().nullable().default(null),
});

export type StoryboardScene = z.infer<typeof storyboardSceneSchema>;

export const storyboardPropsSchema = z.object({
  aspect: z.literal("9:16").default("9:16"),
  durationTargetSec: z.number().min(20).max(60).default(45),
  kind: z.enum(STORYBOARD_KINDS),
  voiceId: z.string().default("default"),
  scenes: z.array(storyboardSceneSchema).min(6).max(10),
  cta: z.string().max(40).default(""),
  /** 쿠팡 파트너스/쇼핑커넥트 대가성 문구 — 있으면 첫 프레임에 "광고" 오버레이 고정. */
  disclosureOverlay: z.string().max(120).nullable().default(null),
  /** 마지막 장면에 "AI 활용" 표시 — 기본 true(권고안: 항상 ON). */
  aiLabel: z.boolean().default(true),
  /**
   * 테넌트별 변형 시드 — 워크스페이스 해시로 결정론적으로 고정한다.
   * Remotion 템플릿이 이 값으로 색상/자막 스타일/레이아웃을 바꿔, 고객
   * 채널끼리 서로 닮지 않게 한다(YouTube "Generic/Repetitive Content" 대응).
   */
  templateSeed: z.number().int().min(0).max(999),
});

export type StoryboardProps = z.infer<typeof storyboardPropsSchema>;

/** LLM이 돌려준 원시 JSON을 느슨하게 받아 scene id/visual 기본값을 채워 넣은 뒤 검증한다. */
export function parseStoryboardLlmOutput(
  raw: unknown,
  opts: { kind: StoryboardKind; templateSeed: number; disclosureOverlay: string | null }
): StoryboardProps {
  const obj = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const rawScenes = Array.isArray(obj.scenes) ? obj.scenes : [];

  const scenes = rawScenes.slice(0, 10).map((s, i) => {
    const scene = (typeof s === "object" && s !== null ? s : {}) as Record<string, unknown>;
    const visual = (typeof scene.visual === "object" && scene.visual !== null ? scene.visual : {}) as Record<
      string,
      unknown
    >;
    return {
      id: `scene_${i + 1}`,
      narration: typeof scene.narration === "string" ? scene.narration.slice(0, 80) : "",
      onScreenText: typeof scene.on_screen_text === "string" ? scene.on_screen_text.slice(0, 16) : "",
      visual: {
        assetUrl: null,
        searchQuery: typeof visual.search_query === "string" ? visual.search_query.slice(0, 60) : null,
        attribution: null,
      },
      durationHintSec:
        typeof scene.dur_hint === "number" && scene.dur_hint > 0 ? Math.min(8, Math.max(1.5, scene.dur_hint)) : 3,
    };
  });

  return storyboardPropsSchema.parse({
    aspect: "9:16",
    durationTargetSec: 45,
    kind: opts.kind,
    voiceId: "default",
    scenes,
    cta: typeof obj.cta === "string" ? obj.cta.slice(0, 40) : "",
    disclosureOverlay: opts.disclosureOverlay,
    aiLabel: true,
    templateSeed: opts.templateSeed,
  });
}

/** 워크스페이스 ID로 결정론적 템플릿 시드를 만든다(0~999) — 같은 워크스페이스는 항상 같은 시드. */
export function deriveTemplateSeed(workspaceId: string): number {
  let hash = 0;
  for (let i = 0; i < workspaceId.length; i++) {
    hash = (hash * 31 + workspaceId.charCodeAt(i)) >>> 0;
  }
  return hash % 1000;
}
