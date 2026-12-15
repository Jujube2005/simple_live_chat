import { pool } from "./config/database";
import { createAdmin, findAdminByUsername } from "./database/adminRepository";

async function main() {
  const username = "admin";
  const password = "Admin@123456";

  try {
    const existingAdmin = await findAdminByUsername(username);

    if (existingAdmin) {
      console.log("Admin account already exists.");
      return;
    }

    await createAdmin(username, password);

    console.log("Admin account created successfully.");
    console.log("Username:", username);
    console.log("Password:", password);

  } catch (error) {
    console.error("Failed to create admin:", error);

  } finally {
    await pool.end();
  }
}

main();
