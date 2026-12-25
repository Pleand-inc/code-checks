module
prelude
public import Expected
import Anneal.MirSymExec
import Anneal.MirWp.MarkerCrate
import Anneal.AiPcc.MirBridge

namespace Proof
open Trusted.MirAst Trusted.MirSemantics Anneal.MirWp Anneal.MirSymExec Anneal.MirWp.MarkerCrate

def flag (i : Nat) : SymVal := .bool (.var i)

def pick : List Val → SymEnv
  | [], _ => .unit
  | first :: _, 0 => first
  | _ :: rest, index + 1 => pick rest index

theorem eval_flag {env : SymEnv} {i : Nat} {given : Bool} (h : env i = .bool given) :
    SymVal.eval env (flag i) = .bool given := by
  dsimp only [flag, SymVal.eval, SymBool.eval]
  rw [h]

theorem peel_flag {args : List Val} {tys : List MirTy}
    (h : checkArgsMatch args (MirTy.bool :: tys) = true) :
    ∃ given rest, args = .bool given :: rest ∧ checkArgsMatch rest tys = true := by
  let ⟨val, rest, hArgs, hVal, hRest⟩ := checkArgsMatch_cons_iff.mp h
  let ⟨given, hGiven⟩ := checkVal_bool_iff.mp hVal
  subst hGiven
  exact ⟨given, rest, hArgs, hRest⟩

theorem cover2 {args : List Val}
    (h : checkArgsMatch args [MirTy.bool, MirTy.bool] = true) :
    ∃ env : SymEnv, [flag 0, flag 1].map (SymVal.eval env) = args := by
  let ⟨g0, r0, e0, h0⟩ := peel_flag h
  let ⟨g1, r1, e1, h1⟩ := peel_flag h0
  have e2 := checkArgsMatch_nil_iff.mp h1
  subst e2
  subst e1
  subst e0
  refine ⟨pick [.bool g0, .bool g1], ?_⟩
  dsimp only [List.map]
  rw [eval_flag (i := 0) rfl, eval_flag (i := 1) rfl]

theorem cover3 {args : List Val}
    (h : checkArgsMatch args [MirTy.bool, MirTy.bool, MirTy.bool] = true) :
    ∃ env : SymEnv, [flag 0, flag 1, flag 2].map (SymVal.eval env) = args := by
  let ⟨g0, r0, e0, h0⟩ := peel_flag h
  let ⟨g1, r1, e1, h1⟩ := peel_flag h0
  let ⟨g2, r2, e2, h2⟩ := peel_flag h1
  have e3 := checkArgsMatch_nil_iff.mp h2
  subst e3
  subst e2
  subst e1
  subst e0
  refine ⟨pick [.bool g0, .bool g1, .bool g2], ?_⟩
  dsimp only [List.map]
  rw [eval_flag (i := 0) rfl, eval_flag (i := 1) rfl, eval_flag (i := 2) rfl]

theorem paths0 :
    symRunPaths Captured.body_0 16 (.lit true)
      (symEntry Captured.body_0 [flag 0, flag 1]) =
      some [(.var 0, flag 1), (.not (.var 0), .conc (.bool false))] := rfl

theorem paths1 :
    symRunPaths Captured.body_1 16 (.lit true)
      (symEntry Captured.body_1 [flag 0, flag 1]) =
      some [(.var 0, .bool (.not (.var 1))), (.not (.var 0), .conc (.bool false))] := rfl

theorem paths2 :
    symRunPaths Captured.body_2 16 (.lit true)
      (symEntry Captured.body_2 [flag 0, flag 1, flag 2]) =
      some [(.bin .bitAnd (.var 0) (.not (.var 1)), .bool (.not (.var 2))),
            (.bin .bitAnd (.var 0) (.var 1), .conc (.bool false)),
            (.not (.var 0), .conc (.bool false))] := rfl

theorem paths3 :
    symRunPaths Captured.body_3 16 (.lit true)
      (symEntry Captured.body_3 [flag 0, flag 1]) =
      some [(.var 0, flag 1), (.not (.var 0), .conc (.bool false))] := rfl

theorem verified0 :
    BodyVerified Captured.program 0 Captured.body_0 (fun _ => True) :=
  bodyVerified_of_symRunPaths rfl rfl paths0 (fun _ valid _ => cover2 valid)

theorem verified1 :
    BodyVerified Captured.program 1 Captured.body_1 (fun _ => True) :=
  bodyVerified_of_symRunPaths rfl rfl paths1 (fun _ valid _ => cover2 valid)

