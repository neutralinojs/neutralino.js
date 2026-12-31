const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const ts = require('typescript');

function loadApp(execCommand, sendMessage) {
    const source = readFileSync('src/api/app.ts', 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    const requireStub = (name) => {
        if (name === './os') return { execCommand };
        if (name === '../ws/websocket') return { sendMessage };
        throw new Error('Unexpected import: ' + name);
    };
    new Function('require', 'exports', 'window', outputText)(
        requireStub, exports, { NL_ARGS: ['neutralino', '--path=app'] },
    );
    return exports;
}

test('restart rejects when launching the replacement process fails', async () => {
    const failure = { code: 'NE_RT_NATPRME' };
    let exited = false;
    const app = loadApp(
        async () => { throw failure; },
        async () => { exited = true; },
    );
    await assert.rejects(app.restartProcess(), (error) => error === failure);
    assert.equal(exited, false);
});

test('restart launches with arguments before exiting', async () => {
    const calls = [];
    const app = loadApp(
        async (...args) => { calls.push(['exec', ...args]); },
        async (...args) => { calls.push(['send', ...args]); },
    );
    await app.restartProcess({ args: '--example' });
    assert.deepEqual(calls, [
        ['exec', ' neutralino --path=app --example', { background: true }],
        ['send', 'app.exit', { code: undefined }],
    ]);
});
