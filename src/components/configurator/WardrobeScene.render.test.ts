import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WardrobeScene } from "./WardrobeScene";
import { defaultWardrobe } from "@/lib/configurator/defaults";

function render(selectedId: string | null): string {
  return renderToStaticMarkup(
    createElement(WardrobeScene, {
      config: defaultWardrobe(),
      selectedId,
      onSelect: () => {},
    } as never),
  );
}

describe("WardrobeScene — выбор секции", () => {
  it("секции размечены data-module-id для клика по свободной области", () => {
    const config = defaultWardrobe();
    const markup = render(config.sections[0].id);
    for (const section of config.sections) {
      expect(markup).toContain(`data-module-id="${section.id}"`);
    }
  });

  it("selectedId=null не рисует рамку выделения", () => {
    const markup = render(null);
    expect(markup).not.toContain("module-selection");
    expect(markup).not.toContain("NaN");
  });

  it("выбранная секция получает рамку выделения", () => {
    const config = defaultWardrobe();
    const markup = render(config.sections[1].id);
    expect(markup).toContain("module-selection");
    expect(markup).not.toContain("NaN");
  });
});
