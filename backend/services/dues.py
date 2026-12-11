"""Dues & Reminders: everything to pay this month, in one list.

Two kinds of reminders:
  * things with their own schedule - RD / gold scheme / chit instalments, loan EMIs and credit card bills.
    Their date comes from that schedule, and they count as paid once the month's payment is recorded.
  * Monthly Budget expense lines with a "Due on" day: paid when you tick them (here or in the budget).
A budget line can also be linked to one of the first kind: it's then shown once, with the budget's name and amount,
the schedule's date, and it ticks itself.
"""
import calendar
from datetime import date, timedelta

from ..db import rows
from ..money import to_paise, to_rupees
from . import investment_types as types_svc
from . import investments as inv_svc
from . import loans as loans_svc
from .reports import balances

INSTALMENT_TYPES = ("rd", "gold", "silver", "chitty")


def day_in(month, day):
    """That day of the month (YYYY-MM); a short month uses its last day."""
    y, m = int(month[:4]), int(month[5:7])
    return date(y, m, min(day, calendar.monthrange(y, m)[1]))


def _month_end(month):
    return day_in(month, 31)


def _paise(v):
    return to_paise(str(v)) if v is not None else 0


# ---------------------------------------------------------------- things with their own schedule

def _instalments(month, today):
    out = {}
    start, end = f"{month}-01", _month_end(month).isoformat()
    types = {t["id"]: t for t in types_svc.list_types()}
    for a in rows("""SELECT a.* FROM accounts a JOIN investment_details d ON d.account_id = a.id
                     WHERE a.kind = 'investment' AND a.active = 1 AND d.inv_type IN (?, ?, ?, ?)""", INSTALMENT_TYPES):
        d = inv_svc.details(a["id"])
        s = inv_svc.summary(a, d, today)
        if not s.get("term_months") or s.get("closed"):
            continue
        ty = types.get(d["type_id"]) or types_svc.resolve({"inv_type": d["inv_type"]})
        paid = rows("""SELECT date, amount FROM entries WHERE type = 'invest' AND to_account_id = ?
                       AND date BETWEEN ? AND ? ORDER BY date""", (a["id"], start, end))
        base = {"source": "investment", "source_id": a["id"], "name": a["name"], "kind_label": ty["name"],
                "href": f"#/investment/{a['id']}", "action": "Pay", "approx": d["inv_type"] == "chitty"}
        n, total = s.get("paid_instalments", 0), s["term_months"]
        if paid:
            out[("investment", a["id"])] = {**base, "date": paid[-1]["date"], "amount": sum(p["amount"] for p in paid),
                                            "paid": True, "paid_on": paid[-1]["date"], "detail": f"{n} of {total}",
                                            "approx": False}
        elif s.get("next_due") and s["next_due"] <= end:
            out[("investment", a["id"])] = {**base, "date": s["next_due"], "amount": _paise(s.get("instalment")),
                                            "paid": False, "detail": f"{min(n + 1, total)} of {total}"}
    return out


def _emis(month, today):
    out = {}
    for ln in loans_svc.overview(today)["items"]:
        if ln["status"] != "active" or ln["loan_type"] == "cc_emi":      # a card EMI is part of the card bill
            continue
        sched = [s for s in ln["summary"]["schedule"] if s["kind"] == "emi"]
        total = len(sched)
        here = [s for s in sched if s["date"][:7] == month]
        late = [s for s in sched if s["date"][:7] < month and s["status"] == "due"]
        row = (late or here or [None])[0]
        if not row:
            continue
        paid = row["status"] in ("paid", "before")
        out[("loan", ln["id"])] = {"source": "loan", "source_id": ln["id"], "name": ln["name"], "kind_label": "Loan",
                                   "date": row["date"], "amount": _paise(row["amount"]), "paid": paid,
                                   "paid_on": row["date"] if paid else None, "detail": f"EMI {row['no']} of {total}",
                                   "href": f"#/loan/{ln['id']}", "action": "Pay", "approx": False}
    return out


