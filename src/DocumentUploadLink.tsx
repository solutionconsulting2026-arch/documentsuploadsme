import type React from 'react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  TrendingUp,
  XCircle,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderCheck,
  ReceiptText,
  Sparkles,
  Trash2,
  UploadCloud,
  Building2,
} from 'lucide-react';
import { PROPERTY_DOCS } from './lib/propertyDocs';
import { data as api, DataError as ApiClientError } from './lib/data';
import { CRM_STAGE, applicationCrmContext, syncCrmLead } from './lib/crm';
import { DEMO_MODE, formatRM, maskMobile } from './lib/format';
import { MALAYSIAN_BANKS } from './lib/banks';
import { cashflowInsight, monthsBetween, reviewDocument, type DocReview } from './lib/docAi';
import type { TrackedApplication, UploadedDraftDocument } from './types';
import { LinkShell } from './components/LinkShell';
import { Notice } from './components/Notice';
import { Badge } from './components/Badge';
import { Button } from './components/Button';
import { Field, inputBaseClass } from './components/Field';
import { OtpInput } from './components/OtpInput';

const TIN_PATTERN = /^[A-Z]{1,2}\d{8,11}$/i;
const MAX_BYTES = 10 * 1024 * 1024;

type Category = UploadedDraftDocument['category'];
export interface PickedDoc {
  id: string;
  category: Category;
  file: File;
  bank?: string;
  fromMonth?: string;
  toMonth?: string;
  review?: DocReview;
}

/** What the upload form needs to know about the application. */
export interface UploadContext {
  ref: string;
  companyName: string;
  amount?: number;
  einvoice?: { registered?: 'YES' | 'NO'; tin?: string };
}
export type EInvoice = { registered?: 'YES' | 'NO'; tin?: string };

const formatFileSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

/**
 * Document upload link the RM sends from the CRM once every business owner has
 * consented. The customer verifies with an OTP to the applicant mobile on file,
 * uploads bank statements, SSM documents and (optionally) financial accounts,
 * confirms e-Invoice readiness and submits for credit assessment.
 */
