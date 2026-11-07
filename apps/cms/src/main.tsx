import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "@three-acts/auth/react";
import { App } from "./app";
import { CmsBackendProvider } from "./cms/backend-context";
import { resolveCmsBackend } from "./cms/resolve-backend";
import "./styles.css";

const root = createRoot(document.getElementById("root") as HTMLElement);

// Keep the local component workbench out of the production CMS bundle.
if (import.meta.env.DEV && /^\/field-controls\/?$/.test(window.location.pathname)) {
  void import("./screens/field-controls-page").then(({ FieldControlsPage }) => {
    root.render(
      <StrictMode>
        <FieldControlsPage />
      </StrictMode>
    );
  });
} else {
  const { authClient, backend } = resolveCmsBackend();

  root.render(
    <StrictMode>
      <AuthProvider client={authClient}>
        <CmsBackendProvider backend={backend}>
          <App />
        </CmsBackendProvider>
      </AuthProvider>
    </StrictMode>
  );
}
