import { JavaScriptScanner, createJavaScriptEngineString } from "./scanner-1cbd08bc.mjs";
// src/engine-raw.ts
/**
* Raw JavaScript regex engine that only supports fully precompiled grammars.
*
* This further simplifies the engine by excluding the regex compilation step.
* For partially precompiled grammars that retain dynamic patterns (such as
* `end`/`while` backreferences), use `createJavaScriptRegexEngine()` instead.
*
* Zero dependencies.
*/
function createJavaScriptRawEngine() {
	const options = {
		cache: /* @__PURE__ */ new Map(),
		regexConstructor: () => {
			throw new Error("JavaScriptRawEngine: only supports fully precompiled patterns. Use `createJavaScriptRegexEngine()` for grammars with dynamic runtime patterns (such as `end`/`while` backreferences).");
		}
	};
	return {
		createScanner(patterns) {
			return new JavaScriptScanner(patterns, options);
		},
		createString: createJavaScriptEngineString
	};
}
export { createJavaScriptRawEngine };
