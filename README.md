# DocParse — Invoice & Receipt OCR to JSON / CSV / FEC (Apify Actor)

Deterministic extraction for **PDF invoices, scanned PDFs, receipt photos (PNG/JPEG/WebP), and raw invoice text** powered by [DocParse by Creasework](https://docparse.creasework.com).

- **Zero third-party LLM/AI API calls** — processed with `pdftotext -layout` + Tesseract OCR (`eng+fra`) on Creasework's dedicated server (OVHcloud Canada).
- **Zero permanent document retention** — files are deleted immediately after parsing.
- **EU / FR / UK / US fields:** `vendor_name`, `vendor_vat` (EU VAT / FR TVA intracom), `siret`, `siren`, `invoice_number`, `po_number`, `issue_date`, `due_date`, `currency`, `subtotal`, `tax_rate`, `tax_amount`, `total_amount`, `iban` (Mod-97 checked), `bic`, `line_items[]`, `confidence`, and `warnings[]`.
- **Exports:** Dataset JSON + optional combined `output.csv` (spreadsheet formula-injection safe) and `output.fec` (DGFiP 18-column pipe-delimited French FEC).

---

### High-Volume or Monthly Accounting Automation?

Use your direct **DocParse** subscription (`apiKey` input field) for flat monthly EUR pricing (**20% off first 3 mo via `FOUNDING20` auto-applied · 2 months free annual**) and **zero Apify compute overhead**:

- **Solo €7.20/mo** *(reg. €9/mo, €90/yr)* — 120 docs/mo · [View Solo →](https://docparse.creasework.com/pricing?ref=apify)
- **Starter €23.20/mo** *(reg. €29/mo, €290/yr)* — 500 docs/mo · [View Starter →](https://docparse.creasework.com/pricing?ref=apify)
- **Pro €63.20/mo** *(reg. €79/mo, €790/yr)* — 2,500 docs/mo, JSON/CSV/FEC + URL fetch & OCR · [View Pro →](https://docparse.creasework.com/pricing?ref=apify)
- **Agency €159.20/mo** *(reg. €199/mo, €1,990/yr)* — 10,000 docs/mo · [All Plans & 5-Second Live Demo →](https://docparse.creasework.com/pricing)

---

## Input

| Field | Type | Description |
| :--- | :--- | :--- |
| `urls` | `string[]` | Public `http(s)` URLs pointing to PDF/PNG/JPEG/WebP/TXT invoices or receipts (max 50/run). |
| `rawText` | `string` | Optional raw invoice or email text to parse directly. |
| `format` | `"json" \| "csv" \| "fec"` | Dataset items always contain JSON fields; `csv` and `fec` also save combined files in the Key-Value Store (`output.csv` / `output.fec`). |
| `apiKey` | `string` (secret) | Optional DocParse key (`dp_...`). Leave blank to auto-mint a free 15-doc/month key. |

## Pay-Per-Event Safety

The `invoice_parsed` event is only triggered **strictly after** DocParse returns HTTP `200` with `ok: true` and no error. Failed or blocked URLs are never charged.

## Links

- Live Demo: https://docparse.creasework.com/#demo
- API Docs: https://docparse.creasework.com/docs
- OpenAPI 3.1: https://docparse.creasework.com/openapi.json
- CLI: https://github.com/creasework/docparse-cli
- Support: `hello@creasework.com`

> **Founding Member rate:** 20% off first 3 months auto-applied at checkout via `FOUNDING20`.
