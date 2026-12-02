// 公開してよい設定だけを置く（anon キーは公開前提のキー。読み取りは RLS で制限している）
window.APP_CONFIG = {
  supabaseUrl: "https://gvtsxplxzutrgxffzcus.supabase.co",
  supabaseAnonKey:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd2dHN4cGx4enV0cmd4ZmZ6Y3VzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMTg2OTAsImV4cCI6MjExMTc5NDY5MH0.uppBKhoKlM1XzzS0HEM1QQ2_-xanMyvURhbicFyMi0Y",
  // 出題の起点日（この日が1問目）
  startDate: "2026-12-02",
};
