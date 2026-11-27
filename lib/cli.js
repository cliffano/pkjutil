/**
 * @module cli
 */
"use strict";
import bag from "bagofcli";
import { program as commander } from "commander";
import p from "path";
import { fileURLToPath } from "url";
import util from "util";
import PkjUtil from "./pkjutil.js";

const DIRNAME = p.dirname(fileURLToPath(import.meta.url));

/**
 * List dependencies of a given type and print each one.
 *
 * @private
 * @param {String} [type] - dependencies type, all types when not provided
 * @param {String} [file] - path to package.json file
 */
function _list(type, file) {
  const pkjUtil = new PkjUtil(file);
  pkjUtil.listDependencies(
    type,
    bag.exitCb(null, function (result) {
      result.forEach(function (module) {
        console.log(module);
      });
    }),
  );
}

/**
 * Action handler for list-dependencies command.
 *
 * @private
 */
function _listDependencies() {
  _list("dependencies", commander.opts().file);
}

/**
 * Action handler for list-devdependencies command.
 *
 * @private
 */
function _listDevDependencies() {
  _list("devDependencies", commander.opts().file);
}

/**
 * Action handler for list-peerdependencies command.
 *
 * @private
 */
function _listPeerDependencies() {
  _list("peerDependencies", commander.opts().file);
}

/**
 * Action handler for list-optdependencies command.
 *
 * @private
 */
function _listOptDependencies() {
  _list("optDependencies", commander.opts().file);
}

/**
 * Action handler for list-alldependencies command.
 *
 * @private
 */
function _listAllDependencies() {
  _list(null, commander.opts().file);
}

/**
 * Action handler for set-node-engine command.
 *
 * @private
 * @param {Object} args - command arguments, node engine version in args.args[0]
 */
function _setNodeEngine(args) {
  const version = args.args[0];
  const pkjUtil = new PkjUtil(commander.opts().file);
  pkjUtil.setNodeEngine(version, bag.exit);
}

/**
 * Sort dependencies of a given type in alphabetical order.
 *
 * @private
 * @param {String} [type] - dependencies type, all types when not provided
 * @param {String} [file] - path to package.json file
 */
function _sort(type, file) {
  const pkjUtil = new PkjUtil(file);
  pkjUtil.sortDependencies(
    type,
    bag.exitCb(null, function () {
      console.log("Dependencies sorted");
    }),
  );
}

/**
 * Action handler for sort-dependencies command.
 *
 * @private
 */
function _sortDependencies() {
  _sort("dependencies", commander.opts().file);
}

/**
 * Action handler for sort-devdependencies command.
 *
 * @private
 */
function _sortDevDependencies() {
  _sort("devDependencies", commander.opts().file);
}

/**
 * Action handler for sort-peerdependencies command.
 *
 * @private
 */
function _sortPeerDependencies() {
  _sort("peerDependencies", commander.opts().file);
}

/**
 * Action handler for sort-optdependencies command.
 *
 * @private
 */
function _sortOptDependencies() {
  _sort("optDependencies", commander.opts().file);
}

/**
 * Action handler for sort-alldependencies command.
 *
 * @private
 */
function _sortAllDependencies() {
  _sort(null, commander.opts().file);
}

/**
 * Create a callback that reports the result of a check: each problem is
 * printed to stderr and the process exits with status code 1, or the success
 * message is printed and the process exits with status code 0 when there is
 * no problem.
 *
 * @private
 * @param {String} successMessage - message to print when there is no problem
 * @return {Function} standard cb(err, result) callback, result is an array of
 *   problem messages
 */
function _reportCb(successMessage) {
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
    bag.exitCb(null, function () {
      console.log(successMessage);
    })(err, problems);
  };
}

/**
 * Action handler for check-sorted command.
 *
 * @private
 */
function _checkSorted() {
  const pkjUtil = new PkjUtil(commander.opts().file);
  pkjUtil.checkSorted(null, _reportCb("Dependencies are sorted"));
}

/**
 * Action handler for traverse-dependencies command.
 *
 * @private
 */
function _traverseDependencies() {
  const pkjUtil = new PkjUtil();
  pkjUtil.traverseDependencies(
    bag.exitCb(null, function (result) {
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
    }),
  );
}

/**
 * Upgrade package version and print the new version.
 *
 * @private
 * @param {String} type - version type (major, minor, patch)
 * @param {String} [file] - path to package.json file
 * @param {Boolean} [parsable] - print only the version number when true
 */
function _upgradeVersion(type, file, parsable) {
  const pkjUtil = new PkjUtil(file);
  pkjUtil.upgradeVersion(
    type,
    bag.exitCb(null, function (pkg) {
      if (parsable) {
        console.log(pkg.version);
      } else {
        console.log("Upgraded version to %s", pkg.version);
      }
    }),
  );
}

/**
 * Action handler for upgrade-version-patch and upgrade-version commands.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.parsable] - print only the version number when true
 */
function _upgradeVersionPatch(args) {
  _upgradeVersion("patch", commander.opts().file, args.parsable);
}

/**
 * Action handler for upgrade-version-minor command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.parsable] - print only the version number when true
 */
function _upgradeVersionMinor(args) {
  _upgradeVersion("minor", commander.opts().file, args.parsable);
}

/**
 * Action handler for upgrade-version-major command.
 *
 * @private
 * @param {Object} args - command options
 * @param {Boolean} [args.parsable] - print only the version number when true
 */
function _upgradeVersionMajor(args) {
  _upgradeVersion("major", commander.opts().file, args.parsable);
}

/**
 * Action handler for upgrade-dependencies command.
 *
 * @private
 * @param {Object} args - command options
 * @param {String} [args.registry] - npm registry URL
 */
function _upgradeDependencies(args) {
  const pkjUtil = new PkjUtil(commander.opts().file);
  pkjUtil.upgradeDependencies({ registry: args.registry }, bag.exit);
}

/**
 * Execute PkjUtil CLI.
 */
function exec() {
  const actions = {
    commands: {
      "list-dependencies": { action: _listDependencies },
      "list-devdependencies": { action: _listDevDependencies },
      "list-peerdependencies": { action: _listPeerDependencies },
      "list-optdependencies": { action: _listOptDependencies },
      "list-alldependencies": { action: _listAllDependencies },
      "set-node-engine": { action: _setNodeEngine },
      "sort-dependencies": { action: _sortDependencies },
      "sort-devdependencies": { action: _sortDevDependencies },
      "sort-peerdependencies": { action: _sortPeerDependencies },
      "sort-optdependencies": { action: _sortOptDependencies },
      "sort-alldependencies": { action: _sortAllDependencies },
      "check-sorted": { action: _checkSorted },
      "traverse-dependencies": { action: _traverseDependencies },
      "upgrade-version-patch": { action: _upgradeVersionPatch },
      "upgrade-version-minor": { action: _upgradeVersionMinor },
      "upgrade-version-major": { action: _upgradeVersionMajor },
      "upgrade-version": { action: _upgradeVersionPatch },
      "upgrade-dependencies": { action: _upgradeDependencies },
    },
  };

  bag.command(DIRNAME, actions);
}

const exports = {
  exec: exec,
};

export { exports as default };
