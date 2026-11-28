/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** BRDRS-BACKEND's API root, e.g. https://api.example.com/api/v1 */
  readonly VITE_API_BASE_URL?: string;
  /** The file-upload service, up to and including /fileupload */
  readonly VITE_UPLOAD_BASE_URL?: string;
  /** The vendor app's sign-in page, e.g. https://vendor.example.com/login */
  readonly VITE_VENDOR_LOGIN_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
