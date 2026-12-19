export const SITE_NAME = 'College Aid Watch';
export const REPO_URL: string = import.meta.env.PUBLIC_REPO_URL ?? '';
export const CONTACT_EMAIL: string = import.meta.env.PUBLIC_CONTACT_EMAIL ?? 'collegeaidwatch@gmail.com';
export const TURNSTILE_KEY: string = import.meta.env.PUBLIC_TURNSTILE_KEY ?? '';
export const REPORT_URL: string = TURNSTILE_KEY ? (import.meta.env.PUBLIC_REPORT_URL ?? '') : '';
export const COUNTER_URL: string = import.meta.env.PUBLIC_COUNTER_URL ?? '';
