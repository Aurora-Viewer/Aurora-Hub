/** What was typed in a field. Someone can send anything instead, a file for example. */
export function typed(form: FormData, field: string): string {
	const value = form.get(field);
	return typeof value === 'string' ? value : '';
}
