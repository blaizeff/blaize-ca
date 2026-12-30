/* What a message may look like. The form and the server check it with the same rules. */
export const limits = { message: 5000, email: 254 };

export const isEmail = (text: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>.]{2,}$/.test(text.trim());
