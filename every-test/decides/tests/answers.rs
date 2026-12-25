#![cfg(test)]

use std::io::Write;
use std::process::{Command, Output, Stdio};

const EACH: [bool; 2] = [false, true];

fn said_of(input: &str) -> Output {
    let mut program = Command::new(env!("CARGO_BIN_EXE_decides"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    program
        .stdin
        .take()
        .unwrap()
        .write_all(input.as_bytes())
        .unwrap();
    program.wait_with_output().unwrap()
}

fn input_of(facts: [bool; 5]) -> String {
    let [
        finished,
        changed_code,
        ended_with_zero,
        changed_since,
        goes_on,
    ] = facts;
    format!(
        "{{\"branch\":{{\"finished\":{finished},\"changedCode\":{changed_code}}},\
         \"run\":{{\"endedWithZero\":{ended_with_zero},\"changedSince\":{changed_since},\
         \"goesOn\":{goes_on}}}}}"
    )
}

fn every_input() -> Vec<[bool; 5]> {
    let mut inputs = Vec::new();
    for finished in EACH {
        for changed_code in EACH {
            for ended_with_zero in EACH {
                for changed_since in EACH {
                    for goes_on in EACH {
                        inputs.push([
                            finished,
                            changed_code,
                            ended_with_zero,
                            changed_since,
                            goes_on,
                        ]);
                    }
                }
            }
        }
    }
    inputs
}

fn word_for(facts: [bool; 5]) -> &'static str {
    match facts {
        [false, _, _, _, _] | [_, false, _, _, _] => "changed-files",
        [true, true, true, false, _] => "rests",
        [true, true, _, _, true] => "waits",
        [true, true, _, _, false] => "starts",
    }
}

fn count_of(word: &str) -> usize {
    every_input()
        .into_iter()
        .filter(|facts| word_for(*facts) == word)
        .count()
}

#[test]
fn each_of_the_32_inputs_gets_its_word_and_the_status_0() {
    for facts in every_input() {
        let said = said_of(&input_of(facts));
        assert!(said.status.success(), "{facts:?}");
        assert_eq!(
            String::from_utf8(said.stdout).unwrap(),
            format!("{}\n", word_for(facts)),
            "{facts:?}"
        );
    }
}

#[test]
fn the_words_are_spread_over_the_inputs_as_24_and_2_and_3_and_3() {
    assert_eq!(every_input().len(), 32);
    assert_eq!(count_of("changed-files"), 24);
    assert_eq!(count_of("rests"), 2);
    assert_eq!(count_of("waits"), 3);
    assert_eq!(count_of("starts"), 3);
}

fn is_refused(input: &str) -> bool {
    let said = said_of(input);
    !said.status.success() && said.stdout.is_empty() && !said.stderr.is_empty()
}

#[test]
fn an_input_that_lacks_a_fact_is_refused() {
    assert!(is_refused(
        "{\"branch\":{\"finished\":true},\
         \"run\":{\"endedWithZero\":true,\"changedSince\":false,\"goesOn\":false}}"
    ));
}

#[test]
fn an_input_with_a_word_in_place_of_a_boolean_is_refused() {
    assert!(is_refused(
        "{\"branch\":{\"finished\":\"yes\",\"changedCode\":true},\
         \"run\":{\"endedWithZero\":true,\"changedSince\":false,\"goesOn\":false}}"
    ));
}

#[test]
fn an_input_with_a_sixth_value_is_refused() {
    assert!(is_refused(
        "{\"branch\":{\"finished\":true,\"changedCode\":true},\
         \"run\":{\"endedWithZero\":true,\"changedSince\":false,\"goesOn\":false,\
         \"other\":true}}"
    ));
}

#[test]
fn an_input_that_goes_on_after_the_facts_is_refused() {
    assert!(is_refused(&format!(
        "{} true",
        input_of([true, true, true, false, false])
    )));
}
