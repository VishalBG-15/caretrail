# CareTrail — Transparent Patient Care & Insurance Claim Tracking

CareTrail tracks a hospital visit at **ABC General Hospital** the way you would track a parcel. One shared
**Care Case** (`CT-2026-1001`, …) moves through a strict, audited state machine that connects four roles:

| Role | What they do |
| :--- | :--- |
| **Patient** | Starts a visit (policy or self-pay + symptom chips), keeps a profile (location, age, blood group, allergies, emergency contact), adds and compares policies, answers insurer verification requests, sees the cost split, pays the remaining balance and prints the EOB |
| **Doctor** | Logs an ICD-10 diagnosis, ordered procedures, care mode (OPD / Inpatient) and medical necessity, then forwards the case to billing |
| **Billing** | Builds the itemised bill from the 8-item tariff (plus custom lines) with a live insurance vs. out-of-pocket estimator, then submits the claim |
| **Insurer** | Runs a policy auto-check, approves / part-approves / rejects each line with standard reason codes, requests verification, and settles |

```
CONSULTATION_PENDING ─► BILLING_PENDING ─► CLAIM_SUBMITTED ─► UNDER_REVIEW ⇄ ACTION_REQUIRED
                                                                   │
                                                                   └─► SETTLED  (or REJECTED if ₹0 approved)
```

Every transition is checked on the server (`409 Conflict` on an illegal move) and writes an immutable timeline event.

### Self-pay visits (no insurance)
A patient can start a visit with **No insurance (self-pay)**. Doctor and billing work as usual, but when billing
submits the bill there is no insurer step: the case goes straight to `SETTLED`, the bill is numbered `SP-2026-xxxx`,
and the full amount is the patient's balance due. Until the bill is issued (`CONSULTATION_PENDING` or
`BILLING_PENDING`) the patient can **attach a policy** to the visit, or switch an insured visit to self-pay, from the
"Insurance for this visit" card on the case page. Insurance agents never see self-pay visits.

### Admin and staff accounts
- **Admin:** one hospital admin account (`admin@caretrail.io`) is created at startup if no admin exists. Its
  password comes from `ADMIN_PASSWORD` (default `password123` for local use). The admin's dashboard lists every
  user and lets the admin **approve** staff sign-ups, **deactivate / activate** accounts and **reset passwords**.
- **Staff sign-up:** doctors (who pick a specialty), billing staff and insurance agents register on **Register**,
  but **cannot log in until the admin approves them**. Patients can log in at once.
- Staff dashboards show a **Care Team** table of every active staff member (`GET /api/staff`).

### Passwords
- **Change Password** (top bar): needs the current password and a new one of at least 8 characters.
- **Forgot password:** the user enters their email on the login page. This sends a reset request to the admin (no
  email is sent). The admin clicks **Reset Password** and gets a random temporary password, shown once, to pass on.
  Logging in with it forces the user to choose a new password before doing anything else.

### Appointments
A patient **books an appointment** instead of just starting a visit: they pick a doctor (with specialty), a date up to
30 days ahead, and a free 30-minute slot (09:00 to 12:30 and 14:00 to 16:30). A slot can hold one appointment per
doctor. The patient can **cancel** until the doctor logs the consultation, which frees the slot. Only the doctor the
visit is assigned to can log its consultation.

### Patient profile
Patients record their city and state, date of birth and gender, blood group and allergies, and an emergency contact,
at sign-up or later from **My Profile** on the dashboard. Doctors, billing and insurers see a patient snapshot
(age, gender, city, blood group, allergies highlighted) on the case, and the settlement summary prints it.

### What "3 lakh" means
Amounts use Indian digit grouping. **1 lakh = ₹1,00,000 (one hundred thousand rupees)** and
**1 crore = 100 lakh = ₹1,00,00,000 (ten million)**. A policy with a coverage limit of ₹3,00,000 is a "3 lakh"
policy: its **sum insured**, the most the insurer will pay for your treatment in one policy year. "Remaining cover" is
that limit minus what claims have already used. The app shows both forms, e.g. "₹5,00,000 = 5 lakh".

---

## Tech stack

