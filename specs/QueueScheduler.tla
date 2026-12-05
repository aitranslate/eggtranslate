------------------------------ MODULE QueueScheduler ------------------------------
(***************************************************************************)
(* EggTranslate 任务队列 / 翻译会话 / 阶段 的 TLA+ 模型。                    *)
(*                                                                         *)
(* TLA（Temporal Logic of Actions）由 Leslie Lamport 提出，他因此获得      *)
(* 2013 年图灵奖。本规格把源码里没有画成状态图、但会互相覆盖的隐式状态机    *)
(* 收成一个转移系统，用不变式穷举逻辑漏洞。                                 *)
(*                                                                         *)
(* Mode = "bug"  描述修复前的实现：                                         *)
(*   - isProcessNextScheduled 与 dequeue(active) 各起一条 processNext      *)
(*   - 旧会话的 stopTranslation() 无条件 abort 当前 AbortController        *)
(*   - 取消后 translating 停在 active                                      *)
(*   - 释放调度旗标时不回头看队列（丢失唤醒）                               *)
(* Mode = "fixed" 是修复后的单飞行泵 + 会话代次 + 取消落回 upcoming。       *)
(*                                                                         *)
(* 同目录 check-queue-model.mjs 是这份转移关系的可执行模型检查器。          *)
(***************************************************************************)

EXTENDS Naturals, Sequences, FiniteSets

CONSTANT Files, Mode

VARIABLES
  queue,      \* 等待序列，元素互异，且不含 active
  active,     \* 当前占着队首槽的文件，或 NULL
  runs,       \* 真正在执行 runTask 的文件集合（bug 模式下可以 >1）
  scheduled,  \* 对应模块级 isProcessNextScheduled / 泵已排程
  releasing,  \* 已观察到空闲、尚未原子释放旗标
  phase,      \* 每个文件的翻译阶段：up | active | done
  live,       \* 当前 AbortController 所属会话号，0 表示没有
  nextSid,
  runSid,     \* 每个正在跑的文件启动时拿到的会话号
  cancelled   \* 该次运行是否已被用户取消

NULL == "NULL"

vars == <<queue, active, runs, scheduled, releasing, phase, live, nextSid, runSid, cancelled>>

TypeOK ==
  /\ queue \in Seq(Files)
  /\ active \in Files \cup {NULL}
  /\ runs \subseteq Files
  /\ scheduled \in BOOLEAN
  /\ releasing \in BOOLEAN
  /\ phase \in [Files -> {"up", "active", "done"}]
  /\ live \in Nat
  /\ nextSid \in Nat
  /\ runSid \in [Files -> Nat]
  /\ cancelled \in [Files -> BOOLEAN]
  /\ \A i, j \in 1..Len(queue): i # j => queue[i] # queue[j]
  /\ active = NULL \/ \A i \in 1..Len(queue): queue[i] # active

\* 队列里没有这个文件，它也不是当前槽位
NotBusy(f) == active # f /\ \A i \in 1..Len(queue): queue[i] # f

BeginRun(f) ==
  /\ active' = f
  /\ runs' = runs \cup {f}
  /\ live' = nextSid
  /\ nextSid' = nextSid + 1
  /\ runSid' = [runSid EXCEPT ![f] = nextSid]
  /\ cancelled' = [cancelled EXCEPT ![f] = FALSE]
  /\ phase' = [phase EXCEPT ![f] = "active"]

Enqueue(f) ==
  /\ NotBusy(f)
  /\ phase[f] # "done"
  /\ queue' = Append(queue, f)
  /\ IF Mode = "fixed"
     THEN \* 单飞行：只有完全空闲才武装泵；释放窗口里入队也不另起一条
          /\ scheduled' = (scheduled \/ (active = NULL /\ runs = {} /\ ~releasing))
          /\ UNCHANGED <<active, runs, releasing, phase, live, nextSid, runSid, cancelled>>
     ELSE \* bug：旗标为真就不再排程，即使旗标即将被空释放清掉
          /\ IF active = NULL /\ runs = {} /\ ~scheduled /\ ~releasing
             THEN scheduled' = TRUE
             ELSE UNCHANGED scheduled
          /\ UNCHANGED <<active, runs, releasing, phase, live, nextSid, runSid, cancelled>>

\* 微任务启动：队列空则进入「观察后释放」，非空则领走队首
Tick ==
  /\ scheduled
  /\ ~releasing
  /\ runs = {}
  /\ IF queue = <<>>
     THEN /\ releasing' = TRUE
          /\ UNCHANGED <<queue, active, runs, scheduled, phase, live, nextSid, runSid, cancelled>>
     ELSE /\ queue' = Tail(queue)
          /\ BeginRun(Head(queue))
          /\ UNCHANGED <<scheduled, releasing>>

\* bug：释放不回头看队列。fixed：同一动作里若队列又有任务，重新武装。
Release ==
  /\ releasing
  /\ releasing' = FALSE
  /\ IF Mode = "fixed" /\ queue # <<>> /\ active = NULL /\ runs = {}
     THEN scheduled' = TRUE
     ELSE scheduled' = FALSE
  /\ UNCHANGED <<queue, active, runs, phase, live, nextSid, runSid, cancelled>>

