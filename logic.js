/* OpsMind AI — pure triage / scoring / SLA logic.
   Transparent rule + keyword scoring: every point is explainable in the UI.
   Works in the browser (window.OpsLogic) and in Node (module.exports) for tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.OpsLogic = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CATEGORIES = {
    Network:   { team: "Network Operations", keywords: ["network","vpn","dns","latency","packet","bandwidth","wifi","connectivity","timeout","gateway","proxy","firewall"] },
    Database:  { team: "Data Platform",      keywords: ["database","db","sql","query","replication","deadlock","postgres","mysql","mongo","table","index","migration"] },
    Security:  { team: "Security & Trust",   keywords: ["security","breach","phishing","password","unauthorized","vulnerability","malware","suspicious","login attempts","mfa","token leak","ransomware"] },
    Payments:  { team: "Payments",           keywords: ["payment","checkout","billing","invoice","refund","upi","card declined","transaction","charge","subscription"] },
    Application:{ team: "Application Support",keywords: ["crash","error 500","bug","ui","button","page blank","app freezes","exception","stack trace","feature broken","upload fails"] },
    Infrastructure:{ team: "Cloud Infrastructure", keywords: ["server down","cpu","memory","disk full","kubernetes","pod","deployment","container","outage","region","scaling","instance"] },
    Access:    { team: "IT Helpdesk",        keywords: ["access","permission","account locked","reset","onboarding","laptop","vpn access","license","provision"] },
  };

  const SEVERITY_SIGNALS = [
    { level: "P1", weight: 50, words: ["outage","down for all","all users","data loss","breach","ransomware","production down","sev1","critical","revenue loss","cannot login at all"] },
    { level: "P2", weight: 30, words: ["many users","degraded","intermittent","slow for everyone","payment failing","checkout broken","urgent","escalated","vip customer"] },
    { level: "P3", weight: 15, words: ["some users","workaround","occasionally","minor","single team","delayed"] },
    { level: "P4", weight: 5,  words: ["question","how to","request","cosmetic","typo","when convenient","feature request"] },
  ];

  const SLA_HOURS = { P1: 1, P2: 4, P3: 24, P4: 72 };
  const SEVERITY_ORDER = ["P1", "P2", "P3", "P4"];

  function normalize(text) {
    return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  /** Score every category against the text; returns ranked matches with evidence. */
  function scoreCategories(text) {
    const t = normalize(text);
    return Object.entries(CATEGORIES)
      .map(([category, cfg]) => {
        const matched = cfg.keywords.filter((k) => t.includes(k));
        // Longer (more specific) keyword hits count for more.
        const score = matched.reduce((sum, k) => sum + (k.includes(" ") ? 3 : 2), 0);
        return { category, team: cfg.team, score, matched };
      })
      .sort((a, b) => b.score - a.score || a.category.localeCompare(b.category));
  }

  /** Severity from impact signals; defaults to P3 when nothing matches. */
  function scoreSeverity(text) {
    const t = normalize(text);
    let best = null;
    const evidence = [];
    for (const sig of SEVERITY_SIGNALS) {
      const hits = sig.words.filter((w) => t.includes(w));
      if (hits.length) {
        evidence.push({ level: sig.level, hits });
        if (!best || sig.weight > best.weight) best = { level: sig.level, weight: sig.weight, hits };
      }
    }
    return { severity: best ? best.level : "P3", evidence, defaulted: !best };
  }

  /**
   * Full AI-triage verdict for a free-text incident description.
   * Confidence is derived from how decisively the top category won.
   */
  function triage(description) {
    const ranked = scoreCategories(description);
    const top = ranked[0];
    const runnerUp = ranked[1] || { score: 0 };
    const sev = scoreSeverity(description);
    const category = top.score > 0 ? top.category : "Application";
    const team = top.score > 0 ? top.team : CATEGORIES.Application.team;
    const margin = top.score - runnerUp.score;
    const confidence = top.score === 0 ? 35
      : Math.min(97, 55 + margin * 8 + Math.min(top.matched.length, 4) * 4);
    return {
      category,
      team,
      severity: sev.severity,
      slaHours: SLA_HOURS[sev.severity],
      confidence,
      matchedKeywords: top.score > 0 ? top.matched : [],
      severityEvidence: sev.evidence,
      severityDefaulted: sev.defaulted,
      alternatives: ranked.slice(1, 3).filter((r) => r.score > 0)
        .map((r) => ({ category: r.category, score: r.score })),
      summary: `${category} incident for ${team}; ${sev.severity} with a ${SLA_HOURS[sev.severity]}h response SLA.`,
    };
  }

  function slaDeadline(createdAtISO, severity) {
    const start = new Date(createdAtISO).getTime();
    return new Date(start + (SLA_HOURS[severity] || 24) * 3600 * 1000).toISOString();
  }

  /** SLA state at a given moment: "met" | "at-risk" | "breached" | "open". */
  function slaStatus(incident, nowISO) {
    const now = new Date(nowISO || Date.now()).getTime();
    const deadline = new Date(slaDeadline(incident.createdAt, incident.severity)).getTime();
    if (incident.status === "Resolved") {
      const resolvedAt = incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : now;
      return resolvedAt <= deadline ? "met" : "breached";
    }
    if (now > deadline) return "breached";
    if (deadline - now < (SLA_HOURS[incident.severity] || 24) * 3600 * 1000 * 0.25) return "at-risk";
    return "open";
  }

  function filterIncidents(incidents, { query = "", severity = "All", status = "All", category = "All" } = {}) {
    const q = normalize(query);
    return incidents.filter((i) =>
      (severity === "All" || i.severity === severity) &&
      (status === "All" || i.status === status) &&
      (category === "All" || i.category === category) &&
      (!q || normalize(`${i.id} ${i.title} ${i.description} ${i.team} ${i.assignee || ""}`).includes(q)));
  }

  function computeStats(incidents, nowISO) {
    const open = incidents.filter((i) => i.status !== "Resolved");
    const resolved = incidents.filter((i) => i.status === "Resolved");
    const bySeverity = Object.fromEntries(SEVERITY_ORDER.map((s) => [s, incidents.filter((i) => i.severity === s).length]));
    const byCategory = {};
    for (const i of incidents) byCategory[i.category] = (byCategory[i.category] || 0) + 1;
    const slaTracked = incidents.filter((i) => i.status === "Resolved" || slaStatus(i, nowISO) === "breached");
    const slaMet = slaTracked.filter((i) => slaStatus(i, nowISO) === "met").length;
    const mttrHours = resolved.length
      ? resolved.reduce((sum, i) => sum + (new Date(i.resolvedAt || i.createdAt) - new Date(i.createdAt)) / 3600000, 0) / resolved.length
      : 0;
    return {
      total: incidents.length,
      open: open.length,
      critical: open.filter((i) => i.severity === "P1").length,
      resolved: resolved.length,
      bySeverity,
      byCategory,
      slaCompliance: slaTracked.length ? Math.round((slaMet / slaTracked.length) * 100) : 100,
      mttrHours: Math.round(mttrHours * 10) / 10,
      breached: incidents.filter((i) => slaStatus(i, nowISO) === "breached").length,
    };
  }

  /** Validate a workflow definition before it is allowed to run. */
  function validateWorkflow(steps) {
    const errors = [];
    if (!Array.isArray(steps) || steps.length === 0) errors.push("Workflow needs at least one step.");
    const types = (steps || []).map((s) => s.type);
    if (steps && steps.length && types[0] !== "Intake") errors.push("First step should be Intake so every run starts from a captured incident.");
    if (new Set(types).size !== types.length && types.filter((t) => t === "Resolve").length > 1)
      errors.push("A workflow can resolve only once.");
    return { valid: errors.length === 0, errors };
  }

  return { CATEGORIES, SLA_HOURS, SEVERITY_ORDER, normalize, scoreCategories, scoreSeverity,
           triage, slaDeadline, slaStatus, filterIncidents, computeStats, validateWorkflow };
});
