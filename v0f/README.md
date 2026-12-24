# Astra AI Farms v0F Beta

Independent mobile-first PWA for recording monthly payment status, not payment processing. Only fictional test data should be used until the production privacy, infrastructure and recovery review is complete.

Start a static HTTP server from the **repository root** (`python -m http.server 8000`) and open `http://localhost:8000/v0f/`. HTTPS or localhost is required for offline service worker and PIN cryptography.

Implemented: compact client list, search, monthly periods, report day, payment confirmation, notes, PIN for period creation and reversals, local IndexedDB atomic writes, history, backup/export and validated restore, PWA install and offline shell. PIN is a mistake-prevention control, not authentication. Opening a new month copies active clients without payments; prior periods are retained. Archiving only affects newly opened periods. The report day defaults to 22, adjustable in settings. No real payment is processed. Data stays on the browser/device; clearing browser storage or changing origin can lose access unless a backup exists.

Telegram: the main-screen button stores an optional t.me link and can open the channel. A pasteable receipt is available, but **automatic delivery is not implemented**. The future backend must store credentials securely, verify channel ownership, authorize sending, queue retries, and avoid disclosing client identifiers. Cloud recovery and multi-device synchronization are not implemented. Do not store real personal data in this beta.

The directory is independent; the old root app and its storage are not modified.
