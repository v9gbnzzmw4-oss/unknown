import "express-session";

declare module "express-session" {
  interface SessionData {
    userId?: number;
    discordId?: string;
    username?: string;
    avatar?: string | null;
    role?: string;
  }
}
