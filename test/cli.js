"use strict";
/* eslint no-unused-vars: 0 */
import bag from "bagofcli";
import { program as commander } from "commander";
import fs from "fs";
import referee from "@sinonjs/referee";
import sinon from "sinon";
import cli from "../lib/cli.js";
import PkjUtil from "../lib/pkjutil.js";
const assert = referee.assert;

describe("cli - exec", function () {
  afterEach(function () {
    sinon.restore();
  });

  it("should contain commands with actions", function (done) {
    sinon.stub(bag, "command").value(function (base, actions) {
      assert.isString(base);
      assert.isFunction(actions.commands["list-dependencies"].action);
      assert.isFunction(actions.commands["list-devdependencies"].action);
      assert.isFunction(actions.commands["list-peerdependencies"].action);
      assert.isFunction(actions.commands["list-optdependencies"].action);
      assert.isFunction(actions.commands["list-alldependencies"].action);
      assert.isFunction(actions.commands["set-node-engine"].action);
      assert.isFunction(actions.commands["sort-dependencies"].action);
      assert.isFunction(actions.commands["sort-devdependencies"].action);
      assert.isFunction(actions.commands["sort-peerdependencies"].action);
      assert.isFunction(actions.commands["sort-optdependencies"].action);
      assert.isFunction(actions.commands["sort-alldependencies"].action);
      assert.isFunction(actions.commands["sort-fields"].action);
      assert.isFunction(actions.commands.normalise.action);
      assert.isFunction(actions.commands.validate.action);
      assert.isFunction(actions.commands["check-sorted"].action);
      assert.isFunction(actions.commands["check-licenses"].action);
      assert.isFunction(actions.commands["check-engines"].action);
      assert.isFunction(actions.commands["check-duplicates"].action);
      assert.isFunction(actions.commands["check-unused"].action);
      assert.isFunction(actions.commands["check-missing"].action);
      assert.isFunction(actions.commands["check-consistency"].action);
      assert.isFunction(actions.commands["traverse-dependencies"].action);
      assert.isFunction(actions.commands["upgrade-version-patch"].action);
      assert.isFunction(actions.commands["upgrade-version-minor"].action);
      assert.isFunction(actions.commands["upgrade-version-major"].action);
      assert.isFunction(actions.commands["upgrade-version"].action);
      assert.isFunction(actions.commands["upgrade-dependencies"].action);
      assert.isFunction(actions.commands["pin-dependencies"].action);
      assert.isFunction(actions.commands["unpin-dependencies"].action);
      assert.isFunction(actions.commands["set-range-style"].action);
      assert.isFunction(actions.commands["sync-lockfile-versions"].action);
      assert.isFunction(actions.commands["sync-overrides"].action);
      done();
    });
    cli.exec();
  });
});

