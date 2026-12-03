import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { TemplateVariant } from "./templateSeeds";

/** 장면 하단 자막 — 모바일 9:16 기준 큰 글씨, 등장/퇴장 시 살짝 페이드. */
export function Caption({
  text,
  variant,
  durationInFrames,
}: {
  text: string;
  variant: TemplateVariant;
  durationInFrames: number;
}) {
  const frame = useCurrentFrame();
  const fadeIn = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = Math.min(fadeIn, fadeOut);

  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", pointerEvents: "none" }}>
      <div
        style={{
          marginBottom: `${variant.captionBottomPct}%`,
          maxWidth: "88%",
          opacity,
          background: variant.captionBg,
          color: variant.captionFg,
          fontWeight: variant.captionWeight,
          fontSize: 56,
          lineHeight: 1.25,
          padding: "14px 28px",
          borderRadius: 18,
          textAlign: "center",
          fontFamily: "'Pretendard', 'Noto Sans KR', sans-serif",
          boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
}
