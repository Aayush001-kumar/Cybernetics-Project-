/**
 * Environment configuration loader with safe defaults for local tests.
 */
function getEnv() {
  return {
    awsRegion: process.env.AWS_REGION || 'ap-south-1',
    tableName: process.env.TABLE_NAME || 'CareLinkTable',
    reportsBucket: process.env.REPORTS_BUCKET || 'carelink-reports-dev',
    cognitoUserPoolId: process.env.COGNITO_USER_POOL_ID || '',
    cognitoClientId: process.env.COGNITO_CLIENT_ID || '',
    sesFromEmail: process.env.SES_FROM_EMAIL || 'noreply@example.com',
    wsEndpoint: process.env.WS_ENDPOINT || '',
    allowedOrigin: process.env.ALLOWED_ORIGIN || 'http://localhost:3000',
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    nodeEnv: process.env.NODE_ENV || 'development',
  };
}

module.exports = { getEnv };
