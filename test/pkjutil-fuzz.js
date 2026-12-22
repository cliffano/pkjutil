"use strict";
import fs from "fs";
import _ from "lodash";
import fc from "fast-check";
import referee from "@sinonjs/referee";
import semver from "semver";
import sinon from "sinon";
import PkjUtil from "../lib/pkjutil.js";
const assert = referee.assert;

// keys that would reach the object prototype when used as a property name
const UNSAFE_KEYS = ["__proto__", "constructor", "prototype"];

// npm style package names, used where JavaScript's ordering of integer-like
// object keys would otherwise get in the way of checking the key order
const nameArb = fc.stringMatching(
  /^(@[a-z0-9-]{1,8}\/)?[a-z][a-z0-9._-]{0,12}$/,
);

// field names with the characters that need square brackets or escaping in
// a field path, along with the keys that would reach the object prototype
const keyArb = fc.oneof(
  fc.string({
    unit: fc.constantFrom("a", "b", "0", ".", "[", "]", '"', "'", "\\", " "),
    maxLength: 6,
  }),
  fc.constantFrom(...UNSAFE_KEYS),
);

const scalarArb = fc.oneof(
  fc.string(),
  fc.integer(),
  fc.boolean(),
  fc.constant(null),
);

// JSON objects nested a few levels deep, keyed by keyArb
const { jsonObject: jsonObjectArb } = fc.letrec(function (tie) {
  return {
    jsonObject: fc.dictionary(
      keyArb,
      fc.oneof(
        { depthSize: "small" },
        scalarArb,
        fc.array(scalarArb, { maxLength: 3 }),
        tie("jsonObject"),
      ),
      { maxKeys: 5 },
    ),
  };
});

const semverArb = fc
  .tuple(
    fc.nat({ max: 1000 }),
    fc.nat({ max: 1000 }),
    fc.nat({ max: 1000 }),
    fc.option(
      fc.stringMatching(/^[0-9A-Za-z-]{1,6}(\.[0-9A-Za-z-]{1,6}){0,2}$/),
      {
        nil: undefined,
      },
    ),
  )
  .map(function ([major, minor, patch, pre]) {
    return formatVersion(major, minor, patch, pre);
  });

/**
 * Format a version from its parts.
 *
 * @param {Number} major - major number
 * @param {Number} minor - minor number
 * @param {Number} patch - patch number
 * @param {String} [pre] - pre-release identifier
 * @return {String} the version
 */
function formatVersion(major, minor, patch, pre) {
  return [major, minor, patch].join(".") + (pre ? "-" + pre : "");
}

/**
 * Run a PkjUtil operation against fake files, without touching the
 * filesystem. Files that are not in the map don't exist.
 *
 * @param {Object} files - file contents keyed by file path
 * @param {Function} operation - function taking a standard cb(err, result)
 *   callback, which runs the operation
 * @return {Promise} resolves with err, result, thrown (an exception thrown
 *   by the operation), and written (file contents written, keyed by path)
 */
function run(files, operation) {
  const sandbox = sinon.createSandbox();
  const written = {};
  sandbox.stub(fs, "readFile").callsFake(function (file, ...args) {
    const cb = args[args.length - 1];
    if (Object.hasOwn(files, file)) {
      cb(null, files[file]);
    } else {
      const err = new Error("ENOENT: no such file or directory");
      err.code = "ENOENT";
      cb(err);
    }
  });
  sandbox.stub(fs, "writeFile").callsFake(function (file, data, cb) {
    written[file] = data;
    cb(null);
  });
  sandbox.stub(fs, "existsSync").returns(false);
  return new Promise(function (resolve) {
    try {
      operation(function (err, result) {
        resolve({ err: err, result: result, written: written });
      });
    } catch (thrown) {
      resolve({ thrown: thrown, written: written });
    }
  }).finally(function () {
    sandbox.restore();
  });
}

/**
 * Run an operation against package.json with the specified content.
 *
 * @param {Object|String} pkg - package.json content, a string is used as is
 * @param {Function} operation - function taking a PkjUtil and a standard
 *   cb(err, result) callback, which runs the operation
 * @return {Promise} resolves with err, result, thrown, written, and pkg, the
 *   written package.json parsed
 */
