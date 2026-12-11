"""Bank / cash / wallet balances can't go below zero; a card can't go over its credit limit.
   python3 -m unittest discover tests -v"""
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

D = lambda n: (date.today() - timedelta(days=n)).isoformat()      # n days ago


class BalanceChecksTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app({"TESTING": True, "DB_PATH": os.path.join(self.tmp.name, "t.db"),
                               "BACKUP_DIR": os.path.join(self.tmp.name, "b"), "SECRET_KEY": b"x" * 32})
        self.c = self.app.test_client()
        self.c.environ_base["HTTP_X_REQUESTED_WITH"] = "KanakkuPusthakam"
        login(self.c)
        self.app.config["BALANCE_CHECKS"] = True                     # the rule under test
        mk = lambda **kw: self.c.post("/api/masters/accounts", json=kw).get_json()["id"]
        self.bank = mk(name="Test Bank", kind="bank", opening_balance="1000", opening_date=D(30))
        self.cash = mk(name="Test Cash", kind="cash", opening_balance="200", opening_date=D(30))
        self.card = mk(name="Test Card", kind="credit_card", credit_limit="5000")
        cats = self.c.get("/api/masters").get_json()["categories"]
        self.exp = next(c["id"] for c in cats if c["kind"] == "expense")
        self.inc = next(c["id"] for c in cats if c["kind"] == "income")

    def tearDown(self):
        self.tmp.cleanup()

    def post(self, **kw):
        return self.c.post("/api/entries", json=kw)

    def spend(self, acc, amount, days_ago=0):
        return self.post(type="expense", date=D(days_ago), amount=str(amount), category_id=self.exp, from_account_id=acc)

    def test_bank_and_cash_cannot_go_below_zero(self):
        self.assertEqual(self.spend(self.bank, 1000).status_code, 201)              # down to exactly 0: fine
        r = self.spend(self.bank, 1)
        self.assertEqual(r.status_code, 400)
        self.assertIn("Test Bank would go below zero", r.get_json()["error"])
        self.assertIn("−₹1", r.get_json()["error"])
        self.assertEqual(self.spend(self.cash, 201).status_code, 400)
        # nothing was saved by the refused ones
        self.assertEqual(len(self.c.get("/api/entries?month=").get_json()["items"]), 1)

    def test_checked_on_every_later_day(self):
        # salary 10 days ago, then spend it 5 days ago; spending more *before* the salary is refused
        self.post(type="income", date=D(10), amount="5000", category_id=self.inc, to_account_id=self.bank)
        self.assertEqual(self.spend(self.bank, 6000, 5).status_code, 201)
        r = self.spend(self.bank, 500, 20)                     # 20 days ago, before the salary: 1000 - 500 ok...
        self.assertEqual(r.status_code, 400)                   # ...but 5 days ago it would then be -500
        self.assertIn("below zero", r.get_json()["error"])
        # deleting the salary would leave the later spend uncovered
        salary = next(e for e in self.c.get("/api/entries?month=").get_json()["items"] if e["type"] == "income")
        self.assertEqual(self.c.delete(f"/api/entries/{salary['id']}").status_code, 400)
        # editing a spend bigger is refused; smaller is fine
        big = next(e for e in self.c.get("/api/entries?month=").get_json()["items"] if e["type"] == "expense")
        body = {"type": "expense", "date": big["date"], "category_id": self.exp, "from_account_id": self.bank}
        self.assertEqual(self.c.put(f"/api/entries/{big['id']}", json={**body, "amount": "6001"}).status_code, 400)
        self.assertEqual(self.c.put(f"/api/entries/{big['id']}", json={**body, "amount": "5500"}).status_code, 200)

    def test_old_gaps_dont_block_unrelated_changes(self):
        # an old dip below zero (made while the check was off) doesn't stop a change that doesn't make it worse
        self.app.config["BALANCE_CHECKS"] = False
        self.spend(self.bank, 3000, 25)                        # 25 days ago the bank is at -2000
        self.app.config["BALANCE_CHECKS"] = True
        self.assertEqual(self.post(type="income", date=D(1), amount="9000", category_id=self.inc,
                                   to_account_id=self.bank).status_code, 201)
        self.assertEqual(self.spend(self.bank, 500, 0).status_code, 201)            # 7000 - 500: fine
        self.assertEqual(self.spend(self.bank, 10, 20).status_code, 400)            # deeper into the old dip: no

    def test_card_limit_but_overpaid_is_fine(self):
        self.assertEqual(self.spend(self.card, 5000).status_code, 201)              # up to the limit
        r = self.spend(self.card, 100)
        self.assertEqual(r.status_code, 400)
        self.assertIn("₹100 over its ₹5,000 credit limit", r.get_json()["error"])
        # paying more than owed leaves it below zero (overpaid): allowed
        self.post(type="income", date=D(2), amount="20000", category_id=self.inc, to_account_id=self.bank)
        self.assertEqual(self.post(type="transfer", date=D(0), amount="6000", from_account_id=self.bank,
                                   to_account_id=self.card).status_code, 201)


if __name__ == "__main__":
    unittest.main()
