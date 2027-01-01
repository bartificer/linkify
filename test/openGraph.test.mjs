import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { LinkData, Linkifier, LinkTemplate, PageData } from '../src/index.js';

const openGraphPage = `<!DOCTYPE html>
<html>
<head>
    <title>Example Article — Example Site</title>
    <meta charset="utf-8">
    <meta name="author" content="Jane Doe">
    <meta name="description" content="A plain meta description">
    <meta property="og:title" content="Open Graph Title">
    <meta property="og:type" content="article">
    <meta property="og:image" content="https://example.com/images/hero.png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="A hero image">
    <meta property="og:url" content="https://example.com/articles/example">
    <meta property="og:description" content="An Open Graph description">
    <meta property="og:site_name" content="Example Site">
    <meta property="og:locale" content="en_IE">
    <meta property="og:custom_property" content="Custom Value">
    <meta property="twitter:card" content="summary_large_image">
    <meta property="article:author" content="https://example.com/jane">
</head>
<body>
    <h1>Example Article</h1>
    <meta property="og:title" content="Open Graph Title From The Body">
</body>
</html>`;

/**
 * Run a callback with a temporary local HTTP server serving the given HTML.
 * @param {string} html - the HTML to serve.
 * @param {function(string): Promise<*>} fn - the callback, passed the URL to fetch.
 * @param {number} [status=200] - the HTTP status code to respond with.
 * @returns {Promise<*>} whatever the callback returns.
 */
