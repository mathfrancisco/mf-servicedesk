// Downloads a PEM bundle over verified HTTPS and fails the build unless every
// block is a parseable X.509 certificate and nothing else is in the file.
/* global fetch, AbortSignal */
import { X509Certificate } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import console from 'node:console';
import process from 'node:process';

const [url, destination] = process.argv.slice(2);
const fail = (message) => {
  console.error(`fetch-rds-ca: ${message}`);
  process.exit(1);
};

if (!url?.startsWith('https://') || !destination) fail('usage: fetch-rds-ca.mjs https://... <destination>');

const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) }).catch((error) => fail(`download failed: ${error.message}`));
if (!response.ok) fail(`HTTP ${response.status}`);

const text = await response.text();
const pem = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
const blocks = text.match(pem) ?? [];
if (blocks.length === 0) fail('no PEM certificates found');
if (text.replace(pem, '').trim() !== '') fail('unexpected content outside PEM certificate blocks');

const now = Date.now();
let valid = 0;
for (const block of blocks) {
  let certificate;
  try {
    certificate = new X509Certificate(block);
  } catch (error) {
    fail(`invalid certificate: ${error.message}`);
  }
  if (Date.parse(certificate.validFrom) <= now && Date.parse(certificate.validTo) > now) valid += 1;
  console.log(`fetch-rds-ca: ${certificate.subject.replace(/\n/g, ', ')} (until ${certificate.validTo})`);
}
if (valid === 0) fail('no currently valid certificate in the bundle');

mkdirSync(dirname(destination), { recursive: true });
writeFileSync(destination, `${blocks.join('\n')}\n`, { mode: 0o644 });
console.log(`fetch-rds-ca: ${blocks.length} certificates written (${valid} currently valid)`);
