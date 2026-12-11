// Investments overview: value by type (donut), what's coming up, every investment grouped by type.
import { api } from "../api.js";
import { info } from "../help.js";
import { donutChart } from "../charts.js";
import { masters, active, invalidateMasters } from "../state.js";
import { $, $$, dateLabel, esc, modal, money, options, toast, todayISO } from "../util.js";

// Types (built-in and your own) come from the server; `color` is a key into the --t-* colours.
export const typeColor = (c) => `var(--t-${c || "other"})`;
export const typeChip = (label, color) => `<span class="type-chip"><i style="background:${typeColor(color)}"></i>${esc(label)}</span>`;
export const gainCls = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
export const pct = (v) => (v === null || v === undefined ? "" : `${v > 0 ? "+" : ""}${Number(v).toFixed(2)}%`);
/** gain % as a coloured pill: green ▲ for a gain, red ▼ for a loss (same look as the Dashboard) */
export const gainPill = (v) => (v === null || v === undefined ? "—"
  : `<span class="delta-pill ${v < 0 ? "up" : "down"}">${v < 0 ? "▼" : "▲"} ${Math.abs(Number(v)).toFixed(2)}%</span>`);

export async function render() {
  const d = await api.investments();
  const view = $("#view");
  const t = d.totals;
  const gainPct = t.invested ? (t.gain * 100) / t.invested : null;
  const open = d.items.filter((i) => !i.closed);
  const closed = d.items.filter((i) => i.closed);

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Investments</h1>
      </div>
      <div class="toolbar">
        <button class="btn btn-primary" id="new-inv">+ Investment</button>
      </div>
    </div>

    <div class="grid grid-3">
      ${kpi("Invested", money(t.invested), "var(--invest)", "")}
      ${kpi("Gain", `<span class="${gainCls(t.gain)}">${money(t.gain, { sign: true })}</span>${gainPct === null ? "" : gainPill(gainPct)}`,
            "var(--income)", "", "gain_pct")}
      ${kpi("Current value", money(t.value), "var(--net)", "", "current_value")}
    </div>

    <div class="grid grid-main" style="margin-top:16px">
      <section class="panel">
        <div class="panel-head"><h2>Portfolio</h2><span class="small inv-hint">Click a type to see its investments</span></div>
        <div class="panel-body" id="inv-donut"></div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Upcoming dues &amp; payouts</h2><span class="small faint">next 30 days</span></div>
        <div class="panel-body">${upcoming(d.upcoming)}</div>
      </section>
    </div>

    <section class="panel" style="margin-top:16px" id="inv-detail"></section>
    ${closed.length ? `<details class="panel" style="margin-top:16px" id="closed-box" ${closedView.open ? "open" : ""}>
      <summary class="panel-pad" style="cursor:pointer"><b>Closed</b> <span class="faint small">| ${closed.length}</span></summary>
      ${closedBar(closed)}
      <div style="padding-bottom:6px" id="closed-list"></div></details>` : ""}`;

  donutChart($("#inv-donut"), d.by_type.map((x) => ({
    label: x.label, value: x.value, color: typeColor(x.color),
    sub: `${x.count} investment${x.count === 1 ? "" : "s"} | ${money(x.invested)} invested`, type: x.type,
  })), { centerLabel: "Total value", onClick: (x) => showDetail(String(x.type) === shown ? null : String(x.type), true) });

  // Only "Portfolio" shows at first; clicking a type opens its investments below (click it again, or ✕, to close).
  // The open type is kept while you move around the app (this browser tab only).
  let shown = null;
  try { shown = sessionStorage.getItem("inv-detail"); } catch { /* not kept */ }
  if (shown && !open.some((i) => String(i.type) === shown)) shown = null;
  function showDetail(sel, scroll = false) {
    shown = sel;
    try { sel ? sessionStorage.setItem("inv-detail", sel) : sessionStorage.removeItem("inv-detail"); } catch { /* not kept */ }
    const box = $("#inv-detail");
    $$("#inv-donut .dl-row").forEach((r, idx) => r.classList.toggle("sel", String(d.by_type[idx]?.type) === sel));
    const ty = sel && d.by_type.find((x) => String(x.type) === sel);
    box.hidden = !ty;                         // nothing picked: only the Portfolio panel's hint shows
    if (!ty) { box.innerHTML = ""; return; }
    const list = open.filter((i) => String(i.type) === sel);
    const n = list.length;
    const value = list.reduce((a, i) => a + (i.value || 0), 0);
    box.innerHTML = `<div class="inv-detail-bar" style="--tc:${typeColor(ty.color)}">
        <h2><i></i>${esc(ty.label)}<span class="inv-detail-count">${n} ${n === 1 ? "investment" : "investments"}</span></h2>
        <span class="inv-detail-total"><small>Total value ${info(`val_${list[0]?.works_like || "other"}`)}</small>${money(value)}</span>
        <button type="button" class="btn btn-sm btn-icon" id="inv-close" aria-label="Close" title="Close">✕</button>
      </div>
      <div class="panel-body" style="padding:12px 0 4px">${table(list, d.by_type, true)}</div>`;
    $("#inv-close").addEventListener("click", () => showDetail(null));
    if (scroll && sel) box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  showDetail(shown);
  if (closed.length) bindClosed(closed);
  $("#new-inv").addEventListener("click", async () => {
    const created = await investmentForm();
    if (created) location.hash = `#/investment/${created.account.id}`;
  });
}

