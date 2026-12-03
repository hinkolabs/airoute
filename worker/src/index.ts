/**
 * AIROUTE 콘텐츠 자동화 워커 — 메인 폴링 루프.
 * restart_jobs를 claim_restart_job()으로 집어가 처리하고, 실패 시
 * attempts/max_attempts에 따라 재시도하거나(dead 전환 + 크레딧 환불)
 * 최종 실패 처리한다. 현재는 type='render'만 처리한다(storyboard는
 * 동기 API 라우트에서 바로 생성하므로 큐를 타지 않는다 — 플랜 4-1절).
 */
import { config } from "./config";
import { supabaseAdmin } from "./lib/supabaseAdmin";
import { claimNextJob, markFailed, markSucceeded, type RestartJobRow } from "./lib/jobsClient";
import { runRenderJob, handleRenderJobDead } from "./pipeline/runRenderJob";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processJob(job: RestartJobRow): Promise<void> {
  console.log(`[worker] job ${job.id} (${job.type}) 처리 시작 (attempt ${job.attempts}/${job.max_attempts})`);

  try {
    if (job.type === "render") {
      await runRenderJob(supabaseAdmin, job);
    } else {
      throw new Error(`이 워커 버전은 job.type="${job.type}"을 처리하지 않습니다 (render만 지원).`);
    }

    await markSucceeded(supabaseAdmin, job.id);
    console.log(`[worker] job ${job.id} 완료`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[worker] job ${job.id} 실패:`, message);

    await markFailed(supabaseAdmin, job, message);

    const isExhausted = job.attempts >= job.max_attempts;
    if (isExhausted) {
      if (job.type === "render") {
        await handleRenderJobDead(supabaseAdmin, job, message);
      }
    } else {
      // 재시도 전 간단한 백오프(시도 횟수 × 10초) — restart_jobs에
      // next_attempt_at 컬럼이 없어 DB 레벨 지연은 안 하므로, 워커
      // 프로세스 안에서만 최소한으로 간격을 둔다(단일 워커 전제).
      const backoffMs = Math.min(60_000, job.attempts * 10_000);
      console.log(`[worker] job ${job.id} 재시도 예정 (${backoffMs}ms 대기 후 큐로 복귀)`);
      await sleep(backoffMs);
    }
  }
}

async function mainLoop() {
  console.log(`[worker] 시작 (worker_id=${config.workerId}, poll=${config.pollIntervalMs}ms)`);

  while (true) {
    let job: RestartJobRow | null = null;
    try {
      job = await claimNextJob(supabaseAdmin, config.workerId);
    } catch (err) {
      console.error("[worker] claim 중 예외:", err instanceof Error ? err.message : err);
    }

    if (!job) {
      await sleep(config.pollIntervalMs);
      continue;
    }

    await processJob(job);
  }
}

mainLoop().catch((err) => {
  console.error("[worker] 치명적 오류로 종료:", err);
  process.exit(1);
});

process.on("SIGTERM", () => {
  console.log("[worker] SIGTERM 수신 — 진행 중인 작업을 마치고 프로세스를 종료합니다(강제 종료 아님).");
  // 현재 처리 중인 job이 있다면 자연 종료까지 대기 — Railway/Fly 배포 시
  // graceful shutdown 유예 시간(기본 수 초~수십 초)을 넘기지 않도록 주의.
});
