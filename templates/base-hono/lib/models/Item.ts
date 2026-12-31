import { type CastType, Model } from "@vepr/orm";

export interface ItemAttributes {
  id: string;
  title: string;
  completed: boolean;
  createdAt?: Date;
  created_at?: Date;
  updatedAt?: Date | null;
  updated_at?: Date | null;
}

export class Item extends Model<ItemAttributes> {
  static override table = "items";

  static override fillable = ["title", "completed"];

  static override casts: Record<string, CastType> = {
    completed: "boolean",
    createdAt: "datetime",
    created_at: "datetime",
    updatedAt: "datetime",
    updated_at: "datetime",
  };
}
