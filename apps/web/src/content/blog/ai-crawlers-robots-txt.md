---

title: Which AI Crawlers to Allow in Your robots.txt
menu: AI Crawlers and robots.txt
description: Search bots, training bots and user bots do different jobs. Block the wrong one and you vanish from AI answers.
topic: website
date: 2026-12-24
question: Can AI open my site?
---

Before an assistant can quote your website, its crawler has to be allowed in. That permission lives in a small text file at `yoursite.com/robots.txt`. It is easy to add a "block all AI bots" rule and forget about it, and that rule can also remove you from AI search results.

You don't have to choose between everything and nothing. The big companies run separate bots for separate jobs.

## Three Kinds of Bots

- **Search bots** collect pages so the assistant can find and link to them. Block these and you're likely to disappear from its answers.
- **Training bots** collect text that may be used to build future models. Blocking these is a choice about your content, separate from search.
- **User bots** open a page at the moment a person asks about it.

## The Names to Look For

| Company            | Search           | Training                  | When a user asks |
| ------------------ | ---------------- | ------------------------- | ---------------- |
| OpenAI (ChatGPT)   | OAI-SearchBot    | GPTBot                    | ChatGPT-User     |
| Anthropic (Claude) | Claude-SearchBot | ClaudeBot                 | Claude-User      |
| Perplexity         | PerplexityBot    | None listed               | Perplexity-User  |
| Google             | Googlebot        | See Google's own controls | Not covered here |

Two details from the companies' own documentation. OpenAI treats each setting independently, so you can allow OAI-SearchBot while refusing GPTBot. And because a person asked for the page, OpenAI says robots.txt rules may not apply to ChatGPT-User, while Perplexity says its user bot generally ignores them.

For Google, AI features in Search work from pages that are in the normal index. Blocking Googlebot removes you from ordinary results as well, so don't.

## A Sensible Starting Point

This allows AI search and refuses OpenAI's and Anthropic's training bots:

```
User-agent: OAI-SearchBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /
```

Don't mind being used for training? Leave out the last two groups. For a small business, being known to the model may well be worth more than keeping its text out.

Add these to the rules you already have. Deleting your current file can expose pages you meant to keep out of search.

## Check It in Two Minutes

1. Open `yoursite.com/robots.txt` in a browser.
2. Search the page for each bot's name, and for `User-agent: *`, which covers every bot not named separately.
3. If you see `Disallow: /` under a search bot, or under `*` with no separate rule for that bot, that's your problem.

Still blocked after fixing it? Look at your firewall or CDN. Some have their own switch for blocking AI bots, and it works even when robots.txt says yes. Your hosting company can tell you.

## How Long It Takes

OpenAI and Perplexity both say a robots.txt change can take about a day to be noticed. Being allowed in only makes a mention possible, though. The page still has to be worth quoting, which is [the next thing to work on](/blog/pages-ai-can-quote).

_Bot names checked in December 2026 against OpenAI's and Perplexity's documentation and published reporting on Anthropic's. They do change, so look at the [OpenAI](https://developers.openai.com/api/docs/bots) and [Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) pages before you edit your file._
