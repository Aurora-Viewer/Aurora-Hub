/**
 * A Second Life username as the hub writes it, or why it is not one: "Nova Wren" and "Nova.Wren"
 * become nova.wren, "Nova Resident" becomes nova.
 */
export function readUsername(typed: string): { username: string } | { why: 'empty' | 'format' } {
	// NFKC: a Japanese keyboard may type wide letters.
	const text = typed.normalize('NFKC').trim().replace(/\s+/g, ' ');
	if (!text) return { why: 'empty' };
	const found = /^([a-z0-9]{1,31})(?:[ .]([a-z0-9]{1,31}))?$/i.exec(text);
	if (!found?.[1]) return { why: 'format' };
	const first = found[1].toLowerCase();
	const last = found[2]?.toLowerCase();
	return { username: !last || last === 'resident' ? first : `${first}.${last}` };
}

/** The six digits in what was typed, or nothing: "482 913" is a code too. */
export function readCode(typed: string): string | undefined {
	const digits = typed.normalize('NFKC').replace(/[\s-]/g, '');
	return /^[0-9]{6}$/.test(digits) ? digits : undefined;
}