function kpi(label, value, color, foot, help) {
  return `<div class="panel kpi">
    <div class="kpi-label"><span class="dot" style="background:${color}"></span>${esc(label)}${help ? info(help) : ""}</div>
    <div class="kpi-value">${value}</div>
    <div class="kpi-foot">${foot}</div>
  </div>`;
}

function upcoming(list) {
  if (!list.length) return `<div class="empty small" style="padding:24px 0">Nothing due in the next 30 days</div>`;
  const what = (u) => ({
    maturity: "Matures",
    payout_due: "Interest due | record it",
    payout: "Interest payout",
    rd_missed: `${u.count} instalment${u.count === 1 ? "" : "s"} not recorded`,
    rd_due: "Instalment due",
  }[u.kind]);
  const today = todayISO();
  return upList(list.map((u) => {
    const late = u.kind !== "rd_missed" && u.date && u.date < today;   // date already passed: overdue, in red
    return `
    <a class="up-row" href="#/investment/${u.id}">
      <span class="up-date ${late ? "late" : ["payout_due", "rd_missed"].includes(u.kind) ? "due" : ""}">${u.kind === "rd_missed" ? "Now" : esc(dateLabel(u.date))}</span>
      <span><span class="cell-main">${esc(u.name)}</span><div class="cell-sub">${late ? '<b class="c-expense">Overdue</b> | ' : ""}${esc(what(u))}</div></span>
      <span class="amt num">${money(u.amount)}</span>
    </a>`;
  }));
}

// "Upcoming dues & payouts" shows the first few rows; "Show N more" opens the rest (Investments page and Dashboard).
const UP_FIRST = 6;
export function upList(rows) {
  const extra = rows.length - UP_FIRST;
  return `<div class="up-list">${rows.map((r, i) => (i >= UP_FIRST ? r.replace('class="up-row', 'class="up-row up-extra') : r)).join("")}</div>
    ${extra > 0 ? `<button type="button" class="btn btn-sm btn-ghost up-more" data-more="${extra}">Show ${extra} more</button>` : ""}`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.(".up-more");
  if (!b) return;
  const list = b.previousElementSibling, all = list.classList.toggle("all");
  b.textContent = all ? "Show less" : `Show ${b.dataset.more} more`;
});

// ------------------------------------------------------------------ the Closed list: filter by type, financial year, name

const cf = { type: "", fy: "", q: "" };             // kept while you move around the app
// coming back from a closed investment's page: Closed stays open, at the one you opened
const closedView = { open: false, last: null };
/** The Indian financial year (April-March) a date falls in: "2025-26". */
const fyOf = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };

function closedBar(closed) {
  const types = {};
  closed.forEach((i) => { (types[i.type] ||= { label: i.type_label, n: 0 }).n++; });
  const fys = [...new Set(closed.filter((i) => i.closed_on).map((i) => fyOf(i.closed_on)))].sort().reverse();
  const nowFy = fyOf(todayISO());
  if (cf.type && !types[cf.type]) cf.type = "";
  if (cf.fy && !fys.includes(cf.fy)) cf.fy = "";
  return `<div class="cl-bar">
    <div class="seg cl-types" role="radiogroup" aria-label="Type">
      <button type="button" data-cl-type="" class="${cf.type ? "" : "on"}">All <span>${closed.length}</span></button>
      ${Object.entries(types).map(([t, v]) => `<button type="button" data-cl-type="${esc(t)}" class="${cf.type === t ? "on" : ""}">${esc(v.label)} <span>${v.n}</span></button>`).join("")}
    </div>
    <select id="cl-fy" aria-label="Closed in">
      <option value="">Closed in: any time</option>
      ${fys.map((f) => `<option value="${f}" ${cf.fy === f ? "selected" : ""}>FY ${f}${f === nowFy ? " (this year)" : ""}</option>`).join("")}
    </select>
    <input id="cl-q" class="cl-search" placeholder="Search name or bank" value="${esc(cf.q)}" autocomplete="off">
  </div>`;
}