theorem verified2 :
    BodyVerified Captured.program 2 Captured.body_2 (fun _ => True) :=
  bodyVerified_of_symRunPaths rfl rfl paths2 (fun _ valid _ => cover3 valid)

theorem verified3 :
    BodyVerified Captured.program 3 Captured.body_3 (fun _ => True) :=
  bodyVerified_of_symRunPaths rfl rfl paths3 (fun _ valid _ => cover2 valid)

theorem valid0 (a b : Bool) : ValidEntryArgs Captured.body_0 [.bool a, .bool b] :=
  checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨a, rfl⟩,
    checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨b, rfl⟩, rfl⟩⟩

theorem valid1 (a b : Bool) : ValidEntryArgs Captured.body_1 [.bool a, .bool b] :=
  checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨a, rfl⟩,
    checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨b, rfl⟩, rfl⟩⟩

theorem valid2of3 (a b c : Bool) :
    ValidEntryArgs Captured.body_2 [.bool a, .bool b, .bool c] :=
  checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨a, rfl⟩,
    checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨b, rfl⟩,
      checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨c, rfl⟩, rfl⟩⟩⟩

theorem valid3 (a b : Bool) : ValidEntryArgs Captured.body_3 [.bool a, .bool b] :=
  checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨a, rfl⟩,
    checkArgsMatch_cons_iff.mpr ⟨_, _, rfl, checkVal_bool_iff.mpr ⟨b, rfl⟩, rfl⟩⟩

theorem both_of_first {a b : Bool}
    (h : SymBool.eval (pick [.bool a, .bool b]) (.var 0) = true) : (a && b) = b := by
  cases a <;> first | rfl | cases h

theorem neither_of_no_first {a b : Bool}
    (h : SymBool.eval (pick [.bool a, .bool b]) (.not (.var 0)) = true) :
    (a && b) = false := by
  cases a <;> first | rfl | cases h

theorem unchanged_of_ended {a b : Bool}
    (h : SymBool.eval (pick [.bool a, .bool b]) (.var 0) = true) : (a && !b) = !b := by
  cases a <;> first | rfl | cases h

theorem nothing_of_not_ended {a b : Bool}
    (h : SymBool.eval (pick [.bool a, .bool b]) (.not (.var 0)) = true) :
    (a && !b) = false := by
  cases a <;> first | rfl | cases h

theorem starts_of_due_without_a_run {d s g : Bool}
    (h : SymBool.eval (pick [.bool d, .bool s, .bool g])
      (.bin .bitAnd (.var 0) (.not (.var 1))) = true) :
    (d && !s && !g) = !g := by
  cases d <;> cases s <;> first | rfl | cases h

theorem nothing_of_a_run_that_stands {d s g : Bool}
    (h : SymBool.eval (pick [.bool d, .bool s, .bool g])
      (.bin .bitAnd (.var 0) (.var 1)) = true) :
    (d && !s && !g) = false := by
  cases d <;> cases s <;> first | rfl | cases h

theorem nothing_of_not_due {d s g : Bool}
    (h : SymBool.eval (pick [.bool d, .bool s, .bool g]) (.not (.var 0)) = true) :
    (d && !s && !g) = false := by
  cases d <;> first | rfl | cases h

theorem run0 (a b : Bool) :
    Executes Captured.body_0
      (mkState 0 0 (initLocalsLoop Captured.body_0
        [.bool a, .bool b] 0 Captured.body_0.locals))
      (.bool (a && b)) := by
  let env := pick [.bool a, .bool b]
  have hArgs : [flag 0, flag 1].map (SymVal.eval env) = [.bool a, .bool b] := by
    dsimp only [List.map]
    rw [eval_flag (env := env) (i := 0) rfl, eval_flag (env := env) (i := 1) rfl]
  let ⟨res, hMem, hCond, hExec⟩ := symRunPaths_sound rfl paths0 env rfl
  rw [symEntry_toState, hArgs] at hExec
  cases hMem with
  | head _ =>
    rw [both_of_first hCond]
    exact hExec
  | tail _ hTail =>
    cases hTail with
    | head _ =>
      rw [neither_of_no_first hCond]
      exact hExec
    | tail _ hNil => cases hNil

