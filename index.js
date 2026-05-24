#!/usr/bin/env node
require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const { BASE_BRANCH, HEAD_BRANCH, HEADERS, MODE, SHOW_COMMITS } = require("./constants");
const {
  getLatestCommitDate,
  getLatestReleaseInfo,
  compareWithProd,
  determineAction,
} = require("./helpers");

// -----------------------------
// Constants and Configuration
// -----------------------------

const REPOS_FILE_PATH = path.join(__dirname, "repos.json");
const repos = JSON.parse(fs.readFileSync(REPOS_FILE_PATH, "utf-8")).filter(
  ({ watch = true }) => watch
);
const OUTPUT_FORMAT = (process.env.OUTPUT_FORMAT || "console").toLowerCase();

console.log(chalk.gray(`Output format: ${OUTPUT_FORMAT} | mode: ${MODE}`));

// -----------------------------
// Console Helpers
// -----------------------------

function printCommits(commits, limit = 10) {
  if (!commits || commits.length === 0) return;
  commits.slice(0, limit).forEach(({ sha, commit }) => {
    const shortSha = sha.slice(0, 7);
    const message = commit.message.split("\n")[0];
    const author = commit.author?.name || "unknown";
    console.log(
      `      • ${chalk.gray(shortSha)} ${message} ${chalk.dim(`(${author})`)}`
    );
  });
  if (commits.length > limit) {
    console.log(chalk.dim(`      ... and ${commits.length - limit} more`));
  }
}

// -----------------------------
// CSV Helpers
// -----------------------------

