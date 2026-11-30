import test from 'node:test';
import assert from 'node:assert/strict';
import { roundToFixed } from '../src/functions/tools/toFixedNumber';
import { calculateNextLevelXp } from '../src/functions/level/nextLevelUp';
import { parseCustomEmoji } from '../src/commands/Admin/tag';
import { isScriptFile } from '../src/utils/moduleLoader';
import { formatLogLine } from '../src/utils/logger';

test('roundToFixed preserves exact decimals without float truncation loss', () => {
    assert.equal(roundToFixed(2.3), 2.3);
    assert.equal(roundToFixed(1.13), 1.13);
    assert.equal(roundToFixed(19.99), 19.99);
    assert.equal(roundToFixed(0.1 + 0.2), 0.3);
    assert.equal(roundToFixed(1.236, 2), 1.24);
});

test('calculateNextLevelXp grows monotonically with level', () => {
    assert.equal(calculateNextLevelXp(1), 100);
    assert.equal(calculateNextLevelXp(2), 282);
    assert.ok(calculateNextLevelXp(10) > calculateNextLevelXp(5));
});

test('parseCustomEmoji parses static and animated custom emojis and rejects invalid input', () => {
    assert.deepEqual(parseCustomEmoji('<:vip:123456789012345678>'), {
        name: 'vip',
        id: '123456789012345678',
    });
    assert.deepEqual(parseCustomEmoji(' <a:party_1:987654321> '), {
        name: 'party_1',
        id: '987654321',
    });
    assert.equal(parseCustomEmoji('🔥'), null);
    assert.equal(parseCustomEmoji('123456789'), null);
    assert.equal(parseCustomEmoji('<:broken:>'), null);
});

test('isScriptFile accepts .ts and .js runtime modules and excludes .d.ts and assets', () => {
    assert.equal(isScriptFile('ping.ts'), true);
    assert.equal(isScriptFile('ping.js'), true);
    assert.equal(isScriptFile('discord.d.ts'), false);
    assert.equal(isScriptFile('rules.png'), false);
    assert.equal(isScriptFile('ping.js.map'), false);
});

test('formatLogLine formats timestamp, aligned level, scope, and optional ANSI colors', () => {
    const fixedDate = new Date(2026, 10, 30, 8, 5, 9);
    const plain = formatLogLine('OK', 'database', 'Conectado', fixedDate, false);
    assert.equal(plain, '[2026-11-30 08:05:09] [OK   ] [DATABASE] Conectado');

    const colored = formatLogLine('ERROR', 'rank', 'Falha', fixedDate, true);
    assert.ok(colored.includes('\x1b[31m'));
    assert.ok(colored.includes('[2026-11-30 08:05:09]'));
    assert.ok(colored.includes('[ERROR]'));
    assert.ok(colored.includes('[RANK]'));
});
