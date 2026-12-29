# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

## 3.5.0 - 2026-12-29
### Added
- Add sync-overrides warning when package-lock.json keeps a version that a managed override does not apply to, since npm install keeps a locked version that predates an override

## 3.4.1 - 2026-12-26
### Fixed
- Fix sync-overrides by pinning overrides to exact versions

## 3.4.0 - 2026-12-23
### Added
- Add sync-overrides command to add overrides for vulnerable sub-dependencies that a package-lock.json update can't fix, and remove them once they are no longer needed

### Changed
- Upgrade Suntory to 1.16.0

## 3.3.0 - 2026-12-13
### Added
- Add fast-check property-based tests for package.json input handling, sorting, normalising, range styles, diff, and version upgrades

### Changed
- Upgrade Suntory to 1.15.0

### Fixed
- Fix upgrade-version-* failing with a TypeError when package.json version is missing or not a valid version
- Fix sort-fields and sort-dependencies dropping a field or dependency named __proto__
- Fix commands failing with a TypeError when package.json is valid JSON but not an object, e.g. null, they now fail with a must be a JSON object error

## 3.2.0 - 2026-12-12
### Changed
- Improve various security settings via Suntory 1.14.0

### Fixed
- Fix traverse-dependencies integration test failing when more than one version of lodash is installed

## 3.1.0 - 2026-11-29
### Added
- Add check-sorted command to check that dependencies are sorted without modifying package.json
- Add examples/pkjutil-cli.sh example script
- Add --level option to upgrade-dependencies to limit upgrades to minor or patch versions
- Add --dry-run and --exclude options to upgrade-dependencies to preview upgrades and keep some dependencies as they are
- Add glob pattern support to --file option to run a command against multiple package.json files
- Add --json option to list-* and traverse-dependencies commands
- Add check-licenses command to check installed package licenses against allowed or denied licenses
- Add check-consistency command to check that dependencies have the same version across multiple package.json files
- Add validate command to validate package.json fields and the files it refers to
- Add check-engines command to check that the node engine range is supported by all installed packages
- Add check-duplicates command to check for dependencies declared in more than one dependencies type
- Add check-unused and check-missing commands to check for dependencies that are not imported, and imported packages that are not declared
- Add pin-dependencies and unpin-dependencies commands to switch between installed exact versions and version ranges
- Add set-range-style command to make dependencies use the same range style
- Add sync-lockfile-versions command to sync dependency versions to package-lock.json
- Add sort-fields command to sort package.json top level fields in a standard order
- Add normalise command to remove empty dependencies fields, expand repository shorthand, and remove duplicate keywords
- Add remove-dependency command to remove dependencies from every dependencies type without running npm
- Add set-field and apply-template commands to set a field value and deep merge a template JSON file into package.json
- Add diff command to compare two package.json files, or a package.json file with its version in a git revision
- Add --depth, --why, and --duplicates options to traverse-dependencies to list the installed dependencies tree, the dependency paths to a package, and packages installed in more than one version

### Changed
- Change traverse-dependencies to read the packages installed in the directory of the --file package.json, instead of always the current directory

### Fixed
- Fix sort-dependencies failing with a JSON parse error when a dependency version contains a double quote or a backslash
- Fix check-missing integration test failing on a fresh checkout, its fixture was in a gitignored dist directory
- Fix long command output, e.g. traverse-dependencies, being cut short when piped to a busy reader, by letting the process exit once output is flushed instead of calling process.exit

## 3.0.0 - 2026-11-27
### Changed
- Change module type to ESM
- Replace test framework from buster-node + proxyquire to Mocha + Sinon + @sinonjs/referee
- Replace lint type from jshint to eslint, add Prettier style checking
- Replace coverage from buster-istanbul to c8
- Replace doc type from dox-foundation to jsdoc
- Replace Travis CI with GH Actions (CI, CodeQL, publish, release-major/minor/patch, upgrade-deps)
- Add Suntory as build Makefile
- Add AGENTS.md with Node.js project conventions
- Upgrade bagofcli to 4.x, read global CLI options via commander's `program.opts()` and positional args via `args.args` instead of the old `args.parent`/variadic-arguments convention
- Set min node engine to >= 22.0.0
- Replace bagofrequest with Node.js built-in fetch in upgrade-dependencies, removing the deprecated request module and its vulnerable transitive dependencies (form-data, tough-cookie, qs, and others)
- Require `NODE_USE_ENV_PROXY=1` for upgrade-dependencies to use `http_proxy` / `https_proxy` environment variables
- Verify registry TLS certificates in upgrade-dependencies, use `NODE_EXTRA_CA_CERTS` for registries with self-signed certificates
- Replace prod with a built-in installed-package walker in traverse-dependencies, removing the deprecated read-installed module and its outdated transitive dependencies (async 2.x, glob 7, inflight, and others)
- Stop listing peerDependencies under dependencies in traverse-dependencies output, and show declared dependency values as written in package.json instead of normalised

### Fixed
- Fix set-node-engine ignoring the --file option
- Fix list-* commands crashing when the package.json file cannot be read
- Fix set-node-engine crashing when package.json has no engines field
- Fix commands crashing when the package.json file contains invalid JSON
- Fix rewritten package.json missing its trailing newline
- Fix incorrect help text for upgrade-version, upgrade-dependencies --registry, list-alldependencies, and sort-alldependencies

## 1.0.2 - 2025-08-09
### Changed
- Set min node engine to >= 20.0.0

## 1.0.1 - 2016-08-09
### Added
- Add set-node-engine command

## 1.0.0 - 2016-02-03
### Changed
- Major version upgrade only

## 0.1.3 - 2015-06-22
### Changed
- Modify traverseDependencies to check for the existence of package.json and node_modules

## 0.1.2 - 2014-11-12
### Added
- Add optDependencies to the list of dependency types to upgrade

## 0.1.1 - 2014-11-05
### Added
- Add list-peerdependencies, sort-peerdependencies, list-optdependencies, and sort-optdependencies commands
- Add traverse-dependencies command

### Changed
- Modify upgradeDependencies to also upgrade dependencies in devDependencies and peerDependencies properties

## 0.1.0 - 2014-09-11
### Changed
- Set min node engine to >= v0.10.0

## 0.0.6 - 2013-11-05
### Added
- Add --parsable flag to upgrade-version* commands

## 0.0.5 - 2013-10-27
### Fixed
- Fix error handling on sort-* and upgrade-* commands

## 0.0.4 - 2013-10-26
### Added
- Change test lib to buster-node + referee

### Changed
- Set min node engine to >= v0.8.0

### Fixed
- Fix file arg on list-*, sort-*, and upgrade-* commands

## 0.0.3 - 2013-08-25
### Added
- Add list-dependencies, list-devdependencies, list-alldependencies commands
- Add sort-dependencies, sort-devdependencies, sort-alldependencies commands

## 0.0.2 - 2013-08-20
### Added
- Add range version support to dependencies upgrade

## 0.0.1 - 2013-07-11
### Added
- Initial version
