import {
	type Browser,
	devices,
	expect,
	type Page,
	test,
} from "@playwright/test";
import decode from "qr/decode.js";

const ACCOUNT = {
	name: "Ada",
	email: "ada@example.com",
	password: "a long password",
};

// Each test carries on where the one before it stopped.
test.describe.configure({ mode: "serial" });

async function openScreen(browser: Browser) {
	const context = await browser.newContext({
		viewport: { width: 1920, height: 1080 },
	});
	const screen = await context.newPage();
	await screen.goto("/screen");
	const shown = screen.getByText(/^[A-Z0-9]{3} [A-Z0-9]{3}$/);
	const code = (await shown.textContent()) ?? "";
	return { screen, code };
}

/** Reads the QR code in a picture of the page at a third of its size, as if from afar. */
async function scan(page: Page): Promise<string> {
	const picture = (await page.screenshot()).toString("base64");
	const { width, height, pixels } = await page.evaluate(async (picture) => {
		const image = new Image();
		image.src = `data:image/png;base64,${picture}`;
		await image.decode();
		const canvas = document.createElement("canvas");
		canvas.width = image.width / 3;
		canvas.height = image.height / 3;
		const context = canvas.getContext("2d");
		if (!context) throw new Error("There is no canvas.");
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		const { width, height, data } = context.getImageData(
			0,
			0,
			canvas.width,
			canvas.height,
		);
		return { width, height, pixels: Array.from(data) };
	}, picture);
	return decode(
		{ width, height, data: Uint8Array.from(pixels) },
		// The default gives up after one frame of video.
		{ timeLimit: 5000 },
	);
}

const codeField = (page: Page) => page.getByRole("textbox", { name: "Code" });

test("a phone scans the screen, signs up and adds it", async ({
	browser,
	baseURL,
}) => {
	const { screen, code } = await openScreen(browser);
	const host = new URL(baseURL ?? "").host;
	await expect(screen.getByText(`${host}/pair`)).toBeVisible();
	const address = `${baseURL}/pair?code=${code.replace(" ", "")}`;
	expect(await scan(screen)).toBe(address);

	const context = await browser.newContext({ ...devices["Pixel 7"] });
	const phone = await context.newPage();
	await phone.goto(address);
	await phone.getByLabel("Your name").fill(ACCOUNT.name);
	await phone.getByLabel("Email").fill(ACCOUNT.email);
	await phone.getByLabel("Password").fill(ACCOUNT.password);
	await phone.getByRole("button", { name: "Create account" }).click();

	await expect(codeField(phone)).toHaveValue(code);
	await expect(codeField(phone)).toBeInViewport();
	await expect(phone.getByText("No screens yet.")).toBeVisible();
	await phone.getByRole("textbox", { name: "Name" }).fill("Lobby");
	await phone.getByRole("button", { name: "Add screen" }).click();
	await expect(phone.getByText("Lobby is added.")).toBeVisible();
	await expect(codeField(phone)).toHaveValue("");
	await expect(screen.getByText("Lobby is ready.")).toBeVisible({
		timeout: 12_000,
	});
	await context.close();
	await screen.context().close();
});

test("the address fills in the form for someone with an account", async ({
	browser,
}) => {
	const { screen, code } = await openScreen(browser);
	const address = `/pair?code=${code.replace(" ", "")}`;
	const context = await browser.newContext();
	const page = await context.newPage();
	await page.goto(address);
	await page.getByLabel("Email").fill(ACCOUNT.email);
	await page.getByLabel("Password").fill(ACCOUNT.password);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(codeField(page)).toHaveValue(code);

	// Signed in, with the code written another way.
	await page.goto(`/pair?code=${code.toLowerCase().replace(" ", "-")}`);
	await expect(codeField(page)).toHaveValue(code);
	await expect(page.getByText("the code on your screen")).toBeVisible();
	// Opening the address isn't enough to add a screen.
	await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(1);
	await expect(screen.getByText(code)).toBeVisible();

	await page.goto("/pair");
	await expect(codeField(page)).toHaveValue("");
	await page.goto("/pair?code=//evil.example&next=//evil.example");
	await expect(page).toHaveURL(/\/screens\?code=$/);
	await expect(codeField(page)).toHaveValue("");
	await context.close();
	await screen.context().close();
});
