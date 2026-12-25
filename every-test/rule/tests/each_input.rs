#![cfg(test)]

use rule::{is_due, rests, stands, starts};

#[test]
fn every_test_is_due_for_a_finished_branch_that_changed_code() {
    assert!(is_due(true, true));
}

#[test]
fn every_test_is_not_due_while_the_work_goes_on_or_for_a_branch_that_changed_no_code() {
    assert!(!is_due(false, true));
    assert!(!is_due(true, false));
    assert!(!is_due(false, false));
}

#[test]
fn the_run_before_stands_when_it_ended_with_zero_and_nothing_changed_since() {
    assert!(stands(true, false));
}

#[test]
fn the_run_before_does_not_stand_after_another_status_or_after_a_change() {
    assert!(!stands(true, true));
    assert!(!stands(false, false));
    assert!(!stands(false, true));
}

#[test]
fn a_run_starts_when_every_test_is_due_and_no_run_stands_or_goes_on() {
    assert!(starts(true, false, false));
}

#[test]
fn no_run_starts_when_every_test_is_not_due_or_a_run_stands_or_goes_on() {
    assert!(!starts(true, false, true));
    assert!(!starts(true, true, false));
    assert!(!starts(true, true, true));
    assert!(!starts(false, false, false));
    assert!(!starts(false, false, true));
    assert!(!starts(false, true, false));
    assert!(!starts(false, true, true));
}

#[test]
fn the_branch_rests_on_the_run_before_when_every_test_is_due_and_that_run_stands() {
    assert!(rests(true, true));
}

#[test]
fn the_branch_does_not_rest_on_a_run_when_every_test_is_not_due_or_no_run_stands() {
    assert!(!rests(true, false));
    assert!(!rests(false, true));
    assert!(!rests(false, false));
}
