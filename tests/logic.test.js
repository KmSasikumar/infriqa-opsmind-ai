const { test } = require("node:test");
const assert = require("node:assert/strict");
const L = require("../logic.js");

test("triage: production outage routes to Infrastructure/P1 with 1h SLA", () => {
  const r = L.triage("Production down: kubernetes pods crashing, server down for all users, complete outage");
  assert.equal(r.category, "Infrastructure");
  assert.equal(r.team, "Cloud Infrastructure");
  assert.equal(r.severity, "P1");
  assert.equal(r.slaHours, 1);
  assert.ok(r.confidence >= 55 && r.confidence <= 97);
  assert.ok(r.matchedKeywords.length >= 2);
});

test("triage: phishing report routes to Security & Trust", () => {
  const r = L.triage("Suspicious phishing email asking staff to reset password, possible unauthorized login attempts");
  assert.equal(r.category, "Security");
  assert.equal(r.team, "Security & Trust");
});

test("triage: checkout failures route to Payments at P2", () => {
  const r = L.triage("Checkout broken, payment failing for many users, card declined at billing");
  assert.equal(r.category, "Payments");
  assert.equal(r.severity, "P2");
  assert.equal(r.slaHours, 4);
});

test("triage: vague text defaults safely with low confidence", () => {
  const r = L.triage("something feels off today");
  assert.equal(r.category, "Application");
  assert.equal(r.severity, "P3");
  assert.equal(r.severityDefaulted, true);
  assert.equal(r.confidence, 35);
});

test("triage: cosmetic request is P4 / 72h SLA", () => {
  const r = L.triage("Cosmetic typo on the settings page, fix when convenient");
  assert.equal(r.severity, "P4");
  assert.equal(r.slaHours, 72);
});

test("slaDeadline adds the severity window", () => {
  assert.equal(L.slaDeadline("2026-12-19T00:00:00.000Z", "P2"), "2026-12-19T04:00:00.000Z");
  assert.equal(L.slaDeadline("2026-12-19T00:00:00.000Z", "P4"), "2026-12-22T00:00:00.000Z");
});

test("slaStatus: met, breached, at-risk and open", () => {
  const base = { createdAt: "2026-12-19T00:00:00.000Z", severity: "P2", status: "Open" };
  assert.equal(L.slaStatus(base, "2026-12-19T01:00:00.000Z"), "open");
  assert.equal(L.slaStatus(base, "2026-12-19T03:30:00.000Z"), "at-risk");
  assert.equal(L.slaStatus(base, "2026-12-19T05:00:00.000Z"), "breached");
  assert.equal(L.slaStatus({ ...base, status: "Resolved", resolvedAt: "2026-12-19T02:00:00.000Z" }), "met");
  assert.equal(L.slaStatus({ ...base, status: "Resolved", resolvedAt: "2026-12-19T09:00:00.000Z" }), "breached");
});

test("filterIncidents combines query + severity + status", () => {
  const rows = [
    { id: "INC-1", title: "VPN latency", description: "slow", team: "Network Operations", severity: "P2", status: "Open", category: "Network", assignee: "Asha" },
    { id: "INC-2", title: "VPN down", description: "outage", team: "Network Operations", severity: "P1", status: "Resolved", category: "Network", assignee: "Ravi" },
    { id: "INC-3", title: "Invoice wrong", description: "billing", team: "Payments", severity: "P3", status: "Open", category: "Payments", assignee: "" },
  ];
  assert.deepEqual(L.filterIncidents(rows, { query: "vpn", status: "Open" }).map((r) => r.id), ["INC-1"]);
  assert.deepEqual(L.filterIncidents(rows, { severity: "P1" }).map((r) => r.id), ["INC-2"]);
  assert.equal(L.filterIncidents(rows, {}).length, 3);
});

test("computeStats: counts, SLA compliance and MTTR", () => {
  const rows = [
    { id: "INC-1", severity: "P1", category: "Network", status: "Resolved", createdAt: "2026-12-19T00:00:00.000Z", resolvedAt: "2026-12-19T00:30:00.000Z" },
    { id: "INC-2", severity: "P3", category: "Payments", status: "Resolved", createdAt: "2026-12-18T00:00:00.000Z", resolvedAt: "2026-12-19T12:00:00.000Z" },
    { id: "INC-3", severity: "P1", category: "Network", status: "Open", createdAt: "2026-12-19T00:00:00.000Z" },
  ];
  const s = L.computeStats(rows, "2026-12-19T00:30:00.000Z");
  assert.equal(s.total, 3);
  assert.equal(s.open, 1);
  assert.equal(s.critical, 1);
  assert.equal(s.bySeverity.P1, 2);
  assert.equal(s.byCategory.Network, 2);
  assert.equal(s.slaCompliance, 50); // INC-1 met, INC-2 breached
  assert.equal(s.mttrHours, 18.3);   // (0.5 + 36) / 2
});

test("validateWorkflow enforces Intake-first and single Resolve", () => {
  assert.equal(L.validateWorkflow([{ type: "Intake" }, { type: "Classify" }, { type: "Resolve" }]).valid, true);
  assert.equal(L.validateWorkflow([{ type: "Classify" }]).valid, false);
  assert.equal(L.validateWorkflow([]).valid, false);
  assert.equal(L.validateWorkflow([{ type: "Intake" }, { type: "Resolve" }, { type: "Resolve" }]).valid, false);
});
