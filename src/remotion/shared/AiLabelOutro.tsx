import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

/**
 * 마지막 장면에 고정으로 붙는 "AI 활용" 표시 — 인공지능기본법 §31②, 네이버
 * 클립의 "AI 생성 콘텐츠 미표시 시 수익 제한" 정책 대응. aiLabel=true일
 * 때만 렌더한다(기본값 true).
 */
export function AiLabelOutro({ durationInFrames, cta }: { durationInFrames: number; cta: string }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: "#0b0f19", alignItems: "center", justifyContent: "center", opacity }}>
      <div style={{ textAlign: "center", fontFamily: "'Pretendard', 'Noto Sans KR', sans-serif" }}>
        {cta && (
          <p style={{ color: "#ffffff", fontSize: 48, fontWeight: 800, marginBottom: 20 }}>{cta}</p>
        )}
        <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 24 }}>ℹ️ 이 영상은 생성형 AI의 도움을 받아 제작되었습니다</p>
      </div>
      {/* 프레임 수를 실제로 사용해 린트 경고를 피하고, 향후 페이드아웃 확장 지점으로 남겨둔다. */}
      <span style={{ display: "none" }}>{durationInFrames}</span>
    </AbsoluteFill>
  );
}