def _card_bills(month, today):
    """A card's bill: what it owed on the statement day, less payments made to it since."""
    out, owed_on = {}, {}
    for c in rows("SELECT * FROM accounts WHERE kind = 'credit_card' AND active = 1 AND due_day IS NOT NULL"):
        due = day_in(month, c["due_day"])
        if c["bill_day"]:
            stmt = day_in(month, c["bill_day"])
            if stmt >= due:                                         # the statement came the month before
                prev = (due.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
                stmt = day_in(prev, c["bill_day"])
        else:
            stmt = due - timedelta(days=20)
        if stmt > today:                                            # not billed yet
            continue
        key = stmt.isoformat()
        if key not in owed_on:
            owed_on[key] = {b["id"]: b for b in balances(as_of=key)}
        bill = _paise(owed_on[key].get(c["id"], {}).get("outstanding"))
        if bill <= 0:
            continue
        pays = rows("""SELECT date, amount FROM entries WHERE to_account_id = ? AND date > ? ORDER BY date""",
                    (c["id"], key))
        paid_amt = sum(p["amount"] for p in pays)
        paid = paid_amt >= bill
        out[("card", c["id"])] = {"source": "card", "source_id": c["id"], "name": f"{c['name']} bill", "kind_label": "Credit card",
                                  "date": due.isoformat(), "amount": bill if paid else bill - paid_amt, "paid": paid,
                                  "paid_on": pays[-1]["date"] if paid else None,
                                  "detail": f"statement {stmt.day} {stmt.strftime('%b')}",
                                  "href": f"#/add?type=transfer&to={c['id']}&amount={to_rupees(bill - paid_amt)}",
                                  "action": "Pay", "approx": False}
    return out


def scheduled(month, today=None):
    """{(kind, id): item} for everything that has its own schedule, for one month."""
    today = today or date.today()
    return {**_instalments(month, today), **_emis(month, today), **_card_bills(month, today)}


def link_choices():
    """What a budget line can be linked to."""
    out = []
    types = {t["id"]: t for t in types_svc.list_types()}
    for a in rows("""SELECT a.id, a.name, d.inv_type, d.type_id, d.term_months FROM accounts a
                     JOIN investment_details d ON d.account_id = a.id
                     WHERE a.kind = 'investment' AND a.active = 1 AND d.inv_type IN (?, ?, ?, ?) ORDER BY a.name""",
                  INSTALMENT_TYPES):
        if a["inv_type"] == "rd" or a["term_months"]:
            ty = types.get(a["type_id"]) or types_svc.resolve({"inv_type": a["inv_type"]})
            out.append({"kind": "investment", "id": a["id"], "name": a["name"], "group": ty["name"]})
    for ln in rows("SELECT id, name FROM loans WHERE status = 'active' AND loan_type != 'cc_emi' ORDER BY name"):
        out.append({"kind": "loan", "id": ln["id"], "name": ln["name"], "group": "Loan"})
    for c in rows("SELECT id, name, due_day FROM accounts WHERE kind = 'credit_card' AND active = 1 ORDER BY name"):
        out.append({"kind": "card", "id": c["id"], "name": f"{c['name']} bill", "group": "Credit card",
                    "no_due_day": c["due_day"] is None})
    return out


# ---------------------------------------------------------------- the page

def overview(today=None):
    today = today or date.today()
    month = today.strftime("%Y-%m")
    sched = scheduled(month, today)
    items = []
    budget = rows("""SELECT i.id, i.name, i.due_day, i.link_kind, i.link_id, e.amount, e.done
                     FROM budget_items i JOIN budget_entries e ON e.item_id = i.id AND e.month = ?
                     WHERE i.kind = 'expense' AND (i.due_day IS NOT NULL OR i.link_kind IS NOT NULL)""", (month,))
    for b in budget:
        if b["link_kind"]:
            s = sched.pop((b["link_kind"], b["link_id"]), None)
            if not s:                                               # nothing due on it this month
                continue
            amount = s["amount"] if s["paid"] or not b["amount"] else b["amount"]
            items.append({**s, "name": b["name"], "amount": amount, "budget_item_id": b["id"]})
        elif b["amount"]:
            items.append({"source": "budget", "source_id": b["id"], "budget_item_id": b["id"], "name": b["name"],
                          "kind_label": "Budget", "date": day_in(month, b["due_day"]).isoformat(), "amount": b["amount"],
                          "paid": bool(b["done"]), "paid_on": None, "detail": None, "href": None,
                          "action": "Mark paid", "approx": False})
    items += sched.values()

    t, week = today.isoformat(), (today + timedelta(days=6)).isoformat()
    for i in items:
        i["status"] = "paid" if i["paid"] else "overdue" if i["date"] < t else "week" if i["date"] <= week else "later"
        i["days"] = (date.fromisoformat(i["date"]) - today).days
    items.sort(key=lambda i: (i["date"], i["name"].lower()))
    total = lambda st: sum(i["amount"] for i in items if i["status"] in st)
    count = lambda st: sum(1 for i in items if i["status"] in st)
    nxt = next((i["date"] for i in items if i["status"] in ("week", "later")), None)
    out_items = [{**i, "amount": to_rupees(i["amount"])} for i in items]
    return {
        "month": month,
        "items": out_items,
        "totals": {
            "due": to_rupees(total(("paid", "overdue", "week", "later"))), "due_count": len(items),
            "paid": to_rupees(total(("paid",))), "paid_count": count(("paid",)),
            "left": to_rupees(total(("overdue", "week", "later"))), "left_count": count(("overdue", "week", "later")),
            "overdue": to_rupees(total(("overdue",))), "overdue_count": count(("overdue",)),
            "week_count": count(("week",)), "next_due": nxt,
        },
        "badge": count(("overdue", "week")),
    }
