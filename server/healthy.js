// Runs inside the container, for the server: does the hub answer, and does its database?
fetch('http://127.0.0.1:3000/health', { signal: AbortSignal.timeout(4000) }).then(
	(answer) => process.exit(answer.ok ? 0 : 1),
	() => process.exit(1)
);
