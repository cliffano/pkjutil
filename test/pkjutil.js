"use strict";
import child_process from "child_process";
import fs from "fs";
import _ from "lodash";
import p from "path";
import referee from "@sinonjs/referee";
import sinon from "sinon";
import PkjUtil from "../lib/pkjutil.js";
const assert = referee.assert;

describe("pkjutil - listDependencies", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies": { "dep1": "0.0.1", "dep2": "0.0.2", "shareddep": "0.0.1" }, "devDependencies": { "devdep1": "0.0.1", "shareddep": "0.0.1" }}',
      );
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should pass dependency module names when type is dependencies", function (done) {
    this.pkjUtil.listDependencies("dependencies", function (err, deps) {
      assert.isNull(err);
      assert.equals(deps, ["dep1", "dep2", "shareddep"]);
      done();
    });
  });

  it("should pass dev dependency module names when type is devDependencies", function (done) {
    this.pkjUtil.listDependencies("devDependencies", function (err, deps) {
      assert.isNull(err);
      assert.equals(deps, ["devdep1", "shareddep"]);
      done();
    });
  });

  it("should pass all dependency types module names when type is null", function (done) {
    this.pkjUtil.listDependencies(null, function (err, deps) {
      assert.isNull(err);
      assert.equals(deps, ["dep1", "dep2", "shareddep", "devdep1"]);
      done();
    });
  });
});

describe("pkjutil - listDependencies error", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil("missing.json");
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should pass error to callback when an error occurs while reading package file", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("missing.json")
      .callsArgWith(1, new Error("someerror"));
    this.pkjUtil.listDependencies("dependencies", function (err, deps) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(deps);
      done();
    });
  });

  it("should pass error to callback when package file contains invalid JSON", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("missing.json")
      .callsArgWith(1, null, '{"dependencies": ');
    this.pkjUtil.listDependencies("dependencies", function (err, deps) {
      assert.match(err.message, /^Unable to parse missing.json: /);
      assert.isUndefined(deps);
      done();
    });
  });
});

describe("pkjutil - setNodeEngine", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"engines": { "node": "> 1.0.0"}}');
    this.mockFs.expects("writeFile").once().callsArgWith(2, null);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should set node engine value", function (done) {
    this.pkjUtil.setNodeEngine(">= 4.0.0", function (err, pkg) {
      assert.isNull(err);
      assert.equals(JSON.stringify(pkg.engines), '{"node":">= 4.0.0"}');
      done();
    });
  });
});

describe("pkjutil - setNodeEngine engines field", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
    this.mockFs.expects("writeFile").once().callsArgWith(2, null);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should add engines field with node engine value when engines field does not exist", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"name": "somename"}');
    this.pkjUtil.setNodeEngine(">= 4.0.0", function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.engines, { node: ">= 4.0.0" });
      done();
    });
  });

  it("should keep other engines values when setting node engine value", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"engines": { "node": "> 1.0.0", "npm": ">= 10.0.0" }}',
      );
    this.pkjUtil.setNodeEngine(">= 4.0.0", function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.engines, { node: ">= 4.0.0", npm: ">= 10.0.0" });
      done();
    });
  });
});

describe("pkjutil - sortDependencies", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies": { "bdep1": "0.0.1", "adep2": "0.0.2", "cdep": "0.0.1" }, "devDependencies": { "zdep1": "0.0.1", "cdep": "0.0.1" }}',
      );
    this.mockFs.expects("writeFile").once().callsArgWith(2, null);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should sort dependency module names when type is dependencies", function (done) {
    this.pkjUtil.sortDependencies("dependencies", function (err, pkg) {
      assert.isNull(err);
      assert.equals(
        JSON.stringify(pkg.dependencies),
        '{"adep2":"0.0.2","bdep1":"0.0.1","cdep":"0.0.1"}',
      );
      done();
    });
  });

  it("should pass dev dependency module names when type is devDependencies", function (done) {
    this.pkjUtil.sortDependencies("devDependencies", function (err, pkg) {
      assert.isNull(err);
      assert.equals(
        JSON.stringify(pkg.devDependencies),
        '{"cdep":"0.0.1","zdep1":"0.0.1"}',
      );
      done();
    });
  });

  it("should sort all dependency types module names when type is null", function (done) {
    this.pkjUtil.sortDependencies(null, function (err, pkg) {
      assert.isNull(err);
      assert.equals(
        JSON.stringify(pkg.dependencies),
        '{"adep2":"0.0.2","bdep1":"0.0.1","cdep":"0.0.1"}',
      );
      assert.equals(
        JSON.stringify(pkg.devDependencies),
        '{"cdep":"0.0.1","zdep1":"0.0.1"}',
      );
      done();
    });
  });
});

describe("pkjutil - sortDependencies with special characters", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should keep versions containing quotes and backslashes when sorting", function (done) {
    const pkg = {
      dependencies: {
        b: 'file:"some dir"',
        a: "file:some\\dir",
      },
    };
    sinon.stub(fs, "readFile").callsArgWith(1, null, JSON.stringify(pkg));
    const writeFile = sinon.stub(fs, "writeFile").callsArgWith(2, null);
    new PkjUtil().sortDependencies("dependencies", function (err, result) {
      assert.isNull(err);
      assert.equals(Object.keys(result.dependencies), ["a", "b"]);
      assert.equals(result.dependencies, pkg.dependencies);
      assert.equals(
        JSON.parse(writeFile.firstCall.args[1]).dependencies,
        pkg.dependencies,
      );
      done();
    });
  });
});

describe("pkjutil - sortFields", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should sort known fields in standard order followed by unknown fields in their order", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"zcustom":1,"dependencies":{"b":"1.0.0","a":"1.0.0"},"acustom":2,"version":"1.0.0","engines":{},"name":"somename"}',
      );
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        '{\n  "name": "somename",\n  "version": "1.0.0",\n  "dependencies": {\n    "b": "1.0.0",\n    "a": "1.0.0"\n  },\n  "engines": {},\n  "zcustom": 1,\n  "acustom": 2\n}\n',
      )
      .callsArgWith(2, null);
    new PkjUtil().sortFields(function (err, pkg) {
      assert.isNull(err);
      assert.equals(_.keys(pkg), [
        "name",
        "version",
        "dependencies",
        "engines",
        "zcustom",
        "acustom",
      ]);
      done();
    });
  });
});

describe("pkjutil - normalise", function () {
  afterEach(function () {
    sinon.restore();
  });

  function normalise(pkg, opts, cb) {
    const written = [];
    sinon.stub(fs, "readFile").callsArgWith(1, null, JSON.stringify(pkg));
    sinon.stub(fs, "writeFile").callsFake(function (file, data, cb) {
      written.push(JSON.parse(data));
      cb(null);
    });
    new PkjUtil().normalise(opts, function (err, messages) {
      cb(err, messages, written[0]);
    });
  }

  it("should remove empty dependencies fields, expand repository shorthand, and remove duplicate keywords", function (done) {
    normalise(
      {
        keywords: ["a", "b", "a", "b", "c"],
        repository: "someuser/somerepo",
        dependencies: {},
        devDependencies: { a: "1.0.0" },
        peerDependenciesMeta: {},
        optionalDependencies: [],
      },
      null,
      function (err, messages, pkg) {
        assert.isNull(err);
        assert.equals(messages, [
          "Removed empty dependencies",
          "Removed empty peerDependenciesMeta",
          "Expanded repository someuser/somerepo to git+https://github.com/someuser/somerepo.git",
          "Removed 2 duplicate keywords",
        ]);
        assert.equals(pkg, {
          keywords: ["a", "b", "c"],
          repository: {
            type: "git",
            url: "git+https://github.com/someuser/somerepo.git",
          },
          devDependencies: { a: "1.0.0" },
          optionalDependencies: [],
        });
        done();
      },
    );
  });

  [
    [
      "gitlab:someuser/some.repo.git",
      "git+https://gitlab.com/someuser/some.repo.git",
    ],
    [
      "bitbucket:someuser/somerepo",
      "git+https://bitbucket.org/someuser/somerepo.git",
    ],
    [
      "github:someuser/somerepo",
      "git+https://github.com/someuser/somerepo.git",
    ],
    ["https://example.com/some/repo.git", "https://example.com/some/repo.git"],
  ].forEach(function (testCase) {
    it("should expand repository " + testCase[0], function (done) {
      normalise(
        { repository: testCase[0] },
        null,
        function (err, messages, pkg) {
          assert.isNull(err);
          assert.equals(pkg.repository, { type: "git", url: testCase[1] });
          done();
        },
      );
    });
  });

  it("should use singular keyword message when one duplicate is removed and not write package.json on dry run", function (done) {
    normalise(
      { keywords: ["a", "a"], repository: { type: "git", url: "x" } },
      { dryRun: true },
      function (err, messages, pkg) {
        assert.isNull(err);
        assert.equals(messages, ["Removed 1 duplicate keyword"]);
        assert.isUndefined(pkg);
        done();
      },
    );
  });

  it("should pass no message when there is nothing to normalise", function (done) {
    normalise({ keywords: ["a"] }, null, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, []);
      done();
    });
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    sinon.stub(fs, "readFile").callsArgWith(1, new Error("someerror"));
    new PkjUtil().normalise(null, function (err, messages) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(messages);
      done();
    });
  });
});

describe("pkjutil - checkSorted", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should pass no problem when all dependencies types are sorted", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies": { "a": "1.0.0", "b": "1.0.0" }, "devDependencies": { "c": "1.0.0" }}',
      );
    this.pkjUtil.checkSorted(null, function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, []);
      done();
    });
  });

  it("should pass a problem for each unsorted dependencies type", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies": { "a": "1.0.0", "c": "1.0.0", "b": "1.0.0" }, "devDependencies": { "e": "1.0.0", "d": "1.0.0" }, "peerDependencies": { "f": "1.0.0" }}',
      );
    this.pkjUtil.checkSorted(null, function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, [
        "dependencies are not sorted, b should come before c",
        "devDependencies are not sorted, d should come before e",
      ]);
      done();
    });
  });

  it("should only check the specified dependencies type", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies": { "b": "1.0.0", "a": "1.0.0" }, "devDependencies": { "c": "1.0.0" }}',
      );
    this.pkjUtil.checkSorted("devDependencies", function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, []);
      done();
    });
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, new Error("someerror"));
    this.pkjUtil.checkSorted(null, function (err, problems) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(problems);
      done();
    });
  });
});

describe("pkjutil - checkLicenses", function () {
  afterEach(function () {
    sinon.restore();
  });

  function installed(pkgs) {
    return sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        cb(
          null,
          [{ name: "root", version: "1.0.0", license: "GPL-3.0" }].concat(pkgs),
        );
      });
  }

  it("should pass no problem when all licenses are allowed, ignoring the root package", function (done) {
    const readInstalled = installed([
      { name: "a", version: "1.0.0", license: "MIT" },
      { name: "b", version: "1.0.0", license: { type: "isc" } },
      { name: "c", version: "1.0.0", licenses: [{ type: "MIT" }, "GPL-2.0"] },
      { name: "d", version: "1.0.0", license: "(MIT OR GPL-3.0)" },
      { name: "e", version: "1.0.0", license: "MIT AND ISC" },
      { name: "f", version: "1.0.0", license: "MIT WITH Some-exception" },
    ]);
    new PkjUtil("some/dir/package.json").checkLicenses(
      { allow: ["MIT", "ISC"] },
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, []);
        assert.equals(readInstalled.firstCall.args[0], p.resolve("some/dir"));
        done();
      },
    );
  });

  it("should pass a problem for each package with a license that is not allowed", function (done) {
    installed([
      { name: "a", version: "1.0.0", license: "GPL-3.0" },
      { name: "b", version: "1.0.0", license: "MIT AND GPL-3.0" },
      { name: "c", version: "1.0.0" },
      { name: "d", version: "1.0.0", license: " " },
      { name: "d", version: "1.0.0", license: " " },
    ]);
    new PkjUtil().checkLicenses({ allow: ["MIT"] }, function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, [
        "a@1.0.0 has license GPL-3.0, which is not allowed",
        "b@1.0.0 has license MIT AND GPL-3.0, which is not allowed",
        "c@1.0.0 has license UNKNOWN, which is not allowed",
        "d@1.0.0 has license UNKNOWN, which is not allowed",
      ]);
      done();
    });
  });

  it("should pass a problem for each package with a denied license", function (done) {
    installed([
      { name: "a", version: "1.0.0", license: "MIT" },
      { name: "b", version: "1.0.0", license: "(MIT OR gpl-3.0)" },
      { name: "c", version: "1.0.0" },
    ]);
    new PkjUtil().checkLicenses(
      { deny: ["GPL-3.0"] },
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, [
          "b@1.0.0 has denied license (MIT OR gpl-3.0)",
        ]);
        done();
      },
    );
  });

  it("should pass error to callback when neither allowed nor denied licenses are specified", function (done) {
    const readInstalled = installed([]);
    new PkjUtil().checkLicenses({}, function (err, problems) {
      assert.equals(
        err.message,
        "Allowed or denied licenses must be specified",
      );
      assert.isUndefined(problems);
      assert.isTrue(readInstalled.notCalled);
      done();
    });
  });

  it("should pass error to callback when installed packages cannot be read", function (done) {
    sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        cb(new Error("someerror"));
      });
    new PkjUtil().checkLicenses({ deny: ["MIT"] }, function (err, problems) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(problems);
      done();
    });
  });
});

