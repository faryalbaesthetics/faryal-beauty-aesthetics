# Faryal Beauty & Aesthetics POS prototype

Open index.html in Chrome with pos.js and pos.css beside it. No build step or server is required. Keep all three files together when copying or hosting the prototype.

## Demo data

Use fictional records only. Data stays in localStorage for the current browser profile and origin. A local file, the hosted site and another device have separate records. The prototype has no authentication, server database or synchronization. Use one tab at a time. Clearing browser data removes saved records and the draft. Export demo data in Settings → Data before resetting.

## Counter workflow

- Start or resume a bill in Dashboard or New Sale. On smaller screens select Review & pay to open the bill and Items to return to the catalog.
- Walk-ins need no client information. Expand Client details for a new or existing client. A single draft restores automatically after refresh. Discard draft clears it.
- Exact cash follows the bill total until you type a custom amount. A short payment requires confirmation. Open Sales History → Unpaid to collect the remaining balance. This records a simulated collection and does not process a real payment.
- Mark postponed services due individually. Close visit reviews the remaining active services before marking them complete. Navigation leaves their status unchanged.
- Reports distinguish billed revenue, money collected and unpaid balances. Dashboard collections include later payments on older bills. Profit uses billed revenue.
- Settings separates business profile, receipt terms and demo data. Save business details before previewing a receipt. Developer checks are under Data.

## Verification

Settings → Data → Developer checks runs the built-in isolated tests. The optional browser regression test requires Node.js, playwright-core and installed Google Chrome. With playwright-core available to Node, run `node verify.cjs` from this directory. It uses temporary browser contexts and the local index.html. No application dependencies are needed by the prototype itself.
