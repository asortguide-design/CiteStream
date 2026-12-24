export type SaveState = "saved" | "unsaved" | "saving" | "failed" | "conflict";

export type SaveOutcome = { saved: true; version: string } | { saved: false };

interface AutosaverOptions<T> {
	version: string;
	/** `version` is the one last saved; null means overwrite whatever is there. */
	save: (value: T, version: string | null) => Promise<SaveOutcome>;
	onState: (state: SaveState) => void;
	delay?: number;
	retryDelay?: number;
}

/** One save in flight at a time, always of the newest text, so a slow save can't land over a later one. */
export class Autosaver<T> {
	private version: string | null;
	private pending: { value: T } | null = null;
	private running: Promise<void> | null = null;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private state: SaveState = "saved";

	constructor(private readonly options: AutosaverOptions<T>) {
		this.version = options.version;
	}

	get current(): SaveState {
		return this.state;
	}

	change(value: T): void {
		this.pending = { value };
		if (this.state === "conflict") return;
		if (this.state !== "saving") this.setState("unsaved");
		this.schedule(this.options.delay ?? 800);
	}

	/** Saves what's waiting now. False when it couldn't. */
	async flush(): Promise<boolean> {
		clearTimeout(this.timer);
		while (this.running || (this.pending && this.state !== "conflict")) {
			this.running ??= this.saveOnce().finally(() => {
				this.running = null;
			});
			await this.running;
			if (this.state === "failed") return false;
		}
		return this.pending === null;
	}

	/** Settles a conflict in favour of the text here. */
	overwrite(): Promise<boolean> {
		this.version = null;
		this.setState("unsaved");
		return this.flush();
	}

	stop(): void {
		clearTimeout(this.timer);
	}

	private schedule(delay: number): void {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.flush(), delay);
	}

	private setState(state: SaveState): void {
		this.state = state;
		this.options.onState(state);
	}

	private async saveOnce(): Promise<void> {
		const sending = this.pending;
		if (!sending) return;
		this.setState("saving");
		try {
			const outcome = await this.options.save(sending.value, this.version);
			if (!outcome.saved) {
				this.setState("conflict");
				return;
			}
			this.version = outcome.version;
			if (this.pending === sending) this.pending = null;
			this.setState(this.pending ? "unsaved" : "saved");
		} catch {
			this.setState("failed");
			this.schedule(this.options.retryDelay ?? 10_000);
		}
	}
}