describe("pkjutil - checkConsistency", function () {
  afterEach(function () {
    sinon.restore();
  });

  function packages(pkgs) {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      if (pkgs[this.file] instanceof Error) {
        cb(pkgs[this.file]);
      } else {
        cb(null, pkgs[this.file]);
      }
    });
  }

  it("should pass a problem for each dependency declared with different versions", function (done) {
    packages({
      "a/package.json": {
        dependencies: { async: "^3.2.0", lodash: "^4.0.0" },
        devDependencies: { mocha: "^10.0.0" },
      },
      "b/package.json": {
        dependencies: { async: "~2.6.0" },
        optionalDependencies: { lodash: "^4.0.0" },
        peerDependencies: { mocha: ">= 8" },
      },
      "c/package.json": {
        devDependencies: { async: "^3.2.0", mocha: "^11.0.0" },
        optDependencies: { mocha: "^11.0.0" },
      },
    });
    PkjUtil.checkConsistency(
      ["a/package.json", "b/package.json", "c/package.json"],
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, [
          "async has different versions: ^3.2.0 (a/package.json, c/package.json), ~2.6.0 (b/package.json)",
          "mocha has different versions: ^10.0.0 (a/package.json), ^11.0.0 (c/package.json)",
        ]);
        done();
      },
    );
  });

  it("should pass no problem when versions are consistent", function (done) {
    packages({
      "a/package.json": { dependencies: { async: "^3.2.0" } },
      "b/package.json": { devDependencies: { async: "^3.2.0" } },
      "c/package.json": {},
    });
    PkjUtil.checkConsistency(
      ["a/package.json", "b/package.json", "c/package.json"],
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, []);
        done();
      },
    );
  });

  it("should pass error to callback when a package file cannot be read", function (done) {
    packages({
      "a/package.json": {},
      "b/package.json": new Error("someerror"),
    });
    PkjUtil.checkConsistency(
      ["a/package.json", "b/package.json"],
      function (err, problems) {
        assert.equals(err.message, "someerror");
        assert.isUndefined(problems);
        done();
      },
    );
  });
});

describe("pkjutil - validate", function () {
  afterEach(function () {
    sinon.restore();
  });

  const VALID = {
    name: "somename",
    version: "1.2.3",
    license: "MIT",
  };

  function validate(pkg, existing, cb) {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(null, pkg);
    });
    sinon.stub(fs, "existsSync").callsFake(function (file) {
      return (existing || []).includes(file);
    });
    new PkjUtil("some/dir/package.json").validate(cb);
  }

  it("should pass no problem when package.json is valid", function (done) {
    validate(
      {
        name: "@some-scope/some.name",
        version: "1.2.3-beta.1",
        license: "(MIT OR Apache-2.0)",
        engines: { node: ">= 22.0.0" },
        dependencies: { dep1: "^1.0.0" },
        optionalDependencies: { dep2: "^1.0.0" },
        main: "./lib/main.js",
        bin: { cli: "./bin/cli.js" },
        exports: {
          ".": "./lib/main.js",
          "./sub/*": "./lib/sub/*.js",
          "./conditional": { import: "./lib/main.js", default: null },
          "./fallback": ["./lib/main.js"],
        },
      },
      ["some/dir/lib/main.js", "some/dir/bin/cli.js"],
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, []);
        done();
      },
    );
  });

  it("should not require name, version, and license when package is private", function (done) {
    validate({ private: true, engines: {} }, [], function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, []);
      done();
    });
  });

  it("should pass problems for missing name, version, and license when package is not private", function (done) {
    validate({}, [], function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, [
        "name must be a non-empty string",
        "version undefined is not a valid semver version",
        "license must be a non-empty string, e.g. MIT",
      ]);
      done();
    });
  });

  [
    [123, "name must be a non-empty string"],
    ["a".repeat(215), "name must not be longer than 214 characters"],
    ["SomeName", "name must be lowercase"],
    ["_somename", "name must not start with . or _"],
    [".somename", "name must not start with . or _"],
    ["some name", "name must only contain URL-safe characters"],
    ["@scope/some:name", "name must only contain URL-safe characters"],
  ].forEach(function (testCase) {
    it(
      "should pass name problem when name is " +
        String(testCase[0]).slice(0, 20),
      function (done) {
        validate(
          _.assign({}, VALID, { name: testCase[0] }),
          [],
          function (err, problems) {
            assert.isNull(err);
            assert.equals(problems, [testCase[1]]);
            done();
          },
        );
      },
    );
  });

  [
    "UNLICENSED",
    "SEE LICENSE IN LICENSE.txt",
    "GPL-2.0+",
    "Apache-2.0 WITH LLVM-exception",
  ].forEach(function (license) {
    it("should accept license " + license, function (done) {
      validate(
        _.assign({}, VALID, { license: license }),
        [],
        function (err, problems) {
          assert.isNull(err);
          assert.equals(problems, []);
          done();
        },
      );
    });
  });

  it("should pass a problem for each invalid field", function (done) {
    validate(
      {
        name: "somename",
        version: "1.0",
        license: "MIT!",
        engines: { node: ">=> 1" },
        dependencies: ["dep1"],
        devDependencies: { dep2: 1, dep3: "1.0.0" },
        main: "./lib/missing.js",
        bin: "./bin/missing.js",
        exports: { ".": "./lib/missing.js", fallback: ["./lib/other.js"] },
      },
      [],
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, [
          "version 1.0 is not a valid semver version",
          "license MIT! is not a valid SPDX license expression",
          "engines.node >=> 1 is not a valid semver range",
          "dependencies must be an object",
          "devDependencies.dep2 version must be a string",
          "main file ./lib/missing.js does not exist",
          "bin file ./bin/missing.js does not exist",
          'exports["."] file ./lib/missing.js does not exist',
          "exports.fallback[0] file ./lib/other.js does not exist",
        ]);
        done();
      },
    );
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(new Error("someerror"));
    });
    new PkjUtil().validate(function (err, problems) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(problems);
      done();
    });
  });
});

describe("pkjutil - checkEngines", function () {
  afterEach(function () {
    sinon.restore();
  });

  function setup(pkg, installed) {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(null, pkg);
    });
    return sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        if (installed instanceof Error) {
          cb(installed);
        } else {
          cb(null, [pkg].concat(installed));
        }
      });
  }

  it("should pass a problem for each installed package that does not support the whole range", function (done) {
    const readInstalled = setup({ engines: { node: ">= 20.0.0" } }, [
      { name: "a", version: "1.0.0", engines: { node: ">= 18" } },
      { name: "b", version: "1.0.0", engines: { node: ">= 22" } },
      { name: "b", version: "1.0.0", engines: { node: ">= 22" } },
      { name: "c", version: "1.0.0", engines: { node: "^20 || ^22" } },
      { name: "d", version: "1.0.0" },
      { name: "e", version: "1.0.0", engines: { node: "node >= 0.4" } },
      { name: "f", version: "1.0.0", engines: ["node >= 0.4"] },
    ]);
    new PkjUtil("some/dir/package.json").checkEngines(function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, [
        "b@1.0.0 requires node >= 22, which does not cover >= 20.0.0",
        "c@1.0.0 requires node ^20 || ^22, which does not cover >= 20.0.0",
      ]);
      assert.equals(readInstalled.firstCall.args[0], p.resolve("some/dir"));
      done();
    });
  });

  it("should pass error to callback when engines.node is not set", function (done) {
    setup({}, []);
    new PkjUtil().checkEngines(function (err, problems) {
      assert.equals(err.message, "engines.node is not set in package.json");
      assert.isUndefined(problems);
      done();
    });
  });

  it("should pass error to callback when engines.node is not a valid range", function (done) {
    setup({ engines: { node: "latest" } }, []);
    new PkjUtil().checkEngines(function (err) {
      assert.equals(
        err.message,
        "engines.node latest in package.json is not a valid semver range",
      );
      done();
    });
  });

  it("should pass error to callback when installed packages cannot be read", function (done) {
    setup({ engines: { node: ">= 20" } }, new Error("someerror"));
    new PkjUtil().checkEngines(function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(new Error("someerror"));
    });
    new PkjUtil().checkEngines(function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

describe("pkjutil - checkDuplicates", function () {
  afterEach(function () {
    sinon.restore();
  });

  function check(pkg, cb) {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(pkg instanceof Error ? pkg : null, pkg);
    });
    new PkjUtil().checkDuplicates(cb);
  }

  it("should pass a problem for each duplicate dependency", function (done) {
    check(
      {
        dependencies: { a: "^1.0.0", b: "^1.0.0", c: "^1.0.0", p1: "^1.0.0" },
        devDependencies: { a: "^1.0.0", c: "^1.0.0", p2: "^1.0.0" },
        optionalDependencies: { c: "^1.0.0" },
        optDependencies: { b: "^1.0.0" },
        peerDependencies: { p1: "^1.0.0", p2: "^2.0.0" },
      },
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, [
          "a is in both dependencies and devDependencies",
          "b is in both dependencies and optDependencies",
          "c is in dependencies, devDependencies, and optionalDependencies",
          "p1 is in both peerDependencies and dependencies",
          "p2 devDependencies version ^1.0.0 does not satisfy peerDependencies range ^2.0.0",
        ]);
        done();
      },
    );
  });

  it("should pass no problem when a peer dependency is in dev dependencies with a satisfying version", function (done) {
    check(
      {
        dependencies: { a: "^1.0.0" },
        devDependencies: { p1: "^2.1.0", p2: "github:some/repo", p3: "^1.0.0" },
        peerDependencies: { p1: ">= 2", p2: "^1.0.0", p3: "latest" },
      },
      function (err, problems) {
        assert.isNull(err);
        assert.equals(problems, []);
        done();
      },
    );
  });

  it("should pass no problem when package.json has no dependencies", function (done) {
    check({}, function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, []);
      done();
    });
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    check(new Error("someerror"), function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

describe("pkjutil - _readPackageAndImports", function () {
  afterEach(function () {
    sinon.restore();
  });

  // tree maps directory paths to entries, entries map names to file content
  // strings, true for directories, or null for other entry types e.g. links
  function fakeFs(tree, errors) {
    errors = errors || {};
    sinon.stub(fs, "readdir").callsFake(function (dir, opts, cb) {
      if (errors[dir]) {
        cb(errors[dir]);
        return;
      }
      cb(
        null,
        Object.keys(tree[dir]).map(function (name) {
          const value = tree[dir][name];
          return {
            name: name,
            isDirectory: function () {
              return value === true;
            },
            isFile: function () {
              return typeof value === "string";
            },
          };
        }),
      );
    });
    sinon.stub(fs, "readFile").callsFake(function (file, encoding, cb) {
      if (errors[file]) {
        cb(errors[file]);
        return;
      }
      cb(null, tree[p.dirname(file)][p.basename(file)]);
    });
  }

  beforeEach(function () {
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(null, { name: "somename" });
    });
  });

  it("should collect imported package names from source files, skipping other files and directories", function (done) {
    fakeFs({
      "some/dir": {
        lib: true,
        node_modules: true,
        ".git": true,
        dist: true,
        "README.md": 'import x from "notcode";',
        link: null,
        "index.mjs": 'export * from "reexported";',
      },
      "some/dir/lib": {
        "a.js": [
          'import _ from "lodash/fp";',
          "import {",
          "  a,",
          "  b,",
          '} from "@scope/pkg/sub";',
          'import "side-effect";',
          'export { c } from "reexported";',
          'const r = require("required");',
          'const d = await import("dynamic");',
          'require.resolve("resolved");',
          'import fs from "fs";',
          'import fsp from "fs/promises";',
          'import path from "node:path";',
          'import rel from "./rel.js";',
          'import internal from "#internal";',
        ].join("\n"),
        "b.ts": "import type T from 'lodash';",
      },
    });
    new PkjUtil("some/dir/package.json")._readPackageAndImports(
      ["dist"],
      function (err, pkg, imports) {
        assert.isNull(err);
        assert.equals(pkg, { name: "somename" });
        assert.equals(imports, {
          "@scope/pkg": ["lib/a.js"],
          dynamic: ["lib/a.js"],
          lodash: ["lib/a.js", "lib/b.ts"],
          reexported: ["index.mjs", "lib/a.js"],
          required: ["lib/a.js"],
          resolved: ["lib/a.js"],
          "side-effect": ["lib/a.js"],
        });
        done();
      },
    );
  });

  it("should pass error to callback when a directory cannot be read", function (done) {
    fakeFs({}, { ".": new Error("someerror") });
    new PkjUtil()._readPackageAndImports(null, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when a source file cannot be read", function (done) {
    fakeFs({ ".": { "a.js": "" } }, { "a.js": new Error("someerror") });
    new PkjUtil()._readPackageAndImports(null, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    sinon.restore();
    sinon.stub(PkjUtil.prototype, "_readPackage").callsFake(function (cb) {
      cb(new Error("someerror"));
    });
    new PkjUtil()._readPackageAndImports(null, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

describe("pkjutil - checkUnused", function () {
  afterEach(function () {
    sinon.restore();
  });

  function scan(pkg, imports) {
    return sinon
      .stub(PkjUtil.prototype, "_readPackageAndImports")
      .callsFake(function (ignore, cb) {
        if (pkg instanceof Error) {
          cb(pkg);
        } else {
          cb(null, pkg, imports);
        }
      });
  }

  const PKG = {
    dependencies: { used: "1.0.0", unused: "1.0.0", "@types/node": "1.0.0" },
    optionalDependencies: { optunused: "1.0.0" },
    devDependencies: { devused: "1.0.0", devunused: "1.0.0" },
  };
  const IMPORTS = { used: ["a.js"], devused: ["test/a.js"] };

  it("should pass a problem for each dependency that is not imported, without dev dependencies by default", function (done) {
    const readPackageAndImports = scan(PKG, IMPORTS);
    new PkjUtil().checkUnused({ ignore: ["dist"] }, function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, [
        "unused is declared in dependencies but not imported",
        "optunused is declared in optionalDependencies but not imported",
      ]);
      assert.equals(readPackageAndImports.firstCall.args[0], ["dist"]);
      done();
    });
  });

  it("should also check dev dependencies when dev option is set", function (done) {
    scan(PKG, IMPORTS);
    new PkjUtil().checkUnused({ dev: true }, function (err, problems) {
      assert.isNull(err);
      assert.equals(
        problems[2],
        "devunused is declared in devDependencies but not imported",
      );
      assert.equals(problems.length, 3);
      done();
    });
  });

  it("should pass error to callback when scan fails", function (done) {
    scan(new Error("someerror"));
    new PkjUtil().checkUnused(null, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass no problem when every dependency is imported", function (done) {
    scan({ dependencies: { used: "1.0.0" } }, IMPORTS);
    new PkjUtil().checkUnused(null, function (err, problems) {
      assert.isNull(err);
      assert.equals(problems, []);
      done();
    });
  });

  describe("checkMissing", function () {
    it("should pass a problem for each imported package that is not declared", function (done) {
      const readPackageAndImports = scan(
        {
          name: "self",
          dependencies: { a: "1.0.0" },
          devDependencies: { b: "1.0.0" },
          peerDependencies: { c: "1.0.0" },
          optionalDependencies: { d: "1.0.0" },
          optDependencies: { e: "1.0.0" },
        },
        {
          a: ["x.js"],
          b: ["x.js"],
          c: ["x.js"],
          d: ["x.js"],
          e: ["x.js"],
          self: ["x.js"],
          missing2: ["x.js"],
          missing1: ["x.js", "y.js"],
        },
      );
      new PkjUtil().checkMissing(
        { ignore: ["dist"] },
        function (err, problems) {
          assert.isNull(err);
          assert.equals(problems, [
            "missing1 is imported but not declared, in x.js, y.js",
            "missing2 is imported but not declared, in x.js",
          ]);
          assert.equals(readPackageAndImports.firstCall.args[0], ["dist"]);
          done();
        },
      );
    });

    it("should pass error to callback when scan fails", function (done) {
      scan(new Error("someerror"));
      new PkjUtil().checkMissing(null, function (err) {
        assert.equals(err.message, "someerror");
        done();
      });
    });
  });
});

describe("pkjutil - pinDependencies", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  function installed(versions) {
    sinon
      .stub(PkjUtil.prototype, "_readInstalledVersion")
      .callsFake(function (name, cb) {
        if (versions[name] instanceof Error) {
          cb(versions[name]);
        } else {
          cb(null, versions[name] || null);
        }
      });
  }

  it("should pin dependencies to installed versions and pass a message for each pinned or skipped dependency", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(
        1,
        null,
        JSON.stringify({
          dependencies: {
            a: "^1.0.0",
            b: "2.0.0",
            c: "github:some/repo",
            d: "^1.0.0",
            e: "^1.0.0",
          },
          devDependencies: { f: "~1.2.0" },
          peerDependencies: { a: "^1.0.0" },
        }),
      );
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        JSON.stringify(
          {
            dependencies: {
              a: "1.4.1",
              b: "2.0.0",
              c: "github:some/repo",
              d: "^1.0.0",
              e: "^1.0.0",
            },
            devDependencies: { f: "1.2.3" },
            peerDependencies: { a: "^1.0.0" },
          },
          null,
          2,
        ) + "\n",
      )
      .callsArgWith(2, null);
    installed({ a: "1.4.1", e: "2.0.0", f: "1.2.3" });
    new PkjUtil().pinDependencies(null, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "a - dependencies - pinned to 1.4.1",
        "c - dependencies - skipped github:some/repo, not a version range",
        "d - dependencies - skipped ^1.0.0, not installed",
        "e - dependencies - skipped ^1.0.0, installed 2.0.0 does not satisfy it",
        "f - devDependencies - pinned to 1.2.3",
      ]);
      done();
    });
  });

  it("should not write package.json when dry run is enabled", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(1, null, '{"dependencies":{"a":"^1.0.0"}}');
    this.mockFs.expects("writeFile").never();
    installed({ a: "1.4.1" });
    new PkjUtil().pinDependencies({ dryRun: true }, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, ["a - dependencies - pinned to 1.4.1"]);
      done();
    });
  });

  it("should pass error to callback when installed version cannot be read", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(1, null, '{"dependencies":{"a":"^1.0.0"}}');
    this.mockFs.expects("writeFile").never();
    installed({ a: new Error("someerror") });
    new PkjUtil().pinDependencies(null, function (err, messages) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(messages);
      done();
    });
  });
});

