#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { CodecConverterStack } from '../lib/codec-converter-stack';
import { BatchECRStack, WebECRStack } from '../lib/ecr-stacks';
import { GitHubActionsStack } from '../lib/github-actions-stack';
import { service } from '../lib/service';

const app = new cdk.App();

// Get environment name from context (default to 'dev')
const envName = app.node.tryGetContext('env') || 'dev';
const envSuffix = envName.charAt(0).toUpperCase() + envName.slice(1);

const allowedEnvironments = ['dev', 'prod'];
if (!allowedEnvironments.includes(envName)) {
  throw new Error(
    `Invalid environment: ${envName}. Allowed values: ${allowedEnvironments.join(', ')}`
  );
}

// 環境変数からバージョンを取得（デフォルト: '1.0.0'）
const appVersion = process.env.APP_VERSION || '1.0.0';

// 今のスタックと同じテンプレートを合成するため、アプリのスタックはリージョンの既定を持たない。
// ロールのスタックは、テンプレートの形のまま us-east-1 を既定にする
const stackEnv = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

// ECR スタックは本体と独立して先に deploy し、イメージを push できる状態にする。
new WebECRStack(app, `NagiyuCodecConverterECR${envSuffix}`, {
  environment: envName,
  env: stackEnv,
  description: `Codec Converter Web ECR - ${envName} environment`,
});

new BatchECRStack(app, `NagiyuCodecConverterBatchECR${envSuffix}`, {
  environment: envName,
  env: stackEnv,
  description: `Codec Converter Batch ECR - ${envName} environment`,
});

new CodecConverterStack(app, `NagiyuCodecConverter${envSuffix}`, {
  appVersion: appVersion,
  env: stackEnv,
  description: `Codec Converter Infrastructure Stack for ${envName} environment`,
});

const { serviceName, stackPrefix, repository } = service;

// このリポジトリの GitHub Actions 用のロール。ほかのスタックとは独立していて、最初の 1 回は画面から作る
new GitHubActionsStack(app, `${stackPrefix}GitHubActions${envSuffix}`, {
  environment: envName as 'dev' | 'prod',
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
  },
  description: `${serviceName} GitHub Actions Roles Stack - ${envName} (IAM roles for ${repository})`,
});

app.synth();
