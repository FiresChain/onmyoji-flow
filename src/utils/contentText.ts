import Delta from "quill-delta";
import type { NodeProperties } from "@/ts/schema";

type ContentText = NonNullable<NodeProperties["text"]>;
type TextRun = { value: string; marks: Element[]; embed?: Element };
type TextLine = {
  blocks: Element[];
  runs: TextRun[];
  softBreak?: Element;
};
type TextPosition = { line: TextLine; marks: Element[]; nextLine?: TextLine };

const blockTags = "p,div,h1,h2,h3,h4,h5,h6,li,ul,ol,blockquote,pre";
const quillEmbeds = "img,iframe,video,.ql-formula";
const last = <T>(items: T[]) => items[items.length - 1];

function parseLines(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const lines: TextLine[] = [];
  let current: TextLine | undefined;

  function startLine(blocks: Element[], softBreak?: Element) {
    current = { blocks, runs: [], softBreak };
    lines.push(current);
    return current;
  }

  function visit(parent: ParentNode, blocks: Element[], marks: Element[]) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const value = node.textContent ?? "";
        if (
          !value ||
          (/^[\t\r\n ]*\n[\t\r\n ]*$/.test(value) &&
            Array.from(parent.children).some((child) =>
              child.matches(blockTags),
            ))
        )
          continue;
        (current ?? startLine(blocks)).runs.push({ value, marks });
      } else if (node instanceof Element && node.matches(blockTags)) {
        const first = lines.length;
        current = undefined;
        const path = [...blocks, node];
        visit(node, path, []);
        if (first === lines.length) startLine(path);
        current = undefined;
      } else if (node instanceof Element && node.localName === "br") {
        const line = current ?? startLine(blocks);
        const block = last(blocks);
        if (
          block &&
          parent.childNodes.length === 1 &&
          !line.runs.length &&
          !line.softBreak &&
          block.querySelectorAll("br").length === 1 &&
          !block.textContent
        ) {
          line.runs.push({ value: "", marks });
        } else {
          startLine(blocks, node);
        }
      } else if (node instanceof Element && node.matches(quillEmbeds)) {
        (current ?? startLine(blocks)).runs.push({
          value: "",
          marks,
          embed: node,
        });
      } else if (node instanceof Element) {
        visit(node, blocks, [...marks, node]);
      }
    }
  }

  visit(template.content, [], []);
  if (!lines.length) startLine([]);
  return lines;
}

function textOf(lines: TextLine[]) {
  return lines
    .map((line) => line.runs.map(({ value }) => value).join(""))
    .join("\n");
}

export function readContentText(text: NodeProperties["text"]): string {
  return text?.rich ? textOf(parseLines(text.content)) : (text?.content ?? "");
}

function sourcePositions(lines: TextLine[]) {
  const positions: TextPosition[] = [];
  const embeds: { index: number; position: TextPosition; node: Element }[] = [];
  lines.forEach((line, i) => {
    for (const { value, marks, embed } of line.runs) {
      const position = { line, marks };
      if (embed)
        embeds.push({ index: positions.length, position, node: embed });
      for (let j = 0; j < value.length; j++) positions.push(position);
    }
    const nextLine = lines[i + 1];
    if (nextLine) positions.push({ line, marks: [], nextLine });
  });
  return { positions, embeds };
}

