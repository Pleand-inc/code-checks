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

#reduce symRunPaths Captured.body_0 16 (.lit true) (symEntry Captured.body_0 [flag 0, flag 1])

#reduce symRunPaths Captured.body_1 16 (.lit true) (symEntry Captured.body_1 [flag 0, flag 1])

#reduce symRunPaths Captured.body_2 16 (.lit true)
  (symEntry Captured.body_2 [flag 0, flag 1, flag 2])

#reduce symRunPaths Captured.body_3 16 (.lit true) (symEntry Captured.body_3 [flag 0, flag 1])

end Proof
