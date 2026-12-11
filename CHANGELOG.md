# Changelog

## 2.1.0 (2026-12-11)

### New
- **Dues & Reminders:** one page for everything to pay this month, with a count on the menu's bell. RD, chit and
  gold scheme instalments, loan EMIs and credit card bills show up by themselves and tick themselves once paid.
  Anything else (school fee, internet, rent) is added with **+ Add → New reminder**, or **+ Due date** under a line in
  Monthly Budget, and ticked with ✓ Mark paid. Tiles for Due this month, Paid so far, Left to pay and Overdue; the
  dashboard shows one line when something is overdue or due within a week
- **Accounts can't be overdrawn:** a transaction that would take a bank, cash or wallet balance below zero, or a
  credit card past its limit, is refused, with the account, the day and the amount. Checked on every day from the
  entry onwards (so things entered out of order still work), for adding, editing and deleting
- **Closed investments:** what was put in, what came back and the period it was held (e.g. "Dec 2024 – Nov 2026,
  1 yr 11 mo"), with filters by type, financial year closed and name. Back from one returns to the open list
- **Gold and silver purchases and instalments can be edited** (✎ Edit on each row); a linked payment follows

### Changed
- **Gold and silver:** the amount, the buy rate and the weight are all needed, as on the bill
- **Pop-up forms** check every field marked * before saving, and say which one is missing
- **Login screens:** shorter, with the explanations behind ⓘ, the links in a strip at the foot of the card, and
  "Your data stays on this computer ⓘ" at the bottom
- **Dark theme:** no coloured fills behind red / green items (they looked brown and olive on navy); the colour is in
  the text and a line, and the chosen transaction type is underlined
- **Chit funds:** after taking the kuri, "N instalments left | about ₹X" (it used to show received minus paid)

### Fixed
- Typing in the Transactions search no longer loses the cursor (or letters) when the list reloads
- Editing a transaction of a closed investment no longer asks you to choose the account again
- Settings → About said backups are made weekly; they are daily

## 2.0.0 (2026-11-22)

A big redesign: every page was reworked for clarity, with plain wording and short ⓘ help where a term needs it.

### New
- **Reports, rebuilt:** two tabs, **Summary** (totals, income vs expense chart, month by month, how you paid) and
  **Categories** (a share strip of every category, plus category × month). Each total shows ▲/▼ against the same
  length of time just before. A period button shows the dates and offers quick picks or custom dates
- **Excel exports with charts:** Reports exports a styled workbook (Summary, Categories, Expense / Income by month)
  with real Excel charts; Monthly Budget exports a matching styled sheet. No extra software or internet needed
- **Transactions:** an Earned | Spent panel with a category ring, one month or any date range, 3-column legend,
  pages of 50, and a filter button; clicking a total filters the list
- **Your own loan types** (e.g. "Gold loan", "works like a loan") and **your own investment types**
  (e.g. "Mutual funds", "works like Stocks"), managed in Settings
- **Settings, redesigned:** a list of sections, each on its own page. Lists (categories, payment modes, loan and
  investment types) rename in place, switch on/off, show how often they're used and delete only when unused
- **Backups page:** status at a glance, **Back up now**, back up to a folder (shows when it was last done there),
  and the saved backups grouped by week
- **Daily automatic backups:** at the first login of the day, only if something changed. The last 7 days are kept,
  one a week for about 2 months, and the last 3 made before an update or a restore
- **Auto-logout counts real activity:** moving the mouse, typing or scrolling keeps you logged in; after the chosen
  minutes with none, the app logs out on its own. Quick choices: 5, 15, 30 minutes or 1 hour
- **Security page:** status at a glance, show/hide password, a strength meter, and the mail settings folded away
- **About page:** what the app is, and that your data stays on your computer
- **`update.sh`:** updates the bundled libraries when you're online; the app is tested with them first, and
  `--undo` goes back. The app itself still never uses the internet

### Changed
- **Investments:** tiles for invested, gain (▲/▼ %) and current value; actions grouped by what they do
  (money, market, holdings, value); chit funds record the amount received ("kuri") and settle the gain or loss on
  closing; a cumulative FD shows the interest built up so far
- **Loans & EMIs:** tiles for left to repay, EMIs this month and interest left to pay; Pay EMI and Prepay above the
  payments; the schedule pages by year; deleting an EMI's transaction removes that EMI
- **Monthly Budget:** "✓ ₹X spare" / "⚠ ₹X short" in one line, "N/M paid" per month, a note icon for each amount
- **Add / edit transaction:** coloured by type with a one-line explanation; Today / Yesterday marked
- Pop-up windows redesigned; round ← back buttons everywhere; the line under each title shows the bank and dates

### Security
- Pairing a new phone from Settings asks for your password first
- Restoring refuses a database file that was changed outside the app (extra triggers, views or tables)

### Fixed
- The app now starts on Python 3.10 and 3.11 again (a line in the Excel export needed Python 3.12)
- Totals no longer show odd percentages (e.g. "800% more spent than earned"); they say it in rupees

## 1.3.1 (2026-11-13)

### New
- **Dividends into your bank:** "+ Dividend" can record the Income in the bank it was paid into (category
  Dividends), linked to the dividend: editing the Income updates the dividend, and deleting either removes both
- Hovering the total in the middle of a pie chart shows the exact amount

### Changed
- Clicking a dropdown opens the app's own list: every option, grouped, scrollable, with a search box for long lists
- Add transaction lists accounts in a fixed order: Bank, Cash, Wallets & gift cards, Credit card

### Fixed
- In Chrome on Linux a dropdown could open cut short, hiding the last items, or pick an item when the mouse button
  was released

## 1.3.0 (2026-11-03)

### New
- **Wallets & gift cards:** Amazon Pay balance, gift cards, vouchers and reward points get their own section on
  Accounts and their own line in net worth. Spend from them (payment mode "Wallet / gift card"), receive cashback or
  a gift card into them, or top them up from your bank
- **Gold and silver from Add transaction:** choosing a gold or silver investment under Invest asks for the rate and
  weight (and purity for your own gold types), like the investment's own page. A payment that has no weight yet can
  be given one from its Edit screen, without recording a second payment
- **Payment mode** on the investment and loan payment forms (instalments, deposits, gold purchases, a new FD's
  deposit, EMIs, prepayments); card EMIs are recorded as Credit Card
- **Investments list:** "all instalments paid" once every instalment is paid, and "matured · close it" after the
  maturity date
- A maturity entered on Add transaction that brings back everything invested closes the investment, as its Close
  button does ("Undo closing" reverses it)

### Changed
- An RD, gold savings scheme or chit fund's instalments are due on its **start date's day** each month; there is no
  separate due day to enter
- Gold and silver pages show one table (each purchase with what it cost) and a warning for any payment without a weight
- FDs aren't offered under Invest (an FD gets its deposit when you add it); gold and silver aren't offered under
  Maturity (they're sold or closed on their own page)
- The month picker reads "November 2026" in full, with ‹ › joined to it
- The Transactions totals show each figure in its own colour, with net in green or red
- Dropdowns open when you release the mouse button

### Fixed
- An income or maturity could be saved with the payment mode of an earlier entry; existing ones are cleaned up
- The back button, Cancel, Save and Delete return to the page you came from (e.g. the same month of Transactions)
- In Chrome on Linux a long dropdown could pick an item by itself as it opened
- A gold savings scheme counted this month's instalment as "due and not paid" before its due date
- Deleting a gold or silver payment from Transactions failed; now its weight record goes with it (a sold one is refused)
- Editing a gold payment's amount or date keeps its record in step

### Upgrading
`git pull`, then start the app as usual. Database changes are applied automatically, after a backup.
If you kept a wallet or gift card as a Cash account, add it under Wallets & Gift Cards and make the old one inactive.

## 1.2.1 (2026-10-30)

### Fixed
- Editing a Fixed Deposit's amount now also changes the money that went into it (the deposit transaction, or the
  amount already invested), so "Invested" no longer shows a gain that doesn't exist and the bank balance stays right.
  If an FD is already out of step, open it, click **Edit** and **Save** to set it right

### Changed
- New transactions start with **yesterday's** date (Today is one tap away)
- A round back button next to the title on Add / Edit transaction, investments and loans

## 1.2.0 (2026-10-23)

### New
- **Monthly Budget:** plan your income and expenses for up to three months at a time
  - your own budget items, kept separate from your categories and transactions
  - an amount and an optional note per item and month
  - tick payments as done to see **Paid** and **Still to pay**
  - **Sufficient** or **Short by** shows whether the month's income covers its expenses
  - **Copy** the previous month, **Clear** a month, **Delete** a month, **Add month**
- **ⓘ help buttons:** short explanations next to terms such as transaction types, principal, payment mode,
  close vs delete, current value, CNC / MTF / intraday, prepayment and card dues
- **Dashboard:** "Where the money went" shows the top 6 categories, with the rest added up as "Others"

### Changed
- **Money Manager is now called Accounts.** The sidebar order is Dashboard, Transactions, Accounts, Investments,
  Loans & EMIs, Monthly Budget, Reports, Settings
- **Redeem is now called Maturity** (money coming back from an investment). The transaction types are in the order
  Income, Expense, Transfer, Invest, Maturity, and fit on one row on phones
- Categories are listed alphabetically

### Upgrading
`git pull`, then start the app as usual. Database changes are applied automatically, after a backup.

## 1.1.0 (2026-10-13)

### New
- **Money Manager:** banks (savings / current / salary), credit cards (issuer, limit, bill day, due day), cash,
  investments and loans on one page, with net worth
- **Investments** with a type per investment and its own calculation:
  - Fixed Deposit (interest payouts or cumulative, tenure in years + months + days, the bank it's held at)
  - Recurring Deposit (due day, instalments already paid, missed instalments)
  - PPF (yearly deposits, monthly lowest-balance interest)
  - Stocks: trading journal with CNC buy / sell, MTF buy / sell, intraday and others (named by you), charges,
    dividends (kept out of the account's value, since they're paid to your bank), and a profit goal
  - Gold coins and silver bars: purchases with date, amount, rate, weight, bill name, payment account, document
  - Gold savings scheme ("Gold Tree"): monthly amount, months paid and missed, grams so far
  - Chit fund: monthly instalment, due day, instalments already paid, prize
  - Other holdings with a current value you type in
- **Close** an investment (matured, broken early, sold out): the closing amount and transaction are recorded;
  **Undo closing**; **Delete** removes an investment with all its records (a backup is saved first)
- **Loans & EMIs:** credit card EMIs and personal loans, schedule, prepayments (reduce tenure or EMI), loans that
  were already running, undo last action; only interest counts as an expense
- **Dashboard:** net worth (have vs owe), investments by type, coming up (EMIs, instalments, interest payouts)
- **Backup to a folder** (pen drive, other disk) and **restore** from a backup
- Payment modes **Reward Points** and **Other** (Other asks what it was)

### Changed
- Automatic backup once a week (and before upgrades and restores); the newest 10 are kept
- Dropdowns no longer change when the mouse wheel scrolls over them after a pick
- Werkzeug updated to 3.1.9 in the bundled libraries

### Security
- The app refuses requests that aren't addressed to this computer (127.0.0.1 / localhost), which blocks
  "DNS rebinding" from web pages; this also protects the password-reset link
- Database, key and backup files are readable only by you (folders 700, files 600)
- The browser no longer remembers what you type in the app's fields (form history is off; login fields unchanged)
- Account names are always shown as plain text in the transactions list

### Upgrading
`git pull`, then start the app as usual. Database changes are applied automatically, after a backup.

## 1.0.0 (2026-10-07)

First public release.

- Record expenses, income, transfers, investments and redemptions; date defaults to today
- Credit card spending counted once: swipes are expenses, bill payments are transfers; card outstanding shown
- Investments tracked as principal; only the gain or loss on redemption counts as income
- Starting balances "as on" a date for every account
- Dashboard, monthly summary, category totals, month × category grid, payment-mode report, Indian financial year
- Editable accounts, categories and payment modes
- Login with password and authenticator app (MFA), password reset by email, terminal recovery commands
- Light, dark and auto theme
- Automatic daily backups, CSV export, `--demo` mode with sample data
- Runs offline on Linux with only Python 3.10+ (Flask bundled)
