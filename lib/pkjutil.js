/**
 * @module pkjutil
 */
"use strict";
import _ from "lodash";
import async from "async";
import child_process from "child_process";
import "colors";
import fs from "fs";
import { builtinModules } from "module";
import p from "path";
import semver from "semver";
import util from "util";

const HTTP_TIMEOUT = 30000;

// npm registry abbreviated package metadata, carries all published versions
// without the full manifest of each version
const ABBREVIATED_METADATA_TYPE = "application/vnd.npm.install-v1+json";

// source files scanned for imports by check-unused and check-missing
const SOURCE_FILE_PATTERN = /\.(?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$/;

// module specifiers in import, export from, require(), and import() forms
const IMPORT_PATTERNS = [
  /\bimport\s+(?:[\w$*{}\s,]+?\s+from\s+)?["']([^"'\n]+)["']/g,
  /\bexport\s+[\w$*{}\s,]+?\s+from\s+["']([^"'\n]+)["']/g,
  /\b(?:require(?:\.resolve)?|import)\s*\(\s*["']([^"'\n]+)["']\s*\)/g,
];

// dependencies types whose versions are rewritten by pin-dependencies,
// unpin-dependencies, set-range-style, and sync-lockfile-versions, peer
// dependencies are left out since their ranges are for the package users
const REWRITE_TYPES = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "optDependencies",
];

// a single version with an optional ^ or ~ range operator, e.g. ^1.2.3
const PLAIN_VERSION_PATTERN =
  /^([\^~]?)v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/;

const RANGE_STYLES = ["^", "~", "exact"];

// standard order of package.json top level fields, used by sort-fields
const FIELD_ORDER = [
  "name",
  "version",
  "private",
  "description",
  "keywords",
  "homepage",
  "bugs",
  "repository",
  "funding",
  "license",
  "author",
  "contributors",
  "maintainers",
  "type",
  "exports",
  "main",
  "module",
  "browser",
  "types",
  "typings",
  "bin",
  "man",
  "directories",
  "files",
  "workspaces",
  "scripts",
  "config",
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "peerDependenciesMeta",
  "optionalDependencies",
  "optDependencies",
  "bundleDependencies",
  "bundledDependencies",
  "overrides",
  "engines",
  "os",
  "cpu",
  "preferGlobal",
  "publishConfig",
];

// repository shorthand, e.g. user/repo or gitlab:user/repo
const REPOSITORY_SHORTHAND_PATTERN =
  /^(?:(github|gitlab|bitbucket):)?([\w.-]+)\/([\w.-]+?)(?:\.git)?$/;

const REPOSITORY_HOSTS = {
  github: "github.com",
  gitlab: "gitlab.com",
  bitbucket: "bitbucket.org",
};

// git revision and path, e.g. HEAD:package.json or v1.0.0:./package.json
const GIT_SOURCE_PATTERN = /^[^-:][^:]*:.+$/;
// dependencies types followed when reading the installed packages graph,
// a dependency declared in more than one type takes the first one
const ROOT_GRAPH_TYPES = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];
const GRAPH_TYPES = [
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
];
// optional and peer dependencies are fine to be missing
const REQUIRED_GRAPH_TYPES = ["dependencies", "devDependencies"];
const MAX_WHY_PATHS = 100;
const UNSAFE_KEYS = ["__proto__", "constructor", "prototype"];
const DEPENDENCY_TYPES = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optDependencies",
];
// npm registry endpoint returning the advisories affecting the given package
// versions, the same endpoint used by npm audit
const BULK_ADVISORIES_PATH = "-/npm/v1/security/advisories/bulk";
// package.json field where sync-overrides tracks the overrides it manages,
// so that overrides written by hand are never changed or removed
const MANAGED_FIELD = "pkjutil";
const MANAGED_OVERRIDES_KEY = "managedOverrides";
const LOCK_PREFIX = "node_modules/";
const MAX_ADVISORY_IDS = 3;

/**
 * Get the location of the package that a package-lock.json location is
 * nested in, e.g. node_modules/a for node_modules/a/node_modules/@s/b.
 *
 * @private
 * @param {String} loc - package location in package-lock.json packages
 * @return {String} parent package location, an empty string for the root
 */
function _lockParent(loc) {
  const i = loc.lastIndexOf(LOCK_PREFIX);
  return i <= 0 ? "" : loc.slice(0, i - 1);
}

/**
 * Read the dependency graph from the packages of a package-lock.json file,
 * lockfileVersion 2 or 3. Each dependency is resolved the way Node.js does,
 * from the nearest node_modules directory up to the root.
 *
 * @private
 * @param {Object} lock - parsed package-lock.json object
 * @return {Object} graph, mapping each package location to its name,
 *   version, and edges, each edge has the dependency name, type, range, and
 *   loc, the location of the resolved package, the root package location is
 *   an empty string, dependencies that are not in the lockfile are left out
 */
function _lockGraph(lock) {
  const packages = lock.packages || {};

  function resolve(name, fromLoc) {
    let loc = fromLoc;
    for (;;) {
      const candidate = (loc ? loc + "/" : "") + LOCK_PREFIX + name;
      const entry = packages[candidate];
      if (_.isPlainObject(entry)) {
        return entry.link ? entry.resolved : candidate;
      }
      if (!loc) {
        return null;
      }
      loc = _lockParent(loc);
    }
  }

  const graph = {};
  Object.keys(packages).forEach(function (loc) {
    const entry = packages[loc];
    if (!_.isPlainObject(entry) || entry.link) {
      return;
    }
    const types = loc === "" ? ROOT_GRAPH_TYPES : GRAPH_TYPES;
    const names = {};
    const edges = [];
    types.forEach(function (type) {
      _.each(entry[type], function (range, name) {
        const depLoc = resolve(name, loc);
        if (!names[name] && depLoc && _.isPlainObject(packages[depLoc])) {
          names[name] = true;
          edges.push({ name: name, type: type, range: range, loc: depLoc });
        }
      });
    });
    graph[loc] = {
      name:
        entry.name ||
        (loc === ""
          ? ""
          : loc.slice(loc.lastIndexOf(LOCK_PREFIX) + LOCK_PREFIX.length)),
      version: entry.version,
      edges: edges,
    };
  });
  return graph;
}

/**
 * Get the package name from an overrides key, i.e. without the version
 * range, e.g. glob for glob@7 and @s/b for @s/b@^2.
 *
 * @private
 * @param {String} key - overrides key
 * @return {String} package name
 */
function _overrideName(key) {
  const i = key.indexOf("@", 1);
  return i === -1 ? key : key.slice(0, i);
}

/**
 * Get the advisories affecting a version.
 *
 * @private
 * @param {String} version - package version
 * @param {Array} advisories - advisories of the package, each one has a
 *   vulnerable_versions range
 * @return {Array} advisories whose vulnerable versions range has the version
 */
function _affecting(version, advisories) {
  return advisories.filter(function (advisory) {
    return (
      typeof advisory.vulnerable_versions === "string" &&
      semver.satisfies(version, advisory.vulnerable_versions)
    );
  });
}

/**
 * Get the IDs of advisories, the GHSA ID when the advisory URL has one, up
 * to MAX_ADVISORY_IDS of them followed by the number of the others.
 *
 * @private
 * @param {Array} advisories - advisories from the npm registry
 * @return {String} comma separated advisory IDs
 */
function _advisoryIds(advisories) {
  const ids = _.uniq(
    advisories.map(function (advisory) {
      const match = String(advisory.url || "").match(/GHSA(?:-\w{4}){3}$/);
      return match ? match[0] : String(advisory.id);
    }),
  );
  return ids.length > MAX_ADVISORY_IDS
    ? util.format(
        "%s, and %d more",
        ids.slice(0, MAX_ADVISORY_IDS).join(", "),
        ids.length - MAX_ADVISORY_IDS,
      )
    : ids.join(", ");
}

/**
 * Find the lowest version that fixes the advisories of a package, at or
 * above a minimum version, so that an override never downgrades a
 * dependency. A version in the same major as the minimum version is
 * preferred over a version in a newer major. The latest version in the
 * caret range of the fixed version has to be fixed too, since npm resolves
 * the override range to it.
 *
 * @private
 * @param {Array} versions - published versions of the package, in any order
 * @param {Array} advisories - advisories of the package
 * @param {String} minVersion - minimum version
 * @return {String} the fixed version, null when there is none
 */
function _fixedVersion(versions, advisories, minVersion) {
  const fixed = versions
    .filter(function (version) {
      return (
        semver.gte(version, minVersion) &&
        _affecting(version, advisories).length === 0 &&
        _affecting(semver.maxSatisfying(versions, "^" + version), advisories)
          .length === 0
      );
    })
    .sort(semver.compare);
  const sameMajor = fixed.find(function (version) {
    return semver.major(version) === semver.major(minVersion);
  });
  return sameMajor || fixed[0] || null;
}

/**
 * Get the names of packages targeted by overrides that are not managed by
 * sync-overrides, i.e. written by hand, at any depth.
 *
 * @private
 * @param {Object} overrides - overrides field of package.json
 * @param {Object} managed - managed overrides, mapping each overrides key to
 *   an array of the dependency names under it
 * @return {Object} set of package names, as object keys
 */
function _unmanagedTargets(overrides, managed) {
  const targets = {};
  function walk(obj, managedNames) {
    _.each(_.omit(obj, managedNames), function (value, key) {
      if (key === ".") {
        return;
      }
      if (!_.isPlainObject(value) || typeof value["."] === "string") {
        targets[_overrideName(key)] = true;
      }
      if (_.isPlainObject(value)) {
        walk(value, obj === overrides ? managed[key] || [] : []);
      }
    });
  }
  walk(overrides || {}, []);
  return targets;
}

// checks of the fields that are required unless the package is private,
// each returns a problem message, or null when the field is valid
const REQUIRED_FIELD_CHECKS = {
  name: _nameProblem,
  version: function (version) {
    return semver.valid(version)
      ? null
      : util.format("version %s is not a valid semver version", version);
  },
  license: _licenseFieldProblem,
};

/**
 * Check the name, version, and license fields, which are required unless
 * the package is private, and checked whenever they are set.
 *
 * @private
 * @param {Object} pkg - package.json content
 * @return {Array} problem messages
 */
function _requiredFieldProblems(pkg) {
  const required = pkg.private !== true;
  return _.compact(
    _.map(REQUIRED_FIELD_CHECKS, function (check, field) {
      return pkg[field] !== undefined || required ? check(pkg[field]) : null;
    }),
  );
}

/**
 * Check that engines.node is a valid semver range when it is set.
 *
 * @private
 * @param {Object} pkg - package.json content
 * @return {Array} problem messages
 */
function _enginesProblems(pkg) {
  const node = pkg.engines ? pkg.engines.node : undefined;
  if (node === undefined || semver.validRange(node)) {
    return [];
  }
  return [util.format("engines.node %s is not a valid semver range", node)];
}

/**
 * Check that each dependencies field maps names to string versions.
 *
 * @private
 * @param {Object} pkg - package.json content
 * @return {Array} problem messages
 */
function _dependencyTypeProblems(pkg) {
  const problems = [];
  DEPENDENCY_TYPES.concat(["optionalDependencies"]).forEach(function (type) {
    if (pkg[type] === undefined) {
      return;
    }
    if (!_.isPlainObject(pkg[type])) {
      problems.push(util.format("%s must be an object", type));
      return;
    }
    _.each(pkg[type], function (version, name) {
      if (typeof version !== "string") {
        problems.push(
          util.format("%s.%s version must be a string", type, name),
        );
      }
    });
  });
  return problems;
}

/**
 * Check that the files referred to in main, bin, and exports exist.
 *
 * @private
 * @param {Object} pkg - package.json content
 * @param {String} dir - package.json directory
 * @return {Array} problem messages
 */
