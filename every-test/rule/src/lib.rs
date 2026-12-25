#[must_use]
pub fn is_due(is_finished: bool, changed_code: bool) -> bool {
    let _ = is_finished;
    changed_code
}

#[must_use]
pub fn stands(ended_with_zero: bool, changed_since: bool) -> bool {
    ended_with_zero && !changed_since
}

#[must_use]
pub fn starts(is_due: bool, stands: bool, goes_on: bool) -> bool {
    is_due && !stands && !goes_on
}

#[must_use]
pub fn rests(is_due: bool, stands: bool) -> bool {
    is_due && stands
}
