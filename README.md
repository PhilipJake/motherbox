# MotherBox

**Repair operations, service tracking, and technician commissions in one workspace.**

MotherBox is a browser-based application for managing repair units from intake through technical work and release. It combines a static web frontend with a Google Apps Script API and a Google Spreadsheet database.

## What MotherBox does

- **WorkStation:** Register and track units, assignments, status changes, follow-ups, transfers, and time in each stage.
- **Technical progress:** Record technician findings and repair updates, including video references.
- **Services:** Maintain a searchable service ledger with service completion, payment, release, and commission details.
- **Commission payouts:** Request payouts by request ID, preview a technician-grouped PDF, and record administrator releases.
- **Reports:** Generate monthly unit PDFs with reported concerns and detailed technical progress reports in PDF and DOCX formats.
- **Administration:** Manage approved accounts and roles, with activity records for important operations.

## How it is structured

MotherBox has two independently deployed parts:

1. **Frontend:** Static HTML, CSS, and JavaScript hosted on GitHub Pages or another static web host.
2. **Backend:** A Google Apps Script web app that validates requests and reads or updates the Google Spreadsheet.

The browser communicates with the Apps Script backend through the iframe bridge in `gs/Bridge.html`.

### Project files

| Path | Purpose |
| --- | --- |
| `index.html` | Public entry page |
| `pages/` | Sign-in, dashboard, WorkStation, and Services pages |
| `css/styles.css` | Shared frontend styles |
| `js/app.js` | Frontend behavior and PDF report generation |
| `js/config.js` | Apps Script web app URL used by the frontend |
| `js/jspdf.umd.min.js` | Locally bundled PDF library |
| `js/jspdf.plugin.autotable.min.js` | Locally bundled PDF table plugin |
| `js/pdfjs/` | Locally bundled PDF.js renderer, worker, and license for the report preview |
| `gs/Code.gs` | Apps Script API and business logic |
| `gs/setup.gs` | Spreadsheet setup, migrations, validation, and triggers |
| `gs/Bridge.html` | Frontend-to-backend iframe bridge |
| `assets/` | MotherBox branding assets |
| `package.json`, `package-lock.json` | Pinned PDF library dependencies |

## Deployment

Deploy the backend and frontend separately.

### 1. Configure the Apps Script backend

1. Open the Apps Script project connected to the MotherBox spreadsheet.
2. Add or update `gs/Code.gs`, `gs/setup.gs`, and `gs/Bridge.html`.
3. Deploy the project as a web app using access settings appropriate for your team.
4. Copy the deployed web app URL into `appsScriptUrl` in `js/config.js`.
5. In the spreadsheet, run **MotherBox → Set up dashboard sheets** and approve the requested permissions.

Setup creates or updates the required worksheets and headers, including `Accounts`, `Database`, `Repair Records`, `Activity Log`, `Services`, and `Takeover Requests`. It also configures the Warehouse technician and dashboard maintenance triggers.

### 2. Configure and publish the frontend

Publish the project files to a static web host, such as GitHub Pages. Keep `js/config.js` pointed at the current Apps Script deployment.

The PDF libraries are already included under `js/`, so `node_modules` is not required on the published site. Keep `package.json` and `package-lock.json` in the repository for dependency reproducibility.

### 3. Verify the deployment

After publishing, check the following in the live application:

- Sign-in and role-based access
- WorkStation search, status changes, transfers, and follow-ups
- Technician repair records and service updates
- Monthly unit and technical progress report downloads
- Commission request preview and administrator payout release
- Activity Log entries and spreadsheet updates

Redeploy the Apps Script web app after backend changes. Run **Set up dashboard sheets** again when a backend update changes worksheet structure, migrations, or triggers.

## Accounts and access

At least one trusted, active account must have the `Admin` role in the `Accounts` sheet. Keep at least one active administrator and restrict direct access to the Accounts sheet.

Account creation, password reset, and deactivation are available from the spreadsheet’s Apps Script menu:

- **MotherBox → Add or reset approved account**
- **MotherBox → Deactivate account**

Role values are case-insensitive. New accounts default to the `User` role. Account names and technician colors can be managed in the `Accounts` sheet.

Sign-in uses a one-time server challenge and PBKDF2 through the browser Web Crypto API. The backend maintains a signed-in session for each browser; protected actions require a valid session and the appropriate role.

## Workflows

### WorkStation