async function withPage(html, fn, status = 200){
    const server = http.createServer((req, res) => {
        res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
        res.end(html);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
        const { port } = server.address();
        return await fn(`http://127.0.0.1:${port}/articles/example`);
    } finally {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
    }
}

test('a new PageData has an empty Open Graph object', () => {
    const pageData = new PageData('https://example.com/');
    const emptyOpenGraph = PageData.emptyOpenGraphObject;
    assert.deepEqual(pageData.openGraph, emptyOpenGraph);
    for(const value of Object.values(pageData.openGraph)){
        assert.equal(value, '');
    }
});

test('fetchPageData reads the Open Graph metadata from the page head', async () => {
    await withPage(openGraphPage, async (url) => {
        const linkifier = new Linkifier();
        const pageData = await linkifier.fetchPageData(url);

        const openGraph = pageData.openGraph;
        assert.equal(openGraph.title, 'Open Graph Title');
        assert.equal(openGraph.type, 'article');
        assert.equal(openGraph.image, 'https://example.com/images/hero.png');
        assert.equal(openGraph['image:width'], '1200');
        assert.equal(openGraph['image:height'], '630');
        assert.equal(openGraph['image:alt'], 'A hero image');
        assert.equal(openGraph.url, 'https://example.com/articles/example');
        assert.equal(openGraph.description, 'An Open Graph description');
        assert.equal(openGraph.site_name, 'Example Site');
        assert.equal(openGraph.locale, 'en_IE');
        assert.equal(openGraph.custom_property, 'Custom Value');

        // standard properties that are not present must be empty strings, never undefined
        assert.equal(openGraph.video, '');
        assert.equal(openGraph['image:type'], '');
        assert.equal(openGraph['video:width'], '');
        for(const value of Object.values(openGraph)){
            assert.equal(typeof value, 'string');
        }

        // the existing metadata extraction must be unaffected
        assert.equal(pageData.title, 'Example Article — Example Site');
        assert.equal(pageData.metadata.author, 'Jane Doe');
        assert.equal(pageData.metadata.description, 'A plain meta description');
        assert.equal(pageData.metadata.publisher, '');
    });
});

test('non-Open-Graph properties, tags outside the head, and duplicates are ignored', async () => {
    await withPage(openGraphPage, async (url) => {
        const linkifier = new Linkifier();
        const pageData = await linkifier.fetchPageData(url);
        const keys = Object.keys(pageData.openGraph);

        // non og: properties are not included
        assert.equal(keys.includes('twitter:card'), false);
        assert.equal(keys.includes('card'), false);
        assert.equal(keys.includes('article:author'), false);
        assert.equal(keys.includes('author'), false);

        // the og: meta tag in the body is ignored, and the first head value wins
        assert.equal(pageData.openGraph.title, 'Open Graph Title');
    });
});

test('missing Open Graph tags yield empty strings', async () => {
    const html = `<!DOCTYPE html>
<html>
<head>
    <title>A Page Without Open Graph</title>
    <meta name="author" content="Jane Doe">
</head>
<body><h1>No Open Graph Here</h1></body>
</html>`;
    await withPage(html, async (url) => {
        const linkifier = new Linkifier();
        const pageData = await linkifier.fetchPageData(url);
        assert.deepEqual(pageData.openGraph, PageData.emptyOpenGraphObject);
        assert.equal(pageData.openGraph.title, '');
        assert.equal(pageData.metadata.author, 'Jane Doe');
    });
});

test('a failed fetch falls back to the URL slug and leaves openGraph empty', async () => {
    await withPage(openGraphPage, async (url) => {
        const linkifier = new Linkifier();
        const pageData = await linkifier.fetchPageData(url);
        assert.equal(pageData.title, 'Example');
        assert.deepEqual(pageData.openGraph, PageData.emptyOpenGraphObject);
    }, 503);
});

test('the PageData openGraph getter returns a clone and the setter validates', () => {
    const pageData = new PageData('https://example.com/');
    pageData.openGraph = { title: 'OG Title', 'og:image': 'https://example.com/image.png', 'image:width': 1200 };

    // keys may be passed with or without the og: prefix, and values are coerced to strings
    assert.equal(pageData.openGraph.title, 'OG Title');
    assert.equal(pageData.openGraph.image, 'https://example.com/image.png');
    assert.equal(pageData.openGraph['image:width'], '1200');
    assert.equal(pageData.openGraph.video, '');

    // mutating the returned object must not affect the page data
    const clone = pageData.openGraph;
    clone.title = 'Mutated';
    clone.video = 'Mutated';
    assert.equal(pageData.openGraph.title, 'OG Title');
    assert.equal(pageData.openGraph.video, '');
    assert.notEqual(pageData.openGraph, pageData.openGraph);

    // setting the property resets any previously stored values
    pageData.openGraph = { description: 'Just a description' };
    assert.equal(pageData.openGraph.title, '');
    assert.equal(pageData.openGraph.description, 'Just a description');

    assert.throws(() => { pageData.openGraph = 'not an object'; }, TypeError);
    assert.throws(() => { pageData.openGraph = null; }, TypeError);

    // the plain object representation includes the Open Graph data
    pageData.openGraph = { title: 'Plain Title' };
    assert.equal(pageData.asPlainObject().openGraph.title, 'Plain Title');
});

test('transformPageData passes the Open Graph data through to the LinkData', async () => {
    await withPage(openGraphPage, async (url) => {
        const linkifier = new Linkifier();
        const pageData = await linkifier.fetchPageData(url);
        const linkData = linkifier.transformPageData(pageData);

        assert.ok(linkData instanceof LinkData);
        assert.equal(linkData.openGraph.title, 'Open Graph Title');
        assert.equal(linkData.openGraph.type, 'article');
        assert.equal(linkData.openGraph.image, 'https://example.com/images/hero.png');
        assert.equal(linkData.openGraph['image:width'], '1200');
        assert.equal(linkData.openGraph.site_name, 'Example Site');
        assert.equal(linkData.openGraph.video, '');

        // the link data must have received a clone, not a reference to the page data
        assert.notEqual(linkData.openGraph, pageData.openGraph);
        linkData.openGraph.title = 'Mutated';
        assert.equal(pageData.openGraph.title, 'Open Graph Title');
        assert.equal(linkData.openGraph.title, 'Open Graph Title');

        // the default link text must be unchanged by the Open Graph support
        assert.equal(linkData.text, 'Example Article');
        assert.equal(linkData.description, 'Example Article');

        // data transformers can read the Open Graph data from the page data directly
        linkifier.registerTransformer('127.0.0.1', (pData) => {
            return new LinkData(pData.url, pData.openGraph.site_name, pData.openGraph.description);
        });
        const customLinkData = linkifier.transformPageData(pageData);
        assert.equal(customLinkData.text, 'Example Site');
        assert.equal(customLinkData.description, 'An Open Graph description');
        assert.equal(customLinkData.openGraph.title, 'Open Graph Title');
    });
});

test('LinkData carries Open Graph data and includes it in asPlainObject()', () => {
    const linkData = new LinkData(
        'https://example.com/',
        'Example',
        'An example link',
        {},
        { 'og:title': 'OG Title', site_name: 'Example Site', 'image:width': 640 }
    );
    assert.equal(linkData.openGraph.title, 'OG Title');
    assert.equal(linkData.openGraph.site_name, 'Example Site');
    assert.equal(linkData.openGraph['image:width'], '640');
    assert.equal(linkData.openGraph.video, '');

    const plain = linkData.asPlainObject();
    assert.equal(plain.openGraph.title, 'OG Title');
    assert.equal(plain.openGraph.site_name, 'Example Site');
    assert.equal(plain.openGraph['image:width'], '640');
    assert.equal(plain.openGraph.video, '');

    // mutating the getter result must not affect the link data
    const clone = linkData.openGraph;
    clone.title = 'Mutated';
    assert.equal(linkData.openGraph.title, 'OG Title');

    // a default LinkData has an empty Open Graph object
    assert.deepEqual(new LinkData('https://example.com/').openGraph, LinkData.emptyOpenGraphObject);

    // the setter validates like extraFields does
    assert.throws(() => { linkData.openGraph = 'not an object'; }, TypeError);
    assert.throws(() => { new LinkData('https://example.com/', 'text', 'desc', {}, null); }, TypeError);
});

test('templates can render Open Graph fields via renderLink() and generateLink()', async () => {
    await withPage(openGraphPage, async (url) => {
        const linkifier = new Linkifier();
        const pageData = await linkifier.fetchPageData(url);
        const linkData = linkifier.transformPageData(pageData);

        const existingTemplate = new LinkTemplate(
            '[{{{text}}}]({{{url}}}) — {{{openGraph.title}}} ({{{openGraph.site_name}}}, {{{openGraph.image}}}, {{{openGraph.image:width}}}px)'
        );
        linkifier.registerTemplate('open-graph-markdown', existingTemplate);

        const expected = `[Example Article](${url}) — Open Graph Title (Example Site, https://example.com/images/hero.png, 1200px)`;
        assert.equal(linkifier.renderLink(linkData, existingTemplate), expected);
        assert.equal(linkifier.renderLink(linkData, 'open-graph-markdown'), expected);

        // the full link generation process renders the same template
        assert.equal(await linkifier.generateLink(url, 'open-graph-markdown'), expected);

        // the default template output is unchanged by the Open Graph support
        assert.equal(
            await linkifier.generateLink(url),
            `<a href="${url}" title="Example Article">Example Article</a>`
        );
    });
});