| Layer | Tech |
| :--- | :--- |
| Backend | Java 17+, Spring Boot 3.5, Spring Security (stateless JWT + `@PreAuthorize`), Spring Data JPA / Hibernate, Bean Validation, Lombok, springdoc-openapi |
| Database | MySQL 8 on `localhost:3306` (auto-created, `ddl-auto: update`, seeded on first start) |
| Frontend | React 18 + TypeScript (Vite), Tailwind CSS 3, React Router 6, Axios, lucide-react, react-hot-toast |

---

## Quick start on a laptop (no MySQL, no Maven)

Needs only **Java 17+** and **Node.js 18+**. Double-click **`start-local.cmd`**, or run:

```powershell
.\start-local.ps1
```

This starts the API with the `local` profile on `http://localhost:8081` (an H2 database saved in `backend\data`,
so your cases survive restarts), starts the web app on `http://localhost:5173`, and opens your browser. The first
run downloads Maven and the libraries through the bundled Maven wrapper, so allow a few minutes.

| Task | Command |
| :--- | :--- |
| Stop everything | `.\stop-local.ps1` (or close the two "CareTrail" windows) |
| Reset to the seeded demo data | `.\start-local.ps1 -ResetData` |
| Use other ports | `.\start-local.ps1 -ApiPort 8090 -WebPort 5174` (pass the same ports to `stop-local.ps1`) |

Port 8081 is the local default because 8080 is often taken by other web servers such as Apache.

The API runs from a packaged jar, so an editor or another build rewriting `target\classes` cannot break it while it
is running. After changing backend code, run `stop-local.ps1` and `start-local.ps1` again. The server log is also
written to `backend\logs\caretrail-local.log`.

---

## Hosting on Render

The repository includes a [Render Blueprint](render.yaml) and a [Dockerfile](Dockerfile). Together they create:

- **one free web service** that serves both the website and the API from the same address (the React build is
  bundled into the Spring Boot jar, so there is no cross-site configuration), and
- **one free PostgreSQL database** (Render has no MySQL). The `render` Spring profile connects to it.

Steps: push this repository to GitHub, then in Render choose **New > Blueprint**, pick the repository and click
**Apply**. Render builds the image and gives you an `https://<name>.onrender.com` address. The login-token secret
and the admin password are generated by Render. To log in as admin (`admin@caretrail.io`), copy `ADMIN_PASSWORD`
from the service's **Environment** tab.

Limits of the free plan: the service sleeps after about 15 minutes without visitors (the next visit takes up to a
minute), and free PostgreSQL databases are deleted after about 30 days. The seeded demo accounts use the
password `password123`, so change or remove them before sharing the address widely.

---

## Full setup with MySQL (no Docker)

### Prerequisites
- **JDK 17 or newer** (tested on JDK 25)
- **Maven 3.9+**, or use the bundled wrapper (`.\mvnw.cmd` on Windows, `./mvnw` elsewhere) in place of `mvn`
- **Node.js 18+** (tested on Node 24)
- **MySQL 8** running on `localhost:3306`

### 1. Start the backend

```bash
cd backend
# Defaults: DB_USERNAME=root, DB_PASSWORD=root. Override if yours differ:
#   PowerShell:  $env:DB_USERNAME="root"; $env:DB_PASSWORD="secret"
#   bash:        export DB_USERNAME=root DB_PASSWORD=secret
mvn spring-boot:run
```

- The `caretrail_db` database is created automatically, and on first start the demo data below is seeded.
- API: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui.html`. Call `POST /api/auth/login`, click **Authorize**, then paste the token.

Optional environment variables: `JWT_SECRET` (at least 32 characters) and `CORS_ALLOWED_ORIGINS`
(default `http://localhost:5173,http://127.0.0.1:5173`).

### 2. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The app calls `http://localhost:8080` by default; to change that, copy
`.env.example` to `.env.local` and set `VITE_API_BASE_URL`.

### 3. Run the tests

```bash
cd backend
mvn test          # Full lifecycle integration test on in-memory H2 (no MySQL needed)

cd ../frontend
npm run build     # Strict TypeScript check + production build
```

---

## Demo logins

These seeded test accounts all use the password **`password123`**. To act as a role, sign in with that
account's email and password. There is no one-click role switching in the app: to try another role, sign out and
sign in as that account. Change these passwords, or delete the accounts, before real use.