function bindClosed(closed) {
  const draw = () => {
    const q = cf.q.trim().toLowerCase();
    const list = closed.filter((i) => (!cf.type || String(i.type) === cf.type)
      && (!cf.fy || (i.closed_on && fyOf(i.closed_on) === cf.fy))
      && (!q || `${i.name} ${i.institution || ""}`.toLowerCase().includes(q)));
    $("#closed-list").innerHTML = list.length ? table(list, null, false, true)
      : `<div class="empty small faint" style="padding:22px">No closed investments match.</div>`;
    $$("#closed-list .inv-grp-head").forEach((h) => h.addEventListener("click", () => {
      const isOpen = h.getAttribute("aria-expanded") !== "false";
      h.setAttribute("aria-expanded", String(!isOpen));
      h.parentElement.classList.toggle("collapsed", isOpen);
    }));
  };
  $$("[data-cl-type]").forEach((b) => b.addEventListener("click", () => {
    cf.type = b.dataset.clType;
    $$("[data-cl-type]").forEach((x) => x.classList.toggle("on", x === b));
    draw();
  }));
  $("#cl-fy").addEventListener("change", (e) => { cf.fy = e.target.value; draw(); });
  $("#cl-q").addEventListener("input", (e) => { cf.q = e.target.value; draw(); });
  draw();
  const box = $("#closed-box");
  box.addEventListener("toggle", () => { closedView.open = box.open; });
  $("#closed-list").addEventListener("click", (e) => {
    const a = e.target.closest("a.inv-row");
    if (a) closedView.last = a.getAttribute("href");
  });
  // back from that investment: bring it into view (after the page has finished scrolling to the top)
  if (closedView.open && closedView.last) {
    const row = $(`#closed-list a.inv-row[href="${closedView.last}"]`);
    if (row) requestAnimationFrame(() => row.scrollIntoView({ block: "center" }));
    closedView.last = null;                            // only on the way back, not on every visit
  }
}

