import type { Entry } from "code-checks/parts/forms";

export const entries = [
  {
    path: "lint/rules.ts",
    layer: "R",
    summary:
      "The Oxlint plugin code-checks, whose rules report a comment, a return type, the type of a variable that has a value, an intersection type, an environment of its own or pnpm in a process that a test starts, an object shape that a file writes twice, a union of literals in the place of a parameter, a template literal whose type is widened to string, the type number that a file writes, a schema of zod for a bare number, a schema of zod for a bare text, and a day or an hour taken from a moment without the name of its time zone.",
    owns: [
      "lint/rules.test.ts",
      "lint/numbers.test.ts",
      "lint/texts.test.ts",
      "lint/zones.test.ts",
    ],
    waits: [],
    stays: [
      { code: 'property.key.type === "Identifier"', kind: "S-2" },
      { code: 'node.object.type === "Identifier"', kind: "S-2" },
      { code: 'callee.object.type === "Identifier"', kind: "S-2" },
      { code: 'specifier.imported.type === "Identifier"', kind: "S-2" },
      { code: "switch (parent?.type) {", kind: "S-8" },
      { code: 'value.parent?.type === "TSAsExpression"', kind: "S-8" },
      { code: 'parent.type === "TSIndexedAccessType"', kind: "S-2" },
      { code: 'node.type === "Identifier" && node.name === name', kind: "S-2" },
      { code: 'member.type !== "MemberExpression"', kind: "S-2" },
    ],
    from: [],
  },
  {
    path: "parts/check.ts",
    layer: "L",
    summary:
      "Finds the faults of the list of parts against the files of a repository.",
    owns: ["scripts/parts-check.test.ts"],
    waits: [],
    stays: [
      { code: "!existsSync(file)) {\n    return [];", kind: "S-5" },
      { code: "new Array<RunInOrder>())\n    .toReversed()", kind: "S-5" },
    ],
    from: [],
  },
  {
    path: "parts/forms.ts",
    layer: "L",
    summary: "Gives the forms of an entry and of a kind of mutant that stays.",
    owns: ["scripts/parts-check.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "parts/kinds.ts",
    layer: "L",
    summary:
      "Gives the kinds of mutants that stay, each with its number, its name, its sentence and the mutators that make it.",
    owns: [],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "parts/read.ts",
    layer: "L",
    summary:
      "Reads the list of parts: the entry, the owners and the mutants that stay of a path, a kind by its number, and the numbers of the principles.",
    owns: ["scripts/parts-check.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/check-calls.ts",
    layer: "E",
    summary:
      "The check of calls: reads calls.json at the root of the repository it is started in, the routes of Next.js that git does not ignore and the calls.json of the commit where the branch left the base that --base names, or else origin/develop, prints each fault with its server, and ends with 1 when it printed one, or prints how many calls each list has and ends with 0.",
    owns: ["scripts/check-calls.test.ts"],
    waits: [
      {
        on: "the end of each git command that it starts",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/check-the-commit-of-principles.ts",
    layer: "E",
    summary:
      "The check of a commit of principles, which a pre-commit hook runs: reads from git, in the repository it is started in, the branch, the commit where it left origin/develop, and the principles and the decision record as they are staged and as they are at that commit, and refuses a commit of a branch that changes a sentence outside its procedure.",
    owns: ["scripts/check-the-commit-of-principles.test.ts"],
    waits: [
      {
        on: "the end of each git command that it starts",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/check-workflows.ts",
    layer: "E",
    summary:
      "The check of workflows: reads the runners that the command line allows and each file that ends with .yml or .yaml directly under .github/workflows of the folder it is started in, prints the faults of each with its path, and ends with 1 when it printed one and with 2 when no runner was given.",
    owns: ["scripts/check-workflows.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/clippy-messages.ts",
    layer: "L",
    summary:
      "Reads the output of cargo clippy in JSON, and gives the text of each message once, without the one that counts the parameters of the function that the compiler writes for an allocator.",
    owns: ["scripts/clippy-messages.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/comment-lines.ts",
    layer: "L",
    summary:
      "Gives the comment syntax of a file from its path, none to a Terraform file in JSON, and the numbers of the lines where a comment starts in a text of that syntax; the lines of a Rust file, of a Swift file, of a Terraform file and of a Scheme file come from the reading of the text of that language.",
    owns: ["scripts/comment-lines.test.ts"],
    waits: [],
    stays: [{ code: 'line.replaceAll(INLINE_CODE, "")', kind: "S-5" }],
    from: [],
  },
  {
    path: "scripts/commit-of-principles.ts",
    layer: "L",
    summary:
      "Gives the faults of a commit from its branch and from the principles and the decision record, each as it is staged and as it is at the start of the branch.",
    owns: ["scripts/commit-of-principles.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/copies-of-stryker.ts",
    layer: "L",
    summary:
      "Reads ignorePatterns of stryker.config.json as StrykerJS reads them, and names each tracked file that is not a link and that a pattern leaves out of its copies.",
    owns: ["scripts/copies-of-stryker.test.ts"],
    waits: [],
    stays: [
      { code: "z.array(z.string()).default([])", kind: "S-5" },
      {
        code: 'readFileSync(join(root, "stryker.config.json"), "utf8")',
        kind: "S-1",
      },
    ],
    from: [],
  },
  {
    path: "scripts/document-of-principles.ts",
    layer: "L",
    summary:
      "Reads a document of principles into its opening, its headings, its words, its sentences, the rows of its table of checks and the numbers named after it, and gives the pattern of the number of a sentence.",
    owns: ["scripts/document-of-principles.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/end-after-the-first-failure.ts",
    layer: "E",
    summary:
      "The module that the tests of a mutant load, which fails each test that begins after another test of its file failed without running its body, and leaves a file that names a todo test as it is.",
    owns: ["scripts/end-after-the-first-failure.test.ts"],
    waits: [],
    stays: [{ code: 'readFileSync(process.argv[1], "utf8")', kind: "S-1" }],
    from: [],
  },
  {
    path: "scripts/every-test-changes.ts",
    layer: "L",
    summary:
      "Gives the files that a branch changed against the commit that it shares with origin/develop, the lines that those changes add and remove with the path of each file and without the place of a line, and whether each change is in a commit.",
    owns: ["scripts/every-test-changes.test.ts"],
    waits: [
      {
        on: "the end of each git command that it starts",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [
      {
        code: 'lines[index + 1]?.startsWith("Binary files ")',
        kind: "S-8",
      },
    ],
    from: [],
  },
  {
    path: "scripts/every-test-files.ts",
    layer: "L",
    summary:
      "Writes a value as a whole file of JSON, in the place of the one before or only where no file is, and reads it back in its form, saying a file that it cannot read and counting it as none.",
    owns: ["scripts/every-test-files.test.ts"],
    waits: [],
    stays: [{ code: 'readFileSync(file, "utf8")', kind: "S-1" }],
    from: [],
  },
  {
    path: "scripts/every-test-mark.ts",
    layer: "L",
    summary:
      "Makes, reads and removes the mark of a run of every test, which one call alone can make, and tells whether one of the two processes that it names lives.",
    owns: ["scripts/every-test-mark.test.ts"],
    waits: [
      {
        on: "the lock of the folder of the mark, which lockf holds, or flock on Linux",
        bound:
          "none of time; each holder ends its lock after it wrote one file, and the system ends that of a process that is gone",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/every-test-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests of the command of every test a branch that changed files, the record and the mark of a run, programs that stand in for cargo and pnpm and write down what they were given, and the calls of the command.",
    owns: [],
    waits: [
      {
        on: "the end of the command that it starts",
        bound:
          "none in the code; StrykerJS ends a test that waits past timeoutMS of stryker.config.json",
      },
      {
        on: "the condition of a stand-in that waits",
        bound: "400 looks with 0.05 seconds between two, about 20 seconds",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/every-test-record.ts",
    layer: "L",
    summary:
      "Keeps and reads the record of the last run of every test that ended with a status, and tells whether it ended with 0 for a script and whether the branch changed since it started.",
    owns: ["scripts/every-test-record.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/every-test-rule.ts",
    layer: "L",
    summary:
      "Gives the five facts of a branch and of its run to the program every-test/decides through cargo, and gives its answer, or throws when cargo or the program fails or the answer is none of the four.",
    owns: ["scripts/every-test.test.ts"],
    waits: [
      {
        on: "the end of cargo run",
        bound:
          "none of time; cargo ends when the program is built and has answered",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/every-test-texts.ts",
    layer: "L",
    summary:
      "Tells whether a path from the root of a checkout matches one of the patterns of the texts, a folder or a name that starts with a dot as any other, and whether a list of files holds one that matches none.",
    owns: ["scripts/every-test-texts.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/every-test.ts",
    layer: "E",
    summary:
      "The command that decides whether every test of a repository runs now: gives the facts of the branch and of its last run to the program of the rule, and does what it answers, which is to print the changed files, to say that the branch is pushed on the run before or that a run goes on, or to run the script, keep its record and end with its status.",
    owns: [
      "scripts/every-test.test.ts",
      "scripts/every-test-with-cargo.test.ts",
    ],
    waits: [
      {
        on: "the end of the script that it runs",
        bound: "none of time; a signal is passed on to the script",
      },
    ],
    stays: [
      {
        code: 'texts: { type: "string", multiple: true, default: [] }',
        kind: "S-5",
      },
      { code: 'root = ""', kind: "S-8" },
      { code: 'folderOfGit = ""', kind: "S-8" },
    ],
    from: [],
  },
  {
    path: "scripts/faults-of-calls.ts",
    layer: "L",
    summary:
      "Gives the faults of the calls that a repository lists: of its routes, of the lines of each server against its routes and the form of the guide, of the test that comparedBy names, and of each call that stands in the lists before more often than at the base.",
    owns: ["scripts/faults-of-calls.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/file-of-calls.ts",
    layer: "L",
    summary:
      "Reads the text of calls.json into the lists of each server and the faults of its form, a name that stands twice in one object among them, and reads the lists before alone of the file at the base.",
    owns: ["scripts/file-of-calls.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/files-not-ignored.ts",
    layer: "L",
    summary:
      "Gives the files of a folder that git tracks or does not ignore, each once and in the order of the bytes of their paths, and imports no installed package.",
    owns: ["scripts/files-not-ignored.test.ts"],
    waits: [
      {
        on: "the end of git ls-files",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/files-of-each-command.ts",
    layer: "L",
    summary:
      "Parts a list of files, in its order, into those of each command that is started on them, so that the files of one take no more bytes than macOS and Linux give a command.",
    owns: ["scripts/files-of-each-command.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/find-changed-values.ts",
    layer: "E",
    summary:
      "Tells whether the branch of the repository it is started in moves the submodule code-checks to a commit that changes or removes a file of values/: prints each such file with its counts of lines and ends with 1, says that there is none or no move and ends with 0, and ends with 2 when the move could not be read.",
    owns: ["scripts/find-changed-values.test.ts"],
    waits: [
      {
        on: "the end of each git command that it starts",
        bound: "none of time; git answers from the local repositories",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/find-comments.ts",
    layer: "E",
    summary:
      "The comment check: reads each file that git does not ignore under the folder that --root names, or else the folder it is started in, the lockfile of pnpm and the lock file of Terraform left out, prints the path and the line of each comment, and ends with 1 when it printed one and with 2 when git or a file could not be read.",
    owns: ["scripts/find-comments.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/form-of-the-guide.ts",
    layer: "L",
    summary:
      "Gives the faults of the form of one call against the guide of the APIs: of each part of its path, of its action and of the end of its path for its method, where the calls that the server answers tell whether a fixed part is one thing.",
    owns: ["scripts/form-of-the-guide.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/git-variables-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests the variables that a command of git hands to a hook, those that name another repository, settings of git that ignore a file, and programs that write down which of those variables they get before they start the real ones.",
    owns: ["scripts/git-variables-of-a-test.test.ts"],
    waits: [
      {
        on: "the end of git rev-parse and of the shell that finds a program",
        bound: "none of time; each answers from the machine",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/hook-of-a-test.ts",
    layer: "H",
    summary:
      "Starts a command for a test from the pre-commit hook of a commit in the worktree that it is given, and gives the status and the output of that command.",
    owns: ["scripts/hook-of-a-test.test.ts"],
    waits: [
      {
        on: "the end of the commit and of the command that its hook starts",
        bound:
          "none in the code; StrykerJS ends a test that waits past timeoutMS of stryker.config.json",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/kinds-of-numbers.ts",
    layer: "L",
    summary:
      "Makes the kinds of the numbers that code-checks alone uses: a count of processes, cores, a percent, the number of an entry, a column, the id of a node, a count of paths and a depth.",
    owns: ["scripts/kinds-of-numbers.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/ledger-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests of the room ledgers, entries and programs that hold a lock.",
    owns: [],
    waits: [
      {
        on: "the line held that is printed under lockf, or under flock on Linux, once it holds the lock of a ledger",
        bound:
          "none in the code; StrykerJS ends a test that waits past timeoutMS of stryker.config.json",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/lines-of-the-branch.ts",
    layer: "L",
    summary:
      "Runs git in a folder and throws with its words when it fails, and gives the merge base of HEAD and origin/develop, the ranges of the lines that the branch added or changed in a file named without a range, and whether a name holds a range.",
    owns: ["scripts/lines-of-the-branch.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/lint-of-a-test.ts",
    layer: "H",
    summary:
      "Runs Oxlint for a test and gives its output, its listing, or the code and the line of each diagnostic, and throws on a diagnostic that has no line.",
    owns: ["scripts/lint-of-a-test.test.ts"],
    waits: [
      {
        on: "the end of the Oxlint that it starts",
        bound:
          "none in the code; StrykerJS ends a test that waits past timeoutMS of stryker.config.json",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/lint-rust.ts",
    layer: "E",
    summary:
      "The command of the lint of Rust, which asks cargo for the manifest of the package or the workspace, runs Clippy on every target of it with the levels and the settings of rust/, without the level of an index when --allow-index asks for that, prints its messages when it has ended, reads the Rust files, the manifests and the settings files that git lists under the folder of that manifest and in .cargo/ of the folders above it, and prints their faults.",
    owns: ["scripts/lint-rust.test.ts"],
    waits: [
      {
        on: "the end of cargo locate-project",
        bound: "none of time; cargo answers from the manifests on the disk",
      },
      {
        on: "the end of cargo clippy",
        bound: "none of time; cargo ends when the crate is linted",
      },
    ],
    stays: [
      {
        code: 'readFileSync(join(settings, "lints.json"), "utf8")',
        kind: "S-1",
      },
    ],
    from: [],
  },
  {
    path: "scripts/lint-scheme.ts",
    layer: "E",
    summary:
      "The command of the lint of Scheme, which takes the Scheme files that git lists under the folder that --sources names, reads their text, prints the path, the line and the fault of each form that it refuses, and ends with 1 when it printed one and with 2 when it could not run.",
    owns: ["scripts/lint-scheme.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/lint-swift.ts",
    layer: "E",
    summary:
      "The command of the lint of Swift, which takes the Swift files that git lists under the folder that --sources names, checks their types as one module with swiftc in the Swift 6 language mode, with a warning as an error, with strict memory safety and with the paths in a file of arguments when one command does not hold them, lints them with swift format and the settings of swift/, in as many commands as their paths need, reads their text, and prints the faults of the three.",
    owns: ["scripts/lint-swift.test.ts"],
    waits: [
      {
        on: "the end of swiftc",
        bound: "none of time; the compiler ends when the module is checked",
      },
      {
        on: "the end of each swift format that it starts",
        bound: "none of time; the formatter ends when the files are read",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/lint-terraform.ts",
    layer: "E",
    summary:
      "The command of the lint of Terraform, which asks terraform for its version, takes the Terraform files that git lists under the folder that --sources names, checks the form of each with terraform fmt, in as many commands as their paths need, initializes the folder without its backend and with a read-only lock file and validates it, with the working data of Terraform in a temporary folder that it removes, reads the text with the settings of terraform/, refuses a Terraform file in JSON by its name, and prints the faults of the three.",
    owns: ["scripts/lint-terraform.test.ts"],
    waits: [
      {
        on: "the end of terraform version",
        bound: "none of time; terraform answers from the machine",
      },
      {
        on: "the end of each terraform fmt that it starts",
        bound: "none of time; terraform ends when the files are read",
      },
      {
        on: "the end of terraform init",
        bound:
          "none in the code; terraform gives up on a registry that it cannot reach after its own attempts",
      },
      {
        on: "the end of terraform validate",
        bound: "none of time; terraform ends when the folder is validated",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/list-the-room.ts",
    layer: "E",
    summary:
      "The listing of the room: prints the limit, the busy cores and the free memory of the machine, and a line for each command of the ledger that runs or waits, or says that there is none, and ends with the status of a refusal when the settings cannot be read.",
    owns: ["scripts/list-the-room.test.ts"],
    waits: [
      {
        on: "the time between two readings of the cores",
        bound:
          "a second, or the time between two looks of the settings when that is shorter",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/model-mutants.ts",
    layer: "L",
    summary:
      "Reads the parsed model and the source map that Quint gives, and gives the places of the model that a mutant changes, the text of each mutant, and the modules of the model that hold tests.",
    owns: ["scripts/model-mutants.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/moves-of-a-place.ts",
    layer: "L",
    summary:
      "Gives the place after the last item of a list, after a passed text or list and after one item, and the text between two places.",
    owns: ["scripts/moves-of-a-place.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutants-alone.ts",
    layer: "L",
    summary:
      "Gives the places and the ranges of the mutants of a run that ran out of time, and gives each of them the status of the same mutant in the run that ran them alone.",
    owns: ["scripts/mutants-alone.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutate-arguments.ts",
    layer: "L",
    summary:
      "Reads the names of --mutate and --survivors from the arguments of the check, puts the names of a run in their place, and writes the command of the tests of a run, which loads the module that ends a file at its first failure.",
    owns: ["scripts/mutate-arguments.test.ts"],
    waits: [],
    stays: [{ code: 'token.kind === "option"', kind: "S-2" }],
    from: [],
  },
  {
    path: "scripts/mutate-model.ts",
    layer: "E",
    summary:
      "The command mutate:models, which reads a Quint model, runs its tests on each mutant of a junct, and prints the mutants that survived and the counts of the mutants.",
    owns: ["scripts/mutate-model.test.ts"],
    waits: [
      {
        on: "the end of each Quint that it starts",
        bound: "none of time; quint ends when the model is read or tested",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutate.ts",
    layer: "E",
    summary:
      "The command mutate, which plans the parts to run from the list of parts and their records, runs StrykerJS once for each set of owners on the parts that it owns, runs the mutants that ran out of time again one at a time, reads each report into four counts, keeps a record of each part that did not run on given ranges alone, and joins the reports of the runs.",
    owns: [
      "scripts/mutate.test.ts",
      "scripts/mutate-records.test.ts",
      "scripts/mutate-reading.test.ts",
    ],
    waits: [
      {
        on: "the end of StrykerJS",
        bound: "none of time; a signal to the check is passed on to StrykerJS",
      },
    ],
    stays: [
      { code: "entry === undefined ? [] : [{ file, entry }]", kind: "S-3" },
      { code: "record?.commit", kind: "S-8" },
      {
        code: "broken !== undefined) {\n    throw new Error(`the plan breaks ${broken}; StrykerJS was not started`);\n  }",
        kind: "S-8",
      },
      {
        code: 'readFileSync(join(root, "stryker.config.json"), "utf8")',
        kind: "S-1",
      },
      { code: 'source: ""', kind: "S-5" },
    ],
    from: [],
  },
  {
    path: "scripts/mutation-check-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests of the mutation check a repository with a list of parts, a report and a stand-in StrykerJS that records each run and can write a report and other files for it, and runs the check in it.",
    owns: [],
    waits: [
      {
        on: "the end of the check that it starts",
        bound:
          "none in the code; StrykerJS ends a test that waits past timeoutMS of stryker.config.json",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutation-facts.ts",
    layer: "L",
    summary:
      "Gives the facts of a part and of a mutant that the decisions of the mutation check read, and the forms of a plan and of a reading.",
    owns: ["scripts/mutation-plan.test.ts", "scripts/mutation-reading.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutation-outcomes.ts",
    layer: "L",
    summary:
      "Matches each mutant of a report to the mutant that stays at its place, and writes the four counts of a run and the mutants that need a check, each with the lines that it changes, or an act.",
    owns: ["scripts/mutate-reading.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutation-plan.ts",
    layer: "L",
    summary:
      "Decides from the facts of a part whether the mutation check runs it, on its whole file or on the lines of the branch, and with which tests.",
    owns: ["scripts/mutation-plan.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutation-principles-second.ts",
    layer: "L",
    summary:
      "Tells, written from the sentences of the principles apart from the first predicates, whether a plan keeps M-1 and M-4 and whether a reading keeps M-2 and M-3.",
    owns: ["scripts/mutation-principles-second.test.ts"],
    waits: [],
    stays: [{ code: "readings.every(", kind: "S-7" }],
    from: [],
  },
  {
    path: "scripts/mutation-principles.ts",
    layer: "L",
    summary:
      "Tells whether a plan keeps the principles M-1 and M-4 and whether a reading keeps M-2 and M-3.",
    owns: [
      "scripts/mutation-principles.test.ts",
      "scripts/mutation-principles-second.test.ts",
    ],
    waits: [],
    stays: [{ code: "reads.every(", kind: "S-7" }],
    from: [],
  },
  {
    path: "scripts/mutation-reading.ts",
    layer: "L",
    summary:
      "Reads the mutants of a part into the counts killed, needs a check, stays as a known kind and needs an act, and finds the mutants that stay that matched no survivor.",
    owns: ["scripts/mutation-reading.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutation-records.ts",
    layer: "L",
    summary:
      "Reads and keeps the record of the last run of a part, which counts only while the entry gives the mutants that stay of that run, and gives the facts of a part from its entry, its record and the files that it watches.",
    owns: ["scripts/mutate-records.test.ts"],
    waits: [
      {
        on: "the end of git rev-parse HEAD",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [
      { code: 'readFileSync(file, "utf8")', kind: "S-1" },
      { code: "return undefined;", kind: "S-6" },
    ],
    from: [],
  },
  {
    path: "scripts/mutation-stops.ts",
    layer: "L",
    summary:
      "Names the principle that a plan or a reading of the mutation check breaks.",
    owns: ["scripts/mutation-stops.test.ts", "scripts/mutate-reading.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/mutation-survivors.ts",
    layer: "L",
    summary:
      "Reads the report of StrykerJS, gives the places of its mutants that survived, had no test or ran out of time, puts the files of a run back into its report, and joins the reports of several runs into one.",
    owns: ["scripts/mutation-survivors.test.ts"],
    waits: [],
    stays: [
      {
        code: 'reportOfStryker.parse(\n      JSON.parse(readFileSync(join(root, PATH_OF_THE_REPORT), "utf8"))',
        kind: "S-1",
      },
      {
        code: 'reportOfARun.parse(\n    JSON.parse(readFileSync(join(root, PATH_OF_THE_REPORT), "utf8"))',
        kind: "S-1",
      },
    ],
    from: [],
  },
  {
    path: "scripts/parts-of-the-check.ts",
    layer: "L",
    summary:
      "Writes the parts that the mutation check runs as a heading with their count and a line for each path, and reads them back from the lines of an output.",
    owns: ["scripts/parts-of-the-check.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/placer-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests of the scripts of the room a ledger whose settings name a placer, programs that stand for one, the answers that it prints and the files that it writes.",
    owns: [],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/process-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests the next line that a process wrote, its status at its end and whether it wrote a file before it, and the lines of the stand-ins in the files of tests that wait in a way of their own.",
    owns: ["scripts/process-of-a-test.test.ts"],
    waits: [
      {
        on: "the next line of the output of a process",
        bound: "the end of that output, after which it throws",
      },
      {
        on: "the end of a process",
        bound: "none of time; the test that started the process ends it",
      },
      { on: "a file that a process writes", bound: "the end of that process" },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/released-tool.ts",
    layer: "L",
    summary:
      "Reads the versions and the checksums of the released tools that released-tools.json of a repository names, gives the path of the program of one in the cache folder of the user, where it puts it once with curl and tar after the archive of the system fitted its checksum, and writes the entry of a tool from the checksums of a release.",
    owns: [
      "scripts/released-tool.test.ts",
      "scripts/run-a-released-tool.test.ts",
      "scripts/write-a-released-tool.test.ts",
    ],
    waits: [
      {
        on: "the end of each curl that it starts",
        bound: "300 seconds, after which curl gives up on the download",
      },
      {
        on: "the end of tar",
        bound: "none of time; tar ends when the archive is unpacked",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/released-tools-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests of the released tools a release in a folder, a repository that names it, a computer whose cache is its own and whose curl and tar write down each start, the variables that make a script take its computer for another one, and their runs.",
    owns: [],
    waits: [
      {
        on: "the end of each run and of each tar that it starts",
        bound: "none of time; the release is on the machine",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/repository-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests a git repository, a branch of one or a linked worktree with the files that they ask for, runs their git commands in it as code-checks without hooks, signing or the variables of a command of git, leaves a file of it in an open merge, gives empty files whose paths take more than two million bytes, and gives a copy of code-checks whose programs of node_modules/.bin stand in for the real ones.",
    owns: ["scripts/repository-of-a-test.test.ts"],
    waits: [
      {
        on: "the end of each git command that it starts",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-entries.ts",
    layer: "L",
    summary:
      "Reads, writes and removes the entries of a ledger, and gives the names of the files of a folder.",
    owns: ["scripts/room-entries.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-ledger.ts",
    layer: "L",
    summary:
      "Adds the entry of a command that asks for room to a ledger, looks whether it has room, writes its start when it has, and removes the entry of a command that leaves and those of processes that are gone.",
    owns: ["scripts/room-ledger.test.ts"],
    waits: [
      {
        on: "the lock of the ledger, which lockf holds, or flock on Linux",
        bound: "none of time; a stop of the waits ends the wait at once",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-lines.ts",
    layer: "L",
    summary:
      "Adds the line of a command that ended to the file of its day in a ledger, and removes the files of more than 31 days before.",
    owns: ["scripts/room-lines.test.ts", "scripts/lines-of-the-room.test.ts"],
    waits: [],
    stays: [{ code: "catch {\n    return;\n  }", kind: "S-6" }],
    from: [],
  },
  {
    path: "scripts/room-lock.ts",
    layer: "L",
    summary:
      "Does a piece of work while it holds the lock of a ledger, which it takes with lockf, or with flock on Linux, and stops the waits for that lock.",
    owns: ["scripts/room-lock.test.ts"],
    waits: [
      {
        on: "the lock of the ledger, which lockf holds, or flock on Linux",
        bound: "none of time; a stop of the waits ends the wait at once",
      },
      {
        on: "the end of the program that holds the lock, after its input was ended",
        bound: "none of time; the program ends when its input ends",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-placer.ts",
    layer: "L",
    summary:
      "Asks the placer that the settings of a ledger name where a command runs, and gives its answer, why it gave none, or that the ask was ended before.",
    owns: [
      "scripts/room-placer.test.ts",
      "scripts/asking-the-placer.test.ts",
      "scripts/ending-the-ask.test.ts",
    ],
    waits: [
      {
        on: "the end of the placer and of its output",
        bound:
          "the time that is given, or a signal, after which the end of the output is not waited for",
      },
      {
        on: "the end of a placer that the time or a signal ended",
        bound:
          "none of time; the placer gives back what it holds before it ends, and a further signal is sent on to it",
      },
    ],
    stays: [{ code: "left > MILLISECONDS_THAT_A_TIMER_HOLDS", kind: "S-4" }],
    from: [],
  },
  {
    path: "scripts/room-processes.ts",
    layer: "L",
    summary:
      "Asks ps for the start of each process that runs, gives the start of this process, and tells whether the process of an entry still runs.",
    owns: ["scripts/room-processes.test.ts"],
    waits: [
      {
        on: "the end of ps",
        bound: "none of time; ps answers from the machine",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-readings.ts",
    layer: "L",
    summary:
      "Gives the busy cores between two readings of the times of the cores, the free memory of the machine in percent, and the seconds of a first measure.",
    owns: ["scripts/room-readings.test.ts"],
    waits: [
      {
        on: "the end of sysctl",
        bound: "none of time; sysctl answers from the machine",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-script-of-a-test.ts",
    layer: "H",
    summary:
      "Gives the tests of the scripts of the room their ledgers, their environment and their runs, and waits until a run prints, waits for room or waits for the lock.",
    owns: [],
    waits: [
      {
        on: "what a test asks of a run to come to hold",
        bound: "20 seconds, after which it throws",
      },
      {
        on: "the end of a run of the script of the room",
        bound: "15 seconds, after which SIGKILL ends it",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/room-settings.ts",
    layer: "L",
    summary:
      "Reads the variables of the environment and the settings of a ledger that the scripts of the room follow, and refuses what is not of their form.",
    owns: ["scripts/room-settings.test.ts"],
    waits: [],
    stays: [
      { code: "word === undefined", kind: "S-2" },
      { code: 'readFileSync(file, "utf8")', kind: "S-1" },
    ],
    from: [],
  },
  {
    path: "scripts/room-standing.ts",
    layer: "L",
    summary:
      "Says from the readings of the machine and the entries of the ledger whether a command has room, and writes the lines that tell what a command waits for and that it gave up.",
    owns: ["scripts/room-standing.test.ts"],
    waits: [],
    stays: [{ code: "machine.freeMemory === undefined", kind: "S-2" }],
    from: [],
  },
  {
    path: "scripts/routes-of-servers.ts",
    layer: "L",
    summary:
      "Gives the server, the path and whether it takes every path of a file of a route of Next.js, the methods that the text of the file exports, and the calls of a route without HEAD and OPTIONS.",
    owns: ["scripts/routes-of-servers.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/run-a-released-tool.ts",
    layer: "E",
    summary:
      "The command that runs a released tool: takes the program of the tool that its first word names, starts it with the words after it, and ends with its status, with 1 when the program cannot be taken or started or a signal ended it, and with 2 when no tool of released-tools.json is named.",
    owns: ["scripts/run-a-released-tool.test.ts"],
    waits: [
      {
        on: "the end of the program that it starts",
        bound: "none of time; the program ends by itself",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/rust-settings.ts",
    layer: "L",
    summary:
      "Reads the levels of the lint of Rust into the arguments of Clippy, and gives the lint settings that a file of a crate holds of its own: a table of lints of a manifest, a settings file of Clippy or rustfmt, and flags of the compiler in the settings of cargo.",
    owns: ["scripts/rust-settings.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/rust-text.ts",
    layer: "L",
    summary:
      "Reads the text of a Rust file into tokens, and gives the lines where a comment starts and the lines of the forms that the lint of Rust refuses by the text: a lifetime with a name, async, macro_rules!, an attribute that lowers a level, an assertion outside test code, a value dropped into an underscore and a closure with more than three parameters.",
    owns: ["scripts/rust-text.test.ts"],
    waits: [],
    stays: [{ code: "endOfTheLevelFrom(code, from, [])", kind: "S-5" }],
    from: [],
  },
  {
    path: "scripts/schemas-of-numbers.ts",
    layer: "L",
    summary:
      "Gives the schemas that read the numbers of the settings, the entries and the reports of code-checks, each into its kind.",
    owns: ["scripts/schemas-of-numbers.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/scheme-text.ts",
    layer: "L",
    summary:
      "Reads the text of a Scheme file into tokens and forms, and gives the lines where a comment starts and the lines of the faults that the lint of Scheme refuses: a function with more than three parameters in code, or else the one place where a text cannot be read to the end.",
    owns: ["scripts/scheme-text.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/swift-text.ts",
    layer: "L",
    summary:
      "Reads the text of a Swift file into tokens, the code inside the interpolation of a string literal among them, and gives the lines where a comment starts and the lines of the forms that the lint of Swift refuses by the text: a dropped failure or value, a call that ends the program, a mark that turns a check off, a failure without its kinds, a value without its type, a class that is not final, code that runs beside its caller, code that its place of use does not show, more than three parameters and the import of a test framework.",
    owns: ["scripts/swift-text.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/terraform-reading.ts",
    layer: "L",
    summary:
      "Reads the text of a Terraform file into tokens, the code inside the interpolation and the directive of a string or a heredoc among them, and gives the lines where a comment starts, the blocks of the file with their type, their labels and their arguments, the entries of an object, the text of a string without an interpolation and whether a value is one word.",
    owns: ["scripts/terraform-reading.test.ts"],
    waits: [],
    stays: [{ code: 'kind: "heredoc", start, end', kind: "S-5" }],
    from: [],
  },
  {
    path: "scripts/terraform-resources.ts",
    layer: "L",
    summary:
      "Reads the settings of the lint of Terraform: the arguments that keep a secret in the state with their write-only argument, the resources whose secret the state keeps and the resources that hold data.",
    owns: ["scripts/terraform-resources.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/terraform-text.ts",
    layer: "L",
    summary:
      "Gives the lines of the forms that the lint of Terraform refuses by the text of the files of a folder: a hidden difference, code that the place of use does not show, count in a resource, a root module without one version of Terraform, a version without an upper bound, a provider without a version, a pre-release not pinned, a block of a provider that its module does not name, a secret that the state keeps, a resource that holds data without prevent_destroy, prevent_destroy turned off and a removed block that destroys.",
    owns: ["scripts/terraform-text.test.ts"],
    waits: [],
    stays: [
      { code: 'block.labels[0] ?? ""', kind: "S-5" },
      { code: 'literalOf(constraint.value) ?? ""', kind: "S-5" },
    ],
    from: [],
  },
  {
    path: "scripts/tests-of-files.ts",
    layer: "L",
    summary:
      "Gives the files that a test reaches, through an import of scripts/, parts/ or values/ by the name of the package among them, and the files that it starts, tells a test file and one that stands under lint/ or scripts/, and gives those test files and the files that patterns match.",
    owns: ["scripts/tests-of-files.test.ts"],
    waits: [],
    stays: [
      {
        code: 'readFileSync(join(root, "package.json"), "utf8")',
        kind: "S-1",
      },
      { code: 'folder ?? ""', kind: "S-8" },
      { code: 'address ?? ""', kind: "S-8" },
      { code: 'parts ?? ""', kind: "S-8" },
      { code: '([, part]) => part ?? ""', kind: "S-8" },
      { code: 'path ?? ""', kind: "S-8" },
    ],
    from: [],
  },
  {
    path: "scripts/tracked-files.ts",
    layer: "L",
    summary:
      "Gives the files that git tracks, each with whether it is a link, and the tracked test files outside lint/ and scripts/.",
    owns: ["scripts/tracked-files.test.ts"],
    waits: [
      {
        on: "the end of git ls-files",
        bound: "none of time; git answers from the local repository",
      },
    ],
    stays: [],
    from: [],
  },
  {
    path: "scripts/variables-of-git.ts",
    layer: "L",
    summary:
      "Gives the environment without the variables with which a command of git names its repository or changes how it reads, for git and for each program that a check starts.",
    owns: ["scripts/variables-of-git.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/when-the-machine-has-room.ts",
    layer: "E",
    summary:
      "Starts a command once the machine has room for the processes that it asks for, or the command that the placer of the settings gives in its place.",
    owns: [
      "scripts/when-the-machine-has-room.test.ts",
      "scripts/waiting-for-room.test.ts",
      "scripts/lines-of-the-room.test.ts",
      "scripts/asking-the-placer.test.ts",
      "scripts/ending-the-ask.test.ts",
    ],
    waits: [
      {
        on: "the answer of the placer that the settings name",
        bound:
          "the minutes of MACHINE_ROOM_WAIT_MINUTES or a signal, after which it waits for the end of the placer",
      },
      {
        on: "room on the machine for the processes that it asks for",
        bound:
          "the minutes of MACHINE_ROOM_WAIT_MINUTES, 60 when it is not set, after which it ends with the status 75",
      },
      {
        on: "the lock of the ledger, which lockf holds, or flock on Linux",
        bound: "none of time; a signal ends the wait at once",
      },
      {
        on: "the end of the command that it starts",
        bound: "none of time; a signal is passed on to the command",
      },
    ],
    stays: [{ code: "left <= 0", kind: "S-4" }],
    from: [],
  },
  {
    path: "scripts/workflow-faults.ts",
    layer: "L",
    summary:
      "Gives the faults of the text of one workflow of GitHub Actions: a job whose runner is not one label or not one of the runners that are allowed, a step that saves a cache in a workflow that no push starts, and a text that is not a workflow.",
    owns: ["scripts/workflow-faults.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "scripts/write-a-released-tool.ts",
    layer: "E",
    summary:
      "The command that writes the entry of a released tool: reads the tool, the repository and the version from its words, has the entry written into released-tools.json of the folder it is started in, and ends with 1 when the release does not give it and with 2 when the words name no release.",
    owns: ["scripts/write-a-released-tool.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/day.ts",
    layer: "L",
    summary:
      "Gives the kind of a day of the calendar, written as year, month and day, the day a number of days after another, and the number of days from one day to another.",
    owns: ["scripts/values-day.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/git.ts",
    layer: "L",
    summary:
      "Gives the kind of a commit, the full name that git gives it, and the kind of a branch, a name that git takes for one.",
    owns: ["scripts/values-git.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/hours.ts",
    layer: "L",
    summary:
      "Gives the hours of a day and the minutes of an hour as lists of whole numbers with their types, and finds a number in such a list.",
    owns: ["scripts/values-hours.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/http.ts",
    layer: "L",
    summary:
      "Gives the kind of the status of an HTTP answer, a whole number from 100 to 599.",
    owns: ["scripts/values-http.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/kind.ts",
    layer: "L",
    summary:
      "Makes a kind of number from its names and its set, which makes a number of the kind, tells one, sums them and throws for a number outside the set, and gives the bare number of a kind and the quotient of two numbers in a kind.",
    owns: ["scripts/values-kind.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/places.ts",
    layer: "L",
    summary:
      "Gives the kind of a place in a list, the kind of a number of days and the kind of a line of a file, reads the item of a list at a place, and gives the items of a list with their places.",
    owns: ["scripts/values-places.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/processes.ts",
    layer: "L",
    summary:
      "Gives the kind of the number of a process, a whole number from 1, and the kind of the status that a process ends with, a whole number from 0 to 255.",
    owns: ["scripts/values-processes.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/sets.ts",
    layer: "L",
    summary:
      "Gives the six sets that a kind of number is made of: any number, the finite numbers, the whole numbers, the numbers from 0, the whole numbers from 0 and the numbers from 0 to 1.",
    owns: ["scripts/values-sets.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/sizes.ts",
    layer: "L",
    summary:
      "Gives the kinds of a size in bytes, in megabytes and gigabytes of 1000, and in mebibytes and gibibytes of 1024, and gives a size in each of the four in bytes.",
    owns: ["scripts/values-sizes.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/text.ts",
    layer: "L",
    summary:
      "Makes a kind of text from its names and its set of texts, which tells a text of the kind and makes one, throwing for a text outside the set without naming the text, and gives the set of every text, the set of every text but the empty one and the set of the texts in which a pattern is found.",
    owns: ["scripts/values-text.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/time.ts",
    layer: "L",
    summary:
      "Gives the kinds of a length of time in milliseconds, in seconds and in minutes, and gives a length in seconds or in minutes in milliseconds.",
    owns: ["scripts/values-time.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
  {
    path: "values/zones.ts",
    layer: "L",
    summary:
      "Gives the kind of the name of a time zone and the zone of this computer, and gives the day and the hour of a moment in a zone and the moment at which a day begins in one.",
    owns: ["scripts/values-zones.test.ts"],
    waits: [],
    stays: [],
    from: [],
  },
] satisfies Entry[];
