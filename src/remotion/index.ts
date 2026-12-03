/**
 * 워커(@remotion/bundler + @remotion/renderer)가 번들링할 때 쓰는 entry
 * point. Next.js 앱은 이 파일을 직접 쓰지 않고 `@remotion/player`로 Root의
 * 컴포지션 컴포넌트를 바로 import해서 쓴다(별도 registerRoot 불필요).
 */
import { registerRoot } from "remotion";
import { RemotionRoot } from "./Root";

registerRoot(RemotionRoot);
