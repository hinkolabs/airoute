/**
 * Cloudflare R2(S3 호환) 클라이언트 — 렌더된 영상 다운로드용 서명 URL 발급.
 * R2는 egress 비용이 없어 "영상은 R2, 이미지는 Supabase Storage" 설계를
 * 따른다(권고안 2절). 자격 증명이 없으면 null을 반환해 호출부가 조용히
 * "다운로드 설정 필요" 상태로 처리하게 한다(이 세션에는 R2 계정이 없다 —
 * docs/RESTART_VIDEO_PIPELINE_GATE_CHECK.md 4절 참고).
 */
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export function getR2Config() {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  const bucket = process.env.CLOUDFLARE_R2_BUCKET;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;

  return { accountId, accessKeyId, secretAccessKey, bucket };
}

export function createR2Client(): S3Client | null {
  const config = getR2Config();
  if (!config) return null;

  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

/** 15분짜리 서명 다운로드 URL. R2 자격 증명이 없으면 null. */
export async function getRenderDownloadUrl(r2Key: string): Promise<string | null> {
  const config = getR2Config();
  const client = createR2Client();
  if (!config || !client) return null;

  const command = new GetObjectCommand({ Bucket: config.bucket, Key: r2Key });
  return getSignedUrl(client, command, { expiresIn: 900 });
}

/**
 * 워커 전용 업로드 헬퍼. 장면별 TTS mp3와 최종 렌더 MP4를 R2에 올린다.
 * (워커는 이 파일을 `../../../src/lib/restart/video/r2.ts` 상대 경로로 직접
 * import해서 쓴다 — worker/README.md "코드 공유 전략" 참고.)
 */
export async function putObjectToR2(
  r2Key: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<{ ok: true } | { ok: false; reason: "NO_CONFIG" }> {
  const config = getR2Config();
  const client = createR2Client();
  if (!config || !client) return { ok: false, reason: "NO_CONFIG" };

  await client.send(
    new PutObjectCommand({ Bucket: config.bucket, Key: r2Key, Body: body, ContentType: contentType })
  );
  return { ok: true };
}

/** 렌더 작업 중 임시로 쓰는 장면별 오디오용 — 다운로드 URL과 동일하게 15분 서명. 렌더가 끝나면 R2 수명주기 규칙(별도 설정)으로 자동 정리하는 것을 권장한다. */
export async function getTempObjectUrl(r2Key: string, expiresInSec = 1800): Promise<string | null> {
  const config = getR2Config();
  const client = createR2Client();
  if (!config || !client) return null;

  const command = new GetObjectCommand({ Bucket: config.bucket, Key: r2Key });
  return getSignedUrl(client, command, { expiresIn: expiresInSec });
}
