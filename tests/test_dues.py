"""Dues & Reminders.   python3 -m unittest discover tests -v"""
import os
import sys
import tempfile
import unittest
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
try:
    import flask  # noqa: F401
except ImportError:
    sys.path.insert(1, os.path.join(ROOT, "vendor", "flask-bundle.zip"))

from backend import create_app  # noqa: E402
from tests.test_api import login  # noqa: E402

TODAY = date.today()
T = TODAY.isoformat()
CUR = T[:7]
FIRST = TODAY.replace(day=1)


class DuesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app({
            "TESTING": True,
            "DB_PATH": os.path.join(self.tmp.name, "test.db"),
            "BACKUP_DIR": os.path.join(self.tmp.name, "backups"),
            "SECRET_KEY": b"test-secret-key-test-secret-key!",
        })
        self.c = self.app.test_client()
        self.c.environ_base["HTTP_X_REQUESTED_WITH"] = "KanakkuPusthakam"
        login(self.c)
        mk = lambda **kw: self.c.post("/api/masters/accounts", json=kw).get_json()["id"]
        self.bank = mk(name="Test Bank", kind="bank")
        self.card = mk(name="Test Card", kind="credit_card", credit_limit="50000", bill_day=1, due_day=28)
        cats = self.c.get("/api/masters").get_json()["categories"]
        self.cat = next(c["id"] for c in cats if c["kind"] == "expense")
        if CUR not in [m["month"] for m in self.c.get("/api/budget").get_json()["months"]]:
            self.assertEqual(self.c.post("/api/budget/months", json={"month": CUR}).status_code, 201)

    def tearDown(self):
        self.tmp.cleanup()

    def dues(self):
        return self.c.get("/api/dues").get_json()

    def find(self, d, name):
        return next((i for i in d["items"] if i["name"] == name), None)

    def entry(self, **kw):
        r = self.c.post("/api/entries", json={"date": T, **kw})
        self.assertEqual(r.status_code, 201, r.get_json())
        return r.get_json()

    def test_everything_due_this_month(self):
        # an RD started this month: its first instalment is due
        rd = self.c.post("/api/investments", json={"name": "RD", "inv_type": "rd", "amount": "1000", "rate": "6.7",
                                                   "start_date": FIRST.isoformat(), "term_months": 12}).get_json()["account"]["id"]
        # a loan with its first EMI today
        ln = self.c.post("/api/loans", json={"name": "Car loan", "loan_type": "personal", "bank_account_id": self.bank,
                                             "principal": "12000", "emi": "1100", "tenure_months": 12, "first_emi_date": T}).get_json()
        # a card spend before the statement on the 1st
        self.entry(type="expense", date=(FIRST - timedelta(days=1)).isoformat(), amount="500", category_id=self.cat,
                   from_account_id=self.card)
        # budget lines: one with a due day, one linked to the RD, one with no reminder
        g = self.c.post("/api/budget/items", json={"kind": "expense", "name": "Internet", "due_day": 10}).get_json()
        net = next(i for i in g["expense"] if i["name"] == "Internet")
        self.assertEqual((net["due_day"], net["link"]), (10, None))
        g = self.c.post("/api/budget/items", json={"kind": "expense", "name": "My RD", "link": f"investment:{rd}"}).get_json()
        mine = next(i for i in g["expense"] if i["name"] == "My RD")
        self.assertEqual((mine["link"], mine["link_name"], mine["due_day"]), (f"investment:{rd}", "RD", None))
        g = self.c.post("/api/budget/items", json={"kind": "expense", "name": "Milk"}).get_json()
        milk = next(i for i in g["expense"] if i["name"] == "Milk")
        self.c.put(f"/api/budget/{CUR}", json={"items": [{"item_id": net["id"], "amount": "799"},
                                                          {"item_id": mine["id"], "amount": "1000"},
                                                          {"item_id": milk["id"], "amount": "900"}]})
        d = self.dues()
        names = sorted(i["name"] for i in d["items"])
        self.assertEqual(names, ["Car loan", "Internet", "My RD", "Test Card bill"])     # the RD once, as the budget line
        self.assertEqual(self.find(d, "My RD")["amount"], 1000)
        self.assertEqual(self.find(d, "Test Card bill")["amount"], 500)
        self.assertEqual(self.find(d, "Car loan")["amount"], 1100)
        self.assertEqual(self.find(d, "Internet")["date"], f"{CUR}-10")
        self.assertEqual(d["totals"]["due"], 799 + 1000 + 500 + 1100)
        self.assertEqual(d["totals"]["paid"], 0)

        # paying: the RD, loan and card tick themselves; the Internet line is ticked by hand
        self.entry(type="invest", amount="1000", from_account_id=self.bank, to_account_id=rd)
        self.assertEqual(self.c.post(f"/api/loans/{ln['id']}/emi", json={}).status_code, 201)
        self.entry(type="transfer", amount="500", from_account_id=self.bank, to_account_id=self.card)
        r = self.c.put(f"/api/budget/{CUR}", json={"items": [{"item_id": mine["id"], "done": True}]})
        self.assertEqual(r.status_code, 400)                                         # a linked line can't be ticked by hand
        self.c.put(f"/api/budget/{CUR}", json={"items": [{"item_id": net["id"], "done": True}]})
        d = self.dues()
        self.assertTrue(all(i["status"] == "paid" for i in d["items"]), d["items"])
        self.assertEqual((d["totals"]["paid"], d["totals"]["left"], d["badge"]), (3399, 0, 0))
        # the budget shows the linked line ticked too
        g = self.c.get("/api/budget").get_json()
        self.assertTrue(next(i for i in g["expense"] if i["name"] == "My RD")["cells"][CUR]["done"])

    def test_add_reminder_from_the_page(self):
        r = self.c.post("/api/dues/reminders", json={"name": "School fee", "amount": "18,500", "due_day": "10", "repeats": "every"})
        self.assertEqual(r.status_code, 201, r.get_json())
        it = self.find(r.get_json(), "School fee")
        self.assertEqual((it["amount"], it["date"], it["source"]), (18500, f"{CUR}-10", "budget"))
        g = self.c.get("/api/budget").get_json()
        fee = next(i for i in g["expense"] if i["name"] == "School fee")
        self.assertEqual(fee["due_day"], 10)
        self.assertTrue(all(c["amount"] == 18500 for c in fee["cells"].values()))       # every month of the plan
        # this month only; the same name again updates that line instead of adding another
        self.c.post("/api/dues/reminders", json={"name": "Internet", "amount": "799", "due_day": "8", "repeats": "once"})
        r = self.c.post("/api/dues/reminders", json={"name": "Internet", "amount": "899", "due_day": "9", "repeats": "once"})
        g = self.c.get("/api/budget").get_json()
        net = [i for i in g["expense"] if i["name"] == "Internet"]
        self.assertEqual(len(net), 1)
        self.assertEqual((net[0]["due_day"], net[0]["cells"][CUR]["amount"]), (9, 899))
        self.assertEqual([m for m, c in net[0]["cells"].items() if c["amount"]], [CUR])
        # needs an amount and a day (or a link)
        bad = self.c.post("/api/dues/reminders", json={"name": "X", "amount": "", "due_day": "5"})
        self.assertEqual(bad.get_json()["field"], "amount")
        bad = self.c.post("/api/dues/reminders", json={"name": "X", "amount": "5"})
        self.assertEqual(bad.get_json()["field"], "due_day")

    def test_reminder_validation(self):
        bad = self.c.post("/api/budget/items", json={"kind": "expense", "name": "X", "due_day": 32})
        self.assertEqual((bad.status_code, bad.get_json()["field"]), (400, "due_day"))
        bad = self.c.post("/api/budget/items", json={"kind": "expense", "name": "X", "link": "investment:999"})
        self.assertEqual((bad.status_code, bad.get_json()["field"]), (400, "link"))
        # income lines carry no reminder; editing keeps or clears it
        g = self.c.post("/api/budget/items", json={"kind": "income", "name": "Salary", "due_day": 1}).get_json()
        self.assertIsNone(g["income"][0]["due_day"])
        g = self.c.post("/api/budget/items", json={"kind": "expense", "name": "Fee", "due_day": 31}).get_json()
        fee = g["expense"][0]["id"]
        g = self.c.put(f"/api/budget/items/{fee}", json={"name": "School fee"}).get_json()
        self.assertEqual((g["expense"][0]["name"], g["expense"][0]["due_day"]), ("School fee", 31))
        g = self.c.put(f"/api/budget/items/{fee}", json={"name": "School fee", "due_day": ""}).get_json()
        self.assertIsNone(g["expense"][0]["due_day"])
        # a day past the month's end falls on its last day
        from backend.services.dues import day_in
        self.assertEqual(day_in("2026-02", 31).isoformat(), "2026-02-28")


if __name__ == "__main__":
    unittest.main()
