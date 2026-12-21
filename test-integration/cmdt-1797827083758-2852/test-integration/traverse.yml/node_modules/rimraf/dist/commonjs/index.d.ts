import type { RimrafAsyncOptions, RimrafSyncOptions } from './opt-arg.js';
import type { PathLike } from './path-arg.js';
export type { PathLike } from './path-arg.js';
export type { RimrafAsyncOptions, RimrafOptions, RimrafSyncOptions, } from './opt-arg.js';
export { assertRimrafOptions, isRimrafOptions } from './opt-arg.js';
export declare const nativeSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const native: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
    sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
};
export declare const manualSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const manual: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
    sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
};
export declare const windowsSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const windows: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
    sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
};
export declare const posixSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const posix: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
    sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
};
export declare const moveRemoveSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const moveRemove: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
    sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
};
export declare const rimrafSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
export declare const rimraf: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
    rimraf: (path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>;
    sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    rimrafSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    manual: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
        sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    };
    manualSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    native: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
        sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    };
    nativeSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    posix: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
        sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    };
    posixSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    windows: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
        sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    };
    windowsSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    moveRemove: ((path: string | string[], opt?: RimrafAsyncOptions) => Promise<boolean>) & {
        sync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
    };
    moveRemoveSync: (path: PathLike | PathLike[], opt?: RimrafSyncOptions) => boolean;
};
//# sourceMappingURL=index.d.ts.map