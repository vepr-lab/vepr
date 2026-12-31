import type { ValidationIssue } from "@vepr/core";

export interface ArticleInput {
  title: string;
  excerpt: string | null;
  content: string;
  published: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
}

export interface ResetPasswordInput {
  code: string;
  password: string;
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function articleInputValidator(
  input: unknown,
):
  | { success: true; data: ArticleInput }
  | { success: false; issues: ValidationIssue[] } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const title = String(raw.title ?? "").trim();
  const excerpt = String(raw.excerpt ?? "").trim();
  const content = String(raw.content ?? "").trim();
  const published = Boolean(raw.published);

  const issues: ValidationIssue[] = [];
  if (title.length < 3) {
    issues.push({
      path: "title",
      message: "Title must be at least 3 characters long.",
    });
  }
  if (title.length > 160) {
    issues.push({
      path: "title",
      message: "Title cannot exceed 160 characters.",
    });
  }
  if (content.length < 10) {
    issues.push({
      path: "content",
      message: "Content must be at least 10 characters long.",
    });
  }

  if (issues.length > 0) {
    return { success: false, issues };
  }

  return {
    success: true,
    data: {
      title,
      excerpt: excerpt || null,
      content,
      published,
    },
  };
}

export function loginInputValidator(
  input: unknown,
):
  | { success: true; data: LoginInput }
  | { success: false; issues: ValidationIssue[] } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const email = String(raw.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(raw.password ?? "");

  const issues: ValidationIssue[] = [];
  if (!isEmail(email)) {
    issues.push({
      path: "email",
      message: "Please enter a valid email address.",
    });
  }
  if (!password) {
    issues.push({ path: "password", message: "Password is required." });
  }

  if (issues.length > 0) {
    return { success: false, issues };
  }

  return { success: true, data: { email, password } };
}

export function registerInputValidator(
  input: unknown,
):
  | { success: true; data: RegisterInput }
  | { success: false; issues: ValidationIssue[] } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const username = String(raw.username ?? "").trim();
  const email = String(raw.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(raw.password ?? "");

  const issues: ValidationIssue[] = [];
  if (username.length < 2) {
    issues.push({
      path: "username",
      message: "Username must be at least 2 characters long.",
    });
  }
  if (!isEmail(email)) {
    issues.push({
      path: "email",
      message: "Please enter a valid email address.",
    });
  }
  if (password.length < 8) {
    issues.push({
      path: "password",
      message: "Password must be at least 8 characters long.",
    });
  }

  if (issues.length > 0) {
    return { success: false, issues };
  }

  return { success: true, data: { username, email, password } };
}

export function resetPasswordInputValidator(
  input: unknown,
):
  | { success: true; data: ResetPasswordInput }
  | { success: false; issues: ValidationIssue[] } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const code = String(raw.code ?? "").trim();
  const password = String(raw.password ?? "");

  const issues: ValidationIssue[] = [];
  if (!code) {
    issues.push({ path: "code", message: "Reset code is required." });
  }
  if (password.length < 8) {
    issues.push({
      path: "password",
      message: "Password must be at least 8 characters long.",
    });
  }

  if (issues.length > 0) {
    return { success: false, issues };
  }

  return { success: true, data: { code, password } };
}

export function firstValidationError(error: {
  message?: string;
  details?: unknown;
}): string {
  const details = Array.isArray(error.details)
    ? (error.details as ValidationIssue[])
    : [];
  return details[0]?.message ?? error.message ?? "Validation failed.";
}
