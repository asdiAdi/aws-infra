---
title: Sync .env files
nav_order: 5
---

# Sync .env files with Parameter Store

`asdi param` copies settings between a `.env` file on your machine and AWS Systems Manager Parameter Store. Use it to share settings with your team, or to make them available to a workflow.

The command uses your AWS credentials and Region. For every flag, see the [CLI reference](cli.md#asdi-param).

## Write the file

One file can hold several Parameter Store paths. Comments set the path and the type of the keys that follow them:

```bash
# path: /myapp/prod
# string
API_URL=https://api.example.com
# secret
DB_PASSWORD=change-me

# path: /myapp/shared
# list
REGIONS=us-east-1,eu-central-1
```

This file describes three parameters:

| Parameter | Type |
| --- | --- |
| `/myapp/prod/API_URL` | `String` |
| `/myapp/prod/DB_PASSWORD` | `SecureString`, which is encrypted |
| `/myapp/shared/REGIONS` | `StringList` |

{: .warning }
Put nothing else on a `# secret` line. A line such as `# secret (database)` is an ordinary comment, so the password after it is stored as an unencrypted `String`.

## Upload

1. Check the names and types. Make sure that every secret is listed as `SecureString`:

   ```bash
   npx asdi param push --file .env --dry-run
   ```

   ```text
   DRY-RUN PUT /myapp/prod/API_URL (String, overwrite=false)
   DRY-RUN PUT /myapp/prod/DB_PASSWORD (SecureString, overwrite=false)
   DRY-RUN PUT /myapp/shared/REGIONS (StringList, overwrite=false)
   Done: 3 put, 0 skipped, 0 failed.
   ```

2. Upload the parameters:

   ```bash
   npx asdi param push --file .env
   ```

Parameters that already exist are skipped. To replace them, add `--overwrite`.

## Download

Download everything under a path, including nested paths:

```bash
npx asdi param pull --prefix /myapp --file .env
```

If the file already exists, the command stops. To replace the file, add `--overwrite`.

{: .warning }
The downloaded file contains your secrets in plain text, so keep it out of Git. `pull --dry-run` prints the same content to the terminal, so don't use it where output is logged.

## Delete

1. List what would be deleted:

   ```bash
   npx asdi param delete --prefix /myapp/prod --dry-run
   ```

2. Delete every parameter under the path, including nested paths. You can't undo this:

   ```bash
   npx asdi param delete --prefix /myapp/prod --force
   ```

For a path with only one level, such as `/prod`, you have to write `--force --force`. The command never deletes `/`.

## Permissions

| Command | IAM permissions |
| --- | --- |
| `push` | `ssm:PutParameter` |
| `pull` | `ssm:GetParametersByPath` |
| `delete` | `ssm:GetParametersByPath` and `ssm:DeleteParameter` |

Secrets are encrypted with the default `aws/ssm` key. To pull secrets that were encrypted with your own KMS key, you also need `kms:Decrypt` on that key.
