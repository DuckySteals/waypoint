// Build-time settings from .env.local (gitignored; see .env.example). They're the user's own machines,
// so the addresses never go in the repo.
interface ImportMetaEnv {
  readonly VITE_INBOX_BASE?: string;
  readonly VITE_AMELIE_GATEWAY?: string;
}
