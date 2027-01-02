// Something on the web that needs a key. It answers with the time, which shows
// whether a server is still fetching.
import { createServer } from "node:http";
import { HEADER } from "./shared.ts";

createServer((request, response) => {
	if (request.headers[HEADER.name.toLowerCase()] !== HEADER.value) {
		response.writeHead(401).end();
		return;
	}
	response
		.setHeader("content-type", "application/json")
		.end(JSON.stringify({ time: Date.now() }));
}).listen(Number(process.env.PORT ?? 4100));
