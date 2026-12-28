---
title: PkjUtil
kind: class
longname: module:pkjutil~PkjUtil
description: Utility for reading and modifying a package.json file.
---

# PkjUtil

<SourceLink href="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1110" label="pkjutil.js:1110" />

Utility for reading and modifying a package.json file.

---

## Constructor

<Signature code="new PkjUtil(file?: String): PkjUtil" />

Constructor for initialising PkjUtil.

**Parameters**

- `file` (String, optional, default: `package.json`) — path to package.json file

---

## Instance Methods

<MemberHeading id="listdependencies" depth="3" name="listDependencies" sig="listDependencies(type?: String, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1128" sourceLabel="pkjutil.js:1128" />

List dependencies.

**Parameters**

- `type` (String, optional) — dependencies type (dependencies, devDependencies, peerDependencies, optDependencies), all types when not provided
- `cb` (function) — standard cb(err, result) callback

<MemberHeading id="sortdependencies" depth="3" name="sortDependencies" sig="sortDependencies(type?: String, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1154" sourceLabel="pkjutil.js:1154" />

Sort dependencies in alphabetical order.

**Parameters**

- `type` (String, optional) — dependencies type (dependencies, devDependencies, peerDependencies, optDependencies), all types when not provided
- `cb` (function) — standard cb(err, result) callback

<MemberHeading id="sortfields" depth="3" name="sortFields" sig="sortFields(cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1183" sourceLabel="pkjutil.js:1183" />

Sort package.json top level fields in a standard order: name, version, private, description, and other metadata first, followed by module entry points, scripts, dependencies, then engines and publish settings. Fields that are not in the standard order keep their relative order, after the known fields.

**Parameters**

- `cb` (function) — standard cb(err, result) callback

<MemberHeading id="normalise" depth="3" name="normalise" sig="normalise(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1216" sourceLabel="pkjutil.js:1216" />

Normalise package.json: remove empty dependencies fields, expand a repository string, e.g. user/repo or gitlab:user/repo, into the full repository object form, and remove duplicate keywords.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.dryRun` (Boolean, optional) — don't write the package.json file
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each change, empty when there is none

<MemberHeading id="checksorted" depth="3" name="checkSorted" sig="checkSorted(type?: String, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1284" sourceLabel="pkjutil.js:1284" />

Check that dependencies are sorted in alphabetical order, using the same order as sortDependencies, without modifying the package.json file.

**Parameters**

- `type` (String, optional) — dependencies type (dependencies, devDependencies, peerDependencies, optDependencies), all types when not provided
- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, one for each unsorted dependencies type, empty when all are sorted

<MemberHeading id="checklicenses" depth="3" name="checkLicenses" sig="checkLicenses(opts: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1329" sourceLabel="pkjutil.js:1329" />

Check the licenses of the packages installed in the directory of the package.json file, excluding the package itself, against allowed and denied licenses.

**Parameters**

- `opts` (Object) — license settings, at least one of allow or deny must be specified
  - `opts.allow` (Array, optional) — allowed license IDs, e.g. MIT, a package without a license or with any other license is a problem
  - `opts.deny` (Array, optional) — denied license IDs, e.g. GPL-3.0
- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, one for each package with a license that is not accepted, empty when all are accepted

<MemberHeading id="validate" depth="3" name="validate" sig="validate(cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1366" sourceLabel="pkjutil.js:1366" />

Validate the package.json file against npm's rules: name, version, and license are required unless the package is private, name must follow npm package naming rules, version must be a valid semver version, engines.node must be a valid semver range, dependencies fields must map names to string versions, and the files referred to in main, bin, and exports fields must exist, relative to the package.json directory.

**Parameters**

- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, empty when package.json is valid

<MemberHeading id="checkengines" depth="3" name="checkEngines" sig="checkEngines(cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1451" sourceLabel="pkjutil.js:1451" />

Check that the node engine version range of the package.json file is supported by the packages installed in its directory, i.e. each installed package with an engines.node range covers every version in the package's own engines.node range, e.g. a package declaring >= 20 with a dependency requiring >= 22 is a problem. Installed packages with an invalid engines.node range are not checked.

**Parameters**

- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, one for each installed package that doesn't support the whole range, empty when all of them support it

<MemberHeading id="checkduplicates" depth="3" name="checkDuplicates" sig="checkDuplicates(cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1519" sourceLabel="pkjutil.js:1519" />

Check for dependencies declared more than once: in more than one of dependencies, devDependencies, optionalDependencies, and optDependencies, in both peerDependencies and a non-dev dependencies type, or in both peerDependencies and devDependencies where the dev version doesn't satisfy the peer range. Having a peer dependency in devDependencies, to install it during development, is otherwise fine.

**Parameters**

- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, empty when there is no duplicate

<MemberHeading id="checkunused" depth="3" name="checkUnused" sig="checkUnused(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1605" sourceLabel="pkjutil.js:1605" />

Check for dependencies declared in package.json but not imported by any source file in its directory, using a static scan of import, export from, require(), and import() module specifiers. dependencies and optionalDependencies are checked, and devDependencies too when opts.dev is true, though dev tools that are only run from scripts, e.g. mocha, are then reported as unused. @types packages are not checked since they are never imported.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.dev` (Boolean, optional) — also check devDependencies
  - `opts.ignore` (Array, optional) — names of directories to skip, in addition to node_modules and directories starting with a dot
- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, empty when every dependency is imported

<MemberHeading id="checkmissing" depth="3" name="checkMissing" sig="checkMissing(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1647" sourceLabel="pkjutil.js:1647" />

Check for packages imported by source files in the package.json directory but not declared in any of its dependencies types, using a static scan of import, export from, require(), and import() module specifiers. Imports of the package's own name are not reported.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.ignore` (Array, optional) — names of directories to skip, in addition to node_modules and directories starting with a dot
- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, empty when every import is declared

<MemberHeading id="pindependencies" depth="3" name="pinDependencies" sig="pinDependencies(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1689" sourceLabel="pkjutil.js:1689" />

Pin each dependency to the exact version installed in the node_modules directory next to the package.json file, e.g. ^1.2.0 is pinned to 1.4.1 when 1.4.1 is installed. Dependencies that are not installed, whose installed version doesn't satisfy the declared range, or that are not declared with a semver range, e.g. a git URL, are skipped. Exact versions are kept as they are. Peer dependencies are not pinned.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.dryRun` (Boolean, optional) — don't write the package.json file
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each pinned or skipped dependency

<MemberHeading id="unpindependencies" depth="3" name="unpinDependencies" sig="unpinDependencies(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1736" sourceLabel="pkjutil.js:1736" />

Unpin each dependency declared with an exact version into a version range, e.g. 1.2.3 is unpinned to ^1.2.3 . Peer dependencies are not unpinned.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.range` (String, optional, default: `^`) — range operator to unpin with, ^ or \~
  - `opts.dryRun` (Boolean, optional) — don't write the package.json file
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each unpinned dependency

<MemberHeading id="setrangestyle" depth="3" name="setRangeStyle" sig="setRangeStyle(style: String, opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1766" sourceLabel="pkjutil.js:1766" />

Set the range style of each dependency declared with a single version, e.g. 1.2.3, ^1.2.3, or \~1.2.3, so that all of them use the same style. Dependencies declared with other ranges, e.g. >= 1.0.0, 1.x, or a git URL, are skipped. Peer dependencies are not changed.

**Parameters**

- `style` (String) — range style, ^, \~, or exact for no range operator
- `opts` (Object, optional) — optional settings
  - `opts.dryRun` (Boolean, optional) — don't write the package.json file
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each changed or skipped dependency

<MemberHeading id="synclockfileversions" depth="3" name="syncLockfileVersions" sig="syncLockfileVersions(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1816" sourceLabel="pkjutil.js:1816" />

Sync the version of each dependency declared with a single version, e.g. ^1.2.0, to the version locked in the package-lock.json file next to the package.json file, keeping its range operator, e.g. ^1.2.0 is synced to ^1.4.1 when 1.4.1 is locked. Dependencies declared with other ranges, not in package-lock.json, or whose locked version doesn't satisfy the declared range, are skipped. Peer dependencies are not changed. Supports lockfileVersion 1, 2, and 3.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.dryRun` (Boolean, optional) — don't write the package.json file
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each synced or skipped dependency

