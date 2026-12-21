"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pathArg = pathArg;
const path_1 = require("path");
const util_1 = require("util");
const url_1 = require("url");
const dotPattern = /(?:^|\\|\/)\.\.?(?:$|\\|\/)/;
const BufferToString = (b) => Buffer.prototype.toString.call(b, 'utf8');
function pathArg(path, opt = {}) {
    if (ArrayBuffer.isView(path)) {
        path = BufferToString(path);
    }
    else if (path instanceof URL && path.protocol === 'file:') {
        path = (0, url_1.fileURLToPath)(path);
    }
    if (typeof path !== 'string') {
        const type = typeof path;
        const ctor = path && type === 'object' && path.constructor;
        const received = path instanceof URL
            ? `"${path.protocol}" URL object`
            : ctor && ctor.name
                ? `an instance of ${ctor.name}`
                : type === 'object'
                    ? (0, util_1.inspect)(path)
                    : `type ${type} ${path}`;
        const msg = 'The "path" argument must be of type string, Buffer, or "file:" URL. ' +
            `Received ${received}`;
        throw Object.assign(new TypeError(msg), {
            path,
            code: 'ERR_INVALID_ARG_TYPE',
        });
    }
    if (dotPattern.test(path)) {
        path = (0, path_1.normalize)(path);
    }
    if (path === '.')
        path = process.cwd();
    if (/\0/.test(path)) {
        // simulate same failure that node raises
        const msg = 'path must be a string without null bytes';
        throw Object.assign(new TypeError(msg), {
            path,
            code: 'ERR_INVALID_ARG_VALUE',
        });
    }
    if (path === '') {
        throw Object.assign(new Error("'ENOENT: no such file or directory, lstat ''"), {
            errno: -2,
            code: 'ENOENT',
            syscall: 'lstat',
            path: '',
        });
    }
    const rpath = (0, path_1.resolve)(path);
    const { root } = (0, path_1.parse)(rpath);
    if (rpath === root && opt.preserveRoot !== false) {
        const msg = 'refusing to remove root directory without preserveRoot:false';
        throw Object.assign(new Error(msg), {
            path,
            code: 'ERR_PRESERVE_ROOT',
        });
    }
    if (process.platform === 'win32') {
        const badWinChars = /[*|"<>?:]/;
        if (badWinChars.test(rpath.substring(root.length))) {
            throw Object.assign(new Error('Illegal characters in path.'), {
                path,
                code: 'EINVAL',
            });
        }
    }
    return path;
}
//# sourceMappingURL=path-arg.js.map