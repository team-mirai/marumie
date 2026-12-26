export function parseCsv(content: string): string[][] {
  const chars = Array.from(content);
  const records: string[][] = [];
  let fields: string[] = [];
  let current = "";
  let inQuotes = false;

  const endRecord = () => {
    fields.push(current);
    if (!(fields.length === 1 && fields[0].trim() === "")) {
      records.push(fields);
    }
    fields = [];
    current = "";
  };

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (char === '"') {
      if (inQuotes && chars[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (inQuotes) {
      current += char;
    } else if (char === ",") {
      fields.push(current);
      current = "";
    } else if (char === "\n") {
      endRecord();
    } else if (!isCrOfCrlf(chars, i)) {
      current += char;
    }
  }

  if (current !== "" || fields.length > 0) {
    endRecord();
  }

  return records;
}

function isCrOfCrlf(chars: readonly string[], index: number): boolean {
  return chars[index] === "\r" && chars[index + 1] === "\n";
}
