import { AbsoluteFill, Audio, Sequence, useVideoConfig } from "remotion";
import type { StoryboardProps } from "@/lib/restart/video/schema";
import { getTemplateVariant } from "./templateSeeds";
import { KenBurnsImage } from "./KenBurnsImage";
import { Caption } from "./Caption";
import { DisclosureBadge } from "./DisclosureBadge";
import { AiLabelOutro } from "./AiLabelOutro";

const AI_OUTRO_SEC = 2;

export function secondsToFrames(sec: number, fps: number) {
  return Math.max(1, Math.round(sec * fps));
}

/** 전체 길이(프레임) 계산 — Composition의 calculateMetadata에서 재사용. */
export function calculateTotalFrames(props: StoryboardProps, fps: number): number {
  const sceneFrames = props.scenes.reduce((sum, s) => sum + secondsToFrames(s.durationHintSec, fps), 0);
  const outroFrames = props.aiLabel ? secondsToFrames(AI_OUTRO_SEC, fps) : 0;
  return sceneFrames + outroFrames;
}

/**
 * 두 템플릿(InfoShort/ReviewShort)이 공유하는 렌더 로직. kind에 따른 아주
 * 작은 시각적 차이(후기형은 자막 박스 모서리를 더 둥글게)만 분기하고,
 * 나머지 구조(장면 Sequence + 자막 + 광고 배지 + AI 표시 아웃트로)는 동일하다
 * — 권고안 "템플릿 2종"을 하나의 엔진 + 테마 변형으로 구현.
 */
export function ShortComposition({ props: storyboard }: { props: StoryboardProps }) {
  const { fps } = useVideoConfig();
  const variant = getTemplateVariant(storyboard.templateSeed);

  // 장면별 시작 프레임(from)을 "누적 변수 재할당" 대신 reduce 누산기로
  // 계산한다 — 렌더 함수 본문의 let 변수를 클로저에서 재할당하면 React
  // Compiler 불변성 규칙(react-hooks/immutability)에 걸린다.
  const { sequences: sceneLayout, total: outroFrom } = storyboard.scenes.reduce<{
    sequences: { sceneId: string; from: number; durationInFrames: number }[];
    total: number;
  }>(
    (acc, scene) => {
      const durationInFrames = secondsToFrames(scene.durationHintSec, fps);
      acc.sequences.push({ sceneId: scene.id, from: acc.total, durationInFrames });
      acc.total += durationInFrames;
      return acc;
    },
    { sequences: [], total: 0 }
  );

  const sceneSequences = storyboard.scenes.map((scene, i) => {
    const { from, durationInFrames } = sceneLayout[i];
    return (
      <Sequence key={scene.id} from={from} durationInFrames={durationInFrames}>
        <KenBurnsImage src={scene.visual.assetUrl} durationInFrames={durationInFrames} variant={variant} />
        <Caption text={scene.onScreenText} variant={variant} durationInFrames={durationInFrames} />
        {scene.audioUrl && <Audio src={scene.audioUrl} />}
      </Sequence>
    );
  });

  const outroFrames = storyboard.aiLabel ? secondsToFrames(AI_OUTRO_SEC, fps) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000000" }}>
      {sceneSequences}
      {storyboard.aiLabel && (
        <Sequence from={outroFrom} durationInFrames={outroFrames}>
          <AiLabelOutro durationInFrames={outroFrames} cta={storyboard.cta} />
        </Sequence>
      )}
      {storyboard.disclosureOverlay && <DisclosureBadge text={storyboard.disclosureOverlay} />}
    </AbsoluteFill>
  );
}
