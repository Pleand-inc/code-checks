import { type TextKind, textKindOf } from "code-checks/values/text";

const FORM_OF_A_DAY = /^\d{4}-\d{2}-\d{2}$/;

function isOfTheCalendar(text: string) {
  const start = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(start.getTime()) && start.toISOString().startsWith(text);
}

export const day = textKindOf(["day"], {
  holds: (text) => FORM_OF_A_DAY.test(text) && isOfTheCalendar(text),
});

export type Day = TextKind<typeof day>;
