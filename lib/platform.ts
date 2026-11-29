/**
 * Marks Apple platforms on <html> as `data-platform="mac"`, for the
 * `platform-mac:` variant that picks the search pill's ⌘K / Ctrl K hint.
 * Inlined by the root layout at the top of <body> so it runs before the
 * navbar paints; the server has no platform to detect.
 */
export const PLATFORM_SCRIPT = `if(/Mac|iPhone|iPad|iPod/.test(navigator.userAgent))document.documentElement.dataset.platform="mac"`;
