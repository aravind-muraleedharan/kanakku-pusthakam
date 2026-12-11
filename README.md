# Kanakku Pusthakam

**A private, offline personal account book.** Track income, expenses, credit cards, investments and loans, see
your net worth, and see where your money goes: month by month and category by category. It runs on your own
computer; your data never leaves it.

*Kanakku Pusthakam (കണക്കു പുസ്തകം) is Malayalam for "account book".*

> **Currently available for Linux only.**

![Dashboard](docs/screenshots/dashboard.png)

## Quick start (Linux)

You need **Python 3.10 or newer**. Most current Linux distributions already have it: check with `python3 --version`.

```bash
git clone https://github.com/aravind-muraleedharan/kanakku-pusthakam.git   # or: Code → Download ZIP
cd kanakku-pusthakam
./start.sh
```

Your browser opens at `http://127.0.0.1:5000`. Create your login, scan the QR code with an authenticator app,
enter your starting balances, and you're ready. There's nothing to install (no `pip`), and it works offline.

**Just want to look around first?** Run `python3 run.py --demo --open` for the app with a year of sample data.
It's stored separately in `demo-data/` and never mixes with your real data.

Stop the app with **Ctrl+C** in the terminal.

## Features

- **Fast entry:** income, expense, transfer, invest and maturity, with yesterday's date pre-filled (one tap for today) and the payment mode
  (UPI, card, cash…) picked from the account
- **Credit cards done right:** a card swipe is the expense; paying the bill is a transfer, so nothing is counted twice.
  Accounts shows what you owe on each card, its limit, the next due date and the EMIs running on it
- **Accounts:** your bank accounts, cards (limit, due date), cash, and **wallets & gift cards** (Amazon Pay, vouchers,
  reward points) in one place; **net worth** on the Dashboard
- **Transactions:** an Earned | Spent panel with a category ring for any month or date range, filters, and pages of 50
- **Monthly Budget:** plan your income and expenses for up to three months, with a note per amount, payments
  ticked off as you make them, and whether your income covers your expenses; export it as a styled Excel sheet
- **Investments aren't spending:** money put in is tracked as principal; when it matures only the gain (or loss)
  counts as income. Built-in types with their own maths:
  - **Fixed and recurring deposits:** interest, maturity value, instalments due on the start date's day; tenure in
    years + months + days
  - **PPF:** yearly deposits with monthly lowest-balance interest
  - **Stocks:** a trading journal (CNC / MTF buy and sell, intraday, others), charges, dividends, a profit goal
  - **Gold coins and silver bars:** each purchase with weight, rate and bill, also from Add transaction;
    **gold savings schemes** counted per month
  - **Chit funds:** instalments paid and missed, the prize, closing
  - **Close** an investment (matured, broken early, sold) and the closing is recorded; **delete** removes it completely
- **Your own investment types** (e.g. Mutual funds, working like Stocks) with their own extra fields
- **Loans & EMIs:** credit card EMIs and personal loans with the full schedule, interest worked out from the EMI,
  prepayments (reduce tenure or EMI), and only the interest counted as an expense; add your own loan types
- **Dues & Reminders:** everything to pay this month in one place: RD and chit instalments, EMIs and card bills by
  themselves, plus your own reminders (school fee, internet, rent). A count on the menu and a line on the dashboard
  when something is overdue or due within a week
- **Never overdrawn:** a bank, cash or wallet balance can't go below zero, and a card can't go past its limit
- **ⓘ help** next to terms that need a word of explanation
- **Reports:** a Summary (totals with ▲/▼ against the period before, a chart, month by month, how you paid) and
  Categories (a share strip and a category × month heat map); any period including the Indian financial year
  (Apr–Mar); **export to Excel** with charts
- **Starting balances "as on" a date** for every bank account, card, cash and investment
- **Secure login:** password + authenticator app (Google / Microsoft Authenticator, Authy), optional password reset
  by email, and auto-logout after the minutes of inactivity you choose. The app only answers on this computer,
  and its files are readable only by you
- **Light, dark and auto theme**, works on phone-sized screens
- **Your data stays yours:** one SQLite file, automatic daily backups, backup to a pen drive or other folder,
  restore from a backup, CSV and Excel exports

