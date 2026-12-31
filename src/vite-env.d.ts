/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** BRDRS-BACKEND's API root, e.g. https://api.example.com/api/v1 */
  readonly VITE_API_BASE_URL?: string;
  /** The file-upload service, up to and including /fileupload */
  readonly VITE_UPLOAD_BASE_URL?: string;
  /** The vendor app's sign-in page, e.g. https://vendor.example.com/login */
  readonly VITE_VENDOR_LOGIN_URL?: string;
  /** The business sign-up page, e.g. https://example.com/register-business */
  readonly VITE_VENDOR_SIGNUP?: string;
  /** The public website, for links to an event's page, e.g. https://example.com */
  readonly VITE_SITE_URL?: string;
  /** "true" fills events with made-up ones, for demos and reviewing screens. Never on a real site. */
  readonly VITE_SAMPLES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
