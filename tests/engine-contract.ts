// What the engine gives out, as text: the events, the actions, the questions it waits an answer to, the state and the
// hints a screen reads. Read from the sources of src/engine (types without their comments), one field or variant a line,
// so a change shows as a short difference. Used by engine-contract.test.ts.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';

const ENGINE = join(process.cwd(), 'src/engine');

type Declared = ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.FunctionDeclaration | ts.VariableDeclaration;
interface Source { file: ts.SourceFile; own: Map<string, Declared>; from: Map<string, { path: string; name: string }>; exported: string[] }

const sources = new Map<string, Source>();
const printer = ts.createPrinter({ removeComments: true });

function source(path: string): Source {
  const known = sources.get(path);
  if (known) return known;
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true);
  const s: Source = { file, own: new Map(), from: new Map(), exported: [] };
  sources.set(path, s);
  const isExported = (st: ts.Statement) => ts.canHaveModifiers(st) && !!ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  for (const st of file.statements) {
    if (ts.isVariableStatement(st))
      for (const v of st.declarationList.declarations) {
        s.own.set(v.name.getText(), v);
        if (isExported(st)) s.exported.push(v.name.getText());
      }
    if ((ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st) || ts.isFunctionDeclaration(st)) && st.name) {
      s.own.set(st.name.text, st);
      if (ts.isFunctionDeclaration(st) && isExported(st)) s.exported.push(st.name.text);
    }
    const names = ts.isImportDeclaration(st) ? st.importClause?.namedBindings : ts.isExportDeclaration(st) ? st.exportClause : undefined;
    const module = ts.isImportDeclaration(st) || ts.isExportDeclaration(st) ? st.moduleSpecifier : undefined;
    if (!names || !module || !ts.isStringLiteral(module) || !module.text.startsWith('.') || module.text.endsWith('.json')) continue;
    if (!ts.isNamedImports(names) && !ts.isNamedExports(names)) continue;
    for (const n of names.elements) {
      s.from.set(n.name.text, { path: join(dirname(path), `${module.text}.ts`), name: (n.propertyName ?? n.name).text });
      if (ts.isExportDeclaration(st) && !st.isTypeOnly && !n.isTypeOnly) s.exported.push(n.name.text);
    }
  }
  return s;
}

/** Where a name used in a file is declared; null — a name of the language, a parameter of a type, a constant. */
function find(path: string, name: string): { path: string; name: string; node: Declared } | null {
  const s = source(path);
  const node = s.own.get(name);
  if (node) return { path, name, node };
  const from = s.from.get(name);
  return from ? find(from.path, from.name) : null;
}

const text = (node: ts.Node, file: ts.SourceFile) => printer.printNode(ts.EmitHint.Unspecified, node, file).replace(/\s+/g, ' ').trim();

/** `limit = 3` is a number: the only parameters without a type are those with a plain default. */
function typeOfDefault(name: string, p: ts.ParameterDeclaration): string {
  const kind = p.initializer?.kind;
  if (kind === ts.SyntaxKind.TrueKeyword || kind === ts.SyntaxKind.FalseKeyword) return 'boolean';
  if (kind === ts.SyntaxKind.NumericLiteral) return 'number';
  if (kind === ts.SyntaxKind.StringLiteral) return 'string';
  throw new Error(`${name}: напишите тип параметра, иначе договор его не видит`);
}

function print(node: Declared, file: ts.SourceFile): string {
  const generic = !ts.isVariableDeclaration(node) && node.typeParameters ? `<${node.typeParameters.map((p) => text(p, file)).join(', ')}>` : '';
  if (ts.isVariableDeclaration(node) && !(node.initializer && ts.isArrowFunction(node.initializer))) return `${text(node.name, file)} = ${node.initializer ? text(node.initializer, file) : ''}`;
  if (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) {
    const name = node.name!.getText();
    const f = ts.isFunctionDeclaration(node) ? node : (node.initializer as ts.ArrowFunction);
    // a short arrow without a written type: its whole text is the contract
    if (!f.type && ts.isArrowFunction(f)) return `${name} = ${text(f, file)}`;
    if (!f.type) throw new Error(`${name}: напишите тип результата, иначе договор его не видит`);
    // a default value is the engine's own business: outside only «may be left out» matters
    const params = f.parameters.map((p) => `${p.dotDotDotToken ? '...' : ''}${text(p.name, file)}${p.questionToken || p.initializer ? '?' : ''}: ${p.type ? text(p.type, file) : typeOfDefault(name, p)}`);
    return `${name}${generic}(${params.join(', ')}): ${text(f.type, file)}`;
  }
  if (ts.isInterfaceDeclaration(node)) {
    const base = node.heritageClauses ? ` ${node.heritageClauses.map((h) => text(h, file)).join(' ')}` : '';
    return [`${node.name.text}${generic}${base}`, ...node.members.map((m) => `  ${text(m, file).replace(/;$/, '')}`)].join('\n');
  }
  const variants = ts.isUnionTypeNode(node.type) ? node.type.types.map((t) => `  | ${text(t, file)}`) : [`  = ${text(node.type, file)}`];
  return [`${node.name.text}${generic}`, ...variants].join('\n');
}

export interface Part {
  title: string;
  /** Types, functions and constants of a file by name, or every function and constant it exports (`all`). */
  take: { file: string; names?: string[]; all?: true }[];
}

