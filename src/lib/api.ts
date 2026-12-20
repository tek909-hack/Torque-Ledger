// Base URL for the Express/Gemini backend.
// Web build served by the backend itself: leave unset -> relative /api paths.
// Capacitor APK: set VITE_API_BASE_URL at build time to the deployed backend
// origin (e.g. https://torqueledger-api.onrender.com), no trailing slash.
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
