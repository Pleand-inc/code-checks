import type { Comment, Context, ESTree, Plugin } from "@oxlint/plugins";

const typeScriptFile = /\.[cm]?tsx?$/;
const tripleSlashReference = /^\/\s*<reference\s/;
const typeScriptDirective = /^\s*@ts-(expect-error|ignore|nocheck|check)\b/;
const lintDirective = /^\s*oxlint-(disable|enable)\b/;
const jsDocTypeAnnotation = /^\*\s*@type\s/;
const directives = [tripleSlashReference, typeScriptDirective, lintDirective];

function isReadByTool(comment: Comment, filename: string) {
  if (comment.type === "Shebang") return true;
  if (jsDocTypeAnnotation.test(comment.value))
    return !typeScriptFile.test(filename);
  return directives.some((directive) => directive.test(comment.value));
}

function returnTypeVisitor(context: Context) {
  const reportReturnType = ({
    returnType,
  }: ESTree.Function | ESTree.ArrowFunctionExpression) => {
    if (returnType && returnType.typeAnnotation.type !== "TSTypePredicate")
      context.report({
        node: returnType,
        message:
          "Do not write the return type of a function. To check that the returned value fits a type, attach satisfies to the return expression.",
      });
  };
  return {
    FunctionDeclaration: reportReturnType,
    FunctionExpression: reportReturnType,
    ArrowFunctionExpression: reportReturnType,
  };
}

const testFile = /\.test\.ts$/;
const moduleOfProcesses = new Set(["node:child_process", "child_process"]);
const functionsThatStartAProcess = [
  "spawn",
  "spawnSync",
  "exec",
  "execSync",
  "execFile",
  "execFileSync",
  "fork",
] as const;

type Starter = (typeof functionsThatStartAProcess)[number];

function starterNamed(name: string) {
  return functionsThatStartAProcess.find((starter) => starter === name);
}
const variableOfTheMutant = "__STRYKER_ACTIVE_MUTANT__";

function nameOfKey(
  property: ESTree.ObjectProperty | ESTree.ObjectMethodProperty,
) {
  if (property.key.type === "Literal") return String(property.key.value);
  if (property.key.type === "Identifier" && !property.computed)
    return property.key.name;
  return undefined;
}

function withoutTypeOf(value: ESTree.Expression) {
  let expression = value;
  while (
    expression.type === "TSSatisfiesExpression" ||
    expression.type === "TSAsExpression"
  )
    expression = expression.expression;
  return expression;
}

function isProcessEnv(node: ESTree.Expression) {
  return (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === "process" &&
    node.property.type === "Identifier" &&
    node.property.name === "env"
  );
}

function passesTheEnvironmentOn(environment: ESTree.ObjectExpression) {
  return (
    environment.properties.some(
      (property) =>
        property.type === "SpreadElement" && isProcessEnv(property.argument),
    ) &&
    !environment.properties.some(
      (property) =>
        property.type === "Property" &&
        nameOfKey(property) === variableOfTheMutant,
    )
  );
}

function environmentsIn(argument: ESTree.Argument) {
  if (argument.type !== "ObjectExpression") return [];
  return argument.properties.flatMap((property) => {
    if (property.type !== "Property" || nameOfKey(property) !== "env")
      return [];
    const environment = withoutTypeOf(property.value);
    return environment.type === "ObjectExpression" ? [environment] : [];
  });
}

function visitorOfTheProcessesOfATest(
  context: Context,
  visit: (call: ESTree.CallExpression, starter: Starter) => void,
) {
  const startersByName = new Map<string, Starter | undefined>();
  const modulesByName = new Set<string>();
  const starterOf = (callee: ESTree.Expression) => {
    if (callee.type === "Identifier") return startersByName.get(callee.name);
    if (
      callee.type === "MemberExpression" &&
      !callee.computed &&
      callee.object.type === "Identifier" &&
      modulesByName.has(callee.object.name) &&
      callee.property.type === "Identifier"
    )
      return starterNamed(callee.property.name);
    return undefined;
  };
  return {
    ImportDeclaration(declaration: ESTree.ImportDeclaration) {
      if (!moduleOfProcesses.has(declaration.source.value)) return;
      for (const specifier of declaration.specifiers) {
        if (specifier.type !== "ImportSpecifier") {
          modulesByName.add(specifier.local.name);
          continue;
        }
        startersByName.set(
          specifier.local.name,
          specifier.imported.type === "Identifier"
            ? starterNamed(specifier.imported.name)
            : undefined,
        );
      }
    },
    CallExpression(call: ESTree.CallExpression) {
      if (!testFile.test(context.filename)) return;
      const starter = starterOf(call.callee);
      if (starter !== undefined) visit(call, starter);
    },
  };
}

