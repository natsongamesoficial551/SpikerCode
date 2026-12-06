import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { configureGateway, mergeGateway } from './configure-spiker-gateway.mjs';
import { loadGatewayCredential } from './spiker-gateway-auth.mjs';

test('loads the private profile token without overriding an environment token', () => {
  const root = mkdtempSync(join(tmpdir(), 'spiker-gateway-test-'));
  try {
    mkdirSync(join(root, 'opencode'));
    writeFileSync(join(root, 'opencode', 'opencode.jsonc'), JSON.stringify({providers:{spikergateway:{settings:{baseURL:'https://spikergateway.borgesnatan09.workers.dev/v1',apiKey:'private-token'}}}}));
    const environment = {};
    loadGatewayCredential(root, environment);
    assert.equal(environment.GATEWAY_TOKEN, 'private-token');
    environment.GATEWAY_TOKEN = 'explicit-token';
    loadGatewayCredential(root, environment);
    assert.equal(environment.GATEWAY_TOKEN, 'explicit-token');
  } finally { rmSync(root, {recursive:true,force:true}); }
});

test('keeps an existing gateway credential while updating endpoint, catalog and default', () => {
  const gateway = JSON.parse(readFileSync(new URL('../desktop-pkg/resources/spiker-gateway.json', import.meta.url), 'utf8'));
  const updated = mergeGateway({providers:{spikergateway:{settings:{baseURL:'http://old',apiKey:'private-existing-token'}}}}, gateway);
  assert.equal(updated.providers.spikergateway.settings.apiKey, 'private-existing-token');
  assert.equal(updated.providers.spikergateway.settings.baseURL, gateway.providers.spikergateway.settings.baseURL);
  assert.equal(updated.model,'spikergateway/auto');
});

test('installs defaults, preserves providers and tools, and keeps the original backup on repeat', () => {
  const root = mkdtempSync(join(tmpdir(), 'spiker-gateway-test-'));
  try {
    const resources = join(root, 'desktop-pkg', 'resources'); mkdirSync(resources, {recursive:true});
    const hook = join(root, 'desktop-pkg', 'out', 'main', 'spiker-local-instructions.js');
    mkdirSync(join(root, 'desktop-pkg', 'out', 'main'), {recursive:true});
    writeFileSync(hook, 'export function installLocalInstructions(configHome, resourcesDir) {}');
    const gateway = JSON.parse(readFileSync(new URL('../desktop-pkg/resources/spiker-gateway.json', import.meta.url), 'utf8'));
    writeFileSync(join(resources, 'spiker-gateway.json'), JSON.stringify(gateway));
    const original = {model:'existing/model',providers:{existing:{settings:{apiKey:'local-only'}}},mcp:{servers:{custom:{type:'local'}}}};
    const profile = join(root, 'profile.jsonc'); writeFileSync(profile, JSON.stringify(original));
    configureGateway(root, profile);
    const result = JSON.parse(readFileSync(profile, 'utf8'));
    assert.equal(result.model, 'spikergateway/auto');
    assert.deepEqual(result.providers.existing, original.providers.existing);
    assert.deepEqual(result.mcp, original.mcp);
    assert.equal(Object.keys(result.providers.spikergateway.models).length, 8);
    assert.equal(result.providers.spikergateway.settings.apiKey, '{env:GATEWAY_TOKEN}');
    configureGateway(root, profile);
    assert.deepEqual(JSON.parse(readFileSync(profile + '.before-spikergateway.bak', 'utf8')), original);
    assert.equal(readFileSync(profile, 'utf8'), JSON.stringify(result, null, 2) + '\n');
    assert.equal(readFileSync(hook, 'utf8').split('loadGatewayCredential(configHome);').length - 1, 1);
    assert.ok(existsSync(join(root, 'desktop-pkg', 'out', 'main', 'spiker-gateway-auth.js')));
  } finally { rmSync(root, {recursive:true,force:true}); }
});

test('rejects unsupported commented profile without partially changing the bundled catalog', () => {
  const root = mkdtempSync(join(tmpdir(), 'spiker-gateway-test-'));
  try {
    const resources = join(root, 'desktop-pkg', 'resources'); mkdirSync(resources, {recursive:true});
    const gateway = readFileSync(new URL('../desktop-pkg/resources/spiker-gateway.json', import.meta.url), 'utf8');
    writeFileSync(join(resources, 'spiker-gateway.json'), gateway);
    const profile = join(root, 'profile.jsonc'); const original = '{ // custom\n "model": "existing/model" }';
    writeFileSync(profile, original);
    assert.throws(() => configureGateway(root, profile), /File preserved/);
    assert.equal(readFileSync(profile, 'utf8'), original);
    assert.equal(existsSync(join(resources, 'spiker-model-catalog.json')), false);
  } finally { rmSync(root, {recursive:true,force:true}); }
});
