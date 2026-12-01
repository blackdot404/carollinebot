import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
    addBossSchedule,
    type BdoBossData,
    BDO_BOT_OWNER_ID,
    findAlertsAt,
    getNextBossSpawn,
    isBotOwner,
    loadBossData,
    removeBossSchedule,
} from '../src/utils/bdoBosses';
import {
    bossNameToSlug,
    createBossIconAttachment,
    renderBossIconBuffer,
    resolveBossIconPath,
} from '../src/utils/bdoBossIcons';

function createFixtureBossData(): BdoBossData {
    return {
        regions: {
            SA: {
                timezone: 'America/Sao_Paulo',
                schedule: {
                    sunday: {
                        '00:30': ['Karanda', 'Nouver'],
                        '23:15': ['Bulgasal', 'Rei Porco Dourado'],
                    },
                    monday: {
                        '00:00': ['Vell'],
                        '14:00': ['Nouver'],
                        '16:00': ['Offin', 'Kzarka'],
                    },
                    tuesday: {},
                    wednesday: {},
                    thursday: {},
                    friday: {},
                    saturday: {
                        '23:15': ['Nouver', 'Sangoon'],
                    },
                },
            },
        },
    };
}

function withTempBossFile(
    initialData: BdoBossData,
    fn: (filePath: string) => void,
): void {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'carollinebot-boss-'));
    const filePath = path.join(tempDir, 'bdoBosses.json');
    fs.writeFileSync(filePath, `${JSON.stringify(initialData, null, 4)}\n`, 'utf-8');

    try {
        fn(filePath);
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
}

test('findAlertsAt detects pre5, exact spawn, midnight rollover, and grouped bosses', () => {
    const data = createFixtureBossData();

    // Monday 13:55 BRT -> pre5 for Monday 14:00
    const pre5Matches = findAlertsAt(
        data,
        'SA',
        new Date('2026-11-30T13:55:00-03:00'),
    );
    assert.deepEqual(pre5Matches, [
        {
            type: 'pre5',
            region: 'SA',
            dateKey: '2026-11-30',
            time: '14:00',
            bosses: ['Nouver'],
        },
    ]);

    // Monday 16:00 BRT -> exact spawn with multiple bosses grouped in one alert
    const spawnMatches = findAlertsAt(
        data,
        'SA',
        new Date('2026-11-30T16:00:00-03:00'),
    );
    assert.deepEqual(spawnMatches, [
        {
            type: 'spawn',
            region: 'SA',
            dateKey: '2026-11-30',
            time: '16:00',
            bosses: ['Offin', 'Kzarka'],
        },
    ]);

    // Sunday 23:55 BRT -> midnight rollover detects Monday 00:00 as pre5
    const rolloverMatches = findAlertsAt(
        data,
        'SA',
        new Date('2026-11-29T23:55:00-03:00'),
    );
    assert.deepEqual(rolloverMatches, [
        {
            type: 'pre5',
            region: 'SA',
            dateKey: '2026-11-30',
            time: '00:00',
            bosses: ['Vell'],
        },
    ]);
});

test('getNextBossSpawn finds next spawn on the same day and wraps across week boundary', () => {
    const data = createFixtureBossData();

    // Monday 14:30:45 BRT -> next is Monday 16:00 (90 minutes later)
    const sameDayNext = getNextBossSpawn(
        data,
        'SA',
        new Date('2026-11-30T14:30:45-03:00'),
    );
    assert.deepEqual(sameDayNext, {
        dayKey: 'monday',
        time: '16:00',
        bosses: ['Offin', 'Kzarka'],
        minutesUntil: 90,
        timestampUnix: Math.floor(
            new Date('2026-11-30T16:00:00-03:00').getTime() / 1000,
        ),
    });

    // Saturday 23:30 BRT (after 23:15 spawn) -> wraps to Sunday 00:30 (60 minutes later)
    const wrappedNext = getNextBossSpawn(
        data,
        'SA',
        new Date('2026-12-05T23:30:00-03:00'),
    );
    assert.deepEqual(wrappedNext, {
        dayKey: 'sunday',
        time: '00:30',
        bosses: ['Karanda', 'Nouver'],
        minutesUntil: 60,
        timestampUnix: Math.floor(
            new Date('2026-12-06T00:30:00-03:00').getTime() / 1000,
        ),
    });
});

