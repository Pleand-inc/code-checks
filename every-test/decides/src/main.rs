use std::fmt;
use std::io;
use std::process::ExitCode;

use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Branch {
    finished: bool,
    changed_code: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Run {
    ended_with_zero: bool,
    changed_since: bool,
    goes_on: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Facts {
    branch: Branch,
    run: Run,
}

enum Answer {
    ChangedFiles,
    Rests,
    Starts,
    Waits,
}

enum Failure {
    NoInput(io::Error),
    NotTheFacts(serde_json::Error),
}

impl fmt::Display for Failure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoInput(failure) => write!(formatter, "the input could not be read: {failure}"),
            Self::NotTheFacts(failure) => {
                write!(formatter, "the input is not the five facts: {failure}")
            }
        }
    }
}

fn word_of(answer: &Answer) -> &'static str {
    match answer {
        Answer::ChangedFiles => "changed-files",
        Answer::Rests => "rests",
        Answer::Starts => "starts",
        Answer::Waits => "waits",
    }
}

fn answer_to(facts: &Facts) -> Answer {
    let is_due = rule::is_due(facts.branch.finished, facts.branch.changed_code);
    let stands = rule::stands(facts.run.ended_with_zero, facts.run.changed_since);
    if !is_due {
        Answer::ChangedFiles
    } else if rule::rests(is_due, stands) {
        Answer::Rests
    } else if rule::starts(is_due, stands, facts.run.goes_on) {
        Answer::Starts
    } else {
        Answer::Waits
    }
}

fn facts_read() -> Result<Facts, Failure> {
    let text = io::read_to_string(io::stdin()).map_err(Failure::NoInput)?;
    serde_json::from_str(&text).map_err(Failure::NotTheFacts)
}

fn main() -> ExitCode {
    match facts_read() {
        Ok(facts) => {
            println!("{}", word_of(&answer_to(&facts)));
            ExitCode::SUCCESS
        }
        Err(failure) => {
            eprintln!("{failure}");
            ExitCode::FAILURE
        }
    }
}
