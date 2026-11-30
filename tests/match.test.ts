import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calculateCharacterPrice,
    evaluateRollWindow,
    MATCH_MAX_ROLLS,
    MATCH_WINDOW_MS,
    validateCounterOffer,
} from '../src/utils/matchGame';
import { normalizeJikanCharacter } from '../src/utils/jikan';

test('calculateCharacterPrice computes base floor, clamps negative favorites, and scales monotonically', () => {
    assert.equal(calculateCharacterPrice(0), 20);
    assert.equal(calculateCharacterPrice(-50), 20);
    assert.equal(calculateCharacterPrice(100), 45);
    assert.ok(calculateCharacterPrice(1000) > calculateCharacterPrice(100));
});

test('evaluateRollWindow tracks remaining rolls and resets after 2 hours', () => {
    const start = new Date(2026, 10, 30, 12, 0, 0);

    const active = evaluateRollWindow(
        3,
        start,
        new Date(start.getTime() + 30 * 60 * 1000),
    );
    assert.equal(active.canRoll, true);
    assert.equal(active.remainingRolls, 2);
    assert.equal(active.shouldReset, false);

    const exhausted = evaluateRollWindow(
        MATCH_MAX_ROLLS,
        start,
        new Date(start.getTime() + 60 * 60 * 1000),
    );
    assert.equal(exhausted.canRoll, false);
    assert.equal(exhausted.remainingRolls, 0);
    assert.equal(exhausted.shouldReset, false);

    const reset = evaluateRollWindow(
        MATCH_MAX_ROLLS,
        start,
        new Date(start.getTime() + MATCH_WINDOW_MS),
    );
    assert.equal(reset.canRoll, true);
    assert.equal(reset.remainingRolls, MATCH_MAX_ROLLS);
    assert.equal(reset.shouldReset, true);
});

test('validateCounterOffer enforces numeric values strictly greater than basePrice', () => {
    assert.equal(validateCounterOffer('abc', 50).valid, false);
    assert.equal(validateCounterOffer('50', 50).valid, false);
    assert.equal(validateCounterOffer('49.99', 50).valid, false);

    const dotValid = validateCounterOffer('75.50', 50);
    assert.deepEqual(dotValid, { valid: true, value: 75.5 });

    const commaValid = validateCounterOffer('80,25', 50);
    assert.deepEqual(commaValid, { valid: true, value: 80.25 });
});

test('normalizeJikanCharacter handles full payload, null fields, and long descriptions', () => {
    const full = normalizeJikanCharacter({
        mal_id: 1,
        url: 'https://myanimelist.net/character/1/Spike_Spiegel',
        name: 'Spike Spiegel',
        name_kanji: 'スパイク・スピーゲル',
        favorites: 185234,
        about: 'A'.repeat(300),
        images: {
            jpg: { image_url: 'https://cdn.example/spike.jpg' },
        },
        anime: [{ anime: { title: 'Cowboy Bebop' } }],
    });

    assert.equal(full.malId, 1);
    assert.equal(full.name, 'Spike Spiegel');
    assert.equal(full.imageUrl, 'https://cdn.example/spike.jpg');
    assert.equal(full.seriesTitle, 'Cowboy Bebop');
    assert.equal(full.about?.length, 240);
    assert.ok(full.about?.endsWith('...'));

    const minimal = normalizeJikanCharacter({
        mal_id: 99,
        name: null,
        name_kanji: null,
        favorites: null,
        about: null,
        images: {
            webp: { image_url: 'https://cdn.example/fallback.webp' },
        },
        anime: [],
        manga: [{ manga: { title: 'Some Manga' } }],
    });

    assert.equal(minimal.name, 'Personagem #99');
    assert.equal(minimal.favorites, 0);
    assert.equal(minimal.about, null);
    assert.equal(minimal.imageUrl, 'https://cdn.example/fallback.webp');
    assert.equal(minimal.seriesTitle, 'Some Manga');
});
