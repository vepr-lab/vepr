import {
  AuthService,
  getUserFromEmail,
  setUserAsEmailVerifiedIfEmailMatches,
} from "@vepr/auth";
import { app } from "@vepr/core";
import { Seeder } from "@vepr/orm";
import { Article } from "@/lib/models/Article";

const DEMO_AUTHOR = {
  username: "admin",
  email: "admin@vepr.eu",
  password: "Password123!",
};

const SEED_ARTICLES = [
  {
    title: "Welcome to Vepr Micro-Blog",
    slug: "welcome-to-vepr-micro-blog",
    excerpt:
      "A modular TypeScript starter powered by @vepr/core, @vepr/orm, and @vepr/auth.",
    content:
      "This starter demonstrates how Clean Architecture and Active Record ORM fit naturally into Next.js App Router.\n\nSign in to /panel to create, edit, publish, or unpublish articles in real time.",
    published: true,
  },
  {
    title: "Composable Migrations and Seeders",
    slug: "composable-migrations-and-seeders",
    excerpt:
      "Define schema migrations and idempotent database seeders with @vepr/orm.",
    content:
      "Application migrations are registered directly in lib/vepr.ts using .withMigrations([...]).\n\nDatabase seeders extend the Seeder base class and can be executed safely multiple times via bun run db:seed.",
    published: true,
  },
  {
    title: "Draft: Upcoming RBAC and Queues Integration",
    slug: "draft-upcoming-rbac-and-queues",
    excerpt: "Internal draft visible only to the author inside /panel.",
    content:
      "Unpublished articles remain hidden from the public feed on / and can be previewed or published by their author at any time.",
    published: false,
  },
];

export class DatabaseSeeder extends Seeder {
  async run(): Promise<void> {
    let author = await getUserFromEmail(DEMO_AUTHOR.email);

    if (!author) {
      const authService = await app(AuthService);
      const res = await authService.signUp({
        ...DEMO_AUTHOR,
        terms: true,
      });
      if (res.status === "SUCCESS" && res.user) {
        author = res.user;
        await setUserAsEmailVerifiedIfEmailMatches(
          author.id,
          DEMO_AUTHOR.email,
        );
      }
    }

    if (!author) {
      throw new Error("Could not resolve demo author for seeding.");
    }

    for (const item of SEED_ARTICLES) {
      const existing = await Article.where("slug", item.slug).first();
      if (existing) {
        continue;
      }

      await Article.create({
        ...item,
        authorId: author.id,
      });
    }
  }
}
