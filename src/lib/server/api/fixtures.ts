/** What came as JSON, in a test: each part of it is found by its name or by its place. */
export interface Json {
	[name: string]: Json;
	[place: number]: Json;
}
export const asJson = (value: unknown): Json => JSON.parse(JSON.stringify(value)) as Json;
/** A part of it that is a list. */
export const list = (value: Json | undefined): Json[] => (value ?? []) as unknown as Json[];
