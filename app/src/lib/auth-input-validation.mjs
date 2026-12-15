export function parseLoginInput(input) {
  const identifier = String(input.identifier ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");

  if (
    !identifier ||
    identifier.length > 254 ||
    !password ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return null;
  }

  return { identifier, password };
}

export function parseRegistrationInput(input) {
  const name = String(input.name ?? "").trim();
  const email = input.email ? String(input.email).trim().toLowerCase() : null;
  const phone = input.phone ? String(input.phone).trim() : null;
  const password = String(input.password ?? "");

  const passwordBytes = Buffer.byteLength(password, "utf8");
  const validEmail = !email || (
    email.length <= 254 &&
    /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)
  );
  const validPhone = !phone || /^[+0-9()\\-\\s]{8,20}$/.test(phone);

  if (
    !name ||
    name.length > 100 ||
    (!email && !phone) ||
    !validEmail ||
    !validPhone ||
    password.length < 10 ||
    passwordBytes > 72
  ) {
    return null;
  }

  return { name, email, phone, password };
}
