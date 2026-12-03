/**
 * 템플릿 시드(0~999) → 색상/자막 스타일/레이아웃 변형.
 *
 * 왜 필요한가: 권고안 8절 "YouTube Generic/Repetitive Content 정책" 대응 —
 * 같은 템플릿을 쓰는 고객 채널끼리 화면이 똑같아 보이면 안 된다. 사용자가
 * Remotion 코드를 직접 올리는 게 아니라(라이선스 금지 패턴), Airoute가
 * 소유한 템플릿 안에서 워크스페이스별로 결정론적인 "변형 세트"만 골라 쓰게
 * 한다 — schema.ts의 deriveTemplateSeed()가 workspace_id로 이 값을 고정한다.
 */

export interface TemplateVariant {
  /** 자막 박스 배경색 */
  captionBg: string;
  /** 자막 텍스트색 */
  captionFg: string;
  /** 강조 포인트 컬러(진행 바, CTA 버튼) */
  accent: string;
  /** 자막 폰트 두께 */
  captionWeight: 700 | 800 | 900;
  /** 자막 위치: 화면 하단부터의 비율 */
  captionBottomPct: number;
  /** Ken Burns 확대 방향 */
  kenBurnsDirection: "in" | "out";
}

const VARIANTS: TemplateVariant[] = [
  { captionBg: "rgba(17,24,39,0.82)", captionFg: "#ffffff", accent: "#22c55e", captionWeight: 800, captionBottomPct: 16, kenBurnsDirection: "in" },
  { captionBg: "rgba(30,41,59,0.85)", captionFg: "#fde68a", accent: "#f59e0b", captionWeight: 900, captionBottomPct: 20, kenBurnsDirection: "out" },
  { captionBg: "rgba(15,23,42,0.80)", captionFg: "#93c5fd", accent: "#3b82f6", captionWeight: 800, captionBottomPct: 14, kenBurnsDirection: "in" },
  { captionBg: "rgba(24,24,27,0.85)", captionFg: "#fecaca", accent: "#ef4444", captionWeight: 900, captionBottomPct: 18, kenBurnsDirection: "out" },
  { captionBg: "rgba(20,30,20,0.85)", captionFg: "#bbf7d0", accent: "#16a34a", captionWeight: 700, captionBottomPct: 16, kenBurnsDirection: "in" },
  { captionBg: "rgba(49,27,56,0.85)", captionFg: "#f0abfc", accent: "#a855f7", captionWeight: 800, captionBottomPct: 20, kenBurnsDirection: "out" },
];

export function getTemplateVariant(templateSeed: number): TemplateVariant {
  return VARIANTS[templateSeed % VARIANTS.length];
}
