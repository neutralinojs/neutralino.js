import * as filesystem from './filesystem';
import { Error } from '../types/api/protocol';
import { Manifest } from '../types/api/updater';

let manifest: Manifest = null;

export function checkForUpdates(url: string): Promise<Manifest> {
    function isValidManifest(manifest: Manifest): manifest is Manifest {
        if(manifest.applicationId && manifest.applicationId == window.NL_APPID
            && manifest.version && manifest.resourcesURL) {
            return true;
        }
        return false;
    }

    return new Promise(async (resolve: (m: Manifest) => void, reject: (e: Error) => void) => {
        if(!url) {
            return reject({
                code: 'NE_RT_NATRTER',
                message: 'Missing require parameter: url'
            });
        }
        try {
            const response = await fetch(url);
            manifest = JSON.parse(await response.text());

            if(isValidManifest(manifest)) {
                resolve(manifest);
            }
            else {
                reject({
                    code: 'NE_UP_CUPDMER',
                    message: 'Invalid update manifest or mismatching applicationId'
                });
            }
        }
        catch(err) {
            reject({
                code: 'NE_UP_CUPDERR',
                message: 'Unable to fetch update manifest'
            });
        }

    });
};

export function install(): Promise<void> {
    return new Promise(async (resolve: any, reject: any) => {
        if(!manifest) {
            return reject({
                code: 'NE_UP_UPDNOUF',
                message: 'No update manifest loaded. Make sure that updater.checkForUpdates() is called before install().'
            });
        }

        try {
            const response = await fetch(manifest.resourcesURL);
            // A partial response is successful HTTP, but cannot replace the full bundle.
            if(!response.ok || response.status === 206) {
                throw new globalThis.Error('Failed to download the complete resource bundle');
            }
            const resourcesBuffer = await response.arrayBuffer();
            if(!resourcesBuffer.byteLength) {
                throw new globalThis.Error('Empty resource bundle');
            }
            await filesystem.writeBinaryFile(window.NL_PATH + "/resources.neu", resourcesBuffer);

            resolve({
                success: true,
                message: 'Update installed. Restart the process to see updates'
            });
        }
        catch(err) {
            reject({
                code: 'NE_UP_UPDINER',
                message: 'Update installation error'
            });
        }
    });
};
