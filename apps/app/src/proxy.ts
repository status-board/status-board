import { clerkMiddleware } from "@clerk/nextjs/server";
import { type NextProxy, NextResponse } from "next/server";

const clerk = clerkMiddleware();

/** Clerk refreshes its sessions here. Each page and action checks who is asking. */
const proxy: NextProxy = (request, event) =>
	process.env.CLERK_SECRET_KEY ? clerk(request, event) : NextResponse.next();

export default proxy;

export const config = {
	// Not for files, and not for screens and scripts, which have tokens of their own.
	matcher: [
		"/((?!_next/|screen(?:/|$)|api/(?:screen|push|health|health/data)$|.*\\.[a-z0-9]+$).*)",
	],
};
