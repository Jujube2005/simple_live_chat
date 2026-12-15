
import { pool } from "../config/database";
import bcrypt from "bcryptjs";

export interface Admin {
  id: string;
  username: string;
  password_hash: string;
  created_at: Date;
}

// Find admin by username
export async function findAdminByUsername(
  username: string
): Promise<Admin | null> {
  const result = await pool.query<Admin>(
    `SELECT id, username, password_hash, created_at
     FROM admins
     WHERE username = $1
     LIMIT 1`,
    [username]
  );

  return result.rows[0] ?? null;
}

// Create admin account
export async function createAdmin(
  username: string,
  password: string
): Promise<void> {
  const passwordHash = await bcrypt.hash(password, 12);

  await pool.query(
    `INSERT INTO admins (username, password_hash)
     VALUES ($1, $2)`,
    [username, passwordHash]
  );
}

// Verify admin password
export async function verifyAdminPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}
