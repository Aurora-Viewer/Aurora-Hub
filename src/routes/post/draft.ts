/** One of the two steps, as the page uses it. */
export interface Step {
	focus: () => void;
}

/** What is written in the second step, until it is sent. */
export interface Draft {
	body: string;
	steps: string;
	viewer: string;
	why: string;
	pictures: number;
}
