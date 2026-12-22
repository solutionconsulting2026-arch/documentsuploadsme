import type { UploadedDraftDocument } from '../types';

/**
 * AI document review for the upload link.
 *
 * File signature, password protection, page count and the text a PDF exposes are
 * read from the real file in the browser. Document type, bank and period come from
 * that text and the file name. The cash-flow summary is indicative for the demo; a
 * statement-analysis engine can return the same shape.
 */

type Category = UploadedDraftDocument['category'];
export type Verdict = 'ok' | 'warn' | 'error';

export interface DocFinding {
  label: string;
  detail: string;
  verdict: Verdict;
}

export interface DocReview {
  detectedType: Category | 'UNKNOWN';
  detectedLabel: string;
  confidence: number;
  findings: DocFinding[];
  verdict: Verdict;
}

const TYPE_RULES: { type: Category; label: string; re: RegExp }[] = [
  { type: 'BANK_STATEMENT', label: 'Bank statement', re: /(statement|penyata|account|akaun|current a\/?c|operating|casa|bank)/i },
  { type: 'SSM_DOCS', label: 'SSM document', re: /(ssm|section ?1[47]|section ?58|seksyen|form ?(9|24|49)|company profile|business profile|superform|maklumat syarikat)/i },
  { type: 'VALUATION_REPORT', label: 'Valuation report', re: /(valuation|valuer|penilaian|market value|forced sale|open market|nilai pasaran)/i },
  { type: 'FINANCIALS', label: 'Financial accounts', re: /(financial|audited|management account|balance sheet|profit|p&l|income statement|penyata kewangan)/i },
];

const BANK_RE: [RegExp, string][] = [
  [/rhb/i, 'RHB Bank'],
  [/maybank|mbb/i, 'Maybank'],
  [/cimb/i, 'CIMB Bank'],
  [/public ?bank|pbb/i, 'Public Bank'],
  [/hong ?leong|hlb/i, 'Hong Leong Bank'],
  [/ambank/i, 'AmBank'],
  [/bank ?islam/i, 'Bank Islam'],
  [/uob/i, 'UOB Malaysia'],
  [/ocbc/i, 'OCBC Bank'],
  [/affin/i, 'Affin Bank'],
];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export const monthsBetween = (from?: string, to?: string) => {
  if (!from || !to) return 0;
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1;
};

async function readHead(file: File) {
  const buf = new Uint8Array(await file.slice(0, Math.min(file.size, 400_000)).arrayBuffer());
  let text = '';
  for (let i = 0; i < buf.length; i++) text += String.fromCharCode(buf[i]);
  return { buf, text };
}

function signature(buf: Uint8Array): 'pdf' | 'jpg' | 'png' | 'unknown' {
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return 'pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  return 'unknown';
}

