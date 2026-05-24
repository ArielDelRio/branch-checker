const axios = require("axios");
const { BASE_BRANCH, HEADERS } = require("../constants");
/**
 * Compares the base branch with a production tag to find how many commits ahead it is.
 * @param {string} owner - Repository owner
 * @param {string} repo - Repository name
 * @param {object} releaseInfo - Object containing tag and date of production release
 * @returns {number|null} - Number of commits ahead or null if error
 */
async function compareWithProd(owner, repo, { tag }) {
  const url = `https://api.github.com/repos/${owner}/${repo}/compare/${tag}...${BASE_BRANCH}`;
  try {
    const { data } = await axios.get(url, { headers: HEADERS });
    return { aheadBy: data.ahead_by, url: data.html_url, commits: data.commits || [] };
  } catch (err) {
    console.error(
      `Error comparing ${BASE_BRANCH} with production tag ${tag}:`,
      err.message
    );
    return null;
  }
}

module.exports = compareWithProd;
