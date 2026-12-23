/** What an agent asked for is not possible. It reads why, in plain words. */
export class Refused extends Error {
	readonly status: number;
	/** How long to wait before it asks again. */
	readonly seconds: number | undefined;

	constructor(status: number, why: string, seconds?: number) {
		super(why);
		this.status = status;
		this.seconds = seconds;
	}
}
