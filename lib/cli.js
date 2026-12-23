/**
 * @module cli
 */
"use strict";
import async from "async";
import bag from "bagofcli";
import "colors";
import { program as commander } from "commander";
import fs from "fs";
import p from "path";
import { fileURLToPath } from "url";
import util from "util";
import PkjUtil from "./pkjutil.js";

const DIRNAME = p.dirname(fileURLToPath(import.meta.url));

// characters that make the --file option value a glob pattern
const GLOB_CHARS = /[*?[\]{}]/;
// notes for dependencies that are not regular dependencies in a tree
const TREE_TYPE_NOTES = {
  devDependencies: "dev",
  optionalDependencies: "optional",
  peerDependencies: "peer",
};

/**
 * Create a callback that prints the result or the error, then sets the
 * process exit code, status code 1 on error and 0 on success.
 * The process exits by itself once everything written to stdout and stderr
 * has been flushed. Calling process.exit() instead would drop output that
 * hasn't been written to a pipe yet, e.g. when a long output is piped to a
 * busy reader.
 *
 * @private
 * @param {Function} [successCb] - function to print the result with
 * @return {Function} standard cb(err, result) callback
 */
function _exitCb(successCb) {
  return function (err, result) {
    if (err) {
      console.error(err.message.red);
      process.exitCode = 1;
    } else {
      if (successCb) {
        successCb(result);
      }
      process.exitCode = 0;
    }
  };
}

/**
 * Split a comma separated list option value into its trimmed, non-empty
 * items.
 *
 * @private
 * @param {String} [value] - comma separated list, e.g. "dep1, dep2"
 * @return {Array} list items, empty when value is not provided
 */
function _splitList(value) {
  return (value || "")
    .split(",")
    .map(function (item) {
      return item.trim();
    })
    .filter(function (item) {
      return item !== "";
    });
}

/**
 * Resolve the --file option value into package.json file paths.
 * A glob pattern, e.g. "apps/{web,api}/package.json", is expanded to the
 * matching files in alphabetical order, skipping node_modules directories.
 *
 * @private
 * @param {String} [file] - package.json file path or glob pattern
 * @return {Array} package.json file paths, a single undefined item when file
 *   is not provided so that the default package.json is used
 */
function _files(file) {
  if (!file || !GLOB_CHARS.test(file)) {
    return [file];
  }
  return fs
    .globSync(file, {
      exclude: function (name) {
        return p.basename(name) === "node_modules";
      },
    })
    .sort();
}

/**
 * Print a result as indented JSON.
 *
 * @private
 * @param {Object} result - result to print
 */
function _printJson(result) {
  console.log(JSON.stringify(result, null, 2));
}

/**
 * Convert the problems found by a check into an error, so that a check with
 * problems fails. Each problem is printed to stderr.
 *
 * @private
 * @param {Function} cb - standard cb(err, result) callback
 * @return {Function} standard cb(err, result) callback, result is an array of
 *   problem messages
 */
function _problemsCb(cb) {
  return function (err, problems) {
    if (!err && problems.length > 0) {
      problems.forEach(function (problem) {
        console.error(problem);
      });
      err = new Error(
        util.format(
          "%d problem%s found",
          problems.length,
          problems.length === 1 ? "" : "s",
        ),
      );
    }
    cb(err, problems);
  };
}

/**
 * Run a task against each package.json file from the --file option, then
 * set the process exit code.
 * With a single file, the result or the error is printed as is. With
 * multiple files from a glob pattern, each file is processed in turn under a
 * header line with its path, and the process exits with status code 1 when
 * any of them fails.
 *
 * With JSON output, the result is printed as JSON instead, and with multiple
 * files, as a single JSON object keyed by file path without header lines.
 *
 * @private
 * @param {Function} task - task function in the form task(pkjUtil, cb)
 * @param {Function} [print] - function in the form print(result, pkjUtil) to
 *   print the task result with
 * @param {Boolean} [json] - print the task result as JSON
 */
