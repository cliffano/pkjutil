<!-- BEGIN:AVATAR -->
![Avatar](avatar.jpg)
<!-- END:AVATAR -->

<!-- BEGIN:BADGES -->
[![Build Status](https://github.com/cliffano/pkjutil/workflows/CI/badge.svg)](https://github.com/cliffano/pkjutil/actions?query=workflow%3ACI)
[![Code Scanning Status](https://github.com/cliffano/pkjutil/workflows/CodeQL/badge.svg)](https://github.com/cliffano/pkjutil/actions?query=workflow%3ACodeQL)
[![Coverage Status](https://coveralls.io/repos/github/cliffano/pkjutil/badge.svg?branch=main)](https://coveralls.io/r/cliffano/pkjutil?branch=main)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/cliffano/pkjutil/badge)](https://scorecard.dev/viewer/?uri=github.com/cliffano/pkjutil)
[![Published Version](https://img.shields.io/npm/v/pkjutil.svg)](https://www.npmjs.com/package/pkjutil)
[![Dependencies Status](https://img.shields.io/badge/dependencies-npmgraph-blue)](https://npmgraph.js.org/?q=pkjutil#color=outdated)
[![Security Status](https://snyk.io/test/github/cliffano/pkjutil/badge.svg)](https://snyk.io/test/github/cliffano/pkjutil)
<!-- END:BADGES -->

# PkjUtil

PkjUtil is a package.json utility tool.

It's a command line tool for the chores around package.json that would otherwise be hand edits or one-off scripts, from bumping the version number before a release to keeping dependencies tidy across many packages. It can:

* **Upgrade versions:** bump the major, minor, or patch version number, and upgrade dependencies to the latest versions in the npm registry, optionally within the same major or minor version, with a dry run to preview the upgrades.
* **Manage dependency versions:** pin dependencies to their installed versions, unpin them back into ranges, give them all the same range style, sync them to the versions in package-lock.json, or remove dependencies without running npm.
* **Tidy up package.json:** sort dependencies and top level fields, normalise repository shorthands, empty fields, and duplicate keywords, set any field, or apply a template file shared across packages.
* **Check package.json in CI:** validate fields and the files they refer to, and check that dependencies are sorted, imported, declared, not duplicated, consistent across packages, under allowed licenses, and supported by the Node.js engine range. Each check exits with status code 1 when it finds a problem.
* **Inspect dependencies:** list dependencies, traverse the installed dependencies tree, find why a package is installed, list packages installed in more than one version, and compare package.json with another file or a git revision.

Every command works on package.json in the current directory by default, on another file with `--file`, or on many files at once with a glob pattern, e.g. every package in a monorepo. Most commands that modify package.json accept `--dry-run`, and most commands that display results accept `--json`.

## Installation

```bash
npm install -g pkjutil
```

## Usage

Upgrade the patch version number in package.json, e.g. `1.2.3` is upgraded to `1.2.4`. `upgrade-version` is an alias for `upgrade-version-patch`. It displays the upgraded version, or only the version number with `--parsable`, handy for scripts. A pre-release identifier is kept, e.g. `1.2.3-pre.0` is upgraded to `1.2.4-pre.0`:

```bash
pkjutil upgrade-version
```

Upgrade the minor version number and reset the patch number, e.g. `1.2.3` is upgraded to `1.3.0`. Like every other command, it works on package.json in the current directory by default, and `--file` points it at another package.json file:

```bash
pkjutil upgrade-version-minor --file /tmp/package.json
```

Upgrade the major version number and reset the minor and patch numbers, e.g. `1.2.3` is upgraded to `2.0.0`, for a release with breaking changes:

```bash
pkjutil upgrade-version-major
```

Run any command against multiple package.json files by passing a glob pattern to `--file`, quoted so that the shell doesn't expand it. Each file is processed in turn under a `== <file>` header line, `node_modules` directories are skipped, and the command exits with status code 1 when any of the files fails:

```bash
pkjutil --file 'packages/*/package.json' upgrade-version-minor
pkjutil --file '**/package.json' check-sorted
```

Upgrade dependencies, dev, peer, and opt dependencies to the latest versions published in the npm registry, keeping their range operators, e.g. `~0.0.1` is upgraded to `~0.0.18`. A version without numeric major.minor.patch, e.g. `0.0.x`, is replaced with the latest version. Pre-release versions, and versions newer than the `latest` dist-tag, are not considered. Each dependency is listed as upgraded, already latest, or skipped when its version is not a version number, e.g. a git URL:

```bash
pkjutil upgrade-dependencies
```

Upgrade dependencies using a custom registry, e.g. a private registry or a mirror. Credentials can be included in the registry URL, e.g. `http://user:pass@registry:port`:

```bash
pkjutil upgrade-dependencies --registry http://someregistry
```

Upgrade dependencies without crossing a major version, i.e. to the latest version with the same major number:

```bash
pkjutil upgrade-dependencies --level minor
```

Upgrade dependencies to the latest patch version only, i.e. with the same major and minor numbers:

```bash
pkjutil upgrade-dependencies --level patch
```

The `--level` option defaults to `major`, which upgrades to the latest version. Pre-release versions and versions newer than the registry's `latest` tag are never picked, and dependencies without a numeric `major.minor.patch` version (e.g. `latest`, `1.x`) are skipped on `minor` and `patch` levels.

Preview the upgrades without modifying package.json:

```bash
pkjutil upgrade-dependencies --dry-run
```

Upgrade dependencies, but keep some of them as they are:

```bash
pkjutil upgrade-dependencies --exclude lodash,async
```

Upgrade dependencies through a proxy set in `http_proxy` / `https_proxy` environment variables (requires a Node.js version that supports `NODE_USE_ENV_PROXY`):

```bash
NODE_USE_ENV_PROXY=1 https_proxy=http://someproxy:8080 pkjutil upgrade-dependencies
```

Pin dependencies to the exact versions installed in node_modules, e.g. `^1.2.0` is pinned to `1.4.1` when 1.4.1 is installed. Dependencies that are not installed, or whose installed version doesn't satisfy the declared range, are skipped. Peer dependencies are never pinned:

```bash
pkjutil pin-dependencies
```

Unpin dependencies declared with exact versions into `^` version ranges, or `~` ranges with `--range '~'` (quoted so that the shell doesn't expand it):

```bash
pkjutil unpin-dependencies
pkjutil unpin-dependencies --range '~'
```

Set the range style of dependencies declared with a single version (`1.2.3`, `^1.2.3`, or `~1.2.3`) to `^`, `~`, or `exact`, so that all of them use the same style. Dependencies declared with other ranges, e.g. `>= 1.0.0` or `1.x`, are skipped, and peer dependencies are never changed:

```bash
pkjutil set-range-style ^
pkjutil set-range-style exact
```

Sync dependencies declared with a single version to the versions locked in package-lock.json, keeping their range operators, e.g. `^1.2.0` is synced to `^1.4.1` when 1.4.1 is locked, so that package.json shows what is actually installed:

```bash
pkjutil sync-lockfile-versions
```

Sync the overrides of vulnerable sub-dependencies with the advisories from the npm registry, the same ones used by `npm audit`. The dependency graph is read from package-lock.json, which has to be lockfileVersion 2 or 3. Only package.json is modified, so run `npm install` afterwards to update package-lock.json:

```bash
pkjutil sync-overrides
npm install
```

An override is added when a vulnerable sub-dependency can't be fixed by a package-lock.json update, i.e. the latest version within its declared range is still vulnerable. It's pinned to the latest version within the caret range of the lowest fixed version at or above that version, preferring the same major version, and it's keyed by the package declaring the dependency along with that package's major version, so that it doesn't apply to a newer major of that package:

```json
"overrides": {
  "glob@13": { "minimatch": "11.0.22" },
  "cheerio": { "parse5": "8.1.1" }
}
```

An override is an exact version rather than a range, since `npm ci` on npm 10 (Node.js 22) re-resolves an override range against the registry, and fails with a lock file that does not satisfy the range once a newer version within it is published. A managed override range written by an earlier version of pkjutil is pinned to the latest version within it on the next run. A pinned override is kept as long as it fixes the advisories, and it's updated when it no longer does.

A declaring package that is also a direct dependency is keyed by its name only, e.g. `cheerio` above, since npm rejects an overrides key with a version range for a direct dependency.

Each run also removes the overrides that are no longer needed, once the declared ranges resolve to fixed versions, or when no package declares the dependency anymore, e.g. after upgrading the package that declared it. Running it after `upgrade-dependencies` keeps the overrides in sync. The overrides it manages are tracked in the `pkjutil.managedOverrides` field, so that overrides written by hand are never changed or removed, and a dependency that is already overridden by hand is skipped. Direct dependencies are never overridden, a vulnerable direct dependency is reported instead, to be upgraded with `upgrade-dependencies`.

A vulnerable sub-dependency whose declared range already has a fixed version is reported but not overridden, since re-resolving it in package-lock.json is enough. `npm audit fix` and `npm update` may keep a locked version that still satisfies its range, in which case remove its entry from package-lock.json and run `npm install` again.

npm install keeps a version locked in package-lock.json before an override was added, so an override can be in package.json without being applied. When package-lock.json has a version that a kept override does not apply to, it's reported along with the package-lock.json entries to remove before running `npm install` again:

```text
minimatch - overrides.test-exclude@8 - not applied, package-lock.json has 10.2.6 which is vulnerable (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), remove node_modules/test-exclude/node_modules/minimatch from package-lock.json and run npm install
```

Use another registry with `--registry`:

```bash
pkjutil sync-overrides --registry https://someregistry
```

These commands accept `--dry-run` to display the changes without modifying package.json.

List the names of the dependencies in package.json, one per line, so that the output can be piped to other commands. Versions are not listed, use `traverse-dependencies` to see the installed packages:

```bash
pkjutil list-dependencies
```

List the names of the dev dependencies, i.e. the packages only needed for development and testing, one per line:

```bash
pkjutil list-devdependencies
```

List the names of the peer dependencies, i.e. the packages that the package expects its consumers to install, one per line:

```bash
pkjutil list-peerdependencies
```

List the names of the opt dependencies, one per line. `optDependencies` is a non-standard property in package.json, not to be confused with npm's standard `optionalDependencies`:

```bash
pkjutil list-optdependencies
```

List the names of the dependencies, dev, peer, and opt dependencies together, one per line. A package declared in more than one of them is listed once:

```bash
pkjutil list-alldependencies
```

Display the result of any list command as JSON, e.g. to pipe it to `jq`:

```bash
pkjutil list-alldependencies --json
```

Sort the dependencies in package.json in alphabetical order by name, keeping their versions, so that additions are easier to spot in diffs. npm sorts dependencies when it installs a package, but hand edits don't, and package.json is overwritten with 2-space indentation:

```bash
pkjutil sort-dependencies
```

Sort the dev dependencies in alphabetical order by name, keeping their versions:

```bash
pkjutil sort-devdependencies
```

Sort the peer dependencies in alphabetical order by name, keeping their version ranges:

```bash
pkjutil sort-peerdependencies
```

Sort the opt dependencies in alphabetical order by name. `optDependencies` is a non-standard property in package.json, not to be confused with npm's standard `optionalDependencies`:

```bash
pkjutil sort-optdependencies
```

Sort the dependencies, dev, peer, and opt dependencies in one go, each in alphabetical order by name. Use `check-sorted` to check the order without modifying package.json, e.g. in CI:

```bash
pkjutil sort-alldependencies
```

Validate package.json: name, version, and license are required unless the package is private, name must follow npm's naming rules, version must be valid semver, `engines.node` must be a valid semver range, dependencies must map names to string versions, and the files referred to in `main`, `bin`, and `exports` must exist. Exits with status code 1 and lists each problem when it is invalid:

```bash
pkjutil validate
```

Sort package.json top level fields in a standard order, name, version, and other metadata first, followed by entry points, scripts, dependencies, then engines and publish settings. Fields that are not in the standard order are kept in their order after the known ones:

```bash
pkjutil sort-fields
```

Normalise package.json: remove empty dependencies fields, expand a repository shorthand, e.g. `user/repo` or `gitlab:user/repo`, into the full `{ "type": "git", "url": ... }` form, and remove duplicate keywords. Accepts `--dry-run` to display the changes without modifying package.json:

```bash
pkjutil normalise
```

Remove dependencies from package.json without running npm, from dependencies, dev, peer, optional, and opt dependencies, along with their `peerDependenciesMeta` entries. A dependencies type left empty is removed too. Nothing is removed when any of the names is not a dependency:

```bash
pkjutil remove-dependency lodash async
```

Set a package.json field value. The field path is dot separated, with square brackets for keys containing dots. The value is parsed as JSON when it is valid JSON, e.g. `true`, `3`, `["a"]`, or `{"a":1}`, otherwise it is used as a string. Accepts `--string` to always use the value as a string, and `--dry-run` to display the change without modifying package.json:

```bash
pkjutil set-field scripts.test "mocha --recursive"
pkjutil set-field private true
pkjutil set-field 'exports["./feature"]' ./lib/feature.js
pkjutil set-field version 2 --string
```

Apply a template JSON file to package.json, handy for keeping the same license, scripts, engines, or publish settings across many packages. Template fields are deep merged into package.json: objects are merged, while any other values, including arrays, are replaced. Accepts `--keep-existing` to only add the fields that are not already in package.json, and `--dry-run` to display the changes without modifying package.json:

```bash
pkjutil apply-template template.json
pkjutil --file 'packages/*/package.json' apply-template template.json --keep-existing
```

Compare two package.json files field by field, listing each added (`+`), removed (`-`), and changed (`~`) field. Each one is either a file path, or a git revision and path read using `git show`, e.g. `v1.0.0:package.json`, where the path is relative to the repository root, or to the current directory when it starts with `./`. The second one defaults to the `--file` package.json. Accepts `--json` to display the changes as JSON:

```bash
pkjutil diff v1.0.0:package.json
pkjutil diff old/package.json new/package.json --json
```

Check that dependencies, dev, peer, and opt dependencies are sorted, without modifying package.json. Exits with status code 1 and lists each unsorted dependencies type when they are not, handy as a CI step:

```bash
pkjutil check-sorted
```

Check the licenses of installed packages, exits with status code 1 and lists each package with a license that is not allowed. With `--allow`, a package with any other license, or without a license, is not allowed. With `--deny`, only the listed licenses are not allowed. An `OR` license expression is allowed when any of its licenses is allowed:

```bash
pkjutil check-licenses --allow MIT,ISC,Apache-2.0,BSD-2-Clause,BSD-3-Clause
pkjutil check-licenses --deny GPL-3.0,AGPL-3.0
```

Check that the `engines.node` version range is supported by all installed packages, e.g. it fails when package.json declares `>= 20.0.0` but an installed package requires `>= 22.0.0`. Exits with status code 1 and lists each package that doesn't support the whole range:

```bash
pkjutil check-engines
```

Check for duplicate dependencies: a dependency in more than one of dependencies, dev, optional, and opt dependencies, a peer dependency that is also a dependency, or a peer dependency in dev dependencies with a version that doesn't satisfy the peer range. Exits with status code 1 and lists each duplicate:

```bash
pkjutil check-duplicates
```

Check for dependencies that are not imported by any source file (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`) in the package.json directory, using a static scan of `import`, `export ... from`, `require()`, and `import()`. dependencies and optionalDependencies are checked, `--dev` also checks devDependencies, though dev tools that are only run from scripts are then reported as unused. `node_modules` and directories starting with a dot are skipped, `--ignore` skips more directories:

```bash
pkjutil check-unused --ignore dist,coverage
```

Check for packages that are imported by source files but not declared in any dependencies type:

```bash
pkjutil check-missing --ignore dist,coverage
```

Check that each dependency is declared with the same version across multiple package.json files, e.g. in a monorepo or across many repos. Exits with status code 1 and lists each dependency with different versions, and the files declaring each version:

```bash
pkjutil --file 'packages/*/package.json' check-consistency
```

Traverse dependencies, similar to `npm ls` but listing what each package declares instead of what is resolved. The package itself, and every package installed in the `node_modules` directory next to package.json, is listed with its version, followed by its dependencies, dev, peer, and opt dependencies, with the versions as written in its package.json. Optional dependencies are listed under dependencies, as npm does:

```bash
pkjutil traverse-dependencies
```

Traverse dependencies and display the result as JSON, an object keyed by `name@version` of each installed package, with its declared dependencies grouped by type, handy for further processing:

```bash
pkjutil traverse-dependencies --json
```

List the installed dependencies tree up to a depth, where `0` lists the direct dependencies only. Each dependency is resolved the way Node.js does, from the `node_modules` directory of the package that depends on it, then from the `node_modules` directories of its ancestors. Dev, optional, and peer dependencies are noted, a package already listed elsewhere in the tree is noted as deduped and not expanded again, a package depending on its own ancestor is noted as cycle, and a dependency that is not installed is noted as missing:

```bash
pkjutil traverse-dependencies --depth 1
```

Find why a package is installed, by listing the dependency paths from package.json to each installed copy of the package, up to 100 paths:

```bash
pkjutil traverse-dependencies --why lodash
```

List the packages installed in more than one version:

```bash
pkjutil traverse-dependencies --duplicates
```

Only one of `--depth`, `--why`, and `--duplicates` can be used at a time, each one accepts `--json` to display the result as JSON.

With a glob pattern in `--file`, `--json` displays a single JSON object keyed by file path.

Set the `engines.node` version range in package.json, i.e. the Node.js versions that the package supports. The `engines` field is created when package.json doesn't have one. Use `check-engines` to check that the range is supported by all installed packages:

```bash
pkjutil set-node-engine ">= 22.0.0"
```

Show the help guide, listing every command with its description and options. Each command also has its own help guide, e.g. `pkjutil upgrade-dependencies --help`, which shows its options:

```bash
pkjutil --help
```

## Colophon

<!-- BEGIN:DEVELOPERS_GUIDE -->
[Developer's Guide](https://cliffano.github.io/developers-guide-nodejs.html)
<!-- END:DEVELOPERS_GUIDE -->

<!-- BEGIN:BUILD_REPORTS -->
Build reports:

* [Code complexity report](https://cliffano.github.io/pkjutil/complexity/plato/index.html)
* [Unit tests report](https://cliffano.github.io/pkjutil/test/mocha.txt)
* [Test coverage report](https://cliffano.github.io/pkjutil/coverage/c8/index.html)
* [Integration tests report](https://cliffano.github.io/pkjutil/test-integration/cmdt.txt)
* [API Documentation](https://cliffano.github.io/pkjutil/doc/jsdoc/index.html)

<!-- END:BUILD_REPORTS -->
