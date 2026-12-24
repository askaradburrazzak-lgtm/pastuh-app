# Telegram integration (next stage)

**Goal:** channel notifications of locally confirmed payments, optional, with no token input for shepherds. A t.me link is a navigation/invitation link, not authorization to post. Current beta stores a link and provides a manual receipt copy; it never implies a message was sent.

Proposed connection:
1. Astra operator creates one bot via Telegram's official BotFather and configures the secret only on a trusted backend; no bot token in the web bundle, GitHub, URL, logs, or client backup.
2. Shepherd taps Connect Telegram; a verified pairing flow opens Telegram and lets them select their private channel. They grant the Astra bot only the permission needed to publish channel messages.
3. Backend confirms Telegram identity, channel ownership/authorization and bot's posting rights; it issues a revocable link bound to the shepherd's authenticated workspace. Test message must return delivery success before UI displays Connected. Provide Disconnect in settings.
4. After a payment has been durably recorded, enqueue a notification with a unique receipt ID; retry safely with delivery status, mark ambiguous timeouts for review. A notification failure must never undo a completed payment or block local use. Use retraction messages on cancellation, not silent deletion.
5. Include only a receipt code, period and date by default; no phone numbers, full names, individual notes or amounts in shared channels. A personal notification requires opt-in and a private bot conversation, or an explicit manual share action.

Before activating real sending: confirm a suitable backend and data location, implement authentication + workspace isolation and rate limits, conduct an end-to-end test with fictional data and a separate private channel, and review security and privacy requirements. A link to the channel alone is not sufficient.
