# FBA POS automated test record

Date: 14 December 2026  
Source under test: `pos/index.html` on the `main` branch.

## Automated checks executed against the current application functions

The test runner extracted the real application functions from the current POS source and executed them with isolated in-memory test data and mocked browser prompts/storage. No live salon records were changed.

| ID | Area | Test case | Expected result | Result |
|---|---|---|---|---|
| TC-001 | Service usage | Add a service sale for quantity 2 when the service is linked to a kit | Two sessions are recorded against the currently open package ID | PASS |
| TC-002 | Provisional costing | Record usage against a package that has not yet been replaced | Cost remains zero and `costFinalized` remains false; the old package price is not reused | PASS |
| TC-003 | Reconciliation | Run startup reconciliation while a package is still open | Its sessions remain provisional and are not prematurely costed | PASS |
| TC-004 | Package costing | Close a package purchased for Rs 2,500 after 5 service sessions | Actual cost per session is Rs 500 | PASS |
| TC-005 | Historical sales | Close a package used across two sales (2 sessions and 3 sessions) | Both sales are updated: Rs 1,000 and Rs 1,500 respectively; both usage records become finalized | PASS |
| TC-006 | Receipt / deals | Render a deal containing Hair Styling and Skin Cleanup, with deal quantity 2 | Receipt shows one named “Deal 2” row with quantity 2 and the combined amount | PASS |
| TC-007 | Receipt / deals | Render two different deal IDs | Both deal names appear as separate receipt rows | PASS |
| TC-008 | FIFO stock | Replace the current package when an older-priced stock lot is next in line | The next package takes the first lot's unit price and that lot quantity decreases by one | PASS |
| TC-009 | Package history | Close a package with 4 recorded sessions and Rs 2,500 purchase price | History stores 4 sessions and Rs 625 per session | PASS |
| TC-010 | Profit | Revenue Rs 10,000; product cost Rs 200; kit cost Rs 500; expenses Rs 1,000 | Net profit is Rs 8,300 | PASS |
| TC-011 | Pending costing | Include 2 sessions whose package has not been closed | Profit summary reports 2 pending kit sessions | PASS |
| TC-012 | Reconciliation safety | Reconcile a sale for a package ID with no matching closed package history | The unrelated/open package remains provisional at zero cost | PASS |

## Additional source check

- The complete inline JavaScript from `pos/index.html` was compiled with `new Function`: **PASS** (no JavaScript syntax error).

## Test boundary / not yet verified

These tests execute the actual business-logic functions using isolated sample data. They do not simulate a real browser session or verify visual layout, touch interaction, printing, persistence across browser restarts, or the complete checkout flow end to end. They also do not modify or validate the user's existing browser-stored POS data. Those require a browser-level test session with a separate test dataset.

## Safe test data used

All test records were created in memory for the test run. No production browser data, real customer records, or real sales were edited.

## Responsive prototype regression pass

The newer browser pass supplements the historical checks above. The built-in suite passed 16 checks. Two conflicting older service-status assertions now exercise explicit visit closure. The browser test also checks that navigation leaves active services unchanged.

The verify.cjs script exercises the prototype in fresh Chrome contexts at 390 × 844, 768 × 1024 and 1366 × 768. It covers draft restoration, manual tender preservation, split payment with zero digital tender, collection by JazzCash, history filters, linked clients, cash change, dates and expenses, service editing, receipt terms preview, deal creation and billing, pending services, visit closure, three inventory categories, repeated items, cancellation and stock restoration. It checks print-media visibility, not a physical printer.

All three browser runs passed. A separate layout review checked the ten main views at widths of 320, 390, 768, 821, 1024 and 1366 CSS pixels. Physical devices, real on-screen keyboards, hardware printers and concurrent editing remain outside this test pass.
