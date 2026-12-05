const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');
const { getEnv } = require('../config/env');

let cachedDocClient = null;

function getDocClient() {
  if (!cachedDocClient) {
    const client = new DynamoDBClient({ region: getEnv().awsRegion });
    cachedDocClient = DynamoDBDocumentClient.from(client, {
      marshallOptions: {
        removeUndefinedValues: true,
      },
    });
  }
  return cachedDocClient;
}

module.exports = { getDocClient };