function replaceLines(lines: TextLine[], original: string, value: string) {
  // Keep soft breaks inside an existing run. Converting one styled
  // paragraph into several paragraphs changes spacing in authored guides.
  const [only] = lines;
  if (
    lines.length === 1 &&
    only.runs.length === 1 &&
    !only.runs[0].embed &&
    !only.blocks.some((block) => block.localName === "li") &&
    value.trim()
  ) {
    return [{ ...only, runs: [{ ...only.runs[0], value }] }];
  }
  const { positions, embeds } = sourcePositions(lines);
  const ops = new Delta().insert(original).diff(new Delta().insert(value)).ops;
  const result: TextLine[] = [];
  let offset = 0;
  let nextEmbed = 0;
  let fallback = lines[0];
  let line: TextLine | undefined;

  function append(value: string, position?: TextPosition, embed?: Element) {
    const source = position?.line ?? fallback;
    if (!line) {
      line = { ...source, runs: [] };
      result.push(line);
    }
    if (value === "\n") {
      fallback = position?.nextLine ?? source;
      if (!line.runs.length)
        line.runs.push({ value: "", marks: source.runs[0]?.marks ?? [] });
      line = undefined;
      return;
    }
    const marks = position?.marks ?? source.runs[0]?.marks ?? [];
    const previous = last(line.runs);
    if (!embed && !previous?.embed && previous?.marks === marks)
      previous.value += value;
    else line.runs.push({ value, marks, embed });
  }

  function preserveEmbeds(through: number) {
    while (embeds[nextEmbed]?.index <= through) {
      const { position, node } = embeds[nextEmbed++];
      append("", position, node);
    }
  }

  function keep(length: number) {
    for (const char of original.slice(offset, offset + length)) {
      preserveEmbeds(offset);
      append(char, positions[offset]);
      offset += char.length;
    }
  }

  ops.forEach(({ retain, insert, delete: removed }, i) => {
    if (typeof retain === "number") {
      keep(retain);
    } else if (typeof insert === "string") {
      // A replacement spans the styles of the characters it replaces. A pure
      // insertion inherits the preceding character, or the next at line start.
      const replaced: number[] = [];
      let index = offset;
      for (const char of original.slice(
        offset,
        offset + (ops[i + 1]?.delete ?? 0),
      )) {
        replaced.push(index);
        index += char.length;
      }
      const left = positions[offset - 1];
      const adjacent = left?.nextLine
        ? positions[offset]
        : (left ?? positions[offset]);
      const chars = Array.from(insert);
      chars.forEach((char, j) => {
        const former =
          replaced[Math.floor((j * replaced.length) / chars.length)];
        if (former !== undefined) preserveEmbeds(former);
        const position = former === undefined ? adjacent : positions[former];
        append(
          char,
          char === "\n" || !position?.nextLine ? position : undefined,
        );
      });
    } else {
      offset += removed ?? 0;
      preserveEmbeds(offset - 1);
    }
  });
  keep(original.length - offset);
  preserveEmbeds(offset);

  if (!line) {
    result.push({
      ...fallback,
      runs: [{ value: "", marks: fallback.runs[0]?.marks ?? [] }],
    });
  }
  return result;
}

function sharedPath(left: Element[], right: Element[]) {
  let count = 0;
  while (count < left.length && left[count] === right[count]) count++;
  return count;
}

function breakWithinBlock(previous?: TextLine, line?: TextLine) {
  if (
    previous?.blocks === line?.blocks &&
    previous?.softBreak !== line?.softBreak &&
    (previous?.runs.some(({ value, embed }) => value || embed) ||
      line?.runs.some(({ value, embed }) => value || embed))
  )
    return line?.softBreak;
}

function renderLines(lines: TextLine[]) {
  const host = document.createElement("template");
  let previous: TextLine | undefined;
  let containers: ParentNode[] = [host.content];

  lines.forEach((line, index) => {
    const sameBlocks = sharedPath(previous?.blocks ?? [], line.blocks);
    const softBreak = breakWithinBlock(previous, line);
    if (softBreak) {
      last(containers).appendChild(softBreak.cloneNode());
    } else if (previous && !previous.blocks.length && !line.blocks.length) {
      host.content.append(document.createElement("br"));
    }

    const sharedBlocks = softBreak
      ? sameBlocks
      : Math.min(sameBlocks, Math.max(0, line.blocks.length - 1));
    containers = containers.slice(0, sharedBlocks + 1);
    for (const original of line.blocks.slice(sharedBlocks)) {
      const block = original.cloneNode() as Element;
      last(containers).appendChild(block);
      containers.push(block);
    }

    const emptyRoot =
      !line.blocks.length &&
      lines.length === 1 &&
      line.runs.every(({ value, embed }) => !value && !embed);
    const standaloneBlock =
      line.blocks.length &&
      !softBreak &&
      !breakWithinBlock(line, lines[index + 1]);
    const container = emptyRoot
      ? host.content.appendChild(document.createElement("p"))
      : last(containers);
    let priorMarks: Element[] = [];
    let inline: ParentNode[] = [container];
    for (const { value, marks, embed } of line.runs) {
      const shared = sharedPath(priorMarks, marks);
      inline = inline.slice(0, shared + 1);
      for (const original of marks.slice(shared)) {
        const mark = original.cloneNode() as Element;
        last(inline).appendChild(mark);
        inline.push(mark);
      }
      if (embed) last(inline).append(embed.cloneNode(true));
      else if (value) {
        const parent = last(inline);
        value.split("\n").forEach((part, index) => {
          if (index) parent.append(document.createElement("br"));
          parent.append(part);
        });
      } else if (emptyRoot || standaloneBlock)
        last(inline).append(document.createElement("br"));
      priorMarks = marks;
    }
    previous = line;
  });
  return host.innerHTML;
}

export function replaceContentText(
  text: ContentText,
  value: string,
): ContentText {
  if (!text.rich) return { ...text, content: value, rich: false };
  const lines = parseLines(text.content);
  const original = textOf(lines);
  const normalized = value.replace(/\r\n?/g, "\n");
  if (original === normalized) return text;
  return {
    ...text,
    content: renderLines(replaceLines(lines, original, normalized)),
  };
}
