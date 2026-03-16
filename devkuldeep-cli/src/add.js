const degit = require("degit");
const ora = require("ora");
const https = require("https");
const fs = require("fs-extra");
const path = require("path");

// Parse repo URL to get owner and repo name
function parseRepoUrl(repoUrl) {
  // Handle both formats: "owner/repo" and "https://github.com/owner/repo.git"
  let owner, repo;
  
  if (repoUrl.includes("github.com")) {
    // Extract from full URL
    const match = repoUrl.match(/github\.com[/:]([\w-]+)\/([\w.-]+?)(\.git)?$/);
    if (match) {
      owner = match[1];
      repo = match[2];
    } else {
      throw new Error("Invalid GitHub URL format");
    }
  } else if (repoUrl.includes("/")) {
    // Simple format: owner/repo
    [owner, repo] = repoUrl.split("/");
  } else {
    throw new Error("Invalid repository URL. Use format: owner/repo or https://github.com/owner/repo.git");
  }

  return { owner, repo };
}

// Download a single file from GitHub using raw content API
function downloadFile(filePath, owner, repo, token) {
  return new Promise((resolve, reject) => {
    const apiUrl = token
      ? `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`
      : `https://raw.githubusercontent.com/${owner}/${repo}/main/${filePath}`;

    const headers = { "User-Agent": "nxt-cli" };
    if (token) {
      headers["Authorization"] = `token ${token}`;
      headers["Accept"] = "application/vnd.github.raw+json";
    }

    const request = https.get(apiUrl, { headers }, (res) => {
      // Handle redirects
      if (res.statusCode === 301 || res.statusCode === 302) {
        https.get(res.headers.location, { headers: { "User-Agent": "nxt-cli" } }, (res2) => {
          let data = "";
          res2.on("data", (chunk) => (data += chunk));
          res2.on("end", () => resolve(data));
        }).on("error", reject);
        return;
      }

      if (res.statusCode === 404) {
        reject(new Error(`File not found: ${apiUrl}`));
        return;
      }

      if (res.statusCode === 403) {
        reject(new Error("Access denied. Check your token or repository access."));
        return;
      }

      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }

      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve(data));
    });

    request.on("error", reject);
  });
}

async function add(answers) {
  const { repoUrl, component, destination, token } = answers;

  let owner, repo;
  try {
    ({ owner, repo } = parseRepoUrl(repoUrl));
  } catch (error) {
    const spinner = ora().fail(error.message);
    process.exit(1);
  }

  const spinner = ora(`Downloading from ${owner}/${repo}...`).start();

  // Resolve destination path
  const destDir = path.resolve(destination);

  // Check if it looks like a file (has extension)
  const isFile = path.extname(component) !== "";

  if (isFile) {
    // Download single file
    try {
      const content = await downloadFile(component, owner, repo, token);
      const destPath = path.join(destDir, path.basename(component));
      
      await fs.ensureDir(path.dirname(destPath));
      await fs.writeFile(destPath, content);
      
      spinner.succeed(`✔ ${component} downloaded to ${destPath}`);
    } catch (error) {
      spinner.fail(`Failed to download ${component}`);
      console.error(`  Error: ${error.message}`);
      process.exit(1);
    }
  } else {
    // Download folder via degit
    let degitRepo;
    if (token) {
      degitRepo = `https://${token}@github.com/${owner}/${repo}/${component}`;
    } else {
      degitRepo = `${owner}/${repo}/${component}`;
    }

    const emitter = degit(degitRepo, { cache: false, force: true, verbose: false });
    const folderDestPath = path.join(destDir, component);

    try {
      await emitter.clone(folderDestPath);
      spinner.succeed(`✔ ${component}/ downloaded to ${folderDestPath}`);
    } catch (error) {
      spinner.fail(`Failed to download ${component}`);
      
      if (error.message && error.message.includes("404")) {
        console.error(`  Folder "${component}" not found in ${owner}/${repo}`);
      } else if (error.message && error.message.includes("not empty")) {
        console.error(`  Destination already exists. Remove ${folderDestPath} first.`);
      } else {
        console.error(`  Error: ${error.message || error}`);
      }
      process.exit(1);
    }
  }
}

module.exports = { add };
