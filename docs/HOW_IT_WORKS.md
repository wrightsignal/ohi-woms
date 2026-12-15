# How the OHI Work Order System Works

*A plain-language guide for the product owner. No coding knowledge needed.*

This guide explains what each piece of the app's "stack" does (GitHub, Vercel, Supabase, localhost, Mailpit, QuickBooks and the rest) and how they fit together. The diagrams display as pictures when you open this file on GitHub.

---

## 1. The big picture in one paragraph

The app is a **website** that your office staff and field techs open on a computer or phone. The website's code lives on **GitHub**. **Vercel** takes that code and runs it on the internet so people can reach it. Everything the app *remembers* (customers, jobs, quotes, photos, who's allowed in) is kept in **Supabase**. When the app needs to send an email, it hands it to **Resend** (live) or **Mailpit** (practice). When it needs to talk to the books, it talks to **QuickBooks Online**. While Claude and you are building features, a complete practice copy of all of this runs on your own computer, which is what **localhost** means.

### A restaurant analogy

| Piece | Restaurant equivalent | What it does for the app |
|---|---|---|
| **The app's code** (Next.js) | The recipes | Instructions for every screen and every button |
| **GitHub** | The master recipe binder, with a history of every change | Stores the code and keeps every past version |
| **Vercel** | The kitchen and dining room open to the public | Runs the code on the internet at a web address |
| **Supabase** | The walk-in fridge and pantry, with a locked office | Stores all data and files, and checks who's allowed to see what |
| **Resend** | The delivery driver | Sends real emails (sign-in codes, quotes, @mentions) |
| **QuickBooks Online** | The accountant down the street | Your books; the app will send invoices there and read payments back |
| **localhost** | A test kitchen in your basement | A private copy of the whole restaurant on your computer |
| **Mailpit** | A fake mailbox in the test kitchen | Catches emails during testing so none reach real people |
| **Claude Code** | The chef writing and testing new recipes | Writes the code, tests it, and saves it to GitHub |

---

## 2. The live system: what happens when someone uses the app

```mermaid
flowchart LR
    subgraph People["👷 People"]
        Phone["Field tech<br/>on a phone"]
        Desk["Office staff<br/>on a computer"]
    end

    subgraph Vercel["☁️ Vercel (runs the app)"]
        App["The OHI app<br/>(Next.js code)"]
    end

    subgraph Supabase["🗄️ Supabase (stores everything)"]
        Auth["Sign-in<br/>(who you are)"]
        DB["Database<br/>(jobs, customers, quotes...)"]
        Files["File storage<br/>(photos, PDFs)"]
    end

    Resend["✉️ Resend<br/>(sends real email)"]
    QBO["📒 QuickBooks Online<br/>(the books)"]

    Phone -->|opens the website| App
    Desk -->|opens the website| App
    App <--> Auth
    App <--> DB
    App <--> Files
    App -->|sign-in codes, quotes,<br/>@mention alerts| Resend
    App <-->|connect, and later<br/>invoices + payments| QBO
    Resend -->|email| People
```

**Walking through one example: a tech adds a daily log with a photo.**

1. The tech opens the app on their phone. The phone downloads the screen from **Vercel**.
2. They type a note and take a photo. The phone **shrinks the photo** (to about 2000 pixels) so it uploads faster.
3. If there's no signal, the phone **holds the log and photo** and keeps trying until it gets a connection. (This is the "upload queue.")
4. When it sends, the app on **Vercel** checks with **Supabase**: "Is this person signed in, still active, and assigned to this job?"
5. If yes, the note goes into the **Supabase database** and the photo into **Supabase file storage**.
6. If the note @mentions someone, the app asks **Resend** to email that person.

---

## 3. Each piece, explained

### GitHub: the code's home and history
- **What it is:** A website that stores code. Your project lives at `github.com/zbourgraf/ohi-woms`.
- **Why it matters:** Every change is saved as a **commit** (a snapshot with a note about what changed). Nothing is ever truly lost; you can go back to any earlier version.
- **Branches:** A branch is a separate line of work. `main` is the official version. Other branches (like `branch-1`) hold work that isn't finished or approved yet.
- **Pull request (PR):** A request to merge a branch into `main`. It's the "review before it goes live" step.
- **Automatic checks (CI):** Every time code is pushed to GitHub, GitHub runs a robot checklist (set up in `.github/workflows/ci.yml`):
  - Is the code tidy? (lint)
  - Do all the pieces fit together? (typecheck)
  - Do the business rules still give the right answers? (tests, such as "does a rejected change order drop out of the totals?")
  - Does the app build?
  - Do the database security rules still block the right people? (database tests)

  A green check ✅ means everything passed. A red ✗ means something broke and should be fixed before it goes live.

