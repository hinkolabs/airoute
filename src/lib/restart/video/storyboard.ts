/**
 * 블로그 변주(restart_content_variants) → 숏폼 스토리보드 생성.
 * gpt-4o-mini로 구조화 JSON을 받아 zod 스키마로 검증한다 — 이미 완성된
 * 블로그 본문을 "장면 6~10개로 재구성"하는 비교적 단순한 작업이라 비용이
 * 큰 모델(gpt-5.1)을 쓸 필요가 없다(RE:START 글쓰기와 달리 새 사실을
 * 조사하지 않고, 이미 검증된 본문만 재구성한다).
 */
import OpenAI from "openai";
import { parseStoryboardLlmOutput, type StoryboardKind, type StoryboardProps } from "./schema";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface GenerateStoryboardInput {
  title: string;
  body: string;
  mainKeyword: string;
  kind: StoryboardKind;
  userAngle: string;
  templateSeed: number;
  disclosureOverlay: string | null;
}

const SYSTEM_PROMPT = `당신은 네이버/유튜브/인스타그램용 9:16 숏폼(45초) 스토리보드 작가입니다.
이미 완성된 블로그 글 1편을 받아, 영상으로 바로 찍을 수 있는 장면 6~10개로 재구성합니다.

규칙:
- 각 장면의 narration(내레이션)은 1~2문장, 소리 내어 읽었을 때 2~4초 분량(한국어 기준 20~45자)이어야 한다.
- on_screen_text(화면 자막)는 narration의 핵심 단어만 8자 이내로 압축한다. 문장 전체를 넣지 않는다.
- 전체 장면의 narration을 이어 읽으면 자연스러운 스토리가 되어야 한다(기승전결: 훅 → 핵심 정보 → 결론/행동유도).
- search_query는 그 장면에 어울리는 영상 소재 검색어(한국어, 구체적 명사 중심. 추상적 감성어 금지).
- 과장된 수치·효능 단정은 쓰지 않는다(블로그 본문에 없는 내용을 지어내지 않는다).
- cta는 마지막 한 줄 행동 유도 문구(10자 이내, 없으면 빈 문자열).

JSON만 반환:
{
  "scenes": [
    { "narration": "...", "on_screen_text": "...", "search_query": "...", "dur_hint": 3 }
  ],
  "cta": "..."
}`;

export async function generateStoryboard(input: GenerateStoryboardInput): Promise<StoryboardProps> {
  const userAngleLine = input.userAngle.trim()
    ? `\n글쓴이의 실제 경험/의견(한 장면에 자연스럽게 녹일 것): ${input.userAngle.trim()}`
    : "";

  const userPrompt = `제목: ${input.title}\n메인 키워드: ${input.mainKeyword}${userAngleLine}\n\n본문:\n${input.body}`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.7,
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0]?.message?.content ?? "{}";
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }

  return parseStoryboardLlmOutput(parsed, {
    kind: input.kind,
    templateSeed: input.templateSeed,
    disclosureOverlay: input.disclosureOverlay,
  });
}
