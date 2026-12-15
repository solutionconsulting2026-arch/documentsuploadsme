import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { DocumentUploadLink } from './DocumentUploadLink';
import { LeadDocumentsLink } from './LeadDocumentsLink';
import { readLeadLink } from './lib/lead';

/**
 * Two ways in:
 *  - Open link, with or without a CRM lead ID (like the site visit): /?leadid=8990 (or /documents?leadid=8990)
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
            <LeadDocumentsLink link={lead} />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
