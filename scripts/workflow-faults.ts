import { parseDocument } from "yaml";
import * as z from "zod";

const NOT_A_WORKFLOW = "not a workflow that the check can read";

const NOT_A_JOB = "not a job that the check can read";

const EVENT_OF_A_PUSH = "push";

const START_OF_AN_EXPRESSION = "${{";

const ACTIONS_THAT_SAVE_A_CACHE = new Set<unknown>([
  "actions/cache",
  "actions/cache/save",
]);

const VALUES_THAT_SET_NO_CACHE = new Set<unknown>([undefined, false, ""]);

const eventsForm = z.union([
  z.string().transform((event) => [event]),
  z.array(z.string()),
  z.record(z.string(), z.unknown()).transform((events) => Object.keys(events)),
]);

const stepForm = z.looseObject({
  uses: z.string().optional(),
  with: z.record(z.string(), z.unknown()).optional(),
});

const jobForm = z.looseObject({
  "runs-on": z.unknown().optional(),
  steps: z.array(stepForm).optional(),
});

const workflowForm = z.looseObject({
  on: z.unknown().optional(),
  jobs: z.record(z.string(), z.unknown()),
});

type Step = z.infer<typeof stepForm>;

function workflowIn(text: string) {
  const document = parseDocument(text);
  if (document.errors.length > 0) {
    return undefined;
  }
  return workflowForm.safeParse(document.toJS()).data;
}

function aPushStarts(on: unknown) {
  return eventsForm.safeParse(on).data?.includes(EVENT_OF_A_PUSH) ?? false;
}

function faultsOfTheRunner(runner: unknown, allowed: string[]) {
  if (typeof runner !== "string" || runner.includes(START_OF_AN_EXPRESSION)) {
    return ["its runner is not one label that the check can read"];
  }
  if (allowed.includes(runner)) {
    return [];
  }
  return [
    `the runner ${runner} is not one that the repository allows: ${allowed.join(", ")}`,
  ];
}

function savesACache(step: Step) {
  return (
    ACTIONS_THAT_SAVE_A_CACHE.has(step.uses?.split("@")[0]) ||
    !VALUES_THAT_SET_NO_CACHE.has(step.with?.cache)
  );
}

function faultsOfTheCaches(steps: Step[] | undefined) {
  return (
    steps
      ?.filter(savesACache)
      .map(
        (step) =>
          `the step of ${step.uses ?? "no action"} saves a cache, and no push starts the workflow` as const,
      ) ?? []
  );
}

function faultsOfTheJob(
  content: unknown,
  allowed: string[],
  aPushStartsIt: boolean,
) {
  const job = jobForm.safeParse(content).data;
  if (job === undefined) {
    return [NOT_A_JOB];
  }
  return [
    ...faultsOfTheRunner(job["runs-on"], allowed),
    ...(aPushStartsIt ? [] : faultsOfTheCaches(job.steps)),
  ];
}

export function faultsOfTheWorkflow(text: string, allowed: string[]) {
  const workflow = workflowIn(text);
  if (workflow === undefined) {
    return [NOT_A_WORKFLOW];
  }
  const aPushStartsIt = aPushStarts(workflow.on);
  return Object.entries(workflow.jobs).flatMap(([name, content]) =>
    faultsOfTheJob(content, allowed, aPushStartsIt).map(
      (fault) => `${name}: ${fault}` as const,
    ),
  );
}
