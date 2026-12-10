(() => {
  const cfg = window.APP_CONFIG;
  const REST = `${cfg.supabaseUrl}/rest/v1`;
  const FN = `${cfg.supabaseUrl}/functions/v1/judge`;
  const headers = { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}` };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  // 日本時間の今日の日付 YYYY-MM-DD
  const todayJST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const dayIndex = (dateStr) => Math.floor((Date.parse(dateStr) - Date.parse(cfg.startDate)) / 86400e3);
  const fmtDate = (d) => { const [y, m, dd] = d.split("-").map(Number); return `${m}月${dd}日`; };

  let problems = [];     // いま出題している問題（active）
  let allProblems = [];  // 古い問題もふくむ（きろくの表示用）
  let current = null; // 表示中の問題
  let imageData = null; // { base64, mediaType }

  async function api(path) {
    const r = await fetch(`${REST}${path}`, { headers });
    if (!r.ok) throw new Error(`load failed ${r.status}`);
    return r.json();
  }

  // ---- きょうの5問としめきり ----
  const GOAL = cfg.dailyGoal || 5;
  const DEADLINE = cfg.deadline || "20:50"; // 日本時間
  const deadlineAt = () => Date.parse(`${todayJST()}T${DEADLINE}:00+09:00`);
  let solvedToday = new Set();  // きょう正解した問題（時刻に関係なく）
  let solvedInTime = new Set(); // しめきりまでに正解した問題

  // きょうの5問：日付ごとに5問ずつ順番に出す
  function todaysSet() {
    const n = problems.length;
    const start = dayIndex(todayJST()) * GOAL;
    const set = [];
    for (let k = 0; k < Math.min(GOAL, n); k++) set.push(problems[(((start + k) % n) + n) % n]);
    return set;
  }
  const isToday = (p) => todaysSet().some((x) => x.id === p.id);
  // まだ正解していない、きょうの問題（ぜんぶ正解ずみなら1問目）
  function todaysProblem() {
    const set = todaysSet();
    return set.find((p) => !solvedToday.has(p.id)) || set[0];
  }

  async function loadSolved() {
    try {
      const rows = await api(`/attempts?select=problem_id,created_at&study_date=eq.${todayJST()}&expression_ok=eq.true&answer_ok=eq.true`);
      solvedToday = new Set(rows.map((r) => r.problem_id));
      solvedInTime = new Set(rows.filter((r) => Date.parse(r.created_at) < deadlineAt()).map((r) => r.problem_id));
    } catch {}
    renderGoal();
  }

  function renderGoal() {
    const done = Math.min(solvedInTime.size, GOAL);
    const left = deadlineAt() - Date.now();
    let msg;
    if (done >= GOAL) msg = `<b>${GOAL}問クリア！</b>ごほうびが見られるよ 🎁`;
    else if (left > 0) {
      const mins = Math.ceil(left / 60000);
      const rest = mins >= 60 ? `のこり ${Math.floor(mins / 60)}時間${mins % 60}分` : `のこり <b class="hurry">${mins}分</b>`;
      msg = `あと <b>${GOAL - done}問</b>・しめきり ${DEADLINE}（${rest}）`;
    } else msg = `${DEADLINE}をすぎたので、きょうのごほうびはなし。れんしゅうはできるよ`;
    $("goal-card").innerHTML = `
      <div class="goal-head">きょうの${GOAL}問 <span>${done} / ${GOAL}</span></div>
      <div class="goal-dots" aria-hidden="true">${Array.from({ length: GOAL }, (_, i) => `<i class="${i < done ? "on" : ""}">${i < done ? "💮" : i + 1}</i>`).join("")}</div>
      <p class="goal-msg">${msg}</p>`;
    $("goal-card").classList.toggle("is-clear", done >= GOAL);
    $("goal-card").classList.toggle("is-closed", done < GOAL && left <= 0);
  }
  setInterval(renderGoal, 30000);

  function gradeBadge(p) {
    return p.grade === 4
      ? `<span class="badge g4">4年のふくしゅう</span>`
      : `<span class="badge">5年</span>`;
  }

  function renderProblem(p, today) {
    current = p;
    const pos = todaysSet().findIndex((x) => x.id === p.id) + 1;
    $("problem-card").innerHTML = `
      <div class="q-head">
        <span class="q-label">${today ? `きょうの もんだい ${pos}問目${solvedToday.has(p.id) ? " 💮" : ""}` : `れんしゅう No.${p.no}`}</span>
      </div>
      <div class="badges">${gradeBadge(p)}<span class="badge unit">${esc(p.unit)}</span></div>
      <p class="question">${esc(p.question)}</p>
      ${today ? "" : `<button class="btn ghost" id="back-today">きょうの問題にもどる</button>`}
    `;
    const back = $("back-today");
    if (back) back.onclick = () => renderProblem(todaysProblem(), true);
    resetAnswer();
  }

  function resetAnswer() {
    imageData = null;
    $("photo").value = "";
    $("preview").hidden = true;
    $("check").disabled = true;
    $("status").textContent = "";
    $("result").hidden = true;
  }

  // 写真を縮小して JPEG の base64 にする（iPhone の大きな写真でも送れるように）
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1600;
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        const dataUrl = c.toDataURL("image/jpeg", 0.85);
        resolve({ dataUrl, base64: dataUrl.split(",")[1], mediaType: "image/jpeg" });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.src = url;
    });
  }

  $("photo").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    $("status").textContent = "写真をじゅんび中…";
    $("result").hidden = true;
    try {
      imageData = await shrink(file);
      $("preview").src = imageData.dataUrl;
      $("preview").hidden = false;
      $("check").disabled = false;
      $("status").textContent = "式と答えがはっきり写っていたら「答え合わせ」をおしてね";
    } catch {
      $("status").textContent = "写真を読みこめませんでした。もう一度とってね";
    }
  });

  const BUSY_MSGS = ["せんせいが見ています…", "式を読んでいます…", "答えをたしかめています…", "もう少しまってね…"];
  let busyTimer = null;
  function setBusy(on) {
    $("busy").hidden = !on;
    clearInterval(busyTimer);
    if (on) {
      let i = 0;
      $("busy-msg").textContent = BUSY_MSGS[0];
      busyTimer = setInterval(() => { i = Math.min(i + 1, BUSY_MSGS.length - 1); $("busy-msg").textContent = BUSY_MSGS[i]; }, 6000);
    }
  }

  const passBox = $("pass-box"), passInput = $("passcode");
  if (!store.get("passcode")) passBox.hidden = false;

  $("check").addEventListener("click", async () => {
    if (!imageData || !current) return;
    let passcode = store.get("passcode") || passInput.value.trim();
    if (!passcode && !passBox.hidden) {
      $("status").textContent = "あいことばを入れてね";
      passInput.focus();
      return;
    }
    $("check").disabled = true;
    $("status").textContent = "";
    setBusy(true);
    try {
      const r = await send(passcode);
      if (r.status === 401) {
        store.del("passcode");
        passBox.hidden = false;
        passInput.value = "";
        passInput.focus();
        throw { message: "あいことばを入れてね（ちがっているかも）" };
      }
      if (passcode) store.set("passcode", passcode);
      const data = await r.json();
      if (!r.ok) throw { message: data.message || "エラーが起きました" };
      passBox.hidden = true;
      showResult(data);
      $("status").textContent = "";
    } catch (err) {
      $("status").textContent = err.name === "AbortError"
        ? "時間がかかりすぎました。もう一度ためしてね"
        : err.message && !/fetch|load failed/i.test(err.message) ? err.message : "つながりませんでした。もう一度ためしてね";
    } finally {
      setBusy(false);
      $("check").disabled = !imageData;
    }
  });

  function send(passcode) {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 90000);
    return fetch(FN, {
      method: "POST",
      signal: ctrl.signal,
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        problem_id: current.id,
        image_base64: imageData.base64,
        media_type: imageData.mediaType,
        study_date: todayJST(),
        passcode,
      }),
    });
  }

  // ---- ごほうび動画 ----
  const REWARD_FN = `${cfg.supabaseUrl}/functions/v1/reward`;
  let rewardTimer = null;

  async function rewardCall(action, video) {
    const r = await fetch(REWARD_FN, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ action, video, passcode: store.get("passcode") || "" }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.message || "つながりませんでした");
    return data;
  }

  const videoKey = (v) => (v.playlist ? `pl:${v.playlist}` : `v:${v.video}`);
  const videoSrc = (key) => {
    const base = "https://www.youtube-nocookie.com/embed/";
    const opts = "rel=0&modestbranding=1&playsinline=1&autoplay=1";
    return key.startsWith("pl:")
      ? `${base}videoseries?list=${encodeURIComponent(key.slice(3))}&${opts}`
      : `${base}${encodeURIComponent(key.slice(2))}?${opts}`;
  };

  function endReward(msg) {
    clearInterval(rewardTimer);
    $("reward-frame").src = "about:blank"; // 再生をとめて動画を消す
    $("reward-player").hidden = true;
    $("reward-choices").innerHTML = "";
    $("reward-note").textContent = msg;
  }

  function playReward(key, remaining) {
    $("reward-choices").innerHTML = "";
    $("reward-note").textContent = "ゆっくり楽しんでね。時間になると自動で終わるよ。";
    $("reward-player").hidden = false;
    $("reward-frame").src = videoSrc(key);
    const endAt = Date.now() + remaining * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      $("reward-time").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (left <= 0) endReward(`ごほうびの時間はおしまい。また明日、${GOAL}問がんばろう！`);
    };
    clearInterval(rewardTimer);
    tick();
    rewardTimer = setInterval(tick, 500);
  }

  async function refreshReward() {
    const card = $("reward-card");
    const list = cfg.rewardVideos || [];
    if (!list.length || !store.get("passcode") && !$("pass-box").hidden) { card.hidden = true; return; }
    try {
      const st = await rewardCall("status");
      if (!st.eligible) { card.hidden = true; return; }
      card.hidden = false;
      if (st.started) {
        if (st.remaining > 0 && st.video) playReward(st.video, st.remaining);
        else endReward("きょうのごほうびは見おわったよ。また明日！");
        return;
      }
      $("reward-note").textContent = `${st.goal || GOAL}問クリアのごほうび！見たい動画を1つえらんでね（${Math.round(st.seconds / 60)}分だけ・1日1回）`;
      $("reward-choices").innerHTML = list.map((v, i) => `
        <button class="choice" data-i="${i}">
          ${v.video ? `<img src="https://i.ytimg.com/vi/${encodeURIComponent(v.video)}/mqdefault.jpg" alt="">` : `<span class="icon">▶</span>`}
          <span>${esc(v.title)}</span>
        </button>`).join("");
      $("reward-choices").querySelectorAll(".choice").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          try {
            const s2 = await rewardCall("start", videoKey(list[Number(b.dataset.i)]));
            if (s2.remaining > 0 && s2.video) playReward(s2.video, s2.remaining);
            else endReward("きょうのごほうびは見おわったよ。また明日！");
          } catch (e) { $("reward-note").textContent = e.message; b.disabled = false; }
        };
      });
    } catch { card.hidden = true; }
  }

  async function showResult(d) {
    const box = $("result");
    box.hidden = false;
    box.classList.remove("is-ok", "is-retry", "is-unread");
    if (!d.readable) {
      box.classList.add("is-unread");
      box.innerHTML = `<p class="big">📷</p><h2>うまく読めなかったよ</h2><div class="feedback">${esc(d.feedback)}</div>`;
      box.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const all = d.expression_ok && d.answer_ok;
    const mark = (ok) => (ok ? `<span class="ok">○ せいかい</span>` : `<span class="ng">△ もう一度</span>`);
    // まちがえたときは「どの部分を見直すか」だけを伝える（正しい式や答えは見せない）
    const CHECK = {
      expression: "式：問題の意味に合っているかな？",
      calculation: "計算：式はいいね。計算のとちゅうを見直そう",
      answer_form: "答えの書き方：単位やあまりなどを見直そう",
    };
    const where = !all ? CHECK[d.mistake_type] || CHECK.calculation : "";
    box.classList.add(all ? "is-ok" : "is-retry");
    const confetti = all
      ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>`
      : "";
    box.innerHTML = `
      ${confetti}
      <p class="big stamp">${all ? "💮" : "🤔"}</p>
      <h2>${all ? "よくできました！" : "おしい！自分で見なおしてみよう"}</h2>
      <div class="row"><span>読みとった式</span><span>${esc(d.expression_read)}</span></div>
      <div class="row"><span>式</span>${mark(d.expression_ok)}</div>
      <div class="row"><span>読みとった答え</span><span>${esc(d.answer_read)}</span></div>
      <div class="row"><span>答え</span>${mark(d.answer_ok)}</div>
      ${where ? `<div class="check-point">👀 見なおすところ<br><b>${esc(where)}</b></div>` : ""}
      <div class="feedback">${esc(d.feedback)}</div>
      ${all ? "" : `<button class="btn ghost" id="retry">もう一度書いて、撮りなおす</button>`}
      <div id="next-slot"></div>
    `;
    const retry = $("retry");
    if (retry) retry.onclick = () => { resetAnswer(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    box.scrollIntoView({ behavior: "smooth" });
    if (!all) return;
    const solvedId = current.id;
    await loadSolved();
    const next = todaysSet().find((p) => !solvedToday.has(p.id));
    if (next && $("next-slot") && current.id === solvedId) {
      $("next-slot").innerHTML = `<button class="btn primary" id="next">つぎの問題へ ▶</button>`;
      $("next").onclick = () => { renderProblem(next, true); window.scrollTo({ top: 0, behavior: "smooth" }); };
    }
    refreshReward();
  }

  // もんだい一覧
  async function renderList() {
    let done = new Set();
    try {
      const rows = await api("/attempts?select=problem_id&expression_ok=eq.true&answer_ok=eq.true");
      done = new Set(rows.map((r) => r.problem_id));
    } catch {}
    $("problem-list").innerHTML = problems.map((p) => `
      <button class="card item${isToday(p) ? " is-today" : ""}${done.has(p.id) ? " is-done" : ""}" data-id="${p.id}">
        ${done.has(p.id) ? `<span class="done-mark">💮</span>` : ""}
        <div class="meta">No.${p.no} ${p.grade === 4 ? "4年ふくしゅう" : "5年"}・${esc(p.unit)}${isToday(p) ? "・きょうの問題" : ""}</div>
        <div class="q">${esc(p.question)}</div>
      </button>`).join("");
    $("problem-list").querySelectorAll(".item").forEach((el) => {
      el.onclick = () => {
        const p = problems.find((x) => x.id === Number(el.dataset.id));
        show("today");
        renderProblem(p, isToday(p));
        window.scrollTo({ top: 0 });
      };
    });
  }

  // きろく
  async function renderHistory() {
    $("history-list").innerHTML = `<p class="loading">よみこみ中…</p>`;
    $("stats").innerHTML = "";
    let rows = [];
    try {
      rows = await api("/attempts?select=*&order=created_at.desc&limit=200");
    } catch {
      $("history-list").innerHTML = `<div class="card">きろくを読みこめませんでした</div>`;
      return;
    }
    const byId = Object.fromEntries(allProblems.map((p) => [p.id, p]));
    const days = new Set(rows.map((r) => r.study_date));
    const perfect = rows.filter((r) => r.expression_ok && r.answer_ok);
    const exprOk = rows.filter((r) => r.expression_ok).length;
    $("stats").innerHTML = `
      <div class="stat-row">
        <div class="s-days"><span class="si" aria-hidden="true">📅</span><b>${days.size}</b>日 とりくんだ</div>
        <div class="s-clear"><span class="si" aria-hidden="true">💮</span><b>${new Set(perfect.map((r) => r.problem_id)).size}</b>問 クリア</div>
        <div class="s-rate"><span class="si" aria-hidden="true">🎯</span><b>${rows.length ? Math.round((exprOk / rows.length) * 100) : 0}</b>% 式が正しい</div>
      </div>`;
    if (!rows.length) {
      $("history-list").innerHTML = `<div class="card"><p class="note">まだきろくがありません。きょうの問題にチャレンジしよう！</p></div>`;
      return;
    }
    $("history-list").innerHTML = rows.map((r) => {
      const p = byId[r.problem_id];
      const all = r.expression_ok && r.answer_ok;
      return `<div class="card log ${all ? "is-ok" : "is-retry"}">
        <div class="meta note">${fmtDate(r.study_date)}・${p && p.no ? `No.${p.no} ` : ""}${p ? esc(p.unit) : ""}</div>
        <div>${all ? "💮 せいかい" : `式 ${r.expression_ok ? "○" : "△"}／答え ${r.answer_ok ? "○" : "△"}`}</div>
        <div class="note">式：${esc(r.expression_read)}　答え：${esc(r.answer_read)}</div>
      </div>`;
    }).join("");
  }

  function show(view) {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
    document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== `view-${view}`));
    if (view === "list") renderList();
    if (view === "history") renderHistory();
  }
  document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => show(t.dataset.view)));

  async function init() {
    $("today-label").textContent = `${fmtDate(todayJST())}（日本時間）`;
    try {
      allProblems = await api("/problems?select=*&order=seq.asc");
      problems = allProblems.filter((p) => p.active);
      problems.forEach((p, i) => (p.no = i + 1));
      if (!problems.length) throw new Error("empty");
      await loadSolved();
      renderProblem(todaysProblem(), true);
      refreshReward();
    } catch {
      $("problem-card").innerHTML = `<p>問題を読みこめませんでした。通信をたしかめて、ページを読みこみなおしてね。</p>`;
    }
  }
  init();
})();