function runPackage(pkg, operation) {
  const content = typeof pkg === "string" ? pkg : JSON.stringify(pkg);
  return run({ "package.json": content }, function (cb) {
    operation(new PkjUtil("package.json"), cb);
  }).then(function (outcome) {
    if (outcome.written["package.json"] !== undefined) {
      outcome.pkg = JSON.parse(outcome.written["package.json"]);
    }
    return outcome;
  });
}

/**
 * Snapshot the own property names of the built-in prototypes, so that a
 * test can check that an operation didn't add any.
 *
 * @return {String} the property names
 */
function prototypes() {
  return JSON.stringify(
    [Object.prototype, Array.prototype, Function.prototype].map(
      function (proto) {
        return Object.getOwnPropertyNames(proto).sort();
      },
    ),
  );
}

describe("pkjutil - setField", function () {
  it("should set the field or pass an error without polluting prototypes when path and value are any string", async function () {
    const before = prototypes();
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.string(),
          fc.constantFrom(
            "__proto__.polluted",
            "constructor.prototype.polluted",
            'a["__proto__"].polluted',
            "a[0].prototype",
          ),
        ),
        fc.string(),
        fc.boolean(),
        async function (path, value, string) {
          const outcome = await runPackage(
            { name: "a" },
            function (pkjUtil, cb) {
              pkjUtil.setField(path, value, { string: string }, cb);
            },
          );
          assert.isUndefined(outcome.thrown);
          if (outcome.err) {
            assert.isUndefined(outcome.pkg);
          } else {
            assert.equals(outcome.result.length, 1);
            assert.equals(outcome.pkg.name === "a" || path === "name", true);
          }
          assert.equals(prototypes(), before);
        },
      ),
    );
  });
});

describe("pkjutil - applyTemplate", function () {
  it("should merge the template or pass an error without polluting prototypes when template is any JSON object", async function () {
    const before = prototypes();
    await fc.assert(
      fc.asyncProperty(
        jsonObjectArb,
        jsonObjectArb,
        async function (pkg, template) {
          const outcome = await run(
            {
              "package.json": JSON.stringify(pkg),
              "template.json": JSON.stringify(template),
            },
            function (cb) {
              new PkjUtil("package.json").applyTemplate(
                "template.json",
                {},
                cb,
              );
            },
          );
          assert.isUndefined(outcome.thrown);
          if (!outcome.err) {
            assert.isArray(outcome.result);
          }
          assert.equals(prototypes(), before);
        },
      ),
    );
  });
});

describe("pkjutil - validate", function () {
  it("should list problems or pass an error when package.json is any JSON or text", async function () {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(fc.json(), fc.string(), jsonObjectArb.map(JSON.stringify)),
        async function (content) {
          const outcome = await runPackage(content, function (pkjUtil, cb) {
            pkjUtil.validate(cb);
          });
          assert.isUndefined(outcome.thrown);
          if (!outcome.err) {
            outcome.result.forEach(function (problem) {
              assert.isString(problem);
            });
          }
        },
      ),
    );
  });
});

describe("pkjutil - sortDependencies", function () {
  it("should keep every dependency, sort them by name, and change nothing when sorted again", async function () {
    await fc.assert(
      fc.asyncProperty(
        fc.dictionary(nameArb, fc.string(), { maxKeys: 8 }),
        async function (dependencies) {
          const sorted = await runPackage(
            { dependencies: dependencies },
            function (pkjUtil, cb) {
              pkjUtil.sortDependencies("dependencies", cb);
            },
          );
          assert.isUndefined(sorted.thrown);
          assert.isNull(sorted.err);
          assert.equals(sorted.pkg.dependencies, dependencies);
          assert.equals(
            Object.keys(sorted.pkg.dependencies),
            Object.keys(dependencies).sort(),
          );
          const again = await runPackage(
            sorted.written["package.json"],
            function (pkjUtil, cb) {
              pkjUtil.sortDependencies("dependencies", cb);
            },
          );
          assert.equals(
            again.written["package.json"],
            sorted.written["package.json"],
          );
        },
      ),
    );
  });
});

describe("pkjutil - sortFields", function () {
  it("should keep every field and change nothing when sorted again", async function () {
    await fc.assert(
      fc.asyncProperty(jsonObjectArb, async function (pkg) {
        const sorted = await runPackage(pkg, function (pkjUtil, cb) {
          pkjUtil.sortFields(cb);
        });
        assert.isUndefined(sorted.thrown);
        assert.isNull(sorted.err);
        assert.equals(sorted.pkg, JSON.parse(JSON.stringify(pkg)));
        const again = await runPackage(
          sorted.written["package.json"],
          function (pkjUtil, cb) {
            pkjUtil.sortFields(cb);
          },
        );
        assert.equals(
          again.written["package.json"],
          sorted.written["package.json"],
        );
      }),
    );
  });
});

