/** Sanitize user-provided strings before rendering or exporting. */
export function sanitizeText(input: string, maxLength = 240): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/** Validate upload filename & extension safely client-side prior to server upload. */
const ALLOWED_MEDIA_EXTS = ['.mp4', '.mov', '.webm', '.jpg', '.jpeg', '.png', '.webp'];
const ALLOWED_IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const SAFE_NAME_REGEX = /^[A-Za-z0-9._-]+$/;

export function validateClientUploadFile(
  file: File,
  options: { maxMb?: number; imageOnly?: boolean; csvOnly?: boolean } = {},
): string | null {
  const maxMb = options.maxMb ?? 50;
  const name = file.name.trim();

  if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
    return 'Invalid filename path detected. Please rename the file without folder separators.';
  }
  if (!SAFE_NAME_REGEX.test(name)) {
    return 'Filename may only contain letters, numbers, dots, underscores, and hyphens.';
  }

  const lower = name.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';

  if (options.csvOnly) {
    if (ext !== '.csv') {
      return `Unsupported telemetry file '${ext || 'unknown'}'. Please upload a .csv file.`;
    }
  } else {
    const allowed = options.imageOnly ? ALLOWED_IMAGE_EXTS : ALLOWED_MEDIA_EXTS;
    if (!allowed.includes(ext)) {
      return `Unsupported file type '${ext || 'unknown'}'. Allowed: ${allowed.join(', ')}.`;
    }
  }

  if (file.size <= 0) {
    return 'Selected file is empty (0 bytes).';
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `File exceeds maximum allowed size of ${maxMb} MB.`;
  }

  return null;
}
