const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {extractLayoutFromFile, closeSharedBrowser} = require('./extract_browser_references');

// Run from the Lambda checkout. Exercise the same preload as a capture.
(async () => {
    const outputDir = path.resolve('temp/reference-named-access');
    await fs.mkdir(outputDir, {recursive: true});
    const file = path.join(outputDir, 'named-access.html');
    await fs.writeFile(file, `<!doctype html>
        <div id="early"></div>
        <script>test(() => { early.style.width = '10px'; });</script>
        <div id="test"></div>
        <form name="promise_test"></form>
        <div id="late"></div>
        <div id="harness"></div>
        <script>
            test.style.width = '20px';
            promise_test.style.width = '30px';
            test.id = 'renamed';
            test(() => { late.style.width = '40px'; });
            window.test = callback => callback('50px');
            renamed.id = 'test';
            test(width => { harness.style.width = width; });
        </script>`);
    try {
        const result = await extractLayoutFromFile(file, true, null, null, {outputDir});
        const body = result.layout_tree.children.find(child => child.tag === 'body');
        const widths = body.children.filter(child => child.tag === 'div' || child.tag === 'form')
            .map(child => child.layout.width);
        assert.deepEqual(widths, [10, 20, 30, 40, 50]);
    } finally {
        await closeSharedBrowser();
    }
})().catch(error => {console.error(error); process.exitCode = 1;});
