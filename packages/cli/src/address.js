import { networkInterfaces } from "node:os";
import { Stop } from "./stop.js";

/**
 * The address people and screens will open, without anything after the host.
 * @param {string} text
 */
export function parseAddress(text) {
	const value = text.trim();
	if (!/^https?:\/\//i.test(value)) {
		throw new Stop("The address has to start with http:// or https://.");
	}
	const url = URL.parse(value);
	if (!url || !/^([a-z0-9._-]+|\[[0-9a-f:]+\])$/.test(url.hostname)) {
		throw new Stop(`${value} isn't an address a browser can open.`);
	}
	if (value.includes("@") || url.pathname !== "/" || /[?#]/.test(value)) {
		throw new Stop(
			`Leave out everything except the host and port, such as ${url.origin}.`,
		);
	}
	if (url.hostname === "0.0.0.0" || url.hostname === "[::]") {
		throw new Stop(
			`Other devices can't open ${url.hostname}. Use this computer's own address.`,
		);
	}
	return url.origin;
}

/** @param {string} text */
export function parsePort(text) {
	const port = /^\d{1,5}$/.test(text) ? Number(text) : 0;
	if (port < 1 || port > 65535) {
		throw new Stop(`${text} isn't a port. Use a number from 1 to 65535.`);
	}
	return port;
}

/**
 * The port to listen on, so that the address works as it is. An https address
 * needs a reverse proxy in front, and that can find us anywhere.
 * @param {string} address
 */
export function portFor(address) {
	const url = new URL(address);
	if (url.protocol === "https:") return 3000;
	return Number(url.port || 80);
}

/** @param {string} address */
export function onlyHere(address) {
	return /^(localhost|127\..*|\[::1\])$/.test(new URL(address).hostname);
}

/** A guess at this computer's address on the local network. */
export function suggestAddress() {
	// These lead to containers, virtual machines and VPNs.
	const virtual = /^(docker|br-|veth|virbr|vmnet|vEthernet|tailscale|utun|tun)/;
	const found = Object.entries(networkInterfaces())
		.filter(([name]) => !virtual.test(name))
		.flatMap(([, addresses]) => addresses ?? [])
		.find((a) => a.family === "IPv4" && !a.internal);
	return `http://${found?.address ?? "localhost"}:3000`;
}