describe("pkjutil - unpinDependencies", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(
        1,
        null,
        '{"dependencies":{"a":"1.2.3","b":"^1.0.0"},"optDependencies":{"c":"v2.0.0"},"peerDependencies":{"a":"1.2.3"}}',
      );
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should unpin exact versions with caret range by default", function (done) {
    this.mockFs.expects("writeFile").once().callsArgWith(2, null);
    new PkjUtil().unpinDependencies(null, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "a - dependencies - unpinned to ^1.2.3",
        "c - optDependencies - unpinned to ^2.0.0",
      ]);
      done();
    });
  });

  it("should unpin exact versions with the specified range without writing package.json on dry run", function (done) {
    this.mockFs.expects("writeFile").never();
    new PkjUtil().unpinDependencies(
      { range: "~", dryRun: true },
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages[0], "a - dependencies - unpinned to ~1.2.3");
        done();
      },
    );
  });
});

describe("pkjutil - setRangeStyle", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  const PKG =
    '{"dependencies":{"a":"1.2.3","b":"^1.2.3","c":"~1.2.3-beta.1+build.5","d":">= 1.0.0","e":"github:some/repo","f":"v1.0.0","g":"^1.0.0-dev"},"peerDependencies":{"a":"1.2.3"}}';

  it("should change single versions to the specified style and skip other ranges", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        JSON.stringify(
          {
            dependencies: {
              a: "^1.2.3",
              b: "^1.2.3",
              c: "^1.2.3-beta.1+build.5",
              d: ">= 1.0.0",
              e: "github:some/repo",
              f: "^1.0.0",
              g: "^1.0.0-dev",
            },
            peerDependencies: { a: "1.2.3" },
          },
          null,
          2,
        ) + "\n",
      )
      .callsArgWith(2, null);
    new PkjUtil().setRangeStyle("^", null, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "a - dependencies - changed 1.2.3 to ^1.2.3",
        "c - dependencies - changed ~1.2.3-beta.1+build.5 to ^1.2.3-beta.1+build.5",
        "d - dependencies - skipped >= 1.0.0, not a single version",
        "e - dependencies - skipped github:some/repo, not a single version",
        "f - dependencies - changed v1.0.0 to ^1.0.0",
      ]);
      done();
    });
  });

  it("should remove range operators when style is exact, without writing package.json on dry run", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs.expects("writeFile").never();
    new PkjUtil().setRangeStyle(
      "exact",
      { dryRun: true },
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages.slice(0, 2), [
          "b - dependencies - changed ^1.2.3 to 1.2.3",
          "c - dependencies - changed ~1.2.3-beta.1+build.5 to 1.2.3-beta.1+build.5",
        ]);
        done();
      },
    );
  });

  it("should pass error to callback when style is invalid", function (done) {
    this.mockFs.expects("readFile").never();
    new PkjUtil().setRangeStyle(">=", null, function (err, messages) {
      assert.equals(
        err.message,
        "Range style >= is invalid, it must be one of ^, ~, exact",
      );
      assert.isUndefined(messages);
      done();
    });
  });
});

describe("pkjutil - syncLockfileVersions", function () {
  afterEach(function () {
    sinon.restore();
  });

  function files(pkg, lock) {
    const written = [];
    sinon.stub(fs, "readFile").callsFake(function (file, encoding, cb) {
      cb = cb || encoding;
      if (file === "package.json") {
        cb(null, JSON.stringify(pkg));
      } else if (lock instanceof Error) {
        cb(lock);
      } else {
        cb(null, typeof lock === "string" ? lock : JSON.stringify(lock));
      }
    });
    sinon.stub(fs, "writeFile").callsFake(function (file, data, cb) {
      written.push(JSON.parse(data));
      cb(null);
    });
    return written;
  }

  const PKG = {
    dependencies: {
      a: "^1.2.0",
      b: "~2.0.0",
      c: "1.0.0",
      d: ">= 1.0.0",
      e: "^1.0.0",
      f: "^1.0.0",
      g: "^3.1.0",
    },
  };

  it("should sync versions from lockfile version 2 or 3 packages and pass a message for each synced or skipped dependency", function (done) {
    const written = files(PKG, {
      lockfileVersion: 3,
      packages: {
        "node_modules/a": { version: "1.4.1" },
        "node_modules/b": { version: "2.0.5" },
        "node_modules/c": { version: "1.0.0" },
        "node_modules/d": { version: "1.5.0" },
        "node_modules/f": { version: "2.0.0" },
        "node_modules/g": { version: "3.1.0" },
      },
    });
    new PkjUtil().syncLockfileVersions(null, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "a - dependencies - synced to ^1.4.1",
        "b - dependencies - synced to ~2.0.5",
        "d - dependencies - skipped >= 1.0.0, not a single version",
        "e - dependencies - skipped ^1.0.0, not in package-lock.json",
        "f - dependencies - skipped ^1.0.0, locked 2.0.0 does not satisfy it",
      ]);
      assert.equals(written[0].dependencies.a, "^1.4.1");
      assert.equals(written[0].dependencies.c, "1.0.0");
      done();
    });
  });

  it("should sync versions from lockfile version 1 dependencies without writing package.json on dry run", function (done) {
    const written = files(
      { dependencies: { a: "^1.2.0" } },
      { lockfileVersion: 1, dependencies: { a: { version: "1.4.1" } } },
    );
    new PkjUtil().syncLockfileVersions(
      { dryRun: true },
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, ["a - dependencies - synced to ^1.4.1"]);
        assert.equals(written, []);
        done();
      },
    );
  });

  it("should read package-lock.json next to the package file", function (done) {
    files({}, {});
    new PkjUtil("some/dir/package.json").syncLockfileVersions(
      null,
      function () {
        assert.equals(
          fs.readFile.firstCall.args[0],
          p.join("some/dir", "package-lock.json"),
        );
        done();
      },
    );
  });

  it("should pass error to callback when package-lock.json cannot be read", function (done) {
    files(PKG, new Error("someerror"));
    new PkjUtil().syncLockfileVersions(null, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when package-lock.json is invalid", function (done) {
    files(PKG, "{");
    new PkjUtil().syncLockfileVersions(null, function (err) {
      assert.isTrue(
        err.message.startsWith("Unable to parse package-lock.json"),
      );
      done();
    });
  });
});

describe("pkjutil - _rewriteDependencies", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should pass error to callback when package.json cannot be read", function (done) {
    sinon.stub(fs, "readFile").callsArgWith(1, new Error("someerror"));
    new PkjUtil()._rewriteDependencies(
      function () {},
      false,
      function (err, messages) {
        assert.equals(err.message, "someerror");
        assert.isUndefined(messages);
        done();
      },
    );
  });
});

describe("pkjutil - _readInstalledVersion", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should read version from the package installed next to package.json", function (done) {
    const readFile = sinon
      .stub(fs, "readFile")
      .callsArgWith(2, null, '{"version":"1.2.3"}');
    new PkjUtil("some/dir/package.json")._readInstalledVersion(
      "@scope/name",
      function (err, version) {
        assert.isNull(err);
        assert.equals(version, "1.2.3");
        assert.equals(
          readFile.firstCall.args[0],
          p.join("some/dir", "node_modules", "@scope/name", "package.json"),
        );
        done();
      },
    );
  });

  it("should pass null version when installed package has no version", function (done) {
    sinon.stub(fs, "readFile").callsArgWith(2, null, "{}");
    new PkjUtil()._readInstalledVersion("a", function (err, version) {
      assert.isNull(err);
      assert.isNull(version);
      done();
    });
  });

  it("should pass null version when package is not installed", function (done) {
    const err = new Error("ENOENT");
    err.code = "ENOENT";
    sinon.stub(fs, "readFile").callsArgWith(2, err);
    new PkjUtil()._readInstalledVersion("a", function (err, version) {
      assert.isNull(err);
      assert.isNull(version);
      done();
    });
  });

  it("should pass error to callback when installed package.json cannot be read", function (done) {
    const err = new Error("EACCES");
    err.code = "EACCES";
    sinon.stub(fs, "readFile").callsArgWith(2, err);
    new PkjUtil()._readInstalledVersion("a", function (err) {
      assert.equals(err.message, "EACCES");
      done();
    });
  });

  it("should pass error to callback when installed package.json is invalid", function (done) {
    sinon.stub(fs, "readFile").callsArgWith(2, null, "{");
    new PkjUtil()._readInstalledVersion("a", function (err) {
      assert.isTrue(err.message.startsWith("Unable to parse node_modules"));
      done();
    });
  });
});

describe("pkjutil - traverseDependencies", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should pass error to callback when reading installed packages fails", function (done) {
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("package.json")
      .returns(true);
    sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        assert.equals(dir, process.cwd());
        cb(new Error("some error"));
      });
    new PkjUtil().traverseDependencies(function (err, result) {
      assert.equals(err.message, "some error");
      assert.isUndefined(result);
      done();
    });
  });

  it("should format dependencies result when installed packages are read", function (done) {
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("package.json")
      .returns(true);
    sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        cb(null, [
          {
            name: "dep1",
            version: "0.0.1",
            dependencies: { subdep: "1.0.0" },
            optionalDependencies: { suboptionaldep: "1.1.0" },
            devDependencies: { subdevdep: "2.0.0" },
            peerDependencies: { subpeerdep: "3.0.0" },
            optDependencies: { suboptdep: "4.0.0" },
            foo: "bar",
          },
          { name: "dep2", version: "0.0.2", dependencies: {} },
        ]);
      });
    new PkjUtil().traverseDependencies(function (err, result) {
      assert.isNull(err);
      assert.equals(result, {
        "dep1@0.0.1": {
          dependencies: { subdep: "1.0.0", suboptionaldep: "1.1.0" },
          devDependencies: { subdevdep: "2.0.0" },
          peerDependencies: { subpeerdep: "3.0.0" },
          optDependencies: { suboptdep: "4.0.0" },
        },
        "dep2@0.0.2": {},
      });
      done();
    });
  });

  it("should read installed packages in the directory of the package file", function (done) {
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("some/dir/package.json")
      .returns(true);
    sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        assert.equals(dir, p.resolve("some/dir"));
        cb(null, []);
      });
    new PkjUtil("some/dir/package.json").traverseDependencies(
      function (err, result) {
        assert.isNull(err);
        assert.equals(result, {});
        done();
      },
    );
  });

  it("should read installed packages when only node_modules exists", function (done) {
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("package.json")
      .returns(false);
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("node_modules")
      .returns(true);
    sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsFake(function (dir, cb) {
        cb(null, []);
      });
    new PkjUtil().traverseDependencies(function (err, result) {
      assert.isNull(err);
      assert.equals(result, {});
      done();
    });
  });

  it("should pass error to callback when neither package.json nor node_modules exist", function (done) {
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("package.json")
      .returns(false);
    this.mockFs
      .expects("existsSync")
      .once()
      .withArgs("node_modules")
      .returns(false);
    const pkjUtil = new PkjUtil();
    pkjUtil.traverseDependencies(function (err) {
      assert.equals(
        err.message,
        "Either package.json file or node_modules directory must exist",
      );
      done();
    });
  });
});

