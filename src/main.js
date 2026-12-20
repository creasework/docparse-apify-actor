import { Actor, log } from 'apify';

const BASE = (process.env.DOCPARSE_BASE_URL || 'https://docparse.creasework.com').replace(/\/$/, '');
const MAX_URLS = 50;
const REQUEST_TIMEOUT_MS = 45_000;

async function mintFreeKey() {
  const res = await fetch(`${BASE}/v1/keys/free`, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.key) {
    throw new Error(
      `Could not mint a free DocParse key (HTTP ${res.status}): ${body.error || 'unknown error'}. ` +
      `Provide your own apiKey or subscribe at ${BASE}/buy/instant?pack=starter_monthly&ref=apify`,
    );
  }
  log.info(`Auto-minted free DocParse key (${body.credits ?? 15} docs/month).`);
  return body.key;
}

async function safeChargeInvoiceParsed() {
  try {
    if (typeof Actor.charge === 'function') {
      await Actor.charge({ eventName: 'invoice_parsed', count: 1 });
    }
  } catch (err) {
    log.debug(`PPE charge skipped (not enabled or unavailable): ${err.message}`);
  }
}

function normalizeDatasetRow(source, json) {
  const d = json.data || {};
  return {
    source,
    ok: true,
    doc_type: d.doc_type ?? null,
    vendor_name: d.vendor_name ?? null,
    vendor_vat: d.vendor_vat ?? null,
    siret: d.siret ?? null,
    siren: d.siren ?? null,
    invoice_number: d.invoice_number ?? null,
    po_number: d.po_number ?? null,
    issue_date: d.issue_date ?? null,
    due_date: d.due_date ?? null,
    currency: d.currency ?? null,
    subtotal: d.subtotal ?? null,
    tax_rate: d.tax_rate ?? null,
    tax_amount: d.tax_amount ?? null,
    total_amount: d.total_amount ?? null,
    iban: d.iban ?? null,
    bic: d.bic ?? null,
    line_items: Array.isArray(d.line_items) ? d.line_items : [],
    confidence: d.confidence ?? 0,
    warnings: Array.isArray(d.warnings) ? d.warnings : [],
    engine: json.engine ?? null,
    ms: json.ms ?? null,
  };
}

function appendCombined(existing, chunk) {
  if (!chunk) return existing;
  const lines = chunk.trimEnd().split('\n');
  if (!existing) return lines.join('\n') + '\n';
  return existing + lines.slice(1).join('\n') + '\n';
}

async function parseRemoteUrl(url, apiKey) {
  const res = await fetch(`${BASE}/v1/parse/url?format=json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

async function parseRawText(text, apiKey) {
  const res = await fetch(`${BASE}/v1/parse?format=json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({ text, filename: 'input.txt' }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

await Actor.init();
let didFail = false;

try {
  const input = (await Actor.getInput()) || {};
  const urls = Array.isArray(input.urls)
    ? [...new Set(input.urls.map(u => String(u || '').trim()).filter(Boolean))].slice(0, MAX_URLS)
    : [];
  const rawText = typeof input.rawText === 'string' ? input.rawText.trim() : '';
  const format = ['json', 'csv', 'fec'].includes(String(input.format || '').toLowerCase())
    ? String(input.format).toLowerCase()
    : 'json';

  if (!urls.length && !rawText) {
    throw new Error('Provide at least one URL in "urls" or text in "rawText".');
  }

  const userKey = typeof input.apiKey === 'string' && input.apiKey.trim() ? input.apiKey.trim() : '';
  const apiKey = userKey || await mintFreeKey();

  let succeeded = 0;
  let failed = 0;
  let combinedCsv = '';
  let combinedFec = '';

  const jobs = [
    ...urls.map(url => ({ kind: 'url', value: url, label: url })),
    ...(rawText ? [{ kind: 'text', value: rawText, label: 'rawText' }] : []),
  ];

  for (const job of jobs) {
    try {
      const { res, json } = job.kind === 'url'
        ? await parseRemoteUrl(job.value, apiKey)
        : await parseRawText(job.value, apiKey);

      if (!res.ok || json.ok !== true || json.error) {
        failed++;
        log.warning(`Failed parsing ${job.label} (HTTP ${res.status}): ${json.error || 'parse error'}`);
        await Actor.pushData({
          source: job.label,
          ok: false,
          status: res.status,
          error: json.error || `HTTP ${res.status}`,
          upgrade_url: `${BASE}/buy/instant?pack=starter_monthly&ref=apify`,
        });
        continue;
      }

      const row = normalizeDatasetRow(job.label, json);
      await Actor.pushData(row);
      if (format === 'csv' && json.csv) combinedCsv = appendCombined(combinedCsv, json.csv);
      if (format === 'fec' && json.fec) combinedFec = appendCombined(combinedFec, json.fec);
      if (!userKey) await safeChargeInvoiceParsed();
      succeeded++;
    } catch (err) {
      failed++;
      log.warning(`Error parsing ${job.label}: ${err.message}`);
      await Actor.pushData({
        source: job.label,
        ok: false,
        error: err.message,
      });
    }
  }

  if (format === 'csv' && combinedCsv) {
    await Actor.setValue('output.csv', combinedCsv, { contentType: 'text/csv; charset=utf-8' });
    log.info('Saved combined accounting CSV to Key-Value Store key "output.csv".');
  }
  if (format === 'fec' && combinedFec) {
    await Actor.setValue('output.fec', combinedFec, { contentType: 'text/plain; charset=utf-8' });
    log.info('Saved combined DGFiP French FEC export to Key-Value Store key "output.fec".');
  }

  await Actor.setValue('SUMMARY', {
    succeeded,
    failed,
    format,
    docs_url: `${BASE}/docs`,
    pricing_url: `${BASE}/pricing`,
    upgrade_starter: `${BASE}/buy/instant?pack=starter_monthly&ref=apify`,
    upgrade_pro: `${BASE}/buy/instant?pack=pro_monthly&ref=apify`,
  });

  log.info(`DocParse run complete: ${succeeded} succeeded, ${failed} failed.`);
} catch (err) {
  didFail = true;
  await Actor.fail(err?.message || String(err));
} finally {
  if (!didFail) await Actor.exit();
}
