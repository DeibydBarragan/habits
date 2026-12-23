// @vitest-environment jsdom
import { it, expect } from "vitest";
import { virtual } from "@guidepup/virtual-screen-reader";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportChart } from "../components/report-chart";
import { SearchableSelect } from "../components/searchable-select";
import { LanguageProvider } from "../components/language";

it.each(["es", "en"] as const)(
  "el lector anuncia el selector y los datos del gráfico en %s",
  async (lang) => {
    const label = lang === "es" ? "Categoría" : "Category";
    document.body.innerHTML = renderToStaticMarkup(
      <LanguageProvider lang={lang}>
        <SearchableSelect
          label={label}
          options={[{ id: "1", label: "Demo" }]}
          value="1"
          onChange={() => {}}
        />
        <ReportChart view="pie" activeDone={3} activeTotal={4} activePct={75} activeColor="#2563EB" />
      </LanguageProvider>,
    );
    await virtual.start({ container: document.body });
    try {
      for (let i = 0; i < 60 && (await virtual.lastSpokenPhrase()) !== "end of document"; i++)
        await virtual.next();
      const spoken = (await virtual.spokenPhraseLog()).join(" ");
      expect(spoken).toContain(label + ", Demo");
      expect(spoken).toContain("3/4 (75%)");
    } finally {
      await virtual.stop();
      document.body.replaceChildren();
    }
  },
);
