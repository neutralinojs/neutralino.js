const BASE64_LOOKUP: Uint8Array = (() => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const table = new Uint8Array(256);
    table.fill(255);
    for (let i = 0; i < chars.length; i++) {
        table[chars.charCodeAt(i)] = i;
    }
    return table;
})();

export function base64ToBytesArray(data: string): ArrayBufferLike {
    const uint8WithBase64 = Uint8Array as unknown as {
        fromBase64?: (input: string) => Uint8Array;
    };
    if (typeof uint8WithBase64.fromBase64 === 'function') {
        return uint8WithBase64.fromBase64(data).buffer;
    }

    // Fallback: table-driven direct-to-Uint8Array decoder (avoids atob latin1 string allocation)
    let len = data.length;
    if (len === 0) {
        return new ArrayBuffer(0);
    }

    let padding = 0;
    if (data.charCodeAt(len - 1) === 61 /* '=' */) padding++;
    if (len > 1 && data.charCodeAt(len - 2) === 61 /* '=' */) padding++;

    const outputLength = (len * 3) / 4 - padding;
    const bytes = new Uint8Array(outputLength);

    let p = 0;
    for (let i = 0; i < len; i += 4) {
        const a = BASE64_LOOKUP[data.charCodeAt(i)];
        const b = BASE64_LOOKUP[data.charCodeAt(i + 1)];
        const c = BASE64_LOOKUP[data.charCodeAt(i + 2)];
        const d = BASE64_LOOKUP[data.charCodeAt(i + 3)];

        const triple = (a << 18) | (b << 12) | ((c & 63) << 6) | (d & 63);

        if (p < outputLength) bytes[p++] = (triple >> 16) & 255;
        if (p < outputLength) bytes[p++] = (triple >> 8) & 255;
        if (p < outputLength) bytes[p++] = triple & 255;
    }

    return bytes.buffer;
}

export function arrayBufferToBase64(data: ArrayBuffer): string {
    const bytes = new Uint8Array(data);
    const bytesWithBase64 = bytes as unknown as {
        toBase64?: () => string;
    };
    if (typeof bytesWithBase64.toBase64 === 'function') {
        return bytesWithBase64.toBase64();
    }

    // Fallback: chunked String.fromCharCode to avoid O(n) string concatenation per byte
    const CHUNK_SIZE = 8192;
    const chunks: string[] = [];
    for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
        chunks.push(
            String.fromCharCode.apply(
                null,
                bytes.subarray(i, i + CHUNK_SIZE) as unknown as number[]
            )
        );
    }

    return window.btoa(chunks.join(''));
}

export function normalizeElements(inputs: any[]): HTMLElement[] {
    const result: HTMLElement[] = [];

    for (const input of inputs) {
        const items = Array.isArray(input) ? input : [input];
        for (const item of items) {
            const el =
                item instanceof HTMLElement
                    ? item
                    : document.getElementById(item);
            if (el) result.push(el);
        }
    }

    return result;
}