<MemberHeading id="traversedependencies" depth="3" name="traverseDependencies" sig="traverseDependencies(cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1885" sourceLabel="pkjutil.js:1885" />

Traverse dependencies and group each package with its dependencies reference, reading the packages installed in the directory of the package.json file.

**Parameters**

- `cb` (function) — standard cb(err, result) callback

<MemberHeading id="dependencytree" depth="3" name="dependencyTree" sig="dependencyTree(depth: Number, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L1940" sourceLabel="pkjutil.js:1940" />

Read the installed dependencies of package.json as a tree, each dependency is resolved the way Node.js does. A package that is already expanded elsewhere in the tree is marked as deduped and not expanded again, a package that depends on its own ancestor is marked as cycle.

**Parameters**

- `depth` (Number) — how deep to list dependencies, 0 lists the direct dependencies only
- `cb` (function) — standard cb(err, result) callback, result is the root package node, each node has name, version, and dependencies, the nodes in dependencies have type, along with deduped, cycle, or missing (with range) when applicable

<MemberHeading id="whydependency" depth="3" name="whyDependency" sig="whyDependency(name: String, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2005" sourceLabel="pkjutil.js:2005" />

Find why a package is installed, by listing the dependency paths from the root package to each installed copy of the package.

**Parameters**

- `name` (String) — package name
- `cb` (function) — standard cb(err, result) callback, result has paths, an array of paths, each path is an array of nodes from the root package to the package, each node has name, version, and type (except the root package), and truncated, true when there are more than 100 paths and only the first 100 are listed

<MemberHeading id="installedduplicates" depth="3" name="installedDuplicates" sig="installedDuplicates(cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2087" sourceLabel="pkjutil.js:2087" />

Find packages installed in more than one version.

**Parameters**

- `cb` (function) — standard cb(err, result) callback, result maps the name of each package installed in more than one version to its versions, sorted by name and version, empty when there is none

<MemberHeading id="upgradeversion" depth="3" name="upgradeVersion" sig="upgradeVersion(type?: String, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2122" sourceLabel="pkjutil.js:2122" />

Upgrade version based on type.

**Parameters**

- `type` (String, optional, default: `patch`) — version type (major, minor, patch)
- `cb` (function) — standard cb(err, result) callback

<MemberHeading id="upgradedependencies" depth="3" name="upgradeDependencies" sig="upgradeDependencies(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2179" sourceLabel="pkjutil.js:2179" />

Upgrade the version of each dependency to the latest published in the registry. Version range will be kept, e.g. \~0.0.1 is upgraded to \~0.0.18 . If version does not contain numeric major.minor.patch, then version is upgraded to latest, e.g. 0.0.x is upgraded to 0.0.18 . With minor level, the version is upgraded to the latest with the same major number, e.g. ^1.2.3 is upgraded to ^1.9.0 even when 2.0.0 is published. With patch level, the version is upgraded to the latest with the same major and minor numbers. Pre-release versions and versions newer than the latest dist-tag are not considered. Dependencies without numeric major.minor.patch are skipped on minor and patch levels.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.registry` (String, optional, default: `https://registry.npmjs.org/`) — npm registry URL
  - `opts.level` (String, optional, default: `major`) — how far to upgrade (major, minor, patch)
  - `opts.exclude` (Array, optional) — names of dependencies to keep as they are, the registry is not requested for them
  - `opts.dryRun` (Boolean, optional) — log the upgrades without writing the package.json file
- `cb` (function) — standard cb(err, result) callback

<MemberHeading id="syncoverrides" depth="3" name="syncOverrides" sig="syncOverrides(opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2320" sourceLabel="pkjutil.js:2320" />

Sync the overrides of vulnerable sub-dependencies with the advisories from the npm registry, reading the dependency graph from the package-lock.json file next to the package.json file, lockfileVersion 2 or 3. Overrides are added when a package-lock.json update can't fix a vulnerable sub-dependency, and removed once they are no longer needed. Direct dependencies and overrides written by hand are never changed, the managed overrides are tracked in the pkjutil.managedOverrides field. Only package.json is modified, npm install has to be run afterwards to update package-lock.json.

