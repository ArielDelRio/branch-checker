const axios = require("axios");
const { HEADERS } = require("../constants");

/**
 * Retrieves the latest release information for a repository.
 * @param {string} owner - Repository owner
 * @param {string} repo - Repository name
 * @returns {object|null} - Object with tag and date or null if no release
 */
async function getLatestReleaseInfo(owner, repo) {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
    const res = await axios.get(url, { headers: HEADERS });
    return {
      tag: res.data.tag_name,
      date: new Date(res.data.published_at).toLocaleDateString(),
    };
  } catch (err) {
    console.error(
      `Error fetching latest release for ${owner}/${repo}:`,
      err.message
    );
    return null; // No release yet
  }
}

module.exports = getLatestReleaseInfo;
