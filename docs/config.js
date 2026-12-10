// 公開してよい設定だけを置く（anon キーは公開前提のキー。読み取りは RLS で制限している）
window.APP_CONFIG = {
  supabaseUrl: "https://gvtsxplxzutrgxffzcus.supabase.co",
  supabaseAnonKey:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd2dHN4cGx4enV0cmd4ZmZ6Y3VzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMTg2OTAsImV4cCI6MjExMTc5NDY5MH0.uppBKhoKlM1XzzS0HEM1QQ2_-xanMyvURhbicFyMi0Y",
  // 出題の起点日（この日が1問目）
  startDate: "2026-12-02",

  // きょうの問題数と、ごほうびのしめきり（日本時間）。表示用。実際の判定は Supabase の reward 関数（GOAL / DEADLINE）。
  dailyGoal: 5,
  deadline: "20:50",

  // ごほうび動画（しめきりまでに5問正解した日に、1日1回・10分だけ見られる）。見られる動画はここに並べて差し替える。
  //   動画      : { title: "名前", video: "YouTubeの動画ID" }      例) https://youtu.be/aqz-KE-bpKQ の aqz-KE-bpKQ
  //   再生リスト: { title: "名前", playlist: "再生リストID" }       例) ...?list=PLxxxx の PLxxxx
  // チャンネルの「アップロード動画」リスト（チャンネルID UCxxxx の UC を UU にしたID）を使うと、新しい動画が先頭に来ます。
  // 時間は Supabase 側の reward 関数の SECONDS（600秒＝10分）で決まります。
  rewardVideos: [
    // パラ高（私立パラの丸高校 @parako）の再生数が多い動画
    { title: "パラ高：しれっとすげぇこと言ってるギャル", video: "kaWbzrajWwU" },
    { title: "パラ高：クラス全員犯人だった", video: "KnBhQ-oh2Mw" },
    { title: "パラ高：バ先でも無双するギャル", video: "PMsDRAeQwlM" },
    { title: "パラ高：反抗期全然こないギャル", video: "pbPUZ7X5moo" },
  ],
};
