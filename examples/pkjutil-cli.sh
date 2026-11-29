#!/usr/bin/env bash
set -o nounset

# Each command runs against a copy of package.json in the stage directory,
# so the example file stays untouched.
mkdir -p ../stage/test-examples/apps/web/ ../stage/test-examples/apps/api/
cp package.json ../stage/test-examples/package.json
cp package.json ../stage/test-examples/apps/web/package.json
cp package.json ../stage/test-examples/apps/api/package.json
pkjutil="../bin/pkjutil.js --file ../stage/test-examples/package.json"

run_command() {
  printf "\n\n========================================\n"
  printf "%s: %s\n" "$1" "$2"
  eval "$2"
}

run_command "Show help guide" "${pkjutil} --help"
run_command "List dependencies" "${pkjutil} list-dependencies"
run_command "List dev dependencies" "${pkjutil} list-devdependencies"
run_command "List all dependencies" "${pkjutil} list-alldependencies"
run_command "List all dependencies as JSON" "${pkjutil} list-alldependencies --json"
run_command "Validate package.json" "${pkjutil} validate"
run_command "Check for duplicate dependencies" "${pkjutil} check-duplicates"
run_command "Check that dependencies are sorted, fails before sorting" "${pkjutil} check-sorted"
run_command "Sort all dependencies" "${pkjutil} sort-alldependencies"
run_command "Check that dependencies are sorted, passes after sorting" "${pkjutil} check-sorted"
run_command "Upgrade patch version number" "${pkjutil} upgrade-version"
run_command "Upgrade minor version number" "${pkjutil} upgrade-version-minor"
run_command "Upgrade major version number and display the version only" "${pkjutil} upgrade-version-major --parsable"
run_command "Set node engine version" "${pkjutil} set-node-engine '>= 22.0.0'"
run_command "Preview dependencies upgrade without modifying package.json" "${pkjutil} upgrade-dependencies --dry-run"
run_command "Upgrade dependencies except semver" "${pkjutil} upgrade-dependencies --exclude semver"
run_command "Upgrade dependencies to the latest patch version" "${pkjutil} upgrade-dependencies --level patch"
run_command "Upgrade dependencies without crossing a major version" "${pkjutil} upgrade-dependencies --level minor"
run_command "Upgrade dependencies to latest version" "${pkjutil} upgrade-dependencies"
run_command "Upgrade minor version number of multiple package.json files matching a glob pattern" "../bin/pkjutil.js --file '../stage/test-examples/apps/*/package.json' upgrade-version-minor"
run_command "Check that licenses of pkjutil's own installed packages are not GPL" "cd .. && bin/pkjutil.js check-licenses --deny GPL-3.0,AGPL-3.0; cd examples"
run_command "Check that dependency versions are consistent across multiple package.json files" "../bin/pkjutil.js --file '../stage/test-examples/apps/*/package.json' check-consistency"
run_command "Check that pkjutil's own node engine range is supported by its installed packages" "cd .. && bin/pkjutil.js check-engines; cd examples"
run_command "Check that pkjutil's own dependencies are all imported" "cd .. && bin/pkjutil.js check-unused --dev; cd examples"
run_command "Check that pkjutil's own imported packages are all declared" "cd .. && bin/pkjutil.js check-missing --ignore stage; cd examples"
run_command "Preview pinning pkjutil's own dependencies to their installed versions" "cd .. && bin/pkjutil.js pin-dependencies --dry-run; cd examples"
run_command "Unpin exact versions into tilde ranges" "${pkjutil} unpin-dependencies --range '~'"
run_command "Set the range style of all dependencies to caret" "${pkjutil} set-range-style ^"
run_command "Preview syncing pkjutil's own dependency versions to its package-lock.json" "cd .. && bin/pkjutil.js sync-lockfile-versions --dry-run; cd examples"
run_command "Sort top level fields in standard order" "${pkjutil} sort-fields"
run_command "Normalise package.json" "${pkjutil} normalise"
run_command "Remove the sinon dev dependency" "${pkjutil} remove-dependency sinon"
run_command "Set the test script" "${pkjutil} set-field scripts.test 'mocha --recursive'"
run_command "Apply a template, keeping fields that already exist" "${pkjutil} apply-template template.json --keep-existing"
run_command "Compare the resulting package.json with the example package.json" "${pkjutil} diff package.json ../stage/test-examples/package.json"
run_command "Compare the example package.json with its committed version" "../bin/pkjutil.js diff HEAD:./package.json package.json"
run_command "List pkjutil's own installed direct dependencies" "cd .. && bin/pkjutil.js traverse-dependencies --depth 0; cd examples"
run_command "Find why lodash is installed in pkjutil's own node_modules" "cd .. && bin/pkjutil.js traverse-dependencies --why lodash; cd examples"
run_command "List packages installed in more than one version in pkjutil's own node_modules" "cd .. && bin/pkjutil.js traverse-dependencies --duplicates; cd examples"
run_command "Show the resulting package.json" "cat ../stage/test-examples/package.json"
