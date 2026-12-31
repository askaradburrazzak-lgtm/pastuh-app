# Telegram integration — v0F pilot
A gateway and optional client UI are prepared in the Telegram development branch. The main-screen button remains a simple link/manual receipt until a reviewed gateway URL is configured (`telegram-config.js`). See [gateway setup](../telegram-gateway/README.md).

Connection when enabled: tap Connect Telegram → open Astra bot → select an owner-created private channel → return to Astra → confirm a test publication. A channel URL alone cannot authorize posting. The central bot's token stays on the gateway.

After a payment is durably confirmed, an outbox event is saved in the same IndexedDB transaction. It is sent in order while the application is open and online. The same receipt/event ID is reused when retrying; uncertain outcomes are displayed for manual review, not blindly resent. Reversal sends a separate cancellation notice after the original. Local payment confirmation never waits for Telegram.

Messages use a receipt code, period and date only. No phone, names, notes or amounts. Subscribers can compare codes with the receipt in the app; this is not personal direct delivery. Historical payments are not silently reposted. Backups exclude the notification capability and outbox; restoring on this device pauses the existing queue. See setup guide for limitations and tests.
