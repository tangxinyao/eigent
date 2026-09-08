// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========

import fs from 'fs';
import os from 'os';
import path from 'path';

export const ENV_START = '# === MCP INTEGRATION ENV START ===';
export const ENV_END = '# === MCP INTEGRATION ENV END ===';

export function getEnvPath(email: string) {
  const tempEmail = email
    .split('@')[0]
    .replace(/[\\/*?:"<>|\s]/g, '_')
    .replace('.', '_');
  const eigentDir = path.join(os.homedir(), '.eigent');

  // Ensure .eigent directory exists
  if (!fs.existsSync(eigentDir)) {
    fs.mkdirSync(eigentDir, { recursive: true });
  }

  const envPath = path.join(eigentDir, '.env.' + tempEmail);
  const defaultEnv = path.join(process.resourcesPath, 'backend', '.env');
  if (!fs.existsSync(envPath) && fs.existsSync(defaultEnv)) {
    fs.copyFileSync(defaultEnv, envPath);
    fs.chmodSync(envPath, 0o600);
  }

  return envPath;
}

export function parseEnvBlock(content: string) {
  const lines = content.split(/\r?\n/);
  let start = lines.findIndex((l) => l.trim() === ENV_START);
  let end = lines.findIndex((l) => l.trim() === ENV_END);
  if (start === -1) start = lines.length;
  if (end === -1) end = lines.length;
  return { lines, start, end };
}

export function updateEnvBlock(lines: string[], kv: Record<string, string>) {
  //  Extract block
  let start = lines.findIndex((l) => l.trim() === ENV_START);
  let end = lines.findIndex((l) => l.trim() === ENV_END);
  if (start === -1 || end === -1 || end < start) {
    //  No block, append
    lines.push(ENV_START);
    Object.entries(kv).forEach(([k, v]) => {
      lines.push(`${k}=${v}`);
    });
    lines.push(ENV_END);
    return lines;
  }
  //  Parse block content
  const block = lines.slice(start + 1, end);
  const map: Record<string, string> = {};
  block.forEach((line) => {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) map[m[1]] = m[2];
  });
  //  Overwrite/add
  Object.entries(kv).forEach(([k, v]) => {
    map[k] = v;
  });
  //  Reassemble block
  const newBlock = Object.entries(map).map(([k, v]) => `${k}=${v}`);
  return [...lines.slice(0, start + 1), ...newBlock, ...lines.slice(end)];
}

export function removeEnvKey(lines: string[], key: string) {
  let start = lines.findIndex((l) => l.trim() === ENV_START);
  let end = lines.findIndex((l) => l.trim() === ENV_END);
  if (start === -1 || end === -1 || end < start) return lines;
  const block = lines.slice(start + 1, end);
  const newBlock = block.filter((line) => !line.startsWith(key + '='));
  return [...lines.slice(0, start + 1), ...newBlock, ...lines.slice(end)];
}

/**
 * Read the value of a key from the global ~/.eigent/.env file.
 */
export function readGlobalEnvKey(key: string): string | null {
  try {
    const globalEnvPath = path.join(os.homedir(), '.eigent', '.env');
    if (!fs.existsSync(globalEnvPath)) return null;
    const content = fs.readFileSync(globalEnvPath, 'utf-8');
    const prefix = key + '=';
    for (const line of content.split(/\r?\n/)) {
      if (line.startsWith(prefix)) {
        let value = line.slice(prefix.length).trim();
        // Strip surrounding quotes (single or double)
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        return value;
      }
    }
  } catch {
    // ignore read errors
  }
  return null;
}

/**
 * Mask credentials in a proxy URL for safe logging.
 * e.g. "http://user:pass@host:port" → "http://***:***@host:port"
 */
export function maskProxyUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) {
      parsed.username = '***';
      parsed.password = '***';
      return parsed.toString();
    }
  } catch {
    // not a valid URL, return as-is
  }
  return url;
}

export function getEmailFolderPath(email: string) {
  const tempEmail = email
    .split('@')[0]
    .replace(/[\\/*?:"<>|\s]/g, '_')
    .replace('.', '_');
  const MCP_CONFIG_DIR = path.join(os.homedir(), '.eigent');
  const MCP_REMOTE_CONFIG_DIR = path.join(MCP_CONFIG_DIR, tempEmail);
  if (!fs.existsSync(MCP_REMOTE_CONFIG_DIR)) {
    fs.mkdirSync(MCP_REMOTE_CONFIG_DIR, { recursive: true });
  }
  const mcpRemoteDir = path.join(MCP_REMOTE_CONFIG_DIR, 'mcp-remote-0.1.22');
  let hasToken = false;
  try {
    const tokenFile = fs
      .readdirSync(mcpRemoteDir)
      .find((file) => file.includes('token'));
    if (tokenFile) {
      console.log('tokenFile', tokenFile);
      hasToken = true;
    } else {
      hasToken = false;
    }
  } catch (_error) {
    hasToken = false;
  }

  return { MCP_REMOTE_CONFIG_DIR, MCP_CONFIG_DIR, tempEmail, hasToken };
}

/**
 * Split a user-entered bypass list into individual rules.
 * Accepts comma, semicolon or newline separated entries.
 */
export function parseBypassRules(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n\r]+/)
    .map((rule) => rule.trim())
    .filter((rule) => rule.length > 0);
}

/** Rules that are not hostnames: Chromium tokens, CIDR blocks, bare IPs. */
function isLiteralBypassRule(rule: string): boolean {
  return (
    rule.startsWith('<') || rule.includes('/') || /^[0-9.:[\]]+$/.test(rule)
  );
}

/**
 * Strip the subdomain-wildcard prefixes users may type (`*.example.com` or
 * `.example.com`) down to the bare host, so each consumer can be given the
 * spelling it understands.
 */
function normalizeBypassHost(rule: string): string {
  if (rule.startsWith('*.')) return rule.slice(2);
  if (rule.startsWith('.')) return rule.slice(1);
  return rule;
}

/**
 * Render bypass rules as a NO_PROXY value, understood by httpx/requests/curl
 * and therefore by the backend, MCP servers and terminal subprocesses.
 *
 * These clients already treat a bare `example.com` as covering its subdomains,
 * so wildcard prefixes are stripped. Chromium-only tokens such as `<local>`
 * have no NO_PROXY equivalent and are dropped (loopback is bypassed anyway).
 */
export function toNoProxyValue(raw: string | null | undefined): string {
  const rules = parseBypassRules(raw)
    .filter((rule) => !rule.startsWith('<'))
    .map((rule) =>
      isLiteralBypassRule(rule) ? rule : normalizeBypassHost(rule)
    );
  return rules.join(',');
}

/**
 * Render bypass rules as Chromium proxy bypass rules, used by
 * `session.setProxy` and the `--proxy-bypass-list` switch.
 *
 * Chromium matches a bare `example.com` against that exact host only, so every
 * hostname rule is emitted twice - once bare and once as `*.example.com` - to
 * keep the same "host plus its subdomains" meaning NO_PROXY has. Tokens, CIDR
 * blocks and IPs are passed through untouched.
 */
export function toChromiumBypassRules(raw: string | null | undefined): string {
  const rules = parseBypassRules(raw).flatMap((rule) => {
    if (isLiteralBypassRule(rule)) return [rule];
    const host = normalizeBypassHost(rule);
    return [host, `*.${host}`];
  });
  return rules.join(';');
}
