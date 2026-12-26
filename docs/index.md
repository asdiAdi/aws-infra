---
title: Overview
nav_order: 1
---

# @asdi/aws-infra

AWS CDK constructs that host a static website on S3 and CloudFront, with HTTPS on your own domain. GitHub Actions can deploy the site without any AWS keys stored in GitHub.

```ts
import * as cdk from "aws-cdk-lib";
import { StaticSiteStack } from "@asdi/aws-infra";

const app = new cdk.App();

new StaticSiteStack(app, "site", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
  secondLevelDomain: "example.com",
  subDomain: "www",
});
```

This stack serves `https://www.example.com` from a private S3 bucket. It creates the CloudFront distribution, the TLS certificate, and the Route 53 records for you.

To build this step by step, follow [Getting started](getting-started.md).

## What's in the package

| Export | What it does |
| --- | --- |
| [`StaticSite`, `StaticSiteStack`](constructs.md#staticsite) | Hosts a website: bucket, CDN, certificate, DNS records, and an IAM policy that can only publish this site |
| [`SiteCertificate`](constructs.md#sitecertificate) | Creates a certificate for one hostname and saves its ARN so that other stacks can find it |
| [`GithubDeploy`, `GithubDeployStack`](constructs.md#githubdeploy) | Creates an IAM role that only your GitHub repository can use |
| [`asdi` command](cli.md) | Adds starter stacks and GitHub workflows to your project, and syncs `.env` files with Parameter Store |

## Install

To add the package to a website project, along with the CDK configuration it needs:

```bash
npx @asdi/aws-infra init
```

If you already have a CDK app, install only the library:

```bash
npm install @asdi/aws-infra aws-cdk-lib constructs
```

You need Node.js 20 or later.

## Before you choose it

- **Subdomains only.** Sites live at a name such as `www.example.com`. The bare domain (`example.com`) and wildcards aren't supported.
- **Built for `us-east-1`.** CloudFront only accepts certificates from that Region. You can deploy the site to another Region if you [bring your own certificate](dns-and-certificates.md#deploy-to-another-region).
- **The bucket is disposable.** Deleting the stack deletes the bucket and every file in it. Keep the source of your site somewhere else, such as Git.
- **One index page.** CloudFront serves `index.html` at `/` but not in subfolders, so `/about/` doesn't load `/about/index.html`. Single-page apps can [turn on a fallback](constructs.md#single-page-apps).

## Find what you need

- **Learn the basics:** [Getting started](getting-started.md)
- **Publish on every push:** [Deploy from GitHub Actions](github-actions.md)
- **Use Cloudflare or another DNS provider, or reuse a certificate:** [DNS and certificates](dns-and-certificates.md)
- **Store settings and secrets:** [Sync .env files](env-files.md)
- **Look up a property or a flag:** [Constructs](constructs.md) and [CLI](cli.md)
- **Fix an error:** [Troubleshooting](troubleshooting.md)
