import { get } from 'node:http';

// Runs inside the container, for the server: does the hub answer, and does its database?
get({ socketPath: process.env.SOCKET_PATH, path: '/health', timeout: 4000 }, (answer) =>
	process.exit(answer.statusCode === 200 ? 0 : 1)
)
	.on('timeout', () => process.exit(1))
	.on('error', () => process.exit(1));