// Fake filesystem: dirs map to entry names, files map to contents,
// links map a path to its real path, errors map a path to an error code.
function fakeFs(tree) {
  function fsError(code) {
    const err = new Error(code);
    err.code = code;
    return err;
  }
  sinon.stub(fs, "realpath").callsFake(function (path, cb) {
    if (tree.errors && tree.errors[path]) {
      cb(fsError(tree.errors[path]));
    } else {
      cb(null, (tree.links && tree.links[path]) || path);
    }
  });
  sinon.stub(fs, "readdir").callsFake(function (path, cb) {
    if (tree.errors && tree.errors[path]) {
      cb(fsError(tree.errors[path]));
    } else if (tree.dirs[path]) {
      cb(null, tree.dirs[path]);
    } else {
      cb(fsError(tree.files[path] !== undefined ? "ENOTDIR" : "ENOENT"));
    }
  });
  sinon.stub(fs, "readFile").callsFake(function (path, encoding, cb) {
    assert.equals(encoding, "utf8");
    if (tree.errors && tree.errors[path]) {
      cb(fsError(tree.errors[path]));
    } else if (tree.files[path] !== undefined) {
      cb(null, tree.files[path]);
    } else {
      cb(fsError("ENOENT"));
    }
  });
}

function pkgJson(name, version) {
  return JSON.stringify({ name: name, version: version });
}

describe("pkjutil - _readInstalled", function () {
  function names(pkgs) {
    return pkgs.map(function (pkg) {
      return pkg.name + "@" + pkg.version;
    });
  }

  afterEach(function () {
    sinon.restore();
  });

  it("should read root, top level, scoped, and nested packages when they are installed", function (done) {
    fakeFs({
      dirs: {
        "/app/node_modules": [".bin", ".package-lock.json", "a", "@scope"],
        "/app/node_modules/@scope": ["b", ".hidden"],
        "/app/node_modules/a/node_modules": ["c"],
      },
      files: {
        "/app/package.json": pkgJson("app", "1.0.0"),
        "/app/node_modules/a/package.json": pkgJson("a", "1.1.0"),
        "/app/node_modules/@scope/b/package.json": pkgJson("@scope/b", "2.0.0"),
        "/app/node_modules/a/node_modules/c/package.json": pkgJson(
          "c",
          "3.0.0",
        ),
      },
    });
    new PkjUtil()._readInstalled("/app", function (err, pkgs) {
      assert.isNull(err);
      assert.equals(names(pkgs), [
        "app@1.0.0",
        "a@1.1.0",
        "c@3.0.0",
        "@scope/b@2.0.0",
      ]);
      done();
    });
  });

  it("should read a package once when it is reachable via a symlink", function (done) {
    fakeFs({
      dirs: {
        "/app/node_modules": ["a", "b"],
        "/app/node_modules/b/node_modules": ["a"],
      },
      links: {
        "/app/node_modules/b/node_modules/a": "/app/node_modules/a",
      },
      files: {
        "/app/package.json": pkgJson("app", "1.0.0"),
        "/app/node_modules/a/package.json": pkgJson("a", "1.0.0"),
        "/app/node_modules/b/package.json": pkgJson("b", "1.0.0"),
      },
    });
    new PkjUtil()._readInstalled("/app", function (err, pkgs) {
      assert.isNull(err);
      assert.equals(names(pkgs), ["app@1.0.0", "a@1.0.0", "b@1.0.0"]);
      done();
    });
  });

  it("should skip directories and files without package.json when they are in node_modules", function (done) {
    fakeFs({
      dirs: {
        "/app/node_modules": ["nopkg", "somefile", "a"],
        "/app/node_modules/nopkg": [],
      },
      files: {
        "/app/node_modules/somefile": "not a package",
        "/app/node_modules/a/package.json": pkgJson("a", "1.0.0"),
      },
    });
    new PkjUtil()._readInstalled("/app", function (err, pkgs) {
      assert.isNull(err);
      assert.equals(names(pkgs), ["a@1.0.0"]);
      done();
    });
  });

  it("should pass error to callback when a package.json contains invalid JSON", function (done) {
    fakeFs({
      dirs: { "/app/node_modules": ["a"] },
      files: {
        "/app/package.json": pkgJson("app", "1.0.0"),
        "/app/node_modules/a/package.json": '{"name": ',
      },
    });
    new PkjUtil()._readInstalled("/app", function (err, pkgs) {
      assert.match(
        err.message,
        /^Unable to parse \/app\/node_modules\/a\/package.json: /,
      );
      assert.isUndefined(pkgs);
      done();
    });
  });

  it("should pass error to callback when reading node_modules fails", function (done) {
    fakeFs({
      dirs: {},
      files: { "/app/package.json": pkgJson("app", "1.0.0") },
      errors: { "/app/node_modules": "EACCES" },
    });
    new PkjUtil()._readInstalled("/app", function (err) {
      assert.equals(err.code, "EACCES");
      done();
    });
  });

  it("should pass error to callback when reading a scope directory fails", function (done) {
    fakeFs({
      dirs: { "/app/node_modules": ["@scope"] },
      files: { "/app/package.json": pkgJson("app", "1.0.0") },
      errors: { "/app/node_modules/@scope": "EACCES" },
    });
    new PkjUtil()._readInstalled("/app", function (err) {
      assert.equals(err.code, "EACCES");
      done();
    });
  });

  it("should pass error to callback when reading a package.json fails", function (done) {
    fakeFs({
      dirs: {},
      files: {},
      errors: { "/app/package.json": "EACCES" },
    });
    new PkjUtil()._readInstalled("/app", function (err) {
      assert.equals(err.code, "EACCES");
      done();
    });
  });

  it("should pass error to callback when resolving a real path fails", function (done) {
    fakeFs({
      dirs: {},
      files: {},
      errors: { "/app": "ELOOP" },
    });
    new PkjUtil()._readInstalled("/app", function (err) {
      assert.equals(err.code, "ELOOP");
      done();
    });
  });
});
describe("pkjutil - upgradeVersion", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should pass error to callback when an error occurs while reading package file", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, new Error("some error"));
    this.pkjUtil.upgradeVersion(null, function (err, pkg) {
      assert.equals(err.message, "some error");
      assert.isUndefined(pkg);
      done();
    });
  });

  it("should pass error to callback and not write package file when package file contains invalid JSON", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version": "9.8.1",}');
    this.mockFs.expects("writeFile").never();
    this.pkjUtil.upgradeVersion(null, function (err, pkg) {
      assert.match(err.message, /^Unable to parse package.json: /);
      assert.isUndefined(pkg);
      done();
    });
  });

  it("should write package file with trailing newline when upgrading version", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        sinon.match(function (data) {
          return data.endsWith("}\n");
        }, "ends with trailing newline"),
      )
      .callsArgWith(2, null);
    this.pkjUtil.upgradeVersion(null, function (err, pkg) {
      assert.isNull(err);
      done();
    });
  });

  it("should pass error to callback when an error occurs while writing package file", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", '{\n  "version": "9.8.2"\n}\n')
      .callsArgWith(2, new Error("some error"));
    this.pkjUtil.upgradeVersion(null, function (err, pkg) {
      assert.equals(err.message, "some error");
      assert.equals(pkg.version, "9.8.2");
      done();
    });
  });

  it("should upgrade patch number when type is not specified", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", '{\n  "version": "9.8.2"\n}\n')
      .callsArgWith(2, null);
    this.pkjUtil.upgradeVersion(null, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.version, "9.8.2");
      done();
    });
  });

  it("should upgrade patch number when type is patch", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", '{\n  "version": "9.8.2"\n}\n')
      .callsArgWith(2, null);
    this.pkjUtil.upgradeVersion("patch", function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.version, "9.8.2");
      done();
    });
  });

  it("should upgrade minor number and reset patch to 0 when type is minor", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", '{\n  "version": "9.9.0"\n}\n')
      .callsArgWith(2, null);
    this.pkjUtil.upgradeVersion("minor", function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.version, "9.9.0");
      done();
    });
  });

  it("should upgrade major number and reset minor and patch to 0 when type is major", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", '{\n  "version": "10.0.0"\n}\n')
      .callsArgWith(2, null);
    this.pkjUtil.upgradeVersion("major", function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.version, "10.0.0");
      done();
    });
  });

  it("should keep prerelease detail when upgrading a version", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"version":"9.8.1-pre"}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", '{\n  "version": "9.8.2-pre"\n}\n')
      .callsArgWith(2, null);
    this.pkjUtil.upgradeVersion(null, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.version, "9.8.2-pre");
      done();
    });
  });
});

describe("pkjutil - upgradeDependencies", function () {
  beforeEach(function () {
    this.mockConsole = sinon.mock(console);
    this.mockFs = sinon.mock(fs);
    this.pkjUtil = new PkjUtil();
  });

  afterEach(function () {
    try {
      this.mockConsole.verify();
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  it("should set all deps to latest version and log messages", function (done) {
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - upgraded to %s",
        "dep1".green,
        "dependencies",
        "0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - upgraded to %s",
        "dep1".green,
        "devDependencies",
        "0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - already latest %s",
        "dep2".grey,
        "dependencies",
        "0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - already latest %s",
        "dep2".grey,
        "peerDependencies",
        "0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - already latest %s",
        "dep2".grey,
        "optDependencies",
        "0.0.2",
      );

    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies":{"dep1":"0.0.1","dep2":"0.0.2"},"devDependencies":{"dep1":"0.0.1"},"peerDependencies":{"dep2":"0.0.2"},"optDependencies":{"dep2":"0.0.2"}}',
      );
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        '{\n  "dependencies": {\n    "dep1": "0.0.2",\n    "dep2": "0.0.2"\n  },\n  "devDependencies": {\n    "dep1": "0.0.2"\n  },\n  "peerDependencies": {\n    "dep2": "0.0.2"\n  },\n  "optDependencies": {\n    "dep2": "0.0.2"\n  }\n}\n',
      )
      .callsArgWith(2, null);

    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        let body;
        if (url === "https://registry.npmjs.org/dep1/latest") {
          body = '{"version":"0.0.2"}';
        } else if (url === "https://registry.npmjs.org/dep2/latest") {
          body = '{"version":"0.0.2"}';
        }
        cb(null, body);
      });

    this.pkjUtil.upgradeDependencies(null, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "0.0.2");
      assert.equals(pkg.dependencies.dep2, "0.0.2");
      done();
    });
  });

  it("should pass error to callback when upgrade dependencies fail", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies":{"dep1":"0.0.1","dep2":"0.0.2"}}',
      );

    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(new Error("some error"));
      });

    this.pkjUtil.upgradeDependencies(null, function (err) {
      assert.equals(err.message, "some error");
      done();
    });
  });

  it("should pass error to callback when registry response is not valid JSON", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"dependencies":{"dep1":"0.0.1"}}');
    this.mockFs.expects("writeFile").never();

    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, "<html>not json</html>");
      });

    this.pkjUtil.upgradeDependencies(null, function (err) {
      assert.match(
        err.message,
        /^Unable to parse registry response for dep1: /,
      );
      done();
    });
  });

  it("should add trailing slash when custom registry does not have trailing slash", function (done) {
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - upgraded to %s",
        "dep1".green,
        "dependencies",
        "0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - already latest %s",
        "dep2".grey,
        "dependencies",
        "0.0.2",
      );

    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies":{"dep1":"0.0.1","dep2":"0.0.2"}}',
      );
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        '{\n  "dependencies": {\n    "dep1": "0.0.2",\n    "dep2": "0.0.2"\n  }\n}\n',
      )
      .callsArgWith(2, null);

    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        let body;
        if (url === "http://someregistry/dep1/latest") {
          body = '{"version":"0.0.2"}';
        } else if (url === "http://someregistry/dep2/latest") {
          body = '{"version":"0.0.2"}';
        }
        cb(null, body);
      });

    this.pkjUtil.upgradeDependencies(
      { registry: "http://someregistry" },
      function (err, pkg) {
        assert.isNull(err);
        assert.equals(pkg.dependencies.dep1, "0.0.2");
        assert.equals(pkg.dependencies.dep2, "0.0.2");
        done();
      },
    );
  });

  it("should keep version range", function (done) {
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - upgraded to %s",
        "dep1".green,
        "dependencies",
        ">=0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - already latest %s",
        "dep2".grey,
        "dependencies",
        "~0.0.2",
      );

    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(
        1,
        null,
        '{"dependencies":{"dep1":">=0.0.1","dep2":"~0.0.2"}}',
      );
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        '{\n  "dependencies": {\n    "dep1": ">=0.0.2",\n    "dep2": "~0.0.2"\n  }\n}\n',
      )
      .callsArgWith(2, null);

    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        let body;
        if (url === "https://registry.npmjs.org/dep1/latest") {
          body = '{"version":"0.0.2"}';
        } else if (url === "https://registry.npmjs.org/dep2/latest") {
          body = '{"version":"0.0.2"}';
        }
        cb(null, body);
      });

    this.pkjUtil.upgradeDependencies(null, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, ">=0.0.2");
      assert.equals(pkg.dependencies.dep2, "~0.0.2");
      done();
    });
  });

  it("should upgrade wildcards to latest version", function (done) {
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - upgraded to %s",
        "dep1".green,
        "dependencies",
        "0.0.2",
      );
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs(
        "%s - %s - upgraded to %s",
        "dep2".green,
        "dependencies",
        "0.0.2",
      );

    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"dependencies":{"dep1":"1.x.x","dep2":"*"}}');
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        '{\n  "dependencies": {\n    "dep1": "0.0.2",\n    "dep2": "0.0.2"\n  }\n}\n',
      )
      .callsArgWith(2, null);

    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        let body;
        if (url === "https://registry.npmjs.org/dep1/latest") {
          body = '{"version":"0.0.2"}';
        } else if (url === "https://registry.npmjs.org/dep2/latest") {
          body = '{"version":"0.0.2"}';
        }
        cb(null, body);
      });

    this.pkjUtil.upgradeDependencies(null, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "0.0.2");
      assert.equals(pkg.dependencies.dep2, "0.0.2");
      done();
    });
  });

  it("should do nothing when package.json does not specify dependencies, devDependencies, peerDependencies field", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, "{}");
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", "{}\n")
      .callsArgWith(2, null);

    this.pkjUtil.upgradeDependencies(null, function (err, pkg) {
      assert.isNull(err);
      assert.isUndefined(pkg.dependencies);
      assert.isUndefined(pkg.devDependencies);
      assert.isUndefined(pkg.peerDependencies);
      done();
    });
  });
});

