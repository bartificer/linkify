import assert from 'node:assert/strict';
import test from 'node:test';
import { LinkData, Linkifier, LinkTemplate, PageData } from '../src/index.js';

// Exercise the normal fetch and parsing path without depending on a web server.
function pageURL(head, body = ''){
    const html = `<html><head>${head}</head><body>${body}</body></html>`;
    return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

test('Open Graph properties are separate from ordinary metadata and body content', async () => {
    const page = await new Linkifier().fetchPageData(pageURL(`
        <title>Browser title</title>
        <meta name="description" content="Page summary">
        <meta property="og:title" content="Rock &amp; Roll">
        <meta property="og:description" content="Social summary">
        <meta property="og:type" content="article">
        <meta property="article:tag" content="News">
        <meta property="article:tag" content="Tech">
        <meta property="twitter:title" content="Other">
        <meta property="og:site_name">
        <meta property="og:" content="Missing property name">
    `, '<meta property="og:title" content="Outside the head">'));

    assert.equal(page.title, 'Browser title');
    assert.equal(page.metadata.description, 'Page summary');
    assert.deepEqual(page.openGraph, [
        {property: 'og:title', content: 'Rock & Roll'},
        {property: 'og:description', content: 'Social summary'},
        {property: 'og:type', content: 'article'},
        {property: 'article:tag', content: 'News'},
        {property: 'article:tag', content: 'Tech'}
    ]);
    assert.deepEqual(page.asPlainObject().openGraph, page.openGraph);
});

test('repeated images keep their structured properties in document order', async () => {
    const linkifier = new Linkifier();
    const page = await linkifier.fetchPageData(pageURL(`
        <meta property="og:image" content="a.jpg">
        <meta property="og:image:width" content="1200">
        <meta property="og:image" content="b.jpg">
        <meta property="og:image" content="c.jpg">
        <meta property="og:image:alt" content="Cover">
    `));
    const link = linkifier.transformPageData(page);
    assert.deepEqual(link.openGraph, [
        {property: 'og:image', content: 'a.jpg'},
        {property: 'og:image:width', content: '1200'},
        {property: 'og:image', content: 'b.jpg'},
        {property: 'og:image', content: 'c.jpg'},
        {property: 'og:image:alt', content: 'Cover'}
    ]);
    assert.deepEqual(link.asPlainObject().openGraph, link.openGraph);
});

test('templates can iterate over properties without passing them through text filters', async () => {
    const linkifier = new Linkifier();
    const url = pageURL(`
        <meta property="  og:title   schema:name " content="Art &amp; design">
        <meta property="og:determiner" content="">
        <meta property="og:locale:alternate" content="fr_FR">
        <meta property="og:locale:alternate" content="nl_NL">
    `);
    linkifier.registerTemplate('list', new LinkTemplate(
        '{{#openGraph}}{{property}}={{content}};{{/openGraph}}',
        [['all', text => text.toUpperCase()]]
    ));
    assert.equal(await linkifier.generateLink(url, 'list'),
        'og:title=Art &amp; design;og:determiner=;og:locale:alternate=fr_FR;og:locale:alternate=nl_NL;');
});

test('only a custom transformer opts into Open Graph link text', async () => {
    const linkifier = new Linkifier();
    const url = pageURL(`
        <title>Browser title</title>
        <meta property="og:title" content="First &amp; best">
        <meta property="og:title" content="Another title">
        <meta property="og:url" content="https://example.org/elsewhere">
    `, '<h1>Article heading</h1>');
    const page = await linkifier.fetchPageData(url);
    const link = linkifier.transformPageData(page);
    assert.equal(link.text, 'Article heading');
    assert.equal(link.url, page.url);

    linkifier.registerTransformer('.', (pData) => {
        const title = pData.openGraph.find(tag => tag.property === 'og:title');
        return new LinkData(pData.url, title?.content || pData.title);
    });
    linkifier.registerTemplate('sample', new LinkTemplate(
        '{{text}} ({{extraFields.heading}})', [], ($) => ({heading: $('h1').text()})
    ));
    assert.equal(await linkifier.generateLink(url, 'sample'), 'First &amp; best (Article heading)');
    assert.deepEqual(linkifier.transformPageData(page).openGraph, page.openGraph);
});

test('page and link snapshots do not expose mutable internal tags', async () => {
    const linkifier = new Linkifier();
    const page = await linkifier.fetchPageData(pageURL('<meta property="og:title" content="Original">'));
    const link = linkifier.transformPageData(page);
    for(const data of [page, link]){
        const snapshot = data.asPlainObject();
        snapshot.openGraph[0].content = 'Edited';
        snapshot.openGraph.push({property: 'og:title', content: 'New'});
        assert.deepEqual(data.openGraph, [{property: 'og:title', content: 'Original'}]);
    }
});

test('pages and links without Open Graph metadata have an empty list', async () => {
    const linkifier = new Linkifier();
    const page = await linkifier.fetchPageData(pageURL('<title>Ordinary page</title>'));
    assert.deepEqual(page.openGraph, []);
    assert.deepEqual(new PageData('https://example.org/').openGraph, []);
    assert.deepEqual(new LinkData('https://example.org/').openGraph, []);
    assert.deepEqual(linkifier.transformPageData(page).openGraph, []);
    assert.equal(linkifier.transformPageData(page).text, 'Ordinary page');
});
