import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosaver, type SaveOutcome, type SaveState } from "@/lib/autosaver";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

function setup(save: (value: string, version: string | null) => Promise<SaveOutcome>) {
	const states: SaveState[] = [];
	const spy = vi.fn(save);
	const saver = new Autosaver<string>({ version: "v0", save: spy, onState: (state) => states.push(state) });
	return { saver, states, save: spy };
}

/** A server that accepts a save only against its current version. */
function server() {
	const stored = { text: "", version: "v0" };
	let count = 0;
	return {
		stored,
		save: async (value: string, version: string | null): Promise<SaveOutcome> => {
			if (version !== null && version !== stored.version) return { saved: false };
			stored.text = value;
			stored.version = `v${++count}`;
			return { saved: true, version: stored.version };
		},
	};
}

describe("Autosaver", () => {
	it("waits for a pause, then saves only the newest text", async () => {
		const { stored, save } = server();
		const { saver, save: calls } = setup(save);
		saver.change("a");
		saver.change("ab");
		await vi.advanceTimersByTimeAsync(1000);
		expect(calls).toHaveBeenCalledTimes(1);
		expect(stored.text).toBe("ab");
		expect(saver.current).toBe("saved");
	});

	it("saves what's typed during a slow save after it, against the new version", async () => {
		const { stored, save } = server();
		const { saver } = setup(async (value, version) => {
			await new Promise((resolve) => setTimeout(resolve, 5000));
			return save(value, version);
		});
		saver.change("first");
		await vi.advanceTimersByTimeAsync(1000);
		saver.change("second");
		await vi.advanceTimersByTimeAsync(20_000);
		expect(stored.text).toBe("second");
		expect(saver.current).toBe("saved");
	});

	it("keeps the text and tries again after a failure", async () => {
		const { stored, save } = server();
		let offline = true;
		const { saver } = setup((value, version) =>
			offline ? Promise.reject(new Error("offline")) : save(value, version),
		);
		saver.change("kept");
		expect(await saver.flush()).toBe(false);
		expect(saver.current).toBe("failed");
		offline = false;
		await vi.advanceTimersByTimeAsync(10_000);
		expect(stored.text).toBe("kept");
		expect(saver.current).toBe("saved");
	});

	it("stops, rather than overwriting, when the draft changed elsewhere", async () => {
		const { stored, save } = server();
		const { saver } = setup(save);
		await save("theirs", null);
		saver.change("mine");
		expect(await saver.flush()).toBe(false);
		saver.change("mine, longer");
		await vi.advanceTimersByTimeAsync(5000);
		expect(saver.current).toBe("conflict");
		expect(stored.text).toBe("theirs");
		expect(await saver.overwrite()).toBe(true);
		expect(stored.text).toBe("mine, longer");
	});

	it("has nothing to do when nothing changed", async () => {
		const { saver, save } = setup(server().save);
		expect(await saver.flush()).toBe(true);
		expect(save).not.toHaveBeenCalled();
	});
});
