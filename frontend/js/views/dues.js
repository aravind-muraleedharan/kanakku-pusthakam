// Dues & Reminders (#/dues): everything to pay this month in one place - RD / scheme / chit instalments, loan EMIs,
// credit card bills, and Monthly Budget lines with a due date. Scheduled ones tick themselves once paid;
// budget lines are ticked here (or in the budget).
import { api } from "../api.js";
import { info } from "../help.js";
import { $, $$, esc, modal, money, monthLabel, toast } from "../util.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (iso) => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]}`;
const BELL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`;
const PLUS = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>`;
const BUDGET = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="17" rx="2"/><path d="M9 2.5v3M15 2.5v3M8 11h8M8 15h5"/></svg>`;
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** The red count beside "Dues & Reminders" in the menu: overdue + due within a week. */
export function setBadge(n) {
  const b = $("#nav-dues-badge");
  if (!b) return;
  b.textContent = n || "";
  b.classList.toggle("hidden", !n);
}

/** When it's due, in words: "2 days overdue", "today", "in 3 days", "Paid 3 Dec". */
export function whenText(i) {
  if (i.status === "paid") return i.paid_on ? `Paid ${short(i.paid_on)}` : "Paid";
  if (i.days < 0) return `${plural(-i.days, "day")} overdue`;
  if (i.days === 0) return "Due today";
  if (i.days === 1) return "Tomorrow";
  return `in ${i.days} days`;
}

function kpi(label, value, foot, color, extra = "") {
  return `<div class="panel kpi"><div class="kpi-label"><span class="dot" style="background:${color}"></span>${esc(label)}</div>
    <div class="kpi-value">${value}</div><div class="kpi-foot">${foot}</div>${extra}</div>`;
}

function action(i) {
  if (i.source === "budget") {
    return i.status === "paid"
      ? `<button type="button" class="btn btn-ghost btn-sm" data-tick="${i.budget_item_id}" data-done="0">Undo</button>`
      : `<button type="button" class="btn btn-sm du-pay" data-tick="${i.budget_item_id}" data-done="1">✓ Mark paid</button>`;
  }
  return i.status === "paid" ? "" : `<a class="btn btn-sm" href="${esc(i.href)}">${esc(i.action)}</a>`;
}

function group(title, list) {
  if (!list.length) return "";
  const sum = list.reduce((a, i) => a + i.amount, 0);
  return `<section class="panel du-group">
    <div class="panel-head"><h2>${title}</h2><span class="small faint">${plural(list.length, "bill")} | ${money(sum)}</span></div>
    <div class="panel-body" style="padding:12px 0 4px"><div class="table-wrap"><table class="du-table">
      <colgroup><col class="c-date"><col><col class="c-for"><col class="c-when"><col class="c-amt"><col class="c-act"></colgroup>
      <thead><tr><th>Due on</th><th>Name</th><th class="hide-sm">For</th><th>Status</th><th class="num">Amount</th><th></th></tr></thead>
      <tbody>${list.map((i) => `<tr class="du-${i.status}">
        <td class="du-date">${short(i.date)}</td>
        <td><div class="cell-main">${esc(i.name)}</div>${i.detail ? `<div class="cell-sub">${esc(i.detail)}</div>` : ""}</td>
        <td class="hide-sm small muted">${esc(i.kind_label)}</td>
        <td><span class="du-pill ${i.status}">${whenText(i)}</span></td>
        <td class="num du-amt">${i.approx ? "≈ " : ""}${money(i.amount)}</td>
        <td class="right">${action(i)}</td></tr>`).join("")}</tbody></table></div></div></section>`;
}

export async function render() {
  const d = await api.dues();
  setBadge(d.badge);
  const t = d.totals, name = monthLabel(d.month).split(" ")[0];
  const by = (s) => d.items.filter((i) => i.status === s);
  const pct = t.due ? Math.round((t.paid * 100) / t.due) : 0;
  const nextOn = t.next_due ? ` | next on ${short(t.next_due)}` : "";
  $("#view").innerHTML = `
    <div class="page-head">
      <div><h1 class="h1-info">Dues &amp; Reminders ${info("dues_how")}</h1></div>
      <div class="toolbar ad-wrap">
        <button type="button" class="btn btn-primary" id="du-add" aria-haspopup="menu" aria-expanded="false">+ Add<span class="ad-car" aria-hidden="true">▾</span></button>
        <div class="ad-pop hidden" role="menu">
          <button type="button" role="menuitem" data-add="new"><span class="ad-ic new">${PLUS}</span>
            <span><b>New reminder</b><span class="ad-sub">Name, amount and the day it's due</span></span></button>
          <button type="button" role="menuitem" data-add="budget"><span class="ad-ic">${BUDGET}</span>
            <span><b>From Monthly Budget</b><span class="ad-sub">Add a due date to a line you already plan for</span></span></button>
        </div>
      </div>
    </div>
    <div class="grid grid-4">
      ${kpi(`Due in ${name}`, money(t.due), plural(t.due_count, "bill"), "var(--link)")}
      ${kpi("Paid so far", money(t.paid), `${t.paid_count} of ${plural(t.due_count, "bill")}`, "var(--income)",
        `<div class="progress du-bar"><div style="width:${pct}%"></div></div>`)}
      ${kpi("Left to pay", money(t.left), t.left_count ? `${plural(t.left_count, "bill")}${nextOn}` : "All paid", "var(--warn)")}
      ${kpi("Overdue", t.overdue ? `<span class="c-expense">${money(t.overdue)}</span>` : money(0),
        t.overdue_count ? plural(t.overdue_count, "bill") : "Nothing overdue", "var(--expense)")}
    </div>
    ${t.left_count ? group("Overdue", by("overdue")) + group("This week", by("week")) + group(`Later in ${name}`, by("later"))
      : d.items.length ? `<section class="panel du-group"><div class="empty" style="padding:30px 20px">
          <p><b>✓ Everything due in ${esc(name)} is paid.</b></p>
          <p class="muted small">The payments are in <a href="#/entries">Transactions</a>. To undo a ✓, untick it in <a href="#/budget">Monthly Budget</a>.</p></div></section>`
      : `<section class="panel du-group"><div class="empty" style="padding:36px 20px">
          <p><b>Nothing due in ${esc(name)}.</b></p>
          <p class="muted small">RD, chit and gold scheme instalments, loan EMIs and card bills show up here by themselves.<br>
          For anything else, like school fee or internet, add a due date to its line in <a href="#/budget">Monthly Budget</a>.</p></div></section>`}`;
  // "+ Add": a small menu - a new reminder here, or a due date on a Monthly Budget line
  const btn = $("#du-add"), pop = $(".ad-pop");
  const show = (on) => { pop.classList.toggle("hidden", !on); btn.setAttribute("aria-expanded", on); };
  btn.addEventListener("click", (e) => { e.stopPropagation(); show(pop.classList.contains("hidden")); });
  pop.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b) return;
    show(false);
    if (b.dataset.add === "new") addReminder(d);
    else location.hash = "#/budget";
  });
  const outside = (e) => { if (!document.body.contains(pop)) { document.removeEventListener("click", outside); return; } if (!e.target.closest(".ad-wrap")) show(false); };
  document.addEventListener("click", outside);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { show(false); btn.focus(); } });
  btn.addEventListener("keydown", (e) => { if (e.key === "Escape") show(false); });
  $$("[data-tick]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      await api.budgetSave(d.month, [{ item_id: +b.dataset.tick, done: b.dataset.done === "1" }]);
      toast(b.dataset.done === "1" ? "Marked as paid" : "Marked as not paid");
      render();
    } catch (err) { toast(err.message, true); b.disabled = false; }
  }));
}

/** "+ Add reminder": saved as a Monthly Budget expense line with its due day. (RD, chit, loan and card dues show up by themselves.) */
function addReminder(d) {
  modal({
    title: "New reminder",
    submitLabel: "Add reminder",
    body: `<div class="form-grid">
      <div class="field full"><label class="req">Name</label><input name="name" maxlength="60" required placeholder="e.g. School fee, Internet, Rent"></div>
      <div class="field"><label class="req">Amount (₹)</label><input name="amount" inputmode="decimal" required></div>
      <div class="field"><label class="req">Due on (day of the month)</label><input name="due_day" inputmode="numeric" maxlength="2" required placeholder="e.g. 10" data-msg="Enter the day it's due"></div>
      <div class="field full"><label>Repeats</label>
        <input type="hidden" name="repeats" value="every">
        <div class="seg du-seg" role="radiogroup"><button type="button" class="on" data-rep="every" aria-checked="true">Every month</button>
          <button type="button" data-rep="once" aria-checked="false">This month only</button></div>
        <div class="hint" id="du-rep-hint">Added to each month in your Monthly Budget plan.</div></div>
      <div class="full small muted">Saved as a line in <b>Monthly Budget</b>, so the budget and your reminders stay one list.</div>
    </div>`,
    onSubmit: async (v) => {
      await api.duesAdd(v);
      toast("Reminder added");
      render();
      return true;
    },
  });
  const root = $("#modal-root");
  $$("[data-rep]", root).forEach((b) => b.addEventListener("click", () => {
    $$("[data-rep]", root).forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
    $("input[name=repeats]", root).value = b.dataset.rep;
    $("#du-rep-hint", root).textContent = b.dataset.rep === "every" ? "Added to each month in your Monthly Budget plan." : `Only for ${monthLabel(d.month)}.`;
  }));
  $("input[name=name]", root).focus();
}

/** The dashboard's one line: shown only when something is overdue or due within a week. */
export function dashboardLine(d) {
  if (!d || !d.badge) return "";
  const late = d.items.filter((i) => i.status === "overdue"), soon = d.items.filter((i) => i.status === "week");
  const first = late[0] || soon[0];
  const lead = late.length ? `<b>${esc(first.name)}</b> is ${whenText(first)}` : `<b>${esc(first.name)}</b> is due ${first.days === 0 ? "today" : first.days === 1 ? "tomorrow" : `in ${first.days} days`}`;
  const more = d.badge - 1;
  const rest = more ? ` | ${more} more ${late.length > 1 ? "due or overdue" : "due this week"}` : "";
  return `<a class="du-strip ${late.length ? "late" : ""}" href="#/dues">
    <span class="du-strip-ico">${BELL}</span>
    <span>${lead}${rest}</span><span class="du-strip-go">Dues &amp; Reminders →</span></a>`;
}
