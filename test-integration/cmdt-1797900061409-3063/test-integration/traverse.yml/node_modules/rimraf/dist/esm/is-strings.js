export const isStrings = (p) => {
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
//# sourceMappingURL=is-strings.js.map