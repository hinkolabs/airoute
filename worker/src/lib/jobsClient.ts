/**
 * restart_jobs 큐 클라이언트 — src/lib/restart/jobs.ts(Next.js 쪽)와 동일한
 * RPC 계약(claim_restart_job / settle_restart_job_credits /
 * refund_restart_job_credits)을 쓴다. 별도 Node 프로젝트라 그 파일을 직접
 * import하지 않고(Next.js 서버 전용 코드가 섞여 있음) 타입과 호출부만
 * 자체 복제했다 — supabase/migrations/20261129_restart_jobs.sql이 SSOT.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type RestartJobType = "storyboard" | "tts" | "render";
export type RestartJobStatus = "queued" | "running" | "succeeded" | "failed" | "dead" | "cancel_requested";

export interface RestartJobRow {
  id: string;
  workspace_id: string;
  user_id: string | null;
  type: RestartJobType;
  ref_id: string | null;
  status: RestartJobStatus;
  step: string | null;
  progress: number;
  attempts: number;
  max_attempts: number;
  worker_id: string | null;
  error: string | null;
  credits_feature_key: string | null;
  credits_reserved: number;
  credits_refunded: boolean;
  cost_cents: number | null;
  payload_json: Record<string, unknown>;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

/** 대기 중인 작업 1건을 집어간다. 없으면 null. FOR UPDATE SKIP LOCKED라 여러 워커를 띄워도 안전하다. */
export async function claimNextJob(admin: SupabaseClient, workerId: string): Promise<RestartJobRow | null> {
  const { data, error } = await admin.rpc("claim_restart_job", { p_worker_id: workerId });
  if (error) {
    console.error("[jobsClient] claim_restart_job error:", error.message);
    return null;
  }
  const rows = (data ?? []) as RestartJobRow[];
  return rows[0] ?? null;
}

/** 진행률/단계 갱신 — Realtime을 통해 스튜디오 진행률 바에 바로 반영된다. */
export async function reportProgress(
  admin: SupabaseClient,
  jobId: string,
  step: string,
  progress: number
): Promise<void> {
  const { error } = await admin
    .from("restart_jobs")
    .update({ step, progress: Math.max(0, Math.min(100, Math.round(progress))) })
    .eq("id", jobId);
  if (error) console.error("[jobsClient] reportProgress error:", error.message);
}

/** 작업이 취소 요청(cancel_requested) 상태인지 중간중간 확인 — 길게 걸리는 렌더 루프에서 폴링용. */
export async function isCancelRequested(admin: SupabaseClient, jobId: string): Promise<boolean> {
  const { data, error } = await admin.from("restart_jobs").select("status").eq("id", jobId).maybeSingle();
  if (error || !data) return false;
  return data.status === "cancel_requested";
}

export async function markSucceeded(admin: SupabaseClient, jobId: string): Promise<void> {
  await admin
    .from("restart_jobs")
    .update({ status: "succeeded", step: "done", progress: 100, finished_at: new Date().toISOString() })
    .eq("id", jobId);
  const { error } = await admin.rpc("settle_restart_job_credits", { p_job_id: jobId });
  if (error) console.error("[jobsClient] settle_restart_job_credits error:", error.message);
}

export async function markCancelled(admin: SupabaseClient, jobId: string): Promise<void> {
  await admin
    .from("restart_jobs")
    .update({ status: "dead", error: "사용자 취소", finished_at: new Date().toISOString() })
    .eq("id", jobId);
  const { error } = await admin.rpc("refund_restart_job_credits", { p_job_id: jobId, p_reason: "cancelled" });
  if (error) console.error("[jobsClient] refund_restart_job_credits (cancel) error:", error.message);
}

/**
 * 실패 처리. attempts < max_attempts면 다시 queued로 돌려보내 재시도되게
 * 하고(credits_reserved는 그대로 유지, 아직 최종 실패가 아니므로 환불하지
 * 않는다), max_attempts를 넘기면 dead로 확정하고 크레딧을 환불한다.
 */
export async function markFailed(admin: SupabaseClient, job: RestartJobRow, errorMessage: string): Promise<void> {
  const exhausted = job.attempts >= job.max_attempts;

  if (!exhausted) {
    await admin
      .from("restart_jobs")
      .update({ status: "queued", step: "retry_pending", error: errorMessage, worker_id: null })
      .eq("id", job.id);
    return;
  }

  await admin
    .from("restart_jobs")
    .update({ status: "dead", error: errorMessage, finished_at: new Date().toISOString() })
    .eq("id", job.id);
  const { error } = await admin.rpc("refund_restart_job_credits", { p_job_id: job.id, p_reason: "max_attempts_exceeded" });
  if (error) console.error("[jobsClient] refund_restart_job_credits (dead) error:", error.message);
}