describe("cli - multiple files", function () {
  beforeEach(function () {
    this.log = sinon.stub(console, "log");
    this.error = sinon.stub(console, "error");
  });

  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  // wait for the series of files to be processed, then check the outcome
  function whenDone(check, done) {
    setImmediate(function () {
      sinon.restore();
      check();
      done();
    });
  }

  it("should run command against each matching file in alphabetical order under a header", function (done) {
    sinon.stub(commander, "opts").returns({ file: "*/package.json" });
    const globSync = sinon
      .stub(fs, "globSync")
      .returns(["b/package.json", "a/package.json"]);
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        cb(null, [this.file.replace("/package.json", "dep")]);
      });
    cli.exec();
    const log = this.log;
    whenDone(function () {
      assert.equals(globSync.firstCall.args[0], "*/package.json");
      const exclude = globSync.firstCall.args[1].exclude;
      assert.isTrue(exclude("node_modules"));
      assert.isTrue(exclude("a/node_modules"));
      assert.isFalse(exclude("a/lib"));
      assert.equals(
        log.args.map(function (args) {
          return args.join(" ");
        }),
        ["== %s a/package.json", "adep", "== %s b/package.json", "bdep"],
      );
      assert.equals(process.exitCode, 0);
    }, done);
  });

  it("should continue with the next file and exit with status code 1 when a file fails", function (done) {
    sinon.stub(commander, "opts").returns({ file: "*/package.json" });
    sinon
      .stub(fs, "globSync")
      .returns(["a/package.json", "b/package.json", "c/package.json"]);
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["set-node-engine"].action({ args: [">= 22"] });
    });
    const files = [];
    sinon
      .stub(PkjUtil.prototype, "setNodeEngine")
      .callsFake(function (version, cb) {
        files.push(this.file);
        cb(this.file === "b/package.json" ? new Error("someerror") : null);
      });
    cli.exec();
    const error = this.error;
    whenDone(function () {
      assert.equals(files, [
        "a/package.json",
        "b/package.json",
        "c/package.json",
      ]);
      assert.equals(error.callCount, 2);
      assert.isTrue(error.firstCall.args[0].includes("someerror"));
      assert.isTrue(error.secondCall.args[0].includes("1 of 3 files failed"));
      assert.equals(process.exitCode, 1);
    }, done);
  });

  it("should print a single JSON object keyed by file path without headers when json flag is set", function (done) {
    sinon.stub(commander, "opts").returns({ file: "*/package.json" });
    sinon
      .stub(fs, "globSync")
      .returns(["a/package.json", "b/package.json", "c/package.json"]);
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-alldependencies"].action({ json: true });
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        if (this.file === "c/package.json") {
          cb(new Error("someerror"));
        } else {
          assert.isNull(type);
          cb(null, [this.file.replace("/package.json", "dep")]);
        }
      });
    cli.exec();
    const log = this.log;
    const error = this.error;
    whenDone(function () {
      assert.equals(log.callCount, 1);
      assert.equals(JSON.parse(log.firstCall.args[0]), {
        "a/package.json": ["adep"],
        "b/package.json": ["bdep"],
      });
      assert.isTrue(error.firstCall.args[0].includes("someerror"));
      assert.isTrue(error.secondCall.args[0].includes("1 of 3 files failed"));
      assert.equals(process.exitCode, 1);
    }, done);
  });

  it("should exit with status code 1 when no file matches the pattern", function (done) {
    sinon.stub(commander, "opts").returns({ file: "nope/*.json" });
    sinon.stub(fs, "globSync").returns([]);
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-dependencies"].action({});
    });
    const listDependencies = sinon.stub(PkjUtil.prototype, "listDependencies");
    cli.exec();
    const error = this.error;
    whenDone(function () {
      assert.isTrue(listDependencies.notCalled);
      assert.isTrue(
        error.firstCall.args[0].includes("No file matches nope/*.json"),
      );
      assert.equals(process.exitCode, 1);
    }, done);
  });

  it("should not expand file path without glob characters", function () {
    sinon.stub(commander, "opts").returns({ file: "some/package.json" });
    const globSync = sinon.stub(fs, "globSync");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "some/package.json");
        cb(null, []);
      });
    cli.exec();
    assert.isTrue(globSync.notCalled);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - list-*", function () {
  beforeEach(function () {
    sinon.stub(commander, "opts").returns({ file: "somepackage.json" });
    this.mockConsole = sinon.mock(console);
  });

  afterEach(function () {
    try {
      this.mockConsole.verify();
    } finally {
      process.exitCode = undefined;
      sinon.restore();
    }
  });

  it("should list dependencies", function () {
    this.mockConsole.expects("log").once().withExactArgs("dep1");
    this.mockConsole.expects("log").once().withExactArgs("dep2");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "dependencies");
        cb(null, ["dep1", "dep2"]);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should list dev dependencies", function () {
    this.mockConsole.expects("log").once().withExactArgs("dep1");
    this.mockConsole.expects("log").once().withExactArgs("dep2");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-devdependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "devDependencies");
        cb(null, ["dep1", "dep2"]);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should list peer dependencies", function () {
    this.mockConsole.expects("log").once().withExactArgs("dep1");
    this.mockConsole.expects("log").once().withExactArgs("dep2");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-peerdependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "peerDependencies");
        cb(null, ["dep1", "dep2"]);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should list opt dependencies", function () {
    this.mockConsole.expects("log").once().withExactArgs("dep1");
    this.mockConsole.expects("log").once().withExactArgs("dep2");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-optdependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "optDependencies");
        cb(null, ["dep1", "dep2"]);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should list all dependencies", function () {
    this.mockConsole.expects("log").once().withExactArgs("dep1");
    this.mockConsole.expects("log").once().withExactArgs("dep2");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-alldependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.isNull(type);
        cb(null, ["dep1", "dep2"]);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - sort-*", function () {
  beforeEach(function () {
    sinon.stub(commander, "opts").returns({ file: "somepackage.json" });
    this.mockConsole = sinon.mock(console);

    this.mockConsole.expects("log").once().withExactArgs("Dependencies sorted");
  });

  afterEach(function () {
    try {
      this.mockConsole.verify();
    } finally {
      process.exitCode = undefined;
      sinon.restore();
    }
  });

  it("should sort dependencies", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sort-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "sortDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "dependencies");
        cb(null, {});
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should sort dev dependencies", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sort-devdependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "sortDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "devDependencies");
        cb(null, {});
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should sort peer dependencies", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sort-peerdependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "sortDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "peerDependencies");
        cb(null, {});
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should sort opt dependencies", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sort-optdependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "sortDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "optDependencies");
        cb(null, {});
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should sort all dependencies", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sort-alldependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "sortDependencies")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.isNull(type);
        cb(null, {});
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - json output", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should print dependencies as a JSON array when list command json flag is set", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["list-dependencies"].action({ json: true });
    });
    sinon
      .stub(PkjUtil.prototype, "listDependencies")
      .callsFake(function (type, cb) {
        cb(null, ["dep1", "dep2"]);
      });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnceWithExactly('[\n  "dep1",\n  "dep2"\n]'));
    assert.equals(process.exitCode, 0);
  });

  it("should print traversed dependencies as a JSON object when traverse json flag is set", function () {
    const log = sinon.stub(console, "log");
    const result = { "dep1@0.0.1": { dependencies: { subdep1: "0.0.1" } } };
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["traverse-dependencies"].action({ json: true });
    });
    sinon
      .stub(PkjUtil.prototype, "traverseDependencies")
      .callsFake(function (cb) {
        cb(null, result);
      });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnce);
    assert.equals(JSON.parse(log.firstCall.args[0]), result);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - sort-fields", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log success message when fields are sorted", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sort-fields"].action({});
    });
    sinon.stub(PkjUtil.prototype, "sortFields").callsFake(function (cb) {
      cb(null, {});
    });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnceWithExactly("Fields sorted"));
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - normalise", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log each change and dry run notice", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands.normalise.action({ dryRun: true });
    });
    sinon.stub(PkjUtil.prototype, "normalise").callsFake(function (opts, cb) {
      assert.equals(opts, { dryRun: true });
      cb(null, ["message1"]);
    });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [
      ["message1"],
      ["Dry run, %s is not modified", "package.json"],
    ]);
    assert.equals(process.exitCode, 0);
  });

  it("should log nothing to normalise message when there is no change", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands.normalise.action({});
    });
    sinon.stub(PkjUtil.prototype, "normalise").callsFake(function (opts, cb) {
      cb(null, []);
    });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [["Nothing to normalise"]]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - check-sorted", function () {
  beforeEach(function () {
    sinon.stub(commander, "opts").returns({ file: "somepackage.json" });
    this.mockConsole = sinon.mock(console);
  });

  afterEach(function () {
    try {
      this.mockConsole.verify();
    } finally {
      process.exitCode = undefined;
      sinon.restore();
    }
  });

  it("should log success message when dependencies are sorted", function () {
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("Dependencies are sorted");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-sorted"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkSorted").callsFake(function (type, cb) {
      assert.equals(this.file, "somepackage.json");
      assert.isNull(type);
      cb(null, []);
    });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should log each problem and exit with status code 1 when dependencies are not sorted", function () {
    this.mockConsole.expects("error").once().withExactArgs("problem1");
    this.mockConsole.expects("error").once().withExactArgs("problem2");
    this.mockConsole
      .expects("error")
      .once()
      .withArgs(sinon.match("2 problems found"));
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-sorted"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkSorted").callsFake(function (type, cb) {
      cb(null, ["problem1", "problem2"]);
    });
    cli.exec();
    assert.equals(process.exitCode, 1);
  });

  it("should use singular problem count when there is one problem", function () {
    this.mockConsole.expects("error").once().withExactArgs("problem1");
    this.mockConsole
      .expects("error")
      .once()
      .withArgs(sinon.match("1 problem found"));
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-sorted"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkSorted").callsFake(function (type, cb) {
      cb(null, ["problem1"]);
    });
    cli.exec();
    assert.equals(process.exitCode, 1);
  });

  it("should log error and exit with status code 1 when check fails", function () {
    this.mockConsole.expects("error").once().withArgs(sinon.match("someerror"));
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-sorted"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkSorted").callsFake(function (type, cb) {
      cb(new Error("someerror"));
    });
    cli.exec();
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - check-licenses", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass allowed and denied licenses and log success message when all licenses are allowed", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-licenses"].action({
        allow: "MIT, ISC",
        deny: "GPL-3.0",
      });
    });
    sinon
      .stub(PkjUtil.prototype, "checkLicenses")
      .callsFake(function (opts, cb) {
        assert.equals(opts, { allow: ["MIT", "ISC"], deny: ["GPL-3.0"] });
        cb(null, []);
      });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnceWithExactly("All licenses are allowed"));
    assert.equals(process.exitCode, 0);
  });

  it("should log each problem and exit with status code 1 when a license is not allowed", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-licenses"].action({ deny: "MIT" });
    });
    sinon
      .stub(PkjUtil.prototype, "checkLicenses")
      .callsFake(function (opts, cb) {
        assert.equals(opts, { allow: [], deny: ["MIT"] });
        cb(null, ["a@1.0.0 has denied license MIT"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "a@1.0.0 has denied license MIT");
    assert.isTrue(error.secondCall.args[0].includes("1 problem found"));
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - check-consistency", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should check all matching files together and log success message when versions are consistent", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(commander, "opts").returns({ file: "*/package.json" });
    sinon.stub(fs, "globSync").returns(["b/package.json", "a/package.json"]);
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-consistency"].action({});
    });
    sinon.stub(PkjUtil, "checkConsistency").callsFake(function (files, cb) {
      assert.equals(files, ["a/package.json", "b/package.json"]);
      cb(null, []);
    });
    cli.exec();
    sinon.restore();
    assert.isTrue(
      log.calledOnceWithExactly("Dependency versions are consistent"),
    );
    assert.equals(process.exitCode, 0);
  });

  it("should check the default package file when file option is not specified", function () {
    sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-consistency"].action({});
    });
    sinon.stub(PkjUtil, "checkConsistency").callsFake(function (files, cb) {
      assert.equals(files, ["package.json"]);
      cb(null, []);
    });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should log each problem and exit with status code 1 when versions are inconsistent", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-consistency"].action({});
    });
    sinon.stub(PkjUtil, "checkConsistency").callsFake(function (files, cb) {
      cb(null, ["someproblem"]);
    });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "someproblem");
    assert.equals(process.exitCode, 1);
  });

  it("should exit with status code 1 when no file matches the pattern", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(commander, "opts").returns({ file: "nope/*.json" });
    sinon.stub(fs, "globSync").returns([]);
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-consistency"].action({});
    });
    const checkConsistency = sinon.stub(PkjUtil, "checkConsistency");
    cli.exec();
    sinon.restore();
    assert.isTrue(checkConsistency.notCalled);
    assert.isTrue(error.firstCall.args[0].includes("No file matches"));
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - validate", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log that package file is valid when there is no problem", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands.validate.action({});
    });
    sinon.stub(PkjUtil.prototype, "validate").callsFake(function (cb) {
      cb(null, []);
    });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnceWithExactly("%s is valid", "package.json"));
    assert.equals(process.exitCode, 0);
  });

  it("should log each problem and exit with status code 1 when package file is invalid", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands.validate.action({});
    });
    sinon.stub(PkjUtil.prototype, "validate").callsFake(function (cb) {
      cb(null, ["someproblem"]);
    });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "someproblem");
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - check-engines", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log success message when range is supported by all packages", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-engines"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkEngines").callsFake(function (cb) {
      cb(null, []);
    });
    cli.exec();
    sinon.restore();
    assert.isTrue(
      log.calledOnceWithExactly(
        "Node engine version range is supported by all packages",
      ),
    );
    assert.equals(process.exitCode, 0);
  });

  it("should log each problem and exit with status code 1 when range is not supported", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-engines"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkEngines").callsFake(function (cb) {
      cb(null, ["someproblem"]);
    });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "someproblem");
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - check-duplicates", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log success message when there is no duplicate", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-duplicates"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkDuplicates").callsFake(function (cb) {
      cb(null, []);
    });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnceWithExactly("No duplicate dependencies"));
    assert.equals(process.exitCode, 0);
  });

  it("should log each problem and exit with status code 1 when there are duplicates", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-duplicates"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkDuplicates").callsFake(function (cb) {
      cb(null, ["someproblem"]);
    });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "someproblem");
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - check-unused and check-missing", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass dev and ignore options and log success message when all dependencies are imported", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-unused"].action({
        dev: true,
        ignore: "dist, coverage",
      });
    });
    sinon.stub(PkjUtil.prototype, "checkUnused").callsFake(function (opts, cb) {
      assert.equals(opts, { dev: true, ignore: ["dist", "coverage"] });
      cb(null, []);
    });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.calledOnceWithExactly("All dependencies are imported"));
    assert.equals(process.exitCode, 0);
  });

  it("should exit with status code 1 when a dependency is not imported", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-unused"].action({});
    });
    sinon.stub(PkjUtil.prototype, "checkUnused").callsFake(function (opts, cb) {
      cb(null, ["someproblem"]);
    });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "someproblem");
    assert.equals(process.exitCode, 1);
  });

  it("should pass ignore option and log success message when all imported packages are declared", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-missing"].action({ ignore: "dist" });
    });
    sinon
      .stub(PkjUtil.prototype, "checkMissing")
      .callsFake(function (opts, cb) {
        assert.equals(opts, { ignore: ["dist"] });
        cb(null, []);
      });
    cli.exec();
    sinon.restore();
    assert.isTrue(
      log.calledOnceWithExactly("All imported packages are declared"),
    );
    assert.equals(process.exitCode, 0);
  });

  it("should exit with status code 1 when an imported package is not declared", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["check-missing"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "checkMissing")
      .callsFake(function (opts, cb) {
        cb(null, ["someproblem"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(error.firstCall.args[0], "someproblem");
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - traverse-dependencies", function () {
  beforeEach(function () {
    this.mockConsole = sinon.mock(console);
  });

  afterEach(function () {
    try {
      this.mockConsole.verify();
    } finally {
      process.exitCode = undefined;
      sinon.restore();
    }
  });

  it("should log packages with their dependencies", function () {
    this.mockConsole.expects("log").once().withExactArgs("* %s", "dep1@0.0.1");
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("  - %s:", "dependencies");
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("    - %s: %s", "subdep1", "0.0.1");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["traverse-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "traverseDependencies")
      .callsFake(function (cb) {
        const result = {
          "dep1@0.0.1": {
            dependencies: {
              subdep1: "0.0.1",
            },
          },
        };
        cb(null, result);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - traverse-dependencies modes", function () {
  beforeEach(function () {
    this.log = sinon.stub(console, "log");
    this.error = sinon.stub(console, "error");
  });

  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  function run(args) {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["traverse-dependencies"].action(args);
    });
    cli.exec();
  }

  function lines(log) {
    return log.args.map(function (args) {
      return args[0].replace(/%s/g, function () {
        return args.splice(1, 1)[0];
      });
    });
  }

  it("should log the dependencies tree with notes when depth option is set", function () {
    sinon
      .stub(PkjUtil.prototype, "dependencyTree")
      .callsFake(function (depth, cb) {
        assert.equals(depth, 2);
        cb(null, {
          name: "r",
          version: "1.0.0",
          dependencies: [
            {
              name: "a",
              version: "1.0.0",
              type: "dependencies",
              dependencies: [
                {
                  name: "b",
                  version: "1.0.0",
                  type: "peerDependencies",
                  deduped: true,
                },
                {
                  name: "c",
                  version: "1.0.0",
                  type: "optionalDependencies",
                  cycle: true,
                },
              ],
            },
            {
              name: "d",
              version: "1.0.0",
              type: "devDependencies",
              dependencies: [
                { name: "e", version: "1.0.0", type: "dependencies" },
              ],
            },
            { name: "m", range: "^1", type: "dependencies", missing: true },
          ],
        });
      });
    run({ depth: "2" });
    assert.equals(lines(this.log), [
      "r@1.0.0",
      "├── a@1.0.0",
      "│   ├── b@1.0.0 (peer, deduped)",
      "│   └── c@1.0.0 (optional, cycle)",
      "├── d@1.0.0 (dev)",
      "│   └── e@1.0.0",
      "└── m@^1 missing",
    ]);
    assert.equals(process.exitCode, 0);
  });

  it("should log the dependencies tree as JSON when json flag is set", function () {
    const tree = { name: "r", version: "1.0.0", dependencies: [] };
    sinon.stub(PkjUtil.prototype, "dependencyTree").callsArgWith(1, null, tree);
    run({ depth: "0", json: true });
    assert.equals(this.log.args, [[JSON.stringify(tree, null, 2)]]);
  });

  it("should log the dependency paths when why option is set", function () {
    sinon
      .stub(PkjUtil.prototype, "whyDependency")
      .callsFake(function (name, cb) {
        assert.equals(name, "c");
        cb(null, {
          paths: [
            [
              { name: "r", version: "1.0.0" },
              { name: "a", version: "1.0.0", type: "devDependencies" },
              { name: "c", version: "1.0.0", type: "dependencies" },
            ],
          ],
          truncated: true,
        });
      });
    run({ why: "c" });
    assert.equals(lines(this.log), [
      "r@1.0.0 > a@1.0.0 (dev) > c@1.0.0",
      "More paths are not listed",
    ]);
  });

  it("should log the dependency paths without a truncated note when all paths are listed", function () {
    sinon
      .stub(PkjUtil.prototype, "whyDependency")
      .callsArgWith(1, null, { paths: [], truncated: false });
    run({ why: "c" });
    assert.equals(this.log.args, []);
    assert.equals(process.exitCode, 0);
  });

  it("should log packages installed in more than one version when duplicates flag is set", function () {
    sinon
      .stub(PkjUtil.prototype, "installedDuplicates")
      .callsArgWith(0, null, { a: ["1.0.0", "2.0.0"] });
    run({ duplicates: true });
    assert.equals(lines(this.log), ["a: 1.0.0, 2.0.0"]);
  });

  it("should log no duplicates when every package is installed in one version", function () {
    sinon
      .stub(PkjUtil.prototype, "installedDuplicates")
      .callsArgWith(0, null, {});
    run({ duplicates: true });
    assert.equals(this.log.args, [
      ["No package is installed in more than one version"],
    ]);
  });

  it("should log error when more than one mode is set", function () {
    const tree = sinon.stub(PkjUtil.prototype, "dependencyTree");
    run({ depth: "1", duplicates: true });
    assert.equals(tree.callCount, 0);
    assert.equals(process.exitCode, 1);
    assert.equals(
      this.error.args[0][0],
      "Only one of --depth, --why, and --duplicates can be used".red,
    );
  });
});

describe("cli - upgrade-version-*", function () {
  beforeEach(function () {
    sinon.stub(commander, "opts").returns({ file: "somepackage.json" });
    this.mockConsole = sinon.mock(console);
  });

  afterEach(function () {
    try {
      this.mockConsole.verify();
    } finally {
      process.exitCode = undefined;
      sinon.restore();
    }
  });

  it("should pass patch type and log upgraded version when upgrade-version-patch is called", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-version-patch"].action({});
    });
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("Upgraded version to %s", "0.0.1");
    sinon
      .stub(PkjUtil.prototype, "upgradeVersion")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "patch");
        cb(null, { version: "0.0.1" });
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should log the upgraded version only when upgrade-version-patch is called with parsable option", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-version-patch"].action({
        parsable: true,
      });
    });
    this.mockConsole.expects("log").once().withExactArgs("0.0.1");
    sinon
      .stub(PkjUtil.prototype, "upgradeVersion")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "patch");
        cb(null, { version: "0.0.1" });
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should pass minor type and log upgraded version when upgrade-version-minor is called", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-version-minor"].action({});
    });
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("Upgraded version to %s", "0.1.0");
    sinon
      .stub(PkjUtil.prototype, "upgradeVersion")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "minor");
        cb(null, { version: "0.1.0" });
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should pass major type and log upgraded version when upgrade-version-major is called", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-version-major"].action({});
    });
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("Upgraded version to %s", "1.0.0");
    sinon
      .stub(PkjUtil.prototype, "upgradeVersion")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "major");
        cb(null, { version: "1.0.0" });
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should pass patch type and log upgraded version when upgrade-version alias is called", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-version"].action({});
    });
    this.mockConsole
      .expects("log")
      .once()
      .withExactArgs("Upgraded version to %s", "0.0.1");
    sinon
      .stub(PkjUtil.prototype, "upgradeVersion")
      .callsFake(function (type, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(type, "patch");
        cb(null, { version: "0.0.1" });
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - upgrade-dependencies", function () {
  beforeEach(function () {
    sinon.stub(commander, "opts").returns({ file: "somepackage.json" });
  });

  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass file, registry, level, and exclude options when upgrade-dependencies is called with those options", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-dependencies"].action({
        registry: "http://someregistry",
        level: "minor",
        exclude: " dep1, ,dep2 ",
      });
    });
    sinon
      .stub(PkjUtil.prototype, "upgradeDependencies")
      .callsFake(function (opts, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(opts, {
          registry: "http://someregistry",
          level: "minor",
          exclude: ["dep1", "dep2"],
          dryRun: undefined,
        });
        cb(null);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - upgrade-dependencies dry run", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log that package file is not modified when dry run is enabled", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-dependencies"].action({ dryRun: true });
    });
    sinon
      .stub(PkjUtil.prototype, "upgradeDependencies")
      .callsFake(function (opts, cb) {
        assert.equals(opts.exclude, []);
        assert.isTrue(opts.dryRun);
        cb(null, {});
      });
    cli.exec();
    sinon.restore();
    assert.isTrue(
      log.calledOnceWithExactly("Dry run, %s is not modified", "package.json"),
    );
    assert.equals(process.exitCode, 0);
  });

  it("should not log dry run message when dry run is not enabled", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["upgrade-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "upgradeDependencies")
      .callsFake(function (opts, cb) {
        cb(null, {});
      });
    cli.exec();
    sinon.restore();
    assert.isTrue(log.notCalled);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - pin-dependencies and unpin-dependencies", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should log each pin message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["pin-dependencies"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "pinDependencies")
      .callsFake(function (opts, cb) {
        assert.equals(opts, { dryRun: undefined });
        cb(null, ["message1", "message2"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [["message1"], ["message2"]]);
    assert.equals(process.exitCode, 0);
  });

  it("should pass range option and log dry run notice", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["unpin-dependencies"].action({
        range: "~",
        dryRun: true,
      });
    });
    sinon
      .stub(PkjUtil.prototype, "unpinDependencies")
      .callsFake(function (opts, cb) {
        assert.equals(opts, { range: "~", dryRun: true });
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [
      ["message1"],
      ["Dry run, %s is not modified", "package.json"],
    ]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - set-range-style", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass style argument and dry run option and log each message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["set-range-style"].action({
        args: ["~"],
        dryRun: true,
      });
    });
    sinon
      .stub(PkjUtil.prototype, "setRangeStyle")
      .callsFake(function (style, opts, cb) {
        assert.equals(style, "~");
        assert.equals(opts, { dryRun: true });
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [
      ["message1"],
      ["Dry run, %s is not modified", "package.json"],
    ]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - sync-lockfile-versions", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass dry run option and log each message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sync-lockfile-versions"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "syncLockfileVersions")
      .callsFake(function (opts, cb) {
        assert.equals(opts, { dryRun: undefined });
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [["message1"]]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - sync-overrides", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass registry and dry run options and log each message when there are messages", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sync-overrides"].action({
        registry: "https://someregistry",
        dryRun: true,
      });
    });
    sinon
      .stub(PkjUtil.prototype, "syncOverrides")
      .callsFake(function (opts, cb) {
        assert.equals(opts, {
          registry: "https://someregistry",
          dryRun: true,
        });
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [
      ["message1"],
      ["Dry run, %s is not modified", "package.json"],
    ]);
    assert.equals(process.exitCode, 0);
  });

  it("should log that overrides are in sync when there is no message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sync-overrides"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "syncOverrides")
      .callsFake(function (opts, cb) {
        cb(null, []);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [
      ["No vulnerable sub-dependencies, overrides are in sync"],
    ]);
    assert.equals(process.exitCode, 0);
  });

  it("should set exit code 1 when syncing fails", function () {
    const error = sinon.stub(console, "error");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["sync-overrides"].action({});
    });
    sinon
      .stub(PkjUtil.prototype, "syncOverrides")
      .callsFake(function (opts, cb) {
        cb(new Error("some error"));
      });
    cli.exec();
    sinon.restore();
    assert.equals(error.args.length, 1);
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - remove-dependency", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass names and log each message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["remove-dependency"].action({ args: ["x", "y"] });
    });
    sinon
      .stub(PkjUtil.prototype, "removeDependencies")
      .callsFake(function (names, cb) {
        assert.equals(names, ["x", "y"]);
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [["message1"]]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - set-field", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass path, value, and options and log each message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["set-field"].action({
        args: ["private", "true"],
        string: true,
        dryRun: true,
      });
    });
    sinon
      .stub(PkjUtil.prototype, "setField")
      .callsFake(function (path, value, opts, cb) {
        assert.equals(path, "private");
        assert.equals(value, "true");
        assert.equals(opts, { string: true, dryRun: true });
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [
      ["message1"],
      ["Dry run, %s is not modified", "package.json"],
    ]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - apply-template", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass template file and options and log each message", function () {
    const log = sinon.stub(console, "log");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["apply-template"].action({
        args: ["template.json"],
        keepExisting: true,
      });
    });
    sinon
      .stub(PkjUtil.prototype, "applyTemplate")
      .callsFake(function (file, opts, cb) {
        assert.equals(file, "template.json");
        assert.equals(opts, { keepExisting: true, dryRun: undefined });
        cb(null, ["message1"]);
      });
    cli.exec();
    sinon.restore();
    assert.equals(log.args, [["message1"]]);
    assert.equals(process.exitCode, 0);
  });
});

