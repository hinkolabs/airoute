import { AbsoluteFill, Img, interpolate, useCurrentFrame } from "remotion";
import type { TemplateVariant } from "./templateSeeds";

/**
 * 배경 이미지 + Ken Burns(천천히 확대/축소) 효과. assetUrl이 없으면 테마
 * 색상 배경만 보여준다(장면 소재 교체 전 미리보기용 플레이스홀더).
 */
export function KenBurnsImage({
  src,
  durationInFrames,
  variant,
}: {
  src: string | null;
  durationInFrames: number;
  variant: TemplateVariant;
}) {
  const frame = useCurrentFrame();
  const progress = durationInFrames > 0 ? frame / durationInFrames : 0;
  const scale =
    variant.kenBurnsDirection === "in"
      ? interpolate(progress, [0, 1], [1, 1.12])
      : interpolate(progress, [0, 1], [1.12, 1]);

  if (!src) {
    return (
      <AbsoluteFill
        style={{
          background: `linear-gradient(160deg, ${variant.accent}33, #111827)`,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 28, fontFamily: "sans-serif" }}>
          소재를 선택해주세요
        </span>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img
        src={src}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale})`,
        }}
      />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.05) 40%, rgba(0,0,0,0.45) 100%)" }} />
    </AbsoluteFill>
  );
}
