---
title: CLI
nav_order: 7
---

# CLI

The package includes a command named `asdi`. How you run it depends on whether the package is installed in your project:

```bash
npx asdi <command>               # installed
npx @asdi/aws-infra <command>    # not installed yet
```

Until the package is installed, always use the full name. Otherwise, `npx` looks for a different package that's called `asdi`.

| Command | What it does |
| --- | --- |
| [`init`](#asdi-init) | Sets up a project for CDK |
| [`add <name>`](#asdi-add) | Copies a starter stack or a workflow into your project |
| [`list`](#asdi-list) | Lists the names that you can pass to `add` |
| [`param`](#asdi-param) | Syncs `.env` files with Parameter Store |
| `help` | Shows help. For the `param` flags, use `asdi param --help` |

Commands exit with status 0 on success and 1 on failure.

## asdi init

```bash
npx @asdi/aws-infra init [--force]
```

Run this in the root folder of your project. It does the following:

1. Creates `cdk.json`, which runs your CDK app from `infra/index.ts`. An existing `cdk.json` is kept, unless you add `--force`.
2. Creates `package.json` if there isn't one.
3. Installs `@asdi/aws-infra` and `aws-cdk-lib`, and `tsx` as a development dependency. It always uses npm.

It doesn't install the `cdk` command. To add it, run `npm install --save-dev aws-cdk`.

## asdi add

```bash
npx asdi add <name> [--force]
```

| Name | Creates | Contents |
| --- | --- | --- |
| `static-website` | `infra/static-website.ts` | A `StaticSiteStack` and a `GithubDeployStack` with example values |
| `sync` | `.github/workflows/sync.yml` | Workflow that builds the site and publishes it |
| `deploy` | `.github/workflows/deploy.yml` | Workflow that deploys your CDK stacks |
| `deploy-sync` | `.github/workflows/deploy-sync.yml` | Workflow that deploys the stacks, and then publishes the site |

Existing files are skipped, unless you add `--force`.

The files are yours to edit after that. Before you use them, import the stack from `infra/index.ts`, and [replace the placeholders in the workflows](github-actions.md#4-add-the-workflow).

## asdi list

```bash
npx asdi list
```

Lists the available starter stacks, workflows, and tools.

## asdi param

```bash
npx asdi param push [--file <path>] [--overwrite] [--dry-run] [--region <region>]
npx asdi param pull --prefix <path> --file <path> [--overwrite] [--dry-run] [--region <region>]
npx asdi param delete --prefix <path> --force [--dry-run] [--region <region>]
```

For examples, see [Sync .env files](env-files.md).

| Flag | `push` | `pull` | `delete` |
| --- | --- | --- | --- |
| `--file` | File to read. Default: `.env` | File to write. Required | Not allowed |
| `--prefix` | Not allowed | Path to download. Required | Path to delete. Required |
| `--overwrite` | Replace parameters that exist | Replace the file if it exists | Not used |
| `--force` | Same as `--overwrite` | Same as `--overwrite` | Required. Write it twice for a path with one level, such as `/prod` |
| `--dry-run` | Show the names and types, without contacting AWS | Print the file instead of writing it, **including secrets** | List the parameters, without deleting them |
| `--region` | AWS Region | AWS Region | AWS Region |

Without `--region`, the command uses `AWS_REGION`, then `AWS_DEFAULT_REGION`, and then your AWS configuration file.

If a parameter fails, `push` and `delete` continue with the next one, and exit with status 1 at the end.

### File format

| Line | Meaning |
| --- | --- |
| `# path: /myapp/prod` | Path for the keys that follow. Required before the first key. Also resets the type to `String` |
| `# string` | The keys that follow are stored as `String`. This is the default |
| `# secret` | The keys that follow are stored as `SecureString` |
| `# list` | The keys that follow are stored as `StringList`, with items separated by commas |
| `KEY=value` | One parameter, stored at `<path>/KEY` |
| Any other line that starts with `#` | Ignored |

- Keys can contain letters, digits, `_`, `-`, and `.`.
- Quotes around a value are removed.
- Everything after `=` is part of the value, so you can't put a comment on the same line.
- A value can't span several lines.
- If a path contains the same key twice, the last one is used, and the command prints a warning.
- A list can't contain empty items.
- Parameters use the standard tier, which allows values of up to 4 KB.