describe("cli - diff", function () {
  beforeEach(function () {
    this.log = sinon.stub(console, "log");
    this.error = sinon.stub(console, "error");
  });

  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  function run(args, changes) {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands.diff.action(args);
    });
    return sinon.stub(PkjUtil, "diff").callsArgWith(2, null, changes);
  }

  it("should compare against the --file package.json and log each change", function () {
    sinon.stub(commander, "opts").returns({ file: "some/package.json" });
    const diff = run({ args: ["HEAD:package.json"] }, [
      { change: "added", path: "a", to: 1 },
      { change: "removed", path: "b", from: "x" },
      { change: "changed", path: "c", from: [1], to: [2] },
    ]);
    cli.exec();
    assert.equals(diff.args[0].slice(0, 2), [
      "HEAD:package.json",
      "some/package.json",
    ]);
    assert.equals(this.log.args, [
      ["+ %s: %s", "a", "1"],
      ["- %s: %s", "b", '"x"'],
      ["~ %s: %s -> %s", "c", "[1]", "[2]"],
    ]);
    assert.equals(process.exitCode, 0);
  });

  it("should compare against package.json when --file is not set and log no differences", function () {
    sinon.stub(commander, "opts").returns({});
    const diff = run({ args: ["HEAD:package.json"] }, []);
    cli.exec();
    assert.equals(diff.args[0][1], "package.json");
    assert.equals(this.log.args, [["No differences"]]);
  });

  it("should compare the two sources and log changes as JSON when json flag is set", function () {
    const changes = [{ change: "added", path: "a", to: 1 }];
    const diff = run({ args: ["a.json", "b.json"], json: true }, changes);
    cli.exec();
    assert.equals(diff.args[0].slice(0, 2), ["a.json", "b.json"]);
    assert.equals(this.log.args, [[JSON.stringify(changes, null, 2)]]);
  });

  it("should log usage error when there is no source", function () {
    const diff = run({ args: [] }, []);
    cli.exec();
    assert.equals(diff.callCount, 0);
    assert.equals(process.exitCode, 1);
  });

  it("should log usage error when there are too many sources", function () {
    const diff = run({ args: ["a", "b", "c"] }, []);
    cli.exec();
    assert.equals(diff.callCount, 0);
    assert.equals(process.exitCode, 1);
  });
});

