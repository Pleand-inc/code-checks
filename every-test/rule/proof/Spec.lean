module
prelude
public import Trusted.MirSemantics

@[expose] public section

namespace Spec

open Trusted.MirAst Trusted.MirSemantics

def dueRule : String := "rust-path-v1::is_due"

def standsRule : String := "rust-path-v1::stands"

def startsRule : String := "rust-path-v1::starts"

def restsRule : String := "rust-path-v1::rests"

noncomputable def Returns (program : Program) (rule : String) (args : List Val)
    (result : Val) : Prop :=
  ∃ (defId : DefId) (body : Body),
    Trusted.MirSemantics.getElem? program.bodies defId = some body ∧
    body.identity = rule ∧
    SatisfiesPost (entryProgForBody program defId) { args := args }
      (fun outcome => outcome = TerminalOut.returned ⟨result, ⟨[]⟩⟩) ∧
    (¬ Diverges (entryProgForBody program defId) { args := args }) ∧
    Behavior (entryProgForBody program defId) { args := args }
      (TerminalOut.returned ⟨result, ⟨[]⟩⟩)

noncomputable def everyTestIsDueForAFinishedBranchThatChangedCode
    (program : Program) : Prop :=
  Returns program dueRule [.bool true, .bool true] (.bool true)

noncomputable def everyTestIsNotDueWhileTheWorkGoesOn (program : Program) : Prop :=
  ∀ changedCode : Bool,
    Returns program dueRule [.bool false, .bool changedCode] (.bool false)

noncomputable def everyTestIsNotDueForABranchThatChangedNoCode
    (program : Program) : Prop :=
  ∀ isFinished : Bool,
    Returns program dueRule [.bool isFinished, .bool false] (.bool false)

noncomputable def theRunStandsThatEndedWithZeroBeforeAnyChange
    (program : Program) : Prop :=
  Returns program standsRule [.bool true, .bool false] (.bool true)

noncomputable def noRunStandsThatEndedWithAnotherStatus (program : Program) : Prop :=
  ∀ changedSince : Bool,
    Returns program standsRule [.bool false, .bool changedSince] (.bool false)

noncomputable def noRunStandsAfterAChange (program : Program) : Prop :=
  ∀ endedWithZero : Bool,
    Returns program standsRule [.bool endedWithZero, .bool true] (.bool false)

noncomputable def aRunStartsWhenEveryTestIsDueAndNoRunStandsOrGoesOn
    (program : Program) : Prop :=
  Returns program startsRule [.bool true, .bool false, .bool false] (.bool true)

noncomputable def noRunStartsWhenEveryTestIsNotDue (program : Program) : Prop :=
  ∀ stands goesOn : Bool,
    Returns program startsRule [.bool false, .bool stands, .bool goesOn] (.bool false)

noncomputable def noRunStartsWhileTheRunBeforeStands (program : Program) : Prop :=
  ∀ isDue goesOn : Bool,
    Returns program startsRule [.bool isDue, .bool true, .bool goesOn] (.bool false)

noncomputable def noRunStartsWhileARunGoesOn (program : Program) : Prop :=
  ∀ isDue stands : Bool,
    Returns program startsRule [.bool isDue, .bool stands, .bool true] (.bool false)

noncomputable def theBranchRestsOnARunThatStandsWhenEveryTestIsDue
    (program : Program) : Prop :=
  Returns program restsRule [.bool true, .bool true] (.bool true)

noncomputable def noBranchRestsOnARunWhenEveryTestIsNotDue (program : Program) : Prop :=
  ∀ stands : Bool,
    Returns program restsRule [.bool false, .bool stands] (.bool false)

noncomputable def noBranchRestsOnARunThatDoesNotStand (program : Program) : Prop :=
  ∀ isDue : Bool,
    Returns program restsRule [.bool isDue, .bool false] (.bool false)

noncomputable def rules (program : Program) : Prop :=
  everyTestIsDueForAFinishedBranchThatChangedCode program ∧
  everyTestIsNotDueWhileTheWorkGoesOn program ∧
  everyTestIsNotDueForABranchThatChangedNoCode program ∧
  theRunStandsThatEndedWithZeroBeforeAnyChange program ∧
  noRunStandsThatEndedWithAnotherStatus program ∧
  noRunStandsAfterAChange program ∧
  aRunStartsWhenEveryTestIsDueAndNoRunStandsOrGoesOn program ∧
  noRunStartsWhenEveryTestIsNotDue program ∧
  noRunStartsWhileTheRunBeforeStands program ∧
  noRunStartsWhileARunGoesOn program ∧
  theBranchRestsOnARunThatStandsWhenEveryTestIsDue program ∧
  noBranchRestsOnARunWhenEveryTestIsNotDue program ∧
  noBranchRestsOnARunThatDoesNotStand program

noncomputable def specs : Specs := ⟨fun _ _ => True, rules⟩

end Spec

end
