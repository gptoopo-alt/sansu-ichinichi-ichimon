// 手書きの式と答えの写真を Claude で読み取り、問題に合っているかを判定する Edge Function。
// 必要なシークレット: ANTHROPIC_API_KEY（必須）、APP_PASSCODE（任意。設定するとサイト側で合言葉が必要になる）
import Anthropic from "npm:@anthropic-ai/sdk@1.9.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `あなたは日本の小学校の算数の先生です。小学5年生の子供が、文章題の「式」と「答え」をノートに手書きし、写真に撮って送ってきます。
写真には問題と関係のない文字や図が写っていることもあります。その場合は、今回の問題に対する式と答えだけを探して読み取ってください。
写真から式と答えを読み取り、次の基準で判定してください。

- expression_ok: 式が問題の場面を正しく表していれば true。模範の式と同じ形である必要はありません。
  意味として同じ式（かける順番がちがう、2つの式に分けて書いた、（ ）の使い方がちがうが計算の意味は同じ、□を使った式から求めた、など）は正しいとみなします。
  倍数・約数の問題では、倍数や約数を書き並べて求めたものも正しい式とみなします。
  式が書かれていない、または問題の場面に合わない計算（たすべきところでかけている等）は false。
- answer_ok: 最終的な答えの数が正しければ true。仮分数と帯分数、0.75 と 75% など同じ大きさの表し方のちがいは正解とします。
  単位を書き忘れているだけなら answer_ok は true のままにして、コメントで単位を書くように伝えてください。
  あまりのある問題では、あまりも合っている必要があります。
- 文字が読めない、写真がぼやけている、算数の答えが写っていない場合は readable を false にし、撮り直しをやさしくお願いしてください。
- mistake_type: 次のどれか1つを選んでください。
  ok（式も答えも正しい）／expression（式が問題の意味に合っていない、または式が書かれていない）／calculation（式は合っているが、計算がまちがっている）／answer_form（式も計算も合っているが、単位・あまり・答え方の書き方がちがう）／unreadable（読み取れない）。
- feedback: 子供に向けた、やさしい短いコメントを1〜2文で書いてください。全部正しければ、しっかりほめてください。
  まちがいがあるときは、「どの部分を見直すとよいか」だけを短く伝えてください（例：「式を立てるところをもう一度考えてみよう」「式はいいね。計算のとちゅうを見直してみよう」「単位を見直してみよう」）。
  正しい式、正しい答え、答えに近づく数、解き方の手順は書かないでください。子供が自分でまちがいに気づけることが目的です。
  漢字は小学4年生までに習うものを使い、むずかしい言葉はさけてください。`;

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "expression_read", "answer_read", "expression_ok", "answer_ok", "mistake_type", "feedback"],
  properties: {
    readable: { type: "boolean", description: "式と答えが読み取れたか" },
    expression_read: { type: "string", description: "写真から読み取った式（そのまま書き写す）" },
    answer_read: { type: "string", description: "写真から読み取った答え（単位も含めて）" },
    expression_ok: { type: "boolean" },
    answer_ok: { type: "boolean" },
    mistake_type: { type: "string", enum: ["ok", "expression", "calculation", "answer_form", "unreadable"] },
    feedback: { type: "string", description: "子供へのコメント" },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const passcode = Deno.env.get("APP_PASSCODE");
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  console.log(`secrets: api_key=${apiKey ? "set" : "missing"} passcode=${passcode ? "set" : "missing"}`);

  if (!apiKey) return json({ error: "config", message: "判定の準備がまだできていません（APIキー未設定）" }, 503);

  let body: { problem_id?: number; image_base64?: string; media_type?: string; study_date?: string; passcode?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  // 合言葉は日本語でも通るよう、HTTPヘッダーではなく本文で受け取り、正規化して比較する
  if (passcode && (body.passcode ?? "").trim().normalize("NFC") !== passcode.trim().normalize("NFC")) {
    return json({ error: "passcode", message: "あいことばがちがいます" }, 401);
  }
  const { problem_id, image_base64, study_date } = body;
  const media_type = body.media_type ?? "image/jpeg";
  if (!problem_id || !image_base64 || !/^image\/(jpeg|png|webp|gif)$/.test(media_type)) {
    return json({ error: "bad_request", message: "写真と問題番号が必要です" }, 400);
  }
  if (image_base64.length > 7_000_000) return json({ error: "too_large", message: "写真が大きすぎます" }, 413);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: problem, error: pErr } = await supabase.from("problems").select("*").eq("id", problem_id).single();
  if (pErr || !problem) return json({ error: "not_found", message: "問題が見つかりません" }, 404);

  const problemText = `【問題】${problem.question}
【模範の式（参考）】${problem.expected_expression}
【正しい答え】${problem.answer}${problem.answer_unit ? `（単位：${problem.answer_unit}）` : ""}
【解説（参考）】${problem.explanation}`;

  const client = new Anthropic({ apiKey });
  let result: Record<string, unknown>;
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type, data: image_base64 } },
            { type: "text", text: `${problemText}\n\nこの写真の式と答えを判定してください。` },
          ],
        },
      ],
      // deno-lint-ignore no-explicit-any
    } as any);
    if (response.stop_reason === "refusal") {
      return json({ error: "refused", message: "うまく判定できませんでした。もう一度撮ってみてね" }, 422);
    }
    // deno-lint-ignore no-explicit-any
    const text = (response.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("");
    result = JSON.parse(text);
    // 式と答えの判定から、見直す場所の種類をそろえる（モデルの返事とずれたときの保険）
    if (!result.readable) result.mistake_type = "unreadable";
    else if (result.expression_ok && result.answer_ok) result.mistake_type = "ok";
    else if (!result.expression_ok) result.mistake_type = "expression";
    else if (result.mistake_type !== "answer_form") result.mistake_type = "calculation";
  } catch (e) {
    console.error("claude error", e);
    return json({ error: "ai_error", message: "判定でエラーが起きました。少し待ってからもう一度ためしてね" }, 502);
  }

  // 写真を保存（失敗しても判定結果は返す）
  const date = /^\d{4}-\d{2}-\d{2}$/.test(study_date ?? "") ? study_date! : new Date().toISOString().slice(0, 10);
  const ext = media_type.split("/")[1].replace("jpeg", "jpg");
  const path = `${date}/${problem_id}-${crypto.randomUUID()}.${ext}`;
  const bytes = Uint8Array.from(atob(image_base64), (c) => c.charCodeAt(0));
  const { error: upErr } = await supabase.storage.from("answers").upload(path, bytes, { contentType: media_type });
  if (upErr) console.error("upload error", upErr);

  if (result.readable) {
    const { error: insErr } = await supabase.from("attempts").insert({
      problem_id,
      study_date: date,
      image_path: upErr ? null : path,
      expression_read: result.expression_read,
      answer_read: result.answer_read,
      expression_ok: result.expression_ok,
      answer_ok: result.answer_ok,
      feedback: result.feedback,
    });
    if (insErr) console.error("insert error", insErr);
  }

  return json({
    ...result,
    correct_answer: result.expression_ok && result.answer_ok ? `${problem.answer}${problem.answer_unit ?? ""}` : null,
    explanation: result.expression_ok && result.answer_ok ? problem.explanation : null,
  });
});