function _missingFileProblems(pkg, dir) {
  return _referencedFiles(pkg)
    .filter(function (ref) {
      return !fs.existsSync(p.join(dir, ref[1]));
    })
    .map(function (ref) {
      return util.format("%s file %s does not exist", ref[0], ref[1]);
    });
}

/**
 * Get the versions that npm resolves declared ranges to, deprecated
 * versions only when nothing else satisfies a range.
 *
 * @private
 * @param {Array} edges - edges with the declared range
 * @param {Object} versions - candidates (versions that are not deprecated)
 *   and versions (all published versions)
 * @return {Array} the resolved versions, newest first
 */
function _resolvedVersions(edges, versions) {
  return _.uniq(
    edges
      .map(function (edge) {
        return semver.validRange(edge.range)
          ? semver.maxSatisfying(versions.candidates, edge.range) ||
              semver.maxSatisfying(versions.versions, edge.range)
          : null;
      })
      .filter(Boolean),
  ).sort(semver.rcompare);
}

/**
 * Get the version that an override value resolves to.
 *
 * @private
 * @param {*} value - override value
 * @param {Object} versions - candidates (versions that are not deprecated)
 *   and versions (all published versions)
 * @return {String} the resolved version, null when the value is not a
 *   version range or nothing satisfies it
 */
function _overrideVersion(value, versions) {
  if (typeof value !== "string" || !semver.validRange(value)) {
    return null;
  }
  return (
    semver.maxSatisfying(versions.candidates, value) ||
    semver.maxSatisfying(versions.versions, value)
  );
}

/**
 * Add, update, and remove the overrides managed by sync-overrides.
 *
 * A vulnerable dependency is grouped by the package declaring it and that
 * package's major version, and overridden under an overrides key such as
 * glob@7, so that the override never applies to a newer major of the
 * declaring package, nor to the dependency where another package declares
 * it. An override is added when an installed version is vulnerable and the
 * latest version within a declared range is still vulnerable, i.e. a
 * package-lock.json update can't fix it. A managed override is removed once
 * the latest versions within the declared ranges are no longer vulnerable,
 * or when no package declares the dependency anymore. Direct dependencies
 * and overrides written by hand are never changed.
 *
 * @private
 * @param {Object} pkg - parsed package.json object, modified in place
 * @param {Object} graph - dependency graph from _lockGraph
 * @param {Object} versionsByName - maps each dependency name to an object
 *   with versions, all published versions, and candidates, the published
 *   versions that are neither pre-release nor deprecated
 * @param {Object} advisoriesByName - maps each dependency name to its
 *   advisories
 * @return {Object} result, with messages, an array of messages describing
 *   each change or finding, and changed, true when package.json is modified
 */
function _applyOverrides(pkg, graph, versionsByName, advisoriesByName) {
  const messages = [];
  const overrides = _.isPlainObject(pkg.overrides) ? pkg.overrides : {};
  const tracker = _.isPlainObject(pkg[MANAGED_FIELD]) ? pkg[MANAGED_FIELD] : {};
  let changed = false;

  // managed overrides that still exist, an override removed by hand is no
  // longer tracked
  const managed = {};
  _.each(tracker[MANAGED_OVERRIDES_KEY], function (names, key) {
    const kept = _.isPlainObject(overrides[key])
      ? _.filter(names, function (name) {
          return typeof name === "string" && _.has(overrides[key], name);
        })
      : [];
    if (kept.length > 0) {
      managed[key] = _.uniq(kept);
    }
  });
  if (!_.isEqual(managed, tracker[MANAGED_OVERRIDES_KEY] || {})) {
    changed = true;
  }
  const unmanaged = _unmanagedTargets(overrides, managed);

  function affecting(name, version) {
    return semver.valid(version)
      ? _affecting(version, advisoriesByName[name] || [])
      : [];
  }
  function isManaged(key, name) {
    return (managed[key] || []).includes(name);
  }
  function remove(key, name) {
    delete overrides[key][name];
    if (_.isEmpty(overrides[key])) {
      delete overrides[key];
    }
    managed[key] = _.without(managed[key], name);
    if (managed[key].length === 0) {
      delete managed[key];
    }
    changed = true;
  }

  const root = graph[""] || { edges: [] };
  root.edges.forEach(function (edge) {
    const version = graph[edge.loc].version;
    const found = affecting(edge.name, version);
    if (found.length > 0) {
      messages.push(
        util.format(
          "%s - %s - %s is vulnerable (%s), upgrade it instead, a direct dependency is never overridden",
          edge.name,
          edge.type,
          version,
          _advisoryIds(found),
        ),
      );
    }
  });

  // npm rejects an overrides key with a version range for a direct
  // dependency (EOVERRIDE), so a direct dependency is keyed by its name
  const directNames = _.map(root.edges, "name");
  function keyOf(node) {
    return directNames.includes(node.name)
      ? node.name
      : node.name + "@" + semver.major(node.version);
  }
  function isKeyed(node, loc) {
    return (
      loc !== "" &&
      semver.valid(node.version) &&
      !UNSAFE_KEYS.includes(node.name)
    );
  }

  // group the edges to each vulnerable or overridden dependency by the
  // overrides key of the declaring package, along with the dependents of
  // each package location
  const groups = {};
  const dependents = {};
  _.each(graph, function (node, loc) {
    node.edges.forEach(function (edge) {
      dependents[edge.loc] = (dependents[edge.loc] || []).concat([loc]);
    });
    if (!isKeyed(node, loc)) {
      return;
    }
    const key = keyOf(node);
    node.edges.forEach(function (edge) {
      if (!_.has(versionsByName, edge.name)) {
        return;
      }
      const id = key + " " + edge.name;
      groups[id] = groups[id] || {
        key: key,
        name: edge.name,
        edges: [],
        locs: [],
      };
      groups[id].edges.push({
        range: edge.range,
        version: graph[edge.loc].version,
        loc: edge.loc,
      });
      groups[id].locs = _.union(groups[id].locs, [loc]);
    });
  });

  function affectingAll(name, versions) {
    return _.uniqBy(
      _.flatMap(versions, function (version) {
        return affecting(name, version);
      }),
      "id",
    );
  }

  // npm install keeps a locked version that predates an override, so a
  // kept override is reported when package-lock.json doesn't follow it
  function staleMessage(ctx, value) {
    const stale = _.uniqBy(
      ctx.group.edges.filter(function (edge) {
        return (
          semver.valid(edge.version) && !semver.satisfies(edge.version, value)
        );
      }),
      "loc",
    );
    if (stale.length === 0) {
      return null;
    }
    const found = affectingAll(ctx.name, _.map(stale, "version"));
    return util.format(
      "%s - not applied, package-lock.json has %s%s, remove %s from package-lock.json and run npm install",
      ctx.label,
      _.uniq(_.map(stale, "version")).sort(semver.compare).join(", "),
      found.length > 0
        ? util.format(" which is vulnerable (%s)", _advisoryIds(found))
        : "",
      _.map(stale, "loc").sort().join(", "),
    );
  }

  // when the declared ranges already resolve to fixed versions, a managed
  // override is removed, otherwise the lock file only needs re-resolving
  function planResolvedFixed(ctx) {
    if (ctx.stillAffecting.length > 0) {
      return null;
    }
    if (ctx.managedHere) {
      return {
        kind: "remove",
        message: util.format(
          "%s - removed, the declared ranges resolve to fixed versions",
          ctx.label,
        ),
      };
    }
    return {
      kind: "note",
      message: util.format(
        "%s - vulnerable (%s), no override needed since the declared ranges have a fixed version, re-resolve %s in package-lock.json",
        ctx.noteLabel,
        _advisoryIds(ctx.installed),
        ctx.name,
      ),
    };
  }

  // an override written by hand, or an overrides key that isn't an object,
  // is left alone
  function planSkipped(ctx) {
    if (!ctx.managedHere && unmanaged[ctx.name]) {
      return {
        kind: "note",
        message: util.format(
          "%s - skipped, %s is overridden by hand",
          ctx.noteLabel,
          ctx.name,
        ),
      };
    }
    if (_.has(overrides, ctx.key) && !_.isPlainObject(overrides[ctx.key])) {
      return {
        kind: "note",
        message: util.format(
          "%s - skipped, overrides.%s is not an object",
          ctx.noteLabel,
          ctx.key,
        ),
      };
    }
    return null;
  }

  // a managed override that already resolves to a fixed version at or
  // above the resolved one is kept, or pinned when it is a range
  function planCurrent(ctx) {
    const currentVersion = _overrideVersion(ctx.current, ctx.versions);
    if (
      !currentVersion ||
      affecting(ctx.name, currentVersion).length > 0 ||
      !semver.gte(currentVersion, ctx.resolved[0])
    ) {
      return null;
    }
    if (semver.valid(ctx.current)) {
      return {
        kind: "keep",
        message: staleMessage(ctx, ctx.current),
        value: ctx.current,
      };
    }
    // a range written by an earlier version of sync-overrides, npm 10 ci
    // fails once a newer version within it is published
    return {
      kind: "set",
      message: util.format(
        "%s - pinned %s to %s, an override range breaks npm ci on npm 10 once a newer version within it is published",
        ctx.label,
        ctx.current,
        currentVersion,
      ),
      value: currentVersion,
    };
  }

  // stillAffecting isn't empty here, so the name has advisories
  function planFix(ctx) {
    const fixed = _fixedVersion(
      ctx.versions.candidates,
      advisoriesByName[ctx.name],
      ctx.resolved[0],
    );
    if (!fixed) {
      return {
        kind: "note",
        message: util.format(
          "%s - vulnerable (%s), no fixed version at or above %s",
          ctx.noteLabel,
          _advisoryIds(ctx.stillAffecting),
          ctx.resolved[0],
        ),
      };
    }
    // an exact version, since npm 10 ci re-resolves an override range and
    // fails once a newer version within it is published, pinned to the
    // latest version in the caret range of the fixed version, i.e. what npm
    // would install for that range, which _fixedVersion checks is fixed
    const pinned = semver.maxSatisfying(ctx.versions.candidates, "^" + fixed);
    return {
      kind: "set",
      message: util.format(
        "%s - %s %s, fixes %s",
        ctx.label,
        ctx.current ? "updated to" : "added",
        pinned,
        _advisoryIds(ctx.stillAffecting),
      ),
      value: pinned,
    };
  }

  // plan a group, null when it needs no change nor any message
  function planGroup(group) {
    const ctx = {
      group: group,
      key: group.key,
      name: group.name,
      label: util.format("%s - overrides.%s", group.name, group.key),
      // a note isn't about an override, it names the declaring package
      noteLabel: util.format("%s - %s", group.name, group.key),
      versions: versionsByName[group.name],
      managedHere: isManaged(group.key, group.name),
      installed: affectingAll(group.name, _.map(group.edges, "version")),
    };
    if (ctx.installed.length === 0 && !ctx.managedHere) {
      return null;
    }
    ctx.current = ctx.managedHere ? overrides[ctx.key][ctx.name] : null;
    // the versions that npm resolves the declared ranges to without an
    // override
    ctx.resolved = _resolvedVersions(group.edges, ctx.versions);
    ctx.stillAffecting = affectingAll(group.name, ctx.resolved);
    return (
      planResolvedFixed(ctx) ||
      planSkipped(ctx) ||
      planCurrent(ctx) ||
      planFix(ctx)
    );
  }

  // plan each group, kind is set (add or update), keep, remove, or note
  const plans = {};
  Object.keys(groups).forEach(function (id) {
    const planned = planGroup(groups[id]);
    if (planned) {
      plans[id] = planned;
    }
  });

  // a package location is replaced when the overrides of all its dependents
  // move it to a version outside its own, e.g. glob@13 under mocha once
  // mocha's glob is overridden to ^14, then the overrides planned for the
  // dependencies it declares are not needed
  function isReplaced(loc) {
    const node = graph[loc];
    const parents = dependents[loc] || [];
    return (
      parents.length > 0 &&
      parents.every(function (parentLoc) {
        const parent = graph[parentLoc];
        const planned =
          isKeyed(parent, parentLoc) && plans[keyOf(parent) + " " + node.name];
        return (
          planned &&
          (planned.kind === "set" || planned.kind === "keep") &&
          !semver.satisfies(node.version, planned.value)
        );
      })
    );
  }
  const visited = {};
  Object.keys(groups)
    .sort()
    .forEach(function (id) {
      const group = groups[id];
      const planned = plans[id];
      visited[id] = true;
      if (!planned) {
        return;
      }
      if (group.locs.every(isReplaced)) {
        if (isManaged(group.key, group.name)) {
          remove(group.key, group.name);
          messages.push(
            util.format(
              "%s - overrides.%s - removed, %s is replaced by another override",
              group.name,
              group.key,
              group.key,
            ),
          );
        }
        return;
      }
      if (planned.kind === "remove") {
        remove(group.key, group.name);
      } else if (planned.kind === "set") {
        overrides[group.key] = overrides[group.key] || {};
        overrides[group.key][group.name] = planned.value;
        managed[group.key] = _.union(managed[group.key] || [], [
          group.name,
        ]).sort();
        changed = true;
      }
      if (planned.message) {
        messages.push(planned.message);
      }
    });

  // managed overrides of dependencies that no package declares anymore
  _.each(_.cloneDeep(managed), function (names, key) {
    names.forEach(function (name) {
      if (!visited[key + " " + name]) {
        remove(key, name);
        messages.push(
          util.format(
            "%s - overrides.%s - removed, no package declares it anymore",
            name,
            key,
          ),
        );
      }
    });
  });

  if (_.isEmpty(overrides)) {
    delete pkg.overrides;
  } else {
    pkg.overrides = overrides;
  }
  if (_.isEmpty(managed)) {
    delete tracker[MANAGED_OVERRIDES_KEY];
  } else {
    tracker[MANAGED_OVERRIDES_KEY] = managed;
  }
  if (_.isEmpty(tracker)) {
    delete pkg[MANAGED_FIELD];
  } else {
    pkg[MANAGED_FIELD] = tracker;
  }
  return { messages: messages, changed: changed };
}

