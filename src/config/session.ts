import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./database";

const PgSession = connectPgSimple(session);

export const sessionMiddleware = session({
  store: new PgSession({
    pool,
    tableName: "admin_sessions",
    createTableIfMissing: true,
  }),

  secret: process.env.SESSION_SECRET || "development-secret-change-this",

  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 8 * 60 * 60 * 1000,
  },
});