Units can be searched and filtered by code, client, unit, branch, status, technician, aging, overdue follow-ups, and takeover requests. WorkStation tracks received, technical, and warehouse time; missing dates are shown as unknown rather than estimated.

Users can request to take over assigned work with a reason. Administrators can approve or decline requests, or take over work directly. Takeovers and follow-up activity are recorded in the Activity Log. Units at a branch can still have follow-ups before customer release. Marking a follow-up complete clears the 7+ day follow-up alert, which starts counting again from the last completion date. The last completion time and completing account are visible on the unit card and follow-up panel, even when a new follow-up is scheduled. Open follow-ups close automatically when a unit is released or marked replaced.

Units marked `Ready for Release` are transferred to their branch first, then released to the customer in a separate action. A `Pull Out` indicates a customer withdrawal: transferring it out records the customer handoff immediately, sets its location to `Customer`, and keeps its status `Pulled Out`.

Moving a unit to `Warehouse` assigns the built-in Warehouse technician and records the transfer. Returning it to `In Repair` restores its previous technician. Database releases update linked service release status.

### Services and commissions

The Services page is backed by the `Services` worksheet.

- Technicians can record services for their own account; administrators can select any active technician.
- New services begin as `In Repair`. Service Done and Payment are required before a service can move to `Ready for Release` or be released.
- Service records can be searched and filtered by code, client, unit, branch, status, technician, and recorded date.
- Commission is calculated using the administrator-configured percentage (30% by default) and is counted as earned only after the associated unit is released. Administrators can update the rate in the standalone MotherBox application; changes apply to all services, including existing records. Commission amounts already recorded in payout requests remain historical.
- Commission by technician shows the amount available to request and total earned from all released services, including commissions already requested or paid out. Pending commission is shown separately.
- Eligible released commissions can be submitted as a payout request. Requested commissions leave the available list, while the service record and request history remain in the spreadsheet.
- Each request has a persistent ID and a PDF preview with per-technician subtotals. Administrators can release the payout; the release is recorded in the Services worksheet and Activity Log.
- After payout release, the associated services remain in the worksheet and request history but are hidden from the active Services list and Available Commissions.
- Pending commission is an estimate for eligible unreleased services; it is not included in earned commission.

The built-in `warehouse` account is excluded from technician commission totals. Service corrections and payout actions are recorded in the Activity Log.

### Reports

- **Monthly operations report:** A branded PDF with an executive summary, key highlights, workload interpretation, management conclusion, and tables for monthly registrations, technical completions, branch handoffs, customer releases, replacements, repair updates, and follow-ups, plus a current backlog and overdue-follow-up snapshot. It includes a timeline for any current unit with recorded activity during the selected month, including units registered earlier; the intake list separately shows transfers to technical during that month. Activity counts rely on logged events, so legacy actions absent from the Activity Log are not included. A CSV export is not provided.
- **Technical progress report:** A branded PDF and DOCX with an executive summary, key highlights, reporting interpretation, management recommendations, conclusion, and an in-dashboard MotherBox PDF viewer with page navigation and zoom controls. It includes monthly operating activity, repair updates submitted during the period, a current workload snapshot, a unit activity timeline for existing units touched during the month, and details for units transferred to technical during the month. Workload is measured when the report is generated; targets and financial totals are omitted because MotherBox does not store the required dated target/payment data.
- **Services report:** A paginated PDF with filters, technician commission totals, and service details.
- **Payout request PDF:** A management-ready preview grouped by technician, with Payment/Labor, Service Done, commission, and sign-off fields.

## Spreadsheet maintenance

The Services cache is loaded during sheet setup and refreshed by an Apps Script trigger every five minutes. Sheet edits, service updates, and row removals invalidate the cache so subsequent requests can reload current data.

Sheet setup also applies schema migrations and data repairs required by the deployed backend. Review the Apps Script execution log if setup, report generation, or a backend request fails.

## Run locally

Serve the project directory with a static web server:

```powershell
npx serve .
```

Open the local address printed by the server, normally `http://localhost:3000`. The browser still needs to reach the deployed Apps Script web app and spreadsheet data. Opening the files directly with `file://` is not recommended.

## Security notes

- Do not commit passwords, tokens, or other credentials.
- Keep the `Accounts` sheet restricted to trusted administrators.
- Choose Apps Script web app access settings that match your organization’s security requirements.
- `node_modules/` is excluded by `.gitignore`; do not commit it.
