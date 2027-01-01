(function () {
  "use strict";
  const M = window.MON;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = (n) => `${Number(n).toLocaleString("ko-KR")}원`;
  const man = (n) => (n % 10000 === 0 ? `${(n / 10000).toLocaleString("ko-KR")}만 원` : won(n));
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const md = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${DOW[d.getUTCDay()]})`; };
  const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* noop */ } } };

  async function api(body) {
    try {
      const r = await fetch(M.FN, { method: "POST", headers: { "content-type": "application/json", apikey: M.KEY, Authorization: `Bearer ${M.KEY}` }, body: JSON.stringify(body) });
      return await r.json();
    } catch { return { ok: false, reason: "네트워크 오류예요. 잠시 후 다시 시도해 주세요." }; }
  }

  // ── ·461 퍼널 기록(누구나 넣기만 · 표 mu_online_events) — 방문 · 신청창 · 단계 · 신청 완료 · 상담·알림 신청 ──
  //   src = 처음 들어온 경로(?src= · utm_source · 다른 사이트에서 왔으면 그 주소 · 없으면 direct)를 30일 기억 → 신청서 source에도 실린다
  const VID = (() => { let v = store.get("mon_vid"); if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 36); store.set("mon_vid", v); } return v; })();
  const SRC = (() => {
    const q = new URLSearchParams(location.search);
    const fromUrl = (q.get("src") || q.get("utm_source") || "").slice(0, 60);
    const prev = store.get("mon_src");
    if (fromUrl) { store.set("mon_src", { s: fromUrl, at: Date.now() }); return fromUrl; }
    if (prev && Date.now() - prev.at < 30 * 864e5) return prev.s;
    let r = ""; try { r = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; } catch { r = ""; }
    const s0 = r && r !== location.hostname ? `ref:${r}`.slice(0, 60) : "direct";
    store.set("mon_src", { s: s0, at: Date.now() });
    return s0;
  })();
  const once = new Set();
  function track(ev, meta, uniq) {
    if (uniq && once.has(ev)) return; once.add(ev);
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]track=1/.test(location.search)) return; // 로컬 점검은 기록하지 않음(track=1이면 기록)
    try {
      const base = M.FN.replace(/\/functions\/v1\/.*$/, "");
      let ref = ""; try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch { ref = ""; }
      fetch(`${base}/rest/v1/mu_online_events`, { method: "POST", keepalive: true, headers: { "content-type": "application/json", apikey: M.KEY, Authorization: `Bearer ${M.KEY}`, Prefer: "return=minimal" },
        body: JSON.stringify({ visitor: VID, ev: String(ev).slice(0, 40), src: SRC, ref: ref.slice(0, 120), path: (location.pathname + location.hash).slice(0, 120), meta: meta || null, mobile: /Mobi|Android|iPhone/i.test(navigator.userAgent || "") }) }).catch(() => {});
    } catch { /* noop */ }
  }

  let CAT = null; // catalog
  const PRICE_FALLBACK = { vs: { single: 120000, course: 100000, year: 80000, per: 8, yearSessions: 24 }, es: { single: 150000, course: 130000, year: 110000, per: 12, yearSessions: 24 } };
  const price = () => (CAT && CAT.price) || PRICE_FALLBACK;
  const VAT = 0.1; // 모든 가격은 부가세 별도 — 결제 금액 = 공급가 + 부가세 10%
  const withVat = (n) => n + Math.round(n * VAT);
  // ·462 얼리버드 — 과정권 · 12/31까지 신청 · 전체 수업료에서 10% 추가할인(다른 할인과 겹침) — 서버 catalog.earlybird가 기준
  const EB = () => { const e = (CAT && CAT.earlybird) || { until: "2026-12-31", rate: 0.1, plans: ["course"] }; return { ...e, active: ((CAT && CAT.today) || kstToday()) <= e.until }; };
  const ebOn = (plan) => { const e = EB(); return e.active && (e.plans || []).includes(plan); };
  // ·509 첫 강의 무료 — 과정권은 첫 회를 뺀 남은 회차만 결제(서버 priceOf trial과 같게 · 연간권은 판매 중단이지만 과정마다 첫 회를 뺌)
  const freeOf = (school, plan) => (plan === "course" ? 1 : plan === "year" ? M.ORDER.filter((k) => M.COURSES[k].school === school).length : 0);
  function priceOf(school, plan, christian, discount) {
    const p = price()[school];
    const free = freeOf(school, plan);
    const sessions = (plan === "single" ? 1 : plan === "course" ? p.per : p.yearSessions) - free;
    let unit = plan === "single" ? p.single : plan === "course" ? p.course : p.year;
    if (!christian) unit *= 2;
    if (discount === "returning") unit = Math.round(unit * 0.8);
    const full = unit * sessions, earlybird = ebOn(plan) ? Math.round(full * EB().rate) : 0;
    const supply = full - earlybird, vat = Math.round(supply * VAT);
    return { sessions, free, unit, full, earlybird, supply, vat, amount: supply + vat, rebate: discount === "referral" ? Math.round(unit * Math.min(2, sessions) * 0.1) : 0 };
  }
  const cohortsOf = (course) => (CAT ? CAT.cohorts.filter((c) => c.course === course) : []).sort((a, b) => a.start.localeCompare(b.start));
  // ·449·450 토스 심사: 연간권 판매 중단 · 과정마다 가장 가까운 기수 하나만 · 마지막 수업일이 오늘부터 6개월 안인 기수만(결제일~종강 6개월 이내 · 1년은 상·하반기 두 번 결제)
  const MAX_MONTHS = 6;
  const nearestCohort = (course) => cohortsOf(course).filter((c) => c.open_for_apply)[0];
  const applyFrom = (c) => { const d = new Date(`${c.end}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - MAX_MONTHS); return d.toISOString().slice(0, 10); };
  const capDay = () => { const d = new Date(`${(CAT && CAT.today) || kstToday()}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + MAX_MONTHS); return d.toISOString().slice(0, 10); };
  const openCohorts = (course) => cohortsOf(course).filter((c) => c.open_for_apply).slice(0, 1).filter((c) => c.end <= capDay());
  const futureDates = (c) => c.sessions.filter((d, i) => i > 0 && d > kstToday() && d <= capDay()); // ·509 첫 수업은 무료 신청으로만(1회권 날짜에서 뺌)

  // ── 탭 ──
  $$("[data-tabs]").forEach((tabs) => {
    const key = tabs.dataset.tabs;
    tabs.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $$("button", tabs).forEach((x) => x.classList.toggle("on", x === b));
      $$(`[data-pane="${key}"]`).forEach((p) => { p.hidden = p.dataset.k !== b.dataset.t; });
      if (key === "rv") renderReviews(b.dataset.t);
      if (key === "tu") renderPrice(b.dataset.t);
    });
  });

  // ── 입학 D-day ──
  function renderIntake() {
    const today = kstToday();
    const box = $("#intakeList");
    box.innerHTML = M.ORDER.map((k) => {
      const C = M.COURSES[k];
      const list = openCohorts(k);
      const c = list[0];
      const w = !c && nearestCohort(k);
      if (w) return `<div class="ik ${C.school}"><span class="bd">곧 모집</span><span class="day">${C.day}요일 · ${esc(C.name)}</span><span class="nm">${esc(w.name)}</span><span class="dd">${md(applyFrom(w))}</span><span class="dt">이날부터 신청 · ${md(w.start)} 개강</span><span class="dt dp">제공기간 ${md(w.start)}~${md(w.end)}</span></div>`;
      if (!c) return `<div class="ik ${C.school}"><span class="day">${C.day}요일 · ${esc(C.name)}</span><span class="nm">다음 기수 준비 중</span></div>`;
      const d = daysBetween(today, c.start);
      const nx = list[1];
      const max = c.max_size || 20, n = c.applied || 0, minS = c.min_size || 5;
      const seat = c.full ? `<span class="seat">정원 ${max}명이 다 찼어요</span>`
        : `<span class="seat"><span>신청 ${n}/${max}명</span><span class="bar"><i style="width:${Math.min(100, Math.round((n / max) * 100))}%"></i></span><span>${c.confirmed ? "개강 확정" : n >= minS ? "개강 인원 모임" : `${minS - n}명 더 모이면 개강`}</span></span>`;
      return `<div class="ik ${C.school} ${c.full ? "full" : ""}" ${c.full ? "" : `data-cohort="${esc(c.id)}"`}>
        <span class="bd ${c.full ? "full" : c.confirmed ? "ok" : ""}">${c.full ? "마감" : c.confirmed ? "개강 확정" : `남은 자리 ${c.seats_left != null ? c.seats_left : max - n}`}</span>
        <span class="day">${C.day}요일 · ${esc(C.name)}</span>
        <span class="nm">${esc(c.name)}</span>
        <span class="dd">${d === 0 ? "D-DAY" : `D-${d}`}</span>
        <span class="dt">${md(c.start)} 개강 · ${c.sessions.length}회</span>
        <span class="dt dp">제공기간 ${md(c.start)}~${md(c.end)} · 신청 마감 ${md(addDays(c.start, -1))}</span>
        ${seat}
        ${nx ? `<span class="nx">다음 입학 ${md(nx.start)} ${esc(nx.name)}</span>` : ""}
      </div>`;
    }).join("");
  }
  function renderWeek() {
    $("#weekTable").innerHTML = M.ORDER.map((k) => {
      const C = M.COURSES[k]; const c = openCohorts(k)[0] || nearestCohort(k);
      return `<div class="wk ${C.school}"><span class="d">${C.day}</span><div><b>${esc(C.name)} · ${C.n}회</b><small>${c ? `${esc(c.name)} ${md(c.start)} 시작` : "다음 기수 준비 중"}</small></div><span class="t">20:00~23:00</span></div>`;
    }).join("");
  }
  function renderPrice(school) {
    const p = price()[school];
    const cards = [
      { nm: "1회권", who: "2회차부터 그 회차 주제만 한 번", unit: p.single },
      { nm: "과정권", who: `한 과정 ${p.per}회 · 첫 강의 무료(남은 ${p.per - 1}회만 결제)`, unit: p.course, best: true, tag: "🎁 첫 강의 무료" },
    ];
    $("#priceCards").innerHTML = cards.map((c) => `<div class="pc ${c.best ? "best" : ""}">${c.best ? `<span class="tag">${c.tag || "회당 가장 낮음"}</span>` : ""}<div class="nm">${c.nm}</div><div class="who">${esc(c.who)}</div><div class="big">회당 ${man(c.unit)}<small class="vat">부가세 별도</small></div>${c.nm === "과정권" && ebOn("course") ? `<div class="eb">🐣 12/31까지 얼리버드 10% 추가할인</div>` : ""}</div>`).join("");
    const e = EB(); document.querySelectorAll("[data-eb]").forEach((el) => { el.hidden = !e.active; });
  }
  function renderBiz() {
    const b = (CAT && CAT.biz) || {};
    const rows = [
      b.name && `상호 ${esc(b.name)}${b.ceo ? ` · 대표 ${esc(b.ceo)}` : ""}`,
      b.bizno && `사업자등록번호 ${esc(b.bizno)}${b.mailorder ? ` · 통신판매업 신고 ${esc(b.mailorder)}` : ""}`,
      b.addr && `주소 ${esc(b.addr)}`,
      (b.tel || b.email) && `고객센터 ${b.tel ? `<a href="tel:${esc(String(b.tel).replace(/\D/g, ""))}">${esc(b.tel)}</a>${b.tel_name ? ` (${esc(b.tel_name)})` : ""}` : ""}${b.tel && b.email ? " · " : ""}${esc(b.email || "")}`, // ·470 담당자 이름
    ].filter(Boolean);
    $("#biz").innerHTML = rows.length ? rows.map((r) => `<p>${r}</p>`).join("") : "<p>멘토링대학교</p>";
  }

  // ── 커리큘럼 ──
  function renderCourses() {
    $("#courseList").innerHTML = M.ORDER.map((k) => {
      const C = M.COURSES[k];
      const D = (M.DETAIL || {})[k] || {}; const flow = (M.FLOW || {})[C.school] || [];
      const phases = (D.phases || []).map((ph, pi) => `<div class="fl-ph"><div class="fl-h"><span>STEP ${pi + 1}</span><b>${esc(ph[0])}</b><em>${ph[1]}~${ph[2]}회</em></div><ol>${C.topics.slice(ph[1] - 1, ph[2]).map((t, i) => `<li><i>${ph[1] + i}</i><div><b>${esc(t[0])}</b><small>${esc(t[1])}</small></div></li>`).join("")}</ol></div>`).join('<div class="fl-ar" aria-hidden="true"></div>');
      return `<div class="cr ${C.school}"><button class="cr-h" aria-expanded="false"><span class="d">${C.day}</span><span><b>${esc(C.name)} · ${C.n}회</b><small>${esc(C.q)}</small></span><i>⌄</i></button>
        <div class="cr-b">
          <div class="cd-hero"><small>${esc(C.en)} · 매주 ${C.day}요일 20:00~23:00 · ${C.n}회</small><b>${esc(C.q)}</b><p>${esc(D.hook || C.desc)}</p></div>
          ${D.feats ? `<h4>이런 특징이 있어요</h4><div class="cd-feat">${D.feats.map((f) => `<div><span>${f[0]}</span><b>${esc(f[1])}</b><p>${esc(f[2])}</p></div>`).join("")}</div>` : ""}
          <h4>수업 순서도</h4><div class="fl">${phases || `<ol class="tp">${C.topics.map((t, i) => `<li><span>${i + 1}</span><div>${esc(t[0])}<em>${esc(t[1])}</em></div></li>`).join("")}</ol>`}</div>
          ${flow.length ? `<div class="fl-one"><small>한 회차 3시간은 이렇게</small><div>${flow.map((x) => `<span>${esc(x)}</span>`).join('<i aria-hidden="true">→</i>')}</div></div>` : ""}
          ${D.learn ? `<h4>구체적으로 배우는 것</h4><ul class="cd-learn">${D.learn.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          ${D.after ? `<h4>수업을 마치면 이렇게 달라집니다</h4><div class="cd-after">${D.after.map((a) => `<div><span class="bf">${esc(a[0])}</span><i aria-hidden="true">→</i><span class="af">${esc(a[1])}</span></div>`).join("")}</div>` : ""}
          <h4>함께하는 웹앱 과제</h4><div class="tasks">${C.tasks.map((t) => `<span>📱 ${esc(t)}</span>`).join("")}</div>
          <div class="cd-cta"><button class="btn" data-open-apply data-course="${k}">${esc(C.name)} 신청하기 →</button></div>
        </div></div>`;
    }).join("");
    $("#courseList").addEventListener("click", (e) => {
      const h = e.target.closest(".cr-h"); if (!h) return;
      const cr = h.parentElement; cr.classList.toggle("open"); h.setAttribute("aria-expanded", cr.classList.contains("open"));
    });
  }

  // ── 후기 ──
  function renderReviews(school) {
    const list = M.REVIEWS[school] || [];
    $("#rvGrid").innerHTML = list.map((r, i) => `<button class="card rv" data-rv="${school}:${i}"><img src="${esc(r.cover)}" alt="${esc(r.title)}" loading="lazy"><div><small>${esc(r.who)} · 📖 ${r.pages.length}장</small><b>${esc(r.title)}</b><p>${esc(r.quote)}</p></div></button>`).join("");
  }
  $("#rvGrid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rv]"); if (!b) return;
    const [s, i] = b.dataset.rv.split(":"); const r = M.REVIEWS[s][Number(i)];
    $("#vw").innerHTML = r.pages.map((u, k) => `<img src="${esc(u)}" alt="${esc(r.title)} ${k + 1}" loading="lazy">`).join("");
    openSheet("#viewer");
  });
  async function loadConsentedReviews() {
    const j = await api({ action: "reviews" });
    if (!j.ok || !j.reviews || !j.reviews.length) return;
    $("#voiceList").insertAdjacentHTML("afterbegin", j.reviews.map((r) => `<blockquote class="card ig ${/주식|부동산|경제/.test(r.course || "") ? "es" : "vs"}"><header><span class="av">${r.photo ? `<img src="${esc(r.photo)}" alt="" loading="lazy">` : '<span class="ph" aria-hidden="true"></span>'}</span><div><b>${esc(r.who)}</b><small>${[r.cohort, r.course].filter(Boolean).map(esc).join(" · ")}</small></div></header><p>${esc(r.body)}</p></blockquote>`).join(""));
  }

  // ── 시트 열고 닫기 ──
  let lastFocus = null;
  function openSheet(sel) { lastFocus = document.activeElement; const el = $(sel); el.hidden = false; document.body.style.overflow = "hidden"; const f = $("input,select,button", el); if (f) setTimeout(() => f.focus({ preventScroll: true }), 50); }
  function closeSheet(el) { el.hidden = true; if ($$(".sheet:not([hidden]),.viewer:not([hidden])").length === 0) document.body.style.overflow = ""; if (lastFocus) lastFocus.focus({ preventScroll: true }); }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-close]"); if (c) { const el = c.closest(".sheet,.viewer"); if (el) { closeSheet(el); if (c.tagName !== "A") e.preventDefault(); } }
    const o = e.target.closest("[data-open-apply]"); if (o) { e.preventDefault(); const oc = o.dataset.course ? openCohorts(o.dataset.course)[0] : null; openApply(oc ? { cohort: oc.id } : undefined); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".sheet:not([hidden]),.viewer:not([hidden])").forEach(closeSheet); });
  $$(".sheet,.viewer").forEach((s) => s.addEventListener("click", (e) => { if (e.target === s) closeSheet(s); }));

  // ── 신청서 ──
  const form = $("#applyForm");
  const st = { certPath: "", certName: "", certMime: "", refOk: false, refCode: "", touched: new Set(), tried: false };
  const val = (n) => { const el = form.elements[n]; if (!el) return ""; if (el instanceof RadioNodeList) return el.value; return el.type === "checkbox" ? el.checked : el.value; };
  function openApply(pre) {
    $("#applyDone").hidden = true; form.hidden = false;
    if (pre && pre.course && !pre.cohort) { const oc = openCohorts(pre.course)[0]; if (oc) pre = { ...pre, cohort: oc.id }; else if (M.COURSES[pre.course]) form.elements.school.value = M.COURSES[pre.course].school; } // ·509 ?course=stock → 그 과정 가장 가까운 기수
    if (pre && pre.cohort) {
      const c = CAT && CAT.cohorts.find((x) => x.id === pre.cohort);
      if (c) { form.elements.school.value = c.school; form.elements.plan && (form.elements.plan.value = "course"); }
    }
    renderPlan();
    if (pre && pre.plan) { const r = form.querySelector(`input[name="plan"][value="${pre.plan}"]`); if (r) r.checked = true; }
    renderCohortPick(pre && pre.cohort); update();
    openSheet("#applySheet");
    track("apply_open", pre && pre.plan ? { plan: pre.plan } : null);
  }
  function renderPlan() {
    const s = val("school"); const p = price()[s]; const cur = val("plan") || "course";
    $("#planSeg").innerHTML = [["course", "과정권 · 첫 강의 무료", `남은 ${p.per - 1}회만 결제 · 회당 ${man(p.course)}+VAT`], ["single", "1회권", `2회차부터 한 회 · 회당 ${man(p.single)}+VAT`]] // ·509
      .map(([v, l, sm]) => `<label><input type="radio" name="plan" value="${v}" ${v === cur ? "checked" : ""}><span>${l}<small>${sm}</small></span></label>`).join("");
  }
  const courseKeys = (school) => M.ORDER.filter((k) => M.COURSES[k].school === school);
  function cohortOptions(list, selId) { return list.length ? list.map((c) => `<option value="${c.full ? "" : esc(c.id)}" ${c.full ? "disabled" : c.id === selId ? "selected" : ""}>${esc(c.name)} · ${md(c.start)} 시작${c.full ? " (정원 마감)" : c.seats_left != null && c.seats_left <= 5 ? ` · ${c.seats_left}자리 남음` : ""}</option>`).join("") : '<option value="">신청할 수 있는 기수가 없어요</option>'; }
  function renderCohortPick(pref) {
    const s = val("school"), plan = val("plan"); const box = $("#cohortPick");
    const prefC = pref && CAT && CAT.cohorts.find((c) => c.id === pref);
    if (plan === "year") {
      const keys = courseKeys(s);
      if (s === "vs") {
        box.innerHTML = `<div class="cp"><label>시작 과정<select id="yStart">${keys.map((k) => `<option value="${k}">${M.COURSES[k].day} ${esc(M.COURSES[k].name)}부터</option>`).join("")}</select></label>${keys.map((k) => `<label>${M.COURSES[k].day}요일 ${esc(M.COURSES[k].name)}<select data-y="${k}">${cohortOptions(openCohorts(k))}</select></label>`).join("")}<p class="dates">자아를 마치면 다음 기수 비전으로, 비전을 마치면 다음 기수 멘토로 이어집니다.</p></div>`;
        const chain = () => {
          const start = $("#yStart").value; const order = ["self", "vision", "mentor"]; const i0 = order.indexOf(start);
          const first = openCohorts(start)[0]; if (!first) return;
          order.forEach((k, i) => {
            const step = (i - i0 + 3) % 3; const want = first.gen + step;
            const sel = $(`[data-y="${k}"]`); const hit = openCohorts(k).find((c) => c.gen === want) || openCohorts(k)[Math.min(step, openCohorts(k).length - 1)];
            if (hit) sel.value = hit.id;
          });
          update();
        };
        $("#yStart").addEventListener("change", chain); chain();
      } else {
        box.innerHTML = `<div class="cp">${keys.map((k) => `<label>${M.COURSES[k].day}요일 ${esc(M.COURSES[k].name)}<select data-y="${k}">${cohortOptions(openCohorts(k))}</select></label>`).join("")}<p class="dates">주식과 부동산은 같은 주에 함께 시작합니다.</p></div>`;
      }
    } else {
      const keys = courseKeys(s);
      const ck = prefC && prefC.school === s ? prefC.course : keys[0];
      box.innerHTML = `<div class="cp"><label>과정<select id="cCourse">${keys.map((k) => `<option value="${k}" ${k === ck ? "selected" : ""}>${M.COURSES[k].day}요일 · ${esc(M.COURSES[k].name)} (${M.COURSES[k].n}회)</option>`).join("")}</select></label><label>기수<select id="cCohort"></select></label>${plan === "single" ? '<label>들을 날짜<select id="cDate"></select></label>' : ""}<p class="dates" id="cDates"></p></div>`;
      const fill = () => {
        const k = $("#cCourse").value;
        const list = plan === "single" ? cohortsOf(k).filter((c) => futureDates(c).length) : openCohorts(k);
        $("#cCohort").innerHTML = cohortOptions(list, prefC && prefC.course === k ? prefC.id : "");
        fillDates();
      };
      const fillDates = () => {
        const c = CAT && CAT.cohorts.find((x) => x.id === $("#cCohort").value);
        if (plan === "single") {
          const C = M.COURSES[$("#cCourse").value];
          $("#cDate").innerHTML = c ? futureDates(c).map((d) => { const i = c.sessions.indexOf(d); return `<option value="${d}">${md(d)} · ${i + 1}회차 ${esc((C.topics[i] || [""])[0])}</option>`; }).join("") : "";
          $("#cDates").textContent = "";
        } else {
          $("#cDates").textContent = c ? `수업일: ${c.sessions.map((d, i) => (i === 0 ? `${md(d)}(무료)` : md(d))).join(" · ")}` : ""; // ·509
        }
        update();
      };
      $("#cCourse").addEventListener("change", fill); $("#cCohort").addEventListener("change", fillDates);
      if ($("#cDate")) $("#cDate").addEventListener("change", update);
      fill();
    }
    $$("[data-y]", box).forEach((s2) => s2.addEventListener("change", update));
  }
  function selectedCohorts() {
    if (val("plan") === "year") return $$("[data-y]").map((s) => s.value).filter(Boolean);
    const v = $("#cCohort") && $("#cCohort").value; return v ? [v] : [];
  }
  function checks() {
    const m = {};
    const name = String(val("name")).trim(), phone = String(val("phone")).trim(), email = String(val("email")).trim();
    if (!name) m.name = "이름을 적어 주세요."; else if (/\d/.test(name)) m.name = "이름에는 숫자를 쓸 수 없어요."; else if (!/^[가-힣a-zA-Z\s]{2,20}$/.test(name)) m.name = "이름은 한글·영문 2자 이상으로 적어 주세요.";
    const d = digits(phone);
    if (!phone) m.phone = "연락처를 적어 주세요."; else if (/[^\d\s-]/.test(phone)) m.phone = "숫자와 '-'만 적어 주세요."; else if (d.startsWith("010") ? !(d.length === 10 || d.length === 11) : !(d.length >= 9 && d.length <= 12)) m.phone = "연락처 자릿수를 확인해 주세요.";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) m.email = "이메일 형식을 확인해 주세요.";
    if (val("christian") === "1" && !st.certPath && !val("cert_later")) m.cert = "교회출석증명서를 올리거나, '나중에 올릴게요'에 체크해 주세요.";
    if (val("discount") === "referral" && !st.refOk) m.referral = "추천 코드를 입력하고 [확인]을 눌러 주세요.";
    const ids = selectedCohorts(); const need = val("plan") === "year" ? (val("school") === "vs" ? 3 : 2) : 1;
    if (ids.length !== need) m.cohort = "수업 기수를 골라 주세요.";
    if (val("plan") === "single" && !($("#cDate") && $("#cDate").value)) m.cohort = "들을 날짜를 골라 주세요.";
    if (!val("agree_schedule") || !val("agree_refund") || !val("agree_privacy")) m.agree = "확인과 동의 세 가지에 모두 체크해 주세요.";
    return m;
  }
  function showMsgs(m) {
    const show = (k) => st.tried || st.touched.has(k);
    $$("[data-msg]", form).forEach((p) => { const k = p.dataset.msg; p.textContent = show(k) && m[k] ? `⚠️ ${m[k]}` : ""; });
    $$(".q", form).forEach((q) => { const k = q.dataset.q; const keys = k === "info" ? ["name", "phone", "email"] : k === "cert" ? ["cert"] : k === "discount" ? ["referral"] : [k]; q.classList.toggle("bad", keys.some((x) => show(x) && m[x])); });
    const cm = $("#cohortPick"); let cmMsg = $("#cohortMsg", form);
    if (!cmMsg) { cmMsg = document.createElement("p"); cmMsg.className = "msg"; cmMsg.id = "cohortMsg"; cm.after(cmMsg); }
    cmMsg.textContent = st.tried && m.cohort ? `⚠️ ${m.cohort}` : "";
  }
  function update() {
    const s = val("school"), plan = val("plan") || "course", chr = val("christian") === "1", disc = val("discount");
    $("#certBox").hidden = !chr; $("#refBox").hidden = disc !== "referral";
    $("#certBox").classList.toggle("later-on", !!val("cert_later") && !st.certPath);
    const pr = priceOf(s, plan, chr, disc);
    const trial = plan !== "single"; // ·509 과정권 = 무료 첫 강의 신청(지금 결제 없음)
    const selC = selectedCohorts().map((id) => CAT && CAT.cohorts.find((c) => c.id === id)).filter(Boolean);
    const firstDay = selC.map((c) => c.start).sort()[0] || "", payDueDay = selC.map((c) => c.trial_pay_due).filter(Boolean).sort()[0] || "";
    const names = selectedCohorts().map((id) => (CAT && (CAT.cohorts.find((c) => c.id === id) || {}).name) || "").filter(Boolean).join(" · ");
    const ends = selectedCohorts().map((id) => (CAT && (CAT.cohorts.find((c) => c.id === id) || {}).end) || "").filter(Boolean).sort();
    const lastDay = plan === "single" ? ($("#cDate") && $("#cDate").value) || "" : ends[ends.length - 1] || "";
    $("#sum").innerHTML = `<div class="l">${esc(names || "기수를 골라 주세요")} · ${plan === "single" ? "1회권" : plan === "course" ? "과정권" : "연간권"}${trial ? " · 첫 강의 무료" : ""}</div>${trial ? `<div class="tot">지금 결제 0원</div><div class="per">첫 수업${firstDay ? ` ${md(firstDay)}` : ""} 무료 → 계속 들으면 ${payDueDay ? `${md(payDueDay)}(2회차 전날)까지 ` : "2회차 전날까지 "}<b>${won(pr.amount)}</b> 결제</div>` : `<div class="tot">총 ${won(pr.amount)}</div>`}<div class="per">수업료 ${won(pr.supply)} + 부가세(10%) ${won(pr.vat)}</div>${pr.earlybird ? `<div class="rb">🐣 얼리버드 10% 추가할인 −${won(pr.earlybird)} (12/31까지 과정권)</div>` : ""}<div class="per">회당 ${won(pr.unit)}(부가세 별도) × ${pr.sessions}회${pr.free ? " (무료 첫 회 제외)" : ""}${chr ? " · 크리스천 가격" : " · 일반 가격(증명서 없음)"}${disc === "returning" ? " · 재수강·수료생 20%" : ""}</div>${lastDay ? `<div class="per">서비스 제공기간: 결제일부터 ${md(lastDay)} 마지막 수업까지</div>` : ""}${pr.rebate ? `<div class="rb">추천서 환급 예정 ${won(pr.rebate)} (결제한 첫 두 회차 수업 후)</div>` : ""}`;
    const tk = CAT && CAT.toss_client_key; const card = $("#cardOpt input");
    card.disabled = !tk; $("#cardNote").textContent = tk ? "토스페이먼츠" : "곧 열려요";
    if (!tk && val("pay_method") === "card") form.elements.pay_method.value = "transfer";
    // ·509 과정권은 지금 결제하지 않음 — 결제 수단 고르기는 숨기고(입금자명만), 버튼은 '첫 강의 무료 수강 신청하기'
    if (trial && val("pay_method") === "card") form.elements.pay_method.value = "transfer";
    $("#paySeg").hidden = trial; $("#payTrialNote").hidden = !trial;
    $("#depBox").hidden = val("pay_method") !== "transfer";
    $("#submitBtn").textContent = trial ? "첫 강의 무료 수강 신청하기" : val("pay_method") === "card" ? `${won(pr.amount)} 카드결제하기` : `${won(pr.amount)} 신청하기`;
    showMsgs(checks());
  }
  form.addEventListener("change", (e) => {
    if (e.target.name === "school") { renderPlan(); renderCohortPick(); }
    if (e.target.name === "plan") renderCohortPick();
    if (e.target.name === "discount" && e.target.value !== "referral") { st.refOk = false; $('[data-msg="referral"]').textContent = ""; }
    if (e.target.name) st.touched.add(e.target.name);
    if (["name", "phone"].includes(e.target.name)) track("apply_info", null, true);
    update();
  });
  form.addEventListener("input", (e) => { if (["name", "phone"].includes(e.target.name) && /[^\d\s-]/.test(e.target.value) && e.target.name === "phone") st.touched.add("phone"); if (e.target.name === "name" && /\d/.test(e.target.value)) st.touched.add("name"); update(); });
  form.addEventListener("focusout", (e) => { if (["name", "phone", "email"].includes(e.target.name)) { st.touched.add(e.target.name); update(); } });

  $("#certFile").addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const lab = $("#certLabel"); const box = lab.parentElement; st.certPath = ""; box.classList.remove("ok");
    if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type)) { lab.textContent = "📎 PDF · JPG · PNG 파일만 올릴 수 있어요. 다시 골라 주세요."; st.touched.add("cert"); update(); return; }
    if (f.size > 10 * 1024 * 1024) { lab.textContent = "📎 10MB 이하 파일만 올릴 수 있어요."; st.touched.add("cert"); update(); return; }
    lab.textContent = "올리는 중…";
    const u = await api({ action: "upload_url", kind: "cert", mime: f.type, size: f.size });
    if (!u.ok) { lab.textContent = `📎 ${u.reason || "올리지 못했어요. 다시 시도해 주세요."}`; return; }
    try {
      const r = await fetch(u.signedUrl, { method: "PUT", headers: { "content-type": f.type, apikey: M.KEY }, body: f });
      if (!r.ok) throw new Error();
      st.certPath = u.path; st.certName = f.name.slice(0, 120); st.certMime = f.type;
      lab.textContent = `✅ ${f.name} — 올렸어요 (다시 누르면 바꾸기)`; box.classList.add("ok");
    } catch { lab.textContent = "📎 올리지 못했어요. 다시 시도해 주세요."; }
    st.touched.add("cert"); update();
  });
  $("#refCheck").addEventListener("click", async () => {
    const code = $("#refCode").value.trim().toUpperCase(); st.touched.add("referral");
    const msg = $('[data-msg="referral"]');
    if (!code) { st.refOk = false; update(); return; }
    const j = await api({ action: "referral_check", code });
    st.refOk = !!j.ok; st.refCode = j.ok ? code : "";
    update();
    msg.textContent = j.ok ? "" : `⚠️ ${j.reason}`;
    if (j.ok) { msg.insertAdjacentHTML("afterend", ""); $("#refBox").insertAdjacentHTML("afterend", `<p class="small" id="refOkMsg">✅ ${esc(j.referrer)} 님의 추천서가 확인됐어요.</p>`); }
  });
  $("#refCode").addEventListener("input", () => { st.refOk = false; const o = $("#refOkMsg"); if (o) o.remove(); update(); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault(); st.tried = true;
    const m = checks(); showMsgs(m);
    if (Object.keys(m).length) { $("#formMsg").textContent = "형식이 맞지 않거나 비어 있는 항목이 있어요."; const q = $(".q.bad", form) || $("#cohortPick"); if (q) q.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    $("#formMsg").textContent = ""; const btn = $("#submitBtn"); btn.disabled = true; btn.textContent = "신청하는 중…";
    track("apply_submit");
    const body = {
      action: "apply", website: val("website"), source: (new URLSearchParams(location.search).get("src") || (SRC !== "direct" ? SRC : "") || "mentoring-on").slice(0, 40),
      name: String(val("name")).trim(), phone: String(val("phone")).trim(), email: String(val("email")).trim(), church: String(val("church")).trim(),
      school: val("school"), plan: val("plan"), cohort_ids: selectedCohorts(), single_date: $("#cDate") ? $("#cDate").value : null,
      christian: val("christian") === "1", cert_path: st.certPath, cert_name: st.certName, cert_mime: st.certMime, cert_later: val("christian") === "1" && !st.certPath && !!val("cert_later"),
      discount: val("discount"), referral_code: st.refCode, pay_method: val("plan") === "single" ? val("pay_method") : "transfer", depositor: String(val("depositor")).trim(),
      agree_refund: !!val("agree_refund"), agree_privacy: !!val("agree_privacy"), agree_schedule: !!val("agree_schedule"),
    };
    const j = await api(body);
    btn.disabled = false; update();
    if (!j.ok) { if (j.firstFree) { const r = form.querySelector('input[name="plan"][value="course"]'); if (r) { r.checked = true; renderCohortPick(); update(); } } $("#formMsg").textContent = `⚠️ ${j.reason || "신청하지 못했어요."}`; track("apply_fail", { r: String(j.reason || "").slice(0, 60) }); if (j.full) { const c2 = await api({ action: "catalog" }); if (c2.ok) { CAT = c2; renderIntake(); renderCohortPick(); update(); } } return; }
    track("apply_done", { plan: body.plan, pay: j.trial ? "trial" : body.pay_method, later: body.cert_later ? 1 : 0 });
    const p4 = digits(body.phone).slice(-4);
    store.set("mon_last", { code: j.code, p4 });
    if (!j.trial && body.pay_method === "card" && j.toss_client_key) { await payCard(j, body); return; }
    showDone(j, body);
  });
  function showDone(j, body) {
    form.hidden = true; const d = $("#applyDone"); d.hidden = false;
    const bank = j.bank || (CAT && CAT.bank);
    if (j.trial) { // ·509 무료 첫 강의 신청 완료 — 지금 낼 돈 0원 · 첫 수업 뒤 2회차 전날까지 결제
      d.innerHTML = `<div class="done"><h3>첫 강의 무료 신청을 받았어요 🎁</h3><p>조회 코드</p><div class="code">${esc(j.code)}</div>
      <dl class="kv"><dt>신청</dt><dd>${esc(j.orderName || "")}</dd><dt>첫 수업</dt><dd>${j.trialDate ? md(j.trialDate) : ""} · 무료</dd><dt>지금 낼 돈</dt><dd>0원</dd><dt>계속 들으면</dt><dd>남은 ${j.sessions}회 ${won(j.amount)} (부가세 포함)${j.payDue ? ` · ${md(j.payDue)}까지` : ""}</dd>${j.rebate ? `<dt>추천서 환급</dt><dd>${won(j.rebate)} (결제한 첫 두 회차 수업 후)</dd>` : ""}</dl>
      <p class="small">첫 수업 전에 <b>'내 신청 조회'</b>(조회 코드 + 연락처 뒷 4자리)에서 수업 Zoom 링크를 볼 수 있어요. 안내 문자도 보내 드려요.</p>
      <p class="small due">⌛ 첫 수업을 들어 보고 계속 들으시려면 <b>${j.payDue ? `${md(j.payDue)}(2회차 전날)` : "2회차 전날"}까지</b> 카드나 계좌이체로 결제해 주세요. 결제하지 않으면 수강이 자동으로 끝나고, 비용은 없어요. 결제가 확인되면 바로 웹앱 계정을 보내 드려요.</p>
      ${body.cert_later ? `<p class="small">📎 교회출석증명서는 <b>결제 전까지</b> '내 신청 조회'에서 올려 주세요.</p>` : ""}
      <a class="btn btn-block" href="${M.APP}/apply?code=${encodeURIComponent(j.code)}" target="_blank" rel="noopener">내 신청 · 수업 Zoom 보기 →</a>
      <button class="btn btn-block btn-ghost" data-close>닫기</button></div>`;
      d.scrollIntoView({ block: "start" });
      return;
    }
    d.innerHTML = `<div class="done"><h3>신청을 받았어요 🙏</h3><p>조회 코드</p><div class="code">${esc(j.code)}</div>
      <dl class="kv"><dt>신청</dt><dd>${esc(j.orderName || "")}</dd><dt>수업료</dt><dd>${won(j.supply)} (회당 ${won(j.unit)} × ${j.sessions}회${j.earlybird ? ` − 얼리버드 ${won(j.earlybird)}` : ""})</dd><dt>부가세(10%)</dt><dd>${won(j.vat)}</dd><dt>결제 금액</dt><dd>${won(j.amount)}</dd>${j.rebate ? `<dt>추천서 환급</dt><dd>${won(j.rebate)} (수업 후)</dd>` : ""}</dl>
      ${bank ? `<div class="bank"><p class="small">아래 계좌로 <b>${esc(body.depositor || body.name)}</b> 이름으로 입금해 주세요.</p><b>${esc(bank)}</b></div>` : `<div class="bank">입금 계좌는 곧 연락드릴게요.</div>`}
      ${j.payDue ? `<p class="small due">⌛ <b>${md(j.payDue)}까지</b> 입금해 주세요. 기한까지 입금이 확인되지 않으면 신청이 자동으로 취소돼요.</p>` : ""}
      ${body.cert_later ? `<p class="small">📎 교회출석증명서는 <b>수업 전까지</b> '내 신청 조회'(조회 코드 + 연락처 뒷 4자리)에서 올려 주세요.</p>` : ""}
      <p class="small">입금이 확인되면 문자로 알려 드려요. 조회 코드와 연락처 뒷 4자리로 언제든 신청 상태를 볼 수 있어요.</p>
      <a class="btn btn-block" href="${M.APP}/apply?code=${encodeURIComponent(j.code)}" target="_blank" rel="noopener">내 신청 열기 →</a>
      <button class="btn btn-block btn-ghost" data-close>닫기</button></div>`;
    d.scrollIntoView({ block: "start" });
  }
  async function loadToss() {
    if (window.TossPayments) return window.TossPayments;
    await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://js.tosspayments.com/v2/standard"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    return window.TossPayments;
  }
  async function payCard(j, body) {
    try {
      const TP = await loadToss();
      const tp = TP(j.toss_client_key);
      const payment = tp.payment({ customerKey: TP.ANONYMOUS });
      await payment.requestPayment({
        method: "CARD", amount: { currency: "KRW", value: j.amount }, orderId: j.orderId, orderName: j.orderName,
        successUrl: `${location.origin}/?pay=success`, failUrl: `${location.origin}/?pay=fail&code=${encodeURIComponent(j.code)}`,
        customerName: body.name, ...(digits(body.phone) ? { customerMobilePhone: digits(body.phone) } : {}), // ·509 조회 화면 결제는 전화번호 없이
      });
    } catch (err) {
      $("#formMsg").textContent = "⚠️ 카드결제창을 열지 못했어요. 계좌이체로 안내해 드릴게요.";
      if (body.fromLookup) { const m = $("#lookupPayMsg"); if (m) m.textContent = "⚠️ 카드결제창을 열지 못했어요. 위 계좌로 이체해 주세요."; return; } // ·509
      showDone(j, body);
    }
  }
  async function handlePayReturn() {
    const q = new URLSearchParams(location.search);
    if (q.get("pay") === "success" && q.get("paymentKey")) {
      openSheet("#applySheet"); form.hidden = true; const d = $("#applyDone"); d.hidden = false; d.innerHTML = '<div class="done"><h3>결제를 확인하는 중…</h3></div>';
      const j = await api({ action: "toss_confirm", paymentKey: q.get("paymentKey"), orderId: q.get("orderId"), amount: Number(q.get("amount")) });
      d.innerHTML = j.ok
        ? `<div class="done"><h3>결제가 끝났어요 🎉</h3><p>조회 코드</p><div class="code">${esc(j.code)}</div><p class="small">${j.trial ? "이제 정식 수강생이에요! 웹앱 계정(기수·비밀번호)과 다음 수업 안내를 문자로 보내 드릴게요." : "결제 확인 문자를 보내 드릴게요. 수업 Zoom 링크는 '내 신청'에서 볼 수 있어요."}</p><a class="btn btn-block" href="${M.APP}/apply?code=${encodeURIComponent(j.code)}" target="_blank" rel="noopener">내 신청 보기 →</a><button class="btn btn-block btn-ghost" data-close>닫기</button></div>`
        : `<div class="done"><h3>결제를 마치지 못했어요</h3><p>${esc(j.reason || "")}</p><p class="small">신청은 저장돼 있어요. 계좌이체로 안내해 드리거나 다시 시도해 주세요.</p><button class="btn btn-block" data-close>닫기</button></div>`;
      history.replaceState(null, "", location.pathname);
    } else if (q.get("pay") === "fail") {
      openSheet("#applySheet"); form.hidden = true; const d = $("#applyDone"); d.hidden = false;
      d.innerHTML = `<div class="done"><h3>카드결제를 취소했어요</h3><p class="small">신청은 저장돼 있어요${q.get("code") ? ` (조회 코드 ${esc(q.get("code"))})` : ""}. 계좌이체로 입금하셔도 되고, '내 신청 조회'에서 다시 카드결제할 수 있어요.</p><div class="bank"><b>${esc((CAT && CAT.bank) || "")}</b></div><button class="btn btn-block" data-close>닫기</button></div>`;
      history.replaceState(null, "", location.pathname);
    }
  }

  // ── 조회 ──
  $("#openLookup").addEventListener("click", () => { const l = store.get("mon_last"); if (l) { $("#lookupForm").elements.code.value = l.code; $("#lookupForm").elements.phone4.value = l.p4; } openSheet("#lookupSheet"); });
  const PAY = { pending: "입금 대기", paid: "결제 완료", canceled: "취소", refunded: "환불" };
  const COURSE_K = (c) => (M.COURSES[c] ? M.COURSES[c].name : c);
  const CERT = { none: "제출 안 함(일반 가격)", submitted: "확인 중", approved: "확인 완료", rejected: "다시 제출 필요" };
  let lastLookup = null;
  const IV = { none: "예약 전", booked: "예약됨", passed: "합격", failed: "불합격(전액 환불)", noshow: "불참 — 다시 골라 주세요" }; // ·424
  $("#lookupForm").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target;
    const j = await api({ action: "lookup", code: f.elements.code.value.trim(), phone4: f.elements.phone4.value.trim() });
    track("lookup", { ok: j.ok ? 1 : 0 });
    lastLookup = j.ok ? { code: f.elements.code.value.trim(), phone4: f.elements.phone4.value.trim() } : null;
    const out = $("#lookupOut");
    if (!j.ok) { out.innerHTML = `<p class="msg">⚠️ ${esc(j.reason)}</p>`; return; }
    const a = j.app; const names = (a.cohort_ids || []).map((id) => (CAT && (CAT.cohorts.find((c) => c.id === id) || {}).name) || id).join(" · ");
    // ·509 무료 첫 강의 신청(a.trial): 결제 전 = 🎁 무료 체험 중 / 결제 대기(기한) · 결제 버튼(카드 · 계좌) · 수업 Zoom 링크(j.class_zoom) · 면접 없음
    const today = (CAT && CAT.today) || kstToday();
    const trialLive = a.trial && a.status !== "canceled" && a.pay_status === "pending";
    const payLabel = a.trial && a.status !== "canceled" ? (a.pay_status === "paid" ? "결제 완료 · 수강" : a.trial_date && today > a.trial_date ? "결제 대기" : "🎁 무료 체험 중 (결제 전)") : (PAY[a.pay_status] || a.pay_status) + (a.pay_method === "card" ? " · 카드" : " · 계좌이체");
    const zooms = (j.class_zoom || []).filter((z) => z && /^https:\/\//.test(z.url || ""));
    const ivOld = !a.trial && a.plan !== "single" && a.pay_status === "paid" && j.interview && j.interview.status && j.interview.status !== "none"; // 예전(·509 전) 신청만
    out.innerHTML = `<dl class="kv"><dt>이름</dt><dd>${esc(a.name)}</dd><dt>신청</dt><dd>${esc(names)} ${a.plan === "single" ? `1회권 (${md(a.single_date)})` : a.plan === "course" ? "과정권" : "연간권"}${a.trial ? " · 첫 강의 무료" : ""}</dd>${a.trial && a.trial_date ? `<dt>첫 수업</dt><dd>${md(a.trial_date)} · 무료</dd>` : ""}<dt>${a.trial ? "결제 금액" : "금액"}</dt><dd>${won(a.amount)} (수업료 ${won(a.supply_amount || a.amount)} + 부가세 ${won(a.vat_amount || 0)}${a.trial ? ` · 남은 ${a.sessions}회` : ""})</dd><dt>결제</dt><dd>${esc(payLabel)}</dd><dt>증명서</dt><dd>${a.cert_later && a.cert_status === "none" ? `아직 안 냄 — ${a.cert_due ? `${md(a.cert_due)}까지` : "수업 전까지"} 올려 주세요` : a.christian ? (CERT[a.cert_status] || a.cert_status) : CERT.none}</dd>${a.earlybird_amount ? `<dt>얼리버드</dt><dd>10% 추가할인 −${won(a.earlybird_amount)}</dd>` : ""}${a.rebate_amount ? `<dt>추천서 환급</dt><dd>${won(a.rebate_amount)}</dd>` : ""}${ivOld ? `<dt>면접</dt><dd>${IV[j.interview.status] || j.interview.status}</dd>` : ""}</dl>`
      + (trialLive ? `<div class="bank"><p class="small"><b>계속 들으시려면 ${a.pay_due ? `${md(a.pay_due)}(2회차 전날)` : "2회차 전날"}까지 ${won(a.amount)}을 결제해 주세요.</b> 결제하지 않으면 수강이 자동으로 끝나고, 비용은 없어요.</p>${j.bank ? `<p class="small">계좌이체 (입금자명: ${esc(a.depositor || a.name)})</p><b>${esc(j.bank)}</b>` : ""}</div>${j.toss_client_key ? `<button type="button" class="btn btn-block" id="lookupPay">💳 ${won(a.amount)} 카드로 결제하기</button>` : `<p class="small">카드결제는 곧 열려요. 지금은 계좌이체로 결제해 주세요.</p>`}<p class="msg" id="lookupPayMsg"></p>` : "")
      + (!a.trial && a.pay_status === "pending" && a.status !== "canceled" && j.bank ? `<div class="bank"><p class="small">입금 계좌</p><b>${esc(j.bank)}</b></div>${a.pay_due ? `<p class="small due">⌛ <b>${md(a.pay_due)}까지</b> 입금해 주세요 — 지나면 신청이 자동으로 취소돼요.</p>` : ""}` : "")
      + (a.status === "canceled" && a.cancel_reason === "auto_unpaid" ? `<p class="small due">⌛ 입금 기한(${md(a.pay_due)})까지 입금이 확인되지 않아 신청이 자동으로 취소됐어요. 이미 입금하셨다면 고객센터로 연락해 주세요.</p>` : "")
      + (a.status === "canceled" && a.cancel_reason === "trial_unpaid" ? `<p class="small due">⌛ 결제 기한(${md(a.pay_due)})까지 결제가 확인되지 않아 수강이 끝났어요. 첫 강의는 무료라 내실 비용은 없어요. 이미 입금하셨다면 고객센터로 연락해 주세요.</p>` : "")
      + (zooms.length ? `<div class="bank"><p class="small"><b>🎥 수업 Zoom</b> — 수업 10분 전에 들어와 주세요.</p>${zooms.map((z) => `<a class="btn btn-block" href="${esc(z.url)}" target="_blank" rel="noopener">${esc(COURSE_K(z.course))} 수업 들어가기 ↗</a>${z.meeting_id || z.passcode ? `<p class="small">${z.meeting_id ? `회의 ID ${esc(z.meeting_id)}` : ""}${z.meeting_id && z.passcode ? " · " : ""}${z.passcode ? `암호 ${esc(z.passcode)}` : ""}</p>` : ""}`).join("")}</div>` : "")
      + (a.christian && a.status !== "canceled" && (a.cert_later || a.cert_status === "rejected") && !["submitted", "approved"].includes(a.cert_status) ? `<div class="certup" id="certUp"><p class="small"><b>📎 교회출석증명서 올리기</b> (PDF · JPG · PNG, 10MB 이하)</p><label class="file"><input type="file" id="certFile2" accept="application/pdf,image/jpeg,image/png"><span id="certLabel2">파일 고르기</span></label></div>` : "")
      + (a.trial && a.pay_status === "paid" && a.status !== "canceled" ? `<p class="small">🎉 결제가 확인됐어요. 웹앱 계정(기수·비밀번호)과 다음 수업 안내를 문자로 보내 드려요.</p>` : "")
      + (ivOld ? `<a class="btn btn-block" href="${M.APP}/apply?code=${encodeURIComponent(a.code)}" target="_blank" rel="noopener">${j.interview.status === "booked" ? "면접 시간 · Zoom 링크 보기 →" : "면접 시간 보기 →"}</a>` : "");
  });

  // ·509 조회 화면에서 무료 첫 강의 뒤 카드결제 — 서버 pay_start가 금액·주문번호를 준다
  document.addEventListener("click", async (e) => {
    if (!e.target || e.target.id !== "lookupPay" || !lastLookup) return;
    const btn = e.target; btn.disabled = true; const m = $("#lookupPayMsg"); if (m) m.textContent = "";
    const j = await api({ action: "pay_start", ...lastLookup });
    btn.disabled = false;
    if (!j.ok) { if (m) m.textContent = `⚠️ ${j.reason || "결제를 시작하지 못했어요."}`; return; }
    track("trial_pay_card");
    await payCard(j, { name: j.name || "", phone: "", fromLookup: true });
  });

  // ·461 조회 화면에서 증명서 나중에 올리기
  document.addEventListener("change", async (e) => {
    if (!e.target || e.target.id !== "certFile2") return;
    const f = e.target.files && e.target.files[0]; if (!f || !lastLookup) return;
    const lab = $("#certLabel2");
    if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type)) { lab.textContent = "PDF · JPG · PNG 파일만 올릴 수 있어요."; return; }
    if (f.size > 10 * 1024 * 1024) { lab.textContent = "10MB 이하 파일만 올릴 수 있어요."; return; }
    lab.textContent = "올리는 중…";
    const u = await api({ action: "upload_url", kind: "cert", mime: f.type, size: f.size });
    if (!u.ok) { lab.textContent = u.reason || "올리지 못했어요."; return; }
    try { const r = await fetch(u.signedUrl, { method: "PUT", headers: { "content-type": f.type, apikey: M.KEY }, body: f }); if (!r.ok) throw new Error(); } catch { lab.textContent = "올리지 못했어요. 다시 시도해 주세요."; return; }
    const j = await api({ action: "cert_upload", ...lastLookup, cert_path: u.path, cert_name: f.name.slice(0, 120), cert_mime: f.type });
    if (!j.ok) { lab.textContent = j.reason || "저장하지 못했어요."; return; }
    track("cert_later_done");
    $("#certUp").innerHTML = `<p class="small">✅ 증명서를 올렸어요. 확인되면 신청 상태에 '확인 완료'로 보여요.</p>`;
  });

  // ── ·461 20분 무료 상담 · 개강 알림 받기 ──
  const leadForm = $("#leadForm");
  function openLead(kind) {
    leadForm.hidden = false; $("#leadDone").hidden = true; $("#leadMsg").textContent = "";
    leadForm.elements.kind.value = kind;
    $("#leadTitle").textContent = kind === "consult" ? "20분 무료 상담 신청" : "개강 알림 받기";
    $("#leadLead").textContent = kind === "consult"
      ? "결제 전에 윤성화 소장과 20분 동안 이야기 나눠요. 어떤 과정부터 시작하면 좋을지, 수업이 나에게 맞는지 먼저 확인하세요. 남겨 주신 연락처로 시간을 잡아 연락드려요."
      : "다음 기수 신청이 열리거나 자리가 얼마 남지 않으면 남겨 주신 연락처로 알려 드려요. 광고 문자는 보내지 않아요.";
    $("#leadPrefBox").hidden = kind !== "consult";
    $("#leadBtn").textContent = kind === "consult" ? "상담 신청하기" : "알림 신청하기";
    openSheet("#leadSheet"); track(`lead_open_${kind}`);
  }
  document.addEventListener("click", (e) => {
    const l = e.target.closest("[data-open-lead]"); if (l) { e.preventDefault(); openLead(l.dataset.openLead); }
    const s1 = e.target.closest("[data-open-single]"); if (s1) { e.preventDefault(); openApply({ plan: "single" }); }
  });
  leadForm.addEventListener("submit", async (e) => {
    e.preventDefault(); const f = leadForm.elements; const msg = $("#leadMsg");
    const name = f.name.value.trim(), phone = f.phone.value.trim(), d = digits(phone);
    if (!/^[가-힣a-zA-Z\s]{2,20}$/.test(name)) { msg.textContent = "⚠️ 이름은 한글·영문 2자 이상으로 적어 주세요."; return; }
    if (d.startsWith("010") ? !(d.length === 10 || d.length === 11) : !(d.length >= 9 && d.length <= 12)) { msg.textContent = "⚠️ 연락처를 다시 확인해 주세요."; return; }
    if (!f.agree_privacy.checked) { msg.textContent = "⚠️ 개인정보 수집·이용에 동의해 주세요."; return; }
    const btn = $("#leadBtn"); btn.disabled = true; msg.textContent = "";
    const kind = f.kind.value;
    const j = await api({ action: "lead", kind, website: f.website.value, name, phone, email: f.email.value.trim(), course: f.course.value, pref: f.pref.value.trim(), agree_privacy: true, src: SRC, visitor: VID });
    btn.disabled = false;
    if (!j.ok) { msg.textContent = `⚠️ ${j.reason || "저장하지 못했어요."}`; return; }
    track(`lead_done_${kind}`);
    leadForm.hidden = true; const done = $("#leadDone"); done.hidden = false;
    done.innerHTML = `<div class="done"><h3>${kind === "consult" ? "상담 신청을 받았어요 🙏" : "알림 신청을 받았어요 🔔"}</h3><p class="small">${kind === "consult" ? "남겨 주신 연락처로 상담 시간을 잡아 연락드릴게요. 상담은 무료이고, 신청하지 않으셔도 괜찮아요." : "다음 기수 신청이 열리거나 자리가 얼마 남지 않으면 알려 드릴게요."}</p><button class="btn btn-block" data-close>닫기</button></div>`;
  });

  // ── ·406 주말 오프라인 모임: 크로스인 모임(events) 중 모집 중인 것을 읽어 '바로 신청하기'로 연결 ──
  const CROSSIN = "https://crossin.vercel.app";
  const KIND = (t) => (/북크북크|독서/.test(t) ? ["📚", "독서모임"] : /캠프|캐프/.test(t) ? ["🏕️", "캠프"] : /웨비나|특강/.test(t) ? ["💻", "웨비나"] : ["☕", "커피챗"]);
  async function loadMeetups() {
    const box = $("#meetList"); if (!box) return;
    const fallback = `<div class="mt-empty">지금 모집 중인 모임을 불러오지 못했어요. <a href="${CROSSIN}/events" target="_blank" rel="noopener">크로스인에서 일정 보기 →</a></div>`;
    try {
      const base = M.FN.replace(/\/functions\/v1\/.*$/, "");
      const r = await fetch(`${base}/rest/v1/events?select=id,title,event_date,location_detail,max_capacity,image_url,status&status=eq.open&event_date=gte.${encodeURIComponent(new Date().toISOString())}&order=event_date.asc&limit=6`, { headers: { apikey: M.KEY, Authorization: `Bearer ${M.KEY}` } });
      if (!r.ok) throw new Error(String(r.status));
      const list = await r.json();
      if (!list.length) { box.innerHTML = `<div class="mt-empty">지금 모집 중인 모임이 없어요. 다음 모임이 열리면 이곳에 보입니다. <a href="${CROSSIN}/events" target="_blank" rel="noopener">크로스인 일정 보기 →</a></div>`; return; }
      const fmt = (iso) => { const d = new Date(iso); const k = new Date(d.getTime() + 9 * 3600e3); const h = k.getUTCHours(), mi = k.getUTCMinutes(); return `${k.getUTCMonth() + 1}/${k.getUTCDate()}(${DOW[k.getUTCDay()]}) ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${mi ? ` ${mi}분` : ""}`; };
      box.innerHTML = list.map((ev) => { const [ic, kd] = KIND(ev.title || ""); return `<a class="card mv" href="${CROSSIN}/events/${encodeURIComponent(ev.id)}" target="_blank" rel="noopener">${ev.image_url ? `<img src="${esc(ev.image_url)}" alt="" loading="lazy">` : `<span class="mv-ic">${ic}</span>`}<div><small>${ic} ${kd} · ${esc(fmt(ev.event_date))}</small><b>${esc(ev.title)}</b><p>📍 ${esc(ev.location_detail || "장소 공지 예정")}${ev.max_capacity ? ` · 정원 ${ev.max_capacity}명` : ""}</p><span class="btn btn-sm">바로 신청하기 →</span></div></a>`; }).join("");
    } catch { box.innerHTML = fallback; }
  }

  // ── 시작 ──
  renderCourses(); renderReviews("vs"); renderPrice("vs"); loadMeetups();
  track("land");
  (async () => {
    const j = await api({ action: "catalog" });
    if (j.ok) CAT = j;
    renderIntake(); renderWeek(); renderPrice("vs"); renderBiz();
    const q = new URLSearchParams(location.search);
    if (q.get("ref")) { openApply(); form.elements.discount.value = "referral"; $("#refCode").value = q.get("ref").toUpperCase(); update(); $("#refCheck").click(); }
    else if (location.hash === "#apply-now") openApply();
    // ·509 ?course=stock(&src=pdf_es)#apply → 그 과정(가장 가까운 열린 기수)을 고른 채로 신청 모달 · ?lookup=CODE → 조회 시트
    else if (q.get("course") && M.COURSES[q.get("course")]) openApply({ course: q.get("course"), plan: "course" });
    else if (q.get("lookup")) { $("#lookupForm").elements.code.value = q.get("lookup").trim().toUpperCase().slice(0, 12); openSheet("#lookupSheet"); }
    else if (location.hash === "#consult" || location.hash === "#notify") openLead(location.hash.slice(1)); // ·461 웹앱 공유 화면 등에서 바로 상담·알림 신청
    handlePayReturn();
    loadConsentedReviews();
  })();
  $("#intakeList").addEventListener("click", (e) => { const c = e.target.closest("[data-cohort]"); if (c) openApply({ cohort: c.dataset.cohort }); });
})();
