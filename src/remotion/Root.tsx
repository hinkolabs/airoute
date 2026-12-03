import { Composition } from "remotion";
import { InfoShort } from "./compositions/InfoShort";
import { ReviewShort } from "./compositions/ReviewShort";
import { calculateTotalFrames } from "./shared/ShortComposition";
import { storyboardPropsSchema, type StoryboardProps } from "@/lib/restart/video/schema";

const FPS = 30;
const WIDTH = 1080;
const HEIGHT = 1920;

/** Player 미리보기(스토리보드 미생성 상태)용 기본값 — 실제 렌더/편집 화면은 항상 실제 props를 주입한다. */
const DEFAULT_PROPS: StoryboardProps = storyboardPropsSchema.parse({
  kind: "info",
  templateSeed: 0,
  scenes: Array.from({ length: 6 }).map((_, i) => ({
    id: `scene_${i + 1}`,
    narration: "",
    onScreenText: `장면 ${i + 1}`,
    visual: { assetUrl: null, searchQuery: null, attribution: null },
    durationHintSec: 3,
  })),
});

/**
 * Remotion 컴포지션 루트 — Next.js(@remotion/player 미리보기)와 워커
 * (renderMedia) 양쪽이 이 파일을 import한다. 템플릿은 Airoute가 소유하고,
 * 사용자는 props(스토리보드 JSON)만 바꾼다 — Remotion 라이선스가 금지하는
 * "사용자가 자기 Remotion 프로젝트를 제출"하는 패턴을 구조적으로 막는다.
 */
export function RemotionRoot() {
  return (
    <>
      <Composition
        id="info-short"
        component={InfoShort}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        durationInFrames={calculateTotalFrames(DEFAULT_PROPS, FPS)}
        defaultProps={{ props: DEFAULT_PROPS }}
        calculateMetadata={async ({ props }) => ({
          durationInFrames: calculateTotalFrames(props.props, FPS),
        })}
      />
      <Composition
        id="review-short"
        component={ReviewShort}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        durationInFrames={calculateTotalFrames(DEFAULT_PROPS, FPS)}
        defaultProps={{ props: { ...DEFAULT_PROPS, kind: "review" } }}
        calculateMetadata={async ({ props }) => ({
          durationInFrames: calculateTotalFrames(props.props, FPS),
        })}
      />
    </>
  );
}