export function DocumentUploadLink() {
  const { ref = '' } = useParams<{ ref: string }>();
  const [app, setApp] = useState<TrackedApplication | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    api
      .getApplication(ref)
      .then(setApp)
      .catch((err) => setLoadError(err instanceof ApiClientError ? err.message : 'Unable to open this link.'));
  }, [ref]);

  const openTask = app?.tasks.find((t) => t.type === 'DOCUMENT_UPLOAD' && t.status === 'OPEN');
  const doneTask = app?.tasks.find((t) => t.type === 'DOCUMENT_UPLOAD' && t.status !== 'OPEN');

  return (
    <LinkShell>
        <section className="rounded-card border border-line bg-surface p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-primary">
              <FileUp className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-22 font-semibold text-ink">Upload your documents</h1>
              <p className="text-12 text-muted">Secure link from your RHB Relationship Manager</p>
            </div>
          </div>
          {app && (
            <dl className="grid grid-cols-2 gap-3 rounded-xl bg-bg p-3.5 text-14">
              <div>
                <dt className="text-12 text-muted">Company</dt>
                <dd className="font-medium text-ink">{app.companyName}</dd>
              </div>
              <div>
                <dt className="text-12 text-muted">Application</dt>
                <dd className="font-medium text-ink tabular-nums">
                  {app.ref} · {formatRM(app.amount)}
                </dd>
              </div>
            </dl>
          )}
        </section>

        {loadError ? (
          <Notice tone="danger" title="Link not found" text={loadError} />
        ) : !app ? (
          <p className="text-14 text-muted">Loading…</p>
        ) : !openTask ? (
          doneTask ? (
            <Notice
              tone="success"
              title="Documents received"
              text="Your application is with credit assessment. Track progress anytime."
              action={
                <a
                  href={`/track/${app.ref}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-4 text-14 font-medium text-white hover:bg-primary-hover"
                >
                  Track my application
                </a>
              }
            />
          ) : (
            <Notice
              tone="warning"
              title="Link not active yet"
              text="Your RM sends this link after every business owner has consented."
            />
          )
        ) : !verified ? (
          <OtpGate mobile={app.applicantMobile} onVerified={() => setVerified(true)} />
        ) : (
          <UploadForm
            app={app}
            onSubmit={async (docs, einvoice) => {
              for (const d of docs) {
                await api.uploadDocument(app.ref, { file: d.file, bank: d.bank, fromMonth: d.fromMonth, toMonth: d.toMonth, taskId: openTask.id });
              }
              const updated = await api.submitDocuments(app.ref, { taskId: openTask.id, einvoice });
              // Attach the files to the CRM lead and move it to Credit Approval in Progress.
              const ctx = applicationCrmContext(updated, { ekyc: 'Completed' }, (sync) => {
                api.saveApplicationCrm(app.ref, sync).catch(() => {});
              });
              await syncCrmLead(
                CRM_STAGE.CREDIT_APPROVAL,
                docs.map((d) => ({ key: d.id, fileName: d.file.name, blob: d.file })),
                ctx
              );
              setApp(updated);
            }}
          />
        )}
    </LinkShell>
  );
}

export function OtpGate({ mobile, onVerified }: { mobile?: string; onVerified: () => void }) {
  const [requestId, setRequestId] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.sendOtp(mobile || '');
      setRequestId(res.requestId);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send OTP.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!requestId) return;
    setBusy(true);
    setError(null);
    try {
      await api.verifyOtp(requestId, otp);
      onVerified();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Incorrect OTP.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-card border border-line bg-surface p-5 sm:p-6 space-y-4">
      <p className="text-14 text-muted">
        We&apos;ll send a one-time PIN to the applicant mobile on file ({maskMobile(mobile)}).
      </p>
      {!requestId ? (
        <Button loading={busy} onClick={send}>
          Send OTP
        </Button>
      ) : (
        <div className="space-y-3">
          {DEMO_MODE && <p className="text-12 font-medium text-primary">Demo OTP: 123456</p>}
          <OtpInput value={otp} onChange={setOtp} idPrefix="doc-otp" />
          <Button loading={busy} disabled={otp.length !== 6} onClick={verify}>
            Verify &amp; continue
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-12 font-medium text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

export function UploadForm({
  app,
  onSubmit,
  only,
}: {
  app: UploadContext;
  onSubmit: (docs: PickedDoc[], einvoice: EInvoice) => Promise<void>;
  /** Re-upload: show and require only these document types (no e-Invoice step). */
  only?: Category[];
}) {
  const shows = (c: Category) => !only || only.includes(c);
  const [docs, setDocs] = useState<PickedDoc[]>([]);
  const [bank, setBank] = useState('RHB Bank');
  const [fromMonth, setFromMonth] = useState('2026-06');
  const [toMonth, setToMonth] = useState('2026-11');
  const [einvoice, setEinvoice] = useState<EInvoice>(app.einvoice || {});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const bankDocs = docs.filter((d) => d.category === 'BANK_STATEMENT');
  const ssmDocs = docs.filter((d) => d.category === 'SSM_DOCS');
  const financialDocs = docs.filter((d) => d.category === 'FINANCIALS');
  const propertyCount = docs.filter((d) => PROPERTY_DOCS.some((p) => p.category === d.category)).length;
  const tinOk = TIN_PATTERN.test((einvoice.tin || '').trim());
  const einvoiceOk = !!einvoice.registered && tinOk;
  const reviewing = docs.some((d) => !d.review);
  const blocked = docs.some((d) => d.review?.verdict === 'error');
  const canSubmit = only
    ? only.every((c) => docs.some((d) => d.category === c)) && !reviewing && !blocked
    : bankDocs.length > 0 && ssmDocs.length > 0 && einvoiceOk && !reviewing && !blocked;

  // AI readiness: required items, weighted, less any open warnings
  const okIn = (list: PickedDoc[]) => list.some((d) => d.review && d.review.verdict !== 'error');
  const warnings = docs.filter((d) => d.review?.verdict === 'warn').length;
  const LABEL: Record<Category, string> = {
    BANK_STATEMENT: '6 months bank statements',
    SSM_DOCS: 'SSM documents',
    FINANCIALS: 'financial accounts',
    ...(Object.fromEntries(PROPERTY_DOCS.map((d) => [d.category, d.label])) as Record<(typeof PROPERTY_DOCS)[number]['category'], string>),
  };
  const readiness = only
    ? Math.max(0, Math.round((only.filter((c) => okIn(docs.filter((d) => d.category === c))).length / only.length) * 100) - warnings * 5)
    : Math.max(
    0,
    (okIn(bankDocs) ? 40 : 0) + (okIn(ssmDocs) ? 30 : 0) + (einvoiceOk ? 20 : 0) + (okIn(financialDocs) ? 10 : 0) - warnings * 5
  );
  const missing = only
    ? only.filter((c) => !okIn(docs.filter((d) => d.category === c))).map((c) => LABEL[c])
    : [
    !okIn(bankDocs) && '6 months bank statements',
    !okIn(ssmDocs) && 'SSM documents',
    !einvoiceOk && 'e-Invoice TIN',
    !okIn(financialDocs) && 'financial accounts (optional, speeds up approval)',
  ].filter(Boolean) as string[];
  const insight = okIn(bankDocs) && app.amount ? cashflowInsight(app.amount, app.ref) : null;

  const add = (category: Category, files: FileList | File[] | null) => {
    if (!files) return;
    setError(null);
    const next: PickedDoc[] = [];
    for (const file of Array.from(files)) {
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" exceeds the 10 MB file size limit.`);
        return;
      }
      next.push({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category,
        file,
        ...(category === 'BANK_STATEMENT' ? { bank, fromMonth, toMonth } : {}),
      });
    }
    setDocs((d) => [...d, ...next]);
    for (const doc of next) {
      void reviewDocument(doc.file, category, { companyName: app.companyName, bank: doc.bank, fromMonth: doc.fromMonth, toMonth: doc.toMonth }).then(
        async (review) => {
          await new Promise((r) => setTimeout(r, 600));
          setDocs((d) => d.map((x) => (x.id === doc.id ? { ...x, review } : x)));
        }
      );
    }
  };

  const useSamples = () => {
    const pdf = (name: string) =>
      new File([`%PDF-1.4\n%${name}\n1 0 obj << /Type /Page >> endobj\n(${app.companyName})\n`], name, { type: 'application/pdf' });
    if (shows('BANK_STATEMENT') && bankDocs.length === 0) add('BANK_STATEMENT', [pdf('RHB_Operating_Account_Jun_Nov_2026.pdf')]);
    if (shows('SSM_DOCS') && ssmDocs.length === 0) add('SSM_DOCS', [pdf('SSM_Company_Profile_Section14_58.pdf')]);
    if (only?.includes('FINANCIALS') && financialDocs.length === 0) add('FINANCIALS', [pdf('Management_Accounts_FY2025.pdf')]);
    if (!only && !einvoice.tin) setEinvoice({ registered: 'YES', tin: 'C25174510090' });
  };

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(docs, einvoice);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Unable to submit your documents. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {DEMO_MODE && (
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={useSamples}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Use sample documents
          </Button>
        </div>
      )}

      <AiReadiness readiness={readiness} missing={missing} reviewing={reviewing} insight={insight} />

      {shows('BANK_STATEMENT') && (
      <DocSection
        icon={FileSpreadsheet}
        title="6 months business bank statements"
        hint="Latest 6 consecutive months of your operating account (PDF)"
        count={bankDocs.length}
        required
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field id="doc-bank" label="Bank">
            <select id="doc-bank" value={bank} onChange={(e) => setBank(e.target.value)} className={inputBaseClass}>
              {MALAYSIAN_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </Field>
          <Field id="doc-from" label="From month">
            <input id="doc-from" type="month" value={fromMonth} onChange={(e) => setFromMonth(e.target.value)} className={inputBaseClass} />
          </Field>
          <Field id="doc-to" label="To month">
            <input id="doc-to" type="month" value={toMonth} onChange={(e) => setToMonth(e.target.value)} className={inputBaseClass} />
          </Field>
        </div>
        {monthsBetween(fromMonth, toMonth) !== 6 && (
          <p className="text-12 text-warning">Select the latest 6 consecutive months ({monthsBetween(fromMonth, toMonth)} selected).</p>
        )}
        <DropInput id="upload-bank-statements" accept="application/pdf,.pdf" label="Upload bank statement PDF(s)" onFiles={(f) => add('BANK_STATEMENT', f)} />
        <DocList items={bankDocs} onRemove={(id) => setDocs((d) => d.filter((x) => x.id !== id))} />
      </DocSection>
      )}

      {shows('SSM_DOCS') && (
      <DocSection icon={FolderCheck} title="SSM registration documents" hint="Corporate Profile / Section 14, 17, 58" count={ssmDocs.length} required>
        <DropInput
          id="upload-ssm-docs"
          accept="application/pdf,image/*,.pdf,.jpg,.jpeg,.png"
          label="Upload SSM document(s)"
          onFiles={(f) => add('SSM_DOCS', f)}
        />
        <DocList items={ssmDocs} onRemove={(id) => setDocs((d) => d.filter((x) => x.id !== id))} />
      </DocSection>
      )}

      {shows('FINANCIALS') && (
      <DocSection icon={FileText} title="Financial / management accounts" hint="Optional · latest FY" count={financialDocs.length}>
        <DropInput
          id="upload-financials"
          accept="application/pdf,image/*,.pdf,.jpg,.jpeg,.png"
          label="Upload financial accounts (optional)"
          onFiles={(f) => add('FINANCIALS', f)}
        />
        <DocList items={financialDocs} onRemove={(id) => setDocs((d) => d.filter((x) => x.id !== id))} />
      </DocSection>
      )}

      {!only && (
      <DocSection
        icon={Building2}
        title="Property documents"
        hint="Optional · for property financing or property offered as collateral"
        count={propertyCount}
      >
        <ul className="divide-y divide-line rounded-xl border border-line">
          {PROPERTY_DOCS.map((p) => {
            const items = docs.filter((d) => d.category === p.category);
            const inputId = `upload-${p.category.toLowerCase().replace(/_/g, '-')}`;
            return (
              <li key={p.category} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-14 font-medium text-ink">
                      {p.label}
                      {items.length > 0 && <CheckCircle2 className="ml-1.5 inline h-4 w-4 text-success align-[-2px]" aria-label="Uploaded" />}
                    </p>
                    <p className="text-12 text-muted mt-0.5">{p.hint}</p>
                  </div>
                  <label
                    htmlFor={inputId}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-12 font-medium text-primary cursor-pointer hover:border-primary hover:bg-primary/5"
                  >
                    <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload
                    <input
                      id={inputId}
                      type="file"
                      multiple
                      accept="application/pdf,image/*,.pdf,.jpg,.jpeg,.png"
                      className="sr-only"
                      aria-label={`Upload ${p.label}`}
                      onChange={(e) => {
                        add(p.category, e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <DocList items={items} onRemove={(id) => setDocs((d) => d.filter((x) => x.id !== id))} />
              </li>
            );
          })}
        </ul>
      </DocSection>
      )}

      {!only && (
      <section className="rounded-card border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3.5">
          <div className="flex items-start gap-2.5">
            <ReceiptText className="h-5 w-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-16 font-semibold text-ink">e-Invoice &amp; tax identification</h2>
              <p className="text-12 text-muted mt-0.5">Required by LHDN. Your TIN is on your MyTax profile.</p>
            </div>
          </div>
          <Badge tone={einvoiceOk ? 'success' : 'warning'}>{einvoiceOk ? 'Complete' : 'Required'}</Badge>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-14 font-medium text-ink">Is the business registered for e-Invoice (MyInvois)?</legend>
          <div className="flex gap-3">
            {(['YES', 'NO'] as const).map((v) => (
              <label
                key={v}
                className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-4 cursor-pointer text-14 ${
                  einvoice.registered === v ? 'border-primary bg-primary/5 text-primary' : 'border-line text-ink'
                }`}
              >
                <input
                  type="radio"
                  name="einvoice-registered"
                  value={v}
                  checked={einvoice.registered === v}
                  onChange={() => setEinvoice((e) => ({ ...e, registered: v }))}
                  className="h-4 w-4 text-primary focus:ring-primary"
                />
                {v === 'YES' ? 'Yes' : 'Not yet'}
              </label>
            ))}
          </div>
        </fieldset>
        <Field
          id="tin"
          label="Tax Identification Number (TIN)"
          hint="For a company, C followed by 10 to 11 digits, e.g. C2517451009"
          error={einvoice.tin && !tinOk ? 'Enter a valid TIN, e.g. C2517451009.' : undefined}
        >
          <input
            id="tin"
            value={einvoice.tin || ''}
            onChange={(e) => setEinvoice((x) => ({ ...x, tin: e.target.value.toUpperCase().replace(/\s/g, '') }))}
            className={`${inputBaseClass} max-w-xs uppercase tabular-nums`}
            placeholder="C2517451009"
          />
        </Field>
      </section>
      )}

      {error && (
        <p role="alert" className="text-14 font-medium text-danger">
          {error}
        </p>
      )}
      {blocked && (
        <p className="text-12 font-medium text-danger">Remove or replace the document the AI check could not accept.</p>
      )}
      <Button size="lg" fullWidth loading={submitting} disabled={!canSubmit} onClick={submit}>
        Submit documents
      </Button>
    </div>
  );
}

function DocSection({
  icon: Icon,
  title,
  hint,
  count,
  required,
  children,
}: {
  icon: typeof FileText;
  title: string;
  hint: string;
  count: number;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3.5">
        <div className="flex items-start gap-2.5">
          <Icon className="h-5 w-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-16 font-semibold text-ink">{title}</h2>
            <p className="text-12 text-muted mt-0.5">{hint}</p>
          </div>
        </div>
        <Badge tone={count > 0 ? 'success' : required ? 'warning' : 'neutral'}>
          {count > 0 ? `${count} uploaded` : required ? 'Required' : 'Optional'}
        </Badge>
      </div>
      {children}
    </section>
  );
}

function DropInput({
  id,
  accept,
  label,
  onFiles,
}: {
  id: string;
  accept: string;
  label: string;
  onFiles: (files: FileList | null) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-bg/60 p-4 text-center cursor-pointer hover:border-primary transition-colors"
    >
      <UploadCloud className="h-6 w-6 text-primary" aria-hidden="true" />
      <span className="mt-1.5 text-14 font-medium text-primary underline underline-offset-2">{label}</span>
      <span className="mt-0.5 text-12 text-muted">PDF, JPG or PNG · max 10 MB</span>
      <input
        id={id}
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

function DocList({ items, onRemove }: { items: PickedDoc[]; onRemove: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-2">
      {items.map((doc) => (
        <li key={doc.id} data-testid="doc-item" className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg/50 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-14 font-medium text-ink">{doc.file.name}</p>
              <p className="text-12 text-muted">
                {formatFileSize(doc.file.size)}
                {doc.bank ? ` · ${doc.bank} (${doc.fromMonth} to ${doc.toMonth})` : ''}
              </p>
              <AiFindings review={doc.review} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRemove(doc.id)}
            aria-label={`Remove ${doc.file.name}`}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-muted hover:text-danger"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function AiFindings({ review }: { review?: DocReview }) {
  if (!review)
    return (
      <p className="mt-1 flex items-center gap-1.5 text-12 text-muted">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> AI is checking this document…
      </p>
    );
  const tone = { ok: 'text-success', warn: 'text-warning', error: 'text-danger' } as const;
  const Icon = { ok: CheckCircle2, warn: AlertTriangle, error: XCircle } as const;
  return (
    <ul className="mt-1.5 space-y-0.5" data-testid="doc-ai">
      {review.findings.map((f) => {
        const I = Icon[f.verdict];
        return (
          <li key={f.label} className="flex items-start gap-1.5 text-12">
            <I className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${tone[f.verdict]}`} aria-hidden="true" />
            <span>
              <span className="font-medium text-ink">{f.label}</span>
              <span className="text-muted"> · {f.detail}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function AiReadiness({
  readiness,
  missing,
  reviewing,
  insight,
}: {
  readiness: number;
  missing: string[];
  reviewing: boolean;
  insight: ReturnType<typeof cashflowInsight> | null;
}) {
  return (
    <section data-testid="ai-readiness" className="rounded-card border border-primary/25 bg-primary-soft/40 p-5 sm:p-6 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-12 font-semibold uppercase tracking-wide text-primary">
          <Sparkles className="h-4 w-4" aria-hidden="true" /> AI document assistant
        </p>
        <span className="text-14 font-bold text-primary tabular-nums">{reviewing ? 'Checking…' : `${readiness}% ready`}</span>
      </div>
      <div className="h-2 rounded-full bg-surface overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${readiness}%` }} />
      </div>
      <p className="text-12 text-muted">
        Every file is checked as you upload: format, password protection, document type, bank and statement period.
        {missing.length > 0 && <> Still needed: {missing.join(', ')}.</>}
      </p>
      {insight && (
        <div className="rounded-xl border border-line bg-surface p-3.5">
          <p className="flex items-center gap-1.5 text-12 font-semibold text-ink">
            <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" /> Preliminary cash-flow read (shared with your RM)
          </p>
          <dl className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-12">
            <div><dt className="text-muted">Avg monthly inflow</dt><dd className="font-semibold text-ink tabular-nums">{formatRM(insight.avgMonthlyInflow)}</dd></div>
            <div><dt className="text-muted">Avg month-end balance</dt><dd className="font-semibold text-ink tabular-nums">{formatRM(insight.avgEndBalance)}</dd></div>
            <div><dt className="text-muted">Inflow trend</dt><dd className="font-semibold text-success tabular-nums">+{insight.inflowTrendPct}% / 6 mo</dd></div>
            <div><dt className="text-muted">Returned cheques</dt><dd className="font-semibold text-ink tabular-nums">{insight.returnedCheques}</dd></div>
          </dl>
          <p className="mt-2 text-12 text-muted">Indicative only. Credit assessment confirms the final figures.</p>
        </div>
      )}
    </section>
  );
}