describe("pkjutil - upgradeDependencies level", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
    this.log = sinon.stub(console, "log");
    this.pkjUtil = new PkjUtil();
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  function readPackage(mockFs, dependencies) {
    mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, JSON.stringify({ dependencies: dependencies }));
    mockFs.expects("writeFile").once().callsArgWith(2, null);
  }

  function registry(versions, latest) {
    const metadata = { versions: {} };
    versions.forEach(function (version) {
      metadata.versions[version] = {};
    });
    if (latest) {
      metadata["dist-tags"] = { latest: latest };
    }
    return JSON.stringify(metadata);
  }

  it("should upgrade to latest version with the same major number when level is minor", function (done) {
    readPackage(this.mockFs, { dep1: "^1.2.3" });
    const httpGet = sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(
          null,
          registry(
            ["1.2.3", "1.4.0", "1.6.0", "1.7.0-beta.1", "2.0.0"],
            "2.0.0",
          ),
        );
      });
    const log = this.log;
    this.pkjUtil.upgradeDependencies({ level: "minor" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "^1.6.0");
      assert.equals(
        httpGet.firstCall.args[0],
        "https://registry.npmjs.org/dep1",
      );
      assert.equals(httpGet.firstCall.args[1], {
        Accept: "application/vnd.npm.install-v1+json",
      });
      assert.isTrue(
        log.calledWithExactly(
          "%s - %s - upgraded to %s",
          "dep1".green,
          "dependencies",
          "^1.6.0",
        ),
      );
      done();
    });
  });

  it("should upgrade to latest version with the same major and minor numbers when level is patch", function (done) {
    readPackage(this.mockFs, { dep1: "~1.2.3" });
    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, registry(["1.2.3", "1.2.5", "1.3.0"]));
      });
    this.pkjUtil.upgradeDependencies({ level: "patch" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "~1.2.5");
      done();
    });
  });

  it("should not upgrade to version newer than the latest dist-tag", function (done) {
    readPackage(this.mockFs, { dep1: "1.2.3" });
    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, registry(["1.2.3", "1.3.0", "1.4.0"], "1.3.0"));
      });
    this.pkjUtil.upgradeDependencies({ level: "minor" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "1.3.0");
      done();
    });
  });

  it("should keep version when it is already the latest within the level", function (done) {
    readPackage(this.mockFs, { dep1: "1.2.3" });
    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, registry(["1.2.3", "1.3.0", "2.0.0"], "2.0.0"));
      });
    const log = this.log;
    this.pkjUtil.upgradeDependencies({ level: "patch" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "1.2.3");
      assert.isTrue(
        log.calledWithExactly(
          "%s - %s - already latest %s",
          "dep1".grey,
          "dependencies",
          "1.2.3",
        ),
      );
      done();
    });
  });

  it("should keep version when no published version is within the level", function (done) {
    readPackage(this.mockFs, { dep1: "3.0.0" });
    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, registry(["1.0.0", "2.0.0", "not-a-version"]));
      });
    this.pkjUtil.upgradeDependencies({ level: "minor" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "3.0.0");
      done();
    });
  });

  it("should skip dependency without numeric version when level is minor", function (done) {
    readPackage(this.mockFs, { dep1: "latest" });
    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, registry(["1.0.0"], "1.0.0"));
      });
    const log = this.log;
    this.pkjUtil.upgradeDependencies({ level: "minor" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "latest");
      assert.isTrue(
        log.calledWithExactly(
          "%s - %s - skipped %s, not a version number",
          "dep1".grey,
          "dependencies",
          "latest",
        ),
      );
      done();
    });
  });

  it("should not write package.json when dry run is enabled", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .withArgs("package.json")
      .callsArgWith(1, null, '{"dependencies":{"dep1":"1.0.0"}}');
    this.mockFs.expects("writeFile").never();
    sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, '{"version":"2.0.0"}');
      });
    this.pkjUtil.upgradeDependencies({ dryRun: true }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "2.0.0");
      done();
    });
  });

  it("should keep excluded dependencies without requesting the registry", function (done) {
    readPackage(this.mockFs, { dep1: "1.0.0", dep2: "1.0.0" });
    const httpGet = sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, '{"version":"2.0.0"}');
      });
    const log = this.log;
    this.pkjUtil.upgradeDependencies(
      { exclude: ["dep1"] },
      function (err, pkg) {
        assert.isNull(err);
        assert.equals(pkg.dependencies, { dep1: "1.0.0", dep2: "2.0.0" });
        assert.equals(httpGet.callCount, 1);
        assert.equals(
          httpGet.firstCall.args[0],
          "https://registry.npmjs.org/dep2/latest",
        );
        assert.isTrue(
          log.calledWithExactly(
            "%s - %s - excluded, kept %s",
            "dep1".grey,
            "dependencies",
            "1.0.0",
          ),
        );
        done();
      },
    );
  });

  it("should request latest version without headers when level is major", function (done) {
    readPackage(this.mockFs, { dep1: "^1.2.3" });
    const httpGet = sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        cb(null, '{"version":"2.0.0"}');
      });
    this.pkjUtil.upgradeDependencies({ level: "major" }, function (err, pkg) {
      assert.isNull(err);
      assert.equals(pkg.dependencies.dep1, "^2.0.0");
      assert.equals(
        httpGet.firstCall.args[0],
        "https://registry.npmjs.org/dep1/latest",
      );
      assert.equals(httpGet.firstCall.args[1], {});
      done();
    });
  });
});

describe("pkjutil - _httpGet", function () {
  beforeEach(function () {
    this.pkjUtil = new PkjUtil();
  });

  afterEach(function () {
    sinon.restore();
  });

  function response(status, body) {
    return {
      status: status,
      text: function () {
        return Promise.resolve(body);
      },
    };
  }

  it("should pass response body to callback when status code is 200", function (done) {
    const stub = sinon
      .stub(globalThis, "fetch")
      .resolves(response(200, '{"version":"1.2.3"}'));
    this.pkjUtil._httpGet(
      "https://someregistry/dep1/latest",
      function (err, body) {
        assert.isNull(err);
        assert.equals(body, '{"version":"1.2.3"}');
        assert.equals(
          stub.firstCall.args[0],
          "https://someregistry/dep1/latest",
        );
        assert.equals(stub.firstCall.args[1].headers, {});
        assert.isTrue(stub.firstCall.args[1].signal instanceof AbortSignal);
        done();
      },
    );
  });

  it("should send request headers without modifying them", function (done) {
    const stub = sinon.stub(globalThis, "fetch").resolves(response(200, "{}"));
    const headers = { Accept: "application/json" };
    this.pkjUtil._httpGet(
      "https://user:pass@someregistry/dep1",
      headers,
      function (err) {
        assert.isNull(err);
        assert.equals(stub.firstCall.args[1].headers, {
          Accept: "application/json",
          Authorization: "Basic dXNlcjpwYXNz",
        });
        assert.equals(headers, { Accept: "application/json" });
        done();
      },
    );
  });

  it("should pass error with status code and body to callback when status code is not 200", function (done) {
    sinon.stub(globalThis, "fetch").resolves(response(404, "Not found"));
    this.pkjUtil._httpGet(
      "https://someregistry/dep1/latest",
      function (err, body) {
        assert.equals(
          err.message,
          "Unexpected status code: 404\nResponse body:\nNot found",
        );
        assert.isUndefined(body);
        done();
      },
    );
  });

  it("should pass error cause to callback when fetch fails with a network error", function (done) {
    const cause = new Error("getaddrinfo ENOTFOUND someregistry");
    const err = new TypeError("fetch failed");
    err.cause = cause;
    sinon.stub(globalThis, "fetch").rejects(err);
    this.pkjUtil._httpGet("https://someregistry/dep1/latest", function (err) {
      assert.equals(err.message, "getaddrinfo ENOTFOUND someregistry");
      done();
    });
  });

  it("should pass error to callback when fetch fails without a cause", function (done) {
    sinon.stub(globalThis, "fetch").rejects(new Error("some error"));
    this.pkjUtil._httpGet("https://someregistry/dep1/latest", function (err) {
      assert.equals(err.message, "some error");
      done();
    });
  });

  it("should send credentials as basic authorization header when URL contains credentials", function (done) {
    const stub = sinon.stub(globalThis, "fetch").resolves(response(200, "{}"));
    this.pkjUtil._httpGet(
      "http://some%40user:some%3Apass@someregistry:8080/dep1/latest",
      function (err) {
        assert.isNull(err);
        assert.equals(
          stub.firstCall.args[0],
          "http://someregistry:8080/dep1/latest",
        );
        assert.equals(stub.firstCall.args[1].headers, {
          Authorization:
            "Basic " + Buffer.from("some@user:some:pass").toString("base64"),
        });
        done();
      },
    );
  });

  it("should call back only once when callback throws an error", function (done) {
    sinon.stub(globalThis, "fetch").resolves(response(200, "{}"));
    let calls = 0;
    const listeners = process.listeners("uncaughtException");
    process.removeAllListeners("uncaughtException");
    process.once("uncaughtException", function (err) {
      listeners.forEach(function (listener) {
        process.on("uncaughtException", listener);
      });
      assert.equals(err.message, "callback error");
      setImmediate(function () {
        assert.equals(calls, 1);
        done();
      });
    });
    this.pkjUtil._httpGet("https://someregistry/dep1/latest", function () {
      calls++;
      throw new Error("callback error");
    });
  });
});

describe("pkjutil - removeDependencies", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  const PKG =
    '{"name":"a","dependencies":{"x":"1.0.0","y":"2.0.0"},"devDependencies":{"m":"1.0.0"},"peerDependencies":{"x":"^1.0.0"},"peerDependenciesMeta":{"x":{"optional":true}},"optionalDependencies":{"o":"1.0.0"}}';

  it("should remove dependencies from every type and remove types left empty", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        JSON.stringify(
          {
            name: "a",
            dependencies: { y: "2.0.0" },
            optionalDependencies: { o: "1.0.0" },
          },
          null,
          2,
        ) + "\n",
      )
      .callsArgWith(2, null);
    new PkjUtil().removeDependencies(["x", "m"], function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "x - dependencies - removed",
        "x - peerDependencies - removed",
        "x - peerDependenciesMeta - removed",
        "m - devDependencies - removed",
      ]);
      done();
    });
  });

  it("should remove optional dependencies", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs.expects("writeFile").once().callsArgWith(2, null);
    new PkjUtil().removeDependencies(["o"], function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, ["o - optionalDependencies - removed"]);
      done();
    });
  });

  it("should pass error to callback without writing package.json when any name is not a dependency", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs.expects("writeFile").never();
    new PkjUtil().removeDependencies(
      ["y", "nope", "name"],
      function (err, messages) {
        assert.equals(err.message, "nope, name is not a dependency");
        assert.isUndefined(messages);
        done();
      },
    );
  });

  it("should pass error to callback when no name is specified", function (done) {
    this.mockFs.expects("readFile").never();
    new PkjUtil().removeDependencies([], function (err, messages) {
      assert.equals(err.message, "No dependency name specified");
      assert.isUndefined(messages);
      done();
    });
  });
});

describe("pkjutil - setField", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  const PKG = '{"name":"a","scripts":{"test":"mocha"},"private":true}';

  function expectWrite(mockFs, pkg) {
    mockFs
      .expects("writeFile")
      .once()
      .withArgs("package.json", JSON.stringify(pkg, null, 2) + "\n")
      .callsArgWith(2, null);
  }

  it("should parse value as JSON and set a new nested field", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    expectWrite(this.mockFs, {
      name: "a",
      scripts: { test: "mocha" },
      private: true,
      exports: { "./a.js": { import: ["x", 1] } },
    });
    new PkjUtil().setField(
      'exports["./a.js"].import',
      '["x",1]',
      null,
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, ['exports["./a.js"].import - set to ["x",1]']);
        done();
      },
    );
  });

  it("should use value as a string when it is not valid JSON and change the existing field", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    expectWrite(this.mockFs, {
      name: "a",
      scripts: { test: "mocha --recursive" },
      private: true,
    });
    new PkjUtil().setField(
      "scripts.test",
      "mocha --recursive",
      {},
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, [
          'scripts.test - changed "mocha" to "mocha --recursive"',
        ]);
        done();
      },
    );
  });

  it("should use value as a string when string option is set", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs.expects("writeFile").once().callsArgWith(2, null);
    new PkjUtil().setField(
      "private",
      "true",
      { string: true },
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, ['private - changed true to "true"']);
        done();
      },
    );
  });

  it("should report unchanged value without writing package.json on dry run", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, PKG);
    this.mockFs.expects("writeFile").never();
    new PkjUtil().setField(
      "private",
      "true",
      { dryRun: true },
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, ["private - unchanged true"]);
        done();
      },
    );
  });

  it("should pass error to callback when package.json can't be read", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(1, new Error("someerror"));
    new PkjUtil().setField("a", "1", null, function (err, messages) {
      assert.equals(err.message, "someerror");
      assert.isUndefined(messages);
      done();
    });
  });

  it("should pass error to callback when field path is invalid", function (done) {
    this.mockFs.expects("readFile").never();
    const pkjUtil = new PkjUtil();
    pkjUtil.setField("", "1", null, function (err) {
      assert.equals(err.message, "Invalid field path: ");
      pkjUtil.setField("a..b", "1", null, function (err) {
        assert.equals(err.message, "Invalid field path: a..b");
        done();
      });
    });
  });

  it("should pass error to callback when field path reaches the object prototype", function (done) {
    this.mockFs.expects("readFile").never();
    new PkjUtil().setField("a.__proto__.b", "1", null, function (err) {
      assert.equals(err.message, "Unsafe field path: a.__proto__.b");
      done();
    });
  });
});

