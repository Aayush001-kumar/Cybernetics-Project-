const { UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');

/**
 * Fixed-window atomic counter in DynamoDB with TTL cleanup.
 */
async function incrementAndCheck(
  { scope, identifier, limit, windowSeconds },
  docClient = getDocClient()
) {
  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(nowSec / windowSeconds);
  const ttl = (bucket + 1) * windowSeconds + 60;

  const result = await docClient.send(
    new UpdateCommand({
      TableName: getEnv().tableName,
      Key: {
        PK: `RATELIMIT#${scope}#${identifier}#${bucket}`,
        SK: 'COUNTER',
      },
      UpdateExpression: 'ADD #count :one SET #ttl = if_not_exists(#ttl, :ttl)',
      ExpressionAttributeNames: {
        '#count': 'count',
        '#ttl': 'ttl',
      },
      ExpressionAttributeValues: {
        ':one': 1,
        ':ttl': ttl,
      },
      ReturnValues: 'UPDATED_NEW',
    })
  );

  const count = result.Attributes?.count || 1;
  return { count, allowed: count <= limit };
}

module.exports = { incrementAndCheck };