describe("pkjutil - normalise", function () {
  it("should have nothing to normalise when normalised again", async function () {
    const pkgArb = fc.record(
      {
        name: fc.string(),
        repository: fc.oneof(
          fc.constantFrom(
            "user/repo",
            "github:user/repo",
            "gitlab:user/repo",
            "bitbucket:user/repo",
            "gist:abc",
          ),
          fc.string(),
          fc.record({ type: fc.constant("git"), url: fc.string() }),
        ),
        keywords: fc.array(fc.constantFrom("a", "b", "c", ""), {
          maxLength: 6,
        }),
        dependencies: fc.dictionary(nameArb, fc.string(), { maxKeys: 2 }),
        devDependencies: fc.dictionary(nameArb, fc.string(), { maxKeys: 2 }),
        peerDependencies: fc.constant({}),
      },
      { requiredKeys: [] },
    );
    await fc.assert(
      fc.asyncProperty(pkgArb, async function (pkg) {
        const normalised = await runPackage(pkg, function (pkjUtil, cb) {
          pkjUtil.normalise({}, cb);
        });
        assert.isUndefined(normalised.thrown);
        assert.isNull(normalised.err);
        const again = await runPackage(
          normalised.written["package.json"],
          function (pkjUtil, cb) {
            pkjUtil.normalise({}, cb);
          },
        );
        assert.equals(again.result, []);
      }),
    );
  });
});

describe("pkjutil - setRangeStyle", function () {
  it("should change nothing when the same range style is set again", async function () {
    const versionArb = fc.oneof(
      fc
        .tuple(fc.constantFrom("", "^", "~", "v", ">= ", "^v"), semverArb)
        .map(function ([operator, version]) {
          return operator + version;
        }),
      fc.string(),
    );
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("^", "~", "exact"),
        fc.dictionary(nameArb, versionArb, { maxKeys: 6 }),
        async function (style, dependencies) {
          const set = await runPackage(
            { dependencies: dependencies },
            function (pkjUtil, cb) {
              pkjUtil.setRangeStyle(style, {}, cb);
            },
          );
          assert.isUndefined(set.thrown);
          assert.isNull(set.err);
          const again = await runPackage(
            set.written["package.json"],
            function (pkjUtil, cb) {
              pkjUtil.setRangeStyle(style, {}, cb);
            },
          );
          again.result.forEach(function (message) {
            assert.equals(message.includes(" - changed "), false);
          });
        },
      ),
    );
  });
});

describe("pkjutil - diff", function () {
  it("should list no changes when a file is compared with itself", async function () {
    await fc.assert(
      fc.asyncProperty(jsonObjectArb, async function (pkg) {
        const outcome = await run(
          { "a.json": JSON.stringify(pkg), "b.json": JSON.stringify(pkg) },
          function (cb) {
            PkjUtil.diff("a.json", "b.json", cb);
          },
        );
        assert.isUndefined(outcome.thrown);
        assert.equals(outcome.result, []);
      }),
    );
  });

  it("should list the changes that turn one file into the other", async function () {
    await fc.assert(
      fc.asyncProperty(jsonObjectArb, jsonObjectArb, async function (a, b) {
        const outcome = await run(
          { "a.json": JSON.stringify(a), "b.json": JSON.stringify(b) },
          function (cb) {
            PkjUtil.diff("a.json", "b.json", cb);
          },
        );
        assert.isUndefined(outcome.thrown);
        const result = JSON.parse(JSON.stringify(a));
        outcome.result.forEach(function (change) {
          const keys = _.toPath(change.path);
          if (change.change === "removed") {
            delete _.get(result, keys.slice(0, -1), result)[_.last(keys)];
          } else {
            const parent =
              keys.length > 1 ? _.get(result, keys.slice(0, -1)) : result;
            Object.defineProperty(parent, _.last(keys), {
              value: change.to,
              enumerable: true,
              writable: true,
              configurable: true,
            });
          }
        });
        assert.isTrue(_.isEqual(result, JSON.parse(JSON.stringify(b))));
      }),
    );
  });
});

