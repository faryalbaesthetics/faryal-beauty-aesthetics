# Faryal Beauty & Aesthetics POS prototype

Responsive single-page POS prototype for tablet, phone and desktop. Open `index.html` in a modern browser; no build step or dependencies are required.

Includes dashboard, billing, printable receipts, customer list, services, basic stock, expenses, reports and CSV export. Billing requires customer name and mobile. Saving a bill automatically creates a customer, or matches an existing record by normalized mobile number to prevent duplicates.

**Testing only:** data is stored in this browser's localStorage; it does not sync across devices and has no authentication or server database. Do not enter real customer or payment information.