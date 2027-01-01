#!/usr/bin/env node
/* Build /changelog/ from the git history of data.json — visible proof the
   dataset is maintained. Run from repo root: node tests/build-changelog.mjs */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BLOG_CSS_HREF, FOOTER_HTML, navHtml } from './footer.mjs';
import { clampDesc, withCrumbs } from './meta.mjs';

const ROOT = path.resolve(new URL('.', import.meta.url).pathname, '..');
const BASE = 'https://www.neobankbeat.com';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* TZ=UTC so commit dates read the same wherever the commit was made — see the
   note in build-pages.mjs. */
const git = cmd => execSync(`git ${cmd}`, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, TZ: 'UTC' } }).toString();

const slugify = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'entity';

/* plain-English "what changed for you" per commit — matched by a distinctive
   substring of the commit subject. Keep these in five-year-old words. New
   commits without a match fall back to humanize() below. */
const PLAIN = [
  [/money-movement services|FX-markup/i, 'Added the real cost and features to each app: the fee it charges to spend abroad (FX markup) and what it lets you do with money — buy/sell crypto, get your own account number/IBAN, use virtual cards. Now you can compare apps on price, not just looks.'],
  [/regulation backfill/i, 'Labelled every neobank by how it is actually regulated — its own bank license, a partner bank working behind the scenes, e-money, and so on — so you can tell which apps are really banks. A few that had quietly shut down were removed.'],
  [/full-directory audit — \d+ verified tags/i, 'Checked all the apps for real, in-use AI and tagged only the ones that genuinely use it — for lending decisions, as the main chat interface, or built for AI "agents". Marketing fluff did not make the cut. Also removed Will Bank, which shut down.'],
  [/apply verification results/i, 'Added the first batch of verified "uses AI" tags and dropped four weak claims.'],
  [/feat: ai tag/i, 'Introduced an "AI" label for apps, and published a write-up on which neobanks actually use AI versus just talk about it.'],
  [/infra map \d+.\d+ providers/i, 'Grew the behind-the-scenes "who powers these apps" list from 36 to 106 providers, and added two apps: Brighty and Tangem.'],
  [/add Plata and Veera/i, 'Added two fast-growing apps (Plata and Veera), refreshed the figures for a few others, and published a post on the fastest-growing neobanks.'],
  [/add Startale and Moto/i, 'Added two crypto-card apps that were missing: Startale and Moto.'],
  [/Oui Capital backs PaySika/i, 'Recorded that investor Oui Capital backed PaySika.'],
  [/add PaySika/i, 'Added PaySika, a chat-first neobank for French-speaking Africa.'],
  [/add Mine/i, 'Added Mine, a Swiss app where you hold your own money (self-custody).'],
  [/add Flex/i, 'Added Flex, a brand-new "unicorn" app, right after its big funding round.'],
  [/close the metadata gaps/i, 'Filled in missing details — terms, privacy, home countries, founders and investors — for the seven newest apps.'],
  [/fizen: retag/i, 'Re-labelled Fizen as a travel & digital-nomad app to match how it now describes itself.'],
  [/\+SurfCash/i, 'Added SurfCash, an app that turns stablecoins into local QR payments for travellers.'],
  [/the U-card index/i, 'Built a page comparing all 90 cards you can spend stablecoins with, and added two more apps.'],
  [/\+4 nomad-wave money apps/i, 'Added four travel/nomad money apps (Lava, COCA, Karta, Hyperbeat) and renamed the travel category.'],
  [/HongShan listed under two names/i, 'Fixed a duplicate: the investor HongShan was listed twice, now merged.'],
  [/add Flouci/i, 'Added Flouci, a Tunisian all-in-one app with a free account and card.'],
  [/Oui Capital.*Moniepoint/i, 'Recorded Oui Capital as an early investor in Moniepoint.'],
  [/early investors — top VCs/i, 'Added the main investors behind each neobank, with links to them.'],
  [/link-rot repair|shareable filter URLs/i, 'Fixed broken links and made filtered views shareable by copying the web address.'],
  [/SEO, AI-agent surface/i, 'General polish: better search-engine visibility, support for AI crawlers, and mobile fixes.'],
];
/* strip a "type:" prefix and capitalise, as a readable fallback */
const humanize = s => {
  const t = s.replace(/^[a-z0-9+ ]+:\s*/i, '').replace(/\s*—.*$/, '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : '';
};
const plainOf = subj => (PLAIN.find(([re]) => re.test(subj)) || [])[1] || humanize(subj);

/* Curated product & platform releases — shipped surfaces, fields and
   capabilities that don't surface as a data.json diff (a new page, an API, a
   whole language). The dataset section below is generated; this list is
   maintained by hand. Newest first; dates are the ship (merge) date. */
const RELEASES = [
  { date: '2027-01-02', tag: 'fix', title: 'Subscribing takes one step',
    body: 'The newsletter boxes used to open Substack, where you had to press Subscribe again. Anyone who stopped there was not signed up. The boxes now hold the real form, so it happens on the page. We also corrected a line that said there is no paid tier: the newsletter is free, and paying to support it is optional.',
    links: [['/report/', 'get the report']] },
  { date: '2027-01-01', tag: 'fix', title: 'A clearer report page',
    body: 'The newsletter signup and the download now come first, and all six editions are shown with their covers. Until today the page still said "inside the august edition" and the homepage linked to July. That list now updates itself.',
    links: [['/report/#editions', 'all editions']] },
  { date: '2027-01-01', tag: 'new', title: 'The State of Neobanks № 06 — January 2027',
    body: 'The January edition: 61 pages on 395 verified-active neobanks. There was no December edition, so it covers two months: 21 arrived and 8 left. New this time is a page on who owns the neobanks: 67 belong to a larger group, and seven sales from 2026 are listed with their buyers. Older sentences were corrected too. Earlier editions still held up Gnosis Pay and Payy as model crypto cards, and both have since closed.',
    links: [['/report/', 'read № 06'], ['/report/2027-01/', 'the web edition']] },
  { date: '2027-01-01', tag: 'data', title: 'Wirex is now self-custodial, and Oversee Pay joins',
    body: 'A reader asked us to add Wirex One. Checking it showed our Wirex profile was out of date: Wirex closed its old app on 30 September and moved customers to Wirex One, where the wallet keys sit with the user and not with Wirex. The profile now says so, with the new terms and the wirex.one address. The cashback and yield on it are the company\'s own "up to" figures. The United States and Singapore are off the profile, because Wirex does not list them among its card countries. Oversee Pay is new: a dollar account for Pakistanis abroad, with account details in the US, UK, EU and UAE, run through regulated partners. Its card is announced but not out yet. Two other leads were checked and left out for now: Able Finance has no public site we could verify, and ZIG Finance sells yield products to apps and is not a neobank. 394 active becomes 395.',
    links: [['/n/wirex/', 'Wirex'], ['/n/oversee-pay/', 'Oversee Pay']] },
  { date: '2027-01-01', tag: 'new', title: 'Sponsored roles on the jobs board',
    body: 'The jobs board can now show sponsored roles in a separate block above the list. They are always labelled, have an end date, and disappear when the employer closes them. The list below keeps its order.',
    links: [['/partner/#hiring', 'feature your roles']] },
  { date: '2027-01-01', tag: 'new', title: 'A way in for employers on the jobs board',
    body: 'Every jobs page now has one line for people who hire, leading to the partner page with hiring already selected. Featured roles are always labelled as sponsored and change nothing else about the board.',
    links: [['/partner/#hiring', 'feature your roles']] },
  { date: '2027-01-01', tag: 'fix', title: 'Clearer visit counting',
    body: 'Opening a role on the jobs board and clicking through to apply are now counted separately; both used to count as an application. We also count when a newsletter form is seen and when a message to us is delivered. No email addresses or typed text are included in these counts.',
    links: [['/jobs/', 'the jobs board']] },
  { date: '2027-01-01', tag: 'new', title: 'The "who owns" pages answer in the title',
    body: 'Each neobank has a page on who owns it, and its title used to repeat the question. It now gives the answer our record supports: the parent company, the buyer, the main backers, the founders, or that it is listed. More than fifty pages also gain an owner they did not name before, Sony Bank among them. Three records were out of date and now show their buyers: Brex (Capital One), Step (Beast Industries) and Curve (Lloyds Bank). Where our record is not clear, the title still asks.',
    links: [['/n/sony-bank/who-owns/', 'Sony Bank'], ['/n/monzo/who-owns/', 'Monzo']] },
  { date: '2027-01-01', tag: 'new', title: 'Subscribe from the jobs board',
    body: 'Every page of the jobs board now has a newsletter box: the board itself, each department, each employer and each role. The Brazilian pages have it in Portuguese, though the newsletter is in English. It is the same free weekly email as everywhere else on the site.',
    links: [['/jobs/', 'the jobs board'], ['/pt/jobs/', 'vagas no Brasil']] },
  { date: '2026-12-26', tag: 'data', title: 'Eight neobanks to the graveyard, after the first full recheck since October',
    body: 'Nothing had checked the active list for closures since 13 October, so on 12 December every one of the 402 entries was rechecked: each homepage fetched, app-store listings read for the doubtful ones, and the news and regulator record searched for anything small, redirected or already flagged. Eight had closed or stopped taking customers. Greenwood closed every account on 19 November as its Coastal Community Bank program ended. MoCaFi filed for Chapter 7 in March. Paraguay\'s central bank put ueno bank into resolution on 2 November. Payy froze after a bridge exploit on 24 September and said its wallet would shut for good. Cypher was bought by Nium and switched off on 6 September. Buenbit became Nexo Argentina. Gnosis Pay and the 1inch Card had closed to new customers and announced their end for 20 and 18 December. Each is in the graveyard with its cause and date. 402 active becomes 394.',
    links: [['/graveyard/', 'the graveyard']] },
  { date: '2026-12-25', tag: 'fix', title: 'Two headquarters corrected: UglyCash and Meru',
    body: 'In the model test, no model agreed with our record of where five neobanks are based, so we checked those records again. Two were wrong. UglyCash is based in San Francisco, not San Juan: the Puerto Rico address on its legal page belongs to the regulator. Meru is run by a Florida company with its corporate address in Miami, not one in Bogotá. Mine and Ethena Pay stay as they were. So does Solid, whose own pages name two different companies. The published model scores were marked against the old records and have not been changed.',
    links: [['/n/uglycash/', 'UglyCash'], ['/n/meru/', 'Meru']] },
  { date: '2026-12-15', tag: 'new', title: 'GPT-6.3 Astra on the leaderboard',
    body: 'We put GPT-6.3 Astra through the same three questions about neobanks. It got 154 of 179 answers right, against 158 for GPT-6.2 Astra. It gave fewer confident wrong answers, 5 against 8, and said it did not know more often, 20 times against 13. One run each, so gaps this small could be noise.',
    links: [['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-14', tag: 'new', title: 'New post: DeepSeek\'s agent checkpoint knows the same neobank facts',
    body: 'A new post compares DeepSeek\'s two V4.1 Flash checkpoints on the three leaderboard questions. The December one, built for agent work, got 155 of 179 answers right; October got 157. Of December\'s 21 wrong answers, 17 are on neobanks October also got wrong. Better at acting is not the same as knowing more.',
    links: [['/blog/deepseek-flash-1214-neobank-facts/', 'the post'], ['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-14', tag: 'new', title: 'DeepSeek\'s December checkpoint on the leaderboard, next to October\'s',
    body: 'DeepSeek has a new V4.1 Flash checkpoint, 1214, aimed at agent work. We put it and the October checkpoint, 1017, through the same three questions on the same day. On neobank facts nothing moved: the December checkpoint got 155 of 179 answers right and 21 wrong, the October one 157 right and 20 wrong. Both miss the same things, mostly where newer web3 apps are based. One run each.',
    links: [['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-12', tag: 'fix', title: 'The language menu opens again on every page',
    body: 'On a computer, clicking the globe in the header did nothing on any page except the home page: the list of languages opened, but the header cut it off before it could be seen. It now shows on profiles, comparisons, the blog, the jobs board and the translated pages. Phones were not affected.',
    links: [['/it/', 'the Italian pages']] },
  { date: '2026-12-11', tag: 'data', title: 'Four new neobanks, and the rest of two discovery runs checked',
    body: 'hashbank (a licensed Georgian bank with a Visa card and crypto in the same app), SME Bank (a Lithuanian specialised bank for small businesses), Odola (a US account for immigrants from WorldRemit\'s founder, banking by Lead Bank) and Ownbit (a self-custodial multisig wallet, submitted by its team) join the directory. Each was checked against its own terms, licence record or launch release first. From the same scans, yomo (CIB\'s digital bank in Egypt) and the VEON and Square digital bank in Bangladesh are licensed but not yet open, so they wait; Ayan Capital is a car-finance lender with no account yet; and Layer One turned out to be a podcast about Ethena Pay, already listed.',
    links: [['/n/hashbank/', 'hashbank'], ['/n/sme-bank/', 'SME Bank'], ['/n/odola/', 'Odola'], ['/n/ownbit/', 'Ownbit']] },
  { date: '2026-12-09', tag: 'new', title: 'Two Apertus models on the leaderboard',
    body: 'The leaderboard adds Apertus, the open model from the Swiss AI Initiative, in two versions, both run offline on a laptop. Apertus v1.5 8B got 113 of 179 answers right and 51 wrong. The September 2025 Apertus 8B got 108 right and 54 wrong, the most wrong answers on the board, and it called all 60 neobanks on the custody question custodial, self-custodial wallets included. v1.5 told them apart: 45 right and 7 wrong. One run each.',
    links: [['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-09', tag: 'fix', title: 'Model scores re-marked against the corrected records',
    body: 'After the five corrections below, every model answer was marked again; no model was re-run. Most scores rose by a point or two. Across the 17 hosted models, 74% of answers are now right, 20% are "I don\'t know" and 6% are wrong, against 72%, 20% and 8% before. GPT-6.2 Astra moves to the top of the board with 158 of 179, two ahead of GPT-6.2 Sol. The bank question now covers 59 neobanks, because UR\'s fintech licence is neither of its two answers. The first run of five open models moves from 69% right to 71%. The post, the leaderboard source and the report source carry the new figures.',
    links: [['/blog/ai-models-who-holds-your-money/', 'the post'], ['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-09', tag: 'fix', title: 'Five records corrected after the model test flagged them',
    body: 'In the model test, most models disagreed with our record on five neobanks. We checked each against the company\'s own pages and the models were right. UR is not a licensed bank: it runs on a Swiss fintech licence and is based in Zurich. Fiat24, the same company, holds customers\' deposits itself, so it is custodial. Félix is based in Miami, not Mexico City. Peanut is run by a London company, not one in Zug. Yellow Card is a US company, not a Nigerian one; recent press puts its head office in Atlanta. The published model scores were marked against the old records and have not been re-marked yet.',
    links: [['/n/ur/', 'UR'], ['/n/fiat24/', 'Fiat24'], ['/n/felix/', 'Félix'], ['/n/peanut/', 'Peanut'], ['/n/yellow-card/', 'Yellow Card']] },
  { date: '2026-12-09', tag: 'new', title: 'A technical report on the model test, with a DOI',
    body: 'The three-question model test is now written up as a short technical report, published on Zenodo. Across 3,060 answers from 17 hosted models, 72% agree with our record, 20% are "I don\'t know" and 8% are wrong with no hedge. The report also looks at where models decline: most do so on questions the other models miss too, and three decline about as often on easy questions as on hard ones. Every answer behind it is public as a Hugging Face dataset with its own DOI. Not peer reviewed; one run per model.',
    links: [['https://doi.org/10.5281/zenodo.25019581', 'the report'], ['https://doi.org/10.57967/hf/12332', 'every answer'], ['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-09', tag: 'new', title: 'The model test post, now with the six new models',
    body: 'The post on what AI models know about neobanks gains a section on the six models added to the leaderboard this week, with each one\'s score on the three questions and its count of wrong answers. It sets Qwen4 beside Qwen3: 120 and 119 answers right of 180, with 10 wrong answers against 53.',
    links: [['/blog/ai-models-who-holds-your-money/', 'the post'], ['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard']] },
  { date: '2026-12-08', tag: 'new', title: 'Six more models on the leaderboard',
    body: 'The leaderboard for the three neobank questions gains six models: GPT-6.2 Astra, Gemini 4 Neon, Gemini 4 Hydrogen, Amazon Ergo, Qwen4 35B-A3B and Inkling 2 Mini. Qwen4 got 120 of 180 answers right against 119 for Qwen3, with 10 wrong answers where Qwen3 gave 53, though Qwen3 ran on a laptop and Qwen4 on a hosted provider. Inkling 2 Mini said "I don\'t know" to about two thirds of the questions and was wrong three times. One run each.',
    links: [['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard'], ['https://www.kaggle.com/benchmarks/neobankbeat/neobank-facts', 'the benchmark']] },
  { date: '2026-12-08', tag: 'new', title: 'The model test, now three questions and eleven hosted models',
    body: 'The post on what AI models know about neobanks gains a section on the two new questions. Across eleven hosted models, the closed ones included, 83% of answers were right on whether a neobank is a licensed bank, 72% on who holds the money and 65% on which country it is based in, where nearly one answer in five named the wrong country. The best model got 86% of all three right. Every score is on the leaderboard.',
    links: [['/blog/ai-models-who-holds-your-money/', 'the post'], ['https://huggingface.co/spaces/andreolf/who-holds-your-money-leaderboard', 'the leaderboard'], ['https://www.kaggle.com/benchmarks/neobankbeat/neobank-facts', 'the benchmark']] },
  { date: '2026-12-07', tag: 'new', title: 'Two more Kaggle tasks: is it a bank, and where is it based',
    body: 'The custody question now has company. Two new public Kaggle Benchmarks tasks ask a model, from memory, whether each of 60 neobanks is a licensed bank and which country each of another 60 is based in, with the directory as the answer key. On the first run a hosted model got 58 and 43 of 60 right; an open model on a laptop got 43 and 32, and every one of its 17 mistakes on the bank question was a real licensed bank called "not a bank". All three tasks sit in one public benchmark, Neobank facts.',
    links: [['https://www.kaggle.com/benchmarks/neobankbeat/neobank-facts', 'the benchmark'], ['https://www.kaggle.com/benchmarks/tasks/neobankbeat/is-it-a-bank', 'is it a bank'], ['https://www.kaggle.com/benchmarks/tasks/neobankbeat/where-is-it-based', 'where is it based']] },
  { date: '2026-12-07', tag: 'new', title: 'The custody test, re-run on a laptop and published as a Kaggle task',
    body: 'The question from the model test is now a public Kaggle Benchmarks task anyone can run on another model. The post adds four new results: a hosted model at 82% right, and three open models running offline on a laptop at 80%, 73% and 68%, with the time, tokens and energy each one took for 60 questions.',
    links: [['/blog/ai-models-who-holds-your-money/', 'the post'], ['https://www.kaggle.com/benchmarks/tasks/neobankbeat/who-holds-your-money', 'the Kaggle task']] },
  { date: '2026-12-07', tag: 'new', title: 'What five AI models get wrong about who holds your money',
    body: 'A new post reports the test behind last month\'s six corrections. Five open AI models were asked whether the company or the user holds the money at 60 of the neobanks. From memory they were right 69% of the time and confidently wrong 15%, rising to 34% wrong for web3-native apps. With one row of our data in the prompt, all five got every answer right. Every answer now ships with the dataset on Hugging Face and Kaggle as model-answers.csv, and a Kaggle notebook rebuilds the tables.',
    links: [['/blog/ai-models-who-holds-your-money/', 'the post'], ['/data/', 'the dataset']] },
  { date: '2026-11-25', tag: 'fix', title: 'Six entries corrected after a model test',
    body: 'We asked five open AI models who holds the money at 60 of the neobanks, with and without our own record in front of them. Reading where they disagreed with us turned up entries that contradicted themselves. XPlace, AllScale and Kontigo were recorded as custodial while their own terms say the user holds the keys; all three are now self-custodial. Nagad and bKash were counted as licensed banks, but both run on a mobile money licence (Nagad was granted a digital bank licence in June 2024 that was suspended that August), so they are now payment institutions. Plutus was filed under self-custodial software and is an e-money card. The charts moved with them: 339 custodial and 58 with the keys left to the user, and 139 licensed banks.',
    links: [['/#datasec', 'the charts'], ['/n/xplace/', 'XPlace'], ['/n/allscale/', 'AllScale'], ['/n/kontigo/', 'Kontigo']] },
  { date: '2026-11-25', tag: 'new', title: 'Four charts counted from the directory itself',
    body: 'The data tab has four new charts that come from the 398 entries rather than from anyone else\'s report: who holds the money (custody, split by category), what kind of licence stands behind each one, the 15 countries where most are based, and the 15 investors with the most companies in the directory. They are counted when the page loads, so they move the moment an entry is added or corrected.',
    links: [['/#datasec', 'the charts']] },
  { date: '2026-11-25', tag: 'data', title: 'Every chart figure re-read against its source',
    body: 'The 73 figures on the charts were opened again, one by one, by a reader who was not told what number to expect. 65 matched as linked. Six more were right but linked to a page that did not show them: Cash App, Mercado Pago and Wise now link the full-year filings their numbers come from. Two remain weaker than the rest: Monobank\'s source could not be reached, and T-Bank\'s is a third-party summary of its results. Two labels were tightened to the source\'s own words: OPay reports gross transaction value, and Moniepoint counts businesses and individuals together. The third-quarter results that were not out last week are in: PagBank (R$131.4B, 33.6M clients), Klarna ($36.1B, 122M active consumers) and PicPay (R$175.0B, 72M accounts).',
    links: [['/#datasec', 'the charts']] },
  { date: '2026-11-25', tag: 'data', title: 'Newtek Bank added',
    body: 'Newtek Bank joins the directory, the 398th entry. It is a branchless US national bank for small businesses, owned by NewtekOne: business checking with no fees, a free Visa debit card and business loans. It came in as a lead from the weekly discovery run and was checked against the FDIC register (certificate 18734, supervised by the OCC, $2.6B in deposits at 30 September 2026). The same review left out TPBank Biz, a traditional bank\'s corporate app, and a Bangladesh digital bank that is licensed but not yet open.',
    links: [['/n/newtek-bank/', 'Newtek Bank'], ['/for/smb-and-startups/', 'neobanks for small businesses']] },
  { date: '2026-11-16', tag: 'data', title: 'Charts brought up to November 2026, with a date on every one',
    body: 'The charts were last researched in July and most user figures were from 2024. Every chart now says when it was last checked. Reported users went from 23 companies to 37, 30 of them with a 2026 figure and each with a link to its source; a few changed metric because the company now reports a narrower one (Chime counts active members, GCash monthly actives). Volume watch is split into payment volume, deposits and crypto cards, with last full year and latest quarter in separate columns so a quarter is never read against a year, and it gains Revolut, Chime, SoFi, Monzo, Starling, Banco Inter, PicPay, GCash, Moniepoint, KakaoBank and Klarna. Stablecoin supply is $289B, down from a $314B peak in May. A new chart shows crypto card spend passing $1B a month in 2026. Two figures were removed because their sources could no longer be found.',
    links: [['/#datasec', 'the charts']] },
  { date: '2026-11-16', tag: 'new', title: 'Search a country, get its page',
    body: 'Typing a country into the directory search already narrowed the grid, but nothing said that the country has a page of its own. Now a line above the results says how many neobanks are based there and how many are verified as available, with links to the full country page and to the fit check for that country. It understands the short forms too: UK, USA, UAE. And a search that finds nothing now names what you typed and offers the form to suggest a neobank that is missing.',
    links: [['/?q=nigeria', 'try it with Nigeria'], ['/countries/nigeria/', 'neobanks in Nigeria'], ['/map/', 'all countries']] },
  { date: '2026-11-15', tag: 'new', title: 'Crypto cards, narrowed down',
    body: 'People choosing a card to spend crypto with were landing on single alternatives pages and had one flat table to work from. There is now a crypto cards hub that starts from the questions that decide the choice: who holds the keys, what it pays back, whether the wallet needs identity checks, and whether the card works in your region. Eleven lists, each with custody, network, cashback, yield and KYC side by side, and no cashback ranking, because that number is the least reliable thing about a card.',
    links: [['/crypto-cards/', 'crypto cards'], ['/crypto-cards/self-custodial/', 'self-custodial cards'], ['/stablecoin-cards/', 'the full table']] },
  { date: '2026-11-15', tag: 'fix', title: 'Pages that used to end now lead somewhere',
    body: 'A job listing kept its only apply button under the whole description; it now also sits under the title, and the page goes on to the employer\'s other open roles and to similar roles at other neobanks. Comparison pages, which people read to the end and then left, now offer the other comparisons for each side and the alternatives to either. Pages on who owns a neobank link to how it compares. The footer is regrouped by who is reading, with jobs first.',
    links: [['/jobs/', 'the job board'], ['/vs/', 'comparisons']] },
  { date: '2026-11-15', tag: 'new', title: 'Vagas em português, and a feed for every employer',
    body: 'Brazil sends this site more job searches than any other country, and they are written in Portuguese. The four Brazilian neobanks on the board (C6 Bank, Banco Inter, Nubank and Neon) now have their jobs pages in Portuguese, alongside a page of every role based in Brazil, including those at foreign neobanks hiring there. Every hiring company and every department also has its own feed of new roles, so you can follow one employer or one line of work instead of the whole board.',
    links: [['/pt/jobs/', 'vagas no Brasil'], ['/pt/jobs/at/c6-bank/', 'Vagas C6 Bank'], ['/jobs/at/', 'neobanks hiring now']] },
  { date: '2026-11-15', tag: 'fix', title: 'A closed job listing now leads somewhere',
    body: 'A role that had been filled answered with a dead end, and those were most of the missing pages people reached. A closed listing now takes you to that company\'s jobs page, which says the role has closed and shows what is open instead.',
    links: [['/jobs/at/', 'neobanks hiring now']] },
  { date: '2026-11-15', tag: 'new', title: 'A jobs page for every neobank that is hiring',
    body: 'Half of the searches that reach this site are job searches, and they name the employer. Each hiring neobank now has its own page listing every open role by team, with where the roles are and a link to the company profile, so the page stays put when a single listing closes. Brazilian employers are titled the way people search for them. The pages that answer who owns a neobank now lead with who is behind it before the licence, alternatives pages name the alternatives up front, and comparisons state what actually differs. Chime is now recorded as a listed company (Nasdaq: CHYM, June 2025).',
    links: [['/jobs/at/', 'neobanks hiring now'], ['/jobs/at/c6-bank/', 'C6 Bank jobs'], ['/n/chime/who-owns/', 'who owns Chime']] },
  { date: '2026-11-15', tag: 'fix', title: 'A site-wide audit: the stale homepage count, and what crawlers could not see',
    body: 'The homepage title, its share card text, its dataset markup and its footer still said 379 neobanks while the directory tracked 397; those places are now tied to the live count. The homepage also lists every profile as a plain link before any script runs, so a crawler that does not run JavaScript finds them. Profiles name their verified X account in their markup. Job pages stop printing a raw listing id in their titles and stop calling every role full-time. A post scheduled for a later date is no longer indexable before its day. The field dictionary now says which fields are reserved and still empty.',
    links: [['/', 'the directory'], ['/n/', 'all profiles A–Z'], ['/data/', 'the field dictionary']] },
  { date: '2026-11-02', tag: 'data', title: 'Fifteen new neobanks, and twenty-one we checked and left out',
    body: 'Four weeks of discovery leads, checked name by name. In: Shield (US business accounts for exporters, paid in USDT, settled in USD), Cloud9 (Kenyan multi-currency accounts), Mukuru (the remittance company\'s Bank Zero account), Simple. (Attijariwafa bank\'s Moroccan neobank), Jingle Pay (UAE), Tam (Kuwait Finance House\'s youth bank), PEPPER (Bank Leumi), FACILE (Pacific National Bank), Ping An Digital Bank (Hong Kong), Green Link Digital Bank (Singapore), FAKTUS, Helios, BUUT, Juni and Chase Germany. Out, each for a stated reason: shut down (Ubanku, Elas, STACK, Wicket, Jenius Bank in the US, GIG-A, bnc10, TBC\'s Space), acquired (Dzing, now Nebeus), lenders (OmniBnk), infrastructure (Pieverse, Kwara, Kaleidofin, Inypay, NYMBUS), not yet live (XORA\'s card, Gargoura, Moneeys), and incumbents (TASCOMBANK, Wing Bank, Signature Bank).',
    links: [['/n/shield/', 'Shield'], ['/n/mukuru/', 'Mukuru'], ['/n/chase-germany/', 'Chase Germany'], ['/n/buut/', 'BUUT']] },
  { date: '2026-11-02', tag: 'new', title: 'The State of Neobanks № 05 — November 2026',
    body: 'The November edition: 60 pages on 382 verified-active neobanks, pinned to its own snapshot. Against October, none arrived and three left: Copper, Charlie and Ellevest had all closed before the sponsor-bank audit caught them, and the edition says when each one shut. The outlook chapter and the "next edition" note are now computed from the month too. In October both still said September.',
    links: [['/report/', 'read № 05'], ['/report/2026-11/', 'the web edition']] },
  { date: '2026-11-02', tag: 'data', title: 'The US charter wave, recorded',
    body: 'Chime agreed to buy Stride Bank, its sponsor of seven years, for $590M, and Revolut won conditional OCC approval for a US national bank. Valley National Bancorp agreed to buy Bluevine. All three are now noted on the profiles. None has closed, so the licence types stay as they are until the regulators sign off.',
    links: [['/n/chime/', 'Chime'], ['/n/revolut/', 'Revolut'], ['/n/bluevine/', 'Bluevine']] },
  { date: '2026-10-13', tag: 'data', title: 'Three neobanks to the graveyard, and the sponsor banks rechecked',
    body: 'Checking every US sponsor-bank relationship for a post on who holds the money behind American neobanks turned up three that had closed while still listed as active: Copper ended its bank accounts in May 2024 when Synapse collapsed, Charlie closed its accounts for Americans over 62 on 22 January 2026, and Ellevest left consumer banking in 2025. All three are in the graveyard with their causes, under a new fourth kind, wound down, for products a company closed itself. Dave\'s record now shows its move from Evolve to Coastal Community Bank, Mercury\'s its 2024 exit from Evolve, and Greenwood, Step, Till and GoHenry were brought up to date. 385 active becomes 382.',
    links: [['/graveyard/', 'the graveyard'], ['/infra/', 'the sponsor banks']] },
  { date: '2026-10-05', tag: 'new', title: 'The State of Neobanks № 04 — October 2026',
    body: 'The October edition: 60 pages on 385 verified-active neobanks, pinned to its own snapshot. Against September, four arrived and none left — three traditional and one web3-native, with the partner-bank model up two and niche-first neobanks up three. The edition\'s narrative is now computed from the month\'s own numbers: until this one, a few sentences written for August were reprinted unchanged, and in September that meant counting a rebrand as a death.',
    links: [['/report/', 'read № 04'], ['/report/2026-10/', 'the web edition']] },
  { date: '2026-10-05', tag: 'data', title: 'Four new neobanks, and twenty we checked and left out',
    body: 'Ethena Pay (a self-custodial USDe money app with a non-US Visa card), DNERO (a US-to-Mexico account for Latinos, deposits at a Puerto Rico bank that is not FDIC-insured), Casas Bahia Pay (the Brazilian retailer\'s e-money account, formerly banQi) and Mela (a US account with licensed transfers home for the Ethiopian diaspora) join the directory. Each came out of the weekly discovery scan and was verified against its own terms or regulator record before going in. The other names that scan surfaced were checked too and left out for a stated reason: shut down (Oxygen, GloriFi), acquired (Nerve, PayDay), lenders with no account product (Lupiya, Fingular, Vexi, StashFin), infrastructure (FinHarbor, NTT Data), or not verifiable as live (Stretch, Zurp, Pebble, KoinWorks NEO).',
    links: [['/n/ethena-pay/', 'Ethena Pay'], ['/n/dnero/', 'DNERO'], ['/n/casas-bahia-pay/', 'Casas Bahia Pay'], ['/n/mela/', 'Mela']] },
  { date: '2026-09-22', tag: 'new', title: 'The State of Neobanks № 03 — and three posts that publish themselves',
    body: 'The September edition is out: 60 pages on 381 verified-active neobanks, with month-over-month deltas against August — 379 to 381, three added, one departed, and the one that departed was a rebrand rather than a death. Every figure is pinned to a snapshot committed alongside the edition, so the PDF you download and the numbers quoted here cannot drift apart later. Three new posts are queued behind it, dated ahead and held out of the index, the feed and the sitemap until their day arrives.',
    links: [['/report/', 'read № 03'], ['/blog/', 'the blog']] },
  { date: '2026-09-15', tag: 'new', title: 'The 334 that hold a copy of your passport',
    body: 'Revolut disclosed customer passports, verification selfies and transaction histories to someone who emailed from a real government agency domain — not a hack, but the legal-disclosure process every regulated firm is obliged to run, deceived by a well-formed request. That makes the useful question structural rather than about one firm, so the dataset answers it: a new cut lists every neobank that collects and retains a government ID. It completes the KYC family, where the two smaller answers already had pages and the biggest one did not.',
    links: [['/kyc/id-verification/', 'all 334'], ['/blog/revolut-data-request-scam/', 'the post']] },
  { date: '2026-09-14', tag: 'fix', title: 'Every page told the truth about when it last changed',
    body: 'Dates on this site track the data, not the build — a page says "updated 2026-09-11" because that is when its facts last moved, and claiming otherwise would be claiming freshness we did not earn. One of the five crons had been quietly breaking that: it rebuilt the site from a shallow clone, where the git history the builders read the dates out of is simply absent, so it fell back to stamping its own run date across 3,300 pages and committing it. The daily rebuild corrected them at 05:41 and this undid it at 06:07, every day. Both the dates and the check that should have caught it are fixed.',
    links: [['/changelog/', 'the dataset log']] },
  { date: '2026-09-11', tag: 'data', title: 'Nubank enters the US — and the dataset catches up',
    body: 'Nu launched US products on 10 September through a partner bank while its conditional OCC charter is organised, and reported 139M customers in Q2 2026 — its first quarter above $1B in net income. The profile now carries the new figure, the United States in its availability, and the partner-bank arrangement alongside its three banking licences. The wider point got a post: in the US only 10 of the 61 neobanks we track hold their own charter.',
    links: [['/blog/nubank-enters-the-us/', 'read the post']] },
  { date: '2026-08-19', tag: 'new', title: 'Six more chapter seats open',
    body: 'The chapter model goes global: Latin America, Asia, Europe, North America, MENA and Oceania each get their own radar page — regional stats, category mix, country breakdown and full roster computed from the dataset, with the steward seat open — plus a dotted continent map per chapter, HQ countries lit in the wave colors. Same trial everywhere: four sourced radar entries plus one audit pass of the region\'s rows puts your name on the page.',
    links: [['/latam/', 'take a seat']] },
  { date: '2026-08-18', tag: 'new', title: 'The Africa chapter: an on-ground neobank radar',
    body: 'Most coverage of African fintech is written from London or San Francisco. The new Africa Neobank Radar is the opposite: a running, sourced log of the developments that matter across African digital banking — maintained on the ground, versioned in the open repo, reviewed like every other change. It debuts the chapter model: radar + data stewardship of the region\'s rows, earned through four sourced entries and a full audit pass. LatAm, Southeast Asia, MENA — the seats are open.',
    links: [['/africa/', 'the radar']] },
  { date: '2026-08-17', tag: 'new', title: 'A menu that breathes + a grouped footer',
    body: 'The header\'s eight flat links become three direct links and a ☰ menu that slides a full-height panel in over the page — every surface on the site, grouped by intent (find a bank / research / data), reachable from anywhere in one tap. The footer\'s 24-link row becomes four labeled columns. Native HTML details underneath: crawlable, no JS required, Esc/scrim/outside-click to close.',
    links: [['/', 'try it anywhere']] },
  { date: '2026-08-17', tag: 'new', title: 'The graveyard — dead neobanks, archived not deleted',
    body: 'Why a neobank fails is worth more than why one succeeds, so delistings now move to a permanent archive instead of vanishing: full last-known profile, delisting date and the cause of death, traced (partner-rail exits, acquisitions, a regulator liquidation). Machine-readable too, as the graveyard array in data.json.',
    links: [['/graveyard/', 'visit the graveyard']] },
  { date: '2026-08-17', tag: 'new', title: 'How AI perceives the neobanks: 10 spirit animals',
    body: 'A lighter one: we asked a locally-run image model what animal each neobank evokes — no brand briefs, no art direction. Revolut came back an octopus with a tentacle in everything, MetaMask a fox holding the keys, WeBank a dragon. All ten portraits plus a poster, free to share with attribution.',
    links: [['/blog/neobank-spirit-animals/', 'see all ten']] },
  { date: '2026-08-16', tag: 'new', title: 'Ask AI — agent mode for the whole dataset',
    body: 'Type any neobank question and hand it to ChatGPT, Claude or Perplexity with one click — pre-instructed to answer from the open dataset, cite the profile page behind every claim, explain who legally holds the money, and say "unverified" instead of guessing. The zero-typing alternative stays at find-your-fit; power users get the MCP server.',
    links: [['/ask/', 'ask anything']] },
  { date: '2026-08-14', tag: 'fix', title: 'One-step report download',
    body: 'The report gate now completes in one flow on the page: subscribe in the embedded form and the PDF download starts the moment you finish — no redirect to Substack, no second tab, desktop and mobile alike.',
    links: [['/report/', 'get the report']] },
  { date: '2026-08-13', tag: 'new', title: 'The State of Neobanks № 02 — August',
    body: 'The second monthly report ships — and the first with month-over-month deltas: what changed since July, a "why they died" graveyard page tracing every delisting to its cause (Synapse fallout, partner-bank exits, a regulator liquidation), and the month\'s new arrivals. 60 pages, free, every figure reproducible from the open dataset.',
    links: [['/report/', 'read the report']] },
  { date: '2026-08-13', tag: 'new', title: 'The money map on every profile',
    body: 'Each neobank profile now carries a "money map": who legally holds your balance, who keeps the authoritative ledger, what protection applies if it fails, and how you get your money back — a protection tier derived only from the verified custody and regulation fields.',
    links: [['/blog/who-holds-your-money/', 'the thinking behind it']] },
  { date: '2026-08-12', tag: 'new', title: 'World map + header language switcher',
    body: 'A per-country world map shades every country by how many neobanks are headquartered there, each tile linking to that country\'s list. The language chooser also moved into the header, top-right, so the five localized editions are one tap from any page.',
    links: [['/map/', 'the world map']] },
  { date: '2026-08-11', tag: 'new', title: 'MCP server for AI assistants',
    body: 'Point Claude — or any Model Context Protocol client — at neobankbeat and it answers from the live, cited dataset instead of stale training memory. Five read-only tools over all ' /* count filled at render */ ,
    links: [['/mcp/', 'how to use it'], ['/blog/neobankbeat-mcp-server/', 'launch post']], countSuffix: ' neobanks.' },
  { date: '2026-08-11', tag: 'new', title: 'Funding stage + sortable database',
    body: 'Every neobank now carries a normalized funding stage — Pre-seed through Series C+, Public and Acquired — so you can filter the directory by maturity. A new /database/ view puts the whole dataset in one sortable, scannable table.',
    links: [['/database/', 'open the database'], ['/data/', 'field reference']] },
  { date: '2026-08-11', tag: 'new', title: 'Feature matrix + semantic search',
    body: '19 verified feature flags per neobank (yield, stablecoins, self-custody, IBAN, virtual cards and more) collected into one comparison grid, plus an in-browser semantic search that runs entirely client-side — no backend, works offline.',
    links: [['/matrix/', 'feature matrix'], ['/search/', 'smart search']] },
  { date: '2026-08-09', tag: 'i18n', title: 'Five languages',
    body: 'Profiles, head-to-head comparisons and country pages localized into German, Italian, French, Spanish and Portuguese — with reciprocal hreflang, localized metadata and a language switcher in the footer, so non-English searchers can find the right neobank in their own language.',
    links: [['/de/', 'Deutsch'], ['/es/', 'Español'], ['/pt/', 'Português']] },
  { date: '2026-08-08', tag: 'data', title: '11 neobanks added + "emerging" status',
    body: 'Eleven community-submitted neobanks added after hands-on verification, and a new "emerging" status introduced for pre-launch names — the directory can now track what is coming without pretending it is already live.',
    links: [['/browse/', 'browse the directory']] },
];

/* commits touching data.json, oldest → newest */
/* format-local, not short: --date=short renders in the author's own timezone,
   so a data commit made from Japan after 09:00 local landed in the changelog
   dated a day ahead of every other date on the site, which is all UTC. */
const commits = git(`log --format='%H|%ad|%s' --date=format-local:%Y-%m-%d -- data.json`)
  .trim().split('\n').map(l => {
    const [hash, date, ...s] = l.replace(/^'|'$/g, '').split('|');
    return { hash, date, subject: s.join('|') };
  }).reverse();

const entsAt = hash => {
  try {
    const raw = git(`show ${hash}:data.json`);
    const d = JSON.parse(raw);
    return d.entities || d;
  } catch { return null; }
};

const entries = [];
let prev = null;
for (const c of commits) {
  const ents = entsAt(c.hash);
  if (!ents) continue;
  const byName = new Map(ents.map(e => [e.name, e]));
  if (prev) {
    const prevBy = prev.byName;
    const added = [...byName.keys()].filter(n => !prevBy.has(n));
    const removed = [...prevBy.keys()].filter(n => !byName.has(n));
    const updated = [...byName.keys()].filter(n =>
      prevBy.has(n) && JSON.stringify(byName.get(n)) !== JSON.stringify(prevBy.get(n)));
    if (added.length || removed.length || updated.length) {
      entries.push({ ...c, total: ents.length, added, removed, updated });
    }
  } else {
    entries.push({ ...c, total: ents.length, added: [], removed: [], updated: [], baseline: true });
  }
  prev = { byName };
}
entries.reverse(); /* newest first */

/* current slugs for linking added/updated entities that still exist */
const now = JSON.parse(fs.readFileSync(path.join(ROOT, 'data.json'), 'utf8')).entities;
const taken = new Set(), SLUG = {};
for (const e of now) {
  let s = slugify(e.name); while (taken.has(s)) s += '-2';
  taken.add(s); SLUG[e.name] = s;
}
const nameLink = n => SLUG[n] ? `<a href="/n/${SLUG[n]}/">${esc(n)}</a>` : `<span class="gone">${esc(n)}</span>`;
const nameList = (names, cap = 10) => {
  const shown = names.slice(0, cap).map(nameLink).join(', ');
  return names.length > cap ? `${shown} <span class="moremuted">+${names.length - cap} more</span>` : shown;
};

const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

const rows = entries.map(e => {
  const parts = [];
  if (e.baseline) parts.push(`<div class="chg base">dataset first published · <b>${e.total} entities</b></div>`);
  if (e.added.length) parts.push(`<div class="chg add"><span class="sign">+${e.added.length}</span> added: ${nameList(e.added)}</div>`);
  if (e.removed.length) parts.push(`<div class="chg del"><span class="sign">−${e.removed.length}</span> removed: ${nameList(e.removed)}</div>`);
  if (e.updated.length) parts.push(`<div class="chg upd"><span class="sign">~${e.updated.length}</span> updated: ${nameList(e.updated, 8)}</div>`);
  const plain = e.baseline ? '' : plainOf(e.subject);
  return `  <div class="centry">
    <div class="chead"><span class="cdate">${fmtDate(e.date)}</span><span class="ctotal">${e.total} tracked</span></div>
    ${plain ? `<div class="cplain">${esc(plain)}</div>` : ''}
    <div class="csub"><span class="clbl">under the hood</span>${esc(e.subject)}</div>
${parts.join('\n')}
  </div>`;
}).join('\n');

const relRows = RELEASES.map(r => {
  const body = r.countSuffix ? `${r.body}${now.length}${r.countSuffix}` : r.body;
  const links = r.links?.length
    ? `<div class="rlinks">${r.links.map(([h, l]) => `<a href="${h}">${esc(l)} →</a>`).join('')}</div>` : '';
  return `  <div class="centry rel">
    <div class="chead"><span class="cdate">${fmtDate(r.date)}</span><span class="reltag">${esc(r.tag)}</span></div>
    <div class="ctitle">${esc(r.title)}</div>
    <div class="cplain">${esc(body)}</div>
    ${links}
  </div>`;
}).join('\n');

const nAdd = entries.reduce((a, e) => a + e.added.length, 0);
const nDel = entries.reduce((a, e) => a + e.removed.length, 0);
const lastDate = entries[0]?.date || '';

/* machine-readable version for agents */
fs.mkdirSync(path.join(ROOT, 'changelog'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'changelog', 'changelog.json'), JSON.stringify({
  generated: lastDate, total: now.length,
  releases: RELEASES.map(r => ({ date: r.date, tag: r.tag, title: r.title, body: r.countSuffix ? `${r.body}${now.length}${r.countSuffix}` : r.body, links: (r.links || []).map(([href]) => href) })),
  entries: entries.map(e => ({ date: e.date, summary: e.baseline ? null : plainOf(e.subject), subject: e.subject, total: e.total, added: e.added, removed: e.removed, updated: e.updated })),
}, null, 1));

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Changelog — every change to the neobank dataset · neobankbeat</title>
<meta name="description" content="${clampDesc(`Every change to the open neobank dataset, from version history: ${now.length} tracked entities, ${nAdd} added and ${nDel} removed since launch. Deaths included \u2014 that's the point.`)}">
<link rel="canonical" href="${BASE}/changelog/">
<meta name="theme-color" content="#0A0A10">
<meta property="og:type" content="website">
<meta property="og:site_name" content="neobankbeat">
<meta property="og:title" content="The neobank dataset changelog">
<meta property="og:description" content="Every addition, removal and update, generated from version history. Deaths included — that's the point.">
<meta property="og:url" content="${BASE}/changelog/">
<meta property="og:image" content="${BASE}/og/changelog.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@neobankbeat">
<meta name="twitter:image" content="${BASE}/og/changelog.png">
<link rel="icon" href="/favicon.ico" sizes="64x64">
<link rel="icon" type="image/png" href="/favicon.png" sizes="64x64">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/space-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-sans-mono.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="${BLOG_CSS_HREF}">
<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};window.nbevt=function(n,d){try{va("event",{name:n,data:d||{}})}catch(_){}try{gtag("event",n,d||{})}catch(_){}}</script><script defer src="/_vercel/insights/script.js"></script>
<script defer src="/track.js"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-E3KE01L5DL"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());(function(){var s=screen.width+"x"+screen.height,go=function(){gtag("config","G-E3KE01L5DL")};if(navigator.webdriver||/^(800x600|1280x1200|1366x1366|1280x1600|1024x1024)$/.test(s))return;if(s=="1920x1080"&&/Linux/.test(navigator.platform)&&!/Android/.test(navigator.userAgent)&&!document.referrer){var e=["pointermove","keydown","wheel","touchstart"],h=function(){e.forEach(function(n){removeEventListener(n,h,true)});go()};e.forEach(function(n){addEventListener(n,h,true)});return}go()})()</script>
<style>
.centry{border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:16px 20px;margin:14px 0}
.chead{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
.cdate{font-weight:700;font-size:15px}
.ctotal{font-family:var(--mono,'Noto Sans Mono',monospace);font-size:11.5px;color:var(--dim)}
.cplain{font-size:14.5px;line-height:1.62;color:var(--text);margin:9px 0 8px}
.csub{font-family:var(--mono,'Noto Sans Mono',monospace);font-size:11.5px;color:var(--dim);margin:4px 0 10px}
.clbl{text-transform:uppercase;letter-spacing:1px;font-size:10px;color:var(--dim);border:1px solid var(--line);border-radius:5px;padding:1px 6px;margin-right:8px}
.chg{font-size:13.5px;line-height:1.7;margin:4px 0;color:var(--muted)}
.chg a{color:var(--text)}
.chg .sign{font-family:var(--mono,'Noto Sans Mono',monospace);font-weight:700;margin-right:6px}
.add .sign{color:#BAF24A}.del .sign{color:#FF6B6B}.upd .sign{color:#89B0FF}
.gone{color:var(--dim);text-decoration:line-through}
.moremuted{color:var(--dim)}
.base{color:var(--muted)}
.relh{font-size:12px;text-transform:uppercase;letter-spacing:2px;color:var(--dim);margin:38px 0 6px;border-top:1px solid var(--line);padding-top:24px}
.relsub{font-size:13px;line-height:1.6;color:var(--dim);margin:0 0 12px}
.rel .ctitle{font-weight:700;font-size:15.5px;margin:8px 0 2px}
.reltag{font-family:var(--mono,'Noto Sans Mono',monospace);font-size:10px;text-transform:uppercase;letter-spacing:1px;padding:1px 7px;border-radius:5px;border:1px solid var(--line);color:var(--accent)}
.rlinks{margin-top:9px;font-size:12.5px}
.rlinks a{color:var(--text);margin-right:16px;white-space:nowrap}
</style>
<script type="application/ld+json">
${JSON.stringify(withCrumbs({"@context":"https://schema.org","@type":"WebPage",name:"neobankbeat dataset changelog",url:`${BASE}/changelog/`,description:`Every addition, removal and update to the open dataset of ${now.length} tracked neobanks, generated from version history.`,isPartOf:{"@type":"WebSite",name:"neobankbeat",url:BASE}},["changelog",`${BASE}/changelog/`]))}
</script>
</head>
<body>
<a class="skip" href="#main">skip to content</a>
<header>
  <div class="hwrap">
    <a href="/" class="logo">neobank<span class="dot">beat</span></a>
    <nav class="hnav" aria-label="Primary">
${navHtml(null)}
      <button class="bwbtn" id="bwtoggle" aria-pressed="false">◐ black &amp; white</button>
    </nav>
  </div>
</header>

<main class="wrap" id="main">
<article>
  <div class="eyebrow">the changelog</div>
  <h1>every change to <em>the dataset</em></h1>
  <p class="meta">What we shipped, plus every dataset change straight from version history — nothing hidden. <b>${now.length} entities tracked</b> · ${nAdd} added and ${nDel} removed since launch · last change ${fmtDate(lastDate)}. Removed ≠ deleted: every delisting is archived with its cause of death in <a href="/graveyard/">the graveyard</a>. Also machine-readable: <a href="/changelog/changelog.json">changelog.json</a>.</p>
  <p>A directory is only as good as its maintenance, so the maintenance is public. Below: what we shipped for you, then every change to the data itself.</p>

  <h2 class="relh">product &amp; platform</h2>
  <p class="relsub">New surfaces, fields and capabilities — things you can now do that you couldn't a week ago.</p>
${relRows}

  <h2 class="relh">dataset changes</h2>
  <p class="relsub">Generated straight from version history — additions link to their profiles, removals stay on the record. Neobanks die quietly, and <a href="/blog/why-neobanks-die/">the deaths are data too</a>. Every entry maps to a real change in <a href="/data.json">data.json</a>.</p>
${rows}

  <div class="callout" style="margin-top:26px"><span class="k">watch it change</span>Follow <a href="https://x.com/neobankbeat" target="_blank" rel="noopener">@neobankbeat</a>, subscribe on <a href="https://neobankbeat.substack.com" target="_blank" rel="noopener">Substack</a>, or diff <a href="/data.json">data.json</a> yourself — the <a href="https://github.com/andreolf/neobankbeat">whole repo is public</a>.</div>
</article>
</main>

${FOOTER_HTML}
<script>(function(){var b=document.getElementById('bwtoggle');if(!b)return;function set(on){document.body.classList.toggle('bw',on);b.setAttribute('aria-pressed',String(on));b.textContent=on?'◑ color':'◐ black & white';try{localStorage.setItem('nbbw',on?'1':'0')}catch(e){}}try{if(localStorage.getItem('nbbw')==='1')set(true)}catch(e){}b.addEventListener('click',function(){set(!document.body.classList.contains('bw'))})})();</script>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'changelog', 'index.html'), html);
console.log(`changelog: ${entries.length} entries · +${nAdd} −${nDel} · ${now.length} tracked now`);
