import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { DocumentUploadLink } from './DocumentUploadLink';
import { LinkShell } from './components/LinkShell';
import { Notice } from './components/Notice';

/** Document upload link sent by the RM from the CRM: /documents/:ref */
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/documents/:ref" element={<DocumentUploadLink />} />
        <Route
          path="*"
          element={
            <LinkShell>
              <Notice tone="danger" title="Link not valid" text="Open the document link from your SMS or tracker." />
            </LinkShell>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
