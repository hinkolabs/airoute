/**
 * render 타입 restart_jobs 1건을 끝까지 처리한다:
 *   1) restart_storyboards에서 props_json 로드
 *   2) 장면별 Typecast TTS(타임스탬프 포함) → R2 업로드 → durationHintSec/오디오
 *      URL을 "실측값"으로 교체
 *   3) Remotion renderMedia()로 로컬 mp4 생성
 *   4) 최종 mp4를 R2에 업로드, restart_renders 행 기록
 *   5) restart_storyboards.status = 'rendered'
 *
 * 진행률(progress)은 대략 장면 TTS 60% + 렌더 35% + 업로드 5%로 배분한다.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { storyboardPropsSchema, type StoryboardProps } from "../../../src/lib/restart/video/schema";
import { putObjectToR2, getTempObjectUrl, getR2Config } from "../../../src/lib/restart/video/r2";
import { config } from "../config";
import { synthesizeWithTimestamps } from "../lib/typecast";
import { renderStoryboardVideo, type CompositionId } from "../lib/render";
import { isCancelRequested, reportProgress, type RestartJobRow } from "../lib/jobsClient";

interface StoryboardRow {
  id: string;
  workspace_id: string;
  variant_id: string;
  kind: "info" | "review";
  template_id: string;
  props_json: unknown;
  status: string;
}

class JobCancelledError extends Error {
  constructor() {
    super("사용자가 작업을 취소했습니다.");
    this.name = "JobCancelledError";
  }
}

async function assertNotCancelled(admin: SupabaseClient, jobId: string) {
  if (await isCancelRequested(admin, jobId)) {
    throw new JobCancelledError();
  }
}

export async function runRenderJob(admin: SupabaseClient, job: RestartJobRow): Promise<void> {
  if (!job.ref_id) throw new Error("render job에 ref_id(storyboard id)가 없습니다.");

  const { data: storyboard, error: sbError } = await admin
    .from("restart_storyboards")
    .select("id, workspace_id, variant_id, kind, template_id, props_json, status")
    .eq("id", job.ref_id)
    .maybeSingle<StoryboardRow>();

  if (sbError || !storyboard) {
    throw new Error(`스토리보드를 찾을 수 없습니다 (id=${job.ref_id}): ${sbError?.message ?? "not found"}`);
  }

  const props = storyboardPropsSchema.parse(storyboard.props_json);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "restart-render-"));

  try {
    await reportProgress(admin, job.id, "tts_start", 2);

    const finalProps: StoryboardProps = { ...props, scenes: [...props.scenes] };
    const totalScenes = finalProps.scenes.length;

    for (let i = 0; i < totalScenes; i++) {
      await assertNotCancelled(admin, job.id);

      const scene = finalProps.scenes[i];
      const tts = await synthesizeWithTimestamps({
        text: scene.narration,
        apiKey: config.typecastApiKey,
        voiceId: config.typecastVoiceId,
        model: config.typecastModel,
        language: config.typecastLanguage,
        audioFormat: "mp3",
      });

      const r2Key = `restart/tts-tmp/${storyboard.workspace_id}/${storyboard.id}/scene_${i + 1}.${tts.audioFormat}`;
      const uploadResult = await putObjectToR2(r2Key, tts.audioBuffer, `audio/${tts.audioFormat}`);
      if (!uploadResult.ok) {
        throw new Error(
          "R2 자격 증명이 설정되지 않아 TTS 오디오를 업로드할 수 없습니다 (CLOUDFLARE_R2_* 환경 변수 확인)."
        );
      }
      const audioUrl = await getTempObjectUrl(r2Key, 1800);
      if (!audioUrl) throw new Error("R2 서명 URL 발급에 실패했습니다.");

      // Typecast가 합성과 동시에 돌려준 실제 길이로 교체 — LLM이 적은
      // durationHintSec(힌트)은 참고값일 뿐, 최종 영상은 실제 음성 길이를
      // 따른다(스키마의 1.5~8초 상한은 LLM 출력 검증용이라 여기서는 적용하지 않는다).
      finalProps.scenes[i] = {
        ...scene,
        durationHintSec: Math.max(1, tts.audioDurationSec),
        audioUrl,
      };

      await reportProgress(admin, job.id, `tts_scene_${i + 1}_of_${totalScenes}`, 2 + Math.round(((i + 1) / totalScenes) * 58));
    }

    await assertNotCancelled(admin, job.id);
    await reportProgress(admin, job.id, "render_start", 62);

    const compositionId: CompositionId = finalProps.kind === "review" ? "review-short" : "info-short";
    const outputPath = path.join(workDir, "clip_master.mp4");

    await renderStoryboardVideo({
      compositionId,
      props: finalProps,
      outputPath,
      onProgress: (percent) => {
        // renderMedia progress(0~100)를 전체 진행률의 62~95% 구간에 매핑.
        void reportProgress(admin, job.id, "rendering", 62 + Math.round((percent / 100) * 33));
      },
    });

    await assertNotCancelled(admin, job.id);
    await reportProgress(admin, job.id, "uploading", 96);

    const fileBuffer = await fs.readFile(outputPath);
    const fileStat = await fs.stat(outputPath);
    const finalKey = `restart/renders/${storyboard.workspace_id}/${storyboard.id}/clip_master_${Date.now()}.mp4`;

    const r2Config = getR2Config();
    if (!r2Config) {
      throw new Error("R2 자격 증명이 설정되지 않아 최종 렌더 파일을 업로드할 수 없습니다.");
    }
    const finalUpload = await putObjectToR2(finalKey, fileBuffer, "video/mp4");
    if (!finalUpload.ok) {
      throw new Error("최종 렌더 파일 R2 업로드에 실패했습니다.");
    }

    const totalDurationSec = finalProps.scenes.reduce((sum, s) => sum + s.durationHintSec, 0) + (finalProps.aiLabel ? 2 : 0);

    const { error: insertRenderError } = await admin.from("restart_renders").insert({
      workspace_id: storyboard.workspace_id,
      storyboard_id: storyboard.id,
      job_id: job.id,
      variant: "clip_master",
      status: "rendered",
      r2_key: finalKey,
      duration_s: Number(totalDurationSec.toFixed(2)),
      width: 1080,
      height: 1920,
      file_bytes: fileStat.size,
      finished_at: new Date().toISOString(),
    });
    if (insertRenderError) {
      console.error("[runRenderJob] restart_renders insert 실패(렌더 자체는 성공):", insertRenderError.message);
    }

    await admin.from("restart_storyboards").update({ status: "rendered" }).eq("id", storyboard.id);
    await reportProgress(admin, job.id, "done", 100);
  } catch (err) {
    // 실패 시 restart_renders 기록 + 스토리보드 상태 되돌리기는 index.ts의
    // 재시도 로직(markFailed) 이후, "최종 실패(dead)"가 확정된 경우에만
    // 수행한다 — 여기서 바로 처리하면 재시도될 일시적 실패마다 failed 행이
    // 쌓이고 스토리보드가 중간에 draft로 풀려 사용자가 수정해버릴 수 있다.
    throw err;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** index.ts가 markFailed()로 attempts를 소진시킨 뒤(status='dead') 호출한다. */
export async function handleRenderJobDead(
  admin: SupabaseClient,
  job: RestartJobRow,
  errorMessage: string
): Promise<void> {
  if (!job.ref_id) return;

  await admin.from("restart_renders").insert({
    workspace_id: job.workspace_id,
    storyboard_id: job.ref_id,
    job_id: job.id,
    variant: "clip_master",
    status: "failed",
    error: errorMessage,
    finished_at: new Date().toISOString(),
  });

  await admin.from("restart_storyboards").update({ status: "draft" }).eq("id", job.ref_id).eq("status", "rendering");
}
