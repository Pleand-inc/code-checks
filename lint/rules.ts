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

const calleesOfAnObjectSchema = new Set([
  "z.object",
  "z.looseObject",
  "z.strictObject",
]);
const closingBrackets = new Set(["}", ")", "]"]);
const separatorAtTheEnd = / [;,]$/;

function shapeVisitor(context: Context) {
  const textsOfTheShapesBefore = new Set<string>();
  const tokensOf = (node: ESTree.Node) =>
    context.sourceCode.getTokens(node).map(({ value }) => value);
  const textToCompareOf = (shape: ESTree.Node) =>
    tokensOf(shape).reduce(
      (text, token) =>
        `${closingBrackets.has(token) ? text.replace(separatorAtTheEnd, "") : text} ${token}` as const,
    );
  const reportALaterOne = (shape: ESTree.Node) => {
    const text = textToCompareOf(shape);
    if (textsOfTheShapesBefore.has(text))
      context.report({
        node: shape,
        message:
          "This shape is written earlier in the file. Declare it once with a name, and use the name in each place.",
      });
    textsOfTheShapesBefore.add(text);
  };
  return {
    TSTypeLiteral(literal: ESTree.TSTypeLiteral) {
      if (literal.members.length > 0) reportALaterOne(literal);
    },
    TSInterfaceBody(body: ESTree.TSInterfaceBody) {
      if (body.body.length > 0) reportALaterOne(body);
    },
    CallExpression(call: ESTree.CallExpression) {
      if (calleesOfAnObjectSchema.has(tokensOf(call.callee).join("")))
        reportALaterOne(call);
    },
  };
}

function typeOfAParameter(parameter: ESTree.ParamPattern) {
  const pattern =
    parameter.type === "TSParameterProperty" ? parameter.parameter : parameter;
  const named = pattern.type === "AssignmentPattern" ? pattern.left : pattern;
  return named.typeAnnotation?.typeAnnotation;
}

function isAUnionOfLiterals(type: ESTree.TSType | undefined) {
  if (type?.type !== "TSUnionType") return false;
  const notLiterals = type.types.filter(
    (member) => member.type !== "TSLiteralType",
  );
  return (
    type.types.length - notLiterals.length >= 2 &&
    notLiterals.every((member) => member.type === "TSUndefinedKeyword")
  );
}

type HolderOfParameters = Extract<
  ESTree.Node,
  { params: ESTree.ParamPattern[] }
>;

function unionVisitor(context: Context) {
  const reportTheUnionsOf = ({ params }: HolderOfParameters) => {
    for (const parameter of params)
      if (isAUnionOfLiterals(typeOfAParameter(parameter)))
        context.report({
          node: parameter,
          message:
            "Do not write a union of literals in the place of a parameter. Declare the union once with a name, or make it from the type or the list that holds its values.",
        });
  };
  return {
    FunctionDeclaration: reportTheUnionsOf,
    FunctionExpression: reportTheUnionsOf,
    ArrowFunctionExpression: reportTheUnionsOf,
    TSDeclareFunction: reportTheUnionsOf,
    TSEmptyBodyFunctionExpression: reportTheUnionsOf,
    TSFunctionType: reportTheUnionsOf,
    TSConstructorType: reportTheUnionsOf,
    TSMethodSignature: reportTheUnionsOf,
    TSCallSignatureDeclaration: reportTheUnionsOf,
    TSConstructSignatureDeclaration: reportTheUnionsOf,
  };
}

const testFileOfAnyKind = /\.test\.tsx?$/;

function isChosenBy(parent: ESTree.Node, node: ESTree.Node) {
  return (
    parent.type === "LogicalExpression" ||
    (parent.type === "ConditionalExpression" && parent.test !== node)
  );
}

function expressionThatChooses(node: ESTree.Node) {
  let expression = node;
  while (expression.parent && isChosenBy(expression.parent, expression))
    expression = expression.parent;
  return expression;
}

function isReturnedOrGiven(expression: ESTree.Node) {
  const parent = expression.parent;
  switch (parent?.type) {
    case "ReturnStatement":
    case "ArrowFunctionExpression":
    case "VariableDeclarator":
      return true;
    case "Property":
    case "PropertyDefinition":
      return parent.value === expression;
  }
  return false;
}