describe("pkjutil - upgradeVersion", function () {
  it("should upgrade to a greater version, or pass an error, when version is any string", async function () {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("major", "minor", "patch"),
        fc.oneof(semverArb, fc.string()),
        async function (type, version) {
          const outcome = await runPackage(
            { version: version },
            function (pkjUtil, cb) {
              pkjUtil.upgradeVersion(type, cb);
            },
          );
          assert.isUndefined(outcome.thrown);
          if (semver.valid(version)) {
            assert.isNull(outcome.err);
            assert.isTrue(semver.gt(outcome.pkg.version, version));
            assert.equals(
              semver.diff(
                semver.coerce(version),
                semver.coerce(outcome.pkg.version),
              ),
              type,
            );
          } else {
            assert.isObject(outcome.err);
            assert.isUndefined(outcome.pkg);
          }
        },
      ),
    );
  });
});

describe("pkjutil - syncOverrides", function () {
  const versionTupleArb = fc.tuple(
    fc.nat({ max: 3 }),
    fc.nat({ max: 3 }),
    fc.nat({ max: 3 }),
  );

  it("should only write overrides that fix every advisory without downgrading, and change nothing when run again", async function () {
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(versionTupleArb, {
          minLength: 1,
          maxLength: 12,
          selector: function (tuple) {
            return tuple.join(".");
          },
        }),
        fc.nat(),
        fc.constantFrom("^", "~", ""),
        fc.array(
          fc.tuple(fc.constantFrom("<", ">=", "range"), fc.nat(), fc.nat()),
          { maxLength: 3 },
        ),
        async function (tuples, pick, operator, advisorySpecs) {
          const versions = tuples
            .map(function (tuple) {
              return tuple.join(".");
            })
            .sort(semver.compare);
          const installed = versions[pick % versions.length];
          const declared = operator + installed;
          const advisories = advisorySpecs.map(function ([kind, i, j], id) {
            const low = versions[i % versions.length];
            const high = versions[j % versions.length];
            const range =
              kind === "<"
                ? "<" + high
                : kind === ">="
                  ? ">=" + low
                  : ">=" + low + " <" + high;
            return { id: id, vulnerable_versions: range };
          });
          // a (direct) > b@1 > v
          const lock = JSON.stringify({
            lockfileVersion: 3,
            packages: {
              "": { dependencies: { a: "^1.0.0" } },
              "node_modules/a": {
                version: "1.0.0",
                dependencies: { b: "^1.0.0" },
              },
              "node_modules/b": {
                version: "1.0.0",
                dependencies: { v: declared },
              },
              "node_modules/v": { version: installed },
            },
          });
          const sandbox = sinon.createSandbox();
          sandbox
            .stub(PkjUtil.prototype, "_httpGet")
            .callsFake(function (url, headers, cb) {
              cb(
                null,
                JSON.stringify({
                  versions: _.fromPairs(
                    versions.map(function (version) {
                      return [version, {}];
                    }),
                  ),
                }),
              );
            });
          sandbox
            .stub(PkjUtil.prototype, "_httpPost")
            .callsFake(function (url, body, cb) {
              cb(null, JSON.stringify({ v: advisories }));
            });
          function sync(pkg) {
            return run(
              { "package.json": pkg, "package-lock.json": lock },
              function (cb) {
                new PkjUtil("package.json").syncOverrides({}, cb);
              },
            );
          }
          try {
            const first = await sync(JSON.stringify({ name: "x" }));
            assert.isUndefined(first.thrown);
            assert.isNull(first.err);
            const pkg = JSON.parse(first.written["package.json"]);
            const overrides = pkg.overrides || {};
            assert.equals(_.without(Object.keys(overrides), "b@1"), []);
            if (overrides["b@1"]) {
              const value = overrides["b@1"].v;
              const resolvedVersion = semver.maxSatisfying(versions, value);
              const withoutOverride = semver.maxSatisfying(versions, declared);
              assert.isTrue(resolvedVersion !== null);
              advisories.forEach(function (advisory) {
                assert.isFalse(
                  semver.satisfies(
                    resolvedVersion,
                    advisory.vulnerable_versions,
                  ),
                );
              });
              assert.isTrue(
                semver.gte(semver.minVersion(value), withoutOverride),
              );
            }

            const second = await sync(first.written["package.json"]);
            assert.isNull(second.err);
            second.result.forEach(function (message) {
              assert.isFalse(/ - (added|updated to|removed)/.test(message));
            });
          } finally {
            sandbox.restore();
          }
        },
      ),
    );
  });
});
