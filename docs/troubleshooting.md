---
title: Troubleshooting
nav_order: 8
---

# Troubleshooting

Look for the message that you see, or type part of it in the search box.

## Running CDK

### Cannot find module 'infra/index.ts'

`cdk.json` runs `infra/index.ts`, but `asdi add` creates `infra/static-website.ts`. Create `infra/index.ts` with this line:

```ts
import "./static-website";
```

### Unable to parse environment specification "aws:///us-east-1"

CDK couldn't find your AWS account, usually because you aren't signed in or your session has expired. Run `aws sts get-caller-identity`. If it fails, sign in again.

### Since this app includes more than a single stack, specify which stacks to use

The starter file contains two stacks. Name the one that you want, or deploy both:

```bash
npx cdk deploy site
npx cdk deploy --all
```

### Found zones: [] ... but wanted exactly 1 zone

There's no public hosted zone in this account with the name that you set in `secondLevelDomain`. Check the spelling and the account. If your DNS is at another provider, [set `externalDns: true`](dns-and-certificates.md#dns-hosted-outside-route-53).

If the message lists more than one zone, [pass the hosted zone](dns-and-certificates.md#choose-the-hosted-zone) that you want to use.

### Cannot retrieve value from context provider hosted-zone since account/region are not specified

CDK needs to know your account and Region to look up the hosted zone. Check that you're signed in to AWS, and that the stack sets `env`:

```ts
env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
```

### StaticSite must be deployed to us-east-1 when no certificate is provided

Move the stack to `us-east-1`, or [pass a certificate](dns-and-certificates.md#deploy-to-another-region) that you created there.

## Deploying

### The deployment doesn't get past the certificate

AWS is waiting for the DNS record that validates the certificate.

- With `externalDns: true`, add the CNAME record that's shown in the AWS Certificate Manager console. See [DNS hosted outside Route 53](dns-and-certificates.md#dns-hosted-outside-route-53).
- With Route 53, check that your domain registrar points at the name servers of your hosted zone.

### The bucket already exists

The bucket is named after the site, and bucket names are unique across all AWS accounts. If the bucket is yours and left over from an earlier setup, check that you don't need its files, and then delete it. If it belongs to someone else, choose another `subDomain`.

### The certificate parameter already exists

A `SiteCertificate` and a site with `externalDns: true` are both saving the ARN under the same name. [Set `parameterPrefix`](dns-and-certificates.md#create-the-certificate-separately) on one of them.

### Policy GithubCdkDeploy does not exist or is not attachable

The deploy role needs a policy that you create once for each account. See [Prepare your AWS account](github-actions.md#1-prepare-your-aws-account).

## GitHub Actions

### Not authorized to perform sts:AssumeRoleWithWebIdentity

The role doesn't accept this workflow run. Check the following:

- The workflow runs on the branch that you set in `branch`. Pull requests can't use the role.
- If you set `environment`, the job in the workflow has the same `environment`.
- `owner`, `ownerId`, `repo`, and `repoId` match your repository.
- Your AWS account has the [GitHub identity provider](github-actions.md#1-prepare-your-aws-account).

### The step that syncs to S3 fails with ParameterNotFound or AccessDenied

The workflow can't read the bucket name from Parameter Store.

- Replace both `/path/to/ssm/` placeholders [in the workflow file](github-actions.md#4-add-the-workflow).
- Check that `ssmParameterPrefixes` includes the path of the parameters.
- Check that the `AWS_REGION` variable is the Region that the parameters are in.

### Missing script: "deploy"

The `deploy` and `deploy-sync` workflows run `npm run deploy`. [Add that script](github-actions.md#deploy-the-stacks-from-github) to your `package.json`.

## The website

### A page shows AccessDenied

CloudFront returns this error when a file isn't in the bucket.

- If every page fails, [publish your files](getting-started.md#5-publish-your-site).
- If only direct links into a single-page app fail, turn on [`spaFallback`](constructs.md#single-page-apps).
- If a folder such as `/about/` fails, link to the file itself, such as `/about/index.html`. CloudFront only adds `index.html` to the address of the home page.

### The site still shows the old version

CloudFront keeps copies of your files for up to 24 hours. The `sync` and `deploy-sync` workflows clear them for you. To clear them after an upload from your machine, use the ID of your distribution:

```bash
aws cloudfront create-invalidation --distribution-id E1234567890ABC --paths "/*"
```

## Parameter Store

### A secret is stored as a String

There was other text on its `# secret` line, so the line was treated as an ordinary comment. AWS can't change the type of an existing parameter, so you have to replace it:

1. Remove the extra text from the `# secret` line.
2. Delete the parameter:

   ```bash
   aws ssm delete-parameter --name /myapp/prod/DB_PASSWORD
   ```

3. Upload the file again:

   ```bash
   npx asdi param push --file .env
   ```

The value was stored unencrypted until now. If other people can read your parameters, change the secret as well.
