import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import {
  argumentsOfTheLevels,
  settingsOfItsOwnIn,
} from "code-checks/scripts/rust-settings";

const settings = join(import.meta.dirname, "..", "rust");

function text(...lines: string[]) {
  return lines.join("\n");
}

test("the levels: each level becomes its flag before its lint, in the order of the list", () => {
  assert.deepEqual(
    argumentsOfTheLevels(
      JSON.stringify([
        { lint: "warnings", level: "deny" },
        { lint: "clippy::missing_errors_doc", level: "allow" },
        { lint: "clippy::too_many_arguments", level: "force-warn" },
        { lint: "unsafe_code", level: "forbid" },
      ]),
    ),
    [
      "-D",
      "warnings",
      "-A",
      "clippy::missing_errors_doc",
      "--force-warn",
      "clippy::too_many_arguments",
      "-F",
      "unsafe_code",
    ],
  );
});

test("the levels: a lint that is left out gets no flag, and the others keep theirs", () => {
  assert.deepEqual(
    argumentsOfTheLevels(
      JSON.stringify([
        { lint: "unsafe_code", level: "forbid" },
        { lint: "clippy::indexing_slicing", level: "forbid" },
        { lint: "clippy::string_slice", level: "forbid" },
      ]),
      "clippy::indexing_slicing",
    ),
    ["-F", "unsafe_code", "-F", "clippy::string_slice"],
  );
});

test("the levels: a level outside the four, a lint without a name and a key outside the two are refused", () => {
  for (const row of [
    { lint: "warnings", level: "warn" },
    { lint: "", level: "deny" },
    { lint: "warnings", level: "deny", reason: "none" },
  ]) {
    assert.throws(() => argumentsOfTheLevels(JSON.stringify([row])));
  }
});

test("the levels of code-checks: warnings and the group pedantic denied, its two lints of documentation allowed after it, the count of parameters a warning that nothing lowers, and every other lint forbidden", () => {
  const flags = argumentsOfTheLevels(
    readFileSync(join(settings, "lints.json"), "utf8"),
  );
  assert.deepEqual(flags.slice(0, 10), [
    "-D",
    "warnings",
    "-D",
    "clippy::pedantic",
    "-A",
    "clippy::missing_errors_doc",
    "-A",
    "clippy::missing_panics_doc",
    "--force-warn",
    "clippy::too_many_arguments",
  ]);
  assert.deepEqual(
    flags.slice(10).filter((_word, index) => index % 2 === 0),
    Array.from({ length: (flags.length - 10) / 2 }, () => "-F"),
  );
});

test("a manifest: each line of a table of lints, at the top or under workspace, and of a key of lints without a heading", () => {
  assert.deepEqual(
    settingsOfItsOwnIn(
      "member/Cargo.toml",
      text(
        "[package]",
        'name = "member"',
        "[lints]",
        "workspace = true",
        "[dependencies]",
        "[lints.clippy]",
        "[workspace.lints.clippy]",
        "[workspace]",
        'lints.rust.unsafe_code = "allow"',
      ),
    ),
    [3, 4, 6, 7, 9].map(
      (line) => `member/Cargo.toml:${line}: a table of lints of its own`,
    ),
  );
});

test("a manifest: a key or a heading of lints with spaces or quotes, after spaces, before a comment, and a key of lints of a table written on one line", () => {
  assert.deepEqual(
    settingsOfItsOwnIn(
      "Cargo.toml",
      text(
        '"lints".clippy.unwrap_used = "allow"',
        "  'lints' . rust . unsafe_code = \"allow\"",
        'workspace = { members = ["one"], lints = { rust = { unsafe_code = "allow" } } }',
        'workspace = { lints.rust.unsafe_code = "allow" }',
        "  [ lints . clippy ]  # the levels",
        "[[bin]]",
        'name = "tool"',
        "[workspace]",
        'members = ["lints"]',
        'package = { name = "lints", version = "1" }',
      ),
    ),
    [1, 2, 3, 4, 5].map(
      (line) => `Cargo.toml:${line}: a table of lints of its own`,
    ),
  );
});

test("a manifest: a key of lints before the first heading", () => {
  assert.deepEqual(
    settingsOfItsOwnIn(
      "Cargo.toml",
      text('lints.clippy.unwrap_used = "allow"', "[package]"),
    ),
    ["Cargo.toml:1: a table of lints of its own"],
  );
});

test("a manifest: a name, a dependency, a table and a key of a table written on one line that only hold the word are not reported, and no file of another name is read as a manifest", () => {
  assert.deepEqual(
    [
      settingsOfItsOwnIn(
        "Cargo.toml",
        text(
          "[package]",
          'name = "lints"',
          "[dependencies]",
          'lints = "1"',
          "[lints-of-mine]",
          "[features]",
          "mylints = []",
          "[[bin]]",
          'name = "lints"',
          "[workspace]",
          'metadata = { lints = "none" }',
        ),
      ),
      settingsOfItsOwnIn("notes.toml", "[lints]"),
    ],
    [[], []],
  );
});

test("a settings file: each of the four names, in a folder or at the top, and not a name that ends like one", () => {
  assert.deepEqual(
    [
      "clippy.toml",
      ".clippy.toml",
      "rustfmt.toml",
      "member/.rustfmt.toml",
      "my-clippy.toml",
    ].flatMap((file) => settingsOfItsOwnIn(file, "")),
    ["clippy.toml", ".clippy.toml", "rustfmt.toml", "member/.rustfmt.toml"].map(
      (file) => `${file}: a settings file of its own`,
    ),
  );
});

test("the settings of cargo: each line that holds flags of the compiler, in small or capital letters, in a file of .cargo/ at the top or in a folder", () => {
  const config = text(
    "[build]",
    'rustflags = ["-A", "clippy::unwrap_used"]',
    "[env]",
    'RUSTFLAGS = "-A clippy::unwrap_used"',
    "[alias]",
    'lint = "clippy"',
  );
  assert.deepEqual(
    [
      settingsOfItsOwnIn(".cargo/config.toml", config),
      settingsOfItsOwnIn("member/.cargo/config", "build.rustflags = []"),
      settingsOfItsOwnIn("cargo/config.toml", config),
      settingsOfItsOwnIn("my.cargo/config.toml", config),
    ],
    [
      [2, 4].map(
        (line) =>
          `.cargo/config.toml:${line}: flags of the compiler of its own`,
      ),
      ["member/.cargo/config:1: flags of the compiler of its own"],
      [],
      [],
    ],
  );
});
