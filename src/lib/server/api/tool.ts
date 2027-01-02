import type { Right } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import type { Taken, Takes } from './takes.ts';
import type { Agent } from './tokens.ts';

/** What a tool works with. */
export interface Desk {
	db: Database;
	agent: Agent;
	/** "https://…", for the addresses it gives. */
	site: string;
	now: Date;
}

/** One thing an agent can do on the hub: over MCP by its name, over REST by its address. */
export interface Tool<All extends Takes = Takes> {
	name: string;
	/** For a person. */
	title: string;
	/** For the agent: what it does, and when it helps. */
	about: string;
	method: 'GET' | 'POST' | 'PATCH';
	/** After /api/v1. What is between braces is one of the things it takes. */
	path: `/${string}`;
	takes: All;
	/** It changes something: only a token that can write does it. */
	writes?: true;
	/** What it does takes something away: an agent asks its owner first, when it is set so. */
	removes?: true;
	/** The right its owner needs besides. Without one, everyone signed in can use it. */
	right?: Right;
	run: (desk: Desk, taken: Taken<All>) => Promise<object>;
}

/** Keeps what it takes and what it reads together, then forgets the details: the tools are a list. */
export const tool = <const All extends Takes>(one: Tool<All>): Tool => one as unknown as Tool;