| | |
| --- | --- |
| ![Accounts](docs/screenshots/accounts.png) | ![Investments](docs/screenshots/investments.png) |
| ![Loans and EMIs](docs/screenshots/loans.png) | ![Dark theme](docs/screenshots/dashboard-dark.png) |
| ![Add an entry](docs/screenshots/add-entry.png) | ![Reports](docs/screenshots/reports.png) |
| ![Transactions](docs/screenshots/transactions.png) | ![Monthly Budget](docs/screenshots/budget.png) |
| ![Dues and Reminders](docs/screenshots/dues.png) | ![Settings](docs/screenshots/settings.png) |
| ![Login with authenticator](docs/screenshots/login-code.png) | |

## How it counts money

| Entry type | Example | Counts as |
| --- | --- | --- |
| Expense | ₹450 dinner paid with a credit card | Expense, on the day you pay |
| Income | Salary credited to your bank | Income |
| Transfer | Paying the credit card bill; ATM withdrawal | Neither, so nothing is counted twice |
| Invest | ₹5,000 RD instalment | "Invested", not an expense |
| Maturity | RD matures: ₹63,200 back for ₹60,000 put in | Only the ₹3,200 gain is income |
| Loan EMI | ₹10,030 EMI: ₹7,900 principal + ₹2,130 interest | Only the interest is an expense |

## Your data

- Everything is in `data/expenses.db` (git-ignored). Back it up by copying the `backups/` folder somewhere safe.
- A backup is taken automatically at the first login each day (only if something changed): the last 7 days are kept,
  one a week for about 2 months, and the last 3 made before an update or a restore.
- **Settings → Backups** makes one on demand, copies the database to any folder (a pen drive, another disk) and
  restores from a backup (your password is asked first; your current data is saved before restoring).
- **Transactions** exports entries to CSV; **Reports** and **Monthly Budget** export styled Excel files.
- Updating the app (`git pull`) never touches your data; database changes are applied automatically.

## Updating the bundled libraries

The app needs no internet: Flask and its helpers are bundled in `vendor/flask-bundle.zip`. Now and then, while
online, run `./update.sh`. It shows what's newer and asks first, then checks that the app still works with the new
versions before using them (if not, nothing changes). `./update.sh --check` only looks; `./update.sh --undo` goes
back. Restart the app afterwards.

## Login and recovery

- **Forgot password:** the login screen emails a one-time reset link. Set up the mail account first in
  **Settings → Security** (for Gmail, use an *App password*).
- **No email set up?** Stop the app and run `python3 run.py --reset-password`.
- **Lost your phone?** Run `python3 run.py --reset-mfa` and scan a new QR code at the next login.

See [SECURITY.md](SECURITY.md) for what the login does and doesn't protect.

## Project layout

```
├── run.py                 start the app (--open, --port, --demo, --reset-password, --reset-mfa)
├── start.sh               start + open the browser
├── update.sh              update the bundled libraries (needs internet; the app itself doesn't)
├── backend/               Flask JSON API
│   ├── api/               HTTP routes, one blueprint per feature
│   ├── services/          business rules and SQL (entries, reports, investments, loans, budget, auth, backup)
│   └── migrations/        numbered SQL files, applied automatically on start
├── frontend/              HTML, CSS and plain JavaScript modules (no build step)
├── tests/                 python3 -m unittest discover tests -v
├── docs/DESIGN.md         design: data model, rules, API, security
├── vendor/                Flask bundled as one zip (see vendor/LICENSES.md)
└── tools/build_vendor.py  rebuilds the bundled zip
```

## Development

```bash
python3 -m unittest discover tests -v     # all tests, on a temporary database
python3 run.py --demo                     # sample data for trying changes
```

Database changes go in a new `backend/migrations/NNN_name.sql`. New features: a blueprint in `backend/api/`,
logic in `backend/services/`, a view in `frontend/js/views/`. See [docs/DESIGN.md](docs/DESIGN.md).

Planned: recurring entries, bank statement import, Windows and macOS support.

## License

[MIT](LICENSE). Bundled libraries keep their own licences, see [vendor/LICENSES.md](vendor/LICENSES.md).