function _run(task, print, json) {
  const pattern = commander.opts().file;
  const files = _files(pattern);
  const results = {};
  if (json) {
    print = _printJson;
  }
  print = print || function () {};

  if (files.length === 0) {
    _exitCb()(new Error(util.format("No file matches %s", pattern)));
  } else if (files.length === 1) {
    const pkjUtil = new PkjUtil(files[0]);
    task(
      pkjUtil,
      _exitCb(function (result) {
        print(result, pkjUtil);
      }),
    );
  } else {
    let failures = 0;
    async.eachSeries(
      files,
      function (file, next) {
        const pkjUtil = new PkjUtil(file);
        if (!json) {
          console.log("== %s", file);
        }
        task(pkjUtil, function (err, result) {
          if (err) {
            console.error(err.message.red);
            failures += 1;
          } else if (json) {
            results[file] = result;
          } else {
            print(result, pkjUtil);
          }
          next();
        });
      },
      function () {
        if (json) {
          _printJson(results);
        }
        _exitCb()(
          failures > 0
            ? new Error(
                util.format("%d of %d files failed", failures, files.length),
              )
            : null,
        );
      },
    );
  }
}

/**
 * Create an action handler that lists dependencies of a given type and
 * prints each one.
 *
 * @private
 * @param {String} [type] - dependencies type, all types when not provided
 * @return {Function} action handler, called with command options, prints
 *   the dependencies as a JSON array when args.json is true
 */
function _listAction(type) {
  return function (args) {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.listDependencies(type, cb);
      },
      function (result) {
        result.forEach(function (module) {
          console.log(module);
        });
      },
      args.json,
    );
  };
}

/**
 * Create an action handler that sorts dependencies of a given type in
 * alphabetical order.
 *
 * @private
 * @param {String} [type] - dependencies type, all types when not provided
 * @return {Function} action handler
 */
function _sortAction(type) {
  return function () {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.sortDependencies(type, cb);
      },
      function () {
        console.log("Dependencies sorted");
      },
    );
  };
}

/**
 * Create an action handler that upgrades the package version and prints the
 * new version.
 *
 * @private
 * @param {String} type - version type (major, minor, patch)
 * @return {Function} action handler, called with command options, prints
 *   only the version number when args.parsable is true
 */
function _upgradeVersionAction(type) {
  return function (args) {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.upgradeVersion(type, cb);
      },
      function (pkg) {
        if (args.parsable) {
          console.log(pkg.version);
        } else {
          console.log("Upgraded version to %s", pkg.version);
        }
      },
    );
  };
}

/**
 * Action handler for set-node-engine command.
 *
 * @private
 * @param {Object} args - command arguments, node engine version in args.args[0]
 */
function _setNodeEngine(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.setNodeEngine(args.args[0], cb);
  });
}

/**
 * Action handler for sort-fields command.
 *
 * @private
 */
function _sortFields() {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.sortFields(cb);
    },
    function () {
      console.log("Fields sorted");
    },
  );
}

/**
 * Action handler for normalise command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.dryRun] - don't write the package.json file
 */
function _normalise(args) {
  const printRewrite = _printRewrite(args);
  _run(
    function (pkjUtil, cb) {
      pkjUtil.normalise({ dryRun: args.dryRun }, cb);
    },
    function (messages, pkjUtil) {
      if (messages.length === 0) {
        console.log("Nothing to normalise");
      }
      printRewrite(messages, pkjUtil);
    },
  );
}

/**
 * Action handler for check-sorted command.
 *
 * @private
 */
function _checkSorted() {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.checkSorted(null, _problemsCb(cb));
    },
    function () {
      console.log("Dependencies are sorted");
    },
  );
}

/**
 * Action handler for check-licenses command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.allow] - comma separated allowed license IDs
 * @param {String} [args.deny] - comma separated denied license IDs
 */
function _checkLicenses(args) {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.checkLicenses(
        { allow: _splitList(args.allow), deny: _splitList(args.deny) },
        _problemsCb(cb),
      );
    },
    function () {
      console.log("All licenses are allowed");
    },
  );
}

/**
 * Action handler for check-consistency command, checks all package.json
 * files from the --file option together instead of one by one.
 *
 * @private
 */
