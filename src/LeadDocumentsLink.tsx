import { useState } from 'react';
import { FileUp, RotateCcw } from 'lucide-react';
import { LinkShell } from './components/LinkShell';
import { Notice } from './components/Notice';
import { Button } from './components/Button';
import { Field, inputBaseClass } from './components/Field';
import { OtpGate, UploadForm, type PickedDoc } from './DocumentUploadLink';
import { formatRM } from './lib/format';
import { syncToLead, type LeadLink, type LeadSyncResult } from './lib/lead';
import { PROPERTY_DOCS } from './lib/propertyDocs';

const MOBILE_RE = /^(\+?60|0)1\d{8,9}$/;

const DOC_LABEL: Record<string, string> = {
  BANK_STATEMENT: 'Bank statements',
  SSM_DOCS: 'SSM documents',
  FINANCIALS: 'Financial accounts',
  ...Object.fromEntries(PROPERTY_DOCS.map((d) => [d.category, d.label])),
};
const DOC_PREFIX: Record<string, string> = {
  BANK_STATEMENT: 'BankStatement',
  SSM_DOCS: 'SSM',
  FINANCIALS: 'Financials',
  ...Object.fromEntries(PROPERTY_DOCS.map((d) => [d.category, d.prefix])),
};
/**
 * Update field that takes each document type's DMS file ID (Lea_ex11_28 / _30 / _31 in the CRM).
 * Property document keys are ignored by the CRM proxy until their CRM fields are mapped.
 */
const DOC_FIELD: Record<string, string> = {
  BANK_STATEMENT: 'bankStatementFileId',
  SSM_DOCS: 'ssmFileId',
  FINANCIALS: 'managementAccountsFileId',
  ...Object.fromEntries(PROPERTY_DOCS.map((d) => [d.category, d.field])),
};
const safe = (v: string) => v.replace(/[^A-Za-z0-9.-]+/g, '_').replace(/^_+|_+$/g, '');

/**
 * CRM file name: document type first so the CRM can map it to the right field,
 * then bank and period for statements, then the customer's own file name.
 */
const crmFileName = (d: PickedDoc) =>
  [DOC_PREFIX[d.category], d.category === 'BANK_STATEMENT' && d.bank, d.category === 'BANK_STATEMENT' && d.fromMonth && `${d.fromMonth}_to_${d.toMonth}`, d.file.name]
    .filter(Boolean)
    .map((p) => safe(String(p)))
    .join('_')
    .replace(new RegExp(`^(${DOC_PREFIX[d.category]})_\\1_`, 'i'), '$1_');

/**
 * Document upload opened from the CRM with ?leadid=. After an OTP the customer
 * uploads bank statements, SSM documents and financials (AI-reviewed). The files
 * are attached to the CRM lead, which then moves to its next status unless the
 * link says advance=0.
 */
export function LeadDocumentsLink({ link }: { link: LeadLink }) {
  const [mobile, setMobile] = useState(link.mobile);
  const [mobileConfirmed, setMobileConfirmed] = useState(MOBILE_RE.test(link.mobile.replace(/[\s-]/g, '')));
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [result, setResult] = useState<LeadSyncResult | null>(null);

  const company = link.company || 'Your company';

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
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-bg p-3.5 text-14">
          {link.company && (
            <div>
              <dt className="text-12 text-muted">Company</dt>
              <dd className="font-medium text-ink">{link.company}</dd>
            </div>
          )}
          <div>
            <dt className="text-12 text-muted">Application</dt>
            <dd className="font-medium text-ink tabular-nums" data-testid="lead-ref">
              {link.leadId ? `Lead ${link.leadId}` : 'Online application'}
              {link.amount ? ` · ${formatRM(link.amount)}` : ''}
            </dd>
          </div>
        </dl>
      </section>

      {link.docs.length > 0 && !result && (
        <section className="flex gap-3 rounded-card border border-warning/40 bg-warning/5 p-4" data-testid="reupload-banner">
          <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          <div className="text-14">
            <p className="font-semibold text-ink">Your RM asked you to re-upload: {link.docs.map((d) => DOC_LABEL[d]).join(', ')}</p>
            {link.note && <p className="mt-0.5 text-muted">“{link.note}”</p>}
          </div>
        </section>
      )}

      {result ? (
        <Notice
          tone={result.failed.length || result.statusError ? 'warning' : 'success'}
          title="Documents received"
          text={
            result.notLinked
              ? `${result.uploaded.length} file(s) received and checked. You can close this page.`
              : result.failed.length || result.statusError
              ? `${result.uploaded.length} file(s) reached the bank.${result.failed.length ? ` ${result.failed.length} could not be sent yet.` : ''} Your RM will follow up.`
              : `${result.uploaded.length} file(s) are with your RM${result.statusName ? ` and your application is now at "${result.statusName}"` : ''}. You can close this page.`
          }
        />
      ) : !mobileConfirmed ? (
        <section className="rounded-card border border-line bg-surface p-5 sm:p-6 space-y-4">
          <Field id="lead-mobile" label="Mobile number registered with your RM" error={mobileError || undefined}>
            <input
              id="lead-mobile"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className={`${inputBaseClass} tabular-nums`}
              placeholder="012-345 6789"
              inputMode="tel"
              autoComplete="tel"
            />
          </Field>
          <Button
            onClick={() => {
              if (!MOBILE_RE.test(mobile.replace(/[\s-]/g, ''))) return setMobileError('Enter a Malaysian mobile number, e.g. 012-345 6789.');
              setMobileError(null);
              setMobileConfirmed(true);
            }}
          >
            Continue
          </Button>
        </section>
      ) : !verified ? (
        <OtpGate mobile={mobile} onVerified={() => setVerified(true)} />
      ) : (
        <UploadForm
          app={{ ref: link.leadId || 'online', companyName: company, amount: link.amount }}
          only={link.docs.length ? link.docs : undefined}
          onSubmit={async (docs) => {
            const res = await syncToLead(
              link.leadId,
              docs.map((d) => ({ fileName: crmFileName(d), blob: d.file, field: DOC_FIELD[d.category] })),
              { advance: link.advance, fields: { ekyc: 'Completed' } }
            );
            if (res.uploaded.length === 0) throw new Error('Your documents could not reach the bank. Please try again.');
            setResult(res);
          }}
        />
      )}
    </LinkShell>
  );
}