\* 取消正在跑的任务。bug：立刻再调 processNext，旧 runTask 还在。
\* fixed：只把这一代标成取消，等它自己返回，由同一条泵领下一个。
DequeueActive ==
  /\ active # NULL
  /\ LET f == active IN
     IF Mode = "fixed"
     THEN /\ cancelled' = [cancelled EXCEPT ![f] = TRUE]
          /\ UNCHANGED <<queue, active, runs, scheduled, releasing, phase, live, nextSid, runSid>>
     ELSE /\ IF queue = <<>>
             THEN /\ active' = NULL
                  /\ UNCHANGED <<queue, runs, phase, live, nextSid, runSid, cancelled>>
             ELSE /\ queue' = Tail(queue)
                  /\ BeginRun(Head(queue))
          /\ UNCHANGED <<scheduled, releasing>>

DequeueWaiting(f) ==
  /\ \E i \in 1..Len(queue): queue[i] = f
  /\ queue' = SelectSeq(queue, LAMBDA x: x # f)
  /\ UNCHANGED <<active, runs, scheduled, releasing, phase, live, nextSid, runSid, cancelled>>

\* 一次运行返回。会话结束发生在领下一个任务之前（与 startTranslation 的 finally 一致）。
\* 每个变量在本动作里只赋值一次，TLC 才能检查。
Finish(f) ==
  /\ f \in runs
  /\ LET sid == runSid[f]
         superseded == Mode = "bug" /\ live # 0 /\ sid # live
         startNext == active = f /\ queue # <<>>
         settled ==
           IF Mode = "fixed" /\ cancelled[f]
           THEN [phase EXCEPT ![f] = "up"]
           ELSE IF superseded
                THEN phase
                ELSE [phase EXCEPT ![f] = "done"]
     IN /\ runs' = IF startNext THEN (runs \ {f}) \cup {Head(queue)} ELSE runs \ {f}
        /\ phase' = IF startNext THEN [settled EXCEPT ![Head(queue)] = "active"] ELSE settled
        /\ active' = IF active # f THEN active ELSE IF startNext THEN Head(queue) ELSE NULL
        /\ queue' = IF startNext THEN Tail(queue) ELSE queue
        /\ scheduled' = IF active = f /\ ~startNext THEN FALSE ELSE scheduled
        /\ live' =
             IF startNext
             THEN nextSid
             ELSE IF Mode = "fixed"
                  THEN IF sid = live THEN 0 ELSE live
                  ELSE 0
        /\ nextSid' = IF startNext THEN nextSid + 1 ELSE nextSid
        /\ runSid' = IF startNext THEN [runSid EXCEPT ![Head(queue)] = nextSid] ELSE runSid
        /\ cancelled' = IF startNext THEN [cancelled EXCEPT ![Head(queue)] = FALSE] ELSE cancelled
        /\ UNCHANGED releasing

Next ==
  \/ \E f \in Files: Enqueue(f)
  \/ Tick
  \/ Release
  \/ DequeueActive
  \/ \E f \in Files: DequeueWaiting(f)
  \/ \E f \in Files: Finish(f)

Init ==
  /\ queue = <<>>
  /\ active = NULL
  /\ runs = {}
  /\ scheduled = FALSE
  /\ releasing = FALSE
  /\ phase = [f \in Files |-> "up"]
  /\ live = 0
  /\ nextSid = 1
  /\ runSid = [f \in Files |-> 0]
  /\ cancelled = [f \in Files |-> FALSE]

Spec == Init /\ [][Next]_vars

(***************************************************************************)
(* 安全不变式。bug 模式会被 TLC / 同目录检查器打出反例；fixed 模式应成立。 *)
(***************************************************************************)

\* 全局串行：任意时刻至多一个 runTask
Serial == Cardinality(runs) <= 1

\* 队首槽位就是正在跑的那一个
ActiveIsRunning == active = NULL \/ active \in runs

\* 「处理中」必须真有人在跑。刷新恢复把 active 标成 failed，就是因为这条曾经被打破。
ActivePhaseOwned ==
  \A f \in Files: phase[f] = "active" => f \in runs

\* 结束旧会话不能把更新的会话一起杀掉：活会话要么不存在，要么属于仍在跑的那次
LiveSessionOwned ==
  live = 0 \/ \E f \in runs: runSid[f] = live

\* 丢失唤醒：队列非空、没有运行、也没有排程
NoLostWakeup ==
  queue = <<>> \/ active # NULL \/ runs # {} \/ scheduled \/ releasing

Safety ==
  TypeOK /\ Serial /\ ActiveIsRunning /\ ActivePhaseOwned /\ LiveSessionOwned /\ NoLostWakeup

\* 会话号单调，取消后还能再入队。截到 5 次启动，足够打出「旧 finally 误杀下一次」。
SidBound == nextSid <= 5

=============================================================================
