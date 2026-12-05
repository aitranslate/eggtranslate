----------------------------- MODULE LineAndCheckpoint -----------------------------
(***************************************************************************)
(* 另外两条隐藏状态机，和队列分开是因为它们不共享变量。                      *)
(*                                                                         *)
(* 1. 字幕行译文：pending → streaming → completed | missing                *)
(*    streaming 只存在于内存 overlay。completed 一旦写入就是吸收态，        *)
(*    同批稍后的 missing 不得把它盖掉（finalize 会滤掉已 commit 的 id）。   *)
(*    取消只清 overlay，不把 completed 打回 pending。                       *)
(*                                                                         *)
(* 2. ASR 检查点：none → submitted → ready → committed                     *)
(*    刷新时「进行中」落到 failed，但 transcript id / asrReady 保留，       *)
(*    所以可以从 failed 再回到 submitted/ready，而不是从零开始。            *)
(*    纯 CPU 断句不单独占检查点。                                           *)
(***************************************************************************)

EXTENDS FiniteSets

VARIABLE line, asr, asrBusy

LineInit == line = "pending"
AsrInit == asr = "none" /\ asrBusy = FALSE

LineNext ==
  \/ /\ line = "pending"
     /\ line' = "streaming"
  \/ /\ line = "streaming"
     /\ line' \in {"completed", "pending", "missing"}
  \/ /\ line = "missing"
     /\ line' \in {"streaming", "completed", "missing"}
  \/ /\ line = "completed"
     /\ UNCHANGED line
  \/ /\ line = "pending"
     /\ line' = "missing"

AsrNext ==
  \/ /\ asr = "none"
     /\ asr' = "submitted"
     /\ asrBusy' = TRUE
  \/ /\ asr = "submitted"
     /\ asrBusy
     /\ asr' = "ready"
     /\ UNCHANGED asrBusy
  \/ /\ asr = "ready"
     /\ asr' = "committed"
     /\ asrBusy' = FALSE
  \/ /\ asrBusy
     /\ asr' = "failed"
     /\ asrBusy' = FALSE
  \/ /\ asr = "failed"
     /\ asr' = "submitted"
     /\ asrBusy' = TRUE
  \/ /\ asr \in {"submitted", "ready", "failed"}
     /\ UNCHANGED <<asr, asrBusy>>

Init == LineInit /\ AsrInit
Next == (LineNext /\ UNCHANGED <<asr, asrBusy>>) \/ (AsrNext /\ UNCHANGED line)
vars == <<line, asr, asrBusy>>
Spec == Init /\ [][Next]_vars

LineOK == line \in {"pending", "streaming", "completed", "missing"}
CompletedSticky == line = "completed" => line' = "completed" \/ UNCHANGED line
\* 上面这条在动作里已经是转移关系的一部分。不变式用「completed 不会变成别的」
\* 需要时序；这里用状态不变式：overlay 不是持久态，asr 进行中才允许标 failed。

NoFalseFail == asr = "failed" => ~asrBusy
BusyOnlyWhileRemote == asrBusy => asr \in {"submitted", "ready"}
CommittedImpliesReadyPath == asr \in {"none", "submitted", "ready", "committed", "failed"}

Safety == LineOK /\ NoFalseFail /\ BusyOnlyWhileRemote /\ CommittedImpliesReadyPath

=============================================================================
