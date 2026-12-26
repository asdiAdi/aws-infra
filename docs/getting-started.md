---
title: Getting started
nav_order: 2
---

# Getting started

In this tutorial, you take a website project that you already have and put it online at `https://www.example.com`.

## Before you begin

You need:

- Node.js 20 or later.
- A website project with a build command that writes static files to a folder, such as `dist/`.
- The [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html), signed in to your account. To check, run `aws sts get-caller-identity`. It prints your account ID.
- A domain with a public hosted zone in Route 53, in the same AWS account.

If your DNS is somewhere else, such as Cloudflare, follow this tutorial until you've bootstrapped your account in step 4. Then switch to [DNS hosted outside Route 53](dns-and-certificates.md#dns-hosted-outside-route-53).

## 1. Add the package

In the root folder of your website project, install the package and the CDK command-line tool:

```bash
npx @asdi/aws-infra init
npm install --save-dev aws-cdk
```

`init` also creates `cdk.json`, which tells CDK to run `infra/index.ts`.

## 2. Add the starter stack

1. Copy the starter stack into your project:

   ```bash
   npx asdi add static-website
   ```

   This creates `infra/static-website.ts`.

2. Create `infra/index.ts`, and import the starter stack from it:

   ```ts
   import "./static-website";
   ```

3. Add `cdk.out/` to your `.gitignore` file. CDK writes its build output there.

## 3. Set your domain

In `infra/static-website.ts`, change the two domain values:

```ts
const site = new StaticSiteStack(app, "site", {
  ...env,
  secondLevelDomain: "example.com", // the name of your Route 53 hosted zone
  subDomain: "www",
});
```

The address of the site is `subDomain`, a dot, and then `secondLevelDomain`.

The file also contains a `GithubDeployStack`. Leave it as it is. You don't deploy it in this tutorial.

## 4. Deploy

1. Prepare your AWS account for CDK. You do this once for each account and Region. Replace `123456789012` with your account ID:

   ```bash
   npx cdk bootstrap aws://123456789012/us-east-1
   ```

2. Preview what CDK will create:

   ```bash
   npx cdk diff site
   ```

   CDK also creates `cdk.context.json`, where it remembers your hosted zone. Commit this file to Git.

3. Deploy the site stack, and confirm the IAM changes when CDK asks:

   ```bash
   npx cdk deploy site
   ```

   The first deployment takes several minutes, because AWS has to issue the certificate and create the CloudFront distribution.

## 5. Publish your site

1. Build the site, and upload it to the bucket. The bucket has the same name as the site:

   ```bash
   npm run build
   aws s3 sync dist/ s3://www.example.com --delete
   ```

   `--delete` removes files from the bucket that are no longer in `dist/`.

2. Open `https://www.example.com` in your browser. Your site is online.

## Clean up

If you were only trying this out, delete the stack:

```bash
npx cdk destroy site
```

{: .warning }
This also deletes the bucket and every file in it.

## Next steps

- [Deploy from GitHub Actions](github-actions.md), so that every push to `main` updates the site.
- [Turn on the single-page app fallback](constructs.md#single-page-apps) if your site uses client-side routing.
- See [everything the stack creates](constructs.md#what-it-creates).
