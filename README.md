# RHB SME Financing — Document upload link

Standalone app for the document link the RM sends from the CRM once every business owner has consented.

**Path:** `/documents/:ref` · sent to the applicant.

## Flow

| Step | What the applicant does |
|---|---|
| Verify | OTP to the applicant mobile on file |
| Upload | 6 months bank statements (required), SSM documents (required), financial accounts (optional) |
| e-Invoice | MyInvois registration and TIN |
| Submit | Application moves to credit assessment |

On submit the files are attached to the CRMNEXT lead and the lead moves to **Credit Approval in Progress**.

## Hosting

Built with `base: '/documents/'` and served under the main SME Financing domain (its `vercel.json` rewrites `/documents/*` here). Same domain means it shares the `/api/crm` proxy and, in demo mode, the main app's demo data.

```bash
npm install
npm run dev -- --port 5175   # http://127.0.0.1:5175/documents/APP-2026-01801
npm run build                # dist/documents
```

| Variable | Use |
|---|---|
| `VITE_DEMO_MODE` | `true` shows demo helpers (demo OTP 123456, sample documents) |
| `VITE_API_BASE` | Empty: demo data of the main app. Set: back-end API (see `API_CONTRACT.md`, section 6, in the main repo) |

## Link from the CRM with a lead ID

Like the site visit app, this app opens straight from the CRM with the lead ID in the URL. Without a lead ID it still opens and works end to end; nothing is sent to the CRM.

```
https://documentsuploadsme.vercel.app/?leadid=<LeadId>
```

Optional parameters pre-fill the screen: `company`, `amount`, `mobile`.

**Re-upload of rejected documents:** `&docs=bank,ssm,fin` shows and requires only those sections, with a banner; `&note=` adds the RM's reason. Use `&advance=0` so the lead's status is not moved.

**Mapping to CRM fields:** each file is attached with its document type first in the name (`BankStatement_<bank>_<from>_to_<to>_…`, `SSM_…`, `Financials_…`), so the CRM can map it to the right field. All files go to the DMS first; each upload returns a file ID, and one update then maps them:

| Document | CRM field |
|---|---|
| Bank statements | `Lea_ex11_28` |
| SSM documents | `Lea_ex11_30` |
| Management account statements | `Lea_ex11_31` |

When a type has several files, the first file's ID goes in the field; all files stay attached to the lead. With `advance=0` the files are uploaded but no update is sent, so no field is mapped.
`advance=0` attaches the files to the lead without moving its status (use it when several business owners each get a link and only the last should move the lead on).

Files are attached to the lead (CRMNEXT document API) and the lead moves to its next status. CRM calls go through the main SME Financing app's `/api/crm` proxy, which holds the CRM credentials and accepts browser calls only from this app's domain. No CRM credentials are kept in this repository or this Vercel project.
