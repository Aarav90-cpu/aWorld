import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveForwardedHost } from './origin-helper.mjs';

test('aligns host with AI Studio Cloud Run preview origin', () => {
  const host = resolveForwardedHost(
    {
      host: 'localhost:3000',
      origin: 'https://ais-dev-example-12345.asia-east1.run.app',
    },
    '',
  );
  assert.equal(host, 'ais-dev-example-12345.asia-east1.run.app');
});

test('aligns host with APP_URL origin when configured', () => {
  const host = resolveForwardedHost(
    {
      host: 'localhost:3000',
      origin: 'https://custom-studio.example.com',
    },
    'https://custom-studio.example.com',
  );
  assert.equal(host, 'custom-studio.example.com');
});

test('aligns host with x-forwarded-host when matching origin', () => {
  const host = resolveForwardedHost(
    {
      host: 'localhost:3000',
      origin: 'https://proxy.internal:8443',
      'x-forwarded-host': 'proxy.internal:8443',
    },
    '',
  );
  assert.equal(host, 'proxy.internal:8443');
});

test('aligns localhost origin cleanly', () => {
  const host = resolveForwardedHost(
    {
      host: '127.0.0.1:3000',
      origin: 'http://localhost:3000',
    },
    '',
  );
  assert.equal(host, 'localhost:3000');
});

test('preserves original host for unauthorized third-party origin so Remotion rejects it', () => {
  const host = resolveForwardedHost(
    {
      host: 'localhost:3000',
      origin: 'https://evil.example.org',
    },
    'https://ais-dev-example.run.app',
  );
  assert.equal(host, 'localhost:3000');
});

test('preserves original host when Origin header is absent', () => {
  const host = resolveForwardedHost({ host: 'localhost:3000' }, '');
  assert.equal(host, 'localhost:3000');
});
