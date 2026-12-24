import { Marked, Ref } from "@/components/kit";
import { RichMessage } from "@/components/rich-message";
import { useAppName } from "@/hooks/use-app-name";
import { m } from "@/paraglide/messages";

const SOURCES = [
	{ site: "trailnotes.example", title: m.example_source_one },
	{ site: "shoelab.example", title: m.example_source_two },
];

/** One made-up AI answer, read the way the product reads real ones. */
export function AnswerExample() {
	const name = useAppName();
	const ref = (n: number) => () => <Ref n={n} className="align-super" />;
	return (
		<div className="w-full max-w-xl">
			<figure>
				<p className="text-sm text-muted-foreground">{m.someone_asks_an_assistant()}</p>
				<p className="mt-1 font-medium">{m.example_question()}</p>
				<blockquote className="mt-6 text-2xl leading-[1.5] tracking-tight text-pretty sm:text-[1.75rem]">
					<RichMessage
						message={m.example_answer}
						tags={{ brand: (children) => <Marked>{children}</Marked>, one: ref(1), two: ref(2) }}
					/>
				</blockquote>
				<ol className="mt-6 divide-y border-y text-sm">
					{SOURCES.map((source, index) => (
						<li key={source.site} className="flex gap-3 py-2.5">
							<Ref n={index + 1} className="pt-0.5" />
							<span className="min-w-0">
								{source.title()} <span className="text-muted-foreground">{source.site}</span>
							</span>
						</li>
					))}
				</ol>
				<figcaption className="mt-3 text-xs text-muted-foreground">{m.example_is_made_up()}</figcaption>
			</figure>
			<p className="mt-10 max-w-[52ch] text-pretty">{m.what_the_product_does({ name })}</p>
		</div>
	);
}
