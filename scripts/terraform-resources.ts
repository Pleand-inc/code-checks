import * as z from "zod";

const name = z.string().regex(/^[a-z][a-z0-9_]*$/);

export const resourcesForm = z.strictObject({
  argumentsThatKeepASecret: z.array(
    z.strictObject({ resource: name, argument: name, writeOnly: name }),
  ),
  resourcesWhoseSecretTheStateKeeps: z.array(name),
  resourcesThatHoldData: z.array(name),
});

export type Resources = z.infer<typeof resourcesForm>;

export function resourcesIn(json: string) {
  return resourcesForm.parse(JSON.parse(json));
}