function environmentVisitor(context: Context) {
  return visitorOfTheProcessesOfATest(context, (call) => {
    for (const environment of call.arguments.flatMap(environmentsIn))
      if (!passesTheEnvironmentOn(environment))
        context.report({
          node: environment,
          message:
            "Spread process.env first in the environment of a process that a test starts, and add to it. The mutation check switches a mutant on through a variable of that environment.",
        });
  });
}

const startersOfACommand = new Set<Starter>([
  "spawn",
  "spawnSync",
  "execFile",
  "execFileSync",
]);
const startersOfACommandLine = new Set<Starter>(["exec", "execSync"]);
const shell = /^(?:.*\/)?(?:sh|bash|zsh)$/;
const optionOfACommandLine = /^-[a-z]*c[a-z]*$/;
const partNotWritten = "\u0000";
const commandOfPnpm = /^(?:.*\/)?pnpm$/;
const commandLineOfPnpm =
  /(?:^|[;&|\n])\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*(?:\S*\/)?pnpm(?=$|[\s;&|])/;

type Operand = ESTree.Argument | ESTree.PrivateIdentifier | null | undefined;

function operandsOf(node: Operand) {
  const pending = new Array<Operand>();
  pending.push(node);
  const operands = new Array<Operand>();
  while (pending.length > 0) {
    const next = pending.shift();
    if (next?.type === "BinaryExpression" && next.operator === "+")
      pending.unshift(next.left, next.right);
    else operands.push(next);
  }
  return operands;
}

function textOfOperand(operand: Operand) {
  if (operand?.type === "Literal" && typeof operand.value === "string")
    return operand.value;
  if (operand?.type === "TemplateLiteral")
    return operand.quasis
      .map((part) => part.value.cooked ?? partNotWritten)
      .join(partNotWritten);
  return partNotWritten;
}

function textOf(node: Operand) {
  return operandsOf(node).map(textOfOperand).join("");
}

function commandLineOfAShell(call: ESTree.CallExpression) {
  const [command, words] = call.arguments;
  if (!shell.test(textOf(command)) || words?.type !== "ArrayExpression")
    return partNotWritten;
  const texts = words.elements.map(textOf);
  const option = texts.findIndex((word) => optionOfACommandLine.test(word));
  return texts.at(option === -1 ? texts.length : option + 1) ?? partNotWritten;
}

function startsPnpm(call: ESTree.CallExpression, starter: Starter) {
  if (startersOfACommandLine.has(starter))
    return commandLineOfPnpm.test(textOf(call.arguments[0]));
  if (!startersOfACommand.has(starter)) return false;
  return (
    commandOfPnpm.test(textOf(call.arguments[0])) ||
    commandLineOfPnpm.test(commandLineOfAShell(call))
  );
}

function pnpmVisitor(context: Context) {
  return visitorOfTheProcessesOfATest(context, (call, starter) => {
    if (startsPnpm(call, starter))
      context.report({
        node: call,
        message:
          "Start the command from node_modules/.bin, not through pnpm. pnpm can install the packages and write the lockfile before it runs a command.",
      });
  });
}

const plugin = {
  meta: { name: "code-checks" },
  rules: {
    "no-comments": {
      create: (context) => ({
        Program() {
          for (const comment of context.sourceCode.getAllComments())
            if (!isReadByTool(comment, context.filename))
              context.report({
                node: comment,
                message:
                  "Do not write comments. Move the meaning to a name, a type or a test. A line that a tool reads stays.",
              });
        },
      }),
    },
    "no-return-type": { create: returnTypeVisitor },
    "no-initialized-variable-type": {
      create: (context) => ({
        VariableDeclarator({ id, init }) {
          if (init && id.typeAnnotation)
            context.report({
              node: id.typeAnnotation,
              message:
                "Do not write the type of a variable that has an initial value. To check that the value fits a type, use satisfies.",
            });
        },
      }),
    },
    "no-environment-of-its-own": { create: environmentVisitor },
    "no-pnpm-in-a-test": { create: pnpmVisitor },
    "no-intersection-type": {
      create: (context) => ({
        TSIntersectionType(node) {
          context.report({
            node,
            message:
              "Do not use an intersection type (A & B). Have an interface extend the types to combine.",
          });
        },
      }),
    },
  },
} satisfies Plugin;

export default plugin;