const partsOfAWrittenValue = new Set<string | undefined>([
  "ObjectExpression",
  "ArrayExpression",
  "Property",
]);

function isInAValueAsConst(node: ESTree.Node) {
  let value = node;
  while (value.parent && partsOfAWrittenValue.has(value.parent.type))
    value = value.parent;
  return value.parent?.type === "TSAsExpression";
}

function templateVisitor(context: Context) {
  return {
    TemplateLiteral(template: ESTree.TemplateLiteral) {
      if (template.expressions.length === 0) return;
      if (testFileOfAnyKind.test(context.filename)) return;
      if (!isReturnedOrGiven(expressionThatChooses(template))) return;
      if (isInAValueAsConst(template)) return;
      context.report({
        node: template,
        message:
          "The type of this template literal is widened to string. Write as const after it, or satisfies with the template literal type that it fits.",
      });
    },
  };
}

const schemasOfANumber = new Set([
  "number",
  "int",
  "int32",
  "uint32",
  "float32",
  "float64",
  "nan",
]);

function picksTheItemsOfAType(node: ESTree.TSNumberKeyword) {
  const parent = node.parent;
  return parent.type === "TSIndexedAccessType" && parent.indexType === node;
}

function isTheName(node: ESTree.Node, name: string) {
  return node.type === "Identifier" && node.name === name;
}

function memberOf(node: ESTree.Node) {
  if (node.type !== "MemberExpression" || node.computed) return undefined;
  if (node.property.type !== "Identifier") return undefined;
  return { holder: node.object, name: node.property.name };
}

function isTheCoercionOfZod(node: ESTree.Node) {
  const member = memberOf(node);
  return (
    member !== undefined &&
    member.name === "coerce" &&
    isTheName(member.holder, "z")
  );
}

function isASchemaOfANumber(callee: ESTree.Node) {
  const member = memberOf(callee);
  if (member === undefined) return false;
  if (isTheName(member.holder, "z")) return schemasOfANumber.has(member.name);
  return member.name === "number" && isTheCoercionOfZod(member.holder);
}

function bareNumberVisitor(context: Context) {
  return {
    TSNumberKeyword(node: ESTree.TSNumberKeyword) {
      if (picksTheItemsOfAType(node)) return;
      if (node.parent.type === "TSTemplateLiteralType") return;
      context.report({
        node,
        message:
          "Do not write the type number here. Give the number its kind with code-checks/values, and take a kind where a number is taken.",
      });
    },
  };
}

function schemaOfABareNumberVisitor(context: Context) {
  return {
    CallExpression(node: ESTree.CallExpression) {
      if (!isASchemaOfANumber(node.callee)) return;
      context.report({
        node,
        message:
          "Do not write a schema of a bare number here. Use a schema that gives the number its kind.",
      });
    },
  };
}

const schemasOfAText = new Set([
  "string",
  "coerce.string",
  "email",
  "guid",
  "uuid",
  "uuidv4",
  "uuidv6",
  "uuidv7",
  "url",
  "httpUrl",
  "emoji",
  "nanoid",
  "cuid",
  "cuid2",
  "ulid",
  "xid",
  "ksuid",
  "ipv4",
  "mac",
  "ipv6",
  "cidrv4",
  "cidrv6",
  "base64",
  "base64url",
  "e164",
  "creditCard",
  "iban",
  "jwt",
  "stringFormat",
  "hostname",
  "hex",
  "currencyCode",
  "hash",
  "iso.date",
  "iso.datetime",
  "iso.time",
  "iso.duration",
]);

function isASchemaOfAText(callee: ESTree.Node) {
  const member = memberOf(callee);
  if (member === undefined) return false;
  if (isTheName(member.holder, "z")) return schemasOfAText.has(member.name);
  const group = memberOf(member.holder);
  if (group === undefined || !isTheName(group.holder, "z")) return false;
  return schemasOfAText.has(`${group.name}.${member.name}`);
}

function callThatFollows(call: ESTree.CallExpression) {
  const member = call.parent;
  if (member.type !== "MemberExpression" || member.object !== call)
    return undefined;
  const next = member.parent;
  if (next.type !== "CallExpression" || next.callee !== member)
    return undefined;
  return next;
}

