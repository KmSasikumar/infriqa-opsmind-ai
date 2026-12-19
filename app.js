/* OpsMind AI — app layer. State persists in localStorage; first load seeds demo data. */
(function () {
  "use strict";
  const L = window.OpsLogic;
  const STORE_KEY = "opsmind-state-v1";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const STEP_DEFS = {
    Intake:   "Capture the report from any channel and normalise it",
    Classify: "AI triage: category, severity, team, SLA",
    Assign:   "Route to the owning team and an on-call engineer",
    Notify:   "Alert the team and acknowledge the reporter",
    Escalate: "Page the duty manager if the SLA is at risk",
    Resolve:  "Verify the fix, close the loop, record MTTR",
  };
  const ASSIGNEES = ["Asha Verma", "Ravi Teja", "Meera Nair", "Kiran Das", "Sasi Kumar"];

  function hoursAgo(h) { return new Date(Date.now() - h * 3600 * 1000).toISOString(); }
  function seed() {
    const mk = (n, title, description, status, assignee, createdH, resolvedH) => {
      const t = L.triage(description);
      return {
        id: `INC-${1040 + n}`, title, description, status, assignee,
        category: t.category, team: t.team, severity: t.severity,
        reporter: "Customer report", createdAt: hoursAgo(createdH),
        resolvedAt: resolvedH != null ? hoursAgo(resolvedH) : null,
        timeline: [{ at: hoursAgo(createdH), text: `Created and AI-triaged as ${t.severity} ${t.category} → ${t.team}` }],
      };
    };
    return {
      seq: 1053,
      incidents: [
        mk(12, "Checkout payments failing", "Checkout broken, payment failing for many users, card declined at billing, urgent revenue impact", "In Progress", "Meera Nair", 2.5),
        mk(11, "Kubernetes pods crash-looping", "Production down risk: kubernetes pods crashing, cpu saturated, deployment failing in one region", "Open", "", 0.6),
        mk(10, "Phishing wave targeting staff", "Suspicious phishing email asking staff to reset password, unauthorized login attempts from unknown IPs", "In Progress", "Kiran Das", 5),
        mk(9, "VPN latency for Bengaluru office", "VPN latency terrible, packet loss on gateway, wifi disconnects occasionally for some users", "Open", "Asha Verma", 9),
        mk(8, "Slow dashboard queries", "Database query timeouts, sql index missing, dashboard table loads take 40 seconds, degraded for many users", "In Progress", "Ravi Teja", 14),
        mk(7, "New joiner laptop + access", "Onboarding request: laptop provisioning, account access and license for a new joiner, when convenient", "Open", "", 30),
        mk(6, "Invoice PDF totals wrong", "Billing invoice shows wrong charge total for subscription renewals, some users affected, workaround exists", "Resolved", "Meera Nair", 50, 30),
        mk(5, "Mobile app freezes on upload", "App freezes and upload fails with error 500 on Android, crash reports rising, many users", "Resolved", "Sasi Kumar", 72, 69),
        mk(4, "DNS intermittent failures", "DNS resolution intermittent, connectivity drops, proxy timeouts for a single team", "Resolved", "Asha Verma", 96, 93),
        mk(3, "Typo on pricing page", "Cosmetic typo on pricing page, fix when convenient", "Resolved", "Ravi Teja", 120, 100),
      ],
      workflow: ["Intake", "Classify", "Assign", "Notify", "Resolve"].map((type) => ({ type })),
      runs: 0,
    };
  }

  let state;
  try {
    state = JSON.parse(localStorage.getItem(STORE_KEY)) || seed();
    if (!Array.isArray(state.incidents) || !Array.isArray(state.workflow)) state = seed();
  } catch { state = seed(); }
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
  save(); // persist seed on first load so a reload restores the same world

  /* ── Toasts ─────────────────────────────────────────────── */
  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast"; el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  /* ── Navigation ─────────────────────────────────────────── */
  const TITLES = {
    command: ["Command Center", "Live incident queue, triaged by AI, operated by your team."],
    triage: ["AI Triage", "Transparent classification — every score shows its evidence."],
    workflow: ["Workflow Studio", "Design the agent workflow, then build-test it with a live run."],
    analytics: ["Analytics", "Operate with data: severity mix, SLA compliance, MTTR."],
  };
  $("#nav").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-view]"); if (!btn) return;
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${btn.dataset.view}`));
    $("#viewTitle").textContent = TITLES[btn.dataset.view][0];
    $("#viewSub").textContent = TITLES[btn.dataset.view][1];
    if (btn.dataset.view === "analytics") renderAnalytics();
  });

  /* ── KPIs + queue ───────────────────────────────────────── */
  function kpiHTML(s) {
    return `
      <div class="kpi"><div class="k-label">Open incidents</div><div class="k-value">${s.open}</div><div class="k-sub">of ${s.total} total tracked</div></div>
      <div class="kpi ${s.critical ? "alert" : ""}"><div class="k-label">Critical (P1) open</div><div class="k-value">${s.critical}</div><div class="k-sub">${s.breached} SLA breach${s.breached === 1 ? "" : "es"} overall</div></div>
      <div class="kpi"><div class="k-label">SLA compliance</div><div class="k-value">${s.slaCompliance}%</div><div class="k-sub">resolved / breached incidents</div></div>
      <div class="kpi"><div class="k-label">MTTR</div><div class="k-value">${s.mttrHours}h</div><div class="k-sub">mean time to resolve (${s.resolved} resolved)</div></div>`;
  }
  function slaLabel(i) {
    const st = L.slaStatus(i);
    const deadline = new Date(L.slaDeadline(i.createdAt, i.severity));
    const label = { met: "✓ Met", breached: "✕ Breached", "at-risk": "⚠ At risk", open: "On track" }[st];
    return `<span class="sla sla-${st}">${label}</span><div class="inc-meta">due ${deadline.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>`;
  }
  function renderQueue() {
    const stats = L.computeStats(state.incidents);
    $("#kpis").innerHTML = kpiHTML(stats);
    const rows = L.filterIncidents(state.incidents, {
      query: $("#search").value, severity: $("#fSeverity").value,
      status: $("#fStatus").value, category: $("#fCategory").value,
    }).sort((a, b) => L.SEVERITY_ORDER.indexOf(a.severity) - L.SEVERITY_ORDER.indexOf(b.severity)
      || new Date(b.createdAt) - new Date(a.createdAt));
    $("#queueBody").innerHTML = rows.map((i) => `
      <tr>
        <td><div class="inc-id">${esc(i.id)}</div><div class="inc-title">${esc(i.title)}</div>
            <div class="inc-meta">${new Date(i.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div></td>
        <td><span class="badge sev-${i.severity}" aria-label="Severity ${i.severity}">${i.severity}</span></td>
        <td>${esc(i.category)}<div class="inc-meta">${esc(i.team)}</div></td>
        <td>${i.assignee ? esc(i.assignee) : '<span class="muted">Unassigned</span>'}</td>
        <td>${slaLabel(i)}</td>
        <td class="status"><b>${esc(i.status)}</b></td>
        <td><button class="btn" data-open="${esc(i.id)}">Open</button></td>
      </tr>`).join("");
    const empty = rows.length === 0;
    $("#queueEmpty").hidden = !empty;
    if (empty) $("#queueEmptyText").textContent = state.incidents.length
      ? "Filters are hiding every incident. Clear them to see the full queue."
      : "No incidents yet. Create the first one and watch AI triage route it.";
  }
  ["search", "fSeverity", "fStatus", "fCategory"].forEach((id) =>
    document.getElementById(id).addEventListener("input", renderQueue));
  $("#clearFilters").addEventListener("click", () => {
    $("#search").value = ""; $("#fSeverity").value = "All"; $("#fStatus").value = "All"; $("#fCategory").value = "All";
    renderQueue();
  });
  $("#fCategory").innerHTML = "<option>All</option>" + Object.keys(L.CATEGORIES).map((c) => `<option>${c}</option>`).join("");

  /* ── Drawer ─────────────────────────────────────────────── */
  let drawerIncident = null, lastTrigger = null;
  function openDrawer(id, trigger) {
    drawerIncident = state.incidents.find((i) => i.id === id);
    if (!drawerIncident) return;
    lastTrigger = trigger || null;
    const i = drawerIncident;
    $("#drawerBody").innerHTML = `
      <div class="inc-id">${esc(i.id)}</div>
      <h2 id="drawerTitle">${esc(i.title)}</h2>
      <span class="badge sev-${i.severity}">${i.severity}</span>
      <span class="status"> <b>${esc(i.status)}</b></span>
      <p>${esc(i.description)}</p>
      <dl class="kv">
        <dt>Category</dt><dd>${esc(i.category)}</dd>
        <dt>Owning team</dt><dd>${esc(i.team)}</dd>
        <dt>Assignee</dt><dd>${i.assignee ? esc(i.assignee) : "Unassigned"}</dd>
        <dt>Reporter</dt><dd>${esc(i.reporter || "—")}</dd>
        <dt>Created</dt><dd>${new Date(i.createdAt).toLocaleString()}</dd>
        <dt>SLA</dt><dd>${slaLabel(i)} <span class="muted">(${L.SLA_HOURS[i.severity]}h response window)</span></dd>
      </dl>
      <div class="row gap wrap">
        ${i.status !== "Resolved" ? `
          <button class="btn" id="dAssign">${i.assignee ? "Reassign to me" : "Assign to me"}</button>
          ${i.status === "Open" ? '<button class="btn" id="dStart">Start work</button>' : ""}
          <button class="btn btn-primary" id="dResolve">Resolve incident</button>` : '<span class="sla-met">✓ Resolved ' + new Date(i.resolvedAt).toLocaleString() + "</span>"}
      </div>
      <h3 style="margin:22px 0 0">Timeline</h3>
      <div class="timeline">${i.timeline.map((t) => `<div><b>${new Date(t.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</b> — ${esc(t.text)}</div>`).join("")}</div>`;
    $("#scrim").hidden = false; $("#drawer").hidden = false;
    $("#drawerClose").focus();
    const act = (fn, msg) => () => { fn(); i.timeline.push({ at: new Date().toISOString(), text: msg }); save(); renderQueue(); openDrawer(i.id, lastTrigger); toast(`${i.id}: ${msg}`); };
    const bind = (id, fn, msg) => { const el = document.getElementById(id); if (el) el.addEventListener("click", act(fn, msg)); };
    bind("dAssign", () => { i.assignee = "Sasi Kumar"; if (i.status === "Open") i.status = "In Progress"; }, "Assigned to Sasi Kumar");
    bind("dStart", () => { i.status = "In Progress"; }, "Work started");
    bind("dResolve", () => { i.status = "Resolved"; i.resolvedAt = new Date().toISOString(); }, "Resolved");
  }
  function closeDrawer() {
    $("#scrim").hidden = true; $("#drawer").hidden = true; drawerIncident = null;
    if (lastTrigger) lastTrigger.focus();
  }
  $("#queueBody").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open]"); if (btn) openDrawer(btn.dataset.open, btn);
  });
  $("#drawerClose").addEventListener("click", closeDrawer);
  $("#scrim").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeDrawer(); $("#createModal").hidden = true; } });

  /* ── Create incident ────────────────────────────────────── */
  $("#openCreate").addEventListener("click", () => { $("#createModal").hidden = false; $("#createForm").title.focus(); });
  $("#cancelCreate").addEventListener("click", () => { $("#createModal").hidden = true; });
  $("#createForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const description = String(f.get("description"));
    const t = L.triage(description);
    const inc = {
      id: `INC-${state.seq++}`, title: String(f.get("title")), description,
      reporter: String(f.get("reporter") || "Web form"), status: "Open", assignee: "",
      category: t.category, team: t.team, severity: t.severity,
      createdAt: new Date().toISOString(), resolvedAt: null,
      timeline: [{ at: new Date().toISOString(), text: `Created and AI-triaged as ${t.severity} ${t.category} → ${t.team} (${t.confidence}% confidence)` }],
    };
    state.incidents.unshift(inc); save(); renderQueue();
    $("#createModal").hidden = true; e.target.reset();
    toast(`${inc.id} created — AI triage: ${t.severity} ${t.category} → ${t.team}`);
    openDrawer(inc.id, $("#openCreate"));
  });

  /* ── AI Triage view ─────────────────────────────────────── */
  function renderTriage(text) {
    const t = L.triage(text);
    $("#triagePlaceholder").hidden = true;
    const body = $("#triageBody"); body.hidden = false;
    const kwRows = t.matchedKeywords.length
      ? t.matchedKeywords.map((k) => `<tr><td><span class="kw">${esc(k)}</span></td><td class="muted">${esc(t.category)} signal</td><td class="pts">+${k.includes(" ") ? 3 : 2}</td></tr>`).join("")
      : `<tr><td colspan="3" class="muted">No keywords matched — defaulted to Application Support at P3. Add impact words (users affected, outage, urgent) for a sharper verdict.</td></tr>`;
    const sevRows = t.severityEvidence.length
      ? t.severityEvidence.map((e) => `<tr><td><span class="badge sev-${e.level}">${e.level}</span></td><td class="muted">${e.hits.map(esc).join(", ")}</td><td class="pts">impact</td></tr>`).join("")
      : `<tr><td colspan="3" class="muted">No impact signals — severity defaulted to P3.</td></tr>`;
    body.innerHTML = `
      <div class="verdict-grid">
        <div class="verdict-cell"><div class="v-label">Category</div><div class="v-value">${esc(t.category)}</div></div>
        <div class="verdict-cell"><div class="v-label">Severity</div><div class="v-value"><span class="badge sev-${t.severity}">${t.severity}</span></div></div>
        <div class="verdict-cell"><div class="v-label">Owning team</div><div class="v-value" style="font-size:16px">${esc(t.team)}</div></div>
        <div class="verdict-cell"><div class="v-label">Response SLA</div><div class="v-value">${t.slaHours}h</div></div>
      </div>
      <div class="row gap" style="justify-content:space-between"><span class="muted">Confidence</span><b>${t.confidence}%</b></div>
      <div class="conf-bar" role="progressbar" aria-valuenow="${t.confidence}" aria-valuemin="0" aria-valuemax="100" aria-label="Triage confidence"><div class="conf-fill" style="width:${t.confidence}%"></div></div>
      <p>${esc(t.summary)}</p>
      <h3 style="margin:16px 0 0">Why — scoring breakdown</h3>
      <table class="kw-table">${kwRows}${sevRows}</table>
      ${t.alternatives.length ? `<p class="muted small">Also considered: ${t.alternatives.map((a) => `${esc(a.category)} (${a.score} pts)`).join(" · ")}</p>` : ""}
      <div class="row gap" style="margin-top:14px">
        <button class="btn btn-primary" id="triageCreate">Create incident from this</button>
      </div>`;
    $("#triageCreate").addEventListener("click", () => {
      const inc = {
        id: `INC-${state.seq++}`, title: text.slice(0, 72) + (text.length > 72 ? "…" : ""),
        description: text, reporter: "AI Triage", status: "Open", assignee: "",
        category: t.category, team: t.team, severity: t.severity,
        createdAt: new Date().toISOString(), resolvedAt: null,
        timeline: [{ at: new Date().toISOString(), text: `Created from AI Triage (${t.confidence}% confidence) → ${t.team}` }],
      };
      state.incidents.unshift(inc); save(); renderQueue();
      toast(`${inc.id} created and routed to ${t.team}`);
    });
  }
  $("#runTriage").addEventListener("click", () => {
    const text = $("#triageInput").value.trim();
    if (!text) { toast("Describe the incident first — even one sentence works."); return; }
    renderTriage(text);
  });
  const SAMPLES = [
    "Checkout broken — payment failing for many users, card declined at billing since 9 AM, urgent",
    "Database replication lag growing, sql queries timing out, dashboard degraded for many users",
    "Account locked after password reset, user cannot access vpn, needs help urgently",
  ];
  let sampleIdx = 0;
  $("#sampleTriage").addEventListener("click", () => {
    $("#triageInput").value = SAMPLES[sampleIdx++ % SAMPLES.length];
    renderTriage($("#triageInput").value);
  });
  document.querySelectorAll("[data-sample]").forEach((chip) =>
    chip.addEventListener("click", () => { $("#triageInput").value = chip.dataset.sample; renderTriage(chip.dataset.sample); }));

  /* ── Workflow studio ────────────────────────────────────── */
  function renderWorkflow(flashIdx = -1) {
    $("#steps").innerHTML = state.workflow.length ? state.workflow.map((s, idx) => `
      <li class="step ${idx === flashIdx ? "flash" : ""}">
        <span class="step-num">${idx + 1}</span>
        <div class="step-main"><b>${esc(s.type)}</b><small>${esc(STEP_DEFS[s.type])}</small></div>
        <div class="step-actions">
          <button class="icon-btn" data-move="-1" data-idx="${idx}" aria-label="Move ${esc(s.type)} up" ${idx === 0 ? "disabled" : ""}>↑</button>
          <button class="icon-btn" data-move="1" data-idx="${idx}" aria-label="Move ${esc(s.type)} down" ${idx === state.workflow.length - 1 ? "disabled" : ""}>↓</button>
          <button class="icon-btn" data-remove="${idx}" aria-label="Remove ${esc(s.type)}">✕</button>
        </div>
      </li>`).join("")
      : `<li class="empty"><p>No steps yet. Add Intake to start designing your agent workflow.</p></li>`;
    $("#stepPalette").innerHTML = Object.keys(STEP_DEFS)
      .map((t) => `<button class="chip" data-add="${t}">+ ${t}</button>`).join("");
    const v = L.validateWorkflow(state.workflow);
    $("#workflowWarn").hidden = v.valid;
    $("#workflowWarn").textContent = v.errors.join(" ");
    $("#runWorkflow").disabled = !v.valid;
  }
  $("#steps").addEventListener("click", (e) => {
    const move = e.target.closest("[data-move]"), remove = e.target.closest("[data-remove]");
    if (move) {
      const i = +move.dataset.idx, j = i + +move.dataset.move;
      [state.workflow[i], state.workflow[j]] = [state.workflow[j], state.workflow[i]];
      save(); renderWorkflow(j);
    } else if (remove) {
      const [gone] = state.workflow.splice(+remove.dataset.remove, 1);
      save(); renderWorkflow(); toast(`${gone.type} step removed`);
    }
  });
  $("#stepPalette").addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]"); if (!add) return;
    state.workflow.push({ type: add.dataset.add });
    save(); renderWorkflow(state.workflow.length - 1);
    toast(`${add.dataset.add} step added`);
  });

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  $("#runWorkflow").addEventListener("click", async () => {
    const target = state.incidents.find((i) => i.status !== "Resolved") || state.incidents[0];
    if (!target) { toast("Create an incident first — the workflow needs one to operate on."); return; }
    const btn = $("#runWorkflow"); btn.disabled = true; btn.textContent = "Running…";
    state.runs++; save();
    $("#runMeta").textContent = `Run #${state.runs} · operating on ${target.id} — ${target.title}`;
    const log = $("#runLog"); log.innerHTML = "";
    const verdict = L.triage(target.description);
    const messages = {
      Intake: `Captured ${target.id} from queue, normalised fields, dedupe check passed`,
      Classify: `AI triage → ${verdict.category}, ${verdict.severity}, ${verdict.team} (${verdict.confidence}% confidence, keywords: ${verdict.matchedKeywords.join(", ") || "none"})`,
      Assign: `Routed to ${target.team}; on-call engineer paged with context pack`,
      Notify: `Reporter acknowledged with ${L.SLA_HOURS[target.severity]}h SLA commitment; team channel updated`,
      Escalate: `SLA watch armed — duty manager paged if ${target.id} turns at-risk`,
      Resolve: `Fix verification checklist attached; auto-close on reporter confirmation`,
    };
    for (const step of state.workflow) {
      const li = document.createElement("li");
      li.className = "running";
      li.innerHTML = `<span class="spin" aria-hidden="true">◌</span> <b>${esc(step.type)}</b> — executing…`;
      log.appendChild(li);
      await wait(650);
      li.className = "done";
      li.innerHTML = `✓ <b>${esc(step.type)}</b> — ${esc(messages[step.type])}`;
    }
    target.timeline.push({ at: new Date().toISOString(), text: `Agent workflow run #${state.runs} completed (${state.workflow.map((s) => s.type).join(" → ")})` });
    if (target.status === "Open") target.status = "In Progress";
    save(); renderQueue();
    btn.disabled = false; btn.textContent = "▶ Run workflow";
    toast(`Workflow run #${state.runs} completed on ${target.id}`);
  });

  /* ── Analytics ──────────────────────────────────────────── */
  function bars(data, colors) {
    const max = Math.max(1, ...Object.values(data));
    return Object.entries(data).map(([label, value]) => `
      <div class="bar-row"><span>${esc(label)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(value / max) * 100}%;background:${colors[label] || "var(--teal)"}"></div></div>
        <b>${value}</b></div>`).join("") || '<p class="muted">No data yet — incidents you create will populate this chart.</p>';
  }
  function renderAnalytics() {
    const s = L.computeStats(state.incidents);
    $("#kpisAnalytics").innerHTML = kpiHTML(s);
    $("#chartSeverity").innerHTML = bars(s.bySeverity, { P1: "var(--red)", P2: "var(--amber)", P3: "var(--blue)", P4: "var(--faint)" });
    $("#chartCategory").innerHTML = bars(Object.fromEntries(Object.entries(s.byCategory).sort((a, b) => b[1] - a[1])), {});
    const r = 52, circ = 2 * Math.PI * r, filled = circ * (s.slaCompliance / 100);
    $("#chartSla").innerHTML = `
      <div class="donut-wrap">
        <svg width="130" height="130" viewBox="0 0 130 130" role="img" aria-label="SLA compliance ${s.slaCompliance} percent">
          <circle cx="65" cy="65" r="${r}" fill="none" stroke="#1E2C42" stroke-width="13"/>
          <circle cx="65" cy="65" r="${r}" fill="none" stroke="var(--teal)" stroke-width="13" stroke-linecap="round"
            stroke-dasharray="${filled} ${circ}" transform="rotate(-90 65 65)"/>
          <text x="65" y="72" text-anchor="middle" fill="var(--text)" font-size="24" font-weight="800">${s.slaCompliance}%</text>
        </svg>
        <p class="muted">${s.resolved} resolved, ${s.breached} breached.<br>Every P1 carries a 1h response SLA; P2 4h, P3 24h, P4 72h.</p>
      </div>`;
    $("#chartMttr").innerHTML = `
      <div class="big-metric">${s.mttrHours}h</div>
      <p class="muted">Mean time to resolve across ${s.resolved} resolved incidents. AI triage + workflow automation is how this number comes down: classify in seconds, assign instantly, notify automatically.</p>`;
  }

  $("#resetData").addEventListener("click", () => {
    state = seed(); save(); renderQueue(); renderWorkflow(); renderAnalytics();
    toast("Demo data reset to the seeded queue");
  });

  renderQueue();
  renderWorkflow();
  renderAnalytics();
})();
