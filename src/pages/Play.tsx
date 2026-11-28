import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CourseTag, Diagram, Difficulty, ERROR_KIND_INFO, ErrorKindTag, SkillLink, SubjectTag } from '../components/common';
import { MathText } from '../components/MathText';
import { ResponseInput, isEmpty, type InputValue } from '../components/ResponseInput';
import { getProblem, getSkill, getStrategy, getSubject } from '../content';
import { checkResponse, displayAnswer, expectedValue, matchMistake, type CheckResult } from '../engine/answers';
import { approxEqual, evalNumber, fmt } from '../engine/mathcore';
import { allValidOrders, cardText, checkPlan, dealCards, nextAssist, planFeedback, validPrefix } from '../engine/plan';
import { computeScore, planMastery, stageCredit, stepCredit, type PlanRecord, type StageRecord, type StepRecord, type StepStatus } from '../engine/scoring';
import { MODE_INFO, type ErrorKind, type Mistake, type Problem, type ResponseSpec, type Step } from '../engine/types';
import { finalEcfList } from '../engine/validate';
import { levelInfo, recordAttempt, useActiveProfile, type RecordOutcome } from '../state/store';

type Stage = 'plan' | 'execute' | 'check' | 'summary';
type Mode = 'guided' | 'select';

export default function Play() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const [nonce, setNonce] = useState(0);
  const problem = id ? getProblem(id) : undefined;
  const mode: Mode = sp.get('mode') === 'select' ? 'select' : 'guided';
  if (!problem)
    return (
      <div className="page">
        <h1>Problem not found</h1>
        <Link to="/challenges">Back to challenges</Link>
      </div>
    );
  return <Challenge key={`${problem.id}-${mode}-${nonce}`} problem={problem} mode={mode} context={sp.get('from') ?? 'practice'} queue={(sp.get('queue') ?? '').split(',').filter(Boolean)} restart={() => setNonce((n) => n + 1)} />;
}

// ------------------------------------------------------------------------------------------

interface StepState {
  input: InputValue;
  attempts: number;
  formAttempts: number;
  hints: number;
  status?: StepStatus;
  result?: CheckResult;
  mistake?: Mistake | null;
  value?: number;
  shown?: string;
  eliminated: number[];
  kinds: ErrorKind[];
  note?: string;
}

interface StageState {
  input: InputValue;
  attempts: number;
  hints: number;
  status?: StageRecord['status'];
  result?: CheckResult;
  mistake?: Mistake | null;
  eliminated: number[];
  note?: string;
}

const blankStep = (): StepState => ({ input: null, attempts: 0, formAttempts: 0, hints: 0, eliminated: [], kinds: [] });
const blankStage = (): StageState => ({ input: null, attempts: 0, hints: 0, eliminated: [] });

function showInput(spec: ResponseSpec, v: InputValue): string {
  if (spec.type === 'choice') return typeof v === 'number' ? spec.options[v]?.text ?? '' : '';
  if (spec.type === 'tuple') return Array.isArray(v) ? spec.labels.map((l, i) => `${l} = ${v[i]}`).join('; ') : '';
  return String(v ?? '');
}

