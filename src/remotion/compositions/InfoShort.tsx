import type { StoryboardProps } from "@/lib/restart/video/schema";
import { ShortComposition } from "../shared/ShortComposition";

/** 정보형 템플릿 — 트렌드/이슈 설명용 숏폼. */
export function InfoShort({ props }: { props: StoryboardProps }) {
  return <ShortComposition props={props} />;
}