function _checkConsistency() {
  const pattern = commander.opts().file;
  const files = _files(pattern);
  const exitCb = _exitCb(function () {
    console.log("Dependency versions are consistent");
  });
  if (files.length === 0) {
    exitCb(new Error(util.format("No file matches %s", pattern)));
  } else {
    PkjUtil.checkConsistency(
      files.map(function (file) {
        return file || "package.json";
      }),
      _problemsCb(exitCb),
    );
  }
}

/**
 * Action handler for validate command.
 *
 * @private
 */
function _validate() {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.validate(_problemsCb(cb));
    },
    function (result, pkjUtil) {
      console.log("%s is valid", pkjUtil.file);
    },
  );
}

/**
 * Action handler for check-engines command.
 *
 * @private
 */
function _checkEngines() {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.checkEngines(_problemsCb(cb));
    },
    function () {
      console.log("Node engine version range is supported by all packages");
    },
  );
}

/**
 * Action handler for check-duplicates command.
 *
 * @private
 */
function _checkDuplicates() {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.checkDuplicates(_problemsCb(cb));
    },
    function () {
      console.log("No duplicate dependencies");
    },
  );
}

/**
 * Action handler for check-unused command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.dev] - also check devDependencies
 * @param {String} [args.ignore] - comma separated names of directories to
 *   skip
 */
function _checkUnused(args) {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.checkUnused(
        { dev: args.dev, ignore: _splitList(args.ignore) },
        _problemsCb(cb),
      );
    },
    function () {
      console.log("All dependencies are imported");
    },
  );
}

/**
 * Action handler for check-missing command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.ignore] - comma separated names of directories to
 *   skip
 */
function _checkMissing(args) {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.checkMissing(
        { ignore: _splitList(args.ignore) },
        _problemsCb(cb),
      );
    },
    function () {
      console.log("All imported packages are declared");
    },
  );
}

/**
 * Print each message of a dependencies rewrite, followed by a notice when
 * it's a dry run.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.dryRun] - whether package.json is not written
 * @return {Function} print function in the form print(messages, pkjUtil)
 */
function _printRewrite(args) {
  return function (messages, pkjUtil) {
    messages.forEach(function (message) {
      console.log(message);
    });
    if (args.dryRun) {
      console.log("Dry run, %s is not modified", pkjUtil.file);
    }
  };
}

/**
 * Action handler for pin-dependencies command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.dryRun] - don't write the package.json file
 */
function _pinDependencies(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.pinDependencies({ dryRun: args.dryRun }, cb);
  }, _printRewrite(args));
}

/**
 * Action handler for unpin-dependencies command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.range] - range operator to unpin with, ^ or ~
 * @param {Boolean} [args.dryRun] - don't write the package.json file
 */
function _unpinDependencies(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.unpinDependencies({ range: args.range, dryRun: args.dryRun }, cb);
  }, _printRewrite(args));
}

/**
 * Action handler for set-range-style command.
 *
 * @private
 * @param {Object} args - command arguments and options, range style in
 *   args.args[0]
 * @param {Boolean} [args.dryRun] - don't write the package.json file
 */
function _setRangeStyle(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.setRangeStyle(args.args[0], { dryRun: args.dryRun }, cb);
  }, _printRewrite(args));
}

/**
 * Action handler for sync-lockfile-versions command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.dryRun] - don't write the package.json file
 */
function _syncLockfileVersions(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.syncLockfileVersions({ dryRun: args.dryRun }, cb);
  }, _printRewrite(args));
}

/**
 * Action handler for sync-overrides command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.registry] - npm registry URL
 * @param {Boolean} [args.dryRun] - don't write the package.json file
 */
function _syncOverrides(args) {
  const printRewrite = _printRewrite(args);
  _run(
    function (pkjUtil, cb) {
      pkjUtil.syncOverrides(
        { registry: args.registry, dryRun: args.dryRun },
        cb,
      );
    },
    function (messages, pkjUtil) {
      if (messages.length === 0) {
        console.log("No vulnerable sub-dependencies, overrides are in sync");
      }
      printRewrite(messages, pkjUtil);
    },
  );
}

/**
 * Action handler for remove-dependency command.
 *
 * @private
 * @param {Object} args - command arguments, dependency names in args.args
 */
function _removeDependency(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.removeDependencies(args.args, cb);
  }, _printRewrite(args));
}

