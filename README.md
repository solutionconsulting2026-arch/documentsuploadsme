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
