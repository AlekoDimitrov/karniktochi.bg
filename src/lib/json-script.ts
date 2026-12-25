/**
 * JSON for an inline <script type="application/json">. `<` is written as \u003c, so a product name or alt text
 * containing "</script>" can't end the element early.
 */
export const jsonForScript = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');