/**
 * Action handler for set-field command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Array} args.args - field path and value
 * @param {Boolean} [args.string] - use the value as a string
 * @param {Boolean} [args.dryRun] - don't write package.json
 */
function _setField(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.setField(
      args.args[0],
      args.args[1],
      { string: args.string, dryRun: args.dryRun },
      cb,
    );
  }, _printRewrite(args));
}

/**
 * Action handler for apply-template command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Array} args.args - template file path
 * @param {Boolean} [args.keepExisting] - only add missing fields
 * @param {Boolean} [args.dryRun] - don't write package.json
 */
function _applyTemplate(args) {
  _run(function (pkjUtil, cb) {
    pkjUtil.applyTemplate(
      args.args[0],
      { keepExisting: args.keepExisting, dryRun: args.dryRun },
      cb,
    );
  }, _printRewrite(args));
}

/**
 * Action handler for diff command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Array} args.args - sources before and after, after defaults to
 *   the --file package.json
 * @param {Boolean} [args.json] - print the result as JSON
 */
function _diff(args) {
  const exitCb = _exitCb(function (changes) {
    if (args.json) {
      _printJson(changes);
    } else if (changes.length === 0) {
      console.log("No differences");
    } else {
      changes.forEach(function (change) {
        if (change.change === "added") {
          console.log("+ %s: %s", change.path, JSON.stringify(change.to));
        } else if (change.change === "removed") {
          console.log("- %s: %s", change.path, JSON.stringify(change.from));
        } else {
          console.log(
            "~ %s: %s -> %s",
            change.path,
            JSON.stringify(change.from),
            JSON.stringify(change.to),
          );
        }
      });
    }
  });
  const sources = args.args;
  if (sources.length < 1 || sources.length > 2) {
    exitCb(new Error("Usage: pkjutil diff <a> [b]"));
  } else {
    PkjUtil.diff(
      sources[0],
      sources[1] || commander.opts().file || "package.json",
      exitCb,
    );
  }
}

/**
 * Print a dependency tree node and its dependencies.
 *
 * @private
 * @param {Object} node - dependency tree node
 * @param {String} prefix - prefix of the dependencies lines
 */
function _printTree(node, prefix) {
  (node.dependencies || []).forEach(function (dep, i, deps) {
    const last = i === deps.length - 1;
    const label = dep.missing
      ? util.format("%s@%s missing", dep.name, dep.range)
      : util.format("%s@%s", dep.name, dep.version);
    const notes = []
      .concat(TREE_TYPE_NOTES[dep.type] ? [TREE_TYPE_NOTES[dep.type]] : [])
      .concat(dep.deduped ? ["deduped"] : [])
      .concat(dep.cycle ? ["cycle"] : []);
    console.log(
      "%s%s %s%s",
      prefix,
      last ? "└──" : "├──",
      label,
      notes.length > 0 ? " (" + notes.join(", ") + ")" : "",
    );
    _printTree(dep, prefix + (last ? "    " : "│   "));
  });
}

/**
 * Action handler for traverse-dependencies command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.depth] - list the installed dependencies tree up to
 *   this depth
 * @param {String} [args.why] - list the dependency paths to this package
 * @param {Boolean} [args.duplicates] - list packages installed in more than
 *   one version
 * @param {Boolean} [args.json] - print the result as JSON
 */
