import * as websocket from '../ws/websocket';
import type { ExtensionStats } from '../types/api/extensions';

export async function dispatch(extensionId: string, event: string, data?: any): Promise<void> {
    const stats = await getStats();

    if(!stats.loaded.includes(extensionId)) {
        throw {
            code: 'NE_EX_EXTNOTL',
            message: `${extensionId} is not loaded`
        };
    }

    if(stats.connected.includes(extensionId)) {
        return websocket.sendMessage('extensions.dispatch', {extensionId, event, data});
    }

    // loaded but not connected yet.
    return new Promise((resolve: any, reject: any) => {
        websocket.sendWhenExtReady(extensionId, {
            method: 'extensions.dispatch',
            data: {extensionId, event, data}, resolve, reject
        });
    });
};

export function broadcast(event: string, data?: any): Promise<void> {
    return websocket.sendMessage('extensions.broadcast', {event, data});
};

export function getStats(): Promise<ExtensionStats> {
    return websocket.sendMessage('extensions.getStats');
};