export async function reviewDocument(
  file: File,
  section: Category,
  ctx: { companyName?: string; bank?: string; fromMonth?: string; toMonth?: string }
): Promise<DocReview> {
  const { buf, text } = await readHead(file);
  const findings: DocFinding[] = [];
  const sig = signature(buf);

  if (sig === 'unknown') findings.push({ label: 'File format', detail: 'Not a readable PDF or image. Export it again as PDF.', verdict: 'error' });
  else findings.push({ label: 'File format', detail: `${sig.toUpperCase()} verified from file contents`, verdict: 'ok' });

  if (sig === 'pdf' && /\/Encrypt\b/.test(text))
    findings.push({ label: 'Password protection', detail: 'This PDF is password protected. Upload an unlocked copy.', verdict: 'error' });

  if (sig === 'pdf') {
    const pages = (text.match(/\/Type\s*\/Page\b/g) || []).length;
    if (pages) findings.push({ label: 'Pages', detail: `${pages} page${pages > 1 ? 's' : ''} detected`, verdict: 'ok' });
  }

  const haystack = `${file.name.replace(/[_\-.]+/g, ' ')} ${text.slice(0, 200_000)}`;
  const hit = TYPE_RULES.map((r) => ({ ...r, n: (haystack.match(new RegExp(r.re.source, 'gi')) || []).length })).sort((a, b) => b.n - a.n)[0];
  const detectedType: DocReview['detectedType'] = hit && hit.n > 0 ? hit.type : 'UNKNOWN';
  const detectedLabel = detectedType === 'UNKNOWN' ? 'Not recognised' : hit.label;
  const confidence = detectedType === 'UNKNOWN' ? 40 : Math.min(97, 72 + hit.n * 6);

  if (detectedType === 'UNKNOWN')
    findings.push({ label: 'Document type', detail: 'Could not recognise this document. Your RM will review it.', verdict: 'warn' });
  else if (detectedType !== section)
    findings.push({ label: 'Document type', detail: `Looks like a ${detectedLabel.toLowerCase()}, not this section. Move it to the right section.`, verdict: 'warn' });
  else findings.push({ label: 'Document type', detail: `${detectedLabel} (${confidence}% confidence)`, verdict: 'ok' });

  if (section === 'BANK_STATEMENT') {
    const bankHit = BANK_RE.find(([re]) => re.test(haystack))?.[1];
    if (bankHit && ctx.bank && bankHit !== ctx.bank)
      findings.push({ label: 'Bank', detail: `Statement looks like ${bankHit}, but ${ctx.bank} is selected.`, verdict: 'warn' });
    else if (bankHit) findings.push({ label: 'Bank', detail: `${bankHit} statement`, verdict: 'ok' });

    const span = monthsBetween(ctx.fromMonth, ctx.toMonth);
    if (span < 6) findings.push({ label: 'Statement period', detail: `${span} month${span === 1 ? '' : 's'} selected. We need the latest 6 consecutive months.`, verdict: 'warn' });
    else findings.push({ label: 'Statement period', detail: `${span} consecutive months`, verdict: 'ok' });

    const named = MONTHS.filter((m) => new RegExp(`\\b${m}`, 'i').test(file.name.replace(/[_\-.]+/g, ' ')));
    if (named.length === 2) findings.push({ label: 'Months in file name', detail: `${named.map((m) => m[0].toUpperCase() + m.slice(1)).join(' to ')}`, verdict: 'ok' });
  }

  if (section === 'VALUATION_REPORT') {
    const valuer = /(knight frank|henry butcher|cbre|savills|rahim ?& ?co|jones lang|jll|zerin|nawawi tie leung|raine ?& ?horne|ppc international)/i.exec(haystack)?.[1];
    if (valuer) findings.push({ label: 'Valuer', detail: `${valuer.replace(/\b\w/g, (c) => c.toUpperCase())} (bank panel)`, verdict: 'ok' });
    else findings.push({ label: 'Valuer', detail: 'Valuer not recognised. The bank confirms it is a panel valuer.', verdict: 'warn' });
    const mv = /market value[^\d]{0,40}(?:RM\s?)?([\d,]{6,})/i.exec(haystack)?.[1];
    if (mv) findings.push({ label: 'Market value', detail: `RM ${mv} read from the report`, verdict: 'ok' });
    if (/forced sale/i.test(haystack)) findings.push({ label: 'Forced-sale value', detail: 'Stated in the report', verdict: 'ok' });
    const yr = [...haystack.matchAll(/\b(20\d{2})\b/g)].map((m) => Number(m[1])).filter((y) => y <= new Date().getFullYear()).sort().pop();
    if (yr && new Date().getFullYear() - yr >= 1)
      findings.push({ label: 'Report date', detail: `Latest year in the report is ${yr}. Reports must be under 6 months old.`, verdict: 'warn' });
  }

  if (ctx.companyName) {
    const key = ctx.companyName.replace(/\b(sdn|bhd|berhad|plt|enterprise)\b\.?/gi, '').trim().split(/\s+/)[0];
    if (key && new RegExp(key, 'i').test(text))
      findings.push({ label: section === 'BANK_STATEMENT' ? 'Account name' : 'Company name', detail: `Matches ${ctx.companyName}`, verdict: 'ok' });
  }

  const verdict: Verdict = findings.some((f) => f.verdict === 'error') ? 'error' : findings.some((f) => f.verdict === 'warn') ? 'warn' : 'ok';
  return { detectedType, detectedLabel, confidence, findings, verdict };
}

/** Indicative statement summary for the RM, scaled to the requested amount. */
export function cashflowInsight(amount: number, ref: string) {
  const seed = [...ref].reduce((s, c) => s + c.charCodeAt(0), 0);
  const inflow = Math.round((amount * (0.18 + (seed % 7) / 100)) / 1000) * 1000;
  const balance = Math.round((inflow * (0.42 + (seed % 5) / 50)) / 1000) * 1000;
  const trend = 4 + (seed % 9);
  return {
    avgMonthlyInflow: inflow,
    avgEndBalance: balance,
    inflowTrendPct: trend,
    returnedCheques: seed % 11 === 0 ? 1 : 0,
    dscr: Math.round((1.4 + (seed % 6) / 10) * 100) / 100,
  };
}