theorem run1 (a b : Bool) :
    Executes Captured.body_1
      (mkState 0 0 (initLocalsLoop Captured.body_1
        [.bool a, .bool b] 0 Captured.body_1.locals))
      (.bool (a && !b)) := by
  let env := pick [.bool a, .bool b]
  have hArgs : [flag 0, flag 1].map (SymVal.eval env) = [.bool a, .bool b] := by
    dsimp only [List.map]
    rw [eval_flag (env := env) (i := 0) rfl, eval_flag (env := env) (i := 1) rfl]
  let ⟨res, hMem, hCond, hExec⟩ := symRunPaths_sound rfl paths1 env rfl
  rw [symEntry_toState, hArgs] at hExec
  cases hMem with
  | head _ =>
    rw [unchanged_of_ended hCond]
    exact hExec
  | tail _ hTail =>
    cases hTail with
    | head _ =>
      rw [nothing_of_not_ended hCond]
      exact hExec
    | tail _ hNil => cases hNil

theorem run2 (d s g : Bool) :
    Executes Captured.body_2
      (mkState 0 0 (initLocalsLoop Captured.body_2
        [.bool d, .bool s, .bool g] 0 Captured.body_2.locals))
      (.bool (d && !s && !g)) := by
  let env := pick [.bool d, .bool s, .bool g]
  have hArgs : [flag 0, flag 1, flag 2].map (SymVal.eval env) =
      [.bool d, .bool s, .bool g] := by
    dsimp only [List.map]
    rw [eval_flag (env := env) (i := 0) rfl, eval_flag (env := env) (i := 1) rfl,
      eval_flag (env := env) (i := 2) rfl]
  let ⟨res, hMem, hCond, hExec⟩ := symRunPaths_sound rfl paths2 env rfl
  rw [symEntry_toState, hArgs] at hExec
  cases hMem with
  | head _ =>
    rw [starts_of_due_without_a_run hCond]
    exact hExec
  | tail _ hTail =>
    cases hTail with
    | head _ =>
      rw [nothing_of_a_run_that_stands hCond]
      exact hExec
    | tail _ hLast =>
      cases hLast with
      | head _ =>
        rw [nothing_of_not_due hCond]
        exact hExec
      | tail _ hNil => cases hNil

theorem run3 (a b : Bool) :
    Executes Captured.body_3
      (mkState 0 0 (initLocalsLoop Captured.body_3
        [.bool a, .bool b] 0 Captured.body_3.locals))
      (.bool (a && b)) := by
  let env := pick [.bool a, .bool b]
  have hArgs : [flag 0, flag 1].map (SymVal.eval env) = [.bool a, .bool b] := by
    dsimp only [List.map]
    rw [eval_flag (env := env) (i := 0) rfl, eval_flag (env := env) (i := 1) rfl]
  let ⟨res, hMem, hCond, hExec⟩ := symRunPaths_sound rfl paths3 env rfl
  rw [symEntry_toState, hArgs] at hExec
  cases hMem with
  | head _ =>
    rw [both_of_first hCond]
    exact hExec
  | tail _ hTail =>
    cases hTail with
    | head _ =>
      rw [neither_of_no_first hCond]
      exact hExec
    | tail _ hNil => cases hNil

theorem due_when_finished_with_code :
    Spec.everyTestIsDueForAFinishedBranchThatChangedCode Captured.program :=
  ⟨0, Captured.body_0, rfl, rfl,
    total_of_executes rfl rfl (valid0 _ _) (run0 true true)⟩

theorem not_due_while_the_work_goes_on :
    Spec.everyTestIsNotDueWhileTheWorkGoesOn Captured.program := by
  intro changedCode
  exact ⟨0, Captured.body_0, rfl, rfl,
    total_of_executes rfl rfl (valid0 _ _) (run0 false changedCode)⟩

theorem not_due_without_code :
    Spec.everyTestIsNotDueForABranchThatChangedNoCode Captured.program := by
  intro isFinished
  cases isFinished with
  | false =>
    exact ⟨0, Captured.body_0, rfl, rfl,
      total_of_executes rfl rfl (valid0 _ _) (run0 false false)⟩
  | true =>
    exact ⟨0, Captured.body_0, rfl, rfl,
      total_of_executes rfl rfl (valid0 _ _) (run0 true false)⟩

theorem stands_after_zero_without_a_change :
    Spec.theRunStandsThatEndedWithZeroBeforeAnyChange Captured.program :=
  ⟨1, Captured.body_1, rfl, rfl,
    total_of_executes rfl rfl (valid1 _ _) (run1 true false)⟩

theorem does_not_stand_after_another_status :
    Spec.noRunStandsThatEndedWithAnotherStatus Captured.program := by
  intro changedSince
  exact ⟨1, Captured.body_1, rfl, rfl,
    total_of_executes rfl rfl (valid1 _ _) (run1 false changedSince)⟩

