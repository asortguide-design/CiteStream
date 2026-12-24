import { fetchExternal } from "@workspace/lib/fetch-external";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { wordpressSiteUrl } from "@/lib/wordpress";
import { createWordpressDraft, findWordpressApi, getWordpressPost } from "@/server/wordpress-api";

vi.mock("@workspace/lib/fetch-external", () => ({ fetchExternal: vi.fn() }));
const fetched = vi.mocked(fetchExternal);
const answer = (status: number, body: unknown) => ({
	status,
	headers: {},
	body: typeof body === "string" ? body : JSON.stringify(body),
});
const LOGIN = { apiUrl: "https://shop.example/wp-json/wp/v2", username: "editor", password: "abcd efgh" };

beforeEach(() => fetched.mockReset());

describe("wordpressSiteUrl", () => {
	it.each([
		["shop.example", "https://shop.example"],
		["https://shop.example/blog/wp-admin/index.php", "https://shop.example/blog"],
		["https://shop.example/", "https://shop.example"],
		["http://shop.example", null],
		["https://user:pass@shop.example", null],
		["https://localhost", null],
		["not a site", null],
	])("%s", (input, expected) => {
		expect(wordpressSiteUrl(input)).toBe(expected);
	});
});

describe("findWordpressApi", () => {
	const find = (type: "posts" | "pages" = "posts") =>
		findWordpressApi("https://shop.example", "editor", "abcd efgh", type);

	it("signs in without following redirects", async () => {
		fetched.mockResolvedValueOnce(answer(200, { id: 1, capabilities: { edit_posts: true } }));
		expect(await find()).toBe("https://shop.example/wp-json/wp/v2");
		expect(fetched).toHaveBeenCalledWith(
			"https://shop.example/wp-json/wp/v2/users/me?context=edit",
			expect.objectContaining({
				followRedirect: false,
				headers: expect.objectContaining({
					Authorization: `Basic ${Buffer.from("editor:abcd efgh").toString("base64")}`,
				}),
			}),
		);
	});

	it("falls back to the address a site with plain permalinks answers at", async () => {
		fetched.mockResolvedValueOnce(answer(404, "<html>Not found</html>"));
		fetched.mockResolvedValueOnce(answer(200, { id: 1, capabilities: { edit_posts: true } }));
		expect(await find()).toBe("https://shop.example/?rest_route=/wp/v2");
		expect(fetched.mock.calls[1][0]).toBe("https://shop.example/?rest_route=/wp/v2/users/me&context=edit");
	});

	it.each([
		["bad_login", answer(401, { code: "incorrect_password" })],
		["moved", answer(301, "")],
		["not_allowed", answer(403, "<html>Blocked</html>")],
		["unreachable", answer(503, "")],
		["not_allowed", answer(200, { id: 1, capabilities: { read: true } })],
	])("says %s", async (problem, response) => {
		fetched.mockResolvedValue(response);
		await expect(find()).rejects.toMatchObject({ problem });
		expect(fetched).toHaveBeenCalledTimes(1);
	});

	it("wants the right to write pages when that's what will be sent", async () => {
		fetched.mockResolvedValue(answer(200, { id: 1, capabilities: { edit_posts: true } }));
		await expect(find("pages")).rejects.toMatchObject({ problem: "not_allowed" });
	});
});

describe("posts", () => {
	it("always creates a draft", async () => {
		fetched.mockResolvedValue(answer(201, { id: 9, status: "draft", link: "https://shop.example/?p=9" }));
		await createWordpressDraft(LOGIN, "posts", { title: "T", content: "<p>B</p>", excerpt: "B" });
		expect(fetched).toHaveBeenCalledWith(
			"https://shop.example/wp-json/wp/v2/posts",
			expect.objectContaining({ json: { title: "T", content: "<p>B</p>", excerpt: "B", status: "draft" } }),
		);
	});

	it.each([
		answer(404, { code: "rest_post_invalid_id" }),
		answer(200, { id: 9, status: "trash", link: "https://shop.example/?p=9" }),
	])("treats a deleted or binned post as gone", async (response) => {
		fetched.mockResolvedValue(response);
		await expect(getWordpressPost(LOGIN, "posts", 9)).rejects.toMatchObject({ problem: "gone" });
	});
});
