/**
 * 워커 환경 변수 로딩 + 검증. 필수 값이 비어 있으면 즉시 종료해서
 * "조용히 아무 작업도 못 집어가는" 상태를 방지한다.
 *
 * 로컬 개발: 레포 루트의 .env.local을 그대로 읽는다 — Next.js 앱과 워커가
 * 같은 Supabase/R2/Typecast 키를 쓰므로 한 파일에만 적어두면 된다
 * (worker/.env.local을 따로 만들 필요 없음).
 * Railway 등 실제 배포 환경에서는 이 파일이 이미지에 없으므로 그냥
 * 무시되고, 대시보드에 입력한 환경 변수(process.env)가 그대로 쓰인다.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../.env.local") });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`[config] 필수 환경 변수 ${name}가 설정되지 않았습니다. worker/.env.example 참고.`);
  }
  return value;
}

export const config = {
  supabaseUrl: required("SUPABASE_URL"),
  supabaseServiceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),

  typecastApiKey: required("TYPECAST_API_KEY"),
  typecastVoiceId: required("TYPECAST_VOICE_ID"),
  typecastModel: process.env.TYPECAST_MODEL || "ssfm-v31",
  typecastLanguage: process.env.TYPECAST_LANGUAGE || "kor",

  workerId: process.env.WORKER_ID || `worker-${process.pid}`,
  pollIntervalMs: Number(process.env.POLL_INTERVAL_MS || 4000),

  remotionLicenseKey: process.env.REMOTION_LICENSE_KEY || null,
  /** Docker 이미지에 apt로 설치한 시스템 Chromium 경로. 비워두면 Remotion이 자체 다운로드를 시도한다(이미지 크기 증가). */
  chromiumExecutablePath: process.env.CHROMIUM_EXECUTABLE_PATH || null,
} as const;