| Role | Email | Name | Organisation |
| :--- | :--- | :--- | :--- |
| Patient | `patient@caretrail.io` | Aarav Sharma | Policyholder |
| Doctor | `doctor@caretrail.io` | Dr. Priya Nair | ABC General Hospital |
| Billing | `billing@caretrail.io` | Karthik Menon | ABC General Hospital |
| Insurer | `insurer@caretrail.io` | Meera Krishnan | ABC Health Insurance |
| Admin | `admin@caretrail.io` | Hospital Admin | ABC General Hospital |

### Seeded policies (Aarav Sharma)
| Plan | Policy No. | Limit | Utilised | Co-pay | Deductible |
| :--- | :--- | ---: | ---: | ---: | ---: |
| ABC Health Insurance · ABC Gold Shield | `POL-ABC-99421` | ₹5,00,000 | ₹2,420 | 10% | ₹0 |
| XYZ General Insurance · XYZ Corporate Care | `POL-XYZ-44108` | ₹3,00,000 | ₹0 | 20% | ₹500 |

### Seeded cases (one per stage)
| Case | Status | Try it as |
| :--- | :--- | :--- |
| `CT-2026-1001` | Consultation Pending (High Fever, Persistent Cough) | **Doctor**: complete the consultation |
| `CT-2026-1002` | Billing Pending (K35.80 Acute Appendicitis, Inpatient, 20% co-pay + ₹500 deductible) | **Billing**: build the bill and watch the estimator |
| `CT-2026-1003` | Claim Submitted (S52.50 Fracture, 4 items = ₹6,750, `CLM-2026-8801`) | **Insurer**: auto-check, request verification, settle |
| `CT-2026-1004` | Settled, Balance Due ₹780 (E11.9 Diabetes, ₹3,200 billed, ₹2,420 approved) | **Patient**: Pay Remaining ₹780, then Print Settlement Summary |

### Suggested 5-minute walkthrough
1. **Insurer** → `CT-2026-1003` → *Run Policy Auto-Check* (10% co-pay on medical lines, pharmacy rejected) → *Request Verification*.
2. **Patient** → the bell shows the case → answer the verification banner → case returns to *Under Review*.
3. **Insurer** → tweak a row (Approve / Partial / Reject + reason) → *Approve & Settle Claim*.
4. **Patient** → see the emerald/amber cost split → *Pay Remaining* → *Print Settlement Summary (EOB)* → save as PDF.
5. **Patient** → *Start New Care Visit* → **Doctor** → **Billing** → **Insurer** to run a brand-new case end to end.

---

## Architecture

```
caretrail/
├── backend/                         Spring Boot REST API
│   └── src/main/java/com/caretrail/
│       ├── config/       SecurityConfig, JwtAuthFilter, JwtUtil, AuthUser, OpenApiConfig, DataSeeder
│       ├── controller/   Auth, Catalog, Policy, CareCase, Claim controllers (thin, role-guarded)
│       ├── dto/          request/ (validated records) and response/ (records, never entities)
│       ├── entity/       7 JPA entities + enums/
│       ├── exception/    GlobalExceptionHandler (uniform JSON errors), InvalidCaseStateException (409), …
│       ├── repository/   Spring Data JPA repositories
│       └── service/      CareCaseService (state machine), CatalogService, PolicyService, AuthService, CaseMapper, Money
└── frontend/                        React + TypeScript + Tailwind SPA
    └── src/
        ├── api/          Axios client (JWT interceptor, 401 → login) + typed endpoints
        ├── context/      AuthContext (login, register, logout)
        ├── hooks/        useCatalog (cached catalog options)
        ├── types/        DTO mirrors
        ├── utils/        ₹ formatting, status maps, coverage estimator, change events
        ├── components/   Navbar, TimelineStepper, CostBreakdownCard, SettlementPrintModal, AuditTimeline, panels/…
        └── pages/        LoginPage, DashboardPage, CaseDetailPage
```

### API summary