describe("cli - set-node-engine", function () {
  afterEach(function () {
    process.exitCode = undefined;
    sinon.restore();
  });

  it("should pass version and exit when set-node-engine is called", function () {
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["set-node-engine"].action({ args: [">= 4.0"] });
    });
    sinon
      .stub(PkjUtil.prototype, "setNodeEngine")
      .callsFake(function (version, cb) {
        assert.equals(version, ">= 4.0");
        cb(null);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });

  it("should set exit code without calling process.exit so that pending output is flushed", function () {
    const exit = sinon.stub(process, "exit");
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["set-node-engine"].action({ args: [">= 4.0"] });
    });
    sinon
      .stub(PkjUtil.prototype, "setNodeEngine")
      .callsFake(function (version, cb) {
        cb(null);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
    assert.isTrue(exit.notCalled);
  });

  it("should use the file from global option when file option is specified", function () {
    sinon.stub(commander, "opts").returns({ file: "somepackage.json" });
    sinon.stub(bag, "command").value(function (base, actions) {
      actions.commands["set-node-engine"].action({ args: [">= 4.0"] });
    });
    sinon
      .stub(PkjUtil.prototype, "setNodeEngine")
      .callsFake(function (version, cb) {
        assert.equals(this.file, "somepackage.json");
        assert.equals(version, ">= 4.0");
        cb(null);
      });
    cli.exec();
    assert.equals(process.exitCode, 0);
  });
});