/**
 * Find the latest published version within an upgrade level of the current
 * version, ignoring pre-release versions and versions newer than the latest
 * dist-tag.
 *
 * @private
 * @param {Object} metadata - package metadata from the registry, with
 *   versions and dist-tags properties
 * @param {String} [currVersion] - current major.minor.patch version
 * @param {String} level - upgrade level, minor keeps the major number, patch
 *   keeps the major and minor numbers
 * @return {String} the latest version within the level, the current version
 *   when there is no newer one, or null when there is no current version
 */
function _latestVersionWithin(metadata, currVersion, level) {
  if (!currVersion) {
    return null;
  }
  const latestTag = (metadata["dist-tags"] || {}).latest;
  const candidates = _.keys(metadata.versions).filter(function (version) {
    return (
      semver.valid(version) &&
      !semver.prerelease(version) &&
      (!latestTag || semver.lte(version, latestTag)) &&
      semver.major(version) === semver.major(currVersion) &&
      (level === "minor" || semver.minor(version) === semver.minor(currVersion))
    );
  });
  const latest = semver.maxSatisfying(candidates, "*");
  return latest && semver.gt(latest, currVersion) ? latest : currVersion;
}

/**
 * Get the license of a package, from the license field, or the legacy
 * license object and licenses array forms.
 *
 * @private
 * @param {Object} pkg - parsed package.json object
 * @return {String} SPDX license expression, UNKNOWN when there is none
 */
function _licenseOf(pkg) {
  let license = pkg.license;
  if (license && license.type) {
    license = license.type;
  } else if (!license && Array.isArray(pkg.licenses)) {
    license = pkg.licenses
      .map(function (item) {
        return item.type || item;
      })
      .join(" OR ");
  }
  return typeof license === "string" && license.trim() !== ""
    ? license.trim()
    : "UNKNOWN";
}

/**
 * Check a license expression against allowed and denied licenses.
 * License IDs are compared case-insensitively, WITH exceptions are ignored.
 * An expression with OR is allowed when any of its licenses is allowed,
 * otherwise all of its licenses must be allowed. An expression is denied
 * when any of its licenses is denied.
 *
 * @private
 * @param {String} license - SPDX license expression
 * @param {Array} allow - allowed license IDs, any license is allowed when
 *   empty
 * @param {Array} deny - denied license IDs
 * @return {String} reason why the license is not accepted, null when it is
 */
function _licenseProblem(license, allow, deny) {
  function lower(ids) {
    return ids.map(function (id) {
      return id.toLowerCase();
    });
  }
  const ids = lower(
    license
      .replace(/\s+WITH\s+\S+/gi, "")
      .split(/\s+(?:OR|AND)\s+|[()]/i)
      .map(function (id) {
        return id.trim();
      })
      .filter(function (id) {
        return id !== "";
      }),
  );
  const allowed = lower(allow);
  const denied = lower(deny);
  if (
    ids.some(function (id) {
      return denied.includes(id);
    })
  ) {
    return util.format("has denied license %s", license);
  }
  const isAllowed = function (id) {
    return allowed.includes(id);
  };
  const accepted = / OR /i.test(license)
    ? ids.some(isAllowed)
    : ids.every(isAllowed);
  if (allowed.length > 0 && !accepted) {
    return util.format("has license %s, which is not allowed", license);
  }
  return null;
}

/**
 * Check a package name against npm's package naming rules.
 *
 * @private
 * @param {*} name - package name
 * @return {String} reason why the name is invalid, null when it is valid
 */
function _nameProblem(name) {
  if (typeof name !== "string" || name === "") {
    return "name must be a non-empty string";
  }
  const scoped = name.match(/^@([^/]+)\/(.+)$/);
  const parts = scoped ? [scoped[1], scoped[2]] : [name];
  let problem = null;
  if (name.length > 214) {
    problem = "name must not be longer than 214 characters";
  } else if (name !== name.toLowerCase()) {
    problem = "name must be lowercase";
  } else if (/^[._]/.test(name)) {
    problem = "name must not start with . or _";
  } else if (
    parts.some(function (part) {
      return encodeURIComponent(part) !== part;
    })
  ) {
    problem = "name must only contain URL-safe characters";
  }
  return problem;
}

/**
 * Check a license field value, which must be an SPDX license expression,
 * UNLICENSED, or SEE LICENSE IN <file>.
 *
 * @private
 * @param {*} license - license field value
 * @return {String} reason why the license is invalid, null when it is valid
 */
function _licenseFieldProblem(license) {
  if (typeof license !== "string" || license.trim() === "") {
    return "license must be a non-empty string, e.g. MIT";
  }
  if (
    license === "UNLICENSED" ||
    /^SEE LICENSE IN \S+/.test(license) ||
    /^[A-Za-z0-9.+\-() :]+$/.test(license)
  ) {
    return null;
  }
  return util.format(
    "license %s is not a valid SPDX license expression",
    license,
  );
}

/**
 * List the file paths a package.json refers to in its main, bin, and
 * exports fields. Export paths with * patterns are not included.
 *
 * @private
 * @param {Object} pkg - parsed package.json object
 * @return {Array} pairs of field name and file path, e.g.
 *   ["bin.cli", "./cli.js"] or ['exports["."]', "./main.js"]
 */
function _referencedFiles(pkg) {
  const refs = [];
  function add(field, value) {
    if (typeof value === "string") {
      if (!value.includes("*")) {
        refs.push([field, value]);
      }
    } else if (_.isPlainObject(value) || Array.isArray(value)) {
      _.each(value, function (item, key) {
        let name;
        if (Array.isArray(value)) {
          name = util.format("%s[%d]", field, key);
        } else if (/^[A-Za-z_$][\w$]*$/.test(key)) {
          name = util.format("%s.%s", field, key);
        } else {
          name = util.format('%s["%s"]', field, key);
        }
        add(name, item);
      });
    }
  }
  add("main", pkg.main);
  add("bin", pkg.bin);
  add("exports", pkg.exports);
  return refs;
}

/**
 * Get the package name a module specifier refers to, e.g. lodash for
 * lodash/fp, @scope/name for @scope/name/sub.
 *
 * @private
 * @param {String} specifier - module specifier from an import or require
 * @return {String} package name, null for relative and absolute paths,
 *   subpath imports, and Node.js built-in modules
 */