/** How long it was held: "11 mo", "1 yr 11 mo", "4 yrs". */
function heldFor(from, to) {
  if (!from || !to || to < from) return "";
  const a = new Date(from), b = new Date(to);
  let mo = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (b.getDate() < a.getDate()) mo--;
  if (mo < 1) return "under a month";
  const y = Math.floor(mo / 12), m = mo % 12;
  return [y && `${y} ${y > 1 ? "yrs" : "yr"}`, m && `${m} mo`].filter(Boolean).join(" ");
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;

// single: one type is open (its name is the panel's heading), so the card's header carries only the column names and totals
// done: the Closed list - what was put in, what came back, and the closing date
function table(items, byType, single = false, done = false) {
  if (!items.length) {
    return `<div class="empty"><div class="big">◔</div><p>No investments yet.</p>
      <p class="small faint">Add your stocks account, FD, RD, PPF, gold coins or silver bars to see them here.</p></div>`;
  }
  const order = byType ? byType.map((t) => t.type) : [];
  const groups = {};
  items.forEach((i) => (groups[i.type] ||= []).push(i));
  const types = [...order, ...items.map((i) => i.type)].filter((t, i, a) => groups[t] && a.indexOf(t) === i);
  const gain = (v, p) => (v === null || v === undefined ? `<span class="faint">—</span>`
    : `<span class="${gainCls(v)}">${money(v, { sign: true })}</span>${p !== undefined && p !== null ? `<small>${pct(p)}</small>` : ""}`);
  const sub = (i) => [
    i.institution && esc(i.institution),
    i.instalment && `${money(i.instalment)}/month`,
    i.next_due && `next due ${esc(dateLabel(i.next_due))}`,
    // every instalment paid: say so; once matured, prompt to close it
    i.all_paid && (i.maturity_date && i.maturity_date <= todayISO()
      ? `<span class="inv-matured" title="Use Close on its page to record the money received">matured | close it</span>`
      : "all instalments paid"),
    i.maturity_date && !(i.all_paid && i.maturity_date <= todayISO()) && !i.closed
      && `${i.works_like === "chitty" ? "ends" : "matures"} ${esc(dateLabel(i.maturity_date))}`,
    i.rate && `${i.rate}%`,
  ].filter(Boolean).join(" | ");
  const put = (i) => (done ? i.paid_in : i.invested), back = (i) => (done ? i.received : i.value);
  const row = (i) => `<a class="inv-row inv-grid" href="#/investment/${i.id}">
      <span class="inv-name"><span class="cell-main">${esc(i.name)}</span>${sub(i) ? `<span class="cell-sub">${sub(i)}</span>` : ""}</span>
      <span class="num hide-sm">${money(put(i))}</span>
      <span class="num inv-val"><b>${back(i) === null || back(i) === undefined ? `<span class="faint">—</span>` : money(back(i))}</b><small class="show-sm ${gainCls(i.gain)}">${i.gain ? money(i.gain, { sign: true }) : ""}</small></span>
      <span class="num hide-sm">${gain(i.gain, i.gain_pct ?? (i.gain && put(i) ? Math.round(i.gain * 10000 / put(i)) / 100 : null))}</span>
      ${done ? `<span class="hide-sm small muted inv-date inv-period" title="${i.since ? `${esc(dateLabel(i.since))} to ` : ""}${i.closed_on ? esc(dateLabel(i.closed_on)) : ""}">${i.closed_on
          ? `<b>${i.since ? `${monYear(i.since)} – ` : ""}${monYear(i.closed_on)}</b><span>${heldFor(i.since, i.closed_on)}</span>` : ""}</span>`
        : `<span class="hide-sm small muted inv-date"${i.since ? ` title="First invested on ${esc(dateLabel(i.since))}"` : ""}>${i.since ? esc(dateLabel(i.since)) : ""}</span>`}
    </a>`;
  // The card's header uses the same columns as its rows: each column's name sits above the type's total for it.
  const groupHtml = (t) => {
    const list = groups[t], first = list[0];
    const sum = (k) => list.reduce((a, i) => a + (i[k] || 0), 0);
    const g = sum("gain");
    return `<section class="inv-grp" ${byType ? `id="grp-${t}"` : ""} style="--tc:${typeColor(first.color)}">
      <${single ? "div" : "button type=\"button\""} class="inv-grp-head inv-grid${single ? " fixed" : ""}" aria-expanded="true">
        ${single ? `<span class="inv-grp-cnt"><small>Investment</small></span>`
          : `<span class="inv-grp-title"><i></i><span class="inv-grp-name">${esc(first.type_label)}</span><span class="inv-grp-count">${list.length}</span>
          <span class="chev" aria-hidden="true">⌄</span></span>`}
        <span class="num hide-sm"><small>Invested</small>${money(sum(done ? "paid_in" : "invested"))}</span>
        <span class="num inv-val"><small>${done ? "Received" : "Value"}</small><b>${money(sum(done ? "received" : "value"))}</b></span>
        <span class="num hide-sm ${gainCls(g)}"><small>Gain</small>${money(g, { sign: true })}</span>
        <span class="hide-sm inv-date"><small>${done ? "Period" : "Invested on"}</small></span>
      </${single ? "div" : "button"}>
      <div class="inv-rows">${list.map(row).join("")}</div>
    </section>`;
  };
  return `<div class="inv-list">${types.map(groupHtml).join("")}</div>`;
}

// ------------------------------------------------------------------ new / edit investment form

// Each field lists the calculations ("works like" codes) it appears for.
export const BROKERS = ["Zerodha", "Upstox", "Interactive Brokers"];
const HELD_AT = ["fd", "rd", "ppf"];

function fieldDefs(d, banks, bankAccounts, isNew, payAccounts) {
  const val = (k) => esc(d[k] ?? "");
  const inst = d.institution || "";
  const custom = inst && !BROKERS.includes(inst);
  const years = d.term_months ? Math.floor(d.term_months / 12) : "";
  const months = d.term_months ? d.term_months % 12 : "";
  const heldList = bankAccounts.filter((b) => b.active || b.id === d.held_at_account_id);
  return [
    { name: "broker", types: "share", label: "Broker", full: true,
      html: `<select name="institution" id="inv-broker">${["", ...BROKERS].map((b) =>
        `<option value="${esc(b)}" ${b === inst ? "selected" : ""}>${b ? esc(b) : "Choose…"}</option>`).join("")}
        <option value="__other" ${custom ? "selected" : ""}>Other…</option></select>
        <input name="institution_other" id="inv-broker-other" maxlength="80" placeholder="Broker name" value="${custom ? esc(inst) : ""}"
          class="${custom ? "" : "hidden"}" style="margin-top:6px">` },
    { name: "held_at", types: HELD_AT.join(" "), label: { ppf: "PPF Account With", _: "Bank Account" },
      hint: heldList.length ? (!d.held_at_account_id && inst ? `Earlier you typed “${inst}”: choose the account it's with.` : "")
        : "Add your bank account in Cash & Credit first, then choose it here.",
      html: `<select name="held_at_account_id">${options(heldList, d.held_at_account_id, { placeholder: heldList.length ? "Choose…" : "No bank accounts yet" })}</select>` },
    { name: "institution", types: "chitty other", full: true,
      label: { gold: "Where It's Kept", silver: "Where It's Kept", chitty: "Company / Organiser", _: "Institution / Platform" },
      html: `<input name="institution" maxlength="80" value="${BROKERS.includes(inst) ? "" : esc(inst)}">` },
    { name: "amount", types: "fd rd goldtree chitty", req: "fd rd goldtree chitty",
      label: { fd: "Deposit Amount (₹)", rd: "Monthly Instalment (₹)", chitty: "Monthly Instalment (₹)", goldtree: "Monthly Amount (₹)" },
      html: `<input name="amount" inputmode="decimal" value="${val("amount")}">` },
    { name: "rate", types: "fd rd ppf", req: "fd rd", label: "Interest Rate (% a year)", html: `<input name="rate" inputmode="decimal" value="${val("rate")}" placeholder="e.g. 7.1">` },
    { name: "start_date", types: "fd rd ppf goldtree chitty", req: "fd rd ppf goldtree chitty", label: { ppf: "Account Opened On", _: "Start Date" },
      html: `<input type="date" name="start_date" value="${val("start_date")}" data-recalc>` },
    { name: "tenure", types: "fd rd goldtree chitty", req: "fd rd goldtree chitty", label: "Tenure",
      hint: { rd: "An RD runs for whole months", goldtree: "Usually 11 or 12 months", chitty: "Number of instalments, e.g. 3 years 4 months = 40", _: "Any mix, e.g. 1 year 1 month 4 days, or just 400 days" },
      html: `<div class="tenure" id="inv-tenure">
        <label><input name="term_years" inputmode="numeric" value="${years}" placeholder="0" aria-label="Years" data-recalc><span class="u">years</span></label>
        <label><input name="term_months" inputmode="numeric" value="${months}" placeholder="0" aria-label="Months" data-recalc><span class="u">months</span></label>
        <label data-days><input name="term_days" inputmode="numeric" value="${val("term_days")}" placeholder="0" aria-label="Days" data-recalc><span class="u">days</span></label></div>` },
    { name: "prepaid", types: "rd goldtree chitty", label: "Instalments Already Paid",
      hint: isNew ? "If you started it earlier. Leave empty for a new one." : "Paid before you started using the app",
      html: `<input name="prepaid_instalments" inputmode="numeric" maxlength="3" value="${val("prepaid_instalments")}" placeholder="0">` },
    { name: "opening_paid", types: "goldtree chitty", label: "Paid So Far (₹)",
      hint: { chitty: "Empty = instalments × monthly instalment. If dividends lowered some instalments, enter the real total.",
        _: "Empty = instalments × monthly amount" },
      html: `<input name="opening_paid" inputmode="decimal" value="${val("opening_paid")}">` },
    { name: "opening_grams", types: "goldtree", label: "Gold Collected So Far (grams)", hint: "From your scheme card (22K). You can add it later.",
      html: `<input name="opening_grams" inputmode="decimal" value="${val("opening_grams")}">` },
    { name: "maturity_date", types: isNew ? "" : "fd rd ppf goldtree chitty", label: { chitty: "Last Instalment / Ends On", _: "Maturity Date" }, hint: "Worked out from the tenure; change it if your receipt says otherwise",
      html: `<input type="date" name="maturity_date" value="${val("maturity_date")}" id="inv-maturity">` },
    { name: "payout", types: "fd", req: "fd", label: "Interest Payout",
      html: `<select name="payout">${options([
        { id: "maturity", name: "At maturity (cumulative)" }, { id: "monthly", name: "Monthly" },
        { id: "quarterly", name: "Quarterly" }, { id: "yearly", name: "Yearly" }], d.payout || "maturity")}</select>` },
    { name: "paid_from_account_id", types: isNew ? "fd" : "", label: "Paid From", full: true,
      hint: "Choose the bank only for a new deposit you're opening now. For one you already have, leave it.",
      html: `<select name="paid_from_account_id"><option value="">I already have this (don't record a payment)</option>${options(banks.filter((b) => b.active))}</select>` },
    { name: "payment_mode_id", types: isNew ? "fd" : "", label: "Payment mode", hint: "How the deposit was paid",
      html: `<select name="payment_mode_id"></select>` },
    { name: "goal_pct", types: "share", label: "Goal: Gain %", hint: "e.g. 50 = 50% of funds added",
      html: `<input name="goal_pct" inputmode="decimal" value="${val("goal_pct")}">` },
    { name: "goal_profit", types: "share", label: "Forecast Profit (₹)", html: `<input name="goal_profit" inputmode="decimal" value="${val("goal_profit")}">` },
    { name: "goal_date", types: "share", label: "Goal By", html: `<input type="date" name="goal_date" value="${val("goal_date")}">` },
    { name: "opening_balance", types: isNew ? "share ppf other" : "",
      label: { share: "Funds Available (₹)", ppf: "Current Balance (₹)", _: "Invested So Far (₹)" },
      hint: "Leave empty if you'll record every deposit from the start",
      html: `<input name="opening_balance" inputmode="decimal">` },
    { name: "opening_date", types: isNew ? "share ppf other" : "", label: "As On Date",
      html: `<input type="date" name="opening_date" value="${todayISO()}">` },
    // gold / silver: the first purchase, asked straight away (more are added from the investment's page)
    ...buyFields(isNew ? "gold silver" : "", payAccounts),
    { name: "notes", types: isNew ? "share fd rd ppf chitty other goldtree" : "all", label: "Notes", full: true,
      html: `<input name="notes" maxlength="300" value="${val("notes")}">` },
  ];
}

// Order of the fields for each calculation: where it's held → money → dates & terms → already invested.
// (Type and Account Name always come first; your extra fields and then Notes always come last.)
const FIELD_ORDER = {
  fd: ["held_at", "amount", "rate", "payout", "start_date", "tenure", "maturity_date", "paid_from_account_id", "payment_mode_id"],
  rd: ["held_at", "amount", "rate", "start_date", "tenure", "maturity_date", "prepaid"],
  ppf: ["held_at", "start_date", "rate", "maturity_date", "opening_balance", "opening_date"],
  share: ["broker", "opening_balance", "opening_date", "goal_pct", "goal_profit", "goal_date"],
  gold: ["buy_date", "buy_total", "buy_rate", "buy_grams", "buy_purity", "buy_bill", "buy_from", "buy_mode", "buy_doc", "buy_note"],
  silver: ["buy_date", "buy_total", "buy_rate", "buy_grams", "buy_purity", "buy_bill", "buy_from", "buy_mode", "buy_doc", "buy_note"],
  chitty: ["institution", "amount", "start_date", "tenure", "maturity_date", "prepaid", "opening_paid"], other: ["institution", "opening_balance", "opening_date"],
  goldtree: ["amount", "start_date", "tenure", "maturity_date", "prepaid", "opening_paid", "opening_grams"],
};

function buyFields(types, payAccounts) {
  const pay = [...payAccounts, { id: "", name: "Already paid earlier (don't record a payment)" }];
  return [
    { name: "buy_date", types, req: types, label: "Date", html: `<input type="date" name="buy_date" value="${todayISO()}">` },
    { name: "buy_total", types, req: types, label: "Amount Paid (₹)", hint: "Everything paid, incl. GST",
      html: `<input name="buy_total" id="buy-total" inputmode="decimal">` },
    { name: "buy_rate", types, req: types, label: "Buy Rate (₹/g)", hint: "Rate per gram that day",
      html: `<input name="buy_rate" id="buy-rate" inputmode="decimal">` },
    { name: "buy_grams", types, req: types, label: "Weight (grams)", hint: "As on the bill",
      html: `<input name="buy_grams" id="buy-grams" inputmode="decimal">` },
    { name: "buy_purity", types, req: types, label: "Purity", ownOnly: true,
      html: `<select name="buy_purity">${[["24K | 999", 99.9], ["24K | 995", 99.5], ["22K | 916", 91.6], ["18K | 750", 75], ["Silver | 999", 99.9], ["Sterling | 925", 92.5]]
        .map(([l, v]) => `<option value="${v}" ${v === 91.6 ? "selected" : ""}>${l}</option>`).join("")}</select>` },
    { name: "buy_bill", types, label: "Bill Name", html: `<input name="buy_bill" maxlength="80" placeholder="Name on the bill">` },
    { name: "buy_from", types, req: types, label: "Paid From", hint: "The account it was paid from",
      html: `<select name="buy_from">${options(pay, payAccounts[0]?.id)}</select>` },
    { name: "buy_mode", types, label: "Payment mode", html: `<select name="buy_mode"></select>` },
    { name: "buy_doc", types, label: "Transaction Document", full: true,
      html: `<input name="buy_doc" maxlength="200" placeholder="e.g. bill / invoice no., UPI ref, or where the receipt is kept">` },
    { name: "buy_note", types, label: "Note", full: true, html: `<input name="buy_note" maxlength="300">` },
  ];
}

const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

/** The payment mode a payment from this account usually is: card -> Credit Card, cash -> Cash, bank -> UPI. */
export function defaultModeId(M, accountId) {
  const acc = M.accounts.find((a) => String(a.id) === String(accountId));
  const want = { credit_card: "Credit Card", cash: "Cash", bank: "UPI" }[acc?.kind];
  return active(M.payment_modes).find((m) => m.name === want)?.id ?? "";
}

/** A Payment mode dropdown (without "Other", which needs its own text box: use Add transaction for that). */
export function modeSelect(M, name, accountId) {
  const list = active(M.payment_modes).filter((m) => m.name.trim().toLowerCase() !== "other");
  return `<select name="${name}">${options(list, defaultModeId(M, accountId), { placeholder: "—" })}</select>`;
}

/** Keep the payment mode in step with the account it's paid from (until you pick a mode yourself). */
export function linkModeToAccount(root, accountName, modeName, M) {
  const acc = root.querySelector(`[name="${accountName}"]`), mode = root.querySelector(`[name="${modeName}"]`);
  if (!acc || !mode) return;
  let chosen = false;
  mode.addEventListener("change", () => { chosen = true; });
  acc.addEventListener("change", () => { if (!chosen) mode.value = String(defaultModeId(M, acc.value)); });
}

/** Inputs for a type's own extra fields (named x_<key>). */
export function extraInputs(type, values = {}) {
  if (!type || !type.fields.length) return "";
  const inp = (f) => {
    const v = esc(values[f.key] ?? "");
    if (f.kind === "choice") return `<select name="x_${f.key}">${options(f.options.map((o) => ({ id: o, name: o })), values[f.key], { placeholder: "Choose…" })}</select>`;
    if (f.kind === "date") return `<input type="date" name="x_${f.key}" value="${v}">`;
    return `<input name="x_${f.key}" maxlength="200" value="${v}" ${f.kind === "number" ? 'inputmode="decimal"' : ""}>`;
  };
  return `<div class="form-sec sub-head" style="order:80">${esc(type.name)} details</div>`
    + type.fields.map((f) => `<div class="field" style="order:81"><label class="${f.required ? "req" : ""}">${esc(f.label)}</label>${inp(f)}</div>`).join("");
}

/** Create (no `inv`) or edit an investment. Resolves to the saved investment, or null. */
export async function investmentForm(inv, preset = {}) {
  const [M, allTypes] = await Promise.all([masters(), api.investmentTypes()]);
  const banks = M.accounts.filter((a) => ["bank", "cash"].includes(a.kind));
  const bankOnly = banks.filter((a) => a.kind === "bank");
  const types = allTypes.filter((t) => t.active || t.id === inv?.type?.id);
  const byId = Object.fromEntries(allTypes.map((t) => [String(t.id), t]));
  const firstId = (preset.inv_type && allTypes.find((t) => t.builtin && t.works_like === preset.inv_type)?.id) || types[0]?.id;
  const d = inv ? { ...inv.details, name: inv.account.name, type_id: inv.type.id }
    : { type_id: preset.type_id || firstId, payout: "maturity", name: preset.name || "" };
  // an RD saved before the count existed: work the count out from the amount already paid in
  if (inv && d.inv_type === "rd" && d.prepaid_instalments == null && inv.opening_balance && d.amount) {
    const n = Math.round(inv.opening_balance / d.amount);
    if (n > 0) d.prepaid_instalments = n;
  }
  // a scheme started earlier: the amount paid before using the app
  if (inv && d.prepaid_instalments && ["gold", "chitty"].includes(d.inv_type) && inv.opening_balance) d.opening_paid = inv.opening_balance;
  const payAccounts = active(M.accounts).filter((a) => ["bank", "cash", "credit_card"].includes(a.kind));
  const defs = fieldDefs(d, banks, bankOnly, !inv, payAccounts);
  const body = `
    <div class="form-grid">
      <div class="field"><label class="req">Investment Type</label><select name="type_id" id="inv-type">${types.map((t) =>
        `<option value="${t.id}" ${String(t.id) === String(d.type_id) ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>
      <div class="field"><label class="req">Account Name</label><input name="name" required maxlength="80" value="${esc(d.name ?? "")}" id="inv-name"></div>
      ${defs.map((f) => `<div class="field ${f.full ? "full" : ""}" data-types="${f.types}" data-name="${f.name}">
        <label></label>${f.html}<div class="hint"></div></div>`).join("")}
      <div id="inv-extra" style="display:contents"></div>
    </div>`;
  const placeholders = { share: "e.g. Zerodha - Trading", fd: "e.g. SBI FD 2026", rd: "e.g. Post Office RD", ppf: "e.g. SBI PPF",
    gold: "e.g. Gold coins", silver: "e.g. Silver bars", chitty: "e.g. KSFE Chit Fund", other: "e.g. NPS" };
  const p = modal({
    title: inv ? `Edit ${inv.account.name}` : "New investment", body, wide: true, submitLabel: inv ? "Save" : "Create",
    onSubmit: async (v) => {
      if (v.institution === "__other") v.institution = v.institution_other || "";
      delete v.institution_other;
      v.extra = {};
      for (const k of Object.keys(v)) if (k.startsWith("x_")) { v.extra[k.slice(2)] = v[k]; delete v[k]; }
      if (byId[v.type_id]?.scheme || byId[v.type_id]?.works_like === "chitty") v.scheme = 1;
      if ("buy_total" in v) {                       // gold / silver: the first purchase
        v.first_item = { date: v.buy_date, total_paid: v.buy_total, rate: v.buy_rate, grams: v.buy_grams, purity: v.buy_purity,
          bill_name: v.buy_bill, paid_from_account_id: v.buy_from, payment_mode_id: v.buy_mode, doc: v.buy_doc, note: v.buy_note };
        for (const k of Object.keys(v)) if (k.startsWith("buy_")) delete v[k];
      }
      const r = inv ? await api.updateInvestment(inv.account.id, v) : await api.createInvestment(v);
      invalidateMasters();
      toast(inv ? "Saved" : "Investment added");
      return r;
    },
  });
  const pick = (x, t) => (typeof x === "string" || x === undefined ? x : (x[t] ?? x._));
  const sync = () => {
    const type = byId[$("#inv-type").value];
    const t = type.scheme ? "goldtree" : type.works_like;      // Gold Tree: set up like an RD
    $("#inv-name").placeholder = type.builtin ? placeholders[t] : `e.g. My ${type.name}`;
    $$("#modal-root [data-types]").forEach((el) => {
      const def0 = defs.find((f) => f.name === el.dataset.name);
      const on = (el.dataset.types === "all" || el.dataset.types.split(" ").includes(t)) && !(def0.ownOnly && type.builtin);
      el.classList.toggle("hidden", !on);
      const pos = (FIELD_ORDER[t] || []).indexOf(el.dataset.name);
      el.style.order = el.dataset.name === "notes" ? 90 : pos >= 0 ? pos + 1 : 50;
      $$("input, select", el).forEach((i) => { i.disabled = !on; });
      const def = defs.find((f) => f.name === el.dataset.name);
      $("label", el).textContent = pick(def.label, t);
      $("label", el).classList.toggle("req", (def.req || "").split(" ").includes(t));
      $(":scope > .hint", el).textContent = pick(def.hint, t) || "";
    });
    const days = $("#inv-tenure [data-days]");
    days.classList.toggle("hidden", t !== "fd");
    $("input", days).disabled = t !== "fd";
    $("#inv-tenure").classList.toggle("two", ["rd", "goldtree", "chitty"].includes(t));
    const keep = inv && String(type.id) === String(inv.type.id) ? inv.details.extra : {};
    $("#inv-extra").innerHTML = extraInputs(type, keep);
  };
  $("#inv-type").addEventListener("change", sync);
  $("#inv-broker").addEventListener("change", (e) => {
    const other = $("#inv-broker-other");
    other.classList.toggle("hidden", e.target.value !== "__other");
    if (e.target.value === "__other") other.focus();
  });
  // first purchase: weight = amount ÷ rate, filled in until you type your own
  if (!inv) {
    let typed = false;
    $("#buy-grams").addEventListener("input", () => { typed = true; });
    const fill = () => {
      const paid = parseFloat($("#buy-total").value.replace(/,/g, "")), rate = parseFloat($("#buy-rate").value.replace(/,/g, ""));
      if (!typed && paid > 0 && rate > 0) $("#buy-grams").value = (paid / rate).toFixed(3);
    };
    $("#buy-total").addEventListener("input", fill);
    $("#buy-rate").addEventListener("input", fill);
  }
  // a new tenure or start date works out the maturity date again
  const mat = $("#inv-maturity");
  if (mat) $$("#modal-root [data-recalc]").forEach((i) => i.addEventListener("input", () => { mat.value = ""; }));
  // RD / Gold Tree / chit fund: instalments are due on the start date's day; say which under the start date
  const startIn = $(`#modal-root [name="start_date"]`);
  const dueHint = () => {
    const t = byId[$("#inv-type").value], kind = t.scheme ? "goldtree" : t.works_like;
    const box = startIn?.closest(".field")?.querySelector(":scope > .hint");
    if (!box || !["rd", "goldtree", "chitty"].includes(kind)) return;
    const day = startIn.value ? +startIn.value.slice(8, 10) : 0;
    box.textContent = day ? `Instalments are due on the ${ordinal(day)} of each month${day > 28 ? " (the last day in shorter months)" : ""}` : "";
  };
  startIn?.addEventListener("input", dueHint);
  $("#inv-type").addEventListener("change", () => setTimeout(dueHint));
  // payment mode of the FD deposit / first gold purchase, defaulting from the account it's paid from
  for (const [accName, modeName] of [["paid_from_account_id", "payment_mode_id"], ["buy_from", "buy_mode"]]) {
    const m = $(`#modal-root [name="${modeName}"]`);
    if (!m) continue;
    m.outerHTML = modeSelect(M, modeName, $(`#modal-root [name="${accName}"]`)?.value);
    linkModeToAccount($("#modal-root"), accName, modeName, M);
  }
  sync();
  dueHint();
  return p;
}
