import { getKnex, initDatabase, runMigrations } from "@vepr/orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  getDefaultLocale,
  getLocale,
  setFallbackLocale,
  setLocale,
} from "../src/locale/manager.js";
import { translatableMigrations } from "../src/migrations/index.js";
import { TranslatableModel } from "../src/Translatable.js";
import { Translation } from "../src/Translation.js";

interface ArticleAttributes {
  id: string;
  slug: string;
  createdAt?: Date;
  updatedAt?: Date;
}

class Article extends TranslatableModel<ArticleAttributes> {
  static override table = "articles";
  static override morphAlias = "article";
  static override translatable = ["title", "content"];
}

describe("@vepr/translatable", () => {
  beforeAll(async () => {
    const db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    // Create articles table for testing
    await db.schema.createTable("articles", (table: any) => {
      table.string("id").primary();
      table.string("slug").notNullable();
      table.timestamps(true, true);
    });

    // Run translatable migrations using migration runner
    await runMigrations("translatable", translatableMigrations);
  });

  beforeEach(() => {
    setLocale("en");
    setFallbackLocale("en");
  });

  afterAll(async () => {
    const db = getKnex();
    await db.destroy();
  });

  it("manages locale state correctly", () => {
    expect(getDefaultLocale()).toBe("en");
    expect(getLocale()).toBe("en");

    setLocale("pl");
    expect(getLocale()).toBe("pl");

    setLocale("de");
    expect(getLocale()).toBe("de");
  });

  it("saves and retrieves polymorphic translations", async () => {
    const article = new Article();
    article.id = "art-1";
    article.slug = "first-post";
    article.setTranslation("title", "en", "Welcome to Vepr");
    article.setTranslation("title", "pl", "Witaj w Vepr");
    article.setTranslation("content", "en", "Vepr is modern framework");
    article.setTranslation("content", "pl", "Vepr to nowoczesny framework");

    await article.save();

    // Verify stored translations in database
    const translations = await Translation.query()
      .where("translatableId", "art-1")
      .get();
    expect(translations.length).toBe(4);

    // Fetch article back from database
    const loaded = await Article.find("art-1");
    expect(loaded).not.toBeNull();

    expect(loaded?.getTranslation("title", "en")).toBe("Welcome to Vepr");
    expect(loaded?.getTranslation("title", "pl")).toBe("Witaj w Vepr");
    expect(loaded?.getTranslation("content", "en")).toBe(
      "Vepr is modern framework",
    );
    expect(loaded?.getTranslation("content", "pl")).toBe(
      "Vepr to nowoczesny framework",
    );
  });

  it("respects active locale and fallbacks", async () => {
    const article = await Article.find("art-1");
    expect(article).not.toBeNull();

    setLocale("pl");
    expect(article?.getTranslation("title")).toBe("Witaj w Vepr");

    setLocale("en");
    expect(article?.getTranslation("title")).toBe("Welcome to Vepr");

    // When translation is missing in German, fallback to English
    setLocale("de");
    setFallbackLocale("en");
    expect(article?.getTranslation("title")).toBe("Welcome to Vepr");
  });

  it("supports query builder whereTranslation filter", async () => {
    const results = await Article.query()
      .whereTranslation("title", "Witaj w Vepr", "pl")
      .get();

    expect(results.length).toBe(1);
    expect(results[0].id).toBe("art-1");

    const emptyResults = await Article.query()
      .whereTranslation("title", "Nonexistent", "pl")
      .get();
    expect(emptyResults.length).toBe(0);
  });
});
