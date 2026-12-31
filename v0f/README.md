# Astra AI Farms v0F Beta

Independent mobile-first PWA for recording monthly payment status, not payment processing. Only fictional test data should be used until the production privacy, infrastructure and recovery review is complete.

Start a static HTTP server from the **repository root** (`python -m http.server 8000`) and open `http://localhost:8000/v0f/`. HTTPS or localhost is required for offline service worker and PIN cryptography.

Implemented: compact client list, search, monthly periods, report day, payment confirmation, notes, PIN for period creation and reversals, local IndexedDB atomic writes, history, backup/export and validated restore, PWA install and offline shell. PIN is a mistake-prevention control, not authentication. Opening a new month copies active clients without payments; prior periods are retained. Archiving only affects newly opened periods. The report day defaults to 22, adjustable in settings. No real payment is processed. Data stays on the browser/device; clearing browser storage or changing origin can lose access unless a backup exists.

Telegram: optionally pairs with a private channel through the reviewed gateway, queues payment and reversal notices locally, and exposes delivery status. Until the gateway is deployed and configured, the button remains a link/manual receipt. See TELEGRAM.md. Cloud recovery and multi-device synchronization are not implemented. Do not store real personal data in this beta.

The directory is independent; the old root app and its storage are not modified.
