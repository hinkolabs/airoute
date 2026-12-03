import type { StoryboardProps } from "@/lib/restart/video/schema";
import { ShortComposition } from "../shared/ShortComposition";

/**
 * 후기형 템플릿 — 제휴/제품 후기용 숏폼. 엔진은 InfoShort와 동일하되
 * disclosureOverlay(광고 배지)가 항상 채워져 있다고 가정하는 용도 구분용
 * 별도 컴포지션 id로 등록한다(권고안 "템플릿 2종").
 */
export function ReviewShort({ props }: { props: StoryboardProps }) {
  return <ShortComposition props={props} />;
}