describe("pkjutil - applyTemplate", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  const PKG =
    '{"name":"a","scripts":{"test":"mocha"},"keywords":["x"],"repository":"some/repo"}';
  const TEMPLATE =
    '{"license":"MIT","scripts":{"test":"mocha --recursive","lint":"eslint"},"keywords":["y"],"repository":{"type":"git"},"name":"a"}';

  it("should deep merge objects and replace other values", function (done) {
    this.mockFs
      .expects("readFile")
      .withArgs("template.json")
      .once()
      .callsArgWith(1, null, TEMPLATE);
    this.mockFs
      .expects("readFile")
      .withArgs("package.json")
      .once()
      .callsArgWith(1, null, PKG);
    this.mockFs
      .expects("writeFile")
      .once()
      .withArgs(
        "package.json",
        JSON.stringify(
          {
            name: "a",
            scripts: { test: "mocha --recursive", lint: "eslint" },
            keywords: ["y"],
            repository: { type: "git" },
            license: "MIT",
          },
          null,
          2,
        ) + "\n",
      )
      .callsArgWith(2, null);
    new PkjUtil().applyTemplate(
      "template.json",
      null,
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, [
          'license - set to "MIT"',
          'scripts.test - changed "mocha" to "mocha --recursive"',
          'scripts.lint - set to "eslint"',
          'keywords - changed ["x"] to ["y"]',
          'repository - changed "some/repo" to {"type":"git"}',
          'name - unchanged "a"',
        ]);
        done();
      },
    );
  });

  it("should keep existing fields without writing package.json on dry run", function (done) {
    this.mockFs
      .expects("readFile")
      .withArgs("template.json")
      .once()
      .callsArgWith(1, null, TEMPLATE);
    this.mockFs
      .expects("readFile")
      .withArgs("package.json")
      .once()
      .callsArgWith(1, null, PKG);
    this.mockFs.expects("writeFile").never();
    new PkjUtil().applyTemplate(
      "template.json",
      { keepExisting: true, dryRun: true },
      function (err, messages) {
        assert.isNull(err);
        assert.equals(messages, [
          'license - set to "MIT"',
          'scripts.test - kept "mocha"',
          'scripts.lint - set to "eslint"',
          'keywords - kept ["x"]',
          'repository - kept "some/repo"',
          'name - kept "a"',
        ]);
        done();
      },
    );
  });

  it("should pass error to callback when package.json can't be read", function (done) {
    this.mockFs
      .expects("readFile")
      .withArgs("template.json")
      .once()
      .callsArgWith(1, null, TEMPLATE);
    this.mockFs
      .expects("readFile")
      .withArgs("package.json")
      .once()
      .callsArgWith(1, new Error("someerror"));
    new PkjUtil().applyTemplate(
      "template.json",
      null,
      function (err, messages) {
        assert.equals(err.message, "someerror");
        assert.isUndefined(messages);
        done();
      },
    );
  });

  it("should pass error to callback when template can't be read", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(1, new Error("someerror"));
    new PkjUtil().applyTemplate("template.json", null, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when template is not a JSON object", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, '["a"]');
    new PkjUtil().applyTemplate("template.json", null, function (err) {
      assert.equals(err.message, "template.json must be a JSON object");
      done();
    });
  });

  it("should pass error to callback when a template field reaches the object prototype", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(
        1,
        null,
        '{"a":"b","c":{"d":1},"scripts":{"x.y":{"__proto__":{"polluted":true}}}}',
      );
    new PkjUtil().applyTemplate("template.json", null, function (err) {
      assert.equals(err.message, 'Unsafe field path: scripts["x.y"].__proto__');
      assert.isUndefined({}.polluted);
      done();
    });
  });
});

describe("pkjutil - diff", function () {
  beforeEach(function () {
    this.mockFs = sinon.mock(fs);
  });

  afterEach(function () {
    try {
      this.mockFs.verify();
    } finally {
      sinon.restore();
    }
  });

  function enoent() {
    const err = new Error("ENOENT: no such file or directory");
    err.code = "ENOENT";
    return err;
  }

  it("should list added, removed, and changed fields when comparing two files", function (done) {
    this.mockFs
      .expects("readFile")
      .withArgs("a.json")
      .once()
      .callsArgWith(1, null, '{"a":1,"d":{"x":1,"y":[1],"r":"o"},"g":true}');
    this.mockFs
      .expects("readFile")
      .withArgs("b.json")
      .once()
      .callsArgWith(
        1,
        null,
        '{"a":2,"d":{"x":1,"y":[2],"./z":"n"},"g":true,"n":null}',
      );
    PkjUtil.diff("a.json", "b.json", function (err, changes) {
      assert.isNull(err);
      assert.equals(changes, [
        { change: "changed", path: "a", from: 1, to: 2 },
        { change: "changed", path: "d.y", from: [1], to: [2] },
        { change: "removed", path: "d.r", from: "o" },
        { change: "added", path: 'd["./z"]', to: "n" },
        { change: "added", path: "n", to: null },
      ]);
      done();
    });
  });

  it("should read a git revision and path using git show when there is no such file", function (done) {
    this.mockFs
      .expects("readFile")
      .withArgs("HEAD:package.json")
      .once()
      .callsArgWith(1, enoent());
    this.mockFs
      .expects("readFile")
      .withArgs("package.json")
      .once()
      .callsArgWith(1, null, '{"version":"1.0.1"}');
    sinon
      .stub(child_process, "execFile")
      .callsFake(function (bin, args, opts, cb) {
        assert.equals(bin, "git");
        assert.equals(args, ["show", "HEAD:package.json"]);
        cb(null, '{"version":"1.0.0"}', "");
      });
    PkjUtil.diff("HEAD:package.json", "package.json", function (err, changes) {
      assert.isNull(err);
      assert.equals(changes, [
        { change: "changed", path: "version", from: "1.0.0", to: "1.0.1" },
      ]);
      done();
    });
  });

  it("should pass git error message to callback when git show fails", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, enoent());
    sinon
      .stub(child_process, "execFile")
      .callsArgWith(3, new Error("someerror"), "", "fatal: invalid object\n");
    PkjUtil.diff("nope:package.json", "b.json", function (err, changes) {
      assert.equals(err.message, "fatal: invalid object");
      assert.isUndefined(changes);
      done();
    });
  });

  it("should pass error to callback when git show fails without error output", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, enoent());
    sinon
      .stub(child_process, "execFile")
      .callsArgWith(3, new Error("someerror"), "", "");
    PkjUtil.diff("nope:package.json", "b.json", function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when git show output is not valid JSON", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, enoent());
    sinon.stub(child_process, "execFile").callsArgWith(3, null, "{", "");
    PkjUtil.diff("HEAD:a.js", "b.json", function (err) {
      assert.match(err.message, /^Unable to parse HEAD:a.js: /);
      done();
    });
  });

  it("should pass error to callback without running git when file does not exist and is not a git revision and path", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, enoent());
    const execFile = sinon.stub(child_process, "execFile");
    PkjUtil.diff("--output=x:y", "b.json", function (err) {
      assert.equals(err.code, "ENOENT");
      assert.equals(execFile.callCount, 0);
      done();
    });
  });

  it("should pass error to callback when file can't be read", function (done) {
    this.mockFs
      .expects("readFile")
      .once()
      .callsArgWith(1, new Error("someerror"));
    PkjUtil.diff("a:b", "b.json", function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });

  it("should pass error to callback when JSON is not an object", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, null, "[1]");
    PkjUtil.diff("a.json", "b.json", function (err) {
      assert.equals(err.message, "a.json must be a JSON object");
      done();
    });
  });

  it("should pass error to callback when git show output is not a JSON object", function (done) {
    this.mockFs.expects("readFile").once().callsArgWith(1, enoent());
    sinon.stub(child_process, "execFile").callsArgWith(3, null, "null", "");
    PkjUtil.diff("HEAD:package.json", "b.json", function (err) {
      assert.equals(err.message, "HEAD:package.json must be a JSON object");
      done();
    });
  });
});

describe("pkjutil - _readInstalled dirs", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should map package directory paths to real paths and real paths to packages", function (done) {
    fakeFs({
      dirs: {
        "/app/node_modules": ["a", "b", "empty"],
        "/app/node_modules/b/node_modules": ["a"],
      },
      links: {
        "/app/node_modules/b/node_modules/a": "/app/node_modules/a",
      },
      files: {
        "/app/package.json": pkgJson("app", "1.0.0"),
        "/app/node_modules/a/package.json": pkgJson("a", "1.0.0"),
        "/app/node_modules/b/package.json": pkgJson("b", "1.0.0"),
      },
    });
    new PkjUtil()._readInstalled("/app", function (err, pkgs, dirs) {
      assert.isNull(err);
      assert.equals(dirs.paths, {
        "/app": "/app",
        "/app/node_modules/a": "/app/node_modules/a",
        "/app/node_modules/b": "/app/node_modules/b",
        "/app/node_modules/b/node_modules/a": "/app/node_modules/a",
        "/app/node_modules/empty": "/app/node_modules/empty",
      });
      assert.equals(Object.keys(dirs.packages), [
        "/app",
        "/app/node_modules/a",
        "/app/node_modules/b",
      ]);
      assert.equals(dirs.packages["/app/node_modules/b"].name, "b");
      done();
    });
  });
});

