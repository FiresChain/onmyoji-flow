import type { NodeProperties } from "@/ts/schema";

type TextRun = { value: string; marks: Element[]; embed?: Element };
type TextLine = {
  blocks: Element[];
  runs: TextRun[];
  softBreak?: Element;
};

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