test('addBossSchedule and removeBossSchedule validate times, prevent duplicates, keep sorted keys, and prune empty slots', () => {
    withTempBossFile(createFixtureBossData(), (filePath) => {
        // Reject invalid HH:MM formats
        const invalidHour = addBossSchedule('SA', 'tuesday', '25:00', 'Garmoth', filePath);
        assert.equal(invalidHour.ok, false);

        const unpaddedHour = addBossSchedule('SA', 'tuesday', '9:30', 'Garmoth', filePath);
        assert.equal(unpaddedHour.ok, false);

        const removeInvalid = removeBossSchedule(
            'SA',
            'tuesday',
            '9:30',
            'Garmoth',
            filePath,
        );
        assert.equal(removeInvalid.ok, false);

        // Prevent duplicate boss names (case-insensitive) at the same day+time
        const duplicate = addBossSchedule('SA', 'monday', '14:00', 'nOuVeR', filePath);
        assert.equal(duplicate.ok, false);

        // Add out-of-order times and verify chronological key sorting
        const addLate = addBossSchedule('SA', 'tuesday', '20:00', 'Garmoth', filePath);
        assert.deepEqual(addLate, { ok: true, bosses: ['Garmoth'] });

        const addEarly = addBossSchedule('SA', 'tuesday', '02:00', 'Kutum', filePath);
        assert.deepEqual(addEarly, { ok: true, bosses: ['Kutum'] });

        const addMid = addBossSchedule('SA', 'tuesday', '11:00', 'Nouver', filePath);
        assert.deepEqual(addMid, { ok: true, bosses: ['Nouver'] });

        const addSecondBossAtSlot = addBossSchedule(
            'SA',
            'tuesday',
            '11:00',
            'Kzarka',
            filePath,
        );
        assert.deepEqual(addSecondBossAtSlot, {
            ok: true,
            bosses: ['Nouver', 'Kzarka'],
        });

        const afterAdds = loadBossData(filePath);
        assert.deepEqual(Object.keys(afterAdds.regions.SA.schedule.tuesday), [
            '02:00',
            '11:00',
            '20:00',
        ]);

        // Remove one boss from multi-boss slot (case-insensitive) keeps remaining boss
        const removeFirst = removeBossSchedule(
            'SA',
            'tuesday',
            '11:00',
            'nouver',
            filePath,
        );
        assert.deepEqual(removeFirst, { ok: true, bosses: ['Kzarka'] });

        // Remove last boss at that time deletes the empty time slot
        const removeLast = removeBossSchedule(
            'SA',
            'tuesday',
            '11:00',
            'Kzarka',
            filePath,
        );
        assert.deepEqual(removeLast, { ok: true, bosses: [] });

        const afterRemovals = loadBossData(filePath);
        assert.equal('11:00' in afterRemovals.regions.SA.schedule.tuesday, false);
        assert.deepEqual(Object.keys(afterRemovals.regions.SA.schedule.tuesday), [
            '02:00',
            '20:00',
        ]);
    });
});

test('isBotOwner returns true only for the configured bot owner ID', () => {
    assert.equal(isBotOwner('197445749414428672'), true);
    assert.equal(isBotOwner(BDO_BOT_OWNER_ID), true);
    assert.equal(isBotOwner('000000000000000000'), false);
    assert.equal(isBotOwner(''), false);
});

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function assertValidPngBuffer(buffer: Buffer): void {
    assert.ok(buffer.length > PNG_SIGNATURE.length);
    assert.deepEqual(buffer.subarray(0, PNG_SIGNATURE.length), PNG_SIGNATURE);
}

test('bossNameToSlug normalizes spaces, casing, and accented characters', () => {
    assert.equal(bossNameToSlug('Rei Porco Dourado'), 'rei-porco-dourado');
    assert.equal(bossNameToSlug('Kzarka'), 'kzarka');
    assert.equal(bossNameToSlug('Dragão Carmesim Épico'), 'dragao-carmesim-epico');
});

test('resolveBossIconPath finds existing boss icon and returns null for unknown boss', () => {
    const kzarkaPath = resolveBossIconPath('Kzarka');
    assert.ok(kzarkaPath !== null);
    assert.equal(path.basename(kzarkaPath), 'kzarka.png');
    assert.equal(fs.existsSync(kzarkaPath), true);

    assert.equal(resolveBossIconPath('Boss Desconhecido'), null);
});

test('renderBossIconBuffer generates valid PNGs for 1, 2 (diagonal), 3, and fallback bosses', async () => {
    const single = await renderBossIconBuffer(['Kzarka']);
    assertValidPngBuffer(single);

    const diagonalTwo = await renderBossIconBuffer(['Karanda', 'Nouver']);
    assertValidPngBuffer(diagonalTwo);

    const threeBosses = await renderBossIconBuffer(['Kzarka', 'Karanda', 'Kutum']);
    assertValidPngBuffer(threeBosses);

    const fallback = await renderBossIconBuffer(['Boss Desconhecido']);
    assertValidPngBuffer(fallback);
});

test('createBossIconAttachment returns attachment with expected thumbnail URL', async () => {
    const result = await createBossIconAttachment(['Karanda', 'Nouver']);
    assert.ok(result !== null);
    assert.equal(result.thumbnailUrl, 'attachment://boss-icon.png');
    assert.equal(result.attachment.name, 'boss-icon.png');
});
