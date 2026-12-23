import * as events from '../browser/events';
import { base64ToBytesArray } from '../helpers';

let ws;
const nativeCalls = {};
const offlineMessageQueue = [];
const extensionMessageQueue = {}
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let reconnectAttempts = 0;
let reconnectDisabled = false;

export function init() {
    initAuth();
    reconnectDisabled = false;
    connect();
    registerLibraryEvents();
}

function connect() {
    const connectToken: string = getAuthToken().split('.')[1];
    const hostname: string = (window.NL_GINJECTED || window.NL_CINJECTED) ? 
                            '127.0.0.1' : window.location.hostname;
    ws = new WebSocket(`ws://${hostname}:${window.NL_PORT}?connectToken=${connectToken}`);
    registerSocketEvents(ws);
}

export function sendMessage(method: string, data?: any): Promise<any> {
    return new Promise((resolve: any, reject: any) => {

        if(ws?.readyState != WebSocket.OPEN) {
            sendWhenReady({method, data, resolve, reject});
            return;
        }

        const id: string = uuidv4();
        const accessToken: string = getAuthToken();

        nativeCalls[id] = {resolve, reject};

        ws.send(JSON.stringify({
            id,
            method,
            data,
            accessToken
        }));

    });
}

export function sendWhenReady(message: any) {
    offlineMessageQueue.push(message);
}

export function sendWhenExtReady(extensionId: string, message: any) {
    if(extensionId in extensionMessageQueue) {
        extensionMessageQueue[extensionId].push(message);
    }
    else {
        extensionMessageQueue[extensionId] = [message];
    }
}

function registerLibraryEvents() {
    events.on('ready', async () => {
        await processQueue(offlineMessageQueue);

        if(!window.NL_EXTENABLED) {
            return;
        }

        let stats = await sendMessage('extensions.getStats');
        for(let extension of stats.connected) {
            events.dispatch('extensionReady', extension);
        }
    });

    events.on('extClientConnect', (evt) => {
        events.dispatch('extensionReady', evt.detail);
    });

    if(!window.NL_EXTENABLED) {
        return;
    }

    events.on('extensionReady', async (evt) => {
        if(evt.detail in extensionMessageQueue) {
            await processQueue(extensionMessageQueue[evt.detail]);
            delete extensionMessageQueue[evt.detail];
        }
    });
}

function registerSocketEvents(socket: WebSocket) {
    socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data);

        if(message.id && message.id in nativeCalls) {
            // Native call response
            if(message.data?.error) {
                nativeCalls[message.id].reject(message.data.error);
                if(message.data.error.code == 'NE_RT_INVTOKN') {
                    // Invalid native method token
                    handleNativeMethodTokenError();
                }
            }
            else if(message.data?.success) {
                nativeCalls[message.id]
                    .resolve(message.data.hasOwnProperty('returnValue') ? message.data.returnValue
                        : message.data);
            }
            delete nativeCalls[message.id];
        }
        else if(message.event) {
            // Event from process
            if(message.event == 'openedFile' && message?.data?.action == 'dataBinary') {
                message.data.data = base64ToBytesArray(message.data.data);
            }
            events.dispatch(message.event, message.data);
        }
    });

    socket.addEventListener('open', async () => {
        reconnectAttempts = 0;
        if(reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = undefined;
        }
        events.dispatch('ready');
    });

    socket.addEventListener('close', () => {
        const error = {
            code: 'NE_CL_NSEROFF',
            message: 'Neutralino server is offline. Try restarting the application'
        };
        events.dispatch('serverOffline', error);
        rejectPendingCalls(error);
        if(!reconnectDisabled && socket === ws) {
            scheduleReconnect();
        }
    });

    socket.addEventListener('error', () => {
        // Browsers follow an error event with close; reconnect from the close handler.
    });
}

function scheduleReconnect() {
    if(reconnectTimer || reconnectDisabled) return;
    const delay = Math.min(500 * (2 ** reconnectAttempts), 10000);
    reconnectAttempts++;
    reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        if(!reconnectDisabled && ws?.readyState !== WebSocket.OPEN) {
            connect();
        }
    }, delay);
}

function rejectPendingCalls(error: any) {
    for(const id of Object.keys(nativeCalls)) {
        nativeCalls[id].reject(error);
        delete nativeCalls[id];
    }
}

async function processQueue(messageQueue: any[]) {
    while(messageQueue.length > 0) {
        const message = messageQueue.shift();
        try {
            const response = await sendMessage(message.method, message.data);
            message.resolve(response);
        }
        catch(err: any) {
            message.reject(err);
        }
    }
}

function renderFatalError(code: string, message: string) {
    document.body.replaceChildren();
    const container = document.createElement('div');
    container.innerHTML = `<code>${code}</code>: ${message}`;
    document.body.appendChild(container);
}

function handleNativeMethodTokenError() {
    reconnectDisabled = true;
    if(reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
    }
    ws.close();
    renderFatalError(
        'NE_RT_INVTOKN',
        'Neutralinojs application cannot execute native methods since <code>NL_TOKEN</code> is invalid.'
    );
}

function initAuth() {
    if (window.NL_TOKEN) {
        sessionStorage.setItem('NL_TOKEN', window.NL_TOKEN);
    }
}
function getAuthToken() {
    return window.NL_TOKEN || sessionStorage.getItem('NL_TOKEN') || '';
}

// From: https://stackoverflow.com/questions/105034/how-to-create-a-guid-uuid
function uuidv4(): string {
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
  );
}
