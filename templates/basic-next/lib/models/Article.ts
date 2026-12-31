import { type CastType, Model } from "@vepr/orm";

export interface ArticleAttributes {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  content: string;
  published: boolean;
  authorId: string;
  author_id?: string;
  createdAt?: Date;
  created_at?: Date;
  updatedAt?: Date | null;
  updated_at?: Date | null;
}

export class Article extends Model<ArticleAttributes> {
  static override table = "articles";

  static override fillable = [
    "title",
    "slug",
    "excerpt",
    "content",
    "published",
    "authorId",
    "author_id",
  ];

  static override casts: Record<string, CastType> = {
    published: "boolean",
    createdAt: "datetime",
    created_at: "datetime",
    updatedAt: "datetime",
    updated_at: "datetime",
  };
}
