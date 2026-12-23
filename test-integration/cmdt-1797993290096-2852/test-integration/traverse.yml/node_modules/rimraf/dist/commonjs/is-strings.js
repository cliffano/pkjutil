"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isStrings = void 0;
const isStrings = (p) => {
    if (typeof p === 'string')
        return true;
    if (!Array.isArray(p))
        return false;
    for (const s of p) {
        if (typeof s !== 'string') {
            return false;
        }
    }
    return true;
};
exports.isStrings = isStrings;
//# sourceMappingURL=is-strings.js.map