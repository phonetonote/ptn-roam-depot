// Set at build time by esbuild.config.mjs (tests set it on globalThis).
declare const PTN_API_URL: string;
export const SERVER_URL = PTN_API_URL;
export const PTN_KEY_HEADER = "x-ptn-key";
export const SHARED_HEADERS = { "Content-Type": "application/json" };
