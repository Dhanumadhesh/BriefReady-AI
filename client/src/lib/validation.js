export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getPasswordStrength(password = "") {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  let label = "Weak";
  if (score === 4) label = "Strong";
  else if (score >= 3) label = "Fair";
  return { score, label, checks };
}

export function validateRegisterForm({ name, email, password, confirmPassword }) {
  const errors = {};
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanEmail = typeof email === "string" ? email.trim() : "";

  if (!cleanName) {
    errors.name = "Full name is required.";
  } else if (cleanName.length < 2) {
    errors.name = "Full name must be at least 2 characters.";
  } else if (cleanName.length > 80) {
    errors.name = "Full name cannot exceed 80 characters.";
  }

  if (!cleanEmail) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(cleanEmail)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else {
    const { checks } = getPasswordStrength(password);
    if (!checks.length) {
      errors.password = "Password must be at least 8 characters long.";
    } else if (password.length > 128) {
      errors.password = "Password cannot exceed 128 characters.";
    } else if (!checks.upper || !checks.lower || !checks.number) {
      errors.password = "Include at least one uppercase letter, one lowercase letter, and one number.";
    }
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const cleanEmail = typeof email === "string" ? email.trim() : "";

  if (!cleanEmail) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(cleanEmail)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
