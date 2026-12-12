import { fetchSite, buildAiInput } from "../services/siteFetcher.js";

// Prints exactly what the AI would see for one website: which pages
// were read (robots.txt respected) and the cleaned text. No AI call,
// no database, no API key needed.
//
//   npm run compare:fetch -- https://haxnrentacar.com/

const url = process.argv[2];
if (!url) {
    console.error("Usage: npm run compare:fetch -- <website url>");
    process.exit(1);
}

try {
    const site = await fetchSite(url);
    console.log("Pages read:");
    for (const page of site.pages) console.log(`  ${page.url}  (${page.text.length} chars)`);
    for (const skip of site.skipped) console.log(`  skipped ${skip.url}: ${skip.reason}`);
    console.log(`JSON-LD price blocks: ${site.jsonLd.length}\n`);
    console.log(buildAiInput(site));
} catch (err) {
    console.error(`Could not read ${url}: ${err.message}`);
    process.exit(1);
}
