---
title: Deploy from GitHub Actions
nav_order: 3
---

# Deploy from GitHub Actions

Publish your site on every push to `main`. The workflow gets temporary AWS credentials by assuming an IAM role, so you don't store any AWS keys in GitHub.

This guide assumes that you've already deployed a site with [Getting started](getting-started.md).

## Choose a workflow

The package includes three workflows. Each one runs on pushes to `main`, and you can also start it by hand.

| Workflow | What it does |
| --- | --- |
| `sync` | Runs `npm run build`, uploads `dist/` to S3, and clears the CloudFront cache |
| `deploy` | Runs `npm run deploy` to deploy your CDK stacks |
| `deploy-sync` | Does both, starting with the stacks |

This guide sets up `sync`, which is enough if you deploy infrastructure changes yourself. To automate those too, see [Deploy the stacks from GitHub](#deploy-the-stacks-from-github).

## 1. Prepare your AWS account

The deploy role relies on two resources that this package doesn't create. You create them once for each AWS account.

1. Add GitHub as an identity provider:

   ```bash
   aws iam create-open-id-connect-provider \
     --url https://token.actions.githubusercontent.com \
     --client-id-list sts.amazonaws.com
   ```

   If the command fails with `EntityAlreadyExists`, your account already has the provider. Continue with the next step.

2. Save this policy as `github-cdk-deploy.json`. It's [the policy that AWS recommends](https://docs.aws.amazon.com/cdk/v2/guide/best-practices-security.html) for running `cdk deploy`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "AssumeCDKRoles",
         "Effect": "Allow",
         "Action": "sts:AssumeRole",
         "Resource": "*",
         "Condition": {
           "StringEquals": {
             "iam:ResourceTag/aws-cdk:bootstrap-role": [
               "image-publishing",
               "file-publishing",
               "deploy",
               "lookup"
             ]
           }
         }
       }
     ]
   }
   ```

3. Create the policy. It must be named `GithubCdkDeploy`, because the package looks for that name:

   ```bash
   aws iam create-policy \
     --policy-name GithubCdkDeploy \
     --policy-document file://github-cdk-deploy.json
   ```

{: .warning }
Every role that the package creates gets this policy, even if you only use `sync`. The policy lets a workflow change anything that CDK can change in your account, so protect the branch that you trust in the next step.

## 2. Create the deploy role

1. Look up the numeric IDs of your repository and its owner:

   ```bash
   gh api repos/my-org/my-app --jq '{ownerId: .owner.id, repoId: .id}'
   ```

2. Replace the contents of `infra/static-website.ts` with this code, and fill in your own values:

   ```ts
   import { GithubDeployStack, StaticSiteStack } from "@asdi/aws-infra";
   import * as cdk from "aws-cdk-lib";
   import * as ssm from "aws-cdk-lib/aws-ssm";

   const app = new cdk.App();
   const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" };

   const site = new StaticSiteStack(app, "site", {
     env,
     secondLevelDomain: "example.com",
     subDomain: "www",
   });

   // The workflow reads these two parameters to find out where to publish.
   new ssm.StringParameter(site, "BucketNameParameter", {
     parameterName: "/myapp/prod/s3-bucket",
     stringValue: site.staticSite.bucket.bucketName,
   });
   new ssm.StringParameter(site, "DistributionIdParameter", {
     parameterName: "/myapp/prod/cloudfront-distribution-id",
     stringValue: site.staticSite.distribution.distributionId,
   });

   new GithubDeployStack(app, "deploy", {
     env,
     roleName: "MyAppGithubDeploy",
     github: {
       owner: "my-org",
       ownerId: "123456",
       repo: "my-app",
       repoId: "789012",
       branch: "main",
     },
     managedPolicies: [site.staticSite.managedPolicy], // publish this site
     ssmParameterPrefixes: ["/myapp/prod"], // read the two parameters
   });
   ```

   If your site uses `externalDns: true`, keep that setting.

3. Deploy both stacks from your machine. The workflow can't use the role until it exists:

   ```bash
   npx cdk deploy --all
   ```

## 3. Connect GitHub to the role

Save the role's ARN and your Region as repository variables. Replace `123456789012` with your account ID:

```bash
gh variable set AWS_ROLE_TO_ASSUME --body "arn:aws:iam::123456789012:role/MyAppGithubDeploy"
gh variable set AWS_REGION --body "us-east-1"
```

On GitHub, you can find them under **Settings > Secrets and variables > Actions**, on the **Variables** tab.

## 4. Add the workflow

1. Copy the workflow into your project:

   ```bash
   npx asdi add sync
   ```

2. In `.github/workflows/sync.yml`, replace the two `/path/to/ssm/` placeholders with the parameter names from step 2:

   | On the line that starts with | Replace `/path/to/ssm/` with |
   | --- | --- |
   | `S3_BUCKET=` | `/myapp/prod/s3-bucket` |
   | `CLOUDFRONT_DISTRIBUTION_ID=` | `/myapp/prod/cloudfront-distribution-id` |

3. If your build writes to a folder other than `dist/`, change `dist/` in the same file.

4. Commit the workflow and `package-lock.json`, and push to `main`. The run appears on the **Actions** tab of your repository, and your site is updated when it finishes.

## Deploy the stacks from GitHub

To deploy infrastructure changes on each push as well, use `deploy-sync` instead of `sync`:

1. Add a `deploy` script to `package.json`. Nobody can answer CDK's confirmation prompt in a workflow, so the script turns it off:

   ```json
   {
     "scripts": {
       "deploy": "cdk deploy --all --require-approval never"
     }
   }
   ```

2. Add the workflow:

   ```bash
   npx asdi add deploy-sync
   ```

3. In `.github/workflows/deploy-sync.yml`, make the same changes that you made to `sync.yml`.

4. Delete `sync.yml`, so that each push publishes the site only once.

## Use a GitHub environment

The role can trust a [GitHub environment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) instead of a branch. Use this if you want someone to approve each deployment.

1. Add `environment` to the `github` settings of your `GithubDeployStack`, and deploy the stack again. `branch` is still required, but the role ignores it:

   ```ts
   github: {
     owner: "my-org",
     ownerId: "123456",
     repo: "my-app",
     repoId: "789012",
     branch: "main",
     environment: "prod",
   },
   ```

2. In the workflow file, add the same environment to the job:

   ```yaml
   jobs:
     deploy:
       runs-on: ubuntu-latest
       environment: prod
   ```

{: .warning }
The role no longer checks which branch a workflow runs on. In the environment's settings on GitHub, limit which branches can deploy.
