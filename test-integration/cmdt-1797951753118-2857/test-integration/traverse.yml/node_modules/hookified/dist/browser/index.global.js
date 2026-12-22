var Hookified = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// \0@oxc-project+runtime@0.162.0/helpers/esm/typeof.js
	function _typeof(o) {
		"@babel/helpers - typeof";
		return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
			return typeof o;
		} : function(o) {
			return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
		}, _typeof(o);
	}
	// \0@oxc-project+runtime@0.162.0/helpers/esm/toPrimitive.js
	function toPrimitive(t, e) {
		if ("object" != _typeof(t) || !t) return t;
		var r;
		if ("undefined" != typeof Symbol && void 0 !== (r = t[Symbol.toPrimitive])) {
			var i = r.call(t, e || "default");
			if ("object" != _typeof(i)) return i;
			throw new TypeError("@@toPrimitive must return a primitive value.");
		}
		return ("string" === e ? String : Number)(t);
	}
	// \0@oxc-project+runtime@0.162.0/helpers/esm/toPropertyKey.js
	function toPropertyKey(t) {
		var i = toPrimitive(t, "string");
		return "symbol" == _typeof(i) ? i : i + "";
	}
	// \0@oxc-project+runtime@0.162.0/helpers/esm/defineProperty.js
	function _defineProperty(e, r, t) {
		return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
			value: t,
			enumerable: !0,
			configurable: !0,
			writable: !0
		}) : e[r] = t, e;
	}
	// src/eventified.ts
	const ERROR_EVENT = "error";
	const FORMAT_SPECIFIER = /%(?=[\d.]*[sdifjoOc%])/g;
	const CONTROL_CHARACTER = /[\p{Cc}\p{Zl}\p{Zp}]/gu;
	const CONTROL_ESCAPES = /* @__PURE__ */ new Map([
		["\n", "\\n"],
		["\r", "\\r"],
		["	", "\\t"]
	]);
	function escapeControlCharacter(character) {
		const code = character.charCodeAt(0).toString(16);
		return CONTROL_ESCAPES.get(character) ?? `\\u${code.padStart(4, "0")}`;
	}
	/**
	* Makes text safe as the first argument of a logger. Event data must not
	* change the structure of a log record. The function escapes each percent sign
	* that starts a format specifier. It writes each control character and each
	* line separator as an escape sequence.
	* @param {string} value - The text from the event data
	* @returns {string} The text for the logger
	*/
	function toLogMessage(value) {
		return value.replace(FORMAT_SPECIFIER, "%%").replace(CONTROL_CHARACTER, escapeControlCharacter);
	}
	var Eventified = class {
		constructor(options) {
			_defineProperty(this, "_eventListeners", void 0);
			_defineProperty(this, "_maxListeners", void 0);
			_defineProperty(this, "_eventLogger", void 0);
			_defineProperty(this, "_throwOnEmitError", false);
			_defineProperty(this, "_throwOnEmptyListeners", true);
			this._eventListeners = /* @__PURE__ */ new Map();
			this._maxListeners = 0;
			this._eventLogger = options?.eventLogger;
			if (options?.throwOnEmitError !== void 0) this._throwOnEmitError = options.throwOnEmitError;
			if (options?.throwOnEmptyListeners !== void 0) this._throwOnEmptyListeners = options.throwOnEmptyListeners;
		}
		/**
		* Gets the event logger
		* @returns {Logger}
		*/
		get eventLogger() {
			return this._eventLogger;
		}
		/**
		* Sets the event logger
		* @param {Logger} eventLogger
		*/
		set eventLogger(eventLogger) {
			this._eventLogger = eventLogger;
		}
		/**
		* Gets whether an error should be thrown when emitting 'error' event, even if there are listeners. Listeners are still called first. Default is false.
		* @returns {boolean}
		*/
		get throwOnEmitError() {
			return this._throwOnEmitError;
		}
		/**
		* Sets whether an error should be thrown when emitting 'error' event, even if there are listeners. Listeners are still called first. Default is false.
		* @param {boolean} value
		*/
		set throwOnEmitError(value) {
			this._throwOnEmitError = value;
		}
		/**
		* Gets whether an error should be thrown when emitting 'error' event with no listeners. Default is true.
		* @returns {boolean}
		*/
		get throwOnEmptyListeners() {
			return this._throwOnEmptyListeners;
		}
		/**
		* Sets whether an error should be thrown when emitting 'error' event with no listeners. Default is true.
		* @param {boolean} value
		*/
		set throwOnEmptyListeners(value) {
			this._throwOnEmptyListeners = value;
		}
		/**
		* Adds a handler function for a specific event that will run only once
		* @param {string | symbol} eventName
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		once(eventName, listener) {
			const onceListener = (...arguments_) => {
				this.off(eventName, onceListener);
				listener(...arguments_);
			};
			onceListener._originalListener = listener;
			this.on(eventName, onceListener);
			return this;
		}
		/**
		* Gets the number of listeners for a specific event. If no event is provided, it returns the total number of listeners
		* @param {string} eventName The event name. Not required
		* @returns {number} The number of listeners
		*/
		listenerCount(eventName) {
			if (eventName === void 0) {
				let count = 0;
				for (const entry of this._eventListeners.values()) count += typeof entry === "function" ? 1 : entry.length;
				return count;
			}
			const entry = this._eventListeners.get(eventName);
			if (entry === void 0) return 0;
			return typeof entry === "function" ? 1 : entry.length;
		}
		/**
		* Gets an array of event names
		* @returns {Array<string | symbol>} An array of event names
		*/
		eventNames() {
			return [...this._eventListeners.keys()];
		}
		/**
		* Gets an array of listeners for a specific event. If no event is provided, it returns all listeners
		* @param {string} [event] (Optional) The event name
		* @returns {EventListener[]} An array of listeners
		*/
		rawListeners(event) {
			if (event === void 0) return this.getAllListeners();
			const entry = this._eventListeners.get(event);
			if (entry === void 0) return [];
			return typeof entry === "function" ? [entry] : entry;
		}
		/**
		* Prepends a listener to the beginning of the listeners array for the specified event
		* @param {string | symbol} eventName
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		prependListener(eventName, listener) {
			const existing = this._eventListeners.get(eventName);
			if (existing === void 0) this._eventListeners.set(eventName, listener);
			else if (typeof existing === "function") this._eventListeners.set(eventName, [listener, existing]);
			else existing.unshift(listener);
			return this;
		}
		/**
		* Prepends a one-time listener to the beginning of the listeners array for the specified event
		* @param {string | symbol} eventName
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		prependOnceListener(eventName, listener) {
			const onceListener = (...arguments_) => {
				this.off(eventName, onceListener);
				listener(...arguments_);
			};
			onceListener._originalListener = listener;
			this.prependListener(eventName, onceListener);
			return this;
		}
		/**
		* Gets the maximum number of listeners that can be added for a single event
		* @returns {number} The maximum number of listeners
		*/
		maxListeners() {
			return this._maxListeners;
		}
		/**
		* Adds a listener for a specific event. It is an alias for the on() method
		* @param {string | symbol} event
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		addListener(event, listener) {
			this.on(event, listener);
			return this;
		}
		/**
		* Adds a listener for a specific event
		* @param {string | symbol} event
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		on(event, listener) {
			const existing = this._eventListeners.get(event);
			if (existing === void 0) {
				this._eventListeners.set(event, listener);
				return this;
			}
			if (typeof existing === "function") {
				const arr = [existing, listener];
				this._eventListeners.set(event, arr);
				if (this._maxListeners > 0 && arr.length > this._maxListeners) console.warn(`MaxListenersExceededWarning: Possible event memory leak detected. ${arr.length} ${String(event)} listeners added. Use setMaxListeners() to increase limit.`);
			} else {
				existing.push(listener);
				if (this._maxListeners > 0 && existing.length > this._maxListeners) console.warn(`MaxListenersExceededWarning: Possible event memory leak detected. ${existing.length} ${String(event)} listeners added. Use setMaxListeners() to increase limit.`);
			}
			return this;
		}
		/**
		* Removes a listener for a specific event. It is an alias for the off() method
		* @param {string | symbol} event
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		removeListener(event, listener) {
			this.off(event, listener);
			return this;
		}
		/**
		* Determines whether a stored listener matches the listener provided to off().
		* A match occurs when the references are identical, or when the stored listener
		* is a once-wrapper whose original listener equals the provided reference.
		* @param {EventListener} stored - the listener currently stored
		* @param {EventListener} target - the listener passed to off()
		* @returns {boolean} true if the stored listener should be removed
		*/
		matchesListener(stored, target) {
			if (stored === target) return true;
			const original = stored._originalListener;
			return original !== void 0 && original === target;
		}
		/**
		* Removes a listener for a specific event
		* @param {string | symbol} event
		* @param {EventListener} listener
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		off(event, listener) {
			const entry = this._eventListeners.get(event);
			if (entry === void 0) return this;
			if (typeof entry === "function") {
				if (this.matchesListener(entry, listener)) this._eventListeners.delete(event);
				return this;
			}
			let index = entry.indexOf(listener);
			if (index === -1) index = entry.findIndex((stored) => this.matchesListener(stored, listener));
			if (index !== -1) {
				if (entry.length === 2) this._eventListeners.set(event, entry[1 - index]);
				else if (entry.length === 1) this._eventListeners.delete(event);
				else entry.splice(index, 1);
			}
			return this;
		}
		/**
		* Calls all listeners for a specific event
		* @param {string | symbol} event
		* @param arguments_ The arguments to pass to the listeners
		* @returns {boolean} Returns true if the event had listeners, false otherwise
		*/
		emit(event, ...arguments_) {
			let result = false;
			const entry = this._eventListeners.get(event);
			const argumentLength = arguments_.length;
			if (entry !== void 0) {
				if (typeof entry === "function") {
					if (argumentLength === 1) entry(arguments_[0]);
					else if (argumentLength === 2) entry(arguments_[0], arguments_[1]);
					else entry(...arguments_);
				} else {
					const listeners = entry.slice();
					const len = listeners.length;
					for (let i = 0; i < len; i++) if (argumentLength === 1) listeners[i](arguments_[0]);
					else if (argumentLength === 2) listeners[i](arguments_[0], arguments_[1]);
					else listeners[i](...arguments_);
				}
				result = true;
			}
			if (this._eventLogger) this.sendToEventLogger(event, arguments_);
			if (event === ERROR_EVENT && (this._throwOnEmitError || !result && this._throwOnEmptyListeners)) throw arguments_[0] instanceof Error ? arguments_[0] : /* @__PURE__ */ new Error(`${arguments_[0]}`);
			return result;
		}
		/**
		* Gets all listeners for a specific event. If no event is provided, it returns all listeners
		* @param {string} [event] (Optional) The event name
		* @returns {EventListener[]} An array of listeners
		*/
		listeners(event) {
			const entry = this._eventListeners.get(event);
			if (entry === void 0) return [];
			return typeof entry === "function" ? [entry] : entry;
		}
		/**
		* Removes all listeners for a specific event. If no event is provided, it removes all listeners
		* @param {string} [event] (Optional) The event name
		* @returns {IEventEmitter} returns the instance of the class for chaining
		*/
		removeAllListeners(event) {
			if (event !== void 0) this._eventListeners.delete(event);
			else this._eventListeners.clear();
			return this;
		}
		/**
		* Sets the maximum number of listeners that can be added for a single event
		* @param {number} n The maximum number of listeners
		* @returns {void}
		*/
		setMaxListeners(n) {
			this._maxListeners = Math.max(n, 0);
		}
		/**
		* Gets all listeners
		* @returns {EventListener[]} An array of listeners
		*/
		getAllListeners() {
			const result = [];
			for (const entry of this._eventListeners.values()) if (typeof entry === "function") result.push(entry);
			else for (let i = 0; i < entry.length; i++) result.push(entry[i]);
			return result;
		}
		/**
		* Sends a log message using the configured logger based on the event name
		* @param {string | symbol} eventName - The event name that determines the log level
		* @param {unknown} data - The data to log
		*/
		sendToEventLogger(eventName, data) {
			/* v8 ignore next 3 -- @preserve: guarded by caller */
			if (!this._eventLogger) return;
			let message;
			/* v8 ignore next -- @preserve */
			if (typeof data === "string") message = data;
			else if (Array.isArray(data) && data.length > 0 && data[0] instanceof Error) message = data[0].message;
			else if (data instanceof Error) message = data.message;
			else if (Array.isArray(data) && data.length > 0 && typeof data[0]?.message === "string") message = data[0].message;
			else message = JSON.stringify(data);
			message = toLogMessage(message);
			switch (eventName) {
				case "error":
					this._eventLogger.error?.(message, {
						event: eventName,
						data
					});
					break;
				case "warn":
					this._eventLogger.warn?.(message, {
						event: eventName,
						data
					});
					break;
				case "trace":
					this._eventLogger.trace?.(message, {
						event: eventName,
						data
					});
					break;
				case "debug":
					this._eventLogger.debug?.(message, {
						event: eventName,
						data
					});
					break;
				case "fatal":
					this._eventLogger.fatal?.(message, {
						event: eventName,
						data
					});
					break;
				default: this._eventLogger.info?.(message, {
					event: eventName,
					data
				});
			}
		}
	};
	// src/hook-stats.ts
	const MAX_TRACKED_EVENTS = 1e3;
	const MAX_RANK_RESULTS = 20;
	function createDurationRecord() {
		return {
			count: 0,
			sum: 0,
			min: 0,
			max: 0,
			last: 0
		};
	}
	function createEmptyDurationStats() {
		return {
			count: 0,
			sum: 0,
			min: 0,
			max: 0,
			last: 0,
			mean: 0
		};
	}
	function createHandlerRecord() {
		return {
			calls: 0,
			errors: 0,
			skipped: 0,
			duration: createDurationRecord()
		};
	}
	function createEventRecord() {
		return {
			calls: 0,
			errors: 0,
			skipped: 0,
			blocked: 0,
			duration: createDurationRecord(),
			handlers: /* @__PURE__ */ new WeakMap()
		};
	}
	function createStatsState() {
		return {
			events: /* @__PURE__ */ new Map(),
			overflow: void 0,
			lastDuration: 0,
			registered: 0,
			replaced: 0,
			removed: 0,
			removeMisses: 0
		};
	}
	function roundMs(value) {
		return Math.round(value * 1e3) / 1e3;
	}
	function recordDuration(record, elapsed) {
		if (record.count === 0) {
			record.min = elapsed;
			record.max = elapsed;
		} else {
			if (elapsed < record.min) record.min = elapsed;
			if (elapsed > record.max) record.max = elapsed;
		}
		record.count += 1;
		record.sum += elapsed;
		record.last = elapsed;
	}
	function toDurationStats(record) {
		if (record.count === 0) return createEmptyDurationStats();
		return {
			count: record.count,
			sum: roundMs(record.sum),
			min: roundMs(record.min),
			max: roundMs(record.max),
			last: roundMs(record.last),
			mean: roundMs(record.sum / record.count)
		};
	}
	function getHandlerMetrics(record) {
		if (!record) return {
			calls: 0,
			errors: 0,
			skipped: 0,
			pending: 0,
			duration: createEmptyDurationStats()
		};
		return {
			calls: record.calls,
			errors: record.errors,
			skipped: record.skipped,
			pending: record.calls - record.duration.count,
			duration: toDurationStats(record.duration)
		};
	}
	function compareOptionalId(a, b) {
		if (a === b) return 0;
		if (a === void 0) return -1;
		if (b === void 0) return 1;
		return a < b ? -1 : 1;
	}
	function compareRankTie(a, b) {
		if (a.event !== b.event) return a.event < b.event ? -1 : 1;
		return compareOptionalId(a.id, b.id);
	}
	function recordLateError(eventRecord, handlerRecord) {
		eventRecord.errors += 1;
		if (handlerRecord) handlerRecord.errors += 1;
	}
	var HookStatsRecorder = class {
		constructor() {
			_defineProperty(this, "state", void 0);
			this.state = createStatsState();
		}
		reset() {
			this.state = createStatsState();
		}
		recordRegister(event, entry, replaced) {
			const { state, eventRecord, isOverflow } = this.getOrCreateEvent(event);
			if (replaced) state.replaced += 1;
			else state.registered += 1;
			if (!isOverflow) eventRecord.handlers.set(entry, createHandlerRecord());
		}
		recordRemove(count) {
			this.state.removed += count;
		}
		recordRemoveMiss() {
			this.state.removeMisses += 1;
		}
		recordBlocked(event) {
			const { eventRecord } = this.getOrCreateEvent(event);
			eventRecord.blocked += 1;
		}
		beginDispatch(event) {
			return this.getOrCreateEvent(event);
		}
		startHandler(eventRecord, isOverflow, hook) {
			if (isOverflow) return;
			const handlerRecord = this.getOrCreateHandler(eventRecord, hook);
			handlerRecord.calls += 1;
			return handlerRecord;
		}
		recordHandlerSkip(eventRecord, isOverflow, hook) {
			eventRecord.skipped += 1;
			if (!isOverflow) {
				const handlerRecord = this.getOrCreateHandler(eventRecord, hook);
				handlerRecord.skipped += 1;
			}
		}
		recordHandlerDuration(handlerRecord, elapsed) {
			if (handlerRecord) recordDuration(handlerRecord.duration, elapsed);
		}
		recordHandlerError(eventRecord, handlerRecord, elapsed) {
			eventRecord.errors += 1;
			if (handlerRecord) {
				recordDuration(handlerRecord.duration, elapsed);
				handlerRecord.errors += 1;
			}
		}
		endDispatch(state, eventRecord, elapsed) {
			recordDuration(eventRecord.duration, elapsed);
			state.lastDuration = elapsed;
		}
		getOrCreateEvent(event) {
			const state = this.state;
			const existing = state.events.get(event);
			if (existing) return {
				state,
				eventRecord: existing,
				isOverflow: false
			};
			if (state.events.size < MAX_TRACKED_EVENTS) {
				const eventRecord = createEventRecord();
				state.events.set(event, eventRecord);
				return {
					state,
					eventRecord,
					isOverflow: false
				};
			}
			if (!state.overflow) state.overflow = createEventRecord();
			return {
				state,
				eventRecord: state.overflow,
				isOverflow: true
			};
		}
		getOrCreateHandler(eventRecord, hook) {
			let record = eventRecord.handlers.get(hook);
			if (!record) {
				record = createHandlerRecord();
				eventRecord.handlers.set(hook, record);
			}
			return record;
		}
	};
	/**
	* Collects optional dispatch, duration, error, and registration stats for Hookified.
	*/
	var HookStats = class {
		/**
		* Creates a HookStats collector for a Hookified hooks map.
		* @param {boolean} enabled - True to collect stats right away
		* @param {Map<string, IHook[]>} hooks - The live hooks map from Hookified
		*/
		constructor(enabled, hooks) {
			_defineProperty(this, "_enabled", void 0);
			_defineProperty(this, "_hooks", void 0);
			this._enabled = enabled;
			this._hooks = hooks;
			setRecorder(this, new HookStatsRecorder());
		}
		/**
		* Gets whether hook stats collection is on.
		* @returns {boolean}
		*/
		get enabled() {
			return this._enabled;
		}
		/**
		* Sets whether hook stats collection is on. False keeps current data, and true resumes the same collector.
		* @param {boolean} value
		*/
		set enabled(value) {
			if (this._enabled === value) return;
			this._enabled = value;
		}
		/**
		* Gets total dispatch count across all tracked events and overflow.
		* @returns {number}
		*/
		get calls() {
			return this.sumField("calls");
		}
		/**
		* Gets total error count across all tracked events and overflow.
		* @returns {number}
		*/
		get errors() {
			return this.sumField("errors");
		}
		/**
		* Gets total count of async handlers that hookSync skips.
		* @returns {number}
		*/
		get skipped() {
			return this.sumField("skipped");
		}
		/**
		* Gets total count of dispatches that deprecation rules block.
		* @returns {number}
		*/
		get blocked() {
			return this.sumField("blocked");
		}
		/**
		* Gets count of active dispatches that do not have a duration sample yet.
		* @returns {number}
		*/
		get pending() {
			const { state } = getRecorder(this);
			let pending = 0;
			for (const eventRecord of state.events.values()) pending += eventRecord.calls - eventRecord.duration.count;
			if (state.overflow) pending += state.overflow.calls - state.overflow.duration.count;
			return pending;
		}
		/**
		* Gets aggregated dispatch duration stats across all events and overflow.
		* @returns {HookDurationStats}
		*/
		get duration() {
			const { state } = getRecorder(this);
			let count = 0;
			let sum = 0;
			let min = Number.POSITIVE_INFINITY;
			let max = Number.NEGATIVE_INFINITY;
			const accumulate = (d) => {
				if (d.count === 0) return;
				count += d.count;
				sum += d.sum;
				if (d.min < min) min = d.min;
				if (d.max > max) max = d.max;
			};
			for (const eventRecord of state.events.values()) accumulate(eventRecord.duration);
			if (state.overflow) accumulate(state.overflow.duration);
			if (count === 0) return createEmptyDurationStats();
			return {
				count,
				sum: roundMs(sum),
				min: roundMs(min),
				max: roundMs(max),
				last: roundMs(state.lastDuration),
				mean: roundMs(sum / count)
			};
		}
		/**
		* Gets per-event stats for all tracked events in insertion order.
		* @returns {HookEventStats[]}
		*/
		get events() {
			const { state } = getRecorder(this);
			const result = [];
			for (const [event, eventRecord] of state.events.entries()) {
				const liveHooks = this._hooks.get(event) ?? [];
				const hooks = [];
				for (const hook of liveHooks) {
					const metrics = getHandlerMetrics(eventRecord.handlers.get(hook));
					hooks.push({
						...hook.id !== void 0 ? { id: hook.id } : {},
						...metrics
					});
				}
				result.push({
					event,
					handlers: liveHooks.length,
					calls: eventRecord.calls,
					errors: eventRecord.errors,
					skipped: eventRecord.skipped,
					blocked: eventRecord.blocked,
					pending: eventRecord.calls - eventRecord.duration.count,
					duration: toDurationStats(eventRecord.duration),
					hooks
				});
			}
			return result;
		}
		/**
		* Gets overflow totals for events after the first 1000 distinct event names, or undefined if none exist.
		* @returns {HookStatsTotals | undefined}
		*/
		get overflow() {
			const { overflow } = getRecorder(this).state;
			if (!overflow) return;
			return {
				calls: overflow.calls,
				errors: overflow.errors,
				skipped: overflow.skipped,
				blocked: overflow.blocked,
				pending: overflow.calls - overflow.duration.count,
				duration: toDurationStats(overflow.duration)
			};
		}
		/**
		* Gets hook registration and removal counters.
		* @returns {HookRegistrationStats}
		*/
		get registration() {
			const { state } = getRecorder(this);
			return {
				registered: state.registered,
				replaced: state.replaced,
				removed: state.removed,
				removeMisses: state.removeMisses
			};
		}
		/**
		* Clears all collected stats and keeps the enabled setting unchanged.
		* @returns {void}
		*/
		resetStats() {
			getRecorder(this).reset();
		}
		/**
		* Gets up to 20 live hooks sorted by call count from high to low, then by event and id from A to Z.
		* @returns {HookCallRank[]}
		*/
		topCalls() {
			const rows = this.collectLiveHookRanks();
			rows.sort((a, b) => {
				if (b.calls !== a.calls) return b.calls - a.calls;
				return compareRankTie(a, b);
			});
			return rows.slice(0, MAX_RANK_RESULTS);
		}
		/**
		* Gets up to 20 live hooks sorted by max duration from high to low, then by event and id from A to Z. Excludes hooks with 0 samples.
		* @returns {HookCallRank[]}
		*/
		longestCalls() {
			const rows = this.collectLiveHookRanks().filter((row) => row.duration.count > 0);
			rows.sort((a, b) => {
				if (b.duration.max !== a.duration.max) return b.duration.max - a.duration.max;
				return compareRankTie(a, b);
			});
			return rows.slice(0, MAX_RANK_RESULTS);
		}
		/**
		* Converts stats to a plain JSON object.
		* @returns {HookStatsJSON}
		*/
		toJSON() {
			const overflow = this.overflow;
			return {
				enabled: this._enabled,
				calls: this.calls,
				errors: this.errors,
				skipped: this.skipped,
				blocked: this.blocked,
				pending: this.pending,
				duration: this.duration,
				events: this.events,
				...overflow !== void 0 ? { overflow } : {},
				registration: this.registration
			};
		}
		sumField(field) {
			const { state } = getRecorder(this);
			let total = 0;
			for (const eventRecord of state.events.values()) total += eventRecord[field];
			if (state.overflow) total += state.overflow[field];
			return total;
		}
		collectLiveHookRanks() {
			const { state } = getRecorder(this);
			const rows = [];
			for (const [event, eventRecord] of state.events.entries()) {
				const liveHooks = this._hooks.get(event);
				if (!liveHooks) continue;
				for (const hook of liveHooks) {
					const metrics = getHandlerMetrics(eventRecord.handlers.get(hook));
					rows.push({
						event,
						...hook.id !== void 0 ? { id: hook.id } : {},
						calls: metrics.calls,
						errors: metrics.errors,
						skipped: metrics.skipped,
						duration: metrics.duration
					});
				}
			}
			return rows;
		}
	};
	const recorderKey = Symbol("hookStatsRecorder");
	function setRecorder(stats, recorder) {
		stats[recorderKey] = recorder;
	}
	function getRecorder(stats) {
		return stats[recorderKey];
	}
	/**
	* Recording operations for Hookified. These stay off the public HookStats surface.
	*/
	const statsRecorder = {
		recordRegister(stats, event, entry, replaced) {
			getRecorder(stats).recordRegister(event, entry, replaced);
		},
		recordRemove(stats, count) {
			getRecorder(stats).recordRemove(count);
		},
		recordRemoveMiss(stats) {
			getRecorder(stats).recordRemoveMiss();
		},
		recordBlocked(stats, event) {
			getRecorder(stats).recordBlocked(event);
		},
		beginDispatch(stats, event) {
			return getRecorder(stats).beginDispatch(event);
		},
		startHandler(stats, eventRecord, isOverflow, hook) {
			return getRecorder(stats).startHandler(eventRecord, isOverflow, hook);
		},
		recordHandlerSkip(stats, eventRecord, isOverflow, hook) {
			getRecorder(stats).recordHandlerSkip(eventRecord, isOverflow, hook);
		},
		recordHandlerDuration(stats, handlerRecord, elapsed) {
			getRecorder(stats).recordHandlerDuration(handlerRecord, elapsed);
		},
		recordHandlerError(stats, eventRecord, handlerRecord, elapsed) {
			getRecorder(stats).recordHandlerError(eventRecord, handlerRecord, elapsed);
		},
		endDispatch(stats, state, eventRecord, elapsed) {
			getRecorder(stats).endDispatch(state, eventRecord, elapsed);
		},
		recordLateError(eventRecord, handlerRecord) {
			recordLateError(eventRecord, handlerRecord);
		}
	};
	// src/hooks/hook.ts
	/**
	* Concrete implementation of the IHook interface.
	* Provides a convenient class-based way to create hook entries.
	*/
	var Hook = class {
		/**
		* Creates a new Hook instance
		* @param {string} event - The event name for the hook
		* @param {HookFn} handler - The handler function for the hook
		* @param {string} [id] - Optional unique identifier for the hook
		* @param {string[]} [tags] - Optional tags used to group and look up the hook
		*/
		constructor(event, handler, id, tags) {
			_defineProperty(this, "id", void 0);
			_defineProperty(this, "event", void 0);
			_defineProperty(this, "tags", void 0);
			_defineProperty(this, "handler", void 0);
			this.id = id;
			this.event = event;
			this.tags = tags;
			this.handler = handler;
		}
	};
	// src/hooks/parallel-hook.ts
	/**
	* A ParallelHook fans a single invocation out to many registered hook
	* functions concurrently via Promise.allSettled, then calls a final
	* handler with the aggregated results — including failures — keyed by
	* the hook function reference for direct lookup. Each hook receives only
	* the original arguments; hooks do not see each other's results.
	*
	* Implements IHook for compatibility with Hookified.onHook(); the final
	* handler is called regardless of whether the parallel hook is invoked
	* directly or through Hookified.hook().
	*
	* Generics tighten the per-hook signature when every hook in the set
	* accepts the same `initialArgs` and returns the same result type.
	* Both default to `any` for backwards compatibility.
	*
	* @template TArgs - The shape of `initialArgs` passed to every hook
	* @template TResult - The result type each hook returns
	*/
	var ParallelHook = class {
		/**
		* Creates a new ParallelHook instance
		* @param {string} event - The event name for the hook
		* @param {ParallelHookFinalFn<TArgs, TResult>} finalHandler - Called once with `{ initialArgs, results }` after all parallel hooks settle
		* @param {string} [id] - Optional unique identifier for the hook
		* @param {string[]} [tags] - Optional tags used to group and look up the hook
		*/
		constructor(event, finalHandler, id, tags) {
			_defineProperty(this, "id", void 0);
			_defineProperty(this, "event", void 0);
			_defineProperty(this, "tags", void 0);
			_defineProperty(this, "handler", void 0);
			_defineProperty(this, "hooks", void 0);
			_defineProperty(this, "_finalHandler", void 0);
			this.id = id;
			this.event = event;
			this.tags = tags;
			this.hooks = [];
			this._finalHandler = finalHandler;
			this.handler = async (...arguments_) => {
				const initialArgs = arguments_.length === 1 ? arguments_[0] : arguments_;
				const snapshot = [...this.hooks];
				const settled = await Promise.allSettled(snapshot.map((hook) => Promise.resolve().then(() => hook({ initialArgs }))));
				const results = /* @__PURE__ */ new Map();
				snapshot.forEach((hook, index) => {
					const outcome = settled[index];
					results.set(hook, outcome.status === "fulfilled" ? {
						status: "fulfilled",
						result: outcome.value
					} : {
						status: "rejected",
						reason: outcome.reason
					});
				});
				await this._finalHandler({
					initialArgs,
					results
				});
			};
		}
		/**
		* Adds a hook function to the parallel set
		* @param {ParallelHookFn<TArgs, TResult>} hook - The hook function to add
		*/
		addHook(hook) {
			this.hooks.push(hook);
		}
		/**
		* Removes a specific hook function from the parallel set
		* @param {ParallelHookFn<TArgs, TResult>} hook - The hook function to remove
		* @returns {boolean} true if the hook was found and removed
		*/
		removeHook(hook) {
			const index = this.hooks.indexOf(hook);
			if (index !== -1) {
				this.hooks.splice(index, 1);
				return true;
			}
			return false;
		}
	};
	// src/hooks/waterfall-hook.ts
	/**
	* A WaterfallHook chains multiple hook functions sequentially,
	* where each hook receives a context with the previous result,
	* initial arguments, and accumulated results. After all hooks
	* have executed, the final handler receives the transformed result.
	* Implements IHook for compatibility with Hookified.onHook().
	*/
	var WaterfallHook = class {
		/**
		* Creates a new WaterfallHook instance
		* @param {string} event - The event name for the hook
		* @param {WaterfallHookFn} finalHandler - The final handler function that receives the transformed result
		* @param {string} [id] - Optional unique identifier for the hook
		* @param {string[]} [tags] - Optional tags used to group and look up the hook
		*/
		constructor(event, finalHandler, id, tags) {
			_defineProperty(this, "id", void 0);
			_defineProperty(this, "event", void 0);
			_defineProperty(this, "tags", void 0);
			_defineProperty(this, "handler", void 0);
			_defineProperty(this, "hooks", void 0);
			_defineProperty(this, "_finalHandler", void 0);
			this.id = id;
			this.event = event;
			this.tags = tags;
			this.hooks = [];
			this._finalHandler = finalHandler;
			this.handler = async (...arguments_) => {
				const initialArgs = arguments_.length === 1 ? arguments_[0] : arguments_;
				const results = [];
				const snapshot = [...this.hooks];
				for (const hook of snapshot) {
					const result = await hook({
						initialArgs,
						results: [...results]
					});
					results.push({
						hook,
						result
					});
				}
				await this._finalHandler({
					initialArgs,
					results: [...results]
				});
			};
		}
		/**
		* Adds a hook function to the end of the waterfall chain
		* @param {WaterfallHookFn} hook - The hook function to add
		*/
		addHook(hook) {
			this.hooks.push(hook);
		}
		/**
		* Removes a specific hook function from the waterfall chain
		* @param {WaterfallHookFn} hook - The hook function to remove
		* @returns {boolean} true if the hook was found and removed
		*/
		removeHook(hook) {
			const index = this.hooks.indexOf(hook);
			if (index !== -1) {
				this.hooks.splice(index, 1);
				return true;
			}
			return false;
		}
	};
	// src/index.ts
	var Hookified = class extends Eventified {
		constructor(options) {
			super({
				eventLogger: options?.eventLogger,
				throwOnEmitError: options?.throwOnEmitError,
				throwOnEmptyListeners: options?.throwOnEmptyListeners
			});
			_defineProperty(this, "_hooks", void 0);
			_defineProperty(this, "_hookStats", void 0);
			_defineProperty(this, "_throwOnHookError", false);
			_defineProperty(this, "_enforceBeforeAfter", false);
			_defineProperty(this, "_deprecatedHooks", void 0);
			_defineProperty(this, "_allowDeprecated", true);
			_defineProperty(this, "_useHookClone", true);
			this._hooks = /* @__PURE__ */ new Map();
			this._hookStats = new HookStats(options?.enableStats ?? false, this._hooks);
			this._deprecatedHooks = options?.deprecatedHooks ? new Map(options.deprecatedHooks) : /* @__PURE__ */ new Map();
			if (options?.throwOnHookError !== void 0) this._throwOnHookError = options.throwOnHookError;
			if (options?.enforceBeforeAfter !== void 0) this._enforceBeforeAfter = options.enforceBeforeAfter;
			if (options?.allowDeprecated !== void 0) this._allowDeprecated = options.allowDeprecated;
			if (options?.useHookClone !== void 0) this._useHookClone = options.useHookClone;
		}
		/**
		* Gets all hooks
		* @returns {Map<string, IHook[]>}
		*/
		get hooks() {
			return this._hooks;
		}
		/**
		* Returns the hook stats collector for this instance.
		* @returns {HookStats}
		*/
		getHookStats() {
			return this._hookStats;
		}
		/**
		* Gets whether an error should be thrown when a hook throws an error. Default is false and only emits an error event.
		* @returns {boolean}
		*/
		get throwOnHookError() {
			return this._throwOnHookError;
		}
		/**
		* Sets whether an error should be thrown when a hook throws an error. Default is false and only emits an error event.
		* @param {boolean} value
		*/
		set throwOnHookError(value) {
			this._throwOnHookError = value;
		}
		/**
		* Gets whether to enforce that all hook names start with 'before' or 'after'. Default is false.
		* @returns {boolean}
		* @default false
		*/
		get enforceBeforeAfter() {
			return this._enforceBeforeAfter;
		}
		/**
		* Sets whether to enforce that all hook names start with 'before' or 'after'. Default is false.
		* @param {boolean} value
		*/
		set enforceBeforeAfter(value) {
			this._enforceBeforeAfter = value;
		}
		/**
		* Gets the map of deprecated hook names to deprecation messages.
		* @returns {Map<string, string>}
		*/
		get deprecatedHooks() {
			return this._deprecatedHooks;
		}
		/**
		* Sets the map of deprecated hook names to deprecation messages.
		* @param {Map<string, string>} value
		*/
		set deprecatedHooks(value) {
			this._deprecatedHooks = value;
		}
		/**
		* Gets whether deprecated hooks are allowed to be registered and executed. Default is true.
		* @returns {boolean}
		*/
		get allowDeprecated() {
			return this._allowDeprecated;
		}
		/**
		* Sets whether deprecated hooks are allowed to be registered and executed. Default is true.
		* @param {boolean} value
		*/
		set allowDeprecated(value) {
			this._allowDeprecated = value;
		}
		/**
		* Gets whether hook objects are cloned before storing. Default is true.
		* @returns {boolean}
		*/
		get useHookClone() {
			return this._useHookClone;
		}
		/**
		* Sets whether hook objects are cloned before storing. Default is true.
		* When false, the original IHook reference is stored directly.
		* @param {boolean} value
		*/
		set useHookClone(value) {
			this._useHookClone = value;
		}
		onHook(hookOrEvent, optionsOrHandler) {
			let hook;
			let options;
			if (typeof hookOrEvent === "string") {
				if (typeof optionsOrHandler !== "function") throw new TypeError("When calling onHook(event, handler), the second argument must be a function");
				hook = {
					event: hookOrEvent,
					handler: optionsOrHandler
				};
				options = void 0;
			} else {
				hook = hookOrEvent;
				options = optionsOrHandler;
			}
			this.validateHookName(hook.event);
			if (!this.checkDeprecatedHook(hook.event)) return;
			const tags = hook.tags === void 0 ? void 0 : this.normalizeTags(hook.tags);
			const entry = options?.useHookClone ?? this._useHookClone ? {
				id: hook.id,
				event: hook.event,
				handler: hook.handler
			} : hook;
			if (tags !== void 0) entry.tags = tags;
			entry.id = entry.id ?? crypto.randomUUID();
			let replaced = false;
			const eventHandlers = this._hooks.get(hook.event);
			if (eventHandlers) {
				const existingIndex = eventHandlers.findIndex((h) => h.id === entry.id);
				if (existingIndex !== -1) {
					eventHandlers[existingIndex] = entry;
					replaced = true;
				} else {
					const position = options?.position ?? "Bottom";
					if (position === "Top") eventHandlers.unshift(entry);
					else if (position === "Bottom") eventHandlers.push(entry);
					else {
						const index = Math.max(0, Math.min(position, eventHandlers.length));
						eventHandlers.splice(index, 0, entry);
					}
				}
			} else this._hooks.set(hook.event, [entry]);
			const stats = this._hookStats;
			if (stats.enabled) statsRecorder.recordRegister(stats, hook.event, entry, replaced);
			return entry;
		}
		/**
		* Alias for onHook. This is provided for compatibility with other libraries that use the `addHook` method.
		* @param {string} event - the event name
		* @param {HookFn} handler - the handler function
		* @returns {void}
		*/
		addHook(event, handler) {
			this.onHook({
				event,
				handler
			});
		}
		/**
		* Adds handler functions for specific events
		* @param {Array<IHook>} hooks
		* @param {OnHookOptions} [options] - optional per-call options (e.g., useHookClone override, position)
		* @returns {void}
		*/
		onHooks(hooks, options) {
			for (const hook of hooks) this.onHook(hook, options);
		}
		/**
		* Adds a handler function for a specific event that runs before all other handlers.
		* Equivalent to calling `onHook(hook, { position: "Top" })`.
		* @param {IHook} hook - the hook containing event name and handler
		* @param {PrependHookOptions} [options] - optional per-call options (e.g., useHookClone override)
		* @returns {IHook | undefined} the stored hook, or undefined if blocked by deprecation
		*/
		prependHook(hook, options) {
			return this.onHook(hook, {
				...options,
				position: "Top"
			});
		}
		/**
		* Adds a handler that only executes once for a specific event before all other handlers.
		* Equivalent to calling `onHook` with a self-removing wrapper and `{ position: "Top" }`.
		* @param {IHook} hook - the hook containing event name and handler
		* @param {PrependHookOptions} [options] - optional per-call options (e.g., useHookClone override)
		* @returns {IHook | undefined} the stored hook, or undefined if blocked by deprecation
		*/
		prependOnceHook(hook, options) {
			const wrappedHandler = async (...arguments_) => {
				this.removeHook({
					event: hook.event,
					handler: wrappedHandler
				});
				return hook.handler(...arguments_);
			};
			wrappedHandler._originalHandler = hook.handler;
			return this.onHook({
				id: hook.id,
				event: hook.event,
				handler: wrappedHandler,
				tags: hook.tags
			}, {
				...options,
				position: "Top"
			});
		}
		/**
		* Adds a handler that only executes once for a specific event
		* @param {IHook} hook - the hook containing event name and handler
		*/
		onceHook(hook) {
			this.validateHookName(hook.event);
			if (!this.checkDeprecatedHook(hook.event)) return;
			const wrappedHandler = async (...arguments_) => {
				this.removeHook({
					event: hook.event,
					handler: wrappedHandler
				});
				return hook.handler(...arguments_);
			};
			wrappedHandler._originalHandler = hook.handler;
			this.onHook({
				id: hook.id,
				event: hook.event,
				handler: wrappedHandler,
				tags: hook.tags
			});
		}
		/**
		* Removes a handler function for a specific event
		* @param {IHook} hook - the hook containing event name and handler to remove
		* @returns {IHook | undefined} the removed hook, or undefined if not found
		*/
		removeHook(hook) {
			this.validateHookName(hook.event);
			const eventHandlers = this._hooks.get(hook.event);
			if (eventHandlers) {
				let index = eventHandlers.findIndex((h) => h.handler === hook.handler);
				if (index === -1) index = eventHandlers.findIndex((h) => {
					const original = h.handler._originalHandler;
					return original !== void 0 && original === hook.handler;
				});
				if (index !== -1) {
					eventHandlers.splice(index, 1);
					if (eventHandlers.length === 0) this._hooks.delete(hook.event);
					const stats = this._hookStats;
					if (stats.enabled) statsRecorder.recordRemove(stats, 1);
					return {
						event: hook.event,
						handler: hook.handler
					};
				}
			}
			const stats = this._hookStats;
			if (stats.enabled) statsRecorder.recordRemoveMiss(stats);
		}
		/**
		* Removes multiple hook handlers
		* @param {Array<IHook>} hooks
		* @returns {IHook[]} the hooks that were successfully removed
		*/
		removeHooks(hooks) {
			const removed = [];
			for (const hook of hooks) {
				const result = this.removeHook(hook);
				if (result) removed.push(result);
			}
			return removed;
		}
		/**
		* Calls all handlers for a specific event
		* @param {string} event
		* @param {T[]} arguments_
		* @returns {Promise<void>}
		*/
		async hook(event, ...arguments_) {
			this.validateHookName(event);
			const stats = this._hookStats;
			if (stats.enabled) {
				if (!this.checkDeprecatedHook(event)) {
					statsRecorder.recordBlocked(stats, event);
					return;
				}
				const eventHandlers = this._hooks.get(event);
				if (eventHandlers && eventHandlers.length > 0) {
					const { state, eventRecord, isOverflow } = statsRecorder.beginDispatch(stats, event);
					eventRecord.calls += 1;
					let eventElapsed = 0;
					try {
						for (const hook of [...eventHandlers]) {
							const handlerRecord = statsRecorder.startHandler(stats, eventRecord, isOverflow, hook);
							const start = performance.now();
							try {
								await hook.handler(...arguments_);
							} catch (error) {
								const elapsed = performance.now() - start;
								eventElapsed += elapsed;
								statsRecorder.recordHandlerError(stats, eventRecord, handlerRecord, elapsed);
								const message = `${event}: ${error.message}`;
								this.emit("error", new Error(message));
								if (this._throwOnHookError) throw new Error(message);
								continue;
							}
							const elapsed = performance.now() - start;
							eventElapsed += elapsed;
							statsRecorder.recordHandlerDuration(stats, handlerRecord, elapsed);
						}
					} finally {
						statsRecorder.endDispatch(stats, state, eventRecord, eventElapsed);
					}
				}
				return;
			}
			if (!this.checkDeprecatedHook(event)) return;
			const eventHandlers = this._hooks.get(event);
			if (eventHandlers) for (const hook of [...eventHandlers]) try {
				await hook.handler(...arguments_);
			} catch (error) {
				const message = `${event}: ${error.message}`;
				this.emit("error", new Error(message));
				if (this._throwOnHookError) throw new Error(message);
			}
		}
		/**
		* Calls all synchronous handlers for a specific event.
		* Async handlers (declared with `async` keyword) are silently skipped.
		*
		* A handler that is not declared `async` can return a promise. hookSync does not
		* wait for that promise. If the promise rejects, hookSync emits the `error` event.
		* `throwOnHookError` does not apply to that rejection.
		*
		* Note: The `hook` method is preferred as it executes both sync and async functions.
		* Use `hookSync` only when you specifically need synchronous execution.
		* @param {string} event
		* @param {T[]} arguments_
		* @returns {void}
		*/
		hookSync(event, ...arguments_) {
			this.validateHookName(event);
			const stats = this._hookStats;
			if (stats.enabled) {
				if (!this.checkDeprecatedHook(event)) {
					statsRecorder.recordBlocked(stats, event);
					return;
				}
				const eventHandlers = this._hooks.get(event);
				if (eventHandlers && eventHandlers.length > 0) {
					const { state, eventRecord, isOverflow } = statsRecorder.beginDispatch(stats, event);
					eventRecord.calls += 1;
					let eventElapsed = 0;
					try {
						for (const hook of [...eventHandlers]) {
							if (hook.handler.constructor.name === "AsyncFunction") {
								statsRecorder.recordHandlerSkip(stats, eventRecord, isOverflow, hook);
								continue;
							}
							const handlerRecord = statsRecorder.startHandler(stats, eventRecord, isOverflow, hook);
							const start = performance.now();
							try {
								const result = hook.handler(...arguments_);
								const elapsed = performance.now() - start;
								if (result instanceof Promise) result.catch((error) => {
									statsRecorder.recordLateError(eventRecord, handlerRecord);
									this.emitLateHookError(event, error);
								});
								eventElapsed += elapsed;
								statsRecorder.recordHandlerDuration(stats, handlerRecord, elapsed);
							} catch (error) {
								const elapsed = performance.now() - start;
								eventElapsed += elapsed;
								statsRecorder.recordHandlerError(stats, eventRecord, handlerRecord, elapsed);
								const message = `${event}: ${error.message}`;
								this.emit("error", new Error(message));
								if (this._throwOnHookError) throw new Error(message);
							}
						}
					} finally {
						statsRecorder.endDispatch(stats, state, eventRecord, eventElapsed);
					}
				}
				return;
			}
			if (!this.checkDeprecatedHook(event)) return;
			const eventHandlers = this._hooks.get(event);
			if (eventHandlers) for (const hook of [...eventHandlers]) {
				if (hook.handler.constructor.name === "AsyncFunction") continue;
				try {
					const result = hook.handler(...arguments_);
					if (result instanceof Promise) result.catch((error) => {
						this.emitLateHookError(event, error);
					});
				} catch (error) {
					const message = `${event}: ${error.message}`;
					this.emit("error", new Error(message));
					if (this._throwOnHookError) throw new Error(message);
				}
			}
		}
		/**
		* Prepends the word `before` to your hook. Example is event is `test`, the before hook is `before:test`.
		* @param {string} event - The event name
		* @param {T[]} arguments_ - The arguments to pass to the hook
		*/
		async beforeHook(event, ...arguments_) {
			await this.hook(`before:${event}`, ...arguments_);
		}
		/**
		* Prepends the word `after` to your hook. Example is event is `test`, the after hook is `after:test`.
		* @param {string} event - The event name
		* @param {T[]} arguments_ - The arguments to pass to the hook
		*/
		async afterHook(event, ...arguments_) {
			await this.hook(`after:${event}`, ...arguments_);
		}
		/**
		* Calls all handlers for a specific event. This is an alias for `hook` and is provided for
		* compatibility with other libraries that use the `callHook` method.
		* @param {string} event
		* @param {T[]} arguments_
		* @returns {Promise<void>}
		*/
		async callHook(event, ...arguments_) {
			await this.hook(event, ...arguments_);
		}
		/**
		* Gets all hooks for a specific event
		* @param {string} event
		* @returns {IHook[]}
		*/
		getHooks(event) {
			this.validateHookName(event);
			return this._hooks.get(event);
		}
		/**
		* Gets a specific hook by id, searching across all events
		* @param {string} id - the hook id
		* @returns {IHook | undefined} the hook if found, or undefined
		*/
		getHook(id) {
			for (const eventHandlers of this._hooks.values()) {
				const found = eventHandlers.find((h) => h.id === id);
				if (found) return found;
			}
		}
		/**
		* Gets all hooks that have a specific tag, or any of an array of tags, searching across all events
		* @param {string | string[]} tag - the tag or array of tags to match
		* @returns {IHook[]} the matching hooks in storage order (events in insertion order, then handlers in execution order), each at most once, or an empty array if none match
		*/
		getHooksByTag(tag) {
			const query = new Set(Array.isArray(tag) ? tag : [tag]);
			const matches = [];
			for (const eventHandlers of this._hooks.values()) for (const entry of eventHandlers) if (Array.isArray(entry.tags) && entry.tags.some((entryTag) => query.has(entryTag))) matches.push(entry);
			return matches;
		}
		/**
		* Gets a map of every tag to the hooks that have that tag, searching across all events
		* @returns {Map<string, IHook[]>} a new map of tag to hooks; hooks without tags are not included
		*/
		getTaggedHooks() {
			const tagged = /* @__PURE__ */ new Map();
			for (const eventHandlers of this._hooks.values()) for (const entry of eventHandlers) {
				if (!Array.isArray(entry.tags)) continue;
				for (const entryTag of new Set(entry.tags)) {
					const hooks = tagged.get(entryTag);
					if (hooks) hooks.push(entry);
					else tagged.set(entryTag, [entry]);
				}
			}
			return tagged;
		}
		/**
		* Removes one or more hooks by id, searching across all events
		* @param {string | string[]} id - the hook id or array of hook ids to remove
		* @returns {IHook | IHook[] | undefined} the removed hook(s), or undefined/empty array if not found
		*/
		removeHookById(id) {
			if (Array.isArray(id)) {
				const removed = [];
				for (const singleId of id) {
					const result = this.removeHookById(singleId);
					if (result && !Array.isArray(result)) removed.push(result);
				}
				return removed;
			}
			for (const [event, eventHandlers] of this._hooks.entries()) {
				const index = eventHandlers.findIndex((h) => h.id === id);
				if (index !== -1) {
					const [removed] = eventHandlers.splice(index, 1);
					if (eventHandlers.length === 0) this._hooks.delete(event);
					const stats = this._hookStats;
					if (stats.enabled) statsRecorder.recordRemove(stats, 1);
					return removed;
				}
			}
			const stats = this._hookStats;
			if (stats.enabled) statsRecorder.recordRemoveMiss(stats);
		}
		/**
		* Removes all hooks
		* @returns {void}
		*/
		clearHooks() {
			const stats = this._hookStats;
			if (stats.enabled) {
				let count = 0;
				for (const eventHandlers of this._hooks.values()) count += eventHandlers.length;
				statsRecorder.recordRemove(stats, count);
			}
			this._hooks.clear();
		}
		/**
		* Removes all hooks for a specific event and returns the removed hooks.
		* @param {string} event - The event name to remove hooks for.
		* @returns {IHook[]} the hooks that were removed
		*/
		removeEventHooks(event) {
			this.validateHookName(event);
			const eventHandlers = this._hooks.get(event);
			if (eventHandlers) {
				const removed = [...eventHandlers];
				this._hooks.delete(event);
				const stats = this._hookStats;
				if (stats.enabled) statsRecorder.recordRemove(stats, removed.length);
				return removed;
			}
			return [];
		}
		/**
		* Emits the `error` event for a promise that a hookSync handler returned.
		* hookSync returned before the rejection, so no caller can receive a throw.
		* @param {string} event - The hook event name
		* @param {unknown} error - The rejection reason
		* @returns {void}
		*/
		emitLateHookError(event, error) {
			try {
				const detail = error instanceof Error ? error.message : String(error);
				this.emit("error", /* @__PURE__ */ new Error(`${event}: ${detail}`));
			} catch {}
		}
		/**
		* Validates hook event name if enforceBeforeAfter is enabled
		* @param {string} event - The event name to validate
		* @throws {Error} If enforceBeforeAfter is true and event doesn't start with 'before' or 'after'
		*/
		validateHookName(event) {
			if (this._enforceBeforeAfter) {
				const eventValue = event.trim().toLocaleLowerCase();
				if (!eventValue.startsWith("before") && !eventValue.startsWith("after")) throw new Error(`Hook event "${event}" must start with "before" or "after" when enforceBeforeAfter is enabled`);
			}
		}
		/**
		* Checks if a hook is deprecated and emits a warning if it is
		* @param {string} event - The event name to check
		* @returns {boolean} - Returns true if the hook should proceed, false if it should be blocked
		*/
		checkDeprecatedHook(event) {
			if (this._deprecatedHooks.has(event)) {
				const message = this._deprecatedHooks.get(event);
				const warningMessage = `Hook "${event}" is deprecated${message ? `: ${message}` : ""}`;
				this.emit("warn", {
					hook: event,
					message: warningMessage
				});
				return this._allowDeprecated;
			}
			return true;
		}
		/**
		* Validates hook tags and returns a de-duplicated copy, preserving order
		* @param {unknown} tags - The tags to normalize
		* @returns {string[]} a new array of unique tags
		* @throws {TypeError} If tags is not an array of non-empty strings
		*/
		normalizeTags(tags) {
			if (!Array.isArray(tags)) throw new TypeError("Hook tags must be an array of non-empty strings");
			const normalized = [];
			const seen = /* @__PURE__ */ new Set();
			for (const tag of tags) {
				if (typeof tag !== "string" || tag.length === 0) throw new TypeError("Hook tags must be an array of non-empty strings");
				if (!seen.has(tag)) {
					seen.add(tag);
					normalized.push(tag);
				}
			}
			return normalized;
		}
	};
	exports.Eventified = Eventified;
	exports.Hook = Hook;
	exports.HookStats = HookStats;
	exports.Hookified = Hookified;
	exports.ParallelHook = ParallelHook;
	exports.WaterfallHook = WaterfallHook;
	return exports;
})({});

//# sourceMappingURL=index.global.js.map