**Parameters**

- `opts` (Object, optional) — optional settings
  - `opts.registry` (String, optional, default: `https://registry.npmjs.org/`) — npm registry URL
  - `opts.dryRun` (Boolean, optional) — don't write the package.json file
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each change or finding

<MemberHeading id="removedependencies" depth="3" name="removeDependencies" sig="removeDependencies(names: Array, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2562" sourceLabel="pkjutil.js:2562" />

Remove dependencies from every dependencies type, i.e. dependencies, devDependencies, peerDependencies, optionalDependencies, and optDependencies, along with their peerDependenciesMeta entries. A dependencies type left empty is removed too. Nothing is removed when any of the names is not a dependency.

**Parameters**

- `names` (Array) — names of dependencies to remove
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each removed dependency

<MemberHeading
  id="setfield"
  depth="3"
  name="setField"
  sig="setField(
	path: String,
	value: String,
	opts?: Object,
	cb: function,
)"
/>

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2622" sourceLabel="pkjutil.js:2622" />

Set a field value. The field path is dot separated, with square brackets for keys containing dots, e.g. scripts.test or exports\["./feature"]. The value is parsed as JSON when it is valid JSON, e.g. true, 3, or \["a"], otherwise it is used as a string.

**Parameters**

- `path` (String) — field path
- `value` (String) — field value
- `opts` (Object, optional) — optional settings
  - `opts.string` (Boolean, optional) — use the value as a string even when it is valid JSON
  - `opts.dryRun` (Boolean, optional) — don't write package.json
- `cb` (function) — standard cb(err, result) callback, result is an array with a message describing the change

<MemberHeading id="applytemplate" depth="3" name="applyTemplate" sig="applyTemplate(templateFile: String, opts?: Object, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2673" sourceLabel="pkjutil.js:2673" />

Apply a template JSON file to package.json. Template fields are deep merged into package.json, objects are merged while any other values, including arrays, replace package.json values.

**Parameters**

- `templateFile` (String) — path to the template JSON file
- `opts` (Object, optional) — optional settings
  - `opts.keepExisting` (Boolean, optional) — only add fields that are not already in package.json
  - `opts.dryRun` (Boolean, optional) — don't write package.json
- `cb` (function) — standard cb(err, result) callback, result is an array of messages describing each template field

<MemberHeading id="setnodeengine" depth="3" name="setNodeEngine" sig="setNodeEngine(version: String, cb: function)" />

<MemberMeta sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2736" sourceLabel="pkjutil.js:2736" />

Set the node engine version.

**Parameters**

- `version` (String) — node engine version, e.g. >= 4.0
- `cb` (function) — standard cb(err, result) callback

## Static Methods

<MemberHeading id="diff" depth="3" name="diff" sig="diff(a: String, b: String, cb: function)" />

<MemberMeta badges="static" sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2718" sourceLabel="pkjutil.js:2718" />

Compare two package.json files field by field. Each source is either a file path, or a git revision and path, e.g. HEAD:package.json, which is read using git show. The git path is relative to the repository root, or to the current directory when it starts with ./

**Parameters**

- `a` (String) — source before
- `b` (String) — source after
- `cb` (function) — standard cb(err, result) callback, result is an array of changes, each with change (added, removed, or changed), path, and from and/or to values, empty when there is no difference

<MemberHeading id="checkconsistency" depth="3" name="checkConsistency" sig="checkConsistency(files: Array, cb: function)" />

<MemberMeta badges="static" sourceHref="/pkjutil/doc/jsdoc/source/pkjutil-js/#L2757" sourceLabel="pkjutil.js:2757" />

Check that each dependency is declared with the same version across multiple package.json files, in dependencies, devDependencies, optionalDependencies, and optDependencies. Peer dependencies are not checked since their ranges are usually broader by design.

**Parameters**

- `files` (Array) — paths to package.json files
- `cb` (function) — standard cb(err, result) callback, result is an array of problem messages, one for each dependency declared with different versions, empty when all are consistent
