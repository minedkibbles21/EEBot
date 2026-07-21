// =====================================================================
// ee-discord-sync-bot / github.js
// GitHub API helper — reads and writes database.xml in your repo
// =====================================================================

require('dotenv').config();
const { Octokit } = require('@octokit/rest');
const xml2js = require('xml2js');

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });

function parseRepoUrl(repoStr) {
  const [owner, repo] = repoStr.split('/');
  return { owner, repo };
}

/**
 * Fetch and parse database.xml from GitHub repo.
 * Returns { xmlObj, sha } where xmlObj is the parsed JS object.
 */
async function fetchDatabase() {
  const repo   = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || 'main';
  const { owner, repo: repoName } = parseRepoUrl(repo);

  const response = await octokit.repos.getContent({
    owner,
    repo: repoName,
    path: 'database.xml',
    ref:  branch
  });

  const sha        = response.data.sha;
  const xmlContent = Buffer.from(response.data.content, 'base64').toString('utf-8');
  const xmlObj     = await xml2js.parseStringPromise(xmlContent, { explicitArray: false, mergeAttrs: true });

  return { xmlObj, xmlContent, sha };
}

/**
 * Commit updated database.xml back to GitHub.
 */
async function pushDatabase(xmlContent, sha, message = '[EE Bot] Sync player roles') {
  const repo   = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || 'main';
  const { owner, repo: repoName } = parseRepoUrl(repo);

  const content = Buffer.from(xmlContent, 'utf-8').toString('base64');

  await octokit.repos.createOrUpdateFileContents({
    owner,
    repo:    repoName,
    path:    'database.xml',
    message,
    content,
    sha,
    branch
  });

  console.log(`[GitHub] Successfully pushed database.xml to ${repo}@${branch}`);
}

module.exports = { fetchDatabase, pushDatabase };
