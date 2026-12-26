export interface AllowedEmailDomains {
  domains: string[];
}

function extractDomain(email: string | null): string | null {
  const atIndex = email?.lastIndexOf("@") ?? -1;
  if (email === null || atIndex < 0) {
    return null;
  }
  const domain = email.slice(atIndex + 1).toLowerCase();
  return domain.length > 0 ? domain : null;
}

export const AllowedEmailDomains = {
  parse(value: string | undefined): AllowedEmailDomains {
    const domains = (value ?? "")
      .split(",")
      .map((domain) => domain.trim().toLowerCase())
      .filter((domain) => domain.length > 0);
    return { domains };
  },

  isAllowed(allowed: AllowedEmailDomains, email: string | null): boolean {
    const domain = extractDomain(email);
    if (domain === null) {
      return false;
    }
    if (allowed.domains.length === 0) {
      return true;
    }
    return allowed.domains.includes(domain);
  },
};
