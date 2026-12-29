import { describe, expect, it } from "vitest";
import { readContentText, replaceContentText } from "@/utils/contentText";

function render(content: string) {
  const host = document.createElement("template");
  host.innerHTML = content;
  return host.content;
}

describe("content workspace text editing", () => {
  it("keeps individual inline styles across multiple edits and escapes typed markup", () => {
    const text = {
      rich: true,
      content:
        '<p class="ql-align-center">开局 <img src="/icon.png"><strong style="font-size: 26px">火🔥</strong> / <em style="color: red">水</em> 收尾</p>',
    };
    const input = "开局 雷⚡ / 风 收尾 <img src=x> &";
    const edited = replaceContentText(text, input);
    const html = render(edited.content);

    expect(readContentText(edited)).toBe(input);
    expect(html.querySelector("p")?.className).toBe("ql-align-center");
    expect(html.querySelector("strong")?.textContent).toBe("雷⚡");
    expect(html.querySelector("strong")?.style.fontSize).toBe("26px");
    expect(html.querySelector("em")?.textContent).toBe("风");
    expect(html.querySelector("em")?.style.color).toBe("red");
    expect(
      html.querySelector("strong")?.previousElementSibling?.localName,
    ).toBe("img");
    expect(
      Array.from(html.querySelectorAll("img"), (img) =>
        img.getAttribute("src"),
      ),
    ).toEqual(["/icon.png"]);
  });

  it("keeps block formats and blank lines when the prose gains a paragraph", () => {
    const text = {
      rich: true,
      content:
        '<h2 class="ql-align-center">配置</h2><p><br></p><ol><li><em>先手</em></li><li><strong>后手</strong></li></ol>',
    };
    expect(readContentText(text)).toBe("配置\n\n先手\n后手");
    const input = "新配置\r\n\r\n抢先手\r\n备选\r\n后手";
    const edited = replaceContentText(text, input);
    const html = render(edited.content);

    expect(readContentText(edited), edited.content).toBe(
      input.replaceAll("\r\n", "\n"),
    );
    expect(html.querySelector("h2.ql-align-center")?.textContent).toBe(
      "新配置",
    );
    expect(html.querySelector("ol em")?.textContent).toBe("抢先手");
    expect(html.querySelector("ol li:last-child strong")?.textContent).toBe(
      "后手",
    );
    expect(html.querySelectorAll("ol li")).toHaveLength(3);
  });

  it("keeps formatting through clearing and refilling a rich text box", () => {
    const text = {
      rich: true,
      content:
        '<p class="ql-align-right"><strong style="font-size: 30px">题目</strong></p>',
    };
    const cleared = replaceContentText(text, "");
    expect(readContentText(cleared)).toBe("");

    const edited = replaceContentText(cleared, "新题目");
    const html = render(edited.content);
    expect(html.querySelector("p")?.className).toBe("ql-align-right");
    expect(html.querySelector("strong")?.style.fontSize).toBe("30px");
    expect(readContentText(edited)).toBe("新题目");
  });

  it("preserves soft line breaks in a generated text box after clearing a line", () => {
    const text = {
      rich: true,
      content:
        '<p style="color: red">备选<br><strong>次选</strong><br>最后</p>',
    };
    const edited = replaceContentText(text, "\n次选\n最后");
    const html = render(edited.content);
    expect(readContentText(edited)).toBe("\n次选\n最后");
    expect(html.querySelectorAll("p")).toHaveLength(1);
    expect(html.querySelector("p")?.style.color).toBe("red");
    expect(html.querySelector("strong")?.textContent).toBe("次选");
  });

  it("treats markup and entity sequences in plain canvas text as literal text", () => {
    const text = { content: "<示例>&amp;" };
    expect(readContentText(text)).toBe(text.content);
    const edited = replaceContentText(text, "<新标题>\nA & B 👋");
    expect(edited.rich).toBe(false);
    expect(readContentText(edited)).toBe("<新标题>\nA & B 👋");
  });
});
