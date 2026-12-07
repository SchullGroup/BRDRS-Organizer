/** BRDRS-BACKEND's API root, including the version: ".../api/v1". */
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://brdrs-backend.onrender.com/api/v1"
).replace(/\/+$/, "");

/** The shared S3 file-upload service (Lambda behind API Gateway). */
export const UPLOAD_BASE_URL = (
  import.meta.env.VITE_UPLOAD_BASE_URL ||
  "https://4c73wdutl4.execute-api.us-west-1.amazonaws.com/staging/fileupload"
).replace(/\/+$/, "");

/**
 * Owner of our private files on the shared bucket: they're stored under
 * private/{projectName}/. Lower-case letters and digits only.
 */
export const UPLOAD_PROJECT_NAME = "brdrs";

/**
 * Where "Continue as Vendor" on the account picker sends people: the sign-in
 * page of the vendor app (brdrs-vendor).
 */
export const VENDOR_LOGIN_URL =
  import.meta.env.VITE_VENDOR_LOGIN_URL ||
  "https://brdrs-vendor.vercel.app/login";

/**
 * Where "Become a partner" on the account picker sends people who don't have
 * a partner account yet: the business sign-up page on the BRDRS website.
 */
export const VENDOR_SIGNUP_URL =
  import.meta.env.VITE_VENDOR_SIGNUP || "https://brdrs.io/register-business";