function refinesWithIs({ callee, arguments: [check] }: ESTree.CallExpression) {
  return (
    memberOf(callee)?.name === "refine" &&
    check !== undefined &&
    memberOf(check)?.name === "is"
  );
}

function isGivenAKind(call: ESTree.CallExpression) {
  const next = callThatFollows(call);
  if (next === undefined) return false;
  if (refinesWithIs(next)) return true;
  return isGivenAKind(next);
}

function schemaOfABareTextVisitor(context: Context) {
  return {
    CallExpression(node: ESTree.CallExpression) {
      if (!isASchemaOfAText(node.callee) || isGivenAKind(node)) return;
      context.report({
        node,
        message:
          "Do not write a schema of a bare text here. Give the text its kind with refine and the is of a kind made with code-checks/values.",
      });
    },
  };
}

const readingsInTheZoneOfTheComputer = new Set([
  "getFullYear",
  "getMonth",
  "getDate",
  "getDay",
  "getHours",
  "getMinutes",
  "getTimezoneOffset",
  "setFullYear",
  "setMonth",
  "setDate",
  "setHours",
  "setMinutes",
  "toDateString",
  "toTimeString",
]);

const writersOfATime = new Set(["toLocaleDateString", "toLocaleTimeString"]);

const cutsOfAText = new Set(["slice", "substring", "split"]);

function isANewDate(node: ESTree.Node) {
  return node.type === "NewExpression" && isTheName(node.callee, "Date");
}

function writesATime(callee: ESTree.Node) {
  const member = memberOf(callee);
  if (member === undefined) return false;
  if (writersOfATime.has(member.name)) return true;
  return member.name === "toLocaleString" && isANewDate(member.holder);
}

function isTheFormatOfATime(callee: ESTree.Node) {
  const member = memberOf(callee);
  return (
    member !== undefined &&
    member.name === "DateTimeFormat" &&
    isTheName(member.holder, "Intl")
  );
}

function canNameAZone(options: ESTree.Argument | undefined) {
  if (options === undefined) return false;
  if (options.type !== "ObjectExpression") return true;
  return options.properties.some(
    (property) =>
      property.type === "SpreadElement" || nameOfKey(property) === "timeZone",
  );
}

function isCutOutOfAnInstant(callee: ESTree.Node) {
  const member = memberOf(callee);
  return (
    member !== undefined &&
    cutsOfAText.has(member.name) &&
    member.holder.type === "CallExpression" &&
    memberOf(member.holder.callee)?.name === "toISOString"
  );
}

function asksForTheZone(format: ESTree.Node) {
  return (
    format.parent !== null &&
    memberOf(format.parent)?.name === "resolvedOptions"
  );
}

function timeWithoutAZoneVisitor(context: Context) {
  const report = (node: ESTree.Node) =>
    context.report({
      node,
      message:
        "This day or hour is of a time zone that the code does not name. Take it with code-checks/values/zones, or name the zone as timeZone.",
    });
  const reportAFormat = (
    node: ESTree.CallExpression | ESTree.NewExpression,
  ) => {
    if (
      isTheFormatOfATime(node.callee) &&
      !canNameAZone(node.arguments[1]) &&
      !asksForTheZone(node)
    )
      report(node);
  };
  return {
    CallExpression(node: ESTree.CallExpression) {
      reportAFormat(node);
      const name = memberOf(node.callee)?.name;
      if (
        (name !== undefined && readingsInTheZoneOfTheComputer.has(name)) ||
        isCutOutOfAnInstant(node.callee) ||
        (writesATime(node.callee) && !canNameAZone(node.arguments[1]))
      )
        report(node);
    },
    NewExpression(node: ESTree.NewExpression) {
      reportAFormat(node);
      if (isANewDate(node) && node.arguments.length > 1) report(node);
    },
  };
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
    "no-shape-written-twice": { create: shapeVisitor },
    "no-literal-union-in-a-parameter": { create: unionVisitor },
    "no-widened-template": { create: templateVisitor },
    "no-bare-number": { create: bareNumberVisitor },
    "no-schema-of-a-bare-number": { create: schemaOfABareNumberVisitor },
    "no-schema-of-a-bare-text": { create: schemaOfABareTextVisitor },
    "no-time-without-a-zone": { create: timeWithoutAZoneVisitor },
  },
} satisfies Plugin;

export default plugin;
