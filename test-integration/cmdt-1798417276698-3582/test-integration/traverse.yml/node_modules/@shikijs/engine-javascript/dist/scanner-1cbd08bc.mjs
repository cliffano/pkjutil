// src/prefilter.ts
function isAsciiString(str) {
	for (let i = 0, len = str.length; i < len; i++) if (str.charCodeAt(i) > 127) return false;
	return str.length > 0;
}
const MASK_DIGIT = [
	0,
	67043328,
	0,
	0
];
const MASK_UPPER = [
	0,
	0,
	0x7fffffe,
	0
];
const MASK_LOWER = [
	0,
	0,
	0,
	0x7fffffe
];
const MASK_AHEX = [
	0,
	67043328,
	126,
	126
];
function addCharToMask(code, masks) {
	if (code < 64) {
		if (code < 32) masks[0] |= 1 << code;
		else masks[1] |= 1 << code - 32;
	} else if (code < 128) {
		if (code < 96) masks[2] |= 1 << code - 64;
		else masks[3] |= 1 << code - 96;
	}
}
function popcount32(x) {
	x = x - (x >>> 1 & 0x55555555);
	x = (x & 858993459) + (x >>> 2 & 858993459);
	return (x + (x >>> 4) & 0xf0f0f0f) * 16843009 >>> 24;
}
function maskBitCount(m) {
	return popcount32(m[0]) + popcount32(m[1]) + popcount32(m[2]) + popcount32(m[3]);
}
function orMasks(a, b) {
	return [
		a[0] | b[0],
		a[1] | b[1],
		a[2] | b[2],
		a[3] | b[3]
	];
}
function clauseScore(c) {
	let minLen = c[0].length;
	for (let i = 1; i < c.length; i++) if (c[i].length < minLen) minLen = c[i].length;
	return (10 - c.length) * 100 + minLen * 20;
}
function bestClause(cnf) {
	if (cnf.length === 0) return null;
	let best = cnf[0];
	let bestScore = clauseScore(best);
	for (let i = 1; i < cnf.length; i++) {
		const sc = clauseScore(cnf[i]);
		if (sc > bestScore) {
			best = cnf[i];
			bestScore = sc;
		}
	}
	return best;
}
function mergeCNF(a, b) {
	if (a.length === 0) return b;
	if (b.length === 0) return a;
	const out = a.slice();
	for (let bi = 0; bi < b.length; bi++) {
		const cb = b[bi];
		if (cb.length === 1) {
			const lit = cb[0];
			let subsumed = false;
			for (let i = 0; i < out.length; i++) if (out[i].length === 1) {
				if (out[i][0].includes(lit)) {
					subsumed = true;
					break;
				}
				if (lit.includes(out[i][0])) {
					out[i] = cb;
					subsumed = true;
					break;
				}
			}
			if (subsumed) continue;
		}
		out.push(cb);
	}
	return out;
}
const prefilterCache = /* @__PURE__ */ new WeakMap();
/**
* Sound static analysis of a JS RegExp source to extract necessary substring/character conditions.
* Never produces false negatives: if a pattern can match a string at `>= startPosition`, all
* extracted conditions are guaranteed to hold.
*/
function getPatternPrefilter(regexp) {
	let cached = prefilterCache.get(regexp);
	if (cached) return cached;
	cached = analyzePattern(regexp.source, regexp.ignoreCase);
	prefilterCache.set(regexp, cached);
	return cached;
}
function pickBestAny(a, b) {
	if (!a) return b;
	if (!b) return a;
	return b.bits < a.bits ? b : a;
}
function analyzePattern(src, ignoreCase) {
	let pos = 0;
	const len = src.length;
	let hasNonLiteral = false;
	let exactBuf = "";
	let bail = false;
	function skipClass() {
		pos++;
		const negated = src[pos] === "^";
		let chars = negated ? null : [];
		const mask = negated ? null : [
			0,
			0,
			0,
			0
		];
		let validMask = !negated;
		let depth = 1;
		function readClassAtom() {
			const c = src[pos];
			if (c === "\\") {
				pos++;
				const esc = src[pos++];
				if (esc === void 0) return -2;
				if (esc === "n") return 10;
				if (esc === "r") return 13;
				if (esc === "t") return 9;
				if (esc === "f") return 12;
				if (esc === "v") return 11;
				if (esc === "b") return 8;
				if (esc === "d") return -1;
				if ("DsSwWpPxuc0123456789q".includes(esc)) return -2;
				const cc = esc.charCodeAt(0);
				return cc < 128 ? cc : -2;
			}
			pos++;
			const cc = c.charCodeAt(0);
			return cc < 128 ? cc : -2;
		}
		while (pos < len && depth > 0) {
			const c = src[pos];
			if (c === "[") {
				depth++;
				validMask = false;
				chars = null;
				pos++;
				continue;
			}
			if (c === "]") {
				depth--;
				pos++;
				continue;
			}
			if (c === "-" && src[pos + 1] === "-" || c === "&" && src[pos + 1] === "&") {
				validMask = false;
				chars = null;
				pos += 2;
				continue;
			}
			if (!validMask) {
				if (c === "\\") {
					pos += 2;
					continue;
				}
				pos++;
				continue;
			}
			const atom = readClassAtom();
			if (atom === -1) {
				mask[1] |= MASK_DIGIT[1];
				chars = null;
				continue;
			}
			if (atom === -2) {
				validMask = false;
				chars = null;
				continue;
			}
			if (src[pos] === "-" && src[pos + 1] !== "-" && src[pos + 1] !== "]" && src[pos + 1] !== "[" && src[pos + 1] !== void 0) {
				pos++;
				const hi = readClassAtom();
				if (hi >= atom && hi < 128) {
					for (let cc = atom; cc <= hi; cc++) addCharToMask(cc, mask);
					if (chars !== null && hi - atom <= 8) {
						for (let cc = atom; cc <= hi; cc++) chars.push(String.fromCharCode(cc));
						if (chars.length > 8) chars = null;
					} else chars = null;
					continue;
				}
				validMask = false;
				chars = null;
				continue;
			}
			addCharToMask(atom, mask);
			if (chars !== null) {
				chars.push(String.fromCharCode(atom));
				if (chars.length > 8) chars = null;
			}
		}
		let uniqChars = null;
		if (chars && chars.length > 0) {
			const uniq = [];
			for (let i = 0; i < chars.length; i++) if (!uniq.includes(chars[i])) uniq.push(chars[i]);
			if (uniq.length <= 6) uniqChars = uniq;
		}
		let anyClass = null;
		if (validMask && mask) {
			if (ignoreCase) {
				const upperBits = mask[2] & 0x7fffffe;
				mask[2] &= ~upperBits;
				mask[3] |= upperBits;
			}
			const bits = maskBitCount(mask);
			if (bits > 0 && bits <= 36) anyClass = {
				mask,
				bits,
				asciiOnly: ignoreCase
			};
		}
		return {
			chars: uniqChars,
			anyClass
		};
	}
	function anyClassFromResult(r) {
		if (r.anyClass) return r.anyClass;
		for (let i = 0; i < r.cnf.length; i++) {
			const cl = r.cnf[i];
			if (cl.length === 1) {
				const ch = cl[0].charCodeAt(0);
				if (ch < 128) {
					const m = [
						0,
						0,
						0,
						0
					];
					addCharToMask(ignoreCase && ch >= 65 && ch <= 90 ? ch + 32 : ch, m);
					return {
						mask: m,
						bits: 1,
						asciiOnly: ignoreCase
					};
				}
			}
		}
		return null;
	}
	function parseAlt(topLevel) {
		const branches = [parseSeq(topLevel)];
		while (pos < len && src[pos] === "|") {
			hasNonLiteral = true;
			pos++;
			branches.push(parseSeq(false));
		}
		if (bail) return {
			cnf: [],
			prefix: "",
			zeroWidth: false,
			anyClass: null
		};
		if (branches.length === 1) return branches[0];
		let allZeroWidth = true;
		for (let bi = 0; bi < branches.length; bi++) if (!branches[bi].zeroWidth) {
			allZeroWidth = false;
			break;
		}
		let combinedAny = null;
		const firstAny = anyClassFromResult(branches[0]);
		if (firstAny) {
			let accMask = firstAny.mask;
			let asciiOnly = firstAny.asciiOnly;
			let allHaveAny = true;
			for (let bi = 1; bi < branches.length; bi++) {
				const bAny = anyClassFromResult(branches[bi]);
				if (!bAny) {
					allHaveAny = false;
					break;
				}
				accMask = orMasks(accMask, bAny.mask);
				if (bAny.asciiOnly) asciiOnly = true;
			}
			if (allHaveAny) {
				const bits = maskBitCount(accMask);
				if (bits > 0 && bits <= 36) combinedAny = {
					mask: accMask,
					bits,
					asciiOnly
				};
			}
		}
		const common = [];
		const b0 = branches[0].cnf;
		for (let i = 0; i < b0.length; i++) {
			const c0 = b0[i];
			if (c0.length === 1) {
				const lit = c0[0];
				let inAll = true;
				for (let bi = 1; bi < branches.length; bi++) {
					const bCnf = branches[bi].cnf;
					let found = false;
					for (let j = 0; j < bCnf.length; j++) if (bCnf[j].length === 1 && bCnf[j][0].includes(lit)) {
						found = true;
						break;
					}
					if (!found) {
						inAll = false;
						break;
					}
				}
				if (inAll) common.push(c0);
			}
		}
		if (common.length > 0) return {
			cnf: common,
			prefix: "",
			zeroWidth: allZeroWidth,
			anyClass: combinedAny
		};
		const combined = [];
		for (let bi = 0; bi < branches.length; bi++) {
			const bc = bestClause(branches[bi].cnf);
			if (!bc) return {
				cnf: [],
				prefix: "",
				zeroWidth: allZeroWidth,
				anyClass: combinedAny
			};
			for (let li = 0; li < bc.length; li++) {
				if (!combined.includes(bc[li])) combined.push(bc[li]);
				if (combined.length > 6) return {
					cnf: [],
					prefix: "",
					zeroWidth: allZeroWidth,
					anyClass: combinedAny
				};
			}
		}
		return {
			cnf: combined.length > 0 ? [combined] : [],
			prefix: "",
			zeroWidth: allZeroWidth,
			anyClass: combinedAny
		};
	}
	function parseSeq(topLevel) {
		let cnf = [];
		let litBuf = "";
		let prefix = "";
		let prefixDone = false;
		let allZeroWidth = true;
		let bestAny = null;
		function flushLit() {
			if (litBuf.length > 0) {
				cnf = mergeCNF(cnf, [[litBuf]]);
				litBuf = "";
			}
		}
		while (pos < len && src[pos] !== "|" && src[pos] !== ")") {
			const ch = src[pos];
			let atomLit = null;
			let atomCNF = [];
			let atomPrefix = "";
			let atomZeroWidth = false;
			let atomAny = null;
			if (ch === "(") {
				hasNonLiteral = true;
				pos++;
				if (src[pos] === "?") {
					pos++;
					if (src[pos] === ":") {
						pos++;
						const sub = parseAlt(false);
						atomCNF = sub.cnf;
						atomPrefix = sub.prefix;
						atomZeroWidth = sub.zeroWidth;
						atomAny = sub.anyClass;
					} else if (src[pos] === "=") {
						pos++;
						const sub = parseAlt(false);
						atomCNF = sub.cnf;
						atomAny = sub.anyClass;
						atomZeroWidth = true;
					} else if (src[pos] === "!") {
						pos++;
						parseAlt(false);
						atomZeroWidth = true;
					} else if (src[pos] === "<" && (src[pos + 1] === "=" || src[pos + 1] === "!")) {
						pos += 2;
						parseAlt(false);
						atomZeroWidth = true;
					} else if (src[pos] === "<") {
						const close = src.indexOf(">", pos + 1);
						pos = close >= 0 ? close + 1 : len;
						const sub = parseAlt(false);
						atomCNF = sub.cnf;
						atomPrefix = sub.prefix;
						atomZeroWidth = sub.zeroWidth;
						atomAny = sub.anyClass;
					} else {
						const colon = src.indexOf(":", pos);
						if (colon >= 0) {
							pos = colon + 1;
							parseAlt(false);
						} else {
							bail = true;
							return {
								cnf: [],
								prefix: "",
								zeroWidth: false,
								anyClass: null
							};
						}
					}
				} else {
					const sub = parseAlt(false);
					atomCNF = sub.cnf;
					atomPrefix = sub.prefix;
					atomZeroWidth = sub.zeroWidth;
					atomAny = sub.anyClass;
				}
				if (src[pos] === ")") pos++;
			} else if (ch === "[") {
				hasNonLiteral = true;
				const cls = skipClass();
				if (cls.chars) atomCNF = [cls.chars];
				atomAny = cls.anyClass;
			} else if (ch === "\\") {
				pos++;
				const esc = src[pos++];
				if (esc === void 0) break;
				if (esc === "b" || esc === "B") {
					hasNonLiteral = true;
					atomZeroWidth = true;
				} else if (esc === "d") {
					hasNonLiteral = true;
					atomAny = {
						mask: MASK_DIGIT,
						bits: 10,
						asciiOnly: false
					};
				} else if ("DsSwW0123456789k".includes(esc)) {
					hasNonLiteral = true;
					if (esc >= "1" && esc <= "9") while (pos < len && src[pos] >= "0" && src[pos] <= "9") pos++;
					else if (esc === "0") while (pos < len && src[pos] >= "0" && src[pos] <= "7") pos++;
					else if (esc === "k" && src[pos] === "<") {
						const close = src.indexOf(">", pos);
						pos = close >= 0 ? close + 1 : len;
					}
				} else if (esc === "p" || esc === "P") {
					hasNonLiteral = true;
					if (src[pos] === "{") {
						const close = src.indexOf("}", pos);
						if (esc === "p" && close > pos) {
							const prop = src.slice(pos + 1, close);
							if (prop === "Nd" || prop === "Decimal_Number" || prop === "N") atomAny = {
								mask: MASK_DIGIT,
								bits: 10,
								asciiOnly: true
							};
							else if (prop === "Upper" || prop === "Uppercase" || prop === "Lu") atomAny = !ignoreCase ? {
								mask: MASK_UPPER,
								bits: 26,
								asciiOnly: true
							} : null;
							else if (prop === "Lower" || prop === "Lowercase" || prop === "Ll") atomAny = !ignoreCase ? {
								mask: MASK_LOWER,
								bits: 26,
								asciiOnly: true
							} : null;
							else if (prop === "AHex" || prop === "ASCII_Hex_Digit") atomAny = {
								mask: MASK_AHEX,
								bits: 22,
								asciiOnly: true
							};
						}
						pos = close >= 0 ? close + 1 : len;
					}
				} else if (esc === "x") {
					const cp = Number.parseInt(src.slice(pos, pos + 2), 16);
					pos += 2;
					if (!Number.isNaN(cp)) atomLit = String.fromCharCode(cp);
				} else if (esc === "u") {
					if (src[pos] === "{") {
						const close = src.indexOf("}", pos);
						const cp = Number.parseInt(src.slice(pos + 1, close), 16);
						pos = close + 1;
						if (!Number.isNaN(cp)) atomLit = String.fromCodePoint(cp);
					} else {
						const cp = Number.parseInt(src.slice(pos, pos + 4), 16);
						pos += 4;
						if (!Number.isNaN(cp)) atomLit = String.fromCharCode(cp);
					}
				} else if (esc === "n") atomLit = "\n";
				else if (esc === "r") atomLit = "\r";
				else if (esc === "t") atomLit = "	";
				else if (esc === "f") atomLit = "\f";
				else if (esc === "v") atomLit = "\v";
				else if (esc === "c") {
					hasNonLiteral = true;
					pos++;
				} else atomLit = esc;
			} else if (ch === "^" || ch === "$") {
				hasNonLiteral = true;
				atomZeroWidth = true;
				pos++;
			} else if (ch === ".") {
				hasNonLiteral = true;
				pos++;
			} else if (ch === "*" || ch === "+" || ch === "?") {
				hasNonLiteral = true;
				pos++;
				continue;
			} else {
				pos++;
				atomLit = ch;
			}
			let optional = false;
			let repeated = false;
			if (pos < len) {
				const q = src[pos];
				if (q === "?" || q === "*") {
					hasNonLiteral = true;
					optional = true;
					repeated = true;
					pos++;
					if (src[pos] === "?") pos++;
				} else if (q === "+") {
					hasNonLiteral = true;
					repeated = true;
					pos++;
					if (src[pos] === "?") pos++;
				} else if (q === "{") {
					const close = src.indexOf("}", pos);
					if (close > pos) {
						const m = /^(\d+)(?:,\d*)?$/.exec(src.slice(pos + 1, close));
						if (m) {
							hasNonLiteral = true;
							repeated = true;
							if (Number.parseInt(m[1], 10) === 0) optional = true;
							pos = close + 1;
							if (src[pos] === "?") pos++;
						}
					}
				}
			}
			if (bail) return {
				cnf: [],
				prefix: "",
				zeroWidth: false,
				anyClass: null
			};
			if (optional) {
				flushLit();
				if (!atomZeroWidth) {
					allZeroWidth = false;
					prefixDone = true;
				}
			} else if (atomLit !== null) {
				allZeroWidth = false;
				litBuf += atomLit;
				if (topLevel && !hasNonLiteral) exactBuf += atomLit;
				if (!prefixDone) {
					prefix += atomLit;
					if (repeated) prefixDone = true;
				}
			} else {
				flushLit();
				if (atomCNF.length > 0) cnf = mergeCNF(cnf, atomCNF);
				if (atomAny) bestAny = pickBestAny(bestAny, atomAny);
				if (!atomZeroWidth) {
					allZeroWidth = false;
					if (!prefixDone) {
						if (atomPrefix.length > 0) {
							prefix += atomPrefix;
							prefixDone = true;
						} else prefixDone = true;
					}
				}
			}
		}
		flushLit();
		return {
			cnf,
			prefix,
			zeroWidth: allZeroWidth,
			anyClass: bestAny
		};
	}
	const parsed = parseAlt(true);
	let cnf = bail ? [] : parsed.cnf;
	if (ignoreCase) {
		const cleanCNF = [];
		for (let i = 0; i < cnf.length; i++) {
			const clause = cnf[i];
			if (clause.every(isAsciiString)) cleanCNF.push(clause.map((s) => s.toLowerCase()));
		}
		cnf = cleanCNF;
	}
	const exactLiteral = !bail && !hasNonLiteral && exactBuf.length > 0 && (!ignoreCase || isAsciiString(exactBuf)) ? ignoreCase ? exactBuf.toLowerCase() : exactBuf : null;
	const startLiteral = !bail && parsed.prefix.length > 0 && (!ignoreCase || isAsciiString(parsed.prefix)) ? ignoreCase ? parsed.prefix.toLowerCase() : parsed.prefix : null;
	const reqMasks = [
		0,
		0,
		0,
		0
	];
	let anyMasks = [
		0,
		0,
		0,
		0
	];
	let hasAnyMask = false;
	let anyMaskAsciiOnly = false;
	cnf.sort((a, b) => clauseScore(b) - clauseScore(a));
	for (let i = 0; i < cnf.length; i++) {
		const clause = cnf[i];
		if (clause.length === 1) {
			const s = clause[0];
			for (let j = 0; j < s.length; j++) {
				const cc = s.charCodeAt(j);
				if (cc < 128) addCharToMask(cc, reqMasks);
			}
		} else if (!hasAnyMask && clause.every((s) => s.length === 1 && s.charCodeAt(0) < 128)) {
			hasAnyMask = true;
			for (let j = 0; j < clause.length; j++) addCharToMask(clause[j].charCodeAt(0), anyMasks);
		}
	}
	if (!bail && !hasAnyMask && parsed.anyClass) {
		hasAnyMask = true;
		anyMasks = parsed.anyClass.mask;
		anyMaskAsciiOnly = parsed.anyClass.asciiOnly;
	}
	return {
		exactLiteral,
		startLiteral,
		ignoreCase,
		cnf,
		reqMask0: reqMasks[0],
		reqMask1: reqMasks[1],
		reqMask2: reqMasks[2],
		reqMask3: reqMasks[3],
		anyMask0: anyMasks[0],
		anyMask1: anyMasks[1],
		anyMask2: anyMasks[2],
		anyMask3: anyMasks[3],
		hasAnyMask,
		anyMaskAsciiOnly
	};
}
// src/string.ts
let lastStringId = 0;
function createJavaScriptEngineString(content) {
	return {
		content,
		id: ++lastStringId
	};
}
function computeStringMask(strObj) {
	const str = strObj.content;
	let m0 = 0;
	let m1 = 0;
	let m2 = 0;
	let m3 = 0;
	let isAscii = true;
	for (let i = 0, l = str.length; i < l; i++) {
		const c = str.charCodeAt(i);
		if (c < 64) {
			if (c < 32) m0 |= 1 << c;
			else m1 |= 1 << c - 32;
		} else if (c < 128) {
			if (c < 96) m2 |= 1 << c - 64;
			else m3 |= 1 << c - 96;
		} else isAscii = false;
	}
	const upperBits = m2 & 0x7fffffe;
	strObj._m0 = m0;
	strObj._m1 = m1;
	strObj._m2 = m2;
	strObj._m3 = m3;
	strObj._lm2 = m2 & ~upperBits;
	strObj._lm3 = m3 | upperBits;
	strObj._isAscii = isAscii;
	strObj._maskComputed = true;
}
// src/scanner.ts
const MAX = 0xffffffff;
function isSearchCacheable(regexp) {
	return !regexp.sticky && !regexp.rawOptions?.strategy;
}
function isPureLazyWrapper(regexp) {
	if (regexp.constructor === RegExp) return false;
	const opts = regexp.rawOptions;
	if (!opts) return false;
	return !opts.strategy && (!opts.hiddenCaptures || opts.hiddenCaptures.length === 0) && (!opts.transfers || opts.transfers.length === 0);
}
function toResult(index, indices) {
	const len = indices.length;
	if (len === 1) {
		const ind0 = indices[0];
		if (ind0 != null) return {
			index,
			captureIndices: [{
				start: ind0[0],
				end: ind0[1],
				length: ind0[1] - ind0[0]
			}]
		};
	}
	const captureIndices = [];
	for (let i = 0; i < len; i++) {
		const indice = indices[i];
		if (indice == null) captureIndices[i] = {
			start: MAX,
			end: MAX,
			length: 0
		};
		else captureIndices[i] = {
			start: indice[0],
			end: indice[1],
			length: indice[1] - indice[0]
		};
	}
	return {
		index,
		captureIndices
	};
}
const sharedLastSearches = /* @__PURE__ */ new WeakMap();
const unwrappedRegexps = /* @__PURE__ */ new WeakMap();
var JavaScriptScanner = class {
	patterns;
	options;
	regexps;
	/**
	* Deduplicated active pattern slots for fast scanning.
	* Identical patterns later in the list can never beat an earlier identical pattern.
	*/
	activeIndices;
	activeRegexps;
	activeUnwrap;
	activeCaches;
	activePrefilters;
	usePrefilter;
	/**
	* Per-line live-pattern list: after a full scan of `strId`, tracks only the patterns
	* that had a match (or are non-cacheable) so subsequent calls on the same line skip dead patterns.
	*/
	liveList;
	liveStrId = 0;
	liveFrom = 0;
	liveCount = 0;
	hasLiveList = false;
	constructor(patterns, options = {}) {
		this.patterns = patterns;
		this.options = options;
		const { forgiving = false, cache, regexConstructor } = options;
		if (!regexConstructor) throw new Error("Option `regexConstructor` is not provided");
		let hasStringPattern = false;
		this.regexps = patterns.map((p) => {
			if (typeof p !== "string") return p;
			hasStringPattern = true;
			const cached = cache?.get(p);
			if (cached) {
				if (cached instanceof RegExp) return cached;
				if (forgiving) return null;
				throw cached;
			}
			try {
				const regex = regexConstructor(p);
				cache?.set(p, regex);
				return regex;
			} catch (e) {
				cache?.set(p, e);
				if (forgiving) return null;
				throw e;
			}
		});
		this.usePrefilter = hasStringPattern || this.regexps.length > 3;
		const seen = /* @__PURE__ */ new Set();
		const activeIndices = [];
		const activeRegexps = [];
		const activeUnwrap = [];
		const activeCaches = [];
		const activePrefilters = [];
		for (let i = 0; i < this.regexps.length; i++) {
			const regexp = this.regexps[i];
			if (!regexp || seen.has(regexp)) continue;
			seen.add(regexp);
			activeIndices.push(i);
			activeRegexps.push(regexp);
			activeUnwrap.push(this.usePrefilter && isPureLazyWrapper(regexp));
			if (isSearchCacheable(regexp)) {
				if (this.usePrefilter) {
					let last = sharedLastSearches.get(regexp);
					if (!last) {
						last = {
							strId: 0,
							searchedFrom: 0,
							matchIndex: -1,
							indices: null
						};
						sharedLastSearches.set(regexp, last);
					}
					activeCaches.push(last);
					activePrefilters.push(getPatternPrefilter(regexp));
				} else {
					activeCaches.push({
						strId: 0,
						searchedFrom: 0,
						matchIndex: -1,
						indices: null
					});
					activePrefilters.push(null);
				}
			} else {
				activeCaches.push(null);
				activePrefilters.push(null);
			}
		}
		this.activeIndices = activeIndices;
		this.activeRegexps = activeRegexps;
		this.activeUnwrap = activeUnwrap;
		this.activeCaches = activeCaches;
		this.activePrefilters = activePrefilters;
		this.liveList = this.usePrefilter && activeRegexps.length > 8 ? new Int32Array(activeRegexps.length) : null;
	}
	findNextMatchSync(string, startPosition, _options) {
		const isStringObj = typeof string !== "string";
		const str = isStringObj ? string.content : string;
		const strObj = isStringObj ? string : null;
		const strId = strObj?.id || 0;
		const canPrefilter = this.usePrefilter && strId !== 0;
		let m0 = -1;
		let m1 = -1;
		let m2 = -1;
		let m3 = -1;
		let lm2 = -1;
		let lm3 = -1;
		let isAscii = false;
		if (canPrefilter && strObj) {
			if (!strObj._maskComputed) computeStringMask(strObj);
			m0 = strObj._m0;
			m1 = strObj._m1;
			m2 = strObj._m2;
			m3 = strObj._m3;
			lm2 = strObj._lm2;
			lm3 = strObj._lm3;
			isAscii = strObj._isAscii;
		}
		const activeIndices = this.activeIndices;
		const activeRegexps = this.activeRegexps;
		const activeCaches = this.activeCaches;
		const activePrefilters = this.activePrefilters;
		const count = activeRegexps.length;
		const useLive = canPrefilter && this.hasLiveList && this.liveStrId === strId && this.liveFrom <= startPosition;
		const iterLen = useLive ? this.liveCount : count;
		const liveList = this.liveList;
		const buildLive = canPrefilter && !useLive && liveList !== null;
		let newLiveCount = 0;
		let bestIndex = -1;
		let bestMatchIndex = 0;
		let bestIndices = null;
		let bestExactLen = 0;
		for (let iter = 0; iter < iterLen; iter++) {
			const k = useLive ? liveList[iter] : iter;
			const meta = canPrefilter ? activePrefilters[k] : null;
			if (meta && (!meta.ignoreCase || isAscii)) {
				const pm2 = meta.ignoreCase ? lm2 : m2;
				const pm3 = meta.ignoreCase ? lm3 : m3;
				if ((meta.reqMask0 & m0) !== meta.reqMask0 || (meta.reqMask1 & m1) !== meta.reqMask1 || (meta.reqMask2 & pm2) !== meta.reqMask2 || (meta.reqMask3 & pm3) !== meta.reqMask3) continue;
				if (meta.hasAnyMask && (!meta.anyMaskAsciiOnly || isAscii) && (meta.anyMask0 & m0) === 0 && (meta.anyMask1 & m1) === 0 && (meta.anyMask2 & pm2) === 0 && (meta.anyMask3 & pm3) === 0) continue;
				if (meta.exactLiteral !== null) {
					const idx = (meta.ignoreCase ? strObj._lower ??= str.toLowerCase() : str).indexOf(meta.exactLiteral, startPosition);
					if (idx === -1) continue;
					if (buildLive) liveList[newLiveCount++] = k;
					if (idx === startPosition) return {
						index: activeIndices[k],
						captureIndices: [{
							start: idx,
							end: idx + meta.exactLiteral.length,
							length: meta.exactLiteral.length
						}]
					};
					if (bestIndex === -1 || idx < bestMatchIndex) {
						bestIndex = activeIndices[k];
						bestMatchIndex = idx;
						bestIndices = null;
						bestExactLen = meta.exactLiteral.length;
					}
					continue;
				}
			}
			try {
				const last = strId ? activeCaches[k] : null;
				let matchIndex;
				let indices;
				if (last && last.strId === strId && last.searchedFrom <= startPosition && (last.matchIndex === -1 || last.matchIndex >= startPosition)) {
					matchIndex = last.matchIndex;
					indices = last.indices;
				} else {
					let searchStart = startPosition;
					let possible = true;
					if (meta && (!meta.ignoreCase || isAscii)) {
						const target = meta.ignoreCase ? strObj ? strObj._lower ??= str.toLowerCase() : str.toLowerCase() : str;
						if (meta.startLiteral !== null) {
							const lp = target.indexOf(meta.startLiteral, startPosition);
							if (lp === -1) possible = false;
							else {
								if (bestIndex !== -1 && lp >= bestMatchIndex) {
									if (buildLive) liveList[newLiveCount++] = k;
									continue;
								}
								searchStart = lp;
							}
						}
						if (possible && meta.cnf.length > 0) {
							const cnf = meta.cnf;
							for (let ci = 0; ci < cnf.length; ci++) {
								const clause = cnf[ci];
								if (clause.length === 1) {
									if (!target.includes(clause[0], searchStart)) {
										possible = false;
										break;
									}
								} else {
									let any = false;
									for (let li = 0; li < clause.length; li++) if (target.includes(clause[li], searchStart)) {
										any = true;
										break;
									}
									if (!any) {
										possible = false;
										break;
									}
								}
							}
						}
					}
					if (!possible) {
						matchIndex = -1;
						indices = null;
					} else {
						let regexp = activeRegexps[k];
						if (this.activeUnwrap[k]) {
							let native = unwrappedRegexps.get(regexp);
							if (!native) {
								native = new RegExp(regexp.source, regexp.flags);
								unwrappedRegexps.set(regexp, native);
							}
							activeRegexps[k] = native;
							this.activeUnwrap[k] = false;
							regexp = native;
						}
						regexp.lastIndex = searchStart;
						const match = regexp.exec(str);
						matchIndex = match ? match.index : -1;
						indices = match ? match.indices : null;
					}
					if (last) {
						last.strId = strId;
						last.searchedFrom = startPosition;
						last.matchIndex = matchIndex;
						last.indices = indices;
					}
				}
				if (matchIndex === -1) {
					if (buildLive && !last) liveList[newLiveCount++] = k;
					continue;
				}
				if (buildLive) liveList[newLiveCount++] = k;
				if (matchIndex === startPosition) return toResult(activeIndices[k], indices);
				if (bestIndex === -1 || matchIndex < bestMatchIndex) {
					bestIndex = activeIndices[k];
					bestMatchIndex = matchIndex;
					bestIndices = indices;
					bestExactLen = 0;
				}
			} catch (e) {
				if (this.options.forgiving) continue;
				throw e;
			}
		}
		if (buildLive) {
			this.liveStrId = strId;
			this.liveFrom = startPosition;
			this.liveCount = newLiveCount;
			this.hasLiveList = true;
		}
		if (bestIndex === -1) return null;
		if (bestIndices === null) return {
			index: bestIndex,
			captureIndices: [{
				start: bestMatchIndex,
				end: bestMatchIndex + bestExactLen,
				length: bestExactLen
			}]
		};
		return toResult(bestIndex, bestIndices);
	}
};
export { JavaScriptScanner, createJavaScriptEngineString };
