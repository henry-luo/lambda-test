const assert = require('node:assert/strict');
const test = require('node:test');
const { RadiantLayoutTester } = require('./test_radiant_layout');

test('category and aggregate JSON distinguish zero text matches from absent comparisons', async t => {
    const output = t.mock.method(console, 'log', () => {});
    const tester = new RadiantLayoutTester({ json: true });
    tester.getAvailableCategories = async () => ['unscored'];
    tester.prepareCategoryPlanInput = async () => ({});
    tester.buildTestPlan = async () => ({ categories: new Map([['unscored', {
        discoveredCount: 2, baseline: null, tasks: [{}, {}], skipped: 0
    }]]) });
    tester.loadCategoryConfig = async () => null;
    tester.reportSkippedTasks = () => {};
    tester.runTestsInPool = async () => [
        { testName: 'zero', elementComparison: { passRate: 100 },
          spanComparison: { passRate: 0 }, textComparison: { passRate: 0 } },
        { testName: 'absent', elementComparison: { passRate: 100 } }
    ];
    await tester.testAll();
    const reports = output.mock.calls.map(call => call.arguments[0])
        .filter(line => typeof line === 'string' && line.startsWith('{')).map(line => JSON.parse(line));
    assert.equal(reports.length, 2);
    for (const report of reports) {
        assert.equal(report.successful, 1);
        assert.equal(report.failed, 1);
        assert.deepEqual(report.results.map(r => [r.name, r.passed, r.textPassRate, r.spanPassRate]),
            [['zero', false, 0, 0], ['absent', true, 100, 100]]);
    }
    assert.deepEqual(reports[0].results.map(r => r.status), ['failed', 'successful']);
    assert.equal('status' in reports[1].results[0], false);
});

test('a recorded zero floor is a partial pass only in the scored category', () => {
    const tester = new RadiantLayoutTester();
    const result = { testName: 'partial', elementComparison: { passRate: 100 },
        textComparison: { passRate: 0 }, baselineEntry: { isPartial: true, scores: { text: 0 } } };
    const category = tester.jsonResult(result, true);
    assert.equal(category.passed, true);
    assert.equal(category.status, 'partial');
    assert.equal(category.textPassRate, 0);
    assert.equal(tester.jsonResult(result, false).passed, false);
});

for (const baselineOnly of [false, true]) {
    for (const outcome of ['pass', 'mismatch', 'error']) {
        test(`unscored category ${outcome}, baselineOnly=${baselineOnly}`, async () => {
            const tester = new RadiantLayoutTester({ baselineOnly, json: true, emitJson: false });
            tester.loadCategoryConfig = async () => null;
            tester.reportSkippedTasks = () => {};
            tester.runTestsInPool = async () => [outcome === 'error'
                ? { testName: 'sample', error: 'host failed to start' }
                : { testName: 'sample', elementComparison: { passRate: outcome === 'pass' ? 100 : 50 },
                    textComparison: { passRate: 100 } }];
            await tester.testCategory('unscored', { discoveredCount: 1, baseline: null,
                tasks: [{}], skipped: 0 });
            assert.equal(tester._categorySummaries.unscored.failed, outcome === 'pass' ? 0 : 1);
            assert.equal(tester._fullSuiteFailures || 0, outcome === 'pass' ? 0 : 1);
        });
    }
}
