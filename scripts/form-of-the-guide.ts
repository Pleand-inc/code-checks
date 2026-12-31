const PART_THAT_VARIES = /^\[[^[\].]+\]$/;

const FIXED_PART = /^[a-z0-9-]+$/;

const ACTION = /^[a-z0-9-]+$/;

const MARK_OF_AN_ACTION = ":";

const LAST_LETTER_OF_A_COLLECTION = "s";

function partsOf(path: string) {
  return path === "/" ? [] : path.slice(1).split("/");
}

function withoutItsAction(path: string) {
  const mark = path.indexOf(MARK_OF_AN_ACTION, path.lastIndexOf("/"));
  return mark === -1
    ? { target: path, action: undefined }
    : { target: path.slice(0, mark), action: path.slice(mark + 1) };
}

function faultOfThePart(part: string) {
  return PART_THAT_VARIES.test(part) || FIXED_PART.test(part)
    ? []
    : [
        `the part "${part}" of its path is neither lower-case letters, digits and hyphens nor a part that varies, such as [identifier]: name it in one of the two forms, with an action at the end of the path alone`,
      ];
}

function faultsOfTheAction(method: string, action: string) {
  return [
    ...(method === "POST"
      ? []
      : [
          `${method} has the action ":${action}", which POST alone has: write the action with POST, or take it off the path`,
        ]),
    ...(ACTION.test(action)
      ? []
      : [
          `its action ":${action}" is not lower-case letters, digits and hyphens: name it so`,
        ]),
  ];
}

function faultsOfAnAddition(last: string) {
  return !PART_THAT_VARIES.test(last) &&
    last.endsWith(LAST_LETTER_OF_A_COLLECTION)
    ? []
    : [
        'POST adds to a collection, whose name ends with "s", or ends in ":<action>": name the collection or the action, or use the method that says what the call does',
      ];
}

function faultsOfAChange(
  method: string,
  path: string,
  answered: ReadonlySet<string>,
) {
  const last = partsOf(path).at(-1) ?? "";
  const isOfOneThing =
    PART_THAT_VARIES.test(last) ||
    (last !== "" && answered.has(`GET ${path}` as const));
  return isOfOneThing
    ? []
    : [
        `${method} changes one thing, and no GET of this server answers its path, which ends in a fixed part: end the path in the part that names the thing, or answer GET at it`,
      ];
}

function faultsOfTheMethod(
  method: string,
  path: string,
  answered: ReadonlySet<string>,
) {
  if (method === "GET") {
    return [];
  }
  return method === "POST"
    ? faultsOfAnAddition(partsOf(path).at(-1) ?? "")
    : faultsOfAChange(method, path, answered);
}

export function faultsOfTheForm(call: string, answered: ReadonlySet<string>) {
  const [method = "", path = ""] = call.split(" ");
  const { target, action } = withoutItsAction(path);
  return [
    ...partsOf(target).flatMap(faultOfThePart),
    ...(action === undefined
      ? faultsOfTheMethod(method, path, answered)
      : faultsOfTheAction(method, action)),
  ];
}
