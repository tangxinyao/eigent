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

import { describe, expect, it } from 'vitest';

import {
  parseBypassRules,
  toChromiumBypassRules,
  toNoProxyValue,
} from '../../../electron/main/utils/envUtil';

describe('proxy bypass rules', () => {
  it('splits on commas, semicolons and newlines', () => {
    expect(parseBypassRules('a.com, b.com;\n c.com ')).toEqual([
      'a.com',
      'b.com',
      'c.com',
    ]);
  });

  it('returns nothing for empty input', () => {
    expect(parseBypassRules(null)).toEqual([]);
    expect(toNoProxyValue('')).toBe('');
    expect(toChromiumBypassRules(undefined)).toBe('');
  });

  it('strips wildcard prefixes for NO_PROXY, which implies subdomains', () => {
    expect(toNoProxyValue('*.openai.com, .anthropic.com, localhost')).toBe(
      'openai.com,anthropic.com,localhost'
    );
  });

  it('drops Chromium-only tokens from NO_PROXY', () => {
    expect(toNoProxyValue('<local>, <-loopback>, api.example.com')).toBe(
      'api.example.com'
    );
  });

  it('keeps CIDR blocks and IPs verbatim', () => {
    expect(toNoProxyValue('10.0.0.0/8, 127.0.0.1')).toBe(
      '10.0.0.0/8,127.0.0.1'
    );
    expect(toChromiumBypassRules('10.0.0.0/8, 127.0.0.1')).toBe(
      '10.0.0.0/8;127.0.0.1'
    );
  });

  it('expands hostnames to apex plus subdomains for Chromium', () => {
    expect(toChromiumBypassRules('.openai.com, localhost')).toBe(
      'openai.com;*.openai.com;localhost;*.localhost'
    );
  });

  it('keeps Chromium-only tokens in Chromium rules', () => {
    expect(toChromiumBypassRules('<local>')).toBe('<local>');
  });
});
