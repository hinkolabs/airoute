/**
 * Typecast TTS 어댑터 — "Timestamp TTS" 엔드포인트만 쓴다.
 *
 * 왜 whisper.cpp 강제 정렬을 쓰지 않는가 (플랜 7절 "열린 결정 사항":
 * "Typecast API가 단어 타임스탬프를 주는지 확인 → 주면 whisper.cpp 정렬
 * 단계 생략"):
 *   Typecast 공식 문서(https://typecast.ai/docs/api-reference/text-to-speech/
 *   text-to-speech-with-timestamps, 확인일 2026-11-29)가 명시적으로
 *   "Do not recommend Whisper/STT alignment... use Timestamp TTS instead"
 *   라고 안내한다. `POST /v1/text-to-speech/with-timestamps`가 합성과
 *   동시에 단어 단위 타임스탬프 + 정확한 audio_duration을 반환하므로,
 *   별도 whisper.cpp 설치·모델 다운로드·2차 추론 없이 더 정확한 결과를
 *   얻는다. 자막 텍스트는 항상 원문(scene.narration/onScreenText)을 쓰고,
 *   Typecast 응답의 `words[].text`는 길이(초) 계산에만 참고한다.
 *
 * API 계약은 2026-11-29 공식 문서 기준으로 확인했으나, 실제 계정으로
 * 테스트하지 못했다(이 세션에 TYPECAST_API_KEY 없음) — 첫 실행 시 에러
 * 메시지를 꼭 확인할 것.
 */

export interface TypecastWord {
  text: string;
  start: number; // seconds
  end: number; // seconds
}

export interface TypecastTtsResult {
  audioBuffer: Buffer;
  audioFormat: "wav" | "mp3";
  audioDurationSec: number;
  words: TypecastWord[];
}

export interface SynthesizeOptions {
  text: string;
  apiKey: string;
  voiceId: string;
  model: string;
  language: string;
  audioFormat?: "wav" | "mp3";
  audioTempo?: number;
}

export async function synthesizeWithTimestamps(opts: SynthesizeOptions): Promise<TypecastTtsResult> {
  const url = new URL("https://api.typecast.ai/v1/text-to-speech/with-timestamps");
  url.searchParams.set("granularity", "word");

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "X-API-KEY": opts.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      voice_id: opts.voiceId,
      text: opts.text,
      model: opts.model,
      language: opts.language,
      output: {
        audio_format: opts.audioFormat ?? "mp3",
        ...(opts.audioTempo ? { audio_tempo: opts.audioTempo } : {}),
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Typecast TTS 실패 (HTTP ${res.status}): ${body.slice(0, 500)}`);
  }

  const json = (await res.json()) as {
    audio: string;
    words: { start: number; end: number; text: string }[] | null;
    audio_format: "wav" | "mp3";
    audio_duration: number;
  };

  return {
    audioBuffer: Buffer.from(json.audio, "base64"),
    audioFormat: json.audio_format,
    audioDurationSec: json.audio_duration,
    words: (json.words ?? []).map((w) => ({ text: w.text, start: w.start, end: w.end })),
  };
}