function _packageName(specifier) {
  if (/^(?:[./#]|node:)/.test(specifier)) {
    return null;
  }
  const parts = specifier.split("/");
  const name = specifier.startsWith("@")
    ? parts.slice(0, 2).join("/")
    : parts[0];
  return builtinModules.includes(name) ? null : name;
}

/**
 * Check a field path for keys that would reach the object prototype.
 *
 * @private
 * @param {Array} keys - field path keys
 * @return {Boolean} true when none of the keys is __proto__, constructor,
 *   or prototype
 */
function _safeKeys(keys) {
  return !keys.some(function (key) {
    return UNSAFE_KEYS.includes(key);
  });
}

/**
 * Format field path keys into a field path, using square brackets for keys
 * that can't be dot separated, e.g. exports["./feature"].
 *
 * @private
 * @param {Array} keys - field path keys
 * @return {String} field path
 */
function _fieldPath(keys) {
  return keys
    .map(function (key, i) {
      if (/^[^.[\]"'\s]+$/.test(key)) {
        return i === 0 ? key : "." + key;
      }
      return "[" + JSON.stringify(key) + "]";
    })
    .join("");
}

/**
 * Set a field value, and add a message describing the change.
 *
 * @private
 * @param {Object} pkg - package.json content
 * @param {Array} keys - field path keys
 * @param {*} value - new field value
 * @param {Array} messages - messages to add to
 */
function _setFieldValue(pkg, keys, value, messages) {
  const path = _fieldPath(keys);
  const newValue = JSON.stringify(value);
  if (!_.has(pkg, keys)) {
    messages.push(util.format("%s - set to %s", path, newValue));
    _.set(pkg, keys, value);
  } else if (_.isEqual(_.get(pkg, keys), value)) {
    messages.push(util.format("%s - unchanged %s", path, newValue));
  } else {
    messages.push(
      util.format(
        "%s - changed %s to %s",
        path,
        JSON.stringify(_.get(pkg, keys)),
        newValue,
      ),
    );
    _.set(pkg, keys, value);
  }
}

/**
 * Deep merge template fields into package.json content, objects are merged
 * while any other values, including arrays, are replaced.
 *
 * @private
 * @param {Object} pkg - package.json content
 * @param {Object} template - template fields
 * @param {Array} parentKeys - field path keys of the template fields
 * @param {Boolean} keepExisting - keep fields already in package.json
 * @param {Array} messages - messages to add to
 */
function _mergeTemplate(pkg, template, parentKeys, keepExisting, messages) {
  Object.keys(template).forEach(function (key) {
    const keys = parentKeys.concat([key]);
    const value = template[key];
    if (_.isPlainObject(value) && _.isPlainObject(_.get(pkg, keys))) {
      _mergeTemplate(pkg, value, keys, keepExisting, messages);
    } else if (keepExisting && _.has(pkg, keys)) {
      messages.push(
        util.format(
          "%s - kept %s",
          _fieldPath(keys),
          JSON.stringify(_.get(pkg, keys)),
        ),
      );
    } else {
      _setFieldValue(pkg, keys, value, messages);
    }
  });
}

/**
 * Compare two values, and add a change for each field that is added,
 * removed, or changed. Objects are compared field by field, while any other
 * values, including arrays, are compared as a whole.
 *
 * @private
 * @param {*} a - value before
 * @param {*} b - value after
 * @param {Array} keys - field path keys of the values
 * @param {Array} changes - changes to add to
 */
function _diffValues(a, b, keys, changes) {
  if (_.isPlainObject(a) && _.isPlainObject(b)) {
    _.union(Object.keys(a), Object.keys(b)).forEach(function (key) {
      const path = _fieldPath(keys.concat([key]));
      if (!Object.hasOwn(a, key)) {
        changes.push({ change: "added", path: path, to: b[key] });
      } else if (!Object.hasOwn(b, key)) {
        changes.push({ change: "removed", path: path, from: a[key] });
      } else {
        _diffValues(a[key], b[key], keys.concat([key]), changes);
      }
    });
  } else if (!_.isEqual(a, b)) {
    changes.push({ change: "changed", path: _fieldPath(keys), from: a, to: b });
  }
}

/**
 * Label an installed package with its name and version.
 *
 * @private
 * @param {Object} pkg - parsed package.json object
 * @return {Object} object with the package name and version
 */
function _label(pkg) {
  return { name: pkg.name, version: pkg.version };
}

/**
 * Find a template field path with keys that would reach the object prototype.
 *
 * @private
 * @param {Object} template - template fields
 * @param {Array} parentKeys - field path keys of the template fields
 * @return {String} the unsafe field path, undefined when there is none
 */
function _unsafeTemplatePath(template, parentKeys) {
  let unsafe;
  Object.keys(template).some(function (key) {
    const keys = parentKeys.concat([key]);
    if (!_safeKeys([key])) {
      unsafe = _fieldPath(keys);
    } else if (_.isPlainObject(template[key])) {
      unsafe = _unsafeTemplatePath(template[key], keys);
    }
    return unsafe !== undefined;
  });
  return unsafe;
}

/**
 * Utility for reading and modifying a package.json file.
 */
class PkjUtil {
  /**
   * Constructor for initialising PkjUtil.
   *
   * @param {String} [file=package.json] - path to package.json file
   */
  constructor(file) {
    this.file = file || "package.json";
  }

  /**
   * List dependencies.
   *
   * @param {String} [type] - dependencies type (dependencies,
   *   devDependencies, peerDependencies, optDependencies), all types when
   *   not provided
   * @param {Function} cb - standard cb(err, result) callback
   */
  listDependencies(type, cb) {
    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
      } else {
        const types = type ? [type] : DEPENDENCY_TYPES;
        let modules = [];
        _.filter(types, function (type) {
          return pkg[type];
        }).forEach(function (type) {
          modules = modules.concat(_.keys(pkg[type]));
        });
        modules = _.uniq(modules);
        cb(null, modules);
      }
    });
  }

  /**
   * Sort dependencies in alphabetical order.
   *
   * @param {String} [type] - dependencies type (dependencies,
   *   devDependencies, peerDependencies, optDependencies), all types when
   *   not provided
   * @param {Function} cb - standard cb(err, result) callback
   */
  sortDependencies(type, cb) {
    function process(pkg, cb) {
      const types = type ? [type] : DEPENDENCY_TYPES;
      _.filter(types, function (type) {
        return pkg[type];
      }).forEach(function (type) {
        pkg[type] = Object.fromEntries(
          _.keys(pkg[type])
            .sort()
            .map(function (module) {
              return [module, pkg[type][module]];
            }),
        );
      });
      cb(null, pkg);
    }

    this._updatePackage(process, cb);
  }

  /**
   * Sort package.json top level fields in a standard order: name, version,
   * private, description, and other metadata first, followed by module
   * entry points, scripts, dependencies, then engines and publish settings.
   * Fields that are not in the standard order keep their relative order,
   * after the known fields.
   *
   * @param {Function} cb - standard cb(err, result) callback
   */
  sortFields(cb) {
    function process(pkg, cb) {
      const known = FIELD_ORDER.filter(function (field) {
        return Object.hasOwn(pkg, field);
      });
      const unknown = _.keys(pkg).filter(function (field) {
        return !FIELD_ORDER.includes(field);
      });
      // Object.fromEntries keeps a field named __proto__ as a field, which an
      // assignment would turn into the object prototype
      cb(
        null,
        Object.fromEntries(
          known.concat(unknown).map(function (field) {
            return [field, pkg[field]];
          }),
        ),
      );
    }

    this._updatePackage(process, cb);
  }

  /**
   * Normalise package.json: remove empty dependencies fields, expand a
   * repository string, e.g. user/repo or gitlab:user/repo, into the full
   * repository object form, and remove duplicate keywords.
   *
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each change, empty when there is none
   */
  normalise(opts, cb) {
    opts = opts || {};
    const messages = [];
    function process(pkg, cb) {
      DEPENDENCY_TYPES.concat([
        "optionalDependencies",
        "peerDependenciesMeta",
      ]).forEach(function (type) {
        if (_.isPlainObject(pkg[type]) && _.isEmpty(pkg[type])) {
          delete pkg[type];
          messages.push(util.format("Removed empty %s", type));
        }
      });
      if (typeof pkg.repository === "string") {
        const match = pkg.repository.match(REPOSITORY_SHORTHAND_PATTERN);
        const url = match
          ? util.format(
              "git+https://%s/%s/%s.git",
              REPOSITORY_HOSTS[match[1] || "github"],
              match[2],
              match[3],
            )
          : pkg.repository;
        messages.push(
          util.format("Expanded repository %s to %s", pkg.repository, url),
        );
        pkg.repository = { type: "git", url: url };
      }
      if (Array.isArray(pkg.keywords)) {
        const keywords = _.uniq(pkg.keywords);
        if (keywords.length < pkg.keywords.length) {
          messages.push(
            util.format(
              "Removed %d duplicate keyword%s",
              pkg.keywords.length - keywords.length,
              pkg.keywords.length - keywords.length === 1 ? "" : "s",
            ),
          );
          pkg.keywords = keywords;
        }
      }
      cb(null, pkg);
    }

    this._updatePackage(
      process,
      function (err) {
        if (err) {
          cb(err);
        } else {
          cb(null, messages);
        }
      },
      opts.dryRun,
    );
  }

  /**
   * Check that dependencies are sorted in alphabetical order, using the same
   * order as sortDependencies, without modifying the package.json file.
   *
   * @param {String} [type] - dependencies type (dependencies,
   *   devDependencies, peerDependencies, optDependencies), all types when
   *   not provided
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, one for each unsorted dependencies type,
   *   empty when all are sorted
   */
  checkSorted(type, cb) {
    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
        return;
      }
      const types = type ? [type] : DEPENDENCY_TYPES;
      const problems = [];
      _.filter(types, function (type) {
        return pkg[type];
      }).forEach(function (type) {
        const names = _.keys(pkg[type]);
        const sorted = names.slice().sort();
        const index = _.findIndex(names, function (name, i) {
          return name !== sorted[i];
        });
        if (index !== -1) {
          problems.push(
            util.format(
              "%s are not sorted, %s should come before %s",
              type,
              sorted[index],
              names[index],
            ),
          );
        }
      });
      cb(null, problems);
    });
  }

  /**
   * Check the licenses of the packages installed in the directory of the
   * package.json file, excluding the package itself, against allowed and
   * denied licenses.
   *
   * @param {Object} opts - license settings, at least one of allow or deny
   *   must be specified
   * @param {Array} [opts.allow] - allowed license IDs, e.g. MIT, a package
   *   without a license or with any other license is a problem
   * @param {Array} [opts.deny] - denied license IDs, e.g. GPL-3.0
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, one for each package with a license that
   *   is not accepted, empty when all are accepted
   */
  checkLicenses(opts, cb) {
    const allow = opts.allow || [];
    const deny = opts.deny || [];
    if (allow.length === 0 && deny.length === 0) {
      cb(new Error("Allowed or denied licenses must be specified"));
      return;
    }
    this._readInstalled(p.resolve(p.dirname(this.file)), function (err, pkgs) {
      if (err) {
        cb(err);
        return;
      }
      const problems = [];
      pkgs.slice(1).forEach(function (pkg) {
        const license = _licenseOf(pkg);
        const problem = _licenseProblem(license, allow, deny);
        const message =
          problem && util.format("%s@%s %s", pkg.name, pkg.version, problem);
        if (message && !problems.includes(message)) {
          problems.push(message);
        }
      });
      cb(null, problems);
    });
  }

  /**
   * Validate the package.json file against npm's rules: name, version, and
   * license are required unless the package is private, name must follow
   * npm package naming rules, version must be a valid semver version,
   * engines.node must be a valid semver range, dependencies fields must map
   * names to string versions, and the files referred to in main, bin, and
   * exports fields must exist, relative to the package.json directory.
   *
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, empty when package.json is valid
   */
  validate(cb) {
    const dir = p.dirname(this.file);
    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
        return;
      }
      cb(
        null,
        _requiredFieldProblems(pkg).concat(
          _enginesProblems(pkg),
          _dependencyTypeProblems(pkg),
          _missingFileProblems(pkg, dir),
        ),
      );
    });
  }

  /**
   * Check that the node engine version range of the package.json file is
   * supported by the packages installed in its directory, i.e. each
   * installed package with an engines.node range covers every version in
   * the package's own engines.node range, e.g. a package declaring >= 20
   * with a dependency requiring >= 22 is a problem. Installed packages
   * with an invalid engines.node range are not checked.
   *
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, one for each installed package that
   *   doesn't support the whole range, empty when all of them support it
   */
  checkEngines(cb) {
    const self = this;
    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
        return;
      }
      const range = (pkg.engines || {}).node;
      if (!range) {
        cb(new Error(util.format("engines.node is not set in %s", self.file)));
        return;
      }
      if (!semver.validRange(range)) {
        cb(
          new Error(
            util.format(
              "engines.node %s in %s is not a valid semver range",
              range,
              self.file,
            ),
          ),
        );
        return;
      }
      self._readInstalled(
        p.resolve(p.dirname(self.file)),
        function (err, pkgs) {
          if (err) {
            cb(err);
            return;
          }
          const problems = [];
          pkgs.slice(1).forEach(function (installed) {
            const required = (installed.engines || {}).node;
            if (
              typeof required === "string" &&
              semver.validRange(required) &&
              !semver.subset(range, required)
            ) {
              const problem = util.format(
                "%s@%s requires node %s, which does not cover %s",
                installed.name,
                installed.version,
                required,
                range,
              );
              if (!problems.includes(problem)) {
                problems.push(problem);
              }
            }
          });
          cb(null, problems);
        },
      );
    });
  }

  /**
   * Check for dependencies declared more than once: in more than one of
   * dependencies, devDependencies, optionalDependencies, and
   * optDependencies, in both peerDependencies and a non-dev dependencies
   * type, or in both peerDependencies and devDependencies where the dev
   * version doesn't satisfy the peer range. Having a peer dependency in
   * devDependencies, to install it during development, is otherwise fine.
   *
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, empty when there is no duplicate
   */
  checkDuplicates(cb) {
    const TYPES = [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "optDependencies",
    ];
    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
        return;
      }
      const problems = [];
      const peers = pkg.peerDependencies || {};
      let names = _.keys(peers);
      TYPES.forEach(function (type) {
        names = _.union(names, _.keys(pkg[type]));
      });
      names.sort().forEach(function (name) {
        const types = TYPES.filter(function (type) {
          return _.has(pkg[type], name);
        });
        if (types.length > 1) {
          problems.push(
            util.format(
              "%s is in %s",
              name,
              types.length === 2
                ? util.format("both %s and %s", types[0], types[1])
                : util.format(
                    "%s, and %s",
                    types.slice(0, -1).join(", "),
                    types[types.length - 1],
                  ),
            ),
          );
        }
        if (!_.has(peers, name)) {
          return;
        }
        types.forEach(function (type) {
          if (type !== "devDependencies") {
            problems.push(
              util.format("%s is in both peerDependencies and %s", name, type),
            );
          }
        });
        const dev = types.includes("devDependencies")
          ? pkg.devDependencies[name]
          : null;
        if (
          dev &&
          semver.validRange(dev) &&
          semver.validRange(peers[name]) &&
          !semver.satisfies(semver.minVersion(dev), peers[name])
        ) {
          problems.push(
            util.format(
              "%s devDependencies version %s does not satisfy peerDependencies range %s",
              name,
              dev,
              peers[name],
            ),
          );
        }
      });
      cb(null, problems);
    });
  }

  /**
   * Check for dependencies declared in package.json but not imported by any
   * source file in its directory, using a static scan of import, export
   * from, require(), and import() module specifiers.
   * dependencies and optionalDependencies are checked, and devDependencies
   * too when opts.dev is true, though dev tools that are only run from
   * scripts, e.g. mocha, are then reported as unused. @types packages are
   * not checked since they are never imported.
   *
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.dev] - also check devDependencies
   * @param {Array} [opts.ignore] - names of directories to skip, in
   *   addition to node_modules and directories starting with a dot
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, empty when every dependency is imported
   */
  checkUnused(opts, cb) {
    opts = opts || {};
    const types = ["dependencies", "optionalDependencies"].concat(
      opts.dev ? ["devDependencies"] : [],
    );
    this._readPackageAndImports(opts.ignore, function (err, pkg, imports) {
      if (err) {
        cb(err);
        return;
      }
      const problems = [];
      types.forEach(function (type) {
        _.keys(pkg[type])
          .sort()
          .forEach(function (name) {
            if (!name.startsWith("@types/") && !imports[name]) {
              problems.push(
                util.format(
                  "%s is declared in %s but not imported",
                  name,
                  type,
                ),
              );
            }
          });
      });
      cb(null, problems);
    });
  }

  /**
   * Check for packages imported by source files in the package.json
   * directory but not declared in any of its dependencies types, using a
   * static scan of import, export from, require(), and import() module
   * specifiers. Imports of the package's own name are not reported.
   *
   * @param {Object} [opts] - optional settings
   * @param {Array} [opts.ignore] - names of directories to skip, in
   *   addition to node_modules and directories starting with a dot
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, empty when every import is declared
   */
  checkMissing(opts, cb) {
    opts = opts || {};
    this._readPackageAndImports(opts.ignore, function (err, pkg, imports) {
      if (err) {
        cb(err);
        return;
      }
      const types = DEPENDENCY_TYPES.concat(["optionalDependencies"]);
      const problems = [];
      _.keys(imports)
        .sort()
        .forEach(function (name) {
          const isDeclared = types.some(function (type) {
            return _.has(pkg[type], name);
          });
          if (!isDeclared && name !== pkg.name) {
            problems.push(
              util.format(
                "%s is imported but not declared, in %s",
                name,
                imports[name].join(", "),
              ),
            );
          }
        });
      cb(null, problems);
    });
  }

  /**
   * Pin each dependency to the exact version installed in the node_modules
   * directory next to the package.json file, e.g. ^1.2.0 is pinned to 1.4.1
   * when 1.4.1 is installed. Dependencies that are not installed, whose
   * installed version doesn't satisfy the declared range, or that are not
   * declared with a semver range, e.g. a git URL, are skipped. Exact
   * versions are kept as they are. Peer dependencies are not pinned.
   *
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each pinned or skipped dependency
   */
  pinDependencies(opts, cb) {
    opts = opts || {};
    const self = this;
    this._rewriteDependencies(
      function (name, value, cb) {
        if (semver.valid(value)) {
          cb(null);
        } else if (!semver.validRange(value)) {
          cb(null, null, util.format("skipped %s, not a version range", value));
        } else {
          self._readInstalledVersion(name, function (err, version) {
            if (err) {
              cb(err);
            } else if (!version) {
              cb(null, null, util.format("skipped %s, not installed", value));
            } else if (!semver.satisfies(version, value)) {
              cb(
                null,
                null,
                util.format(
                  "skipped %s, installed %s does not satisfy it",
                  value,
                  version,
                ),
              );
            } else {
              cb(null, version, util.format("pinned to %s", version));
            }
          });
        }
      },
      opts.dryRun,
      cb,
    );
  }

  /**
   * Unpin each dependency declared with an exact version into a version
   * range, e.g. 1.2.3 is unpinned to ^1.2.3 . Peer dependencies are not
   * unpinned.
   *
   * @param {Object} [opts] - optional settings
   * @param {String} [opts.range=^] - range operator to unpin with, ^ or ~
   * @param {Boolean} [opts.dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each unpinned dependency
   */
  unpinDependencies(opts, cb) {
    opts = opts || {};
    const range = opts.range || "^";
    this._rewriteDependencies(
      function (name, value, cb) {
        const version = semver.valid(value);
        if (version) {
          const unpinned = range + version;
          cb(null, unpinned, util.format("unpinned to %s", unpinned));
        } else {
          cb(null);
        }
      },
      opts.dryRun,
      cb,
    );
  }

  /**
   * Set the range style of each dependency declared with a single version,
   * e.g. 1.2.3, ^1.2.3, or ~1.2.3, so that all of them use the same style.
   * Dependencies declared with other ranges, e.g. >= 1.0.0, 1.x, or a git
   * URL, are skipped. Peer dependencies are not changed.
   *
   * @param {String} style - range style, ^, ~, or exact for no range operator
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each changed or skipped dependency
   */
  setRangeStyle(style, opts, cb) {
    opts = opts || {};
    if (!RANGE_STYLES.includes(style)) {
      cb(
        new Error(
          util.format(
            "Range style %s is invalid, it must be one of %s",
            style,
            RANGE_STYLES.join(", "),
          ),
        ),
      );
      return;
    }
    const operator = style === "exact" ? "" : style;
    this._rewriteDependencies(
      function (name, value, cb) {
        const match = value.match(PLAIN_VERSION_PATTERN);
        const newValue = match && operator + match[2];
        if (!match) {
          cb(
            null,
            null,
            util.format("skipped %s, not a single version", value),
          );
        } else if (newValue === value) {
          cb(null);
        } else {
          cb(null, newValue, util.format("changed %s to %s", value, newValue));
        }
      },
      opts.dryRun,
      cb,
    );
  }

  /**
   * Sync the version of each dependency declared with a single version,
   * e.g. ^1.2.0, to the version locked in the package-lock.json file next
   * to the package.json file, keeping its range operator, e.g. ^1.2.0 is
   * synced to ^1.4.1 when 1.4.1 is locked. Dependencies declared with other
   * ranges, not in package-lock.json, or whose locked version doesn't
   * satisfy the declared range, are skipped. Peer dependencies are not
   * changed. Supports lockfileVersion 1, 2, and 3.
   *
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each synced or skipped dependency
   */
  syncLockfileVersions(opts, cb) {
    opts = opts || {};
    const self = this;
    const file = p.join(p.dirname(this.file), "package-lock.json");
    fs.readFile(file, "utf8", function (err, data) {
      if (err) {
        cb(err);
        return;
      }
      let lock;
      try {
        lock = JSON.parse(data);
      } catch (parseErr) {
        cb(
          new Error(
            util.format("Unable to parse %s: %s", file, parseErr.message),
          ),
        );
        return;
      }
      function lockedVersion(name) {
        const entry =
          (lock.packages || {})["node_modules/" + name] ||
          (lock.dependencies || {})[name] ||
          {};
        return entry.version;
      }
      self._rewriteDependencies(
        function (name, value, cb) {
          const match = value.match(PLAIN_VERSION_PATTERN);
          const locked = lockedVersion(name);
          if (!match) {
            cb(
              null,
              null,
              util.format("skipped %s, not a single version", value),
            );
          } else if (!locked) {
            cb(null, null, util.format("skipped %s, not in %s", value, file));
          } else if (!semver.satisfies(locked, value)) {
            cb(
              null,
              null,
              util.format(
                "skipped %s, locked %s does not satisfy it",
                value,
                locked,
              ),
            );
          } else if (match[1] + locked === value) {
            cb(null);
          } else {
            const newValue = match[1] + locked;
            cb(null, newValue, util.format("synced to %s", newValue));
          }
        },
        opts.dryRun,
        cb,
      );
    });
  }

  /**
   * Traverse dependencies and group each package with its dependencies
   * reference, reading the packages installed in the directory of the
   * package.json file.
   *
   * @param {Function} cb - standard cb(err, result) callback
   */
  traverseDependencies(cb) {
    const dir = p.dirname(this.file);
    if (
      fs.existsSync(this.file) ||
      fs.existsSync(p.join(dir, "node_modules"))
    ) {
      this._readInstalled(p.resolve(dir), function (err, pkgs) {
        let result;
        if (!err) {
          result = {};
          pkgs.forEach(function (pkg) {
            // optional dependencies are also dependencies, as per npm
            const types = {
              dependencies: _.assign(
                {},
                pkg.dependencies,
                pkg.optionalDependencies,
              ),
              devDependencies: pkg.devDependencies,
              peerDependencies: pkg.peerDependencies,
              optDependencies: pkg.optDependencies,
            };
            const name = util.format("%s@%s", pkg.name, pkg.version);
            result[name] = {};
            _.filter(DEPENDENCY_TYPES, function (type) {
              return !_.isEmpty(types[type]);
            }).forEach(function (type) {
              result[name][type] = types[type];
            });
          });
        }
        cb(err, result);
      });
    } else {
      cb(
        new Error(
          "Either package.json file or node_modules directory must exist",
        ),
      );
    }
  }

  /**
   * Read the installed dependencies of package.json as a tree, each
   * dependency is resolved the way Node.js does. A package that is already
   * expanded elsewhere in the tree is marked as deduped and not expanded
   * again, a package that depends on its own ancestor is marked as cycle.
   *
   * @param {Number} depth - how deep to list dependencies, 0 lists the
   *   direct dependencies only
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   root package node, each node has name, version, and dependencies,
   *   the nodes in dependencies have type, along with deduped, cycle, or
   *   missing (with range) when applicable
   */
  dependencyTree(depth, cb) {
    this._readGraph(function (err, graph) {
      if (err) {
        cb(err);
        return;
      }
      const expanded = {};
      function build(dir, level, ancestors) {
        const node = graph.nodes[dir];
        const result = _label(node.pkg);
        if (level > depth) {
          return result;
        }
        expanded[dir] = true;
        result.dependencies = [];
        node.edges.forEach(function (edge) {
          if (!edge.dir) {
            if (REQUIRED_GRAPH_TYPES.includes(edge.type)) {
              result.dependencies.push({
                name: edge.name,
                type: edge.type,
                range: edge.range,
                missing: true,
              });
            }
          } else if (ancestors.includes(edge.dir)) {
            result.dependencies.push(
              _.assign(_label(graph.nodes[edge.dir].pkg), {
                type: edge.type,
                cycle: true,
              }),
            );
          } else if (expanded[edge.dir]) {
            result.dependencies.push(
              _.assign(_label(graph.nodes[edge.dir].pkg), {
                type: edge.type,
                deduped: true,
              }),
            );
          } else {
            result.dependencies.push(
              _.assign(
                { type: edge.type },
                build(edge.dir, level + 1, ancestors.concat([edge.dir])),
              ),
            );
          }
        });
        return result;
      }
      cb(null, build(graph.root, 0, [graph.root]));
    });
  }

  /**
   * Find why a package is installed, by listing the dependency paths from
   * the root package to each installed copy of the package.
   *
   * @param {String} name - package name
   * @param {Function} cb - standard cb(err, result) callback, result has
   *   paths, an array of paths, each path is an array of nodes from the root
   *   package to the package, each node has name, version, and type (except
   *   the root package), and truncated, true when there are more than 100
   *   paths and only the first 100 are listed
   */
  whyDependency(name, cb) {
    this._readGraph(function (err, graph) {
      if (err) {
        cb(err);
        return;
      }
      // reverse edges of the packages reachable from the root package
      const parents = {};
      const queue = [graph.root];
      const reached = { [graph.root]: true };
      while (queue.length > 0) {
        const dir = queue.shift();
        graph.nodes[dir].edges.forEach(function (edge) {
          if (edge.dir) {
            parents[edge.dir] = (parents[edge.dir] || []).concat([
              { dir: dir, type: edge.type },
            ]);
            if (!reached[edge.dir]) {
              reached[edge.dir] = true;
              queue.push(edge.dir);
            }
          }
        });
      }
      const targets = Object.keys(reached).filter(function (dir) {
        return dir !== graph.root && graph.nodes[dir].pkg.name === name;
      });
      if (targets.length === 0) {
        cb(new Error(util.format("%s is not installed", name)));
        return;
      }
      const paths = [];
      let truncated = false;
      // walk up from dir to the root package, path is the list of nodes
      // below dir down to the package
      function walk(dir, path) {
        if (dir === graph.root) {
          if (paths.length === MAX_WHY_PATHS) {
            truncated = true;
          } else {
            paths.push([_label(graph.nodes[dir].pkg)].concat(path));
          }
          return;
        }
        parents[dir].forEach(function (parent) {
          const onPath = path.some(function (node) {
            return node.dir === parent.dir;
          });
          if (!truncated && parent.dir !== dir && !onPath) {
            walk(
              parent.dir,
              [
                _.assign(_label(graph.nodes[dir].pkg), {
                  type: parent.type,
                  dir: dir,
                }),
              ].concat(path),
            );
          }
        });
      }
      targets.forEach(function (dir) {
        walk(dir, []);
      });
      cb(null, {
        paths: paths.map(function (path) {
          return path.map(function (node) {
            return _.omit(node, "dir");
          });
        }),
        truncated: truncated,
      });
    });
  }

  /**
   * Find packages installed in more than one version.
   *
   * @param {Function} cb - standard cb(err, result) callback, result maps
   *   the name of each package installed in more than one version to its
   *   versions, sorted by name and version, empty when there is none
   */
  installedDuplicates(cb) {
    this._readGraph(function (err, graph) {
      if (err) {
        cb(err);
        return;
      }
      const versions = {};
      Object.keys(graph.nodes).forEach(function (dir) {
        const pkg = graph.nodes[dir].pkg;
        if (dir !== graph.root) {
          versions[pkg.name] = _.union(versions[pkg.name] || [], [pkg.version]);
        }
      });
      const result = {};
      Object.keys(versions)
        .sort()
        .forEach(function (name) {
          if (versions[name].length > 1) {
            result[name] = versions[name].sort(function (a, b) {
              return semver.valid(a) && semver.valid(b)
                ? semver.compare(a, b)
                : String(a).localeCompare(String(b));
            });
          }
        });
      cb(null, result);
    });
  }

  /**
   * Upgrade version based on type.
   *
   * @param {String} [type=patch] - version type (major, minor, patch)
   * @param {Function} cb - standard cb(err, result) callback
   */
  upgradeVersion(type, cb) {
    const self = this;
    function process(pkg, cb) {
      const version = semver.parse(pkg.version);
      if (!version) {
        cb(
          new Error(
            util.format(
              "Invalid version %s in %s",
              JSON.stringify(pkg.version),
              self.file,
            ),
          ),
        );
        return;
      }
      if (type === "major") {
        version.major += 1;
        version.minor = 0;
        version.patch = 0;
      } else if (type === "minor") {
        version.minor += 1;
        version.patch = 0;
      } else {
        version.patch += 1;
      }
      pkg.version = version.format();
      cb(null, pkg);
    }

    this._updatePackage(process, cb);
  }

  /**
   * Upgrade the version of each dependency to the latest published
   * in the registry.
   * Version range will be kept, e.g. ~0.0.1 is upgraded to ~0.0.18 .
   * If version does not contain numeric major.minor.patch, then
   * version is upgraded to latest, e.g. 0.0.x is upgraded to 0.0.18 .
   * With minor level, the version is upgraded to the latest with the same
   * major number, e.g. ^1.2.3 is upgraded to ^1.9.0 even when 2.0.0 is
   * published. With patch level, the version is upgraded to the latest with
   * the same major and minor numbers. Pre-release versions and versions
   * newer than the latest dist-tag are not considered. Dependencies without
   * numeric major.minor.patch are skipped on minor and patch levels.
   *
   * @param {Object} [opts] - optional settings
   * @param {String} [opts.registry=https://registry.npmjs.org/] - npm
   *   registry URL
   * @param {String} [opts.level=major] - how far to upgrade (major, minor,
   *   patch)
   * @param {Array} [opts.exclude] - names of dependencies to keep as they
   *   are, the registry is not requested for them
   * @param {Boolean} [opts.dryRun] - log the upgrades without writing the
   *   package.json file
   * @param {Function} cb - standard cb(err, result) callback
   */
  upgradeDependencies(opts, cb) {
    const LIMIT = 5;
    const self = this;

    opts = opts || {};
    opts.registry = opts.registry || "https://registry.npmjs.org/";
    if (!opts.registry.match(/\/$/)) {
      opts.registry += "/";
    }
    const level = opts.level || "major";
    const exclude = opts.exclude || [];

    function process(pkg, cb) {
      function typesOf(dependency) {
        return _.filter(DEPENDENCY_TYPES, function (type) {
          return pkg[type] && pkg[type][dependency];
        });
      }

      function iterator(dependency, cb) {
        if (exclude.includes(dependency)) {
          typesOf(dependency).forEach(function (type) {
            console.log(
              "%s - %s - excluded, kept %s",
              dependency.grey,
              type,
              pkg[type][dependency],
            );
          });
          cb();
          return;
        }
        // the latest version is enough for major level, other levels need
        // all published versions, from the abbreviated package metadata
        const url =
          level === "major"
            ? opts.registry + dependency + "/latest"
            : opts.registry + dependency;
        const headers =
          level === "major" ? {} : { Accept: ABBREVIATED_METADATA_TYPE };
        self._httpGet(url, headers, function (err, body) {
          if (err) {
            cb(err);
            return;
          }
          let metadata;
          try {
            metadata = JSON.parse(body);
          } catch (parseErr) {
            cb(
              new Error(
                util.format(
                  "Unable to parse registry response for %s: %s",
                  dependency,
                  parseErr.message,
                ),
              ),
            );
            return;
          }

          function update(type) {
            const dependencies = pkg[type];
            const currVersionMatch = dependencies[dependency].match(
              /[0-9]+\.[0-9]+\.[0-9]+/,
            );
            const currVersion = currVersionMatch
              ? currVersionMatch.toString()
              : null;
            const range = currVersionMatch
              ? dependencies[dependency].replace(
                  /[0-9]+\.[0-9]+\.[0-9]+.*$/,
                  "",
                )
              : null;
            const latestVersion =
              level === "major"
                ? metadata.version
                : _latestVersionWithin(metadata, currVersion, level);

            if (!latestVersion) {
              console.log(
                "%s - %s - skipped %s, not a version number",
                dependency.grey,
                type,
                dependencies[dependency],
              );
            } else if (currVersion != latestVersion) {
              dependencies[dependency] = (range || "") + latestVersion;
              console.log(
                "%s - %s - upgraded to %s",
                dependency.green,
                type,
                dependencies[dependency],
              );
            } else {
              console.log(
                "%s - %s - already latest %s",
                dependency.grey,
                type,
                dependencies[dependency],
              );
            }
          }

          typesOf(dependency).forEach(update);
          cb();
        });
      }

      let dependencies = [];
      DEPENDENCY_TYPES.forEach(function (type) {
        dependencies = _.union(dependencies, _.keys(pkg[type]));
      });

      async.eachLimit(dependencies, LIMIT, iterator, function (err) {
        cb(err, pkg);
      });
    }

    this._updatePackage(process, cb, opts.dryRun);
  }

  /**
   * Sync the overrides of vulnerable sub-dependencies with the advisories
   * from the npm registry, reading the dependency graph from the
   * package-lock.json file next to the package.json file, lockfileVersion 2
   * or 3. Overrides are added when a package-lock.json update can't fix a
   * vulnerable sub-dependency, and removed once they are no longer needed.
   * Direct dependencies and overrides written by hand are never changed, the
   * managed overrides are tracked in the pkjutil.managedOverrides field.
   * Only package.json is modified, npm install has to be run afterwards to
   * update package-lock.json.
   *
   * @param {Object} [opts] - optional settings
   * @param {String} [opts.registry=https://registry.npmjs.org/] - npm
   *   registry URL
   * @param {Boolean} [opts.dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each change or finding
   */
  syncOverrides(opts, cb) {
    const LIMIT = 5;
    const self = this;
    opts = opts || {};
    let registry = opts.registry || "https://registry.npmjs.org/";
    if (!registry.match(/\/$/)) {
      registry += "/";
    }
    const lockFile = p.join(p.dirname(this.file), "package-lock.json");
    let messages = [];

    function readLock(cb) {
      fs.readFile(lockFile, "utf8", function (err, data) {
        if (err) {
          cb(err);
          return;
        }
        let lock;
        try {
          lock = JSON.parse(data);
        } catch (parseErr) {
          cb(
            new Error(
              util.format("Unable to parse %s: %s", lockFile, parseErr.message),
            ),
          );
          return;
        }
        if (!_.isPlainObject(lock) || !_.isPlainObject(lock.packages)) {
          cb(
            new Error(
              util.format(
                "%s has no packages field, lockfileVersion 2 or 3 is required",
                lockFile,
              ),
            ),
          );
          return;
        }
        cb(null, lock);
      });
    }

    function readVersions(name, cb) {
      // encode the whole name, so that a name read from package-lock.json
      // can't add path segments to the URL, keeping the scope's @ as is,
      // e.g. @s/v is requested as @s%2Fv
      const path = name.startsWith("@")
        ? "@" + encodeURIComponent(name.slice(1))
        : encodeURIComponent(name);
      self._httpGet(
        registry + path,
        { Accept: ABBREVIATED_METADATA_TYPE },
        function (err, body) {
          if (err) {
            cb(err);
            return;
          }
          let metadata;
          try {
            metadata = JSON.parse(body);
          } catch (parseErr) {
            cb(
              new Error(
                util.format(
                  "Unable to parse registry response for %s: %s",
                  name,
                  parseErr.message,
                ),
              ),
            );
            return;
          }
          const published = (metadata && metadata.versions) || {};
          const versions = Object.keys(published)
            .filter(function (version) {
              return semver.valid(version);
            })
            .sort(semver.compare);
          cb(null, {
            versions: versions,
            candidates: versions.filter(function (version) {
              return (
                !semver.prerelease(version) &&
                !(published[version] || {}).deprecated
              );
            }),
          });
        },
      );
    }

    function process(pkg, cb) {
      if (_.has(pkg, "overrides") && !_.isPlainObject(pkg.overrides)) {
        cb(
          new Error(util.format("overrides in %s is not an object", self.file)),
        );
        return;
      }
      let graph;
      let versionsByName;
      async.waterfall(
        [
          readLock,
          function (lock, cb) {
            graph = _lockGraph(lock);
            const installed = {};
            _.each(graph, function (node, loc) {
              if (
                loc !== "" &&
                node.name &&
                !UNSAFE_KEYS.includes(node.name) &&
                semver.valid(node.version)
              ) {
                installed[node.name] = _.union(installed[node.name] || [], [
                  node.version,
                ]);
              }
            });
            self._advisories(registry, installed, cb);
          },
          function (advisories, cb) {
            const tracked = _.get(pkg, [MANAGED_FIELD, MANAGED_OVERRIDES_KEY]);
            const names = _.union(
              Object.keys(advisories).filter(function (name) {
                return advisories[name].length > 0;
              }),
              _.flatten(_.values(_.isPlainObject(tracked) ? tracked : {})),
            )
              .filter(function (name) {
                return typeof name === "string" && !UNSAFE_KEYS.includes(name);
              })
              .sort();
            async.mapLimit(names, LIMIT, readVersions, function (err, list) {
              if (err) {
                cb(err);
                return;
              }
              versionsByName = _.zipObject(names, list);
              self._advisories(
                registry,
                _.mapValues(versionsByName, "versions"),
                cb,
              );
            });
          },
        ],
        function (err, advisoriesByName) {
          if (err) {
            cb(err);
            return;
          }
          const result = _applyOverrides(
            pkg,
            graph,
            versionsByName,
            advisoriesByName,
          );
          messages = result.messages;
          if (result.changed && !opts.dryRun) {
            messages.push(
              "Run npm install to update package-lock.json with the overrides",
            );
          }
          cb(null, pkg);
        },
      );
    }

    this._updatePackage(
      process,
      function (err) {
        cb(err, err ? undefined : messages);
      },
      opts.dryRun,
    );
  }

  /**
   * Get the advisories affecting package versions from the npm registry
   * bulk advisories endpoint.
   *
   * @private
   * @param {String} registry - npm registry URL, with a trailing slash
   * @param {Object} versionsByName - maps each package name to an array of
   *   its versions
   * @param {Function} cb - standard cb(err, result) callback, result maps
   *   each package name to an array of its advisories, a package without
   *   advisories may be left out
   */
  _advisories(registry, versionsByName, cb) {
    if (_.isEmpty(versionsByName)) {
      setImmediate(cb, null, {});
      return;
    }
    this._httpPost(
      registry + BULK_ADVISORIES_PATH,
      versionsByName,
      function (err, body) {
        if (err) {
          cb(err);
          return;
        }
        let result;
        try {
          result = JSON.parse(body);
        } catch (parseErr) {
          cb(
            new Error(
              util.format(
                "Unable to parse registry advisories response: %s",
                parseErr.message,
              ),
            ),
          );
          return;
        }
        if (!_.isPlainObject(result)) {
          cb(new Error("Registry advisories response must be a JSON object"));
          return;
        }
        cb(
          null,
          _.mapValues(_.pickBy(result, Array.isArray), function (advisories) {
            return advisories.filter(_.isPlainObject);
          }),
        );
      },
    );
  }

  /**
   * Remove dependencies from every dependencies type, i.e. dependencies,
   * devDependencies, peerDependencies, optionalDependencies, and
   * optDependencies, along with their peerDependenciesMeta entries.
   * A dependencies type left empty is removed too.
   * Nothing is removed when any of the names is not a dependency.
   *
   * @param {Array} names - names of dependencies to remove
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each removed dependency
   */
  removeDependencies(names, cb) {
    const TYPES = DEPENDENCY_TYPES.concat([
      "optionalDependencies",
      "peerDependenciesMeta",
    ]);
    if (names.length === 0) {
      cb(new Error("No dependency name specified"));
      return;
    }
    const messages = [];
    function process(pkg, cb) {
      const missing = names.filter(function (name) {
        return !TYPES.some(function (type) {
          return _.has(pkg[type], name);
        });
      });
      if (missing.length > 0) {
        cb(
          new Error(util.format("%s is not a dependency", missing.join(", "))),
        );
        return;
      }
      names.forEach(function (name) {
        TYPES.forEach(function (type) {
          if (_.has(pkg[type], name)) {
            delete pkg[type][name];
            messages.push(util.format("%s - %s - removed", name, type));
            if (_.isEmpty(pkg[type])) {
              delete pkg[type];
            }
          }
        });
      });
      cb(null, pkg);
    }

    this._updatePackage(process, function (err) {
      if (err) {
        cb(err);
      } else {
        cb(null, messages);
      }
    });
  }

  /**
   * Set a field value. The field path is dot separated, with square brackets
   * for keys containing dots, e.g. scripts.test or exports["./feature"].
   * The value is parsed as JSON when it is valid JSON, e.g. true, 3, or
   * ["a"], otherwise it is used as a string.
   *
   * @param {String} path - field path
   * @param {String} value - field value
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.string] - use the value as a string even when it
   *   is valid JSON
   * @param {Boolean} [opts.dryRun] - don't write package.json
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array with a message describing the change
   */
  setField(path, value, opts, cb) {
    opts = opts || {};
    const keys = _.toPath(path);
    if (keys.length === 0 || keys.includes("")) {
      cb(new Error(util.format("Invalid field path: %s", path)));
      return;
    }
    if (!_safeKeys(keys)) {
      cb(new Error(util.format("Unsafe field path: %s", path)));
      return;
    }
    let parsed = value;
    if (!opts.string) {
      try {
        parsed = JSON.parse(value);
      } catch {
        parsed = value;
      }
    }
    const messages = [];
    function process(pkg, cb) {
      _setFieldValue(pkg, keys, parsed, messages);
      cb(null, pkg);
    }

    this._updatePackage(
      process,
      function (err) {
        if (err) {
          cb(err);
        } else {
          cb(null, messages);
        }
      },
      opts.dryRun,
    );
  }

  /**
   * Apply a template JSON file to package.json. Template fields are deep
   * merged into package.json, objects are merged while any other values,
   * including arrays, replace package.json values.
   *
   * @param {String} templateFile - path to the template JSON file
   * @param {Object} [opts] - optional settings
   * @param {Boolean} [opts.keepExisting] - only add fields that are not
   *   already in package.json
   * @param {Boolean} [opts.dryRun] - don't write package.json
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages describing each template field
   */
  applyTemplate(templateFile, opts, cb) {
    opts = opts || {};
    const self = this;
    new PkjUtil(templateFile)._readPackage(function (err, template) {
      if (err) {
        cb(err);
        return;
      }
      const unsafe = _unsafeTemplatePath(template, []);
      if (unsafe) {
        cb(new Error(util.format("Unsafe field path: %s", unsafe)));
        return;
      }
      const messages = [];
      function process(pkg, cb) {
        _mergeTemplate(pkg, template, [], opts.keepExisting, messages);
        cb(null, pkg);
      }

      self._updatePackage(
        process,
        function (err) {
          if (err) {
            cb(err);
          } else {
            cb(null, messages);
          }
        },
        opts.dryRun,
      );
    });
  }

  /**
   * Compare two package.json files field by field. Each source is either a
   * file path, or a git revision and path, e.g. HEAD:package.json, which is
   * read using git show. The git path is relative to the repository root,
   * or to the current directory when it starts with ./
   *
   * @param {String} a - source before
   * @param {String} b - source after
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of changes, each with change (added, removed, or changed), path,
   *   and from and/or to values, empty when there is no difference
   */
  static diff(a, b, cb) {
    async.mapSeries([a, b], PkjUtil._readSource, function (err, pkgs) {
      if (err) {
        cb(err);
      } else {
        const changes = [];
        _diffValues(pkgs[0], pkgs[1], [], changes);
        cb(null, changes);
      }
    });
  }

  /**
   * Set the node engine version.
   *
   * @param {String} version - node engine version, e.g. >= 4.0
   * @param {Function} cb - standard cb(err, result) callback
   */
  setNodeEngine(version, cb) {
    function process(pkg, cb) {
      pkg.engines = pkg.engines || {};
      pkg.engines.node = version;
      cb(null, pkg);
    }

    this._updatePackage(process, cb);
  }

  /**
   * Check that each dependency is declared with the same version across
   * multiple package.json files, in dependencies, devDependencies,
   * optionalDependencies, and optDependencies. Peer dependencies are not
   * checked since their ranges are usually broader by design.
   *
   * @param {Array} files - paths to package.json files
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of problem messages, one for each dependency declared with
   *   different versions, empty when all are consistent
   */
  static checkConsistency(files, cb) {
    const TYPES = [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "optDependencies",
    ];
    async.mapSeries(
      files,
      function (file, next) {
        new PkjUtil(file)._readPackage(next);
      },
      function (err, pkgs) {
        if (err) {
          cb(err);
          return;
        }
        // dependency name -> declared version -> files declaring it
        const declared = {};
        pkgs.forEach(function (pkg, i) {
          TYPES.forEach(function (type) {
            _.each(pkg[type], function (version, name) {
              declared[name] = declared[name] || {};
              declared[name][version] = _.union(declared[name][version], [
                files[i],
              ]);
            });
          });
        });
        const problems = [];
        _.keys(declared)
          .sort()
          .forEach(function (name) {
            const versions = _.keys(declared[name]);
            if (versions.length > 1) {
              problems.push(
                util.format(
                  "%s has different versions: %s",
                  name,
                  versions
                    .map(function (version) {
                      return util.format(
                        "%s (%s)",
                        version,
                        declared[name][version].join(", "),
                      );
                    })
                    .join(", "),
                ),
              );
            }
          });
        cb(null, problems);
      },
    );
  }

  /**
   * Read the package.json of a package directory and of every package
   * installed under its node_modules directory, recursively, including
   * scoped packages and nested node_modules directories.
   * Each package is read once, identified by its real path, so symlinked
   * packages (e.g. via npm link) are followed but not repeated.
   * Directories without package.json are skipped.
   *
   * @private
   * @param {String} dir - root package directory
   * @param {Function} cb - cb(err, pkgs, dirs) callback, pkgs is an array of
   *   parsed package.json objects, root package first, dirs has paths, which
   *   maps each package directory path to its real path, and packages, which
   *   maps each real path to its parsed package.json object
   */
  _readInstalled(dir, cb) {
    const seen = {};
    const pkgs = [];
    const dirs = { paths: {}, packages: {} };
    const MISSING = ["ENOENT", "ENOTDIR"];

    function visible(names) {
      return names.filter(function (name) {
        return !name.startsWith(".");
      });
    }

    function readNodeModules(nodeModulesDir, cb) {
      fs.readdir(nodeModulesDir, function (err, names) {
        if (err) {
          cb(MISSING.includes(err.code) ? null : err);
          return;
        }
        async.eachSeries(
          visible(names),
          function (name, next) {
            const entry = p.join(nodeModulesDir, name);
            if (!name.startsWith("@")) {
              readPackageDir(entry, next);
              return;
            }
            fs.readdir(entry, function (err, scopedNames) {
              if (err) {
                next(err);
                return;
              }
              async.eachSeries(
                visible(scopedNames),
                function (scopedName, nextScoped) {
                  readPackageDir(p.join(entry, scopedName), nextScoped);
                },
                next,
              );
            });
          },
          cb,
        );
      });
    }

    function readPackageDir(pkgDir, cb) {
      fs.realpath(pkgDir, function (err, realDir) {
        if (err) {
          cb(err);
          return;
        }
        dirs.paths[pkgDir] = realDir;
        if (seen[realDir]) {
          cb();
          return;
        }
        seen[realDir] = true;
        const file = p.join(realDir, "package.json");
        fs.readFile(file, "utf8", function (err, data) {
          if (err && !MISSING.includes(err.code)) {
            cb(err);
            return;
          }
          if (!err) {
            try {
              dirs.packages[realDir] = JSON.parse(data);
              pkgs.push(dirs.packages[realDir]);
            } catch (parseErr) {
              cb(
                new Error(
                  util.format("Unable to parse %s: %s", file, parseErr.message),
                ),
              );
              return;
            }
          }
          readNodeModules(p.join(realDir, "node_modules"), cb);
        });
      });
    }

    readPackageDir(dir, function (err) {
      if (err) {
        cb(err);
      } else {
        cb(null, pkgs, dirs);
      }
    });
  }

  /**
   * Read the installed packages of the package.json directory as a graph,
   * where each dependency is resolved the way Node.js does, i.e. from the
   * node_modules directory of the dependent package, then from the
   * node_modules directories of its ancestors.
   * The root package has dependencies, dev, optional, and peer dependencies,
   * any other package has dependencies, optional, and peer dependencies.
   *
   * @private
   * @param {Function} cb - standard cb(err, result) callback, result has
   *   root, the real path of the root package directory, pkgs, an array of
   *   parsed package.json objects, root package first, and nodes, which maps
   *   the real path of each package directory to its pkg and edges, each
   *   edge has the dependency name, type, range, and dir, the real path of
   *   the resolved package directory, null when it is not installed
   */
  _readGraph(cb) {
    this._readInstalled(
      p.resolve(p.dirname(this.file)),
      function (err, pkgs, dirs) {
        if (err) {
          cb(err);
          return;
        }
        const root = dirs.paths[p.resolve(p.dirname(this.file))];
        if (!dirs.packages[root]) {
          cb(new Error(util.format("Unable to find %s", this.file)));
          return;
        }

        function resolve(name, fromDir) {
          let dir = fromDir;
          for (;;) {
            if (p.basename(dir) !== "node_modules") {
              const real = dirs.paths[p.join(dir, "node_modules", name)];
              if (dirs.packages[real]) {
                return real;
              }
            }
            const parent = p.dirname(dir);
            if (parent === dir) {
              return null;
            }
            dir = parent;
          }
        }

        const nodes = {};
        Object.keys(dirs.packages).forEach(function (dir) {
          const pkg = dirs.packages[dir];
          const types = dir === root ? ROOT_GRAPH_TYPES : GRAPH_TYPES;
          const edges = [];
          const names = {};
          types.forEach(function (type) {
            Object.keys(pkg[type] || {}).forEach(function (name) {
              if (!names[name]) {
                names[name] = true;
                edges.push({
                  name: name,
                  type: type,
                  range: pkg[type][name],
                  dir: resolve(name, dir),
                });
              }
            });
          });
          nodes[dir] = { pkg: pkg, edges: edges };
        });
        cb(null, { root: root, pkgs: pkgs, nodes: nodes });
      }.bind(this),
    );
  }

  /**
   * Rewrite the version of each dependency in dependencies, devDependencies,
   * optionalDependencies, and optDependencies, then write the package.json
   * file.
   *
   * @private
   * @param {Function} rewrite - function in the form
   *   rewrite(name, value, cb), cb(err, newValue, message) is called with
   *   the new version, or null to keep the version as it is, and an
   *   optional message describing what was done
   * @param {Boolean} [dryRun] - don't write the package.json file
   * @param {Function} cb - standard cb(err, result) callback, result is an
   *   array of messages in the form "<name> - <type> - <message>"
   */
  _rewriteDependencies(rewrite, dryRun, cb) {
    const messages = [];
    function process(pkg, cb) {
      const entries = [];
      REWRITE_TYPES.forEach(function (type) {
        _.each(pkg[type], function (value, name) {
          entries.push({ type: type, name: name, value: value });
        });
      });
      async.eachSeries(
        entries,
        function (entry, next) {
          rewrite(entry.name, entry.value, function (err, newValue, message) {
            if (err) {
              next(err);
              return;
            }
            if (newValue) {
              pkg[entry.type][entry.name] = newValue;
            }
            if (message) {
              messages.push(
                util.format("%s - %s - %s", entry.name, entry.type, message),
              );
            }
            next();
          });
        },
        function (err) {
          cb(err, pkg);
        },
      );
    }
    this._updatePackage(
      process,
      function (err) {
        if (err) {
          cb(err);
        } else {
          cb(null, messages);
        }
      },
      dryRun,
    );
  }

  /**
   * Read the version of a package installed in the node_modules directory
   * next to the package.json file.
   *
   * @private
   * @param {String} name - package name
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   installed version, null when the package is not installed
   */
  _readInstalledVersion(name, cb) {
    const file = p.join(
      p.dirname(this.file),
      "node_modules",
      name,
      "package.json",
    );
    fs.readFile(file, "utf8", function (err, data) {
      if (err) {
        cb(["ENOENT", "ENOTDIR"].includes(err.code) ? null : err, null);
        return;
      }
      let version;
      try {
        version = JSON.parse(data).version || null;
      } catch (parseErr) {
        cb(
          new Error(
            util.format("Unable to parse %s: %s", file, parseErr.message),
          ),
        );
        return;
      }
      cb(null, version);
    });
  }

  /**
   * Read the package.json file, then scan the source files in its
   * directory, recursively, for the packages they import.
   *
   * @private
   * @param {Array} [ignore] - names of directories to skip, in addition to
   *   node_modules and directories starting with a dot
   * @param {Function} cb - callback in the form cb(err, pkg, imports),
   *   imports maps each imported package name to the paths of the files
   *   importing it, relative to the package.json directory
   */
  _readPackageAndImports(ignore, cb) {
    const root = p.dirname(this.file);
    const skip = ["node_modules"].concat(ignore || []);
    const imports = {};

    function scanDir(dir, cb) {
      fs.readdir(dir, { withFileTypes: true }, function (err, entries) {
        if (err) {
          cb(err);
          return;
        }
        // sorted so that file paths are reported in the same order on any
        // file system
        async.eachSeries(
          _.sortBy(entries, "name"),
          function (entry, next) {
            const path = p.join(dir, entry.name);
            if (entry.name.startsWith(".") || skip.includes(entry.name)) {
              next();
            } else if (entry.isDirectory()) {
              scanDir(path, next);
            } else if (entry.isFile() && SOURCE_FILE_PATTERN.test(entry.name)) {
              scanFile(path, next);
            } else {
              next();
            }
          },
          cb,
        );
      });
    }

    function scanFile(file, cb) {
      fs.readFile(file, "utf8", function (err, data) {
        if (err) {
          cb(err);
          return;
        }
        const relative = p.relative(root, file);
        IMPORT_PATTERNS.forEach(function (pattern) {
          for (const match of data.matchAll(pattern)) {
            const name = _packageName(match[1]);
            if (name) {
              imports[name] = _.union(imports[name], [relative]);
            }
          }
        });
        cb();
      });
    }

    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
        return;
      }
      scanDir(root, function (err) {
        if (err) {
          cb(err);
        } else {
          cb(null, pkg, imports);
        }
      });
    });
  }

  /**
   * Send an HTTP GET request using Node.js built-in fetch.
   * Credentials in the URL (http://user:pass@host) are sent as a Basic
   * Authorization header, since fetch does not accept them in the URL.
   * Proxy environment variables are honoured when Node.js is run with
   * NODE_USE_ENV_PROXY=1.
   *
   * @private
   * @param {String} url - URL to request
   * @param {Object} [headers] - request headers
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   response body when the status code is 200
   */
  _httpGet(url, headers, cb) {
    if (typeof headers === "function") {
      cb = headers;
      headers = {};
    }
    this._httpRequest(url, { headers: headers }, cb);
  }

  /**
   * Send an HTTP POST request with a JSON body using Node.js built-in fetch,
   * handling URL credentials and proxy environment variables the same way
   * as _httpGet.
   *
   * @private
   * @param {String} url - URL to request
   * @param {Object} json - request body, sent as JSON
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   response body when the status code is 200
   */
  _httpPost(url, json, cb) {
    this._httpRequest(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      },
      cb,
    );
  }

  /**
   * Send an HTTP request using Node.js built-in fetch.
   *
   * @private
   * @param {String} url - URL to request
   * @param {Object} init - fetch options, its headers are copied before
   *   adding the Authorization header from the URL credentials
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   response body when the status code is 200
   */
  _httpRequest(url, init, cb) {
    const parsedUrl = new URL(url);
    const headers = _.assign({}, init.headers);
    if (parsedUrl.username || parsedUrl.password) {
      const credentials = util.format(
        "%s:%s",
        decodeURIComponent(parsedUrl.username),
        decodeURIComponent(parsedUrl.password),
      );
      headers.Authorization =
        "Basic " + Buffer.from(credentials).toString("base64");
      parsedUrl.username = "";
      parsedUrl.password = "";
    }

    fetch(
      parsedUrl.toString(),
      _.assign({}, init, {
        headers: headers,
        signal: AbortSignal.timeout(HTTP_TIMEOUT),
      }),
    )
      .then(function (response) {
        return response.text().then(function (body) {
          if (response.status !== 200) {
            throw new Error(
              util.format(
                "Unexpected status code: %d\nResponse body:\n%s",
                response.status,
                body,
              ),
            );
          }
          return body;
        });
      })
      .then(
        function (body) {
          // call back outside the promise chain so that errors thrown by the
          // callback are not caught and passed to the callback a second time
          process.nextTick(cb, null, body);
        },
        function (err) {
          // fetch wraps network errors in a generic "fetch failed" TypeError,
          // the cause carries the system error e.g. getaddrinfo ENOTFOUND
          process.nextTick(cb, err.cause instanceof Error ? err.cause : err);
        },
      );
  }

  /**
   * Read and parse package.json file.
   *
   * @private
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   parsed package.json object
   */
  _readPackage(cb) {
    const self = this;
    fs.readFile(this.file, function (err, data) {
      if (err) {
        cb(err);
      } else {
        let pkg;
        try {
          pkg = JSON.parse(data);
        } catch (parseErr) {
          cb(
            new Error(
              util.format(
                "Unable to parse %s: %s",
                self.file,
                parseErr.message,
              ),
            ),
          );
          return;
        }
        if (!_.isPlainObject(pkg)) {
          cb(new Error(util.format("%s must be a JSON object", self.file)));
          return;
        }
        cb(null, pkg);
      }
    });
  }

  /**
   * Read a package.json JSON object from a file path, or from a git revision
   * and path when there is no such file.
   *
   * @private
   * @param {String} source - file path, or git revision and path
   * @param {Function} cb - standard cb(err, result) callback, result is the
   *   parsed JSON object
   */
  static _readSource(source, cb) {
    function parse(err, pkg) {
      if (err) {
        cb(err);
      } else if (!_.isPlainObject(pkg)) {
        cb(new Error(util.format("%s must be a JSON object", source)));
      } else {
        cb(null, pkg);
      }
    }
    new PkjUtil(source)._readPackage(function (err, pkg) {
      if (err && err.code === "ENOENT" && GIT_SOURCE_PATTERN.test(source)) {
        child_process.execFile(
          "git",
          ["show", source],
          { maxBuffer: 10 * 1024 * 1024 },
          function (err, stdout, stderr) {
            if (err) {
              cb(new Error(String(stderr).trim() || err.message));
              return;
            }
            try {
              parse(null, JSON.parse(stdout));
            } catch (parseErr) {
              cb(
                new Error(
                  util.format(
                    "Unable to parse %s: %s",
                    source,
                    parseErr.message,
                  ),
                ),
              );
            }
          },
        );
      } else {
        parse(err, pkg);
      }
    });
  }

  /**
   * Read package.json file, apply process function, then overwrite the file.
   *
   * @private
   * @param {Function} process - process function to be applied to parsed
   *   package.json
   * @param {Function} cb - standard cb(err, result) callback
   * @param {Boolean} [dryRun] - pass the processed package.json to the
   *   callback without writing the file
   */
  _updatePackage(process, cb, dryRun) {
    const self = this;
    this._readPackage(function (err, pkg) {
      if (err) {
        cb(err);
      } else {
        process(pkg, function (err, result) {
          if (err || dryRun) {
            cb(err, result);
          } else {
            fs.writeFile(
              self.file,
              JSON.stringify(result, null, 2) + "\n",
              function (err) {
                cb(err, result);
              },
            );
          }
        });
      }
    });
  }
}

export { PkjUtil as default };