### Vercel: where the app runs
- **What it is:** A hosting service. It takes the code from GitHub, builds it, and serves it at a web address.
- **How it gets updates:** Vercel is connected to the GitHub project (that link is set up in Vercel's own dashboard, not in the code). When `main` changes, Vercel builds and publishes the new version, usually in a minute or two. Other branches can get their own temporary **preview** web address, so you can try a change before it goes live.
- **Settings it holds:** Vercel stores the app's **environment variables**: the passwords and keys the app needs to reach Supabase, Resend and QuickBooks (see section 7). They're kept in Vercel, never in GitHub.
- **What it doesn't do:** Vercel doesn't store your data. If Vercel were wiped, you'd redeploy from GitHub and nothing would be lost, because the data lives in Supabase.

### Supabase: the data, the files and the gatekeeper
Supabase is really four things in one:

| Part | Plain meaning | In your app |
|---|---|---|
| **Database** (Postgres) | Giant, very organized spreadsheets that link to each other | Customers, sites, jobs, visits, quotes, projects, stages, change orders, daily logs... |
| **Auth** | The front desk that checks IDs | Sign-in by a 6-digit code emailed to you (no passwords) |
| **Storage** | A filing cabinet for files | Job photos and documents (`job-files`), signed change orders (`change-order-files`, office-only) |
| **Row-Level Security (RLS)** | A rule on every drawer saying who may open it | Field users can only see their own assigned jobs and never see money |

- **Migrations:** The files in `supabase/migrations/` are step-by-step instructions for building the database's tables ("add a Projects table", "add change order lines"). Running them in order builds an identical database anywhere: on your laptop, on a test copy, or live.
- **Studio:** Supabase's web dashboard, where you can look at the tables directly, like opening a spreadsheet.

### localhost: the practice copy on your computer
- **What it is:** "localhost" means "this computer." When the app runs at `http://localhost:3000`, it's running only on your laptop. Nobody else can see it.
- **Why it exists:** It's a safe place to build and try things. You can break it, reset it, and fill it with fake customers without touching real data.
- **What runs locally:**

| Address | What it is |
|---|---|
| `http://localhost:3000` | The OHI app itself (practice copy) |
| `http://localhost:54323` | Supabase Studio: browse the practice database |
| `http://localhost:54324` | **Mailpit**: the practice inbox |
| `localhost:54321` / `54322` | Behind-the-scenes Supabase connections (you won't open these) |

- **How it starts:** Supabase's local copy runs inside **Docker** (a program that runs mini-computers on your machine). Two commands start everything: `npm run db:start` (starts the local Supabase) and `npm run dev` (starts the app).

### Mailpit: the fake inbox
- **What it is:** An email catcher that comes with local Supabase. Any email the practice app sends lands here instead of going out to the internet.
- **Why it matters:** You can test "email this quote to the customer" or "send me my sign-in code" without bothering a real customer. Open `http://localhost:54324` to read whatever the app "sent."
- **In the code:** `src/lib/email.ts` decides where email goes:
  1. If a Resend key is set (live site) → send for real through **Resend**.
  2. Otherwise, if Mailpit is set (your laptop) → drop it in **Mailpit**.
  3. Otherwise → just write a note in the log and send nothing.

### Resend: real email
- **What it is:** An email-sending service for apps.
- **Status:** Planned for the live site. It needs OHI's email domain set up (a few DNS records so emails from the app don't land in spam).

### QuickBooks Online (QBO)
- **What's built:** An Admin can connect the app to QuickBooks (Admin › QuickBooks). The connection's keys are stored **encrypted** in the database and refresh themselves automatically.
- **What's coming:** Pushing invoices to QBO, and reading payments and balances back (so the dashboard's "Outstanding" column fills itself in). This waits on a QuickBooks **sandbox**, a fake company file for testing.
- **"OAuth":** The "Connect to QuickBooks" button sends you to Intuit's site to approve access, then back to the app. The app never sees your QuickBooks password; it only gets a revocable key.

### Claude Code: the builder
- Reads and writes the code on your computer, runs the tests, and saves (commits) the work. Pushing to GitHub is a separate step, so your laptop can be ahead of GitHub until work is pushed.
- Follows the project rules in `AGENTS.md` and the plan in `planning/DEVELOPMENT_PLAN.md`.

---

## 4. How a change gets from an idea to the live site