/** The text of the contract. `closed` — types named but not opened: they are not what the engine gives out. */
export function contract(parts: Part[], closed: string[]): string {
  /** Name → the file it is declared in; the text names a type only by its name, so two of one name would hide each other. */
  const done = new Map<string, string>(closed.map((name) => [name, '']));
  const queue: { path: string; name: string; node: Declared }[] = [];
  const add = (path: string, name: string) => {
    const d = find(path, name);
    if (!d) return;
    const known = done.get(d.name);
    if (known && known !== d.path) throw new Error(`«${d.name}» есть и в ${known}, и в ${d.path}: в договоре их не различить`);
    if (known !== undefined) return;
    done.set(d.name, d.path);
    queue.push(d);
  };
  const reach = (path: string, node: ts.Node) => {
    const visit = (n: ts.Node): void => {
      if (ts.isBlock(n)) return;
      if (ts.isTypeReferenceNode(n) && ts.isIdentifier(n.typeName)) add(path, n.typeName.text);
      if (ts.isExpressionWithTypeArguments(n) && ts.isIdentifier(n.expression)) add(path, n.expression.text);
      ts.forEachChild(n, visit);
    };
    ts.forEachChild(node, visit);
  };
  const out: string[] = [];
  for (const part of parts) {
    out.push(`# ${part.title}`);
    for (const t of part.take) {
      const path = join(ENGINE, t.file);
      if (t.all) out.push(`## ${t.file}`);
      for (const name of t.names ?? source(path).exported) {
        const d = find(path, name);
        if (!d) throw new Error(`${t.file}: нет «${name}»`);
        done.set(d.name, d.path);
        out.push(print(d.node, source(d.path).file));
        reach(d.path, d.node);
      }
    }
    out.push('');
  }
  const rest: { key: string; text: string }[] = [];
  for (let d = queue.shift(); d; d = queue.shift()) {
    if (ts.isFunctionDeclaration(d.node) || ts.isVariableDeclaration(d.node)) continue;
    // a type may be named by an earlier part and printed by a later one
    if (parts.some((p) => p.take.some((t) => t.names?.includes(d!.name)))) continue;
    rest.push({ key: d.name, text: `${print(d.node, source(d.path).file)}` });
    reach(d.path, d.node);
  }
  out.push('# Из чего они состоят', ...rest.sort((a, b) => (a.key < b.key ? -1 : 1)).map((r) => r.text), '');
  return out.join('\n');
}

export interface Shape { required: string[]; optional: string[] }

/** The fields of `{ … }`, of a named interface, or of both joined with `&`. */
function members(path: string, t: ts.TypeNode): ts.TypeElement[] {
  if (ts.isParenthesizedTypeNode(t)) return members(path, t.type);
  if (ts.isIntersectionTypeNode(t)) return t.types.flatMap((x) => members(path, x));
  if (ts.isTypeLiteralNode(t)) return [...t.members];
  const d = ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName) ? find(path, t.typeName.text) : null;
  if (!d || !ts.isInterfaceDeclaration(d.node)) throw new Error(`не понимаю вариант ${t.getText()}`);
  return [...d.node.members];
}

/** The kinds of objects the engine makes somewhere: every `{ type: 'sunk', … }` of its sources. */
export function made(): Set<string> {
  const out = new Set<string>();
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAssignment(n) && n.name.getText() === 'type' && ts.isStringLiteral(n.initializer)) out.add(n.initializer.text);
    ts.forEachChild(n, visit);
  };
  for (const f of readdirSync(ENGINE)) if (f.endsWith('.ts')) visit(source(join(ENGINE, f)).file);
  return out;
}

/** The words the engine puts into a field that the types leave as any text: `{ type: 'seaEffect', key: 'fort' }`. */
export function words(type: string, field: string): string[] {
  const out = new Set<string>();
  const literals = (n: ts.Node): void => {
    if (ts.isConditionalExpression(n)) return [n.whenTrue, n.whenFalse].forEach(literals);
    if (ts.isStringLiteral(n)) out.add(n.text);
  };
  const visit = (n: ts.Node): void => {
    if (ts.isObjectLiteralExpression(n)) {
      const value = (name: string) => n.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer;
      const kind = value('type');
      const word = value(field);
      if (kind && ts.isStringLiteral(kind) && kind.text === type && word) literals(word);
    }
    ts.forEachChild(n, visit);
  };
  for (const f of readdirSync(ENGINE)) if (f.endsWith('.ts')) visit(source(join(ENGINE, f)).file);
  return [...out].sort();
}

/** The variants of a union by their `type`, with their fields. */
export function variants(file: string, name: string): Map<string, Shape> {
  const d = find(join(ENGINE, file), name);
  if (!d || !ts.isTypeAliasDeclaration(d.node) || !ts.isUnionTypeNode(d.node.type)) throw new Error(`${file}: «${name}» — не перечень`);
  const out = new Map<string, Shape>();
  for (const t of d.node.type.types) {
    const fields = members(d.path, t).filter(ts.isPropertySignature).map((m) => ({ name: (m.name as ts.Identifier).text, optional: !!m.questionToken, type: m.type }));
    const kind = fields.find((f) => f.name === 'type')?.type;
    if (!kind || !ts.isLiteralTypeNode(kind) || !ts.isStringLiteral(kind.literal)) throw new Error(`${name}: вариант без type`);
    const before = out.get(kind.literal.text);
    if (before) throw new Error(`${name}: «${kind.literal.text}» дважды`);
    out.set(kind.literal.text, { required: fields.filter((f) => !f.optional).map((f) => f.name), optional: fields.filter((f) => f.optional).map((f) => f.name) });
  }
  return out;
}
