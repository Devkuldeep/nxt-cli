#!/usr/bin/env node

const { program } = require("commander");
const inquirer = require("inquirer");
const { add } = require("../src/add");

async function promptForDetails() {
  const answers = await inquirer.prompt([
    {
      type: "input",
      name: "repoUrl",
      message: "Enter GitHub repository URL (e.g., Devkuldeep/prompts or https://github.com/Devkuldeep/prompts.git):",
      default: "Devkuldeep/prompts",
      validate: (input) => input.trim() !== "" || "Repository URL cannot be empty",
    },
    {
      type: "input",
      name: "component",
      message: "What to download? (file path like SKILL.md or folder name like components):",
      validate: (input) => input.trim() !== "" || "Component path cannot be empty",
    },
    {
      type: "input",
      name: "destination",
      message: "Where to save it? (leave empty for current directory or specify path):",
      default: ".",
    },
    {
      type: "confirm",
      name: "isPrivate",
      message: "Is this a private repository?",
      default: false,
    },
    {
      type: "password",
      name: "token",
      message: "Enter GitHub Personal Access Token (or press enter to use GITHUB_TOKEN env var):",
      when: (answers) => answers.isPrivate,
      mask: "*",
    },
  ]);

  return answers;
}

program
  .name("nxt")
  .description("CLI to download files & folders from GitHub")
  .version("1.0.0");

program
  .command("add [component]")
  .description("Download a file or folder from GitHub")
  .option("-r, --repo <url>", "GitHub repository URL")
  .option("-d, --destination <path>", "Destination path (default: current directory)")
  .option("-t, --token <token>", "GitHub personal access token for private repos")
  .action(async (component, options) => {
    let answers;
    
    // If component provided as argument, use command-line options
    if (component) {
      answers = {
        repoUrl: options.repo || "Devkuldeep/prompts",
        component: component,
        destination: options.destination || ".",
        token: options.token || process.env.GITHUB_TOKEN || "",
      };
    } else {
      // Interactive mode if no arguments provided
      answers = await promptForDetails();
    }

    await add(answers);
  });

program.parse();