function escapeCsvValue(val) {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(values) {
  return values.map(escapeCsvValue).join(",");
}

function extractCommitMeta(message, authorName) {
  // Ticket ID: "ABC-2213" style (e.g. from branch feature/ABC-2213/...)
  let taskId = "";
  const taskIdMatch = message.match(/([A-Z]+-\d+)/i);
  if (taskIdMatch) {
    taskId = taskIdMatch[1].toUpperCase();
  }

  // Change type: leading segment before ticket ID in branch path (e.g. "feature" from feature/ABC-2213/...)
  let changeType = "";
  const branchMatch = message.match(/(feature|fix|bugfix|chore|hotfix|refactor|release|test|docs?)\/[A-Z]+-\d+/i);
  if (branchMatch) changeType = branchMatch[1].toLowerCase();

  return { author: authorName, taskId, changeType };
}

function getCommitRows(commits, limit = 10) {
  if (!commits || commits.length === 0) return [];
  const pad = ["", "", "", "", "", ""];
  const rows = commits.slice(0, limit).map(({ sha, commit }) => {
    const shortSha = sha.slice(0, 7);
    const message = commit.message.split("\n")[0];
    const author = commit.author?.name || "";
    const { taskId, changeType } = extractCommitMeta(message, author);
    return [...pad, `${shortSha} ${message}`, author, taskId, changeType];
  });
  if (commits.length > limit) {
    rows.push([...pad, `... and ${commits.length - limit} more`, "", "", ""]);
  }
  return rows;
}

/**
 * Checks the status of branches and releases for a given repository.
 * In console mode, prints formatted status to stdout.
 * In csv mode, returns an array of row arrays (head→base, base→prod).
 * @param {object} param0 - Object containing owner and repo strings
 * @returns {Array[]|null} CSV rows in csv mode, null in console mode
 */
async function checkRepoStatus({ owner, repo }) {
  try {
    let ahead_by, behind_by, devQaUrl, devQaCommits = [];
    let latestReleaseInfo = null, prodCompare = null;
    const commitDates = {};

    // DEV → QA comparison
    if (MODE !== "qa-prod") {
      const compareUrl = `https://api.github.com/repos/${owner}/${repo}/compare/${BASE_BRANCH}...${HEAD_BRANCH}`;
      const { data } = await axios.get(compareUrl, { headers: HEADERS });
      ahead_by = data.ahead_by;
      behind_by = data.behind_by;
      devQaUrl = data.html_url;
      devQaCommits = data.commits || [];

      commitDates[HEAD_BRANCH] = await getLatestCommitDate(owner, repo, HEAD_BRANCH);
      commitDates[BASE_BRANCH] = await getLatestCommitDate(owner, repo, BASE_BRANCH);
    }

    // QA → PROD comparison
    if (MODE !== "dev-qa") {
      latestReleaseInfo = await getLatestReleaseInfo(owner, repo);
      if (latestReleaseInfo) {
        prodCompare = await compareWithProd(owner, repo, latestReleaseInfo);
      }
    }

    const qaAheadOfProd = prodCompare?.aheadBy ?? null;
    const qaProdUrl = prodCompare?.url ?? null;
    const qaProdCommits = prodCompare?.commits ?? [];
    const prodDate = latestReleaseInfo?.date ?? null;

    let action;
    if (MODE === "dev-qa") {
      action = determineAction({ ahead_by, behind_by, qaAheadOfProd: 0, hasRelease: true });
    } else if (MODE === "qa-prod") {
      action = determineAction({ ahead_by: 0, behind_by: 0, qaAheadOfProd, hasRelease: !!latestReleaseInfo });
    } else {
      action = determineAction({ ahead_by, behind_by, qaAheadOfProd, hasRelease: !!latestReleaseInfo });
    }

    // ---- CSV mode ----
    if (OUTPUT_FORMAT === "csv") {
      const rows = [];

      if (MODE !== "qa-prod") {
        let headBaseState;
        if (ahead_by === 0 && behind_by === 0) {
          headBaseState = `${HEAD_BRANCH}→${BASE_BRANCH}: up to date`;
        } else if (ahead_by > 0 && behind_by > 0) {
          headBaseState = `${HEAD_BRANCH}→${BASE_BRANCH}: divergent`;
        } else {
          headBaseState = `${HEAD_BRANCH}→${BASE_BRANCH}: out of sync`;
        }
        rows.push([
          repo,
          headBaseState,
          `${ahead_by} ahead / ${behind_by} behind`,
          `${HEAD_BRANCH}: ${commitDates[HEAD_BRANCH]}, ${BASE_BRANCH}: ${commitDates[BASE_BRANCH]}`,
          action.replace(/^📌 Action: /, ""),
          devQaUrl || "",
          "", "", "", "",
        ]);
        rows.push(...getCommitRows(devQaCommits));
      }

      if (MODE !== "dev-qa") {
        let qaProdState, qaProdCommitStr, qaProdDetails;
        if (!latestReleaseInfo) {
          qaProdState = "qa→prod: no release";
          qaProdCommitStr = "";
          qaProdDetails = "";
        } else if (qaAheadOfProd === 0) {
          qaProdState = `qa→prod: up to date (${latestReleaseInfo.tag})`;
          qaProdCommitStr = "0 ahead";
          qaProdDetails = `last prod release: ${prodDate}`;
        } else if (qaAheadOfProd > 0) {
          qaProdState = `qa→prod: qa ahead (${latestReleaseInfo.tag})`;
          qaProdCommitStr = `${qaAheadOfProd} ahead`;
          qaProdDetails = `last prod release: ${prodDate}`;
        } else {
          qaProdState = `qa→prod: unknown (${latestReleaseInfo.tag})`;
          qaProdCommitStr = "";
          qaProdDetails = `last prod release: ${prodDate}`;
        }
        rows.push([
          repo,
          qaProdState,
          qaProdCommitStr,
          qaProdDetails,
          MODE === "qa-prod" ? action.replace(/^📌 Action: /, "") : "",
          qaProdUrl || "",
          "", "", "", "",
        ]);
        rows.push(...getCommitRows(qaProdCommits));
      }

      return rows;
    }

    // ---- Console mode ----
    console.log(`📘 ${repo}:`);

    if (MODE !== "qa-prod") {
      let masterToQaDesc;
      if (ahead_by === 0 && behind_by === 0) {
        masterToQaDesc = chalk.green("✅ up to date");
      } else if (ahead_by > 0 && behind_by > 0) {
        masterToQaDesc = chalk.red(
          `⚠️ divergent — ${HEAD_BRANCH} is ${ahead_by} ahead / ${behind_by} behind ${BASE_BRANCH}`
        );
      } else {
        masterToQaDesc = chalk.yellow(
          `🔄 ${HEAD_BRANCH} is ${ahead_by} ahead / ${behind_by} behind ${BASE_BRANCH}`
        );
      }

      console.log(
        `  ${HEAD_BRANCH} → ${BASE_BRANCH}: ${masterToQaDesc} — ${chalk.gray(
          `last commit dates: ${HEAD_BRANCH}: ${commitDates[HEAD_BRANCH]}, ${BASE_BRANCH}: ${commitDates[BASE_BRANCH]}`
        )}`
      );

      if (SHOW_COMMITS && devQaCommits.length > 0) {
        printCommits(devQaCommits);
      }
      if (SHOW_COMMITS) console.log(`    🔗 ${chalk.blue(devQaUrl)}`);
    }

    if (MODE !== "dev-qa") {
      if (latestReleaseInfo) {
        let qaToProdDesc;
        if (qaAheadOfProd === 0) {
          qaToProdDesc = chalk.green(`✅ qa is up to date with production (${latestReleaseInfo.tag})`);
        } else if (qaAheadOfProd > 0) {
          qaToProdDesc = chalk.cyan(`📦 qa is ${qaAheadOfProd} commits ahead of production (${latestReleaseInfo.tag})`);
        } else {
          qaToProdDesc = chalk.red("❌ Could not compare QA with production");
        }

        console.log(
          `  qa → prod: ${qaToProdDesc} — ${chalk.gray(`last prod release: ${prodDate}`)}`
        );

        if (SHOW_COMMITS && qaProdCommits.length > 0) {
          printCommits(qaProdCommits);
        }
        if (SHOW_COMMITS) console.log(`    🔗 ${chalk.blue(qaProdUrl)}`);
      } else {
        console.log(`  qa → prod: ${chalk.yellow("No production release found.")}`);
      }
    }

    console.log(`${action}`);
    console.log("\n");
    return null;
  } catch (err) {
    const msg = err.response?.data?.message || err.message;
    if (OUTPUT_FORMAT === "csv") {
      const errorRow = [repo, "error", "", msg, "", "", "", "", "", ""];
      return MODE === "both" ? [errorRow, errorRow] : [errorRow];
    }
    console.log(`❌ ${chalk.red(`${repo}: Error — ${msg}`)}`);
    return null;
  }
}

/**
 * Main entry point: iterates over all repositories and checks their status.
 * Outputs to console or writes a CSV file depending on OUTPUT_FORMAT env var.
 */
async function main() {
  if (OUTPUT_FORMAT === "csv") {
    const allRows = [];
    const header = [
      "repo_name",
      "state_of_comparison",
      "commit_comparison",
      "commit_details",
      "action",
      "compare_url",
      "commits",
      "commit_author",
      "task_id",
      "change_type",
    ];
    allRows.push(header);

    for (const repoInfo of repos) {
      const rows = await checkRepoStatus(repoInfo);
      if (rows) allRows.push(...rows);
    }

    const outputDir = path.join(__dirname, "output");
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir);
    }

    const today = new Date().toISOString().slice(0, 10);
    const outputPath = path.join(outputDir, `branch-report-${today}.csv`);
    const csvContent = allRows.map(toCsvRow).join("\n");
    fs.writeFileSync(outputPath, csvContent, "utf-8");

    console.log(chalk.green(`✅ CSV report written to ${outputPath}`));
  } else {
    console.log(
      chalk.blueBright(`🔍 Checking branches for ${repos.length} repos...\n`)
    );

    for (const repoInfo of repos) {
      await checkRepoStatus(repoInfo);
    }
  }
}

// -----------------------------
// Run the script
// -----------------------------

main();
