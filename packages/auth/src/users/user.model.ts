import { type CastType, Model, MorphMap } from "@vepr/orm";
import { Session } from "../sessions/session.model.js";

export interface UserAttributes {
  id: string;
  email: string;
  name: string;
  password?: string | null;
  image?: string | null;
  recovery_code?: any;
  emailVerifiedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date | null;
}

export class User extends Model<UserAttributes> {
  static override table = "users";
  static override morphAlias = "user";

  static override hidden = ["password", "recovery_code"];

  static override casts: Record<string, CastType> = {
    emailVerifiedAt: "datetime",
    createdAt: "datetime",
    updatedAt: "datetime",
  };

  /**
   * User sessions relation.
   */
  sessions() {
    return this.hasMany(Session, "user_id");
  }
}

MorphMap.register({ user: User });
