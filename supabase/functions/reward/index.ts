// ごほうび動画の「見てよいか」を管理する Edge Function。
// - 今日の問題に正解した日だけ、1日1回、REWARD_SECONDS 秒（既定300秒）だけ見られる
// - 開始時刻をサーバーに記録するので、ページを開き直しても時間は延びない
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SECONDS = Number(Deno.env.get("REWARD_SECONDS") ?? "300");
const todayJST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  let body: { action?: string; video?: string; passcode?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  const passcode = Deno.env.get("APP_PASSCODE");
  if (passcode && (body.passcode ?? "").trim().normalize("NFC") !== passcode.trim().normalize("NFC")) {
    return json({ error: "passcode", message: "あいことばがちがいます" }, 401);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const date = todayJST();

  const { count } = await supabase
    .from("attempts")
    .select("id", { count: "exact", head: true })
    .eq("study_date", date)
    .eq("expression_ok", true)
    .eq("answer_ok", true);
  const eligible = (count ?? 0) > 0;

  const readClaim = async () => {
    const { data } = await supabase.from("rewards").select("video, started_at").eq("study_date", date).maybeSingle();
    return data;
  };
  const remainingOf = (startedAt: string) =>
    Math.max(0, Math.ceil(SECONDS - (Date.now() - new Date(startedAt).getTime()) / 1000));

  let claim = await readClaim();

  if (body.action === "start") {
    if (!eligible) return json({ error: "not_eligible", message: "きょうの問題に正解するとみられるよ" }, 403);
    if (!claim) {
      const video = String(body.video ?? "").slice(0, 100);
      if (!video) return json({ error: "bad_request" }, 400);
      // 主キー重複（同時に2回押された場合）は無視して、先に入った行を使う
      await supabase.from("rewards").upsert({ study_date: date, video }, { onConflict: "study_date", ignoreDuplicates: true });
      claim = await readClaim();
    }
  } else if (body.action !== "status") {
    return json({ error: "bad_request" }, 400);
  }

  return json({
    eligible,
    started: !!claim,
    video: claim?.video ?? null,
    remaining: claim ? remainingOf(claim.started_at) : SECONDS,
    seconds: SECONDS,
  });
});
