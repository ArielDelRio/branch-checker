const chalk = require("chalk");

const args = require("minimist")(process.argv.slice(2));

const BASE_BRANCH = process.env.BASE_BRANCH || args.base || "qa";
const HEAD_BRANCH = process.env.HEAD_BRANCH || args.head || "main";

const VALID_MODES = ["dev-qa", "qa-prod", "both"];

const token = process.env.GITHUB_TOKEN || args.token;
const MODE = (args.mode || "both").toLowerCase();
const SHOW_COMMITS = !!args.commits;

if (!token) {
  console.error(
    chalk.red(
      "❌ Error: GitHub token is required. Please set it in .env or pass it as an argument."
    )
  );
  process.exit(1);
}

if (!VALID_MODES.includes(MODE)) {
  console.error(
    chalk.red(
      `❌ Error: Invalid --mode value "${MODE}". Valid options: ${VALID_MODES.join(", ")}`
    )
  );
  process.exit(1);
}

const HEADERS = {
  Authorization: `token ${token}`,
  Accept: "application/vnd.github.v3+json",
};

module.exports = {
  BASE_BRANCH,
  HEAD_BRANCH,
  HEADERS,
  MODE,
  SHOW_COMMITS,
};