function _traverseDependencies(args) {
  const modes = ["depth", "why", "duplicates"].filter(function (mode) {
    return args[mode] !== undefined;
  });
  if (modes.length > 1) {
    _exitCb()(
      new Error("Only one of --depth, --why, and --duplicates can be used"),
    );
  } else if (args.depth !== undefined) {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.dependencyTree(Number(args.depth), cb);
      },
      function (tree) {
        console.log("%s@%s", tree.name, tree.version);
        _printTree(tree, "");
      },
      args.json,
    );
  } else if (args.why !== undefined) {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.whyDependency(args.why, cb);
      },
      function (result) {
        result.paths.forEach(function (path) {
          console.log(
            path
              .map(function (node) {
                const note = TREE_TYPE_NOTES[node.type];
                return util.format(
                  "%s@%s%s",
                  node.name,
                  node.version,
                  note ? " (" + note + ")" : "",
                );
              })
              .join(" > "),
          );
        });
        if (result.truncated) {
          console.log("More paths are not listed");
        }
      },
      args.json,
    );
  } else if (args.duplicates) {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.installedDuplicates(cb);
      },
      function (result) {
        const names = Object.keys(result);
        if (names.length === 0) {
          console.log("No package is installed in more than one version");
        }
        names.forEach(function (name) {
          console.log("%s: %s", name, result[name].join(", "));
        });
      },
      args.json,
    );
  } else {
    _run(
      function (pkjUtil, cb) {
        pkjUtil.traverseDependencies(cb);
      },
      function (result) {
        Object.keys(result).forEach(function (name) {
          console.log("* %s", name);
          Object.keys(result[name]).forEach(function (type) {
            console.log("  - %s:", type);
            Object.keys(result[name][type]).forEach(function (dependency) {
              console.log(
                "    - %s: %s",
                dependency,
                result[name][type][dependency],
              );
            });
          });
        });
      },
      args.json,
    );
  }
}

/**
 * Action handler for upgrade-dependencies command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.registry] - npm registry URL
 * @param {String} [args.level] - how far to upgrade (major, minor, patch)
 * @param {String} [args.exclude] - comma separated names of dependencies to
 *   keep as they are
 * @param {Boolean} [args.dryRun] - log the upgrades without writing the
 *   package.json file
 */
function _upgradeDependencies(args) {
  _run(
    function (pkjUtil, cb) {
      pkjUtil.upgradeDependencies(
        {
          registry: args.registry,
          level: args.level,
          exclude: _splitList(args.exclude),
          dryRun: args.dryRun,
        },
        cb,
      );
    },
    function (result, pkjUtil) {
      if (args.dryRun) {
        console.log("Dry run, %s is not modified", pkjUtil.file);
      }
    },
  );
}

/**
 * Execute PkjUtil CLI.
 */
function exec() {
  const actions = {
    commands: {
      "list-dependencies": { action: _listAction("dependencies") },
      "list-devdependencies": { action: _listAction("devDependencies") },
      "list-peerdependencies": { action: _listAction("peerDependencies") },
      "list-optdependencies": { action: _listAction("optDependencies") },
      "list-alldependencies": { action: _listAction(null) },
      "set-node-engine": { action: _setNodeEngine },
      "sort-dependencies": { action: _sortAction("dependencies") },
      "sort-devdependencies": { action: _sortAction("devDependencies") },
      "sort-peerdependencies": { action: _sortAction("peerDependencies") },
      "sort-optdependencies": { action: _sortAction("optDependencies") },
      "sort-alldependencies": { action: _sortAction(null) },
      "sort-fields": { action: _sortFields },
      normalise: { action: _normalise },
      validate: { action: _validate },
      "check-sorted": { action: _checkSorted },
      "check-licenses": { action: _checkLicenses },
      "check-engines": { action: _checkEngines },
      "check-duplicates": { action: _checkDuplicates },
      "check-unused": { action: _checkUnused },
      "check-missing": { action: _checkMissing },
      "check-consistency": { action: _checkConsistency },
      "traverse-dependencies": { action: _traverseDependencies },
      "upgrade-version-patch": { action: _upgradeVersionAction("patch") },
      "upgrade-version-minor": { action: _upgradeVersionAction("minor") },
      "upgrade-version-major": { action: _upgradeVersionAction("major") },
      "upgrade-version": { action: _upgradeVersionAction("patch") },
      "upgrade-dependencies": { action: _upgradeDependencies },
      "pin-dependencies": { action: _pinDependencies },
      "unpin-dependencies": { action: _unpinDependencies },
      "set-range-style": { action: _setRangeStyle },
      "sync-lockfile-versions": { action: _syncLockfileVersions },
      "sync-overrides": { action: _syncOverrides },
      "remove-dependency": { action: _removeDependency },
      "set-field": { action: _setField },
      "apply-template": { action: _applyTemplate },
      diff: { action: _diff },
    },
  };

  bag.command(DIRNAME, actions);
}

const exports = {
  exec: exec,
};

export { exports as default };