describe("pkjutil - _readGraph", function () {
  afterEach(function () {
    sinon.restore();
  });

  function edges(graph, dir) {
    return graph.nodes[dir].edges.map(function (edge) {
      return [edge.name, edge.type, edge.range, edge.dir];
    });
  }

  it("should resolve dependencies from nested, then ancestor node_modules directories", function (done) {
    fakeFs({
      dirs: {
        "/app/node_modules": ["a", "b", "@s"],
        "/app/node_modules/@s": ["c"],
        "/app/node_modules/a/node_modules": ["b"],
      },
      files: {
        "/app/package.json": JSON.stringify({
          name: "app",
          version: "1.0.0",
          dependencies: { a: "^1.0.0" },
          devDependencies: { "@s/c": "^1.0.0", a: "^9.0.0" },
          optionalDependencies: { gone: "^1.0.0" },
        }),
        "/app/node_modules/a/package.json": JSON.stringify({
          name: "a",
          version: "1.0.0",
          dependencies: { b: "^2.0.0", "@s/c": "^1.0.0" },
          devDependencies: { x: "^1.0.0" },
          peerDependencies: { missing: "^1.0.0" },
        }),
        "/app/node_modules/a/node_modules/b/package.json": pkgJson(
          "b",
          "2.0.0",
        ),
        "/app/node_modules/b/package.json": pkgJson("b", "1.0.0"),
        "/app/node_modules/@s/c/package.json": pkgJson("@s/c", "1.0.0"),
      },
    });
    new PkjUtil("/app/package.json")._readGraph(function (err, graph) {
      assert.isNull(err);
      assert.equals(graph.root, "/app");
      assert.equals(graph.pkgs.length, 5);
      assert.equals(edges(graph, "/app"), [
        ["a", "dependencies", "^1.0.0", "/app/node_modules/a"],
        ["@s/c", "devDependencies", "^1.0.0", "/app/node_modules/@s/c"],
        ["gone", "optionalDependencies", "^1.0.0", null],
      ]);
      assert.equals(edges(graph, "/app/node_modules/a"), [
        ["b", "dependencies", "^2.0.0", "/app/node_modules/a/node_modules/b"],
        ["@s/c", "dependencies", "^1.0.0", "/app/node_modules/@s/c"],
        ["missing", "peerDependencies", "^1.0.0", null],
      ]);
      assert.equals(edges(graph, "/app/node_modules/b"), []);
      done();
    });
  });

  it("should pass error to callback when root package.json does not exist", function (done) {
    fakeFs({ dirs: { "/app/node_modules": [] }, files: {} });
    new PkjUtil("/app/package.json")._readGraph(function (err) {
      assert.equals(err.message, "Unable to find /app/package.json");
      done();
    });
  });

  it("should pass error to callback when installed packages can't be read", function (done) {
    sinon
      .stub(PkjUtil.prototype, "_readInstalled")
      .callsArgWith(1, new Error("someerror"));
    new PkjUtil()._readGraph(function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

// Graph for dependencyTree, whyDependency, and installedDuplicates:
// root -> a, b (dev), m (missing), o (missing optional)
// a -> c, b; b -> c, a (cycle back to a when reached via a); c -> c (self)
function stubGraph() {
  function node(name, version, edges) {
    return {
      pkg: { name: name, version: version },
      edges: edges.map(function (edge) {
        return { name: edge[0], type: edge[1], range: "^1", dir: edge[2] };
      }),
    };
  }
  const graph = {
    root: "/r",
    nodes: {
      "/r": node("r", "1.0.0", [
        ["a", "dependencies", "/a"],
        ["b", "devDependencies", "/b"],
        ["m", "dependencies", null],
        ["o", "optionalDependencies", null],
      ]),
      "/a": node("a", "1.0.0", [
        ["c", "dependencies", "/c"],
        ["b", "peerDependencies", "/b"],
      ]),
      "/b": node("b", "1.0.0", [
        ["c", "dependencies", "/b/c"],
        ["a", "dependencies", "/a"],
      ]),
      "/c": node("c", "1.0.0", [["c", "dependencies", "/c"]]),
      "/b/c": node("c", "0.9.0", []),
      "/unreached": node("c", "x", []),
    },
  };
  sinon.stub(PkjUtil.prototype, "_readGraph").callsArgWith(0, null, graph);
  return graph;
}

describe("pkjutil - dependencyTree", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should list direct dependencies only when depth is 0", function (done) {
    stubGraph();
    new PkjUtil().dependencyTree(0, function (err, tree) {
      assert.isNull(err);
      assert.equals(tree, {
        name: "r",
        version: "1.0.0",
        dependencies: [
          { type: "dependencies", name: "a", version: "1.0.0" },
          { type: "devDependencies", name: "b", version: "1.0.0" },
          { name: "m", type: "dependencies", range: "^1", missing: true },
        ],
      });
      done();
    });
  });

  it("should mark deduped and cycle dependencies", function (done) {
    stubGraph();
    new PkjUtil().dependencyTree(10, function (err, tree) {
      assert.isNull(err);
      const a = tree.dependencies[0];
      assert.equals(a.dependencies[0], {
        type: "dependencies",
        name: "c",
        version: "1.0.0",
        dependencies: [
          { name: "c", version: "1.0.0", type: "dependencies", cycle: true },
        ],
      });
      const b = a.dependencies[1];
      assert.equals(b.type, "peerDependencies");
      assert.equals(b.dependencies, [
        { type: "dependencies", name: "c", version: "0.9.0", dependencies: [] },
        { name: "a", version: "1.0.0", type: "dependencies", cycle: true },
      ]);
      assert.equals(tree.dependencies[1], {
        name: "b",
        version: "1.0.0",
        type: "devDependencies",
        deduped: true,
      });
      done();
    });
  });

  it("should pass error to callback when graph can't be read", function (done) {
    sinon
      .stub(PkjUtil.prototype, "_readGraph")
      .callsArgWith(0, new Error("someerror"));
    new PkjUtil().dependencyTree(0, function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

describe("pkjutil - whyDependency", function () {
  afterEach(function () {
    sinon.restore();
  });

  function labels(paths) {
    return paths.map(function (path) {
      return path
        .map(function (node) {
          return (
            node.name + "@" + node.version + (node.type ? ":" + node.type : "")
          );
        })
        .join(" > ");
    });
  }

  it("should list the dependency paths to each installed copy of the package", function (done) {
    stubGraph();
    new PkjUtil().whyDependency("c", function (err, result) {
      assert.isNull(err);
      assert.equals(labels(result.paths), [
        "r@1.0.0 > a@1.0.0:dependencies > c@1.0.0:dependencies",
        "r@1.0.0 > b@1.0.0:devDependencies > a@1.0.0:dependencies > c@1.0.0:dependencies",
        "r@1.0.0 > b@1.0.0:devDependencies > c@0.9.0:dependencies",
        "r@1.0.0 > a@1.0.0:dependencies > b@1.0.0:peerDependencies > c@0.9.0:dependencies",
      ]);
      assert.isFalse(result.truncated);
      done();
    });
  });

  it("should list the first 100 paths only when there are more", function (done) {
    const graph = { root: "/r", nodes: {} };
    const rootEdges = [];
    for (let i = 0; i < 101; i += 1) {
      rootEdges.push({ name: "p" + i, type: "dependencies", dir: "/p" + i });
      graph.nodes["/p" + i] = {
        pkg: { name: "p" + i, version: "1.0.0" },
        edges: [{ name: "t", type: "dependencies", dir: "/t" }],
      };
    }
    graph.nodes["/r"] = {
      pkg: { name: "r", version: "1.0.0" },
      edges: rootEdges,
    };
    graph.nodes["/t"] = { pkg: { name: "t", version: "1.0.0" }, edges: [] };
    sinon.stub(PkjUtil.prototype, "_readGraph").callsArgWith(0, null, graph);
    new PkjUtil().whyDependency("t", function (err, result) {
      assert.isNull(err);
      assert.equals(result.paths.length, 100);
      assert.isTrue(result.truncated);
      done();
    });
  });

  it("should pass error to callback when package is not installed", function (done) {
    stubGraph();
    new PkjUtil().whyDependency("r", function (err) {
      assert.equals(err.message, "r is not installed");
      done();
    });
  });

  it("should pass error to callback when graph can't be read", function (done) {
    sinon
      .stub(PkjUtil.prototype, "_readGraph")
      .callsArgWith(0, new Error("someerror"));
    new PkjUtil().whyDependency("a", function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

describe("pkjutil - installedDuplicates", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should list packages installed in more than one version sorted by version", function (done) {
    const graph = stubGraph();
    graph.nodes["/d1"] = { pkg: { name: "d", version: "10.0.0" }, edges: [] };
    graph.nodes["/d2"] = { pkg: { name: "d", version: "9.0.0" }, edges: [] };
    graph.nodes["/d3"] = { pkg: { name: "d", version: "9.0.0" }, edges: [] };
    graph.nodes["/r2"] = { pkg: { name: "r", version: "2.0.0" }, edges: [] };
    new PkjUtil().installedDuplicates(function (err, result) {
      assert.isNull(err);
      assert.equals(result, {
        c: ["0.9.0", "1.0.0", "x"],
        d: ["9.0.0", "10.0.0"],
      });
      done();
    });
  });

  it("should pass error to callback when graph can't be read", function (done) {
    sinon
      .stub(PkjUtil.prototype, "_readGraph")
      .callsArgWith(0, new Error("someerror"));
    new PkjUtil().installedDuplicates(function (err) {
      assert.equals(err.message, "someerror");
      done();
    });
  });
});

describe("pkjutil - _readPackage", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should pass error to callback when package.json is valid JSON but not an object", function (done) {
    const contents = ["null", "[]", '"a"', "1", "true"];
    const readFile = sinon.stub(fs, "readFile");
    contents.forEach(function (content, i) {
      readFile.onCall(i).callsArgWith(1, null, content);
    });
    let count = 0;
    contents.forEach(function () {
      new PkjUtil()._readPackage(function (err, pkg) {
        assert.equals(err.message, "package.json must be a JSON object");
        assert.isUndefined(pkg);
        count += 1;
        if (count === contents.length) {
          done();
        }
      });
    });
  });
});

describe("pkjutil - sorting fields named __proto__", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should keep a top level field named __proto__ when sorting fields", function (done) {
    sinon
      .stub(fs, "readFile")
      .callsArgWith(1, null, '{"__proto__":{"a":1},"name":"x"}');
    const writeFile = sinon.stub(fs, "writeFile").callsArgWith(2, null);
    new PkjUtil().sortFields(function (err) {
      assert.isNull(err);
      assert.equals(
        writeFile.firstCall.args[1],
        '{\n  "name": "x",\n  "__proto__": {\n    "a": 1\n  }\n}\n',
      );
      done();
    });
  });

  it("should keep a dependency named __proto__ when sorting dependencies", function (done) {
    sinon
      .stub(fs, "readFile")
      .callsArgWith(1, null, '{"dependencies":{"b":"1","__proto__":"2"}}');
    const writeFile = sinon.stub(fs, "writeFile").callsArgWith(2, null);
    new PkjUtil().sortDependencies("dependencies", function (err) {
      assert.isNull(err);
      assert.equals(
        Object.keys(JSON.parse(writeFile.firstCall.args[1]).dependencies),
        ["__proto__", "b"],
      );
      done();
    });
  });
});

describe("pkjutil - upgradeVersion with invalid version", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should pass error to callback without writing package.json when version is invalid or missing", function (done) {
    const readFile = sinon.stub(fs, "readFile");
    readFile.onCall(0).callsArgWith(1, null, '{"version":"1.x"}');
    readFile.onCall(1).callsArgWith(1, null, '{"name":"a"}');
    const writeFile = sinon.stub(fs, "writeFile");
    const pkjUtil = new PkjUtil();
    pkjUtil.upgradeVersion("patch", function (err, pkg) {
      assert.equals(err.message, 'Invalid version "1.x" in package.json');
      assert.isUndefined(pkg);
      pkjUtil.upgradeVersion("major", function (err) {
        assert.equals(err.message, "Invalid version undefined in package.json");
        assert.equals(writeFile.callCount, 0);
        done();
      });
    });
  });
});

