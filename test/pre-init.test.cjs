const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const bundle = readFileSync(path.join(__dirname, '../dist/neutralino.js'), 'utf8');

function loadClient() {
    const warnings = [];
    let socket;
    class MockSocket extends EventTarget {
        static OPEN = 1;
        readyState = 0;

        constructor() {
            super();
            socket = this;
        }

        send(data) {
            const { id, method } = JSON.parse(data);
            const response = { id, data: { success: true, returnValue: method } };
            this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(response) }));
        }
    }

    const context = {
        WebSocket: MockSocket,
        CustomEvent: Event,
        console: { warn: message => warnings.push(message) },
        crypto: webcrypto,
        sessionStorage: { setItem() {} },
        window: Object.assign(new EventTarget(), {
            NL_ARGS: [], NL_PORT: 1234, NL_TOKEN: 'test.token',
            location: { hostname: 'localhost' },
        }),
    };
    runInNewContext(bundle, context);
    return {
        client: context.Neutralino,
        warnings,
        openSocket() {
            socket.readyState = MockSocket.OPEN;
            socket.dispatchEvent(new Event('open'));
        },
    };
}

test('warns once before init and delivers the queued calls after initialization', async () => {
    const { client, warnings, openSocket } = loadClient();
    const first = client.app.getConfig();
    const second = client.app.getConfig();
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Neutralino\.init\(\)/);

    client.init();
    openSocket();
    assert.deepEqual(await Promise.all([first, second]), ['app.getConfig', 'app.getConfig']);
    assert.equal(warnings.length, 1);
});

test('queues calls silently once init has started the connection', async () => {
    const { client, warnings, openSocket } = loadClient();
    client.init();
    const result = client.app.getConfig();
    openSocket();
    assert.equal(await result, 'app.getConfig');
    assert.deepEqual(warnings, []);
});
