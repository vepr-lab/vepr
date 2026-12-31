import type { LoginInput, RegisterInput } from "./entities.js";

/**
 * Pure domain rule: validates email format and length.
 */
export function isValidEmail(email: string): boolean {
  return (
    typeof email === "string" &&
    email.length > 0 &&
    email.length < 256 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

/**
 * Pure domain rule: validates username length and trimming.
 */
export function isValidUsername(username: string): boolean {
  return (
    typeof username === "string" &&
    username.length > 3 &&
    username.length < 32 &&
    username.trim() === username
  );
}

/**
 * Pure domain rule: validates login input fields.
 */
export function validateLoginInput(
  data: LoginInput,
): { valid: true } | { valid: false; message: string } {
  if (!data || !isValidEmail(data.email)) {
    return { valid: false, message: "Invalid email address" };
  }
  if (typeof data.password !== "string" || data.password.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters" };
  }
  return { valid: true };
}

/**
 * Pure domain rule: validates registration input fields.
 */
export function validateRegisterInput(
  data: RegisterInput,
): { valid: true } | { valid: false; message: string } {
  if (!data || typeof data.username !== "string" || data.username.length < 3) {
    return { valid: false, message: "Name must be at least 3 characters" };
  }
  if (!isValidEmail(data.email)) {
    return { valid: false, message: "Invalid email address" };
  }
  if (typeof data.password !== "string" || data.password.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters" };
  }
  if (data.terms !== true) {
    return { valid: false, message: "You must accept the terms" };
  }
  return { valid: true };
}