```mermaid
flowchart TD
    A["💡 You describe a feature<br/>to Claude"] --> B["🧑‍🍳 Claude writes the code<br/>on your laptop"]
    B --> C["🧪 Try it on localhost<br/>(practice app + Mailpit)"]
    C -->|looks right| D["💾 Commit<br/>(saved snapshot on your laptop)"]
    C -->|needs changes| A
    D --> E["⬆️ Push to GitHub"]
    E --> F["🤖 GitHub runs the checks (CI)"]
    F -->|❌ something broke| B
    F -->|✅ all green| G["🔀 Merge into main<br/>(often via a pull request)"]
    G --> H["☁️ Vercel builds and publishes"]
    G --> I["🗄️ New database migrations<br/>applied to live Supabase"]
    H --> J["🌐 Live site updated"]
    I --> J
```

**Two things to remember:**
- **Committed ≠ pushed ≠ live.** A commit only lives on your laptop. A push puts it on GitHub. A merge to `main` (plus Vercel's build) makes it live.
- **Database changes are a separate step.** Vercel updates the *code*, but if a feature added new tables (a new migration file), those have to be applied to the live Supabase database too. If the code goes live before its tables exist, the new screens will show errors.

---

## 5. Practice vs. live, side by side

```mermaid
flowchart LR
    subgraph Local["💻 Your laptop (localhost)"]
        L1["App<br/>localhost:3000"]
        L2["Supabase in Docker<br/>(fake data from seed.sql)"]
        L3["Mailpit inbox<br/>localhost:54324"]
        L4["QuickBooks sandbox<br/>(fake company)"]
        L1 --- L2
        L1 --- L3
        L1 -.- L4
    end

    subgraph Live["🌐 The internet (production)"]
        P1["App on Vercel"]
        P2["Supabase cloud<br/>(real data)"]
        P3["Resend<br/>(real email)"]
        P4["Real QuickBooks"]
        P1 --- P2
        P1 --- P3
        P1 -.- P4
    end

    GH["📚 GitHub<br/>(same code for both)"]
    GH --> Local
    GH --> Live
```

| | On your laptop (localhost) | Live (production) |
|---|---|---|
| Who can see it | Only you | Everyone you've invited |
| App runs on | Your computer | Vercel |
| Data | Fake test data, safe to wipe | Real customers and jobs |
| Email | Caught in Mailpit | Really sent through Resend |
| QuickBooks | Sandbox (fake company) | OHI's real books |
| Keys/settings | `.env.local` file on your laptop | Vercel's settings page |

The plan also calls for a **staging** copy: a live-on-the-internet practice site with its own separate Supabase, used for a week-long pilot with the office and a couple of techs before each go-live.

---

## 6. Who can see what (and how it's enforced)

There are three roles:

| Role | Who | Can see money? | Sees which jobs? |
|---|---|---|---|
| **Admin** | Owner | ✅ Yes | All, plus Users and QuickBooks settings |
| **Office** | Office staff | ✅ Yes | All |
| **Field** | Techs, foremen | ❌ Never | Only service calls they're on a visit for, and projects where they're foreman or crew |

```mermaid
flowchart TD
    U["Someone taps a button"] --> P{"Gate 1 — the app (proxy):<br/>signed in at all?"}
    P -->|no| L["Sent to the login page"]
    P -->|yes| S{"Gate 2 — the app's code:<br/>active user? right role?"}
    S -->|no| H["Sent home / signed out"]
    S -->|yes| R{"Gate 3 — Supabase RLS:<br/>is THIS person allowed<br/>THIS row of data?"}
    R -->|no| N["Nothing comes back"]
    R -->|yes| OK["✅ Data shown or saved"]
```

**Why three gates?** Each one is a backup for the others. The most important is **Gate 3**, inside the database itself. Even if a bug in the app's screens tried to show a tech a quote total, the database would refuse to hand it over. That's why all dollar amounts (quotes, change orders, budgets, contract amounts) are kept in **separate tables** that Field users have no permission to open at all.

These rules are tested automatically. The files in `supabase/tests/` pretend to be a Field user and check, for example, that "a Field user gets nothing back from the quotes table." GitHub runs these tests on every push.

---

## 7. Keys and secrets: what they are, where they live

Apps prove who they are to each other with long random strings called **keys** (think of them as passwords for software). The app reads them from **environment variables**: settings kept *outside* the code.

| Setting | What it's for | Safe to share? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase's address | Yes; it's public by design |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Lets browsers talk to Supabase (RLS still applies) | Yes; it's public by design |
| `SUPABASE_SECRET_KEY` | Master key that **skips all security rules**. Used only for admin tasks like inviting users | 🔒 **Never** |
| `RESEND_API_KEY` | Lets the app send email as OHI | 🔒 Never |
| `EMAIL_FROM` | The "from" address on emails | Yes |
| `QBO_CLIENT_ID` / `QBO_CLIENT_SECRET` | Identifies the app to Intuit | 🔒 Secret is never shared |
| `QBO_TOKEN_KEY` | Encrypts the saved QuickBooks connection | 🔒 Never |
| `QBO_ENVIRONMENT` | `sandbox` (fake) or `production` (real books) | Yes |
| `APP_URL` | The app's web address, used in email links | Yes |
| `MAILPIT_URL` | Where the practice inbox is (laptop only) | Yes |

**Where they live:**
- On your laptop: in a file called `.env.local`. It's deliberately **excluded from GitHub**, so it never gets uploaded.
- On the live site: in **Vercel's** project settings.

**Golden rule:** Keys go in `.env.local` or Vercel's settings, never in an email, a chat, a screenshot or a code file.

---

## 8. Where things are in the project folder

You don't need to read the code, but it helps to know the neighborhoods:

| Folder / file | What's in it |
|---|---|
| `planning/DEVELOPMENT_PLAN.md` | The plan, every decision made, and current status. **Start here.** |
| `AGENTS.md` | Ground rules Claude follows when building (money in cents, security on every table...) |
| `src/app/` | The screens. Each folder is a page (e.g. `jobs/`, `projects/`, `customers/`, `admin/`) |
| `src/lib/rules/` | Business rules as plain math (invoicing status, % complete, change order totals, job numbering), each with tests next to it |
| `src/lib/email.ts` | Decides Resend vs. Mailpit |
| `src/lib/qbo/` | Everything that talks to QuickBooks |
| `src/lib/pdf/` | Builds the quote and change order PDFs |
| `src/lib/upload-queue/` | The "hold it until there's signal" feature for phones |
| `supabase/migrations/` | Step-by-step database construction instructions |
| `supabase/tests/` | Security tests (who can see what) |
| `supabase/seed.sql` | Fake starter data for your laptop copy |
| `.github/workflows/ci.yml` | The robot checklist GitHub runs on every push |

---

## 9. Common questions

**What happens if Vercel goes down?**
The website is unreachable until it's back, but no data is lost: the data lives in Supabase and the code lives in GitHub.

**What happens if Supabase goes down?**
The site loads but can't show or save anything. Techs' phones keep queued logs and photos and send them once it's back. Supabase handles backups; confirming the backup and restore setup is on the Phase 4 "hardening" list.

**What happens if QuickBooks disconnects?**
Only the QuickBooks features stop. An Admin reconnects it from Admin › QuickBooks. Everything else keeps working.

**Why sign in with an emailed code instead of a password?**
Nothing to forget, nothing to reuse, and turning someone off in Users (Admin) locks them out immediately while keeping their history.

**Why are dollar amounts stored as cents?**
Computers can be slightly wrong with decimals (0.1 + 0.2 isn't exactly 0.3 to a computer). Storing $12.34 as 1234 cents keeps every total exact.

**Could another developer take this over?**
Yes. Everything they'd need is in GitHub (code, plan, rules, database instructions, tests). You'd also give them access to Vercel and Supabase and hand over the keys securely, not by email.

---

## 10. Glossary

| Term | Plain meaning |
|---|---|
| **API** | A way for two programs to talk to each other (e.g. the app asking QuickBooks for an invoice) |
| **Branch** | A separate line of work in GitHub, kept apart from `main` until approved |
| **Build** | Turning the code into a finished, runnable website |
| **CI** (Continuous Integration) | GitHub's automatic checklist that runs on every push |
| **Commit** | A saved snapshot of the code with a short note |
| **Deploy** | Publishing a new version to the live site |
| **Docker** | Software that runs the local Supabase copy on your laptop |
| **Environment variable** | A setting (often a secret key) kept outside the code |
| **Localhost** | "This computer"; the private practice copy |
| **Merge** | Folding a branch's changes into `main` |
| **Migration** | A file of instructions that changes the database's structure |
| **Next.js** | The toolkit the app's screens are built with |
| **OAuth** | The "Connect to QuickBooks" approval flow; grants access without sharing a password |
| **Production** | The live, real system |
| **Pull request (PR)** | A request to merge a branch into `main`, where it can be reviewed |
| **Push** | Uploading commits from your laptop to GitHub |
| **PWA** | "Progressive Web App": a website that can be installed on a phone's home screen like an app |
| **RLS** (Row-Level Security) | Database rules deciding which rows each person may see or change |
| **Sandbox** | A fake, safe-to-break version of a service (e.g. a fake QuickBooks company) |
| **Seed data** | Fake starter records loaded into the practice database |
| **Server Action** | Code that runs on Vercel when someone clicks Save; it re-checks who they are every time |
| **Staging** | A live-on-the-internet practice copy for pilots, separate from real data |
| **Webhook** | A "call me when something changes" message, e.g. QuickBooks telling the app a payment arrived |