| Method & path | Role | Guard |
| :--- | :--- | :--- |
| `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me` | public / any | – |
| `GET /api/catalog/options` | public | – |
| `GET /api/policies/my`, `POST /api/policies` | PATIENT | – |
| `GET /api/cases`, `GET /api/cases/{id}` | any (patients only see their own) | – |
| `POST /api/cases` | PATIENT | active, owned policy, or `policyId: null` for self-pay; optional doctor + free slot |
| `POST /api/cases/{id}/cancel` | PATIENT (own case) | `CONSULTATION_PENDING` |
| `GET /api/doctors`, `GET /api/doctors/{id}/slots?date=` | any logged-in user | – |
| `POST /api/auth/forgot-password` | public | – |
| `POST /api/auth/change-password` | any logged-in user | current password |
| `GET /api/admin/users`, `POST /api/admin/users/{id}/approve` (also `deactivate`, `activate`, `reset-password`) | ADMIN | – |
| `PUT /api/cases/{id}/policy` | PATIENT (own case) | `CONSULTATION_PENDING` / `BILLING_PENDING` |
| `GET` / `PUT /api/patients/me/profile` | PATIENT | – |
| `GET /api/staff` | any logged-in user | – |
| `PUT /api/cases/{id}/consultation` | DOCTOR (the assigned one) | `CONSULTATION_PENDING` |
| `POST /api/cases/{id}/billing` | BILLING | `BILLING_PENDING` |
| `POST /api/claims/{caseId}/request-verification` | INSURER | `CLAIM_SUBMITTED` / `UNDER_REVIEW` |
| `POST /api/claims/{caseId}/submit-verification` | PATIENT / BILLING | `ACTION_REQUIRED` |
| `POST /api/claims/{caseId}/auto-check` | INSURER | `CLAIM_SUBMITTED` / `UNDER_REVIEW` |
| `POST /api/claims/{caseId}/settle` | INSURER | `CLAIM_SUBMITTED` / `UNDER_REVIEW` |
| `POST /api/claims/{caseId}/pay-balance` | PATIENT | `SETTLED` (or `REJECTED`) + `BALANCE_DUE` |

Errors always share one shape: `{ timestamp, status, error, message, path, fieldErrors? }`.

### Adjudication rules
- **Auto-check** (suggestions only, nothing is saved except the first move to `UNDER_REVIEW`):
  `PHARMACY` lines are rejected as non-medical; if the doctor did not mark the visit medically necessary, every
  line is rejected as unsubstantiated; otherwise each line is paid at `billed × (100 − co-pay)%`. Any remaining
  deductible is then taken from the payable lines, and the total is capped at the remaining policy coverage.
- **Settle**: `APPROVED` pays the full billed amount, `REJECTED` pays ₹0, and `PARTIAL` needs an amount between ₹0
  and the billed amount (exclusive). Then `totalApproved = Σ approved`, `patientPayable = totalBilled − totalApproved`,
  the policy's utilised amount goes up by `totalApproved`, and any shortfall below the plain co-pay split on payable
  lines is taken off the deductible. Settlement is refused if the payout would exceed the remaining coverage.

### Deviations from the original spec (and why)
- **springdoc 2.8.9 instead of 2.6.0, with Spring Boot 3.5.6.** springdoc 2.6.0 breaks at runtime on Spring
  Framework 6.2 when a `@RestControllerAdvice` is present, and Boot 3.5 is needed for current JDKs. Lombok is
  pinned to 1.18.42 so the project compiles on JDK 24/25.
- **`pay-balance` also accepts `REJECTED` cases with a balance due.** A fully rejected claim still leaves the
  patient owing the bill, and the spec offered no other way to settle it.
- **The first auto-check moves a claim from `CLAIM_SUBMITTED` to `UNDER_REVIEW`** and logs an
  "Insurer Review Started" event, so the patient can see the insurer has picked the claim up.
- **H2 is bundled for the opt-in `local` profile and for `mvn test`.** The default profile runs on MySQL as specified.
- **No one-click demo role switcher or demo role cards.** The spec asked for them, but they let anyone become a
  Doctor, Billing user or Insurer in one click without a password, so they were removed. Every role signs in with its own credentials.
- **Extensions after the original spec:** an admin role with staff approval, password change and reset,
  appointment booking, an 8th entity
  `patient_profiles`, and self-pay visits (`care_cases.policy_id` is now nullable). See `PROJECT_SPEC.md` §11.

### Upgrading an existing database
Hibernate's `ddl-auto: update` adds the new `patient_profiles` table automatically, but it cannot relax the old
`NOT NULL` on `care_cases.policy_id`, which self-pay visits need.
- **Local mode (H2):** run `.\start-local.ps1 -ResetData` once (this re-seeds the demo data).
- **MySQL:** run `ALTER TABLE care_cases MODIFY policy_id BIGINT NULL;` once, or drop `caretrail_db` to re-seed.
