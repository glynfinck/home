/**
 * How closely Vercel BotID looks at each question. Deep Analysis also catches
 * scripts that drive a real browser, for $1 per 1,000 questions. The browser
 * and the server have to ask for the same level or every question is refused,
 * so both read it from here, and it wins over the setting in Vercel.
 */
export const CAPTCHA = { checkLevel: "deepAnalysis" } as const;
