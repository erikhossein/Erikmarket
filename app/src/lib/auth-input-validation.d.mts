export function parseLoginInput(
  input: Record<string, unknown>,
): { identifier: string; password: string } | null;

export function parseRegistrationInput(
  input: Record<string, unknown>,
): { name: string; email: string | null; phone: string | null; password: string } | null;
