# 1日1問 さんすう

小学5年生向けの、1日1問の算数文章題サイトです（小4の復習＋小5の範囲）。
子供がノートに手書きした「式」と「答え」を iPhone のカメラで撮ってアップロードすると、Claude が写真を読み取って式と答えが正しいかを判定します。

## 構成
- `docs/` … サイト本体（HTML/CSS/JS のみ。GitHub Pages で公開）
- `supabase/functions/judge/` … 判定用 Edge Function（Claude API を呼ぶ）
- `supabase/migrations/` … テーブル定義と問題データ
- `data/problems.py` … 問題データの元。編集後 `python3 data/problems.py` で JSON と SQL を再生成

## Supabase のシークレット
- `ANTHROPIC_API_KEY` … Claude API キー（必須）
- `APP_PASSCODE` … サイトで使う合言葉（任意。設定すると判定時に必要）

## 出題の決まり方
`docs/config.js` の `startDate` を起点に、日本時間の日付ごとに5問ずつ順番に出題します（60問なら12日で一周）。

## ごほうび動画
日本時間 20:50 までに5問（ちがう問題）正解した日だけ、1日1回・10分だけ動画を見られます（正解の時刻と視聴の開始時刻はサーバーに記録するので、端末の時計をずらしたり開き直したりしても変わりません）。
- 見られる動画は `docs/config.js` の `rewardVideos` に並べます（YouTubeの動画ID、または再生リストID）
- 問題数・しめきり・時間は `supabase/functions/reward/index.ts` の `GOAL` / `DEADLINE` / `SECONDS` で決まります（表示用に `docs/config.js` の `dailyGoal` / `deadline` も合わせる）
- 判定は Edge Function `supabase/functions/reward/`、記録は `rewards` テーブル
