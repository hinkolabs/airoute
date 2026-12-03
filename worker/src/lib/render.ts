/**
 * Remotion 번들링 + 렌더. src/remotion/index.ts(Next.js 레포 루트)를 그대로
 * entry point로 써서 템플릿을 Next.js 스튜디오 미리보기와 공유한다(템플릿
 * 버전 고정 — 플랜 4-3절). Docker 빌드 컨텍스트가 레포 루트이므로 상대
 *경로(../../../src)로 접근 가능하다 — worker/README.md "코드 공유 전략" 참고.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import type { StoryboardProps } from "../../../src/lib/restart/video/schema";
import { config } from "../config";

const REPO_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../src");
const REMOTION_ENTRY = path.join(REPO_SRC, "remotion", "index.ts");

export type CompositionId = "info-short" | "review-short";

let cachedBundleLocation: string | null = null;

/** 번들은 프로세스당 1회만 생성해서 재사용한다(렌더마다 재번들하면 느리다). */
async function getBundleLocation(): Promise<string> {
  if (cachedBundleLocation) return cachedBundleLocation;

  cachedBundleLocation = await bundle({
    entryPoint: REMOTION_ENTRY,
    // Next.js의 tsconfig "@/*" -> "src/*" 별칭을 Remotion 번들러(webpack)에도
    // 그대로 반영해야 src/remotion/Root.tsx의 `@/lib/restart/video/schema`
    // import가 풀린다.
    webpackOverride: (webpackConfig) => ({
      ...webpackConfig,
      resolve: {
        ...webpackConfig.resolve,
        alias: {
          ...(webpackConfig.resolve?.alias ?? {}),
          "@": REPO_SRC,
        },
      },
    }),
  });

  return cachedBundleLocation;
}

export async function renderStoryboardVideo(opts: {
  compositionId: CompositionId;
  props: StoryboardProps;
  outputPath: string;
  onProgress?: (percent: number) => void;
}): Promise<void> {
  const serveUrl = await getBundleLocation();

  const browserExecutable = config.chromiumExecutablePath ?? undefined;

  const composition = await selectComposition({
    serveUrl,
    id: opts.compositionId,
    inputProps: { props: opts.props },
    browserExecutable,
  });

  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: opts.outputPath,
    inputProps: { props: opts.props },
    licenseKey: config.remotionLicenseKey,
    browserExecutable,
    onProgress: ({ progress }) => {
      opts.onProgress?.(Math.round(progress * 100));
    },
  });
}
