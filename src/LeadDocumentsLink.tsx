import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { LinkShell } from './components/LinkShell';
import { Notice } from './components/Notice';
import { Button } from './components/Button';
import { Field, inputBaseClass } from './components/Field';
import { OtpGate, UploadForm } from './DocumentUploadLink';
import { formatRM } from './lib/format';
import { syncToLead, type LeadLink, type LeadSyncResult } from './lib/lead';

const MOBILE_RE = /^(\+?60|0)1\d{8,9}$/;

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
          onSubmit={async (docs) => {
            const res = await syncToLead(
              link.leadId,
              docs.map((d) => ({ fileName: d.file.name, blob: d.file })),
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
