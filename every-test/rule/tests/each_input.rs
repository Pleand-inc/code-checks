#![cfg(test)]

use rule::{is_due, rests, stands, starts};

#[test]
fn every_test_is_due_only_for_a_finished_branch_that_changed_code() {
    assert!(is_due(true, true));
    assert!(!is_due(false, true));
    assert!(!is_due(true, false));
    assert!(!is_due(false, false));
}

#[test]
fn the_run_before_stands_only_when_it_ended_with_zero_before_any_change() {
    assert!(stands(true, false));
    assert!(!stands(true, true));
    assert!(!stands(false, false));
    assert!(!stands(false, true));
}

#[test]
fn a_run_starts_only_when_every_test_is_due_and_no_run_stands_or_goes_on() {
    assert!(starts(true, false, false));
    assert!(!starts(true, false, true));
    assert!(!starts(true, true, false));
    assert!(!starts(true, true, true));
    assert!(!starts(false, false, false));
    assert!(!starts(false, false, true));
    assert!(!starts(false, true, false));
    assert!(!starts(false, true, true));
}

#[test]
fn the_branch_rests_on_the_run_before_only_when_every_test_is_due_and_it_stands() {
    assert!(rests(true, true));
    assert!(!rests(true, false));
    assert!(!rests(false, true));
    assert!(!rests(false, false));
}
