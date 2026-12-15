import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { DocumentUploadLink } from './DocumentUploadLink';
import { LeadDocumentsLink } from './LeadDocumentsLink';
import { readLeadLink } from './lib/lead';
import { LinkShell } from './components/LinkShell';
import { Notice } from './components/Notice';

/**
 * Two ways in:
 *  - From the CRM with a lead ID, like the site visit: /?leadid=8990 (or /documents?leadid=8990)
 *  - From the online application: /documents/:ref
 */
export default function App() {
  const lead = readLeadLink();
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/documents/:ref" element={<DocumentUploadLink />} />
        <Route
          path="*"
          element={
            lead ? (
              <LeadDocumentsLink link={lead} />
            ) : (
              <LinkShell>
                <Notice tone="danger" title="Link not valid" text="Open the document link from your SMS or tracker." />
              </LinkShell>
            )
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
