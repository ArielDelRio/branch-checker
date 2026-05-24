const axios = require("axios");
const { HEADERS } = require("../constants");

/**
 * Fetches the last commit date for a given branch in a repository.
 * @param {string} owner - Repository owner
 * @param {string} repo - Repository name
 * @param {string} branch - Branch name
 * @returns {string|null} - Formatted commit date or null if error
 */
async function getLatestCommitDate(owner, repo, branch) {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/commits/${branch}`;
    const res = await axios.get(url, { headers: HEADERS });
    const date = res.data.commit.committer.date;
    return new Date(date).toLocaleDateString();
  } catch (err) {
    console.error(`Error fetching commit date for ${branch}:`, err.message);
    return null;
  }
}

module.exports = getLatestCommitDate;
