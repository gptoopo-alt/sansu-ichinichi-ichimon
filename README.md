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
`docs/config.js` の `startDate` を1問目として、日本時間の日付ごとに順番に出題します（60問で一周）。