function Challenge({ problem, mode, context, queue, restart }: { problem: Problem; mode: Mode; context: string; queue: string[]; restart: () => void }) {
  const profile = useActiveProfile();
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>('plan');
  const [reached, setReached] = useState<Stage>('plan');
  const go = (s: Stage) => {
    setStage(s);
    const order: Stage[] = ['plan', 'execute', 'check', 'summary'];
    if (order.indexOf(s) > order.indexOf(reached)) setReached(s);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Rotate which method is dealt in Guided mode, so repeat visits show other valid pathways.
  const pathwayIndex = useMemo(() => (profile?.attempts.filter((a) => a.problemId === problem.id && a.mode === 'guided').length ?? 0) % problem.pathways.length, []); // eslint-disable-line
  const seed = useMemo(() => Math.floor(Math.random() * 1e6) + 1, []);
  const dealt = useMemo(() => dealCards(problem, mode, pathwayIndex, seed), [problem, mode, pathwayIndex, seed]);

  // ---------- plan state ----------
  const [plan, setPlan] = useState<string[]>(mode === 'guided' ? dealt : []);
  const [locked, setLocked] = useState(0);
  const [planRec, setPlanRec] = useState<PlanRecord>({ wrongSubmissions: 0, hintsUsed: 0, assists: 0 });
  const [planMsgs, setPlanMsgs] = useState<{ tone: 'info' | 'bad' | 'good'; text: string }[]>([]);
  const [approved, setApproved] = useState<{ pathwayId: string; order: string[] } | null>(null);
  const [badCards, setBadCards] = useState<string[]>([]);

  // ---------- execution state ----------
  const [steps, setSteps] = useState<Record<string, StepState>>({});
  const [cur, setCur] = useState(0);
  const [finalSt, setFinalSt] = useState<StageState>(blankStage());
  const [verifySt, setVerifySt] = useState<StageState>(blankStage());
  const [outcome, setOutcome] = useState<RecordOutcome | null>(null);
  const recorded = useRef(false);

  const stepById = useMemo(() => new Map(problem.steps.map((s) => [s.id, s])), [problem]);
  const order = approved?.order ?? [];
  const pathway = problem.pathways.find((p) => p.id === approved?.pathwayId) ?? problem.pathways[pathwayIndex];

  const targetPathway = () => {
    if (mode === 'guided') return problem.pathways[pathwayIndex];
    const real = plan.filter((id) => stepById.has(id));
    return [...problem.pathways].sort((a, b) => real.filter((x) => b.steps.includes(x)).length - real.filter((x) => a.steps.includes(x)).length)[0];
  };

  // ---------------- PLAN actions ----------------
  const submitPlan = () => {
    const res = checkPlan(problem, plan);
    if (res.valid) {
      setApproved({ pathwayId: res.pathwayId!, order: plan });
      setBadCards([]);
      const independent = planRec.wrongSubmissions === 0 && planRec.hintsUsed === 0 && planRec.assists === 0;
      const pw = problem.pathways.find((p) => p.id === res.pathwayId)!;
      const n = allValidOrders(problem, pw).length;
      setPlanMsgs([
        { tone: 'good', text: independent ? '**Excellent — an independent plan!** Every step comes after the steps it relies on.' : '**Your plan works.** Every step now comes after the steps it relies on.' },
        ...(n > 1 ? [{ tone: 'info' as const, text: `Your order is one of **${n} valid orders** for this method — some steps don’t depend on each other, so they can be swapped.` }] : []),
        ...(problem.pathways.length > 1 ? [{ tone: 'info' as const, text: `You used the method **“${pw.name}”**. This problem can also be solved another way — you’ll see it in the summary.` }] : []),
      ]);
      return;
    }
    const attempt = planRec.wrongSubmissions + 1;
    setPlanRec((r) => ({ ...r, wrongSubmissions: r.wrongSubmissions + 1 }));
    setPlanMsgs(planFeedback(problem, res, attempt).map((text) => ({ tone: 'bad' as const, text })));
    setBadCards(attempt >= 2 ? res.issues.filter((i) => i.type === 'order' || i.type === 'distractor').map((i) => i.stepId!).slice(0, 1) : []);
  };

  const planHint = () => {
    const hints = problem.planHints ?? [];
    if (planRec.hintsUsed < hints.length) {
      setPlanMsgs([{ tone: 'info', text: `💡 ${hints[planRec.hintsUsed]}` }]);
      setPlanRec((r) => ({ ...r, hintsUsed: r.hintsUsed + 1 }));
    } else assist();
  };

  const assist = () => {
    const target = targetPathway();
    const prefix = validPrefix(problem, target, plan);
    const next = nextAssist(problem, target, prefix);
    if (!next) {
      setPlanMsgs([{ tone: 'info', text: 'All the cards you need are in place. Remove any extra cards, then check your plan.' }]);
      return;
    }
    const rest = plan.filter((x) => !prefix.includes(x) && x !== next);
    setPlan([...prefix, next, ...rest]);
    setLocked(prefix.length + 1);
    setPlanRec((r) => ({ ...r, assists: r.assists + 1 }));
    setBadCards([]);
    setPlanMsgs([{ tone: 'info', text: `🔒 Placed “${cardText(problem, next)}” in position ${prefix.length + 1}. Locked cards are correct. Think about why this step comes here.` }]);
  };

  // ---------------- EXECUTION helpers ----------------
  /** Values carried forward from completed steps (the student's own values when they kept a wrong answer). */
  const carriedScope = (uptoIndex: number) => {
    const scope: Record<string, number> = {};
    order.slice(0, uptoIndex).forEach((sid) => {
      const st = stepById.get(sid)!;
      const ss = steps[sid];
      if (ss?.value !== undefined) scope[st.gives] = ss.value;
    });
    return scope;
  };
  const trueScope = () => {
    const scope: Record<string, number> = {};
    order.forEach((sid) => {
      const st = stepById.get(sid)!;
      const v = expectedValue(st.response);
      if (v !== null) scope[st.gives] = v;
    });
    return scope;
  };

  const updateStep = (sid: string, patch: Partial<StepState>) => setSteps((s) => ({ ...s, [sid]: { ...(s[sid] ?? blankStep()), ...patch } }));

  const submitStep = (step: Step, idx: number) => {
    const ss = steps[step.id] ?? blankStep();
    if (isEmpty(step.response, ss.input)) return;
    const res = checkResponse(step.response, ss.input as any);
    const trueVal = expectedValue(step.response);
    if (res.verdict === 'invalid') return updateStep(step.id, { result: res, mistake: null });
    if (res.verdict === 'form') return updateStep(step.id, { result: res, formAttempts: ss.formAttempts + 1, mistake: null });
    if (res.verdict === 'correct') return finishStep(step, idx, { result: res, status: 'correct', value: res.value ?? trueVal ?? undefined, shown: showInput(step.response, ss.input), mistake: null });
    // error carried forward: correct reasoning applied to the student's own earlier result
    if (step.ecf && step.response.type === 'number') {
      const ecfVal = evalNumber(step.ecf, { ...trueScope(), ...carriedScope(idx) });
      if (ecfVal !== null && trueVal !== null && !approxEqual(ecfVal, trueVal) && checkResponse(step.response, ss.input as any, ecfVal).verdict === 'correct') {
        return finishStep(step, idx, {
          result: { verdict: 'correct', message: 'Correct method, applied to your earlier result.' },
          status: 'ecf',
          value: ecfVal,
          shown: showInput(step.response, ss.input),
          note: `You carried your earlier value forward and applied the right method — you earn process credit. (With the expected earlier value, this step would be ${fmt(trueVal)}.)`,
          mistake: null,
        });
      }
    }
    const mistake = matchMistake(step.response, ss.input as any, step.mistakes);
    const kind = mistake?.kind ?? res.kind;
    updateStep(step.id, {
      result: res,
      mistake,
      attempts: ss.attempts + 1,
      kinds: kind ? [...ss.kinds, kind] : ss.kinds,
      eliminated: step.response.type === 'choice' && typeof ss.input === 'number' ? [...ss.eliminated, ss.input] : ss.eliminated,
      input: step.response.type === 'choice' ? null : ss.input,
    });
  };

  const finishStep = (step: Step, idx: number, patch: Partial<StepState>) => {
    updateStep(step.id, patch);
    if (idx === cur) setCur(idx + 1);
  };

  const keepAnswer = (step: Step, idx: number) => {
    const ss = steps[step.id]!;
    finishStep(step, idx, { status: 'kept', value: ss.result?.value, shown: showInput(step.response, ss.input), note: 'You kept your answer. Later steps will be checked against your value, so correct reasoning still earns credit.' });
  };
  const revealStep = (step: Step, idx: number) => {
    finishStep(step, idx, { status: 'revealed', value: expectedValue(step.response) ?? undefined, shown: displayAnswer(step.response) });
  };

  const stepHints = (step: Step) => {
    const h = [...(step.hints ?? [])];
    if (step.needs?.length) h.push(`This step uses ${step.needs.map((n) => problem.quantities[n] ?? n).join(' and ')} — look back at your earlier work.`);
    return h;
  };

  // ---------------- FINAL / VERIFY ----------------
  const pathwayScope = () => ({ ...carriedScope(order.length) });
  const submitStage = (which: 'final' | 'verify') => {
    const spec = which === 'final' ? problem.final.response : problem.verify!.response;
    const st = which === 'final' ? finalSt : verifySt;
    const set = which === 'final' ? setFinalSt : setVerifySt;
    if (isEmpty(spec, st.input)) return;
    const res = checkResponse(spec, st.input as any);
    if (res.verdict === 'invalid' || res.verdict === 'form') return set({ ...st, result: res });
    if (res.verdict === 'correct') return set({ ...st, result: res, status: 'correct' });
    if (which === 'final' && spec.type === 'number') {
      const trueVal = expectedValue(spec);
      for (const expr of finalEcfList(problem)) {
        const v = evalNumber(expr, pathwayScope());
        if (v !== null && trueVal !== null && !approxEqual(v, trueVal) && checkResponse(spec, st.input as any, v).verdict === 'correct') {
          return set({ ...st, result: { verdict: 'correct', message: 'Consistent with your own earlier results.' }, status: 'ecf', note: `Your final answer follows correctly from your earlier work, so you earn partial credit. The expected answer was ${displayAnswer(spec)}.` });
        }
      }
    }
    const mistake = which === 'final' ? matchMistake(spec, st.input as any, problem.final.mistakes) : null;
    set({
      ...st,
      result: res,
      mistake,
      attempts: st.attempts + 1,
      eliminated: spec.type === 'choice' && typeof st.input === 'number' ? [...st.eliminated, st.input] : st.eliminated,
      input: spec.type === 'choice' ? null : st.input,
    });
  };

  // ---------------- SUMMARY ----------------
  const stepRecords: StepRecord[] = order.map((sid) => {
    const st = stepById.get(sid)!;
    const ss = steps[sid] ?? blankStep();
    return { stepId: sid, status: ss.status ?? 'revealed', wrongAttempts: ss.attempts, formAttempts: ss.formAttempts, hintsUsed: ss.hints, isChoice: st.response.type === 'choice', errorKinds: ss.kinds, weight: st.weight ?? 1 };
  });
  const finalRec: StageRecord = { status: finalSt.status ?? 'wrong', wrongAttempts: finalSt.attempts, hintsUsed: finalSt.hints, isChoice: problem.final.response.type === 'choice' };
  const verifyRec: StageRecord | null = problem.verify ? { status: verifySt.status ?? 'wrong', wrongAttempts: verifySt.attempts, hintsUsed: verifySt.hints, isChoice: problem.verify.response.type === 'choice' } : null;
  const score = computeScore(planRec, stepRecords, finalRec, verifyRec);

  useEffect(() => {
    if (stage !== 'summary' || recorded.current) return;
    recorded.current = true;
    const out = recordAttempt({
      problem,
      mode,
      score: score.total,
      breakdown: { plan: score.plan, execution: score.execution, final: score.final, verify: score.verify, max: score.max },
      planCredit: score.planCredit,
      executionCredit: score.executionCredit,
      planMastery: planMastery(planRec),
      planWrong: planRec.wrongSubmissions,
      pathwayId: approved!.pathwayId,
      steps: stepRecords.map((r) => ({ stepId: r.stepId, status: r.status, credit: stepCredit(r), errorKinds: r.errorKinds, skill: stepById.get(r.stepId)!.skill, strategy: stepById.get(r.stepId)!.strategy })),
      finalStatus: finalRec.status,
      verifyStatus: verifyRec?.status,
      context,
      subjectOf: (pid) => getProblem(pid)?.subject,
    });
    setOutcome(out);
  }, [stage]); // eslint-disable-line

  const allStepsDone = order.length > 0 && order.every((sid) => steps[sid]?.status);
  const finalDone = Boolean(finalSt.status);
  const verifyDone = !problem.verify || Boolean(verifySt.status);

  // ---------------- RENDER ----------------
  return (
    <div className="play">
      <aside className="problem-panel">
        <details open className="problem-details">
          <summary>
            <span className="muted small mono">{problem.id}</span>
            <span className="problem-title">{problem.title}</span>
          </summary>
          <div className="row wrap gap-s">
            <CourseTag id={problem.course} />
            <SubjectTag id={problem.subject} />
            <Difficulty n={problem.difficulty} />
            <span className="tag neutral">{MODE_INFO[mode].name}</span>
          </div>
          <MathText text={problem.statement} className="statement" />
          <Diagram name={problem.diagram} />
          {approved && (
            <div className="mini-plan">
              <h4>Your plan</h4>
              <ol>
                {order.map((sid, i) => (
                  <li key={sid} className={steps[sid]?.status ? `done st-${steps[sid]!.status}` : i === cur && stage === 'execute' ? 'current' : ''}>
                    {cardText(problem, sid)}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </details>
      </aside>

      <main className="stage-panel">
        <Stepper stage={stage} reached={reached} go={go} hasVerify={!!problem.verify} />

        {stage === 'plan' && (
          <section className="stage" aria-labelledby="plan-h">
            <h2 id="plan-h">Stage 1 · Plan your solution</h2>
            <p className="muted">
              {mode === 'guided'
                ? 'These cards describe the reasoning steps — but they are shuffled. Arrange them so every step comes after the steps it depends on. Drag the cards, or use the arrows.'
                : 'Some of these cards are not needed, or would lead you astray. Choose the steps you need and put them in a logical order.'}
            </p>
            <PlanBoard
              problem={problem}
              mode={mode}
              plan={plan}
              setPlan={(p) => {
                setPlan(p);
                if (approved) setApproved(null);
              }}
              pool={dealt.filter((id) => !plan.includes(id))}
              locked={locked}
              disabled={!!approved}
              badCards={badCards}
            />
            <div className="feedback-stack" aria-live="polite">
              {planMsgs.map((m, i) => (
                <div key={i} className={`feedback ${m.tone}`}>
                  <MathText text={m.text} inline />
                </div>
              ))}
            </div>
            <div className="row wrap gap-s actions">
              {!approved ? (
                <>
                  <button className="btn primary" onClick={submitPlan} disabled={!plan.length}>
                    Check my plan
                  </button>
                  <button className="btn secondary" onClick={planHint}>
                    {planRec.hintsUsed < (problem.planHints?.length ?? 0) ? `Hint (${(problem.planHints?.length ?? 0) - planRec.hintsUsed} left)` : 'Place the next card for me'}
                  </button>
                  {planRec.wrongSubmissions >= 2 && planRec.hintsUsed < (problem.planHints?.length ?? 0) && (
                    <button className="btn ghost" onClick={assist}>
                      Place the next card for me
                    </button>
                  )}
                </>
              ) : (
                <button className="btn primary big" onClick={() => go('execute')}>
                  Start solving →
                </button>
              )}
            </div>
          </section>
        )}

        {stage === 'execute' && (
          <section className="stage" aria-labelledby="exec-h">
            <h2 id="exec-h">Stage 2 · Execute your plan</h2>
            <p className="muted">Work through your plan one step at a time. Each step is checked on its own — mathematically equivalent answers are accepted.</p>
            <ol className="workspace">
              {order.map((sid, idx) => {
                const step = stepById.get(sid)!;
                const ss = steps[sid] ?? blankStep();
                const active = idx === cur && !ss.status;
                const future = idx > cur;
                return (
                  <li key={sid} className={`work-step ${active ? 'active' : ''} ${ss.status ? `st-${ss.status}` : ''} ${future ? 'future' : ''}`}>
                    <div className="work-head">
                      <span className="step-num">{idx + 1}</span>
                      <div className="grow">
                        <div className="step-card-text">{step.card}</div>
                        {ss.status && <StatusChip status={ss.status} />}
                      </div>
                    </div>
                    {(active || ss.status) && (
                      <div className="work-body">
                        <MathText text={step.prompt} />
                        {ss.status ? (
                          <>
                            <div className="answer-line">
                              <span className="muted small">{ss.status === 'revealed' ? 'Answer:' : 'Your answer:'}</span> <MathText text={ss.shown ?? ''} inline />
                            </div>
                            {ss.note && <div className="feedback info small">{ss.note}</div>}
                            <details open={ss.status === 'revealed'}>
                              <summary>Why?</summary>
                              <MathText text={step.explanation} />
                            </details>
                          </>
                        ) : (
                          <>
                            <ResponseInput spec={step.response} value={ss.input} onChange={(v) => updateStep(sid, { input: v })} onSubmit={() => submitStep(step, idx)} eliminated={ss.eliminated} />
                            {ss.result && ss.result.verdict !== 'correct' && (
                              <div className={`feedback ${ss.result.verdict === 'incorrect' ? 'bad' : 'warn'}`} aria-live="polite">
                                <div className="row gap-s wrap">
                                  {ss.result.verdict === 'incorrect' && <ErrorKindTag kind={ss.mistake?.kind ?? ss.result.kind} />}
                                  {ss.result.verdict === 'form' && <ErrorKindTag kind="form" />}
                                </div>
                                <MathText text={ss.mistake?.feedback ?? ss.result.message} inline />
                              </div>
                            )}
                            {ss.hints > 0 && (
                              <ul className="hints">
                                {stepHints(step)
                                  .slice(0, ss.hints)
                                  .map((h, i) => (
                                    <li key={i}>
                                      💡 <MathText text={h} inline />
                                    </li>
                                  ))}
                              </ul>
                            )}
                            <div className="row wrap gap-s actions">
                              <button className="btn primary" onClick={() => submitStep(step, idx)} disabled={isEmpty(step.response, ss.input)}>
                                Check
                              </button>
                              {ss.hints < stepHints(step).length && (
                                <button className="btn secondary" onClick={() => updateStep(sid, { hints: ss.hints + 1 })}>
                                  Hint
                                </button>
                              )}
                              {ss.attempts > 0 && step.response.type === 'number' && ss.result?.value !== undefined && (
                                <button className="btn ghost" onClick={() => keepAnswer(step, idx)} title="Continue with your own value; later steps will be checked against it.">
                                  Keep my answer & continue
                                </button>
                              )}
                              {ss.attempts > 0 && (
                                <button className="btn ghost" onClick={() => revealStep(step, idx)}>
                                  Show me
                                </button>
                              )}
                            </div>
                            <div className="row wrap gap-s step-links">
                              {step.skill && <SkillLink id={step.skill} />}
                              {step.strategy && getStrategy(step.strategy) && (
                                <span className="chip-link static" title={getStrategy(step.strategy)!.summary}>
                                  {getStrategy(step.strategy)!.icon} {getStrategy(step.strategy)!.name}
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            {allStepsDone && (
              <div className="row actions">
                <button className="btn primary big" onClick={() => go('check')}>
                  Check & reflect →
                </button>
              </div>
            )}
          </section>
        )}

        {stage === 'check' && (
          <section className="stage" aria-labelledby="check-h">
            <h2 id="check-h">Stage 3 · Check and reflect</h2>
            <StageBox
              title="Final answer"
              prompt={problem.final.prompt}
              spec={problem.final.response}
              st={finalSt}
              set={setFinalSt}
              submit={() => submitStage('final')}
              explanation={problem.final.explanation}
              hint="Look back at your workspace. Which result answers the question exactly as it is asked — with the right quantity, units and form?"
            />
            {problem.verify && finalDone && (
              <StageBox
                title="Verify"
                prompt={problem.verify.prompt}
                spec={problem.verify.response}
                st={verifySt}
                set={setVerifySt}
                submit={() => submitStage('verify')}
                explanation={problem.verify.explanation}
                hint="Use the original conditions in the problem, not your rewritten equations."
              />
            )}
            {finalDone && verifyDone && (
              <>
                {problem.reflection && (
                  <div className="reflection">
                    <h3>Reflect</h3>
                    <MathText text={problem.reflection} />
                  </div>
                )}
                <div className="row actions">
                  <button className="btn primary big" onClick={() => go('summary')}>
                    See my results →
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {stage === 'summary' && (
          <Summary
            problem={problem}
            mode={mode}
            score={score}
            planRec={planRec}
            order={order}
            pathwayName={pathway.name}
            pathwayId={pathway.id}
            stepRecords={stepRecords}
            steps={steps}
            finalRec={finalRec}
            verifyRec={verifyRec}
            outcome={outcome}
            next={() => {
              const [nextId, ...rest] = queue;
              if (nextId) navigate(`/play/${nextId}?mode=${mode}&from=${context}${rest.length ? `&queue=${rest.join(',')}` : ''}`);
            }}
            hasNext={queue.length > 0}
            restart={restart}
          />
        )}
      </main>
    </div>
  );
}

// ------------------------------------------------------------------------------------------

function Stepper({ stage, reached, go, hasVerify }: { stage: Stage; reached: Stage; go: (s: Stage) => void; hasVerify: boolean }) {
  const items: [Stage, string][] = [
    ['plan', 'Plan'],
    ['execute', 'Execute'],
    ['check', hasVerify ? 'Check & Reflect' : 'Answer'],
    ['summary', 'Summary'],
  ];
  const order = items.map((i) => i[0]);
  return (
    <nav className="stepper" aria-label="Challenge stages">
      {items.map(([s, label], i) => {
        const can = order.indexOf(s) <= order.indexOf(reached) && reached !== 'summary' ? true : s === 'summary' && reached === 'summary';
        return (
          <button key={s} className={`stepper-item ${stage === s ? 'current' : ''} ${order.indexOf(s) < order.indexOf(reached) ? 'done' : ''}`} disabled={!can || (reached === 'summary' && s !== 'summary')} onClick={() => go(s)} aria-current={stage === s ? 'step' : undefined}>
            <span className="dot">{i + 1}</span>
            <span className="label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function StatusChip({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    correct: ['✓ Correct', 'good'],
    ecf: ['✓ Right method (carried forward)', 'ecf'],
    kept: ['Kept your answer', 'meh'],
    revealed: ['Shown', 'meh'],
    wrong: ['Not correct', 'bad'],
  };
  const [t, c] = map[status] ?? [status, ''];
  return <span className={`status ${c}`}>{t}</span>;
}

function StageBox({ title, prompt, spec, st, set, submit, explanation, hint }: { title: string; prompt: string; spec: ResponseSpec; st: StageState; set: (s: StageState) => void; submit: () => void; explanation: string; hint: string }) {
  return (
    <div className={`stage-box ${st.status ? `st-${st.status}` : ''}`}>
      <div className="row between">
        <h3>{title}</h3>
        {st.status && <StatusChip status={st.status} />}
      </div>
      <MathText text={prompt} />
      {!st.status ? (
        <>
          <ResponseInput spec={spec} value={st.input} onChange={(v) => set({ ...st, input: v })} onSubmit={submit} eliminated={st.eliminated} />
          {st.result && st.result.verdict !== 'correct' && (
            <div className={`feedback ${st.result.verdict === 'incorrect' ? 'bad' : 'warn'}`} aria-live="polite">
              {st.mistake && <ErrorKindTag kind={st.mistake.kind} />} <MathText text={st.mistake?.feedback ?? st.result.message} inline />
            </div>
          )}
          {st.hints > 0 && <div className="hints">💡 {hint}</div>}
          <div className="row wrap gap-s actions">
            <button className="btn primary" onClick={submit} disabled={isEmpty(spec, st.input)}>
              Check
            </button>
            {st.hints === 0 && (
              <button className="btn secondary" onClick={() => set({ ...st, hints: 1 })}>
                Hint
              </button>
            )}
            {st.attempts > 0 && (
              <button className="btn ghost" onClick={() => set({ ...st, status: 'revealed' })}>
                Show answer
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {st.note && <div className="feedback info small">{st.note}</div>}
          <div className="answer-line">
            <span className="muted small">Answer:</span> <MathText text={displayAnswer(spec)} inline />
          </div>
          <MathText text={explanation} className="explanation" />
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------

function SortableCard({ id, index, text, locked, onUp, onDown, onRemove, bad, disabled, total }: { id: string; index: number; text: string; locked: boolean; onUp: () => void; onDown: () => void; onRemove?: () => void; bad: boolean; disabled: boolean; total: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: locked || disabled });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return (
    <li ref={setNodeRef} style={style} className={`plan-card ${isDragging ? 'dragging' : ''} ${locked ? 'locked' : ''} ${bad ? 'bad' : ''}`}>
      <span className="step-num">{index + 1}</span>
      <span className="grab grow" {...attributes} {...listeners} aria-roledescription="sortable card" aria-label={`Step ${index + 1}: ${text}. ${locked ? 'Locked.' : 'Press space to pick up, arrow keys to move.'}`}>
        {locked && <span aria-hidden>🔒 </span>}
        {text}
      </span>
      {!locked && !disabled && (
        <span className="card-controls">
          <button type="button" className="icon-btn" onClick={onUp} disabled={index === 0} aria-label="Move up">
            ▲
          </button>
          <button type="button" className="icon-btn" onClick={onDown} disabled={index === total - 1} aria-label="Move down">
            ▼
          </button>
          {onRemove && (
            <button type="button" className="icon-btn" onClick={onRemove} aria-label="Remove from plan">
              ✕
            </button>
          )}
        </span>
      )}
    </li>
  );
}

function PlanBoard({ problem, mode, plan, setPlan, pool, locked, disabled, badCards }: { problem: Problem; mode: Mode; plan: string[]; setPlan: (p: string[]) => void; pool: string[]; locked: number; disabled: boolean; badCards: string[] }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const move = (from: number, to: number) => {
    if (to < locked || from < locked || to < 0 || to >= plan.length) return;
    setPlan(arrayMove(plan, from, to));
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = plan.indexOf(String(e.active.id));
    const to = Math.max(locked, plan.indexOf(String(e.over.id)));
    move(from, to);
  };
  const list = (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={plan} strategy={verticalListSortingStrategy}>
        <ol className="plan-list" aria-label="Your plan">
          {plan.map((id, i) => (
            <SortableCard
              key={id}
              id={id}
              index={i}
              total={plan.length}
              text={cardText(problem, id)}
              locked={i < locked}
              disabled={disabled}
              bad={badCards.includes(id)}
              onUp={() => move(i, i - 1)}
              onDown={() => move(i, i + 1)}
              onRemove={mode === 'select' ? () => setPlan(plan.filter((x) => x !== id)) : undefined}
            />
          ))}
          {!plan.length && <li className="plan-empty">Tap cards on the left to add them to your plan.</li>}
        </ol>
      </SortableContext>
    </DndContext>
  );
  if (mode === 'guided') return list;
  return (
    <div className="select-board">
      <div>
        <h3 className="board-h">Available cards</h3>
        <ul className="pool">
          {pool.map((id) => (
            <li key={id}>
              <button className="pool-card" disabled={disabled} onClick={() => setPlan([...plan, id])}>
                <span className="plus" aria-hidden>
                  ＋
                </span>
                {cardText(problem, id)}
              </button>
            </li>
          ))}
          {!pool.length && <li className="muted small">All cards are in your plan.</li>}
        </ul>
      </div>
      <div>
        <h3 className="board-h">Your plan</h3>
        {list}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------

function Summary(props: {
  problem: Problem;
  mode: Mode;
  score: ReturnType<typeof computeScore>;
  planRec: PlanRecord;
  order: string[];
  pathwayName: string;
  pathwayId: string;
  stepRecords: StepRecord[];
  steps: Record<string, StepState>;
  finalRec: StageRecord;
  verifyRec: StageRecord | null;
  outcome: RecordOutcome | null;
  next: () => void;
  hasNext: boolean;
  restart: () => void;
}) {
  const { problem, mode, score, planRec, stepRecords, outcome } = props;
  const profile = useActiveProfile();
  const pm = planMastery(planRec);
  const pmLabel = { independent: 'Independent — correct on the first try, no hints', 'first-attempt-with-hints': 'Correct on the first try, with hints', 'self-corrected': `Self-corrected after ${planRec.wrongSubmissions} revision${planRec.wrongSubmissions === 1 ? '' : 's'}`, assisted: 'Completed with guided help' }[pm];
  const kinds: Partial<Record<ErrorKind, number>> = {};
  stepRecords.forEach((r) => r.errorKinds.forEach((k) => (kinds[k] = (kinds[k] ?? 0) + 1)));
  const kindEntries = Object.entries(kinds).sort((a, b) => b[1] - a[1]) as [ErrorKind, number][];
  const weakSkills = [...new Set(stepRecords.filter((r) => stepCredit(r) < 0.7).map((r) => problem.steps.find((s) => s.id === r.stepId)?.skill).filter(Boolean) as string[])];
  const otherPathways = problem.pathways.filter((p) => p.id !== props.pathwayId);
  const bars: [string, number, number][] = [
    ['Planning', score.plan, score.max.plan],
    ['Execution', score.execution, score.max.execution],
    ['Final answer', score.final, score.max.final],
    ...(props.verifyRec ? ([['Verification', score.verify, score.max.verify]] as [string, number, number][]) : []),
  ];
  const lvl = profile ? levelInfo(profile.xp) : null;
  return (
    <section className="stage summary" aria-labelledby="sum-h">
      <h2 id="sum-h">Your reasoning report</h2>
      <div className="summary-top">
        <div className="score-ring" style={{ ['--pct' as any]: `${score.total}%` }}>
          <div>
            <div className="score-num">{score.total}</div>
            <div className="muted small">out of 100</div>
          </div>
        </div>
        <div className="grow">
          {bars.map(([label, v, max]) => (
            <div key={label} className="score-bar">
              <div className="row between small">
                <span>{label}</span>
                <span className="mono">
                  {Math.round(v * 10) / 10} / {Math.round(max * 10) / 10}
                </span>
              </div>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${(v / max) * 100}%` }} />
              </div>
            </div>
          ))}
          <p className="small muted">Reasoning counts most: planning 40%, execution 45%, final answer 10%, verification 5%.</p>
        </div>
      </div>

      {outcome && (
        <div className="xp-box">
          <div className="row between wrap">
            <strong>+{outcome.xp} XP</strong>
            {lvl && (
              <span className="small">
                Level {lvl.level} · {lvl.title}
              </span>
            )}
          </div>
          <ul className="small muted xp-parts">
            {outcome.xpParts.map((p, i) => (
              <li key={i}>
                +{p.xp} {p.label}
              </li>
            ))}
          </ul>
          {outcome.levelAfter > outcome.levelBefore && <div className="feedback good">🎉 Level up! You are now a <strong>{lvl?.title}</strong>.</div>}
          {outcome.newAchievements.map((a) => (
            <div key={a.id} className="feedback good">
              {a.icon} Achievement unlocked: <strong>{a.name}</strong> — {a.description}
            </div>
          ))}
        </div>
      )}
      {!profile && <div className="feedback info">Create a learner profile on the Home page to save your progress and earn XP.</div>}

      <h3>Planning</h3>
      <p>
        <span className={`status ${pm === 'independent' ? 'good' : 'meh'}`}>{pmLabel}</span> Method: <strong>{props.pathwayName}</strong>
      </p>

      <h3>Step by step</h3>
      <div className="table-wrap">
        <table className="step-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Step</th>
              <th>Result</th>
              <th>Credit</th>
            </tr>
          </thead>
          <tbody>
            {stepRecords.map((r, i) => (
              <tr key={r.stepId}>
                <td>{i + 1}</td>
                <td>
                  {cardText(problem, r.stepId)}
                  <div className="row gap-s wrap">
                    {[...new Set(r.errorKinds)].map((k) => (
                      <ErrorKindTag key={k} kind={k} />
                    ))}
                  </div>
                </td>
                <td>
                  <StatusChip status={r.status} />
                  {r.wrongAttempts > 0 && <div className="small muted">{r.wrongAttempts} retr{r.wrongAttempts === 1 ? 'y' : 'ies'}</div>}
                  {r.hintsUsed > 0 && <div className="small muted">{r.hintsUsed} hint{r.hintsUsed === 1 ? '' : 's'}</div>}
                </td>
                <td className="mono">{Math.round(stepCredit(r) * 100)}%</td>
              </tr>
            ))}
            <tr>
              <td>✦</td>
              <td>Final answer</td>
              <td>
                <StatusChip status={props.finalRec.status} />
              </td>
              <td className="mono">{Math.round(stageCredit(props.finalRec) * 100)}%</td>
            </tr>
            {props.verifyRec && (
              <tr>
                <td>✓</td>
                <td>Verification</td>
                <td>
                  <StatusChip status={props.verifyRec.status} />
                </td>
                <td className="mono">{Math.round(stageCredit(props.verifyRec) * 100)}%</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {kindEntries.length > 0 && (
        <>
          <h3>Where the mistakes came from</h3>
          <ul className="kind-list">
            {kindEntries.map(([k, n]) => (
              <li key={k}>
                <ErrorKindTag kind={k} /> × {n} — <span className="muted">{ERROR_KIND_INFO[k].tip}</span>
              </li>
            ))}
          </ul>
          {kindEntries[0][0] === 'computation' && score.planCredit >= 0.85 && <p className="small">Your strategy was solid — slow down on the arithmetic and you’ll get these.</p>}
        </>
      )}

      <h3>Skills & strategies</h3>
      <div className="row wrap gap-s">
        {problem.skills.map((s) => (
          <Link key={s} to={`/skills/${s}`} className={`chip-link ${weakSkills.includes(s) ? 'warn' : ''}`}>
            📘 {getSkill(s)?.name}
            {weakSkills.includes(s) ? ' — practise this' : ''}
          </Link>
        ))}
        {weakSkills
          .filter((s) => !problem.skills.includes(s))
          .map((s) => (
            <Link key={s} to={`/skills/${s}`} className="chip-link warn">
              📘 {getSkill(s)?.name} — practise this
            </Link>
          ))}
        {problem.strategies.map((s) => (
          <Link key={s} to={`/strategies/${s}`} className="chip-link">
            {getStrategy(s)?.icon} {getStrategy(s)?.name}
          </Link>
        ))}
      </div>

      <h3>Full solution</h3>
      <div className="solution">
        <MathText text={problem.solution} />
      </div>
      {otherPathways.length > 0 && (
        <div className="other-paths">
          <h4>Another valid method</h4>
          {otherPathways.map((pw) => (
            <div key={pw.id}>
              <strong>{pw.name}</strong>
              {pw.description && <span className="muted"> — {pw.description}</span>}
              <ol>
                {pw.steps.map((s) => (
                  <li key={s}>{cardText(problem, s)}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      <div className="row wrap gap-s actions">
        {props.hasNext && (
          <button className="btn primary big" onClick={props.next}>
            Next problem →
          </button>
        )}
        {mode === 'guided' && (
          <Link className="btn primary" to={`/play/${problem.id}?mode=select`}>
            Level up: Select & Arrange
          </Link>
        )}
        <button className="btn secondary" onClick={props.restart}>
          Try again
        </button>
        <Link className="btn ghost" to="/challenges">
          Back to challenges
        </Link>
      </div>
      <p className="small muted">Subject: {getSubject(problem.subject)?.name}</p>
    </section>
  );
}