describe("pkjutil - syncOverrides", function () {
  afterEach(function () {
    sinon.restore();
  });

  function advisory(id, range) {
    return {
      id: id,
      url: "https://github.com/advisories/GHSA-" + id + "-aaaa-bbbb",
      vulnerable_versions: range,
    };
  }

  // stub package.json, package-lock.json, registry metadata, and advisories
  function setup(pkg, lock, metadata, advisories) {
    const written = [];
    sinon.stub(fs, "readFile").callsFake(function (file, encoding, cb) {
      cb = cb || encoding;
      if (file === "package.json") {
        cb(null, JSON.stringify(pkg));
      } else if (lock instanceof Error) {
        cb(lock);
      } else {
        cb(null, typeof lock === "string" ? lock : JSON.stringify(lock));
      }
    });
    sinon.stub(fs, "writeFile").callsFake(function (file, data, cb) {
      written.push(JSON.parse(data));
      cb(null);
    });
    const httpGet = sinon
      .stub(PkjUtil.prototype, "_httpGet")
      .callsFake(function (url, headers, cb) {
        const name = decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));
        const versions = metadata[name];
        if (versions instanceof Error) {
          cb(versions);
        } else {
          cb(
            null,
            typeof versions === "string"
              ? versions
              : JSON.stringify({ versions: versions }),
          );
        }
      });
    const httpPost = sinon
      .stub(PkjUtil.prototype, "_httpPost")
      .callsFake(function (url, body, cb) {
        if (advisories instanceof Error) {
          cb(advisories);
        } else {
          cb(
            null,
            typeof advisories === "string"
              ? advisories
              : JSON.stringify(advisories),
          );
        }
      });
    return { written: written, httpGet: httpGet, httpPost: httpPost };
  }

  function versions(list, deprecated) {
    return _.fromPairs(
      list.map(function (version) {
        return [
          version,
          (deprecated || []).includes(version) ? { deprecated: "old" } : {},
        ];
      }),
    );
  }

  // a (direct) > b@1 > v and w, d (direct)
  const LOCK = {
    lockfileVersion: 3,
    packages: {
      "": { dependencies: { a: "^1.0.0", d: "^1.0.0" } },
      "node_modules/a": { version: "1.0.0", dependencies: { b: "^1.0.0" } },
      "node_modules/b": {
        version: "1.2.0",
        dependencies: { v: "^1.0.0", w: "^1.0.0" },
      },
      "node_modules/v": { version: "1.0.0" },
      "node_modules/w": { version: "1.0.0" },
      "node_modules/d": { version: "1.0.0" },
    },
  };
  const METADATA = {
    v: versions(["1.0.0", "1.1.0", "2.0.0", "2.1.0", "3.0.0-beta.1"]),
    w: versions(["1.0.0", "1.0.1"]),
    d: versions(["1.0.0", "1.1.0"]),
  };
  const ADVISORIES = {
    v: [advisory("1111", "<2.0.0")],
    w: [advisory("2222", "<1.0.1")],
    d: [advisory("3333", "<1.1.0")],
  };

  it("should add an override when the declared range has no fixed version", function (done) {
    const stubs = setup(
      { name: "x", dependencies: { a: "^1.0.0", d: "^1.0.0" } },
      LOCK,
      METADATA,
      ADVISORIES,
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "d - dependencies - 1.0.0 is vulnerable (GHSA-3333-aaaa-bbbb), upgrade it instead, a direct dependency is never overridden",
        "v - overrides.b@1 - added 2.1.0, fixes GHSA-1111-aaaa-bbbb",
        "w - b@1 - vulnerable (GHSA-2222-aaaa-bbbb), no override needed since the declared ranges have a fixed version, re-resolve w in package-lock.json",
        "Run npm install to update package-lock.json with the overrides",
      ]);
      assert.equals(stubs.written.length, 1);
      assert.equals(stubs.written[0].overrides, { "b@1": { v: "2.1.0" } });
      assert.equals(stubs.written[0].pkjutil, {
        managedOverrides: { "b@1": ["v"] },
      });
      assert.equals(
        stubs.httpGet.args.map(function (args) {
          return args[0];
        }),
        [
          "https://registry.npmjs.org/d",
          "https://registry.npmjs.org/v",
          "https://registry.npmjs.org/w",
        ],
      );
      assert.equals(stubs.httpGet.firstCall.args[1], {
        Accept: "application/vnd.npm.install-v1+json",
      });
      assert.equals(
        stubs.httpPost.firstCall.args[0],
        "https://registry.npmjs.org/-/npm/v1/security/advisories/bulk",
      );
      assert.equals(stubs.httpPost.firstCall.args[1], {
        a: ["1.0.0"],
        b: ["1.2.0"],
        v: ["1.0.0"],
        w: ["1.0.0"],
        d: ["1.0.0"],
      });
      assert.equals(stubs.httpPost.secondCall.args[1].v, [
        "1.0.0",
        "1.1.0",
        "2.0.0",
        "2.1.0",
        "3.0.0-beta.1",
      ]);
      done();
    });
  });

  it("should not write package.json nor ask to run npm install when it is a dry run", function (done) {
    const stubs = setup({ name: "x" }, LOCK, METADATA, ADVISORIES);
    new PkjUtil().syncOverrides({ dryRun: true }, function (err, messages) {
      assert.isNull(err);
      assert.equals(stubs.written.length, 0);
      assert.equals(
        messages[messages.length - 1],
        "w - b@1 - vulnerable (GHSA-2222-aaaa-bbbb), no override needed since the declared ranges have a fixed version, re-resolve w in package-lock.json",
      );
      done();
    });
  });

  it("should use the registry option with a trailing slash and encode scoped names", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/b"].dependencies = { "@s/v": "^1.0.0" };
    lock.packages["node_modules/@s/v"] = { version: "1.0.0" };
    const stubs = setup(
      { name: "x" },
      lock,
      { "@s/v": METADATA.v, d: METADATA.d },
      { "@s/v": ADVISORIES.v, d: ADVISORIES.d },
    );
    new PkjUtil().syncOverrides(
      { registry: "https://someregistry" },
      function (err) {
        assert.isNull(err);
        assert.equals(
          stubs.httpGet.firstCall.args[0],
          "https://someregistry/@s%2Fv",
        );
        assert.equals(stubs.written[0].overrides, {
          "b@1": { "@s/v": "2.1.0" },
        });
        done();
      },
    );
  });

  it("should encode every slash and special character of a name so that it stays one path segment", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/b"].dependencies = { "@s/../x?y": "*" };
    lock.packages["node_modules/@s/../x?y"] = { version: "1.0.0" };
    const stubs = setup(
      { name: "x" },
      lock,
      { "@s/../x?y": METADATA.v },
      { "@s/../x?y": ADVISORIES.v },
    );
    new PkjUtil().syncOverrides({}, function (err) {
      assert.isNull(err);
      assert.equals(
        stubs.httpGet.firstCall.args[0],
        "https://registry.npmjs.org/@s%2F..%2Fx%3Fy",
      );
      done();
    });
  });

  it("should key the override by name when the declaring package is a direct dependency", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/a"].dependencies = { v: "^1.0.0" };
    delete lock.packages["node_modules/b"];
    const stubs = setup({ name: "x" }, lock, METADATA, ADVISORIES);
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(stubs.written[0].overrides, { a: { v: "2.1.0" } });
      assert.isTrue(
        messages.includes(
          "v - overrides.a - added 2.1.0, fixes GHSA-1111-aaaa-bbbb",
        ),
      );
      done();
    });
  });

  it("should prefer a fixed version in the same major and skip deprecated versions", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/b"].dependencies = { v: "~1.0.0" };
    const stubs = setup(
      { name: "x" },
      lock,
      {
        v: versions(["1.0.0", "1.0.1", "1.1.0", "1.2.0", "2.0.0"], ["1.1.0"]),
      },
      { v: [advisory("1111", "<1.1.0")] },
    );
    new PkjUtil().syncOverrides({}, function (err) {
      assert.isNull(err);
      assert.equals(stubs.written[0].overrides, { "b@1": { v: "1.2.0" } });
      done();
    });
  });

  it("should list up to three advisory IDs followed by the number of the others", function (done) {
    setup(
      { name: "x" },
      LOCK,
      { v: METADATA.v },
      {
        v: [
          advisory("1111", "<2.0.0"),
          advisory("2222", "<2.0.0"),
          { id: 3333, vulnerable_versions: "<2.0.0" },
          advisory("4444", "<2.0.0"),
          advisory("5555", "<2.0.0"),
          { id: 6666 },
        ],
      },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(
        messages[0],
        "v - overrides.b@1 - added 2.1.0, fixes GHSA-1111-aaaa-bbbb, GHSA-2222-aaaa-bbbb, 3333, and 2 more",
      );
      done();
    });
  });

  it("should fall back to deprecated versions when nothing else satisfies a declared range", function (done) {
    const stubs = setup(
      { name: "x" },
      LOCK,
      { w: versions(["1.0.0", "1.0.1", "2.0.0"], ["1.0.0", "1.0.1"]) },
      { w: [advisory("2222", "<1.0.1")] },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "w - b@1 - vulnerable (GHSA-2222-aaaa-bbbb), no override needed since the declared ranges have a fixed version, re-resolve w in package-lock.json",
      ]);
      assert.isUndefined(stubs.written[0].overrides);
      done();
    });
  });

  it("should report when there is no fixed version", function (done) {
    const stubs = setup(
      { name: "x" },
      LOCK,
      { v: METADATA.v },
      { v: [advisory("1111", "*")] },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - b@1 - vulnerable (GHSA-1111-aaaa-bbbb), no fixed version at or above 1.1.0",
      ]);
      assert.isUndefined(stubs.written[0].overrides);
      done();
    });
  });

  it("should remove a managed override when the declared ranges resolve to fixed versions", function (done) {
    const stubs = setup(
      {
        name: "x",
        overrides: { "b@1": { v: "^2.0.0" } },
        pkjutil: { managedOverrides: { "b@1": ["v"] } },
      },
      LOCK,
      { v: METADATA.v },
      { v: [advisory("1111", "<1.1.0")] },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - overrides.b@1 - removed, the declared ranges resolve to fixed versions",
        "Run npm install to update package-lock.json with the overrides",
      ]);
      assert.equals(stubs.written[0], { name: "x" });
      done();
    });
  });

  it("should remove a managed override when no package declares the dependency anymore", function (done) {
    const stubs = setup(
      {
        name: "x",
        overrides: { "gone@1": { v: "^2.0.0" }, other: "1.0.0" },
        pkjutil: { managedOverrides: { "gone@1": ["v"] }, other: true },
      },
      LOCK,
      { v: METADATA.v },
      {},
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - overrides.gone@1 - removed, no package declares it anymore",
        "Run npm install to update package-lock.json with the overrides",
      ]);
      assert.equals(stubs.written[0].overrides, { other: "1.0.0" });
      assert.equals(stubs.written[0].pkjutil, { other: true });
      done();
    });
  });

  it("should keep a managed override that still fixes the advisories", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/v"].version = "2.1.0";
    const pkg = {
      name: "x",
      overrides: { "b@1": { v: "2.1.0" } },
      pkjutil: { managedOverrides: { "b@1": ["v"] } },
    };
    const stubs = setup(pkg, lock, { v: METADATA.v }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, []);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should pin a managed override range that still fixes the advisories", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/v"].version = "2.1.0";
    const stubs = setup(
      {
        name: "x",
        overrides: { "b@1": { v: "^2.0.0" } },
        pkjutil: { managedOverrides: { "b@1": ["v"] } },
      },
      lock,
      { v: METADATA.v },
      { v: ADVISORIES.v },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - overrides.b@1 - pinned ^2.0.0 to 2.1.0, an override range breaks npm ci on npm 10 once a newer version within it is published",
        "Run npm install to update package-lock.json with the overrides",
      ]);
      assert.equals(stubs.written[0].overrides, { "b@1": { v: "2.1.0" } });
      done();
    });
  });

  it("should warn when package-lock.json keeps a vulnerable version that a kept managed override does not apply to", function (done) {
    const pkg = {
      name: "x",
      overrides: { "b@1": { v: "2.1.0" } },
      pkjutil: { managedOverrides: { "b@1": ["v"] } },
    };
    const stubs = setup(pkg, LOCK, { v: METADATA.v }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - overrides.b@1 - not applied, package-lock.json has 1.0.0 which is vulnerable (GHSA-1111-aaaa-bbbb), remove node_modules/v from package-lock.json and run npm install",
      ]);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should warn when package-lock.json keeps a version that a kept managed override does not apply to", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/b/node_modules/v"] = { version: "2.0.0" };
    const pkg = {
      name: "x",
      overrides: { "b@1": { v: "2.1.0" } },
      pkjutil: { managedOverrides: { "b@1": ["v"] } },
    };
    const stubs = setup(pkg, lock, { v: METADATA.v }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - overrides.b@1 - not applied, package-lock.json has 2.0.0, remove node_modules/b/node_modules/v from package-lock.json and run npm install",
      ]);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should keep a managed override pinned to a deprecated version that still fixes the advisories", function (done) {
    const lock = _.cloneDeep(LOCK);
    lock.packages["node_modules/v"].version = "2.0.0";
    const pkg = {
      name: "x",
      overrides: { "b@1": { v: "2.0.0" } },
      pkjutil: { managedOverrides: { "b@1": ["v"] } },
    };
    const stubs = setup(
      pkg,
      lock,
      { v: versions(["1.0.0", "2.0.0", "2.1.0"], ["2.0.0"]) },
      { v: ADVISORIES.v },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, []);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should update a managed override that no longer fixes the advisories", function (done) {
    const stubs = setup(
      {
        name: "x",
        overrides: { "b@1": { v: "^2.0.0" } },
        pkjutil: { managedOverrides: { "b@1": ["v"] } },
      },
      LOCK,
      { v: versions(["1.0.0", "2.0.0", "2.1.0", "3.0.0", "3.1.0"]) },
      { v: [advisory("1111", "<3.1.0")] },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(
        messages[0],
        "v - overrides.b@1 - updated to 3.1.0, fixes GHSA-1111-aaaa-bbbb",
      );
      assert.equals(stubs.written[0].overrides, { "b@1": { v: "3.1.0" } });
      done();
    });
  });

  it("should stop tracking a managed override removed by hand", function (done) {
    const stubs = setup(
      { name: "x", pkjutil: { managedOverrides: { "b@1": ["v"] } } },
      LOCK,
      { v: METADATA.v },
      { v: [advisory("1111", "<1.1.0")] },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - b@1 - vulnerable (GHSA-1111-aaaa-bbbb), no override needed since the declared ranges have a fixed version, re-resolve v in package-lock.json",
        "Run npm install to update package-lock.json with the overrides",
      ]);
      assert.equals(stubs.written[0], { name: "x" });
      done();
    });
  });

  it("should skip a dependency that is overridden by hand", function (done) {
    const pkg = { name: "x", overrides: { q: { v: "2.0.0" } } };
    const stubs = setup(pkg, LOCK, { v: METADATA.v }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, ["v - b@1 - skipped, v is overridden by hand"]);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should treat the dot key of a hand written override as its own package", function (done) {
    const pkg = {
      name: "x",
      overrides: {
        q: { ".": "1.0.0", r: { ".": "2.0.0" } },
        v: { ".": "2.0.0" },
      },
    };
    const stubs = setup(pkg, LOCK, { v: METADATA.v }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, ["v - b@1 - skipped, v is overridden by hand"]);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should skip a dependency whose overrides key is not an object", function (done) {
    const pkg = { name: "x", overrides: { "b@1": "1.2.0" } };
    const stubs = setup(pkg, LOCK, { v: METADATA.v }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "v - b@1 - skipped, overrides.b@1 is not an object",
      ]);
      assert.equals(stubs.written[0], pkg);
      done();
    });
  });

  it("should not add an override under a package that another override replaces", function (done) {
    // a > b@1 > c@1 > v, c@1 has no fixed version within b's range, so c is
    // overridden to ^2.0.0 under b@1, and c@1 together with its v goes away
    const lock = {
      lockfileVersion: 3,
      packages: {
        "": { dependencies: { a: "^1.0.0" } },
        "node_modules/a": { version: "1.0.0", dependencies: { b: "^1.0.0" } },
        "node_modules/b": { version: "1.0.0", dependencies: { c: "^1.0.0" } },
        "node_modules/c": { version: "1.0.0", dependencies: { v: "^1.0.0" } },
        "node_modules/v": { version: "1.0.0" },
      },
    };
    const stubs = setup(
      {
        name: "x",
        overrides: { "c@1": { v: "^2.0.0" } },
        pkjutil: { managedOverrides: { "c@1": ["v"] } },
      },
      lock,
      { c: versions(["1.0.0", "2.0.0"]), v: METADATA.v },
      { c: [advisory("4444", "<2.0.0")], v: ADVISORIES.v },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, [
        "c - overrides.b@1 - added 2.0.0, fixes GHSA-4444-aaaa-bbbb",
        "v - overrides.c@1 - removed, c@1 is replaced by another override",
        "Run npm install to update package-lock.json with the overrides",
      ]);
      assert.equals(stubs.written[0].overrides, { "b@1": { c: "2.0.0" } });
      done();
    });
  });

  it("should resolve nested lockfile locations and links before hoisted ones", function (done) {
    const lock = {
      lockfileVersion: 2,
      packages: {
        "": { name: "x", dependencies: { a: "^1.0.0", ws: "*" } },
        "node_modules/a": { version: "1.0.0", dependencies: { v: "^1.0.0" } },
        "node_modules/a/node_modules/v": { version: "1.0.0" },
        "node_modules/v": { version: "2.0.0" },
        "node_modules/ws": { link: true, resolved: "packages/ws" },
        "packages/ws": {
          name: "ws",
          version: "1.0.0",
          dependencies: { v: "^2.0.0", missing: "^1.0.0" },
        },
        "node_modules/broken": "not an object",
      },
    };
    const stubs = setup(
      { name: "x" },
      lock,
      { v: METADATA.v },
      { v: [advisory("1111", "<1.1.0")] },
    );
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.isNull(err);
      assert.equals(stubs.httpPost.firstCall.args[1], {
        a: ["1.0.0"],
        v: ["1.0.0", "2.0.0"],
        ws: ["1.0.0"],
      });
      assert.equals(messages, [
        "v - a - vulnerable (GHSA-1111-aaaa-bbbb), no override needed since the declared ranges have a fixed version, re-resolve v in package-lock.json",
      ]);
      done();
    });
  });

  it("should not fetch versions when nothing is vulnerable nor managed", function (done) {
    const stubs = setup({ name: "x" }, LOCK, {}, {});
    new PkjUtil().syncOverrides(null, function (err, messages) {
      assert.isNull(err);
      assert.equals(messages, []);
      assert.equals(stubs.httpGet.callCount, 0);
      assert.equals(stubs.httpPost.callCount, 1);
      done();
    });
  });

  it("should pass error to callback when package-lock.json can't be read", function (done) {
    setup({ name: "x" }, new Error("ENOENT"), {}, {});
    new PkjUtil().syncOverrides({}, function (err, messages) {
      assert.equals(err.message, "ENOENT");
      assert.isUndefined(messages);
      done();
    });
  });

  it("should pass error to callback when package-lock.json is not valid JSON", function (done) {
    setup({ name: "x" }, "{", {}, {});
    new PkjUtil().syncOverrides({}, function (err) {
      assert.match(err.message, /^Unable to parse package-lock\.json: /);
      done();
    });
  });

  it("should pass error to callback when package-lock.json has no packages field", function (done) {
    setup({ name: "x" }, { lockfileVersion: 1, dependencies: {} }, {}, {});
    new PkjUtil().syncOverrides({}, function (err) {
      assert.equals(
        err.message,
        "package-lock.json has no packages field, lockfileVersion 2 or 3 is required",
      );
      done();
    });
  });

  it("should pass error to callback when overrides is not an object", function (done) {
    const stubs = setup({ name: "x", overrides: [] }, LOCK, {}, {});
    new PkjUtil().syncOverrides({}, function (err) {
      assert.equals(err.message, "overrides in package.json is not an object");
      assert.equals(stubs.written.length, 0);
      done();
    });
  });

  it("should pass error to callback when advisories can't be requested", function (done) {
    setup({ name: "x" }, LOCK, {}, new Error("some error"));
    new PkjUtil().syncOverrides({}, function (err) {
      assert.equals(err.message, "some error");
      done();
    });
  });

  it("should pass error to callback when advisories response is not valid JSON", function (done) {
    setup({ name: "x" }, LOCK, {}, "{");
    new PkjUtil().syncOverrides({}, function (err) {
      assert.match(
        err.message,
        /^Unable to parse registry advisories response: /,
      );
      done();
    });
  });

  it("should pass error to callback when advisories response is not an object", function (done) {
    setup({ name: "x" }, LOCK, {}, "[]");
    new PkjUtil().syncOverrides({}, function (err) {
      assert.equals(
        err.message,
        "Registry advisories response must be a JSON object",
      );
      done();
    });
  });

  it("should pass error to callback when versions can't be requested", function (done) {
    setup(
      { name: "x" },
      LOCK,
      { v: new Error("some error") },
      {
        v: ADVISORIES.v,
      },
    );
    new PkjUtil().syncOverrides({}, function (err) {
      assert.equals(err.message, "some error");
      done();
    });
  });

  it("should pass error to callback when versions response is not valid JSON", function (done) {
    setup({ name: "x" }, LOCK, { v: "{" }, { v: ADVISORIES.v });
    new PkjUtil().syncOverrides({}, function (err) {
      assert.match(err.message, /^Unable to parse registry response for v: /);
      done();
    });
  });
});

describe("pkjutil - _httpPost", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should send the JSON body with a POST request", function (done) {
    const stub = sinon.stub(globalThis, "fetch").resolves({
      status: 200,
      text: function () {
        return Promise.resolve("{}");
      },
    });
    new PkjUtil()._httpPost(
      "https://user:pass@someregistry/bulk",
      { v: ["1.0.0"] },
      function (err, body) {
        assert.isNull(err);
        assert.equals(body, "{}");
        assert.equals(stub.firstCall.args[0], "https://someregistry/bulk");
        assert.equals(stub.firstCall.args[1].method, "POST");
        assert.equals(stub.firstCall.args[1].body, '{"v":["1.0.0"]}');
        assert.equals(stub.firstCall.args[1].headers, {
          "Content-Type": "application/json",
          Authorization: "Basic dXNlcjpwYXNz",
        });
        done();
      },
    );
  });
});