theorem does_not_stand_after_a_change :
    Spec.noRunStandsAfterAChange Captured.program := by
  intro endedWithZero
  cases endedWithZero with
  | false =>
    exact ⟨1, Captured.body_1, rfl, rfl,
      total_of_executes rfl rfl (valid1 _ _) (run1 false true)⟩
  | true =>
    exact ⟨1, Captured.body_1, rfl, rfl,
      total_of_executes rfl rfl (valid1 _ _) (run1 true true)⟩

theorem starts_when_due_without_a_run :
    Spec.aRunStartsWhenEveryTestIsDueAndNoRunStandsOrGoesOn Captured.program :=
  ⟨2, Captured.body_2, rfl, rfl,
    total_of_executes rfl rfl (valid2of3 _ _ _) (run2 true false false)⟩

theorem starts_nothing_when_not_due :
    Spec.noRunStartsWhenEveryTestIsNotDue Captured.program := by
  intro stands goesOn
  exact ⟨2, Captured.body_2, rfl, rfl,
    total_of_executes rfl rfl (valid2of3 _ _ _) (run2 false stands goesOn)⟩

theorem starts_nothing_while_a_run_stands :
    Spec.noRunStartsWhileTheRunBeforeStands Captured.program := by
  intro isDue goesOn
  cases isDue with
  | false =>
    exact ⟨2, Captured.body_2, rfl, rfl,
      total_of_executes rfl rfl (valid2of3 _ _ _) (run2 false true goesOn)⟩
  | true =>
    exact ⟨2, Captured.body_2, rfl, rfl,
      total_of_executes rfl rfl (valid2of3 _ _ _) (run2 true true goesOn)⟩

theorem starts_nothing_while_a_run_goes_on :
    Spec.noRunStartsWhileARunGoesOn Captured.program := by
  intro isDue stands
  cases isDue with
  | false =>
    exact ⟨2, Captured.body_2, rfl, rfl,
      total_of_executes rfl rfl (valid2of3 _ _ _) (run2 false stands true)⟩
  | true =>
    cases stands with
    | false =>
      exact ⟨2, Captured.body_2, rfl, rfl,
        total_of_executes rfl rfl (valid2of3 _ _ _) (run2 true false true)⟩
    | true =>
      exact ⟨2, Captured.body_2, rfl, rfl,
        total_of_executes rfl rfl (valid2of3 _ _ _) (run2 true true true)⟩

theorem rests_when_due_on_a_run_that_stands :
    Spec.theBranchRestsOnARunThatStandsWhenEveryTestIsDue Captured.program :=
  ⟨3, Captured.body_3, rfl, rfl,
    total_of_executes rfl rfl (valid3 _ _) (run3 true true)⟩

theorem does_not_rest_when_not_due :
    Spec.noBranchRestsOnARunWhenEveryTestIsNotDue Captured.program := by
  intro stands
  exact ⟨3, Captured.body_3, rfl, rfl,
    total_of_executes rfl rfl (valid3 _ _) (run3 false stands)⟩

theorem does_not_rest_on_a_run_that_does_not_stand :
    Spec.noBranchRestsOnARunThatDoesNotStand Captured.program := by
  intro isDue
  cases isDue with
  | false =>
    exact ⟨3, Captured.body_3, rfl, rfl,
      total_of_executes rfl rfl (valid3 _ _) (run3 false false)⟩
  | true =>
    exact ⟨3, Captured.body_3, rfl, rfl,
      total_of_executes rfl rfl (valid3 _ _) (run3 true false)⟩

public theorem verify : Expected.claim := by
  refine ⟨rfl, rfl, rfl, rfl, rfl, rfl, ?_,
    due_when_finished_with_code, not_due_while_the_work_goes_on, not_due_without_code,
    stands_after_zero_without_a_change, does_not_stand_after_another_status,
    does_not_stand_after_a_change, starts_when_due_without_a_run,
    starts_nothing_when_not_due, starts_nothing_while_a_run_stands,
    starts_nothing_while_a_run_goes_on, rests_when_due_on_a_run_that_stands,
    does_not_rest_when_not_due, does_not_rest_on_a_run_that_does_not_stand⟩
  intro id body found
  cases id with
  | zero =>
    have same : Captured.body_0 = body := Option.some.inj found
    subst same
    exact verified0
  | succ id =>
    cases id with
    | zero =>
      have same : Captured.body_1 = body := Option.some.inj found
      subst same
      exact verified1
    | succ id =>
      cases id with
      | zero =>
        have same : Captured.body_2 = body := Option.some.inj found
        subst same
        exact verified2
      | succ id =>
        cases id with
        | zero =>
          have same : Captured.body_3 = body := Option.some.inj found
          subst same
          exact verified3
        | succ id => cases found

end Proof
