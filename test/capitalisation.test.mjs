import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Linkifier } from '../src/index.js';

const { toTitleCase, extractSlug } = Linkifier.utilities;

test('title casing uses the default product spellings without a word list', () => {
    assert.equal(toTitleCase('MacOS'), 'macOS');
    assert.equal(toTitleCase('MACOS'), 'macOS');
    assert.equal(toTitleCase('news about macos and ios'), 'News About macOS and iOS');
});

test('URL titles use the same default spellings as plain titles', () => {
    const url = 'https://example.invalid/posts/macos-and-ios.html?source=feed#notes';
    assert.equal(extractSlug(url), 'macOS and iOS');
});

test('an explicit word list replaces the defaults, even when empty', () => {
    assert.equal(toTitleCase('macos and ios', new Set(['MacOS'])), 'MacOS and Ios');
    assert.equal(toTitleCase('macos and ios', new Set()), 'Macos and Ios');
    assert.equal(extractSlug('https://example.invalid/macos', []), 'Macos');
    assert.equal(Linkifier.utilities.batchFixCustomWordCases('MacOS', []), 'MacOS');
});

test('the maintained JSON word list supplies the public defaults', async () => {
    const url = new URL('../src/speciallyCapitalisedWords.json', import.meta.url);
    const words = JSON.parse(await readFile(url, 'utf8'));

    assert.deepEqual(Linkifier.defaults.speciallyCapitalisedWords, words);
    for (const word of words) {
        assert.equal(Linkifier.utilities.batchFixCustomWordCases(word.toLowerCase()), word);
    }
});
