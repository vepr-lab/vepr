import { getKnex, initDatabase, MorphMap, runMigrations } from "@vepr/orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Comment } from "../src/Comment.js";
import { CommentableModel } from "../src/Commentable.js";
import { commentableMigrations } from "../src/migrations/index.js";

interface TopicAttributes {
  id: string;
  title: string;
  createdAt?: Date;
  updatedAt?: Date;
}

class Topic extends CommentableModel<TopicAttributes> {
  static override table = "topics";
  static override morphAlias = "topic";
}

describe("@vepr/commentable moderation filtering", () => {
  beforeAll(async () => {
    const db = initDatabase({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });

    await db.schema.createTable("topics", (table: any) => {
      table.string("id").primary();
      table.string("title").notNullable();
      table.timestamps(true, true);
    });

    await runMigrations("commentable", commentableMigrations);
    MorphMap.register({ topic: Topic, comment: Comment });
  });

  afterAll(async () => {
    await getKnex().destroy();
  });

  it("excludes pending comments from approvedComments()", async () => {
    const topic = new Topic();
    topic.id = "topic-1";
    topic.title = "Moderation Rules";
    await topic.save();

    await topic.addComment({
      content: "Approved note",
      authorName: "Alice",
      status: "approved",
    });
    await topic.addComment({
      content: "Pending review",
      authorName: "Bob",
      status: "pending",
    });

    const all = await topic.comments().get();
    const approved = await topic.approvedComments();

    expect(all.length).toBe(2);
    expect(approved.length).toBe(1);
    expect(approved[0].getAttribute("content")).toBe("Approved note");
  });
});
