import { AbsoluteFill } from "remotion";

/**
 * "광고" 오버레이 — 공정위 추천·보증 표시 심사지침 대응. 제휴 문구가 있는
 * storyboard(disclosureOverlay !== null)는 영상 내내 좌상단에 고정 표시한다.
 */
export function DisclosureBadge({ text }: { text: string }) {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: 24,
          left: 24,
          background: "rgba(0,0,0,0.55)",
          color: "#ffffff",
          fontSize: 22,
          fontWeight: 700,
          padding: "6px 14px",
          borderRadius: 999,
          fontFamily: "sans-serif",
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
}
